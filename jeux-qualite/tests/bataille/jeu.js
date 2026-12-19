/*
 * Bataille navale — placement, tirs, honnêteté et force de la machine, duo.
 *
 *   node jeux-qualite/tests/bataille/jeu.js
 */
/* Banc de la bataille navale : regles de placement, moteur de tir, qualite et
   honnetete de l'IA, et une partie complete par l'interface. */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../bataille/index.html');

(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };

  const page = await nav.newPage({ viewport: { width: 1280, height: 900 } });
  const err = [];
  page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  /* page ouverte en file:// : les polices du site (/polices/) y sont
     introuvables, c'est prévu (repli sur la police du système, Q5) */
  page.on('console', (m) => { if (m.type() === 'error' && !/\/polices\//.test((m.location() || {}).url || '')) err.push('console: ' + m.text().slice(0, 90)); });
  await page.goto(URL);
  await page.waitForFunction(() => window.__bataille);

  /* ---- 1. placement : bornes, chevauchement, flotte au hasard ---- */
  const r1 = await page.evaluate(() => {
    const B = window.__bataille;
    B.regler('10', 'ia', 'fort');
    const out = { horsBord: [], chevauche: null, hasard: [] };
    /* un porte-avions de 5 ne tient pas a partir de la colonne 6 (index 6) */
    out.horsBord.push(B.casesPour(6, 5, 'h') === null);          /* ligne 0 colonne 6 */
    out.horsBord.push(B.casesPour(60, 5, 'v') === null);          /* ligne 6 colonne 0 */
    out.horsBord.push(B.casesPour(0, 5, 'h') !== null);
    out.horsBord.push(B.casesPour(0, 5, 'v') !== null);
    /* chevauchement refuse */
    B.retirer(1, 'porte-avions'); B.retirer(1, 'croiseur');
    const a = B.poser(1, 'porte-avions', 0, 'h');
    const b = B.poser(1, 'croiseur', 2, 'h');                     /* recouvre 2,3,4,5 */
    out.chevauche = { premier: a, second: b };
    /* 300 flottes au hasard : completes, dans les bornes, sans chevauchement */
    for (let k = 0; k < 300; k++) {
      B.flotteAuHasard(1);
      const e = B.etat();
      const f = e.flottes[1];
      const occ = {};
      let bon = f.length === B.modele().length;
      f.forEach((n) => {
        if (n.cases.length !== n.taille) bon = false;
        n.cases.forEach((c) => { if (c < 0 || c >= e.n * e.n) bon = false; if (occ[c]) bon = false; occ[c] = 1; });
        /* contiguite */
        for (let q = 1; q < n.cases.length; q++) {
          const d = n.cases[q] - n.cases[q - 1];
          if (d !== 1 && d !== e.n) bon = false;
          if (d === 1 && Math.floor(n.cases[q] / e.n) !== Math.floor(n.cases[q - 1] / e.n)) bon = false;
        }
      });
      out.hasard.push(bon);
    }
    return out;
  });
  dire(r1.horsBord.every(Boolean), '1a bornes du placement : ' + JSON.stringify(r1.horsBord));
  dire(r1.chevauche.premier === true && r1.chevauche.second === false,
    '1b chevauchement refuse : ' + JSON.stringify(r1.chevauche));
  dire(r1.hasard.every(Boolean), '1c 300 flottes au hasard valides : ' +
    r1.hasard.filter(Boolean).length + '/300');

  /* ---- 2. moteur de tir ---- */
  const r2 = await page.evaluate(() => {
    const B = window.__bataille;
    B.regler('10', 'ia', 'fort');
    B.retirer(2, 'porte-avions'); B.retirer(2, 'croiseur'); B.retirer(2, 'contre-torpilleur');
    B.retirer(2, 'sous-marin'); B.retirer(2, 'torpilleur');
    B.poser(2, 'torpilleur', 0, 'h');          /* cases 0 et 1 */
    const suite = [];
    suite.push(B.tirer(1, 55).resultat);        /* eau */
    suite.push(B.tirer(1, 55).resultat);        /* deja */
    suite.push(B.tirer(1, 0).resultat);         /* touche */
    const c = B.tirer(1, 1);
    suite.push(c.resultat + (c.navire ? ':' + c.navire.cle : ''));
    const avant = B.toutCoule(2);
    return { suite, toutCoule: avant, coulesVus: B.etat().coulesVus[1] };
  });
  dire(r2.suite[0] === 'rate' && r2.suite[1] === 'deja' && r2.suite[2] === 'touche' &&
       r2.suite[3] === 'coule:torpilleur' && r2.toutCoule === true &&
       r2.coulesVus.indexOf('torpilleur') !== -1,
    '2 moteur de tir : ' + JSON.stringify(r2.suite) + ' toutCoule=' + r2.toutCoule);

  /* ---- 3. qualite de l'IA : coups pour couler une flotte entiere ---- */
  for (const niveau of ['facile', 'moyen', 'fort']) {
    const r = await page.evaluate((niv) => {
      const B = window.__bataille;
      const coups = [];
      for (let partie = 0; partie < 60; partie++) {
        B.regler('10', 'ia', niv);
        B.flotteAuHasard(1);
        B.forcerBataille();
        let n = 0;
        while (!B.toutCoule(1) && n < 100) {
          const i = B.tirIA();
          if (i < 0) break;
          B.tirer(2, i);
          n++;
        }
        coups.push(n);
      }
      coups.sort((a, b) => a - b);
      const moy = coups.reduce((a, b) => a + b, 0) / coups.length;
      return { moyenne: Math.round(moy * 10) / 10, median: coups[30], mini: coups[0], maxi: coups[coups.length - 1] };
    }, niveau);
    console.log('      IA ' + niveau.padEnd(7) + ' : ' + r.moyenne + ' coups en moyenne pour couler 17 cases ' +
      '(médiane ' + r.median + ', de ' + r.mini + ' à ' + r.maxi + ')');
    if (niveau === 'facile') dire(r.moyenne > 80, '3a Mousse tire bien au hasard (> 80 coups)');
    if (niveau === 'moyen') dire(r.moyenne < 80 && r.moyenne > 45, '3b Officier achève ce qu’il touche');
    if (niveau === 'fort') dire(r.moyenne < 60, '3c Amiral cherche en damier (< 60 coups)');
  }

  /* ---- 4. honnetete de l'IA : elle ne doit pas toucher a tous les coups ---- */
  const r4 = await page.evaluate(() => {
    const B = window.__bataille;
    let touches = 0, tirs = 0;
    for (let partie = 0; partie < 40; partie++) {
      B.regler('10', 'ia', 'fort');
      B.flotteAuHasard(1);
      B.forcerBataille();
      for (let k = 0; k < 8; k++) {
        const i = B.tirIA();
        if (i < 0) break;
        const r = B.tirer(2, i);
        tirs++;
        if (r.resultat !== 'rate') touches++;
      }
    }
    return { tirs, touches, taux: Math.round(1000 * touches / tirs) / 10 };
  });
  dire(r4.taux < 60, '4 honnêteté de l’Amiral : ' + r4.taux + ' % de coups au but sur les 8 premiers tirs ' +
    '(une IA qui lirait la flotte serait à 100 %)');

  /* ---- 5. partie complete par l'interface, contre la machine ---- */
  await page.goto(URL);
  await page.waitForFunction(() => window.__bataille);
  await page.evaluate(() => window.__bataille.regler('8', 'ia', 'facile'));
  await page.click('#btnHasard');
  await page.waitForTimeout(150);
  const pretActif = await page.evaluate(() => !document.getElementById('btnPret').disabled);
  await page.click('#btnPret');
  await page.waitForTimeout(400);
  const enBataille = await page.evaluate(() => window.__bataille.etat().phase);
  /* on tire sur toutes les cases jusqu'a la fin, par l'interface */
  /* Borne en temps, pas en iterations : une manche dure ~1,5 s et la boucle
     tourne une dizaine de fois par manche, si bien qu'un plafond de 400 tours
     etait atteint quand la flotte se trouvait en fin de balayage. */
  const debut = Date.now();
  let raison = 'temps';
  while (Date.now() - debut < 150000) {
    const fini = await page.evaluate(() => window.__bataille.etat().fini);
    if (fini) break;
    const cible = await page.evaluate(() => {
      const e = window.__bataille.etat();
      if (e.trait !== 1) return -1;
      for (let i = 0; i < e.n * e.n; i++) if (e.tirs[1][i] === 0) return i;
      return -1;
    });
    if (cible < 0) { await page.waitForTimeout(160); continue; }
    /* peindreGrille reconstruit le SVG a chaque rafraichissement : garder une
       poignee d'element la rend obsolete, on re-resout donc le selecteur. */
    try {
      await page.click('#grilleCible [data-case="' + cible + '"]', { timeout: 2000 });
    } catch (e) { raison = 'clic refuse : ' + String(e.message).split('\n')[0]; break; }
    await page.waitForTimeout(90);
  }
  const fin = await page.evaluate(() => {
    const e = window.__bataille.etat();
    return { fini: e.fini, score: e.score, phase: e.phase,
             verdict: document.getElementById('verdictTitre').textContent };
  });
  dire(pretActif && enBataille === 'bataille' && fin.fini > 0 && (fin.score[1] + fin.score[2]) === 1,
    '5 partie complète par l’interface (' + Math.round((Date.now() - debut) / 1000) + ' s, sortie : ' + (fin.fini ? 'fin de manche' : raison) + ') : vainqueur=' + fin.fini + ', score=' +
    JSON.stringify(fin.score) + ', verdict « ' + fin.verdict + ' »');

  dire(err.length === 0, '6 aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
  process.exit(ko ? 1 : 0);
})();
