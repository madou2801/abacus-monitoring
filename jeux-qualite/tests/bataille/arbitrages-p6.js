/*
 * Bataille navale — point 7 de l'arbitrage (tir en deux temps) : seulement si
 * `pointerType === 'touch'`. Souris, STYLET et clavier tirent d'un seul geste ;
 * le doigt vise puis confirme. Le banc B6 couvrait doigt, souris et clavier,
 * pas le stylet : c'est l'ajout ici.
 *
 *   node jeux-qualite/tests/bataille/arbitrages-p6.js      (port 3913)
 *
 * Stylet : événements `Input.dispatchMouseEvent` du protocole de Chromium avec
 * `pointerType: 'pen'` (émulation, pas un vrai stylet). Doigt : `touchscreen.tap`.
 * Parties 1 : jeu local (page servie par le faux serveur). Partie 2 : en ligne,
 * serveur SIMULÉ du protocole 2, on compte les coups envoyés.
 */
'use strict';
const O = require('./revue5-outils');
const F = require('./arbitrages-outils');
const PORT = Number(process.argv[2] || 3913);
const URL = 'http://127.0.0.1:' + PORT + '/bataille/';
const TEL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

O.executer(async (nav, c, menage) => {
  const srv = await F.fauxServeur(PORT, { protocole: 2 });
  menage.push(() => srv.fermer());
  const err = [];

  const centre = (p, i) => p.evaluate((k) => {
    const n = document.querySelector('#grilleCible [data-case="' + k + '"]');
    n.scrollIntoView({ block: 'center' });
    const r = n.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, i);
  const geste = async (p, cdp, type, i) => {
    await p.evaluate(() => { window.__types = []; });
    const pt = await centre(p, i);
    if (type === 'souris') await p.mouse.click(pt.x, pt.y);
    else if (type === 'doigt') await p.touchscreen.tap(pt.x, pt.y);
    else if (type === 'stylet') {
      for (const t of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await cdp.send('Input.dispatchMouseEvent', { type: t, x: pt.x, y: pt.y, button: t === 'mouseMoved' ? 'none' : 'left',
          buttons: t === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'pen' });
      }
    } else {
      /* le curseur est sur la case i (dernière visée) : flèche à droite, Entrée */
      await p.focus('#grilleCible [data-case="' + i + '"]');
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('Enter');
    }
    await p.waitForTimeout(150);
    return p.evaluate(() => window.__types.slice());
  };
  const tires = async (p) => (await O.etat(p)).tirs[1].reduce((n, v, k) => (v ? n.concat(k) : n), []);
  const visee = (p) => p.evaluate(() => { const v = document.querySelector('#grilleCible .visee'); return v ? +v.getAttribute('data-visee') : -1; });
  const monTour = (p, n) => O.jusqua(p, (k) => {
    const e = window.__bataille.etat();
    return e.trait === 1 && e.phase === 'bataille' && e.tirs[2].filter(Boolean).length >= k && !!document.querySelector('#grilleCible .case-tir[role="button"]');
  }, n, 5000);

  /* ---------- 1. jeu local ---------- */
  const page = await O.ouvrir(nav, URL, TEL, err);
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(() => {
    document.addEventListener('pointerup', (e) => window.__types && window.__types.push(e.pointerType), true);
    const B = window.__bataille; B.regler('10', 'ia', 'facile'); B.flotteAuHasard(1); B.forcerBataille();
  });
  let types = await geste(page, cdp, 'souris', 12);
  let t = await tires(page);
  c.dire(types[0] === 'mouse' && t.join() === '12', 'P6a souris (pointerType ' + JSON.stringify(types) + ') : un clic, tirs ' + JSON.stringify(t));
  await monTour(page, 1);
  types = await geste(page, cdp, 'stylet', 23);
  t = await tires(page);
  c.dire(types[0] === 'pen' && t.join() === '12,23', 'P6b stylet (pointerType ' + JSON.stringify(types) + ') : un appui, tirs ' + JSON.stringify(t));
  await monTour(page, 2);
  types = await geste(page, cdp, 'clavier', 23);
  t = await tires(page);
  c.dire(t.join() === '12,23,24', 'P6c clavier (flèche puis Entrée) : un geste, tirs ' + JSON.stringify(t));
  await monTour(page, 3);
  types = await geste(page, cdp, 'doigt', 45);
  const t1 = await tires(page), v1 = await visee(page);
  await geste(page, cdp, 'doigt', 45);
  const t2 = await tires(page);
  c.dire(types[0] === 'touch' && t1.length === 3 && v1 === 45 && t2.length === 4 && t2.indexOf(45) !== -1,
    'P6d doigt (pointerType ' + JSON.stringify(types) + ') : premier toucher vise (' + v1 + ', ' + (t1.length - 3) + ' tir), second tire (' + JSON.stringify(t2) + ')');

  /* ---------- 2. en ligne : coups envoyés ---------- */
  const A = await O.ouvrir(nav, URL, TEL, err);
  const cdpA = await A.context().newCDPSession(A);
  await A.evaluate(() => { document.addEventListener('pointerup', (e) => window.__types && window.__types.push(e.pointerType), true); });
  const code = await O.creerSalon(A);
  const Bob = await O.ouvrir(nav, URL, TEL, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  for (const q of [A, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');
  const coups = () => srv.de('coup').filter((m) => typeof m.coup === 'number');
  const tirBob = async (k) => {
    await O.jusqua(Bob, () => { const e = window.__bataille.etat(); return e.trait === 2 && !!document.querySelector('#grilleCible .case-tir[role="button"]'); });
    const pt = await centre(Bob, k);
    await Bob.mouse.click(pt.x, pt.y);
    await O.jusqua(A, () => window.__bataille.etat().trait === 1);
  };
  types = await geste(A, cdpA, 'stylet', 5);
  await A.waitForTimeout(300);
  let cs = coups();
  c.dire(types[0] === 'pen' && cs.length === 1 && cs[0].coup === 5 && cs[0].numero === 0,
    'P6e en ligne, stylet : un appui, coups envoyés ' + JSON.stringify(cs.map((m) => [m.coup, m.numero])));
  await tirBob(0);
  await geste(A, cdpA, 'doigt', 6);
  await A.waitForTimeout(300);
  const apres1 = coups().length;
  await geste(A, cdpA, 'doigt', 6);
  await A.waitForTimeout(300);
  cs = coups();
  c.dire(apres1 === 2 && cs.length === 3 && cs[2].coup === 6 && cs[2].numero === 2,
    'P6f en ligne, doigt : premier toucher ' + (apres1 - 2) + ' coup, second ' + JSON.stringify([cs[2].coup, cs[2].numero]));
  await tirBob(1);
  types = await geste(A, cdpA, 'souris', 7);
  await A.waitForTimeout(300);
  cs = coups();
  c.dire(cs.length === 5 && cs[4].coup === 7, 'P6g en ligne, souris : un clic, ' + (cs.length - 4) + ' coup envoyé');
  c.dire(err.length === 0, 'P6h aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
