/* Banc « partie a distance » commun au morpion et au Puissance 4 (lots b et E2).
 *
 * COPIE de jeux-qualite/tests/outils/banc-ligne.js, faite pour la revue 5
 * (outils/ etait reserve a d'autres). Une seule difference : l'essai b-4.
 * Depuis le constat L2, une place memorisee fait entrer la page en mode
 * « en ligne » DES LE CHARGEMENT ; l'ancien b-4, qui deposait une place puis
 * choisissait le mode a la main, n'a plus d'objet. Il ouvre maintenant la page
 * avec la fausse socket active des le depart (ouvrirFausse), et verifie la
 * meme chose : un seul « reprendre », refus lisible, place gardee.
 * Les deux ligne.js (morpion, Puissance 4) appellent cette copie.
 *
 * Deux familles d'essais :
 *   - FAUSSE socket, pilotee par le banc (ouverture, messages, coupure sur
 *     ordre) : cycle de vie de la connexion, clics repetes, refus du serveur,
 *     retour au jeu local. Deterministe, sans serveur.
 *   - VRAI serveur (instance lancee par le banc, port 3871 par defaut ou
 *     BANC_PORT) : partie complete, numero de manche, arret controle (1012),
 *     plafonds (TROP_DE_SALONS, 20 refus -> 1008, TROP_DE_TENTATIVES, SERVEUR_PLEIN).
 *
 * Avec --avant, les essais a fausse socket sont joues sur la version de
 * reference et rendus comme constats (« reproduit » / « non reproduit »).
 */
'use strict';
var chromium = require('playwright').chromium;
var o = require(require('path').resolve(__dirname, '..', 'outils', 'page-grille.js'));
var fausseWs = require('./revue5-banc.js').fausseWs;

function executer(jeu) {
  var G = o.JEUX[jeu];
  var PORT = Number(process.env.BANC_PORT || 3871);
  var BASE = null;              /* adresse de la facade du banc */
  var AVANT = process.argv.indexOf('--avant') >= 0;
  var J = o.journal();
  var nav, serveur, facade;

  var pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var MSG_SALON = { type: 'salon', protocole: 2, code: 'ABCD', place: 1, jeton: 'jeton-a', jeu: G.dossier, options: {} };
  function etat(opts) {
    opts = opts || {};
    return { type: 'etat', protocole: 2, code: 'ABCD', jeu: G.dossier, manche: opts.manche || 1,
      score: opts.score || { 1: 0, 2: 0, nulles: 0 }, vous: 1,
      joueurs: [{ place: 1, nom: 'Alice', present: true }, { place: 2, nom: 'Bob', present: !opts.seul }],
      partie: G.etat(opts.partie) };
  }
  function panneau(page) {
    return page.evaluate(function () {
      var p = document.getElementById('panneau');
      return { visible: !p.hidden, titre: document.getElementById('panTitre').textContent,
        texte: document.getElementById('panTexte').hidden ? '' : document.getElementById('panTexte').textContent,
        b1: document.getElementById('panBtn').hidden ? '' : document.getElementById('panBtn').textContent,
        b2: document.getElementById('panBtn2').hidden ? '' : document.getElementById('panBtn2').textContent };
    });
  }
  var ws = {
    nb: function (page) { return page.evaluate(function () { return window.__ws.fausses.length; }); },
    ouvrir: function (page, i) { return page.evaluate(function (k) { return window.__ws.ouvrir(k); }, i); },
    dernier: function (page) { return page.evaluate(function () { return window.__ws.fausses.length - 1; }); },
    recevoir: function (page, i, m) { return page.evaluate(function (a) { window.__ws.recevoir(a[0], a[1]); }, [i, m]); },
    couper: function (page, i, code) { return page.evaluate(function (a) { window.__ws.couper(a[0], a[1]); }, [i, code]); },
    envois: function (page, i) { return page.evaluate(function (k) { return window.__ws.envois(k); }, i); },
    etatSocket: function (page, i) { return page.evaluate(function (k) { var s = window.__ws.fausses[k]; return { etat: s.readyState, fermee: s.fermeeParPage }; }, i); }
  };
  var sonde = function (page) { return page.evaluate(function () { return window.__sonde(); }); };
  var compter = function (liste, type) { return (liste || []).filter(function (m) { return m.type === type; }).length; };

  /* Page a fausse socket, entree en mode « en ligne ». */
  function enLigneFausse(options) {
    return o.ouvrir(nav, BASE, jeu, options).then(function (p) {
      return p.page.evaluate(function () { window.__ws.actif = true; })
        .then(function () { return p.page.selectOption('#modeSel', 'ligne'); })
        .then(function () { return p; });
    });
  }
  /* Page dont la fausse socket est active DES LE CHARGEMENT (outils/page-grille.js
     ne l'active qu'apres) : necessaire quand la page se connecte d'elle-meme
     au demarrage. Le second script d'avant-chargement remplace window.__ws
     pose par le premier. */
  function ouvrirFausse(options) {
    var ctxFaux = { newContext: function () {
      return nav.newContext().then(function (ctx) {
        var neuve = ctx.newPage.bind(ctx);
        ctx.newPage = function () {
          return neuve().then(function (page) {
            var ajouter = page.addInitScript.bind(page), premier = true;
            page.addInitScript = function (f, a) {
              if (!premier) return ajouter(f, a);
              premier = false;
              return ajouter(f, a).then(function () { return ajouter(fausseWs, true); });
            };
            return page;
          });
        };
        return ctx;
      });
    } };
    return o.ouvrir(ctxFaux, BASE, jeu, options);
  }
  /* Jusqu'au salon (socket 0 ouverte, place confirmee, etat recu). */
  function dansUnSalon(options, etatOpts) {
    return enLigneFausse(options).then(function (p) {
      return ws.ouvrir(p.page, 0)
        .then(function () { return p.page.getByRole('button', { name: 'Créer un salon' }).click(); })
        .then(function () { return ws.recevoir(p.page, 0, MSG_SALON); })
        .then(function () { return ws.recevoir(p.page, 0, etat(etatOpts)); })
        .then(function () { return p; });
    });
  }
  /* Salon quitte : l'accueil du jeu a distance est affiche, sans connexion ouverte. */
  function accueilApresDepart(options) {
    return dansUnSalon(options, { seul: true }).then(function (p) {
      return p.page.getByRole('button', { name: 'Quitter le salon' }).first().click().then(function () { return p; });
    });
  }

  /* Chaque essai rend { ok, texte } ; « ok » = le comportement voulu. */
  var ESSAIS_FAUX = [
    ['E2-a clics repetes sur « Creer » pendant l\'ouverture : une seule demande part', function (opt) {
      return accueilApresDepart(opt).then(function (p) {
        var b = p.page.getByRole('button', { name: 'Créer un salon' });
        return b.click().then(function () { return b.click(); }).then(function () { return b.click(); })
          .then(function () { return ws.dernier(p.page); })
          .then(function (k) { return ws.ouvrir(p.page, k).then(function () { return Promise.all([ws.envois(p.page, k), ws.nb(p.page)]); }); })
          .then(function (r) {
            var n = compter(r[0], 'creer');
            return p.fermer().then(function () { return { ok: n === 1, texte: n + ' message(s) « creer » envoye(s) a l\'ouverture, ' + r[1] + ' socket(s) en tout' }; });
          });
      });
    }],
    ['E2-b « Creer » puis retour au jeu local avant l\'ouverture : rien ne part, la partie locale n\'est pas touchee', function (opt) {
      return accueilApresDepart(opt).then(function (p) {
        var k;
        return p.page.getByRole('button', { name: 'Créer un salon' }).click()
          .then(function () { return p.page.getByRole('button', { name: 'Revenir au jeu à deux' }).click(); })
          .then(function () { return ws.dernier(p.page); })
          .then(function (d) { k = d; return ws.ouvrir(p.page, k); })
          .then(function () { return ws.recevoir(p.page, k, MSG_SALON); })
          .then(function () { return ws.recevoir(p.page, k, etat({ seul: true, score: { 1: 7, 2: 7, nulles: 7 } })); })
          .then(function () { return Promise.all([ws.envois(p.page, k), sonde(p.page), panneau(p.page), ws.etatSocket(p.page, k),
            p.page.evaluate(function (c) { return window.localStorage.getItem(c); }, G.cleSalon)]); })
          .then(function (r) {
            var n = compter(r[0], 'creer');
            var ok = n === 0 && r[1].mode === 'duo' && !r[2].visible && r[1].salon === null && r[4] === null && r[1].score[1] === 0 && r[3].fermee;
            return p.fermer().then(function () { return { ok: ok, texte: n + ' « creer » parti(s) apres le retour au local ; mode=' + r[1].mode +
              ', panneau ' + (r[2].visible ? 'affiche (« ' + r[2].titre + ' »)' : 'ferme') + ', salon en memoire=' + r[1].salon +
              ', salon enregistre=' + r[4] + ', score local=' + r[1].score[1] + '-' + r[1].score[2] + ', socket fermee par la page=' + r[3].fermee }; });
          });
      });
    }],
    ['E2-c depart voulu puis VRAIE coupure de la connexion suivante : la coupure est annoncee', function (opt) {
      return dansUnSalon(opt, {}).then(function (p) {
        var k;
        return p.page.click('#resetBtn')                                  /* « Quitter le salon » */
          .then(function () { return p.page.getByRole('button', { name: 'Créer un salon' }).click(); })
          .then(function () { return ws.dernier(p.page); })
          .then(function (d) { k = d; return ws.ouvrir(p.page, k); })
          .then(function () { return ws.recevoir(p.page, k, MSG_SALON); })
          .then(function () { return ws.recevoir(p.page, k, etat({})); })
          .then(function () { return ws.couper(p.page, k, 1006); })
          .then(function () { return panneau(p.page); })
          .then(function (pan) {
            return p.fermer().then(function () { return { ok: pan.visible && /perdue/i.test(pan.titre) && pan.b1 === 'Reprendre',
              texte: pan.visible ? 'panneau « ' + pan.titre + ' », bouton « ' + pan.b1 + ' »' : 'AUCUN panneau : le joueur reste devant un plateau mort' }; });
          });
      });
    }],
    ['E2-d la socket ne s\'ouvre jamais : au bout de 10 s on y renonce et on le dit', function (opt) {
      return enLigneFausse(o.fusion({ horloge: true }, opt)).then(function (p) {
        return p.page.clock.runFor(11000)
          .then(function () { return Promise.all([panneau(p.page), ws.etatSocket(p.page, 0)]); })
          .then(function (r) {
            return ws.ouvrir(p.page, 0).then(function (tardive) { return ws.envois(p.page, 0).then(function (env) {
              var ok = r[0].visible && /disponible|ne répond pas/.test(r[0].titre) && r[1].fermee && !tardive && env.length === 0;
              return p.fermer().then(function () { return { ok: ok, texte: 'apres 11 s : panneau ' + (r[0].visible ? '« ' + r[0].titre + ' »' : 'absent') +
                ', socket fermee par la page=' + r[1].fermee + ', ouverture tardive acceptee=' + tardive + ', messages partis=' + env.length }; });
            }); });
          });
      });
    }],
    ['E2-e demande pour un ancien salon non rejouee sur la connexion suivante', function (opt) {
      return accueilApresDepart(opt).then(function (p) {
        var k;
        return p.page.fill('#champCode', 'AAAA')
          .then(function () { return p.page.getByRole('button', { name: 'Rejoindre' }).click(); })
          .then(function () { return ws.dernier(p.page); })
          .then(function (d) { k = d; return ws.couper(p.page, k, 1006); })      /* jamais ouverte */
          .then(function () { return p.page.getByRole('button', { name: 'Revenir au jeu à deux' }).click(); })
          .then(function () { return p.page.selectOption('#modeSel', 'ligne'); })
          .then(function () { return ws.dernier(p.page); })
          .then(function (d2) { return ws.ouvrir(p.page, d2).then(function () { return ws.envois(p.page, d2); }).then(function (env) {
            var rejoue = env.filter(function (m) { return m.type === 'rejoindre'; }).length;
            return p.fermer().then(function () { return { ok: rejoue === 0 && d2 > k, texte: rejoue + ' « rejoindre AAAA » rejoue(s) sur la connexion suivante (socket ' + d2 + ' apres ' + k + ')' }; });
          }); });
      });
    }],
    ['E1/E2-f retour au jeu local par le panneau : grille, score et ouvreur locaux reviennent, commandes deverrouillees', function (opt) {
      var st = {}; st[G.cle] = { mode: 'duo', boardKey: G.grilleLocale, pace: 'libre', score: { 1: 2, 2: 1, d: 0 }, opener: 2 };
      return dansUnSalon(o.fusion({ stockage: st }, opt), { score: { 1: 5, 2: 4, nulles: 3 } }).then(function (p) {
        var enSalon;
        return sonde(p.page).then(function (s) { enSalon = s; return p.page.click('#resetBtn'); })
          .then(function () { return p.page.getByRole('button', { name: 'Revenir au jeu à deux' }).click(); })
          .then(function () { return Promise.all([sonde(p.page), p.page.evaluate(function (c) {
            return { grilleVerrouillee: document.getElementById('boardSel').disabled, annulerCache: document.getElementById('undoBtn').hidden,
              garde: JSON.parse(window.localStorage.getItem(c) || 'null') }; }, G.cle)]); })
          .then(function (r) {
            var s = r[0], ui = r[1];
            var ok = enSalon.boardKey === G.grilleSalon && s.mode === 'duo' && s.boardKey === G.grilleLocale && s.score[1] === 2 && s.score[2] === 1 &&
              s.score.d === 0 && s.opener === 2 && !ui.grilleVerrouillee && !ui.annulerCache && ui.garde && ui.garde.score[1] === 2 && ui.garde.boardKey === G.grilleLocale;
            return p.fermer().then(function () { return { ok: ok, texte: 'en salon grille=' + enSalon.boardKey + ' ; apres retour : grille=' + s.boardKey +
              ' (locale ' + G.grilleLocale + '), score=' + s.score[1] + '-' + s.score[2] + '-' + s.score.d + ' (local 2-1-0), ouvreur=' + s.opener +
              ' (local 2), grille verrouillee=' + ui.grilleVerrouillee + ', annuler cache=' + ui.annulerCache +
              ', sauvegarde=' + (ui.garde ? ui.garde.boardKey + ' ' + ui.garde.score[1] + '-' + ui.garde.score[2] : 'aucune') }; });
          });
      });
    }],
    ['E1/E2-g retour au jeu local par le selecteur : la grille locale revient, le score repart de zero', function (opt) {
      var st = {}; st[G.cle] = { mode: 'duo', boardKey: G.grilleLocale, pace: 'libre', score: { 1: 2, 2: 1, d: 0 }, opener: 2 };
      return dansUnSalon(o.fusion({ stockage: st }, opt), { score: { 1: 5, 2: 4, nulles: 3 } }).then(function (p) {
        return p.page.selectOption('#modeSel', 'duo').then(function () { return Promise.all([sonde(p.page), ws.etatSocket(p.page, 0)]); }).then(function (r) {
          var s = r[0];
          var ok = s.mode === 'duo' && s.boardKey === G.grilleLocale && s.score[1] === 0 && s.score[2] === 0 && s.opener === 1 && r[1].fermee;
          return p.fermer().then(function () { return { ok: ok, texte: 'grille=' + s.boardKey + ' (locale ' + G.grilleLocale + '), score=' + s.score[1] + '-' + s.score[2] +
            ', ouvreur=' + s.opener + ', socket fermee=' + r[1].fermee }; });
        });
      });
    }],
    ['b-1 connexion fermee par le serveur alors qu\'on est sur l\'accueil (1001) : pas de fausse alarme, la demande suivante rouvre', function (opt) {
      return enLigneFausse(opt).then(function (p) {
        var pan;
        return ws.ouvrir(p.page, 0).then(function () { return ws.couper(p.page, 0, 1001); })
          .then(function () { return panneau(p.page); })
          .then(function (x) { pan = x; return p.page.getByRole('button', { name: 'Créer un salon' }).click({ timeout: 1500 }).catch(function () {}); })
          .then(function () { return ws.dernier(p.page); })
          .then(function (k) { return ws.ouvrir(p.page, k).then(function () { return ws.envois(p.page, k); }).then(function (env) {
            var ok = pan.visible && pan.titre === 'Jouer à distance' && k === 1 && compter(env, 'creer') === 1;
            return p.fermer().then(function () { return { ok: ok, texte: 'apres la fermeture : panneau « ' + pan.titre + ' »' + (pan.texte ? ' (« ' + pan.texte.slice(0, 60) + '… »)' : '') +
              ' ; « Creer » ensuite : socket ' + k + ', ' + compter(env, 'creer') + ' « creer »' }; });
          }); });
      });
    }],
    ['b-2 fermeture 1008 : message lisible, aucune reconnexion automatique', function (opt) {
      return enLigneFausse(opt).then(function (p) {
        return ws.ouvrir(p.page, 0).then(function () { return ws.couper(p.page, 0, 1008); })
          .then(function () { return pause(1500); })
          .then(function () { return Promise.all([panneau(p.page), ws.nb(p.page)]); })
          .then(function (r) {
            var ok = r[1] === 1 && r[0].visible && /essais/.test(r[0].texte) && r[0].titre === 'Jouer à distance';
            return p.fermer().then(function () { return { ok: ok, texte: r[1] + ' socket(s) creee(s) 1,5 s apres la fermeture ; panneau « ' + r[0].titre + ' » : « ' + r[0].texte.slice(0, 70) + '… »' }; });
          });
      });
    }],
    ['b-3 refus hors salon lisibles a l\'ecran (TROP_DE_SALONS, SERVEUR_PLEIN, TROP_DE_TENTATIVES)', function (opt) {
      return enLigneFausse(opt).then(function (p) {
        var vus = [];
        /* « attendu » : texte que la page doit montrer, s'il differe de celui du
           serveur (TROP_DE_TENTATIVES : « Trop d'essais, réessayez dans … »,
           arbitrages du proprietaire). */
        var refus = function (action, code, message, attendu) {
          return action().then(function () { return ws.recevoir(p.page, 0, { type: 'erreur', code: code, message: message }); })
            .then(function () { return panneau(p.page); })
            .then(function (pan) { vus.push(code + (pan.visible && (attendu ? attendu.test(pan.texte) : pan.texte.indexOf(message) >= 0) ? ' lisible' : ' ILLISIBLE')); });
        };
        var creer = function () { return p.page.getByRole('button', { name: 'Créer un salon' }).click(); };
        var rejoindre = function () { return p.page.fill('#champCode', 'ZZZZ').then(function () { return p.page.getByRole('button', { name: 'Rejoindre' }).click(); }); };
        return ws.ouvrir(p.page, 0)
          .then(function () { return refus(creer, 'TROP_DE_SALONS', 'Trop de salons ouverts depuis ce réseau.'); })
          .then(function () { return refus(creer, 'SERVEUR_PLEIN', 'Impossible de créer un salon pour le moment.'); })
          .then(function () { return refus(rejoindre, 'TROP_DE_TENTATIVES', 'Trop de codes essayés depuis ce réseau. Réessayez dans quelques minutes.', opt.avant ? null : /Trop d.essais, réessayez dans/); })
          .then(function () { return ws.envois(p.page, 0); })
          .then(function (env) {
            var ok = vus.every(function (v) { return / lisible$/.test(v); }) && compter(env, 'creer') === 2 && compter(env, 'rejoindre') === 1;
            return p.fermer().then(function () { return { ok: ok, texte: vus.join(', ') + ' ; demandes parties : ' + compter(env, 'creer') + ' creer, ' + compter(env, 'rejoindre') + ' rejoindre' }; });
          });
      });
    }],
    ['b-4 reprise refusee pour trop de tentatives : refus lisible, la place memorisee n\'est pas oubliee', function (opt) {
      var st = {}; st[G.cleSalon] = { code: 'ABCD', place: 1, jeton: 'jeton-a' };
      return ouvrirFausse(o.fusion({ stockage: st }, opt)).then(function (p) {
        var message = 'Trop de codes essayés depuis ce réseau. Réessayez dans quelques minutes.';
        /* Version d'avant L2 (--avant) : la page n'entre pas d'elle-meme, on choisit le mode. */
        return ws.nb(p.page).then(function (n) { return n ? null : p.page.selectOption('#modeSel', 'ligne'); })
          .then(function () { return ws.ouvrir(p.page, 0); }).then(function () { return ws.envois(p.page, 0); }).then(function (env) {
          return ws.recevoir(p.page, 0, { type: 'erreur', code: 'TROP_DE_TENTATIVES', message: message })
            .then(function () { return Promise.all([panneau(p.page), p.page.evaluate(function (c) { return window.localStorage.getItem(c); }, G.cleSalon)]); })
            .then(function (r) {
              /* Version de travail : « Trop d'essais, réessayez dans … » (arbitrages). */
              var lu = r[0].visible && (r[0].texte.indexOf(message) >= 0 || (!opt.avant && /Trop d.essais, réessayez dans/.test(r[0].texte)));
              var ok = compter(env, 'reprendre') === 1 && lu && !!r[1];
              return p.fermer().then(function () { return { ok: ok, texte: compter(env, 'reprendre') + ' « reprendre » parti ; refus ' +
                (lu ? 'lisible (« ' + r[0].texte + ' »)' : 'ILLISIBLE') + ' ; place memorisee ' + (r[1] ? 'gardee' : 'effacee') }; });
            });
        });
      });
    }],
    ['b-5 numero de manche envoye avec « coup » et « nouvelle » ; PERIME traite sans alarme', function (opt) {
      return dansUnSalon(opt, { manche: 4 }).then(function (p) {
        var avantAlarme;
        return p.page.click('[' + G.attribut + '="0"]')
          .then(function () { return ws.recevoir(p.page, 0, etat({ manche: 4, partie: { fini: 1, trait: 1, ligne: [] } })); })
          .then(function () { return p.page.click('#newBtn'); })
          .then(function () { return p.page.evaluate(function () { return document.getElementById('live').textContent; }); })
          .then(function (t) { avantAlarme = t; return ws.recevoir(p.page, 0, { type: 'erreur', code: 'PERIME', message: 'Ce message appartenait à une manche précédente.' }); })
          .then(function () { return Promise.all([ws.envois(p.page, 0), panneau(p.page), p.page.evaluate(function () { return document.getElementById('live').textContent; })]); })
          .then(function (r) {
            var coup = r[0].filter(function (m) { return m.type === 'coup'; })[0] || {}, nouv = r[0].filter(function (m) { return m.type === 'nouvelle'; })[0] || {};
            var ok = coup.manche === 4 && nouv.manche === 4 && !r[1].visible && r[2] === avantAlarme;
            return p.fermer().then(function () { return { ok: ok, texte: 'coup.manche=' + coup.manche + ', nouvelle.manche=' + nouv.manche +
              ' ; apres PERIME : panneau ' + (r[1].visible ? 'affiche' : 'ferme') + ', annonce ' + (r[2] === avantAlarme ? 'inchangee' : 'modifiee (« ' + r[2] + ' »)') }; });
          });
      });
    }]
  ];

  function jouerFaux(avant) {
    var suite = Promise.resolve();
    ESSAIS_FAUX.forEach(function (e) {
      suite = suite.then(function () {
        return e[1]({ avant: avant }).then(function (r) {
          if (avant) J.constat(!r.ok, e[0] + ' — ' + r.texte);
          else J.dire(r.ok, e[0] + ' — ' + r.texte);
        }, function (err) {
          if (avant) J.constat(true, e[0] + ' — essai interrompu sur la version d\'avant : ' + String(err.message).split('\n')[0]);
          else J.dire(false, e[0] + ' — exception : ' + String(err.message).split('\n')[0]);
        });
      });
    });
    return suite;
  }

  /* ---------------- Vrai serveur ---------------- */

  function enLigneVraie() {
    return o.ouvrir(nav, BASE, jeu, {}).then(function (p) {
      return p.page.selectOption('#modeSel', 'ligne').then(function () { return pause(400); }).then(function () { return p; });
    });
  }
  function codeSalon(p) {
    return p.page.evaluate(function (c) { try { return (JSON.parse(window.localStorage.getItem(c)) || {}).code || null; } catch (e) { return null; } }, G.cleSalon);
  }
  function creer(p) {
    return p.page.getByRole('button', { name: 'Créer un salon' }).click().then(function () { return pause(500); }).then(function () { return codeSalon(p); });
  }
  function rejoindre(p, code, attente) {
    return p.page.fill('#champCode', code).then(function () { return p.page.getByRole('button', { name: 'Rejoindre' }).click(); })
      .then(function () { return pause(attente || 500); });
  }
  var vraies = function (p) { return p.page.evaluate(function () { return window.__ws.vraies; }); };
  var envoisVrais = function (p) { return p.page.evaluate(function () { return window.__ws.envoisVrais; }); };

  function partieEtArret() {
    var A, B, code;
    return enLigneVraie().then(function (a) { A = a; return creer(A); })
      .then(function (c) { code = c; J.dire(!!code, 'R1 salon cree sur le vrai serveur : code ' + code); return enLigneVraie(); })
      .then(function (b) { B = b; return rejoindre(B, code, 800); })
      .then(function () { return A.page.click('[' + G.attribut + '="0"]'); })
      .then(function () { return pause(900); })
      .then(function () { return Promise.all([sonde(B.page), envoisVrais(A), panneau(A.page)]); })
      .then(function (r) {
        var coup = r[1].filter(function (m) { return m.type === 'coup'; })[0] || {};
        J.dire(r[0].turn === 2 && coup.manche === 1 && !r[2].visible,
          'R2 coup envoye avec manche=' + coup.manche + ', accepte par le serveur : chez l\'adversaire le trait est passe au joueur ' + r[0].turn);
        return serveur.arreter();
      })
      .then(function () { return pause(700); })
      .then(function () { return panneau(A.page); })
      .then(function (pan) {
        J.dire(pan.visible && /perdue/i.test(pan.titre) && /redémarre/.test(pan.texte) && pan.b1 === 'Reprendre',
          'R3 arret controle (1012) : panneau « ' + pan.titre + ' » — « ' + pan.texte.slice(0, 48) + '… », bouton « ' + pan.b1 + ' »');
        return o.demarrerServeur(PORT);
      })
      .then(function (s) { serveur = s; return A.page.getByRole('button', { name: 'Reprendre' }).click(); })
      .then(function () { return pause(2000); })
      .then(function () { return Promise.all([panneau(A.page), codeSalon(A), vraies(A), sonde(A.page)]); })
      .then(function (r) {
        J.dire(r[0].visible && r[0].titre === 'Jouer à distance' && /n’existe plus|plus disponible/.test(r[0].texte) && r[1] === null && r[2] === 2,
          'R4 apres redemarrage, « Reprendre » : accueil « ' + r[0].titre + ' » — « ' + r[0].texte + ' », place oubliee=' + (r[1] === null) +
          ', ' + r[2] + ' connexion(s) ouverte(s) en tout (attendu 2 : aucune boucle)');
        J.dire(A.erreurs.length === 0 && B.erreurs.length === 0, 'R5 aucune erreur de script : ' + JSON.stringify(A.erreurs.concat(B.erreurs)));
        return A.fermer().then(function () { return B.fermer(); });
      });
  }

  function plafonds() {
    var C, D;
    return serveur.arreter()
      .then(function () { return o.demarrerServeur(PORT, { JEUX_MAX_SALONS_PAR_IP: '1', JEUX_MAX_ECHECS_PAR_IP: '22' }); })
      .then(function (s) { serveur = s; return enLigneVraie(); })
      .then(function (c) { C = c; return creer(C); })
      .then(function () { return enLigneVraie(); })
      .then(function (d) { D = d; return creer(D); })
      .then(function () { return panneau(D.page); })
      .then(function (pan) {
        J.dire(pan.visible && /Trop de salons/.test(pan.texte), 'R6 TROP_DE_SALONS (vrai serveur, plafond 1) lisible : « ' + pan.texte + ' »');
        var suite = Promise.resolve();
        for (var i = 0; i < 20; i++) suite = suite.then(function () { return rejoindre(D, 'ZZZZ', 60); });
        return suite;
      })
      .then(function () { return pause(2500); })
      .then(function () { return Promise.all([panneau(D.page), vraies(D), D.page.evaluate(function () { return window.__ws.recusVrais; })]); })
      .then(function (r) {
        /* Le seau de la connexion regagne un jeton toutes les 2 s : si le
           vingtième essai tombe juste après une recharge, le serveur répond
           à bon droit SALON_INCONNU. Le contrôle juge donc la page sur ce que
           le serveur a réellement répondu : au moins un refus
           TROP_DE_TENTATIVES dans la rafale, aucun autre refus que ces deux-là,
           et le panneau affiche le message du dernier refus. (Avant : le texte
           « essais » était exigé, ce qui échouait selon l'horloge.) */
        var refus = r[2].filter(function (m) { return m.type === 'erreur'; });
        var dernier = refus[refus.length - 1] || {};
        var trop = refus.filter(function (m) { return m.code === 'TROP_DE_TENTATIVES'; }).length;
        var autres = refus.filter(function (m) { return m.code !== 'TROP_DE_TENTATIVES' && m.code !== 'SALON_INCONNU' && m.code !== 'TROP_DE_SALONS'; }).length;
        var attendu = dernier.code === 'TROP_DE_TENTATIVES' ? /essais/ : /Aucun salon/;
        J.dire(r[0].visible && trop >= 1 && autres === 0 && attendu.test(r[0].texte) && r[1] === 1,
          'R7 vingt codes refuses : ' + trop + ' refus TROP_DE_TENTATIVES, dernier refus ' + dernier.code + ', panneau « ' + r[0].texte.slice(0, 60) + '… » ; ' + r[1] + ' connexion ouverte en tout 2,5 s apres (aucune reconnexion automatique)');
        return rejoindre(D, 'ZZZY', 500).then(function () { return rejoindre(D, 'ZZZX', 500); }).then(function () { return rejoindre(D, 'ZZZW', 500); });
      })
      .then(function () { return Promise.all([panneau(D.page), vraies(D)]); })
      .then(function (r) {
        J.dire(r[0].visible && /Trop de codes|Trop d.essais/.test(r[0].texte), 'R8 TROP_DE_TENTATIVES (vrai serveur, plafond 22) lisible : « ' + r[0].texte + ' » (' + r[1] + ' connexions, ouvertes sur clic)');
        return C.fermer().then(function () { return D.fermer(); });
      })
      .then(function () { return serveur.arreter(); })
      .then(function () { return o.demarrerServeur(PORT, { JEUX_MAX_SALONS: '1' }); })
      .then(function (s) { serveur = s; return enLigneVraie(); })
      .then(function (c) { C = c; return creer(C); })
      .then(function () { return enLigneVraie(); })
      .then(function (d) { D = d; return creer(D); })
      .then(function () { return panneau(D.page); })
      .then(function (pan) {
        J.dire(pan.visible && /Impossible de créer/.test(pan.texte), 'R9 SERVEUR_PLEIN (vrai serveur, plafond 1 salon) lisible : « ' + pan.texte + ' »');
        return C.fermer().then(function () { return D.fermer(); });
      });
  }

  return chromium.launch()
    .then(function (n) { nav = n; return o.demarrerServeur(PORT); })
    .then(function (s) { serveur = s; return o.demarrerFacade(PORT); })
    .then(function (f) { facade = f; BASE = f.base; return AVANT ? jouerFaux(true) : null; })
    .then(function () { return jouerFaux(false); })
    .then(partieEtArret)
    .then(plafonds)
    .catch(function (e) { J.dire(false, 'banc interrompu : ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); })
    .then(function () { return nav ? nav.close() : null; })
    .then(function () { return facade ? facade.arreter() : null; })
    .then(function () { return serveur ? serveur.arreter() : null; })
    .then(function () {
      var ko = J.echecs();
      console.log(ko ? 'ligne ' + jeu + ' : ' + ko + ' echec(s)' : 'ligne ' + jeu + ' : tout passe');
      process.exit(ko ? 1 : 0);
    });
}

module.exports = { executer: executer };
