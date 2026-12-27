/*
 * Scénarios du banc « distance » (voir distance-banc.js), communs au morpion,
 * au Puissance 4 et à la bataille navale. Chaque scénario porte le nom du
 * point décidé par le propriétaire (D2, D3, 12.1 → P121, 12.2 → P122, 12.3 → P123).
 */
'use strict';
const { pause } = require('./distance-banc');

/* Un message d'action (coup, pose de flotte, nouvelle manche) est-il complet ?
   « manche » et « numero » doivent être ceux du dernier état reçu par la page
   avant l'envoi, sur n'importe laquelle de ses sockets. */
function verifierActions(T, page) {
  const fautes = [];
  const actions = T.envois(page).filter((m) => m.type === 'coup' || m.type === 'nouvelle');
  for (const a of actions) {
    const avant = page.__d.recus.filter((m) => m.type === 'etat' && m.__n < a.__n);
    const e = avant[avant.length - 1];
    const resume = a.type + (a.coup && typeof a.coup === 'object' ? '(flotte)' : '') + ' manche=' + a.manche + ' numero=' + a.numero;
    if (typeof a.manche !== 'number' || typeof a.numero !== 'number') { fautes.push(resume + ' INCOMPLET'); continue; }
    if (!e) { fautes.push(resume + ' sans état reçu avant'); continue; }
    if (a.manche !== e.manche || a.numero !== e.partie.coups) fautes.push(resume + ' ≠ état reçu (manche ' + e.manche + ', coups ' + e.partie.coups + ')');
  }
  return { actions, fautes };
}

/* Attend que les deux pages aient reçu un état qui satisfait « pred ». */
async function etatsVus(T, pages, pred, ms) {
  return T.attendre(() => pages.every((p) => { const e = T.dernierEtat(p); return e && pred(e); }), ms || 6000);
}

/* Les deux pages sont-elles de nouveau assises (après coupure ou rechargement) ? */
async function rassis(T, pages, avant, ms) {
  return T.attendre(() => pages.every((p, i) => T.recus(p, 'salon').length > avant[i] &&
    (T.dernierEtat(p) || {}).joueurs && T.dernierEtat(p).joueurs.every((j) => j.present)), ms || 8000);
}

/* Bataille : les deux placent au hasard et valident. */
async function placerFlottes(T, pages) {
  for (const p of pages) {
    await p.click('#btnHasard');
    await p.click('#btnPret');
  }
  return etatsVus(T, pages, (e) => e.partie.phase === 'bataille');
}

/* Bataille : A (place 1, au trait) coule la flotte de B ; B tire de 0 en 0+n. */
async function batailleJusquaLaFin(T, A, B) {
  const cibles = (await B.evaluate(() => window.__bataille.etat().flottes[2])).reduce((t, n) => t.concat(n.cases), []);
  let iA = 0, iB = 0;
  for (let tour = 0; tour < 80; tour++) {
    const e = T.dernierEtat(A);
    if (e.partie.fini) return true;
    const coups = e.partie.coups;
    if (e.partie.trait === 1) await T.G.jouer(A, cibles[iA++]);
    else {
      const deja = T.dernierEtat(B).partie.mesTirs;
      while (deja[iB]) iB++;
      await T.G.jouer(B, iB++);
    }
    await etatsVus(T, [A, B], (x) => x.partie.coups > coups || x.partie.fini);
  }
  return !!T.dernierEtat(A).partie.fini;
}

/* Morpion, Puissance 4 : joue la suite « coups » à partir du rang « de », la
   place 1 aux rangs pairs. */
async function jouerSuite(T, A, B, coups, de, jusqua) {
  for (let k = de; k < jusqua; k++) {
    const qui = k % 2 === 0 ? A : B;
    await T.G.jouer(qui, coups[k]);
    await etatsVus(T, [A, B], (e) => e.partie.coups > k || e.partie.fini);
  }
}

function scenarios(jeu) {
  const S = {};

  /* ------------------------------------------------------------------ */
  /* D2 — « manche » et « numero » dans chaque action, y compris après une
     reconnexion, après un rechargement, et pour la pose de flotte.      */
  /* ------------------------------------------------------------------ */
  S.D2 = async ({ T, dire, rel }) => {
    const { A, B } = await T.salonADeux(rel.port);
    /* coupure franche avant toute action : les deux pages se reconnectent seules */
    let avant = [T.recus(A, 'salon').length, T.recus(B, 'salon').length];
    rel.couper();
    await pause(300);
    await T.visible(A); await T.visible(B);
    const r1 = await rassis(T, [A, B], avant);
    dire(!!r1, 'D2-a reconnexion automatique après coupure : ' + A.__d.ouvertes + ' et ' + B.__d.ouvertes + ' socket(s)');

    let fini;
    if (jeu === 'bataille') {
      const place = await placerFlottes(T, [A, B]);
      dire(!!place, 'D2-b flottes posées après la reconnexion, phase ' + (T.dernierEtat(A) || {}).partie.phase);
      fini = await batailleJusquaLaFin(T, A, B);
    } else {
      await jouerSuite(T, A, B, T.G.gain, 0, 2);
      avant = [T.recus(A, 'salon').length, T.recus(B, 'salon').length];
      rel.couper();
      await pause(300);
      await T.visible(A); await T.visible(B);
      await rassis(T, [A, B], avant);
      await jouerSuite(T, A, B, T.G.gain, 2, T.G.gain.length);
      fini = (T.dernierEtat(A) || {}).partie.fini;
    }
    dire(fini === 1 || fini === true, 'D2-c manche 1 jouée jusqu’au bout (' + (fini ? 'finie' : 'NON finie') + ')');

    /* nouvelle manche demandée par A */
    await A.evaluate((sel) => document.querySelector(sel).click(), T.G.nouvelle);
    const m2 = await etatsVus(T, [A, B], (e) => e.manche === 2);
    dire(!!m2, 'D2-d « nouvelle » acceptée : manche ' + (T.dernierEtat(A) || {}).manche);

    /* rechargement de A (reprise au chargement), puis une action de chacun */
    avant = [T.recus(A, 'salon').length, T.recus(B, 'salon').length];
    const salonsA = T.recus(A, 'salon').length;
    await A.reload();
    await T.attendre(() => T.recus(A, 'salon').length > salonsA && T.dernierEtat(A).__n > T.recus(A, 'salon').slice(-1)[0].__n);
    await etatsVus(T, [A, B], (e) => e.joueurs.every((j) => j.present));
    if (jeu === 'bataille') {
      await placerFlottes(T, [A, B]);
    } else {
      /* manche 2 : la place 2 ouvre (le perdant) */
      await T.G.jouer(B, jeu === 'morpion' ? 4 : 3);
      await etatsVus(T, [A, B], (e) => e.manche === 2 && e.partie.coups === 1);
      await T.G.jouer(A, jeu === 'morpion' ? 0 : 2);
      await etatsVus(T, [A, B], (e) => e.manche === 2 && e.partie.coups === 2);
    }
    for (const [nom, p] of [['A', A], ['B', B]]) {
      const v = verifierActions(T, p);
      const types = v.actions.map((a) => a.type + (a.coup && typeof a.coup === 'object' ? '(flotte)' : '')).join(',');
      dire(v.actions.length > 0 && v.fautes.length === 0,
        'D2-e page ' + nom + ' : ' + v.actions.length + ' action(s) envoyée(s) [' + types + '] — ' +
        (v.fautes.length ? 'FAUTES : ' + v.fautes.join(' ; ') : 'toutes portent manche et numero du dernier état reçu'));
    }
    const nouvelles = T.envois(A, 'nouvelle').length;
    const poses = T.envois(A, 'coup').filter((m) => m.coup && typeof m.coup === 'object').length;
    dire(nouvelles === 1 && (jeu !== 'bataille' || poses === 2),
      'D2-f couverture : ' + nouvelles + ' « nouvelle » envoyée par A' + (jeu === 'bataille' ? ', ' + poses + ' pose(s) de flotte (attendu 2 : après reconnexion, après rechargement)' : ''));
  };

  /* ------------------------------------------------------------------ */
  /* D3 — compatibilité du protocole : même règle dans les trois jeux.
     Nouvelle page × VRAI serveur du commit 7749f73 (protocole 1) : on joue,
     de bout en bout, avec une note ; nouvelle page × serveur actuel : pas
     de note. (Refus MISE_A_JOUR et ancienne page en cache : bancs
     arbitrages P1, serveurs simulés.)                                     */
  /* ------------------------------------------------------------------ */
  const noteDe = (page) => page.evaluate(() => { const e = document.getElementById('noteServeur'); return e && !e.hidden ? e.textContent.trim() : ''; });
  S.D3 = async ({ T, dire, rel, lancerAncienServeur, portRelais }) => {
    const anc = await lancerAncienServeur(portRelais + 20);
    try {
      const { A, B, code } = await T.salonADeux(anc.port);
      const NOTE = 'Le serveur de jeu n’est pas encore à jour.';
      for (const [nom, p] of [['A', A], ['B', B]]) {
        const pan = await T.panneau(p), note = await noteDe(p), e = T.dernierEtat(p);
        dire(!!e && e.protocole === 1 && e.joueurs.every((j) => j.present) && !pan.ouvert && note === NOTE && T.envois(p, 'quitter').length === 0,
          'D3-a ancien serveur (protocole ' + (e ? e.protocole : '?') + '), page ' + nom + (nom === 'A' ? ' crée' : ' rejoint') + ' le salon ' + code + ' : ' +
          (pan.ouvert ? 'panneau « ' + pan.titre + ' » ' + JSON.stringify(pan.boutons) : 'en jeu') + ', note « ' + note + ' », ' + T.envois(p, 'quitter').length + ' « quitter »');
      }
      let fini;
      if (jeu === 'bataille') {
        await placerFlottes(T, [A, B]);
        fini = await batailleJusquaLaFin(T, A, B);
      } else {
        await jouerSuite(T, A, B, T.G.gain, 0, T.G.gain.length);
        fini = (T.dernierEtat(A) || {}).partie.fini;
      }
      const sc = (T.dernierEtat(B) || {}).score || {};
      dire(!!fini && sc[1] === 1, 'D3-b ancien serveur : manche jouée jusqu’au bout, score vu par B ' + JSON.stringify(sc));
      await A.evaluate((sel) => document.querySelector(sel).click(), T.G.nouvelle);
      const m2 = await etatsVus(T, [A, B], (e) => e.manche === 2);
      dire(!!m2, 'D3-c ancien serveur : nouvelle manche acceptée (manche ' + (T.dernierEtat(A) || {}).manche + ')');
      const s0 = T.recus(A, 'salon').length;
      await A.reload();
      const repris = await T.attendre(() => T.recus(A, 'salon').length > s0);
      await etatsVus(T, [A, B], (e) => e.joueurs.every((j) => j.present));
      const panR = await T.panneau(A), noteR = await noteDe(A), mem = await T.salonMemorise(A);
      dire(!!repris && (!panR.ouvert || /attente|Flotte en place/i.test(panR.titre)) && noteR === NOTE && mem && mem.code === code,
        'D3-d ancien serveur : rechargement de A, reprise ' + (repris ? 'acceptée' : 'REFUSÉE') + ', ' + (panR.ouvert ? 'panneau « ' + panR.titre + ' »' : 'en jeu') +
        ', note « ' + noteR + ' », place mémorisée ' + (mem ? mem.code : 'aucune'));
      /* les modes locaux restent disponibles, la note disparaît hors ligne */
      await A.selectOption(T.G.selMode, T.G.local);
      await T.pause(200);
      const panL = await T.panneau(A), noteL = await noteDe(A);
      dire(!panL.ouvert && noteL === '', 'D3-e retour au jeu local : ' + (panL.ouvert ? 'panneau « ' + panL.titre + ' »' : 'jeu local ouvert') + ', note ' + (noteL ? '« ' + noteL + ' » ENCORE visible' : 'masquée'));
    } finally {
      await T.fermerTout();
      await anc.arreter();
    }
    /* serveur à jour : aucune note */
    const { A } = await T.salonADeux(rel.port);
    const e = T.dernierEtat(A), n = await noteDe(A);
    dire(!!e && e.protocole === 2 && n === '', 'D3-f serveur actuel (protocole ' + (e ? e.protocole : '?') + ') : note ' + (n ? '« ' + n + ' » AFFICHÉE' : 'absente'));
  };

  /* ------------------------------------------------------------------ */
  /* 12.1 — places fantômes : l'ancien siège est rendu quand on suit une
     invitation, mais seulement après l'entrée réussie dans le nouveau
     salon ; une invitation refusée ne fait pas perdre la partie ; changer
     de mode connexion coupée rend aussi la place.                       */
  /* ------------------------------------------------------------------ */
  /* B voit-il la place p vide (le joueur parti, pas seulement absent) ? */
  const placeVide = (T, page, p) => { const e = T.dernierEtat(page); const j = e && e.joueurs.find((x) => x.place === p); return !!(j && j.nom === null); };
  const premierEtatOu = (T, page, pred) => page.__d.recus.find((m) => m.type === 'etat' && pred(m)) || null;
  async function salonEntame(T, port) {
    const r = await T.salonADeux(port);
    if (jeu !== 'bataille') {
      await T.G.jouer(r.A, T.G.gain[0]);
      await etatsVus(T, [r.A, r.B], (e) => e.partie.coups === 1);
    }
    return r;
  }
  async function suivreInvitation(T, A, port, code) {
    const n0 = A.__d.ouvertes;
    await A.goto(T.url(port, '?salon=' + code));
    await T.jusqua(A, () => !document.getElementById('panneau').hidden);
    const pan = await T.panneau(A);
    const oui = pan.boutons.find((b) => /^Rejoindre/.test(b));
    const clic = oui ? await T.cliquer(A, oui) : false;
    return { pan, oui, clic, n0 };
  }

  S.P121 = async ({ T, dire, rel }) => {
    /* a) invitation valide */
    const { A, B, code: VIEUX } = await salonEntame(T, rel.port);
    const C = await T.ouvrir(rel.port);
    const NEUF = await T.creer(C);
    const inv = await suivreInvitation(T, A, rel.port, NEUF);
    const entre = await T.attendre(() => T.recus(A, 'salon').find((m) => m.code === NEUF), 5000);
    const libre = await T.attendre(() => placeVide(T, B, 1), 5000);
    const vu = premierEtatOu(T, B, (e) => { const j = e.joueurs.find((x) => x.place === 1); return j && j.nom === null; });
    const mem = await T.salonMemorise(A);
    dire(inv.clic && !!entre && !!libre && !!vu && vu.__t >= entre.__t && mem && mem.code === NEUF,
      'P121-a place tenue dans ' + VIEUX + ', lien vers ' + NEUF + ' : confirmation « ' + inv.pan.titre + ' » [' + inv.pan.boutons.join(' | ') + '] ; ' +
      'entrée dans ' + NEUF + ' ' + (entre ? 'faite' : 'NON faite') + ' ; ancien siège ' + (libre ? 'rendu (B voit la place 1 vide)' : 'ENCORE OCCUPÉ') +
      (vu && entre ? ', ' + (vu.__t >= entre.__t ? 'après' : 'AVANT') + ' l’entrée dans le nouveau' : '') + ' ; place mémorisée ' + (mem ? mem.code : 'aucune'));
    await T.fermerTout();

    /* b) invitation refusée (code faux ou expiré, salon complet, autre jeu) :
          la partie en cours reprend, rien n'est rendu */
    const cas = [['code inconnu (salon expiré ou code faux)', async () => 'ZZZZZZ'],
      ['salon complet', async () => (await T.salonADeux(rel.port)).code],
      ['autre jeu', async () => { const X = await T.ouvrir(rel.port, { dossier: T.G.autre }); return T.creer(X); }]];
    for (const [nom, fabriquer] of cas) {
      const r = await salonEntame(T, rel.port);
      const code = await fabriquer();
      const i2 = await suivreInvitation(T, r.A, rel.port, code);
      /* repris : B voit de nouveau A présent à sa place (une connexion jetable
         qui rend la place ne compte pas : elle repart aussitôt) */
      const present = () => { const e = T.dernierEtat(r.B); const j = e && e.joueurs.find((x) => x.place === 1); return !!(j && j.nom !== null && j.present); };
      await pause(800);
      const repris = await T.attendre(present, 6000);
      await pause(600);
      const occupe = !placeVide(T, r.B, 1) && present();
      const m2 = await T.salonMemorise(r.A), dit = await T.annonce(r.A), pan = await T.panneau(r.A);
      const coups = jeu === 'bataille' ? null : (T.dernierEtat(r.A) || { partie: {} }).partie.coups;
      dire(i2.clic && !!repris && occupe && m2 && m2.code === r.code && (coups === null || coups === 1) && /salon|lien/i.test(dit + ' ' + pan.texte),
        'P121-b lien refusé (' + nom + ', ' + code + ') : partie ' + r.code + ' ' + (repris ? 'reprise' : 'PERDUE') + (coups !== null ? ' (' + coups + ' coup)' : '') +
        ', siège ' + (occupe ? 'gardé' : 'RENDU') + ', place mémorisée ' + (m2 ? m2.code : 'aucune') + ', dit « ' + (dit || pan.texte).slice(0, 110) + ' »');
      await T.fermerTout();
    }

    /* c) changement de mode alors que la connexion est coupée : la place est rendue */
    {
      const r = await salonEntame(T, rel.port);
      rel.couper();
      await T.jusqua(r.A, () => /Connexion perdue/.test(document.getElementById('panTitre').textContent) && !document.getElementById('panneau').hidden);
      await r.A.selectOption(T.G.selMode, T.G.local);
      const avant = T.recus(r.B, 'salon').length;
      await T.visible(r.B);
      await T.attendre(() => T.recus(r.B, 'salon').length > avant, 6000);
      const libre2 = await T.attendre(() => placeVide(T, r.B, 1), 4000);
      const m3 = await T.salonMemorise(r.A);
      dire(!!libre2 && !m3, 'P121-c connexion coupée, A passe au jeu local : siège ' + (libre2 ? 'rendu' : 'ENCORE OCCUPÉ (place fantôme)') + ', place mémorisée ' + (m3 ? m3.code : 'oubliée'));
    }
  };

  /* ------------------------------------------------------------------ */
  /* 12.1 (compte rendu n° 6 §8) — la place mémorisée porte une date : passé
     le délai d'effacement d'un salon par le serveur (2 h sans un mot), elle
     n'est plus reprise à chaque ouverture.                              */
  /* ------------------------------------------------------------------ */
  S.P121D = async ({ T, dire, rel }) => {
    const H = 3600 * 1000;
    const place = (vu) => { const st = {}; st[T.G.cleSalon] = { code: 'QRSTUV', place: 1, jeton: 'j'.repeat(32) }; if (vu !== undefined) st[T.G.cleSalon].vu = Date.now() - vu; return st; };
    const ouvrirAvec = async (st) => { const p = await T.ouvrir(rel.port, { stockage: st }); await pause(1500); return p; };
    const mode = (p) => p.evaluate(() => (document.getElementById('selMode') || document.getElementById('modeSel')).value);

    let p = await ouvrirAvec(place(3 * H));
    let rep = T.envois(p, 'reprendre').length, m = await mode(p), mem = await T.memoire(p);
    dire(rep === 0 && p.__d.ouvertes === 0 && m !== 'ligne' && mem === null,
      'P121D-a place mémorisée il y a 3 h : ' + rep + ' « reprendre », ' + p.__d.ouvertes + ' socket(s), mode ' + m + ', place mémorisée ' + (mem === null ? 'oubliée' : 'GARDÉE ' + mem));
    p = await ouvrirAvec(place(1 * H));
    rep = T.envois(p, 'reprendre').length;
    dire(rep === 1, 'P121D-b place mémorisée il y a 1 h : ' + rep + ' « reprendre » (attendu 1 : le salon peut encore exister)');
    await T.fermerTout();

    /* la date suit le dernier état reçu */
    const { A, B } = await T.salonADeux(rel.port);
    const t0 = Date.now();
    const vu0 = (await T.salonMemorise(A) || {}).vu;
    await pause(400);
    if (jeu === 'bataille') { await B.click('#btnHasard'); await B.click('#btnPret'); }
    else { await T.G.jouer(A, T.G.gain[0]); }
    await T.attendre(() => T.dernierEtat(A).__t > t0 + 300);
    await pause(200);
    const vu1 = (await T.salonMemorise(A) || {}).vu;
    dire(typeof vu0 === 'number' && Math.abs(vu0 - t0) < 15000 && typeof vu1 === 'number' && vu1 > vu0,
      'P121D-c date de la place : ' + (typeof vu0 === 'number' ? 'posée à l’entrée' : 'ABSENTE') + ', ' + (vu1 > vu0 ? 'avancée' : 'NON avancée') + ' au dernier état reçu');
  };

  /* ------------------------------------------------------------------ */
  /* 12.1 (compte rendu n° 6 §8) — sur l'accueil du jeu à distance, le rail
     ne garde ni le score ni le trait du dernier salon (morpion, P4 ; la
     bataille a été corrigée au lot 4, L8).                              */
  /* ------------------------------------------------------------------ */
  if (jeu !== 'bataille') S.P121R = async ({ T, dire, rel }) => {
    const { A, B } = await T.salonADeux(rel.port);
    await jouerSuite(T, A, B, T.G.gain, 0, T.G.gain.length);
    await pause(300);
    const avant = await T.scores(A);
    await A.click(T.G.quitter);
    await T.jusqua(A, () => !!document.getElementById('champCode'));
    await pause(200);
    const r = await A.evaluate(() => ({
      nom: document.getElementById('turnName').textContent, indice: document.getElementById('turnHint').textContent,
      verdict: document.getElementById('verdict').getAttribute('data-show'),
      pions: (document.getElementById('markLayer') || document.getElementById('discLayer')).children.length
    }));
    const apres = await T.scores(A);
    dire(avant.indexOf('1') === 0 && apres === '0-0-0' && !/gagne|joue en ce moment|attend son adversaire/.test(r.indice) && r.verdict !== 'true' && r.pions === 0,
      'P121R « Quitter le salon » après une manche gagnée (score ' + avant + ') : accueil avec score ' + apres + ' (attendu 0-0-0), trait « ' + r.nom + ' ' + r.indice + ' », verdict ' +
      (r.verdict === 'true' ? 'AFFICHÉ' : 'masqué') + ', ' + r.pions + ' pion(s) du salon sur le plateau');
  };

  /* ------------------------------------------------------------------ */
  /* 12.2 — bataille : le brouillon de placement survit au rechargement,
     avec la phase exacte ; rien de la flotte adverse n'est reçu ni gardé. */
  /* ------------------------------------------------------------------ */
  if (jeu === 'bataille') S.P122 = async ({ T, dire, rel }) => {
    const etatPage = (p) => p.evaluate(() => {
      const e = window.__bataille.etat();
      return { phase: e.phase, pret: e.pret, flottes: e.flottes, tirs: e.tirs, pretActif: !document.getElementById('btnPret').disabled,
        panneau: document.getElementById('panneau').hidden ? '' : document.getElementById('panTitre').textContent };
    });
    const resumeFlotte = (f) => f.map((n) => n.cle + ':' + n.cases.join('.')).sort().join(' ');
    const stockage = (p) => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^bataille\./.test(k)) o[k] = localStorage.getItem(k); } return o; });
    const recharger = async (p) => {
      const s0 = T.recus(p, 'salon').length;
      await p.reload();
      await p.waitForFunction(() => window.__bataille);
      await T.attendre(() => T.recus(p, 'salon').length > s0 && T.dernierEtat(p).__n > T.recus(p, 'salon').slice(-1)[0].__n);
      await pause(300);
    };

    const { A, B, code } = await T.salonADeux(rel.port);
    /* 1) placement en cours (flotte complète, pas encore validée), rechargement */
    await A.click('#btnHasard');
    const avant = await etatPage(A);
    const st = await stockage(A);
    await recharger(A);
    const apres = await etatPage(A);
    dire(avant.flottes[1].length === 5 && resumeFlotte(apres.flottes[1]) === resumeFlotte(avant.flottes[1]) && apres.phase === 'placement' && !apres.pret[1] && apres.pretActif && apres.panneau === '',
      'P122-a placement en cours puis rechargement : flotte ' + (resumeFlotte(apres.flottes[1]) === resumeFlotte(avant.flottes[1]) ? 'retrouvée' : 'PERDUE (' + apres.flottes[1].length + ' navire(s))') +
      ', phase ' + apres.phase + ', « Prêt » ' + (apres.pretActif ? 'actif' : 'inactif') + (apres.panneau ? ', panneau « ' + apres.panneau + ' »' : ''));
    /* ce qui est gardé : sa propre flotte seulement, liée au salon, à la manche et à la place */
    const brouillons = Object.keys(st).filter((k) => k !== 'bataille.salon' && k !== 'bataille.nom' && k !== 'bataille.v1');
    let propre = brouillons.length === 1, detail = brouillons.map((k) => k + '=' + st[k]).join(' ; ');
    if (propre) {
      try {
        const b = JSON.parse(st[brouillons[0]]);
        const cles = Object.keys(b).sort().join(',');
        propre = cles === 'cle,flotte' && b.cle === code + '/1/1' && b.flotte.length === 5 &&
          b.flotte.every((n) => Object.keys(n).sort().join(',') === 'cle,depart,sens');
      } catch (e) { propre = false; }
    }
    dire(propre, 'P122-b brouillon gardé : ' + (detail || 'RIEN') + ' (attendu une entrée { cle: salon/manche/place, flotte: [cle, depart, sens] })');

    /* 2) prêt : B valide et recharge ; A valide ; puis partie, rechargement de A */
    await B.click('#btnHasard'); await B.click('#btnPret');
    await etatsVus(T, [B], (e) => e.partie.pret[2]);
    const flotteB = (await etatPage(B)).flottes[2];
    await recharger(B);
    const b2 = await etatPage(B);
    dire(b2.pret[2] && /Flotte en place/.test(b2.panneau) && resumeFlotte(b2.flottes[2]) === resumeFlotte(flotteB),
      'P122-c prêt puis rechargement : ' + (b2.pret[2] ? 'prêt' : 'PAS prêt') + ', panneau « ' + b2.panneau + ' », flotte ' + (resumeFlotte(b2.flottes[2]) === resumeFlotte(flotteB) ? 'retrouvée' : 'DIFFÉRENTE'));
    await A.click('#btnPret');
    await etatsVus(T, [A, B], (e) => e.partie.phase === 'bataille');
    const stA = await stockage(A);
    const resteBrouillon = Object.keys(stA).filter((k) => /brouillon/.test(k));
    for (let k = 0; k < 4; k++) {
      const e = T.dernierEtat(A), qui = e.partie.trait === 1 ? A : B, n = e.partie.coups;
      await T.G.jouer(qui, 50 + k);
      await etatsVus(T, [A, B], (x) => x.partie.coups > n);
    }
    const a3 = await etatPage(A);
    await recharger(A);
    const a4 = await etatPage(A);
    dire(a4.phase === 'bataille' && resumeFlotte(a4.flottes[1]) === resumeFlotte(a3.flottes[1]) && a4.tirs[1].join('') === a3.tirs[1].join('') && a4.tirs[2].join('') === a3.tirs[2].join('') && resteBrouillon.length === 0,
      'P122-d partie puis rechargement : phase ' + a4.phase + ', flotte et tirs ' + (a4.tirs[1].join('') === a3.tirs[1].join('') ? 'retrouvés' : 'DIFFÉRENTS') +
      ' ; brouillon effacé à la validation : ' + (resteBrouillon.length ? 'NON (' + resteBrouillon.join(',') + ')' : 'oui'));

    /* 3) manche suivante : le brouillon de la manche 1 ne revient pas */
    await batailleJusquaLaFin(T, A, B);
    await A.click('#btnManche');
    await etatsVus(T, [A, B], (e) => e.manche === 2);
    await A.click('#btnHasard');
    const m2 = await etatPage(A);
    /* un brouillon d'une autre manche, glissé à la main, n'est pas repris */
    await A.evaluate((c) => { localStorage.setItem('bataille.brouillon', JSON.stringify({ cle: c + '/1/1', flotte: [{ cle: 'torpilleur', depart: 0, sens: 'h' }] })); }, code);
    await recharger(A);
    const m3 = await etatPage(A);
    const stM = await stockage(A);
    dire(m2.flottes[1].length === 5 && m3.flottes[1].length === 0 && m3.phase === 'placement' && !stM['bataille.brouillon'],
      'P122-e manche 2, brouillon d’une autre manche en mémoire puis rechargement : ' + m3.flottes[1].length + ' navire(s) repris (attendu 0), brouillon ' + (stM['bataille.brouillon'] ? 'ENCORE là' : 'effacé'));

    /* 4) en lecture : aucun message reçu ne livre la flotte adverse */
    const AUTORISE = 'coulesChezLui,coups,fini,hauteur,largeur,maFlotte,mesTirs,phase,pret,tirsRecus,trait';
    const fuites = [];
    for (const [nom, p, moi] of [['A', A, 1], ['B', B, 2]]) {
      for (const e of T.recus(p, 'etat')) {
        const cles = Object.keys(e.partie).sort().join(',');
        if (cles !== AUTORISE) fuites.push(nom + ' champs ' + cles);
        if (e.vous !== moi) fuites.push(nom + ' vue de la place ' + e.vous);
        for (const n of e.partie.coulesChezLui || []) {
          if (!n.cases.every((c) => e.partie.mesTirs[c] === 2)) fuites.push(nom + ' navire « coulé » ' + n.cle + ' sur des cases non touchées');
        }
      }
      const autres = T.recus(p).filter((m) => m.type !== 'etat' && JSON.stringify(m).indexOf('flotte') >= 0);
      if (autres.length) fuites.push(nom + ' ' + autres.length + ' autre(s) message(s) parlant de flotte');
    }
    const nEtats = T.recus(A, 'etat').length + T.recus(B, 'etat').length;
    dire(fuites.length === 0, 'P122-f ' + nEtats + ' états reçus examinés : ' + (fuites.length ? 'FUITES : ' + fuites.slice(0, 4).join(' ; ') : 'seulement sa flotte, ses tirs, les tirs reçus et les navires qu’on a coulés soi-même'));
  };

  /* ------------------------------------------------------------------ */
  /* 12.3 — deux onglets du même navigateur, même jeton : une seule
     connexion active par place, pas de boucle d'expulsions, l'onglet
     remplacé le dit et n'envoie plus rien ; au serveur actuel (4001) et
     au serveur du commit 7749f73 (qui ferme l'ancienne connexion en 1000). */
  /* ------------------------------------------------------------------ */
  async function deuxOnglets(T, dire, port, etiquette, duree) {
    const A = await T.ouvrir(port);
    const code = await T.creer(A);
    const C = await T.ouvrir(port);
    await T.rejoindre(C, code);
    await etatsVus(T, [A, C], (e) => e.joueurs.every((j) => j.present));
    const B = await T.ouvrir(port, { ctx: A.context() });
    await T.attendre(() => T.recus(B, 'salon').length > 0, 6000);
    const titreRemplace = (p) => T.panneau(p).then((x) => x.ouvert && /autre onglet/.test(x.titre) ? x : null);
    await T.attendre(() => titreRemplace(A), 4000);
    /* « duree » secondes ; toutes les 2 s, les deux onglets redeviennent visibles et le réseau revient */
    for (let t = 0; t < duree; t += 2) {
      await T.visible(A); await T.visible(B);
      await pause(2000);
    }
    const panA = await T.panneau(A), panB = await T.panneau(B);
    const nA = A.__d.ouvertes, nB = B.__d.ouvertes;
    dire(nA === 1 && nB === 1 && panA.ouvert && /autre onglet/.test(panA.titre) && panA.boutons.indexOf('Reprendre ici') >= 0 && !panB.ouvert,
      'P123-a ' + etiquette + ', deux onglets même place, ' + duree + ' s avec retours au premier plan et du réseau : ' + nA + ' ouverture(s) de socket dans A, ' + nB +
      ' dans B (attendu 1 et 1) ; A ' + (panA.ouvert ? '« ' + panA.titre + ' » [' + panA.boutons.join(' | ') + ']' : 'SANS message') + ' ; B ' + (panB.ouvert ? '« ' + panB.titre + ' »' : 'joue'));
    /* aucune action ne part de l'onglet remplacé */
    const e0 = A.__d.envois.length;
    if (jeu === 'bataille') { await A.evaluate(() => { document.getElementById('btnHasard').click(); document.getElementById('btnPret').click(); }); }
    else { await A.evaluate((sel) => { const x = document.querySelector(sel); if (x) x.dispatchEvent(new MouseEvent('click', { bubbles: true })); }, jeu === 'morpion' ? '[data-idx="4"]' : '[data-col="3"]'); }
    await pause(400);
    const partis = A.__d.envois.slice(e0).map((m) => m.type);
    const panAct = await T.panneau(A);
    dire(partis.length === 0 && /autre onglet/.test(panAct.titre) && panAct.boutons.indexOf('Reprendre ici') >= 0,
      'P123-b ' + etiquette + ', action tentée dans l’onglet remplacé : ' + (partis.length ? 'ENVOYÉ ' + partis.join(',') : 'rien n’est parti') +
      ', panneau « ' + panAct.titre + ' » [' + panAct.boutons.join(' | ') + '] (attendu : toujours « autre onglet », « Reprendre ici »)');
    /* « Reprendre ici » : A reprend, B est remplacé à son tour et ne revient pas seul */
    const clic = await T.cliquer(A, 'Reprendre ici');
    await T.attendre(() => titreRemplace(B), 5000);
    for (let t = 0; t < 10; t += 2) { await T.visible(A); await T.visible(B); await pause(2000); }
    const panB2 = await T.panneau(B), panA2 = await T.panneau(A);
    dire(clic && A.__d.ouvertes === 2 && B.__d.ouvertes === 1 && panB2.ouvert && /autre onglet/.test(panB2.titre) && !panA2.ouvert,
      'P123-c ' + etiquette + ', « Reprendre ici » dans A, puis 10 s : ' + A.__d.ouvertes + ' et ' + B.__d.ouvertes + ' ouverture(s) (attendu 2 et 1) ; B ' +
      (panB2.ouvert ? '« ' + panB2.titre + ' »' : 'SANS message') + ', A ' + (panA2.ouvert ? '« ' + panA2.titre + ' »' : 'joue'));
    /* l'onglet remplacé qui passe au jeu local ne rend pas la place et ne l'efface pas de la mémoire commune */
    const q0 = B.__d.envois.filter((m) => m.type === 'quitter').length + A.__d.envois.filter((m) => m.type === 'quitter').length;
    await B.selectOption(T.G.selMode, T.G.local);
    await pause(1200);
    const q1 = B.__d.envois.filter((m) => m.type === 'quitter').length + A.__d.envois.filter((m) => m.type === 'quitter').length;
    const mem = await T.salonMemorise(A);
    const vuParC = (T.dernierEtat(C) || { joueurs: [] }).joueurs.find((j) => j.place === 1) || {};
    const panA3 = await T.panneau(A);
    dire(q1 === q0 && mem && mem.code === code && vuParC.present && !panA3.ouvert,
      'P123-d ' + etiquette + ', l’onglet remplacé passe au jeu local : ' + (q1 - q0) + ' « quitter » (attendu 0), place mémorisée ' + (mem ? mem.code : 'EFFACÉE') +
      ', l’adversaire voit A ' + (vuParC.present ? 'présent' : 'ABSENT') + ', A ' + (panA3.ouvert ? '« ' + panA3.titre + ' »' : 'joue toujours'));
  }

  S.P123 = async ({ T, dire, rel, lancerAncienServeur, portRelais }) => {
    await deuxOnglets(T, dire, rel.port, 'serveur actuel', 30);
    await T.fermerTout();
    const anc = await lancerAncienServeur(portRelais + 20);
    try { await deuxOnglets(T, dire, anc.port, 'serveur 7749f73', 20); }
    finally { await T.fermerTout(); await anc.arreter(); }
  };

  return S;
}

module.exports = { scenarios, verifierActions, etatsVus, rassis, placerFlottes, batailleJusquaLaFin, jouerSuite };
