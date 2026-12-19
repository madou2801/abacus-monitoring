/*
 * Solitaire — revue n° 5, constat J1 : un tour de défi ne doit pas se rouvrir
 * en partie libre après un rechargement de la page.
 *
 *   node jeux-qualite/tests/solitaire/j1-defi-rechargement.js [chemin/vers/index.html]
 *
 * Avant correction, save() écrivait mode « libre » avec le plateau, l'historique
 * et le temps du tour de défi : la page rechargée reprenait ce tour comme une
 * partie libre entamée.
 */
const path = require('path');
const { chromium } = require('playwright');
const FICHIER = path.resolve(process.argv[2] || path.join(__dirname, '../../../solitaire/index.html'));
const URL = 'file://' + FICHIER;
const STORE = 'solitaire-octogone.v3';
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

(async () => {
  const nav = await chromium.launch();
  const neuve = async () => {
    const ctx = await nav.newContext({ viewport: { width: 1100, height: 900 } });
    const page = await ctx.newPage();
    page.erreurs = []; page.on('pageerror', e => page.erreurs.push(e.message.split('\n')[0]));
    await page.goto(URL);
    await page.waitForFunction(() => window.__solitaire);
    return page;
  };
  const E = (p) => p.evaluate(() => window.__solitaire.etat());
  const jouerUn = (p) => p.evaluate(() => { const m = window.__solitaire.coupsPossibles()[0]; return m ? window.__solitaire.coup(m[0], m[2]) : false; });
  const stocke = (p) => p.evaluate((k) => JSON.parse(window.localStorage.getItem(k) || 'null'), STORE);
  const depart = (p) => p.evaluate(() => window.__solitaire.plateau().state);
  const lancerDefi = async (p) => {
    await p.selectOption('#modeSel', 'defi');
    await p.click('#panBtn');          /* « Lancer le défi » */
    await p.click('#panBtn');          /* « Commencer » */
  };
  const recharger = async (p) => { await p.reload(); await p.waitForFunction(() => window.__solitaire); };

  /* ---------- 1. rechargement au milieu d'un tour ---------- */
  let p = await neuve();
  await lancerDefi(p);
  let e = await E(p);
  dire(e.mode === 'defi' && e.defi.phase === 'jeu', '1 préparation : un tour de défi est en cours (mode=' + e.mode + ', phase=' + e.defi.phase + ')');
  const c1 = await jouerUn(p), c2 = await jouerUn(p);
  e = await E(p);
  const recordsAvant = JSON.stringify(e.records);
  dire(c1 && c2 && e.coups === 2, '1 préparation : deux coups joués dans le tour (coups=' + e.coups + ')');
  let s = await stocke(p);
  dire(s && !('cells' in s) && !('history' in s) && !('elapsed' in s) && !('ecoule' in s),
    '1 pendant le tour, la sauvegarde ne contient ni plateau, ni historique, ni temps (clés : ' + (s ? Object.keys(s).join(',') : 'aucune') + ')');
  await recharger(p);
  e = await E(p);
  const init = await depart(p);
  dire(e.mode === 'libre' && !e.defi.actif, '1 après rechargement : mode libre, aucun défi en cours (mode=' + e.mode + ')');
  dire(e.coups === 0 && e.cells.join('') === init.join('') && e.elapsed === 0,
    '1 après rechargement : pas de partie libre reprise au milieu du tour (coups=' + e.coups + ', pions=' + e.cells.filter(Boolean).length + '/' + init.filter(Boolean).length + ', temps=' + e.elapsed + ' s)');
  dire(JSON.stringify(e.records) === recordsAvant,
    '1 le rechargement n’inscrit aucun record (avant ' + recordsAvant + ', après ' + JSON.stringify(e.records) + ')');
  s = await stocke(p);
  dire(s && s.mode === 'libre' && Array.isArray(s.history) && s.history.length === 0,
    '1 la sauvegarde écrite après rechargement est celle d’une partie libre neuve (coups enregistrés=' + (s && s.history ? s.history.length : '?') + ')');
  dire(p.erreurs.length === 0, '1 aucune erreur de page (' + p.erreurs.join(' | ') + ')');

  /* ---------- 2. rechargement après « Passer la main » ---------- */
  p = await neuve();
  await lancerDefi(p);
  await jouerUn(p); await jouerUn(p); await jouerUn(p);
  await p.evaluate(() => document.getElementById('passerBtn').click());
  e = await E(p);
  dire(e.defi.tour === 1 && e.defi.joueurs[0].pions !== null, '2 préparation : le premier tour est validé (pions=' + e.defi.joueurs[0].pions + ')');
  await recharger(p);
  e = await E(p);
  dire(e.mode === 'libre' && e.coups === 0 && !e.finished,
    '2 après « Passer la main » puis rechargement : pas de partie libre reprise (coups=' + e.coups + ', mode=' + e.mode + ')');

  /* ---------- 3. les réglages et les records survivent au défi ---------- */
  p = await neuve();
  await p.selectOption('#variantSel', 'croix');
  await p.selectOption('#paletteSel', 'noyer');
  await jouerUn(p);                                   /* une partie libre : un record de pions s'inscrit */
  const libre = await E(p);
  const clef = Object.keys(libre.records)[0];
  await lancerDefi(p);
  await jouerUn(p);
  const pal = await p.evaluate(() => document.getElementById('paletteSel').value);
  const plateauDefi = (await E(p)).variant;
  await recharger(p);
  e = await E(p);
  const pal2 = await p.evaluate(() => document.getElementById('paletteSel').value);
  dire(e.variant === plateauDefi && pal2 === pal, '3 réglages conservés après rechargement en plein défi (plateau=' + e.variant + ', palette=' + pal2 + ')');
  dire(clef !== undefined && e.records[clef] === libre.records[clef],
    '3 le record acquis en partie libre est conservé (' + clef + ' = ' + e.records[clef] + ')');

  /* ---------- 4. la partie libre, elle, est toujours reprise ---------- */
  p = await neuve();
  await jouerUn(p); await jouerUn(p);
  await recharger(p);
  e = await E(p);
  dire(e.mode === 'libre' && e.coups === 2, '4 non-régression : une partie libre entamée est reprise après rechargement (coups=' + e.coups + ')');

  await nav.close();
  console.log(ko ? '\n' + ko + ' échec(s)' : '\ntout passe');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
