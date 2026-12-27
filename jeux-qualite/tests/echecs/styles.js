/*
 * Échecs — styles au choix (jeux-qualite/STYLES.md), bancs de non-régression.
 *
 *   node jeux-qualite/tests/echecs/styles.js      (port 4051 pour la partie servie)
 *
 * Aux échecs, les quatre styles sont dessinés dans la page en SVG : aucune
 * image, aucune requête. Le banc commun outils/banc-styles.js (qui attend
 * des images WebP) ne s'applique donc pas tel quel ; ce banc en reprend les
 * points, adaptés :
 *   1. classique par défaut, identique au pixel près à l'échiquier d'avant
 *      les styles (git show 95bfe40:echecs/index.html), aucune requête de style ;
 *   2. réglage : quatre boutons radio nommés, utilisables au clavier ;
 *   3. chaque style : appliqué, silhouettes distinctes, pièces dans leur
 *      case, partie, sélection, promotion en attente et libellés accessibles
 *      inchangés, plateau aux mêmes dimensions (téléphone, tablette, ordinateur,
 *      téléphone couché), aucun débordement, une partie se joue par clics ;
 *   4. lisibilité mesurée sur capture : contraste entre camps, et de chaque
 *      pièce sur chaque couleur de case (contour ou corps ≥ 3:1), en thème
 *      clair et sombre ; l'échiquier ne change pas avec le thème ;
 *   5. la machine qui réfléchit n'est pas interrompue par un changement de style ;
 *   6. choix mémorisé (rechargement, autre jeu du site), valeur inconnue ou
 *      stockage indisponible → classique ;
 *   7. servi par le site : aucune requête hors de l'origine ni vers /styles/,
 *      service worker « echecs-v2 », hors ligne (serveur arrêté) la page
 *      revient dans le style mémorisé et on peut en changer ;
 *   8. aucune erreur de script.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const RACINE = path.resolve(__dirname, '../../..');
const FICHIER = 'file://' + path.join(RACINE, 'echecs/index.html');
const PORT = 4051, BASE = 'http://localhost:' + PORT;
const STYLES = ['moderne', 'realiste', 'annees50'];
const NOMS = { classique: 'Classique', moderne: 'Moderne', realiste: 'Matières réalistes', annees50: 'Années 1950' };
const REFERENCE = '95bfe40';
let ko = 0, n = 0;
const dire = (ok, t) => { n++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

const erreurs = [];
function surveiller(page, quoi) {
  page.on('pageerror', (e) => erreurs.push(quoi + ' : ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) erreurs.push(quoi + ' : ' + m.text()); });
}
const E = (page) => page.evaluate(() => window.__echecs.etat());
const style = (page) => page.evaluate(() => window.__echecs.style());
async function choisir(page, s) {
  if (!(await page.evaluate(() => document.getElementById('styleChoix').open))) await page.click('#styleChoix > summary');
  await page.check('#styleChoix input[value="' + s + '"]');
  await page.click('#styleChoix > summary');
}
const taille = (page) => page.evaluate(() => { const r = document.getElementById('echiquier').getBoundingClientRect(); return { l: r.width, h: r.height }; });
const proche = (a, b) => Math.abs(a.l - b.l) <= 1 && Math.abs(a.h - b.h) <= 1;
const debord = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const libelles = (page) => page.evaluate(() => document.getElementById('echiquier').getAttribute('aria-label') + '|' +
  Array.prototype.map.call(document.querySelectorAll('#echiquier [data-case]'), (c) => c.getAttribute('aria-label')).join('|') + '|' +
  Array.prototype.map.call(document.querySelectorAll('#echiquier .promo-choix'), (c) => c.getAttribute('aria-label')).join('|'));
const partie = (page) => page.evaluate(() => { const e = window.__echecs.etat(); return JSON.stringify([e.fen, e.sans, e.selection, e.promotion, e.historique, e.score, e.mode]); });
async function fenetre(page, l, h) {
  await page.setViewportSize({ width: l, height: h });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(40);
}
const clicCase = async (page, nom) => page.click('#echiquier [data-case="' + (await page.evaluate((c) => window.__echecs.caseDe(c), nom)) + '"]');

/* Couleurs relevées sur une capture de l'échiquier : moyenne d'un petit carré
   autour d'un point donné en coordonnées de l'échiquier (0 à 800). */
async function releves(page, points) {
  const png = await page.locator('#echiquier').screenshot();
  return page.evaluate(([b64, points]) => new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const k = img.width / 800;
      res(points.map(([px, py, rayon]) => {
        const r0 = Math.max(1, Math.round((rayon || 2) * k)), cx = Math.round(px * k), cy = Math.round(py * k);
        const d = x.getImageData(cx - r0, cy - r0, 2 * r0 + 1, 2 * r0 + 1).data;
        let s = [0, 0, 0], m = 0;
        for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; m++; }
        return s.map((v) => Math.round(v / m));
      }));
    };
    img.src = 'data:image/png;base64,' + b64;
  }), [png.toString('base64'), points]);
}
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);

/* Lisibilité d'un style dans l'état initial, blancs en bas : pion blanc a2
   (case claire) et b2 (sombre), pion noir a7 (sombre) et b7 (claire) ; cases
   vides a3 (sombre) et b3 (claire). Corps du pion relevé en (0, +16) de son centre. */
async function lisibilite(page) {
  const [bA2, bB2, nA7, nB7, vSombre, vClaire] = await releves(page, [[50, 666, 3], [150, 666, 3], [50, 166, 3], [150, 166, 3], [50, 560, 30], [150, 540, 30]]);
  const traits = await page.evaluate(() => {
    const t = (sel) => getComputedStyle(document.querySelector(sel)).stroke;
    return { blanc: t('#pieces .piece.blanc .f'), noir: t('#pieces .piece.noir .f') };
  });
  const camps = Math.min(contraste(bA2, nB7), contraste(bB2, nA7));
  const sur = (corps, trait, caseC) => Math.max(contraste(corps, caseC), contraste(rgb(trait), caseC));
  const detaches = [sur(bA2, traits.blanc, vClaire), sur(bB2, traits.blanc, vSombre), sur(nB7, traits.noir, vClaire), sur(nA7, traits.noir, vSombre)];
  return { camps, detaches, min: Math.min.apply(null, detaches) };
}

/* L'échiquier de la version de référence, avant les styles. */
function pageReference() {
  try {
    const html = execFileSync('git', ['show', REFERENCE + ':echecs/index.html'], { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'echecs-ref-'));
    fs.writeFileSync(path.join(dossier, 'index.html'), html);
    return 'file://' + path.join(dossier, 'index.html');
  } catch (e) { return null; }
}

function lancerServeur() {
  return new Promise((res, rej) => {
    const p = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
    let j = ''; p.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(p); });
    p.on('exit', (c) => rej(new Error('serveur arrêté (' + c + ')')));
  });
}

(async () => {
  const nav = await chromium.launch();
  let srv = null;
  try {
    /* ================= 1. classique par défaut ================= */
    const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    const externes = [];
    ctx.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) externes.push(u); });
    const page = await ctx.newPage();
    surveiller(page, 'page');
    await page.goto(FICHIER);
    const d0 = await page.evaluate(() => ({ s: window.__echecs.style(), a: document.getElementById('echiquier').getAttribute('data-style'), c: document.querySelector('.cadre').getAttribute('data-style'),
      memo: (() => { try { return localStorage.getItem('recre.style'); } catch (e) { return 'x'; } })(), images: document.querySelectorAll('image, img').length }));
    dire(d0.s === 'classique' && d0.a === null && d0.c === null && d0.memo === null && d0.images === 0, '1 classique par défaut : style() = ' + d0.s + ', aucun attribut data-style, aucune image dans la page');
    const ref = pageReference();
    if (!ref) dire(false, '1 référence ' + REFERENCE + ' introuvable (git show) : comparaison au pixel impossible');
    else {
      const pr = await ctx.newPage();
      surveiller(pr, 'référence');
      await pr.goto(ref);
      const a = await pr.locator('#echiquier').screenshot(), b = await page.locator('#echiquier').screenshot();
      const ta = await taille(pr), tb = await taille(page);
      const memeDom = (await pr.evaluate(() => document.getElementById('echiquier').innerHTML)) === (await page.evaluate(() => document.getElementById('echiquier').innerHTML));
      dire(a.equals(b) && memeDom && proche(ta, tb), '1 classique identique à la version ' + REFERENCE + ' : même capture au pixel près (' + Math.round(tb.l) + '×' + Math.round(tb.h) + ' px), même SVG');
      await pr.close();
    }

    /* ================= 2. le réglage ================= */
    const radios = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#styleChoix input[type="radio"][name="style"]'), (r) => r.value + '=' + r.parentNode.textContent.trim() + (r.checked ? '*' : '')).join(', '));
    dire(radios === 'classique=Classique*, moderne=Moderne, realiste=Matières réalistes, annees50=Années 1950', '2 réglage Style : ' + radios);
    await page.click('#styleChoix > summary');
    await page.focus('#styleChoix input[value="classique"]');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.__echecs.style() === 'moderne', null, { timeout: 3000 }).catch(() => {});
    const auClavier = await style(page);
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => window.__echecs.style() === 'classique', null, { timeout: 3000 }).catch(() => {});
    dire(auClavier === 'moderne' && (await style(page)) === 'classique' && /Style/.test(await page.textContent('#annonce')), '2 au clavier : flèche droite → moderne, flèche gauche → classique, annoncé au lecteur d’écran');
    await page.click('#styleChoix > summary');

    /* une partie en cours, une pièce choisie, à deux sur le même écran */
    await page.selectOption('#selMode', 'duo');
    await page.evaluate(() => ['e4', 'e5', 'Cf3', 'Cc6', 'Fb5', 'a6'].forEach((s) => window.__echecs.jouerSan(s)));
    await clicCase(page, 'b5');
    const VUES = [[320, 640, 'téléphone'], [768, 1024, 'tablette'], [1280, 900, 'ordinateur'], [844, 390, 'téléphone couché']];
    const refTailles = {};
    for (const [l, h] of VUES) { await fenetre(page, l, h); refTailles[l] = await taille(page); }
    await fenetre(page, 1280, 900);
    const lib0 = await libelles(page), par0 = await partie(page);
    const formeRef = await page.evaluate(() => document.querySelector('#pieces .piece').innerHTML);

    /* ================= 3. chaque style ================= */
    const formesVues = { classique: formeRef };
    for (const s of STYLES) {
      await choisir(page, s);
      const v = await page.evaluate(() => ({ s: window.__echecs.style(), a: document.getElementById('echiquier').getAttribute('data-style'), c: document.querySelector('.cadre').getAttribute('data-style'),
        valeur: document.getElementById('styleValeur').textContent, memo: localStorage.getItem('recre.style'), coche: document.querySelector('#styleChoix input:checked').value }));
      dire(v.s === s && v.a === s && v.c === s && v.valeur === NOMS[s] && v.memo === s && v.coche === s, '3 ' + s + ' : appliqué à l’échiquier et au cadre, réglage « ' + v.valeur + ' », mémorisé');
      /* silhouettes : six formes distinctes, différentes du classique (sauf réalistes qui
         reprend les silhouettes classiques), chaque pièce tient dans sa case */
      const g = await page.evaluate(() => {
        const sortie = { formes: [], debord: 0 };
        const vues = {};
        document.querySelectorAll('#pieces .piece').forEach((p) => {
          const b = p.getBBox();
          if (b.x < -50 || b.y < -50 || b.x + b.width > 50 || b.y + b.height > 50) sortie.debord++;
          const t = Math.abs(window.__echecs.etat().b[+p.getAttribute('data-p')]);
          vues[t] = Array.prototype.map.call(p.querySelectorAll('.f'), (f) => f.getAttribute('d') || f.getAttribute('r')).join(';');
        });
        sortie.formes = [1, 2, 3, 4, 5, 6].map((t) => vues[t]);
        return sortie;
      });
      const distinctes = new Set(g.formes).size === 6 && g.formes.every(Boolean);
      formesVues[s] = await page.evaluate(() => document.querySelector('#pieces .piece').innerHTML);
      const propres = s === 'realiste' ? true : formesVues[s] !== formeRef;
      dire(distinctes && propres && g.debord === 0, '3 ' + s + ' : six silhouettes distinctes' + (s === 'realiste' ? ' (celles du classique, en matière)' : ', propres au style') + ', aucune pièce ne sort de sa case (' + g.debord + ')');
      const lib = await libelles(page), par = await partie(page);
      dire(lib === lib0 && par === par0, '3 ' + s + ' : partie, pièce choisie et libellés accessibles inchangés par le changement de style');
      const dims = [], debs = [];
      for (const [l, h, nom] of VUES) {
        await fenetre(page, l, h);
        const t = await taille(page), d = await debord(page);
        await page.click('#styleChoix > summary');
        const dOuvert = await debord(page);
        await page.click('#styleChoix > summary');
        dims.push(nom + ' ' + Math.round(t.l) + '×' + Math.round(t.h) + (proche(t, refTailles[l]) ? '' : ' (classique ' + Math.round(refTailles[l].l) + ')'));
        debs.push(Math.max(d, dOuvert));
      }
      await fenetre(page, 1280, 900);
      dire(dims.every((x) => x.indexOf('classique') < 0) && debs.every((d) => d <= 0), '3 ' + s + ' : échiquier aux dimensions du classique — ' + dims.join(', ') + ' ; débordement horizontal (réglage ouvert compris) : ' + debs.join(', '));
    }
    /* une promotion en attente survit au changement de style */
    await page.evaluate(() => window.__echecs.poser('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1'));
    await clicCase(page, 'b7'); await clicCase(page, 'b8');
    const avantPromo = await partie(page), libPromo = await libelles(page);
    await choisir(page, 'moderne');
    const bulles = await page.evaluate(() => document.querySelectorAll('.promo-choix').length);
    const apresPromo = await partie(page);
    await page.click('.promo-choix[data-promo="5"]');
    const pr5 = await E(page);
    dire(bulles === 4 && apresPromo === avantPromo && (await libelles(page)) !== '' && libPromo.split('|').slice(-4).join() === 'Promouvoir en dame,Promouvoir en tour,Promouvoir en fou,Promouvoir en cavalier' && pr5.sans[0] === 'b8=D+',
      '3 promotion en attente : le changement de style garde les quatre bulles et le choix (' + pr5.sans[0] + ')');
    /* une partie se joue par clics dans chaque style */
    for (const s of STYLES) {
      await choisir(page, s);
      await page.click('#btnPartie');
      await clicCase(page, 'e2'); await clicCase(page, 'e4');
      await clicCase(page, 'e7'); await clicCase(page, 'e5');
      await clicCase(page, 'g1'); await clicCase(page, 'f3');
      const e = await E(page);
      dire(e.sans.join(' ') === 'e4 e5 Cf3' && (await style(page)) === s, '3 ' + s + ' : trois coups joués par clics (' + e.sans.join(' ') + '), le style reste appliqué');
    }

    /* ================= 4. lisibilité, thèmes clair et sombre ================= */
    await page.click('#btnPartie');
    for (const sch of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: sch });
      for (const s of ['classique'].concat(STYLES)) {
        await choisir(page, s);
        const m = await lisibilite(page);
        /* seuil : 3:1, celui des éléments graphiques (WCAG 1.4.11) */
        const texte = '4 ' + s + ' (thème ' + (sch === 'light' ? 'clair' : 'sombre') + ') : contraste entre camps ' + m.camps.toFixed(1) + ':1 ; pièce sur sa case (contour ou corps) ' + m.detaches.map((x) => x.toFixed(1)).join(' / ') + ' (blanc/claire, blanc/sombre, noir/claire, noir/sombre)';
        /* Le classique est le dessin d'origine, qui ne doit pas changer d'un
           pixel (STYLES.md, règle 1, contrôlé au point 1) : s'il reste sous le
           seuil, c'est un constat transmis au propriétaire, pas une régression. */
        if (s === 'classique' && !(m.camps >= 3 && m.min >= 3)) console.log('CONSTAT ' + texte + ' — sous 3:1, dessin d’origine inchangé (voir RAPPORT.md, styles)');
        else dire(m.camps >= 3 && m.min >= 3, texte);
      }
    }
    const capt = {};
    for (const sch of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: sch });
      for (const s of ['classique'].concat(STYLES)) { await choisir(page, s); capt[sch + s] = await page.locator('#echiquier').screenshot(); }
    }
    const fonds = {};
    for (const sch of ['light', 'dark']) { await page.emulateMedia({ colorScheme: sch }); fonds[sch] = await page.evaluate(() => getComputedStyle(document.body).backgroundImage + getComputedStyle(document.body).color); }
    const memes = ['classique'].concat(STYLES).filter((s) => capt['light' + s].equals(capt['dark' + s]));
    dire(memes.length === 4 && fonds.light !== fonds.dark, '4 thème sombre : la page change, l’échiquier reste identique au pixel près dans les quatre styles (' + memes.join(', ') + ')');
    await page.emulateMedia({ colorScheme: 'light' });

    /* ================= 5. la machine continue de réfléchir ================= */
    await page.selectOption('#selMode', 'ia');
    await page.selectOption('#selNiveau', 'moyen');
    await choisir(page, 'classique');
    await clicCase(page, 'd2'); await clicCase(page, 'd4');
    await choisir(page, 'annees50');
    await choisir(page, 'realiste');
    await page.waitForFunction(() => window.__echecs.etat().trait === 1 && !window.__echecs.etat().pense, null, { timeout: 8000 }).catch(() => {});
    const e5 = await E(page);
    dire(e5.sans.length === 2 && e5.sans[0] === 'd4' && e5.trait === 1, '5 deux changements de style pendant que la machine réfléchit : elle répond quand même (' + e5.sans.join(' ') + ')');

    /* ================= 6. mémorisé ================= */
    await page.reload();
    const s6 = await page.evaluate(() => [window.__echecs.style(), document.querySelector('#styleChoix input:checked').value, document.getElementById('echiquier').getAttribute('data-style'), window.__echecs.etat().sans.join(' ')]);
    dire(s6[0] === 'realiste' && s6[1] === 'realiste' && s6[2] === 'realiste' && s6[3] === e5.sans.join(' '), '6 rechargé : style ' + s6[0] + ', bouton coché ' + s6[1] + ', partie reprise (' + s6[3] + ')');
    for (const [nom, init] of [['valeur inconnue « fluo »', () => { localStorage.setItem('recre.style', 'fluo'); }],
      ['stockage indisponible', () => { Object.defineProperty(window, 'localStorage', { get: function () { throw new Error('stockage refusé'); } }); }]]) {
      const c = await nav.newContext();
      await c.addInitScript(init);
      const p = await c.newPage(); surveiller(p, nom);
      await p.goto(FICHIER);
      const r = await p.evaluate(() => [window.__echecs.style(), document.getElementById('echiquier').getAttribute('data-style'), document.getElementById('styleValeur').textContent]);
      await p.click('#styleChoix > summary'); await p.check('#styleChoix input[value="annees50"]');
      const r2 = await p.evaluate(() => window.__echecs.style());
      dire(r[0] === 'classique' && r[1] === null && r[2] === 'Classique' && r2 === 'annees50', '6 ' + nom + ' : classique à l’ouverture, le choix marche quand même pour la session (' + r2 + ')');
      await c.close();
    }
    dire(externes.length === 0, '7 ouvert en fichier : aucune requête réseau d’aucune sorte (' + externes.length + ')');
    await ctx.close();

    /* ================= 7. servi par le site, hors ligne ================= */
    srv = await lancerServeur();
    const ctx7 = await nav.newContext({ viewport: { width: 1280, height: 900 } });
    const requetes = [];
    ctx7.on('request', (r) => requetes.push(r.url()));
    const p7 = await ctx7.newPage(); surveiller(p7, 'servi');
    await p7.goto(BASE + '/echecs/');
    await p7.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
    await p7.reload();
    await p7.waitForFunction(() => !!window.__echecs);
    for (const s of STYLES) await choisir(p7, s);
    await p7.selectOption('#selMode', 'duo');
    await p7.evaluate(() => ['d4', 'd5'].forEach((s) => window.__echecs.jouerSan(s)));
    const horsOrigine = requetes.filter((u) => u.indexOf(BASE) !== 0 && !/^(data|blob):/.test(u));
    const versStyles = requetes.filter((u) => u.indexOf('/styles/') >= 0);
    dire(horsOrigine.length === 0 && versStyles.length === 0, '7 servi : ' + requetes.length + ' requêtes, aucune hors de l’origine (' + horsOrigine.length + '), aucune vers /styles/ (' + versStyles.length + ')');
    const cles = await p7.evaluate(() => caches.keys());
    dire(cles.indexOf('echecs-v2') >= 0 && cles.filter((k) => k.indexOf('echecs-') === 0).length === 1, '7 cache du jeu en echecs-v2, seul de son préfixe : ' + cles.join(', '));
    const autre = await ctx7.newPage(); surveiller(autre, 'dames');
    await autre.goto(BASE + '/dames/');
    const memoDames = await autre.evaluate(() => [localStorage.getItem('recre.style'), window.__dames && window.__dames.style ? window.__dames.style() : '?']);
    dire(memoDames[0] === 'annees50', '6 le choix vaut pour le site : dans les dames, recre.style = ' + memoDames[0] + ' (style du voisin : ' + memoDames[1] + ')');
    await autre.close();
    srv.kill('SIGKILL'); srv = null;
    await new Promise((r) => setTimeout(r, 300));
    const hl = await ctx7.newPage(); surveiller(hl, 'hors ligne');
    await hl.goto(BASE + '/echecs/');
    await hl.waitForFunction(() => !!window.__echecs, null, { timeout: 8000 });
    const h1 = await hl.evaluate(() => [window.__echecs.style(), window.__echecs.etat().sans.join(' ')]);
    await choisir(hl, 'moderne');
    const h2 = await hl.evaluate(() => [window.__echecs.style(), document.getElementById('echiquier').getAttribute('data-style'), document.querySelectorAll('#pieces .piece').length]);
    await hl.click('[data-case="52"]'); await hl.click('[data-case="36"]');
    const h3 = await hl.evaluate(() => window.__echecs.etat().sans.join(' '));
    dire(h1[0] === 'annees50' && h1[1] === 'd4 d5' && h2[0] === 'moderne' && h2[1] === 'moderne' && h2[2] === 32 && h3 === 'd4 d5 e4',
      '7 serveur coupé : la page revient du cache en ' + h1[0] + ' avec sa partie (' + h1[1] + '), passe en ' + h2[0] + ', on y joue (' + h3 + ')');
    await ctx7.close();

    /* contraintes du site : ES5 dans la page, repères ARTIFACT conservés */
    const html = fs.readFileSync(path.join(RACINE, 'echecs/index.html'), 'utf8');
    const code = (html.match(/<script>[\s\S]*?<\/script>/g) || []).join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''").replace(/\/\/[^\n]*/g, '');
    const interdits = ['=>', '`', /\blet\s/, /\bconst\s/, /\bclass\s+[A-Za-z]/].filter((t) => typeof t === 'string' ? code.indexOf(t) >= 0 : t.test(code));
    dire(interdits.length === 0 && (html.match(/<!--ARTIFACT-START-->/g) || []).length === 1 && (html.match(/<!--ARTIFACT-END-->/g) || []).length === 1,
      '8 page en ES5 (ni flèche, ni gabarit, ni let/const, ni class : ' + (interdits.length ? interdits.join(' ') : 'aucun') + '), repères ARTIFACT présents');
    dire(erreurs.length === 0, '8 aucune erreur de script dans la console' + (erreurs.length ? ' : ' + erreurs.slice(0, 5).join(' | ') : ''));
  } finally {
    await nav.close();
    if (srv) srv.kill('SIGTERM');
  }
  console.log(ko ? '\nBANC EN ÉCHEC : ' + ko + ' contrôle(s) sur ' + n : '\nTous les contrôles passent (' + n + ').');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
