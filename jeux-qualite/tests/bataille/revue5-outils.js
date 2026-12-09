/*
 * Outils communs aux bancs « revue 5 » de la bataille navale.
 *
 * Rien ici n'est servi ni déployé. Les bancs parlent à un vrai serveur de jeu :
 * celui de JEUX_ESSAI_PORT (3860 par défaut) pour les scénarios courants, une
 * instance lancée par le banc lui-même quand il faut le couper.
 */
'use strict';
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const RACINE = path.resolve(__dirname, '../../..');
const PORT = Number(process.env.JEUX_ESSAI_PORT || 3860);
const adresse = (port) => 'http://127.0.0.1:' + port + '/bataille/';

/* Compteur de contrôles, au format des autres bancs. */
function compteur() {
  const c = { ko: 0 };
  c.dire = (ok, t) => { if (!ok) c.ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  c.finir = async (nav) => {
    console.log(c.ko ? c.ko + ' echec(s)' : 'tout passe');
    if (nav) await nav.close();
    process.exit(c.ko ? 1 : 0);
  };
  return c;
}

/* Déroule un banc : une exception (un clic impossible, par exemple) compte
   comme un échec et n'empêche ni le ménage ni le code de sortie. */
async function executer(corps) {
  const { chromium } = require('playwright');
  const nav = await chromium.launch();
  const c = compteur();
  const menage = [];
  try { await corps(nav, c, menage); }
  catch (e) { c.dire(false, 'le banc s’est arrêté sur une exception : ' + String(e && e.message || e).split('\n')[0]); }
  /* Les pages encore en ligne rendent leur place avant de fermer : sans cela
     chaque banc laisserait ses salons au serveur (60 au plus par réseau). */
  for (const page of pagesOuvertes) {
    try {
      if (page.isClosed()) continue;
      if (await page.evaluate(() => window.__bataille && window.__bataille.etat().mode === 'ligne')) {
        await page.selectOption('#selMode', 'ia', { timeout: 1000 });
      }
    } catch (e) {}
  }
  await new Promise((res) => setTimeout(res, 150));
  for (const f of menage.reverse()) { try { await f(); } catch (e) {} }
  await c.finir(nav);
}

/* Une instance du serveur de jeu propre au banc, arrêtée par son PID. */
function lancerServeur(port, env) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')],
      { env: Object.assign({}, process.env, { JEUX_PORT: String(port) }, env || {}), stdio: ['ignore', 'pipe', 'pipe'] });
    let journal = '';
    const garde = setTimeout(() => reject(new Error('serveur muet sur le port ' + port + ' : ' + journal)), 8000);
    const lire = (d) => {
      journal += d;
      if (/l'écoute/.test(journal)) { clearTimeout(garde); resolve(instance); }
    };
    p.stdout.on('data', lire); p.stderr.on('data', lire);
    const instance = {
      port: port,
      pid: p.pid,
      arreter: (signal) => new Promise((res) => {
        if (p.exitCode !== null || p.signalCode) { res(); return; }
        p.once('exit', () => res());
        p.kill(signal || 'SIGKILL');
      })
    };
  });
}

/*
 * Relais TCP entre la page et le serveur : il permet de couper la connexion
 * d'un joueur sans arrêter le serveur (le salon survit), de refuser les
 * connexions suivantes, ou de laisser une connexion ouverte mais muette.
 *
 *   couper()     ferme toutes les connexions en cours
 *   refuser(v)   les nouvelles connexions sont fermées aussitôt
 *   geler()      les connexions en cours restent ouvertes mais plus rien ne passe
 */
function relais(portEcoute, portCible) {
  return new Promise((resolve) => {
    const paires = new Set();
    let refus = false;
    const serveur = net.createServer((client) => {
      if (refus) { client.destroy(); return; }
      const amont = net.connect(portCible, '127.0.0.1');
      const paire = { client, amont, gele: false };
      paires.add(paire);
      client.on('data', (d) => { if (!paire.gele) amont.write(d); });
      amont.on('data', (d) => { if (!paire.gele) client.write(d); });
      const fin = () => { paires.delete(paire); client.destroy(); amont.destroy(); };
      client.on('close', fin); amont.on('close', fin);
      client.on('error', fin); amont.on('error', fin);
    });
    serveur.listen(portEcoute, '127.0.0.1', () => resolve({
      port: portEcoute,
      /* Côté serveur, la coupure est franche (RST) : un simple FIN laisse la
         connexion « ouverte » pour lui jusqu'au passage de sa sonde de vie. */
      couper: () => { for (const p of [...paires]) { p.client.destroy(); p.amont.resetAndDestroy(); } },
      refuser: (v) => { refus = !!v; },
      geler: () => { for (const p of paires) p.gele = true; },
      ouvertes: () => paires.size,
      fermer: () => new Promise((res) => {
        for (const p of [...paires]) { p.client.destroy(); p.amont.destroy(); }
        serveur.close(() => res());
      })
    }));
  });
}

/* Ouvre la page du jeu dans un contexte neuf (ou celui qu'on lui donne). */
const pagesOuvertes = [];
async function ouvrir(nav, url, opts, erreurs, ctxExistant) {
  const ctx = ctxExistant || await nav.newContext(opts || {});
  const page = await ctx.newPage();
  pagesOuvertes.push(page);
  page.setDefaultTimeout(6000);
  if (erreurs) page.on('pageerror', (e) => erreurs.push(e.message.split('\n')[0]));
  suivreWs(page);
  await page.goto(url);
  await page.waitForFunction(() => window.__bataille);
  return page;
}

/* Note chaque WebSocket ouverte par la page et chaque message qu'elle envoie. */
function suivreWs(page) {
  page.__ws = { ouvertes: 0, envois: [] };
  page.on('websocket', (ws) => {
    page.__ws.ouvertes++;
    ws.on('framesent', (f) => {
      let m = null;
      try { m = JSON.parse(f.payload); } catch (e) {}
      page.__ws.envois.push(m || { type: '?' });
    });
  });
}
const envoisDe = (page, type) => page.__ws.envois.filter((m) => m.type === type).length;

const etat = (page) => page.evaluate(() => window.__bataille.etat());
const panneau = (page) => page.evaluate(() => ({
  ouvert: !document.getElementById('panneau').hidden,
  titre: document.getElementById('panTitre').textContent,
  texte: document.getElementById('panTexte').textContent
}));
const codeMemorise = (page) => page.evaluate(() => {
  try { return (JSON.parse(localStorage.getItem('bataille.salon')) || {}).code || null; } catch (e) { return null; }
});

/* Attend qu'une condition lue dans la page devienne vraie ; rend faux au délai. */
async function jusqua(page, fn, arg, ms) {
  try { await page.waitForFunction(fn, arg, { timeout: ms || 4000 }); return true; }
  catch (e) { return false; }
}

async function passerEnLigne(page) {
  if ((await etat(page)).mode !== 'ligne') await page.selectOption('#selMode', 'ligne');
  await jusqua(page, () => !document.getElementById('panneau').hidden);
}

async function creerSalon(page) {
  await passerEnLigne(page);
  await page.getByRole('button', { name: 'Créer un salon' }).click();
  await jusqua(page, () => /attente/i.test(document.getElementById('panTitre').textContent));
  return codeMemorise(page);
}

async function rejoindreSalon(page, code) {
  await passerEnLigne(page);
  await page.fill('#champCode', code);
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await jusqua(page, () => document.getElementById('panneau').hidden);
}

const sante = async (port) => {
  const r = await fetch('http://127.0.0.1:' + port + '/sante');
  return r.json();
};

module.exports = {
  RACINE, PORT, adresse, compteur, executer, lancerServeur, relais, ouvrir, suivreWs, envoisDe,
  etat, panneau, codeMemorise, jusqua, passerEnLigne, creerSalon, rejoindreSalon, sante
};
