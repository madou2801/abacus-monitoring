/*
 * D4 — persistance des salons : écriture périodique (JEUX_SAUVEGARDE_MS,
 * 5 s par défaut) des salons modifiés, écriture rapprochée aux transitions
 * (création, début de partie, fin de manche, départ volontaire), écriture à
 * l'arrêt normal ; rien n'est écrit si rien n'a changé.
 *
 * Contrôles : arrêt brutal (SIGKILL) après un coup confirmé puis redémarrage
 * (coup retrouvé après 5 s, ou après une transition) ; fichier corrompu ;
 * disque plein (ulimit -f) ; permissions insuffisantes (serveur lancé sous
 * l'utilisateur nobody) ; redémarrages successifs ; boucle de pannes au
 * démarrage (compteur de démarrages ratés) ; points comptés une fois ;
 * compatibilité de retour arrière (le serveur de 95bfe40 relit le fichier).
 *
 *   node jeux-qualite/tests/serveur/d4-persistance.js
 *
 * Lance ses propres instances du serveur (port 3952). Environ une minute et demie.
 * Un démarrage compte comme « stable » après 500 ms ici (60 s en service,
 * JEUX_SAUVEGARDE_STABLE_MS), pour que les arrêts brutaux voulus par le banc
 * ne déclenchent pas la mise de côté, sauf au contrôle 10 qui la vise.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn, execFileSync } = require('child_process');
const { connecter, attendre, sante, pause, SERVEUR, compteur } = require('./ws2');
const PORT = 3952;
const { dire, finir } = compteur();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jeux-d4-'));
fs.chmodSync(TMP, 0o755);
const RACINE = path.join(TMP, 'racine');
for (const d of ['site', 'morpion']) { fs.mkdirSync(path.join(RACINE, d), { recursive: true }); fs.writeFileSync(path.join(RACINE, d, 'index.html'), '<p>' + d + '</p>'); }
fs.chmodSync(RACINE, 0o755);
const FICHIER = path.join(RACINE, 'salons.json');
const COMPTEUR = FICHIER + '.demarrages';
const ECARTEE = FICHIER + '.ecartee';

const lances = [];      /* tués en cas d'exception du banc : aucun serveur orphelin */
function lancer(env, opts) {
  opts = opts || {};
  const e = Object.assign({}, process.env, { JEUX_PORT: String(PORT), JEUX_RACINE: RACINE, JEUX_SAUVEGARDE: FICHIER, JEUX_SAUVEGARDE_STABLE_MS: '500' }, env || {});
  const script = opts.script || SERVEUR;
  const o = { env: e, stdio: ['ignore', 'pipe', 'pipe'] };
  if (opts.uid !== undefined) { o.uid = opts.uid; o.gid = opts.uid; }
  const p = opts.ulimit
    ? spawn('bash', ['-c', 'ulimit -f ' + opts.ulimit + '; exec "$0" "$1"', process.execPath, script], o)
    : spawn(process.execPath, [script], o);
  lances.push(p);
  p.journal = ''; p.stdout.on('data', (d) => { p.journal += d; }); p.stderr.on('data', (d) => { p.journal += d; });
  p.fini = new Promise((r) => p.on('exit', (code, sig) => r(code === null ? sig : code)));
  return new Promise((res, rej) => {
    const t = setInterval(() => { if (/l'écoute/.test(p.journal)) { clearInterval(t); res(p); } }, 20);
    p.on('exit', () => { clearInterval(t); if (opts.sortieAttendue) res(p); else rej(new Error('serveur sorti : ' + p.journal)); });
  });
}
const arreter = async (p, signal) => { if (p.exitCode === null && !p.signalCode) p.kill(signal || 'SIGTERM'); return p.fini; };
const lu = () => { try { return JSON.parse(fs.readFileSync(FICHIER, 'utf8')); } catch (e) { return null; } };
const mode = (f) => fs.existsSync(f) ? (fs.statSync(f).mode & 0o777).toString(8) : 'absent';
const effacer = () => { for (const f of [FICHIER, FICHIER + '.tmp', COMPTEUR, ECARTEE]) { try { fs.unlinkSync(f); } catch (e) {} } };
let ipN = 0;

/* Un salon de morpion à deux, prêt à jouer. */
async function salon() {
  ipN++;
  const a = await connecter(PORT, '127.0.0.1', { 'X-Real-IP': '10.80.' + ipN + '.1' });
  a.json({ type: 'creer', jeu: 'morpion', nom: 'A' });
  const sa = await attendre(a, 'salon');
  const b = await connecter(PORT, '127.0.0.1', { 'X-Real-IP': '10.80.' + ipN + '.2' });
  b.json({ type: 'rejoindre', jeu: 'morpion', code: sa.code, nom: 'B' });
  const sb = await attendre(b, 'salon');
  const e = await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].present);
  return { a, b, sa, sb, e, code: sa.code };
}
/* Joue un coup et attend sa confirmation (état diffusé à l'auteur). */
async function coup(s, qui, caseJ) {
  const c = qui === 1 ? (s.sa.place === 1 ? s.a : s.b) : (s.sa.place === 2 ? s.a : s.b);
  const n = s.e.partie.coups;
  c.json({ type: 'coup', coup: caseJ, manche: s.e.manche, numero: n });
  /* les états d'avant (coups adverses diffusés) peuvent encore être en route : on attend celui de CE coup */
  const r = await attendre(c, (m) => m.type === 'erreur' || (m.type === 'etat' && m.manche === s.e.manche && m.partie.coups === n + 1));
  if (r && r.type === 'etat') s.e = r;
  return r;
}
/* Reprend la place 1 du salon dans un serveur neuf ; renvoie l'état vu. */
async function retrouver(s) {
  const jeton = s.sa.place === 1 ? s.sa.jeton : s.sb.jeton;
  const c = await connecter(PORT, '127.0.0.1', { 'X-Real-IP': '10.81.0.' + (++ipN % 250) });
  c.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton });
  const r = await attendre(c, 'salon');
  const e = r && r.type === 'salon' ? await attendre(c, 'etat') : null;
  c.fin();
  return e;
}
const fermer = (s) => { s.a.fin(); s.b.fin(); };

(async () => {
  effacer();

  /* ---- 1. arrêt brutal 5,5 s après un coup ordinaire : coup retrouvé ---- */
  let p = await lancer({});
  let s = await salon();
  await coup(s, s.e.partie.trait, 4);
  await pause(5500);
  await arreter(p, 'SIGKILL');
  p = await lancer({});
  let e = await retrouver(s);
  dire(e && e.partie.coups === 1 && e.partie.cases[4] !== 0, 'D4 — SIGKILL 5,5 s après un coup confirmé : coup retrouvé au redémarrage (' + (e ? e.partie.coups + ' coup' : 'salon perdu') + ')');
  fermer(s);

  /* ---- 2. arrêt brutal 600 ms après une transition : création, fin de manche ---- */
  s = await salon();
  await pause(600);
  await arreter(p, 'SIGKILL');
  p = await lancer({});
  e = await retrouver(s);
  dire(e && e.joueurs.every((j) => j.nom), 'D4 — SIGKILL 600 ms après la création et le début de partie : salon retrouvé, deux joueurs (' + (e ? e.joueurs.map((j) => j.nom).join(', ') : 'perdu') + ')');
  fermer(s);
  s = await salon();
  const x = s.e.partie.trait;
  for (const [qui, c] of [[x, 0], [3 - x, 3], [x, 1], [3 - x, 4], [x, 2]]) await coup(s, qui, c);
  const scoreFin = JSON.stringify(s.e.score);
  await pause(600);
  await arreter(p, 'SIGKILL');
  p = await lancer({});
  e = await retrouver(s);
  dire(s.e.partie.fini === x && e && e.partie.fini === x && JSON.stringify(e.score) === scoreFin,
    'D4 — SIGKILL 600 ms après une fin de manche : manche finie et score retrouvés (' + (e ? JSON.stringify(e.score) : 'perdu') + ', avant ' + scoreFin + ')');
  /* le point n'est pas compté deux fois : revanche, puis encore un arrêt brutal */
  const jA = s.sa.place === 1 ? s.sa.jeton : s.sb.jeton;
  let c = await connecter(PORT);
  c.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton: jA }); await attendre(c, 'salon');
  const e1 = await attendre(c, 'etat') || { manche: -1 };
  c.json({ type: 'nouvelle', manche: e1.manche });
  const e2 = await attendre(c, (m) => m.type === 'etat' && m.manche === e1.manche + 1);
  c.fin();
  await pause(600);
  await arreter(p, 'SIGKILL');
  p = await lancer({});
  e = await retrouver(s);
  dire(e2 && e && e.manche === e1.manche + 1 && JSON.stringify(e.score) === scoreFin,
    'D4 — revanche puis SIGKILL : manche ' + (e && e.manche) + ', score ' + (e && JSON.stringify(e.score)) + ' — le point n’est compté qu’une fois');
  fermer(s);

  /* ---- 3. fenêtre de perte : SIGKILL juste après un coup ordinaire (mesure) ---- */
  s = await salon();
  await pause(600);
  await coup(s, s.e.partie.trait, 4);
  await arreter(p, 'SIGKILL');
  p = await lancer({});
  e = await retrouver(s);
  console.log('      mesure — SIGKILL immédiatement après un coup ordinaire : ' + (e ? (e.partie.coups === 1 ? 'coup retrouvé' : 'coup PERDU (fenêtre de perte, au plus JEUX_SAUVEGARDE_MS)') : 'salon perdu'));
  fermer(s);

  /* ---- 4. rien n'est écrit quand rien ne change ; droits 600 ; format inchangé ---- */
  s = await salon();
  await coup(s, s.e.partie.trait, 4);
  await pause(5600);
  const t1 = fs.existsSync(FICHIER) ? fs.statSync(FICHIER).mtimeMs : 0;
  await pause(10500);
  const t2 = fs.existsSync(FICHIER) ? fs.statSync(FICHIER).mtimeMs : 0;
  const f = lu();
  dire(t1 > 0 && t1 === t2, 'D4 — 10,5 s sans aucun changement : fichier non réécrit (date ' + (t1 === t2 ? 'inchangée' : 'CHANGÉE') + ')');
  dire(mode(FICHIER) === '600' && f && f.version === 1 && f.protocole === 1 && Array.isArray(f.salons) && !fs.existsSync(FICHIER + '.tmp'),
    'D4 — écriture périodique : mode ' + mode(FICHIER) + ', version ' + (f && f.version) + ', protocole ' + (f && f.protocole) + ' (relu par le serveur précédent), aucun provisoire restant');
  fermer(s);

  /* ---- 5. retour arrière : le serveur de 95bfe40 relit le fichier du nouveau ---- */
  s = await salon();
  await coup(s, s.e.partie.trait, 4);
  await arreter(p);                                 /* arrêt normal : écrit */
  const ANCIEN = path.join(TMP, 'serveur-95bfe40.js');
  fs.writeFileSync(ANCIEN, execFileSync('git', ['show', '95bfe40:jeux-serveur/serveur.js'], { cwd: path.dirname(SERVEUR) }));
  p = await lancer({}, { script: ANCIEN });
  e = await retrouver(s);
  dire(e && e.partie.coups === 1, 'D4 — retour arrière : le serveur précédent relit la sauvegarde du nouveau (' + (e ? e.partie.coups + ' coup' : 'perdu') + ')');
  await arreter(p);
  fermer(s);
  effacer();

  /* ---- 6. redémarrages successifs ---- */
  p = await lancer({});
  s = await salon();
  let suiviOk = true, journalComp = [];
  await pause(600);
  for (let k = 0; k < 5; k++) {
    const cible = [0, 1, 2, 3, 5][k];
    const jeton = s.sa.place === 1 ? s.sa.jeton : s.sb.jeton;
    const jetonB = s.sa.place === 1 ? s.sb.jeton : s.sa.jeton;
    await arreter(p, k % 2 ? 'SIGTERM' : 'SIGKILL');
    if (k % 2 === 0) { /* SIGKILL : il faut laisser passer l'écriture */ }
    p = await lancer({});
    const a = await connecter(PORT), b = await connecter(PORT);
    a.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton }); await attendre(a, 'salon');
    b.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton: jetonB }); await attendre(b, 'salon');
    const ea = await attendre(a, (m) => m.type === 'etat' && m.joueurs.every((j) => j.present), 2000);
    if (!ea || ea.partie.coups !== k) suiviOk = false;
    journalComp.push(ea ? ea.partie.coups : 'perdu');
    s.a = s.sa.place === 1 ? a : b; s.b = s.sa.place === 1 ? b : a; s.e = ea || s.e;
    await coup(s, s.e.partie.trait, cible);
    await pause(5600);
  }
  dire(suiviOk, 'D4 — cinq redémarrages successifs (SIGKILL et SIGTERM alternés), un coup entre chacun : coups retrouvés ' + journalComp.join(', '));
  dire(!fs.existsSync(COMPTEUR) || fs.readFileSync(COMPTEUR, 'utf8').trim() === '1', 'D4 — après des démarrages menés jusqu’à la stabilité, le compteur de démarrages ratés est remis à zéro');
  fermer(s);
  await arreter(p);

  /* ---- 7. fichier corrompu : journalisé, mis de côté, le serveur démarre et réécrit ---- */
  fs.writeFileSync(FICHIER, '{"version":1,"protocole":1,"salons":[{"code":"AB', { mode: 0o600 });
  p = await lancer({});
  let st = await sante(PORT);
  s = await salon();
  await pause(600);
  const apres = lu();
  dire(st && st.salons === 0 && /illisible/.test(p.journal) && mode(ECARTEE) === '600' && fs.readFileSync(ECARTEE, 'utf8').indexOf('"AB') > 0 && apres && apres.salons.length === 1,
    'D4 — fichier corrompu : journalisé, mis de côté (' + path.basename(ECARTEE) + ', mode ' + mode(ECARTEE) + '), démarrage sans salon, nouvelle sauvegarde valide ensuite (' + (apres ? apres.salons.length + ' salon' : 'aucune') + ')');
  fermer(s);
  await arreter(p, 'SIGKILL');
  effacer();

  /* ---- 8. disque plein : journalisé sans inonder, le serveur continue, l'ancienne sauvegarde reste ---- */
  p = await lancer({});
  s = await salon();
  const s2 = await salon(), s3 = await salon();     /* trois salons : plus d'1 Kio, toute écriture suivante échoue */
  await pause(600);
  await arreter(p);
  const ancien = fs.readFileSync(FICHIER, 'utf8');
  p = await lancer({}, { ulimit: 1 });
  const nombreux = [];
  for (let k = 0; k < 10; k++) nombreux.push(await salon());     /* plus d'1 Kio à écrire */
  for (let k = 0; k < 6; k++) { for (const t of nombreux) await coup(t, t.e.partie.trait, k); await pause(1000); }
  st = await sante(PORT);
  const echecs = (p.journal.match(/Salons non écrits/g) || []).length;
  dire(st && st.statut === 'ok' && echecs >= 1 && echecs <= 2 && fs.readFileSync(FICHIER, 'utf8') === ancien && !fs.existsSync(FICHIER + '.tmp'),
    'D4 — disque plein pendant ~7 s de jeu (13 salons) : ' + echecs + ' ligne(s) « Salons non écrits » au journal, serveur en marche, ancienne sauvegarde intacte, aucun provisoire');
  nombreux.forEach(fermer); [s, s2, s3].forEach(fermer);
  await arreter(p, 'SIGKILL');
  effacer();

  /* ---- 9. permissions insuffisantes : serveur lancé sous nobody ---- */
  const NOBODY = 65534;
  fs.writeFileSync(FICHIER, JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now(), salons: [] }), { mode: 0o600 });   /* à root, illisible pour nobody */
  p = await lancer({}, { uid: NOBODY });
  st = await sante(PORT);
  s = await salon();
  await coup(s, s.e.partie.trait, 4);
  await pause(800);
  st = await sante(PORT);
  dire(st && st.statut === 'ok' && /illisible \(EACCES\)/.test(p.journal) && /Salons non écrits.*EACCES/.test(p.journal),
    'D4 — permissions insuffisantes (dossier et fichier à root, serveur sous nobody) : lecture et écriture refusées, journalisées (' + ((p.journal.split('\n').find((l) => /non écrits/.test(l))) || 'rien') + '), le serveur continue');
  fermer(s);
  await arreter(p, 'SIGKILL');
  effacer();

  /* ---- 10. boucle de pannes au démarrage : un état qui fait tomber le serveur ---- */
  const etatM = { largeur: 3, hauteur: 3, align: 3, cases: [0, 0, 0, 0, 0, 0, 0, 0, 0], trait: 1, coups: [], fini: 0, ligne: [] };
  const fatal = { code: 'PANNE2', ip: '10.0.0.1', ouvertLe: Date.now(), complete: true, jeu: 'morpion', options: { grille: '3' },
    joueurs: [{ place: 1, nom: 'essai-panne-relue', jeton: 'p'.repeat(32) }, { place: 2, nom: 'B', jeton: 'q'.repeat(32) }],
    ouvreur: 1, score: { 1: 0, 2: 0, nulles: 0 }, etat: etatM, manche: 1, touche: Date.now() };
  fs.writeFileSync(FICHIER, JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now(), salons: [fatal] }), { mode: 0o600 });
  const sorties = [];
  for (let k = 0; k < 3; k++) {
    const q = await lancer({ JEUX_ESSAI: '1' }, { sortieAttendue: true });
    /* sans panne au bout de 3 s, le serveur a tenu : on l'arrête et on le note */
    sorties.push(await Promise.race([q.fini, pause(3000).then(() => { q.kill('SIGKILL'); return 'tenu'; })]));
  }
  p = await lancer({ JEUX_ESSAI: '1' });
  await pause(4000);
  st = await sante(PORT);
  dire(sorties.every((x) => x === 1) && st && st.statut === 'ok' && st.salons === 0 && /mise de côté/.test(p.journal) && mode(ECARTEE) === '600' && /PANNE2/.test(fs.readFileSync(ECARTEE, 'utf8')),
    'D4 — état qui fait tomber le serveur : trois démarrages ratés (sorties ' + sorties.join(', ') + '), le quatrième met la sauvegarde de côté (' + mode(ECARTEE) + ') et tient (' + (st ? st.salons + ' salon, depuis ' + st.depuis + ' s' : 'ne répond pas') + ')');
  await arreter(p);
  effacer();
  /* … tandis que des redémarrages rapides mais propres ne mettent rien de côté */
  p = await lancer({});
  s = await salon();
  for (let k = 0; k < 4; k++) { await arreter(p); p = await lancer({}); }
  e = await retrouver(s);
  dire(e && !fs.existsSync(ECARTEE), 'D4 — quatre redémarrages propres rapprochés (sans attendre la stabilité) : rien n’est mis de côté, salon retrouvé');
  /* Limite assumée : trois arrêts brutaux de suite avant la stabilité (ici
     60 s ramenées à 10 s) ressemblent à une boucle de pannes ; la sauvegarde
     est mise de côté, mais elle se restaure en la renommant. */
  await arreter(p);
  for (let k = 0; k < 3; k++) { p = await lancer({ JEUX_SAUVEGARDE_STABLE_MS: '10000' }); await pause(300); await arreter(p, 'SIGKILL'); }
  p = await lancer({ JEUX_SAUVEGARDE_STABLE_MS: '10000' });
  const miseDeCote = fs.existsSync(ECARTEE);
  await arreter(p);
  if (miseDeCote) fs.renameSync(ECARTEE, FICHIER);
  p = await lancer({});
  e = await retrouver(s);
  dire(miseDeCote && e, 'D4 — limite : trois SIGKILL de suite avant la stabilité mettent la sauvegarde de côté (' + (miseDeCote ? 'oui' : 'non') + ') ; renommée, elle est relue et le salon retrouvé (' + (e ? 'oui' : 'non') + ')');
  fermer(s);
  await arreter(p, 'SIGKILL');

  fs.rmSync(TMP, { recursive: true, force: true });
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); lances.forEach((p) => { try { p.kill('SIGKILL'); } catch (x) {} }); process.exit(2); });
