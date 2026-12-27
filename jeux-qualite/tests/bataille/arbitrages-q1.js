/*
 * Bataille navale — Q1 côté page : codes de salon de 4 à 6 caractères, et
 * « protocole: 2 » dans chaque creer, rejoindre, reprendre.
 *
 *   node jeux-qualite/tests/bataille/arbitrages-q1.js      (port 3913)
 *
 * Contre le serveur SIMULÉ du protocole 2 (arbitrages-outils.js) : il tire des
 * codes à 6 caractères et refuse toute entrée sans « protocole: 2 ».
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

  /* 1. Création : protocole envoyé, code à 6 caractères affiché en entier. */
  const A = await O.ouvrir(nav, URL, { viewport: { width: 320, height: 640 } }, err);
  await O.passerEnLigne(A);
  const maxi = await A.evaluate(() => document.getElementById('champCode').maxLength);
  c.dire(maxi === 6, 'Q1a le champ du code accepte 6 caractères (maxlength ' + maxi + ')');
  await A.getByRole('button', { name: 'Créer un salon' }).click();
  await O.jusqua(A, () => /attente/i.test(document.getElementById('panTitre').textContent));
  const creer = srv.de('creer');
  c.dire(creer.length === 1 && creer[0].protocole === 2, 'Q1b creer porte protocole: 2 : ' + JSON.stringify(creer.map((m) => m.protocole)));
  const aff = await A.evaluate(() => {
    const n = document.querySelector('.code-salon');
    return n ? { t: n.textContent, deborde: n.scrollWidth > n.clientWidth + 1, l: Math.round(n.getBoundingClientRect().width),
                 page: document.documentElement.scrollWidth } : null;
  });
  const code = await O.codeMemorise(A);
  c.dire(!!aff && aff.t === code && code.length === 6 && !aff.deborde && aff.page <= 320,
    'Q1c code affiché « ' + (aff && aff.t) + ' » (' + (code && code.length) + ' caractères), boîte de ' + (aff && aff.l) + ' px, sans débord (page ' + (aff && aff.page) + ' px pour 320)');

  /* 2. Saisie d'un code à 6 caractères (en minuscules ; maxlength="6" tronquerait des espaces autour). */
  const B = await O.ouvrir(nav, URL, { viewport: { width: 320, height: 640 } }, err);
  await O.passerEnLigne(B);
  await B.fill('#champCode', code.toLowerCase());
  const champ = await B.evaluate(() => { const n = document.getElementById('champCode'); return { v: n.value, deborde: n.scrollWidth > n.clientWidth + 1 }; });
  await B.getByRole('button', { name: 'Rejoindre' }).click();
  await O.jusqua(B, () => document.getElementById('panneau').hidden);
  const rej = srv.de('rejoindre');
  c.dire(rej.length === 1 && rej[0].code === code && rej[0].protocole === 2 && (await O.codeMemorise(B)) === code,
    'Q1d saisie de 6 caractères : rejoindre ' + JSON.stringify(rej.map((m) => [m.code, m.protocole])) + ', place mémorisée ' + (await O.codeMemorise(B)));
  c.dire(!champ.deborde, 'Q1e le champ montre les 6 caractères sans défiler (« ' + champ.v + ' »)');

  /* 3. Ancien code à 4 caractères (salon repris de la sauvegarde) : accepté. */
  srv.salonTout('WXYZ');
  const C = await O.ouvrir(nav, URL, null, err);
  await O.passerEnLigne(C);
  await C.fill('#champCode', 'wxyz');
  await C.getByRole('button', { name: 'Rejoindre' }).click();
  await O.jusqua(C, () => /attente/i.test(document.getElementById('panTitre').textContent));
  c.dire((await O.codeMemorise(C)) === 'WXYZ', 'Q1f code à 4 caractères accepté : place ' + (await O.codeMemorise(C)));

  /* 4. Trop court, trop long : refusé sur place, rien n'est envoyé. */
  const D = await O.ouvrir(nav, URL, null, err);
  await O.passerEnLigne(D);
  const avant = srv.de('rejoindre').length;
  await D.fill('#champCode', 'ABC');
  await D.getByRole('button', { name: 'Rejoindre' }).click();
  await D.waitForTimeout(200);
  const ann = await D.evaluate(() => document.getElementById('annonce').textContent);
  await D.evaluate(() => { document.getElementById('champCode').value = 'ABCDEFG'; });
  await D.getByRole('button', { name: 'Rejoindre' }).click();
  await D.waitForTimeout(200);
  const ann2 = await D.evaluate(() => document.getElementById('annonce').textContent);
  c.dire(srv.de('rejoindre').length === avant && /quatre à six/.test(ann) && /quatre à six/.test(ann2),
    'Q1g 3 et 7 caractères refusés sans envoi : « ' + ann + ' »');

  /* 5. Reprise au rechargement : reprendre porte protocole: 2. */
  await A.reload();
  await O.jusqua(A, () => window.__bataille && window.__bataille.etat().mode === 'ligne');
  await O.jusqua(A, () => /attente|^$/i.test(document.getElementById('panTitre').textContent) || document.getElementById('panneau').hidden);
  await A.waitForTimeout(300);
  const rep = srv.de('reprendre');
  c.dire(rep.length >= 1 && rep.every((m) => m.protocole === 2) && (await O.codeMemorise(A)) === code,
    'Q1h reprendre porte protocole: 2 : ' + JSON.stringify(rep.map((m) => m.protocole)) + ', place ' + (await O.codeMemorise(A)));

  /* 6. Lien d'invitation à 6 caractères. */
  const s2 = srv.salonTout('K7M2PQ');
  const E = await O.ouvrir(nav, URL + '?salon=k7m2pq', null, err);
  await O.jusqua(E, () => /attente/i.test(document.getElementById('panTitre').textContent));
  c.dire((await O.codeMemorise(E)) === 'K7M2PQ' && s2.joueurs.length === 1, 'Q1i lien ?salon= à 6 caractères suivi : place ' + (await O.codeMemorise(E)));

  /* Bilan : toute entrée reçue par le serveur portait le protocole 2. */
  const entrees = srv.recus.filter((r) => r.m && /^(creer|rejoindre|reprendre)$/.test(r.m.type));
  const sans = entrees.filter((r) => r.m.protocole !== 2);
  c.dire(entrees.length >= 5 && sans.length === 0, 'Q1j ' + entrees.length + ' entrées reçues par le serveur, ' + sans.length + ' sans protocole: 2');
  c.dire(err.length === 0, 'Q1k aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
