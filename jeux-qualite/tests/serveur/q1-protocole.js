/*
 * Q1 — codes de salon à six caractères, tirés par crypto.randomInt ; codes à
 * quatre encore acceptés (salons repris de la sauvegarde) ; protocole 2 exigé
 * sur creer, rejoindre et reprendre, refus MISE_A_JOUR sinon.
 *
 *   node jeux-qualite/tests/serveur/q1-protocole.js
 *
 * Lance sa propre instance du serveur (port 3941).
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { connecter, lancer, arreter, attendre, sante, SERVEUR, compteur } = require('./ws2');
const PORT = 3941;
const { dire, finir } = compteur();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FICHIER = path.join(os.tmpdir(), 'jeux-q1-' + process.pid + '.json');
const ip = (a) => ({ 'X-Real-IP': a });

(async () => {
  /* une sauvegarde de l'ancienne version (protocole 1, code à quatre caractères) */
  const jetonA = 'a'.repeat(32), jetonB = 'b'.repeat(32);
  fs.writeFileSync(FICHIER, JSON.stringify({ version: 1, protocole: 1, ecritLe: Date.now(), salons: [{
    code: 'K7MP', ip: '10.0.0.1', ouvertLe: Date.now(), complete: false, jeu: 'morpion', options: { grille: '3' },
    joueurs: [{ place: 1, nom: 'Ancienne', jeton: jetonA }], ouvreur: 1, score: { 1: 0, 2: 0, nulles: 0 },
    etat: { largeur: 3, hauteur: 3, align: 3, cases: [0, 0, 0, 0, 0, 0, 0, 0, 0], trait: 1, coups: [], fini: 0, ligne: [] }, manche: 1
  }] }), { mode: 0o600 });
  const srv = await lancer(PORT, { JEUX_SAUVEGARDE: FICHIER, JEUX_MAX_SALONS_PAR_IP: '1000' });

  /* ---- codes à six caractères ---- */
  const codes = [];
  for (let k = 0; k < 40; k++) {
    const c = await connecter(PORT, '127.0.0.1', ip('10.1.' + k + '.1'));
    for (let n = 0; n < 5; n++) {
      c.json({ type: 'creer', jeu: 'morpion', nom: 'C' });
      const s = await attendre(c, 'salon');
      if (s && s.code) codes.push(s.code);
      c.json({ type: 'quitter' }); await attendre(c, 'parti');
    }
    c.fin();
  }
  const bons = codes.filter((x) => x.length === 6 && x.split('').every((ch) => ALPHABET.indexOf(ch) >= 0));
  const vus = new Set(codes.join('').split(''));
  dire(codes.length === 200 && bons.length === 200, 'Q1 — 200 salons créés : codes de 6 caractères pris dans l’alphabet (' + bons.length + '/' + codes.length + ', ex. ' + codes.slice(0, 3).join(' ') + ')');
  dire(vus.size === ALPHABET.length, 'Q1 — les 32 signes de l’alphabet apparaissent (' + vus.size + ')');
  const source = fs.readFileSync(SERVEUR, 'utf8');
  const fn = (source.match(/function codeNeuf\(\)[\s\S]*?\n}/) || [''])[0];
  dire(/crypto\.randomInt\(/.test(fn) && !/randomBytes/.test(fn), 'Q1 — (lu) codeNeuf tire chaque signe par crypto.randomInt');

  /* ---- codes à quatre caractères repris de la sauvegarde ---- */
  let c = await connecter(PORT, '127.0.0.1', ip('10.2.0.1'));
  c.json({ type: 'reprendre', jeu: 'morpion', code: 'K7MP', jeton: jetonA });
  let r = await attendre(c, 'salon');
  dire(r && r.type === 'salon' && r.code === 'K7MP' && r.place === 1, 'Q1 — un salon à code de 4 caractères (sauvegarde du protocole 1) se reprend (' + (r && (r.code || r.type)) + ')');
  const d = await connecter(PORT, '127.0.0.1', ip('10.2.0.2'));
  d.json({ type: 'rejoindre', jeu: 'morpion', code: 'k7mp', nom: 'Nouveau' });
  r = await attendre(d, 'salon');
  dire(r && r.type === 'salon' && r.place === 2, 'Q1 — et se rejoint avec son code à 4 caractères (' + (r && (r.code || r.type)) + ')');
  const e = await attendre(d, 'etat');
  dire(r && r.protocole === 2 && e && e.protocole === 2, 'Q1 — « salon » et « etat » annoncent protocole 2 (' + (r && r.protocole) + ', ' + (e && e.protocole) + ')');
  const s0 = await sante(PORT);
  dire(s0 && s0.protocole === 2, 'Q1 — /sante annonce protocole 2');
  c.fin(); d.fin();

  /* ---- un client sans protocole 2 est prié de recharger ---- */
  const avant = (await sante(PORT)).salons;
  const vieux = await connecter(PORT, '127.0.0.1', ip('10.3.0.1'));
  const cas = [
    ['creer sans protocole', { type: 'creer', jeu: 'morpion', protocole: undefined }],
    ['creer protocole 1', { type: 'creer', jeu: 'morpion', protocole: 1 }],
    ['creer protocole "2" (chaîne)', { type: 'creer', jeu: 'morpion', protocole: '2' }],
    ['rejoindre sans protocole', { type: 'rejoindre', jeu: 'morpion', code: codes[0], protocole: undefined }],
    ['reprendre sans protocole (jeton valide)', { type: 'reprendre', jeu: 'morpion', code: 'K7MP', jeton: jetonA, protocole: undefined }]
  ];
  for (const [nom, m] of cas) {
    vieux.json(m);
    r = await attendre(vieux, 'salon');
    dire(r && r.type === 'erreur' && r.code === 'MISE_A_JOUR' && r.message === 'Le jeu a été mis à jour : rechargez la page pour continuer.',
      'Q1 — ' + nom + ' : refus MISE_A_JOUR (' + (r && (r.code || r.type)) + ')');
  }
  dire((await sante(PORT)).salons === avant, 'Q1 — aucun salon créé par un vieux client');
  /* aucun jeton consommé : 30 codes faux d'un vieux client, puis 20 codes faux du réseau sont tous examinés */
  for (let k = 0; k < 30; k++) { vieux.json({ type: 'rejoindre', jeu: 'morpion', code: 'ZZZZZ' + ALPHABET[k], protocole: undefined }); await attendre(vieux, 'salon'); }
  let examines = 0;
  for (let k = 0; k < 10; k++) {
    const x = await connecter(PORT, '127.0.0.1', ip('10.3.0.1'));
    for (let n = 0; n < 2; n++) { x.json({ type: 'rejoindre', jeu: 'morpion', code: 'YYYY' + ALPHABET[k] + ALPHABET[n] }); const q = await attendre(x, 'salon'); if (q && q.code === 'SALON_INCONNU') examines++; }
    x.fin();
  }
  dire(examines === 20, 'Q1 — les refus MISE_A_JOUR n’ont consommé aucun essai du réseau : 20 codes faux suivants tous examinés (' + examines + ')');
  vieux.fin();

  await arreter(srv, 'SIGKILL');
  try { fs.unlinkSync(FICHIER); } catch (x) {}
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
