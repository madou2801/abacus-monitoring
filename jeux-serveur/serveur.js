/*
 * Serveur de jeu en ligne — salons, parties 1 contre 1, reprise après coupure.
 *
 * Aucune dépendance : le protocole WebSocket (RFC 6455) est implémenté ici même,
 * pour que le déploiement reste un copier-coller de fichier et un PM2, comme
 * health-server.js, sans npm install sur le VPS.
 *
 *   JEUX_PORT    port d'écoute (3860 par défaut)
 *   JEUX_RACINE  dossier servi en statique (le dépôt par défaut)
 *   JEUX_HOTE    adresse d'écoute (défaut 127.0.0.1 : seul le mandataire local
 *                atteint le serveur)
 *   JEUX_SAUVEGARDE fichier où écrire les salons (toutes les
 *                JEUX_SAUVEGARDE_MS s'ils ont changé, aux transitions et à
 *                l'arrêt demandé), pour les retrouver au démarrage suivant
 *                (aucun par défaut : sans cette variable, un redémarrage
 *                efface les parties)
 *   JEUX_PROXYS  adresses des mandataires de confiance, séparées par des
 *                virgules (« 127.0.0.1,::1 » par défaut). L'adresse du joueur
 *                n'est lue dans X-Real-IP que si la connexion vient de l'un
 *                d'eux ; venue d'ailleurs, cet en-tête est ignoré.
 *   JEUX_ORIGINES hôtes supplémentaires admis à ouvrir une WebSocket, en plus
 *                du site lui-même (aucun par défaut).
 *
 * Chaque plafond ci-dessous se règle sans toucher au code, par une variable
 * du même nom préfixée de JEUX_ (JEUX_SEAU_RESEAU_JETONS=40, par exemple).
 */

'use strict';

const http = require('http');
const net = require('net');
const crypto = require('crypto');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.JEUX_PORT || 3860);

/* Un plafond réglable par l'environnement, borné à des valeurs sensées. */
function reglage(nom, defaut) {
  const v = Number(process.env['JEUX_' + nom]);
  return (process.env['JEUX_' + nom] !== undefined && isFinite(v) && v > 0) ? v : defaut;
}
const RACINE = path.resolve(process.env.JEUX_RACINE || path.join(__dirname, '..'));

/* Dossiers servis en statique. Tout le reste du dépôt reste invisible. */
const DOSSIERS_PUBLICS = ['site', 'solitaire', 'puissance4', 'morpion', 'taupes', 'bataille', 'taquin', 'memory', 'awale', 'mots', 'dames', 'echecs', 'polices', 'styles'];

const MAX_MESSAGE = 64 * 1024;
const SALON_INACTIF_MS = reglage('SALON_INACTIF_MS', 2 * 60 * 60 * 1000);   /* deux heures sans un mot : le salon s'efface */
const PING_MS = 25 * 1000;

/* Bornes. Sans elles, une seule connexion suffit à épuiser la mémoire : un
   message fragmenté en trames vides ne déclenche jamais MAX_MESSAGE, et
   2,3 Mio sur le fil faisaient gonfler le serveur de 32 Mio — mesuré. */
const MAX_FRAGMENTS = 64;
const MAX_TAMPON_SORTIE = 1024 * 1024;
const MAX_CONNEXIONS = reglage('MAX_CONNEXIONS', 500);
const MAX_SALONS = reglage('MAX_SALONS', 2000);

/* Plafonds par réseau. Une adresse n'est pas une personne : une école, une
   entreprise ou un opérateur mobile mettent des dizaines de joueurs derrière
   la même. Ces valeurs laissent jouer une classe entière et n'arrêtent qu'un
   automate. */
const MAX_SALONS_PAR_IP = reglage('MAX_SALONS_PAR_IP', 60);
const MAX_CONNEXIONS_PAR_IP = reglage('MAX_CONNEXIONS_PAR_IP', 100);

/* Codes de salon essayés en vain : deux seaux à jetons. Toute recherche
   infructueuse de « rejoindre » coûte un jeton, dans les deux seaux (D1) :
   code inexistant, salon expiré, salon complet, salon d'un autre jeu — les
   trois derniers apprennent qu'un code existe ou a existé. Une entrée
   réussie et une reprise n'en coûtent jamais. Seau vide : refus immédiat,
   avec l'attente avant le prochain jeton, sans examiner le code ; aucune
   file d'attente, aucune coupure.
   - Par réseau : 20 jetons, un de plus par seconde. Une classe qui se trompe
     de code passe ; un balayage des 32^6 codes demanderait trente-quatre ans.
   - Par connexion : 3 jetons, un de plus toutes les deux secondes. Une seule
     page qui s'acharne ne vide pas le seau de tout son réseau d'un coup. */
const SEAU_RESEAU = { capacite: reglage('SEAU_RESEAU_JETONS', 20), recharge: reglage('SEAU_RESEAU_RECHARGE_MS', 1000) };
const SEAU_CONNEXION = { capacite: reglage('SEAU_CONNEXION_JETONS', 3), recharge: reglage('SEAU_CONNEXION_RECHARGE_MS', 2000) };
const MAX_SEAUX = reglage('MAX_SEAUX', 20000);   /* seaux de réseau gardés en mémoire, au plus */

const FRAGMENTS_MS = reglage('FRAGMENTS_MS', 15 * 1000);     /* un message entamé doit se finir */
const SANS_SALON_MS = reglage('SANS_SALON_MS', 15 * 60 * 1000);  /* connexion ouverte sans salon */
const FENETRE_MESSAGES_MS = 10 * 1000;
const MAX_MESSAGES_FENETRE = reglage('MAX_MESSAGES_FENETRE', 200);

/* Version du dialogue entre les pages et le serveur. Une page qui n'annonce
   pas au moins celle-ci sur creer, rejoindre ou reprendre est une page restée
   en cache d'une version précédente : elle est priée de se recharger. */
const PROTOCOLE = 2;
const PROXYS = String(process.env.JEUX_PROXYS || '127.0.0.1,::1').split(',')
  .map((x) => x.trim()).filter(Boolean);
/* Origines admises en plus de celle du site lui-même (JEUX_ORIGINES, hôtes
   séparés par des virgules). Vide par défaut. */
const ORIGINES = String(process.env.JEUX_ORIGINES || '').split(',')
  .map((x) => x.trim().toLowerCase()).filter(Boolean);
/* Un salon que personne n'a jamais rejoint ne mérite pas deux heures. */
const SALON_ORPHELIN_MS = reglage('SALON_ORPHELIN_MS', 10 * 60 * 1000);

/* Une table n'est consultée que sur ses propres clés. Sans cela « constructor »
   ou « __proto__ » renvoient une valeur héritée, et le serveur tombe en
   essayant de s'en servir : un seul message suffisait à tuer le processus. */
function propre(table, clef) {
  const k = String(clef);
  return Object.prototype.hasOwnProperty.call(table, k) ? table[k] : null;
}

/* ====================================================================== */
/* WebSocket                                                              */
/* ====================================================================== */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/* Décodeur strict : une charge texte mal formée doit être refusée (1007) et
   non silencieusement truffée de caractères de remplacement. */
const DECODEUR = new TextDecoder('utf-8', { fatal: true });

/* Codes de fermeture qu'un client peut légitimement renvoyer. */
const CODES_FERMETURE = [1000, 1001, 1002, 1003, 1007, 1008, 1009, 1010, 1011];

function clefDAcceptation(clef) {
  return crypto.createHash('sha1').update(clef + GUID).digest('base64');
}

/* Une erreur reste là où elle naît. Chaque point d'entrée du serveur (octets
   reçus, requête HTTP, ouverture de WebSocket, balayages périodiques) passe par
   ce garde : l'erreur est consignée, la connexion ou la requête fautive est
   abandonnée, et tout le reste continue. Sans lui, depuis que l'exception non
   rattrapée arrête le processus, un seul paquet capable de faire lever le
   décodeur de trames aurait suffi à redémarrer le serveur à volonté, en
   effaçant chaque fois tous les salons. */
function garde(nom, f, secours) {
  return function () {
    try { return f.apply(this, arguments); }
    catch (e) {
      console.error('Erreur confinée (' + nom + ') : ' + (e && e.stack ? e.stack : e));
      if (secours) { try { secours.apply(this, arguments); } catch (e2) {} }
    }
  };
}

class Connexion {
  constructor(socket) {
    this.socket = socket;
    this.tampon = Buffer.alloc(0);
    this.fragments = [];
    this.tailleFragments = 0;
    this.opFragment = 0;
    this.debutFragment = 0;       /* quand le message fragmenté en cours a commencé */
    this.debutPartiel = 0;        /* depuis quand une trame incomplète attend sa suite */
    this.sansSalonDepuis = Date.now();
    this.ouverte = true;
    this.vivante = true;
    this.onMessage = null;
    this.onFermeture = null;

    socket.setNoDelay(true);
    socket.on('data', garde('trame', (bloc) => this.recevoir(bloc), () => this.terminer()));
    socket.on('error', garde('socket', () => this.terminer()));
    socket.on('close', garde('socket', () => this.terminer()));
    /* Les sockets du serveur HTTP sont « à moitié ouvrables » : un client qui
       ferme sa moitié (FIN) sans trame de fermeture ne déclenche pas 'close'
       tant que le serveur garde la sienne. Le joueur restait alors « présent »
       jusqu'à la sonde de vie (25 à 50 s). Il ne peut plus rien envoyer : on
       termine aussitôt, sa place se libère et l'adversaire le voit absent.
       Après notre propre fermeture (trame Close envoyée), terminer() ne fait
       plus rien. */
    socket.on('end', garde('socket', () => this.terminer()));
  }

  recevoir(bloc) {
    if (!this.ouverte) return;
    /* Tout ce qui arrive prouve que le client est là : attendre le seul pong
       coupait un joueur actif dont la réponse à la sonde tardait. */
    this.vivante = true;
    this.tampon = Buffer.concat([this.tampon, bloc]);
    for (;;) {
      const trame = this.lireTrame();
      if (!trame) break;
      this.traiter(trame);
      if (!this.ouverte) break;
    }
    if (!this.tampon.length) this.debutPartiel = 0;
    else if (!this.debutPartiel) this.debutPartiel = Date.now();
  }

  /* Vrai si des octets sont retenus depuis trop longtemps : un message
     fragmenté jamais fini, ou une trame dont la fin n'arrive pas. Borner la
     taille ne suffit pas, il faut aussi borner la durée. */
  retientTrop(maintenant) {
    if (this.opFragment !== 0 && maintenant - this.debutFragment > FRAGMENTS_MS) return true;
    return this.debutPartiel !== 0 && maintenant - this.debutPartiel > FRAGMENTS_MS;
  }

  /* Renvoie la trame complète suivante, ou null s'il manque des octets. */
  lireTrame() {
    const b = this.tampon;
    if (b.length < 2) return null;

    const fin = (b[0] & 0x80) !== 0;
    const op = b[0] & 0x0f;
    const masquee = (b[1] & 0x80) !== 0;
    let taille = b[1] & 0x7f;
    let i = 2;

    /* Aucune extension n'est négociée : les bits RSV doivent être nuls. */
    if ((b[0] & 0x70) !== 0) { this.fermer(1002); return null; }

    /* Le client doit masquer ses trames : sinon la connexion est invalide. */
    if (!masquee) { this.fermer(1002); return null; }

    /* Une trame de contrôle ne se fragmente pas et tient en 125 octets
       (RFC 6455 §5.5) : le test porte sur la taille annoncée, avant toute copie. */
    if (op >= 0x8 && (!fin || taille > 125)) { this.fermer(1002); return null; }

    /* La longueur doit être écrite sur le moins d'octets possible (RFC 6455
       §5.2) : une forme longue pour une petite taille est refusée. */
    if (taille === 126) {
      if (b.length < i + 2) return null;
      taille = b.readUInt16BE(i); i += 2;
      if (taille < 126) { this.fermer(1002); return null; }
    } else if (taille === 127) {
      if (b.length < i + 8) return null;
      const grand = b.readBigUInt64BE(i);
      if (grand < 65536n) { this.fermer(1002); return null; }
      if (grand > BigInt(MAX_MESSAGE)) { this.fermer(1009); return null; }
      taille = Number(grand); i += 8;
    }
    if (taille > MAX_MESSAGE) { this.fermer(1009); return null; }

    if (b.length < i + 4) return null;
    const clef = b.subarray(i, i + 4); i += 4;

    if (b.length < i + taille) return null;
    const charge = Buffer.from(b.subarray(i, i + taille));
    for (let k = 0; k < charge.length; k++) charge[k] ^= clef[k & 3];

    this.tampon = b.subarray(i + taille);
    return { fin, op, charge };
  }

  traiter(trame) {
    if (trame.op >= 0x8) {
      if (trame.op === 0x8) { this.repondreFermeture(trame.charge); return; }
      if (trame.op === 0x9) { this.ecrire(0xa, trame.charge); return; }
      if (trame.op === 0xa) { this.vivante = true; return; }
      this.fermer(1002); return;                 /* 0xb-0xf : réservés */
    }
    if (trame.op !== 0x0 && trame.op !== 0x1 && trame.op !== 0x2) { this.fermer(1002); return; }

    /* Machine d'état de la fragmentation (RFC 6455 §5.4). Sans ces deux
       refus, une continuation isolée était exécutée comme un message complet :
       la commande « quitter » passait ainsi par une trame interdite. */
    if (trame.op === 0x0) {
      if (this.opFragment === 0) { this.fermer(1002); return; }
    } else {
      if (this.opFragment !== 0) { this.fermer(1002); return; }
      this.opFragment = trame.op;
      this.debutFragment = Date.now();
      this.fragments = [];
      this.tailleFragments = 0;
    }

    this.fragments.push(trame.charge);
    this.tailleFragments += trame.charge.length;      /* cumul, jamais recalculé */
    if (this.fragments.length > MAX_FRAGMENTS) { this.fermer(1009); return; }
    if (this.tailleFragments > MAX_MESSAGE) { this.fermer(1009); return; }
    if (!trame.fin) return;

    const entier = Buffer.concat(this.fragments);
    const op = this.opFragment;
    this.fragments = [];
    this.tailleFragments = 0;
    this.opFragment = 0;             /* le message est clos : plus rien en cours */
    if (op !== 0x1) {                /* binaire : ce serveur n'en attend pas */
      /* Banc d'essai seulement : une erreur levée ici, hors du try qui entoure
         les messages, doit rester confinée à cette connexion. Inerte sans JEUX_ESSAI=1. */
      if (process.env.JEUX_ESSAI === '1' && entier.toString() === 'essai-panne-trame') {
        throw new Error('panne de trame provoquée par le banc d’essai');
      }
      return;
    }

    let texte;
    try { texte = DECODEUR.decode(entier); } catch (e) { this.fermer(1007); return; }
    if (this.onMessage) this.onMessage(texte);
  }

  /* Réponse à une trame Close : on renvoie le code reçu quand il est valide,
     au lieu d'imposer 1000 et de perdre le diagnostic. */
  repondreFermeture(charge) {
    if (charge.length === 1) { this.fermer(1002); return; }
    if (charge.length === 0) { this.fermer(1000); return; }
    const recu = charge.readUInt16BE(0);
    const permis = CODES_FERMETURE.includes(recu) || (recu >= 3000 && recu <= 4999);
    /* Le motif qui suit le code est du texte : mal encodé, c'est 1007. */
    if (permis && charge.length > 2) {
      try { DECODEUR.decode(charge.subarray(2)); } catch (e) { this.fermer(1007); return; }
    }
    this.fermer(permis ? recu : 1002);
  }

  ecrire(op, charge) {
    if (!this.ouverte) return;
    /* Contre-pression : un client qui n'accuse jamais réception ne doit pas
       faire grossir indéfiniment le tampon de sortie. */
    if (this.socket.writableLength > MAX_TAMPON_SORTIE) { this.terminer(); return; }
    const n = charge.length;
    let entete;
    if (n < 126) {
      entete = Buffer.alloc(2);
      entete[1] = n;
    } else if (n < 65536) {
      entete = Buffer.alloc(4);
      entete[1] = 126;
      entete.writeUInt16BE(n, 2);
    } else {
      entete = Buffer.alloc(10);
      entete[1] = 127;
      entete.writeBigUInt64BE(BigInt(n), 2);
    }
    entete[0] = 0x80 | op;
    try { this.socket.write(Buffer.concat([entete, charge])); } catch (e) { this.terminer(); }
  }

  envoyer(objet) {
    this.ecrire(0x1, Buffer.from(JSON.stringify(objet), 'utf8'));
  }

  sonder() {
    this.vivante = false;
    this.ecrire(0x9, Buffer.alloc(0));
  }

  fermer(code, motif) {
    if (!this.ouverte) return;
    const charge = Buffer.concat([Buffer.alloc(2), Buffer.from(motif || '', 'utf8')]);
    charge.writeUInt16BE(code || 1000, 0);
    this.ecrire(0x8, charge);
    this.ouverte = false;
    try { this.socket.end(); } catch (e) {}
    /* Un client qui ne referme pas sa moitié de socket laisserait le
       descripteur en attente jusqu'au délai du système : on tranche. */
    const coupe = setTimeout(() => { try { this.socket.destroy(); } catch (e) {} }, 2000);
    if (coupe.unref) coupe.unref();
    if (this.onFermeture) { const f = this.onFermeture; this.onFermeture = null; f(); }
  }

  terminer() {
    if (!this.ouverte) return;
    this.ouverte = false;
    try { this.socket.destroy(); } catch (e) {}
    if (this.onFermeture) { const f = this.onFermeture; this.onFermeture = null; f(); }
  }
}

/* ====================================================================== */
/* Règles des jeux — le serveur arbitre, le client n'est jamais cru        */
/* ====================================================================== */

const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/* Alignement passant par (r, c) ; renvoie les cases gagnantes ou null. */
function alignement(cases, largeur, hauteur, r, c, longueur) {
  const joueur = cases[r * largeur + c];
  if (!joueur) return null;
  for (const [dr, dc] of DIRECTIONS) {
    const ligne = [r * largeur + c];
    for (let k = 1; k < longueur; k++) {
      const rr = r + dr * k, cc = c + dc * k;
      if (rr < 0 || rr >= hauteur || cc < 0 || cc >= largeur) break;
      if (cases[rr * largeur + cc] !== joueur) break;
      ligne.push(rr * largeur + cc);
    }
    for (let k = 1; k < longueur; k++) {
      const rr = r - dr * k, cc = c - dc * k;
      if (rr < 0 || rr >= hauteur || cc < 0 || cc >= largeur) break;
      if (cases[rr * largeur + cc] !== joueur) break;
      ligne.unshift(rr * largeur + cc);
    }
    if (ligne.length >= longueur) return ligne;
  }
  return null;
}

const MORPION_GRILLES = { '3': { n: 3, align: 3 }, '11': { n: 11, align: 5 } };
const P4_GRILLES = {
  '7x6': { l: 7, h: 6 }, '6x5': { l: 6, h: 5 }, '8x7': { l: 8, h: 7 }
};

/* ====================================================================== */
/* Bataille navale : le seul jeu à information cachée de la maison.        */
/* Le serveur garde les deux flottes et n'en envoie jamais une à l'autre.  */
/* ====================================================================== */

const BATAILLE_MERS = {
  '10': {
    n: 10,
    flotte: [
      { cle: 'porte-avions', nom: 'Porte-avions', taille: 5 },
      { cle: 'croiseur', nom: 'Croiseur', taille: 4 },
      { cle: 'contre-torpilleur', nom: 'Contre-torpilleur', taille: 3 },
      { cle: 'sous-marin', nom: 'Sous-marin', taille: 3 },
      { cle: 'torpilleur', nom: 'Torpilleur', taille: 2 }
    ]
  },
  '8': {
    n: 8,
    flotte: [
      { cle: 'croiseur', nom: 'Croiseur', taille: 4 },
      { cle: 'contre-torpilleur', nom: 'Contre-torpilleur', taille: 3 },
      { cle: 'sous-marin', nom: 'Sous-marin', taille: 3 },
      { cle: 'torpilleur', nom: 'Torpilleur', taille: 2 }
    ]
  }
};

/* Une flotte proposée par un client n'est jamais crue sur parole : on vérifie
   le compte exact de navires, l'absence de doublon, chaque taille, le maintien
   dans la mer et l'absence de chevauchement. Sans cela un client modifié
   pourrait n'annoncer qu'une case à couler. */
function flotteValidee(mer, propose) {
  if (!Array.isArray(propose) || propose.length !== mer.flotte.length) return null;
  const vus = Object.create(null);
  const occupe = Object.create(null);
  const out = [];

  for (const d of propose) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    if (typeof d.cle !== 'string') return null;
    if (vus[d.cle]) return null;
    const mod = mer.flotte.find((x) => x.cle === d.cle);
    if (!mod) return null;
    vus[d.cle] = true;

    const depart = d.depart;
    if (typeof depart !== 'number' || !Number.isInteger(depart) ||
        depart < 0 || depart >= mer.n * mer.n) return null;
    if (d.sens !== 'h' && d.sens !== 'v') return null;

    const l = Math.floor(depart / mer.n), c = depart % mer.n, cases = [];
    if (d.sens === 'h') {
      if (c + mod.taille > mer.n) return null;
      for (let q = 0; q < mod.taille; q++) cases.push(l * mer.n + c + q);
    } else {
      if (l + mod.taille > mer.n) return null;
      for (let q = 0; q < mod.taille; q++) cases.push((l + q) * mer.n + c);
    }
    for (const i of cases) {
      if (occupe[i]) return null;
      occupe[i] = true;
    }
    out.push({ cle: mod.cle, nom: mod.nom, taille: mod.taille, cases: cases, sens: d.sens, touches: 0 });
  }
  return out;
}

const JEUX = {
  morpion: {
    nom: 'Morpion',
    joueurs: 2,

    normaliser(options) {
      const grille = propre(MORPION_GRILLES, options && options.grille) ? String(options.grille) : '3';
      return { grille: grille };
    },

    creer(options, ouvreur) {
      const g = propre(MORPION_GRILLES, options.grille);
      return {
        largeur: g.n, hauteur: g.n, align: g.align,
        cases: new Array(g.n * g.n).fill(0),
        trait: ouvreur, coups: [], fini: 0, ligne: []
      };
    },

    /* coup = index de case */
    jouer(etat, joueur, coup) {
      if (etat.fini) return 'La manche est terminée.';
      if (etat.trait !== joueur) return "Ce n'est pas votre tour.";
      /* typeof d'abord : Number(true) vaut 1 et passait pour la case 1. */
      const i = coup;
      if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= etat.cases.length) return 'Case inconnue.';
      if (etat.cases[i]) return 'Cette case est déjà prise.';

      etat.cases[i] = joueur;
      etat.coups.push(i);

      const ligne = alignement(etat.cases, etat.largeur, etat.hauteur,
        Math.floor(i / etat.largeur), i % etat.largeur, etat.align);
      if (ligne) { etat.fini = joueur; etat.ligne = ligne; return null; }
      if (etat.coups.length === etat.cases.length) { etat.fini = 3; return null; }
      etat.trait = 3 - joueur;
      return null;
    }
  },

  puissance4: {
    nom: 'Puissance 4',
    joueurs: 2,

    normaliser(options) {
      const grille = propre(P4_GRILLES, options && options.grille) ? String(options.grille) : '7x6';
      return { grille: grille };
    },

    creer(options, ouvreur) {
      const g = propre(P4_GRILLES, options.grille);
      return {
        largeur: g.l, hauteur: g.h, align: 4,
        cases: new Array(g.l * g.h).fill(0),
        hauteurs: new Array(g.l).fill(0),
        trait: ouvreur, coups: [], fini: 0, ligne: []
      };
    },

    /* coup = numéro de colonne */
    jouer(etat, joueur, coup) {
      if (etat.fini) return 'La manche est terminée.';
      if (etat.trait !== joueur) return "Ce n'est pas votre tour.";
      const c = coup;
      if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c >= etat.largeur) return 'Colonne inconnue.';
      if (etat.hauteurs[c] >= etat.hauteur) return 'Cette colonne est pleine.';

      const r = etat.hauteur - 1 - etat.hauteurs[c];
      etat.cases[r * etat.largeur + c] = joueur;
      etat.hauteurs[c]++;
      etat.coups.push(c);

      const ligne = alignement(etat.cases, etat.largeur, etat.hauteur, r, c, 4);
      if (ligne) { etat.fini = joueur; etat.ligne = ligne; return null; }
      if (etat.coups.length === etat.cases.length) { etat.fini = 3; return null; }
      etat.trait = 3 - joueur;
      return null;
    }
  },

  bataille: {
    nom: 'Bataille navale',
    joueurs: 2,

    normaliser(options) {
      const mer = propre(BATAILLE_MERS, options && options.mer) ? String(options.mer) : '10';
      return { mer: mer };
    },

    creer(options, ouvreur) {
      const m = propre(BATAILLE_MERS, options.mer);
      return {
        largeur: m.n, hauteur: m.n, mer: options.mer,
        flottes: { 1: null, 2: null },
        tirs: { 1: new Array(m.n * m.n).fill(0), 2: new Array(m.n * m.n).fill(0) },
        coules: { 1: [], 2: [] },      /* coules[p] : navires adverses coulés par p */
        trait: ouvreur, coups: [], fini: 0
      };
    },

    /* Deux formes de coup : un objet { flotte: [...] } pendant le placement,
       un numéro de case pendant la bataille. */
    jouer(etat, joueur, coup) {
      const m = propre(BATAILLE_MERS, etat.mer);
      if (!m) return 'Mer inconnue.';

      if (coup && typeof coup === 'object' && !Array.isArray(coup)) {
        if (etat.flottes[joueur]) return 'Votre flotte est déjà en place.';
        const flotte = flotteValidee(m, coup.flotte);
        if (!flotte) return 'Flotte refusée : placement invalide.';
        etat.flottes[joueur] = flotte;
        return null;
      }

      if (!etat.flottes[1] || !etat.flottes[2]) return 'Les deux flottes ne sont pas encore en place.';
      if (etat.fini) return 'La manche est terminée.';
      if (etat.trait !== joueur) return "Ce n'est pas votre tour.";

      const i = coup;
      if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= m.n * m.n) return 'Case inconnue.';
      if (etat.tirs[joueur][i] !== 0) return 'Vous avez déjà tiré là.';

      const vise = 3 - joueur;
      const navire = etat.flottes[vise].find((n) => n.cases.indexOf(i) !== -1);

      if (!navire) {
        etat.tirs[joueur][i] = 1;
        etat.coups.push(i);
        etat.trait = vise;
        return null;
      }

      etat.tirs[joueur][i] = 2;
      etat.coups.push(i);
      navire.touches++;
      if (navire.touches >= navire.taille) {
        /* Le tireur a touché toutes les cases de ce navire : lui dire lesquelles
           ne lui apprend rien qu'il ne sache déjà. */
        etat.coules[joueur].push({
          cle: navire.cle, nom: navire.nom, taille: navire.taille, cases: navire.cases.slice()
        });
      }
      if (etat.flottes[vise].every((n) => n.touches >= n.taille)) { etat.fini = joueur; return null; }
      etat.trait = vise;
      return null;
    },

    /* La vue d'un joueur ne contient JAMAIS la flotte de l'autre : seulement sa
       propre flotte, ses tirs, ceux qu'il a reçus, et les navires qu'il a
       coulés. C'est exactement ce que la règle du jeu lui révèle. */
    vue(etat, pour) {
      const adverse = 3 - pour;
      const mienne = etat.flottes[pour];
      return {
        largeur: etat.largeur,
        hauteur: etat.hauteur,
        phase: (etat.flottes[1] && etat.flottes[2]) ? 'bataille' : 'placement',
        pret: { 1: !!etat.flottes[1], 2: !!etat.flottes[2] },
        maFlotte: mienne ? mienne.map((n) => ({
          cle: n.cle, nom: n.nom, taille: n.taille, cases: n.cases, sens: n.sens, touches: n.touches
        })) : null,
        mesTirs: etat.tirs[pour],
        tirsRecus: etat.tirs[adverse],
        coulesChezLui: etat.coules[pour],
        trait: etat.trait,
        fini: etat.fini,
        coups: etat.coups.length
      };
    }
  }
};

/* ====================================================================== */
/* Salons                                                                 */
/* ====================================================================== */

/* Alphabet sans caractères qu'on confond à l'oral ou à l'écrit : ni I, ni O, ni 0, ni 1. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/* Six signes : 32^6 = 1 073 741 824 codes. Le lien d'invitation évite de les
   dicter. Les salons à quatre signes repris d'une sauvegarde restent
   joignables : un code n'est qu'une clé de la table des salons. */
const LONGUEUR_CODE = 6;
const salons = new Map();

function codeNeuf() {
  for (let essai = 0; essai < 200; essai++) {
    let code = '';
    for (let i = 0; i < LONGUEUR_CODE; i++) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
    if (!salons.has(code)) return code;
  }
  return null;
}

function jetonNeuf() { return crypto.randomBytes(16).toString('hex'); }

function nomPropre(nom, defaut) {
  const net = String(nom == null ? '' : nom).replace(/\s+/g, ' ').trim().slice(0, 24);
  return net || defaut;
}

function creerSalon(jeu, options, ip) {
  if (salons.size >= MAX_SALONS) return null;
  const regles = propre(JEUX, jeu);
  if (!regles) return null;
  const code = codeNeuf();
  if (!code) return null;
  const opts = regles.normaliser(options);
  const salon = {
    code: code,
    ip: ip || '?',
    ouvertLe: Date.now(),
    complete: false,          /* vrai dès que les deux places ont été prises */
    jeu: jeu,
    options: opts,
    joueurs: [],
    ouvreur: 1,
    score: { 1: 0, 2: 0, nulles: 0 },
    etat: regles.creer(opts, 1),
    manche: 1,
    touche: Date.now()
  };
  salons.set(code, salon);
  return salon;
}

/* Un salon est expiré quand personne n'y est connecté et qu'il a passé son
   délai : SALON_INACTIF_MS sans un mot, ou SALON_ORPHELIN_MS sans jamais
   avoir été complet. Le balayage les efface toutes les minutes ; entre deux
   balayages, ils ne doivent plus être joignables ni se distinguer d'un code
   inexistant. */
function salonExpire(salon, maintenant) {
  if (salon.joueurs.some((j) => j.conn && j.conn.ouverte)) return false;
  if (maintenant - salon.touche > SALON_INACTIF_MS) return true;
  return !salon.complete && maintenant - salon.ouvertLe > SALON_ORPHELIN_MS;
}

/* Le salon que désigne un code, ou null s'il n'existe pas ou plus. Un salon
   expiré trouvé ici est effacé sur-le-champ, comme l'aurait fait le balayage. */
function salonVivant(code, maintenant) {
  const salon = salons.get(code);
  if (!salon) return null;
  if (salonExpire(salon, maintenant)) { salons.delete(code); salonModifie(); return null; }
  return salon;
}

/* ---- Les salons survivent à un redémarrage (D4) ------------------------- */

/* Un déploiement, une panne ou un arrêt brutal redémarrent le serveur ; sans
   sauvegarde chaque fois toutes les parties en cours étaient perdues.
   Les salons sont écrits dans JEUX_SAUVEGARDE :
   - toutes les SAUVEGARDE_MS (5 s par défaut, JEUX_SAUVEGARDE_MS), seulement
     si quelque chose a changé depuis la dernière écriture ;
   - peu après chaque transition importante : création d'un salon, arrivée
     du second joueur (début de partie), fin de manche, revanche, départ
     volontaire (et donc fin de partie quand le dernier joueur s'en va). Les
     transitions rapprochées sont regroupées : au plus une écriture toutes les
     SAUVEGARDE_ECART_MS (250 ms) ;
   - à l'arrêt demandé (SIGTERM, SIGINT).
   Les écritures sont synchrones dans l'unique fil du serveur : jamais deux à
   la fois, et chacune photographie un état cohérent (un coup, la fin de
   manche et le score qu'elle donne sont appliqués dans le même message).
   Après une exception non rattrapée, plus rien n'est écrit : l'état d'après
   la panne n'est plus fiable, la dernière sauvegarde reste celle d'avant.
   Au démarrage, le fichier est relu mais n'est plus effacé : il reste la
   dernière photographie valable jusqu'à la suivante.

   Garantie exacte : un coup confirmé est sur disque (fsync) au plus
   SAUVEGARDE_MS + la durée d'une écriture après sa confirmation ; une
   transition, au plus SAUVEGARDE_ECART_MS après. Fenêtre de perte en cas
   d'arrêt brutal (SIGKILL, panne de courant, manque de mémoire) : les coups
   ordinaires des 5 dernières secondes au plus. Disque plein ou droits
   insuffisants : l'écriture échoue, c'est journalisé (une fois par cause),
   la sauvegarde précédente reste intacte et l'écriture est retentée.

   Boucle de pannes : un état relu qui ferait tomber le serveur serait relu à
   chaque redémarrage. Deux défenses :
   - chaque salon relu est validé seul (forme de l'état, vue calculable) ; un
     salon qui échoue ou lève une exception est écarté ;
   - un compteur de démarrages ratés (fichier JEUX_SAUVEGARDE.demarrages) :
     incrémenté à chaque démarrage arrivé à l'écoute, effacé après
     SAUVEGARDE_STABLE_MS (60 s) de marche ou à l'arrêt demandé. Si MAX_DEMARRAGES_RATES (3) démarrages
     de suite ne sont pas allés jusque-là, la sauvegarde est mise de côté
     (JEUX_SAUVEGARDE.ecartee, gardée pour l'enquête) et le serveur démarre
     sans salon. Un fichier illisible ou d'une autre version est mis de côté
     de la même façon. Limite : un arrêt brutal sans rapport avec les salons
     (SIGKILL, manque de mémoire) ne se distingue pas d'une panne ; trois de
     suite en moins de 60 s chacun mettent aussi la sauvegarde de côté. Elle
     n'est pas perdue : la renommer en JEUX_SAUVEGARDE la fait relire. */

/* Le fichier porte les jetons des joueurs : s'il tombait dans un dossier
   servi, n'importe qui pourrait le télécharger et prendre leur place. La
   sauvegarde est alors refusée (ni lue ni écrite), et le refus journalisé. */
function dansUnDossierPublic(fichier) {
  const candidats = [path.resolve(fichier)];
  /* le dossier qui le contient, liens symboliques résolus, s'il existe déjà */
  try { candidats.push(path.join(fs.realpathSync(path.dirname(path.resolve(fichier))), path.basename(fichier))); } catch (e) {}
  for (const d of DOSSIERS_PUBLICS) {
    const bases = [path.join(RACINE, d)];
    try { bases.push(fs.realpathSync(path.join(RACINE, d))); } catch (e) {}
    for (const c of candidats) for (const b of bases) if (c === b || c.startsWith(b + path.sep)) return d;
  }
  return null;
}
const SAUVEGARDE = (() => {
  const f = process.env.JEUX_SAUVEGARDE || '';
  if (!f) return '';
  const d = dansUnDossierPublic(f);
  if (d) {
    console.error('Sauvegarde des salons désactivée : ' + path.resolve(f) + ' est dans le dossier servi « ' + d + ' » (le fichier contient les jetons des joueurs).');
    return '';
  }
  return path.resolve(f);
})();
/* À augmenter dès que la forme d'un état de jeu change : une sauvegarde
   d'une autre version est ignorée plutôt que relue de travers. */
const VERSION_SAUVEGARDE = 1;
const SAUVEGARDE_MS = reglage('SAUVEGARDE_MS', 5000);
const SAUVEGARDE_ECART_MS = reglage('SAUVEGARDE_ECART_MS', 250);
const SAUVEGARDE_STABLE_MS = reglage('SAUVEGARDE_STABLE_MS', 60 * 1000);
const MAX_DEMARRAGES_RATES = reglage('MAX_DEMARRAGES_RATES', 3);
const COMPTEUR_DEMARRAGES = SAUVEGARDE ? SAUVEGARDE + '.demarrages' : '';
const SAUVEGARDE_ECARTEE = SAUVEGARDE ? SAUVEGARDE + '.ecartee' : '';

/* Écrit tous les salons ; lève une exception si l'écriture échoue (la
   sauvegarde précédente reste alors entière). Renvoie la ligne de journal
   (nombre, octets, durée) : l'arrêt demandé la journalise, les écritures
   périodiques se taisent, sauf au banc d'essai. */
function ecrireSalons() {
  if (!SAUVEGARDE) return '';
  const debut = process.hrtime.bigint();
  const liste = [];
  for (const s of salons.values()) {
    liste.push({
      code: s.code, ip: s.ip, ouvertLe: s.ouvertLe, complete: s.complete, jeu: s.jeu, options: s.options,
      joueurs: s.joueurs.map((j) => ({ place: j.place, nom: j.nom, jeton: j.jeton })),
      ouvreur: s.ouvreur, score: s.score, etat: s.etat, manche: s.manche, touche: s.touche
    });
  }
  const provisoire = SAUVEGARDE + '.tmp';
  /* le fichier porte les jetons des joueurs : lisible par son seul propriétaire.
     « protocole » vaut 1 à dessein : la forme des salons n'a pas changé avec le
     protocole 2, et le serveur précédent ne relit qu'une sauvegarde marquée 1.
     Un retour arrière retrouve ainsi les parties. */
  const texte = JSON.stringify({ version: VERSION_SAUVEGARDE, protocole: 1, ecritLe: Date.now(), salons: liste });
  /* Écriture atomique : un provisoire créé neuf (« wx » : jamais un fichier
     ou un lien qui traînait, dont le mode serait gardé), synchronisé sur
     disque, puis renommé. La sauvegarde précédente reste entière tant que le
     renommage n'a pas eu lieu ; un échec (disque plein) efface le provisoire
     partiel, qui porterait des jetons. */
  try { fs.unlinkSync(provisoire); } catch (e) {}
  let fd = null;
  try {
    fd = fs.openSync(provisoire, 'wx', 0o600);
    fs.writeFileSync(fd, texte);
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = null;
    fs.renameSync(provisoire, SAUVEGARDE);
  } catch (e) {
    if (fd !== null) { try { fs.closeSync(fd); } catch (x) {} }
    try { fs.unlinkSync(provisoire); } catch (x) {}
    throw e;
  }
  return liste.length + ' salon(s) écrit(s) dans ' + SAUVEGARDE + ' (' + Buffer.byteLength(texte) + ' octets, ' +
    (Number(process.hrtime.bigint() - debut) / 1e6).toFixed(2) + ' ms)';
}

/* ---- Quand écrire --------------------------------------------------------- */

let salonsModifies = false;        /* vrai si un salon a changé depuis la dernière écriture */
let derniereEcriture = 0;
let ecritureProgrammee = null;
let dernierEchec = '';             /* cause de la dernière écriture ratée, journalisée une fois */

/* Un salon a changé : il sera écrit au prochain tour périodique. */
function salonModifie() { salonsModifies = true; }

/* Écrit les salons s'ils ont changé. Un échec est journalisé une fois par
   cause (pas une ligne toutes les 5 s sur un disque plein) et retenté. */
function sauverSiModifie() {
  if (!SAUVEGARDE || !salonsModifies || arretEnCours) return;
  salonsModifies = false;
  try {
    const ligne = ecrireSalons();
    if (process.env.JEUX_ESSAI === '1') console.log(ligne);
    derniereEcriture = Date.now();
    if (dernierEchec) { console.error('Sauvegarde des salons rétablie.'); dernierEchec = ''; }
  } catch (e) {
    salonsModifies = true;
    derniereEcriture = Date.now();
    const cause = (e && (e.code || e.message)) || String(e);
    if (cause !== dernierEchec) { console.error('Salons non écrits : ' + (e && e.message)); dernierEchec = cause; }
  }
}

/* Une transition importante : écriture dès que possible, au plus une toutes
   les SAUVEGARDE_ECART_MS ; celles qui arrivent entre-temps sont regroupées. */
function transition() {
  if (!SAUVEGARDE) return;
  salonsModifies = true;
  if (ecritureProgrammee) return;
  const delai = Math.max(0, derniereEcriture + SAUVEGARDE_ECART_MS - Date.now());
  ecritureProgrammee = setTimeout(garde('sauvegarde', () => { ecritureProgrammee = null; sauverSiModifie(); }), delai);
  if (ecritureProgrammee.unref) ecritureProgrammee.unref();
}

/* ---- Compteur de démarrages ratés ----------------------------------------- */

function lireCompteur() {
  try { const n = parseInt(fs.readFileSync(COMPTEUR_DEMARRAGES, 'utf8'), 10); return n > 0 ? n : 0; }
  catch (e) { return 0; }
}
function ecrireCompteur(n) {
  try { fs.writeFileSync(COMPTEUR_DEMARRAGES, String(n), { mode: 0o600 }); }
  catch (e) { console.error('Compteur de démarrages non écrit (' + (e.code || e.message) + ').'); }
}
function effacerCompteur() { if (COMPTEUR_DEMARRAGES) { try { fs.unlinkSync(COMPTEUR_DEMARRAGES); } catch (e) {} } }
let demarragesRates = 0;
let paniqueEssai = false;
/* Appelé une fois le serveur à l'écoute : ce démarrage compte comme raté
   tant qu'il n'a pas tenu SAUVEGARDE_STABLE_MS. */
function demarrageCompte() {
  if (!SAUVEGARDE) return;
  ecrireCompteur(demarragesRates + 1);
  const stable = setTimeout(garde('sauvegarde', effacerCompteur), SAUVEGARDE_STABLE_MS);
  if (stable.unref) stable.unref();
  /* Banc d'essai seulement (voir relireSalons). Inerte sans JEUX_ESSAI=1. */
  if (paniqueEssai) setTimeout(() => { throw new Error('panne au démarrage provoquée par le banc d’essai'); }, 100);
}

/* Met la sauvegarde de côté, lisible par son seul propriétaire (elle porte des
   jetons), pour l'enquête ; elle ne sera plus relue. */
function mettreDeCote(raison) {
  try {
    fs.renameSync(SAUVEGARDE, SAUVEGARDE_ECARTEE);
    try { fs.chmodSync(SAUVEGARDE_ECARTEE, 0o600); } catch (e) {}
    console.error('Sauvegarde des salons mise de côté (' + raison + ') : ' + SAUVEGARDE_ECARTEE);
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('Sauvegarde des salons non mise de côté (' + (e.code || e.message) + ').');
  }
}

/* ---- Validation d'un état relu -------------------------------------------- */

const estEntier = (v, min, max) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const tableau = (t, n, min, max) => Array.isArray(t) && t.length === n && t.every((v) => estEntier(v, min, max));

/* Vrai si l'état relu a exactement la forme qu'aurait produite ce serveur
   pour ce jeu et ces options. Un état d'une autre forme ferait lever les
   règles ou la vue plus tard : mieux vaut écarter le salon tout de suite. */
function etatValide(jeu, options, e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return false;
  if (!estEntier(e.trait, 1, 2) || !estEntier(e.fini, 0, 3) || !Array.isArray(e.coups)) return false;
  if (jeu === 'morpion' || jeu === 'puissance4') {
    const g = jeu === 'morpion' ? MORPION_GRILLES[options.grille] : P4_GRILLES[options.grille];
    const l = jeu === 'morpion' ? g.n : g.l, h = jeu === 'morpion' ? g.n : g.h;
    if (e.largeur !== l || e.hauteur !== h || e.align !== (jeu === 'morpion' ? g.align : 4)) return false;
    if (!tableau(e.cases, l * h, 0, 2) || !Array.isArray(e.ligne) || !e.ligne.every((v) => estEntier(v, 0, l * h - 1))) return false;
    if (!e.coups.every((v) => estEntier(v, 0, (jeu === 'morpion' ? l * h : l) - 1))) return false;
    if (e.coups.length !== e.cases.filter(Boolean).length) return false;
    if (jeu === 'puissance4' && !tableau(e.hauteurs, l, 0, h)) return false;
    return true;
  }
  if (jeu === 'bataille') {
    const m = BATAILLE_MERS[options.mer], n2 = m.n * m.n;
    if (e.largeur !== m.n || e.hauteur !== m.n || String(e.mer) !== options.mer) return false;
    if (!e.flottes || !e.tirs || !e.coules) return false;
    for (const p of [1, 2]) {
      if (!tableau(e.tirs[p], n2, 0, 2) || !Array.isArray(e.coules[p])) return false;
      const f = e.flottes[p];
      if (f === null) continue;
      if (!Array.isArray(f) || f.length !== m.flotte.length) return false;
      for (const nav of f) {
        if (!nav || typeof nav !== 'object' || !m.flotte.some((x) => x.cle === nav.cle && x.taille === nav.taille)) return false;
        if (!tableau(nav.cases, nav.taille, 0, n2 - 1) || !estEntier(nav.touches, 0, nav.taille)) return false;
      }
    }
    return e.coups.every((v) => estEntier(v, 0, n2 - 1));
  }
  return false;
}

function relireSalons() {
  if (!SAUVEGARDE) return;
  /* un provisoire resté d'une écriture interrompue porte des jetons : effacé */
  try { fs.unlinkSync(SAUVEGARDE + '.tmp'); console.error('Provisoire de sauvegarde abandonné, effacé.'); } catch (e) {}
  /* Démarrages ratés de suite : au-delà du plafond, la sauvegarde est
     soupçonnée de faire tomber le serveur et n'est pas relue. Le compteur
     n'est augmenté qu'une fois le serveur à l'écoute (demarrageCompte) : un
     démarrage qui échoue avant (port encore pris pendant un déploiement)
     n'a rien à voir avec les salons et ne compte pas. */
  demarragesRates = lireCompteur();
  if (demarragesRates >= MAX_DEMARRAGES_RATES) {
    mettreDeCote(demarragesRates + ' démarrages de suite sans atteindre ' + Math.round(SAUVEGARDE_STABLE_MS / 1000) + ' s de marche');
    demarragesRates = 0;
  }
  let texte;
  try { texte = fs.readFileSync(SAUVEGARDE, 'utf8'); }
  catch (e) {
    if (e.code !== 'ENOENT') console.error('Sauvegarde des salons illisible (' + e.code + '), ignorée.');
    return;                                    /* pas de fichier : rien à reprendre */
  }
  let lu;
  try { lu = JSON.parse(texte); } catch (e) { console.error('Sauvegarde des salons illisible (tronquée ou abîmée), ignorée.'); mettreDeCote('illisible'); return; }
  /* La forme d'un salon est la même aux protocoles 1 et 2 : seule la version de la sauvegarde compte. */
  if (!lu || lu.version !== VERSION_SAUVEGARDE || (lu.protocole !== 1 && lu.protocole !== 2) || !Array.isArray(lu.salons)) {
    console.error('Sauvegarde des salons d’une autre version, ignorée.');
    mettreDeCote('autre version');
    return;
  }
  /* Une sauvegarde trop ancienne ne vaut plus rien : les joueurs sont partis. */
  if (typeof lu.ecritLe !== 'number' || Date.now() - lu.ecritLe > SALON_INACTIF_MS) {
    console.error('Sauvegarde des salons trop ancienne, ignorée.');
    return;
  }
  const maintenant = Date.now();
  let repris = 0;
  for (const s of lu.salons) {
    /* Chaque salon est vérifié seul : un salon abîmé n'empêche pas les autres. */
    try {
      if (!s || typeof s.code !== 'string' || !/^[A-Z0-9]{4,8}$/.test(s.code) || salons.has(s.code)) continue;
      const regles = propre(JEUX, s.jeu);
      if (!regles || salons.size >= MAX_SALONS) continue;
      if (!s.etat || typeof s.etat !== 'object' || !Array.isArray(s.etat.coups)) continue;
      if (!Array.isArray(s.joueurs) || !s.joueurs.length || s.joueurs.length > regles.joueurs) continue;
      const joueurs = s.joueurs.map((j) => ({ place: j.place, nom: nomPropre(j.nom, 'Joueur ' + j.place), jeton: j.jeton, conn: null }));
      if (joueurs.some((j) => (j.place !== 1 && j.place !== 2) || typeof j.jeton !== 'string' || j.jeton.length < 16)) continue;
      if (joueurs.length === 2 && joueurs[0].place === joueurs[1].place) continue;
      /* Un salon expiré au moment de la relecture n'est pas repris : le
         balayage l'aurait effacé si le serveur avait tourné. Une sauvegarde
         d'avant ce champ n'a pas « touche » : on prend l'heure d'écriture. */
      const touche = Math.min(maintenant, typeof s.touche === 'number' ? s.touche : lu.ecritLe);
      const ouvertLe = Number(s.ouvertLe) || maintenant;
      if (maintenant - touche > SALON_INACTIF_MS) continue;
      if (!s.complete && maintenant - ouvertLe > SALON_ORPHELIN_MS) continue;
      const score = s.score || {};
      const options = regles.normaliser(s.options);
      /* Validation structurelle : l'état doit avoir la forme exacte que ce
         serveur produit pour ce jeu, et ses vues doivent se calculer. */
      if (!etatValide(s.jeu, options, s.etat)) { console.error('Salon de la sauvegarde écarté : état de forme inattendue (' + s.code + ').'); continue; }
      const salon = {
        code: s.code, ip: String(s.ip || '?'), ouvertLe: ouvertLe, complete: !!s.complete,
        jeu: s.jeu, options: options, joueurs: joueurs,
        ouvreur: s.ouvreur === 2 ? 2 : 1,
        score: { 1: Number(score[1]) || 0, 2: Number(score[2]) || 0, nulles: Number(score.nulles) || 0 },
        etat: s.etat, manche: Number(s.manche) || 1,
        touche: touche
      };
      JSON.stringify(vueSalon(salon, 1)); JSON.stringify(vueSalon(salon, 2));
      salons.set(s.code, salon);
      repris++;
    } catch (e) { console.error('Salon de la sauvegarde écarté : ' + (e && e.message)); }
  }
  console.log(repris + ' salon(s) repris après redémarrage');
  /* Banc d'essai seulement : un salon dont un joueur s'appelle ainsi fait
     tomber le serveur peu après la relecture, comme le ferait un état
     empoisonné. Inerte sans JEUX_ESSAI=1. */
  if (process.env.JEUX_ESSAI === '1' && [...salons.values()].some((x) => x.joueurs.some((j) => j.nom === 'essai-panne-relue'))) {
    paniqueEssai = true;
  }
}

function joueurDe(salon, place) {
  return salon.joueurs.find((j) => j.place === place) || null;
}

function vueSalon(salon, pour) {
  const regles = JEUX[salon.jeu];
  return {
    type: 'etat',
    protocole: PROTOCOLE,
    code: salon.code,
    jeu: salon.jeu,
    nomJeu: regles.nom,
    options: salon.options,
    manche: salon.manche,
    score: salon.score,
    vous: pour,
    joueurs: [1, 2].map((p) => {
      const j = joueurDe(salon, p);
      return { place: p, nom: j ? j.nom : null, present: !!(j && j.conn && j.conn.ouverte) };
    }),
    /* Un jeu à information cachée fournit sa propre vue par joueur : envoyer
       l'état complet à tout le monde livrerait la flotte de l'adversaire. */
    partie: regles.vue ? regles.vue(salon.etat, pour) : {
      largeur: salon.etat.largeur,
      hauteur: salon.etat.hauteur,
      align: salon.etat.align,
      cases: salon.etat.cases,
      trait: salon.etat.trait,
      fini: salon.etat.fini,
      ligne: salon.etat.ligne,
      coups: salon.etat.coups.length
    }
  };
}

function diffuser(salon) {
  salon.touche = Date.now();
  salonModifie();
  for (const j of salon.joueurs) {
    if (j.conn && j.conn.ouverte) j.conn.envoyer(vueSalon(salon, j.place));
  }
}

function manchesuivante(salon) {
  const regles = JEUX[salon.jeu];
  salon.etat = regles.creer(salon.options, salon.ouvreur);
  salon.manche++;
}

function enregistrerFin(salon) {
  const fini = salon.etat.fini;
  if (!fini) return;
  if (fini === 3) { salon.score.nulles++; salon.ouvreur = 3 - salon.ouvreur; }
  else { salon.score[fini]++; salon.ouvreur = 3 - fini; }
}

/* ====================================================================== */
/* Sessions                                                               */
/* ====================================================================== */

/* ---- Qui parle ? ------------------------------------------------------ */

function ipNette(a) {
  a = String(a || '').trim();
  return a.indexOf('::ffff:') === 0 ? a.slice(7) : a;
}

/* L'adresse du joueur. Derrière nginx, toutes les connexions arrivent de
   127.0.0.1 : sans lire X-Real-IP, les plafonds « par IP » s'appliquaient au
   site entier. L'en-tête n'est cru que s'il vient d'un mandataire déclaré ;
   un client qui se connecte en direct ne peut pas se faire passer pour un autre.
   Une seule adresse valide est admise : vide, invalide ou multiple (deux
   en-têtes, une liste), l'en-tête est ignoré et l'adresse de la connexion
   compte. X-Forwarded-For n'est plus lu : nginx le transmet tel que le client
   l'a écrit (le bloc fourni ne le réécrit pas), et un X-Real-IP manquant
   laissait ainsi le client choisir son adresse. */
function ipClient(req) {
  const directe = ipNette(req.socket && req.socket.remoteAddress) || '?';
  if (PROXYS.indexOf(directe) < 0) return directe;
  const reelle = ipNette(req.headers['x-real-ip']);
  return net.isIP(reelle) ? reelle : directe;
}

/* Les plafonds portent sur le réseau : en IPv6 un abonné dispose d'un /64
   entier, compter par adresse ne limiterait rien. */
function cleReseau(ip) {
  if (!net.isIPv6(ip)) return ip;
  const moities = ip.split('::');
  const a = moities[0] ? moities[0].split(':') : [];
  const b = moities.length > 1 && moities[1] ? moities[1].split(':') : [];
  const groupes = moities.length > 1 ? a.concat(new Array(Math.max(0, 8 - a.length - b.length)).fill('0'), b) : a;
  return groupes.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(':') + '::/64';
}

const connexionsParReseau = new Map();  /* clé → nombre */

/* ---- Seaux à jetons ---------------------------------------------------- */

/* Un seau garde ses jetons (fractionnaires) et l'instant du dernier calcul ;
   il se remplit au fil du temps, jusqu'à sa capacité. */
function seauNeuf(regle, t) { return { jetons: regle.capacite, maj: t }; }
function remplir(seau, regle, t) {
  seau.jetons = Math.min(regle.capacite, seau.jetons + Math.max(0, t - seau.maj) / regle.recharge);
  seau.maj = t;
}
/* Millisecondes avant le prochain jeton entier ; 0 s'il y en a un. */
function attenteSeau(seau, regle, t) {
  if (!seau) return 0;
  remplir(seau, regle, t);
  return seau.jetons >= 1 ? 0 : Math.max(1, Math.ceil((1 - seau.jetons) * regle.recharge));
}

/* Un réseau n'a de seau que s'il a perdu un jeton : un seau plein n'a pas
   besoin d'exister. La table est bornée (le plus ancien sort) et le balayage
   retire les seaux redevenus pleins. */
const seauxReseau = new Map();   /* clé de réseau → seau */
function puiserReseau(cle, t) {
  let seau = seauxReseau.get(cle);
  if (seau) seauxReseau.delete(cle);     /* remis en queue : la table reste dans l'ordre d'usage */
  else seau = seauNeuf(SEAU_RESEAU, t);
  remplir(seau, SEAU_RESEAU, t);
  seau.jetons -= 1;
  seauxReseau.set(cle, seau);
  while (seauxReseau.size > MAX_SEAUX) seauxReseau.delete(seauxReseau.keys().next().value);
}

function attacher(conn) {
  let moi = null;   /* { salon, place, jeton } une fois dans un salon */
  const reseau = cleReseau(conn.ip);

  /* Un code en plus du message : le client n'a plus a deviner la nature d'une
     erreur en cherchant le mot « salon » dans une phrase francaise. */
  const erreur = (message, code) =>
    conn.envoyer({ type: 'erreur', message: message, code: code || 'AUTRE' });
  let fenetreDebut = Date.now(), fenetreMessages = 0;
  const seauConnexion = seauNeuf(SEAU_CONNEXION, Date.now());
  /* Une recherche infructueuse : un jeton de moins dans chaque seau. Les deux
     seaux viennent d'être remplis par attenteSeau, juste avant. */
  const puiser = (t) => { seauConnexion.jetons -= 1; puiserReseau(reseau, t); };
  const entrer = (salon, place, jeton) => {
    moi = { salon: salon, place: place, jeton: jeton };
    conn.sansSalonDepuis = 0;
    conn.envoyer({ type: 'salon', protocole: PROTOCOLE, code: salon.code, place: place, jeton: jeton, jeu: salon.jeu, options: salon.options });
    diffuser(salon);
  };

  const quitterPlace = () => {
    if (!moi) return;
    const j = joueurDe(moi.salon, moi.place);
    if (j && j.conn === conn) j.conn = null;
    diffuser(moi.salon);
  };

  conn.onFermeture = quitterPlace;

  /* Tout le traitement d'un message est enveloppé : un défaut sur une partie
     ne doit pas emporter le processus, donc tous les autres salons. */
  conn.onMessage = (texte) => {
    /* Une partie se joue à quelques messages par minute : une rafale est un automate. */
    const t = Date.now();
    if (t - fenetreDebut > FENETRE_MESSAGES_MS) { fenetreDebut = t; fenetreMessages = 0; }
    if (++fenetreMessages > MAX_MESSAGES_FENETRE) { conn.fermer(1008); return; }
    try { traiterMessage(texte); }
    catch (e) {
      console.error('Message rejeté après erreur interne : ' + (e && e.stack ? e.stack : e));
      try { erreur('Erreur interne.'); } catch (e2) {}
    }
  };

  function traiterMessage(texte) {
    let msg;
    try { msg = JSON.parse(texte); } catch (e) { return erreur('Message illisible.'); }
    if (!msg || typeof msg.type !== 'string') return erreur('Message incomplet.');

    /* Une page d'avant le protocole 2 n'est pas examinée plus loin : rien
       n'est créé, aucun code n'est regardé, aucun essai n'est compté. */
    if ((msg.type === 'creer' || msg.type === 'rejoindre' || msg.type === 'reprendre') &&
        !(typeof msg.protocole === 'number' && msg.protocole >= PROTOCOLE)) {
      return erreur('Le jeu a été mis à jour : rechargez la page pour continuer.', 'MISE_A_JOUR');
    }

    if (msg.type === 'creer') {
      if (moi) return erreur('Vous êtes déjà dans un salon.', 'DEJA_DANS_UN_SALON');
      if (!propre(JEUX, msg.jeu)) return erreur('Jeu inconnu.', 'JEU_INCONNU');
      let siens = 0;
      for (const s of salons.values()) if (s.ip === reseau) siens++;
      if (siens >= MAX_SALONS_PAR_IP) return erreur('Trop de salons ouverts depuis ce réseau.', 'TROP_DE_SALONS');
      const salon = creerSalon(msg.jeu, msg.options, reseau);
      if (!salon) return erreur('Impossible de créer un salon pour le moment.', 'SERVEUR_PLEIN');
      const jeton = jetonNeuf();
      salon.joueurs.push({ place: 1, nom: nomPropre(msg.nom, 'Joueur 1'), jeton: jeton, conn: conn });
      entrer(salon, 1, jeton);
      transition();                                /* D4 : création */
      return;
    }

    if (msg.type === 'rejoindre') {
      if (moi) return erreur('Vous êtes déjà dans un salon.', 'DEJA_DANS_UN_SALON');
      /* Un code tient sur quatre a six caracteres : sans plafond, on pouvait les
         essayer en rafale jusqu'a tomber sur un salon ouvert. Un seau vide
         (réseau ou connexion) : refus immédiat, le code n'est pas examiné. */
      const t = Date.now();
      const attente = Math.max(attenteSeau(seauxReseau.get(reseau), SEAU_RESEAU, t), attenteSeau(seauConnexion, SEAU_CONNEXION, t));
      if (attente > 0) {
        conn.envoyer({ type: 'erreur', code: 'TROP_DE_TENTATIVES', attente: attente,
          message: 'Trop d’essais, réessayez dans ' + Math.ceil(attente / 1000) + ' s.' });
        return;
      }
      /* D1 : chaque issue infructueuse ci-dessous coûte un jeton dans les deux
         seaux, avant de répondre. Un salon expiré (pas encore balayé) répond
         exactement comme un code inexistant. Complet et autre jeu gardent leur
         code, que les pages traduisent pour le joueur (lien d'invitation) :
         ils trahissent qu'un code existe, mais chaque essai se paie comme un
         code faux, et un seau vide arrête tout avant ce point. */
      const code = String(msg.code || '').toUpperCase().trim();
      const salon = salonVivant(code, t);
      if (!salon) {
        puiser(t);
        return erreur('Aucun salon ne porte ce code.', 'SALON_INCONNU');
      }
      /* Les codes sont communs a tous les jeux : sans ce controle, le Puissance 4
         pouvait rejoindre un salon de morpion et recevait un plateau dont il ne
         connaissait ni la taille ni les regles. */
      if (msg.jeu && msg.jeu !== salon.jeu) {
        puiser(t);
        return erreur('Ce code est celui d’une partie de ' + JEUX[salon.jeu].nom + '.', 'JEU_INCOMPATIBLE');
      }
      if (salon.joueurs.length >= JEUX[salon.jeu].joueurs) {
        puiser(t);
        return erreur('Ce salon est complet.', 'SALON_COMPLET');
      }
      const jeton = jetonNeuf();
      const place = joueurDe(salon, 1) ? 2 : 1;
      salon.joueurs.push({ place: place, nom: nomPropre(msg.nom, 'Joueur ' + place), jeton: jeton, conn: conn });
      if (salon.joueurs.length >= JEUX[salon.jeu].joueurs) salon.complete = true;
      entrer(salon, place, jeton);
      transition();                                /* D4 : début de partie */
      return;
    }

    if (msg.type === 'reprendre') {
      if (moi) return erreur('Vous êtes déjà dans un salon.', 'DEJA_DANS_UN_SALON');
      /* Une reprise ne coûte jamais de jeton : un jeton valide passe
         toujours, c'est un joueur qui retrouve sa partie. Le jeton fait
         128 bits : le laisser examiner ne rouvre aucun balayage. Un échec,
         quelle qu'en soit la cause (salon inconnu, autre jeu, jeton faux),
         reçoit la même réponse : rien n'apprend si le salon existe. */
      const code = String(msg.code || '').toUpperCase().trim();
      const salon = salonVivant(code, Date.now());
      const j = salon && typeof msg.jeton === 'string' && (!msg.jeu || msg.jeu === salon.jeu)
        ? salon.joueurs.find((x) => x.jeton === msg.jeton) : null;
      if (!j) return erreur('Cette partie n’est plus disponible.', 'REPRISE_IMPOSSIBLE');
      /* Le même jeton ouvert ailleurs (autre onglet, ancienne connexion) :
         l'ancienne est fermée avec 4001, que la page ne doit jamais
         reprendre d'elle-même — sinon deux onglets se la disputent sans fin. */
      if (j.conn && j.conn.ouverte && j.conn !== conn) j.conn.fermer(4001, 'remplacée');
      j.conn = conn;
      entrer(salon, j.place, j.jeton);
      return;
    }

    if (!moi) return erreur("Rejoignez d'abord un salon.");
    const salon = moi.salon;

    /* D2 — Une action n'est appliquée qu'une fois, dans la manche et l'état
       pour lesquels elle a été décidée. Le serveur reste le seul arbitre.
       - « manche » est OBLIGATOIRE sur « coup » et « nouvelle » : le numéro de
         la manche du dernier état reçu. Absent : MESSAGE_INCOMPLET ; présent
         mais différent (autre manche, autre type) : PERIME. Un coup ou une
         revanche partis pour la manche d'avant n'agissent jamais sur la
         suivante, et une revanche en double (les deux joueurs, ou un renvoi
         après reprise) ne saute pas une manche.
       - « numero » est OBLIGATOIRE sur un coup joué (case, colonne, tir) : le
         nombre de coups de la manche que la page connaît. Absent :
         MESSAGE_INCOMPLET ; différent de etat.coups.length : PERIME (coup
         renvoyé après reprise, déjà appliqué, ou page en retard d'un état).
       - La pose d'une flotte (bataille) n'a pas de « numero » obligatoire : la
         page actuelle n'en envoie pas, et elle n'en a pas besoin. Elle a lieu
         avant tout tir (coups = 0), une seule fois par joueur et par manche
         (« flotte déjà en place » sinon), et « manche » la rattache à la
         sienne. Si « numero » est présent, il doit valoir 0.
       Pourquoi pas d'identifiant d'action ni de version d'état : dans une
       manche, chaque coup appliqué augmente etat.coups.length de un, et toute
       autre transition (revanche, départ en pleine manche) change de manche.
       Le couple (manche, numero) désigne donc un seul état ; un message qui ne
       le porte pas exactement ne peut rien appliquer.
       Compatibilité : les pages du protocole 2 (morpion, puissance 4, bataille)
       envoient toujours « manche » avec coup et nouvelle dès le premier état,
       et « numero » avec chaque coup joué ; une page plus ancienne ne passe pas
       creer/rejoindre/reprendre (MISE_A_JOUR) et ne peut donc pas jouer. Le
       protocole reste 2. Les messages sont refusés sans pénalité : l'état à jour
       suit, la page continue. */
    if (msg.type === 'coup' || msg.type === 'nouvelle') {
      if (msg.manche === undefined) return erreur('Message incomplet (numéro de manche manquant) : rechargez la page.', 'MESSAGE_INCOMPLET');
      if (msg.manche !== salon.manche) return erreur('Ce message appartenait à une manche précédente.', 'PERIME');
    }

    if (msg.type === 'coup') {
      if (salon.joueurs.length < JEUX[salon.jeu].joueurs) return erreur("L'adversaire n'est pas encore là.", 'ADVERSAIRE_ABSENT');
      /* Coups numérotés (voir D2 ci-dessus) : un coup déjà joué ne s'applique
         jamais deux fois, même s'il revient quand c'est de nouveau le tour de
         son auteur. */
      const pose = !!(msg.coup && typeof msg.coup === 'object' && !Array.isArray(msg.coup));
      if (msg.numero === undefined && !pose) {
        return erreur('Message incomplet (numéro de coup manquant) : rechargez la page.', 'MESSAGE_INCOMPLET');
      }
      if (msg.numero !== undefined && msg.numero !== salon.etat.coups.length) {
        return erreur('Ce coup ne correspond plus à la partie : elle a déjà avancé.', 'PERIME');
      }
      const refus = JEUX[salon.jeu].jouer(salon.etat, moi.place, msg.coup);
      if (refus) return erreur(refus, 'COUP_REFUSE');
      enregistrerFin(salon);
      diffuser(salon);
      if (salon.etat.fini) transition();           /* D4 : fin de manche */
      return;
    }

    if (msg.type === 'nouvelle') {
      if (!salon.etat.fini) return erreur('La manche est encore en cours.');
      manchesuivante(salon);
      diffuser(salon);
      transition();                                /* D4 : revanche */
      return;
    }

    if (msg.type === 'quitter') {
      const s = moi.salon;
      const place = moi.place;
      const j = joueurDe(s, place);
      const adverse = joueurDe(s, 3 - place);

      /* Partir en pleine manche vaut forfait. Sans cela l'adversaire restait
         avec le trait sur une place vide, sans fin de manche possible, et le
         joueur suivant héritait du plateau à moitié joué. */
      if (!s.etat.fini && s.etat.coups.length && adverse) {
        s.etat.fini = 3 - place;
        s.etat.ligne = [];
        enregistrerFin(s);
      }

      if (j) {
        if (j.conn === conn) j.conn = null;
        s.joueurs = s.joueurs.filter((x) => x !== j);
      }
      /* Toute manche non finie repart à zéro quand un joueur s'en va, coups
         joués ou non. À la bataille navale, le placement ne compte aucun
         coup : la flotte du partant restait en place, son remplaçant en
         héritait sans pouvoir poser la sienne, et le partant en connaissait
         chaque case. */
      if (!s.etat.fini) manchesuivante(s);

      moi = null;
      /* On detache la place du joueur, mais pas le menage du registre des
         connexions : le mettre a null laissait la connexion fermee dans la
         liste jusqu'au prochain balayage de la sonde de vie. */
      conn.onFermeture = conn.menageRegistre || null;
      conn.sansSalonDepuis = Date.now();
      conn.envoyer({ type: 'parti' });
      if (!s.joueurs.length) salons.delete(s.code);
      else diffuser(s);
      transition();                                /* D4 : départ volontaire, fin de partie */
      return;
    }

    if (msg.type === 'ping') { conn.envoyer({ type: 'pong' }); return; }

    /* Banc d'essai seulement : provoque une exception hors de tout try, pour
       vérifier l'arrêt contrôlé. Inerte sans JEUX_ESSAI=1. */
    if (process.env.JEUX_ESSAI === '1' && msg.type === 'essai-panne') {
      setImmediate(() => { throw new Error('panne provoquée par le banc d’essai'); });
      return;
    }

    erreur('Type de message inconnu : ' + msg.type);
  }
}

/* ====================================================================== */
/* HTTP statique                                                          */
/* ====================================================================== */

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.md': 'text/plain; charset=utf-8'
};

/* Fichiers servis, gardés en mémoire avec leur empreinte et leur variante
   gzip : compresser une page de 30 Ko à chaque requête coûtait quelques
   millisecondes de calcul chaque fois. Une entrée vaut pour une version du
   fichier (date de modification et taille) ; le cache est borné en nombre
   et en octets, la plus anciennement servie sort la première. */
const MAX_CACHE_FICHIERS = reglage('MAX_CACHE_FICHIERS', 256);
const MAX_CACHE_OCTETS = reglage('MAX_CACHE_OCTETS', 64 * 1024 * 1024);
const cacheFichiers = new Map();   /* chemin réel → { chemin, version, contenu, empreinte, gz, attenteGz, octets } */
let octetsEnCache = 0;

function mettreEnCache(reel, entree) {
  const ancienne = cacheFichiers.get(reel);
  if (ancienne) { octetsEnCache -= ancienne.octets; cacheFichiers.delete(reel); }
  cacheFichiers.set(reel, entree);
  octetsEnCache += entree.octets;
  while (cacheFichiers.size > MAX_CACHE_FICHIERS || (octetsEnCache > MAX_CACHE_OCTETS && cacheFichiers.size > 1)) {
    const [k, v] = cacheFichiers.entries().next().value;
    cacheFichiers.delete(k); octetsEnCache -= v.octets;
  }
}

/* La variante gzip d'une entrée, calculée une seule fois même si plusieurs
   requêtes la demandent en même temps. Rappel : (erreur, tampon). */
function variantGzip(reel, entree, rappel) {
  if (entree.gz) { rappel(null, entree.gz); return; }
  if (entree.attenteGz) { entree.attenteGz.push(rappel); return; }
  entree.attenteGz = [rappel];
  zlib.gzip(entree.contenu, (err, serre) => {
    const attente = entree.attenteGz; entree.attenteGz = null;
    if (!err) {
      if (process.env.JEUX_ESSAI === '1') console.log('gzip calculé : ' + reel);
      entree.gz = serre;
      if (cacheFichiers.get(reel) === entree) { entree.octets += serre.length; octetsEnCache += serre.length; }
    }
    for (const f of attente) f(err, serre);
  });
}

function servirFichier(req, res) {
  /* Ce serveur ne fait que lire : toute autre méthode est refusée d'emblée. */
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end('Méthode non permise');
    return;
  }
  let chemin, suite = '';
  try {
    const adresse = new URL(req.url, 'http://local');
    chemin = decodeURIComponent(adresse.pathname);
    suite = adresse.search;
  } catch (e) { res.writeHead(400).end('Requête illisible'); return; }

  /* La page d'accueil et chaque jeu chargent leur manifeste, leur icône et
     leur service worker par des chemins relatifs : ils doivent être servis
     depuis leur dossier, barre finale comprise. Servir l'accueil à « / »
     envoyait ces trois requêtes à la racine, où rien ne répond ; et
     « /morpion » sans barre répondait 404. On renvoie donc vers l'adresse
     complète, paramètres conservés (un lien d'invitation en porte). */
  if (chemin === '/') { res.writeHead(302, { Location: '/site/' + suite }).end(); return; }
  if (/^\/[a-z0-9]+$/.test(chemin) && DOSSIERS_PUBLICS.includes(chemin.slice(1))) {
    res.writeHead(302, { Location: chemin + '/' + suite }).end();
    return;
  }

  if (chemin === '/sante') {
    res.writeHead(200, { 'Content-Type': TYPES['.json'] });
    /* « ok » dit seulement que le serveur répond ; `pret` dit s'il peut
       encore ouvrir un salon et accepter une connexion. */
    res.end(JSON.stringify({
      statut: 'ok',
      protocole: PROTOCOLE,
      pret: !arretEnCours && salons.size < MAX_SALONS && connexions.size < MAX_CONNEXIONS,
      salons: salons.size,
      joueurs: [...salons.values()].reduce((n, s) => n + s.joueurs.length, 0),
      connexions: connexions.size,
      seaux: seauxReseau.size,
      depuis: Math.round(process.uptime())
    }));
    return;
  }

  if (chemin.endsWith('/')) chemin += 'index.html';

  /* Un octet nul dans le chemin faisait lever fs.readFile de façon synchrone,
     hors du rappel : « GET /site/%00 » tuait le processus entier. */
  if (chemin.indexOf('\0') !== -1) { res.writeHead(400).end('Requête illisible'); return; }

  /* Chaque segment est examiné séparément. L'analyseur d'URL normalise bien
     « /site/../x », mais pas « /site/..%2fx » : la barre encodée n'était
     décodée qu'après, et le premier segment valait encore « site ». Tout le
     dépôt devenait alors lisible, deploy.sh et sa clé d'API comprises. */
  const segments = chemin.split('/').slice(1);
  const dossier = segments[0];
  if (!DOSSIERS_PUBLICS.includes(dossier)) { res.writeHead(404).end('Introuvable'); return; }
  for (const s of segments) {
    if (!s || s[0] === '.') { res.writeHead(404).end('Introuvable'); return; }
  }

  /* La cible doit rester dans le dossier public demandé, et non simplement
     sous la racine : c'est la frontière qui compte. */
  const base = path.join(RACINE, dossier);
  const cible = path.resolve(path.join(RACINE, chemin));
  if (cible !== base && !cible.startsWith(base + path.sep)) { res.writeHead(403).end('Interdit'); return; }

  /* Un lien symbolique déposé dans un dossier public sortirait de la
     frontière : on vérifie le chemin réel avant de servir. */
  /* Les deux rappels ci-dessous s'exécutent plus tard, hors de la garde qui
     entoure servirFichier : sans la leur, une exception y remontait jusqu'à
     l'arrêt contrôlé et emportait tous les salons pour un fichier mal lu. */
  const panneEssai = process.env.JEUX_ESSAI === '1' && suite === '?essai-panne-fichier';
  const secours = () => { try { if (!res.headersSent) res.writeHead(500); res.end(); } catch (e) {} };
  fs.realpath(cible, garde('http-fichier', (errReel, reel) => {
    if (errReel) { res.writeHead(404).end('Introuvable'); return; }
    if (reel !== base && !reel.startsWith(base + path.sep)) { res.writeHead(403).end('Interdit'); return; }
    fs.stat(reel, garde('http-fichier', (errStat, infos) => {
      /* Banc d'essai seulement : une exception dans ce rappel. Inerte sans JEUX_ESSAI=1. */
      if (panneEssai) throw new Error('panne de lecture provoquée par le banc d’essai');
      if (errStat || !infos.isFile()) { res.writeHead(404).end('Introuvable'); return; }
      const version = infos.mtimeMs + ':' + infos.size;
      const enCache = cacheFichiers.get(reel);
      if (enCache && enCache.version === version) {
        cacheFichiers.delete(reel); cacheFichiers.set(reel, enCache);    /* la plus récemment servie, en queue */
        repondre(enCache);
        return;
      }
      fs.readFile(reel, garde('http-fichier', (err, contenu) => {
        if (err) { res.writeHead(404).end('Introuvable'); return; }
        const entree = {
          chemin: reel, version: version, contenu: contenu, gz: null, attenteGz: null, octets: contenu.length,
          empreinte: crypto.createHash('sha1').update(contenu).digest('hex').slice(0, 20)
        };
        mettreEnCache(reel, entree);
        repondre(entree);
      }, secours));
    }, secours));
  }, secours));

  /* « no-cache » oblige le navigateur à redemander chaque page — c'est
     voulu, une correction doit arriver tout de suite — mais sans ETag il la
     retéléchargeait entière à chaque visite. Avec l'empreinte, une page
     inchangée coûte une réponse 304 sans corps. HEAD reçoit les en-têtes du
     GET, Content-Length compris, sans le corps. */
  function immuable(chemin) {
    return chemin.indexOf(path.sep + 'polices' + path.sep) >= 0 ||
      chemin.indexOf(path.sep + 'styles' + path.sep + 'v1' + path.sep) >= 0;
  }
  function repondre(entree) {
    const type = TYPES[path.extname(entree.chemin).toLowerCase()] || 'application/octet-stream';
    const veutGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
    const compresse = veutGzip && entree.contenu.length >= 1024 && /^(text\/|application\/(json|manifest\+json)|image\/svg)/.test(type);
    const entetes = {
      'Content-Type': type,
      /* Les pages doivent arriver à jour dès qu'elles changent ; une police
         porte sa version dans son nom, une image de style dans son dossier
         (styles/v1/…) : ni l'une ni l'autre ne change jamais sous ce nom. */
      'Cache-Control': immuable(entree.chemin) ? 'public, max-age=31536000, immutable' : 'no-cache',
      'ETag': '"' + entree.empreinte + (compresse ? '-gz' : '') + '"',
      'Vary': 'Accept-Encoding'
    };
    const connues = String(req.headers['if-none-match'] || '').split(',').map((e) => e.trim().replace(/^W\//, ''));
    if (connues.indexOf(entetes.ETag) >= 0) { res.writeHead(304, entetes).end(); return; }
    const envoyer = (corps) => {
      entetes['Content-Length'] = corps.length;
      res.writeHead(200, entetes);
      res.end(req.method === 'HEAD' ? undefined : corps);
    };
    if (!compresse) { envoyer(entree.contenu); return; }
    variantGzip(entree.chemin, entree, garde('http-fichier', (errGzip, serre) => {
      if (errGzip) { entetes.ETag = '"' + entree.empreinte + '"'; envoyer(entree.contenu); return; }
      entetes['Content-Encoding'] = 'gzip';
      envoyer(serre);
    }, secours));
  }
}

/* ====================================================================== */
/* Démarrage                                                              */
/* ====================================================================== */

const serveur = http.createServer(garde('http', servirFichier, (req, res) => {
  if (!res.headersSent) res.writeHead(500);
  res.end();
}));
const connexions = new Set();
let arretEnCours = false;

/* Une requête HTTP qui traîne ne garde pas sa socket : en-têtes en dix
   secondes, requête entière en quinze. */
serveur.headersTimeout = 10 * 1000;
serveur.requestTimeout = 15 * 1000;
serveur.keepAliveTimeout = 5 * 1000;

serveur.on('upgrade', garde('ouverture', (req, socket, premier) => {
  /* Sans ce gestionnaire, une erreur sur la socket refusée remonterait seule. */
  socket.on('error', () => { try { socket.destroy(); } catch (e) {} });

  const chemin = (req.url || '').split('?')[0];
  const clef = req.headers['sec-websocket-key'];
  /* Les valeurs d'en-tête HTTP sont insensibles à la casse : « Upgrade:
     WebSocket » est licite et était refusé. Connection et la version, elles,
     n'étaient pas vérifiées du tout. */
  const demande = String(req.headers.upgrade || '').toLowerCase();
  const liaison = String(req.headers.connection || '').toLowerCase()
    .split(',').map((s) => s.trim());
  const version = String(req.headers['sec-websocket-version'] || '');
  let clefOk = false;
  try { clefOk = typeof clef === 'string' && Buffer.from(clef.trim(), 'base64').length === 16; }
  catch (e) { clefOk = false; }

  if (chemin !== '/ws' || demande !== 'websocket' || !liaison.includes('upgrade') ||
      version !== '13' || !clefOk || req.method !== 'GET') {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }
  /* Un navigateur annonce toujours la page d'où part la connexion. Si ce
     n'est pas ce site (ni une origine déclarée), une page tierce essaie de se
     servir du serveur à travers ses visiteurs : refus. Un client sans en-tête
     Origin n'est pas un navigateur et n'est pas concerné. */
  const origine = req.headers.origin;
  if (origine !== undefined) {
    let hoteOrigine = null;
    try { hoteOrigine = new URL(String(origine)).host.toLowerCase(); } catch (e) { hoteOrigine = null; }
    const hote = String(req.headers.host || '').toLowerCase();
    if (!hoteOrigine || (hoteOrigine !== hote && ORIGINES.indexOf(hoteOrigine) < 0)) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
  }
  const ip = ipClient(req);
  const reseau = cleReseau(ip);
  if (arretEnCours || connexions.size >= MAX_CONNEXIONS ||
      (connexionsParReseau.get(reseau) || 0) >= MAX_CONNEXIONS_PAR_IP) {
    socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    return;
  }
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + clefDAcceptation(clef) + '\r\n\r\n'
  );

  const conn = new Connexion(socket);
  conn.ip = ip;
  connexions.add(conn);
  connexionsParReseau.set(reseau, (connexionsParReseau.get(reseau) || 0) + 1);
  conn.menageRegistre = () => {
    if (!connexions.delete(conn)) return;          /* une seule fois par connexion */
    const reste = (connexionsParReseau.get(reseau) || 1) - 1;
    if (reste > 0) connexionsParReseau.set(reseau, reste); else connexionsParReseau.delete(reseau);
  };
  attacher(conn);
  const apres = conn.onFermeture;
  conn.onFermeture = () => { conn.menageRegistre(); if (apres) apres(); };

  if (premier && premier.length) conn.recevoir(premier);
}, (req, socket) => { socket.destroy(); }));

/* Sondes de vie : une connexion muette est coupée au tour suivant. */
setInterval(garde('balayage', () => {
  for (const conn of connexions) {
    if (!conn.ouverte) { conn.menageRegistre(); continue; }
    if (!conn.vivante) { conn.terminer(); conn.menageRegistre(); continue; }
    conn.sonder();
  }
}), PING_MS).unref();

/* Ce qui est retenu trop longtemps est rendu : un message entamé et jamais
   fini, une connexion ouverte qui n'entre dans aucun salon, un seau de
   réseau redevenu plein. */
setInterval(garde('balayage', () => {
  const maintenant = Date.now();
  for (const conn of connexions) {
    if (!conn.ouverte) continue;
    if (conn.retientTrop(maintenant)) { conn.fermer(1008); continue; }
    if (conn.sansSalonDepuis && maintenant - conn.sansSalonDepuis > SANS_SALON_MS) conn.fermer(1001);
  }
  for (const [cle, seau] of seauxReseau) {
    remplir(seau, SEAU_RESEAU, maintenant);
    if (seau.jetons >= SEAU_RESEAU.capacite) seauxReseau.delete(cle);
  }
}), Math.min(5000, FRAGMENTS_MS)).unref();

/* Ménage des salons oubliés. Un salon que personne n'a jamais rejoint partait
   avec deux heures de sursis : il suffisait d'en ouvrir en série pour remplir
   la mémoire et épuiser l'espace des codes. */
setInterval(garde('balayage', () => {
  const maintenant = Date.now();
  for (const [code, salon] of salons) {
    if (salonExpire(salon, maintenant)) { salons.delete(code); salonModifie(); }
  }
}), 60 * 1000).unref();

/* D4 : écriture périodique des salons modifiés. */
if (SAUVEGARDE) setInterval(garde('sauvegarde', sauverSiModifie), SAUVEGARDE_MS).unref();

/* Dernier filet, derrière les gardes ci-dessus qui retiennent chaque erreur
   à son point d'entrée. Une exception qui échappe à tout a pu laisser un salon ou une connexion à
   moitié modifiés : continuer, c'est servir un état auquel on ne peut plus se
   fier. Le serveur la consigne, prévient les joueurs (1012, « redémarrage »),
   et s'arrête ; PM2 le relance. Les erreurs prévisibles, elles, sont traitées
   là où elles naissent : message par message, connexion par connexion. */
function arretControle(raison, e, code) {
  console.error(raison + (e ? ' : ' + (e && e.stack ? e.stack : e) : ''));
  if (arretEnCours) return;
  arretEnCours = true;
  try { serveur.close(); } catch (x) {}
  /* arrêt demandé seulement (code 0) : après une panne, on ne garde rien */
  if (code === 0) {
    try { const ligne = ecrireSalons(); if (ligne) console.log(ligne); } catch (x) { console.error('Salons non écrits : ' + (x && x.message)); }
    effacerCompteur();          /* arrêt demandé : ce démarrage n'a pas raté */
  }
  for (const conn of connexions) { try { conn.fermer(1012); } catch (x) {} }
  setTimeout(() => process.exit(code), 300);
}
process.on('uncaughtException', (e) => arretControle('Exception non rattrapée, arrêt', e, 1));
process.on('unhandledRejection', (e) => arretControle('Promesse rejetée sans gestionnaire, arrêt', e, 1));
process.on('SIGTERM', () => arretControle('Arrêt demandé (SIGTERM)', null, 0));
process.on('SIGINT', () => arretControle('Arrêt demandé (SIGINT)', null, 0));

/* Le serveur n'écoute que la boucle locale : c'est nginx qui reçoit le public,
   en HTTPS. Sans adresse, Node écoute toutes les interfaces et le port restait
   joignable en clair, en contournant le mandataire. JEUX_HOTE rouvre l'écoute
   pour qui sert sans mandataire (0.0.0.0, ou :: pour IPv4 et IPv6). */
const HOTE = process.env.JEUX_HOTE || '127.0.0.1';
try { relireSalons(); } catch (e) { console.error('Sauvegarde des salons non relue : ' + (e && e.message)); }
serveur.listen(PORT, HOTE, () => {
  demarrageCompte();
  console.log('Serveur de jeu à l\'écoute sur le port ' + PORT + ' (' + HOTE + ')');
  console.log('Dossier servi : ' + RACINE);
});

module.exports = { serveur, salons, JEUX };
