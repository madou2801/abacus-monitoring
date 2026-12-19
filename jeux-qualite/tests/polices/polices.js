/*
 * Q5 — polices hébergées sur le site : plus aucun appel à Google, les deux
 * fichiers servis depuis /polices/, mis en cache par le service worker, police
 * du système en secours hors du site.
 *
 *   node jeux-qualite/tests/polices/polices.js
 *
 * Lance sa propre instance du serveur (port 3961) et l'arrête en cours de
 * route pour l'essai hors ligne. Passe par « localhost » : les pages
 * n'enregistrent leur service worker qu'en HTTPS ou sur localhost.
 */
const path = require('path'), fs = require('fs');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const RACINE = path.resolve(__dirname, '../../..');
const PORT = 3961, BASE = 'http://localhost:' + PORT;
const DOSSIERS = ['site', 'solitaire', 'puissance4', 'morpion', 'taupes', 'bataille', 'taquin', 'memory', 'awale', 'mots', 'dames', 'echecs'];
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const lancer = () => new Promise((res) => {
  const p = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let j = ''; p.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(p); });
});
/* Les familles réellement chargées par la page, et leur état. */
const etatPolices = (page) => page.evaluate(() => document.fonts.ready.then(() => {
  const r = {};
  document.fonts.forEach((f) => { r[f.family.replace(/"/g, '')] = f.status; });
  return { faces: r, archivo: document.fonts.check('600 16px Archivo'), bricolage: document.fonts.check('800 24px "Bricolage Grotesque"') };
}));

(async () => {
  /* 1. dans les fichiers : plus aucune trace de Google */
  const traces = DOSSIERS.filter((d) => /fonts\.(googleapis|gstatic)\.com/.test(fs.readFileSync(path.join(RACINE, d, 'index.html'), 'utf8')));
  dire(traces.length === 0, 'aucune page ne cite fonts.googleapis.com ni fonts.gstatic.com' + (traces.length ? ' (encore : ' + traces.join(', ') + ')' : ''));
  const licence = path.join(RACINE, 'polices/LICENCE-OFL.txt');
  dire(fs.existsSync(licence) && /SIL Open Font License/.test(fs.readFileSync(licence, 'utf8')) && /Archivo/.test(fs.readFileSync(licence, 'utf8')) && /Bricolage/.test(fs.readFileSync(licence, 'utf8')),
    'la licence OFL des deux polices accompagne les fichiers (polices/LICENCE-OFL.txt)');

  let srv = await lancer();
  const nav = await chromium.launch();
  const ctx = await nav.newContext();
  const externes = [], refus = [];
  ctx.on('request', (r) => { if (!r.url().startsWith(BASE)) externes.push(r.url()); });
  ctx.on('response', (r) => { if (r.status() >= 400) refus.push(r.status() + ' ' + r.url().replace(BASE, '')); });

  /* 2. en ligne : chaque page charge les deux polices du site, rien d'ailleurs */
  let toutes = true, details = [];
  for (const d of DOSSIERS) {
    const page = await ctx.newPage();
    await page.goto(BASE + '/' + d + '/');
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
    const e = await etatPolices(page);
    const bon = e.archivo && e.bricolage && e.faces.Archivo === 'loaded' && e.faces['Bricolage Grotesque'] === 'loaded';
    if (!bon) { toutes = false; details.push(d + ' ' + JSON.stringify(e)); }
    await page.close();
  }
  dire(toutes, 'en ligne, les onze pages chargent Archivo et Bricolage Grotesque' + (details.length ? ' — ' + details.join(' ; ') : ''));
  dire(externes.length === 0, 'aucune requête hors du site (' + externes.length + (externes.length ? ' : ' + externes.slice(0, 3).join(', ') : '') + ')');
  dire(refus.length === 0, 'aucune requête refusée' + (refus.length ? ' : ' + refus.slice(0, 4).join(', ') : ''));

  /* 3. en-têtes des fichiers de police */
  const r = await ctx.request.get(BASE + '/polices/archivo-v1.woff2');
  const h = r.headers();
  dire(r.status() === 200 && h['content-type'] === 'font/woff2', 'archivo-v1.woff2 : 200, font/woff2 (' + r.status() + ', ' + h['content-type'] + ')');
  dire(/max-age=\d{6,}/.test(h['cache-control'] || '') && /immutable/.test(h['cache-control'] || ''), 'fichier versionné, gardé longtemps par le navigateur (' + h['cache-control'] + ')');

  /* 3 bis. le service worker a rangé les deux polices dans le cache commun */
  const p0 = await ctx.newPage(); await p0.goto(BASE + '/taquin/');
  const rangees = await p0.evaluate(() => caches.open('polices-v1').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname).sort()));
  dire(rangees.join() === '/polices/archivo-v1.woff2,/polices/bricolage-grotesque-v1.woff2', 'cache « polices-v1 » du service worker : ' + rangees.join(', '));
  await p0.close();

  /* 4. hors ligne : une page jamais ouverte rouverte depuis le cache garde ses polices */
  srv.kill('SIGKILL');
  await new Promise((res) => setTimeout(res, 300));
  const page = await ctx.newPage();
  await page.goto(BASE + '/dames/').catch(() => {});
  const e = await etatPolices(page).catch(() => ({}));
  dire(e.archivo && e.bricolage, 'serveur coupé, la page des dames rouverte depuis le cache garde ses deux polices ' + JSON.stringify(e.faces || {}));

  /* 5. hors du site (fichier ouvert tel quel) : la page s'affiche avec la police du système, sans erreur de script */
  const loc = await (await nav.newContext()).newPage();
  const erreurs = []; loc.on('pageerror', (x) => erreurs.push(x.message));
  await loc.goto('file://' + path.join(RACINE, 'taquin/index.html'));
  await loc.waitForTimeout(500);
  const fam = await loc.evaluate(() => getComputedStyle(document.body).fontFamily);
  dire(erreurs.length === 0 && /sans-serif/.test(fam), 'hors du site : aucune erreur de script, repli prévu dans la pile de polices (' + fam + ')');

  await nav.close();
  console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
  process.exit(ko ? 1 : 0);
})();
