/*
 * PWA — les onze pages s'installent, gardent chacune leur cache, et s'ouvrent
 * sans réseau.
 *
 *   node jeux-qualite/tests/pwa/hors-ligne.js
 *
 * Lance sa propre instance du serveur (port 3893). Les pages n'enregistrent
 * leur service worker qu'en HTTPS ou sur « localhost » : le banc passe donc
 * par http://localhost.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const RACINE = path.resolve(__dirname, '../../..');
const PORT = 3893, BASE = 'http://localhost:' + PORT;
const DOSSIERS = ['site', 'solitaire', 'puissance4', 'morpion', 'taupes', 'bataille', 'taquin', 'memory', 'awale', 'mots', 'dames', 'echecs'];
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

(async () => {
  const srv = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let journal = ''; srv.stdout.on('data', d => { journal += d; });
  await new Promise((res) => { const t = setInterval(() => { if (/l'écoute/.test(journal)) { clearInterval(t); res(); } }, 30); });

  /* manifestes : lisibles, cohérents avec les fichiers présents */
  let manifestes = 0; const defauts = [];
  for (const d of DOSSIERS) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(RACINE, d, 'manifest.webmanifest'), 'utf8'));
      const icones = (m.icons || []).every(i => fs.existsSync(path.join(RACINE, d, i.src)));
      if (m.name && m.start_url && m.display === 'standalone' && m.lang === 'fr' && icones && m.theme_color && m.background_color) manifestes++; else defauts.push(d);
    } catch (e) { defauts.push(d + ' (illisible)'); }
  }
  dire(manifestes === DOSSIERS.length, 'manifestes : ' + manifestes + '/' + DOSSIERS.length + ' complets, icônes présentes' + (defauts.length ? ' — ' + defauts.join(', ') : ''));

  const nav = await chromium.launch();
  const ctx = await nav.newContext();
  const page = await ctx.newPage();
  const titres = {};
  for (const d of DOSSIERS) {
    await page.goto(BASE + '/' + d + '/');
    titres[d] = await page.title();
    await page.evaluate(() => navigator.serviceWorker.ready);
    /* le cache se remplit à l'installation ; on attend que la page y soit */
    await page.waitForFunction(async () => { for (const k of await caches.keys()) { if (await (await caches.open(k)).match(location.href)) return true; } return false; }, null, { timeout: 8000 }).catch(() => {});
  }
  const cles = await page.evaluate(() => caches.keys());
  const manquants = DOSSIERS.filter(d => !cles.some(k => k.indexOf(d + '-') === 0));
  dire(manquants.length === 0, 'après la visite des onze pages, chacune a encore son cache (' + cles.length + ' caches)' + (manquants.length ? ' — effacés par un autre service worker : ' + manquants.join(', ') : ''));

  await ctx.setOffline(true);
  const mortes = [];
  for (const d of DOSSIERS) {
    try { await page.goto(BASE + '/' + d + '/', { timeout: 6000 }); if ((await page.title()) !== titres[d] || !titres[d]) mortes.push(d); }
    catch (e) { mortes.push(d); }
  }
  dire(mortes.length === 0, 'sans réseau, les onze pages s’ouvrent depuis leur cache' + (mortes.length ? ' — ne s’ouvrent pas : ' + mortes.join(', ') : ''));

  /* hors ligne, un jeu se joue : la page de l'awalé accepte un coup */
  await page.goto(BASE + '/awale/').catch(() => {});
  const joue = await page.evaluate(() => { try { const a = window.__awale; const c = a.coupsLegaux(a.etat().etat)[0]; a.jouer(c); return a.etat().coups === 1; } catch (e) { return false; } }).catch(() => false);
  dire(joue, 'sans réseau, une partie se joue (awalé)');
  await ctx.setOffline(false);

  /* une page modifiée sur le serveur arrive au joueur dès qu'il est en ligne : réseau d'abord */
  const rep = await page.goto(BASE + '/memory/');
  dire(rep && rep.status() === 200, 'de retour en ligne, la page se recharge normalement (statut ' + (rep && rep.status()) + ')');

  await nav.close();
  srv.kill('SIGTERM');
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
