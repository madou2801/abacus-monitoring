/*
 * Memory — paires, tours à plusieurs, fermeture différée, clavier, sauvegardes.
 *
 *   node jeux-qualite/tests/memory/memory.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../memory/index.html');
(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const page = await nav.newPage({ viewport: { width: 1180, height: 860 } });
  const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await page.goto(URL);
  await page.waitForFunction(() => window.__memory);

  /* 1. chaque taille : bon nombre de cartes, chaque motif exactement deux fois */
  const r1 = await page.evaluate(() => {
    const out = [];
    ['12', '16', '20', '30'].forEach((t) => {
      for (let k = 0; k < 50; k++) {
        const s = document.getElementById('selTaille'); s.value = t; s.dispatchEvent(new Event('change'));
        const e = window.__memory.etat();
        const compte = {};
        e.paquet.forEach((m) => { compte[m] = (compte[m] || 0) + 1; });
        const bon = e.paquet.length === +t && Object.keys(compte).every((m) => compte[m] === 2) &&
                    Object.keys(compte).length === +t / 2 &&
                    document.querySelectorAll('.carte').length === +t;
        out.push(bon);
      }
    });
    return { bons: out.filter(Boolean).length, total: out.length, motifs: window.__memory.motifs };
  });
  dire(r1.bons === r1.total, '1 200 donnes sur 4 tailles : chaque motif exactement deux fois (' + r1.bons + '/' + r1.total + ', ' + r1.motifs + ' motifs disponibles)');

  /* 2. seul : paire trouvee, erreur, fin, record */
  const r2 = await page.evaluate(async () => {
    const M = window.__memory;
    const s = document.getElementById('selTaille'); s.value = '12'; s.dispatchEvent(new Event('change'));
    const j = document.getElementById('selJoueurs'); j.value = '1'; j.dispatchEvent(new Event('change'));
    let e = M.etat();
    /* une erreur volontaire : deux cartes de motifs differents */
    const a = 0; let b = 1; while (e.paquet[b] === e.paquet[a]) b++;
    M.retourner(a); M.retourner(b);
    const apresErreur = M.etat();
    M.retourner(a);                      /* un appui pendant l'attente referme */
    const apresReferme = M.etat();
    /* puis on trouve toutes les paires */
    const ou = {};
    e.paquet.forEach((m, i) => { (ou[m] = ou[m] || []).push(i); });
    Object.keys(ou).forEach((m) => { M.retourner(ou[m][0]); M.retourner(ou[m][1]); });
    const fin = M.etat();
    return { erreur: { vues: apresErreur.vues.length, essais: apresErreur.essais },
             referme: apresReferme.vues.length, fini: fin.fini, essais: fin.essais,
             toutes: fin.trouvees.every(Boolean), record: fin.records['12'],
             verdict: document.getElementById('verdictTitre').textContent };
  });
  dire(r2.erreur.vues === 2 && r2.erreur.essais === 1 && r2.referme === 0,
    '2a une erreur laisse deux cartes visibles, un appui les referme : ' + JSON.stringify(r2.erreur) + ' → ' + r2.referme);
  dire(r2.fini && r2.toutes && r2.essais === 7 && r2.record && r2.record.essais === 7,
    '2b partie finie : ' + r2.essais + ' essais (1 erreur + 6 paires), record ' + JSON.stringify(r2.record) + ', « ' + r2.verdict + ' »');

  /* 3. a plusieurs : rejouer sur une paire, passer la main sur une erreur */
  const r3 = await page.evaluate(() => {
    const M = window.__memory;
    const j = document.getElementById('selJoueurs'); j.value = '3'; j.dispatchEvent(new Event('change'));
    let e = M.etat();
    const ou = {};
    e.paquet.forEach((m, i) => { (ou[m] = ou[m] || []).push(i); });
    const motifs = Object.keys(ou);
    /* joueur 1 trouve une paire -> rejoue */
    M.retourner(ou[motifs[0]][0]); M.retourner(ou[motifs[0]][1]);
    const s1 = M.etat();
    /* joueur 1 se trompe -> la main passe au joueur 2 */
    M.retourner(ou[motifs[1]][0]); M.retourner(ou[motifs[2]][0]);
    M.refermer();
    const s2 = M.etat();
    /* joueur 2 trouve tout le reste */
    for (let k = 1; k < motifs.length; k++) { M.retourner(ou[motifs[k]][0]); M.retourner(ou[motifs[k]][1]); }
    const s3 = M.etat();
    return { apresPaire: { actif: s1.actif, scores: s1.scores }, apresErreur: { actif: s2.actif },
             fin: { scores: s3.scores, fini: s3.fini }, verdict: document.getElementById('verdictTitre').textContent };
  });
  dire(r3.apresPaire.actif === 0 && r3.apresPaire.scores[0] === 1 && r3.apresErreur.actif === 1,
    '3a à trois : une paire fait rejouer (joueur ' + (r3.apresPaire.actif + 1) + '), une erreur passe la main (joueur ' + (r3.apresErreur.actif + 1) + ')');
  dire(r3.fin.fini && r3.fin.scores.join(',') === '1,5,0' && r3.verdict === 'Joueur 2 gagne',
    '3b fin à trois : scores ' + r3.fin.scores.join('-') + ', « ' + r3.verdict + ' »');

  /* 4. par l'interface : clic puis clavier */
  await page.evaluate(() => { const j = document.getElementById('selJoueurs'); j.value = '1'; j.dispatchEvent(new Event('change')); });
  await page.click('[data-carte="0"]');
  await page.waitForTimeout(100);
  const vueClic = await page.evaluate(() => document.querySelector('[data-carte="0"]').getAttribute('data-vue'));
  await page.focus('[data-carte="0"]');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const e4 = await page.evaluate(() => window.__memory.etat());
  dire(vueClic === 'true' && e4.essais === 1, '4 clic puis flèche et Entrée : carte retournée=' + vueClic + ', essais=' + e4.essais);

  /* 5. sauvegardes hostiles */
  let bons = 0;
  const charges = ['null', '[]', '"x"', '{"taille":"constructor"}', '{"joueurs":99}', '{"records":{"16":{"essais":-3,"temps":1e308}}}', '{"records":null}'];
  for (const c of charges) {
    const ctx = await nav.newContext(); const p = await ctx.newPage();
    const e2 = []; p.on('pageerror', (e) => e2.push(e.message));
    await p.addInitScript((v) => { try { localStorage.setItem('memory.v1', v); } catch (e) {} }, c);
    await p.goto(URL); await p.waitForTimeout(200);
    const ok = await p.evaluate(() => { const e = window.__memory && window.__memory.etat(); return !!e && e.paquet.length === +e.taille && e.joueurs >= 1 && e.joueurs <= 4; });
    if (ok && !e2.length) bons++;
    await ctx.close();
  }
  dire(bons === charges.length, '5 sauvegardes hostiles : ' + bons + '/' + charges.length);

  /* 6. mobile : 30 cartes, la plus petite carte */
  for (const [l, h] of [[390, 844], [320, 568]]) {
    const ctx = await nav.newContext({ viewport: { width: l, height: h }, hasTouch: true, isMobile: true });
    const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(250);
    await p.evaluate(() => { const s = document.getElementById('selTaille'); s.value = '30'; s.dispatchEvent(new Event('change')); });
    await p.waitForTimeout(150);
    const r = await p.evaluate(() => {
      const c = document.querySelector('.carte').getBoundingClientRect();
      return { debord: document.documentElement.scrollWidth > window.innerWidth + 1, l: Math.round(c.width), h: Math.round(c.height),
               colonnes: getComputedStyle(document.getElementById('cartes')).gridTemplateColumns.split(' ').length };
    });
    dire(!r.debord && r.l >= 44, '6 ' + l + ' × ' + h + ' à 30 cartes : ' + r.colonnes + ' colonnes, carte de ' + r.l + ' × ' + r.h + ' px');
    if (l === 390) { await p.click('[data-carte="3"]'); await p.click('[data-carte="8"]'); await p.waitForTimeout(450);
      await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'memory-mobile.png') }); }
    await ctx.close();
  }

  /* capture bureau avec quelques cartes retournees */
  await page.evaluate(() => {
    const s = document.getElementById('selTaille'); s.value = '20'; s.dispatchEvent(new Event('change'));
    const j = document.getElementById('selJoueurs'); j.value = '2'; j.dispatchEvent(new Event('change'));
    const M = window.__memory, e = M.etat(), ou = {};
    e.paquet.forEach((m, i) => { (ou[m] = ou[m] || []).push(i); });
    const ms = Object.keys(ou);
    [0, 1, 2].forEach((k) => { M.retourner(ou[ms[k]][0]); M.retourner(ou[ms[k]][1]); });
    M.retourner(ou[ms[3]][0]); M.retourner(ou[ms[4]][0]);
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: require('path').join(require('os').tmpdir(), 'memory-bureau.png') });

  dire(err.length === 0, '7 aucune erreur de script : ' + JSON.stringify(err));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
})();
