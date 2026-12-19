/*
 * Solitaire — non-régression des constats J01 à J16 de la revue n° 3.
 *
 *   node jeux-qualite/tests/solitaire/lot-j.js [chemin/vers/index.html]
 *
 * Chaque ligne dit « ok » quand le défaut est ABSENT. Lancé sur la version
 * d'avant correction (commit fc945a8 + crochet d'essai), il reproduit les
 * défauts ; sur la version courante, tout doit passer.
 */
const path = require('path');
const { chromium, devices } = require('playwright');
const FICHIER = path.resolve(process.argv[2] || path.join(__dirname, '../../../solitaire/index.html'));
const URL = 'file://' + FICHIER;
const STORE = 'solitaire-octogone.v3';
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const pause = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const nav = await chromium.launch();
  const neuve = async (opts) => {
    const ctx = await nav.newContext(opts || { viewport: { width: 1100, height: 900 } });
    const page = await ctx.newPage();
    page.erreurs = []; page.on('pageerror', e => page.erreurs.push(e.message.split('\n')[0]));
    await page.goto(URL);
    return page;
  };
  const E = (p) => p.evaluate(() => window.__solitaire.etat());
  const indice = (p, r, c) => p.evaluate(({ r, c }) => window.__solitaire.plateau().cells.findIndex(x => x.r === r && x.c === c), { r, c });
  const jouerUn = (p) => p.evaluate(() => { const m = window.__solitaire.coupsPossibles()[0]; return m ? window.__solitaire.coup(m[0], m[2]) : false; });
  const verdict = (p) => p.evaluate(() => ({ montre: document.getElementById('verdict').getAttribute('data-show'), titre: document.getElementById('verdictTitle').textContent }));
  const lancerDefi = async (p) => { await p.selectOption('#modeSel', 'defi'); await p.click('#panBtn'); };
  const passer = (p) => p.evaluate(() => document.getElementById('passerBtn').click());

  /* ---------- J01 : bloqué, puis diagonales ---------- */
  let p = await neuve();
  await p.selectOption('#variantSel', 'croix');
  let a = await indice(p, 4, 4), b = await indice(p, 3, 3);
  await p.evaluate(({ a, b }) => { const pl = window.__solitaire.plateau(); const pos = pl.state.map(() => 0); pos[a] = 1; pos[b] = 1; window.__solitaire.poser(pos, true); }, { a, b });
  let e = await E(p);
  const bloqueAvant = e.finished && (await verdict(p)).montre === 'true';
  await p.click('label.toggle');
  e = await E(p);
  let coups = await p.evaluate(() => window.__solitaire.coupsPossibles().length);
  const joue = await jouerUn(p);
  dire(bloqueAvant && !(e.finished && coups > 0) && joue,
    'J01 position bloquée puis diagonales activées : le plateau ne reste pas figé avec des coups offerts (finished=' + e.finished + ', coups offerts=' + coups + ', un coup part=' + joue + ')');

  /* ---------- J13 : record rangé dans la mauvaise catégorie ---------- */
  p = await neuve();
  await p.selectOption('#variantSel', 'croix');
  await p.click('label.toggle');                         /* diagonales : oui */
  await p.evaluate(() => { const pl = window.__solitaire.plateau(); const pos = pl.state.map(() => 0); pos[0] = 1; pos[5] = 1; pos[20] = 1; window.__solitaire.poser(pos, true); });
  const r1 = (await E(p)).records;
  await p.click('label.toggle');                         /* diagonales : non */
  const r2 = (await E(p)).records;
  dire(r1['croix|diag|libre'] === 3 && r2['croix|ortho|libre'] === undefined,
    'J13 trois pions obtenus avec les diagonales ne deviennent pas un record « sans diagonales » (' + JSON.stringify(r2) + ')');
  await p.selectOption('#paceSel', 'pro');
  const r3 = (await E(p)).records;
  dire(r3['croix|ortho|pro'] === undefined, 'J13 ni un record d’un autre rythme (' + JSON.stringify(r3) + ')');

  /* ---------- J02, J03, J05, J04 : phases du défi ---------- */
  p = await neuve();
  await lancerDefi(p);
  await passer(p);                                       /* avant « Commencer » */
  e = await E(p);
  dire(e.defi.tour === 0 && e.defi.joueurs[0].pions === null, 'J03 « Passer la main » avant « Commencer » ne valide aucun tour (tour=' + e.defi.tour + ')');
  await p.click('#panBtn');                              /* Commencer */
  const figes = await p.evaluate(() => [document.getElementById('variantSel').disabled, document.getElementById('paceSel').disabled, document.getElementById('diagToggle').disabled]);
  dire(figes.every(Boolean), 'J02 pendant un tour de défi, plateau, rythme et diagonales sont figés (' + figes + ')');
  await jouerUn(p);
  await passer(p);
  await p.keyboard.press('Control+z');
  e = await E(p);
  dire(e.coups === 1 && e.defi.tour === 1 && e.defi.joueurs[0].pions !== null, 'J05 après validation du tour, Ctrl+Z ne défait plus le plateau (coups=' + e.coups + ')');
  await p.selectOption('#modeSel', 'libre');             /* dans les 1,1 s */
  await pause(1500);
  e = await E(p);
  const panneau = await p.evaluate(() => document.getElementById('panneau').hidden);
  dire(panneau && !e.defi.actif && e.mode === 'libre', 'J04 quitter le défi pendant la transition : aucun panneau ne revient (panneau caché=' + panneau + ', défi actif=' + e.defi.actif + ')');

  /* défi complet : deux joueurs, classement */
  p = await neuve();
  await lancerDefi(p);
  await p.click('#panBtn'); await jouerUn(p); await jouerUn(p); await passer(p);
  await p.waitForSelector('#panneau:not([hidden])', { timeout: 4000 });
  const t2 = await p.textContent('#panTitre');
  await p.click('#panBtn'); await jouerUn(p); await passer(p);
  await pause(1400);
  const fin = await p.evaluate(() => ({ titre: document.getElementById('panTitre').textContent, rangs: [...document.querySelectorAll('.rang .nom')].map(n => n.textContent) }));
  e = await E(p);
  dire(/Joueur 2/.test(t2) && /Joueur 1 remporte/.test(fin.titre) && fin.rangs.join() === 'Joueur 1,Joueur 2' && !e.defi.actif,
    'défi entier : le moins de pions gagne (« ' + fin.titre + ' »)');

  /* ---------- J06 : le verdict du chronomètre tient ---------- */
  p = await neuve();
  await p.selectOption('#paceSel', 'pro');
  await jouerUn(p);
  await pause(3500);
  const v1 = await verdict(p);
  await p.click('#hintBtn');
  const v2 = await verdict(p); e = await E(p);
  dire(v1.titre === 'Temps écoulé' && v2.montre === 'true' && e.finished, 'J06 « Temps écoulé » reste affiché après « Indices » (affiché=' + v2.montre + ')');
  await p.click('#undoBtn').catch(() => {});
  dire((await E(p)).finished, 'J06 une manche perdue au temps ne se rattrape pas par « Annuler »');

  /* ---------- J07 : annuler ne suspend plus le compte à rebours en mode chronométré ---------- */
  p = await neuve();
  await p.selectOption('#modeSel', 'chrono'); await p.selectOption('#paceSel', 'pro');
  await jouerUn(p); await jouerUn(p); await p.click('#undoBtn');
  await pause(3600);
  e = await E(p);
  dire(e.finished, 'J07 contre-la-montre : après « Annuler », le compte à rebours repart (manche finie au bout de 3,6 s : ' + e.finished + ')');
  p = await neuve();
  await p.selectOption('#paceSel', 'pro');
  await jouerUn(p); await jouerUn(p); await p.click('#undoBtn');
  await pause(3600);
  dire(!(await E(p)).finished, 'J07 partie libre : « Annuler » laisse souffler, le compte attend le prochain saut');

  /* ---------- J08 : rechargement ---------- */
  p = await neuve();
  await p.selectOption('#modeSel', 'chrono'); await p.selectOption('#paceSel', 'pro');
  await jouerUn(p);
  await pause(1000);
  await p.reload();
  e = await E(p);
  dire(e.coups === 1 && e.ticking && e.reste !== null && e.reste < 2400, 'J08 après rechargement, le compte à rebours reprend où il en était (en marche=' + e.ticking + ', reste=' + (e.reste === null ? '—' : Math.round(e.reste) + ' ms') + ')');
  await pause(2600);
  e = await E(p);
  const fini1 = e.finished;
  await p.reload();
  e = await E(p); const v3 = await verdict(p);
  dire(fini1 && e.finished && v3.titre === 'Temps écoulé' && v3.montre === 'true' && !(await jouerUn(p)), 'J08 une manche perdue au temps le reste après rechargement (fini=' + e.finished + ', verdict « ' + v3.titre + ' »)');
  /* partie libre : la position et l'annulation reviennent */
  p = await neuve();
  await jouerUn(p); await jouerUn(p); await jouerUn(p);
  const avant = (await E(p)).cells.join('');
  await p.reload();
  e = await E(p);
  await p.click('#undoBtn'); await p.click('#undoBtn'); await p.click('#undoBtn');
  const e2 = await E(p);
  dire(e.coups === 3 && e.cells.join('') === avant && e2.coups === 0 && p.erreurs.length === 0, 'rechargement d’une partie libre : position retrouvée, trois annulations possibles');

  /* ---------- J09, J10 : glisser ---------- */
  const geste = (pg, type, idx, id, primaire, decal) => pg.evaluate(({ type, idx, id, primaire, decal }) => {
    const n = document.querySelector('.hit[data-idx="' + idx + '"]'), r = n.getBoundingClientRect();
    const ev = new PointerEvent(type, { pointerId: id, isPrimary: primaire, bubbles: true, cancelable: true, pointerType: 'touch', button: 0,
      clientX: r.left + r.width / 2 + (decal || 0), clientY: r.top + r.height / 2 });
    (type === 'pointerdown' ? n : document.getElementById('hitLayer')).dispatchEvent(ev);
  }, { type, idx, id, primaire, decal });
  const propre = (pg, from) => pg.evaluate((from) => {
    const pl = window.__solitaire.plateau(), e = window.__solitaire.etat();
    const pions = [...document.querySelectorAll('#pegLayer > *')].filter(n => !n.classList.contains('gone'));
    const attendues = {}; e.cells.forEach((v, i) => { if (v) attendues['translate(' + pl.cells[i].x + 'px, ' + pl.cells[i].y + 'px)'] = true; });
    const places = pions.every(n => attendues[n.style.transform.replace(/,\s*/, ', ')]);
    return { traine: document.querySelectorAll('.dragging').length, places, nombre: pions.length, attendu: e.cells.filter(Boolean).length, glisse: e.glisse };
  }, from);

  p = await neuve();
  let m = await p.evaluate(() => window.__solitaire.coupsPossibles()[0]);
  let autre = await p.evaluate((m) => window.__solitaire.plateau().cells.findIndex((c, i) => i !== m[0] && i !== m[1] && i !== m[2]), m);
  await geste(p, 'pointerdown', m[0], 1, true); await geste(p, 'pointermove', m[2], 1, true, 6);
  await geste(p, 'pointerdown', autre, 2, false);
  await geste(p, 'pointerup', m[2], 1, true);
  let etatGlisse = await propre(p); e = await E(p);
  dire(etatGlisse.traine === 0 && etatGlisse.places && !etatGlisse.glisse && etatGlisse.nombre === etatGlisse.attendu,
    'J09 un second doigt pendant un glisser ne laisse aucun pion en l’air (' + JSON.stringify(etatGlisse) + ', coups=' + e.coups + ')');

  p = await neuve();
  await p.selectOption('#paceSel', 'pro');
  await jouerUn(p);
  m = await p.evaluate(() => window.__solitaire.coupsPossibles()[0]);
  await geste(p, 'pointerdown', m[0], 1, true); await geste(p, 'pointermove', m[2], 1, true, 6);
  await pause(3500);
  await geste(p, 'pointerup', m[2], 1, true);
  etatGlisse = await propre(p); e = await E(p);
  dire(e.finished && e.coups === 1 && etatGlisse.traine === 0 && etatGlisse.places && !etatGlisse.glisse,
    'J10 le temps expire pendant un glisser : le pion revient à sa place (' + JSON.stringify(etatGlisse) + ')');
  p = await neuve();
  m = await p.evaluate(() => window.__solitaire.coupsPossibles()[0]);
  await geste(p, 'pointerdown', m[0], 1, true); await geste(p, 'pointermove', m[2], 1, true, 6);
  await p.click('#restartBtn');
  await geste(p, 'pointerup', m[2], 1, true);
  etatGlisse = await propre(p); e = await E(p);
  dire(e.coups === 0 && etatGlisse.traine === 0 && etatGlisse.places && !etatGlisse.glisse && p.erreurs.length === 0,
    'J10 « Recommencer » pendant un glisser : rien ne traîne, aucun coup fantôme (' + JSON.stringify(etatGlisse) + ', erreurs ' + p.erreurs.length + ')');

  /* ---------- J11 : sauvegardes corrompues ---------- */
  const base = await (await neuve()).evaluate(() => { const pl = window.__solitaire.plateau(); return { n: pl.cells.length, state: pl.state, coup: pl.moves.find(m => pl.state[m[0]] === 1 && pl.state[m[1]] === 1 && pl.state[m[2]] === 0) }; });
  const apres = base.state.slice(); apres[base.coup[0]] = 0; apres[base.coup[1]] = 0; apres[base.coup[2]] = 1;
  const S = (o) => JSON.stringify(Object.assign({ variant: 'octogone', pace: 'libre', palette: 'hetre', mode: 'libre', diagonals: false, cells: base.state, history: [], elapsed: 0, records: {}, temps: {} }, o));
  const hostiles = [
    ['{', 'JSON tronqué'], ['null', 'null'], ['[]', 'tableau'], ['"x"', 'chaîne'],
    [S({ history: { a: 1 } }), 'historique objet'],
    [S({ history: [[99, 98, 97]] }), 'coup hors plateau'],
    [S({ history: [5, 'x', null] }), 'coups qui ne sont pas des triplets'],
    [S({ history: [base.coup], cells: base.state }), 'position qui ne découle pas de l’historique'],
    [S({ cells: base.state.map(() => 1), history: [] }), 'plateau plein'],
    [S({ cells: [1, 0, 1] }), 'plateau trop court'],
    [S({ cells: 'abc' }), 'plateau chaîne'],
    [S({ variant: '__proto__' }), 'plateau « __proto__ »'], [S({ variant: 'constructor' }), 'plateau « constructor »'],
    [S({ pace: 'toString', palette: 'valueOf', mode: 'hasOwnProperty' }), 'réglages hérités du prototype'],
    [S({ records: [1, 2], temps: 'x' }), 'records tableau'],
    [S({ records: { 'octogone|ortho|libre': -3, 'octogone|ortho|pro': 'abc', 'croix|ortho|libre': 1e99, 'nimporte': 4 }, temps: { 'octogone|ortho|libre': null } }), 'records absurdes'],
    [S({ custom: { board: 5, peg: '<b>', accent: null }, palette: 'perso' }), 'couleurs invalides'],
    [S({ elapsed: -5 }), 'temps négatif'], [S({ elapsed: 1e99 }), 'temps infini'], [S({ elapsed: 'abc', ecoule: {} }), 'temps chaîne'],
    [S({ pace: 'pro', mode: 'chrono', finRaison: 'temps', history: [] }), '« temps écoulé » sans coup joué'],
    [S({ pace: 'pro', mode: 'chrono', resteMs: -1e9, history: [base.coup], cells: apres }), 'reste de temps négatif']
  ];
  let tenus = 0; const ratees = [];
  for (const [h, nom] of hostiles) {
    const ctx = await nav.newContext({ viewport: { width: 1100, height: 900 } });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', x => errs.push(x.message.split('\n')[0]));
    await pg.addInitScript(({ k, h }) => { try { if (!sessionStorage.getItem('pose')) { localStorage.setItem(k, h); sessionStorage.setItem('pose', '1'); } } catch (e) {} }, { k: STORE, h });
    await pg.goto(URL);
    let bon = false, detail = '';
    try {
      if (!(await pg.evaluate(() => !!window.__solitaire))) throw new Error('page morte');
      await pg.click('#undoBtn', { timeout: 300 }).catch(() => {});
      await pg.click('#restartBtn');
      const s = await pg.evaluate(() => { const e = window.__solitaire.etat(); const m = window.__solitaire.coupsPossibles()[0]; const j = m ? window.__solitaire.coup(m[0], m[2]) : false;
        const rec = Object.keys(e.records).every(k => typeof e.records[k] === 'number' && isFinite(e.records[k]) && e.records[k] >= 0) && Object.keys(e.temps).every(k => typeof e.temps[k] === 'number' && isFinite(e.temps[k]));
        return { j, rec, el: e.elapsed, pions: document.querySelectorAll('#pegLayer > *').length }; });
      await pg.click('#undoBtn');
      bon = !errs.length && s.j && s.rec && typeof s.el === 'number' && isFinite(s.el) && s.el >= 0 && s.el < 1e7;
      detail = JSON.stringify(s) + ' ' + errs.join(' | ');
    } catch (x) { detail = x.message.split('\n')[0] + ' ' + errs.join(' | '); }
    if (bon) tenus++; else ratees.push(nom + ' → ' + detail);
    await ctx.close();
  }
  dire(tenus === hostiles.length, 'J11 ' + tenus + '/' + hostiles.length + ' sauvegardes corrompues : la page démarre, se joue et s’annule' + (ratees.length ? ' — ' + ratees.join(' ; ') : ''));
  /* témoin : une sauvegarde saine est bien reprise */
  { const ctx = await nav.newContext(); const pg = await ctx.newPage();
    await pg.addInitScript(({ k, h }) => { try { localStorage.setItem(k, h); } catch (e) {} }, { k: STORE, h: S({ history: [base.coup], cells: apres, elapsed: 42 }) });
    await pg.goto(URL); const s = await pg.evaluate(() => window.__solitaire.etat());
    dire(s.coups === 1 && s.cells.join('') === apres.join('') && s.elapsed === 42, 'J11 témoin : une sauvegarde saine est reprise telle quelle'); await ctx.close(); }

  /* ---------- J12 : le chronomètre mesure le temps, pas des battements ---------- */
  p = await neuve();
  await jouerUn(p);
  await pause(1200);
  await p.evaluate(() => { const t = Date.now(); while (Date.now() - t < 4500) { /* fil principal occupé */ } });
  await pause(500);
  e = await E(p);
  dire(e.elapsed >= 5, 'J12 après 6,2 s dont 4,5 s de fil principal bloqué, le chronomètre affiche ' + e.elapsed + ' s');

  /* ---------- J14, J15, J16 ---------- */
  const tel = await neuve({ ...devices['iPhone 13'] });
  const cible = await tel.evaluate(() => { const r = document.querySelector('.hit').getBoundingClientRect(); return { d: r.width, deb: document.documentElement.scrollWidth - window.innerWidth }; });
  dire(cible.d >= 43.5 && cible.deb <= 0, 'J14 téléphone 390 px, octogone : zone de toucher de ' + cible.d.toFixed(1) + ' px, toute la case (plafond géométrique)');

  const contraste = (pg) => pg.evaluate(() => {
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
    const lum = (h) => { h = h.replace('#', ''); const c = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const cr = (a, b) => { let x = lum(a), y = lum(b); if (x < y) { const t = x; x = y; y = t; } return (x + 0.05) / (y + 0.05); };
    return { panneau: cr(v('--ink-faint'), v('--panel')), fond: cr(v('--ink-faint'), v('--ground')), douce: cr(v('--ink-soft'), v('--ground')) };
  });
  p = await neuve();
  const c1 = await contraste(p);
  const sombre = await neuve({ viewport: { width: 1100, height: 900 }, colorScheme: 'dark' });
  const c2 = await contraste(sombre);
  const fmt = (c) => 'panneau ' + c.panneau.toFixed(2) + ', fond ' + c.fond.toFixed(2);
  dire(Math.min(c1.panneau, c1.fond, c1.douce, c2.panneau, c2.fond, c2.douce) >= 4.5, 'J15 contraste du texte secondaire ≥ 4,5 : clair (' + fmt(c1) + '), sombre (' + fmt(c2) + ')');

  await p.focus('#paletteSel'); await p.keyboard.press('Tab');
  const foc = await p.evaluate(() => { const i = document.getElementById('diagToggle'); const t = i.closest('.toggle'), k = t.querySelector('.track');
    const o = (n) => { const s = getComputedStyle(n); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; };
    return { actif: document.activeElement === i, visible: o(t) || o(k) || o(i) }; });
  dire(foc.actif && foc.visible, 'J16 la bascule « Diagonales » montre son focus au clavier (focus=' + foc.actif + ', contour=' + foc.visible + ')');

  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
  process.exit(ko ? 1 : 0);
})();
