/* Le client d'essai commun (../outils/ws.js), qui parle le protocole 2 :
   « creer », « rejoindre » et « reprendre » portent protocole: 2, sauf si le
   banc écrit lui-même le champ (même à undefined, pour simuler une vieille
   page). Les autres messages partent tels quels. */
'use strict';
const ws = require('../outils/ws');
const PROTOCOLE = 2;
const ENTREES = ['creer', 'rejoindre', 'reprendre'];

function connecter(port, hote, entetes) {
  return ws.connecter(port, hote, entetes).then((c) => {
    const brut = c.json;
    c.json = (o) => {
      if (o && ENTREES.indexOf(o.type) >= 0 && !Object.prototype.hasOwnProperty.call(o, 'protocole')) {
        o = Object.assign({ protocole: PROTOCOLE }, o);
      }
      return brut(o);
    };
    return c;
  });
}

/* Outils partagés par les bancs serveur de ce dossier. */
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const SERVEUR = path.resolve(__dirname, '../../../jeux-serveur/serveur.js');

function lancer(port, env, script) {
  const p = spawn(process.execPath, [script || SERVEUR], { env: Object.assign({}, process.env, { JEUX_PORT: String(port) }, env || {}), stdio: ['ignore', 'pipe', 'pipe'] });
  p.journal = ''; p.stdout.on('data', (d) => { p.journal += d; }); p.stderr.on('data', (d) => { p.journal += d; });
  p.fini = new Promise((r) => p.on('exit', (code) => r(code)));
  return new Promise((res, rej) => {
    const t = setInterval(() => { if (/l'écoute/.test(p.journal)) { clearInterval(t); res(p); } }, 20);
    p.on('exit', () => { clearInterval(t); rej(new Error('serveur sorti avant d’écouter : ' + p.journal)); });
  });
}
const arreter = (p, signal) => (p.exitCode !== null || p.signalCode) ? Promise.resolve(p.exitCode) : new Promise((res) => { p.on('exit', res); p.kill(signal || 'SIGTERM'); });

/* prochain message JSON qui satisfait le prédicat (ou d'un type donné), ou la trame de fermeture */
async function attendre(c, quoi, ms) {
  const fin = Date.now() + (ms || 2000);
  const ok = typeof quoi === 'function' ? quoi : (m) => !quoi || m.type === quoi || m.type === 'erreur';
  while (Date.now() < fin) {
    const t = await c.prochaine(Math.max(1, fin - Date.now()));
    if (!t) return null;
    if (t.op === 0x8) return { type: 'ferme', ferme: t.charge.length >= 2 ? t.charge.readUInt16BE(0) : 0, motif: t.charge.subarray(2).toString() };
    if (t.op !== 0x1) continue;
    let m; try { m = JSON.parse(t.charge.toString('utf8')); } catch (e) { continue; }
    if (ok(m)) return m;
  }
  return null;
}
function get(port, chemin, entetes, methode) {
  return new Promise((res) => {
    const r = http.request({ host: '127.0.0.1', port, path: chemin, headers: entetes || {}, method: methode || 'GET' }, (rep) => {
      const blocs = []; rep.on('data', (d) => blocs.push(d)); rep.on('end', () => res({ code: rep.statusCode, h: rep.headers, corps: Buffer.concat(blocs) }));
    });
    r.on('error', (e) => res({ code: 0, erreur: e.code }));
    r.setTimeout(3000, () => { r.destroy(); res({ code: 0, erreur: 'DELAI' }); });
    r.end();
  });
}
const sante = async (port) => { const r = await get(port, '/sante'); try { return JSON.parse(r.corps.toString()); } catch (e) { return null; } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function compteur() {
  const o = { ko: 0, ok: 0 };
  o.dire = (vrai, texte) => { if (vrai) o.ok++; else o.ko++; console.log((vrai ? 'ok    ' : 'ECHEC ') + texte); };
  o.finir = () => { console.log(o.ko ? 'BANC EN ÉCHEC (' + o.ko + ')' : 'tout passe'); process.exit(o.ko ? 1 : 0); };
  return o;
}

module.exports = { connecter, trame: ws.trame, lire: ws.lire, PROTOCOLE, SERVEUR, lancer, arreter, attendre, get, sante, pause, compteur };
