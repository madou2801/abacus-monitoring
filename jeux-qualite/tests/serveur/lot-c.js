/*
 * Serveur — durcissement du lot C : adresse du joueur derrière un mandataire,
 * plafonds par réseau, rétention bornée, arrêt contrôlé, messages périmés.
 *
 *   node jeux-qualite/tests/serveur/lot-c.js
 *
 * Lance ses propres instances du serveur sur des ports d'essai ; ne touche à
 * aucune instance existante.
 */
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { connecter, trame } = require('./ws2');
const SERVEUR = path.resolve(__dirname, '../../../jeux-serveur/serveur.js');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const pause = (ms) => new Promise(r => setTimeout(r, ms));

function lancer(port, env) {
  const p = spawn(process.execPath, [SERVEUR], { env: Object.assign({}, process.env, { JEUX_PORT: String(port) }, env), stdio: ['ignore', 'pipe', 'pipe'] });
  p.journal = ''; p.stdout.on('data', d => { p.journal += d; }); p.stderr.on('data', d => { p.journal += d; });
  p.fini = new Promise(r => p.on('exit', (code) => r(code)));
  return new Promise((res) => { const t = setInterval(() => { if (/l'écoute/.test(p.journal)) { clearInterval(t); res(p); } }, 30); });
}
const sante = (port) => new Promise((res) => { http.get({ host: '127.0.0.1', port, path: '/sante' }, (r) => { let b = ''; r.on('data', d => { b += d; }); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); }).on('error', () => res(null)); });
const json = (t) => { if (!t || t.op !== 1) return t; try { return JSON.parse(t.charge.toString()); } catch (e) { return null; } };
/* prochain message JSON d'un type donné, ou la trame de fermeture */
async function attendre(c, type, ms) {
  const fin = Date.now() + (ms || 1500);
  while (Date.now() < fin) {
    const t = await c.prochaine(Math.max(1, fin - Date.now()));
    if (!t) return null;
    if (t.op === 8) return { ferme: t.charge.length >= 2 ? t.charge.readUInt16BE(0) : 0 };
    const m = json(t);
    if (m && (!type || m.type === type)) return m;
  }
  return null;
}
const ip = (a) => ({ 'X-Real-IP': a });

(async () => {
  const A = 3942, B = 3943;
  const sA = await lancer(A, { JEUX_ESSAI: '1', JEUX_MAX_SALONS_PAR_IP: '5', JEUX_FRAGMENTS_MS: '1200', JEUX_SANS_SALON_MS: '4000' });

  /* ---------- /sante ---------- */
  let s = await sante(A);
  dire(s && s.statut === 'ok' && s.protocole === 2 && s.pret === true && s.connexions === 0, '/sante distingue « répond » et « prêt » : ' + JSON.stringify(s));

  /* ---------- l'adresse du joueur derrière le mandataire ---------- */
  const salonsDe = async (port, adresses) => { const out = []; for (const a of adresses) { const c = await connecter(port, '127.0.0.1', ip(a)); c.json({ type: 'creer', jeu: 'morpion' }); out.push([c, await attendre(c)]); } return out; };
  let lot = await salonsDe(A, ['10.1.1.1', '10.1.1.1', '10.1.1.1', '10.1.1.1', '10.1.1.1', '10.1.1.1']);
  const refus6 = lot[5][1];
  const autre = (await salonsDe(A, ['10.2.2.2']))[0];
  dire(lot.slice(0, 5).every(x => x[1] && x[1].type === 'salon') && refus6.code === 'TROP_DE_SALONS' && autre[1].type === 'salon' && autre[1].protocole === 2,
    'plafond de salons par réseau (réglé à 5 pour l’essai) : le 6e du réseau 10.1.1.1 est refusé (' + refus6.code + '), le réseau 10.2.2.2 n’est pas touché');
  const codeOuvert = autre[1].code;

  /* un pair qui n'est pas un mandataire déclaré ne peut pas se choisir une adresse */
  const sB = await lancer(B, { JEUX_PROXYS: '10.9.9.9', JEUX_MAX_SALONS_PAR_IP: '5' });
  const lotB = await salonsDe(B, ['10.1.0.1', '10.1.0.2', '10.1.0.3', '10.1.0.4', '10.1.0.5', '10.1.0.6']);
  dire(lotB[5][1].code === 'TROP_DE_SALONS', 'X-Real-IP venu d’un pair non déclaré est ignoré : six adresses prétendues, un seul réseau compté (' + lotB[5][1].code + ')');
  lotB.forEach(x => x[0].fin());

  /* ---------- codes essayés en vain : par connexion (seau de 3 jetons, Q9) ---------- */
  let c = await connecter(A, '127.0.0.1', ip('10.3.3.3'));
  const essayer = async (cx, code) => { cx.json({ type: 'rejoindre', code, jeu: 'morpion' }); return attendre(cx, null, 1500); };
  let r; for (let k = 0; k < 2; k++) r = await essayer(c, 'ZZZZZ' + 'ABCDEFGHJK'[k]);
  const milieu = r;
  r = await essayer(c, codeOuvert);                       /* un succès… */
  const entre = r;
  c.json({ type: 'quitter' }); await attendre(c, 'parti');
  const troisieme = await essayer(c, 'YYYYYA');
  const quatrieme = await essayer(c, 'YYYYYB');
  dire(milieu.code === 'SALON_INCONNU' && entre.type === 'salon' && troisieme && troisieme.code === 'SALON_INCONNU' &&
    quatrieme && quatrieme.code === 'TROP_DE_TENTATIVES' && quatrieme.attente > 0 && !c.ferme,
    'par connexion : 3 codes refusés vident le seau, le 4e est refusé sans examen avec une attente (' + (quatrieme && quatrieme.attente) + ' ms), un succès au milieu ne rend aucun jeton, la connexion reste ouverte');
  c.fin();

  /* ---------- codes essayés en vain : par réseau (seau de 20 jetons, Q9) ---------- */
  let total = 0;
  for (let n = 0; n < 7 && total < 20; n++) {
    const cx = await connecter(A, '127.0.0.1', ip('10.4.4.4'));
    for (let k = 0; k < 3 && total < 20; k++) { const x = await essayer(cx, 'Q' + String(10000 + total).slice(1)); if (x && x.code === 'SALON_INCONNU') total++; }
    cx.fin();
  }
  let cx = await connecter(A, '127.0.0.1', ip('10.4.4.4'));
  const bloque = await essayer(cx, codeOuvert);
  cx.json({ type: 'creer', jeu: 'morpion' }); const creeQuandMeme = await attendre(cx);
  cx.fin();
  /* le salon ouvert a été pris puis rendu par l'essai précédent : il a une place libre */
  cx = await connecter(A, '127.0.0.1', ip('10.5.5.5'));
  const voisin = await essayer(cx, codeOuvert);
  dire(total === 20 && bloque && bloque.code === 'TROP_DE_TENTATIVES' && creeQuandMeme.type === 'salon' && voisin && voisin.type === 'salon',
    'par réseau : après 20 codes refusés, le seau du réseau 10.4.4.4 est vide — même un bon code est refusé sans examen (' + (bloque && bloque.code) + ', attente ' + (bloque && bloque.attente) + ' ms) — mais il peut encore créer ; le réseau 10.5.5.5 rejoint normalement (suite : reseau-partage.js, q9-seaux.js)');

  /* ---------- message périmé ---------- */
  const etat = await attendre(cx, 'etat');
  const hote = autre[0];
  let eh; do { eh = await attendre(hote, 'etat', 800); } while (eh && eh.joueurs.filter(j => j.present).length < 2);
  const qui = etat.partie.trait === etat.vous ? cx : hote;
  qui.json({ type: 'coup', coup: 4, manche: 99, numero: 0 }); const perime = await attendre(qui, 'erreur');
  qui.json({ type: 'coup', coup: 4, manche: etat.manche, numero: 0 }); const bon = await attendre(qui, 'etat');
  dire(etat.protocole === 2 && typeof etat.manche === 'number' && perime && perime.code === 'PERIME' && bon && bon.partie.coups === 1,
    'un coup portant le numéro d’une autre manche est refusé (' + (perime && perime.code) + '), le même coup avec le bon numéro passe');

  /* ---------- rafale de messages ---------- */
  c = await connecter(A, '127.0.0.1', ip('10.6.6.6'));
  for (let k = 0; k < 230; k++) c.json({ type: 'ping' });
  let fermeRafale = null; for (let k = 0; k < 260 && !fermeRafale; k++) { const x = await c.prochaine(800); if (!x) break; if (x.op === 8) fermeRafale = x.charge.readUInt16BE(0); }
  dire(fermeRafale === 1008, 'plus de 200 messages en dix secondes : connexion fermée (' + fermeRafale + ')');

  /* ---------- rétention : message jamais fini, trame jamais finie, connexion sans salon ---------- */
  const c1 = await connecter(A, '127.0.0.1', ip('10.7.7.1'));
  c1.envoyer(0x1, '{"type":', false);                          /* premier fragment, jamais de suite */
  const c2 = await connecter(A, '127.0.0.1', ip('10.7.7.2'));
  c2.brut(trame(0x1, '{"type":"ping"}').subarray(0, 3));       /* trois octets d'une trame */
  const c3 = await connecter(A, '127.0.0.1', ip('10.7.7.3'));  /* ne fait rien du tout */
  const t0 = Date.now();
  const f1 = await attendre(c1, null, 4500), d1 = Date.now() - t0;
  const f2 = await attendre(c2, null, 4500);
  const f3 = await attendre(c3, null, 7000), d3 = Date.now() - t0;
  const vivant = !hote.ferme;
  dire(f1 && f1.ferme === 1008 && f2 && f2.ferme === 1008, 'un message fragmenté jamais fini et une trame jamais finie sont rendus après le délai (réglé à 1,2 s) : fermés en ' + d1 + ' ms');
  dire(f3 && f3.ferme === 1001 && d3 >= 3500 && vivant, 'une connexion qui n’entre dans aucun salon est fermée après le délai (réglé à 4 s : ' + d3 + ' ms) ; un joueur en salon reste connecté');

  /* ---------- origine, méthode, encodage des longueurs, motif de fermeture ---------- */
  const refuse = async (entetes) => { try { const x = await connecter(A, '127.0.0.1', entetes); x.fin(); return 'accepté'; } catch (e) { return String(e.message).replace('handshake refusé : ', ''); } };
  const tiers = await refuse({ Origin: 'https://ailleurs.example' });
  const sien = await refuse({ Origin: 'http://local' });           /* le client d'essai annonce « Host: local » */
  const illisible = await refuse({ Origin: 'n importe quoi' });
  dire(/403/.test(tiers) && sien === 'accepté' && /403/.test(illisible), 'origine : une page tierce est refusée (' + tiers + '), le site lui-même accepté, une origine illisible refusée');
  const methode = await new Promise((res) => { const r = http.request({ host: '127.0.0.1', port: A, path: '/site/', method: 'POST' }, (x) => { x.resume(); res(x.statusCode); }); r.on('error', () => res(0)); r.end('x'); });
  dire(methode === 405, 'méthode : un POST sur un fichier est refusé (' + methode + ')');
  const masque = Buffer.from([1, 2, 3, 4]);
  const cl = await connecter(A, '127.0.0.1', ip('10.7.8.1'));
  /* « ping » de 15 octets annoncé sur la forme longue (126 + deux octets) */
  const charge = Buffer.from('{"type":"ping"}'); const m2 = Buffer.from(charge); for (let k = 0; k < m2.length; k++) m2[k] ^= masque[k % 4];
  cl.brut(Buffer.concat([Buffer.from([0x81, 0x80 | 126, 0, charge.length]), masque, m2]));
  const fl = await attendre(cl, null, 1500);
  const cm = await connecter(A, '127.0.0.1', ip('10.7.8.2'));
  cm.envoyer(0x8, Buffer.from([0x03, 0xe8, 0xff, 0xfe]));           /* code 1000 suivi d'un motif qui n'est pas de l'UTF-8 */
  const fm = await attendre(cm, null, 1500);
  dire(fl && fl.ferme === 1002 && fm && fm.ferme === 1007, 'trames : longueur non minimale refusée (' + (fl && fl.ferme) + '), motif de fermeture mal encodé refusé (' + (fm && fm.ferme) + ')');

  /* ---------- une erreur reste confinée à sa connexion ---------- */
  const fautif = await connecter(A, '127.0.0.1', ip('10.7.9.1'));
  const voisinVivant = await connecter(A, '127.0.0.1', ip('10.7.9.2'));
  fautif.envoyer(0x2, 'essai-panne-trame');                  /* lève dans le décodage, hors du try des messages */
  await pause(400);
  voisinVivant.json({ type: 'ping' }); const pong = await attendre(voisinVivant, null, 1500);   /* n'importe quelle réponse prouve qu'il est servi */
  s = await sante(A);
  dire(fautif.ferme && pong && !pong.ferme && s && s.statut === 'ok' && /Erreur confinée \(trame\)/.test(sA.journal) && !/arrêt/.test(sA.journal),
    'une erreur levée pendant le décodage d’une trame ferme cette connexion et elle seule : le voisin répond, le serveur ne s’arrête pas');

  /* données aléatoires : 400 connexions WebSocket et 150 requêtes HTTP de n'importe quoi */
  const net = require('net'), crypto = require('crypto');
  const confinesAvant = (sA.journal.match(/Erreur confinée/g) || []).length;
  for (let lot = 0; lot < 8; lot++) {
    const ouvertes = await Promise.all(Array.from({ length: 50 }, (_, k) => connecter(A, '127.0.0.1', ip('10.' + (20 + lot) + '.' + (k % 250) + '.7')).catch(() => null)));
    for (const cx of ouvertes) {
      if (!cx) continue;
      const n = 1 + crypto.randomInt(6);
      for (let k = 0; k < n; k++) {
        const b = crypto.randomBytes(1 + crypto.randomInt(300));
        if (crypto.randomInt(3)) b[1] |= 0x80;               /* souvent masqué, pour dépasser le premier contrôle */
        if (crypto.randomInt(2)) b[0] &= 0x8f;               /* souvent sans bits réservés */
        try { cx.brut(b); } catch (e) {}
      }
    }
    await pause(120);
    ouvertes.forEach(cx => cx && cx.fin());
  }
  await Promise.all(Array.from({ length: 150 }, () => new Promise((res) => {
    const so = net.connect(A, '127.0.0.1', () => { so.write(crypto.randomBytes(20 + crypto.randomInt(400))); if (crypto.randomInt(2)) so.write('\r\n\r\n'); setTimeout(() => { so.destroy(); res(); }, 150); });
    so.on('error', () => res());
  })));
  await pause(300);
  s = await sante(A);
  const confines = (sA.journal.match(/Erreur confinée/g) || []).length - confinesAvant;
  dire(s && s.statut === 'ok' && sA.exitCode === null && confines === 0,
    'données aléatoires : après 400 connexions et 150 requêtes de n’importe quoi, le serveur répond toujours, et le décodeur n’a levé aucune erreur (' + confines + ' confinée)');

  /* ---------- arrêt contrôlé sur exception non rattrapée ---------- */
  s = await sante(A);
  const temoin = await connecter(A, '127.0.0.1', ip('10.8.8.8'));
  hote.json({ type: 'essai-panne' });
  const f4 = await attendre(temoin, null, 2500);
  const code = await Promise.race([sA.fini, pause(3000).then(() => 'toujours en vie')]);
  const apres = await sante(A);
  dire(f4 && f4.ferme === 1012 && code === 1 && apres === null && /Exception non rattrapée, arrêt/.test(sA.journal),
    'exception hors de tout try : journal écrit, joueurs prévenus (' + (f4 && f4.ferme) + '), processus arrêté (code ' + code + ') pour être relancé par le superviseur');

  /* ---------- arrêt demandé ---------- */
  const t2 = await connecter(B, '127.0.0.1');
  sB.kill('SIGTERM');
  const f5 = await attendre(t2, null, 2500);
  const codeB = await Promise.race([sB.fini, pause(3000).then(() => 'toujours en vie')]);
  dire(f5 && f5.ferme === 1012 && codeB === 0, 'SIGTERM : joueurs prévenus (1012), sortie propre (code ' + codeB + ')');

  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
