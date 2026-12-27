/*
 * Bataille navale — reprise refusée au protocole 2 : le serveur ne répond plus
 * que REPRISE_IMPOSSIBLE (« Cette partie n'est plus disponible. »), quelle que
 * soit la cause. La page doit le traiter comme l'ancien SALON_EXPIRE /
 * JETON_INVALIDE : oublier la place, et au chargement revenir au jeu local.
 *
 *   node jeux-qualite/tests/bataille/arbitrages-reprise.js      (port 3913)
 */
'use strict';
const O = require('./revue5-outils');
const F = require('./arbitrages-outils');
const PORT = Number(process.argv[2] || 3913);
const URL = 'http://127.0.0.1:' + PORT + '/bataille/';

O.executer(async (nav, c, menage) => {
  const srv = await F.fauxServeur(PORT, { protocole: 2 });
  menage.push(() => srv.fermer());
  const err = [];

  /* 1. au chargement, place d'un salon disparu */
  const ctx = await nav.newContext();
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('fait')) { sessionStorage.setItem('fait', '1'); localStorage.setItem('bataille.salon', JSON.stringify({ code: 'PARTI2', place: 1, jeton: 'j'.repeat(32) })); }
  });
  const A = await O.ouvrir(nav, URL, null, err, ctx);
  await O.jusqua(A, () => /pas pu être reprise/.test(document.getElementById('panTitre').textContent));
  const p = await O.panneau(A);
  c.dire(/pas pu être reprise/.test(p.titre) && /plus disponible/.test(p.texte) && (await O.etat(A)).mode === 'ia' && (await O.codeMemorise(A)) === null,
    'RPa au chargement : « ' + p.titre + ' » / « ' + p.texte + ' », mode ' + (await O.etat(A)).mode + ', place ' + (await O.codeMemorise(A)));
  const n = srv.de('reprendre').length;
  await A.reload();
  await A.waitForFunction(() => window.__bataille);
  await A.waitForTimeout(800);
  c.dire(srv.de('reprendre').length === n, 'RPb rechargement suivant : ' + (srv.de('reprendre').length - n) + ' reprise tentée');

  /* 2. en jeu : connexion perdue, salon disparu entre-temps, « Reprendre » */
  const B = await O.ouvrir(nav, URL, null, err);
  const code = await O.creerSalon(B);
  srv.salons.delete(code);
  srv.couperTout();
  await O.jusqua(B, () => document.getElementById('panTitre').textContent === 'Connexion perdue');
  await B.getByRole('button', { name: 'Reprendre' }).click();
  await O.jusqua(B, () => /distance/.test(document.getElementById('panTitre').textContent));
  const q = await O.panneau(B);
  c.dire(/Jouer à distance/.test(q.titre) && /plus disponible/.test(q.texte) && (await O.codeMemorise(B)) === null,
    'RPc reprise refusée en cours de jeu : « ' + q.titre + ' » / « ' + q.texte + ' », place ' + (await O.codeMemorise(B)));
  c.dire(err.length === 0, 'RPd aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
