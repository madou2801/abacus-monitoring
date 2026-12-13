/*
 * Bataille navale — styles au choix et touches de modernité (jeux-qualite/STYLES.md).
 *
 *   node jeux-qualite/tests/bataille/styles.js [port]      (port 3971 par défaut)
 *
 * Lance sa propre instance du vrai serveur (jeux-serveur/serveur.js) et
 * l'arrête en cours de route pour l'essai hors ligne. Passe par « localhost » :
 * la page n'enregistre son service worker qu'en HTTPS ou sur localhost.
 *
 *  1. classique par défaut : aucune requête vers /styles/ ;
 *  2. chacun des trois styles image : choisi dans les réglages, toutes les
 *     images chargées, style appliqué, plateau aux mêmes dimensions, rien ne
 *     déborde à 320 px, une partie se joue ;
 *  3. le choix survit au rechargement et se lit depuis un autre jeu ;
 *  4. hors ligne, les images viennent du cache styles-v1 ;
 *  5. une image en échec : retour au classique, message, partie intacte ;
 *  6. aucune erreur de script ;
 *  7. son coupé par défaut (aucun AudioContext), contexte créé au premier tir
 *     une fois activé ; navires en image sur sa grille, navire adverse
 *     seulement une fois coulé ; animation des tirs, coupée en mouvement réduit.
 */
'use strict';
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const RACINE = path.resolve(__dirname, '../../..');
const PORT = Number(process.argv[2] || 3971);
const BASE = 'http://localhost:' + PORT;
const PAGE = BASE + '/bataille/';
const STYLES = { moderne: 'Moderne', realiste: 'Matières réalistes', annees50: 'Années 1950' };
const PIECES = ['porte-avions', 'croiseur', 'contre-torpilleur', 'sous-marin', 'torpilleur', 'touche', 'coule', 'a-leau'];

let ko = 0, nb = 0;
const dire = (ok, t) => { nb++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const erreurs = [];

let serveur = null;
const lancer = () => new Promise((res, rej) => {
  const p = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')],
    { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let j = '';
  p.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(p); });
  p.on('exit', (code) => rej(new Error('serveur arrêté (' + code + ') : ' + j)));
});
const arreter = () => new Promise((res) => {
  if (!serveur || serveur.exitCode !== null) { res(); return; }
  serveur.removeAllListeners('exit');
  serveur.once('exit', () => res());
  serveur.kill('SIGKILL');
});

/* Espion : chaque AudioContext créé par la page est compté. */
function espionAudio() {
  window.__ctxCrees = 0;
  const Vrai = window.AudioContext;
  if (!Vrai) return;
  window.AudioContext = function () { window.__ctxCrees++; return new Vrai(); };
  window.AudioContext.prototype = Vrai.prototype;
  window.webkitAudioContext = window.AudioContext;
}

async function contexte(nav, opts) {
  const ctx = await nav.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }, opts || {}));
  await ctx.addInitScript(espionAudio);
  ctx.requetes = [];
  ctx.on('request', (r) => ctx.requetes.push(r.url()));
  return ctx;
}

async function ouvrir(ctx, url, toleres) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => erreurs.push('pageerror ' + e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (toleres && toleres.test(m.text())) return;
    erreurs.push('console ' + m.text());
  });
  await page.goto(url || PAGE);
  await page.waitForFunction(() => !!window.__bataille);
  return page;
}

const attendreSw = (page) => page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});

/* Une manche contre la machine, flotte du joueur posée, feu ouvert, joueur au trait. */
async function enBataille(page) {
  await page.evaluate(() => {
    const B = window.__bataille;
    B.regler('10', 'ia', 'facile');
    document.getElementById('btnHasard').click();
    document.getElementById('btnPret').click();
  });
  await page.waitForFunction(() => { const e = window.__bataille.etat(); return e.phase === 'bataille' && e.trait === 1; }, null, { timeout: 5000 });
}

const compte = (t) => t.filter((v) => v !== 0).length;

/* Tire en case k à la souris et attend la réponse de la machine. */
async function tirerA(page, k) {
  const avant = await page.evaluate(() => window.__bataille.etat().tirs[2].filter((v) => v !== 0).length);
  await page.click('#grilleCible [data-case="' + k + '"]');
  await page.waitForFunction((n) => {
    const e = window.__bataille.etat();
    return e.fini || (e.trait === 1 && e.tirs[2].filter((v) => v !== 0).length > n);
  }, avant, { timeout: 5000 });
  await page.waitForTimeout(60);
}

/* Choisit un style à la souris dans les réglages. */
async function choisir(page, style) {
  const ouvert = await page.evaluate(() => document.getElementById('apparence').open);
  if (!ouvert) await page.click('#apparence summary');
  await page.check('#apparence input[value="' + style + '"]');
}

const dims = (page) => page.evaluate(() => {
  const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10]; };
  return { moi: r('grilleMoi'), cible: r('grilleCible'), sw: document.documentElement.scrollWidth, iw: window.innerWidth };
});
const memesDims = (a, b) => ['moi', 'cible'].every((k) => Math.abs(a[k][0] - b[k][0]) <= 1 && Math.abs(a[k][1] - b[k][1]) <= 1);

(async () => {
  serveur = await lancer();
  const nav = await chromium.launch();

  /* ---------- 1. classique par défaut, 7. son coupé ---------- */
  const ctxC = await contexte(nav);
  const C = await ouvrir(ctxC);
  await attendreSw(C);
  await enBataille(C);
  await tirerA(C, 0);
  await tirerA(C, 11);
  const c1 = await C.evaluate(() => ({
    style: window.__bataille.style(), images: document.querySelectorAll('svg.grille image').length,
    son: window.__bataille.son(), ctx: window.__ctxCrees, caseSon: document.getElementById('caseSon').checked,
    reglage: localStorage.getItem('recre.son'), choisi: document.querySelector('#apparence input[name="style"]:checked').value,
    attr: document.documentElement.getAttribute('data-style'),
    anim: (function () { const a = document.querySelector('#grilleMoi .anim-tir, #grilleCible .anim-tir'); return a ? getComputedStyle(a).animationName : null; })()
  }));
  const versStyles = ctxC.requetes.filter((u) => u.indexOf('/styles/') >= 0);
  dire(versStyles.length === 0, '1 classique par défaut : aucune requête vers /styles/ (' + versStyles.length + ' ; ' + ctxC.requetes.length + ' requêtes en tout)');
  dire(c1.style === 'classique' && c1.choisi === 'classique' && c1.images === 0,
    '1 __bataille.style() = « ' + c1.style + ' », bouton radio « ' + c1.choisi + ' », ' + c1.images + ' image dans les mers');
  dire(!c1.son.actif && !c1.caseSon && c1.reglage === null && c1.ctx === 0 && !c1.son.contexte && c1.son.joues === 0,
    '7 son coupé par défaut : case décochée, recre.son absent, deux tirs joués sans aucun AudioContext créé (' + c1.ctx + ')');
  const dimsC = await dims(C);
  await C.setViewportSize({ width: 320, height: 720 });
  await C.waitForTimeout(100);
  const dimsC320 = await dims(C);
  dire(dimsC320.sw <= 320, '2 classique à 320 px : largeur de page ' + dimsC320.sw);
  /* le panneau des réglages tient dans l'écran à 320 px */
  await C.click('#apparence summary');
  await C.waitForTimeout(50);
  const panneau320 = await C.evaluate(() => { const r = document.querySelector('.apparence-corps').getBoundingClientRect(); return { g: Math.round(r.left), d: Math.round(r.right), sw: document.documentElement.scrollWidth }; });
  dire(panneau320.g >= 0 && panneau320.d <= 320 && panneau320.sw <= 320,
    '2 à 320 px, le panneau Style et son ouvert tient dans l’écran (de ' + panneau320.g + ' à ' + panneau320.d + ' px, page ' + panneau320.sw + ')');
  await C.keyboard.press('Escape');
  const ferme = await C.evaluate(() => !document.getElementById('apparence').open && document.activeElement === document.querySelector('#apparence summary'));
  dire(ferme, '3 Échap referme le panneau et rend le focus au bouton');
  await ctxC.close();

  /* ---------- 2. les trois styles image ---------- */
  for (const style of Object.keys(STYLES)) {
    const ctx = await contexte(nav);
    const P = await ouvrir(ctx);
    await attendreSw(P);
    await enBataille(P);
    const etatAvant = await P.evaluate(() => JSON.stringify(window.__bataille.etat()));

    if (style === 'moderne') {
      /* au clavier : bouton, Entrée, Tab sur le bouton radio coché, flèche bas */
      await P.focus('#apparence summary');
      await P.keyboard.press('Enter');
      await P.keyboard.press('Tab');
      const surRadio = await P.evaluate(() => document.activeElement && document.activeElement.name === 'style' && document.activeElement.value);
      await P.keyboard.press('ArrowDown');
      dire(surRadio === 'classique', '3 au clavier : Tab mène au bouton radio coché (« ' + surRadio + ' »), flèche bas choisit le suivant');
      const noms = await P.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#apparence input[name="style"]'), (r) => r.parentNode.textContent.trim() + '|' + r.value));
      dire(noms.join() === 'Classique|classique,Moderne|moderne,Matières réalistes|realiste,Années 1950|annees50',
        '3 quatre boutons radio avec leur nom, dans un groupe « ' + (await P.evaluate(() => document.querySelector('#apparence legend').textContent)) + ' » : ' + noms.join(', '));
    } else {
      await choisir(P, style);
    }
    await P.waitForFunction((s) => window.__bataille.style() === s, style, { timeout: 8000 });
    const charge = await P.evaluate((liste) => Promise.all(liste.map((src) => new Promise((ok) => {
      const im = new Image(); im.onload = () => ok(im.naturalWidth); im.onerror = () => ok(0); im.src = src;
    }))), PIECES.map((p) => '../styles/v1/' + style + '/bataille/' + p + '.webp'));
    const demandees = PIECES.filter((p) => ctx.requetes.some((u) => u.endsWith('/styles/v1/' + style + '/bataille/' + p + '.webp')));
    dire(charge.every((w) => w > 0) && demandees.length === 8,
      '2 ' + style + ' : les 8 images chargées par la page (largeurs ' + charge.join(', ') + ')');
    const autres = ctx.requetes.filter((u) => u.indexOf('/styles/') >= 0 && u.indexOf('/styles/v1/' + style + '/bataille/') < 0);
    dire(autres.length === 0, '2 ' + style + ' : aucune image d’un autre style ou d’un autre jeu (' + autres.length + ')');
    const s2 = await P.evaluate(() => ({
      etat: JSON.stringify(window.__bataille.etat()),
      navires: Array.prototype.map.call(document.querySelectorAll('#grilleMoi .img-navire'), (n) => ({ cle: n.getAttribute('data-cle'), sens: n.getAttribute('data-sens'), t: n.getAttribute('transform'), href: n.getAttribute('href') })),
      flotte: window.__bataille.etat().flottes[1].map((n) => ({ cle: n.cle, v: n.cases[1] - n.cases[0] !== 1 })),
      adverses: document.querySelectorAll('#grilleCible .img-navire').length,
      resume: document.getElementById('valeurApparence').textContent,
      labels: document.querySelector('#grilleCible [data-case="0"]').getAttribute('aria-label') + ' / ' + document.getElementById('grilleMoi').getAttribute('aria-label')
    }));
    dire(s2.etat === etatAvant, '2 ' + style + ' : changer de style en pleine partie ne touche pas la partie');
    const bonsNavires = s2.flotte.every((f) => s2.navires.some((n) => n.cle === f.cle && (n.sens === 'v') === f.v && (f.v ? /rotate\(90\)/.test(n.t) : !/rotate/.test(n.t)) && n.href === '../styles/v1/' + style + '/bataille/' + f.cle + '.webp'));
    dire(s2.navires.length === s2.flotte.length && bonsNavires,
      '7 ' + style + ' : mes ' + s2.navires.length + ' navires en image sur ma grille, les verticaux tournés de 90° (' + s2.navires.map((n) => n.cle + ' ' + n.sens).join(', ') + ')');
    dire(s2.adverses === 0, '7 ' + style + ' : aucun navire adverse visible avant d’être coulé');
    dire(s2.resume === STYLES[style], '3 ' + style + ' : le bouton des réglages affiche « ' + s2.resume + ' »');
    dire(s2.labels === 'A1, intacte / Ma flotte. Flèches pour déplacer le curseur, Entrée pour poser le navire retenu.',
      '2 ' + style + ' : libellés accessibles inchangés (« ' + s2.labels + ' »)');

    /* dimensions du plateau, à 1280 puis à 320 px */
    const d = await dims(P);
    dire(memesDims(d, dimsC), '2 ' + style + ' à 1280 px : plateaux ' + d.moi.join('×') + ' et ' + d.cible.join('×') + ' (classique ' + dimsC.moi.join('×') + ')');

    /* une partie se joue : à l'eau, touché, coulé (le plus petit navire adverse) */
    const plan = await P.evaluate(() => {
      const e = window.__bataille.etat();
      const f = e.flottes[2].slice().sort((a, b) => a.taille - b.taille)[0];
      const prises = [].concat.apply([], e.flottes[2].map((n) => n.cases));
      let eau = 0; while (prises.indexOf(eau) >= 0) eau++;
      return { eau, cle: f.cle, cases: f.cases };
    });
    await tirerA(P, plan.eau);
    const apresEau = await P.evaluate((k) => {
      const m = document.querySelector('#grilleCible [data-case-marque="' + k + '"]');
      return m ? m.getAttribute('data-piece') : null;
    }, plan.eau);
    await tirerA(P, plan.cases[0]);
    const apresTouche = await P.evaluate((k) => {
      const m = document.querySelector('#grilleCible [data-case-marque="' + k + '"]');
      return { piece: m ? m.getAttribute('data-piece') : null, adverses: document.querySelectorAll('#grilleCible .img-navire').length };
    }, plan.cases[0]);
    for (let i = 1; i < plan.cases.length - 1; i++) await tirerA(P, plan.cases[i]);
    /* le tir qui coule : on regarde la mer adverse avant la réponse de la machine */
    await P.click('#grilleCible [data-case="' + plan.cases[plan.cases.length - 1] + '"]');
    await P.waitForTimeout(80);
    const coule = await P.evaluate((cases) => ({
      revele: Array.prototype.map.call(document.querySelectorAll('#grilleCible .img-navire'), (n) => n.getAttribute('data-cle')),
      pieces: cases.map((k) => { const m = document.querySelector('#grilleCible [data-case-marque="' + k + '"]'); return m ? m.getAttribute('data-piece') : null; }),
      animees: cases.filter((k) => { const m = document.querySelector('#grilleCible [data-case-marque="' + k + '"]'); return m && m.parentNode.classList.contains('anim-tir'); }).length,
      animation: (function () { const a = document.querySelector('#grilleCible .anim-tir'); return a ? getComputedStyle(a).animationName + ' ' + getComputedStyle(a).animationDuration : null; })(),
      lisere: !!document.querySelector('#grilleCible .lisere-coule')
    }), plan.cases);
    await P.waitForFunction((n) => { const e = window.__bataille.etat(); return e.trait === 1 && e.tirs[2].filter((v) => v !== 0).length === n; }, plan.cases.length + 1, { timeout: 5000 });
    await P.waitForTimeout(60);
    const fin = await P.evaluate(() => ({ e: window.__bataille.etat(), recus: document.querySelectorAll('#grilleMoi .img-marque').length }));
    dire(apresEau === 'a-leau' && apresTouche.piece === 'touche',
      '2 ' + style + ' : tir à l’eau → « ' + apresEau + ' », touché → « ' + apresTouche.piece + ' »');
    dire(apresTouche.adverses === 0 && coule.revele.length === 1 && coule.revele[0] === plan.cle && coule.lisere,
      '7 ' + style + ' : le ' + plan.cle + ' adverse apparaît en image une fois coulé, avec son liseré (' + coule.revele.join(', ') + ')');
    dire(coule.pieces.every((p) => p === 'coule') && coule.animees === plan.cases.length && /^eclat 0\.4s$/.test(coule.animation || ''),
      '2 ' + style + ' : coulé → « coule » sur ses ' + plan.cases.length + ' cases, explosion animée (' + coule.animation + ')');
    dire(compte(fin.e.tirs[1]) === plan.cases.length + 1 && compte(fin.e.tirs[2]) === plan.cases.length + 1 && fin.e.coulesVus[1].indexOf(plan.cle) >= 0 && fin.recus === compte(fin.e.tirs[2]),
      '2 ' + style + ' : la partie se joue, ' + compte(fin.e.tirs[1]) + ' tirs de chaque côté, les tirs de la machine marqués en image sur ma mer (' + fin.recus + ')');

    /* 320 px : rien ne déborde, mêmes dimensions qu'en classique */
    await P.setViewportSize({ width: 320, height: 720 });
    await P.waitForTimeout(100);
    const d320 = await dims(P);
    dire(d320.sw <= 320 && memesDims(d320, dimsC320),
      '2 ' + style + ' à 320 px : largeur de page ' + d320.sw + ', plateaux ' + d320.moi.join('×') + ' (classique ' + dimsC320.moi.join('×') + ')');

    /* ---------- 3. le choix survit au rechargement, vaut dans un autre jeu ---------- */
    await P.reload();
    await P.waitForFunction((s) => window.__bataille && window.__bataille.style() === s, style, { timeout: 8000 }).catch(() => {});
    const r3 = await P.evaluate(() => ({ s: window.__bataille.style(), memo: localStorage.getItem('recre.style'), coche: document.querySelector('#apparence input[name="style"]:checked').value }));
    dire(r3.s === style && r3.memo === style && r3.coche === style, '3 ' + style + ' : rechargé, le style revient seul (style() « ' + r3.s + ' », recre.style « ' + r3.memo + ' »)');
    const autre = await ctx.newPage();
    await autre.goto(BASE + '/taquin/');
    const vuAilleurs = await autre.evaluate(() => localStorage.getItem('recre.style'));
    dire(vuAilleurs === style, '3 ' + style + ' : le choix se lit depuis un autre jeu du site (taquin : recre.style « ' + vuAilleurs + ' »)');
    await autre.close();

    /* ---------- 4. hors ligne (une fois, sur le dernier style) ---------- */
    if (style === 'annees50') {
      const enCache = await P.evaluate(() => caches.open('styles-v1').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname)));
      const attendus = PIECES.map((p) => '/styles/v1/annees50/bataille/' + p + '.webp');
      dire(attendus.every((u) => enCache.indexOf(u) >= 0), '4 cache « styles-v1 » : les 8 images du style rangées par le service worker (' + enCache.length + ' entrées)');
      const autresCaches = await P.evaluate(() => caches.keys());
      dire(autresCaches.indexOf('bataille-v4') >= 0 && autresCaches.indexOf('bataille-v3') < 0, '4 cache du jeu monté en bataille-v4 (' + autresCaches.join(', ') + ')');
      await arreter();
      const depuis = [];
      P.on('response', (r) => { if (r.url().indexOf('/styles/') >= 0) depuis.push(r.status() + (r.fromServiceWorker() ? ' sw' : ' réseau')); });
      await P.reload();
      await P.waitForFunction(() => window.__bataille && window.__bataille.style() === 'annees50', null, { timeout: 8000 }).catch(() => {});
      await enBataille(P);
      const hl = await P.evaluate(() => ({ s: window.__bataille.style(), n: document.querySelectorAll('#grilleMoi .img-navire').length, note: document.getElementById('noteStyle').hidden }));
      dire(hl.s === 'annees50' && hl.n > 0 && hl.note && depuis.length >= 8 && depuis.every((x) => x === '200 sw'),
        '4 serveur arrêté : la page rouverte garde le style années 1950, images servies par le service worker (' + depuis.length + ' : ' + Array.from(new Set(depuis)).join(', ') + ')');
      serveur = await lancer();
    }

    /* ---------- 7. le son (une fois, sur le style réaliste) ---------- */
    if (style === 'realiste') {
      await P.reload();
      await P.waitForFunction(() => window.__bataille && window.__bataille.style() === 'realiste', null, { timeout: 8000 });
      await enBataille(P);
      await P.click('#apparence summary');
      await P.check('#caseSon');
      const avantGeste = await P.evaluate(() => ({ ctx: window.__ctxCrees, memo: localStorage.getItem('recre.son'), resume: document.getElementById('valeurApparence').textContent }));
      await P.click('#apparence summary');
      const libre = await P.evaluate(() => { const e = window.__bataille.etat(); const p = [].concat.apply([], e.flottes[2].map((n) => n.cases)); let k = 0; while (p.indexOf(k) >= 0 || e.tirs[1][k]) k++; return k; });
      await tirerA(P, libre);
      const apres = await P.evaluate(() => ({ ctx: window.__ctxCrees, son: window.__bataille.son() }));
      dire(avantGeste.memo === 'oui' && avantGeste.ctx === 0 && /son$/.test(avantGeste.resume),
        '7 son activé : recre.son « ' + avantGeste.memo + ' », toujours aucun contexte audio avant le geste suivant (' + avantGeste.ctx + ')');
      dire(apres.ctx === 1 && apres.son.contexte && apres.son.joues >= 2,
        '7 un tir crée le contexte audio (espionné : ' + apres.ctx + ' créé), ' + apres.son.joues + ' bruitages joués (le tir et la réponse de la machine)');
      /* page cachée : aucun son */
      await P.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); });
      const avantCache = apres.son.joues;
      const libre2 = await P.evaluate(() => { const e = window.__bataille.etat(); const p = [].concat.apply([], e.flottes[2].map((n) => n.cases)); let k = 0; while (p.indexOf(k) >= 0 || e.tirs[1][k]) k++; return k; });
      await tirerA(P, libre2);
      const cache = await P.evaluate(() => window.__bataille.son().joues);
      dire(cache === avantCache, '7 page cachée : aucun bruitage (' + avantCache + ' puis ' + cache + ')');
      await P.reload();
      const relu = await P.evaluate(() => ({ son: window.__bataille.son(), coche: document.getElementById('caseSon').checked, ctx: window.__ctxCrees }));
      dire(relu.son.actif && relu.coche && relu.ctx === 0, '7 rechargé : le son reste activé, contexte audio pas créé avant un geste (' + relu.ctx + ')');
    }
    await ctx.close();
  }

  /* ---------- 5. image en échec ---------- */
  const ctxE = await contexte(nav, { serviceWorkers: 'block' });
  await ctxE.route('**/styles/v1/realiste/bataille/coule.webp', (r) => r.fulfill({ status: 404, body: 'introuvable' }));
  const E = await ouvrir(ctxE, PAGE, /404/);
  await enBataille(E);
  await tirerA(E, 0);
  const avantE = await E.evaluate(() => JSON.stringify(window.__bataille.etat()));
  await choisir(E, 'realiste');
  await E.waitForFunction(() => !document.getElementById('noteStyle').hidden, null, { timeout: 8000 });
  const e5 = await E.evaluate(() => ({
    s: window.__bataille.style(), note: document.getElementById('noteStyle').textContent,
    annonce: document.getElementById('annonce').textContent, memo: localStorage.getItem('recre.style'),
    coche: document.querySelector('#apparence input[name="style"]:checked').value,
    images: document.querySelectorAll('svg.grille image').length, etat: JSON.stringify(window.__bataille.etat())
  }));
  dire(e5.s === 'classique' && e5.images === 0 && e5.coche === 'classique', '5 image en 404 : retour au classique (style() « ' + e5.s + ' », ' + e5.images + ' image, bouton « ' + e5.coche + ' »)');
  dire(e5.note === 'Le style Matières réalistes n’a pas pu être chargé, retour au style classique.' && e5.annonce === e5.note,
    '5 message affiché et annoncé : « ' + e5.note + ' »');
  dire(e5.memo === 'realiste', '5 le choix mémorisé n’est pas effacé (recre.style « ' + e5.memo + ' »)');
  dire(e5.etat === avantE, '5 la partie est intacte');
  await tirerA(E, 1);
  const jouable = await E.evaluate(() => window.__bataille.etat().tirs[1].filter((v) => v !== 0).length);
  dire(jouable === 2, '5 la partie continue en classique (' + jouable + ' tirs)');
  const avantReessai = ctxE.requetes.filter((u) => u.endsWith('/realiste/bataille/coule.webp')).length;
  await E.reload();
  await E.waitForFunction(() => !document.getElementById('noteStyle').hidden, null, { timeout: 8000 }).catch(() => {});
  const apresReessai = ctxE.requetes.filter((u) => u.endsWith('/realiste/bataille/coule.webp')).length;
  dire(apresReessai > avantReessai && (await E.evaluate(() => window.__bataille.style())) === 'classique',
    '5 à la réouverture, le style est retenté (' + avantReessai + ' puis ' + apresReessai + ' demandes) et le classique reste en place');
  await ctxE.close();

  /* ---------- 10. mouvement réduit : pas d'animation ---------- */
  const ctxR = await contexte(nav, { reducedMotion: 'reduce' });
  const R = await ouvrir(ctxR);
  await enBataille(R);
  await R.click('#grilleCible [data-case="0"]');
  await R.waitForTimeout(5);
  const r10 = await R.evaluate(() => { const a = document.querySelector('#grilleCible .anim-tir'); return a ? getComputedStyle(a).animationName : 'aucune marque'; });
  dire(r10 === 'none', '10 mouvement réduit : la marque du tir apparaît sans animation (' + r10 + ')');
  await ctxR.close();

  /* ---------- 6. aucune erreur de script ---------- */
  dire(erreurs.length === 0, '6 aucune erreur de script dans la console' + (erreurs.length ? ' : ' + erreurs.slice(0, 4).join(' | ') : ''));

  await nav.close();
  await arreter();
  console.log(ko ? 'BANC EN ÉCHEC (' + ko + ' sur ' + nb + ')' : 'tout passe (' + nb + ' contrôles)');
  process.exit(ko ? 1 : 0);
})().catch(async (e) => { console.error(e); await arreter(); process.exit(1); });
