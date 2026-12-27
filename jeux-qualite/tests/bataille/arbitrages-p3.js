/*
 * Bataille navale — point 3 : reconnexion et coups numérotés.
 *   - délais de relance 1 s, 3 s, 8 s, chacun × un facteur aléatoire 0,75–1,25 ;
 *   - chaque tir porte `numero` (nombre de coups connus de la page) ;
 *   - un tir n'est jamais appliqué deux fois après une reprise, et le refus
 *     PERIME d'un tir parti en double est absorbé sans message.
 *
 *   node jeux-qualite/tests/bataille/arbitrages-p3.js      (port 3913)
 *
 * Serveur SIMULÉ du protocole 2. Les délais sont mesurés en vrai temps (pas
 * d'horloge simulée) entre deux créations de WebSocket, serveur injoignable ;
 * Math.random est fixé à 0 puis à 0,9999 pour lire les deux bornes.
 */
'use strict';
const O = require('./revue5-outils');
const F = require('./arbitrages-outils');
const PORT = Number(process.argv[2] || 3913);
const URL = 'http://127.0.0.1:' + PORT + '/bataille/';

/* Note l'instant de chaque WebSocket créée ; Math.random réglable. */
function espion() {
  const Vrai = window.WebSocket, alea = Math.random;
  window.__ouvertures = [];
  window.__alea = null;
  Math.random = function () { return window.__alea === null ? alea() : window.__alea; };
  window.WebSocket = function (u, p) { window.__ouvertures.push(performance.now()); return p === undefined ? new Vrai(u) : new Vrai(u, p); };
  window.WebSocket.prototype = Vrai.prototype;
  ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { window.WebSocket[k] = Vrai[k]; });
}

O.executer(async (nav, c, menage) => {
  const srv = await F.fauxServeur(PORT, { protocole: 2 });
  menage.push(() => srv.fermer());
  const err = [];
  const ctxA = await nav.newContext(), ctxB = await nav.newContext();
  await ctxA.addInitScript(espion);
  const A = await O.ouvrir(nav, URL, null, err, ctxA);
  const code = await O.creerSalon(A);
  const B = await O.ouvrir(nav, URL, null, err, ctxB);
  await O.rejoindreSalon(B, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);

  /* ---------- 1. délais de relance ---------- */
  const serie = async (alea) => {
    srv.refuser(true);
    srv.couperJoueur(code, 1);
    await O.jusqua(A, () => document.getElementById('panTitre').textContent === 'Connexion perdue');
    const t0 = await A.evaluate((a) => { window.__alea = a; window.__ouvertures = []; const t = performance.now(); window.dispatchEvent(new Event('online')); return t; }, alea);
    await O.jusqua(A, () => window.__ouvertures.length >= 3, null, 16000);
    await A.waitForTimeout(300);
    const r = await A.evaluate(() => { window.__alea = null; return window.__ouvertures.slice(); });
    const p = await O.panneau(A);
    srv.refuser(false);
    const ecarts = [r[0] - t0, r[1] - r[0], r[2] - r[1]].map(Math.round);
    /* revenir dans le salon pour la suite */
    await A.getByRole('button', { name: 'Réessayer' }).click().catch(() => {});
    await O.jusqua(A, () => document.getElementById('panneau').hidden);
    return { ecarts, n: r.length, titre: p.titre };
  };
  const proche = (v, cible) => Math.abs(v - cible) <= 200;
  const bas = await serie(0);
  c.dire(bas.n === 3 && proche(bas.ecarts[0], 750) && proche(bas.ecarts[1], 2250) && proche(bas.ecarts[2], 6000),
    'P3a facteur 0,75 (Math.random = 0) : écarts ' + JSON.stringify(bas.ecarts) + ' ms, attendu ≈ [750, 2250, 6000] ; puis « ' + bas.titre + ' »');
  const haut = await serie(0.9999);
  c.dire(haut.n === 3 && proche(haut.ecarts[0], 1250) && proche(haut.ecarts[1], 3750) && proche(haut.ecarts[2], 10000),
    'P3b facteur 1,25 (Math.random = 0,9999) : écarts ' + JSON.stringify(haut.ecarts) + ' ms, attendu ≈ [1250, 3750, 10000]');
  c.dire(/ne répond pas/.test(bas.titre), 'P3c après le troisième essai, le panneau « ' + bas.titre + ' »');

  /* ---------- 2. tirs numérotés ---------- */
  for (const q of [A, B]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');
  const salon = srv.salons.get(code);
  const tirsEnvoyes = () => srv.de('coup').filter((m) => typeof m.coup === 'number');
  const cliquer = async (p, i) => {
    const pt = await p.evaluate((k) => { const n = document.querySelector('#grilleCible [data-case="' + k + '"]'); n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
    await p.mouse.click(pt.x, pt.y);
  };
  const aMoi = (p, n) => O.jusqua(p, (k) => { const e = window.__bataille.etat(); return e.phase === 'bataille' && e.trait === (e.tirs[1].filter(Boolean).length + e.tirs[2].filter(Boolean).length) % 2 + 1 && document.querySelector('#grilleCible .case-tir[role="button"]') && e.tirs[1].concat(e.tirs[2]).filter(Boolean).length >= k; }, n, 4000);
  await aMoi(A, 0);
  await cliquer(A, 0);
  await O.jusqua(B, () => window.__bataille.etat().tirs[2][0] !== 0);
  await aMoi(B, 1);
  await cliquer(B, 0);
  await O.jusqua(A, () => window.__bataille.etat().tirs[2][0] !== 0);
  const t = tirsEnvoyes();
  c.dire(t.length === 2 && t[0].numero === 0 && t[1].numero === 1 && salon.etat.coups.length === 2,
    'P3d chaque tir porte numero : ' + JSON.stringify(t.map((m) => ({ coup: m.coup, numero: m.numero }))) + ', ' + salon.etat.coups.length + ' coups appliqués');

  /* ---------- 3. tir appliqué, réponse perdue, reprise : jamais deux fois ---------- */
  await aMoi(A, 2);
  srv.regler({ couperApresTir: true });
  await cliquer(A, 11);
  await O.jusqua(A, () => !document.getElementById('panneau').hidden);
  const coupure = await O.panneau(A);
  await A.getByRole('button', { name: /Reprendre/ }).click();
  await O.jusqua(A, () => window.__bataille.etat().tirs[1][11] !== 0);
  await A.waitForTimeout(800);
  const fois = salon.etat.coups.filter((x, k) => x === 11 && k % 2 === 0).length;
  const envois11 = tirsEnvoyes().filter((m) => m.coup === 11).length;
  const eA = await O.etat(A);
  c.dire(fois === 1 && envois11 === 1 && eA.trait === 2,
    'P3e tir en B2 appliqué puis connexion coupée (« ' + coupure.titre + ' »), reprise : appliqué ' + fois + ' fois, envoyé ' + envois11 + ' fois, trait ' + eA.trait);

  /* ---------- 4. deux tirs partis du même tour : le second est PERIME, sans message ---------- */
  await cliquer(B, 1);
  await aMoi(A, 4);
  await A.evaluate(() => { document.getElementById('annonce').textContent = ''; });
  const avant = salon.etat.coups.length;
  const pts = await A.evaluate(() => [22, 33].map((k) => { const r = document.querySelector('#grilleCible [data-case="' + k + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
  await A.mouse.click(pts[0].x, pts[0].y);
  await A.mouse.click(pts[1].x, pts[1].y);
  await A.waitForTimeout(800);
  const perimes = srv.recus.length;
  const derniers = tirsEnvoyes().slice(-2);
  const ann = await A.evaluate(() => document.getElementById('annonce').textContent);
  const pan = await O.panneau(A);
  c.dire(salon.etat.coups.length === avant + 1 && derniers.length === 2 && derniers[0].numero === derniers[1].numero,
    'P3f deux clics rapides : ' + JSON.stringify(derniers.map((m) => ({ coup: m.coup, numero: m.numero }))) + ', ' + (salon.etat.coups.length - avant) + ' appliqué');
  c.dire(!/plus à jour|déjà été joué|manche précédente/.test(ann) && !pan.ouvert,
    'P3g refus PERIME absorbé : annonce « ' + ann + ' », ' + (pan.ouvert ? 'panneau « ' + pan.titre + ' »' : 'aucun panneau') + ' (' + perimes + ' messages reçus en tout)');
  c.dire(err.length === 0, 'P3h aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
