/* Outils communs aux bancs des Taupes.
 *
 * Le jeu tient dans un seul fichier HTML ; la page expose window.__taupes
 * (etat, pas, charger, solide… et, ajoutes pour ces bancs : creuser, poser,
 * creuserCercle, fermerTerrier, placer, toutes, donner, gel).
 *
 * Trois facons d'ouvrir la page :
 *   - ouvrir(nav)                       le fichier de travail, tel quel ;
 *   - ouvrir(nav, { transformer: f })   une COPIE en memoire, modifiee par f
 *                                       (niveau retouche, constante changee) :
 *                                       le fichier sur disque n'est jamais ecrit ;
 *   - ouvrir(nav, { avant: true })      la version de reference (git REF_AVANT),
 *                                       a laquelle on greffe le crochet de test
 *                                       actuel, pour les bancs avant / apres.
 */
'use strict';

var fs = require('fs');
var path = require('path');
var childProcess = require('child_process');

var RACINE = path.resolve(__dirname, '../../..');
var FICHIER = path.resolve(__dirname, '../../../taupes/index.html');
/* Dernier commit des corrections attaquees ici (341d4af puis af273e3). */
var REF_AVANT = 'af273e3';

function lireActuel() { return fs.readFileSync(FICHIER, 'utf8'); }

/* Le bloc d'acces ajoute au crochet de test, pour le greffer sur une version
   plus ancienne qui ne l'a pas. */
function blocCrochet(html) {
  var a = html.indexOf('/* Acces ajoutes pour les bancs');
  var b = html.indexOf('ETATS:', a);
  if (a < 0 || b < a) throw new Error('bloc du crochet de test introuvable');
  return html.slice(a, b);
}

function lireAvant() {
  var vieux = childProcess.execFileSync('git', ['show', REF_AVANT + ':taupes/index.html'],
    { cwd: RACINE, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  var repere = 'rayonDoigt: rayonDoigt,\n';
  if (vieux.indexOf(repere) < 0) throw new Error('repere du crochet introuvable dans ' + REF_AVANT);
  return vieux.replace(repere, repere + '    ' + blocCrochet(lireActuel()));
}

/* Remplacement exact et unique : un banc qui retouche une copie doit echouer
   bruyamment si le texte vise a change, plutot que de mesurer l'original. */
function remplacer(html, ancien, nouveau) {
  var n = html.split(ancien).length - 1;
  if (n !== 1) throw new Error('remplacement attendu une fois, trouve ' + n + ' fois : ' + ancien);
  return html.replace(ancien, nouveau);
}

/* Petite bibliotheque injectee dans la page : poser un terrain nu, suivre une
   taupe, nommer un etat. Tout y est synchrone : dans un meme evaluate, la
   boucle d'animation de la page ne peut pas s'intercaler. */
function bibliotheque() {
  var T = window.__taupes, E = T.ETATS;
  var B = {};
  B.nom = function (v) { for (var k in E) if (E[k] === v) return k; return '?'; };
  /* Terrain vide sur le niveau i (2e niveau par defaut : huit metiers en stock,
     aucun danger). Terrier ferme, jeu en pause : seul T.pas() fait avancer. */
  B.nu = function (i) {
    T.charger(i === undefined ? 1 : i);
    T.pause(true);
    T.fermerTerrier();
    T.creuser(0, 0, 480, 200);
  };
  /* Un bloc plein (poser dessine en couleur de brique : sans importance ici). */
  B.bloc = function (x, y, l, h) { T.poser(x, y, l, h); };
  B.t = function (n) { return T.toutes()[n]; };
  B.colonneVide = function (x, y0, y1) {
    for (var y = y0; y <= y1; y++) if (T.solide(x, y)) return false;
    return true;
  };
  B.compterSolides = function (x0, y0, x1, y1) {
    var c = 0;
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (T.solide(x, y)) c++;
    return c;
  };
  window.B = B;
}

function ouvrir(nav, options) {
  options = options || {};
  var page;
  var erreurs = [];
  return nav.newPage({ viewport: options.viewport || { width: 1280, height: 900 },
                       reducedMotion: options.reducedMotion || 'no-preference',
                       hasTouch: !!options.tactile })
    .then(function (p) {
      page = p;
      page.on('pageerror', function (e) { erreurs.push(String(e.message || e).split('\n')[0]); });
      /* Rien ne sort : ni polices, ni manifeste. Les bancs ne dependent pas du reseau. */
      return page.route('**/*', function (route) {
        var url = route.request().url();
        if (url.indexOf('http://taupes.banc/') === 0) {
          if (/index\.html$/.test(url)) {
            return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: options.__source });
          }
          return route.abort();
        }
        if (url.indexOf('file:') === 0) return route.continue();
        return route.abort();
      });
    })
    .then(function () {
      if (options.avant || options.transformer) {
        var source = options.avant ? lireAvant() : lireActuel();
        if (options.transformer) source = options.transformer(source);
        options.__source = source;
        return page.goto('http://taupes.banc/index.html', { waitUntil: 'domcontentloaded' });
      }
      return page.goto('file://' + FICHIER, { waitUntil: 'domcontentloaded' });
    })
    .then(function () { return page.waitForFunction(function () { return !!window.__taupes; }); })
    .then(function () { return page.evaluate(bibliotheque); })
    .then(function () { page.erreurs = erreurs; return page; });
}

/* Compte rendu « ok / ECHEC » et code de sortie. */
function rapport(titre) {
  var echecs = 0, lignes = 0;
  if (titre) console.log('== ' + titre + ' ==');
  return {
    dire: function (ok, texte) {
      lignes++;
      if (!ok) echecs++;
      console.log((ok ? 'ok    ' : 'ECHEC ') + texte);
      return ok;
    },
    note: function (texte) { console.log('      ' + texte); },
    titre: function (texte) { console.log('-- ' + texte); },
    echecs: function () { return echecs; },
    fin: function (nav) {
      console.log(echecs ? echecs + ' echec(s) sur ' + lignes + ' controle(s)' : 'tout passe (' + lignes + ' controles)');
      var sortir = function () { process.exit(echecs ? 1 : 0); };
      if (nav) return nav.close().then(sortir, sortir);
      sortir();
    }
  };
}

/* Attendre n images d'animation REELLES de la page (et non n millisecondes) :
   sur une machine chargee, le nombre d'images est ce qui fait avancer le jeu. */
function images(page, n) {
  return page.evaluate(function (n) {
    return new Promise(function (fini) {
      var k = 0;
      (function tour() { if (++k > n) fini(); else window.requestAnimationFrame(tour); })();
    });
  }, n);
}

module.exports = {
  RACINE: RACINE, FICHIER: FICHIER, REF_AVANT: REF_AVANT,
  lireActuel: lireActuel, lireAvant: lireAvant, remplacer: remplacer,
  ouvrir: ouvrir, rapport: rapport, images: images
};
