/* Outils de pilotage des pages du morpion et du Puissance 4 (bancs E).
 *
 * Les deux jeux tiennent chacun dans une fonction anonyme : rien n'est expose.
 * Le banc sert donc a la page une COPIE EN MEMOIRE du fichier, a laquelle il
 * greffe une sonde de lecture (window.__sonde, window.__journal) juste avant
 * la fin du script. Le fichier sur disque n'est jamais ecrit, et la meme
 * greffe s'applique a la version de reference (git), pour les bancs avant /
 * apres. Les deux jeux portent les memes noms de variables.
 */
'use strict';
var fs = require('fs');
var path = require('path');
var http = require('http');
var net = require('net');
var childProcess = require('child_process');

var RACINE = path.resolve(__dirname, '..', '..', '..');
var REF_AVANT = 'fc945a8';

var JEUX = {
  morpion: {
    dossier: 'morpion', cle: 'morpion.v1', cleSalon: 'morpion.salon', attribut: 'data-idx',
    grilleLocale: '3', score1: 'scoreX', score2: 'scoreO', noms: ['Croix', 'Rond'],
    /* 3 x 3 : le joueur qui ouvre gagne par la ligne du haut. */
    gainOuvreur: [0, 3, 1, 4, 2], gainSecond: [0, 3, 1, 4, 8, 5], nulle: [0, 1, 2, 4, 3, 5, 7, 6, 8],
    etat: function (extra) {
      var cases = []; for (var i = 0; i < 121; i++) cases.push(0);
      return fusion({ largeur: 11, hauteur: 11, align: 5, cases: cases, trait: 1, fini: 0, ligne: [], coups: 0 }, extra);
    },
    grilleSalon: '11'
  },
  puissance4: {
    dossier: 'puissance4', cle: 'puissance4.v1', cleSalon: 'puissance4.salon', attribut: 'data-col',
    grilleLocale: '7x6', score1: 'score1', score2: 'score2', noms: ['Rouge', 'Jaune'],
    gainOuvreur: [0, 1, 0, 1, 0, 1, 0], gainSecond: [1, 0, 2, 0, 1, 0, 6, 0], nulle: null,
    etat: function (extra) {
      var cases = []; for (var i = 0; i < 30; i++) cases.push(0);
      return fusion({ largeur: 6, hauteur: 5, align: 4, cases: cases, trait: 1, fini: 0, ligne: [], coups: 0 }, extra);
    },
    grilleSalon: '6x5'
  }
};

function fusion(a, b) { for (var k in (b || {})) a[k] = b[k]; return a; }

function lire(jeu, avant) {
  if (!avant) return fs.readFileSync(path.resolve(RACINE, JEUX[jeu].dossier, 'index.html'), 'utf8');
  return childProcess.execFileSync('git', ['show', REF_AVANT + ':' + JEUX[jeu].dossier + '/index.html'],
    { cwd: RACINE, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

/* La sonde : lecture seule de l'etat, et un journal pris a chaque rafraichissement. */
var SONDE = [
  '  window.__journal = [];',
  '  var __manche = 0;',
  '  function __photo() { return { manche: __manche, generation: generation, mode: mode, opener: opener,',
  '    ouvreurSuivant: ouvreurSuivant, turn: turn, winner: winner, busy: busy, finChrono: finChrono,',
  '    coups: history.length, boardKey: boardKey, ticking: ticking, pace: pace, suspendu: suspendu,',
  '    reste: ticking ? deadline - Date.now() : null,',
  '    score: { 1: score[1], 2: score[2], d: score.d }, salon: salon ? salon.code : null }; }',
  '  window.__sonde = __photo;',
  '  var __nr = newRound; newRound = function () { __manche++; return __nr.apply(this, arguments); };',
  '  var __rf = refresh; refresh = function () { var r = __rf.apply(this, arguments); window.__journal.push(__photo()); return r; };',
  ''
].join('\n');

function greffer(html) {
  var fin = html.lastIndexOf('})();');
  if (fin < 0) throw new Error('fin du script introuvable');
  return html.slice(0, fin) + SONDE + html.slice(fin);
}

/* Fausse WebSocket, pilotee par le banc : elle ne s'ouvre, ne recoit et ne se
   ferme que sur ordre. Les vraies sont comptees et leurs envois notes. */
function fausseWs() {
  var Vraie = window.WebSocket;
  var F = window.__ws = { fausses: [], vraies: 0, envoisVrais: [], recusVrais: [], actif: false };
  function Fausse(url) { this.url = url; this.readyState = 0; this.envoyes = []; this.fermeeParPage = false; this.ouverte = false; F.fausses.push(this); }
  Fausse.prototype.send = function (d) { this.envoyes.push(JSON.parse(d)); };
  Fausse.prototype.close = function () {
    this.fermeeParPage = true;
    if (this.readyState >= 2) return;
    this.readyState = 3;
    var s = this;
    setTimeout(function () { if (s.onerror && !s.ouverte) s.onerror({}); if (s.onclose) s.onclose({ code: 1005, wasClean: true }); }, 0);
  };
  F.ouvrir = function (i) { var s = F.fausses[i]; if (s.readyState !== 0) return false; s.readyState = 1; s.ouverte = true; if (s.onopen) s.onopen({}); return true; };
  F.recevoir = function (i, o) { var s = F.fausses[i]; if (s.onmessage) s.onmessage({ data: JSON.stringify(o) }); };
  F.couper = function (i, code) {
    var s = F.fausses[i]; if (s.readyState >= 2) return;
    s.readyState = 3;
    if (s.onerror && !s.ouverte) s.onerror({});
    if (s.onclose) s.onclose({ code: code || 1006, wasClean: false });
  };
  F.envois = function (i) { return F.fausses[i] ? F.fausses[i].envoyes : null; };
  window.WebSocket = function (url) {
    if (F.actif) return new Fausse(url);
    F.vraies++;
    var s = new Vraie(url), envoyer = s.send;
    s.send = function (d) { try { F.envoisVrais.push(JSON.parse(d)); } catch (e) {} return envoyer.call(s, d); };
    /* messages reçus du vrai serveur, pour juger une réponse qui dépend de
       l'horloge (seau rechargé ou non) sur ce qui a réellement été répondu */
    s.addEventListener('message', function (ev) { try { F.recusVrais.push(JSON.parse(ev.data)); } catch (e) {} });
    return s;
  };
}

/* Lance une instance du serveur de jeu et attend qu'elle reponde. */
function demarrerServeur(port, env) {
  var e = fusion({}, process.env); fusion(e, env || {}); e.JEUX_PORT = String(port);
  var enfant = childProcess.spawn(process.execPath, [path.resolve(RACINE, 'jeux-serveur', 'serveur.js')],
    { env: e, stdio: 'ignore' });
  var fini = false;
  enfant.on('exit', function () { fini = true; });
  function sante() {
    return new Promise(function (res) {
      var r = http.get({ host: '127.0.0.1', port: port, path: '/sante', timeout: 500 }, function (rep) { rep.resume(); res(rep.statusCode === 200); });
      r.on('error', function () { res(false); });
      r.on('timeout', function () { r.destroy(); res(false); });
    });
  }
  function attendre(n) {
    return sante().then(function (ok) {
      if (ok) return true;
      if (n <= 0 || fini) throw new Error('le serveur de jeu ne demarre pas sur le port ' + port + ' (port deja pris ?)');
      return new Promise(function (r) { setTimeout(r, 100); }).then(function () { return attendre(n - 1); });
    });
  }
  return sante().then(function (dejaLa) {
    if (dejaLa) { try { enfant.kill('SIGKILL'); } catch (x) {} throw new Error('le port ' + port + ' est deja servi : arretez l\'autre instance'); }
    return attendre(60);
  }).then(function () {
    return {
      port: port,
      /* Arret controle : le serveur ferme ses connexions en 1012 puis sort. */
      arreter: function () {
        return new Promise(function (res) {
          if (fini) return res();
          enfant.on('exit', function () { res(); });
          enfant.kill('SIGTERM');
          setTimeout(function () { if (!fini) enfant.kill('SIGKILL'); }, 3000);
        });
      }
    };
  });
}

/* Facade du banc : sert la copie greffee du jeu (« ?avant=1 » : version de
   reference) et relaie telle quelle l'ouverture de /ws vers le serveur de jeu.
   Servir la copie par interception dans le navigateur ne convient pas : Chromium
   refuse alors la WebSocket vers la boucle locale (controle d'acces au reseau
   local) — c'etait un defaut du banc, pas du jeu. */
function demarrerFacade(portServeur) {
  var srv = http.createServer(function (req, res) {
    var u = new URL(req.url, 'http://local');
    var m = /^\/(morpion|puissance4)\/$/.exec(u.pathname);
    if (!m) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(greffer(lire(m[1], u.searchParams.has('avant'))));
  });
  srv.on('upgrade', function (req, socket, tete) {
    var amont = net.connect(portServeur, '127.0.0.1');
    amont.on('connect', function () {
      var lignes = [req.method + ' ' + req.url + ' HTTP/1.1'];
      for (var i = 0; i < req.rawHeaders.length; i += 2) lignes.push(req.rawHeaders[i] + ': ' + req.rawHeaders[i + 1]);
      amont.write(lignes.join('\r\n') + '\r\n\r\n');
      if (tete && tete.length) amont.write(tete);
      socket.pipe(amont); amont.pipe(socket);
    });
    amont.on('error', function () { socket.destroy(); });
    socket.on('error', function () { amont.destroy(); });
    amont.on('close', function () { socket.destroy(); });
    socket.on('close', function () { amont.destroy(); });
  });
  return new Promise(function (res) {
    srv.listen(0, '127.0.0.1', function () {
      res({ base: 'http://127.0.0.1:' + srv.address().port,
        arreter: function () { return new Promise(function (r) { srv.close(function () { r(); }); if (srv.closeAllConnections) srv.closeAllConnections(); }); } });
    });
  });
}

/* Ouvre le jeu. options : avant (version de reference), stockage ({cle: valeur}),
   horloge (installe l'horloge de Playwright avant le chargement). */
function ouvrir(nav, base, jeu, options) {
  options = options || {};
  var erreurs = [];
  return nav.newContext().then(function (ctx) {
    return ctx.newPage().then(function (page) {
      page.on('pageerror', function (e) { erreurs.push(String(e.message).split('\n')[0]); });
      var etapes = page.addInitScript(fausseWs)
        .then(function () {
          return page.addInitScript(function (s) {
            /* Une seule fois : un rechargement doit retrouver ce que la page a enregistre. */
            try {
              if (window.sessionStorage.getItem('__banc')) return;
              window.sessionStorage.setItem('__banc', '1');
              for (var k in s) window.localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]));
            } catch (e) {}
          }, options.stockage || {});
        })
        ;
      if (options.horloge) etapes = etapes.then(function () { return page.clock.install(); });
      return etapes.then(function () { return page.goto(base + '/' + JEUX[jeu].dossier + '/' + (options.avant ? '?avant=1' : '')); })
        .then(function () { return page.waitForFunction(function () { return typeof window.__sonde === 'function'; }); })
        /* Horloge FIGEE : installee seule, elle continue de couler au rythme reel
           entre deux ordres, et un clic de 40 ms suffit a franchir une echeance
           visee a 5 ms pres. Figee, elle n'avance que par runFor(). */
        .then(function () { return options.horloge ? page.evaluate(function () { return Date.now(); }).then(function (t) { return page.clock.pauseAt(t + 20); }) : null; })
        .then(function () { return { ctx: ctx, page: page, erreurs: erreurs, fermer: function () { return ctx.close(); } }; });
    });
  });
}

function journal() {
  var ko = 0;
  return {
    dire: function (ok, texte) { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + texte); return ok; },
    /* Constat sur la version d'avant : on rapporte, on ne compte pas. */
    constat: function (reproduit, texte) { console.log((reproduit ? 'AVANT : reproduit      ' : 'AVANT : non reproduit  ') + texte); },
    note: function (texte) { console.log('      ' + texte); },
    echecs: function () { return ko; }
  };
}

module.exports = { RACINE: RACINE, REF_AVANT: REF_AVANT, JEUX: JEUX, lire: lire, greffer: greffer,
  demarrerServeur: demarrerServeur, demarrerFacade: demarrerFacade, ouvrir: ouvrir, journal: journal, fusion: fusion };
