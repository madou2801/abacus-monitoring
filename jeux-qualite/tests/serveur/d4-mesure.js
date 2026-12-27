/*
 * D4 — mesure du coût de l'écriture périodique des salons : CPU, mémoire et
 * disque du serveur, avec 100 puis 1 000 salons actifs (deux joueurs chacun,
 * un coup par salon toutes les deux secondes environ), sauvegarde activée
 * puis désactivée pour comparer. Ce n'est pas un banc de recette (il n'est
 * pas dans tout.js) : il imprime des mesures.
 *
 *   node jeux-qualite/tests/serveur/d4-mesure.js [durée en s, 30 par défaut]
 *
 * Lance ses propres instances du serveur (port 3954).
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { connecter, lancer, arreter, attendre, pause } = require('./ws2');
const PORT = 3954;
const DUREE = Number(process.argv[2] || 30) * 1000;
const TIC = Number(require('child_process').execSync('getconf CLK_TCK').toString()) || 100;   /* tics d'horloge par seconde */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jeux-d4m-'));
const FICHIER = path.join(TMP, 'salons.json');

function stat(pid) {
  const s = fs.readFileSync('/proc/' + pid + '/stat', 'utf8').split(') ')[1].split(' ');
  const rss = Number((fs.readFileSync('/proc/' + pid + '/status', 'utf8').match(/VmRSS:\s+(\d+)/) || [])[1]) / 1024;
  return { cpu: (Number(s[11]) + Number(s[12])) / TIC, rss };
}

async function mesurer(n, avecSauvegarde) {
  try { fs.unlinkSync(FICHIER); } catch (e) {}
  const env = { JEUX_MAX_CONNEXIONS: '3000', JEUX_MAX_SALONS: '3000', JEUX_MAX_SALONS_PAR_IP: '3000', JEUX_MAX_CONNEXIONS_PAR_IP: '3000', JEUX_MAX_MESSAGES_FENETRE: '100000', JEUX_ESSAI: '1' };
  if (avecSauvegarde) env.JEUX_SAUVEGARDE = FICHIER;
  const srv = await lancer(PORT, env);
  const salons = [];
  for (let k = 0; k < n; k++) {
    const a = await connecter(PORT), b = await connecter(PORT);
    a.json({ type: 'creer', jeu: 'morpion', options: { grille: '11' }, nom: 'A' + k });
    const sa = await attendre(a, 'salon', 5000);
    b.json({ type: 'rejoindre', jeu: 'morpion', code: sa.code, nom: 'B' + k });
    await attendre(b, 'salon', 5000);
    const e = await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].present, 5000);
    salons.push({ a, b, sa, e, place: { [sa.place]: a, [3 - sa.place]: b } });
  }
  await pause(6000);                       /* les écritures de la mise en place sont passées */
  const journalAvant = srv.journal.length;
  const d0 = stat(srv.pid), t0 = Date.now();
  let coups = 0, refus = 0;
  /* Chaque salon joue un coup toutes les ~2 s ; une manche finie repart par une revanche. */
  const boucles = salons.map(async (s, k) => {
    await pause((k * 2000) / n);
    let libre = 0;
    while (Date.now() - t0 < DUREE) {
      const c = s.place[s.e.partie.trait];
      const m0 = s.e.manche, n0 = s.e.partie.coups, rev = !!s.e.partie.fini;
      if (rev) c.json({ type: 'nouvelle', manche: m0 });
      else {
        while (s.e.partie.cases[libre]) libre = (libre + 1) % s.e.partie.cases.length;
        c.json({ type: 'coup', coup: libre, manche: m0, numero: n0 });
      }
      /* la réponse à CE message : les états diffusés avant peuvent encore être en route */
      const r = await attendre(c, (m) => m.type === 'erreur' || (m.type === 'etat' && (rev ? m.manche === m0 + 1 : m.manche === m0 && m.partie.coups === n0 + 1)), 5000);
      if (r && r.type === 'etat') { if (r.manche !== s.e.manche) libre = 0; s.e = r; coups++; } else refus++;
      await pause(2000);
    }
  });
  await Promise.all(boucles);
  const d1 = stat(srv.pid), duree = (Date.now() - t0) / 1000;
  const lignes = srv.journal.slice(journalAvant).split('\n').filter((l) => /salon\(s\) écrit\(s\)/.test(l));
  const ms = lignes.map((l) => Number((l.match(/([\d.]+) ms\)/) || [])[1])).filter((x) => x >= 0).sort((x, y) => x - y);
  const octets = lignes.map((l) => Number((l.match(/\((\d+) octets/) || [])[1])).filter((x) => x > 0);
  const taille = fs.existsSync(FICHIER) ? fs.statSync(FICHIER).size : 0;
  console.log((avecSauvegarde ? 'avec' : 'sans') + ' sauvegarde, ' + n + ' salons, ' + duree.toFixed(0) + ' s : ' +
    'CPU ' + (100 * (d1.cpu - d0.cpu) / duree).toFixed(1) + ' % d’un cœur, RSS ' + d1.rss.toFixed(0) + ' Mo, ' + coups + ' coups (' + refus + ' refus)' +
    (avecSauvegarde ? ', ' + lignes.length + ' écritures, durée médiane ' + (ms[Math.floor(ms.length / 2)] || 0).toFixed(2) + ' ms, max ' + (ms[ms.length - 1] || 0).toFixed(2) + ' ms, ' +
      (octets.length ? Math.round(octets[octets.length - 1] / 1024) : 0) + ' Kio par écriture, fichier ' + Math.round(taille / 1024) + ' Kio, ' +
      ((octets.reduce((x, y) => x + y, 0) / duree) / 1024).toFixed(0) + ' Kio/s écrits' : ''));
  salons.forEach((s) => { s.a.fin(); s.b.fin(); });
  await arreter(srv, 'SIGKILL');
  await pause(500);
}

(async () => {
  for (const n of [100, 1000]) {
    await mesurer(n, false);
    await mesurer(n, true);
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('MESURE EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
