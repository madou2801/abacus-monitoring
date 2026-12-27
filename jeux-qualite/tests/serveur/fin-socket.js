/*
 * Compte rendu n° 6, §8 — fin de socket sans trame de fermeture, et
 * connexion remplacée (4001).
 *   1. Un client qui ferme sa moitié de socket (FIN) sans trame Close doit
 *      être vu absent tout de suite, pas à la sonde de vie (25 à 50 s).
 *   2. Une connexion remplacée par une autre sur la même place (fermeture
 *      4001) ne doit plus faire appliquer aucune action, même si elle
 *      continue d'envoyer des trames avant que sa socket soit coupée.
 *
 *   node jeux-qualite/tests/serveur/fin-socket.js
 *
 * Lance sa propre instance du serveur (port 3953).
 */
const net = require('net'), crypto = require('crypto');
const { connecter, lancer, arreter, attendre, trame, lire, pause, compteur } = require('./ws2');
const PORT = 3953;
const { dire, finir } = compteur();
const ip = (a) => ({ 'X-Real-IP': a });

/* Client brut à moitié ouvrable (allowHalfOpen) : il peut encore écrire après
   avoir reçu la fermeture du serveur, ce qu'un client ordinaire ne fait pas. */
function clientBrut(entetes) {
  return new Promise((res, rej) => {
    const s = net.connect({ port: PORT, host: '127.0.0.1', allowHalfOpen: true });
    let tampon = Buffer.alloc(0), poignee = false;
    const c = { s, messages: [], ferme: null, json: (o) => s.write(trame(0x1, JSON.stringify(o))) };
    s.on('error', () => {});
    s.on('connect', () => {
      s.write('GET /ws HTTP/1.1\r\nHost: 127.0.0.1:' + PORT + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + crypto.randomBytes(16).toString('base64') + '\r\nSec-WebSocket-Version: 13\r\n' +
        Object.keys(entetes || {}).map((k) => k + ': ' + entetes[k] + '\r\n').join('') + '\r\n');
    });
    s.on('data', (d) => {
      tampon = Buffer.concat([tampon, d]);
      if (!poignee) {
        const i = tampon.indexOf('\r\n\r\n'); if (i < 0) return;
        if (!/ 101 /.test(tampon.subarray(0, i).toString())) { rej(new Error('poignée refusée')); return; }
        poignee = true; tampon = tampon.subarray(i + 4); res(c);
      }
      const r = lire(tampon); tampon = r.reste;
      for (const t of r.trames) {
        if (t.op === 0x8) c.ferme = t.charge.length >= 2 ? t.charge.readUInt16BE(0) : 0;
        else if (t.op === 0x1) { try { c.messages.push(JSON.parse(t.charge.toString())); } catch (e) {} }
      }
    });
  });
}

(async () => {
  const srv = await lancer(PORT, {});

  /* ---- 1. FIN sans trame de fermeture ---- */
  const a = await connecter(PORT, '127.0.0.1', ip('10.90.0.1'));
  a.json({ type: 'creer', jeu: 'morpion', nom: 'A' });
  const sa = await attendre(a, 'salon');
  const b = await connecter(PORT, '127.0.0.1', ip('10.90.0.2'));
  b.json({ type: 'rejoindre', jeu: 'morpion', code: sa.code, nom: 'B' });
  const sb = await attendre(b, 'salon');
  await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].present);
  const t0 = Date.now();
  b.socket.end();                                       /* FIN seul, aucune trame Close */
  const vu = await attendre(a, (m) => m.type === 'etat' && !m.joueurs[sb.place - 1].present, 3000);
  const delai = Date.now() - t0;
  dire(!!vu && delai < 1000, 'fin de socket (FIN) sans trame de fermeture : l’adversaire est vu absent en ' + (vu ? delai + ' ms' : 'plus de 3 s (attente de la sonde de vie, 25 à 50 s)'));
  await pause(300);
  dire(b.ferme === true, 'fin de socket : le serveur ferme aussi sa moitié (socket du client ' + (b.ferme ? 'fermée' : 'TOUJOURS ouverte') + ')');
  const ra = await connecter(PORT, '127.0.0.1', ip('10.90.0.2'));
  ra.json({ type: 'reprendre', jeu: 'morpion', code: sa.code, jeton: sb.jeton });
  const rep = await attendre(ra, 'salon');
  dire(rep && rep.type === 'salon', 'fin de socket : la place reste à son joueur, qui la reprend (' + (rep && (rep.code || rep.type)) + ')');

  /* ---- 2. connexion remplacée (4001) : plus aucune action ---- */
  const e0 = await attendre(a, (m) => m.type === 'etat' && m.joueurs.every((j) => j.present), 2000);
  const placeTrait = e0 && e0.partie.trait;
  const jetonTrait = placeTrait === sa.place ? sa.jeton : sb.jeton;
  const autre = placeTrait === sa.place ? ra : a;      /* l'adversaire, qui regarde */
  /* l'ancienne connexion du joueur au trait : un client brut qui reprend sa place */
  const vieille = await clientBrut(ip('10.90.0.3'));
  vieille.json({ type: 'reprendre', protocole: 2, jeu: 'morpion', code: sa.code, jeton: jetonTrait });
  await pause(300);
  const neuve = await connecter(PORT, '127.0.0.1', ip('10.90.0.4'));
  neuve.json({ type: 'reprendre', jeu: 'morpion', code: sa.code, jeton: jetonTrait });
  await attendre(neuve, 'salon');
  const en = await attendre(neuve, 'etat');
  await pause(200);
  autre.recues.splice(0);
  const avant = vieille.messages.length;
  /* l'ancienne, fermée en 4001, envoie quand même un coup juste, une revanche et un départ */
  vieille.json({ type: 'coup', coup: 4, manche: en.manche, numero: en.partie.coups });
  vieille.json({ type: 'nouvelle', manche: en.manche });
  vieille.json({ type: 'quitter' });
  const vuAutre = await attendre(autre, (m) => m.type === 'etat', 800);
  const r = await (async () => { neuve.recues.splice(0); neuve.json({ type: 'coup', coup: 4, manche: en.manche, numero: en.partie.coups }); return attendre(neuve, (m) => m.type === 'etat' || m.type === 'erreur'); })();
  dire(vieille.ferme === 4001 && !vuAutre && vieille.messages.length === avant && r && r.type === 'etat' && r.partie.coups === 1 && r.joueurs.every((j) => j.present),
    'connexion remplacée (fermée en ' + vieille.ferme + ') : son coup, sa revanche et son départ envoyés après coup ne font rien (' + (vuAutre ? 'ÉTAT DIFFUSÉ à l’adversaire' : 'aucun état diffusé') +
    ') ; le même coup par la nouvelle connexion est appliqué (' + (r && (r.type === 'etat' ? r.partie.coups + ' coup, deux joueurs présents' : r.code)) + ')');
  vieille.s.destroy();
  [a, ra, neuve].forEach((x) => x.fin());
  await arreter(srv, 'SIGKILL');
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
