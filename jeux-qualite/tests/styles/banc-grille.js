/*
 * Banc des styles au choix (jeux-qualite/STYLES.md, points 1 à 6), commun au
 * Puissance 4 et au morpion : les deux pages ont la même ossature (réglages,
 * plateau SVG, couche de cases cliquables, crochet window.__<jeu>).
 *
 *   node jeux-qualite/tests/puissance4/styles.js
 *   node jeux-qualite/tests/morpion/styles.js
 *
 * Lance sa propre instance du vrai serveur (port du jeu, ou BANC_PORT) sur
 * « localhost » — les pages n'enregistrent leur service worker qu'en HTTPS ou
 * sur localhost — et l'arrête en cours de route pour l'essai hors ligne.
 */
'use strict';
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');

const RACINE = path.resolve(__dirname, '../../..');
/* Version d'avant les styles : le classique doit en être la copie au pixel près. */
const REF_AVANT = '2ea7479';
const STYLES = { moderne: 'Moderne', realiste: 'Matières réalistes', annees50: 'Années 1950' };

function executer(J) {
  const PORT = Number(process.env.BANC_PORT || J.port), BASE = 'http://localhost:' + PORT;
  let ko = 0;
  const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  const lancer = () => new Promise((res, rej) => {
    const p = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')],
      { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
    let j = '';
    p.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(p); });
    p.on('exit', (c) => rej(new Error('serveur arrêté (' + c + ') : ' + j)));
  });

  /* Erreurs de script et de console, par page ; « tolere » laisse passer les
     ressources refusées exprès (404 voulue, serveur coupé). */
  const erreurs = [];
  function suivre(page, nom, tolere) {
    page.on('pageerror', (e) => erreurs.push(nom + ' : ' + String(e.message).split('\n')[0]));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      if (tolere && /Failed to load resource|ERR_CONNECTION_REFUSED|ERR_FAILED/.test(m.text())) return;
      erreurs.push(nom + ' (console) : ' + m.text());
    });
  }

  const crochet = (page, f) => page.evaluate(([c, f]) => window[c] && window[c][f] ? window[c][f]() : null, [J.crochet, f]);
  const attendreStyle = (page, s, ms) => page.waitForFunction(([c, s]) => window[c] && window[c].style() === s, [J.crochet, s], { timeout: ms || 8000 }).then(() => true, () => false);
  const compter = (page) => page.evaluate((sel) => document.querySelectorAll(sel).length, J.signes);
  const stocke = (page) => page.evaluate(() => { try { return localStorage.getItem('recre.style'); } catch (e) { return 'indisponible'; } });

  /* Géométrie du plateau et des cases cliquables, et libellés accessibles. */
  const mesure = (page) => page.evaluate((sel) => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; };
    const plateau = document.querySelector('#board');
    return {
      plateau: r(plateau),
      cases: [].map.call(document.querySelectorAll(sel), r),
      libelles: [plateau.getAttribute('aria-label')].concat([].map.call(document.querySelectorAll(sel), (c) => c.getAttribute('aria-label'))).join('|'),
      deborde: document.documentElement.scrollWidth - window.innerWidth
    };
  }, J.cases);
  const pareil = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 1);
  const memeGeometrie = (a, b) => pareil(a.plateau, b.plateau) && a.cases.length === b.cases.length && a.cases.every((c, i) => pareil(c, b.cases[i]));

  async function jouer(page, coups) {
    for (const c of coups) { await page.click('#hitLayer [' + J.attribut + '="' + c + '"]'); await pause(700); }
  }
  async function ouvrir(ctx, nom, largeur, tolere) {
    const page = await ctx.newPage();
    if (largeur) await page.setViewportSize({ width: largeur, height: 760 });
    suivre(page, nom, tolere);
    await page.goto(BASE + '/' + J.dossier + '/');
    return page;
  }

  (async () => {
    let srv = await lancer();
    const nav = await chromium.launch();
    try {
      /* ---------- 1. Classique par défaut ---------- */
      const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      const versStyles = [], reponses = {};
      ctx.on('request', (r) => { if (new URL(r.url()).pathname.indexOf('/styles/') === 0) versStyles.push(r.url()); });
      ctx.on('response', (r) => { const u = new URL(r.url()).pathname; if (u.indexOf('/styles/') === 0) reponses[u] = r.status(); });

      const page = await ouvrir(ctx, 'page');
      await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
      await jouer(page, J.coups);
      await pause(400);
      dire(versStyles.length === 0, '1. classique par défaut : aucune requête vers /styles/ (' + versStyles.length + ')');
      dire(await crochet(page, 'style') === 'classique', '1. ' + J.crochet + '.style() rend « classique »');
      dire(await page.isChecked('input[name=style][value=classique]'), '1. le bouton « Classique » est coché');
      const classique = await mesure(page);
      const page320 = await ouvrir(ctx, 'page 320', 320);
      const classique320 = await mesure(page320);
      dire(classique320.deborde <= 0, '1. classique à 320 px : aucun débordement horizontal (' + classique320.deborde + ')');

      /* Le classique au pixel près : même plateau que la version d'avant les styles. */
      {
        const c2 = await nav.newContext({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
        const ancien = execFileSync('git', ['show', REF_AVANT + ':' + J.dossier + '/index.html'], { cwd: RACINE, encoding: 'utf8', maxBuffer: 1 << 24 });
        const image = async (avecAncien) => {
          const p = await c2.newPage();
          if (avecAncien) await p.route(BASE + '/' + J.dossier + '/', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ancien }));
          await p.goto(BASE + '/' + J.dossier + '/');
          await jouer(p, J.coups);
          await pause(500);
          /* L'en-tête gagne le réglage Style : on le retire des deux versions
             pour que le plateau tombe au même endroit, au pixel près. */
          await p.evaluate(() => { document.querySelector('header').style.display = 'none'; });
          const png = await p.locator('#board').screenshot({ animations: 'disabled' });
          await p.close();
          return png;
        };
        const avant = await image(true), apres = await image(false);
        dire(avant.equals(apres), '1. classique inchangé au pixel près (plateau après ' + J.coups.length + ' coups, comparé à ' + REF_AVANT + ')');
        await c2.close();
      }

      /* ---------- 2. Les trois styles en image ---------- */
      for (const s of Object.keys(STYLES)) {
        const avant = await compter(page), libellesAvant = (await mesure(page)).libelles;
        await page.check('input[name=style][value=' + s + ']');
        const applique = await attendreStyle(page, s);
        dire(applique, '2. ' + s + ' : choisi dans les réglages, ' + J.crochet + '.style() rend « ' + s + ' »');
        const imgs = await crochet(page, 'imagesStyle') || [];
        const toutes = imgs.length === J.pieces.length && J.pieces.every((p) => imgs.some((i) => i.largeur > 0 && i.src.indexOf('/styles/v1/' + s + '/' + J.dossier + '/' + p + '.webp') > 0));
        dire(toutes, '2. ' + s + ' : les ' + J.pieces.length + ' pièces chargées (naturalWidth > 0) : ' + imgs.map((i) => i.src.split('/').pop() + ' ' + i.largeur).join(', '));
        const servies = J.pieces.every((p) => reponses['/styles/v1/' + s + '/' + J.dossier + '/' + p + '.webp'] === 200);
        dire(servies, '2. ' + s + ' : chaque pièce demandée en chemin relatif et servie (200)');
        dire(await page.getAttribute('#board', 'data-style') === s, '2. ' + s + ' : style posé sur le plateau (data-style)');
        dire(await compter(page) === avant, '2. ' + s + ' : changer de style en cours de partie ne touche pas la partie (' + avant + ' signes)');
        const m = await mesure(page);
        dire(memeGeometrie(m, classique), '2. ' + s + ' : plateau et ' + m.cases.length + ' cases cliquables aux dimensions du classique (±1 px) ' + JSON.stringify(m.plateau.map(Math.round)));
        dire(m.libelles === libellesAvant, '2. ' + s + ' : libellés accessibles inchangés par le changement de style');
        dire(await stocke(page) === s, '2. ' + s + ' : mémorisé dans localStorage[\'recre.style\']');
        await page.click('#newBtn'); await pause(300);
        await jouer(page, J.coups);
        dire(await compter(page) === J.coups.length, '2. ' + s + ' : une partie se joue (' + J.coups.length + ' coups, ' + (await compter(page)) + ' signes posés)');
        const signesImage = await page.evaluate((sel) => [].filter.call(document.querySelectorAll(sel), (g) => {
          const el = g.querySelector('.mark-img') || g.querySelector('.disc-face');
          return el && getComputedStyle(el).display !== 'none' && (el.tagName.toLowerCase() === 'use' || /url\(.*motifJeton/.test(getComputedStyle(el).fill));
        }).length, J.signes);
        dire(signesImage === J.coups.length, '2. ' + s + ' : les signes posés sont dessinés en image (' + signesImage + ')');

        /* L'alignement gagnant reste visible : chaque marque attendue est affichée. */
        await page.click('#newBtn'); await pause(300);
        await jouer(page, J.gain);
        const marques = await page.evaluate((attendu) => Object.keys(attendu).map((sel) => {
          const vus = [].filter.call(document.querySelectorAll(sel), (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).length;
          return [sel, vus, attendu[sel]];
        }), J.marquesGain);
        dire(marques.every((m) => m[1] === m[2]), '2. ' + s + ' : alignement gagnant visible (' + marques.map((m) => m[0] + ' ' + m[1] + '/' + m[2]).join(', ') + ')');
        await page.click('#newBtn'); await pause(300);
        await jouer(page, J.coups);

        await page320.check('input[name=style][value=' + s + ']');
        await attendreStyle(page320, s);
        const m320 = await mesure(page320);
        dire(m320.deborde <= 0 && memeGeometrie(m320, classique320), '2. ' + s + ' à 320 px : aucun débordement (' + m320.deborde + '), plateau aux dimensions du classique');
      }

      /* Au clavier : flèche gauche depuis le style coché. */
      await page.focus('input[name=style][value=annees50]');
      await page.keyboard.press('ArrowLeft');
      dire(await attendreStyle(page, 'realiste') && await page.isChecked('input[name=style][value=realiste]'), '2. au clavier, flèche gauche : « Matières réalistes » coché et appliqué');
      const nomGroupe = await page.evaluate(() => { const f = document.querySelector('input[name=style]').closest('fieldset'); return f && f.querySelector('legend').textContent; });
      const nomsRadios = await page.evaluate(() => [].map.call(document.querySelectorAll('input[name=style]'), (i) => i.closest('label').textContent.trim()).join(', '));
      dire(nomGroupe === 'Style' && nomsRadios === 'Classique, Moderne, Matières réalistes, Années 1950', '2. quatre boutons radio nommés, groupe « ' + nomGroupe + ' » : ' + nomsRadios);
      await page.check('input[name=style][value=annees50]');
      await attendreStyle(page, 'annees50');

      /* ---------- 3. Le choix survit au rechargement et vaut ailleurs ---------- */
      await page.reload();
      dire(await attendreStyle(page, 'annees50') && await page.isChecked('input[name=style][value=annees50]'), '3. après rechargement : années 1950 réappliqué');
      const autre = await ctx.newPage(); suivre(autre, J.autre);
      await autre.goto(BASE + '/' + J.autre + '/');
      const cleAutre = await stocke(autre);
      const crochetAutre = '__' + J.autre;
      const styleAutre = await autre.waitForFunction((c) => window[c] && window[c].style && window[c].style() === 'annees50', crochetAutre, { timeout: 8000 }).then(() => 'annees50', () => autre.evaluate((c) => window[c] && window[c].style ? window[c].style() : '(pas de crochet)', crochetAutre));
      dire(cleAutre === 'annees50' && styleAutre === 'annees50', '3. dans un autre jeu (' + J.autre + ') : recre.style = ' + cleAutre + ', style appliqué ' + styleAutre);
      await autre.close();

      /* ---------- 5. Image en échec : retour au classique, partie intacte ---------- */
      {
        const c5 = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
        const manquante = J.pieces[J.pieces.length - 1];
        await c5.route('**/styles/v1/moderne/' + J.dossier + '/' + manquante + '.webp', (r) => r.fulfill({ status: 404, contentType: 'text/plain', body: 'absent' }));
        const p5 = await ouvrir(c5, 'page 404', 0, true);
        await jouer(p5, J.coups.slice(0, 2));
        const avant = await compter(p5), tour = await p5.textContent('#turnName');
        await p5.check('input[name=style][value=moderne]');
        const note = await p5.waitForSelector('#styleNote:not([hidden])', { timeout: 8000 }).then(() => p5.textContent('#styleNote'), () => '');
        const attendu = /^Le style Moderne n.a pas pu être chargé, retour au style classique\.$/;
        dire(attendu.test(note), '5. pièce en 404 : message affiché « ' + note + ' »');
        dire(attendu.test(await p5.textContent('#live')), '5. le même message est annoncé dans la zone d\'état (#live)');
        dire(await crochet(p5, 'style') === 'classique' && !(await p5.getAttribute('#board', 'data-style')) && await p5.isChecked('input[name=style][value=classique]'), '5. retour au classique (style(), plateau, bouton coché)');
        dire(await stocke(p5) === 'moderne', '5. le choix mémorisé n\'est pas effacé (recre.style = moderne)');
        dire(await compter(p5) === avant && await p5.textContent('#turnName') === tour, '5. partie intacte (' + avant + ' signes, tour à ' + tour + ')');
        await jouer(p5, J.coups.slice(2, 3));
        dire(await compter(p5) === avant + 1, '5. la partie continue en classique');
        await p5.reload();
        const note2 = await p5.waitForSelector('#styleNote:not([hidden])', { timeout: 8000 }).then(() => p5.textContent('#styleNote'), () => '');
        dire(attendu.test(note2) && await crochet(p5, 'style') === 'classique', '5. à la réouverture, le style mémorisé est retenté, et le repli redit');
        await c5.close();
      }

      /* ---------- 4. Hors ligne : les images viennent du cache styles-v1 ---------- */
      const enCache = await page.evaluate(() => caches.open('styles-v1').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname)));
      const attendues = [];
      Object.keys(STYLES).forEach((s) => J.pieces.forEach((p) => attendues.push('/styles/v1/' + s + '/' + J.dossier + '/' + p + '.webp')));
      dire(attendues.every((u) => enCache.indexOf(u) >= 0), '4. cache « styles-v1 » : les ' + attendues.length + ' pièces vues (' + enCache.filter((u) => u.indexOf('/' + J.dossier + '/') > 0).length + ' du jeu en cache)');
      const cles = await page.evaluate(() => caches.keys());
      dire(cles.indexOf(J.dossier + '-v5') >= 0 && cles.indexOf(J.dossier + '-v4') < 0, '4. cache du jeu monté en ' + J.dossier + '-v5 (caches : ' + cles.join(', ') + ')');
      srv.kill('SIGKILL'); srv = null;
      await pause(300);
      const horsLigne = [];
      ctx.on('response', (r) => { if (new URL(r.url()).pathname.indexOf('/styles/') === 0) horsLigne.push(r.fromServiceWorker() && r.status() === 200); });
      const p4 = await ouvrir(ctx, 'page hors ligne', 0, true);
      const ok4 = await attendreStyle(p4, 'annees50');
      const imgs4 = await crochet(p4, 'imagesStyle') || [];
      dire(ok4 && imgs4.length === J.pieces.length && imgs4.every((i) => i.largeur > 0), '4. serveur coupé : la page rouverte applique années 1950, ' + imgs4.length + ' pièces chargées');
      await p4.check('input[name=style][value=moderne]');
      dire(await attendreStyle(p4, 'moderne'), '4. serveur coupé : passer à Moderne marche encore (images en cache)');
      dire(horsLigne.length >= J.pieces.length && horsLigne.every(Boolean), '4. hors ligne, ' + horsLigne.length + ' images de style servies par le service worker (cache)');
      await jouer(p4, J.coups.slice(0, 1));
      dire(await compter(p4) >= 1, '4. hors ligne, la partie se joue');

      /* ---------- 6. Aucune erreur de script ---------- */
      dire(erreurs.length === 0, '6. aucune erreur de script ni de console' + (erreurs.length ? ' : ' + erreurs.slice(0, 5).join(' ; ') : ''));
    } catch (e) {
      dire(false, 'le banc s\'est interrompu : ' + (e && e.stack || e));
    } finally {
      await nav.close();
      if (srv) srv.kill('SIGKILL');
    }
    console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
    process.exit(ko ? 1 : 0);
  })();
}

module.exports = { executer };
