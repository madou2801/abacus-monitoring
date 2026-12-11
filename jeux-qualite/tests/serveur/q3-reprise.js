/*
 * Point 2 du propriétaire — « reprendre » uniforme et fermeture 4001.
 * Un échec de reprise, quelle qu'en soit la cause, répond REPRISE_IMPOSSIBLE
 * et ne coûte aucun jeton ; une reprise réussie ferme l'ancienne connexion du
 * même jeton avec le code 4001 (« remplacée »).
 *
 *   node jeux-qualite/tests/serveur/q3-reprise.js
 *
 * Lance sa propre instance du serveur (port 3947).
 */
const { connecter, lancer, arreter, attendre, sante, pause, compteur } = require('./ws2');
const PORT = 3947;
const { dire, finir } = compteur();
const ip = (a) => ({ 'X-Real-IP': a });
const MESSAGE = 'Cette partie n’est plus disponible.';

(async () => {
  const srv = await lancer(PORT, {});
  const hote = await connecter(PORT, '127.0.0.1', ip('10.1.0.1'));
  hote.json({ type: 'creer', jeu: 'morpion', nom: 'Hôte' });
  const s = await attendre(hote, 'salon');
  const p4 = await connecter(PORT, '127.0.0.1', ip('10.1.0.2'));
  p4.json({ type: 'creer', jeu: 'puissance4', nom: 'Autre' });
  const sp4 = await attendre(p4, 'salon');

  /* ---- 1. une seule réponse, quelle que soit la cause ---- */
  const X = '10.2.0.1';
  const cas = [
    ['salon inconnu', { code: 'ZZZZZZ', jeton: s.jeton, jeu: 'morpion' }],
    ['salon d’un autre jeu (bon jeton)', { code: sp4.code, jeton: sp4.jeton, jeu: 'morpion' }],
    ['jeton faux', { code: s.code, jeton: 'f'.repeat(32), jeu: 'morpion' }],
    ['jeton absent', { code: s.code, jeu: 'morpion' }],
    ['code absent', { jeton: s.jeton, jeu: 'morpion' }]
  ];
  const c = await connecter(PORT, '127.0.0.1', ip(X));
  const vus = [];
  for (const [nom, m] of cas) {
    c.json(Object.assign({ type: 'reprendre' }, m));
    const r = await attendre(c, 'salon');
    vus.push(JSON.stringify(r));
    dire(r && r.type === 'erreur' && r.code === 'REPRISE_IMPOSSIBLE' && r.message === MESSAGE, 'reprise — ' + nom + ' : ' + (r && r.code) + ' « ' + (r && r.message) + ' »');
  }
  dire(new Set(vus).size === 1, 'reprise — les cinq refus sont identiques octet pour octet (aucun oracle sur l’existence du salon)');

  /* ---- 2. aucun jeton consommé ---- */
  for (let k = 0; k < 50; k++) { c.json({ type: 'reprendre', code: k % 2 ? s.code : 'QQQQQ' + 'ABCDEFGHJK'[k % 10], jeton: 'e'.repeat(32), jeu: 'morpion' }); await attendre(c, 'salon'); }
  c.fin();
  let examines = 0;
  for (let k = 0; k < 7; k++) {
    const x = await connecter(PORT, '127.0.0.1', ip(X));
    for (let n = 0; n < 3 && examines < 20; n++) { x.json({ type: 'rejoindre', jeu: 'morpion', code: 'YYYY' + k + n }); const r = await attendre(x, 'salon'); if (r && r.code === 'SALON_INCONNU') examines++; }
    x.fin();
  }
  dire(examines === 20, 'reprise — 55 reprises refusées n’ont coûté aucun jeton : 20 codes faux suivants examinés (' + examines + ')');
  /* le seau du réseau X est maintenant vide : une reprise valide passe quand même */
  const v = await connecter(PORT, '127.0.0.1', ip(X));
  v.json({ type: 'rejoindre', jeu: 'morpion', code: s.code, nom: 'Invitée' });
  const plein = await attendre(v, 'salon');
  const w = await connecter(PORT, '127.0.0.1', ip('10.2.0.9'));
  w.json({ type: 'rejoindre', jeu: 'morpion', code: s.code, nom: 'Invitée' });
  const invitee = await attendre(w, 'salon');
  w.fin();
  const y = await connecter(PORT, '127.0.0.1', ip(X));
  y.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton: invitee.jeton });
  const rv = await attendre(y, 'salon');
  dire(plein && plein.code === 'TROP_DE_TENTATIVES' && rv && rv.type === 'salon' && rv.place === 2, 'reprise — seau du réseau vide (' + (plein && plein.code) + '), une reprise valide passe quand même (' + (rv && (rv.code || rv.type)) + ')');
  v.fin();

  /* ---- 3. même jeton, deux connexions qui se reprennent à tour de rôle ---- */
  let ancienne = y, fermetures = [], entrees = 0;
  for (let k = 0; k < 10; k++) {
    const neuve = await connecter(PORT, '127.0.0.1', ip(k % 2 ? '10.3.0.1' : '10.3.0.2'));
    neuve.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton: invitee.jeton });
    const r = await attendre(neuve, 'salon');
    if (r && r.type === 'salon') entrees++;
    await attendre(neuve, 'etat');     /* l'état qui suit l'entrée */
    const f = await attendre(ancienne, (m) => false, 1500);
    fermetures.push(f && f.type === 'ferme' ? f.ferme + '/' + f.motif : JSON.stringify(f));
    ancienne = neuve;
  }
  const tous4001 = fermetures.every((f) => f === '4001/remplacée');
  dire(entrees === 10 && tous4001, 'reprise — dix reprises alternées : chaque nouvelle entre (' + entrees + '/10), chaque ancienne reçoit 4001 « remplacée » (' + [...new Set(fermetures)].join(', ') + ')');
  /* plus rien ne bouge : ni la dernière connexion ni l'hôte ne reçoivent de flot */
  /* (le nombre absolu de connexions n'est pas comparé : une connexion du banc
     fermée sans trame Close reste comptée jusqu'à la sonde de vie, défaut
     connu de la revue 6, section 8) */
  const sa = await sante(PORT);
  let flot = 0, hoteFlot = 0; const fin = Date.now() + 1500;
  while (Date.now() < fin) { const t = await ancienne.prochaine(100); if (t) flot++; const u = await hote.prochaine(100); if (u) hoteFlot++; }
  const sb = await sante(PORT);
  dire(flot === 0 && !ancienne.ferme && sa && sb && sb.connexions === sa.connexions,
    'reprise — pas de boucle : 1,5 s de silence sur la dernière connexion (' + flot + ' trame), elle reste ouverte, le nombre de connexions ne bouge pas (' + (sa && sa.connexions) + ' → ' + (sb && sb.connexions) + ')');
  const vue = await (async () => { ancienne.json({ type: 'ping' }); return attendre(ancienne, 'pong'); })();
  dire(vue && vue.type === 'pong', 'reprise — la dernière connexion est bien servie');

  [hote, p4, ancienne].forEach((x) => x.fin());
  await arreter(srv, 'SIGKILL');
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
