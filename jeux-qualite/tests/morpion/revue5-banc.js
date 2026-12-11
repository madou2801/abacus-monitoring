/* Banc de la revue 5, commun au morpion et au Puissance 4 (les deux pages sont
 * jumelles : memes noms de variables, meme partie a distance).
 *
 *   node jeux-qualite/tests/morpion/revue5.js              tous les constats
 *   node jeux-qualite/tests/morpion/revue5.js L1 E2        seulement ceux-la
 *   node jeux-qualite/tests/puissance4/revue5.js           idem pour le Puissance 4
 *
 * Constats couverts : L1 a L8 (tenue du jeu en ligne sur mobile), E1, E2, E6
 * (ecrans). Chaque essai imprime « ok ... » ou « ECHEC ... » ; le banc sort
 * avec le code 1 s'il y a un echec.
 *
 * Le banc lance sa propre instance du serveur de jeu (port BANC_PORT, 3871 par
 * defaut) et sa propre facade, qui sert une copie EN MEMOIRE de la page avec
 * une sonde de lecture greffee (window.__r5). Le fichier du jeu n'est jamais
 * ecrit. Ce fichier vit dans le dossier du morpion ; le Puissance 4 l'appelle
 * par son propre revue5.js.
 */
'use strict';
var path = require('path');
var http = require('http');
var net = require('net');
var chromium = require('playwright').chromium;
var o = require(path.resolve(__dirname, '..', 'outils', 'page-grille.js'));
var wsBrut = require(path.resolve(__dirname, '..', 'outils', 'ws.js'));

var pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

/* Attend qu'une lecture rende une valeur vraie ; rend la derniere valeur lue.
   L'attente se fait cote Node : elle ne depend pas de l'horloge de la page,
   que certains essais figent. */
async function jusqua(lire, ms, pas) {
  var fin = Date.now() + (ms || 4000), v;
  for (;;) {
    try { v = await lire(); } catch (e) { v = null; }
    if (v || Date.now() > fin) return v;
    await pause(pas || 60);
  }
}

/* Sonde greffee a la fin du script de la page : lecture seule. Elle ne cite que
   des variables presentes dans la version de depart (8f64860). */
var SONDE = [
  '  window.__r5 = function () {',
  '    var plateau = (typeof cells !== "undefined") ? cells : grid, pions = 0, i;',
  '    for (i = 0; plateau && i < plateau.length; i++) if (plateau[i]) pions++;',
  '    return { mode: mode, level: level, boardKey: boardKey, turn: turn, winner: winner, pions: pions,',
  '      salon: salon ? { code: salon.code, place: salon.place, jeton: salon.jeton } : null,',
  '      dansSalon: dansSalon, socket: ws ? ws.readyState : -1,',
  '      noms: { 1: nomsLigne[1], 2: nomsLigne[2] }, presents: { 1: presents[1], 2: presents[2] },',
  '      score: { 1: score[1], 2: score[2], d: score.d } };',
  '  };',
  ''
].join('\n');

function greffer(html) {
  var fin = html.lastIndexOf('})();');
  if (fin < 0) throw new Error('fin du script introuvable');
  return html.slice(0, fin) + SONDE + html.slice(fin);
}

/* Fausse WebSocket, pilotee par le banc (meme principe que outils/page-grille.js,
   avec en plus : active des le chargement si « window.__fausseDesLeDepart », et
   reponse automatique « pong » sur demande). */
function fausseWs(desLeDepart) {
  var Vraie = window.WebSocket;
  var F = window.__ws = { fausses: [], vraies: 0, envoisVrais: [], actif: !!desLeDepart, pongAuto: false };
  function Fausse(url) { this.url = url; this.readyState = 0; this.envoyes = []; this.fermeeParPage = false; this.ouverte = false; F.fausses.push(this); }
  Fausse.prototype.send = function (d) {
    var m = JSON.parse(d), s = this;
    this.envoyes.push(m);
    if (F.pongAuto && m.type === 'ping') setTimeout(function () { if (s.onmessage) s.onmessage({ data: JSON.stringify({ type: 'pong' }) }); }, 0);
  };
  Fausse.prototype.close = function () {
    this.fermeeParPage = true;
    if (this.readyState >= 2) return;
    this.readyState = 3;
    var s = this;
    setTimeout(function () { if (s.onerror && !s.ouverte) s.onerror({}); if (s.onclose) s.onclose({ code: 1005, wasClean: true }); }, 0);
  };
  F.ouvrir = function (i) { var s = F.fausses[i]; if (!s || s.readyState !== 0) return false; s.readyState = 1; s.ouverte = true; if (s.onopen) s.onopen({}); return true; };
  F.recevoir = function (i, m) { var s = F.fausses[i]; if (s && s.onmessage) s.onmessage({ data: JSON.stringify(m) }); };
  F.couper = function (i, code) {
    var s = F.fausses[i]; if (!s || s.readyState >= 2) return;
    s.readyState = 3;
    if (s.onerror && !s.ouverte) s.onerror({});
    if (s.onclose) s.onclose({ code: code || 1006, wasClean: false });
  };
  F.envois = function (i) { return F.fausses[i] ? F.fausses[i].envoyes : null; };
  F.resume = function () { return F.fausses.map(function (s) { return { etat: s.readyState, fermee: s.fermeeParPage, envois: s.envoyes }; }); };
  window.WebSocket = function (url) {
    if (F.actif) return new Fausse(url);
    F.vraies++;
    var s = new Vraie(url), envoyer = s.send;
    s.send = function (d) { try { F.envoisVrais.push(JSON.parse(d)); } catch (e) {} return envoyer.call(s, d); };
    return s;
  };
}

/* Facade : sert la copie greffee du jeu et relaie /ws vers le serveur de jeu.
   « retouche » (fonction html -> html) permet de servir une variante. */
function demarrerFacade(portServeur) {
  var reglage = { retouche: null };
  var srv = http.createServer(function (req, res) {
    var u = new URL(req.url, 'http://local');
    var m = /^\/(morpion|puissance4)\/$/.exec(u.pathname);
    if (!m) { res.writeHead(404); res.end(); return; }
    var html = greffer(o.lire(m[1], false));
    if (reglage.retouche) html = reglage.retouche(html);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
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
      res({ base: 'http://127.0.0.1:' + srv.address().port, reglage: reglage,
        arreter: function () { return new Promise(function (r) { srv.close(function () { r(); }); if (srv.closeAllConnections) srv.closeAllConnections(); }); } });
    });
  });
}

/* Etat du serveur de jeu : { salons, joueurs, connexions, ... }. */
function sante(port) {
  return new Promise(function (res, rej) {
    var r = http.get({ host: '127.0.0.1', port: port, path: '/sante', timeout: 1500 }, function (rep) {
      var t = ''; rep.on('data', function (d) { t += d; }); rep.on('end', function () { try { res(JSON.parse(t)); } catch (e) { rej(e); } });
    });
    r.on('error', rej);
    r.on('timeout', function () { r.destroy(new Error('sante : delai depasse')); });
  });
}

/* Joueur « brut » : une vraie connexion au serveur, sans page. Tous les
   messages recus sont gardes dans « vus ». */
async function joueurBrut(port) {
  var c = await wsBrut.connecter(port);
  var j = { vus: [], brut: c };
  /* Client brut : il parle le protocole 2 comme les pages, sans quoi le
     serveur refuse toute entrée (MISE_A_JOUR). */
  j.envoyer = function (m) {
    if (m && (m.type === 'creer' || m.type === 'rejoindre' || m.type === 'reprendre') && m.protocole === undefined) m.protocole = 2;
    c.json(m);
  };
  /* Lit jusqu'a ce que « test » accepte un message (rendu), ou jusqu'au delai (null). */
  j.attendre = async function (test, ms) {
    var fin = Date.now() + (ms || 2500);
    for (;;) {
      var reste = fin - Date.now();
      if (reste <= 0) return null;
      var t = await c.prochaine(reste);
      if (!t) return null;
      if (t.op !== 0x1) continue;
      var m; try { m = JSON.parse(t.charge.toString('utf8')); } catch (e) { continue; }
      j.vus.push(m);
      if (test(m)) return m;
    }
  };
  /* Vide ce qui arrive pendant « ms » et rend le dernier etat recu. */
  j.dernierEtat = async function (ms) {
    await j.attendre(function () { return false; }, ms || 600);
    var e = j.vus.filter(function (m) { return m.type === 'etat'; });
    return e.length ? e[e.length - 1] : null;
  };
  j.fin = function () { c.fin(); };
  return j;
}

function executer(jeu) {
  var G = o.JEUX[jeu];
  var PORT = Number(process.env.BANC_PORT || 3871);
  var J = o.journal();
  var nav, serveur, facade, BASE;
  var demandes = process.argv.slice(2).filter(function (a) { return a.indexOf('--') !== 0; }).map(function (a) { return a.toUpperCase(); });

  /* Ouvre le jeu. options :
       stockage  {cle: valeur} deposes dans localStorage avant le premier chargement
       fausse    fausses sockets actives des le chargement
       horloge   horloge de Playwright, figee (elle n'avance que par runFor)
       vue       { width, height }
       telephone ecran tactile (pointer: coarse), comme un telephone
       requete   suite de l'adresse (« ?salon=ABCD »)
       init      [fonction, argument] : script supplementaire d'avant chargement */
  async function ouvrir(options) {
    options = options || {};
    var erreurs = [];
    var reglagesCtx = { viewport: options.vue || { width: 1100, height: 800 } };
    if (options.telephone) { reglagesCtx.isMobile = true; reglagesCtx.hasTouch = true; reglagesCtx.deviceScaleFactor = 2; }
    var ctx = await nav.newContext(reglagesCtx);
    var page = await ctx.newPage();
    page.on('pageerror', function (e) { erreurs.push(String(e.message).split('\n')[0]); });
    await page.addInitScript(fausseWs, !!options.fausse);
    await page.addInitScript(function (s) {
      try {
        if (window.sessionStorage.getItem('__banc')) return;
        window.sessionStorage.setItem('__banc', '1');
        for (var k in s) window.localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]));
      } catch (e) {}
    }, options.stockage || {});
    if (options.init) await page.addInitScript(options.init[0], options.init[1]);
    if (options.horloge) await page.clock.install();
    await page.goto(BASE + '/' + G.dossier + '/' + (options.requete || ''));
    await jusqua(function () { return page.evaluate(function () { return typeof window.__r5 === 'function'; }); }, 5000);
    if (options.horloge) {
      var t = await page.evaluate(function () { return Date.now(); });
      /* Marge large : entre la lecture de l'heure et l'ordre, l'horloge coule encore,
         et « pauseAt » refuse une heure deja passee. */
      await page.clock.pauseAt(t + 1000);
    }
    return { ctx: ctx, page: page, erreurs: erreurs, fermer: function () { return ctx.close(); } };
  }

  var sonde = function (p) { return p.page.evaluate(function () { return window.__r5(); }); };
  function panneau(p) {
    return p.page.evaluate(function () {
      var pn = document.getElementById('panneau');
      var visibles = [];
      Array.prototype.forEach.call(pn.querySelectorAll('button'), function (b) { if (!b.hidden) visibles.push(b.textContent); });
      return { visible: !pn.hidden, titre: document.getElementById('panTitre').textContent,
        texte: document.getElementById('panTexte').hidden ? '' : document.getElementById('panTexte').textContent,
        boutons: visibles };
    });
  }
  var F = {
    nb: function (p) { return p.page.evaluate(function () { return window.__ws.fausses.length; }); },
    ouvrir: function (p, i) { return p.page.evaluate(function (k) { return window.__ws.ouvrir(k); }, i); },
    recevoir: function (p, i, m) { return p.page.evaluate(function (a) { window.__ws.recevoir(a[0], a[1]); }, [i, m]); },
    couper: function (p, i, code) { return p.page.evaluate(function (a) { window.__ws.couper(a[0], a[1]); }, [i, code]); },
    envois: function (p, i) { return p.page.evaluate(function (k) { return window.__ws.envois(k); }, i); },
    resume: function (p) { return p.page.evaluate(function () { return window.__ws.resume(); }); }
  };
  var types = function (liste, type) { return (liste || []).filter(function (m) { return m.type === type; }); };

  var MSG_SALON = { type: 'salon', protocole: 2, code: 'ABCD', place: 1, jeton: 'jeton-a', jeu: G.dossier, options: {} };
  function etatFaux(opts) {
    opts = opts || {};
    return { type: 'etat', protocole: 2, code: opts.code || 'ABCD', jeu: G.dossier, manche: opts.manche || 1,
      score: opts.score || { 1: 0, 2: 0, nulles: 0 }, vous: 1,
      joueurs: opts.joueurs || [{ place: 1, nom: 'Alice', present: true }, { place: 2, nom: opts.seul ? null : 'Bob', present: !opts.seul }],
      partie: G.etat(opts.partie) };
  }

  /* Page a fausse socket entree dans un salon (socket 0 ouverte, place confirmee, etat recu). */
  async function dansUnSalonFaux(options, etatOpts) {
    var p = await ouvrir(o.fusion({ fausse: true }, options));
    await p.page.selectOption('#modeSel', 'ligne');
    await F.ouvrir(p, 0);
    await p.page.getByRole('button', { name: 'Créer un salon' }).click();
    await F.recevoir(p, 0, MSG_SALON);
    await F.recevoir(p, 0, etatFaux(etatOpts));
    return p;
  }

  /* Page reliee au vrai serveur, en mode « en ligne », sur l'accueil du jeu a distance. */
  async function enLigneVraie(options) {
    var p = await ouvrir(options);
    await p.page.selectOption('#modeSel', 'ligne');
    await jusqua(async function () { return (await sonde(p)).socket === 1; }, 3000);
    return p;
  }
  async function creerVrai(p) {
    await p.page.getByRole('button', { name: 'Créer un salon' }).click();
    var s = await jusqua(async function () { var x = await sonde(p); return x.dansSalon && x.salon ? x : null; }, 3000);
    return s ? s.salon.code : null;
  }
  var caseJeu = function (i) { return '[' + G.attribut + '="' + i + '"]'; };

  /* ------------------------------------------------------------------ */
  /* Les essais, par constat. Chacun rend une suite de { ok, texte }.    */
  /* ------------------------------------------------------------------ */
  var CONSTATS = {};

  /* L1 — quitter le mode en ligne par le selecteur doit liberer la place. */
  CONSTATS.L1 = async function () {
    var r = [];
    /* a) salon complet, aucune manche entamee */
    var A = await enLigneVraie();
    var code = await creerVrai(A);
    var B = await joueurBrut(PORT);
    B.envoyer({ type: 'rejoindre', jeu: G.dossier, code: code, nom: 'Bruno' });
    await B.attendre(function (m) { return m.type === 'etat' && m.joueurs[0].present && m.joueurs[1].present; }, 2500);
    var avant = await sante(PORT);
    await A.page.selectOption('#modeSel', 'duo');
    var e = await B.dernierEtat(900);
    var apres = await sante(PORT);
    var j1 = e ? e.joueurs[0] : {};
    r.push({ ok: avant.joueurs === 2 && apres.joueurs === 1 && j1.nom === null && j1.present === false,
      texte: 'L1-a J1 repasse en « a deux » par le selecteur : le serveur comptait ' + avant.joueurs + ' joueur(s), en compte ' + apres.joueurs +
        ' (attendu 1) ; dernier etat recu par J2 : place 1 ' + (j1.nom === null ? 'libre' : 'toujours tenue par « ' + j1.nom + ' »') });
    /* La place liberee se reprend avec le meme code. */
    var C = await joueurBrut(PORT);
    C.envoyer({ type: 'rejoindre', jeu: G.dossier, code: code, nom: 'Chloe' });
    var rep = await C.attendre(function (m) { return m.type === 'salon' || m.type === 'erreur'; }, 2000);
    r.push({ ok: !!rep && rep.type === 'salon',
      texte: 'L1-b un troisieme joueur saisit le code apres le depart de J1 : ' + (rep ? (rep.type === 'salon' ? 'admis, place ' + rep.place : 'refuse (' + rep.code + ' : ' + rep.message + ')') : 'aucune reponse') });
    B.fin(); C.fin(); await A.fermer();

    /* c) depart en pleine manche : forfait */
    A = await enLigneVraie();
    code = await creerVrai(A);
    B = await joueurBrut(PORT);
    B.envoyer({ type: 'rejoindre', jeu: G.dossier, code: code, nom: 'Bruno' });
    await jusqua(async function () { var p = await panneau(A); return !p.visible; }, 3000);
    await A.page.click(caseJeu(0));
    await B.attendre(function (m) { return m.type === 'etat' && m.partie.coups === 1; }, 2500);
    await A.page.selectOption('#modeSel', 'ia');
    e = await B.dernierEtat(900);
    var s = await sonde(A);
    r.push({ ok: !!e && e.score[2] === 1 && e.joueurs[0].nom === null && s.mode === 'ia' && s.salon === null && A.erreurs.length === 0,
      texte: 'L1-c depart par le selecteur en pleine manche : J2 ' + (e && e.score[2] === 1 ? 'recoit le forfait (score ' + e.score[1] + '-' + e.score[2] + ')' : 'ne recoit aucun forfait (score ' + (e ? e.score[1] + '-' + e.score[2] : '?') + ')') +
        ', place 1 ' + (e && e.joueurs[0].nom === null ? 'libre' : 'toujours tenue') + ' ; J1 est en mode ' + s.mode + ', erreurs de script ' + JSON.stringify(A.erreurs) });
    B.fin(); await A.fermer();
    return r;
  };

  /* Ce que la page DIT au joueur, hors zone d'annonce invisible : le panneau
     s'il est ouvert, la carte de verdict si elle est affichee. */
  function messageVisible(p) {
    return p.page.evaluate(function () {
      var t = [], pn = document.getElementById('panneau'), v = document.getElementById('verdict');
      if (!pn.hidden) t.push(document.getElementById('panTitre').textContent + ' — ' + document.getElementById('panTexte').textContent);
      if (v.getAttribute('data-show') === 'true') t.push(document.getElementById('verdictTitle').textContent + ' — ' + document.getElementById('verdictBody').textContent);
      return t.join(' | ');
    });
  }
  var memoire = function (p, cle) { return p.page.evaluate(function (c) { try { return window.localStorage.getItem(c); } catch (e) { return 'INACCESSIBLE'; } }, cle); };

  /* L2 — la partie en ligne est reprise apres un rechargement. */
  CONSTATS.L2 = async function () {
    var r = [];
    /* a) vrai serveur : salon complet, un coup joue, rechargement de J1 */
    var A = await enLigneVraie();
    var code = await creerVrai(A);
    var B = await joueurBrut(PORT);
    B.envoyer({ type: 'rejoindre', jeu: G.dossier, code: code, nom: 'Bruno' });
    await jusqua(async function () { var p = await panneau(A); return !p.visible; }, 3000);
    await A.page.click(caseJeu(0));
    await B.attendre(function (m) { return m.type === 'etat' && m.partie.coups === 1; }, 2500);
    var avant = await sante(PORT);
    await A.page.reload();
    await jusqua(function () { return A.page.evaluate(function () { return typeof window.__r5 === 'function'; }); }, 5000);
    var s = await jusqua(async function () { var x = await sonde(A); return x.dansSalon && x.pions ? x : null; }, 3000) || await sonde(A);
    var pan = await panneau(A);
    var apres = await sante(PORT);
    r.push({ ok: s.mode === 'ligne' && !!s.salon && s.salon.code === code && s.dansSalon && s.pions === 1 && !pan.visible && apres.joueurs === avant.joueurs && apres.salons === avant.salons && A.erreurs.length === 0,
      texte: 'L2-a rechargement en pleine partie a distance (vrai serveur) : la page rouvre en mode « ' + s.mode + ' », salon ' + (s.salon ? s.salon.code : 'aucun') +
        ' (attendu ' + code + '), ' + s.pions + ' pion(s) sur le plateau (attendu 1), panneau ' + (pan.visible ? 'ouvert (« ' + pan.titre + ' »)' : 'ferme') +
        ' ; cote serveur ' + avant.joueurs + ' joueur(s) et ' + avant.salons + ' salon(s) avant, ' + apres.joueurs + ' et ' + apres.salons + ' apres ; erreurs de script ' + JSON.stringify(A.erreurs) });
    B.fin(); await A.fermer();

    /* b) vrai serveur : le salon memorise n'existe plus -> retour au jeu local, dit a l'ecran */
    var st = {};
    st[G.cleSalon] = { code: 'ZZZZ', place: 1, jeton: 'jeton-perime' };
    st[G.cle] = { mode: 'ia', boardKey: G.grilleLocale, level: 'moyen', pace: 'libre', score: { 1: 2, 2: 1, d: 0 }, opener: 1 };
    A = await ouvrir({ stockage: st });
    s = await jusqua(async function () { var x = await sonde(A); return (x.mode === 'ia' && (await memoire(A, G.cleSalon)) === null) ? x : null; }, 4000) || await sonde(A);
    var dit = await messageVisible(A), garde = await memoire(A, G.cleSalon);
    pan = await panneau(A);
    var choix = await A.page.evaluate(function () { return document.getElementById('modeSel').value; });
    r.push({ ok: s.mode === 'ia' && choix === 'ia' && garde === null && /n’existe plus|plus disponible/.test(dit) && !pan.visible && s.score[1] === 2 && s.score[2] === 1 && A.erreurs.length === 0,
      texte: 'L2-b salon memorise disparu (vrai serveur) : mode « ' + s.mode + ' » (attendu le mode local enregistre, ia), place memorisee ' + (garde === null ? 'oubliee' : 'gardee') +
        ', message a l\'ecran : ' + (dit ? '« ' + dit + ' »' : 'AUCUN') + ', score local ' + s.score[1] + '-' + s.score[2] + ' (attendu 2-1) ; erreurs de script ' + JSON.stringify(A.erreurs) });
    await A.fermer();

    /* c) fausse socket : une seule demande « reprendre », avec le code et le jeton memorises */
    st = {}; st[G.cleSalon] = { code: 'ABCD', place: 1, jeton: 'jeton-a' };
    A = await ouvrir({ stockage: st, fausse: true });
    var nb = await F.nb(A);
    await F.ouvrir(A, 0);
    var env = (await F.envois(A, 0)) || [];
    await F.recevoir(A, 0, MSG_SALON);
    await F.recevoir(A, 0, etatFaux({}));
    s = await sonde(A); pan = await panneau(A);
    var rep = types(env, 'reprendre');
    r.push({ ok: nb === 1 && env.length === 1 && rep.length === 1 && rep[0].code === 'ABCD' && rep[0].jeton === 'jeton-a' && s.mode === 'ligne' && s.dansSalon && !pan.visible,
      texte: 'L2-c demarrage avec un salon memorise (fausse socket) : ' + nb + ' connexion(s) ouverte(s) au chargement (attendu 1), messages partis : ' +
        JSON.stringify(env.map(function (m) { return m.type + (m.code ? ' ' + m.code : ''); })) + ' ; apres la reponse du serveur : mode ' + s.mode + ', panneau ' + (pan.visible ? 'ouvert' : 'ferme') });
    await A.fermer();

    /* d) sans salon memorise : rien ne change au demarrage */
    A = await ouvrir({ fausse: true });
    nb = await F.nb(A); s = await sonde(A); pan = await panneau(A);
    r.push({ ok: nb === 0 && s.mode === 'duo' && !pan.visible,
      texte: 'L2-d demarrage sans salon memorise : mode ' + s.mode + ', ' + nb + ' connexion(s) ouverte(s) (attendu 0), panneau ' + (pan.visible ? 'ouvert' : 'ferme') });
    await A.fermer();

    /* e) le serveur ne repond pas au demarrage : on le dit, la place reste gardee */
    st = {}; st[G.cleSalon] = { code: 'ABCD', place: 1, jeton: 'jeton-a' };
    A = await ouvrir({ stockage: st, fausse: true });
    await F.couper(A, 0, 1006);
    pan = await panneau(A); garde = await memoire(A, G.cleSalon);
    r.push({ ok: pan.visible && /ne répond pas/.test(pan.titre) && /place/.test(pan.texte) && !!garde && garde !== 'INACCESSIBLE' && pan.boutons.indexOf('Réessayer') >= 0,
      texte: 'L2-e serveur injoignable au demarrage : panneau ' + (pan.visible ? '« ' + pan.titre + ' », boutons ' + JSON.stringify(pan.boutons) : 'absent') +
        ', place memorisee ' + (garde ? 'gardee' : 'perdue') });
    await A.fermer();
    return r;
  };

  /* Evenements du navigateur, provoques par le banc. « cachee » remplace document.hidden. */
  var evenement = {
    visible: function (p) { return p.page.evaluate(function () { window.__cachee = false; document.dispatchEvent(new Event('visibilitychange')); }); },
    cachee: function (p) { return p.page.evaluate(function () { window.__cachee = true; document.dispatchEvent(new Event('visibilitychange')); }); },
    reseau: function (p) { return p.page.evaluate(function () { window.dispatchEvent(new Event('online')); }); }
  };
  var INIT_CACHEE = [function () {
    /* Depuis le point 3 des arbitrages, chaque delai de reprise est multiplie
       par 0,75 + 0,5 x Math.random() : fige a 0,5, le facteur vaut 1 et les
       echeances de L3 et L4 (1 s, 3 s, 8 s) restent celles d'avant. */
    Math.random = function () { return 0.5; };
    window.__cachee = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return window.__cachee; } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return window.__cachee ? 'hidden' : 'visible'; } });
  }];
  var avancer = function (p, ms) { return p.page.clock.runFor(ms); };
  var pongAuto = function (p) { return p.page.evaluate(function () { window.__ws.pongAuto = true; }); };
  /* Salon a fausse socket, horloge figee, document.hidden pilote par le banc. */
  async function salonHorloge(etatOpts) {
    var p = await dansUnSalonFaux({ horloge: true, init: INIT_CACHEE }, etatOpts);
    return p;
  }

  /* L3 — reconnexion automatique au retour de la page ou du reseau. */
  CONSTATS.L3 = async function () {
    var r = [], p, nb, env, pan, s, suite;

    /* a) connexion perdue, la page redevient visible : reprise au bout d'une seconde */
    p = await salonHorloge({});
    await pongAuto(p);
    await F.couper(p, 0, 1006);
    pan = await panneau(p);
    await evenement.visible(p);
    await avancer(p, 900); var tot = await F.nb(p);
    await avancer(p, 200); nb = await F.nb(p);
    await F.ouvrir(p, 1);
    env = (await F.envois(p, 1)) || [];
    await F.recevoir(p, 1, MSG_SALON);
    await F.recevoir(p, 1, etatFaux({}));
    s = await sonde(p); var pan2 = await panneau(p);
    await avancer(p, 30000); var fin = await F.nb(p);
    var rep = types(env, 'reprendre');
    r.push({ ok: /perdue/i.test(pan.titre) && tot === 1 && nb === 2 && env.length === 1 && rep.length === 1 && rep[0].code === 'ABCD' && rep[0].jeton === 'jeton-a' && s.dansSalon && !pan2.visible && fin === 2,
      texte: 'L3-a connexion perdue puis page de nouveau visible : ' + tot + ' connexion(s) a 0,9 s, ' + nb + ' a 1,1 s (attendu 1 puis 2) ; messages de la reprise : ' +
        JSON.stringify(env.map(function (m) { return m.type; })) + ' ; ensuite panneau ' + (pan2.visible ? 'ouvert (« ' + pan2.titre + ' »)' : 'ferme') + ', ' + fin + ' connexion(s) 30 s plus tard (attendu 2)' });
    await p.fermer();

    /* b) retour du reseau, serveur toujours injoignable : trois essais (1 s, 3 s, 8 s) puis le panneau */
    p = await salonHorloge({});
    await F.couper(p, 0, 1006);
    await evenement.reseau(p);
    suite = [];
    await avancer(p, 900); suite.push(await F.nb(p));
    await avancer(p, 200); suite.push(await F.nb(p));       /* essai 1 */
    await F.couper(p, 1, 1006);
    await avancer(p, 2900); suite.push(await F.nb(p));
    await avancer(p, 200); suite.push(await F.nb(p));       /* essai 2 */
    await F.couper(p, 2, 1006);
    await avancer(p, 7900); suite.push(await F.nb(p));
    await avancer(p, 200); suite.push(await F.nb(p));       /* essai 3 */
    var pendant = await panneau(p);
    await F.couper(p, 3, 1006);
    pan = await panneau(p);
    await avancer(p, 60000); suite.push(await F.nb(p));
    r.push({ ok: suite.join(',') === '1,2,2,3,3,4,4' && pendant.visible && pan.visible && /ne répond pas|perdue/i.test(pan.titre) && pan.boutons.indexOf('Réessayer') + pan.boutons.indexOf('Reprendre') > -2,
      texte: 'L3-b retour du reseau, serveur injoignable : connexions ouvertes a 0,9 s / 1,1 s / +2,9 s / +3,1 s / +7,9 s / +8,1 s / une minute apres = ' + suite.join(',') +
        ' (attendu 1,2,2,3,3,4,4) ; apres le troisieme echec : panneau « ' + pan.titre + ' », boutons ' + JSON.stringify(pan.boutons) });
    await p.fermer();

    /* c) un essai qui ne s'ouvre ni ne se ferme : le delai d'ouverture (10 s) compte comme un echec */
    p = await salonHorloge({});
    await F.couper(p, 0, 1006);
    await evenement.visible(p);
    await avancer(p, 1100); suite = [await F.nb(p)];
    /* l'essai est ne a 1,0 s : son delai tombe a 11,0 s, l'essai suivant a 14,0 s */
    await avancer(p, 12700); suite.push(await F.nb(p));       /* 13,8 s */
    await avancer(p, 400); suite.push(await F.nb(p));         /* 14,2 s */
    r.push({ ok: suite.join(',') === '2,2,3',
      texte: 'L3-c essai reste sans ouverture : connexions a 1,1 s / 13,8 s / 14,2 s = ' + suite.join(',') + ' (attendu 2,2,3)' });
    await p.fermer();

    /* d) rien a reprendre : accueil sans salon, ou connexion bien ouverte */
    p = await ouvrir({ fausse: true, horloge: true, init: INIT_CACHEE });
    await p.page.selectOption('#modeSel', 'ligne');
    await F.ouvrir(p, 0);
    await F.couper(p, 0, 1001);
    await evenement.visible(p); await evenement.reseau(p);
    await avancer(p, 15000); nb = await F.nb(p);
    await p.fermer();
    p = await salonHorloge({});
    await evenement.visible(p); await evenement.reseau(p);
    await avancer(p, 5000); var nb2 = await F.nb(p);
    r.push({ ok: nb === 1 && nb2 === 1,
      texte: 'L3-d rien a reprendre : sur l\'accueil sans salon, ' + nb + ' connexion(s) 15 s apres les evenements (attendu 1) ; salon et connexion ouverte, ' + nb2 + ' connexion(s) 5 s apres (attendu 1)' });
    await p.fermer();

    /* e) page cachee : le retour du reseau attend le retour de la page */
    p = await salonHorloge({});
    await F.couper(p, 0, 1006);
    await evenement.cachee(p);
    await evenement.reseau(p);
    await avancer(p, 15000); suite = [await F.nb(p)];
    await evenement.visible(p);
    await avancer(p, 1100); suite.push(await F.nb(p));
    r.push({ ok: suite.join(',') === '1,2',
      texte: 'L3-e reseau revenu page cachee : ' + suite[0] + ' connexion(s) apres 15 s cachee (attendu 1), ' + suite[1] + ' une seconde apres le retour de la page (attendu 2)' });
    await p.fermer();

    /* f) le joueur renonce pendant la serie : plus aucun essai */
    p = await salonHorloge({});
    await F.couper(p, 0, 1006);
    await evenement.visible(p);
    await avancer(p, 1100);
    await F.couper(p, 1, 1006);
    var bouton = p.page.getByRole('button', { name: 'Revenir au jeu à deux' });
    var clic = await bouton.click({ timeout: 1500 }).then(function () { return true; }, function () { return false; });
    await avancer(p, 30000); nb = await F.nb(p); s = await sonde(p);
    r.push({ ok: clic && nb === 2 && s.mode === 'duo',
      texte: 'L3-f « Revenir au jeu à deux » pendant la serie : bouton ' + (clic ? 'present' : 'ABSENT') + ', mode ' + s.mode + ', ' + nb + ' connexion(s) 30 s plus tard (attendu 2)' });
    await p.fermer();

    /* g) reprise refusee pendant la serie (salon disparu) : on le dit, et on s'arrete la */
    p = await salonHorloge({});
    await F.couper(p, 0, 1006);
    await evenement.visible(p);
    await avancer(p, 1100);
    await F.ouvrir(p, 1);
    await F.recevoir(p, 1, { type: 'erreur', code: 'SALON_EXPIRE', message: 'Ce salon n’existe plus.' });
    pan = await panneau(p);
    await avancer(p, 30000); nb = await F.nb(p);
    r.push({ ok: pan.visible && pan.titre === 'Jouer à distance' && /n’existe plus/.test(pan.texte) && nb === 2,
      texte: 'L3-g reprise automatique refusee (salon disparu) : panneau « ' + pan.titre + ' » — « ' + pan.texte + ' », ' + nb + ' connexion(s) 30 s plus tard (attendu 2)' });
    await p.fermer();
    return r;
  };

  /* L4 — socket morte : ping toutes les 20 s, pong attendu 8 s, coup sans etat 5 s. */
  CONSTATS.L4 = async function () {
    var r = [], p, env, res, pan, s, nb;
    var pings = function (l) { return types(l, 'ping').length; };

    /* a) + b) un ping part au bout de 20 s ; sans pong sous 8 s, la socket est fermee et la reprise part */
    p = await salonHorloge({});
    await avancer(p, 19900); var avant = pings(await F.envois(p, 0));
    await avancer(p, 200); var apres = pings(await F.envois(p, 0));
    r.push({ ok: avant === 0 && apres === 1,
      texte: 'L4-a en salon, page visible : ' + avant + ' ping a 19,9 s, ' + apres + ' a 20,1 s (attendu 0 puis 1)' });
    await avancer(p, 7700); res = await F.resume(p); var tenue = !res[0].fermee;
    await avancer(p, 400); res = await F.resume(p); pan = await panneau(p);
    var coupee = res[0].fermee;
    await avancer(p, 1100); nb = await F.nb(p);
    await F.ouvrir(p, 1); env = (await F.envois(p, 1)) || [];
    r.push({ ok: tenue && coupee && pan.visible && /perdue/i.test(pan.titre) && nb === 2 && types(env, 'reprendre').length === 1,
      texte: 'L4-b aucun pong : socket ' + (tenue ? 'encore ouverte' : 'DEJA fermee') + ' 7,8 s apres le ping, ' + (coupee ? 'fermee par la page' : 'TOUJOURS ouverte') +
        ' a 8,2 s ; panneau ' + (pan.visible ? '« ' + pan.titre + ' »' : 'absent') + ' ; ' + nb + ' connexion(s) une seconde plus tard (attendu 2), demande : ' + JSON.stringify(env.map(function (m) { return m.type; })) });
    await p.fermer();

    /* c) le serveur repond : rien ne se ferme, un ping toutes les 20 s */
    p = await salonHorloge({});
    await pongAuto(p);
    await avancer(p, 65000);
    res = await F.resume(p); s = await sonde(p); pan = await panneau(p);
    r.push({ ok: res.length === 1 && !res[0].fermee && pings(res[0].envois) === 3 && s.dansSalon && !pan.visible,
      texte: 'L4-c pong recu a chaque fois : ' + pings(res[0].envois) + ' ping(s) en 65 s (attendu 3), ' + res.length + ' connexion(s), socket ' + (res[0].fermee ? 'FERMEE' : 'ouverte') + ', panneau ' + (pan.visible ? 'ouvert' : 'ferme') });
    await p.fermer();

    /* d) page cachee : aucun ping ; au retour, un ping tout de suite */
    p = await salonHorloge({});
    await pongAuto(p);
    await evenement.cachee(p);
    await avancer(p, 65000); avant = pings(await F.envois(p, 0));
    await evenement.visible(p); apres = pings(await F.envois(p, 0));
    res = await F.resume(p);
    r.push({ ok: avant === 0 && apres === 1 && !res[0].fermee,
      texte: 'L4-d page cachee 65 s : ' + avant + ' ping (attendu 0) ; au retour de la page : ' + apres + ' ping aussitot (attendu 1), socket ' + (res[0].fermee ? 'FERMEE' : 'ouverte') });
    await p.fermer();

    /* e) un coup reste sans etat : 5 s, puis meme traitement */
    p = await salonHorloge({});
    await p.page.click(caseJeu(0));
    env = (await F.envois(p, 0)) || [];
    await avancer(p, 4800); res = await F.resume(p); tenue = !res[0].fermee;
    await avancer(p, 400); res = await F.resume(p); coupee = res[0].fermee; pan = await panneau(p);
    await avancer(p, 1100); nb = await F.nb(p);
    r.push({ ok: types(env, 'coup').length === 1 && tenue && coupee && pan.visible && nb === 2,
      texte: 'L4-e coup envoye (' + types(env, 'coup').length + ') et reste sans etat : socket ' + (tenue ? 'ouverte' : 'DEJA fermee') + ' a 4,8 s, ' + (coupee ? 'fermee par la page' : 'TOUJOURS ouverte') +
        ' a 5,2 s ; panneau ' + (pan.visible ? '« ' + pan.titre + ' »' : 'absent') + ' ; ' + nb + ' connexion(s) une seconde plus tard (attendu 2)' });
    await p.fermer();

    /* f) le coup recoit sa reponse (etat, ou refus) : rien ne se ferme */
    p = await salonHorloge({});
    await p.page.click(caseJeu(0));
    await avancer(p, 1000);
    var cases = G.etat().cases.slice(); cases[jeu === 'morpion' ? 0 : cases.length - G.etat().largeur] = 1;
    await F.recevoir(p, 0, etatFaux({ partie: { cases: cases, trait: 2, coups: 1 } }));
    await avancer(p, 9000);
    res = await F.resume(p); var okEtat = !res[0].fermee && res.length === 1;
    await p.fermer();
    p = await salonHorloge({});
    await p.page.click(caseJeu(0));
    await avancer(p, 1000);
    await F.recevoir(p, 0, { type: 'erreur', code: 'COUP_REFUSE', message: 'Coup refusé.' });
    await avancer(p, 9000);
    res = await F.resume(p); var okRefus = !res[0].fermee && res.length === 1;
    r.push({ ok: okEtat && okRefus,
      texte: 'L4-f coup suivi de sa reponse : apres un etat, socket ' + (okEtat ? 'ouverte' : 'FERMEE') + ' 10 s plus tard ; apres un refus, socket ' + (okRefus ? 'ouverte' : 'FERMEE') });
    await p.fermer();

    /* g) hors salon (accueil) : pas de ping, le serveur le refuserait */
    p = await ouvrir({ fausse: true, horloge: true, init: INIT_CACHEE });
    await p.page.selectOption('#modeSel', 'ligne');
    await F.ouvrir(p, 0);
    await avancer(p, 65000);
    res = await F.resume(p);
    r.push({ ok: res.length === 1 && res[0].envois.length === 0 && !res[0].fermee,
      texte: 'L4-g sur l\'accueil, connexion ouverte sans salon : ' + res[0].envois.length + ' message(s) en 65 s (attendu 0)' });
    await p.fermer();

    /* h) vrai serveur : il repond « pong », la connexion tient */
    p = await ouvrir({ horloge: true, init: INIT_CACHEE });
    await p.page.selectOption('#modeSel', 'ligne');
    await jusqua(async function () { return (await sonde(p)).socket === 1; }, 3000);
    await creerVrai(p);
    await avancer(p, 20100);
    await pause(400);                         /* le pong voyage en temps reel */
    await avancer(p, 9000);
    s = await sonde(p);
    var vrais = await p.page.evaluate(function () { return { n: window.__ws.vraies, envois: window.__ws.envoisVrais }; });
    r.push({ ok: pings(vrais.envois) === 1 && vrais.n === 1 && s.socket === 1 && s.dansSalon && p.erreurs.length === 0,
      texte: 'L4-h vrai serveur : ' + pings(vrais.envois) + ' ping envoye en 20 s (attendu 1) ; 9 s plus tard : ' + vrais.n + ' connexion(s) ouverte(s) en tout (attendu 1), socket ' +
        (s.socket === 1 ? 'ouverte' : 'fermee') + ', place ' + (s.dansSalon ? 'tenue' : 'perdue') + ' ; erreurs de script ' + JSON.stringify(p.erreurs) });
    await p.fermer();
    return r;
  };

  /* Les noms que la page affiche (etiquettes du score, joueur au trait) et ceux qu'elle garde en memoire. */
  async function nomsVus(p) {
    var a = await p.page.evaluate(function (ids) {
      return { e1: document.getElementById(ids[0]).textContent, e2: document.getElementById(ids[1]).textContent, trait: document.getElementById('turnName').textContent };
    }, [G.score1 + 'Label', G.score2 + 'Label']);
    var s = await sonde(p);
    a.m1 = s.noms[1]; a.m2 = s.noms[2]; a.presents = s.presents;
    a.texte = 'etiquettes « ' + a.e1 + ' » / « ' + a.e2 + ' », au trait « ' + a.trait + ' », en memoire « ' + a.m1 + ' » / « ' + a.m2 + ' », presents ' + a.presents[1] + '/' + a.presents[2];
    a.anciens = /Alice|Bob/.test([a.e1, a.e2, a.trait, a.m1, a.m2].join(' ')) || a.presents[1] || a.presents[2];
    return a;
  }

  /* L8 — les noms de l'ancien salon ne survivent pas a la sortie du salon. */
  CONSTATS.L8 = async function () {
    var r = [], p, v, pan;

    /* a) salon quitte : sur l'accueil du jeu a distance, plus de trace d'Alice ni de Bob */
    p = await dansUnSalonFaux({}, {});
    var avant = await nomsVus(p);
    await p.page.click('#resetBtn');                             /* « Quitter le salon » */
    v = await nomsVus(p); pan = await panneau(p);
    r.push({ ok: /Alice/.test(avant.e1) && /Bob/.test(avant.e2) && pan.titre === 'Jouer à distance' && !v.anciens && v.e1 === G.noms[0] && v.e2 === G.noms[1],
      texte: 'L8-a salon quitte (en salon : « ' + avant.e1 + ' » / « ' + avant.e2 + ' ») ; sur l\'accueil : ' + v.texte + ' (attendu ' + G.noms.join(' / ') + ', absents)' });

    /* b) nouveau salon, place confirmee mais etat pas encore recu : toujours pas d'anciens noms */
    await p.page.getByRole('button', { name: 'Créer un salon' }).click();
    var k = (await F.nb(p)) - 1;
    await F.ouvrir(p, k);
    await F.recevoir(p, k, o.fusion(o.fusion({}, MSG_SALON), { code: 'WXYZ', jeton: 'jeton-b' }));
    v = await nomsVus(p);
    await F.recevoir(p, k, etatFaux({ code: 'WXYZ', joueurs: [{ place: 1, nom: 'Chloe', present: true }, { place: 2, nom: null, present: false }] }));
    var apres = await nomsVus(p);
    r.push({ ok: !v.anciens && apres.e1 === 'Chloe' && apres.e2 === G.noms[1] && apres.presents[1] && !apres.presents[2],
      texte: 'L8-b changement de salon : avant le premier etat du nouveau salon, ' + v.texte + ' ; apres : « ' + apres.e1 + ' » / « ' + apres.e2 + ' » (attendu Chloe / ' + G.noms[1] + ')' });
    await p.fermer();

    /* c) salon disparu a la reprise : meme chose sur l'accueil */
    p = await dansUnSalonFaux({}, {});
    await F.couper(p, 0, 1006);
    await p.page.getByRole('button', { name: 'Reprendre' }).click();
    await F.ouvrir(p, 1);
    await F.recevoir(p, 1, { type: 'erreur', code: 'SALON_EXPIRE', message: 'Ce salon n’existe plus.' });
    v = await nomsVus(p); pan = await panneau(p);
    r.push({ ok: pan.titre === 'Jouer à distance' && !v.anciens,
      texte: 'L8-c salon disparu a la reprise, retour a l\'accueil : ' + v.texte });
    await p.fermer();

    /* d) non-regression : une reprise reussie retrouve les noms du salon */
    p = await dansUnSalonFaux({}, {});
    await F.couper(p, 0, 1006);
    await p.page.getByRole('button', { name: 'Reprendre' }).click();
    await F.ouvrir(p, 1);
    await F.recevoir(p, 1, MSG_SALON);
    await F.recevoir(p, 1, etatFaux({}));
    v = await nomsVus(p);
    r.push({ ok: v.e1 === 'Alice' && v.e2 === 'Bob' && v.presents[1] && v.presents[2] && p.erreurs.length === 0,
      texte: 'L8-d reprise reussie du meme salon : ' + v.texte + ' (attendu Alice / Bob, presents) ; erreurs de script ' + JSON.stringify(p.erreurs) });
    await p.fermer();
    return r;
  };

  /* L7 — le prenom saisi sert meme quand localStorage est indisponible. */
  var INIT_SANS_STOCKAGE = [function () {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { throw new Error('stockage local refuse'); } });
  }];
  CONSTATS.L7 = async function () {
    var r = [], p, env;
    p = await ouvrir({ fausse: true, init: INIT_SANS_STOCKAGE });
    var refuse = await p.page.evaluate(function () { try { window.localStorage.getItem('x'); return false; } catch (e) { return true; } });
    await p.page.selectOption('#modeSel', 'ligne');
    await F.ouvrir(p, 0);
    await p.page.fill('#champNom', 'Zoé');
    await p.page.getByRole('button', { name: 'Créer un salon' }).click();
    env = types(await F.envois(p, 0), 'creer');
    var nom = env.length ? env[0].nom : null;
    r.push({ ok: refuse && env.length === 1 && nom === 'Zoé' && p.erreurs.length === 0,
      texte: 'L7-a localStorage ' + (refuse ? 'leve a chaque acces' : 'ACCESSIBLE (banc en defaut)') + ' ; prenom saisi « Zoé », « creer » parti avec nom = ' + JSON.stringify(nom) + ' ; erreurs de script ' + JSON.stringify(p.erreurs) });

    /* Le panneau d'accueil est reconstruit apres un refus : le prenom doit y revenir, et suivre dans « rejoindre ». */
    await F.recevoir(p, 0, { type: 'erreur', code: 'SERVEUR_PLEIN', message: 'Impossible de créer un salon pour le moment.' });
    var champ = await p.page.inputValue('#champNom');
    await p.page.fill('#champCode', 'ABCD');
    await p.page.getByRole('button', { name: 'Rejoindre' }).click();
    env = types(await F.envois(p, 0), 'rejoindre');
    nom = env.length ? env[0].nom : null;
    r.push({ ok: champ === 'Zoé' && nom === 'Zoé',
      texte: 'L7-b apres un refus (accueil reconstruit) : champ du prenom = ' + JSON.stringify(champ) + ', « rejoindre » parti avec nom = ' + JSON.stringify(nom) + ' (attendu "Zoé" deux fois)' });
    await p.fermer();

    /* Non-regression : avec localStorage, le prenom est toujours enregistre et relu au chargement suivant. */
    p = await ouvrir({ fausse: true });
    await p.page.selectOption('#modeSel', 'ligne');
    await p.page.fill('#champNom', '  Léa  ');
    var garde = await memoire(p, G.dossier + '.nom');
    await p.page.reload();
    await jusqua(function () { return p.page.evaluate(function () { return typeof window.__r5 === 'function'; }); }, 5000);
    await p.page.selectOption('#modeSel', 'ligne');
    champ = await p.page.inputValue('#champNom');
    var k = (await F.nb(p)) - 1;
    await F.ouvrir(p, k);
    await p.page.getByRole('button', { name: 'Créer un salon' }).click();
    env = types(await F.envois(p, k), 'creer');
    r.push({ ok: garde === 'Léa' && champ === 'Léa' && env.length === 1 && env[0].nom === 'Léa',
      texte: 'L7-c avec localStorage : enregistre ' + JSON.stringify(garde) + ', champ apres rechargement ' + JSON.stringify(champ) + ', « creer » avec nom = ' + JSON.stringify(env.length ? env[0].nom : null) + ' (attendu "Léa" partout)' });
    await p.fermer();
    return r;
  };

  /* L6 — le champ du code de salon est regle pour un clavier de telephone. */
  CONSTATS.L6 = async function () {
    var p = await ouvrir({ fausse: true });
    await p.page.selectOption('#modeSel', 'ligne');
    await F.ouvrir(p, 0);
    var a = await p.page.evaluate(function () {
      var c = document.getElementById('champCode'), o = {};
      ['autocapitalize', 'autocorrect', 'spellcheck', 'enterkeyhint', 'autocomplete', 'maxlength'].forEach(function (n) { o[n] = c.getAttribute(n); });
      return o;
    });
    /* La touche « Aller » du clavier vaut Entree : elle doit toujours envoyer la demande. */
    await p.page.fill('#champCode', 'abcd');
    await p.page.press('#champCode', 'Enter');
    var env = types(await F.envois(p, 0), 'rejoindre');
    await p.fermer();
    return [{ ok: a.autocapitalize === 'characters' && a.autocorrect === 'off' && a.spellcheck === 'false' && a.enterkeyhint === 'go' && env.length === 1 && env[0].code === 'ABCD',
      texte: 'L6 champ du code : autocapitalize=' + a.autocapitalize + ', autocorrect=' + a.autocorrect + ', spellcheck=' + a.spellcheck + ', enterkeyhint=' + a.enterkeyhint +
        ' (attendu characters, off, false, go) ; Entree envoie ' + env.length + ' « rejoindre »' + (env.length ? ' avec le code ' + env[0].code : '') }];
  };

  /* L5 — lien d'invitation : /<jeu>/?salon=CODE rejoint le salon ; bouton « Inviter ». */
  var INIT_PARTAGE = function (moyen) {
    return [function (m) {
      window.__partages = []; window.__copies = [];
      var n = window.navigator;
      Object.defineProperty(n, 'share', { configurable: true, value: m === 'partage' ? function (d) { window.__partages.push(d); return Promise.resolve(); } : undefined });
      Object.defineProperty(n, 'clipboard', { configurable: true, value: m === 'presse-papiers' ? { writeText: function (t) { window.__copies.push(t); return Promise.resolve(); } } : undefined });
      if (m === 'rien') document.execCommand = function () { return false; };
    }, moyen];
  };
  var adresse = function (p) { return p.page.evaluate(function () { return { search: location.search, origine: location.origin, chemin: location.pathname }; }); };

  CONSTATS.L5 = async function () {
    var r = [], p, s, pan, env, a, nb;

    /* a) vrai serveur : J2 arrive par le lien et rejoint le salon de J1 ; un rechargement ne rejoint pas deux fois */
    var A = await enLigneVraie();
    var code = await creerVrai(A);
    var avant = await sante(PORT);
    var B = await ouvrir({ requete: '?salon=' + code });
    s = await jusqua(async function () { var x = await sonde(B); return x.dansSalon ? x : null; }, 4000) || await sonde(B);
    await jusqua(async function () { return !(await panneau(A)).visible; }, 2000);
    var panA = await panneau(A), panB = await panneau(B);
    a = await adresse(B);
    var joint = await sante(PORT);
    var placeAvant = s.salon ? s.salon.place : null;
    await B.page.reload();
    await jusqua(function () { return B.page.evaluate(function () { return typeof window.__r5 === 'function'; }); }, 5000);
    var s2 = await jusqua(async function () { var x = await sonde(B); return x.dansSalon ? x : null; }, 4000) || await sonde(B);
    var recharge = await sante(PORT);
    r.push({ ok: s.mode === 'ligne' && !!s.salon && s.salon.code === code && !panA.visible && !panB.visible && a.search === '' && joint.joueurs === avant.joueurs + 1 &&
        recharge.joueurs === joint.joueurs && recharge.salons === joint.salons && !!s2.salon && s2.salon.code === code && s2.salon.place === placeAvant && B.erreurs.length === 0,
      texte: 'L5-a J2 ouvre /' + G.dossier + '/?salon=' + code + ' (vrai serveur) : mode ' + s.mode + ', salon ' + (s.salon ? s.salon.code : 'aucun') + ', panneau de J1 ' + (panA.visible ? 'encore ouvert' : 'ferme') +
        ', adresse apres entree « ' + a.search + ' » (attendu vide) ; joueurs cote serveur ' + avant.joueurs + ' -> ' + joint.joueurs + ' ; apres rechargement de J2 : ' + recharge.joueurs +
        ' joueur(s), salon ' + (s2.salon ? s2.salon.code + ' place ' + s2.salon.place : 'aucun') + ' (place ' + placeAvant + ' avant) ; erreurs de script ' + JSON.stringify(B.erreurs) });
    await A.fermer(); await B.fermer();

    /* b) fausse socket : une seule demande « rejoindre », code mis en capitales, parametre retire */
    p = await ouvrir({ fausse: true, requete: '?x=1&salon=abcd&y=2' });
    nb = await F.nb(p);
    await F.ouvrir(p, 0);
    env = (await F.envois(p, 0)) || [];
    a = await adresse(p); s = await sonde(p);
    r.push({ ok: nb === 1 && env.length === 1 && env[0].type === 'rejoindre' && env[0].code === 'ABCD' && env[0].jeu === G.dossier && a.search === '?x=1&y=2' && s.mode === 'ligne',
      texte: 'L5-b « ?x=1&salon=abcd&y=2 » : ' + nb + ' connexion(s), messages ' + JSON.stringify(env.map(function (m) { return m.type + ' ' + (m.code || ''); })) + ', adresse ensuite « ' + a.search + ' » (attendu « ?x=1&y=2 »), mode ' + s.mode });
    /* le salon est complet : le refus se lit, on reste sur l'accueil du jeu a distance */
    await F.recevoir(p, 0, { type: 'erreur', code: 'SALON_COMPLET', message: 'Ce salon est complet.' });
    pan = await panneau(p);
    r.push({ ok: pan.visible && pan.titre === 'Jouer à distance' && /complet/.test(pan.texte),
      texte: 'L5-c invitation refusee (salon complet) : panneau « ' + pan.titre + ' » — « ' + pan.texte + ' »' });
    await p.fermer();

    /* d) code invalide : ignore, le jeu local s'ouvre, le parametre est retire quand meme */
    p = await ouvrir({ fausse: true, requete: '?salon=%3Cb%3E' });
    nb = await F.nb(p); s = await sonde(p); a = await adresse(p);
    r.push({ ok: nb === 0 && s.mode === 'duo' && a.search === '' && p.erreurs.length === 0,
      texte: 'L5-d « ?salon=<b> » : ' + nb + ' connexion(s) (attendu 0), mode ' + s.mode + ', adresse ensuite « ' + a.search + ' » ; erreurs de script ' + JSON.stringify(p.erreurs) });
    await p.fermer();

    /* e) le lien de SON PROPRE salon (place memorisee, meme code) reprend la place au lieu de rejoindre */
    var st = {}; st[G.cleSalon] = { code: 'ABCD', place: 1, jeton: 'jeton-a' };
    p = await ouvrir({ fausse: true, stockage: st, requete: '?salon=ABCD' });
    await F.ouvrir(p, 0);
    env = (await F.envois(p, 0)) || [];
    var propre = env.map(function (m) { return m.type + ' ' + (m.code || ''); }).join(',');
    await p.fermer();
    /* ... et un autre code que la place memorisee est une vraie invitation. Depuis
       l'arbitrage du point 5, la page demande d'abord confirmation (detail du
       oui et du non : arbitrages.js P5) ; « Rejoindre » envoie alors « rejoindre ». */
    p = await ouvrir({ fausse: true, stockage: st, requete: '?salon=WXYZ' });
    var question = (await panneau(p)).titre;
    await p.page.getByRole('button', { name: 'Rejoindre le salon WXYZ' }).click({ timeout: 1500 }).catch(function () {});
    var k5 = (await F.nb(p)) - 1;
    if (k5 >= 0) await F.ouvrir(p, k5);
    env = (k5 >= 0 ? await F.envois(p, k5) : null) || [];
    var autre = env.map(function (m) { return m.type + ' ' + (m.code || ''); }).join(',');
    r.push({ ok: propre === 'reprendre ABCD' && /partie en cours/.test(question) && autre === 'rejoindre WXYZ',
      texte: 'L5-e place memorisee ABCD : « ?salon=ABCD » envoie « ' + propre + ' » (attendu reprendre ABCD), « ?salon=WXYZ » demande « ' + question + ' » puis envoie « ' + autre + ' » (attendu rejoindre WXYZ)' });
    await p.fermer();

    /* f) bouton « Inviter » du panneau d'attente : navigator.share s'il existe */
    p = await dansUnSalonFaux({ init: INIT_PARTAGE('partage') }, { seul: true });
    pan = await panneau(p); a = await adresse(p);
    var lien = a.origine + a.chemin + '?salon=ABCD';
    var clic = await p.page.getByRole('button', { name: 'Inviter' }).click({ timeout: 1500 }).then(function () { return true; }, function () { return false; });
    var part = await p.page.evaluate(function () { return window.__partages; });
    r.push({ ok: clic && pan.boutons.indexOf('Quitter le salon') >= 0 && part.length === 1 && part[0].url === lien && !!part[0].title && !!part[0].text,
      texte: 'L5-f panneau d\'attente, boutons ' + JSON.stringify(pan.boutons) + ' ; « Inviter » avec navigator.share : ' + (part.length ? 'appele avec url=' + part[0].url + ', title=' + JSON.stringify(part[0].title) + ', text=' + JSON.stringify(part[0].text) : 'PAS appele') + ' (attendu ' + lien + ')' });
    await p.fermer();

    /* g) sans navigator.share : copie dans le presse-papiers et « Lien copié » */
    p = await dansUnSalonFaux({ init: INIT_PARTAGE('presse-papiers') }, { seul: true });
    clic = await p.page.getByRole('button', { name: 'Inviter' }).click({ timeout: 1500 }).then(function () { return true; }, function () { return false; });
    await pause(100);
    var copies = await p.page.evaluate(function () { return window.__copies; });
    var dit = await messageVisible(p);
    r.push({ ok: clic && copies.length === 1 && copies[0] === lien && /Lien copié/.test(dit),
      texte: 'L5-g sans navigator.share : presse-papiers ' + (copies.length ? 'recoit ' + copies[0] : 'NON ecrit') + ' ; a l\'ecran : « ' + dit + ' »' });
    await p.fermer();

    /* h) ni partage ni presse-papiers : le lien est montre, a copier a la main */
    p = await dansUnSalonFaux({ init: INIT_PARTAGE('rien') }, { seul: true });
    clic = await p.page.getByRole('button', { name: 'Inviter' }).click({ timeout: 1500 }).then(function () { return true; }, function () { return false; });
    await pause(100);
    dit = await messageVisible(p);
    r.push({ ok: clic && dit.indexOf(lien) >= 0 && p.erreurs.length === 0,
      texte: 'L5-h ni partage ni presse-papiers : a l\'ecran « ' + dit + ' » (attendu le lien en clair) ; erreurs de script ' + JSON.stringify(p.erreurs) });
    await p.fermer();

    /* i) page ouverte en file: : pas de bouton « Inviter » (le lien ne menerait nulle part) */
    var ctx = await nav.newContext();
    var page = await ctx.newPage();
    await page.addInitScript(fausseWs, true);
    await page.goto('file://' + path.resolve(o.RACINE, G.dossier, 'index.html'));
    await page.selectOption('#modeSel', 'ligne');
    await page.evaluate(function () { window.__ws.ouvrir(0); });
    await page.getByRole('button', { name: 'Créer un salon' }).click();
    await page.evaluate(function (m) { window.__ws.recevoir(0, m[0]); window.__ws.recevoir(0, m[1]); }, [MSG_SALON, etatFaux({ seul: true })]);
    var vus = await page.evaluate(function () {
      var b = []; Array.prototype.forEach.call(document.querySelectorAll('#panneau button'), function (x) { if (!x.hidden) b.push(x.textContent); });
      return { titre: document.getElementById('panTitre').textContent, boutons: b };
    });
    await ctx.close();
    r.push({ ok: /attente/.test(vus.titre) && vus.boutons.indexOf('Inviter') < 0 && vus.boutons.indexOf('Quitter le salon') >= 0,
      texte: 'L5-i page ouverte en file: : panneau « ' + vus.titre + ' », boutons ' + JSON.stringify(vus.boutons) + ' (attendu sans « Inviter »)' });
    return r;
  };

  /* ---------------- Ecrans ---------------- */

  var GRILLES = jeu === 'morpion'
    ? [{ cle: '3', l: 3, h: 3, align: 3 }, { cle: '11', l: 11, h: 11, align: 5 }]
    : [{ cle: '7x6', l: 7, h: 6, align: 4 }, { cle: '6x5', l: 6, h: 5, align: 4 }, { cle: '8x7', l: 8, h: 7, align: 4 }];
  function etatGrille(g, opts) {
    var cases = []; for (var i = 0; i < g.l * g.h; i++) cases.push(0);
    return etatFaux(o.fusion({ partie: { largeur: g.l, hauteur: g.h, align: g.align, cases: cases } }, opts));
  }
  /* Largeur de la page et element le plus a droite (hors interieur des SVG). */
  function largeurs(p) {
    return p.page.evaluate(function () {
      var pire = 0, qui = '';
      Array.prototype.forEach.call(document.querySelectorAll('.shell, .shell *'), function (el) {
        if (el.ownerSVGElement) return;
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        if (r.right > pire + 0.5) { pire = r.right; qui = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : ''); }
      });
      return { page: document.documentElement.scrollWidth, vue: window.innerWidth, droite: Math.round(pire * 10) / 10, qui: qui };
    });
  }
  /* Met la page dans chacune des situations a mesurer, et appelle « mesurer(nom) » a chaque fois. */
  async function situations(vue, mesurer) {
    var p, i, g;
    /* jeu local : chaque grille, a deux sans chrono puis contre la machine avec chrono */
    p = await ouvrir({ vue: vue, telephone: true, fausse: true });
    for (i = 0; i < GRILLES.length; i++) {
      g = GRILLES[i];
      await p.page.selectOption('#modeSel', 'duo');
      await p.page.selectOption('#paceSel', 'libre');
      await p.page.selectOption('#boardSel', g.cle);
      await mesurer(p, 'a deux, grille ' + g.cle);
      await p.page.selectOption('#modeSel', 'ia');
      await p.page.selectOption('#paceSel', 'pro');
      await mesurer(p, 'machine + chrono, grille ' + g.cle);
    }
    await p.fermer();
    /* en ligne : accueil, attente, puis partie sur chaque grille */
    p = await ouvrir({ vue: vue, telephone: true, fausse: true });
    await p.page.selectOption('#modeSel', 'ligne');
    await mesurer(p, 'en ligne, accueil');
    await F.ouvrir(p, 0);
    await p.page.getByRole('button', { name: 'Créer un salon' }).click();
    await F.recevoir(p, 0, MSG_SALON);
    await F.recevoir(p, 0, etatGrille(GRILLES[0], { seul: true }));
    await mesurer(p, 'en ligne, attente');
    for (i = 0; i < GRILLES.length; i++) {
      g = GRILLES[i];
      await F.recevoir(p, 0, etatGrille(g, { joueurs: [{ place: 1, nom: 'Maximilienne-Aurore', present: true }, { place: 2, nom: 'Jean-Christophe-Emm', present: true }], score: { 1: 12, 2: 9, nulles: 3 } }));
      await mesurer(p, 'en ligne, grille ' + g.cle);
    }
    await F.couper(p, 0, 1006);
    await mesurer(p, 'en ligne, connexion perdue');
    await p.fermer();
  }

  /* E1 — pas de debordement horizontal a 320 et 360 px. */
  CONSTATS.E1 = async function () {
    var r = [], vues = [{ width: 320, height: 640 }, { width: 340, height: 700 }, { width: 360, height: 740 }];
    for (var k = 0; k < vues.length; k++) {
      var fautes = [], nb = 0, pire = 0, largeur = vues[k].width;
      await situations(vues[k], async function (p, nom) {
        var m = await largeurs(p);
        nb++;
        if (m.page > pire) pire = m.page;
        /* On compare a la largeur DEMANDEE : en emulation de telephone, une page trop
           large fait grandir window.innerWidth avec elle, et l'egalite
           scrollWidth === innerWidth serait vraie meme en debordant. */
        if (m.page !== largeur || m.vue !== largeur || m.droite > largeur + 0.5) fautes.push(nom + ' : page ' + m.page + ' px, innerWidth ' + m.vue + ' px, bord droit ' + m.droite + ' px (' + m.qui + ')');
      });
      r.push({ ok: fautes.length === 0 && nb >= 8,
        texte: 'E1 largeur ' + vues[k].width + ' px, ' + nb + ' situations (modes, grilles, panneaux) : ' +
          (fautes.length ? fautes.length + ' debordent, page la plus large ' + pire + ' px — ' + fautes.slice(0, 4).join(' | ') : 'aucun debordement (page = ' + pire + ' px partout)') });
    }
    return r;
  };

  /* Geometrie du plateau et de ses voisins, page non defilee. */
  function ecran(p) {
    return p.page.evaluate(function () {
      window.scrollTo(0, 0);
      var boite = function (sel) { var e = document.querySelector(sel); if (!e) return null; var b = e.getBoundingClientRect(); return { g: b.left, d: b.right, h: b.top, b: b.bottom, l: b.width, ht: b.height }; };
      var titre = document.querySelector('h1'), bt = titre.getBoundingClientRect(), style = getComputedStyle(titre);
      /* Affiche = l'element qu'on trouve a l'ecran, au centre de sa boite, est bien lui
         (un titre rogne par son enveloppe garde une boite, mais n'est plus sous le doigt). */
      var auCentre = document.elementFromPoint(bt.left + bt.width / 2, bt.top + bt.height / 2);
      var titreVu = style.display !== 'none' && style.visibility !== 'hidden' && bt.width > 2 && bt.height > 2 && !!auCentre && (auCentre === titre || titre.contains(auCentre));
      return { vue: { l: window.innerWidth, h: window.innerHeight }, page: document.documentElement.scrollWidth,
        plateau: boite('.board-wrap'), reglages: boite('.settings'), score: boite('.score'), tour: boite('.turn'), titreVu: titreVu,
        panneau: !document.getElementById('panneau').hidden };
    });
  }

  /* E2 — telephone en paysage : le plateau tient dans la fenetre, reglages et score a droite. */
  CONSTATS.E2 = async function () {
    var r = [], vues = [{ width: 740, height: 360 }, { width: 667, height: 375 }, { width: 844, height: 390 }, { width: 915, height: 412 }, { width: 568, height: 320 }];
    for (var k = 0; k < vues.length; k++) {
      var fautes = [], nb = 0, petit = 1e9, V = vues[k];
      await situations(V, async function (p, nom) {
        var m = await ecran(p);
        if (m.panneau) return;                  /* le panneau remplace le plateau : rien a mesurer */
        nb++;
        var pl = m.plateau, f = [];
        if (pl.b > V.height + 0.5) f.push('bas du plateau a ' + Math.round(pl.b) + ' px pour ' + V.height);
        if (pl.h < -0.5) f.push('haut du plateau a ' + Math.round(pl.h) + ' px');
        if (pl.ht < V.height * 0.6) f.push('plateau reduit a ' + Math.round(pl.ht) + ' px de haut');
        if (m.page !== V.width || m.vue.l !== V.width) f.push('page large de ' + m.page + ' px');
        if (!(m.reglages.g >= pl.d - 0.5 && m.score.g >= pl.d - 0.5 && m.tour.g >= pl.d - 0.5)) f.push('reglages (' + Math.round(m.reglages.g) + ') ou score (' + Math.round(m.score.g) + ') pas a droite du plateau (' + Math.round(pl.d) + ')');
        if (m.titreVu) f.push('titre affiche');
        if (pl.ht < petit) petit = pl.ht;
        if (f.length) fautes.push(nom + ' : ' + f.join(', '));
      });
      r.push({ ok: fautes.length === 0 && nb >= 2 * GRILLES.length,
        texte: 'E2 paysage ' + V.width + ' × ' + V.height + ', ' + nb + ' situations avec plateau : ' +
          (fautes.length ? fautes.length + ' en defaut — ' + fautes.slice(0, 3).join(' | ') : 'le plateau tient dans la fenetre (hauteur minimale ' + Math.round(petit) + ' px), reglages et score a sa droite, titre masque') });
    }
    /* Non-regression : en portrait et sur grand ecran, la mise en page ne passe pas en paysage serre. */
    var p = await ouvrir({ vue: { width: 360, height: 740 }, telephone: true });
    var m = await ecran(p); await p.fermer();
    var q = await ouvrir({ vue: { width: 1280, height: 800 } });
    var n = await ecran(q); await q.fermer();
    r.push({ ok: m.titreVu && m.reglages.b <= m.plateau.h + 0.5 && n.titreVu && n.score.g >= n.plateau.d - 0.5 && n.reglages.b <= n.plateau.h + 0.5,
      texte: 'E2 hors paysage serre : portrait 360 × 740, titre ' + (m.titreVu ? 'affiche' : 'MASQUE') + ', reglages ' + (m.reglages.b <= m.plateau.h + 0.5 ? 'au-dessus du plateau' : 'DEPLACES') +
        ' ; 1280 × 800, titre ' + (n.titreVu ? 'affiche' : 'MASQUE') + ', reglages ' + (n.reglages.b <= n.plateau.h + 0.5 ? 'au-dessus du plateau' : 'DEPLACES') });
    return r;
  };

  /* Boites des blocs principaux, au centieme de pixel. */
  function boites(p) {
    return p.page.evaluate(function () {
      window.scrollTo(0, 0);
      var out = {};
      ['.shell', 'h1', '.settings', '.board-wrap', '.turn', '.score', '.controls', 'details.rules'].forEach(function (sel) {
        var b = document.querySelector(sel).getBoundingClientRect();
        out[sel] = [b.left, b.top, b.width, b.height].map(function (v) { return Math.round(v * 100) / 100; });
      });
      var cs = getComputedStyle(document.querySelector('.shell'));
      out.marges = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
      out.vue = [window.innerWidth, window.innerHeight];
      return out;
    });
  }
  /* La meme page sans les marges de securite : max(var(--x), env(safe-area-inset-…, 0px)) -> var(--x). */
  var SANS_ENV = /max\((var\(--[a-z-]+\)), env\(safe-area-inset-(?:top|right|bottom|left), 0px\)\)/g;

  /* E6 — encoche : marges de securite, sans rien deplacer quand elles valent 0. */
  CONSTATS.E6 = async function () {
    var r = [], html = o.lire(jeu, false);
    var cotes = ['top', 'right', 'bottom', 'left'].filter(function (c) { return html.indexOf('env(safe-area-inset-' + c) >= 0; });
    var couvre = /<meta name="viewport"[^>]*viewport-fit=cover/.test(html);
    r.push({ ok: couvre && cotes.length === 4,
      texte: 'E6-a la page declare viewport-fit=cover (' + (couvre ? 'oui' : 'non') + ') et lit env(safe-area-inset-*) pour ' + cotes.length + ' cote(s) sur 4 : ' + (cotes.join(', ') || 'aucun') });

    /* b) env() = 0 (cas de ce Chromium) : rien ne bouge par rapport a la page sans les marges de securite */
    var vues = [{ width: 320, height: 640, telephone: true }, { width: 360, height: 740, telephone: true }, { width: 740, height: 360, telephone: true }, { width: 1280, height: 800 }];
    var ecarts = [], retires = (html.match(SANS_ENV) || []).length;
    for (var k = 0; k < vues.length; k++) {
      var opt = { vue: { width: vues[k].width, height: vues[k].height }, telephone: !!vues[k].telephone };
      var p = await ouvrir(opt); var avec = await boites(p); await p.fermer();
      facade.reglage.retouche = function (h) { return h.replace(SANS_ENV, '$1'); };
      try { p = await ouvrir(opt); var sans = await boites(p); await p.fermer(); } finally { facade.reglage.retouche = null; }
      Object.keys(avec).forEach(function (c) { if (JSON.stringify(avec[c]) !== JSON.stringify(sans[c])) ecarts.push(vues[k].width + '×' + vues[k].height + ' ' + c + ' : ' + JSON.stringify(sans[c]) + ' -> ' + JSON.stringify(avec[c])); });
    }
    r.push({ ok: ecarts.length === 0,
      texte: 'E6-b marges de securite nulles : ' + vues.length + ' tailles d\'ecran, 8 blocs et les 4 marges compares a la page sans env() (' + retires + ' expression(s) retiree(s)) : ' +
        (ecarts.length ? ecarts.length + ' ecart(s) — ' + ecarts.slice(0, 3).join(' | ') : 'aucun ecart') });

    /* c) marges emulees par Chromium (ce n'est pas un iPhone) : le contenu s'ecarte de l'encoche */
    var essai = async function (vue, marges, nom) {
      var p = await ouvrir({ vue: vue, telephone: true });
      var cdp = await p.ctx.newCDPSession(p.page), emule = true;
      try { await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: marges }); } catch (e) { emule = false; }
      var b = await boites(p);
      await p.fermer();
      if (!emule) return { ok: true, texte: nom + ' : ce Chromium ne sait pas emuler les marges de securite — non verifie' };
      var f = [];
      ['.settings', '.board-wrap', '.turn', '.score', '.controls', 'details.rules'].forEach(function (c) {
        if (b[c][0] < marges.left - 0.5) f.push(c + ' commence a ' + b[c][0] + ' px, sous la marge gauche de ' + marges.left);
        if (b[c][0] + b[c][2] > b.vue[0] - marges.right + 0.5) f.push(c + ' finit a ' + (b[c][0] + b[c][2]) + ' px, sous la marge droite');
      });
      var premier = vue.width > vue.height ? '.settings' : 'h1';       /* en paysage, le titre n'est pas affiche */
      if (b[premier][1] < marges.top - 0.5 || b['.board-wrap'][1] < marges.top - 0.5) f.push(premier + ' commence a ' + b[premier][1] + ' px, sous la marge haute de ' + marges.top);
      var basPlateau = b['.board-wrap'][1] + b['.board-wrap'][3];
      if (vue.width > vue.height && basPlateau > b.vue[1] - marges.bottom + 0.5) f.push('bas du plateau a ' + Math.round(basPlateau) + ' px, sous la marge basse (' + (b.vue[1] - marges.bottom) + ')');
      if (parseFloat(b.marges[2]) < marges.bottom - 0.5) f.push('marge basse de la page ' + b.marges[2] + ' < ' + marges.bottom);
      return { ok: f.length === 0, texte: nom + ' (marges emulees haut ' + marges.top + ', droite ' + marges.right + ', bas ' + marges.bottom + ', gauche ' + marges.left + ') : marges de la page ' + b.marges.join(' ') +
        (f.length ? ' ; ' + f.slice(0, 3).join(' ; ') : ' ; aucun bloc sous l\'encoche' + (vue.width > vue.height ? ', bas du plateau a ' + Math.round(basPlateau) + ' px pour ' + (b.vue[1] - marges.bottom) + ' utiles' : '')) };
    };
    r.push(await essai({ width: 844, height: 390 }, { top: 0, left: 47, right: 47, bottom: 21 }, 'E6-c paysage 844 × 390'));
    r.push(await essai({ width: 390, height: 844 }, { top: 47, left: 0, right: 0, bottom: 34 }, 'E6-d portrait 390 × 844'));
    return r;
  };

  /* ------------------------------------------------------------------ */

  async function tout() {
    var noms = Object.keys(CONSTATS).filter(function (n) { return !demandes.length || demandes.indexOf(n) >= 0; });
    for (var i = 0; i < noms.length; i++) {
      try {
        var res = await CONSTATS[noms[i]]();
        res.forEach(function (x) { J.dire(x.ok, x.texte); });
      } catch (e) {
        J.dire(false, noms[i] + ' essai interrompu : ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e));
      }
    }
  }

  return chromium.launch()
    .then(function (n) { nav = n; return o.demarrerServeur(PORT); })
    .then(function (s) { serveur = s; return demarrerFacade(PORT); })
    .then(function (f) { facade = f; BASE = f.base; return tout(); })
    .catch(function (e) { J.dire(false, 'banc interrompu : ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); })
    .then(function () { return nav ? nav.close() : null; })
    .then(function () { return facade ? facade.arreter() : null; })
    .then(function () { return serveur ? serveur.arreter() : null; })
    .then(function () {
      var ko = J.echecs();
      console.log(ko ? 'revue5 ' + jeu + ' : ' + ko + ' echec(s)' : 'revue5 ' + jeu + ' : tout passe');
      process.exit(ko ? 1 : 0);
    });
}

module.exports = { executer: executer, fausseWs: fausseWs };
