/*
 * Banc commun du jeu à distance (morpion, Puissance 4, bataille navale), au
 * VRAI serveur de jeu : celui du lanceur (JEUX_ESSAI_PORT, 3894 sous tout.js),
 * et, pour la compatibilité du protocole (D3), une instance du serveur tel
 * qu'il était au commit 7749f73 (protocole 1), lancée par le banc lui-même et
 * servant les pages de la copie de travail (JEUX_RACINE).
 *
 *   node jeux-qualite/tests/morpion/distance.js            tous les scénarios
 *   node jeux-qualite/tests/bataille/distance.js D2 D3     seulement ceux-là
 *
 * Les pages sont servies au travers d'un relais TCP (port propre au jeu) : il
 * permet de couper les connexions sans arrêter le serveur. Playwright note
 * chaque WebSocket ouverte par une page, chaque message qu'elle envoie et
 * chaque message qu'elle reçoit (page.__d). Rien ici n'est servi ni déployé.
 *
 * Ce que le banc ne prouve pas : Chromium seul, aucun téléphone réel, ni Safari
 * ni Firefox ; « ancien serveur » = le fichier du commit 7749f73, pas le VPS.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const { spawn, execFileSync } = require('child_process');

const RACINE = path.resolve(__dirname, '../../..');
const PORT_SERVEUR = Number(process.env.JEUX_ESSAI_PORT || 3860);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const JEUX = {
  morpion: {
    dossier: 'morpion', selMode: '#modeSel', local: 'duo', cleSalon: 'morpion.salon', annonce: 'live', autre: 'puissance4',
    scores: ['scoreX', 'scoreO', 'scoreD'], quitter: '#resetBtn',
    retour: 'Revenir au jeu à deux', nouvelle: '#newBtn',
    /* 3 x 3 : la place 1 (qui ouvre) gagne par la ligne du haut */
    gain: [0, 3, 1, 4, 2],
    jouer: (page, x) => page.click('[data-idx="' + x + '"]')
  },
  puissance4: {
    dossier: 'puissance4', selMode: '#modeSel', local: 'duo', cleSalon: 'puissance4.salon', annonce: 'live', autre: 'morpion',
    scores: ['score1', 'score2', 'scoreD'], quitter: '#resetBtn',
    retour: 'Revenir au jeu à deux', nouvelle: '#newBtn',
    gain: [0, 1, 0, 1, 0, 1, 0],
    jouer: (page, x) => page.click('[data-col="' + x + '"]')
  },
  bataille: {
    dossier: 'bataille', selMode: '#selMode', local: 'ia', cleSalon: 'bataille.salon', annonce: 'annonce', autre: 'morpion',
    scores: ['score1', 'score2'], quitter: null,
    retour: 'Revenir à la machine', nouvelle: '#btnManche',
    jouer: (page, x) => page.click('#grilleCible [data-case="' + x + '"]')
  }
};

/* ---------------- Relais TCP ---------------- */
function relais(portEcoute, portCible) {
  return new Promise((resolve, reject) => {
    const paires = new Set();
    const serveur = net.createServer((client) => {
      const amont = net.connect(portCible, '127.0.0.1');
      const paire = { client, amont };
      paires.add(paire);
      client.on('data', (d) => amont.write(d));
      amont.on('data', (d) => client.write(d));
      const fin = () => { paires.delete(paire); client.destroy(); amont.destroy(); };
      client.on('close', fin); amont.on('close', fin);
      client.on('error', fin); amont.on('error', fin);
    });
    serveur.on('error', reject);
    serveur.listen(portEcoute, '127.0.0.1', () => resolve({
      port: portEcoute,
      /* coupure franche des deux côtés (RST vers le serveur) */
      couper: () => { for (const p of [...paires]) { p.client.destroy(); try { p.amont.resetAndDestroy(); } catch (e) { p.amont.destroy(); } } },
      fermer: () => new Promise((res) => {
        for (const p of [...paires]) { p.client.destroy(); p.amont.destroy(); }
        serveur.close(() => res());
      })
    }));
  });
}

/* ---------------- Serveur du commit 7749f73 ---------------- */
function lancerAncienServeur(port) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'recre-ancien-'));
  fs.mkdirSync(path.join(dossier, 'jeux-serveur'));
  const fichier = path.join(dossier, 'jeux-serveur', 'serveur.js');
  fs.writeFileSync(fichier, execFileSync('git', ['show', '7749f73:jeux-serveur/serveur.js'], { cwd: RACINE, maxBuffer: 16 << 20 }));
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [fichier], {
      env: Object.assign({}, process.env, { JEUX_PORT: String(port), JEUX_RACINE: RACINE, JEUX_SAUVEGARDE: '' }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let journal = '';
    const garde = setTimeout(() => reject(new Error('ancien serveur muet : ' + journal)), 8000);
    const lire = (d) => { journal += d; if (/l'écoute/.test(journal)) { clearTimeout(garde); resolve(inst); } };
    p.stdout.on('data', lire); p.stderr.on('data', lire);
    const inst = {
      port: port,
      arreter: () => new Promise((res) => {
        if (p.exitCode !== null || p.signalCode) { res(); return; }
        p.once('exit', () => { try { fs.rmSync(dossier, { recursive: true, force: true }); } catch (e) {} res(); });
        p.kill('SIGKILL');
      })
    };
  });
}

/* ---------------- Pages ---------------- */
function suivre(page) {
  /* __ws : rang de la socket dans la page ; __n : ordre commun aux envois et aux réceptions */
  page.__d = { ouvertes: 0, envois: [], recus: [], fermetures: [], n: 0 };
  page.on('websocket', (ws) => {
    page.__d.ouvertes++;
    const n = page.__d.ouvertes;
    ws.on('framesent', (f) => { let m = null; try { m = JSON.parse(f.payload); } catch (e) {} page.__d.envois.push(Object.assign({ __ws: n, __n: ++page.__d.n, __t: Date.now() }, m || { type: '?' })); });
    ws.on('framereceived', (f) => { let m = null; try { m = JSON.parse(f.payload); } catch (e) {} if (m) page.__d.recus.push(Object.assign({ __ws: n, __n: ++page.__d.n, __t: Date.now() }, m)); });
    ws.on('close', () => page.__d.fermetures.push(n));
  });
}

function outils(nav, jeu, base) {
  const G = JEUX[jeu];
  const url = (port, suite, dossier) => 'http://127.0.0.1:' + port + '/' + (dossier || G.dossier) + '/' + (suite || '');
  const pages = [];
  const erreurs = [];

  async function ouvrir(port, opts) {
    opts = opts || {};
    const ctx = opts.ctx || await nav.newContext(opts.contexte || {});
    if (!opts.ctx && opts.stockage) {
      await ctx.addInitScript((s) => {
        try {
          if (window.sessionStorage.getItem('__banc')) return;
          window.sessionStorage.setItem('__banc', '1');
          for (const k in s) window.localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]));
        } catch (e) {}
      }, opts.stockage);
    }
    if (!opts.ctx && opts.init) await ctx.addInitScript(opts.init[0], opts.init[1]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => erreurs.push(G.dossier + ' : ' + String(e.message).split('\n')[0]));
    suivre(page);
    pages.push(page);
    await page.goto(url(port, opts.suite, opts.dossier));
    await page.waitForLoadState('load');
    return page;
  }

  const panneau = (page) => page.evaluate(() => {
    const pn = document.getElementById('panneau');
    const b = [];
    Array.prototype.forEach.call(pn.querySelectorAll('button'), (x) => { if (!x.hidden && x.offsetParent !== null) b.push(x.textContent.trim()); });
    return { ouvert: !pn.hidden, titre: document.getElementById('panTitre').textContent,
      texte: document.getElementById('panTexte').hidden ? '' : document.getElementById('panTexte').textContent, boutons: b };
  });
  const memoire = (page, cle) => page.evaluate((c) => { try { return window.localStorage.getItem(c); } catch (e) { return null; } }, cle || G.cleSalon);
  const salonMemorise = async (page) => { try { return JSON.parse(await memoire(page)); } catch (e) { return null; } };
  async function jusqua(page, fn, arg, ms) {
    try { await page.waitForFunction(fn, arg, { timeout: ms || 5000 }); return true; } catch (e) { return false; }
  }
  async function attendre(lire, ms) {
    const fin = Date.now() + (ms || 5000);
    for (;;) {
      let v; try { v = await lire(); } catch (e) { v = null; }
      if (v || Date.now() > fin) return v;
      await pause(50);
    }
  }
  const envois = (page, type) => page.__d.envois.filter((m) => !type || m.type === type);
  const recus = (page, type) => page.__d.recus.filter((m) => !type || m.type === type);
  const dernierEtat = (page) => { const e = recus(page, 'etat'); return e[e.length - 1] || null; };
  const cliquer = (page, nom) => page.getByRole('button', { name: nom, exact: true }).click({ timeout: 2000 }).then(() => true, () => false);
  const visible = (page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });

  const annonce = (page) => page.evaluate((id) => document.getElementById(id).textContent, G.annonce);
  const scores = (page) => page.evaluate((ids) => ids.map((i) => document.getElementById(i).textContent.trim()).join('-'), G.scores);
  async function passerEnLigne(page) {
    const sel = await page.evaluate(() => document.getElementById('selMode') ? '#selMode' : '#modeSel');
    await page.selectOption(sel, 'ligne');
    await jusqua(page, () => !document.getElementById('panneau').hidden && !!document.getElementById('champCode'));
    await attendre(() => page.__d.ouvertes > 0, 3000);
  }
  async function creer(page) {
    await passerEnLigne(page);
    await cliquer(page, 'Créer un salon');
    await attendre(() => recus(page, 'salon').length > 0);
    const s = recus(page, 'salon');
    return s.length ? s[s.length - 1].code : null;
  }
  async function rejoindre(page, code) {
    await passerEnLigne(page);
    await page.fill('#champCode', code);
    await cliquer(page, 'Rejoindre');
    await attendre(() => recus(page, 'salon').length > 0);
  }
  /* A crée, B rejoint ; rend le code une fois que les deux reçoivent un état à deux présents */
  async function salonADeux(port, optsA, optsB) {
    const A = await ouvrir(port, optsA);
    const code = await creer(A);
    const B = await ouvrir(port, optsB);
    await rejoindre(B, code);
    const complet = (p) => { const e = dernierEtat(p); return e && e.joueurs.every((j) => j.present); };
    await attendre(() => complet(A) && complet(B));
    return { A, B, code };
  }
  /* Les pages encore à distance rendent leur place (retour au jeu local)
     avant de fermer : sinon chaque scénario laisserait ses salons au serveur
     de la recette (60 au plus par réseau). */
  async function fermerTout() {
    for (const p of pages) {
      try {
        if (p.isClosed()) continue;
        await p.evaluate(() => {
          const s = document.getElementById('selMode') || document.getElementById('modeSel');
          if (!s || s.value !== 'ligne') return;
          s.value = s.querySelector('option').value;
          s.dispatchEvent(new Event('change'));
        });
      } catch (e) {}
    }
    await pause(300);
    for (const p of pages) {
      try { if (!p.isClosed()) await p.context().close(); } catch (e) {}
    }
    pages.length = 0;
  }
  return { G, url, pause, ouvrir, panneau, memoire, salonMemorise, jusqua, attendre, envois, recus, dernierEtat, cliquer, visible,
    passerEnLigne, creer, rejoindre, salonADeux, fermerTout, erreurs, pages, annonce, scores };
}

/* ---------------- Déroulement ---------------- */
function executer(jeu, SCENARIOS, portRelais) {
  const { chromium } = require('playwright');
  const demandes = process.argv.slice(2).filter((a) => a.indexOf('--') !== 0).map((a) => a.toUpperCase());
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + jeu + ' ' + t); };
  (async () => {
    const nav = await chromium.launch();
    const rel = await relais(portRelais, PORT_SERVEUR);
    const ctx = { jeu, dire, rel, nav, PORT_SERVEUR, lancerAncienServeur, relais, pause, portRelais };
    for (const nom of Object.keys(SCENARIOS)) {
      if (demandes.length && demandes.indexOf(nom.toUpperCase()) < 0) continue;
      const T = outils(nav, jeu);
      try { await SCENARIOS[nom](Object.assign({ T }, ctx)); }
      catch (e) { dire(false, nom + ' interrompu : ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
      dire(T.erreurs.length === 0, nom + ' aucune erreur de script : ' + JSON.stringify(T.erreurs.slice(0, 3)));
      await T.fermerTout();
    }
    await rel.fermer();
    await nav.close();
    console.log(ko ? 'distance ' + jeu + ' : ' + ko + ' echec(s)' : 'distance ' + jeu + ' : tout passe');
    process.exit(ko ? 1 : 0);
  })().catch((e) => { console.log('ECHEC ' + jeu + ' banc interrompu : ' + (e && e.stack || e)); process.exit(1); });
}

module.exports = { JEUX, RACINE, PORT_SERVEUR, executer, relais, lancerAncienServeur, pause };
