/*
 * Solitaire — styles au choix (jeux-qualite/STYLES.md, points 1 à 6 du banc).
 *
 *   node jeux-qualite/tests/solitaire/styles.js        (port 4022)
 *
 * Lance sa propre instance du serveur et l'arrête en cours de route pour
 * l'essai hors ligne. Passe par « localhost » : la page n'enregistre son
 * service worker qu'en HTTPS ou sur localhost.
 */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const RACINE = path.resolve(__dirname, '../../..');
const PORT = 4022, BASE = 'http://localhost:' + PORT, PAGE = BASE + '/solitaire/';
const STYLES = { moderne: 'Moderne', realiste: 'Matières réalistes', annees50: 'Années 1950' };
const PIECES = ['bille-selectionnee', 'bille', 'plateau-33-trous', 'trou-vide'];
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const lancer = () => new Promise((res) => {
  const p = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let j = ''; p.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(p); });
});
const erreurs = [];
const suivre = (page, nom, tolerer) => {
  page.on('pageerror', (e) => erreurs.push(nom + ' : ' + e.message.split('\n')[0]));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    /* en fichier, les polices du site sont introuvables : prévu, la page a son repli */
    if (/Failed to load resource/.test(m.text()) && (tolerer || /\/polices\//.test((m.location() || {}).url || ''))) return;
    erreurs.push(nom + ' : ' + m.text() + ' ' + ((m.location() || {}).url || ''));
  });
};
const S = (p) => p.evaluate(() => window.__solitaire.style());
const E = (p) => p.evaluate(() => window.__solitaire.etat());
const boite = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const zones = (p) => p.evaluate(() => [].map.call(document.querySelectorAll('#hitLayer .hit'), (h) => { const r = h.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), h.getAttribute('aria-label')]; }));
const debord = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const proche = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;
const memeZones = (a, b) => a.length === b.length && a.every((z, i) => Math.abs(z[0] - b[i][0]) <= 1 && Math.abs(z[1] - b[i][1]) <= 1 && Math.abs(z[2] - b[i][2]) <= 1 && z[3] === b[i][3]);
/* Joue un saut à la souris : clic sur le pion, puis sur sa case d'arrivée. */
const jouerClic = async (p) => {
  const m = await p.evaluate(() => window.__solitaire.coupsPossibles()[0]);
  if (!m) return false;
  const avant = (await E(p)).coups;
  await p.click('#hitLayer .hit[data-idx="' + m[0] + '"]');
  await p.click('#hitLayer .hit[data-idx="' + m[2] + '"]');
  await p.waitForTimeout(300);
  return (await E(p)).coups === avant + 1;
};
const choisir = async (p, st) => {
  await p.evaluate(() => { document.getElementById('stylePli').open = true; });
  await p.check('#styleChoix input[value="' + st + '"]');
  await p.waitForFunction((s) => window.__solitaire.style() === s, st, { timeout: 8000 }).catch(() => {});
  /* le joueur referme le pli « Style » : ouvert, il prend une rangée de l'en-tête */
  await p.evaluate(() => { document.getElementById('stylePli').open = false; });
  await p.waitForTimeout(150);
};

(async () => {
  let srv = await lancer();
  const nav = await chromium.launch();

  /* ---------- 1. Classique par défaut ---------- */
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const demandes = [];
  ctx.on('request', (r) => { if (r.url().indexOf('/styles/') >= 0) demandes.push(r.url()); });
  let p = await ctx.newPage(); suivre(p, 'en ligne');
  await p.goto(PAGE);
  await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(400);
  dire(await S(p) === 'classique', 'classique par défaut : __solitaire.style() = ' + await S(p));
  dire(demandes.length === 0, 'classique : aucune requête vers /styles/ (' + demandes.length + ')');
  dire(await p.evaluate(() => document.querySelectorAll('#board image').length === 0 && !document.getElementById('board').hasAttribute('data-style')), 'classique : aucune image dans le plateau');
  const radios = await p.evaluate(() => [].map.call(document.querySelectorAll('#styleChoix input[type="radio"]'), (r) => r.value + ':' + r.checked + ':' + r.parentNode.textContent.trim()));
  dire(radios.join('|') === 'classique:true:Classique|moderne:false:Moderne|realiste:false:Matières réalistes|annees50:false:Années 1950', 'quatre boutons radio nommés, Classique coché : ' + radios.join(' | '));
  dire(await p.evaluate(() => { const f = document.getElementById('styleChoix'); return f.tagName === 'FIELDSET' && f.querySelector('legend').textContent === 'Style'; }), 'les boutons sont groupés sous la légende « Style » (lecteur d\'écran)');

  /* Classique au pixel près : le plateau de la version d'avant les styles et
     celui-ci, ouverts en fichier, à la même taille de fenêtre. */
  try {
    const avant = execFileSync('git', ['-C', RACINE, 'show', '2ea7479:solitaire/index.html']);
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'sol-avant-'));
    fs.mkdirSync(path.join(dossier, 'solitaire'));
    fs.writeFileSync(path.join(dossier, 'solitaire/index.html'), avant);
    const cl = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    const pa = await cl.newPage(); await pa.goto('file://' + path.join(dossier, 'solitaire/index.html')); await pa.waitForTimeout(500);
    /* fond uni : le dégradé de la page dépend de la hauteur de l'en-tête, pas du plateau */
    /* et en-tête de hauteur fixe : le plateau tombe au même endroit, au sous-pixel près */
    const uni = 'body { background: #fff !important; } header { height: 160px !important; overflow: hidden !important; }';
    await pa.addStyleTag({ content: uni });
    const ia = await pa.locator('.board-wrap').screenshot({ animations: 'disabled' });
    const pb = await cl.newPage(); suivre(pb, 'fichier'); await pb.goto('file://' + path.join(RACINE, 'solitaire/index.html')); await pb.waitForTimeout(500);
    await pb.addStyleTag({ content: uni });
    const ib = await pb.locator('.board-wrap').screenshot({ animations: 'disabled' });
    dire(ia.equals(ib), 'classique : le plateau est identique au pixel près à celui d\'avant les styles');
    await cl.close();
  } catch (e) { dire(false, 'comparaison avec la version d\'avant impossible : ' + e.message); }

  /* Une partie entamée en classique, sur la croix (fond en image) */
  await p.selectOption('#variantSel', 'croix');
  dire(await jouerClic(p), 'classique : un saut se joue à la souris');
  const refBoite = await boite(p, '.board-wrap');
  const refZones = await zones(p);
  const refEtat = await E(p);

  /* ---------- 2. Les trois styles en image ---------- */
  for (const st of Object.keys(STYLES)) {
    const recues = {};
    const ecoute = (r) => { const m = r.url().match(/\/styles\/v1\/([a-z0-9]+)\/solitaire\/([a-z0-9-]+)\.webp$/); if (m && m[1] === st) recues[m[2]] = r.status(); };
    p.on('response', ecoute);
    await choisir(p, st);
    p.off('response', ecoute);
    dire(await S(p) === st, st + ' : __solitaire.style() = ' + await S(p));
    dire(PIECES.every((x) => recues[x] === 200), st + ' : les quatre images reçues (' + JSON.stringify(recues) + ')');
    const tailles = await p.evaluate((pieces) => Promise.all(pieces.map((x) => new Promise((res) => {
      const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0);
      i.src = '../styles/v1/' + window.__solitaire.style() + '/solitaire/' + x + '.webp';
    }))), PIECES);
    dire(tailles.every((w) => w > 0), st + ' : naturalWidth > 0 pour chaque pièce (' + tailles.join(', ') + ')');
    const e = await E(p);
    dire(JSON.stringify(e.cells) === JSON.stringify(refEtat.cells) && e.coups === refEtat.coups, st + ' : changer de style ne touche pas la partie');
    const fond = await p.evaluate(() => ({ fond: document.getElementById('board').getAttribute('data-fond'), images: [].map.call(document.querySelectorAll('#board image'), (i) => i.getAttribute('href').split('/').pop()), trous: getComputedStyle(document.getElementById('holeLayer')).display }));
    const nbBilles = fond.images.filter((x) => x === 'bille.webp').length;
    dire(fond.fond === 'image' && fond.images.indexOf('plateau-33-trous.webp') >= 0 && fond.trous === 'none' && nbBilles === e.cells.filter((c) => c === 1).length,
      st + ' : croix sur l\'image du plateau, une bille par pion (' + nbBilles + ')');
    dire(proche(await boite(p, '.board-wrap'), refBoite), st + ' : plateau aux mêmes dimensions qu\'en classique');
    dire(memeZones(await zones(p), refZones), st + ' : mêmes zones cliquables et mêmes libellés accessibles');
    /* les trous dessinés par case sur un autre plateau */
    await p.selectOption('#variantSel', 'octogone');
    const octo = await p.evaluate(() => [].filter.call(document.querySelectorAll('#styleFond image'), (i) => /trou-vide/.test(i.getAttribute('href'))).length);
    dire(octo === 37 && await p.evaluate(() => !document.getElementById('board').hasAttribute('data-fond')), st + ' : octogone, un trou en image par case (' + octo + ')');
    const sel = await p.evaluate(() => { const m = window.__solitaire.coupsPossibles()[0]; return m[0]; });
    await p.click('#hitLayer .hit[data-idx="' + sel + '"]');
    const vu = await p.evaluate(() => { const g = document.querySelector('.peg.selected'); return g && getComputedStyle(g.querySelector('.st-sel')).display !== 'none' && getComputedStyle(g.querySelector('.st-bille')).display === 'none' && !!document.querySelector('.select-ring'); });
    dire(vu, st + ' : le pion sélectionné prend l\'image bille-selectionnee, l\'anneau de sélection reste');
    await p.click('#hitLayer .hit[data-idx="' + sel + '"]');   /* second appui : désélectionne */
    dire(await jouerClic(p) && await jouerClic(p), st + ' : une partie se joue (deux sauts à la souris)');
    await p.selectOption('#variantSel', 'croix');
    await p.evaluate((c) => window.__solitaire.poser(c, true), refEtat.cells);
    /* 320 px de large */
    await p.setViewportSize({ width: 320, height: 640 });
    await p.waitForTimeout(150);
    const d = await debord(p);
    dire(d <= 0, st + ' : aucun débordement horizontal à 320 px (' + d + ')');
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.waitForTimeout(150);
  }
  await p.setViewportSize({ width: 320, height: 640 });
  await choisir(p, 'classique');
  dire(await debord(p) <= 0 && await S(p) === 'classique', 'retour au classique, aucun débordement à 320 px');
  dire(await p.evaluate(() => document.querySelectorAll('#board image').length === 0), 'retour au classique : plus aucune image dans le plateau');
  await p.setViewportSize({ width: 1280, height: 900 });

  /* clavier : les flèches parcourent les boutons radio */
  await p.evaluate(() => { document.getElementById('stylePli').open = true; });
  await p.focus('#styleChoix input[value="classique"]');
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(() => window.__solitaire.style() === 'moderne', null, { timeout: 8000 }).catch(() => {});
  dire(await S(p) === 'moderne', 'au clavier : flèche droite depuis Classique choisit Moderne');
  await choisir(p, 'realiste');

  /* ---------- 3. Le choix survit au rechargement et vaut pour les autres jeux ---------- */
  await p.reload();
  await p.waitForFunction(() => window.__solitaire.style() === 'realiste', null, { timeout: 8000 }).catch(() => {});
  dire(await S(p) === 'realiste', 'rechargement : le style réaliste est repris (' + await S(p) + ')');
  dire(await p.evaluate(() => document.querySelector('#styleChoix input[value="realiste"]').checked), 'rechargement : le bouton « Matières réalistes » est coché');
  const autre = await ctx.newPage(); suivre(autre, 'taquin');
  await autre.goto(BASE + '/taquin/');
  await autre.waitForTimeout(400);
  const vuAilleurs = await autre.evaluate(() => ({ cle: localStorage.getItem('recre.style'), style: window.__taquin && window.__taquin.style ? window.__taquin.style() : null }));
  dire(vuAilleurs.cle === 'realiste' && (vuAilleurs.style === null || vuAilleurs.style === 'realiste'), 'un autre jeu (taquin) lit le même choix : recre.style = ' + vuAilleurs.cle + (vuAilleurs.style ? ', style ' + vuAilleurs.style : ''));
  await autre.close();

  /* valeur inconnue → classique, sans requête */
  const c2 = await nav.newContext();
  await c2.addInitScript(() => { try { localStorage.setItem('recre.style', 'fluo'); } catch (e) {} });
  const dem2 = []; c2.on('request', (r) => { if (r.url().indexOf('/styles/') >= 0) dem2.push(r.url()); });
  const p2 = await c2.newPage(); suivre(p2, 'inconnu');
  await p2.goto(PAGE); await p2.waitForTimeout(400);
  dire(await S(p2) === 'classique' && dem2.length === 0, 'valeur inconnue dans recre.style : classique, aucune requête vers /styles/');
  await c2.close();

  /* ---------- 4. Hors ligne : les images viennent du cache styles-v1 ---------- */
  const rangees = await p.evaluate(() => caches.open('styles-v1').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname).filter((x) => x.indexOf('/solitaire/') > 0).sort()));
  dire(Object.keys(STYLES).every((st) => PIECES.every((x) => rangees.indexOf('/styles/v1/' + st + '/solitaire/' + x + '.webp') >= 0)),
    'cache « styles-v1 » : les images des trois styles rangées à la demande (' + rangees.length + ')');
  dire(await p.evaluate(() => caches.keys().then((k) => k.indexOf('solitaire-v5') >= 0 && k.indexOf('solitaire-v4') < 0)), 'cache du jeu monté en solitaire-v5');
  srv.kill('SIGKILL');
  await new Promise((res) => setTimeout(res, 300));
  const horsLigne = await ctx.newPage(); suivre(horsLigne, 'hors ligne', true);
  const parSW = {};
  horsLigne.on('response', (r) => { const m = r.url().match(/\/styles\/v1\/realiste\/solitaire\/([a-z0-9-]+)\.webp$/); if (m) parSW[m[1]] = r.status() + (r.fromServiceWorker() ? ' sw' : ' réseau'); });
  await horsLigne.goto(PAGE).catch(() => {});
  await horsLigne.waitForFunction(() => window.__solitaire && window.__solitaire.style() === 'realiste', null, { timeout: 8000 }).catch(() => {});
  dire(await horsLigne.evaluate(() => window.__solitaire.style()).catch(() => null) === 'realiste', 'serveur coupé : la page rouverte applique le style réaliste');
  dire(PIECES.every((x) => parSW[x] === '200 sw'), 'serveur coupé : les quatre images servies par le service worker (' + JSON.stringify(parSW) + ')');
  await horsLigne.close();

  /* ---------- 5. Image en échec : retour au classique ---------- */
  const c3 = await nav.newContext({ serviceWorkers: 'block' });
  await c3.route('**/styles/v1/moderne/solitaire/bille.webp', (r) => r.fulfill({ status: 404, body: 'introuvable' }));
  const p3 = await c3.newPage(); suivre(p3, 'échec', true);
  await p3.goto('file://' + path.join(RACINE, 'solitaire/index.html'));
  await p3.waitForTimeout(300);
  dire(await jouerClic(p3), 'échec : une partie entamée avant le choix');
  const e3 = await E(p3);
  await p3.evaluate(() => { document.getElementById('stylePli').open = true; });
  await p3.check('#styleChoix input[value="moderne"]');
  await p3.waitForFunction(() => document.getElementById('verdict').getAttribute('data-show') === 'true', null, { timeout: 8000 }).catch(() => {});
  const msg = await p3.evaluate(() => document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim());
  dire(await S(p3) === 'classique', 'échec : le style reste classique (' + await S(p3) + ')');
  dire(/Le style Moderne n'a pas pu être chargé, retour au style classique\./.test(msg), 'échec : message affiché dans la zone d\'état (« ' + msg + ' »)');
  dire(await p3.evaluate(() => document.querySelector('#styleChoix input[value="classique"]').checked && document.querySelectorAll('#board image').length === 0), 'échec : Classique recoché, aucune image dans le plateau');
  dire(await p3.evaluate(() => localStorage.getItem('recre.style')) === 'moderne', 'échec : le choix mémorisé est gardé (retenté à la prochaine ouverture)');
  const e3b = await E(p3);
  dire(JSON.stringify(e3b.cells) === JSON.stringify(e3.cells) && e3b.coups === e3.coups && !e3b.finished, 'échec : partie intacte');
  dire(await jouerClic(p3), 'échec : la partie continue');
  await p3.reload(); await p3.waitForTimeout(800);
  const msg2 = await p3.evaluate(() => document.getElementById('verdict').textContent);
  dire(await S(p3) === 'classique' && /n'a pas pu être chargé/.test(msg2), 'échec à l\'ouverture (style mémorisé) : classique et message');
  await c3.close();

  /* chemin relatif : en fichier, sans serveur, les images se chargent aussi */
  const c4 = await nav.newContext();
  const p4 = await c4.newPage(); suivre(p4, 'fichier');
  await p4.goto('file://' + path.join(RACINE, 'solitaire/index.html'));
  await choisir(p4, 'annees50');
  dire(await S(p4) === 'annees50' && await p4.evaluate(() => [].every.call(document.querySelectorAll('#board image'), (i) => i.getAttribute('href').indexOf('../styles/v1/annees50/solitaire/') === 0)),
    'ouvert en fichier : chemin relatif ../styles/v1/annees50/solitaire/, style appliqué');
  await c4.close();

  /* ---------- 6. Aucune erreur de script ---------- */
  dire(erreurs.length === 0, 'aucune erreur dans la console' + (erreurs.length ? ' : ' + erreurs.slice(0, 4).join(' ; ') : ''));

  await nav.close();
  console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
  process.exit(ko ? 1 : 0);
})();
