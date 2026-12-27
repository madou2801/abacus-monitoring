/*
 * Taquin — styles au choix (jeux-qualite/STYLES.md, points 1 à 6 du banc).
 *
 *   node jeux-qualite/tests/taquin/styles.js        (port 4023)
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
const PORT = 4023, BASE = 'http://localhost:' + PORT, PAGE = BASE + '/taquin/';
const STYLES = { moderne: 'Moderne', realiste: 'Matières réalistes', annees50: 'Années 1950' };
const PIECES = ['case-vide', 'tuile'];
/* une disposition fixe, à un coup de la solution : les captures se comparent */
const FIXE = JSON.stringify({ taille: '4', cases: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15], coups: 0, secondes: 0, records: {} });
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
const S = (p) => p.evaluate(() => window.__taquin.style());
const E = (p) => p.evaluate(() => window.__taquin.etat());
const boite = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const zones = (p) => p.evaluate(() => [].map.call(document.querySelectorAll('#bac .tuile'), (b) => { const r = b.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), b.getAttribute('aria-label')]; }).sort((a, b) => a[4] < b[4] ? -1 : 1));
const debord = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const proche = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;
const memeZones = (a, b) => a.length === b.length && a.every((z, i) => [0, 1, 2, 3].every((k) => Math.abs(z[k] - b[i][k]) <= 1) && z[4] === b[i][4]);
/* Joue un coup à la souris : clic sur une tuile qui peut glisser (pas celle qui résoudrait). */
const jouerClic = async (p) => {
  const avant = await E(p);
  const pos = await p.evaluate(() => {
    const t = [].filter.call(document.querySelectorAll('#bac .tuile[data-fixe="false"]'), (b) => {
      const c = window.__taquin.etat().cases.slice(), v = c.indexOf(0), q = +b.getAttribute('data-pos');
      const n = Math.sqrt(c.length);
      /* simule le glissement et écarte celui qui finirait la partie */
      const pas = Math.floor(q / n) === Math.floor(v / n) ? (q < v ? 1 : -1) : (q < v ? n : -n);
      let k = v; while (k !== q) { c[k] = c[k - pas]; k -= pas; } c[q] = 0;
      return !window.__taquin.estResolu(c);
    });
    return t.length ? +t[0].getAttribute('data-pos') : -1;
  });
  if (pos < 0) return false;
  await p.click('#bac .tuile[data-pos="' + pos + '"]');
  await p.waitForTimeout(200);
  return (await E(p)).coups > avant.coups;
};
const choisir = async (p, st) => {
  await p.check('#styleChoix input[value="' + st + '"]');
  await p.waitForFunction((s) => window.__taquin.style() === s, st, { timeout: 8000 }).catch(() => {});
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
  dire(await S(p) === 'classique', 'classique par défaut : __taquin.style() = ' + await S(p));
  dire(demandes.length === 0, 'classique : aucune requête vers /styles/ (' + demandes.length + ')');
  dire(await p.evaluate(() => { const b = document.getElementById('bac'); return !b.hasAttribute('data-style') && !b.getAttribute('style') && getComputedStyle(b).backgroundImage === 'none'; }), 'classique : aucune image sur le bac');
  const radios = await p.evaluate(() => [].map.call(document.querySelectorAll('#styleChoix input[type="radio"]'), (r) => r.value + ':' + r.checked + ':' + r.parentNode.textContent.trim()));
  dire(radios.join('|') === 'classique:true:Classique|moderne:false:Moderne|realiste:false:Matières réalistes|annees50:false:Années 1950', 'quatre boutons radio nommés, Classique coché : ' + radios.join(' | '));
  dire(await p.evaluate(() => { const f = document.getElementById('styleChoix'); return f.tagName === 'FIELDSET' && f.querySelector('legend').textContent === 'Style'; }), 'les boutons sont groupés sous la légende « Style » (lecteur d\'écran)');

  /* Classique au pixel près : le plateau de la version d'avant les styles et
     celui-ci, ouverts en fichier, même disposition, même taille de fenêtre. */
  try {
    const avant = execFileSync('git', ['-C', RACINE, 'show', '2ea7479:taquin/index.html']);
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'taq-avant-'));
    fs.mkdirSync(path.join(dossier, 'taquin'));
    fs.writeFileSync(path.join(dossier, 'taquin/index.html'), avant);
    const cl = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    await cl.addInitScript((f) => { try { localStorage.setItem('taquin.v1', f); } catch (e) {} }, FIXE);
    /* fond uni et en-tête de hauteur fixe : le plateau tombe au même endroit, au sous-pixel près */
    const uni = 'body { background: #fff !important; } header { height: 160px !important; overflow: hidden !important; }';
    const pa = await cl.newPage(); await pa.goto('file://' + path.join(dossier, 'taquin/index.html')); await pa.waitForTimeout(500);
    await pa.addStyleTag({ content: uni });
    const ia = await pa.locator('.plateau').screenshot({ animations: 'disabled' });
    const pb = await cl.newPage(); suivre(pb, 'fichier'); await pb.goto('file://' + path.join(RACINE, 'taquin/index.html')); await pb.waitForTimeout(500);
    await pb.addStyleTag({ content: uni });
    const ib = await pb.locator('.plateau').screenshot({ animations: 'disabled' });
    dire(ia.equals(ib), 'classique : le plateau est identique au pixel près à celui d\'avant les styles');
    await cl.close();
  } catch (e) { dire(false, 'comparaison avec la version d\'avant impossible : ' + e.message); }

  /* Disposition connue, à deux coups de la solution : le liseré « à sa place »
     se contrôle alors sur des tuiles qui le sont. Avec le mélange au hasard de
     l'ouverture, aucune tuile n'était parfois à sa place (environ une partie sur
     trois en 4 × 4) et le contrôle échouait sans défaut du jeu. Le mélange et sa
     solvabilité restent contrôlés par taquin/taquin.js. */
  await p.evaluate(() => window.__taquin.poser([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0, 14, 15]));
  await p.waitForTimeout(100);
  dire(await p.evaluate(() => document.querySelectorAll('#bac .tuile[data-juste="true"]').length) >= 13,
    'disposition connue posée : au moins 13 tuiles à leur place');
  dire(await jouerClic(p), 'classique : un coup se joue à la souris');
  const refPlateau = await boite(p, '.plateau'), refBac = await boite(p, '#bac');
  const refZones = await zones(p);
  const refEtat = await E(p);

  /* ---------- 2. Les trois styles en image ---------- */
  for (const st of Object.keys(STYLES)) {
    const recues = {};
    const ecoute = (r) => { const m = r.url().match(/\/styles\/v1\/([a-z0-9]+)\/taquin\/([a-z0-9-]+)\.webp$/); if (m && m[1] === st) recues[m[2]] = r.status(); };
    p.on('response', ecoute);
    await choisir(p, st);
    p.off('response', ecoute);
    dire(await S(p) === st, st + ' : __taquin.style() = ' + await S(p));
    dire(PIECES.every((x) => recues[x] === 200), st + ' : les deux images reçues (' + JSON.stringify(recues) + ')');
    const tailles = await p.evaluate((pieces) => Promise.all(pieces.map((x) => new Promise((res) => {
      const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0);
      i.src = '../styles/v1/' + window.__taquin.style() + '/taquin/' + x + '.webp';
    }))), PIECES);
    dire(tailles.every((w) => w > 0), st + ' : naturalWidth > 0 pour chaque pièce (' + tailles.join(', ') + ')');
    const e = await E(p);
    dire(JSON.stringify(e.cases) === JSON.stringify(refEtat.cases) && e.coups === refEtat.coups, st + ' : changer de style ne touche pas la partie');
    const habit = await p.evaluate(() => {
      const b = document.getElementById('bac'), s = document.querySelector('#bac .tuile span');
      return { bac: getComputedStyle(b).backgroundImage, taille: b.style.backgroundSize, tuile: getComputedStyle(s).backgroundImage, chiffre: s.textContent };
    });
    dire(/case-vide\.webp/.test(habit.bac) && habit.taille === '25% 25%' && /tuile\.webp/.test(habit.tuile) && /^\d+$/.test(habit.chiffre),
      st + ' : case-vide au fond (une par cellule, ' + habit.taille + '), tuile sur chaque tuile, le numéro reste écrit');
    dire(proche(await boite(p, '.plateau'), refPlateau) && proche(await boite(p, '#bac'), refBac), st + ' : plateau aux mêmes dimensions qu\'en classique');
    dire(memeZones(await zones(p), refZones), st + ' : mêmes zones cliquables et mêmes libellés accessibles');
    const liseré = await p.evaluate(() => { const t = document.querySelector('#bac .tuile[data-juste="true"] span'); return t ? getComputedStyle(t, '::after').content !== 'none' && getComputedStyle(t, '::after').backgroundColor : null; });
    dire(!!liseré && liseré !== 'rgba(0, 0, 0, 0)', st + ' : le liseré « à sa place » reste visible (' + liseré + ')');
    /* une autre taille garde l'habillage, une case de fond par cellule */
    await p.selectOption('#selTaille', '5');
    dire(await p.evaluate(() => document.getElementById('bac').style.backgroundSize) === '20% 20%' && await S(p) === st, st + ' : en 5 × 5, case-vide suit la grille (20 %)');
    dire(await jouerClic(p) && await jouerClic(p), st + ' : une partie se joue (deux coups à la souris)');
    await p.selectOption('#selTaille', '4');
    await p.evaluate((c) => window.__taquin.poser(c), refEtat.cases);
    await p.setViewportSize({ width: 320, height: 640 });
    await p.waitForTimeout(150);
    const d = await debord(p);
    dire(d <= 0, st + ' : aucun débordement horizontal à 320 px (' + d + ')');
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.waitForTimeout(150);
    refEtat.coups = (await E(p)).coups;
  }
  await p.setViewportSize({ width: 320, height: 640 });
  await choisir(p, 'classique');
  dire(await debord(p) <= 0 && await S(p) === 'classique', 'retour au classique, aucun débordement à 320 px');
  dire(await p.evaluate(() => { const b = document.getElementById('bac'); return !b.hasAttribute('data-style') && getComputedStyle(b).backgroundImage === 'none'; }), 'retour au classique : plus aucune image');
  await p.setViewportSize({ width: 1280, height: 900 });

  /* clavier : les flèches parcourent les boutons radio, sans pousser de tuile */
  const avantClavier = (await E(p)).cases.join();
  await p.focus('#styleChoix input[value="classique"]');
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(() => window.__taquin.style() === 'moderne', null, { timeout: 8000 }).catch(() => {});
  dire(await S(p) === 'moderne' && (await E(p)).cases.join() === avantClavier, 'au clavier : flèche droite depuis Classique choisit Moderne, aucune tuile ne bouge');
  await choisir(p, 'annees50');

  /* ---------- 3. Le choix survit au rechargement et vaut pour les autres jeux ---------- */
  await p.reload();
  await p.waitForFunction(() => window.__taquin.style() === 'annees50', null, { timeout: 8000 }).catch(() => {});
  dire(await S(p) === 'annees50', 'rechargement : le style années 1950 est repris (' + await S(p) + ')');
  dire(await p.evaluate(() => document.querySelector('#styleChoix input[value="annees50"]').checked), 'rechargement : le bouton « Années 1950 » est coché');
  const autre = await ctx.newPage(); suivre(autre, 'solitaire');
  await autre.goto(BASE + '/solitaire/');
  await autre.waitForFunction(() => window.__solitaire && window.__solitaire.style && window.__solitaire.style() === 'annees50', null, { timeout: 8000 }).catch(() => {});
  const vuAilleurs = await autre.evaluate(() => ({ cle: localStorage.getItem('recre.style'), style: window.__solitaire && window.__solitaire.style ? window.__solitaire.style() : null }));
  dire(vuAilleurs.cle === 'annees50' && (vuAilleurs.style === null || vuAilleurs.style === 'annees50'), 'un autre jeu (solitaire) applique le même choix : recre.style = ' + vuAilleurs.cle + (vuAilleurs.style ? ', style ' + vuAilleurs.style : ''));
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
  const rangees = await p.evaluate(() => caches.open('styles-v1').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname).filter((x) => x.indexOf('/taquin/') > 0).sort()));
  dire(Object.keys(STYLES).every((st) => PIECES.every((x) => rangees.indexOf('/styles/v1/' + st + '/taquin/' + x + '.webp') >= 0)),
    'cache « styles-v1 » : les images des trois styles rangées à la demande (' + rangees.length + ')');
  dire(await p.evaluate(() => caches.keys().then((k) => k.indexOf('taquin-v4') >= 0 && k.indexOf('taquin-v3') < 0)), 'cache du jeu monté en taquin-v4');
  srv.kill('SIGKILL');
  await new Promise((res) => setTimeout(res, 300));
  const horsLigne = await ctx.newPage(); suivre(horsLigne, 'hors ligne', true);
  const parSW = {};
  horsLigne.on('response', (r) => { const m = r.url().match(/\/styles\/v1\/annees50\/taquin\/([a-z0-9-]+)\.webp$/); if (m) parSW[m[1]] = r.status() + (r.fromServiceWorker() ? ' sw' : ' réseau'); });
  await horsLigne.goto(PAGE).catch(() => {});
  await horsLigne.waitForFunction(() => window.__taquin && window.__taquin.style() === 'annees50', null, { timeout: 8000 }).catch(() => {});
  dire(await horsLigne.evaluate(() => window.__taquin.style()).catch(() => null) === 'annees50', 'serveur coupé : la page rouverte applique le style années 1950');
  dire(PIECES.every((x) => parSW[x] === '200 sw'), 'serveur coupé : les deux images servies par le service worker (' + JSON.stringify(parSW) + ')');
  await horsLigne.close();

  /* ---------- 5. Image en échec : retour au classique ---------- */
  const c3 = await nav.newContext({ serviceWorkers: 'block' });
  await c3.route('**/styles/v1/realiste/taquin/case-vide.webp', (r) => r.fulfill({ status: 404, body: 'introuvable' }));
  const p3 = await c3.newPage(); suivre(p3, 'échec', true);
  await p3.goto('file://' + path.join(RACINE, 'taquin/index.html'));
  await p3.waitForTimeout(300);
  dire(await jouerClic(p3), 'échec : une partie entamée avant le choix');
  const e3 = await E(p3);
  /* click et non check : l'image manque, la page recoche aussitôt Classique ;
     check() exigerait que « Matières réalistes » reste coché et lèverait une
     exception sur le comportement attendu (vu 1 fois sur 100 sous charge). */
  await p3.click('#styleChoix input[value="realiste"]');
  await p3.waitForFunction(() => document.getElementById('verdict').getAttribute('data-montre') === 'true', null, { timeout: 8000 }).catch(() => {});
  const msg = await p3.evaluate(() => document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim());
  dire(await S(p3) === 'classique', 'échec : le style reste classique (' + await S(p3) + ')');
  dire(/Le style Matières réalistes n'a pas pu être chargé, retour au style classique\./.test(msg), 'échec : message affiché dans la zone d\'état (« ' + msg + ' »)');
  dire(await p3.evaluate(() => document.querySelector('#styleChoix input[value="classique"]').checked && !document.getElementById('bac').hasAttribute('data-style')), 'échec : Classique recoché, aucune image');
  dire(await p3.evaluate(() => localStorage.getItem('recre.style')) === 'realiste', 'échec : le choix mémorisé est gardé (retenté à la prochaine ouverture)');
  const e3b = await E(p3);
  dire(JSON.stringify(e3b.cases) === JSON.stringify(e3.cases) && e3b.coups === e3.coups && !e3b.resolu, 'échec : partie intacte');
  dire(await jouerClic(p3), 'échec : la partie continue');
  await p3.reload();
  /* on attend le retour au classique et son message au lieu d'un délai fixe de
     800 ms, trop court quand la machine est chargée (6 fois sur 100) ; s'ils ne
     viennent jamais, le contrôle ci-dessous échoue comme avant. */
  await p3.waitForFunction(() => window.__taquin && window.__taquin.style() === 'classique' && /n'a pas pu être chargé/.test(document.getElementById('verdict').textContent), null, { timeout: 8000 }).catch(() => {});
  const msg2 = await p3.evaluate(() => document.getElementById('verdict').textContent);
  dire(await S(p3) === 'classique' && /n'a pas pu être chargé/.test(msg2), 'échec à l\'ouverture (style mémorisé) : classique et message');
  await c3.close();

  /* chemin relatif : en fichier, sans serveur, les images se chargent aussi */
  const c4 = await nav.newContext();
  const p4 = await c4.newPage(); suivre(p4, 'fichier');
  await p4.goto('file://' + path.join(RACINE, 'taquin/index.html'));
  await choisir(p4, 'moderne');
  dire(await S(p4) === 'moderne' && await p4.evaluate(() => /url\("\.\.\/styles\/v1\/moderne\/taquin\/case-vide\.webp"\)/.test(document.getElementById('bac').style.backgroundImage)),
    'ouvert en fichier : chemin relatif ../styles/v1/moderne/taquin/, style appliqué');
  await c4.close();

  /* ---------- 6. Aucune erreur de script ---------- */
  dire(erreurs.length === 0, 'aucune erreur dans la console' + (erreurs.length ? ' : ' + erreurs.slice(0, 4).join(' ; ') : ''));

  await nav.close();
  console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
  process.exit(ko ? 1 : 0);
})();
