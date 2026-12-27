/*
 * Solitaire — preuve des objectifs affichés pour chaque plateau.
 *
 *   node jeux-qualite/tests/solitaire/objectifs.js            vérifie solutions.json
 *   node jeux-qualite/tests/solitaire/objectifs.js --chercher recalcule les suites
 *
 * Trois niveaux de preuve, tenus séparés :
 *   1. faisabilité : une suite de sauts, vérifiée par un contrôleur de légalité
 *      indépendant du jeu (géométrie seule), puis rejouée dans la page ;
 *   2. impossibilité de faire mieux : énumération complète des positions
 *      atteignables pour les petits plateaux, invariant de parité (Reiss) pour
 *      l'octogone de 37 trous ;
 *   3. l'invariant n'est JAMAIS pris pour une preuve de faisabilité.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const URL = 'file://' + path.resolve(__dirname, '../../../solitaire/index.html');
const FICHIER = path.join(__dirname, 'solutions.json');
const CHERCHER = process.argv.includes('--chercher');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

/* ---- contrôleur de légalité, d'après les seules coordonnées des trous ---- */
function directions(variante, diag) {
  if (variante === 'triangle') return [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]];
  const o = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  return diag ? o.concat([[-1, -1], [-1, 1], [1, -1], [1, 1]]) : o;
}
function rejouer(pl, variante, diag, suite) {
  const pos = pl.state.slice(), dirs = directions(variante, diag);
  const en = {}; pl.cells.forEach((c, i) => { en[c.r + ',' + c.c] = i; });
  for (const [de, vers] of suite) {
    const a = pl.cells[de], b = pl.cells[vers];
    if (!a || !b) return { ok: false, pourquoi: 'trou inconnu' };
    const dr = (b.r - a.r) / 2, dc = (b.c - a.c) / 2;
    if (!dirs.some(d => d[0] === dr && d[1] === dc)) return { ok: false, pourquoi: 'direction interdite ' + de + '→' + vers };
    const milieu = en[(a.r + dr) + ',' + (a.c + dc)];
    if (milieu === undefined || pos[de] !== 1 || pos[milieu] !== 1 || pos[vers] !== 0) return { ok: false, pourquoi: 'saut impossible ' + de + '→' + vers };
    pos[de] = 0; pos[milieu] = 0; pos[vers] = 1;
  }
  return { ok: true, reste: pos.reduce((x, y) => x + y, 0), pos };
}

/* ---- recherche ---- */
function masques(pl) {
  return pl.moves.map(m => ({ de: m[0], vers: m[2], faut: (1n << BigInt(m[0])) | (1n << BigInt(m[1])), vide: 1n << BigInt(m[2]), bascule: (1n << BigInt(m[0])) | (1n << BigInt(m[1])) | (1n << BigInt(m[2])) }));
}
function depart(pl) { let s = 0n; pl.state.forEach((v, i) => { if (v) s |= 1n << BigInt(i); }); return s; }
function compter(s) { let n = 0; while (s) { n += Number(s & 1n); s >>= 1n; } return n; }

/* Toutes les positions atteignables : donne le minimum exact. */
function minimumExact(pl, plafond) {
  const M = masques(pl), vus = new Set(), pile = [depart(pl)];
  let min = Infinity; vus.add(pile[0]);
  while (pile.length) {
    const s = pile.pop(); let bouge = false;
    for (const m of M) if ((s & m.faut) === m.faut && (s & m.vide) === 0n) { bouge = true; const t = s ^ m.bascule; if (!vus.has(t)) { vus.add(t); pile.push(t); } }
    if (!bouge) { const n = compter(s); if (n < min) min = n; }
    if (vus.size > plafond) return { min: null, positions: vus.size };
  }
  return { min, positions: vus.size };
}

/* Une suite menant à `cible` pions : profondeur d'abord, positions sans issue mémorisées. */
function trouver(pl, cible, budgetMs) {
  const M = masques(pl), morts = new Set(), fin = Date.now() + budgetMs, suite = [];
  let n0 = pl.state.reduce((x, y) => x + y, 0), epuise = false, noeuds = 0;
  const ordre = M.map((_, i) => i);
  const aller = (s, n) => {
    if (n === cible) return true;
    if (morts.has(s)) return false;
    if ((++noeuds & 4095) === 0 && Date.now() > fin) { epuise = true; return false; }
    for (const i of ordre) {
      const m = M[i];
      if ((s & m.faut) !== m.faut || (s & m.vide) !== 0n) continue;
      suite.push([m.de, m.vers]);
      if (aller(s ^ m.bascule, n - 1)) return true;
      suite.pop();
      if (epuise) return false;
    }
    morts.add(s);
    return false;
  };
  const ok = aller(depart(pl), n0);
  return { ok, suite: ok ? suite.slice() : null, noeuds, epuise };
}

/* Invariant de parité de Reiss : en coloriant les trous par (r+c) mod 3 puis
   par (r−c) mod 3, chaque saut orthogonal change d'une unité le nombre de pions
   de chacune des trois couleurs. Les parités de N0+N1 et de N1+N2 sont donc
   conservées, pour les deux coloriages. */
function signature(pl, pos) {
  const n = [[0, 0, 0], [0, 0, 0]];
  pl.cells.forEach((c, i) => { if (pos[i]) { n[0][(c.r + c.c) % 3]++; n[1][(((c.r - c.c) % 3) + 3) % 3]++; } });
  return [(n[0][0] + n[0][1]) % 2, (n[0][1] + n[0][2]) % 2, (n[1][0] + n[1][1]) % 2, (n[1][1] + n[1][2]) % 2].join('');
}

(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1100, height: 900 } });
  const erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
  await page.goto(URL);
  const CONFIGS = [['octogone', false], ['octogone', true], ['croix', false], ['croix', true], ['triangle', false], ['petit', false], ['petit', true], ['decouverte', false], ['decouverte', true]];
  const solutions = (!CHERCHER && fs.existsSync(FICHIER)) ? JSON.parse(fs.readFileSync(FICHIER, 'utf8')) : {};

  const regler = async (v, diag) => {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.selectOption('#variantSel', v);
    const coche = await page.isChecked('#diagToggle');
    /* le petit plateau active les diagonales de lui-même : on les retire pour l'essai */
    if (v !== 'triangle' && coche !== diag) await page.click('label.toggle');
    return page.evaluate(() => ({ pl: window.__solitaire.plateau(), e: window.__solitaire.etat() }));
  };

  for (const [v, diag] of CONFIGS) {
    const clef = v + '|' + (diag ? 'diag' : 'ortho');
    const { pl, e } = await regler(v, diag);
    const annonce = e.objectif;
    if (e.variant !== v || (v !== 'triangle' && e.diagonals !== diag)) { dire(false, clef + ' : réglage non obtenu'); continue; }

    /* 1. faisabilité */
    if (CHERCHER || !solutions[clef]) {
      const r = trouver(pl, annonce, 240000);
      if (r.ok) solutions[clef] = r.suite;
      console.log('      recherche ' + clef + ' : ' + (r.ok ? r.suite.length + ' sauts' : 'ÉCHEC') + ', ' + r.noeuds + ' nœuds' + (r.epuise ? ', budget épuisé' : ''));
    }
    const suite = solutions[clef];
    let faisable = false, detail = 'aucune suite connue';
    if (suite) {
      const rj = rejouer(pl, v, diag, suite);
      if (!rj.ok) detail = rj.pourquoi;
      else {
        const dansLaPage = await page.evaluate((suite) => { for (const c of suite) if (!window.__solitaire.coup(c[0], c[1])) return { ok: false };
          const e = window.__solitaire.etat(); return { ok: true, reste: e.cells.filter(Boolean).length, fini: e.finished, raison: e.finRaison, titre: document.getElementById('verdictTitle').textContent, montre: document.getElementById('verdict').getAttribute('data-show') }; }, suite);
        faisable = rj.reste === annonce && dansLaPage.ok && dansLaPage.reste === annonce && dansLaPage.fini && dansLaPage.raison === 'gagne' && dansLaPage.montre === 'true';
        detail = suite.length + ' sauts, contrôle indépendant ' + rj.reste + ' pion(s), page « ' + dansLaPage.titre + ' »';
      }
    }
    dire(faisable, clef + ' — objectif ' + annonce + ' atteignable : ' + detail);

    /* 2. impossibilité de faire mieux */
    if (annonce > 1) {
      const ex = minimumExact(pl, 3000000);
      if (ex.min !== null) dire(ex.min === annonce, clef + ' — minimum exact par énumération de ' + ex.positions + ' positions : ' + ex.min);
      else {
        const sig0 = signature(pl, pl.state);
        const finales = pl.cells.map((_, i) => pl.state.map((__, k) => (k === i ? 1 : 0))).filter(pos => signature(pl, pos) === sig0).length;
        dire(!diag && annonce === 2 && finales === 0, clef + ' — un seul pion est impossible : aucune des ' + pl.cells.length + ' positions à un pion n’a la parité du départ (' + sig0 + ') ; deux pions est donc le minimum');
      }
    }
  }
  if (CHERCHER || !fs.existsSync(FICHIER)) fs.writeFileSync(FICHIER, JSON.stringify(solutions) + '\n');
  dire(erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(erreurs));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
  process.exit(ko ? 1 : 0);
})();
