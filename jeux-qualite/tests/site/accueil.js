/*
 * Accueil — onze cartes, liens, fichiers PWA servis, aucune erreur de script.
 *
 *   node jeux-qualite/tests/site/accueil.js
 *
 * Demande un serveur de jeu à l'écoute : le lanceur tout.js s'en charge ;
 * à la main, JEUX_PORT=3860 node jeux-serveur/serveur.js dans un autre terminal.
 */
const { chromium, devices } = require('playwright');
(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1180, height: 900 } });
  const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await page.goto('http://127.0.0.1:' + (process.env.JEUX_ESSAI_PORT || 3860) + '/site/');
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => ({
    liens: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')).filter((h) => h && !/^#/.test(h)),
    vitrines: document.querySelectorAll('svg.vitrine').length,
    avenir: [...document.querySelectorAll('#avenir .fente b')].map((b) => b.textContent),
    compte: document.getElementById('compte').textContent,
    debord: document.documentElement.scrollWidth > window.innerWidth + 1 }));
  console.log(JSON.stringify(r) + ' erreurs=' + JSON.stringify(err));
  for (const d of process.argv.slice(2)) {
    const s = [];
    for (const f of ['', 'manifest.webmanifest', 'sw.js', 'icon.svg']) s.push((await page.request.get('http://127.0.0.1:' + (process.env.JEUX_ESSAI_PORT || 3860) + '/' + d + '/' + f)).status());
    const p = await nav.newPage(); const e2 = []; p.on('pageerror', (e) => e2.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') e2.push(m.text()); });
    await p.goto('http://127.0.0.1:' + (process.env.JEUX_ESSAI_PORT || 3860) + '/' + d + '/'); await p.waitForTimeout(600);
    console.log(d + ' -> ' + s.join(' ') + ', titre « ' + (await p.title()) + ' », erreurs ' + JSON.stringify(e2));
    await p.close();
  }
  await page.screenshot({ path: require('path').join(require('os').tmpdir(), 'hub.png'), fullPage: true });
  const ctx = await nav.newContext({ ...devices['iPhone 13'] }); const tel = await ctx.newPage();
  await tel.goto('http://127.0.0.1:' + (process.env.JEUX_ESSAI_PORT || 3860) + '/site/'); await tel.waitForTimeout(800);
  console.log('tel debord=' + await tel.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
  await nav.close();
})();
