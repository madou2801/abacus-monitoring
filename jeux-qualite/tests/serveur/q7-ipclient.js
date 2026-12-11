/*
 * ipClient (point 8 du propriétaire) : X-Real-IP n'est lu que si la connexion
 * vient d'une adresse de JEUX_PROXYS ; sinon ignoré. Valeurs multiples, vides
 * ou invalides : ignorées (l'adresse de la connexion compte).
 *
 * Observé par le plafond de salons par réseau, réglé à 1 : deux connexions
 * comptées comme un même réseau ne peuvent pas ouvrir deux salons.
 *
 *   node jeux-qualite/tests/serveur/q7-ipclient.js
 *
 * Lance ses propres instances (ports 3944 et 3945 ; pas en même temps que
 * reseau-partage.js ni redemarrage.js).
 */
const net = require('net'), crypto = require('crypto');
const { lancer, arreter, compteur, lire, trame } = require('./ws2');
const { dire, finir } = compteur();

/* Connexion avec des lignes d'en-tête brutes (pour envoyer deux X-Real-IP). */
function ouvrir(port, lignes) {
  return new Promise((res, rej) => {
    const so = net.connect(port, '127.0.0.1');
    let tampon = Buffer.alloc(0), pret = false;
    const recues = [];
    so.on('error', rej);
    so.on('data', (b) => {
      tampon = Buffer.concat([tampon, b]);
      if (!pret) { const i = tampon.indexOf('\r\n\r\n'); if (i < 0) return; pret = true; tampon = tampon.subarray(i + 4); res(c); }
      const { trames, reste } = lire(tampon); tampon = reste; trames.forEach((t) => recues.push(t));
    });
    const c = {
      creer() {
        so.write(trame(1, JSON.stringify({ type: 'creer', jeu: 'morpion', protocole: 2 })));
        return new Promise((r) => { const t0 = Date.now(); const i = setInterval(() => { const t = recues.shift(); if (t || Date.now() - t0 > 1500) { clearInterval(i); r(t ? JSON.parse(t.charge.toString()) : null); } }, 10); });
      },
      fin() { so.destroy(); }
    };
    so.write('GET /ws HTTP/1.1\r\nHost: local\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + crypto.randomBytes(16).toString('base64') +
      '\r\nSec-WebSocket-Version: 13\r\n' + lignes.map((l) => l + '\r\n').join('') + '\r\n');
  });
}
async function creer(port, lignes) { const c = await ouvrir(port, lignes); const r = await c.creer(); return { c, r: r && (r.type === 'salon' ? 'ouvert' : r.code) }; }

(async () => {
  const A = 3944, B = 3945;
  const sA = await lancer(A, { JEUX_MAX_SALONS_PAR_IP: '1' });
  const garder = [];
  const essai = async (lignes) => { const x = await creer(A, lignes); garder.push(x.c); return x.r; };

  /* depuis un mandataire déclaré (127.0.0.1, la valeur par défaut) */
  const r1 = await essai(['X-Real-IP: 10.0.0.1']);
  const r2 = await essai(['X-Real-IP: 10.0.0.2']);
  const r3 = await essai(['X-Real-IP: 10.0.0.1']);
  const r4 = await essai(['X-Real-IP: ::ffff:10.0.0.1']);
  dire(r1 === 'ouvert' && r2 === 'ouvert' && r3 === 'TROP_DE_SALONS' && r4 === 'TROP_DE_SALONS',
    'mandataire déclaré : X-Real-IP est lu (10.0.0.1 ' + r1 + ', 10.0.0.2 ' + r2 + ', 10.0.0.1 de nouveau ' + r3 + ', ::ffff:10.0.0.1 ' + r4 + ')');
  const v1 = await essai(['X-Real-IP: 2001:db8:1:2::1']);
  const v2 = await essai(['X-Real-IP: 2001:db8:1:2:ffff:ffff:ffff:ffff']);
  const v3 = await essai(['X-Real-IP: 2001:db8:1:3::1']);
  dire(v1 === 'ouvert' && v2 === 'TROP_DE_SALONS' && v3 === 'ouvert', 'IPv6 : même /64 compté comme un réseau (' + v2 + '), autre /64 distinct (' + v3 + ')');

  /* valeurs vides, invalides, multiples : l'adresse de la connexion (127.0.0.1) */
  const base = await essai([]);
  const cas = [
    ['vide', ['X-Real-IP: ']],
    ['invalide', ['X-Real-IP: pas-une-adresse']],
    ['adresse et port', ['X-Real-IP: 10.0.0.9:443']],
    ['deux valeurs sur une ligne', ['X-Real-IP: 10.0.0.3, 10.0.0.4']],
    ['deux en-têtes', ['X-Real-IP: 10.0.0.5', 'x-real-ip: 10.0.0.6']],
    ['invalide, avec X-Forwarded-For choisi par le client', ['X-Real-IP: n-importe', 'X-Forwarded-For: 10.0.0.7']],
    ['absent, avec X-Forwarded-For choisi par le client', ['X-Forwarded-For: 10.0.0.8, 10.0.0.9']]
  ];
  dire(base === 'ouvert', '(témoin) sans X-Real-IP, la connexion compte pour 127.0.0.1 : ' + base);
  for (const [nom, lignes] of cas) {
    const r = await essai(lignes);
    dire(r === 'TROP_DE_SALONS', 'X-Real-IP ' + nom + ' : ignoré, compté pour 127.0.0.1 (' + r + ')');
  }
  garder.forEach((c) => c.fin());
  await arreter(sA, 'SIGKILL');

  /* depuis une adresse qui n'est pas un mandataire déclaré */
  const sB = await lancer(B, { JEUX_PROXYS: '10.9.9.9', JEUX_MAX_SALONS_PAR_IP: '1' });
  const b1 = await creer(B, ['X-Real-IP: 10.0.0.1']);
  const b2 = await creer(B, ['X-Real-IP: 10.0.0.2']);
  const b3 = await creer(B, ['X-Forwarded-For: 10.0.0.3']);
  dire(b1.r === 'ouvert' && b2.r === 'TROP_DE_SALONS' && b3.r === 'TROP_DE_SALONS', 'pair non déclaré (JEUX_PROXYS=10.9.9.9) : X-Real-IP et X-Forwarded-For ignorés (' + b1.r + ', ' + b2.r + ', ' + b3.r + ')');
  [b1, b2, b3].forEach((x) => x.c.fin());
  await arreter(sB, 'SIGKILL');
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
