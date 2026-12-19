/*
 * Q9 — deux seaux à jetons contre le balayage des codes : par réseau
 * (20 jetons, un de plus par seconde) et par connexion (3 jetons, un de plus
 * toutes les deux secondes). Seul un code faux de « rejoindre » coûte un jeton.
 *
 *   node jeux-qualite/tests/serveur/q9-seaux.js
 *
 * Lance sa propre instance du serveur (port 3946). Environ une minute.
 */
const { connecter, lancer, arreter, attendre, sante, pause, compteur } = require('./ws2');
const PORT = 3946;
const { dire, finir } = compteur();
const ip = (a) => ({ 'X-Real-IP': a });
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let numero = 0;
const codeFaux = () => { let n = numero++, s = ''; for (let k = 0; k < 6; k++) { s += ALPHA[n % 32]; n = Math.floor(n / 32); } return 'Z' + s.slice(1); };
const essayer = (c, code) => { c.json({ type: 'rejoindre', jeu: 'morpion', code: code || codeFaux(), nom: 'X' }); return attendre(c, 'salon', 3000); };

async function salonsOuverts(n, prefixe) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const c = await connecter(PORT, '127.0.0.1', ip(prefixe + '.' + (k >> 8) + '.' + (k & 255)));
    c.json({ type: 'creer', jeu: 'morpion', nom: 'Hôte' });
    out.push({ c, s: await attendre(c, 'salon') });
  }
  return out;
}

(async () => {
  const srv = await lancer(PORT, { JEUX_MAX_SEAUX: '1000' });

  /* ---- 1. 20, 50 puis 100 joueurs légitimes derrière une même adresse ---- */
  let lot = 0;
  for (const n of [20, 50, 100]) {
    lot++;
    const hotes = await salonsOuverts(n, '10.' + (100 + lot));
    const adresse = '10.20' + lot + '.0.1';
    const joueurs = await Promise.all(hotes.map(() => connecter(PORT, '127.0.0.1', ip(adresse))));
    const t0 = Date.now();
    const reponses = await Promise.all(joueurs.map((j, k) => { j.json({ type: 'rejoindre', jeu: 'morpion', code: hotes[k].s.code, nom: 'Élève ' + k }); return attendre(j, 'salon', 4000).then((r) => [r, Date.now() - t0]); }));
    const entres = reponses.filter((x) => x[0] && x[0].type === 'salon').length;
    const duree = Math.max(...reponses.map((x) => x[1]));
    const refus = reponses.filter((x) => !x[0] || x[0].type !== 'salon').map((x) => x[0] && x[0].code);
    dire(entres === n && duree < 2000, 'Q9 — ' + n + ' joueurs légitimes, même X-Real-IP, connexions distinctes : ' + entres + '/' + n + ' entrés, le dernier en ' + duree + ' ms' + (refus.length ? ' (refus : ' + refus.slice(0, 3).join(', ') + ')' : ''));
    joueurs.concat(hotes.map((h) => h.c)).forEach((c) => c.fin());
    await pause(300);
  }

  /* ---- 2. un seul réseau : 3 codes faux par connexion, puis attente ---- */
  let c = await connecter(PORT, '127.0.0.1', ip('10.30.0.1'));
  const r3 = [];
  for (let k = 0; k < 4; k++) r3.push(await essayer(c));
  const q = r3[3];
  dire(r3.slice(0, 3).every((r) => r && r.code === 'SALON_INCONNU') && q && q.code === 'TROP_DE_TENTATIVES' && q.attente > 1500 && q.attente <= 2000 && /Trop d’essais, réessayez dans 2 s\./.test(q.message),
    'Q9 — par connexion : 3 codes faux examinés, le 4e refusé aussitôt avec attente ' + (q && q.attente) + ' ms (« ' + (q && q.message) + ' »)');
  await pause(q && q.attente ? q.attente + 30 : 2000);
  let r = await essayer(c);
  dire(r && r.code === 'SALON_INCONNU', 'Q9 — l’attente annoncée écoulée, le code suivant est examiné (' + (r && r.code) + ')');
  r = await essayer(c);
  dire(r && r.code === 'TROP_DE_TENTATIVES' && !c.ferme, 'Q9 — la connexion n’est jamais coupée pour autant, refus suivant ' + (r && r.code) + ' (attente ' + (r && r.attente) + ' ms)');
  c.fin();

  /* ---- 3. entrées réussies et reprises ne coûtent rien ---- */
  const [hote] = await salonsOuverts(1, '10.31');
  c = await connecter(PORT, '127.0.0.1', ip('10.32.0.1'));
  let reussies = 0, rep = 0;
  for (let k = 0; k < 30; k++) {
    r = await essayer(c, hote.s.code);
    if (r && r.type === 'salon') reussies++;
    c.json({ type: 'quitter' }); await attendre(c, 'parti');
  }
  for (let k = 0; k < 30; k++) {
    c.json({ type: 'reprendre', jeu: 'morpion', code: k % 2 ? hote.s.code : codeFaux(), jeton: 'f'.repeat(32) });
    r = await attendre(c, 'salon'); if (r && r.type === 'erreur') rep++;
  }
  c.fin();
  let examines = 0;
  for (let k = 0; k < 7; k++) {
    const x = await connecter(PORT, '127.0.0.1', ip('10.32.0.1'));
    for (let n = 0; n < 3 && examines < 20; n++) { r = await essayer(x); if (r && r.code === 'SALON_INCONNU') examines++; }
    x.fin();
  }
  r = await essayer(await connecter(PORT, '127.0.0.1', ip('10.32.0.1')));
  dire(reussies === 30 && rep === 30 && examines === 20 && r && r.code === 'TROP_DE_TENTATIVES',
    'Q9 — après 30 entrées réussies et 30 reprises refusées, le réseau a encore ses 20 jetons : ' + examines + ' codes faux examinés, le 21e refusé (' + (r && r.code) + ')');
  hote.c.fin();

  /* ---- 4. 500 codes faux d'une adresse, sur dix connexions ---- */
  const ATTAQUE = '10.40.0.1';
  const liens = await Promise.all(Array.from({ length: 10 }, () => connecter(PORT, '127.0.0.1', ip(ATTAQUE))));
  const [cible] = await salonsOuverts(1, '10.41');
  const instants = []; let refuses = 0, attentesOk = true, coupes = 0, autres = [];
  const legitime = await connecter(PORT, '127.0.0.1', ip(ATTAQUE));
  let legitimeEntre = null, legitimeEssais = 0, legitimeReussites = 0;
  const t0 = Date.now();
  const essaisLegitimes = (async () => {
    /* un joueur de la même adresse, bon code en main, réessaie chaque seconde pendant l'attaque */
    await pause(3000);
    while (Date.now() - t0 < 24000) {
      legitimeEssais++;
      const x = await essayer(legitime, cible.s.code);
      if (x && x.type === 'salon') {
        legitimeReussites++; if (legitimeEntre === null) legitimeEntre = Date.now() - t0;
        legitime.json({ type: 'quitter' }); await attendre(legitime, 'parti');
      }
      await pause(900 + Math.floor(Math.random() * 300));   /* phase au hasard : pas d'accord fortuit avec la recharge */
    }
  })();
  const envois = [];
  for (let k = 0; k < 500; k++) {
    const lien = liens[k % 10];
    envois.push(essayer(lien).then((x) => {
      if (x && x.code === 'SALON_INCONNU') instants.push(Date.now() - t0);
      else if (x && x.code === 'TROP_DE_TENTATIVES') { refuses++; if (!(x.attente > 0 && x.attente <= 2000)) attentesOk = false; }
      else if (x && x.type === 'ferme') coupes++;
      else autres.push(x && (x.code || x.type));
    }));
    await pause(50);
  }
  await Promise.all(envois);
  await essaisLegitimes;
  const duree = (Date.now() - t0) / 1000;
  /* les 20 premiers essais partent en une seconde (un toutes les 50 ms) : le réseau a ses 20 jetons */
  const premiers = instants.filter((t) => t < 1200).length;
  const tardifs = instants.filter((t) => t >= 2000);
  const apres = tardifs.length;
  const fenetre = (25000 - 2000) / 1000;   /* le dernier essai part à 25 s */
  const debit = apres / fenetre;
  dire(instants.length + refuses === 500 && coupes === 0 && autres.length === 0, 'Q9 — 500 codes faux envoyés en ' + duree.toFixed(1) + ' s depuis ' + ATTAQUE + ' sur 10 connexions : ' + instants.length + ' examinés, ' + refuses + ' refusés sans examen, ' + coupes + ' connexion coupée');
  dire(premiers >= 20 && premiers <= 22 && debit > 0.75 && debit < 1.25, 'Q9 — débit examiné : ' + premiers + ' codes pendant la première seconde (20 jetons), puis ' + apres + ' entre 2 s et 25 s, soit ' + debit.toFixed(2) + ' par seconde');
  dire(attentesOk, 'Q9 — chaque refus porte une attente en millisecondes, entre 1 et 2 000');
  console.log('      mesure — joueur légitime de la même adresse pendant l’attaque, un essai par seconde : ' + legitimeReussites + ' entrée(s) sur ' + legitimeEssais + ' essais' + (legitimeEntre === null ? '' : ', première à ' + legitimeEntre + ' ms'));
  const voisin = await connecter(PORT, '127.0.0.1', ip('10.42.0.1'));
  const rv = await essayer(voisin);
  const rb = await essayer(voisin, cible.s.code);
  dire(rv && rv.code === 'SALON_INCONNU' && ((rb && rb.type === 'salon') || legitimeEntre !== null), 'Q9 — une autre adresse n’est pas touchée : code faux examiné (' + (rv && rv.code) + '), bon code accepté (' + (rb && (rb.code || rb.type)) + ')');
  liens.concat([legitime, voisin, cible.c]).forEach((x) => x.fin());

  /* ---- 5. seaux bornés et nettoyés ---- */
  await pause(200);
  let s = await sante(PORT);
  const avant = s && s.seaux;
  await pause(7000);   /* un jeton par seconde : pleins en 20 s au plus pour l'attaquant ; balayage toutes les 5 s */
  s = await sante(PORT);
  const pendant = s && s.seaux;
  await pause(16000);
  s = await sante(PORT);
  dire(typeof avant === 'number' && avant > 0 && s && s.seaux === 0, 'Q9 — un seau redevenu plein et inactif disparaît : ' + avant + ' seau(x) → ' + pendant + ' → ' + (s && s.seaux) + ' (vu par /sante)');
  await arreter(srv, 'SIGKILL');

  const petit = await lancer(PORT, { JEUX_MAX_SEAUX: '50' });
  c = await connecter(PORT, '127.0.0.1', ip('10.50.0.1'));
  let vide = 0;
  for (let k = 0; k < 7; k++) { const x = await connecter(PORT, '127.0.0.1', ip('10.50.0.1')); for (let n = 0; n < 3; n++) await essayer(x); x.fin(); }
  r = await essayer(c);
  vide = r && r.code === 'TROP_DE_TENTATIVES';
  for (let k = 0; k < 80; k++) { const x = await connecter(PORT, '127.0.0.1', ip('10.51.0.' + k)); await essayer(x); x.fin(); }
  s = await sante(PORT);
  dire(vide && s && s.seaux <= 50, 'Q9 — seaux bornés (réglé à 50 par JEUX_MAX_SEAUX) : 81 réseaux fautifs, ' + (s && s.seaux) + ' seaux gardés, les plus anciens évincés');
  await arreter(petit, 'SIGKILL');
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
