/* Banc des arbitrages du proprietaire (Q1, Q6 a part, points 1, 2, 3, 5 et
 * TROP_DE_TENTATIVES), commun au morpion et au Puissance 4.
 *
 *   node jeux-qualite/tests/morpion/arbitrages.js            tous les points
 *   node jeux-qualite/tests/morpion/arbitrages.js Q1 P2      seulement ceux-la
 *   node jeux-qualite/tests/puissance4/arbitrages.js         idem pour le Puissance 4
 *
 * Tout ce qui depend du protocole 2 parle a une FAUSSE socket (window.__ws,
 * meme fausse socket que revue5-banc.js) : c'est le banc qui joue le serveur,
 * ancien (protocole 1) ou nouveau (protocole 2), en repondant comme le decrit
 * commun.md. Aucun vrai serveur n'est lance. La facade (port BANC_PORT, 3921
 * par defaut) sert une copie EN MEMOIRE de la page avec une sonde de lecture
 * (window.__ab) : la version de travail sous /<jeu>/, celle du commit 7749f73
 * (« l'ancien client ») sous /ancien/<jeu>/.
 *
 * Ce que le banc ne prouve pas : le vrai serveur au protocole 2 (un autre lot) ;
 * rien sur un telephone reel, Safari ni Firefox ; l'horloge est simulee.
 */
'use strict';
var path = require('path');
var http = require('http');
var childProcess = require('child_process');
var chromium = require('playwright').chromium;
var o = require(path.resolve(__dirname, '..', 'outils', 'page-grille.js'));
var fausseWs = require(path.resolve(__dirname, 'revue5-banc.js')).fausseWs;

var REF_ANCIEN = '7749f73';
var pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function jusqua(lire, ms, pas) {
  var fin = Date.now() + (ms || 4000), v;
  for (;;) {
    try { v = await lire(); } catch (e) { v = null; }
    if (v || Date.now() > fin) return v;
    await pause(pas || 60);
  }
}

/* Sonde de lecture : elle ne cite que des variables presentes au commit 7749f73. */
var SONDE = [
  '  window.__ab = function () {',
  '    return { mode: mode, salon: salon ? { code: salon.code, place: salon.place, jeton: salon.jeton } : null,',
  '      dansSalon: dansSalon, socket: ws ? ws.readyState : -1, annonce: live.textContent };',
  '  };',
  ''
].join('\n');

function greffer(html) {
  var fin = html.lastIndexOf('})();');
  if (fin < 0) throw new Error('fin du script introuvable');
  return html.slice(0, fin) + SONDE + html.slice(fin);
}

function lireAncien(jeu) {
  return childProcess.execFileSync('git', ['show', REF_ANCIEN + ':' + jeu + '/index.html'],
    { cwd: o.RACINE, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

function demarrerFacade(port) {
  var srv = http.createServer(function (req, res) {
    var u = new URL(req.url, 'http://local');
    var m = /^\/(ancien\/)?(morpion|puissance4)\/$/.exec(u.pathname);
    if (!m) { res.writeHead(404); res.end(); return; }
    var html = greffer(m[1] ? lireAncien(m[2]) : o.lire(m[2], false));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
  });
  return new Promise(function (res, rej) {
    srv.on('error', rej);
    srv.listen(port, '127.0.0.1', function () {
      res({ base: 'http://127.0.0.1:' + port,
        arreter: function () { return new Promise(function (r) { srv.close(function () { r(); }); if (srv.closeAllConnections) srv.closeAllConnections(); }); } });
    });
  });
}

/* document.hidden pilote par le banc (window.__cachee). */
var INIT_CACHEE = function () {
  window.__cachee = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return window.__cachee; } });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return window.__cachee ? 'hidden' : 'visible'; } });
};

function executer(jeu) {
  var G = o.JEUX[jeu];
  var PORT = Number(process.env.BANC_PORT || 3921);
  var J = o.journal();
  var nav, facade, BASE;
  var demandes = process.argv.slice(2).filter(function (a) { return a.indexOf('--') !== 0; }).map(function (a) { return a.toUpperCase(); });

  /* Ouvre le jeu. options :
       ancien    sert la page du commit 7749f73
       ctx       contexte existant (deux onglets du meme navigateur : meme localStorage)
       stockage  {cle: valeur} deposes dans localStorage avant le premier chargement
       horloge   horloge figee de Playwright (n'avance que par runFor)
       requete   suite de l'adresse (« ?salon=ABCD »)
       init      [fonction, argument] supplementaires d'avant chargement
       vue       { width, height } */
  async function ouvrir(options) {
    options = options || {};
    var erreurs = [];
    var ctx = options.ctx || await nav.newContext({ viewport: options.vue || { width: 1100, height: 800 } });
    var page = await ctx.newPage();
    page.on('pageerror', function (e) { erreurs.push(String(e.message).split('\n')[0]); });
    if (!options.ctx) {
      await ctx.addInitScript(fausseWs, true);
      await ctx.addInitScript(INIT_CACHEE);
      await ctx.addInitScript(function (s) {
        try {
          if (window.sessionStorage.getItem('__banc')) return;
          window.sessionStorage.setItem('__banc', '1');
          for (var k in s) window.localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]));
        } catch (e) {}
      }, options.stockage || {});
      if (options.init) await ctx.addInitScript(options.init[0], options.init[1]);
      if (options.horloge) await ctx.clock.install();
    }
    await page.goto(BASE + '/' + (options.ancien ? 'ancien/' : '') + G.dossier + '/' + (options.requete || ''));
    await jusqua(function () { return page.evaluate(function () { return typeof window.__ab === 'function'; }); }, 5000);
    if (options.horloge && !options.ctx) {
      var t = await page.evaluate(function () { return Date.now(); });
      await ctx.clock.pauseAt(t + 1000);
    }
    return { ctx: ctx, page: page, erreurs: erreurs, fermer: function () { return options.ctx ? page.close() : ctx.close(); } };
  }

  var sonde = function (p) { return p.page.evaluate(function () { return window.__ab(); }); };
  function panneau(p) {
    return p.page.evaluate(function () {
      var pn = document.getElementById('panneau'), b = [];
      Array.prototype.forEach.call(pn.querySelectorAll('button'), function (x) { if (!x.hidden) b.push(x.textContent); });
      return { visible: !pn.hidden, titre: document.getElementById('panTitre').textContent,
        texte: document.getElementById('panTexte').hidden ? '' : document.getElementById('panTexte').textContent, boutons: b };
    });
  }
  function messageVisible(p) {
    return p.page.evaluate(function () {
      var t = [], pn = document.getElementById('panneau'), v = document.getElementById('verdict');
      if (!pn.hidden) t.push(document.getElementById('panTitre').textContent + ' — ' + document.getElementById('panTexte').textContent);
      if (v.getAttribute('data-show') === 'true') t.push(document.getElementById('verdictTitle').textContent + ' — ' + document.getElementById('verdictBody').textContent);
      return t.join(' | ');
    });
  }
  var F = {
    nb: function (p) { return p.page.evaluate(function () { return window.__ws.fausses.length; }); },
    ouvrir: function (p, i) { return p.page.evaluate(function (k) { return window.__ws.ouvrir(k); }, i); },
    recevoir: function (p, i, m) { return p.page.evaluate(function (a) { window.__ws.recevoir(a[0], a[1]); }, [i, m]); },
    couper: function (p, i, code) { return p.page.evaluate(function (a) { window.__ws.couper(a[0], a[1]); }, [i, code]); },
    envois: function (p, i) { return p.page.evaluate(function (k) { return window.__ws.envois(k); }, i); },
    resume: function (p) { return p.page.evaluate(function () { return window.__ws.resume(); }); },
    pongAuto: function (p) { return p.page.evaluate(function () { window.__ws.pongAuto = true; }); }
  };
  var types = function (liste, type) { return (liste || []).filter(function (m) { return m.type === type; }); };
  var avancer = function (p, ms) { return p.ctx.clock.runFor(ms); };
  var evenement = {
    visible: function (p) { return p.page.evaluate(function () { window.__cachee = false; document.dispatchEvent(new Event('visibilitychange')); }); },
    reseau: function (p) { return p.page.evaluate(function () { window.dispatchEvent(new Event('online')); }); }
  };
  var memoire = function (p, cle) { return p.page.evaluate(function (c) { try { return window.localStorage.getItem(c); } catch (e) { return 'INACCESSIBLE'; } }, cle); };
  var memoireTexte = function (v) { return v === null ? 'rien' : v; };
  var caseJeu = function (i) { return '[' + G.attribut + '="' + i + '"]'; };
  var cliquer = function (p, nom) {
    return p.page.getByRole('button', { name: nom, exact: true }).click({ timeout: 1500 }).then(function () { return true; }, function () { return false; });
  };

  var CODE6 = 'ABC234';
  function msgSalon(protocole, opts) {
    opts = opts || {};
    var m = { type: 'salon', code: opts.code || CODE6, place: opts.place || 1, jeton: opts.jeton || 'jeton-a', jeu: G.dossier, options: {} };
    if (protocole !== null) m.protocole = protocole;
    return m;
  }
  function msgEtat(protocole, opts) {
    opts = opts || {};
    var m = { type: 'etat', code: opts.code || CODE6, jeu: G.dossier, manche: opts.manche || 1,
      score: { 1: 0, 2: 0, nulles: 0 }, vous: opts.place || 1,
      joueurs: opts.joueurs || [{ place: 1, nom: 'Alice', present: true }, { place: 2, nom: opts.seul ? null : 'Bob', present: !opts.seul }],
      partie: G.etat(opts.partie) };
    if (protocole !== null) m.protocole = protocole;
    return m;
  }

  /* Le faux serveur : repond au dernier message d'entree recu sur la socket k.
       ancien  : protocole 1, n'examine pas le champ « protocole » des pages ;
       nouveau : protocole 2, MISE_A_JOUR a tout message d'entree sans protocole >= 2 ;
       futur   : protocole 3, MISE_A_JOUR a une page au protocole 2 ;
       futur-accepte : protocole 3 mais accepte la page (le cas « protocole superieur »
                 lu dans salon et etat). */
  async function repondre(p, k, serveur, opts) {
    var env = (await F.envois(p, k)) || [];
    var entree = env.filter(function (m) { return m.type === 'creer' || m.type === 'rejoindre' || m.type === 'reprendre'; });
    var m = entree[entree.length - 1];
    if (!m) return null;
    var version = { ancien: 1, nouveau: 2, futur: 3, 'futur-accepte': 3 }[serveur];
    var exige = { ancien: 0, nouveau: 2, futur: 3, 'futur-accepte': 0 }[serveur];
    if (exige && !(typeof m.protocole === 'number' && m.protocole >= exige)) {
      await F.recevoir(p, k, { type: 'erreur', code: 'MISE_A_JOUR', message: 'Le jeu a été mis à jour : rechargez la page pour continuer.' });
      return m;
    }
    var code = m.code || CODE6;
    await F.recevoir(p, k, msgSalon(version, o.fusion({ code: code, place: m.type === 'rejoindre' ? 2 : 1 }, opts)));
    await F.recevoir(p, k, msgEtat(version, o.fusion({ code: code, place: m.type === 'rejoindre' ? 2 : 1, seul: m.type === 'creer' }, opts)));
    return m;
  }

  var CONSTATS = {};

  /* ------------------------------------------------------------------ */
  /* Q1 — codes de 4 a 6 caracteres, protocole 2 dans chaque demande.    */
  /* ------------------------------------------------------------------ */
  CONSTATS.Q1 = async function () {
    var r = [], p, env, pan;
    p = await ouvrir({ vue: { width: 320, height: 640 } });
    await p.page.selectOption('#modeSel', 'ligne');
    await F.ouvrir(p, 0);
    var champ = await p.page.evaluate(function () {
      var c = document.getElementById('champCode');
      return { max: c.getAttribute('maxlength'), deborde: c.scrollWidth > c.clientWidth + 1 };
    });
    /* trois caracteres : refuse, et dit a l'ecran */
    await p.page.fill('#champCode', 'abc');
    await cliquer(p, 'Rejoindre');
    env = types(await F.envois(p, 0), 'rejoindre');
    pan = await panneau(p);
    var trois = env.length === 0 && /4 à 6/.test(pan.texte);
    r.push({ ok: champ.max === '6' && trois,
      texte: 'Q1-a champ du code : maxlength=' + champ.max + ' (attendu 6) ; « abc » : ' + env.length + ' « rejoindre » parti (attendu 0), a l\'ecran « ' + pan.texte + ' » (attendu un message « 4 à 6 caractères »)' });
    /* six caracteres : accepte, en capitales, avec protocole 2 */
    await p.page.fill('#champCode', 'abc234');
    var deborde = await p.page.evaluate(function () { var c = document.getElementById('champCode'); return c.scrollWidth > c.clientWidth + 1; });
    await cliquer(p, 'Rejoindre');
    env = types(await F.envois(p, 0), 'rejoindre');
    r.push({ ok: env.length === 1 && env[0].code === 'ABC234' && env[0].protocole === 2 && !deborde,
      texte: 'Q1-b « abc234 » : ' + env.length + ' « rejoindre » (attendu 1), code ' + (env[0] ? env[0].code : '-') + ', protocole ' + (env[0] ? env[0].protocole : '-') +
        ' (attendu ABC234, 2) ; six caracteres ' + (deborde ? 'DEBORDENT' : 'tiennent') + ' dans le champ a 320 px' });
    /* quatre caracteres : toujours accepte (salons repris de la sauvegarde) */
    await F.recevoir(p, 0, { type: 'erreur', code: 'SALON_INCONNU', message: 'Aucun salon ne porte ce code.' });
    await p.page.fill('#champCode', 'wxyz');
    await cliquer(p, 'Rejoindre');
    env = types(await F.envois(p, 0), 'rejoindre');
    r.push({ ok: env.length === 2 && env[1].code === 'WXYZ' && env[1].protocole === 2,
      texte: 'Q1-c « wxyz » : ' + (env.length - 1) + ' nouveau « rejoindre », code ' + (env[1] ? env[1].code : '-') + ', protocole ' + (env[1] ? env[1].protocole : '-') + ' (attendu WXYZ, 2)' });
    /* creer : protocole 2 ; le code a six caracteres s'affiche en entier a 320 px
       (la demande precedente recoit d'abord sa reponse : une seule a la fois) */
    await F.recevoir(p, 0, { type: 'erreur', code: 'SALON_INCONNU', message: 'Aucun salon ne porte ce code.' });
    await cliquer(p, 'Créer un salon');
    env = types(await F.envois(p, 0), 'creer');
    await F.recevoir(p, 0, msgSalon(2));
    await F.recevoir(p, 0, msgEtat(2, { seul: true }));
    var aff = await p.page.evaluate(function () {
      var c = document.querySelector('#panneau .code-salon');
      if (!c) return null;
      var b = c.getBoundingClientRect();
      return { texte: c.textContent, deborde: c.scrollWidth > c.clientWidth + 1 || b.right > window.innerWidth || b.left < 0 };
    });
    r.push({ ok: env.length === 1 && env[0].protocole === 2 && !!aff && aff.texte === CODE6 && !aff.deborde,
      texte: 'Q1-d « creer » avec protocole ' + (env[0] ? env[0].protocole : '-') + ' (attendu 2) ; code affiche ' + (aff ? '« ' + aff.texte + ' », ' + (aff.deborde ? 'DEBORDE' : 'tient') + ' a 320 px' : 'ABSENT') });
    await p.fermer();

    /* reprendre (place memorisee, code a six caracteres) et invitation : protocole 2 */
    var st = {}; st[G.cleSalon] = { code: CODE6, place: 1, jeton: 'jeton-a' };
    p = await ouvrir({ stockage: st });
    await F.ouvrir(p, 0);
    env = types(await F.envois(p, 0), 'reprendre');
    var rep = env[0] || {};
    await p.fermer();
    p = await ouvrir({ requete: '?salon=xyz789' });
    await F.ouvrir(p, 0);
    env = types(await F.envois(p, 0), 'rejoindre');
    var inv = env[0] || {};
    await p.fermer();
    r.push({ ok: rep.code === CODE6 && rep.protocole === 2 && inv.code === 'XYZ789' && inv.protocole === 2,
      texte: 'Q1-e reprise au chargement : « reprendre » ' + rep.code + ' protocole ' + rep.protocole + ' ; invitation « ?salon=xyz789 » : « rejoindre » ' + inv.code + ' protocole ' + inv.protocole + ' (attendu 2 partout)' });
    return r;
  };

  /* ------------------------------------------------------------------ */
  /* Point 1 — pages en cache : matrice client x serveur.               */
  /* ------------------------------------------------------------------ */
  /* Service worker simule : getRegistration() rend un enregistrement dont
     update() est compte dans sessionStorage (survit au rechargement). */
  var INIT_SW = [function () {
    try {
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
        register: function () { return Promise.resolve({}); },
        getRegistration: function () {
          return Promise.resolve({ update: function () {
            try { sessionStorage.setItem('__maj', String(Number(sessionStorage.getItem('__maj') || 0) + 1)); } catch (e) {}
            return Promise.resolve();
          } });
        }
      } });
    } catch (e) {}
  }, null];

  async function scenario(client, serveur, cas) {
    var opts = { ancien: client === 'ancien', init: INIT_SW };
    if (cas === 'reprise') { opts.stockage = {}; opts.stockage[G.cleSalon] = { code: CODE6, place: 1, jeton: 'jeton-a' }; }
    if (cas === 'invitation') opts.requete = '?salon=' + CODE6;
    var p = await ouvrir(opts);
    if (cas === 'creer') {
      await p.page.selectOption('#modeSel', 'ligne');
      await F.ouvrir(p, 0);
      await cliquer(p, 'Créer un salon');
    } else {
      await F.ouvrir(p, 0);
    }
    var demande = await repondre(p, 0, serveur);
    await pause(80);
    var s = await sonde(p), pan = await panneau(p), dit = await messageVisible(p);
    var enSalon = s.dansSalon && (!pan.visible || /attente/i.test(pan.titre));
    return { p: p, s: s, pan: pan, dit: dit, demande: demande, enSalon: enSalon,
      resume: client + ' client × ' + serveur + ' serveur, ' + cas + ' : ' + (demande ? '« ' + demande.type + ' » protocole ' + demande.protocole : 'AUCUNE demande') + ' -> ' +
        (enSalon ? 'en salon' : (dit ? 'a l\'ecran « ' + dit + ' », boutons ' + JSON.stringify(pan.boutons) : 'RIEN a l\'ecran (echec muet)')) };
  }
  var noteServeur = function (p) {
    return p.page.evaluate(function () { var e = document.getElementById('noteServeur'); return e && !e.hidden ? e.textContent.trim() : ''; });
  };
  var maj = function (p) { return p.page.evaluate(function () { try { return Number(sessionStorage.getItem('__maj') || 0); } catch (e) { return -1; } }); };
  async function recharge(p, bouton) {
    await p.page.evaluate(function () { window.__marque = 1; });
    var clic = await cliquer(p, bouton);
    var fait = await jusqua(function () { return p.page.evaluate(function () { return typeof window.__ab === 'function' && !window.__marque; }); }, 5000);
    return clic && !!fait;
  }

  CONSTATS.P1 = async function () {
    var r = [], x, cas = ['creer', 'reprise', 'invitation'];
    for (var i = 0; i < cas.length; i++) {
      /* nouveau x nouveau : on joue */
      x = await scenario('nouveau', 'nouveau', cas[i]);
      r.push({ ok: x.enSalon && x.demande && x.demande.protocole === 2, texte: 'P1 ' + x.resume });
      await x.p.fermer();

      /* nouveau x ancien. Decision D3 du proprietaire (meme regle dans les trois
         jeux) : le protocole 1 est compatible, on JOUE, avec une note ; rien
         n'est rendu ni oublie ; les modes locaux restent la. (Avant D3 : refus
         « pas encore a jour », place neuve rendue.) Jeu complet au vrai
         serveur 7749f73 : banc distance.js D3. */
      x = await scenario('nouveau', 'ancien', cas[i]);
      var quitte = types(await F.envois(x.p, 0), 'quitter').length;
      var garde = await memoire(x.p, G.cleSalon);
      var note = await noteServeur(x.p);
      var ok = x.enSalon && /pas encore à jour/.test(note);
      await x.p.page.selectOption('#modeSel', 'duo');
      var apres = await sonde(x.p), panApres = await panneau(x.p), noteApres = await noteServeur(x.p);
      r.push({ ok: ok && apres.mode === 'duo' && !panApres.visible && noteApres === '' && quitte === 0 && garde !== null,
        texte: 'P1 ' + x.resume + ' ; note « ' + note + ' » (attendu « pas encore à jour ») ; « quitter » envoye ' + quitte + ' fois (attendu 0), place memorisee : ' + memoireTexte(garde) +
          ' ; retour au jeu a deux -> mode ' + apres.mode + ', panneau ' + (panApres.visible ? 'OUVERT' : 'ferme') + ', note ' + (noteApres ? 'ENCORE visible' : 'masquee') });
      await x.p.fermer();

      /* nouveau x futur (MISE_A_JOUR) : nouvelle version, mise a jour demandee, « Recharger » recharge */
      x = await scenario('nouveau', 'futur', cas[i]);
      var n = await maj(x.p);
      ok = !x.enSalon && /nouvelle version est disponible/i.test(x.dit) && x.pan.boutons.indexOf('Recharger') >= 0 && n >= 1;
      /* D3 : incompatible, le jeu a distance est suspendu : ni la page revenue
         ni le reseau revenu ne relancent une connexion d'eux-memes. */
      var nb0 = await F.nb(x.p);
      await evenement.visible(x.p); await evenement.reseau(x.p);
      await pause(1600);
      var nb1 = await F.nb(x.p), panS = await panneau(x.p);
      var suspendu = nb1 === nb0 && /nouvelle version est disponible/i.test(panS.titre);
      var re = ok && await recharge(x.p, 'Recharger');
      r.push({ ok: ok && suspendu && re, texte: 'P1 ' + x.resume + ' ; registration.update() appele ' + n + ' fois ; page visible + reseau revenu : ' + (nb1 - nb0) +
        ' socket(s) de plus (attendu 0), panneau « ' + panS.titre + ' » ; « Recharger » ' + (re ? 'recharge la page' : 'SANS EFFET ou absent') });
      await x.p.fermer();

      /* ancien x nouveau : on ne peut pas changer l'ancien client, on dit ce qu'il fait */
      x = await scenario('ancien', 'nouveau', cas[i]);
      r.push({ constat: true, texte: x.resume + ' ; place memorisee ensuite : ' + memoireTexte(await memoire(x.p, G.cleSalon)) });
      r.push({ ok: !!x.dit && /mis à jour/.test(x.dit), texte: 'P1 ancien client face au nouveau serveur, ' + cas[i] + ' : le message du serveur est-il lisible ? ' + (x.dit ? 'oui' : 'NON') });
      await x.p.fermer();

      /* ancien x ancien : on joue, comme avant */
      x = await scenario('ancien', 'ancien', cas[i]);
      r.push({ ok: x.enSalon, texte: 'P1 ' + x.resume });
      await x.p.fermer();
    }
    /* protocole superieur annonce dans salon/etat (serveur plus recent qui accepte
       encore la page). D3 : en l'acceptant, le serveur l'a jugee compatible ;
       on joue, une note propose de recharger, la mise a jour est demandee au
       service worker. (Avant D3 : panneau bloquant « Recharger ».) */
    x = await scenario('nouveau', 'futur-accepte', 'creer');
    var n2 = await maj(x.p), note2 = await noteServeur(x.p);
    var ok2 = x.enSalon && /nouvelle version du jeu est disponible/i.test(note2) && n2 >= 1;
    r.push({ ok: ok2, texte: 'P1 ' + x.resume + ' ; note « ' + note2 + ' » ; registration.update() appele ' + n2 + ' fois' });
    await x.p.fermer();
    return r;
  };

  /* ------------------------------------------------------------------ */
  /* Point 2 — deux onglets, meme place memorisee.                      */
  /* ------------------------------------------------------------------ */
  /* Faux serveur du protocole 2 pour plusieurs pages : il ouvre les sockets
     qui se connectent, repond « pong », et a chaque reprise valide ferme la
     connexion qui tenait la place avec le code 4001. */
  function fauxServeur(pages) {
    var vus = {}, titulaire = null;
    return async function () {
      for (var i = 0; i < pages.length; i++) {
        var p = pages[i];
        var res = await F.resume(p);
        for (var k = 0; k < res.length; k++) {
          if (res[k].etat === 0 && !res[k].fermee) await F.ouvrir(p, k);
          var cle = i + ':' + k, deja = vus[cle] || 0;
          var env = res[k].envois;
          for (var n = deja; n < env.length; n++) {
            var m = env[n];
            if (m.type === 'ping') await F.recevoir(p, k, { type: 'pong' });
            if (m.type === 'reprendre') {
              if (titulaire && !(titulaire.i === i && titulaire.k === k)) await F.couper(pages[titulaire.i], titulaire.k, 4001);
              titulaire = { i: i, k: k };
              await F.recevoir(p, k, msgSalon(2));
              await F.recevoir(p, k, msgEtat(2));
            }
          }
          vus[cle] = env.length;
        }
      }
    };
  }

  CONSTATS.P2 = async function () {
    var r = [], st = {};
    st[G.cleSalon] = { code: CODE6, place: 1, jeton: 'jeton-a' };
    var A = await ouvrir({ stockage: st, horloge: true });
    var B = await ouvrir({ ctx: A.ctx });
    var servir = fauxServeur([A, B]);
    /* 30 s simulees, par pas de 100 ms ; toutes les 2 s, les deux onglets
       redeviennent « visibles » et le reseau « revient » (changements d'onglet). */
    for (var t = 0; t < 300; t++) {
      await servir();
      if (t % 20 === 10) { await evenement.visible(A); await evenement.reseau(A); await evenement.visible(B); await evenement.reseau(B); }
      await avancer(A, 100);
    }
    await servir();
    var nA = await F.nb(A), nB = await F.nb(B);
    var panA = await panneau(A), sB = await sonde(B), panB = await panneau(B);
    r.push({ ok: nA === 1 && nB === 1 && panA.visible && /autre onglet/.test(panA.titre) && panA.boutons.indexOf('Reprendre ici') >= 0 && sB.dansSalon && !panB.visible,
      texte: 'P2-a deux onglets, meme place, 30 s simulees avec changements d\'onglet : ' + nA + ' ouverture(s) de socket dans A, ' + nB + ' dans B (attendu 1 et 1, aucune boucle) ; A affiche ' +
        (panA.visible ? '« ' + panA.titre + ' », boutons ' + JSON.stringify(panA.boutons) : 'RIEN') + ' ; B ' + (sB.dansSalon ? 'tient la place' : 'n\'a PAS la place') });
    /* « Reprendre ici » dans A : A reprend, B est remplace a son tour, et ne revient pas seul */
    var clic = await cliquer(A, 'Reprendre ici');
    for (t = 0; t < 100; t++) {
      await servir();
      if (t % 20 === 10) { await evenement.visible(A); await evenement.reseau(A); await evenement.visible(B); await evenement.reseau(B); }
      await avancer(A, 100);
    }
    await servir();
    nA = await F.nb(A); nB = await F.nb(B);
    var sA = await sonde(A); panB = await panneau(B);
    r.push({ ok: clic && nA === 2 && nB === 1 && sA.dansSalon && panB.visible && /autre onglet/.test(panB.titre),
      texte: 'P2-b « Reprendre ici » dans A ' + (clic ? '' : '(bouton ABSENT) ') + ': 10 s plus tard ' + nA + ' ouverture(s) dans A, ' + nB + ' dans B (attendu 2 et 1) ; A ' + (sA.dansSalon ? 'tient la place' : 'n\'a PAS la place') +
        ', B affiche ' + (panB.visible ? '« ' + panB.titre + ' »' : 'RIEN') });
    await A.fermer();

    /* c) une seule page recoit 4001 : pas de serie de reprises, meme au retour de la page ou du reseau */
    var p = await ouvrir({ stockage: st, horloge: true });
    await F.ouvrir(p, 0);
    await F.recevoir(p, 0, msgSalon(2)); await F.recevoir(p, 0, msgEtat(2));
    await F.couper(p, 0, 4001);
    await evenement.visible(p); await evenement.reseau(p);
    await avancer(p, 30000);
    var nb = await F.nb(p), pan = await panneau(p), garde = await memoire(p, G.cleSalon);
    r.push({ ok: nb === 1 && pan.visible && /autre onglet/.test(pan.titre) && pan.boutons.indexOf('Reprendre ici') >= 0 && garde !== null,
      texte: 'P2-c fermeture 4001 puis page visible et reseau revenu : ' + nb + ' socket(s) en 30 s (attendu 1) ; panneau ' + (pan.visible ? '« ' + pan.titre + ' » — « ' + pan.texte + ' », boutons ' + JSON.stringify(pan.boutons) : 'ABSENT') +
        ' ; place memorisee ' + (garde ? 'gardee' : 'perdue') });
    await p.fermer();
    return r;
  };

  /* ------------------------------------------------------------------ */
  /* Point 3 — reconnexion : delais au hasard, coups numerotes.         */
  /* ------------------------------------------------------------------ */
  /* Math.random fige par le banc (window.__alea), sinon celui du navigateur. */
  var INIT_ALEA = [function () {
    var vrai = Math.random;
    window.__alea = null;
    Math.random = function () { return window.__alea === null ? vrai() : window.__alea; };
  }, null];
  /* Un etat a 4 coups, trait a la place 1, et la case (ou colonne) libre a jouer. */
  function etatQuatreCoups(coups) {
    var e = G.etat(), cases = e.cases.slice();
    if (jeu === 'morpion') { cases[0] = 1; cases[1] = 2; cases[2] = 1; cases[3] = 2; if (coups > 4) cases[60] = 1; }
    else { var bas = (e.hauteur - 1) * e.largeur; cases[bas] = 1; cases[bas + 1] = 2; cases[bas + 2] = 1; cases[bas + 3] = 2; if (coups > 4) cases[bas + 5] = 1; }
    return { cases: cases, trait: coups > 4 ? 2 : 1, coups: coups };
  }
  var CASE_LIBRE = jeu === 'morpion' ? 60 : 5;

  CONSTATS.P3 = async function () {
    var r = [], p, suite, k;
    var essais = [{ alea: 0, delais: [750, 2250, 6000] }, { alea: 0.999, delais: [1249, 3746, 9992] }];
    for (k = 0; k < essais.length; k++) {
      var e = essais[k];
      p = await ouvrir({ horloge: true, init: INIT_ALEA, stockage: (function () { var st = {}; st[G.cleSalon] = { code: CODE6, place: 1, jeton: 'jeton-a' }; return st; })() });
      await F.ouvrir(p, 0);
      await F.recevoir(p, 0, msgSalon(2)); await F.recevoir(p, 0, msgEtat(2));
      await p.page.evaluate(function (a) { window.__alea = a; }, e.alea);
      await F.couper(p, 0, 1006);
      await evenement.visible(p);
      suite = [];
      for (var n = 0; n < 3; n++) {
        await avancer(p, e.delais[n] - 60); suite.push(await F.nb(p));
        await avancer(p, 120); suite.push(await F.nb(p));
        if (n < 2) await F.couper(p, n + 1, 1006);
      }
      r.push({ ok: suite.join(',') === '1,2,2,3,3,4',
        texte: 'P3-a hasard fige a ' + e.alea + ' (facteur ' + (0.75 + e.alea * 0.5).toFixed(3) + ') : sockets 60 ms avant / apres ' + e.delais.join(' ms, ') + ' ms = ' + suite.join(',') + ' (attendu 1,2,2,3,3,4)' });
      await p.fermer();
    }

    /* b) chaque coup porte numero = coups connus */
    p = await ouvrir({ horloge: true });
    await p.page.selectOption('#modeSel', 'ligne');
    await F.ouvrir(p, 0);
    await cliquer(p, 'Créer un salon');
    await F.recevoir(p, 0, msgSalon(2));
    await F.recevoir(p, 0, msgEtat(2, { partie: etatQuatreCoups(4) }));
    await p.page.click(caseJeu(CASE_LIBRE));
    var coups = types(await F.envois(p, 0), 'coup');
    r.push({ ok: coups.length === 1 && coups[0].numero === 4 && coups[0].coup === CASE_LIBRE,
      texte: 'P3-b coup joue sur un etat a 4 coups : ' + JSON.stringify(coups) + ' (attendu un coup avec numero 4)' });

    /* c) le coup reste sans reponse, la socket meurt, la reprise trouve le coup applique :
          rien n'est renvoye ; un refus PERIME (coup arrive en double) ne s'affiche pas */
    await avancer(p, 5200);                                     /* 5 s sans etat : socket tenue pour morte */
    await avancer(p, 1300);                                     /* premier essai de reprise */
    var nb = await F.nb(p);
    await F.ouvrir(p, nb - 1);
    await F.recevoir(p, nb - 1, msgSalon(2));
    await F.recevoir(p, nb - 1, msgEtat(2, { partie: etatQuatreCoups(5) }));
    var renvoi = types(await F.envois(p, nb - 1), 'coup').length;
    await p.page.evaluate(function () { document.getElementById('live').textContent = ''; });
    await F.recevoir(p, nb - 1, { type: 'erreur', code: 'PERIME', message: 'Ce coup a déjà été joué.' });
    var dit = await messageVisible(p), s = await sonde(p);
    await avancer(p, 10000);
    var nb2 = await F.nb(p);
    r.push({ ok: nb === 2 && renvoi === 0 && dit === '' && s.annonce === '' && s.dansSalon && nb2 === 2,
      texte: 'P3-c coup sans reponse puis reprise (etat a 5 coups) : ' + nb + ' socket(s) (attendu 2), ' + renvoi + ' coup renvoye (attendu 0) ; refus PERIME ensuite : a l\'ecran « ' + dit + ' », annonce « ' + s.annonce +
        ' » (attendu rien), place ' + (s.dansSalon ? 'tenue' : 'PERDUE') + ', ' + nb2 + ' socket(s) 10 s plus tard' });
    await p.fermer();
    return r;
  };

  /* ------------------------------------------------------------------ */
  /* Point 5 — lien d'invitation.                                       */
  /* ------------------------------------------------------------------ */
  var resumeEnvois = function (l) { return (l || []).map(function (m) { return m.type + (m.code ? ' ' + m.code : ''); }).join(', '); };

  CONSTATS.P5 = async function () {
    var r = [], p, s, pan, env, a, st;
    var adresse = function (q) { return q.page.evaluate(function () { return location.search; }); };

    /* a) le parametre est retire une fois entre ; un rechargement reprend, ne rejoint pas */
    p = await ouvrir({ requete: '?salon=xyz789' });
    await F.ouvrir(p, 0);
    var premier = resumeEnvois(await F.envois(p, 0));
    await repondre(p, 0, 'nouveau');
    a = await adresse(p);
    await p.page.reload();
    await jusqua(function () { return p.page.evaluate(function () { return typeof window.__ab === 'function'; }); }, 5000);
    await F.ouvrir(p, 0);
    var second = resumeEnvois(await F.envois(p, 0));
    r.push({ ok: premier === 'rejoindre XYZ789' && a === '' && second === 'reprendre XYZ789',
      texte: 'P5-a « ?salon=xyz789 » : envoye « ' + premier + ' », adresse ensuite « ' + a + ' » (attendu vide) ; apres rechargement : « ' + second + ' » (attendu reprendre XYZ789)' });
    await p.fermer();

    /* b) partie en cours dans un autre salon : on demande avant de la quitter */
    st = {}; st[G.cleSalon] = { code: CODE6, place: 1, jeton: 'jeton-a' };
    p = await ouvrir({ stockage: st, requete: '?salon=WXY789' });
    await pause(100);
    var nb = await F.nb(p);
    if (nb) await F.ouvrir(p, 0);
    env = nb ? await F.envois(p, 0) : [];
    pan = await panneau(p);
    var demande = pan.visible && /partie en cours/i.test(pan.titre + ' ' + pan.texte) && types(env, 'rejoindre').length === 0 && types(env, 'reprendre').length === 0;
    r.push({ ok: demande && pan.boutons.length === 2,
      texte: 'P5-b place tenue dans ' + CODE6 + ', lien vers WXY789 : avant toute reponse, ' + nb + ' socket(s), envoye « ' + resumeEnvois(env) + ' » ; panneau ' +
        (pan.visible ? '« ' + pan.titre + ' » — « ' + pan.texte + ' », boutons ' + JSON.stringify(pan.boutons) : 'ABSENT') + ' (attendu une question, rien d\'envoye)' });
    /* b1) on confirme : on rejoint, et l'ancienne place n'est rendue
          (reprendre puis quitter) qu'une fois entre dans le nouveau salon
          (12.1 : avant, elle l'etait d'abord, et un lien refuse faisait perdre
          la partie ; cas refuses : banc distance.js P121). */
    var oui = pan.boutons.filter(function (b) { return /WXY789|Rejoindre/.test(b); })[0];
    var clic = oui ? await cliquer(p, oui) : false;
    await pause(100);
    var res = await F.resume(p), rendue = false, rejoint = false, renduAvant = false, k;
    for (k = 0; k < res.length; k++) {
      if (res[k].etat === 0) { await F.ouvrir(p, k); }
    }
    res = await F.resume(p);
    for (k = 0; k < res.length; k++) {
      if (resumeEnvois(res[k].envois) === 'reprendre ' + CODE6 + ', quitter') renduAvant = true;
    }
    for (k = 0; k < res.length; k++) {
      if (resumeEnvois(res[k].envois) === 'rejoindre WXY789') { rejoint = true; await repondre(p, k, 'nouveau'); }
    }
    await pause(100);
    res = await F.resume(p);
    for (k = 0; k < res.length; k++) if (res[k].etat === 0) await F.ouvrir(p, k);
    res = await F.resume(p);
    for (k = 0; k < res.length; k++) {
      var t = resumeEnvois(res[k].envois);
      if (t === 'reprendre ' + CODE6 + ', quitter' && res[k].envois[0].jeton === 'jeton-a' && res[k].envois[0].protocole === 2) rendue = true;
    }
    var garde = await memoire(p, G.cleSalon);
    s = await sonde(p);
    r.push({ ok: clic && rendue && !renduAvant && rejoint && s.dansSalon && !!garde && garde.indexOf('WXY789') >= 0,
      texte: 'P5-b1 « ' + oui + ' » : envois par socket ' + JSON.stringify(res.map(function (x) { return resumeEnvois(x.envois); })) + ' ; ancienne place ' + (rendue ? (renduAvant ? 'rendue AVANT l\'entree dans le nouveau salon' : 'rendue apres l\'entree dans le nouveau salon') : 'NON rendue') +
        ', nouveau salon ' + (s.dansSalon && s.salon ? s.salon.code : 'NON rejoint') + ', place memorisee ' + memoireTexte(garde) });
    await p.fermer();
    /* b2) on refuse : l'ancienne partie reprend, rien n'est rejoint */
    p = await ouvrir({ stockage: st, requete: '?salon=WXY789' });
    await pause(100);
    pan = await panneau(p);
    var non = pan.boutons.filter(function (b) { return /Reprendre/.test(b); })[0];
    clic = non ? await cliquer(p, non) : false;
    await pause(100);
    res = await F.resume(p);
    for (k = 0; k < res.length; k++) if (res[k].etat === 0) await F.ouvrir(p, k);
    res = await F.resume(p);
    var tous = res.map(function (x) { return resumeEnvois(x.envois); });
    if (res.length) await repondre(p, res.length - 1, 'nouveau');
    s = await sonde(p); garde = await memoire(p, G.cleSalon);
    r.push({ ok: clic && tous.join(' | ') === 'reprendre ' + CODE6 && s.dansSalon && s.salon && s.salon.code === CODE6 && garde.indexOf(CODE6) >= 0,
      texte: 'P5-b2 « ' + non + ' » : envois ' + JSON.stringify(tous) + ' (attendu une seule reprise de ' + CODE6 + ') ; salon ' + (s.salon ? s.salon.code : 'aucun') + ', place memorisee ' + memoireTexte(garde) });
    await p.fermer();

    /* c) lien vers un salon expire, complet, ou d'un autre jeu : un message clair, qui parle du lien */
    var refus = [
      { code: 'SALON_INCONNU', message: 'Aucun salon ne porte ce code.' },
      { code: 'SALON_EXPIRE', message: 'Ce salon n’existe plus.' },
      { code: 'SALON_COMPLET', message: 'Ce salon est complet.' },
      { code: 'JEU_INCOMPATIBLE', message: 'Ce code est celui d’une partie de Bataille navale.' }
    ];
    for (k = 0; k < refus.length; k++) {
      p = await ouvrir({ requete: '?salon=QRS456' });
      await F.ouvrir(p, 0);
      await F.recevoir(p, 0, o.fusion({ type: 'erreur' }, refus[k]));
      pan = await panneau(p);
      r.push({ ok: pan.visible && /lien/.test(pan.texte) && pan.texte !== refus[k].message && pan.boutons.indexOf('Créer un salon') >= 0,
        texte: 'P5-c lien refuse (' + refus[k].code + ', serveur : « ' + refus[k].message + ' ») : a l\'ecran « ' + pan.titre + ' » — « ' + pan.texte + ' », boutons ' + JSON.stringify(pan.boutons) });
      await p.fermer();
    }
    return r;
  };

  /* ------------------------------------------------------------------ */
  /* TROP_DE_TENTATIVES avec « attente » (identifiant Q7 dans ce banc).  */
  /* ------------------------------------------------------------------ */
  CONSTATS.Q7 = async function () {
    var r = [], p, pan, n0, n1, nb;
    var TROP = { type: 'erreur', code: 'TROP_DE_TENTATIVES', message: 'Trop de codes essayés depuis ce réseau. Réessayez dans un instant.' };
    var cas = [
      { nom: 'code saisi, attente 4 200 ms', attente: 4200, attendu: /Trop d.essais, réessayez dans 5 s\./ },
      { nom: 'lien d\'invitation, attente 30 000 ms', attente: 30000, invitation: true, attendu: /Trop d.essais, réessayez dans 30 s\./ },
      { nom: 'code saisi, sans attente', attente: null, attendu: /Trop d.essais, réessayez dans un instant\./ }
    ];
    for (var k = 0; k < cas.length; k++) {
      var c = cas[k];
      p = await ouvrir({ horloge: true, requete: c.invitation ? '?salon=QRS456' : '' });
      if (!c.invitation) {
        await p.page.selectOption('#modeSel', 'ligne');
        await F.ouvrir(p, 0);
        await p.page.fill('#champCode', 'qrs456');
        await cliquer(p, 'Rejoindre');
      } else {
        await F.ouvrir(p, 0);
      }
      n0 = types(await F.envois(p, 0), 'rejoindre').length;
      var m = o.fusion({}, TROP);
      if (c.attente !== null) m.attente = c.attente;
      await F.recevoir(p, 0, m);
      pan = await panneau(p);
      await avancer(p, 60000);
      n1 = types(await F.envois(p, 0), 'rejoindre').length; nb = await F.nb(p);
      r.push({ ok: n0 === 1 && pan.visible && c.attendu.test(pan.texte) && n1 === 1 && nb === 1,
        texte: 'Q7 ' + c.nom + ' : a l\'ecran « ' + pan.texte + ' » ; « rejoindre » envoyes : ' + n0 + ' avant, ' + n1 + ' une minute apres (attendu 1, aucun nouvel essai), ' + nb + ' socket(s)' });
      await p.fermer();
    }
    return r;
  };

  /* ------------------------------------------------------------------ */

  async function tout() {
    var noms = Object.keys(CONSTATS).filter(function (n) { return !demandes.length || demandes.indexOf(n) >= 0; });
    for (var i = 0; i < noms.length; i++) {
      try {
        var res = await CONSTATS[noms[i]]();
        res.forEach(function (x) {
          if (x.constat) J.note('ANCIEN CLIENT : ' + x.texte);
          else J.dire(x.ok, x.texte);
        });
      } catch (e) {
        J.dire(false, noms[i] + ' essai interrompu : ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e));
      }
    }
  }

  return chromium.launch()
    .then(function (n) { nav = n; return demarrerFacade(PORT); })
    .then(function (f) { facade = f; BASE = f.base; return tout(); })
    .catch(function (e) { J.dire(false, 'banc interrompu : ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); })
    .then(function () { return nav ? nav.close() : null; })
    .then(function () { return facade ? facade.arreter() : null; })
    .then(function () {
      var ko = J.echecs();
      console.log(ko ? 'arbitrages ' + jeu + ' : ' + ko + ' echec(s)' : 'arbitrages ' + jeu + ' : tout passe');
      process.exit(ko ? 1 : 0);
    });
}

module.exports = { executer: executer };
