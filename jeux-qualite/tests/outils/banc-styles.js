/*
 * Styles au choix — banc commun (consigne jeux-qualite/STYLES.md, points 1 à 6).
 * Chaque jeu l'appelle depuis jeux-qualite/tests/<jeu>/styles.js avec ce qui
 * lui est propre : ses pièces, son plateau, sa façon de jouer quelques coups.
 *
 * Lance sa propre instance du serveur (port donné par le jeu), passe par
 * « localhost » pour le service worker, l'arrête pour l'essai hors ligne.
 *
 * jeu = {
 *   nom: 'dames', port: 4041, autre: 'awale',      autre jeu pour le point 3
 *   pieces: ['case-claire', ...],                   toutes les images du jeu
 *   plateau: '#damier',                             l'élément dont la taille ne doit pas bouger
 *   libelles(page)  -> chaîne : libellés accessibles du plateau (inchangés d'un style à l'autre)
 *   partie(page)    -> chaîne : l'état de la partie (inchangé par un changement de style)
 *   jouer(page)     -> nombre de coups joués (quelques coups, par de vrais clics)
 *   preparer(page)  -> facultatif, après chaque chargement de la page
 * }
 */
'use strict';
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const RACINE = path.resolve(__dirname, '../../..');
const STYLES = ['moderne', 'realiste', 'annees50'];
const NOMS = { classique: 'Classique', moderne: 'Moderne', realiste: 'Matières réalistes', annees50: 'Années 1950' };

module.exports = function banc(jeu) {
  const BASE = 'http://localhost:' + jeu.port;
  const crochet = '__' + jeu.nom;
  let ko = 0;
  const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
  const lancer = () => new Promise((res, rej) => {
    const p = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(jeu.port) }), stdio: ['ignore', 'pipe', 'pipe'] });
    let j = ''; p.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(p); });
    p.on('exit', (c) => rej(new Error('serveur arrêté (' + c + ')')));
  });
  /* Les erreurs de script, et les erreurs de console qui ne sont pas un simple
     chargement refusé (404 voulus, serveur coupé). */
  const erreurs = [];
  const surveiller = (page, quoi) => {
    page.on('pageerror', (e) => erreurs.push(quoi + ' : ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) erreurs.push(quoi + ' : ' + m.text()); });
  };
  const style = (page) => page.evaluate((c) => window[c].style(), crochet);
  const attendreStyle = (page, s) => page.waitForFunction(([c, s]) => window[c] && window[c].style() === s, [crochet, s], { timeout: 10000 });
  const taille = (page) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.width, h: r.height }; }, jeu.plateau);
  const proche = (a, b) => Math.abs(a.l - b.l) <= 1 && Math.abs(a.h - b.h) <= 1;
  const debord = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const choisir = async (page, s) => {
    if (!(await page.evaluate(() => document.getElementById('styleChoix').open))) await page.click('#styleChoix > summary');
    await page.check('#styleChoix input[value="' + s + '"]');
  };
  /* la page peut recadrer son plateau sur l'événement resize : on lui laisse deux images */
  const fenetre = async (page, l, h) => { await page.setViewportSize({ width: l, height: h }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.waitForTimeout(50); };
  const charger = async (page, url) => {
    await page.goto(url || BASE + '/' + jeu.nom + '/');
    await page.waitForFunction((c) => !!window[c], crochet);
    if (jeu.preparer) await jeu.preparer(page);
  };
  const url = (s, p) => '/styles/v1/' + s + '/' + jeu.nom + '/' + p + '.webp';

  return (async () => {
    let srv = await lancer();
    const nav = await chromium.launch();
    try {
      /* ---------- 1. Classique par défaut : rien vers /styles/ ---------- */
      const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      const versStyles = [], recues = {};
      ctx.on('request', (r) => { if (r.url().indexOf('/styles/') >= 0) versStyles.push(r.url().replace(BASE, '')); });
      ctx.on('response', (r) => { const u = r.url().replace(BASE, ''); if (u.indexOf('/styles/') === 0 && r.status() === 200) recues[u] = true; });
      const page = await ctx.newPage();
      surveiller(page, 'page');
      await charger(page);
      await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(300);
      const imagesSvg = await page.evaluate(() => document.querySelectorAll('image, img[src*="styles"]').length);
      const ouvert0 = await page.evaluate(() => { try { return localStorage.getItem('recre.style'); } catch (e) { return 'x'; } });
      dire((await style(page)) === 'classique' && versStyles.length === 0 && imagesSvg === 0 && ouvert0 === null,
        '1 classique par défaut : style() = ' + (await style(page)) + ', ' + versStyles.length + ' requête vers /styles/, ' + imagesSvg + ' image de style dans la page');
      /* le contrôle : quatre boutons radio nommés, dans un groupe */
      const radios = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#styleChoix input[type="radio"][name="style"]'), (r) => r.value + '=' + r.parentNode.textContent.trim() + (r.checked ? '*' : '')).join(', '));
      dire(radios === 'classique=Classique*, moderne=Moderne, realiste=Matières réalistes, annees50=Années 1950', '1 réglage Style : ' + radios);
      const ref = { 1280: await taille(page) };
      await fenetre(page, 320, 760);
      ref[320] = await taille(page);
      const deb0 = await debord(page);
      await fenetre(page, 1280, 900);
      const libelles0 = await jeu.libelles(page), partie0 = await jeu.partie(page);

      /* clavier : la flèche passe d'un style au suivant (l'essai se fait sur la page, puis on revient) */
      await page.click('#styleChoix > summary');
      await page.focus('#styleChoix input[value="classique"]');
      await page.keyboard.press('ArrowRight');
      await attendreStyle(page, 'moderne');
      dire(true, '1 au clavier : flèche droite depuis « Classique » → moderne appliqué');
      await choisir(page, 'classique');
      await attendreStyle(page, 'classique');
      await page.click('#styleChoix > summary');

      /* ---------- 2. chacun des trois styles image ---------- */
      for (const s of STYLES) {
        const libAvant = await jeu.libelles(page), parAvant = await jeu.partie(page);
        await choisir(page, s);
        await attendreStyle(page, s);
        const manquent = jeu.pieces.filter((p) => !recues[url(s, p)]);
        const largeurs = await page.evaluate((us) => Promise.all(us.map((u) => new Promise((res) => {
          const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0); i.src = u;
        }))), jeu.pieces.map((p) => url(s, p)));
        const applique = await page.evaluate((s) => Array.prototype.some.call(document.querySelectorAll('image, img'), (i) => (i.getAttribute('href') || i.getAttribute('src') || '').indexOf('/' + s + '/') >= 0)
          || Array.prototype.some.call(document.querySelectorAll('*'), (e) => getComputedStyle(e).backgroundImage.indexOf('/' + s + '/') >= 0), s);
        const valeur = await page.textContent('#styleValeur');
        dire(manquent.length === 0 && largeurs.every((l) => l > 0) && applique && valeur === NOMS[s],
          '2 ' + s + ' : ' + jeu.pieces.length + ' images chargées (' + largeurs.join(', ') + ' px), style visible dans la page, réglage « ' + valeur + ' »' + (manquent.length ? ' — jamais reçues : ' + manquent.join(', ') : ''));
        const t1280 = await taille(page);
        const lib = await jeu.libelles(page), par = await jeu.partie(page);
        dire(lib === libAvant && par === parAvant && lib === (s === 'moderne' ? libelles0 : lib) && par === (s === 'moderne' ? partie0 : par), '2 ' + s + ' : libellés accessibles et partie inchangés par le changement de style');
        await fenetre(page, 320, 760);
        const t320 = await taille(page), deb = await debord(page);
        await page.click('#styleChoix > summary');
        const debOuvert = await debord(page);
        await page.click('#styleChoix > summary');
        await fenetre(page, 1280, 900);
        dire(proche(t1280, ref[1280]) && proche(t320, ref[320]) && deb <= 0 && debOuvert <= 0,
          '2 ' + s + ' : plateau ' + Math.round(t1280.l) + '×' + Math.round(t1280.h) + ' à 1280 px, ' + Math.round(t320.l) + '×' + Math.round(t320.h) + ' à 320 px (classique ' + Math.round(ref[1280].l) + '×' + Math.round(ref[1280].h) + ', ' + Math.round(ref[320].l) + '×' + Math.round(ref[320].h) + ') ; débordement à 320 px : ' + deb + ' (réglage ouvert : ' + debOuvert + ', classique : ' + deb0 + ')');
        const n = await jeu.jouer(page);
        dire(n >= 2 && (await style(page)) === s, '2 ' + s + ' : une partie se joue (' + n + ' coups joués par clics), le style reste appliqué');
        await page.click('#btnPartie, #btnManche, #btnNouvelle').catch(() => {});
        if (jeu.apresPartie) await jeu.apresPartie(page);
      }

      /* ---------- 3. le choix survit au rechargement, et vaut dans un autre jeu ---------- */
      await page.reload();
      await page.waitForFunction((c) => !!window[c], crochet);
      await attendreStyle(page, 'annees50').catch(() => {});
      const apres = await style(page);
      const radioCoche = await page.evaluate(() => document.querySelector('#styleChoix input:checked').value);
      dire(apres === 'annees50' && radioCoche === 'annees50', '3 rechargé : style() = ' + apres + ', bouton coché : ' + radioCoche);
      const autre = await ctx.newPage();
      surveiller(autre, jeu.autre);
      await autre.goto(BASE + '/' + jeu.autre + '/');
      const memo = await autre.evaluate(() => localStorage.getItem('recre.style'));
      const autreStyle = await autre.evaluate((c) => window[c] && typeof window[c].style === 'function' ? window[c].style() : '(pas de crochet style)', '__' + jeu.autre).catch(() => '?');
      dire(memo === 'annees50', '3 dans ' + jeu.autre + ' : localStorage[recre.style] = ' + memo + ' (style du voisin : ' + autreStyle + ')');
      await autre.close();

      /* ---------- 4. hors ligne : les images viennent du cache styles-v1 ---------- */
      const enCache = await page.evaluate(() => caches.has('styles-v1').then((a) => a ? caches.open('styles-v1').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname)) : []));
      const attendus = [];
      STYLES.forEach((s) => jeu.pieces.forEach((p) => attendus.push(url(s, p))));
      const absents = attendus.filter((u) => enCache.indexOf(u) < 0);
      dire(absents.length === 0, '4 cache « styles-v1 » : ' + (attendus.length - absents.length) + ' images sur ' + attendus.length + (absents.length ? ' — absentes : ' + absents.slice(0, 4).join(', ') : ''));
      const cles = await page.evaluate(() => caches.keys());
      dire(cles.indexOf(jeu.nom + '-v4') >= 0 && cles.filter((k) => k.indexOf(jeu.nom + '-') === 0).length === 1, '4 cache du jeu monté en ' + jeu.nom + '-v4, anciennes versions purgées : ' + cles.join(', '));
      srv.kill('SIGKILL'); srv = null;
      await new Promise((r) => setTimeout(r, 300));
      const hl = await ctx.newPage();
      surveiller(hl, 'hors ligne');
      await charger(hl);
      await attendreStyle(hl, 'annees50').catch(() => {});
      const s1 = await style(hl);
      await choisir(hl, 'realiste');
      await attendreStyle(hl, 'realiste').catch(() => {});
      const s2 = await style(hl);
      const note = await hl.evaluate(() => { const n = document.getElementById('noteStyle'); return n.hidden ? '' : n.textContent; });
      dire(s1 === 'annees50' && s2 === 'realiste' && note === '', '4 serveur coupé : page rouverte en ' + s1 + ', passage hors ligne en ' + s2 + ' sans message d’échec');
      await hl.close();
      await ctx.close();

      /* ---------- 5. image en échec : retour au classique, message, partie intacte ---------- */
      srv = await lancer();
      /* service worker bloqué ici pour que la route voie la requête */
      const ctx2 = await nav.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
      await ctx2.route('**/styles/v1/realiste/**', (r) => r.request().url().indexOf(jeu.pieces[jeu.pieces.length - 1]) >= 0 ? r.fulfill({ status: 404, body: 'absente' }) : r.continue());
      const p5 = await ctx2.newPage();
      surveiller(p5, 'échec');
      await charger(p5);
      await choisir(p5, 'moderne');
      await attendreStyle(p5, 'moderne');
      const n5 = await jeu.jouer(p5);
      const avant5 = await jeu.partie(p5), lib5 = await jeu.libelles(p5);
      await choisir(p5, 'realiste');
      await p5.waitForFunction(() => !document.getElementById('noteStyle').hidden, null, { timeout: 8000 }).catch(() => {});
      const r5 = await p5.evaluate((c) => ({ style: window[c].style(), note: document.getElementById('noteStyle').hidden ? '' : document.getElementById('noteStyle').textContent,
        annonce: (document.getElementById('annonce') || {}).textContent, memo: localStorage.getItem('recre.style'),
        coche: document.querySelector('#styleChoix input:checked').value, valeur: document.getElementById('styleValeur').textContent }), crochet);
      const attendu = 'Le style Matières réalistes n’a pas pu être chargé, retour au style classique.';
      dire(r5.style === 'classique' && r5.note === attendu && r5.coche === 'classique' && r5.valeur === 'Classique',
        '5 une image en 404 : retour au classique, message affiché « ' + r5.note + ' »');
      dire(r5.memo === 'realiste', '5 le choix mémorisé n’est pas effacé (recre.style = ' + r5.memo + '), il sera retenté à la prochaine ouverture');
      dire(n5 >= 2 && (await jeu.partie(p5)) === avant5 && (await jeu.libelles(p5)) === lib5, '5 partie intacte après l’échec (' + n5 + ' coups joués avant)');
      /* rouverte : retentée, échoue encore, reste jouable en classique */
      await charger(p5);
      await p5.waitForFunction(() => !document.getElementById('noteStyle').hidden, null, { timeout: 8000 }).catch(() => {});
      dire((await style(p5)) === 'classique' && !(await p5.evaluate(() => document.getElementById('noteStyle').hidden)), '5 rouverte : le style mémorisé est retenté, échoue, la page reste en classique avec le message');
      /* stockage indisponible : classique, sans erreur */
      const ctx3 = await nav.newContext({ serviceWorkers: 'block' });
      await ctx3.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get: function () { throw new Error('stockage refusé'); } });
      });
      const p6 = await ctx3.newPage();
      surveiller(p6, 'sans stockage');
      const vers6 = []; p6.on('request', (r) => { if (r.url().indexOf('/styles/') >= 0) vers6.push(r.url()); });
      await charger(p6);
      await p6.waitForTimeout(300);
      dire((await style(p6)) === 'classique' && vers6.length === 0, '2 stockage indisponible : classique, aucune requête de style');
      await ctx3.close();
      const ctx4 = await nav.newContext({ serviceWorkers: 'block' });
      await ctx4.addInitScript(() => { localStorage.setItem('recre.style', 'fluo'); });
      const p7 = await ctx4.newPage();
      surveiller(p7, 'valeur inconnue');
      const vers7 = []; p7.on('request', (r) => { if (r.url().indexOf('/styles/') >= 0) vers7.push(r.url()); });
      await charger(p7);
      await p7.waitForTimeout(300);
      dire((await style(p7)) === 'classique' && vers7.length === 0, '2 valeur inconnue (« fluo ») : classique, aucune requête de style');
      await ctx4.close();
      await ctx2.close();

      /* ---------- 6. aucune erreur de script ---------- */
      dire(erreurs.length === 0, '6 aucune erreur de script dans la console' + (erreurs.length ? ' : ' + erreurs.slice(0, 5).join(' | ') : ''));
    } finally {
      await nav.close();
      if (srv) srv.kill('SIGTERM');
    }
    console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
    process.exit(ko ? 1 : 0);
  })().catch((e) => { console.error(e); process.exit(1); });
};
