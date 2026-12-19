/* Banc d'invariants des transitions (E1 ouvreur, E3 chronometre), commun au
 * morpion et au Puissance 4.
 *
 * La page est une copie greffee d'une sonde (voir page-grille.js) qui note
 * l'etat a chaque rafraichissement. L'horloge est celle de Playwright : le
 * temps n'avance que sur ordre, les echeances se visent a la milliseconde.
 *
 * Invariants controles sur le journal de CHAQUE scenario :
 *   I1  l'ouvreur de la manche en cours ne change jamais pendant la manche ;
 *   I2  tant que la manche n'a pas de vainqueur, l'ouvreur suivant est l'ouvreur ;
 *   I3  une manche ne rapporte jamais plus d'un point au total.
 * Avec --avant : memes scenarios sur la version de reference, rendus comme constats.
 *
 * COPIE de jeux-qualite/tests/outils/banc-transitions.js (arbitrages du proprietaire) :
 * la fausse socket y parle le protocole 2 du serveur (protocole: 2 dans salon
 * et etat). Le morpion et le Puissance 4 passent maintenant par cette copie.
 */
'use strict';
var chromium = require('playwright').chromium;
var o = require(require('path').resolve(__dirname, '..', 'outils', 'page-grille.js'));

function executer(jeu) {
  var G = o.JEUX[jeu], AVANT = process.argv.indexOf('--avant') >= 0, J = o.journal();
  var nav, facade, BASE;

  var sonde = function (p) { return p.page.evaluate(function () { return window.__sonde(); }); };
  var avancer = function (p, ms) { return p.page.clock.runFor(ms); };
  var total = function (s) { return s.score[1] + s.score[2] + s.score.d; };
  function jouer(p, coups) {
    var suite = Promise.resolve();
    coups.forEach(function (c) {
      suite = suite.then(function () { return p.page.click('[' + G.attribut + '="' + c + '"]'); }).then(function () { return avancer(p, 700); });
    });
    return suite;
  }
  function ouvrirLocal(avant, reglages) {
    var st = {}; st[G.cle] = o.fusion({ mode: 'duo', boardKey: G.grilleLocale, pace: 'libre', opener: 1 }, reglages || {});
    return o.ouvrir(nav, BASE, jeu, { avant: avant, horloge: true, stockage: st });
  }
  function invariants(p) {
    return p.page.evaluate(function () { return window.__journal; }).then(function (j) {
      var parManche = {}, fautes = [];
      j.forEach(function (e) {
        if (e.mode === 'ligne') return;                    /* en ligne, le serveur arbitre */
        var m = parManche[e.manche] || (parManche[e.manche] = { ouvreur: e.opener, t0: e.score[1] + e.score[2] + e.score.d });
        if (e.opener !== m.ouvreur) fautes.push('I1 manche ' + e.manche + ' : ouvreur ' + m.ouvreur + ' puis ' + e.opener);
        if (!e.winner && e.ouvreurSuivant !== e.opener) fautes.push('I2 manche ' + e.manche + ' : suivant ' + e.ouvreurSuivant + ' sans vainqueur');
        var t = e.score[1] + e.score[2] + e.score.d;
        if (t !== m.t0 && t !== m.t0 + 1) fautes.push('I3 manche ' + e.manche + ' : total ' + m.t0 + ' -> ' + t);
      });
      return { releves: j.length, fautes: fautes };
    });
  }

  /* Chaque scenario rend { ok, texte } ; les invariants sont ajoutes au verdict. */
  var SCENARIOS = [
    ['victoire de l\'ouvreur : le perdant ouvre la suivante', function (av) {
      return ouvrirLocal(av).then(function (p) {
        var fin;
        return jouer(p, G.gainOuvreur).then(function () { return sonde(p); }).then(function (s) { fin = s; return p.page.click('#newBtn'); })
          .then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: fin.winner === 1 && fin.opener === 1 && fin.score[1] === 1 && total(fin) === 1 && s.opener === 2 && s.turn === 2,
              texte: 'vainqueur ' + fin.winner + ', score ' + fin.score[1] + '-' + fin.score[2] + ' ; manche suivante ouverte par ' + s.opener + ' (attendu 2)' };
          });
      });
    }],
    ['victoire du second : l\'ouvreur, battu, ouvre encore', function (av) {
      return ouvrirLocal(av).then(function (p) {
        var fin;
        return jouer(p, G.gainSecond).then(function () { return sonde(p); }).then(function (s) { fin = s; return p.page.click('#newBtn'); })
          .then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: fin.winner === 2 && total(fin) === 1 && s.opener === 1, texte: 'vainqueur ' + fin.winner + ' ; manche suivante ouverte par ' + s.opener + ' (attendu 1)' };
          });
      });
    }],
    ['nulle : l\'ouverture alterne', G.nulle ? function (av) {
      return ouvrirLocal(av).then(function (p) {
        var fin;
        return jouer(p, G.nulle).then(function () { return sonde(p); }).then(function (s) { fin = s; return p.page.click('#newBtn'); })
          .then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: fin.winner === 3 && fin.score.d === 1 && total(fin) === 1 && s.opener === 2, texte: 'nulle comptee ' + fin.score.d + ' ; manche suivante ouverte par ' + s.opener + ' (attendu 2)' };
          });
      });
    } : null],
    ['annulation d\'une victoire : le point est rendu, le trait revient au bon joueur, l\'ouvreur ne bouge pas', function (av) {
      return ouvrirLocal(av).then(function (p) {
        var fin, apres;
        return jouer(p, G.gainSecond).then(function () { return sonde(p); }).then(function (s) { fin = s; return p.page.click('#undoBtn'); })
          .then(function () { return sonde(p); }).then(function (s) { apres = s; return p.page.click('#newBtn'); })
          .then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: fin.winner === 2 && apres.winner === 0 && total(apres) === 0 && apres.turn === 2 && apres.opener === 1 && apres.ouvreurSuivant === 1 && s.opener === 1,
              texte: 'apres annulation : score total ' + total(apres) + ', trait ' + apres.turn + ' (attendu 2), ouvreur ' + apres.opener + ', suivant ' + apres.ouvreurSuivant + ' ; recommencee : ouvreur ' + s.opener };
          });
      });
    }],
    ['defaite au chronometre : un seul point, rien ne le rend ni ne le double', function (av) {
      return ouvrirLocal(av, { pace: 'pro' }).then(function (p) {
        var fin, apres;
        return jouer(p, [G.gainOuvreur[0]]).then(function () { return avancer(p, 3200); }).then(function () { return sonde(p); })
          .then(function (s) { fin = s; return p.page.click('[' + G.attribut + '="' + G.gainOuvreur[1] + '"]'); })
          .then(function () { return p.page.keyboard.press('Control+z'); })
          .then(function () { return avancer(p, 8000); }).then(function () { return sonde(p); })
          .then(function (s) { apres = s; return p.page.click('#newBtn'); }).then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: fin.winner === 1 && fin.finChrono && fin.score[1] === 1 && total(fin) === 1 && total(apres) === 1 && apres.coups === 1 && s.opener === 2,
              texte: 'a 3,2 s : vainqueur ' + fin.winner + ', total ' + total(fin) + ' ; apres clic, Ctrl+Z et 8 s : total ' + total(apres) + ', coups ' + apres.coups + ' ; manche suivante ouverte par ' + s.opener + ' (le perdant, 2)' };
          });
      });
    }],
    ['coup gagnant joue 5 ms avant l\'echeance : il compte, et lui seul', function (av) {
      return ouvrirLocal(av, { pace: 'pro' }).then(function (p) {
        var dernier = G.gainOuvreur[G.gainOuvreur.length - 1], reste;
        return jouer(p, G.gainOuvreur.slice(0, -1)).then(function () { return sonde(p); })
          .then(function (s) { reste = s.reste; return avancer(p, Math.max(0, s.reste - 5)); })
          .then(function () { return p.page.click('[' + G.attribut + '="' + dernier + '"]'); })
          .then(function () { return avancer(p, 4000); }).then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: reste > 2000 && s.winner === 1 && !s.finChrono && s.score[1] === 1 && total(s) === 1,
              texte: 'chrono restant avant l\'attente : ' + reste + ' ms ; 4 s plus tard : vainqueur ' + s.winner + ', au temps=' + s.finChrono + ', total ' + total(s) };
          });
      });
    }],
    ['page cachee pendant l\'animation d\'un coup : le chrono du joueur suivant ne court pas en son absence', function (av) {
      return ouvrirLocal(av, { pace: 'pro' }).then(function (p) {
        var cacher = function (v) { return p.page.evaluate(function (x) {
          Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return x; } });
          document.dispatchEvent(new Event('visibilitychange')); }, v); };
        var cachee, retour;
        return p.page.click('[' + G.attribut + '="' + G.gainOuvreur[0] + '"]')
          .then(function () { return avancer(p, 100); })                /* l'animation est en cours */
          .then(function () { return cacher(true); })
          .then(function () { return avancer(p, 9000); }).then(function () { return sonde(p); })
          .then(function (s) { cachee = s; return cacher(false); })
          .then(function () { return avancer(p, 2000); }).then(function () { return sonde(p); })
          .then(function (s) { retour = s; return avancer(p, 1500); }).then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: cachee.winner === 0 && retour.winner === 0 && retour.ticking && s.winner === 1 && s.finChrono && total(s) === 1,
              texte: 'apres 9 s page cachee : vainqueur ' + cachee.winner + ' (attendu 0) ; 2 s apres le retour : vainqueur ' + retour.winner + ', chrono en marche=' + retour.ticking +
                ' ; 3,5 s apres le retour : vainqueur ' + s.winner + ', total ' + total(s) };
          });
      });
    }],
    ['recommencer (remise a zero) et changement de grille en cours de manche', function (av) {
      return ouvrirLocal(av, { opener: 2, score: { 1: 3, 2: 2, d: 1 } }).then(function (p) {
        var debut, grille;
        return sonde(p).then(function (s) { debut = s; return jouer(p, [G.gainOuvreur[0]]); })
          .then(function () { return p.page.selectOption('#boardSel', G.grilleSalon); }).then(function () { return sonde(p); })
          .then(function (s) { grille = s; return p.page.click('#resetBtn'); }).then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: debut.opener === 2 && grille.opener === 2 && grille.coups === 0 && grille.boardKey === G.grilleSalon && s.opener === 1 && total(s) === 0,
              texte: 'ouvreur charge ' + debut.opener + ' ; apres changement de grille en cours de manche : ouvreur ' + grille.opener + ' (inchange, 2) ; apres remise a zero : ouvreur ' + s.opener + ', score total ' + total(s) };
          });
      });
    }],
    ['rechargement apres une manche gagnee : l\'ouvreur annonce est tenu', function (av) {
      return ouvrirLocal(av).then(function (p) {
        var fin;
        return jouer(p, G.gainOuvreur).then(function () { return sonde(p); })
          .then(function (s) { fin = s; return p.page.reload(); })
          .then(function () { return p.page.waitForFunction(function () { return typeof window.__sonde === 'function'; }); })
          .then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: fin.winner === 1 && fin.ouvreurSuivant === 2 && s.opener === 2 && s.score[1] === 1,
              texte: 'avant rechargement : vainqueur ' + fin.winner + ', manche suivante annoncee pour ' + fin.ouvreurSuivant + ' ; apres : ouvreur ' + s.opener + ', score ' + s.score[1] + '-' + s.score[2] };
          });
      });
    }],
    ['entree en ligne et reconnexion : le trait est celui du serveur, puis les reglages locaux reviennent', function (av) {
      var st = {}; st[G.cle] = { mode: 'duo', boardKey: G.grilleLocale, pace: 'libre', opener: 2, score: { 1: 1, 2: 0, d: 0 } };
      return o.ouvrir(nav, BASE, jeu, { avant: av, stockage: st }).then(function (p) {
        var ws = function (f, a) { return p.page.evaluate(function (x) { return window.__ws[x[0]].apply(null, x[1]); }, [f, a || []]); };
        var etat = function (trait, manche) { return { type: 'etat', protocole: 2, code: 'ABCD', jeu: G.dossier, manche: manche, score: { 1: 0, 2: 0, nulles: 0 }, vous: 1,
          joueurs: [{ place: 1, nom: 'A', present: true }, { place: 2, nom: 'B', present: true }], partie: G.etat({ trait: trait }) }; };
        var salon = { type: 'salon', protocole: 2, code: 'ABCD', place: 1, jeton: 'j', jeu: G.dossier, options: {} };
        var t1, t2, t3;
        return p.page.evaluate(function () { window.__ws.actif = true; })
          .then(function () { return p.page.selectOption('#modeSel', 'ligne'); })
          .then(function () { return ws('ouvrir', [0]); })
          .then(function () { return p.page.getByRole('button', { name: 'Créer un salon' }).click(); })
          .then(function () { return ws('recevoir', [0, salon]); }).then(function () { return ws('recevoir', [0, etat(1, 1)]); }).then(function () { return sonde(p); })
          .then(function (s) { t1 = s.turn; return ws('recevoir', [0, etat(2, 2)]); }).then(function () { return sonde(p); })
          .then(function (s) { t2 = s.turn; return ws('couper', [0, 1006]); })
          .then(function () { return p.page.getByRole('button', { name: 'Reprendre' }).click(); })
          .then(function () { return ws('ouvrir', [1]); }).then(function () { return ws('envois', [1]); })
          .then(function (env) { t3 = (env[0] || {}).type; return ws('recevoir', [1, salon]); }).then(function () { return ws('recevoir', [1, etat(1, 3)]); })
          .then(function () { return sonde(p); })
          .then(function (s) { t3 += ', trait ' + s.turn; return p.page.selectOption('#modeSel', 'duo'); }).then(function () { return sonde(p); }).then(function (s) {
            return { p: p, ok: t1 === 1 && t2 === 2 && t3 === 'reprendre, trait 1' && s.mode === 'duo' && s.opener === 1 && s.boardKey === G.grilleLocale && total(s) === 0,
              texte: 'trait impose par le serveur : ' + t1 + ' puis ' + t2 + ' (attendu 1 puis 2) ; reconnexion : ' + t3 + ' ; retour au local : grille ' + s.boardKey + ', ouvreur ' + s.opener + ', score total ' + total(s) };
          });
      });
    }]
  ];

  function passer(avant) {
    var suite = Promise.resolve();
    SCENARIOS.forEach(function (sc) {
      if (!sc[1]) return;
      suite = suite.then(function () {
        return sc[1](avant).then(function (r) {
          return invariants(r.p).then(function (inv) {
            var ok = r.ok && inv.fautes.length === 0 && r.p.erreurs.length === 0;
            var texte = sc[0] + ' — ' + r.texte + ' ; invariants I1-I3 sur ' + inv.releves + ' releves : ' +
              (inv.fautes.length ? inv.fautes.slice(0, 2).join(' | ') : 'tenus') + (r.p.erreurs.length ? ' ; erreurs de script ' + JSON.stringify(r.p.erreurs) : '');
            if (avant) J.constat(!ok, texte); else J.dire(ok, texte);
            return r.p.fermer();
          });
        }, function (e) {
          var t = sc[0] + ' — scenario interrompu : ' + String(e.message).split('\n')[0];
          if (avant) J.constat(true, t); else J.dire(false, t);
        });
      });
    });
    return suite;
  }

  return chromium.launch()
    .then(function (n) { nav = n; return o.demarrerFacade(1); })      /* aucun serveur de jeu : tout est local ou a fausse socket */
    .then(function (f) { facade = f; BASE = f.base; return AVANT ? passer(true) : null; })
    .then(function () { return passer(false); })
    .catch(function (e) { J.dire(false, 'banc interrompu : ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); })
    .then(function () { return nav ? nav.close() : null; })
    .then(function () { return facade ? facade.arreter() : null; })
    .then(function () {
      var ko = J.echecs();
      console.log(ko ? 'transitions ' + jeu + ' : ' + ko + ' echec(s)' : 'transitions ' + jeu + ' : tout passe');
      process.exit(ko ? 1 : 0);
    });
}

module.exports = { executer: executer };
