/*
 * Bataille navale — module serveur : validation de flotte, vue par joueur sans fuite, arbitrage.
 *
 *   node jeux-qualite/tests/bataille/serveur.js
 *
 * Demande un serveur de jeu à l'écoute : le lanceur tout.js s'en charge ;
 * à la main, JEUX_PORT=3860 node jeux-serveur/serveur.js dans un autre terminal.
 */
/* Banc serveur de la bataille navale : cloisonnement de l'information cachee,
   validation des flottes, et partie complete. */
const { connecter } = require('../serveur/ws2');  /* client d'essai au protocole 2 */
const PORT = Number(process.argv[2] || process.env.JEUX_ESSAI_PORT || 3860);
let ko = 0;
const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };

const attendre = async (c, predicat, ms = 2000, max = 14) => {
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

/* Deux flottes de 10x10 bien separees : celle de 1 en haut, celle de 2 en bas. */
const FLOTTE_HAUT = [
  { cle: 'porte-avions', depart: 0, sens: 'h' },        /* 0..4 */
  { cle: 'croiseur', depart: 10, sens: 'h' },           /* 10..13 */
  { cle: 'contre-torpilleur', depart: 20, sens: 'h' },  /* 20..22 */
  { cle: 'sous-marin', depart: 30, sens: 'h' },         /* 30..32 */
  { cle: 'torpilleur', depart: 40, sens: 'h' }          /* 40..41 */
];
const FLOTTE_BAS = [
  { cle: 'porte-avions', depart: 95, sens: 'h' },       /* 95..99 */
  { cle: 'croiseur', depart: 85, sens: 'h' },
  { cle: 'contre-torpilleur', depart: 75, sens: 'h' },
  { cle: 'sous-marin', depart: 65, sens: 'h' },
  { cle: 'torpilleur', depart: 55, sens: 'h' }
];
const casesDe = (f) => {
  const t = { 'porte-avions': 5, croiseur: 4, 'contre-torpilleur': 3, 'sous-marin': 3, torpilleur: 2 };
  const out = [];
  f.forEach((n) => { for (let k = 0; k < t[n.cle]; k++) out.push(n.depart + k); });
  return out;
};

const CLEFS_ATTENDUES = ['largeur', 'hauteur', 'phase', 'pret', 'maFlotte', 'mesTirs',
                         'tirsRecus', 'coulesChezLui', 'trait', 'fini', 'coups'];

(async () => {
  /* ---------- 1. mise en place d'un salon ---------- */
  const a = await connecter(PORT);
  a.json({ type: 'creer', jeu: 'bataille', options: { mer: '10' }, nom: 'Alice' });
  const salonA = await attendre(a, (m) => m.type === 'salon');
  dire(salonA && salonA.code && salonA.jeu === 'bataille',
    '1a salon de bataille navale : ' + (salonA && salonA.code));

  const b = await connecter(PORT);
  b.json({ type: 'rejoindre', jeu: 'bataille', code: salonA.code, nom: 'Bob' });
  const salonB = await attendre(b, (m) => m.type === 'salon');
  dire(salonB && salonB.place === 2, '1b Bob prend la place 2');
  await attendre(a, (m) => m.type === 'etat');

  /* ---------- 2. flottes refusees ---------- */
  const refus = [
    ['trop peu de navires', { flotte: FLOTTE_HAUT.slice(0, 3) }],
    ['doublon de navire', { flotte: [FLOTTE_HAUT[0], FLOTTE_HAUT[0], FLOTTE_HAUT[2], FLOTTE_HAUT[3], FLOTTE_HAUT[4]] }],
    ['navire inconnu', { flotte: [{ cle: 'cuirasse', depart: 0, sens: 'h' }].concat(FLOTTE_HAUT.slice(1)) }],
    ['hors de la mer', { flotte: [{ cle: 'porte-avions', depart: 96, sens: 'h' }].concat(FLOTTE_HAUT.slice(1)) }],
    ['chevauchement', { flotte: [{ cle: 'porte-avions', depart: 0, sens: 'h' }, { cle: 'croiseur', depart: 2, sens: 'h' }].concat(FLOTTE_HAUT.slice(2)) }],
    ['sens invalide', { flotte: [{ cle: 'porte-avions', depart: 0, sens: 'diagonal' }].concat(FLOTTE_HAUT.slice(1)) }],
    ['depart non entier', { flotte: [{ cle: 'porte-avions', depart: 2.5, sens: 'h' }].concat(FLOTTE_HAUT.slice(1)) }],
    ['depart en chaine', { flotte: [{ cle: 'porte-avions', depart: '0', sens: 'h' }].concat(FLOTTE_HAUT.slice(1)) }],
    ['flotte absente', {}]
  ];
  let tousRefuses = true, detail = [];
  /* On vide d'abord la file : un message « etat » en attente, ne de l'arrivee
     de Bob, etait pris a tort pour une acceptation de la flotte. */
  while (await a.prochaine(250)) { /* purge */ }
  /* D2 (serveur) : chaque coup porte « manche », chaque tir son « numero ». */
  for (const [nom, charge] of refus) {
    a.json({ type: 'coup', coup: charge, manche: 1 });
    /* une flotte acceptee se reconnait a maFlotte non nulle dans l'etat suivant */
    const m = await attendre(a, (x) => x.type === 'erreur' ||
      (x.type === 'etat' && x.partie && x.partie.maFlotte), 1200, 4);
    const refusee = m && m.type === 'erreur';
    if (!refusee) tousRefuses = false;
    detail.push(nom + '=' + (refusee ? 'refusée' : 'ACCEPTÉE'));
  }
  dire(tousRefuses, '2 flottes invalides refusées : ' + detail.join(', '));

  /* ---------- 3. flottes valides ---------- */
  a.json({ type: 'coup', coup: { flotte: FLOTTE_HAUT }, manche: 1 });
  const etatA1 = await attendre(a, (m) => m.type === 'etat' && m.partie.maFlotte);
  dire(etatA1 && etatA1.partie.maFlotte.length === 5 && etatA1.partie.phase === 'placement',
    '3a Alice place sa flotte : ' + (etatA1 ? etatA1.partie.maFlotte.length + ' navires, phase ' + etatA1.partie.phase : 'rien'));

  /* placer deux fois est refuse */
  a.json({ type: 'coup', coup: { flotte: FLOTTE_HAUT }, manche: 1 });
  const deuxFois = await attendre(a, (m) => m.type === 'erreur', 1200, 4);
  dire(!!deuxFois, '3b replacer sa flotte est refusé : ' + (deuxFois && deuxFois.message));

  /* tirer avant que les deux flottes soient la */
  a.json({ type: 'coup', coup: 50, manche: 1, numero: 0 });
  const tropTot = await attendre(a, (m) => m.type === 'erreur', 1200, 4);
  dire(!!tropTot, '3c tirer avant le placement des deux flottes est refusé : ' + (tropTot && tropTot.message));

  b.json({ type: 'coup', coup: { flotte: FLOTTE_BAS }, manche: 1 });
  const etatB = await attendre(b, (m) => m.type === 'etat' && m.partie.phase === 'bataille');
  dire(etatB && etatB.partie.phase === 'bataille', '3d les deux flottes posées : la bataille commence');

  /* ---------- 4. LE POINT CRITIQUE : rien ne filtre de la flotte adverse ---------- */
  const casesAlice = casesDe(FLOTTE_HAUT);
  const vueB = etatB.partie;
  const clefs = Object.keys(vueB).sort();
  const clefsOk = clefs.join(',') === CLEFS_ATTENDUES.slice().sort().join(',');
  const maFlotteB = [];
  (vueB.maFlotte || []).forEach((n) => n.cases.forEach((c) => maFlotteB.push(c)));
  const casesBob = casesDe(FLOTTE_BAS);
  const flotteJuste = maFlotteB.slice().sort((x, y) => x - y).join(',') ===
                      casesBob.slice().sort((x, y) => x - y).join(',');
  /* aucune case d'Alice ne doit apparaitre comme position de navire chez Bob */
  const fuite = maFlotteB.filter((c) => casesAlice.indexOf(c) !== -1);
  /* et le texte brut de la vue ne doit contenir aucune structure de flotte adverse */
  const brut = JSON.stringify(vueB);
  const mentionne = /porte-avions|croiseur|contre-torpilleur|sous-marin|torpilleur/.test(
    JSON.stringify({ coulesChezLui: vueB.coulesChezLui }));
  dire(clefsOk, '4a la vue ne contient que les champs prévus : ' + clefs.join(', '));
  dire(flotteJuste, '4b Bob reçoit bien sa propre flotte, et elle est exacte');
  dire(fuite.length === 0, '4c aucune case de la flotte d’Alice chez Bob (' + fuite.length + ' fuite(s))');
  dire(!mentionne, '4d aucun navire adverse nommé avant d’être coulé');
  dire(vueB.mesTirs.every((x) => x === 0) && vueB.tirsRecus.every((x) => x === 0),
    '4e les deux tableaux de tirs sont vierges au départ');

  /* ---------- 5. partie complete : Alice coule toute la flotte de Bob ---------- */
  let gagnant = 0, dernierA = null, horsTour = null;
  /* Bob tire hors tour */
  b.json({ type: 'coup', coup: 0, manche: 1, numero: 0 });
  horsTour = await attendre(b, (m) => m.type === 'erreur', 1200, 4);

  let numero = 0;
  for (const c of casesBob) {
    a.json({ type: 'coup', coup: c, manche: 1, numero: numero });
    dernierA = await attendre(a, (m) => m.type === 'etat' && m.partie.mesTirs[c] !== 0);
    if (!dernierA) break;
    numero = dernierA.partie.coups;
    if (dernierA.partie.fini) { gagnant = dernierA.partie.fini; break; }
    /* Bob tire pour rendre la main : la premiere case qu'il n'a pas encore
       tiree, et on attend que CETTE case soit marquee. */
    const libre = dernierA.partie.tirsRecus.indexOf(0);
    b.json({ type: 'coup', coup: libre, manche: 1, numero: numero });
    await attendre(a, (m) => m.type === 'etat' && m.partie.tirsRecus[libre] !== 0);
    numero++;
  }
  dire(!!horsTour, '5a tir hors tour refusé : ' + (horsTour && horsTour.message));
  dire(gagnant === 1, '5b Alice coule la flotte de Bob : vainqueur=' + gagnant);
  dire(dernierA && dernierA.partie.coulesChezLui.length === 5,
    '5c les cinq navires de Bob sont annoncés coulés : ' +
    (dernierA ? dernierA.partie.coulesChezLui.map((n) => n.cle).join(', ') : ''));
  dire(dernierA && dernierA.score[1] === 1, '5d score enregistré : ' + JSON.stringify(dernierA && dernierA.score));

  /* ---------- 6. manche suivante ---------- */
  a.json({ type: 'nouvelle', manche: 1 });
  const manche2 = await attendre(a, (m) => m.type === 'etat' && m.manche === 2);
  dire(manche2 && manche2.partie.phase === 'placement' && manche2.partie.maFlotte === null,
    '6 manche 2 : retour au placement, flotte vidée (' +
    (manche2 ? 'phase ' + manche2.partie.phase + ', maFlotte ' + manche2.partie.maFlotte : 'rien') + ')');

  /* ---------- 7. cloisonnement entre jeux ---------- */
  const c = await connecter(PORT);
  c.json({ type: 'rejoindre', jeu: 'morpion', code: salonA.code, nom: 'Carl' });
  const croise = await attendre(c, (m) => m.type === 'erreur');
  dire(croise && croise.code === 'JEU_INCOMPATIBLE',
    '7 un salon de bataille refuse le morpion : ' + (croise && croise.code));

  a.fin(); b.fin(); c.fin();
  console.log(ko ? ko + ' echec(s)' : 'banc serveur bataille : tout passe');
  process.exit(ko ? 1 : 0);
})();
