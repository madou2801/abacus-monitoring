/*
 * Bataille navale — B2 : une coupure du serveur doit se voir, même après un
 * « Quitter le salon » ; des clics répétés sur « Créer » n'envoient qu'une demande.
 *
 *   node jeux-qualite/tests/bataille/revue5-b2.js [port]
 *
 * Le banc lance et arrête ses propres instances du serveur (port 3912 par
 * défaut, ou JEUX_ESSAI_PORT_PROPRE) : il n'a besoin d'aucun serveur à l'écoute.
 */
const O = require('./revue5-outils');
const PORT = Number(process.argv[2] || process.env.JEUX_ESSAI_PORT_PROPRE || 3912);

O.executer(async (nav, c, menage) => {
  const err = [];
  const B = O.adresse(PORT);
  const troisClics = (page) => page.evaluate(() => {
    const b = document.getElementById('panBtn');
    b.click(); b.click(); b.click();
  });

  /* ---------- 1. trois clics sur « Créer » ---------- */
  let srv = await O.lancerServeur(PORT);
  menage.push(() => srv.arreter());

  const A = await O.ouvrir(nav, B, null, err);
  await O.passerEnLigne(A);
  await A.waitForTimeout(400);                       /* la connexion a le temps de s'ouvrir */
  await troisClics(A);
  await O.jusqua(A, () => /attente/i.test(document.getElementById('panTitre').textContent));
  await A.waitForTimeout(300);
  c.dire(O.envoisDe(A, 'creer') === 1,
    'B2a connexion ouverte, trois clics sur « Créer » : ' + O.envoisDe(A, 'creer') + ' message(s) creer');

  /* Après « Quitter le salon » la connexion est fermée : les trois clics
     tombent pendant l'ouverture de la suivante, comme sur un réseau lent. */
  await A.getByRole('button', { name: 'Quitter le salon' }).click();
  await O.jusqua(A, () => /distance/i.test(document.getElementById('panTitre').textContent));
  const avant = O.envoisDe(A, 'creer');
  await troisClics(A);
  await O.jusqua(A, () => /attente/i.test(document.getElementById('panTitre').textContent));
  await A.waitForTimeout(300);
  c.dire(O.envoisDe(A, 'creer') - avant === 1,
    'B2b connexion en cours d’ouverture, trois clics sur « Créer » : ' + (O.envoisDe(A, 'creer') - avant) + ' message(s) creer');
  const s1 = await O.sante(PORT);
  c.dire(s1.salons === 1, 'B2c un seul salon ouvert sur le serveur : ' + s1.salons);

  /* ---------- 2. créer, quitter, recréer, serveur coupé ---------- */
  let p = await O.panneau(A);
  c.dire(p.ouvert && /attente/i.test(p.titre), 'B2d avant la coupure : « ' + p.titre + ' »');
  await srv.arreter('SIGKILL');
  await O.jusqua(A, () => /perdue/i.test(document.getElementById('panTitre').textContent), null, 4000);
  p = await O.panneau(A);
  c.dire(p.ouvert && /Connexion perdue/.test(p.titre),
    'B2e serveur coupé après quitter puis recréer : « ' + p.titre + ' »');

  /* ---------- 3. redémarrage annoncé (1012) ---------- */
  srv = await O.lancerServeur(PORT);
  const R = await O.ouvrir(nav, B, null, err);
  await O.creerSalon(R);
  await srv.arreter('SIGTERM');
  await O.jusqua(R, () => /perdue/i.test(document.getElementById('panTitre').textContent), null, 4000);
  p = await O.panneau(R);
  c.dire(p.ouvert && /Connexion perdue/.test(p.titre) && /redémarre/.test(p.texte),
    'B2f arrêt contrôlé du serveur (1012) : « ' + p.titre + ' » — ' + p.texte.slice(0, 40) + '…');

  /* « Reprendre » une fois le serveur revenu : le salon n'a pas survécu, on
     revient à l'accueil du jeu à distance, sans rester bloqué. */
  srv = await O.lancerServeur(PORT);
  await R.getByRole('button', { name: 'Reprendre' }).click();
  await O.jusqua(R, () => /distance/i.test(document.getElementById('panTitre').textContent), null, 4000);
  p = await O.panneau(R);
  c.dire(p.ouvert && /Jouer à distance/.test(p.titre), 'B2g reprise après redémarrage : « ' + p.titre + ' » — ' + p.texte.slice(0, 40));
  await srv.arreter('SIGKILL');

  /* ---------- 4. trop de codes refusés ---------- */
  /* Depuis les seaux à jetons (Q9), la connexion n'est plus fermée : le
     quatrième code faux d'affilée est refusé (TROP_DE_TENTATIVES, avec un
     délai), la page le dit et ne réessaie pas d'elle-même. */
  srv = await O.lancerServeur(PORT, {});
  const T = await O.ouvrir(nav, B, null, err);
  await O.passerEnLigne(T);
  for (let k = 0; k < 4; k++) {
    await T.fill('#champCode', 'ZZZ' + (k + 2));
    await T.getByRole('button', { name: 'Rejoindre' }).click();
    await T.waitForTimeout(200);
  }
  await T.waitForTimeout(500);
  p = await O.panneau(T);
  c.dire(p.ouvert && /Jouer à distance/.test(p.titre) && /trop d’essais/i.test(p.texte),
    'B2h quatre codes faux d’affilée : refus « trop d’essais » lisible : « ' + p.titre + ' » — ' + p.texte.slice(0, 60));
  await srv.arreter('SIGKILL');

  c.dire(err.length === 0, 'B2i aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
