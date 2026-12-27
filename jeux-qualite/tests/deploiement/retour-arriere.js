/*
 * Déploiement et retour arrière, joués à blanc : ssh, scp, pm2 et curl sont
 * des doublures ; ssh joue la commande ici, scp copie vers un dossier local
 * qui tient lieu de VPS. Rien ne sort de la machine.
 *
 *   node jeux-qualite/tests/deploiement/retour-arriere.js
 *
 * Établit : sur un dossier vierge, le déploiement installe tout sans
 * precedent/ ; sur une installation existante qui a un salons.json, la
 * version en place est gardée dans precedent/ et salons.json n'est pas touché ;
 * retour-arriere.sh restaure cette version, sans toucher salons.json, et
 * redémarre avec la même sauvegarde ; sans precedent/, il refuse.
 * Puis, pour de vrai (ports 3946 et 3947) : le serveur précédent (7749f73)
 * relit la sauvegarde écrite par le nouveau, et inversement.
 */
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { spawnSync, execFileSync } = require('child_process');
const RACINE = path.resolve(__dirname, '../../..');
const DEPLOY = process.env.ESSAI_DEPLOY || path.join(RACINE, 'jeux-serveur/deploy-jeux.sh');
const RETOUR = process.env.ESSAI_RETOUR || path.join(RACINE, 'jeux-serveur/retour-arriere.sh');
let rates = 0;
const dire = (ok, quoi) => { console.log((ok ? 'ok    ' : 'ECHEC ') + quoi); if (!ok) rates++; };
const empreinte = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'retour-'));
const BIN = path.join(TMP, 'bin'), JOURNAL = path.join(TMP, 'journal');
fs.mkdirSync(BIN);
const ecrire = (nom, corps) => fs.writeFileSync(path.join(BIN, nom), '#!/bin/bash\n' + corps + '\n', { mode: 0o755 });
ecrire('ssh', 'shift; exec env -u JEUX_PORT -u JEUX_RACINE -u JEUX_DISTANT -u JEUX_VPS bash -c "$*"');
/* scp source... hôte:destination → cp -r vers la destination locale */
ecrire('scp', 'args=("$@"); dest="${args[-1]#*:}"; unset "args[${#args[@]}-1]"; cp -r "${args[@]}" "$dest"');
ecrire('pm2', 'echo "pm2 $* | port=${JEUX_PORT:-} racine=${JEUX_RACINE:-} sauvegarde=${JEUX_SAUVEGARDE:-}" >> ' + JOURNAL + '\n'
  + 'if [ "$1" = describe ]; then [ -f "$(dirname "$0")/../pm2-existe" ]; exit $?; fi\nexit 0');
ecrire('curl', 'echo "curl $*" >> ' + JOURNAL + '\ncase "$*" in *"/site/"*) [ -f "$(dirname "$0")/../site-muet" ] && exit 22; echo "<html>"; exit 0;; esac\necho \'{"statut":"ok"}\'; exit 0');

function jouer(script, distant, options) {
  try { fs.unlinkSync(JOURNAL); } catch (e) {}
  for (const f of ['pm2-existe', 'site-muet']) { try { fs.unlinkSync(path.join(TMP, f)); } catch (e) {} }
  if (options && options.existe) fs.writeFileSync(path.join(TMP, 'pm2-existe'), '');
  if (options && options.muet) fs.writeFileSync(path.join(TMP, 'site-muet'), '');
  const r = spawnSync('bash', [script], { cwd: (options && options.depot) || RACINE, encoding: 'utf8',
    env: Object.assign({}, process.env, { PATH: BIN + ':' + process.env.PATH, JEUX_VPS: 'essai@nulle-part', JEUX_DISTANT: distant, JEUX_PORT: '3999' }) });
  const lignes = fs.existsSync(JOURNAL) ? fs.readFileSync(JOURNAL, 'utf8').split('\n').filter(Boolean) : [];
  return { code: r.status, lignes, sortie: r.stdout + r.stderr };
}

/* un faux dépôt « ancienne version » : mêmes dossiers, contenus marqués */
const DOSSIERS = ['site', 'solitaire', 'puissance4', 'morpion', 'taupes', 'bataille', 'taquin', 'memory', 'awale', 'mots', 'dames', 'echecs'];
const ANCIEN = path.join(TMP, 'depot-ancien');
fs.mkdirSync(path.join(ANCIEN, 'jeux-serveur'), { recursive: true });
fs.writeFileSync(path.join(ANCIEN, 'jeux-serveur', 'serveur.js'), '// ancienne version\n');
for (const d of DOSSIERS) { fs.mkdirSync(path.join(ANCIEN, d)); fs.writeFileSync(path.join(ANCIEN, d, 'index.html'), '<p>ancien ' + d + '</p>'); }

/* ---- 1. dossier distant vierge ---- */
let distant = path.join(TMP, 'vierge');
let r = jouer(DEPLOY, distant);
dire(r.code === 0 && fs.existsSync(path.join(distant, 'serveur.js')) && DOSSIERS.every((d) => fs.existsSync(path.join(distant, d, 'index.html'))),
  'dossier vierge : déploiement réussi, serveur.js et les onze dossiers en place (code ' + r.code + ')');
dire(!fs.existsSync(path.join(distant, 'precedent')) && !fs.existsSync(path.join(distant, 'salons.json')), 'dossier vierge : ni precedent/ ni salons.json créés');
dire(r.lignes.some((l) => /^pm2 start .*sauvegarde=.*\/salons\.json/.test(l)), 'dossier vierge : « pm2 start » avec JEUX_SAUVEGARDE');
r = jouer(RETOUR, distant, { existe: true });
dire(r.code !== 0 && /Aucune version précédente/.test(r.sortie) && !r.lignes.some((l) => /^pm2 /.test(l)) && empreinte(path.join(distant, 'serveur.js')) === empreinte(path.join(RACINE, 'jeux-serveur/serveur.js')),
  'retour arrière sans precedent/ : refusé (code ' + r.code + '), rien touché, pas de redémarrage');

/* ---- 2. installation existante (ancienne version) avec salons.json ---- */
distant = path.join(TMP, 'existante');
r = jouer(DEPLOY, distant, { depot: ANCIEN });
const SALONS = path.join(distant, 'salons.json');
fs.writeFileSync(SALONS, '{"version":1,"protocole":1,"ecritLe":1,"salons":[]}', { mode: 0o600 }); fs.chmodSync(SALONS, 0o600);
const avant = empreinte(SALONS);
r = jouer(DEPLOY, distant, { existe: true });
const prec = path.join(distant, 'precedent');
dire(r.code === 0 && fs.existsSync(path.join(prec, 'serveur.js')) && fs.readFileSync(path.join(prec, 'serveur.js'), 'utf8') === '// ancienne version\n' &&
  DOSSIERS.every((d) => fs.readFileSync(path.join(prec, d, 'index.html'), 'utf8') === '<p>ancien ' + d + '</p>'),
  'installation existante : la version en place (serveur.js et onze dossiers) est gardée dans precedent/');
dire(empreinte(path.join(distant, 'serveur.js')) === empreinte(path.join(RACINE, 'jeux-serveur/serveur.js')), 'installation existante : la nouvelle version est en place');
dire(empreinte(SALONS) === avant && (fs.statSync(SALONS).mode & 0o777) === 0o600 && !fs.existsSync(path.join(prec, 'salons.json')) && !fs.existsSync(path.join(distant, 'precedent.nouveau')),
  'installation existante : salons.json intact (contenu, mode 600), absent de precedent/, aucun reste de copie');
dire(r.lignes.some((l) => /^pm2 restart .*sauvegarde=.*\/salons\.json/.test(l)), 'installation existante : « pm2 restart » avec JEUX_SAUVEGARDE');

/* ---- 3. retour arrière ---- */
fs.writeFileSync(path.join(distant, 'site', 'nouveau-fichier.js'), '//');
r = jouer(RETOUR, distant, { existe: true });
dire(r.code === 0 && fs.readFileSync(path.join(distant, 'serveur.js'), 'utf8') === '// ancienne version\n' &&
  DOSSIERS.every((d) => fs.readFileSync(path.join(distant, d, 'index.html'), 'utf8') === '<p>ancien ' + d + '</p>') && !fs.existsSync(path.join(distant, 'site', 'nouveau-fichier.js')),
  'retour arrière : serveur.js et les onze dossiers de la version précédente restaurés, à l’identique (code ' + r.code + ')');
dire(empreinte(SALONS) === avant && (fs.statSync(SALONS).mode & 0o777) === 0o600, 'retour arrière : salons.json intact');
const l = r.lignes.find((x) => /^pm2 restart /.test(x)) || '';
dire(/port=3999 /.test(l) && l.indexOf('racine=' + distant) > 0 && l.indexOf('sauvegarde=' + SALONS) > 0, 'retour arrière : « pm2 restart » avec port, racine et JEUX_SAUVEGARDE — ' + (l || 'aucun'));
dire(r.lignes.some((x) => /^curl .*\/site\//.test(x)) && fs.existsSync(path.join(prec, 'serveur.js')) && !fs.readdirSync(distant).some((f) => /\.retour$/.test(f)),
  'retour arrière : vérifie /site/, garde precedent/, ne laisse aucun reste');
r = jouer(RETOUR, distant, { existe: true, muet: true });
dire(r.code !== 0, 'retour arrière, site muet ensuite : le script échoue (code ' + r.code + ')');

/* ---- 4. pour de vrai : les deux serveurs relisent la sauvegarde l'un de l'autre ---- */
const { connecter, lancer, arreter, attendre } = require('../serveur/ws2');
(async () => {
  const VIEUX = path.join(TMP, 'serveur-7749f73.js');
  fs.writeFileSync(VIEUX, execFileSync('git', ['show', '7749f73:jeux-serveur/serveur.js'], { cwd: RACINE }));
  const FICHIER = path.join(TMP, 'salons-reel.json');
  const env = { JEUX_SAUVEGARDE: FICHIER, JEUX_RACINE: RACINE };
  const sens = async (ecrivain, lecteur, nom) => {
    let p = await lancer(3946, env, ecrivain);
    const a = await connecter(3946), b = await connecter(3946);
    a.json({ type: 'creer', jeu: 'morpion', nom: 'A' }); const sa = await attendre(a, 'salon');
    b.json({ type: 'rejoindre', jeu: 'morpion', code: sa.code, nom: 'B' }); await attendre(b, 'salon');
    await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].present);
    await arreter(p, 'SIGTERM'); a.fin(); b.fin();
    p = await lancer(3947, env, lecteur);
    const c = await connecter(3947);
    c.json({ type: 'reprendre', jeu: 'morpion', code: sa.code, jeton: sa.jeton });
    const r2 = await attendre(c, 'salon');
    dire(r2 && r2.type === 'salon' && r2.code === sa.code, nom + ' : salon ' + sa.code + ' repris après redémarrage (' + (r2 && (r2.type === 'salon' ? 'repris' : r2.code)) + ')' + (/repris/.test(p.journal) ? ' — journal : ' + p.journal.split('\n').find((x) => /repris/.test(x)) : ''));
    c.fin(); await arreter(p, 'SIGKILL'); try { fs.unlinkSync(FICHIER); } catch (e) {}
  };
  await sens(path.join(RACINE, 'jeux-serveur/serveur.js'), VIEUX, 'retour arrière réel : le serveur de 7749f73 relit la sauvegarde écrite par le nouveau');
  await sens(VIEUX, path.join(RACINE, 'jeux-serveur/serveur.js'), 'déploiement réel : le nouveau serveur relit la sauvegarde écrite par celui de 7749f73');
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(rates ? 'BANC EN ÉCHEC (' + rates + ')' : 'tout passe');
  process.exit(rates ? 1 : 0);
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
