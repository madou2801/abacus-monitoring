/*
 * Serveur de jeu en ligne — salons, parties 1 contre 1, reprise après coupure.
 *
 * Aucune dépendance : le protocole WebSocket (RFC 6455) est implémenté ici même,
 * pour que le déploiement reste un copier-coller de fichier et un PM2, comme
 * health-server.js, sans npm install sur le VPS.
 *
 *   JEUX_PORT    port d'écoute (3860 par défaut)
 *   JEUX_RACINE  dossier servi en statique (le dépôt par défaut)
 */

'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.JEUX_PORT || 3860);
const RACINE = path.resolve(process.env.JEUX_RACINE || path.join(__dirname, '..'));

/* Dossiers servis en statique. Tout le reste du dépôt reste invisible. */
const DOSSIERS_PUBLICS = ['site', 'solitaire', 'puissance4', 'morpion', 'taupes', 'bataille', 'taquin', 'memory', 'awale', 'mots', 'dames'];

const MAX_MESSAGE = 64 * 1024;
const SALON_INACTIF_MS = 2 * 60 * 60 * 1000;   /* deux heures sans un mot : le salon s'efface */
const PING_MS = 25 * 1000;

/* Bornes. Sans elles, une seule connexion suffit à épuiser la mémoire : un
   message fragmenté en trames vides ne déclenche jamais MAX_MESSAGE, et
   2,3 Mio sur le fil faisaient gonfler le serveur de 32 Mio — mesuré. */
const MAX_FRAGMENTS = 64;
const MAX_TAMPON_SORTIE = 1024 * 1024;
const MAX_CONNEXIONS = 500;
const MAX_SALONS = 2000;
const MAX_SALONS_PAR_IP = 20;
/* Un salon que personne n'a jamais rejoint ne mérite pas deux heures. */
const SALON_ORPHELIN_MS = 10 * 60 * 1000;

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

class Connexion {
  constructor(socket) {
    this.socket = socket;
    this.tampon = Buffer.alloc(0);
    this.fragments = [];
    this.tailleFragments = 0;
    this.opFragment = 0;
    this.ouverte = true;
    this.vivante = true;
    this.onMessage = null;
    this.onFermeture = null;

    socket.setNoDelay(true);
    socket.on('data', (bloc) => this.recevoir(bloc));
    socket.on('error', () => this.terminer());
    socket.on('close', () => this.terminer());
  }

  recevoir(bloc) {
    if (!this.ouverte) return;
    this.tampon = Buffer.concat([this.tampon, bloc]);
    for (;;) {
      const trame = this.lireTrame();
      if (!trame) break;
      this.traiter(trame);
      if (!this.ouverte) break;
    }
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

    if (taille === 126) {
      if (b.length < i + 2) return null;
      taille = b.readUInt16BE(i); i += 2;
    } else if (taille === 127) {
      if (b.length < i + 8) return null;
      const grand = b.readBigUInt64BE(i);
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
    if (op !== 0x1) return;          /* binaire : ce serveur n'en attend pas */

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

  fermer(code) {
    if (!this.ouverte) return;
    const charge = Buffer.alloc(2);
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
const salons = new Map();

function codeNeuf() {
  for (let essai = 0; essai < 200; essai++) {
    let code = '';
    const octets = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) code += ALPHABET[octets[i] % ALPHABET.length];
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

function joueurDe(salon, place) {
  return salon.joueurs.find((j) => j.place === place) || null;
}

function vueSalon(salon, pour) {
  const regles = JEUX[salon.jeu];
  return {
    type: 'etat',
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

function attacher(conn) {
  let moi = null;   /* { salon, place, jeton } une fois dans un salon */

  /* Un code en plus du message : le client n'a plus a deviner la nature d'une
     erreur en cherchant le mot « salon » dans une phrase francaise. */
  const erreur = (message, code) =>
    conn.envoyer({ type: 'erreur', message: message, code: code || 'AUTRE' });
  let essaisSalon = 0;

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

    if (msg.type === 'creer') {
      if (moi) return erreur('Vous êtes déjà dans un salon.', 'DEJA_DANS_UN_SALON');
      if (!propre(JEUX, msg.jeu)) return erreur('Jeu inconnu.', 'JEU_INCONNU');
      let siens = 0;
      for (const s of salons.values()) if (s.ip === conn.ip) siens++;
      if (siens >= MAX_SALONS_PAR_IP) return erreur('Trop de salons ouverts depuis cet appareil.');
      const salon = creerSalon(msg.jeu, msg.options, conn.ip);
      if (!salon) return erreur('Impossible de créer un salon pour le moment.');
      const jeton = jetonNeuf();
      salon.joueurs.push({ place: 1, nom: nomPropre(msg.nom, 'Joueur 1'), jeton: jeton, conn: conn });
      moi = { salon: salon, place: 1, jeton: jeton };
      conn.envoyer({ type: 'salon', code: salon.code, place: 1, jeton: jeton, jeu: salon.jeu, options: salon.options });
      diffuser(salon);
      return;
    }

    if (msg.type === 'rejoindre') {
      if (moi) return erreur('Vous êtes déjà dans un salon.', 'DEJA_DANS_UN_SALON');
      /* Un code tient sur quatre caracteres : sans plafond, une connexion
         pouvait les essayer en rafale jusqu'a tomber sur un salon ouvert. */
      if (++essaisSalon > 20) { conn.fermer(1008); return; }
      const code = String(msg.code || '').toUpperCase().trim();
      const salon = salons.get(code);
      if (!salon) return erreur('Aucun salon ne porte ce code.', 'SALON_INCONNU');
      /* Les codes sont communs a tous les jeux : sans ce controle, le Puissance 4
         pouvait rejoindre un salon de morpion et recevait un plateau dont il ne
         connaissait ni la taille ni les regles. */
      if (msg.jeu && msg.jeu !== salon.jeu) {
        return erreur('Ce code est celui d’une partie de ' + JEUX[salon.jeu].nom + '.', 'JEU_INCOMPATIBLE');
      }
      if (salon.joueurs.length >= JEUX[salon.jeu].joueurs) return erreur('Ce salon est complet.', 'SALON_COMPLET');
      essaisSalon = 0;
      const jeton = jetonNeuf();
      const place = joueurDe(salon, 1) ? 2 : 1;
      salon.joueurs.push({ place: place, nom: nomPropre(msg.nom, 'Joueur ' + place), jeton: jeton, conn: conn });
      if (salon.joueurs.length >= JEUX[salon.jeu].joueurs) salon.complete = true;
      moi = { salon: salon, place: place, jeton: jeton };
      conn.envoyer({ type: 'salon', code: salon.code, place: place, jeton: jeton, jeu: salon.jeu, options: salon.options });
      diffuser(salon);
      return;
    }

    if (msg.type === 'reprendre') {
      if (moi) return erreur('Vous êtes déjà dans un salon.', 'DEJA_DANS_UN_SALON');
      if (++essaisSalon > 20) { conn.fermer(1008); return; }
      const code = String(msg.code || '').toUpperCase().trim();
      const salon = salons.get(code);
      if (!salon) return erreur('Ce salon n’existe plus.', 'SALON_EXPIRE');
      if (msg.jeu && msg.jeu !== salon.jeu) {
        return erreur('Ce code est celui d’une partie de ' + JEUX[salon.jeu].nom + '.', 'JEU_INCOMPATIBLE');
      }
      const j = salon.joueurs.find((x) => x.jeton === msg.jeton);
      if (!j) return erreur('Place introuvable dans ce salon.', 'JETON_INVALIDE');
      essaisSalon = 0;
      if (j.conn && j.conn.ouverte && j.conn !== conn) j.conn.fermer(1000);
      j.conn = conn;
      moi = { salon: salon, place: j.place, jeton: j.jeton };
      conn.envoyer({ type: 'salon', code: salon.code, place: j.place, jeton: j.jeton, jeu: salon.jeu, options: salon.options });
      diffuser(salon);
      return;
    }

    if (!moi) return erreur("Rejoignez d'abord un salon.");
    const salon = moi.salon;

    if (msg.type === 'coup') {
      if (salon.joueurs.length < JEUX[salon.jeu].joueurs) return erreur("L'adversaire n'est pas encore là.");
      const refus = JEUX[salon.jeu].jouer(salon.etat, moi.place, msg.coup);
      if (refus) return erreur(refus);
      enregistrerFin(salon);
      diffuser(salon);
      return;
    }

    if (msg.type === 'nouvelle') {
      if (!salon.etat.fini) return erreur('La manche est encore en cours.');
      manchesuivante(salon);
      diffuser(salon);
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
      /* Manche entamée et personne pour la remporter : on repart à zéro. */
      if (!s.etat.fini && s.etat.coups.length) manchesuivante(s);

      moi = null;
      /* On detache la place du joueur, mais pas le menage du registre des
         connexions : le mettre a null laissait la connexion fermee dans la
         liste jusqu'au prochain balayage de la sonde de vie. */
      conn.onFermeture = conn.menageRegistre || null;
      essaisSalon = 0;
      conn.envoyer({ type: 'parti' });
      if (!s.joueurs.length) salons.delete(s.code);
      else diffuser(s);
      return;
    }

    if (msg.type === 'ping') { conn.envoyer({ type: 'pong' }); return; }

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
  '.md': 'text/plain; charset=utf-8'
};

function servirFichier(req, res) {
  let chemin;
  try { chemin = decodeURIComponent(new URL(req.url, 'http://local').pathname); }
  catch (e) { res.writeHead(400).end('Requête illisible'); return; }

  if (chemin === '/') chemin = '/site/index.html';

  if (chemin === '/sante') {
    res.writeHead(200, { 'Content-Type': TYPES['.json'] });
    res.end(JSON.stringify({
      statut: 'ok',
      salons: salons.size,
      joueurs: [...salons.values()].reduce((n, s) => n + s.joueurs.length, 0),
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
  fs.realpath(cible, (errReel, reel) => {
    if (errReel) { res.writeHead(404).end('Introuvable'); return; }
    if (reel !== base && !reel.startsWith(base + path.sep)) { res.writeHead(403).end('Interdit'); return; }
    fs.readFile(reel, (err, contenu) => {
      if (err) { res.writeHead(404).end('Introuvable'); return; }
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(reel).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(contenu);
    });
  });
}

/* ====================================================================== */
/* Démarrage                                                              */
/* ====================================================================== */

const serveur = http.createServer(servirFichier);
const connexions = new Set();

serveur.on('upgrade', (req, socket, premier) => {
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
      version !== '13' || !clefOk) {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }
  if (connexions.size >= MAX_CONNEXIONS) {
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
  conn.ip = (req.socket && req.socket.remoteAddress) || '?';
  connexions.add(conn);
  conn.menageRegistre = () => connexions.delete(conn);
  attacher(conn);
  const apres = conn.onFermeture;
  conn.onFermeture = () => { conn.menageRegistre(); if (apres) apres(); };

  if (premier && premier.length) conn.recevoir(premier);
});

/* Sondes de vie : une connexion muette est coupée au tour suivant. */
setInterval(() => {
  for (const conn of connexions) {
    if (!conn.ouverte) { connexions.delete(conn); continue; }
    if (!conn.vivante) { conn.terminer(); connexions.delete(conn); continue; }
    conn.sonder();
  }
}, PING_MS).unref();

/* Ménage des salons oubliés. Un salon que personne n'a jamais rejoint partait
   avec deux heures de sursis : il suffisait d'en ouvrir en série pour remplir
   la mémoire et épuiser l'espace des codes. */
setInterval(() => {
  const maintenant = Date.now();
  const limite = maintenant - SALON_INACTIF_MS;
  const limiteOrpheline = maintenant - SALON_ORPHELIN_MS;
  for (const [code, salon] of salons) {
    const quelquUn = salon.joueurs.some((j) => j.conn && j.conn.ouverte);
    if (quelquUn) continue;
    if (salon.touche < limite) { salons.delete(code); continue; }
    if (!salon.complete && salon.ouvertLe < limiteOrpheline) salons.delete(code);
  }
}, 60 * 1000).unref();

/* Dernier recours : si une exception échappe malgré tout, le serveur la
   consigne et continue de servir les autres salons plutôt que de disparaître. */
process.on('uncaughtException', (e) => {
  console.error('Exception non rattrapée : ' + (e && e.stack ? e.stack : e));
});

serveur.listen(PORT, () => {
  console.log('Serveur de jeu à l\'écoute sur le port ' + PORT);
  console.log('Dossier servi : ' + RACINE);
});

module.exports = { serveur, salons, JEUX };
