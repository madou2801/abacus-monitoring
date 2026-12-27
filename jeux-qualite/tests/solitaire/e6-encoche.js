/*
 * Solitaire — revue n° 5, constat E6 : la page déclare viewport-fit=cover ; son
 * contenu doit donc rester hors des zones occupées par l'encoche, les coins
 * arrondis et la barre d'accueil (env(safe-area-inset-*)).
 *
 *   node jeux-qualite/tests/solitaire/e6-encoche.js
 *
 * Les zones sûres sont SIMULÉES : Chromium reçoit des valeurs d'encart par le
 * protocole de débogage (Emulation.setSafeAreaInsetsOverride), aux dimensions
 * d'un iPhone à encoche. Ce n'est pas un iPhone : le banc vérifie que la
 * feuille de style lit bien env() et que rien ne reste sous l'encart, pas le
 * rendu de Safari. Si Chromium refuse la commande, le banc le dit et sort
 * avec le code 3 (ni réussite ni échec).
 */
const path = require('path');
const { chromium } = require('playwright');
const URL = 'file://' + path.resolve(__dirname, '../../../solitaire/index.html');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

/* encarts d'un iPhone à encoche : debout (encoche en haut, barre d'accueil en bas), couché (encoche à gauche ou à droite) */
const CAS = [
  { nom: 'debout 390 × 844', w: 390, h: 844, e: { top: 47, bottom: 34, left: 0, right: 0 } },
  { nom: 'couché 844 × 390, encoche à gauche', w: 844, h: 390, e: { top: 0, bottom: 21, left: 47, right: 47 } },
  { nom: 'couché 740 × 360, encoche à gauche', w: 740, h: 360, e: { top: 0, bottom: 21, left: 44, right: 44 } },
  { nom: 'tablette couchée 1024 × 768, barre d’accueil', w: 1024, h: 768, e: { top: 24, bottom: 20, left: 0, right: 0 } }
];

(async () => {
  const nav = await chromium.launch();
  for (const c of CAS) {
    const ctx = await nav.newContext({ viewport: { width: c.w, height: c.h }, hasTouch: true });
    const page = await ctx.newPage();
    const erreurs = []; page.on('pageerror', (e) => erreurs.push(e.message.split('\n')[0]));
    const cdp = await ctx.newCDPSession(page);
    try {
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: c.e.top, bottom: c.e.bottom, left: c.e.left, right: c.e.right } });
    } catch (err) {
      console.log('NON MESURABLE : ce Chromium ne sait pas simuler les zones sûres (' + String(err.message).split('\n')[0] + ')');
      await nav.close();
      process.exit(3);
    }
    await page.goto(URL);
    await page.waitForFunction(() => window.__solitaire);
    await page.evaluate(() => document.fonts.ready.then(() => 1));
    const m = await page.evaluate(() => {
      /* la valeur que le navigateur donne à env() : lue sur un élément témoin */
      const t = document.createElement('div');
      t.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
      document.body.appendChild(t);
      const cs = getComputedStyle(t);
      const env = { top: parseFloat(cs.paddingTop), right: parseFloat(cs.paddingRight), bottom: parseFloat(cs.paddingBottom), left: parseFloat(cs.paddingLeft) };
      t.remove();
      const visible = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 2 && b.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
      /* le contenu : tout ce qui se lit ou se touche */
      let g = Infinity, d = -Infinity, h = Infinity, b = -Infinity;
      [].forEach.call(document.querySelectorAll('.shell h1, .shell .eyebrow, .shell select, .shell button, .shell .toggle, .shell .board-wrap, .shell dl, .shell summary'), (e) => {
        if (!visible(e)) return;
        const r = e.getBoundingClientRect();
        g = Math.min(g, r.left); d = Math.max(d, r.right); h = Math.min(h, r.top); b = Math.max(b, r.bottom);
      });
      const basPlateau = document.querySelector('.board-wrap').getBoundingClientRect().bottom;
      window.scrollTo(0, document.documentElement.scrollHeight);
      const coque = document.querySelector('.shell').getBoundingClientRect();
      const bas = document.querySelector('details.rules summary').getBoundingClientRect().bottom;
      const A = (v) => Math.round(v * 10) / 10;
      return { env, g: A(g), d: A(d), h: A(h), iw: window.innerWidth, ih: window.innerHeight,
               basPlateau: A(basPlateau), pied: A(coque.bottom - bas), sw: document.documentElement.scrollWidth };
    });
    const simule = m.env.top === c.e.top && m.env.bottom === c.e.bottom && m.env.left === c.e.left && m.env.right === c.e.right;
    dire(simule, c.nom + ' : les encarts simulés sont bien lus par env() (' + JSON.stringify(m.env) + ')');
    dire(m.g >= c.e.left - 0.5, c.nom + ' : rien à gauche sous l’encart (premier contenu à ' + m.g + ' px, encart ' + c.e.left + ')');
    dire(m.d <= m.iw - c.e.right + 0.5, c.nom + ' : rien à droite sous l’encart (dernier contenu à ' + m.d + ' px sur ' + m.iw + ', encart ' + c.e.right + ')');
    dire(m.h >= c.e.top - 0.5, c.nom + ' : rien en haut sous l’encart (premier contenu à ' + m.h + ' px, encart ' + c.e.top + ')');
    dire(m.pied >= c.e.bottom - 0.5, c.nom + ' : en bas de page, la dernière ligne reste au-dessus de la barre d’accueil (marge ' + m.pied + ' px, encart ' + c.e.bottom + ')');
    /* téléphone couché : le plateau entier reste au-dessus de la barre d'accueil */
    if (c.h <= 500) dire(m.basPlateau <= m.ih - c.e.bottom + 0.5, c.nom + ' : le bas du plateau reste au-dessus de la barre d’accueil (' + m.basPlateau + ' px, limite ' + (m.ih - c.e.bottom) + ')');
    dire(m.sw === m.iw, c.nom + ' : pas de défilement horizontal (' + m.sw + '/' + m.iw + ')');
    dire(erreurs.length === 0, c.nom + ' : aucune erreur de page (' + erreurs.join(' | ') + ')');
    await ctx.close();
  }
  await nav.close();
  console.log(ko ? '\n' + ko + ' échec(s)' : '\ntout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
