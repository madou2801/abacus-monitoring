/*
 * D1 — toute recherche de salon infructueuse qui pourrait révéler qu'un code
 * existe coûte un jeton, dans les deux seaux (réseau et connexion) : code
 * inexistant, salon expiré, salon complet, salon d'un autre jeu. Une entrée
 * réussie et une reprise ne coûtent rien. Seau vide : la même réponse
 * TROP_DE_TENTATIVES, sans examiner le code, quel que soit le code envoyé.
 *
 *   node jeux-qualite/tests/serveur/d1-recherches.js
 *
 * Lance sa propre instance du serveur (port 3949), avec des délais
 * d'expiration raccourcis (JEUX_SALON_ORPHELIN_MS, JEUX_SALON_INACTIF_MS).
 */
const { connecter, lancer, arreter, attendre, pause, compteur } = require('./ws2');
const PORT = 3949;
const { dire, finir } = compteur();
const ip = (a) => ({ 'X-Real-IP': a });
const essayer = (c, code, jeu) => { c.json({ type: 'rejoindre', jeu: jeu || 'morpion', code, nom: 'X' }); return attendre(c, 'salon', 3000); };
const nature = (r) => r ? (r.type === 'salon' ? 'entré' : r.code || r.type) : 'rien';

async function ouvrir(adresse, jeu) {
  const c = await connecter(PORT, '127.0.0.1', ip(adresse));
  c.json({ type: 'creer', jeu: jeu || 'morpion', nom: 'Hôte' });
  return { c, s: await attendre(c, 'salon') };
}
async function complet(prefixe) {
  const h = await ouvrir(prefixe + '.1');
  const b = await connecter(PORT, '127.0.0.1', ip(prefixe + '.2'));
  const r = await essayer(b, h.s.code);
  return { h, b, code: h.s.code, ok: r && r.type === 'salon' };
}
/* Départ propre, trame de fermeture comprise (la fermeture par simple FIN est
   le sujet d'un autre banc, fin-socket.js). */
const partir = (c) => { const b = Buffer.alloc(2); b.writeUInt16BE(1000, 0); c.envoyer(0x8, b); return pause(100).then(() => c.fin()); };
/* La réponse sans ce qui dépend de l'horloge (attente, secondes du message). */
const forme = (r) => r ? JSON.stringify(Object.assign({}, r, { attente: typeof r.attente, message: String(r.message).replace(/\d+/g, '#') })) : 'rien';

(async () => {
  const srv = await lancer(PORT, { JEUX_SALON_ORPHELIN_MS: '1500', JEUX_SALON_INACTIF_MS: '2500' });

  /* Salons témoins : un complet, un de puissance 4, un ouvert (pour les entrées
     réussies), un orphelin expiré, un complet expiré (personne depuis 2,5 s). */
  const plein = await complet('10.60.0');
  const p4 = await ouvrir('10.60.1.1', 'puissance4');
  const ouvert = await ouvrir('10.60.2.1');
  const orphelin = await ouvrir('10.60.3.1');
  await partir(orphelin.c);
  const vieux = await complet('10.60.4');
  await partir(vieux.h.c); await partir(vieux.b);
  await pause(2800);          /* les deux derniers sont maintenant expirés ; le balayage (60 s) n'est pas passé */
  dire(plein.ok && p4.s && ouvert.s && orphelin.s && vieux.ok, '(témoin) salons ouverts : complet ' + plein.code + ', puissance 4 ' + (p4.s && p4.s.code) + ', ouvert ' + (ouvert.s && ouvert.s.code) + ', orphelin ' + (orphelin.s && orphelin.s.code) + ', complet expiré ' + vieux.code);

  /* ---- 1. seau de connexion : chaque recherche infructueuse coûte un jeton ---- */
  const CAS = [
    ['salon complet', () => plein.code, 'morpion'],
    ['salon d’un autre jeu', () => p4.s.code, 'morpion'],
    ['salon orphelin expiré', () => orphelin.s.code, 'morpion'],
    ['salon complet expiré', () => vieux.code, 'morpion']
  ];
  for (const [nom, code, jeu] of CAS) {
    const c = await connecter(PORT, '127.0.0.1', ip('10.61.' + CAS.findIndex((x) => x[0] === nom) + '.1'));
    const rs = [];
    for (let k = 0; k < 3; k++) rs.push(await essayer(c, code(), jeu));
    /* le 4e essai porte le code du salon ouvert : examiné, il entrerait */
    const quatrieme = await essayer(c, ouvert.s.code);
    dire(rs.every((r) => r && r.type === 'erreur') && quatrieme && quatrieme.code === 'TROP_DE_TENTATIVES',
      'D1 — ' + nom + ' : 3 refus (' + rs.map(nature).join(', ') + ') vident le seau de la connexion ; le 4e essai, pourtant le bon code d’un salon ouvert, est refusé sans examen : ' + nature(quatrieme));
    if (quatrieme && quatrieme.type === 'salon') { c.json({ type: 'quitter' }); await attendre(c, 'parti'); }
    c.fin();
  }

  /* ---- 2. un salon expiré répond exactement comme un code inexistant ---- */
  let c = await connecter(PORT, '127.0.0.1', ip('10.62.0.1'));
  const rInconnu = await essayer(c, 'ZZZZZZ');
  const rOrph = await essayer(c, orphelin.s.code);
  c.fin(); c = await connecter(PORT, '127.0.0.1', ip('10.62.0.2'));
  const rVieux = await essayer(c, vieux.code);
  c.fin();
  dire(rInconnu && rInconnu.code === 'SALON_INCONNU' && forme(rOrph) === forme(rInconnu) && forme(rVieux) === forme(rInconnu),
    'D1 — salons expirés pas encore balayés : réponse identique à un code inexistant (' + nature(rOrph) + ', ' + nature(rVieux) + '), on n’y entre plus');

  /* ---- 3. seau de réseau : 20 recherches infructueuses, puis plus rien ---- */
  let examines = 0, codes = {};
  const cibles = [plein.code, p4.s.code, vieux.code, 'ZZZZZY'];
  for (let k = 0; k < 7; k++) {
    const x = await connecter(PORT, '127.0.0.1', ip('10.63.0.1'));
    for (let n = 0; n < 3 && examines < 20; n++) {
      const r = await essayer(x, cibles[examines % cibles.length]);
      if (r && r.type === 'erreur' && r.code !== 'TROP_DE_TENTATIVES') { examines++; codes[r.code] = (codes[r.code] || 0) + 1; }
    }
    x.fin();
  }
  c = await connecter(PORT, '127.0.0.1', ip('10.63.0.1'));
  let r = await essayer(c, ouvert.s.code);
  dire(examines === 20 && r && r.code === 'TROP_DE_TENTATIVES',
    'D1 — par réseau : 20 recherches infructueuses mêlées (' + Object.keys(codes).map((k) => k + ' ×' + codes[k]).join(', ') + ') vident le seau ; le 21e essai, bon code, nouvelle connexion, est refusé sans examen : ' + nature(r));
  if (r && r.type === 'salon') { c.json({ type: 'quitter' }); await attendre(c, 'parti'); }
  c.fin();

  /* ---- 4. seau vide : rien ne distingue un code qui existe d'un autre ---- */
  c = await connecter(PORT, '127.0.0.1', ip('10.64.0.1'));
  for (let k = 0; k < 3; k++) await essayer(c, 'ZZZZZX');
  const vides = {};
  const temps = {};
  for (const [nom, code, jeu] of [['inexistant', 'ZZZZZW', 'morpion'], ['complet', plein.code, 'morpion'], ['autre jeu', p4.s.code, 'morpion'],
    ['expiré', orphelin.s.code, 'morpion'], ['ouvert', ouvert.s.code, 'morpion'], ['vide', '', 'morpion'], ['sans jeu', plein.code, undefined]]) {
    const durees = [];
    const vues = {};
    for (let k = 0; k < 15; k++) {
      const t0 = process.hrtime.bigint();
      c.json(jeu ? { type: 'rejoindre', jeu, code, nom: 'X' } : { type: 'rejoindre', code, nom: 'X' });
      vues[forme(await attendre(c, 'salon', 3000))] = true;
      durees.push(Number(process.hrtime.bigint() - t0) / 1e6);
    }
    durees.sort((a, b) => a - b);
    vides[nom] = Object.keys(vues).join(' | ');
    temps[nom] = durees[7];
  }
  const formes = Object.keys(vides).map((k) => vides[k]);
  dire(formes.every((f) => f === formes[0]) && /TROP_DE_TENTATIVES/.test(formes[0]),
    'D1 — seau vide : même réponse, au texte et au code près, pour un code inexistant, complet, d’un autre jeu, expiré, ouvert, vide ou sans jeu (' + JSON.parse(formes[0]).code + ')');
  console.log('      mesure — délai médian de la réponse, seau vide, 15 essais chacun : ' + Object.keys(temps).map((k) => k + ' ' + temps[k].toFixed(2) + ' ms').join(', '));
  c.fin();

  /* ---- 5. une entrée réussie et une reprise ne coûtent rien ---- */
  c = await connecter(PORT, '127.0.0.1', ip('10.65.0.1'));
  let reussies = 0, reprises = 0;
  for (let k = 0; k < 10; k++) {
    r = await essayer(c, ouvert.s.code);
    if (r && r.type === 'salon') {
      reussies++;
      c.json({ type: 'quitter' }); await attendre(c, 'parti');
      c.json({ type: 'reprendre', jeu: 'morpion', code: plein.code, jeton: 'f'.repeat(32) });
      const x = await attendre(c, 'salon');
      if (x && x.code === 'REPRISE_IMPOSSIBLE') reprises++;
    }
  }
  const apres = [];
  for (let k = 0; k < 4; k++) apres.push(nature(await essayer(c, plein.code)));
  dire(reussies === 10 && reprises === 10 && apres.slice(0, 3).every((x) => x === 'SALON_COMPLET') && apres[3] === 'TROP_DE_TENTATIVES',
    'D1 — 10 entrées réussies et 10 reprises refusées sur la même connexion ne coûtent rien : ensuite ' + apres.join(', '));
  c.fin();

  /* ---- 6. reprise authentifiée : jamais freinée, même seau vide ---- */
  c = await connecter(PORT, '127.0.0.1', ip('10.60.0.1'));      /* le réseau de l'hôte du salon complet */
  for (let k = 0; k < 4; k++) await essayer(c, 'ZZZZZV');
  c.json({ type: 'reprendre', jeu: 'morpion', code: plein.code, jeton: plein.h.s.jeton });
  r = await attendre(c, 'salon');
  dire(r && r.type === 'salon' && r.place === plein.h.s.place, 'D1 — seau de connexion vide : la reprise avec le bon jeton passe quand même (' + nature(r) + ')');

  [plein.h.c, plein.b, p4.c, ouvert.c, c].forEach((x) => x.fin());
  await arreter(srv, 'SIGKILL');
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
