/*
 * Sauvegarde des salons (point 4 du propriétaire) : fichier hors des dossiers
 * servis, droits 600, écriture atomique, fichiers abîmés et disque plein
 * journalisés sans empêcher le démarrage, salons expirés non repris, pas de
 * point compté deux fois.
 *
 *   node jeux-qualite/tests/serveur/q5-sauvegarde.js
 *
 * Lance ses propres instances du serveur (port 3941 ; ne pas lancer en même
 * temps que q1-protocole.js). Le disque plein est simulé par « ulimit -f » :
 * le noyau refuse d'écrire au-delà (EFBIG), comme il refuserait ENOSPC.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { connecter, attendre, sante, get, pause, SERVEUR, compteur } = require('./ws2');
const PORT = 3941;
const { dire, finir } = compteur();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jeux-q5-'));
const RACINE = path.join(TMP, 'racine');
for (const d of ['site', 'morpion']) { fs.mkdirSync(path.join(RACINE, d), { recursive: true }); fs.writeFileSync(path.join(RACINE, d, 'index.html'), '<p>' + d + '</p>'); }
const FICHIER = path.join(RACINE, 'salons.json');

/* Ce banc enchaîne des démarrages arrêtés par SIGKILL : le compteur de
   démarrages ratés (D4, banc d4-persistance.js) mettrait ses fichiers d'essai
   de côté avant qu'ils soient lus. Son plafond est relevé ici. */
function lancer(env, ulimit) {
  const e = Object.assign({}, process.env, { JEUX_PORT: String(PORT), JEUX_RACINE: RACINE, JEUX_SAUVEGARDE: FICHIER, JEUX_MAX_DEMARRAGES_RATES: '99' }, env || {});
  const p = ulimit
    ? spawn('bash', ['-c', 'ulimit -f ' + ulimit + '; exec "$0" "$1"', process.execPath, SERVEUR], { env: e, stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(process.execPath, [SERVEUR], { env: e, stdio: ['ignore', 'pipe', 'pipe'] });
  p.journal = ''; p.stdout.on('data', (d) => { p.journal += d; }); p.stderr.on('data', (d) => { p.journal += d; });
  p.fini = new Promise((r) => p.on('exit', (code) => r(code)));
  return new Promise((res, rej) => { const t = setInterval(() => { if (/l'écoute/.test(p.journal)) { clearInterval(t); res(p); } }, 20); p.on('exit', () => { clearInterval(t); rej(new Error(p.journal)); }); });
}
const arreter = async (p, signal) => { if (p.exitCode === null && !p.signalCode) p.kill(signal || 'SIGTERM'); return p.fini; };
const ecrire = (o, mode) => fs.writeFileSync(FICHIER, typeof o === 'string' ? o : JSON.stringify(o), { mode: mode || 0o600 });
const etatMorpion = () => ({ largeur: 3, hauteur: 3, align: 3, cases: [0, 0, 0, 0, 0, 0, 0, 0, 0], trait: 1, coups: [], fini: 0, ligne: [] });
const salonFichier = (code, o) => Object.assign({ code, ip: '10.0.0.1', ouvertLe: Date.now(), complete: true, jeu: 'morpion', options: { grille: '3' },
  joueurs: [{ place: 1, nom: 'A', jeton: code.toLowerCase().padEnd(32, 'a') }, { place: 2, nom: 'B', jeton: code.toLowerCase().padEnd(32, 'b') }],
  ouvreur: 1, score: { 1: 0, 2: 0, nulles: 0 }, etat: etatMorpion(), manche: 1 }, o || {});
const repris = (p) => { const m = p.journal.match(/(\d+) salon\(s\) repris/); return m ? Number(m[1]) : null; };

async function partie(nbSalons) {
  const out = [];
  for (let k = 0; k < nbSalons; k++) {
    const a = await connecter(PORT, '127.0.0.1', { 'X-Real-IP': '10.9.' + k + '.1' });
    a.json({ type: 'creer', jeu: 'morpion', nom: 'Joueuse ' + k });
    const s = await attendre(a, 'salon');
    const b = await connecter(PORT, '127.0.0.1', { 'X-Real-IP': '10.9.' + k + '.2' });
    b.json({ type: 'rejoindre', jeu: 'morpion', code: s.code, nom: 'Joueur ' + k });
    await attendre(b, 'salon');
    out.push({ a, b, s });
  }
  return out;
}

(async () => {
  /* ---- 1. fichier dans un dossier servi : refusé, journalisé ---- */
  for (const [nom, chemin] of [['dans /site/', path.join(RACINE, 'site', 'salons.json')], ['par « .. »', path.join(RACINE, 'morpion', '..', 'site', 'x.json')]]) {
    fs.writeFileSync(chemin, JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now(), salons: [salonFichier('PUBL')] }));
    const p = await lancer({ JEUX_SAUVEGARDE: chemin });
    const c = await connecter(PORT); c.json({ type: 'creer', jeu: 'morpion' }); await attendre(c, 'salon');
    await arreter(p);
    const lu = JSON.parse(fs.readFileSync(chemin, 'utf8'));
    dire(/Sauvegarde des salons désactivée/.test(p.journal) && lu.salons.length === 1 && lu.salons[0].code === 'PUBL' && !/repris/.test(p.journal) && !fs.existsSync(chemin + '.tmp'),
      'sauvegarde ' + nom + ' : refusée et journalisée, ni relue ni réécrite (' + (p.journal.split('\n').find((l) => /Sauvegarde/.test(l)) || 'rien au journal') + ')');
    fs.unlinkSync(chemin);
  }
  fs.symlinkSync(path.join(RACINE, 'site'), path.join(TMP, 'lien'));
  let p = await lancer({ JEUX_SAUVEGARDE: path.join(TMP, 'lien', 's.json') });
  await arreter(p);
  dire(/Sauvegarde des salons désactivée/.test(p.journal) && !fs.existsSync(path.join(RACINE, 'site', 's.json')), 'sauvegarde par un lien symbolique vers /site/ : refusée aussi');
  const servi = await (async () => { const q = await lancer({}); const r = await get(PORT, '/salons.json'); const r2 = await get(PORT, '/site/../salons.json'); await arreter(q); return [r.code, r2.code]; })();
  dire(servi[0] === 404 && servi[1] === 404, 'le fichier par défaut (à la racine, hors des dossiers servis) n’est pas servi : ' + servi.join(', '));

  /* ---- 2. droits 600, écriture atomique, fichier provisoire ---- */
  try { fs.unlinkSync(FICHIER); } catch (e) {}
  fs.writeFileSync(FICHIER + '.tmp', 'reste d’une écriture interrompue, lisible par tous', { mode: 0o644 });
  fs.chmodSync(FICHIER + '.tmp', 0o644);
  p = await lancer({});
  const tmpEfface = !fs.existsSync(FICHIER + '.tmp');
  let jeu = await partie(1);
  /* D4 : la création et l'arrivée du second joueur sont écrites aussitôt
     (transitions), et une écriture efface d'abord tout provisoire : on la
     laisse passer avant d'en planter un, sinon elle l'effacerait sous nos yeux. */
  await pause(600);
  fs.writeFileSync(FICHIER + '.tmp', 'reste', { mode: 0o644 }); fs.chmodSync(FICHIER + '.tmp', 0o644);
  await arreter(p);
  let mode = fs.existsSync(FICHIER) ? (fs.statSync(FICHIER).mode & 0o777) : null;
  dire(tmpEfface, 'un fichier provisoire laissé par une écriture interrompue (il porte des jetons) est effacé au démarrage');
  dire(mode === 0o600 && !fs.existsSync(FICHIER + '.tmp'), 'écrit en mode ' + (mode === null ? '(absent)' : mode.toString(8)) + ' même si un provisoire en 644 traînait, et sans provisoire restant');
  jeu.forEach((x) => { x.a.fin(); x.b.fin(); });
  const src = fs.readFileSync(SERVEUR, 'utf8');
  const fn = (src.match(/function ecrireSalons\(\)[\s\S]*?\n}/) || [''])[0];
  dire(/openSync\(provisoire, 'wx', 0o600\)/.test(fn) && /fsyncSync/.test(fn) && fn.indexOf('fsyncSync') < fn.indexOf('renameSync(provisoire, SAUVEGARDE)'),
    '(lu) écriture atomique : provisoire créé neuf (wx, 600), synchronisé sur disque, puis renommé');

  /* ---- 3. fichiers abîmés : journalisés, démarrage quand même ---- */
  const valide = JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now(), salons: [salonFichier('TRNQ')] });
  const cas = [
    ['tronqué', valide.slice(0, Math.floor(valide.length / 2)), /illisible/],
    ['vide', '', /illisible/],
    ['binaire', Buffer.from([0xff, 0xfe, 0, 1, 2, 3]).toString('latin1'), /illisible/],
    ['d’une autre version', JSON.stringify({ version: 99, protocole: 9, ecritLe: Date.now(), salons: [salonFichier('VERS')] }), /autre version/],
    ['trop ancien', JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now() - 3 * 3600e3, salons: [salonFichier('VIEU')] }), /trop ancienne/]
  ];
  for (const [nom, contenu, motif] of cas) {
    ecrire(contenu);
    p = await lancer({});
    const s = await sante(PORT);
    dire(s && s.statut === 'ok' && s.salons === 0 && motif.test(p.journal), 'fichier ' + nom + ' : journalisé (' + ((p.journal.split('\n').find((l) => motif.test(l))) || 'rien') + '), le serveur démarre sans salon');
    await arreter(p, 'SIGKILL');
  }

  /* ---- 4. disque plein pendant l'écriture ---- */
  /* D4 : le serveur écrit aussi en cours de jeu. Avec un seul salon dans
     l'ancienne sauvegarde, les premières écritures (deux salons, moins
     d'1 Kio) réussissaient légitimement et remplaçaient le fichier. Trois
     salons (plus d'1 Kio), relus au démarrage : toute écriture échoue. */
  ecrire(JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now(), salons: ['TRNQ', 'TRN2', 'TRN3'].map((c) => salonFichier(c)) }));
  const ancien = fs.readFileSync(FICHIER, 'utf8');
  p = await lancer({}, 1);                       /* 1 Kio au plus par fichier écrit */
  fs.writeFileSync(FICHIER, ancien);             /* (le démarrage ne consomme plus le fichier depuis D4 ; le remettre ne change rien) */
  jeu = await partie(12);                        /* ~3 Kio de salons à écrire */
  const temoin = jeu[0].a;
  const code = await arreter(p);
  const f = await attendre(temoin, () => false, 1500);
  dire(/Salons non écrits/.test(p.journal) && code === 0 && f && f.ferme === 1012,
    'disque plein à l’arrêt : journalisé (' + ((p.journal.split('\n').find((l) => /non écrits/.test(l))) || 'rien') + '), joueurs prévenus (' + (f && f.ferme) + '), sortie ' + code);
  dire(fs.readFileSync(FICHIER, 'utf8') === ancien && !fs.existsSync(FICHIER + '.tmp'), 'disque plein : l’ancienne sauvegarde est intacte et le provisoire partiel est effacé');
  jeu.forEach((x) => { x.a.fin(); x.b.fin(); });
  try { fs.unlinkSync(FICHIER); } catch (e) {}
  p = await lancer({});
  dire((await sante(PORT)).statut === 'ok', 'disque plein : le serveur redémarre ensuite normalement');
  await arreter(p, 'SIGKILL');

  /* ---- 5. salons expirés non repris ---- */
  const h = 3600e3, maintenant = Date.now();
  ecrire({ version: 1, protocole: 1, ecritLe: maintenant - 60e3, salons: [
    salonFichier('FRAI', { touche: maintenant - 60e3 }),
    salonFichier('INAC', { touche: maintenant - 2.5 * h, ouvertLe: maintenant - 3 * h }),
    salonFichier('ORPH', { complete: false, joueurs: [{ place: 1, nom: 'Seul', jeton: 'o'.repeat(32) }], ouvertLe: maintenant - 20 * 60e3, touche: maintenant - 20 * 60e3 })
  ] });
  p = await lancer({});
  const ok = [];
  for (const code of ['FRAI', 'INAC', 'ORPH']) {
    const c = await connecter(PORT);
    c.json({ type: 'reprendre', jeu: 'morpion', code, jeton: code === 'ORPH' ? 'o'.repeat(32) : code.toLowerCase().padEnd(32, 'a') });
    const r = await attendre(c, 'salon'); ok.push(code + '=' + (r && (r.type === 'salon' ? 'repris' : r.code))); c.fin();
  }
  dire(ok.join(' ') === 'FRAI=repris INAC=REPRISE_IMPOSSIBLE ORPH=REPRISE_IMPOSSIBLE', 'salon expiré (2 h 30 sans un mot) et salon orphelin (20 min, jamais complet) ne sont pas repris ; le salon récent l’est : ' + ok.join(' '));
  await arreter(p, 'SIGKILL');

  /* ---- 6. une manche finie avant l'arrêt n'est pas recomptée ---- */
  try { fs.unlinkSync(FICHIER); } catch (e) {}
  p = await lancer({});
  [jeu] = await partie(1);
  const { a, b, s } = jeu;
  let e = await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].present);
  const [x, o] = e.partie.trait === 1 ? [a, b] : [b, a];
  const coups = [[x, 0], [o, 3], [x, 1], [o, 4], [x, 2]];
  for (const [k, [qui, cs]] of coups.entries()) { qui.json({ type: 'coup', coup: cs, manche: 1, numero: k }); e = await attendre(a, (m) => m.type === 'etat' && m.partie.cases[cs] !== 0); }
  const scoreAvant = JSON.stringify(e.score);
  await arreter(p);
  p = await lancer({});
  const a2 = await connecter(PORT);
  a2.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton: s.jeton });
  await attendre(a2, 'salon');
  const e2 = await attendre(a2, 'etat');
  a2.json({ type: 'nouvelle', manche: e2 && e2.manche });
  const e3 = await attendre(a2, (m) => m.type === 'etat' && m.manche === e2.manche + 1);
  dire(e.partie.fini && e2 && JSON.stringify(e2.score) === scoreAvant && e2.partie.fini === e.partie.fini && e3 && JSON.stringify(e3.score) === scoreAvant,
    'manche gagnée avant l’arrêt : score ' + scoreAvant + ' avant, ' + (e2 && JSON.stringify(e2.score)) + ' à la reprise, ' + (e3 && JSON.stringify(e3.score)) + ' après la revanche — compté une fois');
  a.fin(); b.fin(); a2.fin();
  await arreter(p, 'SIGKILL');

  fs.rmSync(TMP, { recursive: true, force: true });
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
