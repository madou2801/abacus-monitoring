/*
 * Un redémarrage demandé (déploiement) ne doit pas effacer les parties.
 *
 *   node jeux-qualite/tests/serveur/redemarrage.js
 *
 * Lance, arrête et relance sa propre instance du serveur (port 3945).
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { connecter } = require('./ws2');
const PORT = 3945;
const FICHIER = path.join(os.tmpdir(), 'jeux-essai-salons-' + process.pid + '.json');
let ko = 0;
const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const attendre = async (c, predicat, ms = 2000, max = 12) => {
  for (let i = 0; i < max; i++) {
    const t = await c.prochaine(ms);
    if (!t) return null;
    if (t.op === 0x8) return { ferme: true, code: t.charge.length >= 2 ? t.charge.readUInt16BE(0) : null };
    if (t.op !== 0x1) continue;
    let m; try { m = JSON.parse(t.charge.toString('utf8')); } catch (e) { continue; }
    if (predicat(m)) return m;
  }
  return null;
};
function lancer(env) {
  return new Promise((res) => {
    const p = spawn(process.execPath, [path.resolve(__dirname, '../../../jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT), JEUX_SAUVEGARDE: FICHIER }, env || {}), stdio: ['ignore', 'pipe', 'pipe'] });
    p.journal = ''; p.stdout.on('data', (d) => { p.journal += d; if (/l'écoute/.test(p.journal)) res(p); }); p.stderr.on('data', (d) => { p.journal += d; });
  });
}
const arreter = (p, signal) => new Promise((res) => { p.on('exit', res); p.kill(signal || 'SIGTERM'); });

(async () => {
  try { fs.unlinkSync(FICHIER); } catch (e) {}
  let srv = await lancer();
  const a = await connecter(PORT), b = await connecter(PORT);
  a.json({ type: 'creer', jeu: 'morpion', options: { grille: '3' }, nom: 'Alice' });
  const sa = await attendre(a, (m) => m.type === 'salon');
  b.json({ type: 'rejoindre', jeu: 'morpion', code: sa.code, nom: 'Bob' });
  const sb = await attendre(b, (m) => m.type === 'salon');
  let e = await attendre(a, (m) => m.type === 'etat' && m.joueurs && m.joueurs.length === 2);
  a.json({ type: 'coup', coup: 4, manche: e.manche, numero: 0 }); await attendre(b, (m) => m.type === 'etat' && m.partie && m.partie.coups === 1);
  b.json({ type: 'coup', coup: 0, manche: e.manche, numero: 1 }); e = await attendre(a, (m) => m.type === 'etat' && m.partie && m.partie.coups === 2);
  dire(!!e, '(témoin) deux coups joués avant le redémarrage');

  await arreter(srv, 'SIGTERM');
  const fa = await attendre(a, (m) => false, 1500);
  dire(fa && fa.ferme && fa.code === 1012, 'les joueurs sont prévenus du redémarrage (fermeture ' + (fa && fa.code) + ')');
  let existe = fs.existsSync(FICHIER);
  dire(existe, 'S4 — à l’arrêt demandé, les salons sont écrits sur disque');
  if (existe) dire((fs.statSync(FICHIER).mode & 0o077) === 0, 'S4 — le fichier (il contient les jetons) n’est lisible que par son propriétaire (mode ' + (fs.statSync(FICHIER).mode & 0o777).toString(8) + ')');

  srv = await lancer();
  const a2 = await connecter(PORT), b2 = await connecter(PORT);
  a2.json({ type: 'reprendre', jeu: 'morpion', code: sa.code, jeton: sa.jeton });
  const ra = await attendre(a2, (m) => m.type === 'salon' || m.type === 'erreur');
  dire(ra && ra.type === 'salon' && ra.place === 1, 'S4 — après redémarrage, Alice reprend sa place (' + (ra && (ra.code || ra.type)) + ')');
  const ea = await attendre(a2, (m) => m.type === 'etat');
  dire(ea && ea.partie && ea.partie.coups === 2 && ea.partie.cases[4] === 1 && ea.partie.cases[0] === 2 && ea.manche === e.manche, 'S4 — la partie est là où elle en était (' + (ea && ea.partie && ea.partie.coups) + ' coups, manche ' + (ea && ea.manche) + ')');
  b2.json({ type: 'reprendre', jeu: 'morpion', code: sa.code, jeton: sb.jeton });
  const rb = await attendre(b2, (m) => m.type === 'salon' || m.type === 'erreur');
  dire(rb && rb.type === 'salon' && rb.place === 2, 'S4 — Bob aussi');
  a2.json({ type: 'coup', coup: 8, manche: ea && ea.manche, numero: 2 });
  const suite = await attendre(b2, (m) => m.type === 'etat' && m.partie && m.partie.coups === 3);
  dire(!!suite, 'S4 — et la partie continue');
  /* D4 : ce contrôle disait « le fichier est consommé au démarrage : il ne
     resservira pas par erreur ». Avec l'écriture périodique, le fichier n'est
     plus effacé : il est tenu à jour, et c'est cela qui empêche de resservir
     un état dépassé. On vérifie donc qu'il reflète le coup joué après la reprise. */
  await pause(5600);
  let relu = null; try { relu = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); } catch (x) {}
  const salonRelu = relu && relu.salons.find((x) => x.code === sa.code);
  dire(salonRelu && salonRelu.etat.coups.length === 3, 'S4 — le fichier ne resservira pas un état dépassé : il est réécrit à jour après la reprise (' + (salonRelu ? salonRelu.etat.coups.length + ' coups' : 'absent') + ')');
  a2.fin(); b2.fin();

  /* une panne n'écrit rien : l'état n'est plus fiable */
  await arreter(srv, 'SIGTERM'); try { fs.unlinkSync(FICHIER); } catch (x) {}
  srv = await lancer({ JEUX_ESSAI: '1' });
  const c = await connecter(PORT);
  c.json({ type: 'creer', jeu: 'morpion', nom: 'Chloé' }); const sc = await attendre(c, (m) => m.type === 'salon');
  /* D4 : la création est écrite (transition) ; ce contrôle disait « rien
     n'est écrit » et vérifie désormais que rien n'est écrit APRÈS la panne :
     l'arrivée d'un second joueur, juste avant, ne doit pas atteindre le disque. */
  await pause(500);
  const avantPanne = fs.existsSync(FICHIER) ? fs.readFileSync(FICHIER, 'utf8') : null;
  const c2 = await connecter(PORT);
  c2.json({ type: 'rejoindre', jeu: 'morpion', code: sc.code, nom: 'Dina' }); await attendre(c2, (m) => m.type === 'salon');
  const sorti = new Promise((res) => srv.on('exit', res));
  c.json({ type: 'essai-panne' });
  await sorti;
  const apresPanne = fs.existsSync(FICHIER) ? fs.readFileSync(FICHIER, 'utf8') : null;
  dire(avantPanne !== null && apresPanne === avantPanne && !/Dina/.test(apresPanne), 'S4 — après une exception non rattrapée, rien n’est écrit : la sauvegarde reste celle d’avant la panne (sans le joueur arrivé juste avant)');
  c2.fin();

  /* un fichier abîmé ou étranger n'empêche pas de démarrer */
  fs.writeFileSync(FICHIER, '{"version":1,"salons":[{"code":"AAAA","jeu":"inconnu"},{"code":"__proto__"},42], "x":');
  srv = await lancer();
  const d = await connecter(PORT);
  d.json({ type: 'creer', jeu: 'morpion', nom: 'Dan' });
  dire(!!(await attendre(d, (m) => m.type === 'salon')), 'S4 — fichier illisible : le serveur démarre quand même, sans salon');
  /* D4 : la création de Dan est écrite aussitôt (transition) ; on la laisse
     passer avant de poser le fichier invalide, sinon elle l'écraserait. */
  await pause(400);
  fs.writeFileSync(FICHIER, JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now(), salons: [{ code: 'AAAA', jeu: 'inconnu' }, { code: '__proto__', jeu: 'morpion' }, 42, null] }));
  await arreter(srv, 'SIGKILL');
  /* Après la panne et ce SIGKILL, deux démarrages de suite n'ont pas atteint
     la stabilité : le compteur de D4 mettrait le fichier de côté en bloc. On
     relève le plafond ici pour vérifier ce que ce contrôle vise : l'examen
     des salons un par un. */
  srv = await lancer({ JEUX_MAX_DEMARRAGES_RATES: '99' });
  const s = await new Promise((res) => require('http').get('http://127.0.0.1:' + PORT + '/sante', (r) => { let t = ''; r.on('data', (x) => { t += x; }); r.on('end', () => res(JSON.parse(t))); }));
  dire(s.salons === 0, 'S4 — salons invalides du fichier écartés un par un (' + s.salons + ' repris)');
  d.fin(); c.fin(); a.fin(); b.fin();
  await arreter(srv, 'SIGKILL');
  for (const f of [FICHIER, FICHIER + '.demarrages', FICHIER + '.ecartee']) { try { fs.unlinkSync(f); } catch (x) {} }
  console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
  process.exit(ko ? 1 : 0);
})();
