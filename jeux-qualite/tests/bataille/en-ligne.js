/*
 * Bataille navale — deux navigateurs dans un même salon, de bout en bout.
 *
 *   node jeux-qualite/tests/bataille/en-ligne.js
 *
 * Demande un serveur de jeu à l'écoute : le lanceur tout.js s'en charge ;
 * à la main, JEUX_PORT=3860 node jeux-serveur/serveur.js dans un autre terminal.
 */
/* Bataille navale dans le navigateur : a distance de bout en bout, a deux sur
   le meme ecran, et mise en page mobile. */
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:' + (process.env.JEUX_ESSAI_PORT || 3860) + '/bataille/';
(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const err = [];
  const ouvrir = async (opts) => {
    const ctx = await nav.newContext(opts || {});
    const page = await ctx.newPage();
    page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
    await page.goto(B);
    await page.waitForFunction(() => window.__bataille);
    return page;
  };

  /* ================= 1. a distance ================= */
  const A = await ouvrir();
  await A.selectOption('#selMode', 'ligne');
  await A.waitForTimeout(700);
  await A.getByRole('button', { name: 'Créer un salon' }).click();
  await A.waitForTimeout(800);
  const code = await A.evaluate(() => {
    try { return (JSON.parse(localStorage.getItem('bataille.salon')) || {}).code || null; } catch (e) { return null; }
  });
  dire(!!code, '1a salon créé : ' + code);

  const Bp = await ouvrir();
  await Bp.selectOption('#selMode', 'ligne');
  await Bp.waitForTimeout(700);
  await Bp.fill('#champCode', code);
  await Bp.getByRole('button', { name: 'Rejoindre' }).click();
  await Bp.waitForTimeout(1000);

  /* les deux placent au hasard puis valident */
  for (const p of [A, Bp]) {
    await p.click('#btnHasard');
    await p.waitForTimeout(150);
    await p.click('#btnPret');
    await p.waitForTimeout(500);
  }
  await A.waitForTimeout(600);
  const etA = await A.evaluate(() => window.__bataille.etat());
  const etB = await Bp.evaluate(() => window.__bataille.etat());
  dire(etA.phase === 'bataille' && etB.phase === 'bataille',
    '1b les deux joueurs sont en bataille : ' + etA.phase + ' / ' + etB.phase);

  /* LE CLIENT NE DETIENT JAMAIS LA FLOTTE ADVERSE */
  dire(etA.flottes[2].length === 0 && etB.flottes[1].length === 0 &&
       etA.flottes[1].length === 5 && etB.flottes[2].length === 5,
    '1c chaque navigateur ne détient que sa propre flotte : A voit ' + etA.flottes[1].length +
    '+' + etA.flottes[2].length + ' navires, B voit ' + etB.flottes[1].length + '+' + etB.flottes[2].length);

  /* le joueur au trait tire en A1 ; l'autre doit voir le tir sur sa mer */
  const tireur = etA.trait === 1 ? A : Bp, cible = etA.trait === 1 ? Bp : A;
  await tireur.click('#grilleCible [data-case="0"]');
  await tireur.waitForTimeout(900);
  const vuTireur = await tireur.evaluate(() => { const e = window.__bataille.etat(); return { mien: e.tirs[e.trait === 1 ? 2 : 1][0], trait: e.trait }; });
  const vuCible = await cible.evaluate(() => {
    const e = window.__bataille.etat();
    /* Une touche se dessine en deux traits (.marque-touche) autour d'un halo :
       on compte le halo, sinon un coup au but en A1 valait « 2 marques ». */
    return { marques: document.querySelectorAll('#grilleMoi .marque-rate, #grilleMoi .halo').length, trait: e.trait };
  });
  dire(vuCible.marques === 1, '1d le tir arrive sur la mer de l’adversaire : ' + vuCible.marques + ' marque');
  dire(vuTireur.trait === vuCible.trait, '1e les deux voient le même joueur au trait : ' + vuTireur.trait);

  /* la mer est verrouillee pendant un salon */
  dire(await A.evaluate(() => document.getElementById('selMer').disabled), '1f la mer est verrouillée pendant le salon');
  await A.context().close(); await Bp.context().close();

  /* ================= 2. a deux sur le meme ecran ================= */
  const D = await ouvrir();
  await D.evaluate(() => window.__bataille.regler('8', 'duo', 'moyen'));
  await D.click('#btnHasard'); await D.click('#btnPret');
  await D.waitForTimeout(250);
  const t1 = await D.evaluate(() => ({ panneau: !document.getElementById('panneau').hidden,
    plateauxCaches: document.getElementById('plateaux').hidden,
    titre: document.getElementById('panTitre').textContent }));
  dire(t1.panneau && t1.plateauxCaches && /joueur 2/i.test(t1.titre),
    '2a après le placement du joueur 1, la mer est cachée : « ' + t1.titre + ' »');
  await D.click('#panBtn'); await D.waitForTimeout(200);
  /* le joueur 2 ne doit voir aucun navire du joueur 1 */
  const naviresVus = await D.evaluate(() => document.querySelectorAll('#grilleMoi .nav').length);
  dire(naviresVus === 0, '2b le joueur 2 place sur une mer vierge : ' + naviresVus + ' coque visible');
  await D.click('#btnHasard'); await D.click('#btnPret'); await D.waitForTimeout(250);
  await D.click('#panBtn'); await D.waitForTimeout(250);
  const t2 = await D.evaluate(() => window.__bataille.etat());
  dire(t2.phase === 'bataille', '2c la bataille s’ouvre : phase ' + t2.phase + ', trait ' + t2.trait);
  await D.click('#grilleCible [data-case="0"]'); await D.waitForTimeout(700);
  const t3 = await D.evaluate(() => ({ panneau: !document.getElementById('panneau').hidden,
    plateauxCaches: document.getElementById('plateaux').hidden,
    titre: document.getElementById('panTitre').textContent, trait: window.__bataille.etat().trait }));
  dire(t3.panneau && t3.plateauxCaches, '2d après un tir, la mer est cachée avant de passer la main : « ' + t3.titre + ' »');
  await D.context().close();

  /* ================= 3. mise en page mobile ================= */
  for (const [l, h] of [[390, 844], [320, 568]]) {
    const M = await ouvrir({ viewport: { width: l, height: h }, hasTouch: true, isMobile: true });
    const r = await M.evaluate(() => {
      const petits = [...document.querySelectorAll('button, select')].filter((e) => e.offsetParent)
        .map((e) => Math.round(e.getBoundingClientRect().height)).filter((x) => x < 44);
      const c = document.querySelector('#grilleMoi [data-case="0"]').getBoundingClientRect();
      return { debord: document.documentElement.scrollWidth > window.innerWidth + 1,
               petits, caseL: Math.round(c.width * 10) / 10 };
    });
    dire(!r.debord && r.petits.length === 0,
      '3 ' + l + ' × ' + h + ' : sans débordement, aucune commande sous 44 px, case de ' + r.caseL + ' px' +
      (r.petits.length ? ' — trop petites : ' + r.petits.join(',') : ''));
    await M.context().close();
  }

  dire(err.length === 0, '4 aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
  process.exit(ko ? 1 : 0);
})();
