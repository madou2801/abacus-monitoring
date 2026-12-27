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

  return S;
}

module.exports = { scenarios, verifierActions, etatsVus, rassis, placerFlottes, batailleJusquaLaFin, jouerSuite };
