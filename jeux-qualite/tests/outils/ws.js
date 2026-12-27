/* Client WebSocket minimal pour les bancs d'essai : masquage, trames brutes,
   en-têtes supplémentaires au besoin (X-Real-IP, pour simuler un mandataire). */
'use strict';
const net = require('net');
const crypto = require('crypto');

function trame(op, charge, fin = true, rsv = 0) {
  const c = Buffer.isBuffer(charge) ? charge : Buffer.from(String(charge), 'utf8');
  const n = c.length;
  let ent;
  if (n < 126) { ent = Buffer.alloc(2); ent[1] = 0x80 | n; }
  else if (n < 65536) { ent = Buffer.alloc(4); ent[1] = 0x80 | 126; ent.writeUInt16BE(n, 2); }
  else { ent = Buffer.alloc(10); ent[1] = 0x80 | 127; ent.writeBigUInt64BE(BigInt(n), 2); }
  ent[0] = (fin ? 0x80 : 0) | (rsv << 4) | op;
  const clef = crypto.randomBytes(4);
  const masque = Buffer.from(c);
  for (let k = 0; k < masque.length; k++) masque[k] ^= clef[k & 3];
  return Buffer.concat([ent, clef, masque]);
}

/* Décode les trames reçues du serveur (non masquées). */
function lire(buf) {
  const out = [];
  let i = 0;
  while (i + 2 <= buf.length) {
    const fin = (buf[i] & 0x80) !== 0;
    const op = buf[i] & 0x0f;
    let taille = buf[i + 1] & 0x7f;
    let j = i + 2;
    if (taille === 126) { if (j + 2 > buf.length) break; taille = buf.readUInt16BE(j); j += 2; }
    else if (taille === 127) { if (j + 8 > buf.length) break; taille = Number(buf.readBigUInt64BE(j)); j += 8; }
    if (j + taille > buf.length) break;
    out.push({ fin, op, charge: buf.subarray(j, j + taille) });
    i = j + taille;
  }
  return { trames: out, reste: buf.subarray(i) };
}

function connecter(port, hote = '127.0.0.1', entetes = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, hote);
    const clef = crypto.randomBytes(16).toString('base64');
    let phase = 'handshake';
    let tampon = Buffer.alloc(0);
    const recues = [];
    const attentes = [];
    const client = {
      socket,
      recues,
      envoyer(op, charge, fin = true, rsv = 0) { socket.write(trame(op, charge, fin, rsv)); },
      json(o) { client.envoyer(0x1, JSON.stringify(o)); },
      brut(b) { socket.write(b); },
      ferme: false,
      /* attend la prochaine trame, ou null après délai */
      prochaine(ms = 1500) {
        if (recues.length) return Promise.resolve(recues.shift());
        return new Promise((res) => {
          /* Le guetteur doit être retiré de la file à l'expiration, sinon il
             avale la trame suivante alors que sa promesse est déjà tenue. */
          const guetteur = (v) => { clearTimeout(t); res(v); };
          const t = setTimeout(() => {
            const k = attentes.indexOf(guetteur);
            if (k >= 0) attentes.splice(k, 1);
            res(null);
          }, ms);
          attentes.push(guetteur);
        });
      },
      fin() { try { socket.destroy(); } catch (e) {} }
    };
    socket.on('error', (e) => { client.ferme = true; if (phase === 'handshake') reject(e); });
    socket.on('close', () => { client.ferme = true; while (attentes.length) attentes.shift()(null); });
    socket.on('data', (bloc) => {
      tampon = Buffer.concat([tampon, bloc]);
      if (phase === 'handshake') {
        const fin = tampon.indexOf('\r\n\r\n');
        if (fin === -1) return;
        const entete = tampon.subarray(0, fin).toString();
        tampon = tampon.subarray(fin + 4);
        if (!/101/.test(entete)) { reject(new Error('handshake refusé : ' + entete.split('\r\n')[0])); return; }
        phase = 'ws';
        resolve(client);
      }
      const { trames, reste } = lire(tampon);
      tampon = reste;
      for (const t of trames) {
        if (attentes.length) attentes.shift()(t);
        else recues.push(t);
      }
    });
    socket.write(
      'GET /ws HTTP/1.1\r\nHost: local\r\nUpgrade: websocket\r\n' +
      'Connection: Upgrade\r\nSec-WebSocket-Key: ' + clef + '\r\nSec-WebSocket-Version: 13\r\n' +
      Object.keys(entetes).map((k) => k + ': ' + entetes[k] + '\r\n').join('') + '\r\n'
    );
  });
}

module.exports = { connecter, trame, lire };
