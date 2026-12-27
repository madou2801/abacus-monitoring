/*
 * Le script de déploiement, joué à blanc : ssh, scp, pm2 et curl sont
 * remplacés par des doublures qui notent ce qu'elles reçoivent. Rien ne sort
 * de la machine.
 *
 *   node jeux-qualite/tests/deploiement/deploy.js
 *
 * Établit : pm2 voit JEUX_PORT et JEUX_RACINE, que le service existe déjà
 * (restart) ou non (start) ; le script échoue si le site ne répond pas.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const RACINE = path.resolve(__dirname, '../../..');
let rates = 0;
const dire = (ok, quoi) => { console.log((ok ? 'ok    ' : 'ECHEC ') + quoi); if (!ok) rates++; };

function jouer(existe, siteRepond, plus) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-'));
  const bin = path.join(tmp, 'bin'), distant = path.join(tmp, 'distant'), journal = path.join(tmp, 'journal');
  fs.mkdirSync(bin);
  const ecrire = (nom, corps) => fs.writeFileSync(path.join(bin, nom), '#!/bin/bash\n' + corps + '\n', { mode: 0o755 });
  /* ssh hôte "commande" : la commande est jouée ici, dans un shell neuf */
  /* … et sans les variables de celui qui déploie : un vrai ssh ne les transmet pas */
  ecrire('ssh', 'shift; exec env -u JEUX_PORT -u JEUX_RACINE -u JEUX_DISTANT -u JEUX_VPS bash -c "$*"');
  ecrire('scp', 'exit 0');
  ecrire('pm2', 'echo "pm2 $* | port=${JEUX_PORT:-} racine=${JEUX_RACINE:-} sauvegarde=${JEUX_SAUVEGARDE:-}" >> ' + journal + '\n'
    + 'if [ "$1" = describe ]; then exit ' + (existe ? 0 : 1) + '; fi\nexit 0');
  ecrire('curl', 'echo "curl $*" >> ' + journal + '\ncase "$*" in *"/site/"*) ' + (siteRepond ? 'echo "<html>"; exit 0' : 'exit 22') + ';; esac\necho \'{"statut":"ok"}\'; exit 0');
  const r = spawnSync('bash', [path.join(RACINE, 'jeux-serveur/deploy-jeux.sh')], {
    cwd: RACINE, encoding: 'utf8',
    env: Object.assign({}, process.env, { PATH: bin + ':' + process.env.PATH, JEUX_VPS: 'essai@nulle-part', JEUX_DISTANT: distant, JEUX_PORT: '3999' }, plus || {})
  });
  const lignes = fs.existsSync(journal) ? fs.readFileSync(journal, 'utf8').split('\n').filter(Boolean) : [];
  fs.rmSync(tmp, { recursive: true, force: true });
  return { code: r.status, lignes, distant, sortie: r.stdout + r.stderr };
}

let r = jouer(false, true);
let l = r.lignes.find((x) => /^pm2 start /.test(x)) || '';
dire(/port=3999 /.test(l) && l.indexOf('racine=' + r.distant) > 0, 'premier déploiement : « pm2 start » reçoit le port et le dossier servi — ' + (l || 'aucun pm2 start'));
dire(!r.lignes.some((x) => /^pm2 restart /.test(x)), 'premier déploiement : pas de « pm2 restart »');
dire(r.code === 0, 'premier déploiement : le script réussit (code ' + r.code + ')');

r = jouer(true, true);
l = r.lignes.find((x) => /^pm2 restart /.test(x)) || '';
dire(/port=3999 /.test(l) && l.indexOf('racine=' + r.distant) > 0, 'redéploiement : « pm2 restart » reçoit le port et le dossier servi — ' + (l || 'aucun pm2 restart'));
dire(!r.lignes.some((x) => /^pm2 start /.test(x)), 'redéploiement : pas de « pm2 start » en double');
dire(l.indexOf('sauvegarde=' + r.distant + '/salons.json') > 0, 'redéploiement : le serveur sait où écrire ses salons avant de redémarrer (S4)');
dire(r.lignes.some((x) => /^curl .*\/site\//.test(x)), 'le script demande la page d’accueil, pas seulement /sante');

r = jouer(true, false);
dire(r.code !== 0, 'site muet (404 sur /site/) : le script échoue au lieu d’annoncer un succès (code ' + r.code + ')');

/* préproduction sur le même VPS : autre nom PM2, la production n'est jamais touchée */
r = jouer(true, true, { JEUX_NOM: 'jeux-preprod', JEUX_PORT: '3861' });
dire(r.lignes.some((x) => /^pm2 restart jeux-preprod /.test(x)) && !r.lignes.some((x) => /^pm2 (restart|start|describe) jeux( |$)/.test(x) || /--name jeux /.test(x)),
  'JEUX_NOM=jeux-preprod : seul le service « jeux-preprod » est décrit et redémarré, jamais « jeux »');

console.log(rates ? 'BANC EN ÉCHEC (' + rates + ')' : 'tout passe');
process.exit(rates ? 1 : 0);
