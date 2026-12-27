/*
 * Taquin — revue n° 5, constat J2 : un record de temps de 0 seconde est un
 * vrai record. Il doit s'afficher « 0:00 » et ne pas être remplacé par un
 * temps plus long.
 *
 *   node jeux-qualite/tests/taquin/j2-record-zero.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../taquin/index.html');
const STORE = 'taquin.v1';
(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const ctx = await nav.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await page.goto(URL);
  await page.waitForFunction(() => window.__taquin);

  /* une partie neuve en 3 × 3 (chronomètre à zéro), puis une position posée */
  const neuve3 = (cases) => page.evaluate((c) => {
    const s = document.getElementById('selTaille');
    s.value = '3'; s.dispatchEvent(new Event('change'));
    window.__taquin.poser(c);
  }, cases);
  const lu = () => page.evaluate(() => ({
    etat: window.__taquin.etat(),
    temps: document.getElementById('recTemps').textContent,
    coups: document.getElementById('recCoups').textContent,
    verdict: document.getElementById('verdictTexte').textContent
  }));

  /* 1. résolu en un coup : le chronomètre n'a pas le temps d'atteindre 1 s */
  await neuve3([1, 2, 3, 4, 5, 6, 7, 0, 8]);
  await page.evaluate(() => window.__taquin.jouer(8));
  let r = await lu();
  dire(r.etat.resolu && r.etat.secondes === 0 && r.etat.records['3'].temps === 0,
    '1 préparation : grille résolue en 0 s, record de temps enregistré à 0 (' + JSON.stringify(r.etat.records['3']) + ')');
  dire(r.temps === '0:00', '1 le record de 0 s s’affiche « 0:00 » (affiché : « ' + r.temps + ' »)');

  /* 2. une résolution plus lente ne remplace pas ce record */
  await neuve3([1, 2, 3, 4, 5, 6, 0, 7, 8]);
  await page.evaluate(() => window.__taquin.jouer(7));
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__taquin.jouer(8));
  r = await lu();
  dire(r.etat.resolu && r.etat.secondes >= 1, '2 préparation : seconde grille résolue en ' + r.etat.secondes + ' s');
  dire(r.etat.records['3'].temps === 0, '2 le record de temps reste à 0 s après une résolution plus lente (record : ' + r.etat.records['3'].temps + ' s)');
  dire(!/temps battu|Deux records/.test(r.verdict), '2 le verdict n’annonce pas un record de temps battu (« ' + r.verdict + ' »)');
  dire(r.temps === '0:00', '2 l’affichage reste « 0:00 » (affiché : « ' + r.temps + ' »)');

  /* 3. le record de 0 s survit à un rechargement */
  await page.reload();
  await page.waitForFunction(() => window.__taquin);
  await page.evaluate(() => { const s = document.getElementById('selTaille'); s.value = '3'; s.dispatchEvent(new Event('change')); });
  r = await lu();
  dire(r.etat.records['3'].temps === 0 && r.temps === '0:00', '3 après rechargement, le record de 0 s est toujours là (affiché : « ' + r.temps + ' »)');

  /* 4. une sauvegarde sans temps valable n'invente pas un record de 0 s */
  for (const [brut, nom] of [
    [{ '3': { coups: 12 } }, 'temps absent'],
    [{ '3': { coups: 12, temps: 'abc' } }, 'temps texte'],
    [{ '3': { coups: 12, temps: -4 } }, 'temps négatif'],
    [{ '3': { coups: 12, temps: null } }, 'temps nul (null)']
  ]) {
    /* la sauvegarde est posée avant que la page ne s'exécute */
    const p2 = await ctx.newPage();
    await p2.addInitScript(({ k, rec }) => { window.localStorage.setItem(k, JSON.stringify({ taille: '3', records: rec })); }, { k: STORE, rec: brut });
    await p2.goto(URL);
    await p2.waitForFunction(() => window.__taquin);
    const a = await p2.evaluate(() => ({ temps: document.getElementById('recTemps').textContent, coups: document.getElementById('recCoups').textContent, rec: window.__taquin.etat().records['3'] }));
    dire(a.temps === '—' && a.coups === '12', '4 sauvegarde avec ' + nom + ' : pas de record de temps inventé (temps « ' + a.temps + ' », coups « ' + a.coups + ' », ' + JSON.stringify(a.rec) + ')');
    /* et la première résolution l'inscrit */
    await p2.evaluate(() => { window.__taquin.poser([1, 2, 3, 4, 5, 6, 7, 0, 8]); window.__taquin.jouer(8); });
    const b = await p2.evaluate(() => ({ temps: document.getElementById('recTemps').textContent, rec: window.__taquin.etat().records['3'] }));
    dire(typeof b.rec.temps === 'number' && b.temps === '0:00', '4 ' + nom + ' : la première résolution inscrit bien un temps (« ' + b.temps + ' »)');
    await p2.close();
  }

  dire(err.length === 0, 'aucune erreur de page (' + err.join(' | ') + ')');
  await nav.close();
  console.log(ko ? '\n' + ko + ' échec(s)' : '\ntout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
