/*
 * Accueil : arrivée par « / », puis réouverture sans réseau.
 *
 *   node jeux-qualite/tests/site/hors-ligne.js
 *
 * Lance sa propre instance du serveur (port 3897) et l'arrête en cours de
 * route : c'est une vraie coupure, pas une simulation du navigateur.
 */
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
/* les pages n'enregistrent leur service worker qu'en HTTPS ou sur « localhost » */
const PORT = 3897, BASE = 'http://localhost:' + PORT;
let rates = 0;
const dire = (ok, quoi) => { console.log((ok ? 'ok    ' : 'ECHEC ') + quoi); if (!ok) rates++; };
const liens = (page) => page.evaluate(() => [].map.call(document.querySelectorAll('#etagere a.jeu'), (a) => a.getAttribute('href')));

(async () => {
  const srv = spawn(process.execPath, [path.resolve(__dirname, '../../../jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res) => { let j = ''; srv.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(); }); });
  const nav = await chromium.launch();
  const ctx = await nav.newContext();
  const page = await ctx.newPage();
  const refus = []; page.on('response', (r) => { if (r.status() >= 400) refus.push(r.status() + ' ' + r.url().replace(BASE, '')); });

  await page.goto(BASE + '/');
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
  dire(page.url() === BASE + '/site/', 'D3 — arrivé par « / », on est sur /site/ (' + page.url().replace(BASE, '') + ')');
  dire(refus.length === 0, 'D3 — aucune requête refusée en arrivant par « / »' + (refus.length ? ' : ' + refus.join(', ') : ''));
  dire(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !!r)), 'D3 — le service worker est enregistré');
  let l = await liens(page);
  dire(l.length === 11 && l.every((h) => /^\/[a-z0-9]+\/$/.test(h)), 'en ligne : les onze cartes mènent aux jeux du site (' + l[0] + ')');

  /* le filtre reconstruit l'étagère : les liens doivent rester ceux du site */
  await page.click('.filtres button:nth-child(2)').catch(() => {});
  l = await liens(page);
  dire(l.length > 0 && l.every((h) => /^\/[a-z0-9]+\/$/.test(h)), 'après un filtre, les liens sont toujours ceux du site');

  srv.kill('SIGKILL');
  await new Promise((res) => setTimeout(res, 300));
  await page.reload().catch(() => {});
  await page.waitForTimeout(4600);              /* au-delà du délai de 4 s de la sonde */
  l = await liens(page).catch(() => []);
  dire(l.length === 11, 'D4 — serveur coupé, la page se rouvre depuis le cache (' + l.length + ' cartes)');
  dire(l.length === 11 && l.every((h) => /^\/[a-z0-9]+\/$/.test(h)), 'D4 — serveur coupé, les cartes mènent toujours aux jeux du site, pas à claude.ai (' + (l[0] || 'rien') + ')');

  /* un visiteur qui n'a jamais vu le serveur répondre garde les pages publiées */
  const neuf = await (await nav.newContext()).newPage();
  await neuf.setContent(await (async () => require('fs').readFileSync(path.resolve(__dirname, '../../../site/index.html'), 'utf8'))());
  await neuf.waitForTimeout(400);
  l = await liens(neuf);
  dire(l.length === 11 && l.every((h) => /^https:\/\/claude\.ai\/artifact\//.test(h)), 'hors du site (aucun serveur jamais vu), les cartes gardent les pages publiées');

  await nav.close();
  console.log(rates ? 'BANC EN ÉCHEC (' + rates + ')' : 'tout passe');
  process.exit(rates ? 1 : 0);
})();
