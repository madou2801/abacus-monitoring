/*
 * Outils des bancs « arbitrages » de la bataille navale : un serveur de jeu
 * SIMULÉ, qui parle soit l'ancien protocole (1, celui du commit 7749f73), soit
 * le nouveau (2, celui de commun.md). Rien ici n'est servi ni déployé.
 *
 * Pourquoi simuler : le vrai serveur passe au protocole 2 dans une autre copie
 * de travail. Ce faux serveur n'en reprend que ce que la page voit : codes de
 * salon, jetons, erreurs et leurs codes, fermetures (1000, 4001), numéro des
 * coups. Les règles de la bataille y sont réduites au strict nécessaire (un tir
 * sur une case d'un navire touche ; plus aucune case : fini).
 *
 * C'est une vraie socket (poignée de main RFC 6455, trames) : la page s'y
 * connecte avec son WebSocket natif, et Playwright voit passer ses messages.
 *
 *   const F = require('./arbitrages-outils');
 *   const srv = await F.fauxServeur(3913, { protocole: 2 });
 *   srv.page('/ancien/', htmlDeLAncienneVersion);   // sert une autre version
 *   ... srv.recus (tous les messages reçus), srv.fermetures, srv.regler({...})
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const RACINE = path.resolve(__dirname, '../../..');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MERS = { '10': { n: 10 }, '8': { n: 8 } };
const TAILLES = { 'porte-avions': 5, 'croiseur': 4, 'contre-torpilleur': 3, 'sous-marin': 3, 'torpilleur': 2 };

/* La page du commit de départ, telle qu'un navigateur l'a gardée en cache. */
function ancienneVersion() {
  return execFileSync('git', ['show', '7749f73:bataille/index.html'], { cwd: RACINE, encoding: 'utf8', maxBuffer: 8 << 20 });
}

/* ---- Trames ---- */
function trame(op, charge) {
  const c = Buffer.isBuffer(charge) ? charge : Buffer.from(String(charge), 'utf8');
  let ent;
  if (c.length < 126) { ent = Buffer.alloc(2); ent[1] = c.length; }
  else if (c.length < 65536) { ent = Buffer.alloc(4); ent[1] = 126; ent.writeUInt16BE(c.length, 2); }
  else { ent = Buffer.alloc(10); ent[1] = 127; ent.writeBigUInt64BE(BigInt(c.length), 2); }
  ent[0] = 0x80 | op;
  return Buffer.concat([ent, c]);
}

function fauxServeur(port, reglages, hote) {
  const R = Object.assign({
    protocole: 2,
    /* plus petit protocole accepté dans creer/rejoindre/reprendre (2 par défaut
       au protocole 2 ; aucun contrôle au protocole 1, comme l'ancien serveur) */
    minimum: null,
    /* rejoindre refusé pour TROP_DE_TENTATIVES (attente en ms ; null = jamais) */
    trop: null,
    /* le prochain tir est appliqué, puis la connexion du tireur est coupée net
       (RST) avant que l'état ne lui parvienne */
    couperApresTir: false
  }, reglages || {});
  const salons = new Map();
  const recus = [];          /* { conn, m } de toutes les connexions */
  const fermetures = [];     /* { conn, code } fermetures décidées par le serveur */
  const connexions = new Set();
  const pages = { '/bataille/': () => fs.readFileSync(path.join(RACINE, 'bataille/index.html')) };
  let requetesSw = 0, numeroConn = 0, refus = false;

  const httpSrv = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/bataille/sw.js') {
      requetesSw++;
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(fs.readFileSync(path.join(RACINE, 'bataille/sw.js')));
      return;
    }
    const fich = /^\/bataille\/(manifest\.webmanifest|icon\.svg)$/.exec(url);
    if (fich) { res.writeHead(200); res.end(fs.readFileSync(path.join(RACINE, 'bataille', fich[1]))); return; }
    const p = pages[url] || (url.slice(-10) === 'index.html' && pages[url.slice(0, -10)]);
    if (!p) { res.writeHead(404); res.end('absent'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(typeof p === 'function' ? p() : p);
  });

  httpSrv.on('upgrade', (req, sock) => {
    if (req.url.split('?')[0] !== '/ws' || refus) { sock.destroy(); return; }
    const acc = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
    const conn = { id: ++numeroConn, sock, ouverte: true, moi: null };
    connexions.add(conn);
    conn.envoyer = (o) => { if (conn.ouverte) sock.write(trame(1, JSON.stringify(o))); };
    conn.fermer = (code, motif) => {
      if (!conn.ouverte) return;
      fermetures.push({ conn: conn.id, code });
      const b = Buffer.alloc(2); b.writeUInt16BE(code, 0);
      sock.write(trame(8, Buffer.concat([b, Buffer.from(motif || '')])));
      conn.ouverte = false;
      sock.end();
      partir(conn);
    };
    conn.couper = () => { conn.ouverte = false; try { sock.resetAndDestroy(); } catch (e) { sock.destroy(); } partir(conn); };
    let tampon = Buffer.alloc(0);
    sock.on('data', (d) => {
      tampon = Buffer.concat([tampon, d]);
      for (;;) {
        if (tampon.length < 2) return;
        const op = tampon[0] & 0x0f;
        let n = tampon[1] & 0x7f, j = 2;
        if (n === 126) { if (tampon.length < 4) return; n = tampon.readUInt16BE(2); j = 4; }
        else if (n === 127) { if (tampon.length < 10) return; n = Number(tampon.readBigUInt64BE(2)); j = 10; }
        if (tampon.length < j + 4 + n) return;
        const clef = tampon.subarray(j, j + 4);
        const c = Buffer.from(tampon.subarray(j + 4, j + 4 + n));
        for (let k = 0; k < c.length; k++) c[k] ^= clef[k & 3];
        tampon = tampon.subarray(j + 4 + n);
        if (op === 8) { if (conn.ouverte) { conn.ouverte = false; try { sock.end(trame(8, c.subarray(0, 2))); } catch (e) {} } partir(conn); return; }
        if (op === 9) { sock.write(trame(10, c)); continue; }
        if (op !== 1) continue;
        let m = null;
        try { m = JSON.parse(c.toString('utf8')); } catch (e) {}
        recus.push({ conn: conn.id, m: m });
        if (m) traiter(conn, m);
      }
    });
    sock.on('close', () => { conn.ouverte = false; partir(conn); connexions.delete(conn); });
    sock.on('error', () => {});
  });

  function partir(conn) {
    if (!conn.moi) return;
    const j = conn.moi.salon.joueurs.find((x) => x.place === conn.moi.place);
    if (j && j.conn === conn) { j.conn = null; diffuser(conn.moi.salon); }
  }

  function codeNeuf() {
    const lg = R.protocole >= 2 ? 6 : 4;
    for (;;) {
      let c = '';
      for (let i = 0; i < lg; i++) c += ALPHABET[crypto.randomInt(ALPHABET.length)];
      if (!salons.has(c)) return c;
    }
  }

  function etatNeuf(mer, ouvreur) {
    const n = MERS[mer].n;
    return { largeur: n, mer: mer, flottes: { 1: null, 2: null }, tirs: { 1: new Array(n * n).fill(0), 2: new Array(n * n).fill(0) },
             coules: { 1: [], 2: [] }, trait: ouvreur, coups: [], fini: 0 };
  }

  function vue(s, pour) {
    const e = s.etat, adv = 3 - pour, mienne = e.flottes[pour];
    return {
      type: 'etat', protocole: R.protocole, code: s.code, jeu: s.jeu, nomJeu: 'Bataille navale', options: s.options,
      manche: s.manche, score: s.score, vous: pour,
      joueurs: [1, 2].map((p) => { const j = s.joueurs.find((x) => x.place === p); return { place: p, nom: j ? j.nom : null, present: !!(j && j.conn && j.conn.ouverte) }; }),
      partie: {
        largeur: e.largeur, hauteur: e.largeur, phase: e.flottes[1] && e.flottes[2] ? 'bataille' : 'placement',
        pret: { 1: !!e.flottes[1], 2: !!e.flottes[2] },
        maFlotte: mienne ? mienne.map((x) => Object.assign({}, x)) : null,
        mesTirs: e.tirs[pour], tirsRecus: e.tirs[adv], coulesChezLui: e.coules[pour],
        trait: e.trait, fini: e.fini, coups: e.coups.length
      }
    };
  }

  function diffuser(s) { for (const j of s.joueurs) if (j.conn && j.conn.ouverte) j.conn.envoyer(vue(s, j.place)); }

  function entrer(conn, s, place, jeton) {
    conn.moi = { salon: s, place };
    conn.envoyer({ type: 'salon', protocole: R.protocole, code: s.code, place, jeton, jeu: s.jeu, options: s.options });
    diffuser(s);
  }

  function traiter(conn, m) {
    const erreur = (message, code, plus) => conn.envoyer(Object.assign({ type: 'erreur', message, code: code || 'AUTRE' }, plus || {}));
    const entree = m.type === 'creer' || m.type === 'rejoindre' || m.type === 'reprendre';
    const minimum = R.minimum !== null ? R.minimum : (R.protocole >= 2 ? 2 : 0);
    if (entree && minimum && !(typeof m.protocole === 'number' && m.protocole >= minimum)) {
      return erreur('Le jeu a été mis à jour : rechargez la page pour continuer.', 'MISE_A_JOUR');
    }
    if (entree && conn.moi) return erreur('Vous êtes déjà dans un salon.', 'DEJA_DANS_UN_SALON');

    if (m.type === 'creer') {
      const mer = m.options && MERS[m.options.mer] ? String(m.options.mer) : '10';
      const s = { code: codeNeuf(), jeu: m.jeu, options: { mer }, manche: 1, score: { 1: 0, 2: 0, nulles: 0 }, joueurs: [], etat: etatNeuf(mer, 1) };
      salons.set(s.code, s);
      const jeton = crypto.randomBytes(16).toString('hex');
      s.joueurs.push({ place: 1, nom: m.nom || 'Joueur 1', jeton, conn });
      return entrer(conn, s, 1, jeton);
    }
    if (m.type === 'rejoindre') {
      if (R.trop !== null) {
        return R.protocole >= 2
          ? erreur('Trop de codes essayés depuis ce réseau.', 'TROP_DE_TENTATIVES', { attente: R.trop })
          : erreur('Trop de codes essayés depuis ce réseau. Réessayez dans un instant.', 'TROP_DE_TENTATIVES');
      }
      const s = salons.get(String(m.code || '').toUpperCase());
      if (!s) return erreur('Aucun salon ne porte ce code.', 'SALON_INCONNU');
      if (m.jeu && m.jeu !== s.jeu) return erreur('Ce code est celui d’une partie de Morpion.', 'JEU_INCOMPATIBLE');
      if (s.joueurs.length >= 2) return erreur('Ce salon est complet.', 'SALON_COMPLET');
      const jeton = crypto.randomBytes(16).toString('hex');
      const place = s.joueurs.some((x) => x.place === 1) ? 2 : 1;
      s.joueurs.push({ place, nom: m.nom || 'Joueur ' + place, jeton, conn });
      return entrer(conn, s, place, jeton);
    }
    if (m.type === 'reprendre') {
      const s = salons.get(String(m.code || '').toUpperCase());
      const j = s && (!m.jeu || m.jeu === s.jeu) ? s.joueurs.find((x) => x.jeton === m.jeton) : null;
      if (!j) {
        if (R.protocole >= 2) return erreur('Cette partie n’est plus disponible.', 'REPRISE_IMPOSSIBLE');
        if (!s) return erreur('Ce salon n’existe plus.', 'SALON_EXPIRE');
        return erreur('Place introuvable dans ce salon.', 'JETON_INVALIDE');
      }
      if (j.conn && j.conn.ouverte && j.conn !== conn) {
        const ancienne = j.conn;
        ancienne.moi = null;
        if (R.protocole >= 2) ancienne.fermer(4001, 'remplacée'); else ancienne.fermer(1000);
      }
      j.conn = conn;
      return entrer(conn, s, j.place, j.jeton);
    }
    if (m.type === 'ping') return conn.envoyer({ type: 'pong' });
    if (!conn.moi) return erreur("Rejoignez d'abord un salon.");
    const s = conn.moi.salon, moiP = conn.moi.place, e = s.etat;

    if ((m.type === 'coup' || m.type === 'nouvelle') && m.manche !== undefined && m.manche !== s.manche) {
      return erreur('Ce message appartenait à une manche précédente.', 'PERIME');
    }
    if (m.type === 'coup') {
      if (s.joueurs.length < 2) return erreur("L'adversaire n'est pas encore là.", 'ADVERSAIRE_ABSENT');
      const c = m.coup;
      if (c && typeof c === 'object') {
        if (e.flottes[moiP]) return erreur('Votre flotte est déjà en place.', 'COUP_REFUSE');
        e.flottes[moiP] = (c.flotte || []).map((n) => {
          const cases = [], taille = TAILLES[n.cle] || 1;
          for (let t = 0; t < taille; t++) cases.push(n.depart + (n.sens === 'v' ? t * e.largeur : t));
          return { cle: n.cle, nom: n.cle, taille, cases, sens: n.sens, touches: 0 };
        });
        return diffuser(s);
      }
      if (R.protocole >= 2 && m.numero !== e.coups.length) return erreur('Ce coup a déjà été joué ou n’est plus à jour.', 'PERIME');
      if (!e.flottes[1] || !e.flottes[2]) return erreur('Les deux flottes ne sont pas encore en place.', 'COUP_REFUSE');
      if (e.fini) return erreur('La manche est terminée.', 'COUP_REFUSE');
      if (e.trait !== moiP) return erreur("Ce n'est pas votre tour.", 'COUP_REFUSE');
      if (e.tirs[moiP][c] !== 0) return erreur('Vous avez déjà tiré là.', 'COUP_REFUSE');
      const nav = e.flottes[3 - moiP].find((n) => n.cases.indexOf(c) !== -1);
      e.coups.push(c);
      if (!nav) { e.tirs[moiP][c] = 1; e.trait = 3 - moiP; }
      else {
        e.tirs[moiP][c] = 2; nav.touches++;
        if (nav.touches >= nav.taille) e.coules[moiP].push({ cle: nav.cle, nom: nav.nom, taille: nav.taille, cases: nav.cases.slice() });
        if (e.flottes[3 - moiP].every((n) => n.touches >= n.taille)) { e.fini = moiP; s.score[moiP]++; }
        else e.trait = 3 - moiP;
      }
      if (R.couperApresTir) { R.couperApresTir = false; conn.couper(); }
      return diffuser(s);
    }
    if (m.type === 'quitter') {
      s.joueurs = s.joueurs.filter((x) => x.place !== moiP);
      conn.moi = null;
      conn.envoyer({ type: 'parti' });
      s.etat = etatNeuf(s.options.mer, 1); s.manche++;
      if (!s.joueurs.length) salons.delete(s.code); else diffuser(s);
      return;
    }
    if (m.type === 'nouvelle') {
      if (!e.fini) return erreur('La manche est encore en cours.');
      s.etat = etatNeuf(s.options.mer, 1); s.manche++;
      return diffuser(s);
    }
    erreur('Type de message inconnu : ' + m.type);
  }

  return new Promise((resolve) => {
    httpSrv.listen(port, hote || '127.0.0.1', () => resolve({
      port,
      reglages: R,
      regler: (o) => Object.assign(R, o),
      recus,
      fermetures,
      salons,
      requetesSw: () => requetesSw,
      page: (chemin, html) => { pages[chemin] = html; },
      /* messages reçus d'un type (et d'une connexion donnée, au besoin) */
      de: (type) => recus.filter((r) => r.m && r.m.type === type).map((r) => r.m),
      /* ajoute un salon tout fait (ancien code à 4 caractères, par exemple) */
      salonTout: (code, mer, jeu) => {
        const s = { code, jeu: jeu || 'bataille', options: { mer: mer || '10' }, manche: 1, score: { 1: 0, 2: 0, nulles: 0 }, joueurs: [], etat: etatNeuf(mer || '10', 1) };
        salons.set(code, s);
        return s;
      },
      /* les nouvelles connexions sont fermées aussitôt (serveur injoignable) */
      refuser: (v) => { refus = !!v; },
      /* coupe net (RST) la connexion d'un joueur assis */
      couperJoueur: (code, place) => {
        const s = salons.get(code), j = s && s.joueurs.find((x) => x.place === place);
        if (j && j.conn) j.conn.couper();
      },
      couperTout: () => { for (const c of [...connexions]) c.couper(); },
      fermer: () => new Promise((res) => {
        for (const c of [...connexions]) { try { c.sock.destroy(); } catch (e) {} }
        httpSrv.close(() => res());
        /* Une connexion HTTP que le navigateur garde ouverte (préconnexion,
           service worker) retenait close() indéfiniment : le banc passait
           mais ne rendait jamais la main. */
        if (httpSrv.closeAllConnections) httpSrv.closeAllConnections();
      })
    }));
  });
}

module.exports = { fauxServeur, ancienneVersion, RACINE };
