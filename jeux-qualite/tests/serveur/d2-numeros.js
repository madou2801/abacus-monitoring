/*
 * D2 — numéro de manche et numéro de coup obligatoires. Pour chacun des trois
 * jeux à distance (morpion, puissance 4, bataille navale) :
 *   - un coup sans « numero » ou sans « manche » est refusé (MESSAGE_INCOMPLET)
 *     et n'est pas appliqué ;
 *   - un coup renvoyé après une reconnexion (reprise) n'est pas appliqué deux
 *     fois (PERIME) ;
 *   - un coup d'une manche précédente ne touche pas la nouvelle (PERIME) ;
 *   - un coup valide est accepté.
 * Aussi : « nouvelle » sans manche refusée, « nouvelle » en double refusée ;
 * à la bataille, la pose de flotte sans manche refusée, renvoyée après
 * reprise refusée, d'une manche précédente refusée.
 *
 *   node jeux-qualite/tests/serveur/d2-numeros.js
 *
 * Lance sa propre instance du serveur (port 3951).
 */
const { connecter, lancer, arreter, attendre, pause, compteur } = require('./ws2');
const PORT = 3951;
const { dire, finir } = compteur();
const ip = (a) => ({ 'X-Real-IP': a });
const repond = (c) => attendre(c, (m) => m.type === 'etat' || m.type === 'erreur');
const nature = (r) => r ? (r.type === 'etat' ? 'appliqué' : r.code || r.type) : 'rien';
/* Vide la file avant d'envoyer, pour lire la réponse à CE message. */
async function envoyer(c, m) { await pause(40); c.recues.splice(0); c.json(m); return repond(c); }
let n = 0;

async function paire(jeu, options) {
  n++;
  const a = await connecter(PORT, '127.0.0.1', ip('10.70.' + n + '.1'));
  a.json({ type: 'creer', jeu, options, nom: 'A' });
  const sa = await attendre(a, 'salon');
  const b = await connecter(PORT, '127.0.0.1', ip('10.70.' + n + '.2'));
  b.json({ type: 'rejoindre', jeu, code: sa.code, nom: 'B' });
  const sb = await attendre(b, 'salon');
  const e = await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].present);
  await attendre(b, 'etat');
  const p = { jeu, a, b, sa, sb, manche: e.manche, coups: 0, trait: e.partie.trait };
  p.qui = (place) => place === sa.place ? p.a : p.b;
  p.place = (c) => c === p.a ? sa.place : sb.place;
  return p;
}
/* Coup complet et valide ; met à jour le suivi de la paire. */
async function jouer(p, c, coup) {
  const r = await envoyer(c, { type: 'coup', coup, manche: p.manche, numero: p.coups });
  if (r && r.type === 'etat') { p.coups = r.partie.coups; p.trait = r.partie.trait; p.fini = r.partie.fini; p.manche = r.manche; }
  return r;
}
/* Coupure de c, puis reprise par une connexion neuve qui prend sa place. */
async function reprise(p, c) {
  const s = c === p.a ? p.sa : p.sb;
  c.fin();
  const neuve = await connecter(PORT, '127.0.0.1', ip('10.71.' + n + '.' + (c === p.a ? 1 : 2)));
  neuve.json({ type: 'reprendre', jeu: p.jeu, code: p.sa.code, jeton: s.jeton });
  await attendre(neuve, 'salon');
  const e = await attendre(neuve, 'etat');
  if (c === p.a) p.a = neuve; else p.b = neuve;
  return { neuve, e };
}

/* Les quatre contrôles communs ; « coupsGagnants » mène la manche à sa fin. */
async function suite(nom, p, premierCoup, coupsGagnants, autreCoup) {
  const premier = () => p.qui(p.trait);
  /* 1. sans numero, sans manche : refusés et non appliqués */
  let c = premier();
  const sansNumero = await envoyer(c, { type: 'coup', coup: premierCoup, manche: p.manche });
  const sansManche = await envoyer(c, { type: 'coup', coup: premierCoup, numero: p.coups });
  const ni = await envoyer(c, { type: 'coup', coup: premierCoup });
  const ok = await jouer(p, c, premierCoup);
  dire(sansNumero && sansNumero.code === 'MESSAGE_INCOMPLET' && sansManche && sansManche.code === 'MESSAGE_INCOMPLET' && ni && ni.code === 'MESSAGE_INCOMPLET' &&
    ok && ok.type === 'etat' && ok.partie.coups === 1,
    nom + ' — coup sans numéro (' + nature(sansNumero) + '), sans manche (' + nature(sansManche) + '), sans les deux (' + nature(ni) + ') : refusés et non appliqués ; le coup valide ensuite est le premier (coups = ' + (ok && ok.partie && ok.partie.coups) + ')');

  /* 2. renvoi après reconnexion : jamais appliqué deux fois */
  const numeroEnvoye = 0;
  const { neuve, e } = await reprise(p, c);
  const renvoi = await envoyer(neuve, { type: 'coup', coup: premierCoup, manche: p.manche, numero: numeroEnvoye });
  dire(e && e.partie.coups === 1 && renvoi && renvoi.code === 'PERIME',
    nom + ' — coup renvoyé après reconnexion (même manche, même numéro) : ' + nature(renvoi) + ', l’état repris montrait déjà ' + (e && e.partie.coups) + ' coup');
  /* l'adversaire joue, puis le renvoi revient quand c'est de nouveau le tour de son auteur */
  await jouer(p, p.qui(p.trait), autreCoup);
  const tardif = await envoyer(neuve, { type: 'coup', coup: premierCoup, manche: p.manche, numero: numeroEnvoye });
  dire(p.qui(p.trait) === neuve && tardif && tardif.code === 'PERIME',
    nom + ' — même renvoi arrivé quand c’est de nouveau son tour : ' + nature(tardif));

  /* 3. fin de manche, revanche ; un coup et une revanche de l'ancienne manche sont refusés */
  for (const [place, coup] of coupsGagnants(p)) {
    const r = await jouer(p, p.qui(place), coup);
    if (!r || r.type !== 'etat') { dire(false, nom + ' — (témoin) coup ' + coup + ' refusé : ' + nature(r) + ' ' + (r && r.message)); break; }
  }
  const ancienne = p.manche;
  const sansManche2 = await envoyer(p.a, { type: 'nouvelle' });
  const rev = await envoyer(p.a, { type: 'nouvelle', manche: ancienne });
  if (rev && rev.type === 'etat') { p.manche = rev.manche; p.coups = 0; p.trait = rev.partie.trait; p.fini = 0; }
  const revDouble = await envoyer(p.b, { type: 'nouvelle', manche: ancienne });
  dire(p.fini === 0 && sansManche2 && sansManche2.code === 'MESSAGE_INCOMPLET' && rev && rev.type === 'etat' && rev.manche === ancienne + 1 && revDouble && revDouble.code === 'PERIME',
    nom + ' — manche ' + ancienne + ' finie : revanche sans manche ' + nature(sansManche2) + ', revanche ' + nature(rev) + ' (manche ' + (rev && rev.manche) + '), la même revanche en double ' + nature(revDouble));
  return ancienne;
}

async function anciennes(nom, p, ancienne, coup) {
  const c = p.qui(p.trait);
  const vieux = await envoyer(c, { type: 'coup', coup, manche: ancienne, numero: 0 });
  const bon = await jouer(p, c, coup);
  dire(vieux && vieux.code === 'PERIME' && bon && bon.type === 'etat' && bon.partie.coups === 1 && bon.manche === ancienne + 1,
    nom + ' — coup de l’ancienne manche (manche ' + ancienne + ', numéro 0) dans la nouvelle : ' + nature(vieux) + ' ; le même avec la bonne manche : ' + nature(bon));
}

const HAUT = [{ cle: 'croiseur', depart: 0, sens: 'h' }, { cle: 'contre-torpilleur', depart: 8, sens: 'h' }, { cle: 'sous-marin', depart: 16, sens: 'h' }, { cle: 'torpilleur', depart: 24, sens: 'h' }];
const CASES_HAUT = [0, 1, 2, 3, 8, 9, 10, 16, 17, 18, 24, 25];
const EAU = [63, 62, 61, 60, 59, 58, 57, 56, 55, 54, 53, 52, 51, 50, 49, 48];

(async () => {
  const srv = await lancer(PORT, {});

  /* ---- morpion ---- */
  let p = await paire('morpion', { grille: '3' });
  let ancienne = await suite('morpion', p, 4, (q) => {
    /* X a 4 ; O a 0 ; X joue 3 puis 5 (ligne du milieu), O joue 8 entre-temps */
    const x = q.trait === q.place(q.a) ? q.place(q.a) : q.place(q.b);
    return [[x, 3], [3 - x, 8], [x, 5]];
  }, 0);
  await anciennes('morpion', p, ancienne, 4);
  [p.a, p.b].forEach((x) => x.fin());

  /* ---- puissance 4 ---- */
  p = await paire('puissance4', { grille: '7x6' });
  ancienne = await suite('puissance 4', p, 3, (q) => {
    const x = q.trait;
    return [[x, 3], [3 - x, 0], [x, 3], [3 - x, 0], [x, 3]];   /* 3 déjà joué une fois : quatre en colonne */
  }, 0);
  await anciennes('puissance 4', p, ancienne, 3);
  [p.a, p.b].forEach((x) => x.fin());

  /* ---- bataille : la pose, puis les tirs ---- */
  p = await paire('bataille', { mer: '8' });
  const poseSansManche = await envoyer(p.a, { type: 'coup', coup: { flotte: HAUT } });
  const poseA = await envoyer(p.a, { type: 'coup', coup: { flotte: HAUT }, manche: p.manche });
  const r1 = await reprise(p, p.a);
  const poseRenvoyee = await envoyer(r1.neuve, { type: 'coup', coup: { flotte: HAUT.map((x, k) => Object.assign({}, x, { depart: x.depart + 32 * (k === 0 ? 1 : 0) })) }, manche: p.manche });
  const poseNumeroFaux = await envoyer(p.b, { type: 'coup', coup: { flotte: HAUT }, manche: p.manche, numero: 7 });
  const poseB = await envoyer(p.b, { type: 'coup', coup: { flotte: HAUT }, manche: p.manche });
  if (poseB && poseB.type === 'etat') p.trait = poseB.partie.trait;
  const vueA = await attendre(p.a, (m) => m.type === 'etat' && m.partie.phase === 'bataille');
  dire(poseSansManche && poseSansManche.code === 'MESSAGE_INCOMPLET' && poseA && poseA.type === 'etat' &&
    poseRenvoyee && poseRenvoyee.code === 'COUP_REFUSE' && vueA && vueA.partie.maFlotte && vueA.partie.maFlotte[0].cases[0] === 0 &&
    poseNumeroFaux && poseNumeroFaux.code === 'PERIME' && poseB && poseB.type === 'etat',
    'bataille — pose sans manche ' + nature(poseSansManche) + ' ; pose ' + nature(poseA) + ' ; renvoyée (et modifiée) après reprise ' + nature(poseRenvoyee) +
    ', flotte inchangée ; pose avec un numéro faux ' + nature(poseNumeroFaux) + ' ; pose sans numéro ' + nature(poseB) + ' (la page n’en envoie pas)');
  ancienne = await suite('bataille', p, 63, (q) => {
    /* le joueur au trait coule toute la flotte adverse, l'autre tire dans l'eau */
    const t = q.trait, out = [];
    const eau = EAU.slice(2);
    for (let k = 0; k < CASES_HAUT.length; k++) { out.push([t, CASES_HAUT[k]]); if (k < CASES_HAUT.length - 1) out.push([3 - t, eau[k]]); }
    return out;
  }, 63);
  /* nouvelle manche : la pose de l'ancienne est refusée */
  const poseVieille = await envoyer(p.a, { type: 'coup', coup: { flotte: HAUT }, manche: ancienne });
  const poseNeuve = await envoyer(p.a, { type: 'coup', coup: { flotte: HAUT }, manche: p.manche });
  await envoyer(p.b, { type: 'coup', coup: { flotte: HAUT }, manche: p.manche });
  dire(poseVieille && poseVieille.code === 'PERIME' && poseNeuve && poseNeuve.type === 'etat',
    'bataille — pose de flotte de l’ancienne manche : ' + nature(poseVieille) + ' ; avec la bonne manche : ' + nature(poseNeuve));
  const e = await attendre(p.a, (m) => m.type === 'etat' && m.partie.phase === 'bataille', 1000) || {};
  p.trait = e.partie ? e.partie.trait : p.trait;
  await anciennes('bataille', p, ancienne, 40);
  [p.a, p.b].forEach((x) => x.fin());

  await arreter(srv, 'SIGKILL');
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
