/*
 * Banc de charge isolé du serveur de jeu (jeux-serveur/serveur.js).
 *
 *   node jeux-qualite/tests/charge/charge.js                 paliers 20, 100, 500, 1000 + sauvegarde
 *   node jeux-qualite/tests/charge/charge.js paliers 20 100   paliers choisis (sans la sauvegarde)
 *   node jeux-qualite/tests/charge/charge.js endurance 60 100 une heure au palier 100
 *
 * Options : --mesure=<s> (fenêtre de mesure par palier, 60 s par défaut),
 *           --port=<n>   (3951 par défaut, 3952 pour l'endurance),
 *           --json=<fichier> (écrit les résultats bruts).
 *
 * Ce qu'il fait :
 *   - lance SA PROPRE instance du serveur (processus enfant), JEUX_SAUVEGARDE
 *     dans un dossier temporaire neuf, JEUX_HOTE 127.0.0.1 ;
 *   - les plafonds PAR RÉSEAU ne sont PAS relevés : chaque salon reçoit sa propre
 *     adresse X-Real-IP (10.x.y.z), crue par le serveur parce que la connexion
 *     vient de 127.0.0.1, son mandataire déclaré par défaut. Seul le plafond
 *     GLOBAL JEUX_MAX_CONNEXIONS est relevé (1100) pour le palier 1 000, après
 *     avoir mesuré le refus au-delà de 500 avec la valeur par défaut ;
 *   - les clients WebSocket tournent dans des sous-processus (2 par défaut,
 *     --clients=<n>), jamais dans le processus du serveur ni dans celui du banc :
 *     la machine a 4 cœurs, le serveur en occupe un, les clients deux ;
 *   - par palier N : N/2 connexions jouent, par salons de deux (morpion 3 × 3),
 *     un coup par salon toutes les 2 s (phases décalées) ; N/2 connexions
 *     ouvrent chacune un salon et attendent (connexions présentes mais muettes,
 *     elles répondent seulement aux sondes de vie) ;
 *   - mesure : CPU du processus serveur (utime + stime de /proc/<pid>/stat,
 *     différence sur la fenêtre, en % d'un cœur), mémoire (VmRSS, VmHWM de
 *     /proc/<pid>/status, relevées toutes les 5 s), latence aller-retour d'un
 *     coup (envoi du coup → réception par le même client de l'état qui le
 *     contient ; médiane, 95e centile, max), et /sante ;
 *   - palier 1000 : SIGTERM, durée jusqu'à la ligne « salon(s) écrit(s) » et
 *     jusqu'à la sortie, taille du fichier ; redémarrage, durée jusqu'à
 *     « salon(s) repris » et jusqu'à l'écoute (comparée à un démarrage à vide),
 *     puis reprise de chaque place par son jeton.
 *
 * Protocole : les messages creer/rejoindre/reprendre portent `protocole: 2` et
 * chaque coup porte `numero` (= partie.coups connu) et `manche` : le serveur de
 * 7749f73 (protocole 1) les ignore, celui du protocole 2 les exige. Le banc se
 * relance donc tel quel sur l'un ou l'autre. Les refus sont comptés par code.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const http = require('http');
const crypto = require('crypto');
const { spawn, fork, execFileSync } = require('child_process');

const RACINE = path.resolve(__dirname, '../../..');
const SERVEUR = path.join(RACINE, 'jeux-serveur', 'serveur.js');
const TICK = 100;   /* getconf CLK_TCK */

/* ====================================================================== */
/* Client WebSocket minimal (copié de jeux-qualite/tests/outils/ws.js et   */
/* allégé : un analyseur de trames en flux, réponse aux sondes de vie)    */
/* ====================================================================== */

function trame(op, charge) {
  const c = Buffer.isBuffer(charge) ? charge : Buffer.from(String(charge), 'utf8');
  const n = c.length;
  let ent;
  if (n < 126) { ent = Buffer.alloc(2); ent[1] = 0x80 | n; }
  else if (n < 65536) { ent = Buffer.alloc(4); ent[1] = 0x80 | 126; ent.writeUInt16BE(n, 2); }
  else { ent = Buffer.alloc(10); ent[1] = 0x80 | 127; ent.writeBigUInt64BE(BigInt(n), 2); }
  ent[0] = 0x80 | op;
  const clef = crypto.randomBytes(4);
  const m = Buffer.from(c);
  for (let k = 0; k < m.length; k++) m[k] ^= clef[k & 3];
  return Buffer.concat([ent, clef, m]);
}

/* Ouvre une WebSocket ; resolve(client) ou reject(Error('refus 503')). */
function ouvrir(port, ip) {
  return new Promise((resolve, reject) => {
    const s = net.connect(port, '127.0.0.1');
    let tampon = Buffer.alloc(0), phase = 'poignee';
    const c = {
      ouvert: true, code: null, surMessage: null, surFermeture: null,
      json(o) { if (c.ouvert) s.write(trame(0x1, JSON.stringify(o))); },
      fermer() { try { s.destroy(); } catch (e) {} },
      clore() { if (c.ouvert) { const b = Buffer.alloc(2); b.writeUInt16BE(1000, 0); try { s.write(trame(0x8, b)); } catch (e) {} } }
    };
    s.setNoDelay(true);
    s.on('error', (e) => { if (phase === 'poignee') { phase = 'mort'; reject(e); } });
    s.on('close', () => {
      if (phase === 'poignee') { phase = 'mort'; reject(new Error('fermée pendant la poignée de main')); return; }
      if (c.ouvert) { c.ouvert = false; if (c.surFermeture) c.surFermeture(c.code); }
    });
    s.on('data', (bloc) => {
      tampon = tampon.length ? Buffer.concat([tampon, bloc]) : bloc;
      if (phase === 'poignee') {
        const fin = tampon.indexOf('\r\n\r\n');
        if (fin === -1) return;
        const ligne = tampon.subarray(0, fin).toString().split('\r\n')[0];
        tampon = tampon.subarray(fin + 4);
        if (!/ 101 /.test(ligne)) { phase = 'mort'; s.destroy(); reject(new Error('refus ' + (ligne.split(' ')[1] || '?'))); return; }
        phase = 'ws';
        resolve(c);
      }
      let i = 0;
      while (i + 2 <= tampon.length) {
        const op = tampon[i] & 0x0f;
        let t = tampon[i + 1] & 0x7f, j = i + 2;
        if (t === 126) { if (j + 2 > tampon.length) break; t = tampon.readUInt16BE(j); j += 2; }
        else if (t === 127) { if (j + 8 > tampon.length) break; t = Number(tampon.readBigUInt64BE(j)); j += 8; }
        if (j + t > tampon.length) break;
        const charge = tampon.subarray(j, j + t);
        i = j + t;
        if (op === 0x9) s.write(trame(0xa, charge));
        else if (op === 0x8) { c.code = charge.length >= 2 ? charge.readUInt16BE(0) : 1005; try { s.write(trame(0x8, charge.subarray(0, 2))); } catch (e) {} }
        else if (op === 0x1 && c.surMessage) { let m = null; try { m = JSON.parse(charge.toString()); } catch (e) {} if (m) c.surMessage(m); }
      }
      tampon = tampon.subarray(i);
    });
    s.write('GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Key: ' + crypto.randomBytes(16).toString('base64') + '\r\nSec-WebSocket-Version: 13\r\n' +
      'X-Real-IP: ' + ip + '\r\n\r\n');
  });
}

/* ====================================================================== */
/* Sous-processus client                                                  */
/* ====================================================================== */

function processusClient() {
  const PROTO = 2;
  let port = 0, base = 0;
  const salons = [];       /* { a, b, code, ip, minuterie, attente } (b null pour un salon muet) */
  let latences = [], erreurs = {}, fermetures = {}, refus = {}, coups = 0, manches = 0;
  const places = [];       /* { code, jeton, ip } pour la reprise */
  const compter = (t, k) => { t[k] = (t[k] || 0) + 1; };
  const ipDe = (n) => '10.' + ((n >> 16) & 255) + '.' + ((n >> 8) & 255) + '.' + (n & 255 || 1);

  /* un joueur : sa connexion et ce qu'il sait de la partie */
  async function joueur(ip) {
    const c = await ouvrir(port, ip);
    const j = { c, etat: null, attendu: null, salon: null, place: 0, jeton: null, code: null };
    c.surFermeture = (code) => compter(fermetures, String(code || 'sans trame'));
    c.surMessage = (m) => {
      if (m.type === 'salon') { j.place = m.place; j.jeton = m.jeton; j.code = m.code; if (j.pret) { const r = j.pret; j.pret = null; r(m); } }
      else if (m.type === 'etat') {
        j.etat = m;
        if (j.attendu && m.partie && m.partie.coups > j.attendu.numero) {
          latences.push(Number(process.hrtime.bigint() - j.attendu.t0) / 1e6);
          j.attendu = null; coups++;
        }
      } else if (m.type === 'erreur') {
        compter(erreurs, m.code || 'AUTRE');
        if (j.pret) { const r = j.pret; j.pret = null; r(m); }
        j.attendu = null;
      }
    };
    return j;
  }
  const attendreSalon = (j) => new Promise((r) => { j.pret = r; setTimeout(() => { if (j.pret) { j.pret = null; r(null); } }, 10000); });

  async function ouvrirSalon(k, joue) {
    const ip = ipDe(base + k);
    let a;
    try { a = await joueur(ip); } catch (e) { compter(refus, e.message); return; }
    const p = attendreSalon(a);
    a.c.json({ type: 'creer', protocole: PROTO, jeu: 'morpion', options: { grille: '3' }, nom: 'Charge ' + k });
    const m = await p;
    if (!m || m.type !== 'salon') { compter(refus, 'creer:' + (m ? m.code : 'délai')); a.c.fermer(); return; }
    places.push({ code: a.code, jeton: a.jeton, ip });
    const s = { a, b: null, code: a.code, ip, minuterie: null };
    salons.push(s);
    if (!joue) return;
    let b;
    try { b = await joueur(ip); } catch (e) { compter(refus, e.message); return; }
    const q = attendreSalon(b);
    b.c.json({ type: 'rejoindre', protocole: PROTO, jeu: 'morpion', code: a.code, nom: 'Charge ' + k + 'b' });
    const n = await q;
    if (!n || n.type !== 'salon') { compter(refus, 'rejoindre:' + (n ? n.code : 'délai')); b.c.fermer(); return; }
    places.push({ code: b.code, jeton: b.jeton, ip });
    s.b = b;
  }

  /* un coup toutes les 2 s par salon qui joue */
  function jouerUnCoup(s) {
    const e = s.a.etat && s.b && s.b.etat && (s.a.etat.partie.coups >= s.b.etat.partie.coups ? s.a.etat : s.b.etat);
    if (!e || !s.a.c.ouvert || !s.b.c.ouvert) return;
    const p = e.partie;
    if (p.fini) { s.a.c.json({ type: 'nouvelle', manche: e.manche }); manches++; return; }
    const qui = p.trait === s.a.place ? s.a : s.b;
    if (qui.attendu) return;                     /* le coup précédent n'est pas revenu */
    const libres = [];
    p.cases.forEach((v, i) => { if (!v) libres.push(i); });
    if (!libres.length) return;
    const i = libres[Math.floor(Math.random() * libres.length)];
    qui.attendu = { numero: p.coups, t0: process.hrtime.bigint() };
    qui.c.json({ type: 'coup', coup: i, numero: p.coups, manche: e.manche });
  }

  process.on('message', async (o) => {
    if (o.cmd === 'ouvrir') {
      port = o.port; base = o.base;
      /* par lots de 25 : une rafale de mille poignées de main n'est pas l'objet de la mesure */
      const taches = [];
      for (let k = 0; k < o.joueurs + o.muets; k++) taches.push(k < o.joueurs ? [k, true] : [k, false]);
      for (let i = 0; i < taches.length; i += 25) await Promise.all(taches.slice(i, i + 25).map((t) => ouvrirSalon(t[0], t[1])));
      salons.forEach((s, i) => {
        if (!s.b) return;
        setTimeout(() => { s.minuterie = setInterval(() => jouerUnCoup(s), 2000); }, Math.floor((i * 2000) / salons.length));
      });
      const ouvertes = salons.reduce((n, s) => n + (s.a.c.ouvert ? 1 : 0) + (s.b && s.b.c.ouvert ? 1 : 0), 0);
      process.send({ cmd: 'ouvrir', ouvertes, joueurs: salons.filter((s) => s.b).length, refus });
    } else if (o.cmd === 'releve') {
      const ouvertes = salons.reduce((n, s) => n + (s.a.c.ouvert ? 1 : 0) + (s.b && s.b.c.ouvert ? 1 : 0), 0);
      process.send({ cmd: 'releve', latences, erreurs, fermetures, coups, manches, ouvertes, cpu: process.cpuUsage() });
      latences = []; erreurs = {}; fermetures = {}; coups = 0; manches = 0;
    } else if (o.cmd === 'essai-refus') {
      /* connexions en plus du palier : combien sont refusées ? */
      const r = {}, gardees = [];
      for (let k = 0; k < o.n; k++) {
        try { gardees.push(await ouvrir(port, ipDe(900000 + k))); compter(r, 'acceptée'); } catch (e) { compter(r, e.message); }
      }
      gardees.forEach((c) => c.fermer());
      process.send({ cmd: 'essai-refus', r });
    } else if (o.cmd === 'arreter-jeu') {
      salons.forEach((s) => clearInterval(s.minuterie));
      process.send({ cmd: 'arreter-jeu' });
    } else if (o.cmd === 'quitter') {
      /* on rend les salons : sans « quitter », ils resteraient jusqu'à expiration */
      salons.forEach((s) => { clearInterval(s.minuterie); [s.a, s.b].forEach((j) => { if (j && j.c.ouvert) { j.c.json({ type: 'quitter' }); } }); });
      await new Promise((r) => setTimeout(r, 1000));
      /* trame de fermeture d'abord : le serveur de 7749f73 n'écoute pas « end »,
         une socket coupée sans trame reste comptée jusqu'à la sonde de vie */
      salons.forEach((s) => { s.a.c.clore(); if (s.b) s.b.c.clore(); });
      await new Promise((r) => setTimeout(r, 1000));
      salons.forEach((s) => { s.a.c.fermer(); if (s.b) s.b.c.fermer(); });
      salons.length = 0; places.length = 0;
      process.send({ cmd: 'quitter' });
    } else if (o.cmd === 'places') {
      process.send({ cmd: 'places', places });
    } else if (o.cmd === 'reprendre') {
      /* reprise de chaque place par son jeton, sur un serveur redémarré */
      port = o.port;
      const res = {}, durees = [], gardees = [];
      const une = async (pl) => {
        let c;
        try { c = await ouvrir(port, pl.ip); } catch (e) { compter(res, e.message); return; }
        gardees.push(c);
        const t0 = process.hrtime.bigint();
        const m = await new Promise((r) => {
          c.surMessage = (x) => { if (x.type === 'salon' || x.type === 'erreur') r(x); };
          c.json({ type: 'reprendre', protocole: PROTO, jeu: 'morpion', code: pl.code, jeton: pl.jeton });
          setTimeout(() => r(null), 10000);
        });
        if (m && m.type === 'salon') { compter(res, 'reprise'); durees.push(Number(process.hrtime.bigint() - t0) / 1e6); }
        else compter(res, m ? 'erreur ' + m.code : 'délai');
      };
      for (let i = 0; i < o.places.length; i += 25) await Promise.all(o.places.slice(i, i + 25).map(une));
      gardees.forEach((c) => c.fermer());
      process.send({ cmd: 'reprendre', res, durees });
    } else if (o.cmd === 'fin') {
      process.exit(0);
    }
  });
}

if (process.argv[2] === '--client') {
  processusClient();
  return;
}

/* ====================================================================== */
/* Banc : serveur, mesures                                                */
/* ====================================================================== */

const arg = (nom, defaut) => { const a = process.argv.find((x) => x.indexOf('--' + nom + '=') === 0); return a ? a.split('=')[1] : defaut; };
const positionnels = process.argv.slice(2).filter((x) => x.indexOf('--') !== 0);
const MODE = positionnels[0] === 'endurance' ? 'endurance' : positionnels[0] === 'paliers' ? 'paliers' : 'complet';
const MESURE_S = Number(arg('mesure', 60));
const PORT = Number(arg('port', MODE === 'endurance' ? 3952 : 3951));
const NB_CLIENTS = Number(arg('clients', 2));
const DOSSIER = fs.mkdtempSync(path.join(os.tmpdir(), 'charge-jeux-'));
const FICHIER_SAUVEGARDE = path.join(DOSSIER, 'salons.json');
const resultats = { commit: '', date: new Date().toISOString(), machine: { coeurs: os.cpus().length, modele: os.cpus()[0].model, memoire_mo: Math.round(os.totalmem() / 1048576) }, node: process.version, paliers: [], refus: null, sauvegarde: null, endurance: null };
/* la version mesurée est celle du serveur, pas celle du banc : dernier commit qui touche serveur.js, et s'il est modifié */
try {
  const g = (a) => execFileSync('git', a, { cwd: RACINE, encoding: 'utf8' }).trim();
  resultats.commit = g(['rev-parse', '--short', 'HEAD']);
  resultats.serveur = g(['log', '-1', '--format=%h', '--', 'jeux-serveur/serveur.js']) + (g(['status', '--porcelain', '--', 'jeux-serveur/serveur.js']) ? ' (modifié)' : '');
  let pareil = true;
  try { execFileSync('git', ['diff', '--quiet', '7749f73', '--', 'jeux-serveur/serveur.js'], { cwd: RACINE }); } catch (e) { pareil = false; }
  resultats.serveur += pareil ? ', identique à 7749f73' : ', DIFFÉRENT de 7749f73';
} catch (e) {}

const dort = (ms) => new Promise((r) => setTimeout(r, ms));
const lireStat = (pid) => {
  const t = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
  const f = t.slice(t.lastIndexOf(')') + 2).split(' ');
  return { cpu: (Number(f[11]) + Number(f[12])) / TICK, debut: Number(f[19]) };
};
const lireMemoire = (pid) => {
  const t = fs.readFileSync('/proc/' + pid + '/status', 'utf8');
  const v = (k) => { const m = t.match(new RegExp('^' + k + ':\\s+(\\d+)', 'm')); return m ? Math.round(Number(m[1]) / 102.4) / 10 : null; };
  return { rss_mo: v('VmRSS'), hwm_mo: v('VmHWM') };
};
const sante = () => new Promise((r) => {
  http.get({ host: '127.0.0.1', port: PORT, path: '/sante' }, (res) => { let d = ''; res.on('data', (x) => { d += x; }); res.on('end', () => { try { r(JSON.parse(d)); } catch (e) { r(null); } }); }).on('error', () => r(null));
});
const centile = (t, p) => { if (!t.length) return null; const s = t.slice().sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] * 100) / 100; };

/* le serveur, avec ses journaux horodatés pour les durées de sauvegarde */
function lancerServeur(env) {
  const t0 = process.hrtime.bigint();
  const p = spawn(process.execPath, [SERVEUR], {
    env: Object.assign({}, process.env, { JEUX_PORT: String(PORT), JEUX_HOTE: '127.0.0.1', JEUX_SAUVEGARDE: FICHIER_SAUVEGARDE }, env),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const lignes = [];
  const lire = (flux) => { let reste = ''; flux.on('data', (d) => { reste += d; let k; while ((k = reste.indexOf('\n')) >= 0) { lignes.push({ t: Number(process.hrtime.bigint() - t0) / 1e6, l: reste.slice(0, k) }); reste = reste.slice(k + 1); } }); };
  lire(p.stdout); lire(p.stderr);
  const serveur = { p, lignes, t0, fini: new Promise((r) => p.on('exit', (code, sig) => r({ code, sig, t: Number(process.hrtime.bigint() - t0) / 1e6 }))) };
  serveur.ligne = (re, ms = 20000) => new Promise((r) => {
    const fin = Date.now() + ms;
    (function guette() { const l = lignes.find((x) => re.test(x.l)); if (l) return r(l); if (Date.now() > fin) return r(null); setTimeout(guette, 2); })();
  });
  return serveur;
}

/* les sous-processus clients */
let clients = [];
function lancerClients() {
  clients = [];
  for (let i = 0; i < NB_CLIENTS; i++) {
    const f = fork(__filename, ['--client'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    f.attentes = {};
    f.on('message', (m) => { const r = f.attentes[m.cmd]; if (r) { delete f.attentes[m.cmd]; r(m); } });
    clients.push(f);
  }
}
const demander = (f, o) => new Promise((r) => { f.attentes[o.cmd] = r; f.send(o); });
const tous = (o) => Promise.all(clients.map((f, i) => demander(f, typeof o === 'function' ? o(i) : o)));

/* un palier : N/2 joueurs (N/4 salons), N/2 muets (un salon chacun) */
async function ouvrirPalier(n) {
  /* répartition exacte entre les sous-processus : n/4 salons qui jouent, n/2 muets */
  const part = (total, i) => Math.floor(total / NB_CLIENTS) + (i < total % NB_CLIENTS ? 1 : 0);
  const t0 = Date.now();
  const r = await tous((i) => ({ cmd: 'ouvrir', port: PORT, base: (n * 1000) + i * 10000 + 1, joueurs: part(Math.floor(n / 4), i), muets: part(n - 2 * Math.floor(n / 4), i) }));
  const ouvertes = r.reduce((s, x) => s + x.ouvertes, 0);
  const refus = {};
  r.forEach((x) => Object.keys(x.refus).forEach((k) => { refus[k] = (refus[k] || 0) + x.refus[k]; }));
  return { ouvertes, salonsQuiJouent: r.reduce((s, x) => s + x.joueurs, 0), refus, montee_s: (Date.now() - t0) / 1000 };
}

async function mesurer(serveur, secondes, surMinute) {
  await tous({ cmd: 'releve' });            /* remise à zéro après la montée */
  const pid = serveur.p.pid;
  const a = lireStat(pid), ta = Date.now();
  const cpuClientsA = (await tous({ cmd: 'releve' })).map((x) => x.cpu);
  const memoires = [];
  let latences = [], erreurs = {}, fermetures = {}, coups = 0, manches = 0;
  const pas = surMinute ? 60 : 5;
  for (let s = 0; s < secondes; s += pas) {
    await dort(Math.min(pas, secondes - s) * 1000);
    const m = lireMemoire(pid);
    m.t_s = Math.round((Date.now() - ta) / 1000);
    if (surMinute) {
      const r = await tous({ cmd: 'releve' });
      r.forEach((x) => { latences = latences.concat(x.latences); coups += x.coups; manches += x.manches; Object.keys(x.erreurs).forEach((k) => { erreurs[k] = (erreurs[k] || 0) + x.erreurs[k]; }); Object.keys(x.fermetures).forEach((k) => { fermetures[k] = (fermetures[k] || 0) + x.fermetures[k]; }); });
      const st = await sante();
      m.connexions = st && st.connexions; m.salons = st && st.salons;
      m.coups_minute = r.reduce((n, x) => n + x.coups, 0);
      m.cpu_cumule_s = Math.round(lireStat(pid).cpu * 100) / 100;
      surMinute(m);
    }
    memoires.push(m);
  }
  const b = lireStat(pid), tb = Date.now();
  const r = await tous({ cmd: 'releve' });
  r.forEach((x) => { latences = latences.concat(x.latences); coups += x.coups; manches += x.manches; Object.keys(x.erreurs).forEach((k) => { erreurs[k] = (erreurs[k] || 0) + x.erreurs[k]; }); Object.keys(x.fermetures).forEach((k) => { fermetures[k] = (fermetures[k] || 0) + x.fermetures[k]; }); });
  const duree = (tb - ta) / 1000;
  const cpuClients = r.map((x, i) => Math.round(((x.cpu.user + x.cpu.system) - (cpuClientsA[i].user + cpuClientsA[i].system)) / 1e4 / duree * 10) / 10);
  return {
    duree_s: Math.round(duree), cpu_serveur_pct: Math.round((b.cpu - a.cpu) / duree * 1000) / 10,
    cpu_clients_pct: cpuClients,
    rss_mo_min: Math.min(...memoires.map((m) => m.rss_mo)), rss_mo_max: Math.max(...memoires.map((m) => m.rss_mo)),
    rss_mo_fin: memoires[memoires.length - 1].rss_mo, hwm_mo: memoires[memoires.length - 1].hwm_mo,
    coups, coups_par_s: Math.round(coups / duree * 10) / 10, manches,
    latence_ms: { n: latences.length, mediane: centile(latences, 0.5), p95: centile(latences, 0.95), p99: centile(latences, 0.99), max: latences.length ? Math.round(Math.max(...latences) * 100) / 100 : null },
    erreurs, fermetures, memoires, sante: await sante(), charge_machine: os.loadavg().map((x) => Math.round(x * 100) / 100)
  };
}

function dire(t) { console.log('[' + new Date().toISOString().slice(11, 19) + '] ' + t); }
function resumePalier(p) {
  const m = p.mesure;
  return 'palier ' + p.palier + ' : ' + p.ouvertes + ' connexions ouvertes (' + p.salonsQuiJouent + ' salons qui jouent), montée ' + p.montee_s + ' s ; ' +
    'CPU serveur ' + m.cpu_serveur_pct + ' % d’un cœur, clients ' + m.cpu_clients_pct.join(' / ') + ' % ; RSS ' + m.rss_mo_min + '–' + m.rss_mo_max + ' Mo (pic ' + m.hwm_mo + ') ; ' +
    m.coups + ' coups (' + m.coups_par_s + '/s), latence médiane ' + m.latence_ms.mediane + ' ms, p95 ' + m.latence_ms.p95 + ', max ' + m.latence_ms.max +
    ' ; erreurs ' + JSON.stringify(m.erreurs) + ' ; /sante ' + JSON.stringify(m.sante && { connexions: m.sante.connexions, salons: m.sante.salons, joueurs: m.sante.joueurs, pret: m.sante.pret });
}

/* fin de palier : chaque client quitte son salon et ferme proprement ; on attend
   que /sante revienne à zéro connexion et zéro salon (relevé dans les résultats) */
async function rendre() {
  const t0 = Date.now();
  await tous({ cmd: 'quitter' });
  let st = await sante();
  while (st && (st.connexions || st.salons) && Date.now() - t0 < 70000) { await dort(500); st = await sante(); }
  const r = { duree_s: (Date.now() - t0) / 1000, sante: st };
  if (resultats.paliers.length) resultats.paliers[resultats.paliers.length - 1].rendu = r;
  dire('salons rendus en ' + r.duree_s + ' s : /sante ' + JSON.stringify(st && { connexions: st.connexions, salons: st.salons }));
}

async function palier(serveur, n) {
  dire('palier ' + n + ' : ouverture');
  const o = await ouvrirPalier(n);
  dire('palier ' + n + ' : ' + o.ouvertes + ' ouvertes en ' + o.montee_s + ' s, refus ' + JSON.stringify(o.refus) + ' ; 10 s de mise en route puis ' + MESURE_S + ' s de mesure');
  await dort(10000);
  const mesure = await mesurer(serveur, MESURE_S);
  const p = Object.assign({ palier: n }, o, { mesure });
  resultats.paliers.push(p);
  dire(resumePalier(p));
  return p;
}

async function arreter(serveur) {
  try { serveur.p.kill('SIGTERM'); } catch (e) {}
  const t = setTimeout(() => { try { serveur.p.kill('SIGKILL'); } catch (e) {} }, 10000);
  await serveur.fini; clearTimeout(t);
}

function ecrire() {
  const f = arg('json', null);
  if (f) fs.writeFileSync(f, JSON.stringify(resultats, null, 1));
}

async function complet(paliers, avecSauvegarde) {
  lancerClients();
  /* 1. plafonds par défaut (500 connexions au total) */
  let serveur = lancerServeur({});
  await serveur.ligne(/écoute/);
  for (const n of paliers.filter((x) => x <= 500)) {
    await palier(serveur, n);
    if (n === 500) {
      const r = await demander(clients[0], { cmd: 'essai-refus', n: 20 });
      const st = await sante();
      resultats.refus = { plafond: 500, en_plus: 20, resultat: r.r, sante: st };
      dire('au-delà de 500 (plafond par défaut) : 20 connexions de plus → ' + JSON.stringify(r.r) + ' ; /sante pret=' + (st && st.pret));
    }
    await rendre();
  }
  await arreter(serveur);
  if (!paliers.some((x) => x > 500)) return;

  /* 2. plafond global relevé pour 1 000 */
  serveur = lancerServeur({ JEUX_MAX_CONNEXIONS: '1100' });
  await serveur.ligne(/écoute/);
  const ecoute0 = (await serveur.ligne(/écoute/)).t;
  for (const n of paliers.filter((x) => x > 500)) {
    await palier(serveur, n);
    if (!avecSauvegarde || n !== paliers[paliers.length - 1]) { await rendre(); continue; }

    /* 3. sauvegarde au palier 1 000 : SIGTERM pendant le jeu, puis redémarrage */
    const places = [].concat(...(await tous({ cmd: 'places' })).map((x) => x.places));
    const avant = await sante();
    const tSig = Number(process.hrtime.bigint() - serveur.t0) / 1e6;
    serveur.p.kill('SIGTERM');
    const ecrit = await serveur.ligne(/salon\(s\) écrit/);
    const sortie = await serveur.fini;
    const taille = fs.existsSync(FICHIER_SAUVEGARDE) ? fs.statSync(FICHIER_SAUVEGARDE).size : null;
    await tous({ cmd: 'arreter-jeu' });
    /* démarrage à vide, pour comparer : sauvegarde mise de côté puis remise */
    const cote = FICHIER_SAUVEGARDE + '.cote';
    fs.renameSync(FICHIER_SAUVEGARDE, cote);
    const vide = lancerServeur({ JEUX_MAX_CONNEXIONS: '1100' });
    const videEcoute = await vide.ligne(/écoute/);
    await arreter(vide);
    try { fs.unlinkSync(FICHIER_SAUVEGARDE); } catch (e) {}
    fs.renameSync(cote, FICHIER_SAUVEGARDE);
    const relance = lancerServeur({ JEUX_MAX_CONNEXIONS: '1100' });
    const repris = await relance.ligne(/salon\(s\) repris/);
    const ecoute = await relance.ligne(/écoute/);
    const apres = await sante();
    /* les clients du palier ont été coupés (1012) : chaque place est reprise par son jeton */
    const moities = clients.map((f, i) => places.filter((x, k) => k % clients.length === i));
    const tr = Date.now();
    const rep = await Promise.all(clients.map((f, i) => demander(f, { cmd: 'reprendre', port: PORT, places: moities[i] })));
    const res = {}; let durees = [];
    rep.forEach((x) => { durees = durees.concat(x.durees); Object.keys(x.res).forEach((k) => { res[k] = (res[k] || 0) + x.res[k]; }); });
    resultats.sauvegarde = {
      salons_avant: avant && avant.salons, joueurs_avant: avant && avant.joueurs, connexions_avant: avant && avant.connexions,
      taille_fichier_octets: taille,
      sigterm_vers_ligne_ecrit_ms: ecrit ? Math.round((ecrit.t - tSig) * 10) / 10 : null,
      ligne_ecrit: ecrit && ecrit.l,
      sigterm_vers_sortie_ms: Math.round((sortie.t - tSig) * 10) / 10, sortie: { code: sortie.code, signal: sortie.sig },
      demarrage_a_vide_ecoute_ms: videEcoute && Math.round(videEcoute.t * 10) / 10,
      demarrage_avec_sauvegarde: { repris_ms: repris && Math.round(repris.t * 10) / 10, ligne: repris && repris.l, ecoute_ms: ecoute && Math.round(ecoute.t * 10) / 10 },
      premier_demarrage_ecoute_ms: Math.round(ecoute0 * 10) / 10,
      sante_apres: apres,
      reprises: { places: places.length, resultat: res, duree_totale_s: (Date.now() - tr) / 1000, latence_ms: { mediane: centile(durees, 0.5), p95: centile(durees, 0.95), max: durees.length ? Math.round(Math.max(...durees) * 100) / 100 : null } },
      rss_mo_apres_relecture: lireMemoire(relance.p.pid)
    };
    dire('sauvegarde : ' + JSON.stringify(resultats.sauvegarde));
    serveur = relance;
  }
  await arreter(serveur);
}

async function endurance(minutes, n) {
  lancerClients();
  const serveur = lancerServeur({});
  await serveur.ligne(/écoute/);
  dire('endurance : palier ' + n + ' pendant ' + minutes + ' min, port ' + PORT);
  const o = await ouvrirPalier(n);
  dire('ouvertes ' + o.ouvertes + ', refus ' + JSON.stringify(o.refus));
  const releves = [];
  resultats.endurance = { minutes, palier: n, ouverture: o, releves };
  const mesure = await mesurer(serveur, minutes * 60, (m) => {
    releves.push(m);
    dire('minute ' + releves.length + ' : RSS ' + m.rss_mo + ' Mo (pic ' + m.hwm_mo + '), connexions ' + m.connexions + ', salons ' + m.salons + ', coups ' + m.coups_minute + ', CPU cumulé ' + m.cpu_cumule_s + ' s');
    ecrire();
  });
  delete mesure.memoires;
  resultats.endurance.mesure = mesure;
  resultats.endurance.fin = await sante();
  dire('fin : ' + JSON.stringify(resultats.endurance.fin) + ' ; latence ' + JSON.stringify(mesure.latence_ms) + ' ; erreurs ' + JSON.stringify(mesure.erreurs) + ' ; fermetures ' + JSON.stringify(mesure.fermetures));
  await arreter(serveur);
}

(async () => {
  dire('banc de charge (tête ' + resultats.commit + ', serveur.js de ' + resultats.serveur + '), serveur ' + SERVEUR + ', port ' + PORT + ', sauvegarde dans ' + DOSSIER + ', ' + NB_CLIENTS + ' sous-processus clients');
  if (MODE === 'endurance') await endurance(Number(positionnels[1] || 60), Number(positionnels[2] || 100));
  else if (MODE === 'paliers') await complet(positionnels.slice(1).map(Number), false);
  else await complet([20, 100, 500, 1000], true);
  ecrire();
  clients.forEach((f) => { try { f.send({ cmd: 'fin' }); } catch (e) {} });
  try { fs.rmSync(DOSSIER, { recursive: true, force: true }); } catch (e) {}
  dire('fini');
  process.exit(0);
})().catch((e) => { console.error(e); clients.forEach((f) => { try { f.kill(); } catch (x) {} }); process.exit(1); });
