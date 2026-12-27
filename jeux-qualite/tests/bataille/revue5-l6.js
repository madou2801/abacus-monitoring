/*
 * Bataille navale — L6 : le champ du code est prêt pour un clavier mobile
 * (majuscules, pas de correction, touche « Aller »).
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l6.js
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT.
 */
const O = require('./revue5-outils');

O.executer(async (nav, c) => {
  const err = [];
  const P = await O.ouvrir(nav, O.adresse(O.PORT), null, err);
  await O.passerEnLigne(P);
  const attr = await P.evaluate(() => {
    const ch = document.getElementById('champCode');
    return { autocapitalize: ch.getAttribute('autocapitalize'), autocorrect: ch.getAttribute('autocorrect'),
             spellcheck: ch.getAttribute('spellcheck'), enterkeyhint: ch.getAttribute('enterkeyhint') };
  });
  c.dire(attr.autocapitalize === 'characters' && attr.autocorrect === 'off' && attr.spellcheck === 'false' && attr.enterkeyhint === 'go',
    'L6a attributs du champ du code : ' + JSON.stringify(attr));
  /* Entrée dans le champ vaut toujours « Rejoindre ». */
  await P.fill('#champCode', 'zzz6');
  await P.press('#champCode', 'Enter');
  await O.jusqua(P, () => /Aucun salon/.test(document.getElementById('panTexte').textContent), null, 3000);
  c.dire(O.envoisDe(P, 'rejoindre') === 1 && P.__ws.envois.some((m) => m.type === 'rejoindre' && m.code === 'ZZZ6'),
    'L6b Entrée dans le champ envoie rejoindre avec le code en majuscules : ' + JSON.stringify(P.__ws.envois.filter((m) => m.type === 'rejoindre')));
  c.dire(err.length === 0, 'L6c aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
