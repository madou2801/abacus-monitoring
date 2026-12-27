/*
 * Solitaire — arbitrage Q8 : les records en trois catégories.
 *
 *   node jeux-qualite/tests/solitaire/q8-records.js [chemin/vers/index.html]
 *
 * Décision du propriétaire : partie classique (mode libre), contre-la-montre,
 * défi. Le banc exige :
 *   1. une manche de défi n'alimente pas les records classiques ;
 *   2. un défi mené jusqu'au classement inscrit un record de défi (moins de
 *      pions, puis le temps), et lui seul ;
 *   3. un défi abandonné (après un tour, ou en plein tour) n'inscrit rien ;
 *   4. pas de double enregistrement au rechargement ;
 *   5. migration : une sauvegarde d'avant (records sans catégorie défi) garde
 *      ses records comme records classiques ;
 *   6. une sauvegarde hostile ne casse rien ;
 *   7. l'écran montre le record de la catégorie du mode en cours, à la place
 *      d'aujourd'hui (libellé et valeur) ;
 *   8. non-régression : la partie libre inscrit toujours son record, le
 *      contre-la-montre n'en inscrit pas ;
 *   9. sur téléphone (320 × 568 debout, 740 × 360 et 568 × 320 couché), la case
 *      du record de défi ne déborde pas et garde la hauteur de la case « Pions ».
 */
const path = require('path');
const { chromium } = require('playwright');
const FICHIER = path.resolve(process.argv[2] || path.join(__dirname, '../../../solitaire/index.html'));
const URL = 'file://' + FICHIER;
const STORE = 'solitaire-octogone.v3';
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const J = (x) => JSON.stringify(x);

(async () => {
  const nav = await chromium.launch();
  /* Une page neuve ; `avant` écrit une sauvegarde avant le premier script. */
  const neuve = async (avant) => {
    const ctx = await nav.newContext({ viewport: { width: 1100, height: 900 } });
    if (avant !== undefined) await ctx.addInitScript(({ k, v }) => { if (!window.sessionStorage.getItem('pose')) { window.localStorage.setItem(k, v); window.sessionStorage.setItem('pose', '1'); } }, { k: STORE, v: avant });
    const page = await ctx.newPage();
    page.erreurs = []; page.on('pageerror', e => page.erreurs.push(e.message.split('\n')[0]));
    await page.goto(URL);
    await page.waitForFunction(() => window.__solitaire);
    return page;
  };
  const E = (p) => p.evaluate(() => window.__solitaire.etat());
  const jouer = (p, n) => p.evaluate((n) => { let k = 0; for (; k < n; k++) { const m = window.__solitaire.coupsPossibles()[0]; if (!m || !window.__solitaire.coup(m[0], m[2])) break; } return k; }, n);
  const stocke = (p) => p.evaluate((k) => JSON.parse(window.localStorage.getItem(k) || 'null'), STORE);
  const passer = (p) => p.evaluate(() => document.getElementById('passerBtn').click());
  const phase = (p, ph) => p.waitForFunction((ph) => window.__solitaire.etat().defi.phase === ph, ph, { timeout: 5000 });
  const affiche = (p) => p.evaluate(() => ({ label: document.getElementById('statBestLabel').textContent, valeur: document.getElementById('statBest').textContent.replace(/\s+/g, ' ').trim() }));
  const recharger = async (p) => { await p.reload(); await p.waitForFunction(() => window.__solitaire); };
  /* Lance un défi à deux sur le triangle ; chaque joueur joue `coups[i]` sauts puis passe la main. */
  const defiComplet = async (p, coups) => {
    await p.selectOption('#modeSel', 'defi');
    await p.click('#panBtn');                       /* Lancer le défi */
    for (let i = 0; i < coups.length; i++) {
      await phase(p, 'attente');
      await p.click('#panBtn');                     /* Commencer */
      await jouer(p, coups[i]);
      await passer(p);
    }
    await phase(p, 'classement');
  };

  /* ---------- 1 et 2 : un défi mené à son terme ---------- */
  let p = await neuve();
  await jouer(p, 1);                                /* partie libre : record classique sur l'octogone */
  const libre = await E(p);
  await p.selectOption('#modeSel', 'defi');
  await p.click('#panBtn');
  await phase(p, 'attente');
  await p.click('#panBtn');
  await jouer(p, 3);
  let e = await E(p);
  dire(J(e.records) === J(libre.records), '1 pendant un tour de défi, les records classiques ne bougent pas (avant ' + J(libre.records) + ', pendant ' + J(e.records) + ')');
  await passer(p);
  await phase(p, 'attente');
  await p.click('#panBtn');
  await jouer(p, 5);
  await passer(p);
  await phase(p, 'classement');
  e = await E(p);
  const clefDefi = e.variant + '|' + (e.diagonals ? 'diag' : 'ortho') + '|' + e.pace;
  const meilleur = e.defi.joueurs.slice().sort((a, b) => a.pions - b.pions || a.ms - b.ms)[0];
  dire(J(e.records) === J(libre.records), '1 après le classement, les records classiques ne bougent toujours pas (' + J(e.records) + ')');
  dire(e.defis && e.defis[clefDefi] && e.defis[clefDefi].pions === meilleur.pions && e.defis[clefDefi].temps === meilleur.temps,
    '2 le classement inscrit le record de défi ' + clefDefi + ' = ' + J(e.defis && e.defis[clefDefi]) + ' (gagnant : ' + meilleur.pions + ' pions en ' + meilleur.temps + ' s)');
  dire(e.defis && Object.keys(e.defis).length === 1, '2 un seul record de défi inscrit (' + J(e.defis) + ')');
  let a = await affiche(p);
  dire(/défi/i.test(a.label) && a.valeur.indexOf(String(meilleur.pions)) === 0,
    '7 en mode défi, la case du record montre le record de défi : « ' + a.label + ' » « ' + a.valeur + ' »');
  let s = await stocke(p);
  dire(s && s.defis && s.defis[clefDefi] && s.defis[clefDefi].pions === meilleur.pions, '2 le record de défi est sauvegardé (' + J(s && s.defis) + ')');

  /* « Rejouer » puis un moins bon résultat : le record ne recule pas */
  await p.click('#panBtn');                         /* Rejouer */
  for (let i = 0; i < 2; i++) { await phase(p, 'attente'); await p.click('#panBtn'); await jouer(p, 1); await passer(p); }
  await phase(p, 'classement');
  e = await E(p);
  dire(e.defis && e.defis[clefDefi] && e.defis[clefDefi].pions === meilleur.pions, '2 un second défi moins bon ne remplace pas le record (' + J(e.defis && e.defis[clefDefi]) + ')');

  /* ---------- 4 : rechargement ---------- */
  const avantRech = await E(p);
  await recharger(p);
  e = await E(p);
  dire(J(e.defis) === J(avantRech.defis) && J(e.records) === J(avantRech.records) && J(e.temps) === J(avantRech.temps),
    '4 le rechargement n’inscrit rien et ne perd rien (défis ' + J(e.defis) + ', classiques ' + J(e.records) + ')');
  await recharger(p);
  e = await E(p);
  dire(J(e.defis) === J(avantRech.defis) && J(e.records) === J(avantRech.records), '4 second rechargement : identique');
  a = await affiche(p);
  dire(e.mode === 'libre' && a.label === 'Record', '7 rechargée en mode libre, la case montre le record classique : « ' + a.label + ' » « ' + a.valeur + ' »');
  dire(p.erreurs.length === 0, '1-4 aucune erreur de page (' + p.erreurs.join(' | ') + ')');

  /* ---------- 3 : défis abandonnés ---------- */
  p = await neuve();
  await p.selectOption('#modeSel', 'defi');
  await p.click('#panBtn');
  await phase(p, 'attente'); await p.click('#panBtn');
  await jouer(p, 4); await passer(p);
  await phase(p, 'attente');                        /* un tour validé, le second pas joué */
  await p.selectOption('#modeSel', 'libre');        /* abandon */
  e = await E(p);
  dire(J(e.defis || {}) === '{}' && J(e.records) === '{}', '3 défi abandonné après un tour : aucun record (défis ' + J(e.defis) + ', classiques ' + J(e.records) + ')');
  await p.selectOption('#modeSel', 'defi');
  await p.click('#panBtn');
  await phase(p, 'attente'); await p.click('#panBtn');
  await jouer(p, 4);
  await recharger(p);                               /* abandon par rechargement en plein tour */
  e = await E(p);
  dire(J(e.defis || {}) === '{}' && J(e.records) === '{}', '3 défi abandonné par rechargement en plein tour : aucun record (défis ' + J(e.defis) + ', classiques ' + J(e.records) + ')');

  /* ---------- 8 : non-régression libre et contre-la-montre ---------- */
  await p.selectOption('#modeSel', 'chrono');
  await jouer(p, 2);
  e = await E(p);
  a = await affiche(p);
  dire(J(e.records) === '{}' && a.label === 'Meilleur temps', '8 contre-la-montre : pas de record classique, la case montre « ' + a.label + ' » (' + J(e.records) + ')');
  await p.selectOption('#modeSel', 'libre');
  await jouer(p, 2);
  e = await E(p);
  a = await affiche(p);
  const k8 = Object.keys(e.records);
  dire(k8.length === 1 && e.records[k8[0]] === e.cells.filter(Boolean).length && a.label === 'Record' && a.valeur.indexOf(String(e.records[k8[0]])) === 0,
    '8 partie libre : le record classique s’inscrit et s’affiche (' + J(e.records) + ', « ' + a.valeur + ' »)');
  dire(p.erreurs.length === 0, '3/8 aucune erreur de page (' + p.erreurs.join(' | ') + ')');

  /* ---------- 5 : migration d'une sauvegarde d'avant ---------- */
  const ancienne = J({ variant: 'croix', pace: 'libre', palette: 'hetre', mode: 'libre', diagonals: false, hints: false,
    records: { 'croix|ortho|libre': 5, 'triangle|ortho|libre': 2 }, temps: { 'croix|ortho|libre': 300 } });
  p = await neuve(ancienne);
  e = await E(p);
  a = await affiche(p);
  dire(e.records['croix|ortho|libre'] === 5 && e.records['triangle|ortho|libre'] === 2 && J(e.defis || null) === '{}',
    '5 sauvegarde d’avant : records classiques repris tels quels, aucun record de défi inventé (classiques ' + J(e.records) + ', défis ' + J(e.defis) + ')');
  dire(e.temps['croix|ortho|libre'] === 300, '5 meilleur temps du contre-la-montre repris (' + J(e.temps) + ')');
  dire(a.label === 'Record' && a.valeur.indexOf('5') === 0, '5 affiché en mode libre : « ' + a.label + ' » « ' + a.valeur + ' »');
  dire(p.erreurs.length === 0, '5 aucune erreur de page (' + p.erreurs.join(' | ') + ')');

  /* ---------- 6 : sauvegardes hostiles ---------- */
  const hostiles = [
    { records: { 'croix|ortho|libre': 4 }, defis: 'n’importe quoi' },
    { records: { 'croix|ortho|libre': 4 }, defis: [1, 2, 3] },
    { records: { 'croix|ortho|libre': 4 }, defis: { 'croix|ortho|libre': { pions: -1, temps: 10 }, 'triangle|ortho|libre': { pions: 2, temps: 'a' },
        'lune|ortho|libre': { pions: 1, temps: 1 }, '__proto__': { pions: 1, temps: 1 }, 'croix|diag|libre': null, 'octogone|ortho|libre': 3,
        'petit|diag|libre': { pions: 1e9, temps: 1 }, 'decouverte|ortho|libre': { pions: 2.5, temps: Infinity } } },
    { records: 'x', temps: [], defis: { 'croix|ortho|libre': { pions: 3, temps: 42, toString: 'y' } } }
  ];
  for (let i = 0; i < hostiles.length; i++) {
    const base = { variant: 'croix', pace: 'libre', mode: 'libre' };
    p = await neuve(J(Object.assign(base, hostiles[i])));
    e = await E(p);
    const joue = await jouer(p, 1);
    const def = e.defis || {};
    const propres = Object.keys(def).every(k => /^[a-z]+\|(ortho|diag)\|[a-z]+$/.test(k) && Number.isInteger(def[k].pions) && def[k].pions >= 0 && def[k].pions <= 99 &&
      Number.isInteger(def[k].temps) && def[k].temps >= 0 && Object.keys(def[k]).sort().join() === 'pions,temps');
    const attendu = i === 3 ? J({ 'croix|ortho|libre': { pions: 3, temps: 42 } }) : '{}';
    dire(p.erreurs.length === 0 && joue === 1 && propres && J(def) === attendu,
      '6 sauvegarde hostile n° ' + (i + 1) + ' : page jouable, records de défi nettoyés (' + J(def) + ', erreurs : ' + (p.erreurs.join(' | ') || 'aucune') + ')');
  }

  /* ---------- 9 : la case sur téléphone ---------- */
  for (const [w, h] of [[320, 568], [740, 360], [568, 320]]) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    await ctx.addInitScript((k) => { if (!window.sessionStorage.getItem('pose')) { window.localStorage.setItem(k, JSON.stringify({ variant: 'triangle', pace: 'libre', mode: 'libre',
      defis: { 'triangle|ortho|libre': { pions: 13, temps: 3599 } } })); window.sessionStorage.setItem('pose', '1'); } }, STORE);
    p = await ctx.newPage();
    p.erreurs = []; p.on('pageerror', e => p.erreurs.push(e.message.split('\n')[0]));
    await p.goto(URL); await p.waitForFunction(() => window.__solitaire);
    await p.selectOption('#modeSel', 'defi');
    await p.click('#panBtn'); await phase(p, 'attente'); await p.click('#panBtn');
    const m = await p.evaluate(() => {
      const dd = document.getElementById('statBest'), pg = document.getElementById('statPegs');
      const r = dd.getBoundingClientRect(), rp = pg.getBoundingClientRect(), rc = dd.parentNode.getBoundingClientRect();
      return { texte: dd.textContent.replace(/\s+/g, ' ').trim(), titre: dd.title, deborde: dd.scrollWidth > dd.clientWidth + 1, h: Math.round(r.height), hPions: Math.round(rp.height),
        droite: Math.round(rc.right), page: document.documentElement.scrollWidth };
    });
    dire(!m.deborde && m.h === m.hPions && m.droite <= w && m.page <= w && /^13 pions$/.test(m.texte) && /59:59/.test(m.titre) && p.erreurs.length === 0,
      '9 ' + w + ' × ' + h + ' en défi : « ' + m.texte + ' » (infobulle « ' + m.titre + ' »), hauteur ' + m.h + ' px comme « Pions » ' + m.hPions + ' px, bord droit ' + m.droite + ', page ' + m.page + ' px');
    await ctx.close();
  }

  await nav.close();
  console.log(ko ? '\n' + ko + ' échec(s)' : '\ntout passe');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
