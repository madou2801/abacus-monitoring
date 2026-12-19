/* Non-regression de l'interface (lots T11, T12, T16/T28, T19, T21, T27) : copie adaptee de verif-taupes2.js
   (chemin de la page calcule, rien d'autre de change).  node jeux-qualite/tests/taupes/nr-interface.js */
const { chromium } = require('playwright');
(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const page = await nav.newPage({ viewport: { width: 1280, height: 900 } });
  const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await page.goto('file://' + require('path').resolve(__dirname, '../../../taupes/index.html'));
  await page.waitForFunction(() => window.__taupes);

  /* ---- T11 : les trois etats de la palette ---- */
  const t11 = await page.evaluate(() => {
    const T = window.__taupes; T.charger(1); T.pause(true);
    const p = document.getElementById('palette');
    p.style.left = '400px'; p.style.top = '300px';
    const b = p.children[0];
    const mesure = () => {
      const r = b.getBoundingClientRect();
      const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
      const n = document.elementFromPoint(x, y);
      let sur = n, cle = null;
      while (sur && sur !== document.body) {
        if (sur.getAttribute && sur.getAttribute('data-palette-metier')) { cle = sur.getAttribute('data-palette-metier'); break; }
        sur = sur.parentNode;
      }
      b.focus();
      return { trouveLeBouton: !!cle, prendLeFocus: document.activeElement === b,
               visibilite: getComputedStyle(b).visibility };
    };
    p.setAttribute('data-actif', 'false'); p.setAttribute('data-choix', 'false');
    const repos = mesure();
    p.setAttribute('data-actif', 'true');
    const actif = mesure();
    p.setAttribute('data-choix', 'true');
    const choix = mesure();
    p.setAttribute('data-actif', 'false'); p.setAttribute('data-choix', 'false');
    return { repos, actif, choix };
  });
  dire(!t11.repos.trouveLeBouton && !t11.repos.prendLeFocus,
    'T11 au repos : hors collision (' + t11.repos.trouveLeBouton + ') et hors clavier (' + t11.repos.prendLeFocus + ')');
  dire(t11.actif.trouveLeBouton, 'T11 pendant le glissement : le bouton reste detectable (' + t11.actif.trouveLeBouton + ')');
  dire(t11.choix.trouveLeBouton && t11.choix.prendLeFocus,
    'T11 en phase de choix : cliquable et focalisable (' + JSON.stringify(t11.choix) + ')');

  /* ---- T16 + T28 : metier refuse, grise, annonce, sans consommation ---- */
  const t16 = await page.evaluate(() => {
    const T = window.__taupes, E = T.ETATS;
    T.charger(1); T.pause(false);
    let g = 0; while (T.etat().vivantes.length === 0 && g++ < 400) T.pas(1);
    /* une taupe en chute : les metiers de creusement doivent etre refuses */
    let v = T.etat().vivantes[0];
    while (v && v.etat !== E.CHUTE && g++ < 400) { T.pas(1); v = T.etat().vivantes[0]; }
    const enChute = v && v.etat === E.CHUTE;
    const stockAvant = T.etat().stock.creuseuse;
    T.choisir('creuseuse');
    const donne = T.appliquerA(0);
    const stockApres = T.etat().stock.creuseuse;
    const annonce = document.getElementById('annonce').textContent;
    return { enChute, donne, stockAvant, stockApres, annonce };
  });
  dire(t16.enChute && t16.donne === false && t16.stockAvant === t16.stockApres && /chute/i.test(t16.annonce),
    'T16/T28 creuseuse sur taupe en chute : refusee=' + (!t16.donne) + ', stock ' + t16.stockAvant +
    '->' + t16.stockApres + ', annonce « ' + t16.annonce + ' »');

  /* ---- T12 : relachement loin du terrain ---- */
  const t12 = await page.evaluate(() => {
    const T = window.__taupes;
    T.charger(1); T.pause(false);
    let g = 0; while (T.etat().vivantes.length === 0 && g++ < 400) T.pas(1);
    T.pas(40);
    const toile = document.getElementById('toile');
    const r = toile.getBoundingClientRect();
    const v = T.etat().vivantes[0];
    /* point logique de la taupe -> coordonnees ecran */
    const ex = r.left + v.x * (r.width / 480);
    const ey = r.top + (v.y - 5) * (r.height / 200);
    return { ex: Math.round(ex), ey: Math.round(ey), haut: Math.round(r.top), taupe: v };
  });
  /* on appuie sur la taupe puis on glisse 200 px au-dessus du terrain */
  await page.evaluate(() => { window.__taupes.choisir('bloqueuse'); });
  const avantBloc = await page.evaluate(() => window.__taupes.etat().stock.bloqueuse);
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: t12.ex, y: t12.ey, id: 1 }] });
  await page.waitForTimeout(120);
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: t12.ex, y: Math.max(2, t12.haut - 200), id: 1 }] });
  await page.waitForTimeout(120);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(250);
  const apresBloc = await page.evaluate(() => ({ stock: window.__taupes.etat().stock.bloqueuse,
                                                  visee: window.__taupes.visee() }));
  dire(avantBloc === apresBloc.stock && apresBloc.visee === null,
    'T12 relache 200 px au-dessus du terrain : stock ' + avantBloc + '->' + apresBloc.stock +
    ', visee fermee=' + (apresBloc.visee === null));

  /* ---- T19 : selection au clavier de bout en bout ---- */
  const t19 = await page.evaluate(() => {
    const T = window.__taupes;
    T.charger(1); T.pause(false);
    let g = 0; while (T.etat().vivantes.length < 2 && g++ < 600) T.pas(1);
    T.pas(40);
    return { vivantes: T.etat().vivantes.length, stockBloc: T.etat().stock.bloqueuse };
  });
  await page.focus('#toile');
  /* on avance dans la file jusqu'a une taupe qui marche : une bloqueuse sur une
     taupe en chute est legitimement refusee */
  let selection = '';
  for (let k = 0; k < 10; k++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(120);
    selection = await page.evaluate(() => document.getElementById('annonce').textContent);
    if (/marche vers/.test(selection)) break;
  }
  await page.keyboard.press('Digit4');          /* 4 = bloqueuse */
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  const t19b = await page.evaluate(() => ({
    stock: window.__taupes.etat().stock,
    annonce: document.getElementById('annonce').textContent,
    bloqueuses: window.__taupes.etat().vivantes.filter((t) => t.etat === window.__taupes.ETATS.BLOQUE).length }));
  dire(/Taupe \d+ sur \d+/.test(selection), 'T19 fleche droite annonce la selection : « ' + selection.slice(0, 80) + ' »');
  dire(t19b.bloqueuses >= 1 && t19b.stock.bloqueuse === t19.stockBloc - 1,
    'T19 Entree donne le metier : bloqueuses=' + t19b.bloqueuses + ', stock ' + t19.stockBloc +
    '->' + t19b.stock.bloqueuse + ', annonce « ' + t19b.annonce.slice(0, 60) + ' »');
  /* Echap doit rendre la main */
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const apresEchap = await page.evaluate(() => document.getElementById('annonce').textContent);
  dire(/reprend/i.test(apresEchap), 'T19 Echap rend la main : « ' + apresEchap + ' »');

  /* ---- T21 : la boucle s'arrete apres le verdict ---- */
  const t21 = await page.evaluate(async () => {
    const T = window.__taupes;
    T.charger(0); T.pause(false);
    let g = 0; while (!T.etat().finie && g++ < 8000) T.pas(1);
    /* on compte les peintures du canvas apres la fin */
    const toile = document.getElementById('toile');
    const ctx = toile.getContext('2d');
    let peintures = 0;
    const vrai = ctx.drawImage.bind(ctx);
    ctx.drawImage = function () { peintures++; return vrai.apply(ctx, arguments); };
    await new Promise((r) => setTimeout(r, 600));
    ctx.drawImage = vrai;
    return { finie: T.etat().finie, peinturesApresFin: peintures };
  });
  dire(t21.finie && t21.peinturesApresFin === 0,
    'T21 apres le verdict : ' + t21.peinturesApresFin + ' peinture(s) en 600 ms (attendu 0)');

  /* ---- T27 : compteurs insensibles a une double resolution ---- */
  const t27 = await page.evaluate(() => {
    const T = window.__taupes;
    T.charger(1); T.pause(false);
    let g = 0; while (T.etat().vivantes.length === 0 && g++ < 400) T.pas(1);
    T.pas(400);
    const e = T.etat();
    return { dehors: e.dehors, sorties: e.sorties, apparues: e.apparues,
             coherent: e.dehors >= 0 && e.sorties >= 0 && e.dehors <= e.apparues };
  });
  dire(t27.coherent, 'T27 invariants des compteurs : ' + JSON.stringify(t27));

  dire(err.length === 0, 'aucune erreur de script : ' + JSON.stringify(err));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
  process.exit(ko ? 1 : 0);
})();
