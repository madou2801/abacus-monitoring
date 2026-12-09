/*
 * Awalé — interface : état décidé au clic, annulation, clavier, sauvegardes hostiles, téléphone.
 *
 *   node jeux-qualite/tests/awale/interface.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../awale/index.html');
(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const ctx = await nav.newContext({ viewport: { width: 1180, height: 860 } });
  const page = await ctx.newPage();
  const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await page.addInitScript(() => { try { localStorage.setItem('awale.v1', JSON.stringify({ mode: 'duo' })); } catch (e) {} });
  await page.goto(URL);
  await page.waitForFunction(() => window.__awale);

  /* 1. un coup au clic : la regle est tranchee tout de suite, l'animation suit */
  await page.click('[data-case="2"]');
  const pendant = await page.evaluate(() => { const s = window.__awale.etat(); return { cases: s.etat.cases.join(','), trait: s.etat.trait, occupe: s.occupe }; });
  await page.waitForTimeout(1400);
  const apres = await page.evaluate(() => { const s = window.__awale.etat();
    return { occupe: s.occupe, affiche: [...document.querySelectorAll('.case .compte')].map((t) => t.textContent).join(',') }; });
  dire(pendant.cases === '4,4,0,5,5,5,5,4,4,4,4,4' && pendant.trait === 2 && pendant.occupe === true,
    '1a l’état est tranché dès le clic, pendant l’animation : ' + pendant.cases + ', trait ' + pendant.trait);
  dire(!apres.occupe && apres.affiche === '4,4,0,5,5,5,5,4,4,4,4,4', '1b après l’animation le plateau affiche le même état : ' + apres.affiche);

  /* 2. un clic pendant l'animation est ignore ; un clic chez l'adversaire aussi */
  await page.click('[data-case="7"]');                 /* nord joue */
  await page.click('[data-case="8"]', { force: true });   /* pendant l'animation */
  await page.waitForTimeout(1500);
  const e2 = await page.evaluate(() => window.__awale.etat());
  dire(e2.coups === 2 && e2.etat.trait === 1, '2 clic pendant l’animation ignoré : ' + e2.coups + ' coups joués, trait ' + e2.etat.trait);

  /* 3. annulation */
  await page.click('#btnAnnuler'); await page.waitForTimeout(150);
  const e3 = await page.evaluate(() => window.__awale.etat());
  dire(e3.coups === 1 && e3.etat.trait === 2 && e3.etat.cases.join(',') === '4,4,0,5,5,5,5,4,4,4,4,4', '3 annulation : retour à ' + e3.etat.cases.join(',') + ', trait ' + e3.etat.trait);

  /* 4. fin de partie par majorite, score, verdict, puis annulation de la victoire */
  await page.evaluate(() => window.__awale.poser({ cases: [0,0,0,0,0,1, 1,0,0,0,0,3], greniers: [0,23,20], trait: 1, sansPrise: 0, fini: 0, raison: '' }));
  await page.click('[data-case="5"]'); await page.waitForTimeout(900);
  const e4 = await page.evaluate(() => ({ s: window.__awale.etat(), v: document.getElementById('verdictTitre').textContent, t: document.getElementById('verdictTexte').textContent }));
  dire(e4.s.etat.fini === 1 && e4.s.etat.greniers[1] === 25 && e4.s.score[1] === 1, '4a victoire à 25 graines : « ' + e4.v + ' », ' + e4.t);
  await page.click('#btnAnnuler'); await page.waitForTimeout(150);
  const e4b = await page.evaluate(() => window.__awale.etat());
  dire(e4b.etat.fini === 0 && e4b.score[1] === 0 && e4b.etat.trait === 1, '4b annuler la victoire rend le point et le trait : score ' + e4b.score[1] + ', trait ' + e4b.etat.trait);

  /* 5. coup interdit parce qu'il affamerait */
  await page.evaluate(() => window.__awale.poser({ cases: [1,0,0,0,0,3, 0,0,0,0,0,0], greniers: [0,20,24], trait: 1, sansPrise: 0, fini: 0, raison: '' }));
  await page.click('[data-case="0"]'); await page.waitForTimeout(200);
  const e5 = await page.evaluate(() => ({ coups: window.__awale.etat().coups, a: document.getElementById('annonce').textContent }));
  dire(e5.coups === 0 && /affam/i.test(e5.a), '5 coup qui affame refusé et expliqué : « ' + e5.a + ' »');

  /* 6. clavier : fleches et Entree */
  await page.evaluate(() => window.__awale.poser(window.__awale.etatInitial(1)));
  await page.focus('[data-case="0"]');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter'); await page.waitForTimeout(1300);
  const e6 = await page.evaluate(() => window.__awale.etat());
  dire(e6.etat.cases[2] === 0 && e6.coups === 1, '6 clavier : deux flèches puis Entrée sèment la case 3 (' + e6.etat.cases.join(',') + ')');
  await page.screenshot({ path: require('path').join(require('os').tmpdir(), 'awale-bureau.png') });

  /* 7. contre la machine : elle repond, et on ne peut pas annuler son ouverture */
  const ctx2 = await nav.newContext({ viewport: { width: 1180, height: 860 } });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await p2.addInitScript(() => { try { localStorage.setItem('awale.v1', JSON.stringify({ mode: 'ia', niveau: 'moyen', ouvreur: 2 })); } catch (e) {} });
  await p2.goto(URL); await p2.waitForFunction(() => window.__awale);
  await p2.waitForTimeout(2600);
  const e7 = await p2.evaluate(() => ({ s: window.__awale.etat(), annulable: !document.getElementById('btnAnnuler').disabled }));
  dire(e7.s.coups === 1 && e7.s.etat.trait === 1 && !e7.annulable, '7a la machine ouvre, puis rend la main ; son ouverture ne s’annule pas (bouton inactif=' + !e7.annulable + ')');
  await p2.click('[data-jouable="true"]'); await p2.waitForTimeout(3200);
  const e7b = await p2.evaluate(() => window.__awale.etat());
  dire(e7b.coups === 3 && e7b.etat.trait === 1, '7b après mon coup la machine répond : ' + e7b.coups + ' coups, trait ' + e7b.etat.trait);
  await p2.click('#btnAnnuler'); await p2.waitForTimeout(200);
  const e7c = await p2.evaluate(() => window.__awale.etat());
  dire(e7c.coups === 1 && e7c.etat.trait === 1, '7c annuler reprend mon coup et la réponse : ' + e7c.coups + ' coup restant, trait ' + e7c.etat.trait);
  await ctx2.close();

  /* 8. sauvegardes hostiles */
  let bons = 0; const charges = ['null', '[]', '"x"', '{"mode":"constructor"}', '{"score":null}', '{"score":{"1":-4,"2":1e308}}', '{"ouvreur":7}'];
  for (const c of charges) {
    const cx = await nav.newContext(); const p = await cx.newPage(); const e2 = [];
    p.on('pageerror', (e) => e2.push(e.message));
    await p.addInitScript((v) => { try { localStorage.setItem('awale.v1', v); } catch (e) {} }, c);
    await p.goto(URL); await p.waitForTimeout(200);
    const ok = await p.evaluate(() => { const s = window.__awale && window.__awale.etat(); return !!s && s.etat.cases.length === 12 && document.querySelectorAll('.case').length === 12 && s.score[1] >= 0 && s.score[1] < 1e6; });
    if (ok && !e2.length) bons++;
    await cx.close();
  }
  dire(bons === charges.length, '8 sauvegardes hostiles : ' + bons + '/' + charges.length);

  /* 9. mobile */
  for (const [l, h] of [[390, 844], [320, 568]]) {
    const cx = await nav.newContext({ viewport: { width: l, height: h }, hasTouch: true, isMobile: true });
    const p = await cx.newPage(); await p.goto(URL); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const c = document.querySelector('.case rect').getBoundingClientRect(); const v = document.querySelector('.case .fond').getBoundingClientRect();
      const petits = [...document.querySelectorAll('.btn, select')].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)).filter((x) => x < 44);
      return { debord: document.documentElement.scrollWidth > window.innerWidth + 1, casePx: Math.round(c.width), visible: Math.round(v.width), petits };
    });
    dire(!r.debord && !r.petits.length && r.casePx >= 44, '9 ' + l + ' × ' + h + ' : zone tactile de ' + r.casePx + ' px, case visible de ' + r.visible + ' px' + (r.casePx < 44 ? ' — SOUS 44 px' : ''));
    if (l === 390) await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'awale-mobile.png') });
    await cx.close();
  }
  dire(err.length === 0, '10 aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
})();
