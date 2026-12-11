/* Non-regression tactile et verdict (T13, T24, T24 a deux boutons) : copie adaptee de t13t24.js et t24bis.js
   (chemin de la page calcule, code de sortie ajoute).  node jeux-qualite/tests/taupes/nr-tactile-verdict.js */
const { chromium } = require('playwright');
(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };

  /* ---- T13 : le relachement decide, pas le dernier mouvement ---- */
  {
    const page = await nav.newPage({ viewport: { width: 1280, height: 900 } });
    const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
    await page.goto('file://' + require('path').resolve(__dirname, '../../../taupes/index.html'));
    await page.waitForFunction(() => window.__taupes);
    const pose = await page.evaluate(() => {
      const T = window.__taupes;
      T.charger(1); T.pause(false);
      let g = 0; while (T.etat().vivantes.length === 0 && g++ < 400) T.pas(1);
      T.pas(40);
      const v = T.etat().vivantes[0];
      const r = document.getElementById('toile').getBoundingClientRect();
      return { ex: Math.round(r.left + v.x * (r.width / 480)),
               ey: Math.round(r.top + (v.y - 5) * (r.height / 200)),
               bas: Math.round(r.bottom), stock: T.etat().stock };
    });
    const cdp = await page.context().newCDPSession(page);
    /* appui sur la taupe */
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pose.ex, y: pose.ey, id: 1 }] });
    await page.waitForTimeout(150);
    /* on glisse sur un bouton de metier de la palette */
    const bouton = await page.evaluate(() => {
      const b = document.getElementById('palette').children[0];
      const r = b.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2),
               cle: b.getAttribute('data-palette-metier') };
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bouton.x, y: bouton.y, id: 1 }] });
    await page.waitForTimeout(150);
    const survole = await page.evaluate(() => {
      const b = document.querySelector('[data-vise="true"]');
      return b ? b.getAttribute('data-palette-metier') : null;
    });
    /* puis on leve le doigt AILLEURS, sans mouvement intermediaire */
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [],
      modifiers: 0 });
    await page.waitForTimeout(300);
    const apres = await page.evaluate(() => ({ stock: window.__taupes.etat().stock,
                                                visee: window.__taupes.visee() }));
    /* touchEnd sans point : le navigateur reutilise la derniere position, donc
       le metier survole DOIT etre applique — c'est le comportement attendu */
    dire(survole === bouton.cle,
      'T13 le metier sous le doigt est bien surligne pendant le glissement : ' + survole);
    dire(apres.stock[bouton.cle] === pose.stock[bouton.cle] - 1,
      'T13 relache sur le bouton : ' + bouton.cle + ' ' + pose.stock[bouton.cle] + '->' + apres.stock[bouton.cle]);
    dire(err.length === 0, 'T13 aucune erreur : ' + JSON.stringify(err));
    await page.close();
  }

  /* ---- T24 : le verdict tient-il sur petit ecran ? ---- */
  for (const largeur of [280, 320, 360, 390]) {
    const page = await nav.newPage({ viewport: { width: largeur, height: 640 } });
    await page.goto('file://' + require('path').resolve(__dirname, '../../../taupes/index.html'));
    await page.waitForFunction(() => window.__taupes);
    const r = await page.evaluate(() => {
      const T = window.__taupes;
      T.charger(0); T.pause(false);
      let g = 0; while (!T.etat().finie && g++ < 8000) T.pas(1);
      const v = document.getElementById('verdict');
      const carte = v.querySelector('.verdict-carte');
      const scene = document.getElementById('scene');
      const rc = carte.getBoundingClientRect(), rs = scene.getBoundingClientRect();
      const boutons = [...v.querySelectorAll('button')].filter((b) => !b.hidden).map((b) => {
        const rb = b.getBoundingClientRect();
        return { texte: b.textContent.trim(), dedans: rb.top >= rs.top - 1 && rb.bottom <= rs.bottom + 1,
                 h: Math.round(rb.height) };
      });
      return { finie: T.etat().finie, carteH: Math.round(rc.height), sceneH: Math.round(rs.height),
               carteDedans: rc.top >= rs.top - 1 && rc.bottom <= rs.bottom + 1, boutons };
    });
    const bon = r.carteDedans && r.boutons.every((b) => b.dedans);
    dire(bon, 'T24 ' + largeur + ' px : carte ' + r.carteH + ' px dans scene ' + r.sceneH +
      ' px, entiere=' + r.carteDedans + ', boutons=' + JSON.stringify(r.boutons.map((b) => b.texte + ':' + b.dedans)));
    await page.close();
  }

  /* ---- T24 bis : le cas le plus haut du verdict, a deux boutons (niveau reussi) ---- */
  for (const largeur of [280, 320, 360]) {
    const page = await nav.newPage({ viewport: { width: largeur, height: 640 } });
    await page.goto('file://' + require('path').resolve(__dirname, '../../../taupes/index.html'));
    await page.waitForFunction(() => window.__taupes);
    const r = await page.evaluate(() => {
      const T = window.__taupes;
      T.charger(0); T.pause(false);
      let g = 0; while (!T.etat().finie && g++ < 8000) T.pas(1);
      document.getElementById('verdictTitre').textContent = 'Niveau réussi';
      document.getElementById('verdictTexte').textContent = '10 taupes sauvées sur 14. Il en fallait 10.';
      const b1 = document.getElementById('verdictBtn'), b2 = document.getElementById('verdictBtn2');
      b1.textContent = 'Niveau suivant';
      b2.hidden = false; b2.textContent = 'Rejouer celui-ci';
      const rs = document.getElementById('scene').getBoundingClientRect();
      return [b1, b2].map((b) => { const rb = b.getBoundingClientRect(); return { t: b.textContent, dedans: rb.top >= rs.top - 1 && rb.bottom <= rs.bottom + 1 }; });
    });
    dire(r.every((b) => b.dedans), 'T24 deux boutons a ' + largeur + ' px : ' + JSON.stringify(r.map((b) => b.t + ':' + b.dedans)));
    await page.close();
  }

  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
  process.exit(ko ? 1 : 0);
})();
