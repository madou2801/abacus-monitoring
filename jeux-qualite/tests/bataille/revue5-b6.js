/*
 * Bataille navale — B6 : au doigt, le tir se fait en deux temps (viser, puis
 * confirmer sur la même case ou par le bouton « Tirer ») ; souris et clavier
 * tirent toujours d'un seul geste.
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-b6.js
 *
 * Les parties 1 à 3 ouvrent la page depuis le disque ; la partie 4 (en ligne)
 * demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT.
 */
const path = require('path');
const O = require('./revue5-outils');
const FICHIER = 'file://' + path.resolve(__dirname, '../../../bataille/index.html');
const TEL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

O.executer(async (nav, c) => {
  const err = [];
  const page = await O.ouvrir(nav, FICHIER, TEL, err);
  const centre = (p, sel) => p.evaluate((s) => {
    const n = document.querySelector(s);
    n.scrollIntoView({ block: 'center' });
    const r = n.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: Math.round(r.width) };
  }, sel);
  const toucher = async (p, sel) => { const pt = await centre(p, sel); await p.touchscreen.tap(pt.x, pt.y); await p.waitForTimeout(120); return pt; };
  const tires = async (p, qui) => (await O.etat(p)).tirs[qui || 1].reduce((n, v, i) => (v ? n.concat(i) : n), []);
  const vue = (p) => p.evaluate(() => {
    const v = document.querySelector('#grilleCible .visee');
    const b = document.getElementById('btnTirer');
    return { visee: v ? +v.getAttribute('data-visee') : -1, bouton: !!(b && b.offsetParent), texte: b ? b.textContent.trim() : null,
             annonce: document.getElementById('annonce').textContent };
  });
  const preparer = () => page.evaluate(() => {
    const B = window.__bataille;
    B.regler('10', 'ia', 'facile');
    B.flotteAuHasard(1);
    B.forcerBataille();
  });
  /* La machine a répondu n fois et la mer adverse accepte de nouveau un tir. */
  const monTour = (p, n) => O.jusqua(p, (k) => {
    const e = window.__bataille.etat();
    return e.trait === 1 && e.phase === 'bataille' && e.tirs[2].filter(Boolean).length >= k &&
      !!document.querySelector('#grilleCible .case-tir[role="button"]');
  }, n, 5000);

  /* ---------- 1. premier toucher : viser ; autre case : déplacer ; même case : tirer ---------- */
  await preparer();
  await page.evaluate(() => { window.__types = []; document.addEventListener('pointerup', (e) => window.__types.push(e.pointerType), true); });
  const pt = await toucher(page, '#grilleCible [data-case="12"]');
  let v = await vue(page), t = await tires(page);
  const types = await page.evaluate(() => window.__types);
  c.dire(types[0] === 'touch', 'B6a le banc touche bien au doigt : pointerType ' + JSON.stringify(types) + ', case de ' + pt.l + ' px');
  c.dire(t.length === 0 && v.visee === 12 && v.bouton && /C2/.test(v.annonce),
    'B6b premier toucher en C2 : ' + (t.length ? 'TIR en ' + t.join(',') : 'aucun tir') + ', visée ' + v.visee +
    ', bouton « ' + (v.bouton ? v.texte : 'absent') + ' », annonce « ' + v.annonce + ' »');
  await toucher(page, '#grilleCible [data-case="25"]');
  v = await vue(page); t = await tires(page);
  c.dire(t.length === 0 && v.visee === 25 && /F3/.test(v.texte || ''), 'B6c toucher une autre case déplace la visée : visée ' + v.visee + ', ' + t.length + ' tir, bouton « ' + v.texte + ' »');
  await toucher(page, '#grilleCible [data-case="25"]');
  v = await vue(page); t = await tires(page);
  c.dire(t.length === 1 && t[0] === 25 && v.visee === -1 && !v.bouton,
    'B6d second toucher sur la même case : tir en ' + t.join(',') + ', visée effacée, bouton ' + (v.bouton ? 'encore là' : 'masqué'));

  /* ---------- 2. confirmer par le bouton « Tirer » ---------- */
  await monTour(page, 1);
  await toucher(page, '#grilleCible [data-case="40"]');
  v = await vue(page);
  const hBouton = await page.evaluate(() => Math.round(document.getElementById('btnTirer').getBoundingClientRect().height));
  await toucher(page, '#btnTirer');
  t = await tires(page);
  c.dire(v.visee === 40 && t.length === 2 && t.indexOf(40) !== -1 && hBouton >= 44,
    'B6e viser A5 puis bouton « ' + v.texte + ' » (' + hBouton + ' px de haut) : tirs en ' + t.join(','));

  /* Une case déjà tirée ne se vise pas ; hors de son tour non plus. */
  await monTour(page, 2);
  await toucher(page, '#grilleCible [data-case="25"]');
  v = await vue(page);
  c.dire(v.visee === -1 && (await tires(page)).length === 2, 'B6f une case déjà tirée ne se vise pas : visée ' + v.visee + ', annonce « ' + v.annonce + ' »');

  /* La visée ne survit pas à une nouvelle manche. */
  await toucher(page, '#grilleCible [data-case="77"]');
  await preparer();
  v = await vue(page);
  c.dire(v.visee === -1 && !v.bouton, 'B6g nouvelle manche : plus de visée (' + v.visee + ')');

  /* ---------- 3. souris et clavier : un seul geste, comme avant ---------- */
  const m = await centre(page, '#grilleCible [data-case="33"]');
  await page.mouse.click(m.x, m.y);
  await page.waitForTimeout(150);
  t = await tires(page);
  c.dire(t.length === 1 && t[0] === 33, 'B6h à la souris, un clic tire : ' + t.join(','));
  await monTour(page, 1);
  await page.focus('#grilleCible [data-case="33"]');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  t = await tires(page);
  c.dire(t.length === 2 && t.indexOf(34) !== -1, 'B6i au clavier, Entrée tire : ' + t.join(','));

  /* ---------- 4. en ligne : un seul coup envoyé, à la confirmation ---------- */
  const B = O.adresse(O.PORT);
  const A = await O.ouvrir(nav, B, TEL, err);
  const code = await O.creerSalon(A);
  const Bob = await O.ouvrir(nav, B, TEL, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  for (const q of [A, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');
  const coupsAvant = O.envoisDe(A, 'coup');
  await toucher(A, '#grilleCible [data-case="3"]');
  v = await vue(A);
  c.dire(O.envoisDe(A, 'coup') === coupsAvant && v.visee === 3, 'B6j en ligne, premier toucher : aucun coup envoyé, visée ' + v.visee);
  await toucher(A, '#grilleCible [data-case="3"]');
  await O.jusqua(A, () => window.__bataille.etat().tirs[1][3] !== 0, null, 3000);
  v = await vue(A);
  c.dire(O.envoisDe(A, 'coup') - coupsAvant === 1 && (await tires(A)).join(',') === '3' && v.visee === -1 && !v.bouton,
    'B6k second toucher : ' + (O.envoisDe(A, 'coup') - coupsAvant) + ' coup envoyé, tir en ' + (await tires(A)).join(','));

  c.dire(err.length === 0, 'B6l aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
