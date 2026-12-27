/*
 * Lance les bancs d'essai l'un après l'autre et dit lesquels passent.
 *
 *   node jeux-qualite/tests/tout.js            les bancs courants (quelques minutes)
 *   node jeux-qualite/tests/tout.js --long     avec les tournois des machines (bien plus long)
 *   node jeux-qualite/tests/tout.js dames      seulement les bancs dont le chemin contient « dames »
 *
 * Le lanceur démarre sa propre instance du serveur de jeu sur le port 3894 et
 * l'arrête à la fin ; il ne touche à aucune instance existante. Seule
 * dépendance : Playwright et son Chromium, pour piloter les pages. Aucun de
 * ces fichiers n'est servi ni déployé avec les jeux.
 */
const path = require('path');
const { spawn } = require('child_process');
const ICI = __dirname, RACINE = path.resolve(ICI, '../..');
/* RECETTE_PORT (ou JEUX_RECETTE_PORT, JEUX_TOUT_PORT : même rôle, noms posés
   par trois copies de travail) : un autre port quand 3894 est déjà pris par la
   recette d'une autre copie de travail ; 3894 par défaut. */
const PORT = Number(process.env.RECETTE_PORT || process.env.JEUX_RECETTE_PORT || process.env.JEUX_TOUT_PORT || 3894);

const COURANTS = [
  'deploiement/deploy.js', 'deploiement/retour-arriere.js',
  'serveur/lot-c.js', 'serveur/salons.js', 'serveur/mise-en-ligne.js', 'serveur/bataille-depart.js',
  'serveur/reseau-partage.js', 'serveur/redemarrage.js',
  'serveur/q1-protocole.js', 'serveur/q9-seaux.js', 'serveur/q3-reprise.js', 'serveur/q4-coups.js',
  'serveur/q5-sauvegarde.js', 'serveur/q6-compression.js', 'serveur/q7-ipclient.js',
  'serveur/d1-recherches.js', 'serveur/d2-numeros.js', 'serveur/d4-persistance.js', 'serveur/fin-socket.js',
  'pwa/hors-ligne.js', 'polices/polices.js', 'site/accueil.js', 'site/hors-ligne.js',
  'solitaire/lot-j.js', 'solitaire/objectifs.js', 'solitaire/j1-defi-rechargement.js', 'solitaire/e6-encoche.js', 'solitaire/q8-records.js',
  'bataille/jeu.js', 'bataille/serveur.js', 'bataille/en-ligne.js', 'bataille/revue5.js',
  'bataille/arbitrages-q1.js', 'bataille/arbitrages-p1.js', 'bataille/arbitrages-p2.js', 'bataille/arbitrages-p3.js',
  'bataille/arbitrages-p5.js', 'bataille/arbitrages-p6.js', 'bataille/arbitrages-trop.js', 'bataille/arbitrages-reprise.js',
  'bataille/distance.js', 'bataille/touche-r.js',
  'dames/regles.js', 'dames/interface.js',
  'echecs/regles.js', 'echecs/interface.js', 'echecs/moteur.js', 'echecs/ia.js',
  'awale/interface.js', 'mots/grilles-et-interface.js', 'memory/memory.js', 'taquin/taquin.js', 'taquin/j2-record-zero.js', 'taquin/j3-fleches-focus.js',
  'ecrans/mise-en-page.js',
  /* styles au choix (moderne, réaliste, années 1950) */
  'styles/fichiers.js', 'bataille/styles.js', 'solitaire/styles.js', 'taquin/styles.js',
  'dames/styles.js', 'awale/styles.js', 'memory/styles.js', 'puissance4/styles.js', 'morpion/styles.js', 'echecs/styles.js',
  /* ces trois-là sont eux-mêmes des lanceurs : ils enchaînent les bancs de leur jeu */
  'taupes/tout.js', 'morpion/tout.js', 'puissance4/tout.js'
];
const LONGS = ['awale/regles-et-machine.js', 'dames/tournoi.js', 'echecs/tournoi.js'];

const filtre = process.argv.slice(2).filter(a => a.indexOf('--') !== 0);
let liste = COURANTS.concat(process.argv.includes('--long') ? LONGS : []);
if (filtre.length) liste = COURANTS.concat(LONGS).filter(f => filtre.some(x => f.indexOf(x) >= 0));
liste = liste.filter(f => require('fs').existsSync(path.join(ICI, f)));

function lancer(fichier) {
  return new Promise((res) => {
    const t0 = Date.now();
    const p = spawn(process.execPath, [path.join(ICI, fichier)], { cwd: RACINE, env: Object.assign({}, process.env, { JEUX_ESSAI_PORT: String(PORT) }) });
    let sortie = '';
    /* Un banc qui ne rend pas la main (navigateur figé) ne doit pas bloquer
       la recette entière : au bout de 20 minutes, il est arrêté et compté en échec. */
    const garde = setTimeout(() => { sortie += '\nECHEC banc arrêté au bout de 20 minutes sans réponse'; p.kill('SIGKILL'); }, 20 * 60 * 1000);
    p.stdout.on('data', d => { sortie += d; }); p.stderr.on('data', d => { sortie += d; });
    p.on('exit', (code) => {
      clearTimeout(garde);
      const lignes = sortie.split('\n');
      const echecs = lignes.filter(l => /^ECHEC|^\s*✗|BANC EN ÉCHEC/.test(l));
      res({ fichier, ok: code === 0 && echecs.length === 0, code, echecs, controles: lignes.filter(l => /^ok /.test(l)).length, s: Math.round((Date.now() - t0) / 1000) });
    });
  });
}

(async () => {
  const srv = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let journal = ''; srv.stdout.on('data', d => { journal += d; }); srv.stderr.on('data', d => { journal += d; });
  /* Port déjà pris : le serveur s'arrête aussitôt. Sans ce contrôle, les bancs
     auraient parlé au serveur d'une autre copie de travail, ou le lanceur
     aurait attendu sans fin. */
  srv.on('exit', (c) => { if (!/l'écoute/.test(journal)) { console.log('ECHEC le serveur de recette ne démarre pas sur le port ' + PORT + ' (code ' + c + ') : ' + journal.trim().split('\n').slice(-2).join(' | ') + ' — essayer RECETTE_PORT=<port libre>'); process.exit(1); } });
  await new Promise((res) => { const t = setInterval(() => { if (/l'écoute/.test(journal)) { clearInterval(t); res(); } }, 30); });
  let rates = 0;
  for (const f of liste) {
    const r = await lancer(f);
    console.log((r.ok ? 'ok    ' : 'ECHEC ') + f + ' — ' + r.controles + ' contrôles, ' + r.s + ' s' + (r.ok ? '' : ' (code ' + r.code + ')'));
    r.echecs.slice(0, 6).forEach(l => console.log('        ' + l.slice(0, 220)));
    if (!r.ok) rates++;
  }
  srv.kill('SIGTERM');
  console.log(rates ? rates + ' banc(s) en échec sur ' + liste.length : 'les ' + liste.length + ' bancs passent');
  process.exit(rates ? 1 : 0);
})();
