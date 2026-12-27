/*
 * Rotation PENDANT une partie, pour les dix jeux : on commence une partie, on
 * joue un coup, puis le téléphone passe de 390 × 844 (debout) à 844 × 390
 * (couché) et revient. À chaque position on vérifie :
 *   - l'état de la partie est intact (lu par le crochet window.__<jeu> ; le
 *     morpion et le Puissance 4 n'en ont pas : leur état est lu dans le SVG du
 *     plateau, marques et pions posés) ;
 *   - le plateau tient dans la fenêtre (boîte entière dans 0..innerWidth ×
 *     0..innerHeight, tel quel, sans faire défiler) et rien ne déborde en
 *     largeur (scrollWidth ≤ largeur demandée) ;
 *   - aucune erreur de script (pageerror, console.error).
 *
 *   node jeux-qualite/tests/navigateurs/rotation.js <chromium|firefox|webkit> [<jeu>|tous] [--detail]
 *
 *   --temoin : la page se recharge à la première rotation ; le banc doit échouer
 *   partout (contrôle du banc lui-même).
 *
 * Ce que ce banc émule et ne prouve pas : la rotation est un changement de
 * taille de la fenêtre (setViewportSize) suivi d'un événement
 * `orientationchange` envoyé par le banc ; le doigt est déclaré (hasTouch),
 * les clics passent par la souris de Playwright. Pas de barre d'adresse qui
 * se replie, pas d'encoche, pas de vrai téléphone. Pages ouvertes depuis le
 * disque (file://) : jeu local seulement, pas le jeu à distance.
 */
'use strict';
const path = require('path');
const { moteurDemande } = require('./moteur');

const RACINE = path.resolve(__dirname, '../../..');
const args = process.argv.slice(2).filter((a) => a.indexOf('--') !== 0);
const DETAIL = process.argv.includes('--detail');
if (!args[0]) { console.error('usage : node rotation.js <chromium|firefox|webkit> [<jeu>|tous] [--detail]'); process.exit(2); }
const moteur = moteurDemande(args[0]);

const DEBOUT = { width: 390, height: 844 }, COUCHE = { width: 844, height: 390 };

/* Chaque jeu : son plateau, comment commencer et jouer un coup (dans la page),
   et ce qui fait son état (les champs qui ne bougent pas tout seuls). */
const JEUX = {
  solitaire: {
    plateau: ['.board-wrap'],
    jouer: () => { const S = window.__solitaire, c = S.coupsPossibles()[0]; return S.coup(c[0], c[2]); },
    etat: () => { const e = window.__solitaire.etat(); return { variant: e.variant, mode: e.mode, pace: e.pace, cells: e.cells, coups: e.coups, finished: e.finished }; }
  },
  taquin: {
    plateau: ['#bac'],
    jouer: () => {
      const T = window.__taquin, n = T.etat().n, cs = T.etat().cases, v = cs.indexOf(0);
      const voisins = [v - 1, v + 1, v - n, v + n].filter((i) => i >= 0 && i < n * n && (Math.floor(i / n) === Math.floor(v / n) || i % n === v % n));
      for (const i of voisins) { T.jouer(i); if (T.etat().coups > 0) return true; }
      return false;
    },
    etat: () => { const e = window.__taquin.etat(); return { n: e.n, cases: e.cases, coups: e.coups, resolu: e.resolu }; }
  },
  taupes: {
    plateau: ['#toile'],
    /* le jeu tourne en temps réel : une taupe reçoit un métier, puis le jeu est mis en pause pour comparer */
    jouer: () => {
      const T = window.__taupes;
      T.charger(1); T.pause(false);
      let g = 0; while (T.etat().vivantes.length === 0 && g++ < 400) T.pas(1);
      T.pas(20);
      const stock = T.etat().stock, cle = Object.keys(stock).filter((k) => stock[k] > 0)[0];
      const ok = T.donner(0, cle);
      T.pause(true);
      return ok !== false;
    },
    etat: () => { const e = window.__taupes.etat(); return { niveau: e.niveau, stock: e.stock, apparues: e.apparues, sorties: e.sorties, finie: e.finie, vivantes: e.vivantes }; }
  },
  memory: {
    plateau: ['#cartes'],
    jouer: () => { window.__memory.retourner(0); return window.__memory.etat().vues.length === 1; },
    etat: () => { const e = window.__memory.etat(); return { taille: e.taille, joueurs: e.joueurs, paquet: e.paquet, vues: e.vues, trouvees: e.trouvees, scores: e.scores, actif: e.actif, essais: e.essais, fini: e.fini }; }
  },
  dames: {
    plateau: ['#damier'],
    jouer: () => {
      const D = window.__dames, e = D.etat(), c = D.coupsLegaux(e.p, e.trait)[0];
      D.toucher(c.de); c.chemin.forEach((p) => D.toucher(p));
      return D.etat().coups > 0 || D.etat().historique > 0;
    },
    etat: () => { const e = window.__dames.etat(); return { p: e.p, trait: e.trait, fini: e.fini, mode: e.mode, niveau: e.niveau, historique: e.historique, coups: e.coups, score: e.score }; }
  },
  mots: {
    plateau: ['#grille'],
    jouer: () => { const M = window.__mots, m = M.etat().mots[0]; return M.valider(m.cases[0], m.cases[m.cases.length - 1]); },
    etat: () => { const e = window.__mots.etat(); return { theme: e.theme, taille: e.taille, lettres: e.lettres, mots: e.mots, fini: e.fini }; }
  },
  awale: {
    plateau: ['#plateau'],
    jouer: () => {
      const A = window.__awale, e = A.etat();
      for (const i of A.coupsLegaux(e.etat)) { A.jouer(i); if (A.etat().coups > 0 || A.etat().occupe) return true; }
      return false;
    },
    etat: () => { const e = window.__awale.etat(); return { etat: e.etat, score: e.score, mode: e.mode, coups: e.coups }; }
  },
  bataille: {
    /* le critère porte sur la mer où l'on tire ; debout, sa propre mer est
       empilée dessous et passe sous le pli (620…978 px à 390 × 844, avant comme
       après la rotation) : relevé à part, sans jugement (choix de mise en page) */
    plateau: ['#grilleCible'], aussi: ['#grilleMoi'],
    jouer: () => {
      window.__bataille.regler(window.__bataille.etat().mer, 'ia', 'moyen');
      document.getElementById('btnHasard').click();
      document.getElementById('btnPret').click();
      return window.__bataille.etat().phase;
    },
    /* le tir passe par un vrai clic sur la mer adverse (voir plus bas) */
    clic: '#grilleCible [data-case="0"]',
    etat: () => { const e = window.__bataille.etat(); return { mer: e.mer, mode: e.mode, phase: e.phase, trait: e.trait, fini: e.fini, score: e.score, flottes: e.flottes, tirs: e.tirs }; }
  },
  morpion: {
    plateau: ['#board'], mode: '#modeSel', clic: '#hitLayer [data-idx="4"]',
    /* pas de crochet : l'état est lu dans le plateau (marques posées) */
    etat: () => [].map.call(document.querySelectorAll('#markLayer [data-idx]'), (g) => g.getAttribute('data-idx') + ':' + g.children.length + ':' + (g.getAttribute('class') || '')).sort()
  },
  puissance4: {
    plateau: ['#board'], mode: '#modeSel', clic: '#hitLayer [data-col="3"]',
    etat: () => [].map.call(document.querySelectorAll('#discLayer [data-cell]'), (g) => g.getAttribute('data-cell') + ':' + (g.firstChild && g.firstChild.getAttribute('fill'))).sort()
  }
};

const mesurer = (page, sels) => page.evaluate((sels) => {
  const iw = window.innerWidth, ih = window.innerHeight;
  const boites = sels.map((s) => document.querySelector(s)).filter((n) => n && n.getClientRects().length).map((n) => n.getBoundingClientRect());
  if (!boites.length) return { iw, ih, absent: true };
  const r = {
    g: Math.min(...boites.map((b) => b.left)), d: Math.max(...boites.map((b) => b.right)),
    h: Math.min(...boites.map((b) => b.top)), b: Math.max(...boites.map((b) => b.bottom))
  };
  const A = (v) => Math.round(v * 10) / 10;
  return { iw, ih, sw: document.documentElement.scrollWidth, sy: Math.round(window.scrollY), g: A(r.g), d: A(r.d), h: A(r.h), b: A(r.b), l: A(r.d - r.g), ht: A(r.b - r.h) };
}, sels);

const juger = (m, taille) => {
  const pb = [];
  if (m.absent) return ['plateau introuvable ou caché'];
  if (m.sw > taille.width) pb.push('scrollWidth ' + m.sw + ' > ' + taille.width);
  if (m.g < -0.5 || m.d > m.iw + 0.5) pb.push('plateau hors champ en largeur (' + m.g + '…' + m.d + ' / ' + m.iw + ')');
  if (m.h < -0.5 || m.b > m.ih + 0.5) pb.push('plateau hors champ en hauteur (' + m.h + '…' + m.b + ' / ' + m.ih + ', défilement ' + m.sy + ')');
  return pb;
};

/* l'état ne bouge plus (machine qui répond, animation qui finit) : quatre
   lectures identiques à 800 ms d'écart. Une première version (deux lectures à
   600 ms) prenait l'animation de l'awalé et le temps de réflexion du morpion
   pour un état stable : la réponse de la machine arrivait pendant la rotation
   et passait pour un état « changé ». Défaut du banc, pas des jeux. */
async function stable(page, lire) {
  let a = JSON.stringify(await page.evaluate(lire)), pareilles = 0;
  for (let k = 0; k < 40 && pareilles < 3; k++) {
    await page.waitForTimeout(800);
    const b = JSON.stringify(await page.evaluate(lire));
    pareilles = a === b ? pareilles + 1 : 0;
    a = b;
  }
  return JSON.parse(a);
}

(async () => {
  const quoi = args[1] || 'tous';
  if (quoi !== 'tous' && !JEUX[quoi]) { console.error('jeu inconnu : ' + quoi); process.exit(2); }
  const noms = quoi === 'tous' ? Object.keys(JEUX) : [quoi];
  const nav = await moteur.type.launch();
  console.log('moteur : ' + moteur.nom + ' ' + nav.version() + ' (' + moteur.exe + ')');
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };

  for (const nom of noms) {
    const jeu = JEUX[nom];
    let ctx;
    try { ctx = await nav.newContext({ viewport: DEBOUT, hasTouch: true }); }
    catch (e) { ctx = await nav.newContext({ viewport: DEBOUT }); console.log('       (' + moteur.nom + ' : hasTouch refusé, contexte sans toucher)'); }
    const page = await ctx.newPage();
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push('pageerror : ' + e.message.split('\n')[0]));
    page.on('console', (m) => { if (m.type() === 'error') erreurs.push('console : ' + m.text().split('\n')[0]); });
    await page.addInitScript(() => { try { window.localStorage.clear(); } catch (e) {} });
    /* --temoin : preuve que le banc voit une perte d'état. La page est
       rechargée au premier changement de taille (partie perdue) : le banc doit
       échouer sur chaque jeu. */
    if (process.argv.includes('--temoin')) {
      await page.addInitScript(() => { window.addEventListener('resize', () => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); location.reload(); } }); });
    }
    await page.goto('file://' + path.join(RACINE, nom, 'index.html'));
    if (jeu.mode) {
      await page.selectOption(jeu.mode, 'ia');
    } else {
      await page.waitForFunction((c) => window[c], '__' + nom);
    }
    await page.waitForTimeout(300);

    /* commencer et jouer un coup */
    let joue = true;
    if (jeu.jouer) joue = await page.evaluate(jeu.jouer);
    if (jeu.clic) { await page.waitForTimeout(300); await page.click(jeu.clic); }
    const avant = await stable(page, jeu.etat);
    const lignes = [];
    const pbs = [];
    const vide = Array.isArray(avant) ? avant.length === 0 : false;
    if (!joue || vide) pbs.push('le coup n’a pas été joué (' + JSON.stringify(joue) + ')');

    const m0 = await mesurer(page, jeu.plateau);
    lignes.push('debout  avant  : ' + JSON.stringify(m0));
    juger(m0, DEBOUT).forEach((p) => pbs.push('debout, avant : ' + p));

    /* rotation : debout → couché → debout */
    for (const [etiquette, taille] of [['couché', COUCHE], ['debout', DEBOUT]]) {
      await page.setViewportSize(taille);
      try { await page.evaluate(() => { window.dispatchEvent(new Event('orientationchange')); }); } catch (e) { /* page rechargée (--temoin) */ }
      await page.waitForTimeout(700);
      await page.waitForLoadState('load');
      if (!jeu.mode) await page.waitForFunction((c) => window[c], '__' + nom);
      const m = await mesurer(page, jeu.plateau);
      lignes.push((etiquette + '      ').slice(0, 7) + ' après  : ' + JSON.stringify(m));
      if (jeu.aussi) lignes.push('        (relevé seul, ' + jeu.aussi.join(' ') + ' : ' + JSON.stringify(await mesurer(page, jeu.aussi)) + ')');
      juger(m, taille).forEach((p) => pbs.push(etiquette + ' : ' + p));
      const e = await page.evaluate(jeu.etat);
      if (JSON.stringify(e) !== JSON.stringify(avant)) pbs.push(etiquette + ' : état changé ' + JSON.stringify(avant).slice(0, 160) + ' → ' + JSON.stringify(e).slice(0, 160));
    }
    if (erreurs.length) pbs.push('erreurs de script : ' + erreurs.slice(0, 3).join(' | '));
    const resume = Array.isArray(avant) ? avant.length + ' pièce(s) sur le plateau' : Object.keys(avant).length + ' champs d’état comparés';
    dire(pbs.length === 0, nom + ' : coup joué, 390 × 844 → 844 × 390 → 390 × 844 ; ' + resume + (pbs.length ? ' ; ' + pbs.join(' ; ') : ', état intact, plateau dans la fenêtre, aucune erreur'));
    if (DETAIL || pbs.length) lignes.forEach((l) => console.log('        ' + l));
    await ctx.close();
  }
  await nav.close();
  console.log(ko ? ko + ' échec(s)' : 'tout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
