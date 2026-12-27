/* Outils communs aux bancs du Puissance 4.
 *
 * Le jeu tient dans un seul fichier HTML dont le script est une fonction
 * anonyme : rien n'est exporte. Pour eprouver l'IA sous Node, on decoupe le
 * texte du script entre les reperes « Moteur » et « Rendu », et on l'enferme
 * dans une fonction qui rend ses primitives. On peut ainsi charger cote a
 * cote l'ancienne version (figee par son empreinte git) et la version de
 * travail, et les faire jouer l'une contre l'autre dans le meme processus.
 */
'use strict';

var fs = require('fs');
var path = require('path');
var childProcess = require('child_process');

var RACINE = path.resolve(__dirname, '..', '..', '..');
var FICHIER = path.resolve(RACINE, 'puissance4', 'index.html');
/* Version de reference « avant » : le dernier commit anterieur a ce chantier. */
var REF_AVANT = 'fc945a8';

function lireActuel() { return fs.readFileSync(FICHIER, 'utf8'); }

function lireAvant() {
  return childProcess.execFileSync('git', ['show', REF_AVANT + ':puissance4/index.html'],
    { cwd: RACINE, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

/* Le script principal : le dernier bloc <script> sans attribut. */
function scriptPrincipal(html) {
  var debut = html.lastIndexOf('<script>');
  var fin = html.lastIndexOf('</script>');
  if (debut < 0 || fin < debut) throw new Error('script principal introuvable');
  return html.slice(debut + 8, fin);
}

function entre(texte, a, b) {
  var i = texte.indexOf(a), j = texte.indexOf(b);
  if (i < 0 || j < i) throw new Error('reperes introuvables : ' + a + ' / ' + b);
  return texte.slice(i, j);
}

/* Texte d'une fonction de premier niveau du moteur, accolades comptees. */
function texteFonction(source, nom) {
  var i = source.indexOf('function ' + nom + '(');
  if (i < 0) return null;
  var j = source.indexOf('{', i), n = 0;
  for (var k = j; k < source.length; k++) {
    if (source[k] === '{') n++;
    else if (source[k] === '}') { n--; if (n === 0) return source.slice(i, k + 1); }
  }
  return null;
}

/* Generateur pseudo-aleatoire a graine : les bancs sont rejouables a l'identique. */
function alea(graine) {
  var a = graine >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Construit un moteur independant a partir du HTML.
 *   options.hasard   : fonction remplacant Math.random (graine)
 *   options.horloge  : fonction remplacant Date.now (budget de temps simule)
 *   options.niveaux  : table fusionnee dans LEVELS (profondeur, bruit, budget)
 *   options.retouche : fonction (texte du moteur) -> texte, pour une variante
 */
function moteur(html, options) {
  options = options || {};
  var script = scriptPrincipal(html);
  var corps = entre(script, '/* ---------------- Moteur ---------------- */', '/* ---------------- Rendu ---------------- */');
  if (options.retouche) corps = options.retouche(corps);
  var niveaux = /var LEVELS = \{[\s\S]*?\n  \};/.exec(script);
  if (!niveaux) throw new Error('table LEVELS introuvable');

  var M = Object.create(Math);
  M.random = options.hasard || Math.random;
  var D = { now: options.horloge || function () { return Date.now(); } };

  var source =
    '"use strict";\n' +
    'var CONNECT = 4;\n' + niveaux[0] + '\n' +
    'var W = 7, H = 6, grid = null, heights = null, windows = [], level = "moyen";\n' +
    'function landing(c) { return H - 1 - heights[c]; }\n' +
    'function playable(c) { return heights[c] < H; }\n' +
    corps + '\n' +
    'return {\n' +
    '  nouvelle: function (w, h) { W = w; H = h; grid = new Int8Array(W * H); heights = new Int8Array(W); buildWindows(); },\n' +
    '  niveau: function (n) { level = n; },\n' +
    '  niveaux: LEVELS,\n' +
    '  largeur: function () { return W; }, hauteur: function () { return H; },\n' +
    '  grille: function () { return grid; }, hauteurs: function () { return heights; },\n' +
    '  jouable: playable, poser: drop, retirer: undrop, ligne: lineAt, pleine: boardFull,\n' +
    '  gagnerait: wouldWin, colonnes: orderedCols, evaluer: evaluate, negamax: negamax,\n' +
    '  choisir: chooseMove, GAIN: WIN,\n' +
    '  racine: (typeof racine === "function") ? racine : null,\n' +
    '  derniere: function () { return (typeof derniereRecherche !== "undefined") ? derniereRecherche : null; }\n' +
    '};\n';
  var m = new Function('Math', 'Date', source)(M, D);
  if (options.niveaux) for (var k in options.niveaux) m.niveaux[k] = options.niveaux[k];
  m.hasard = M;
  return m;
}

/* Rejoue une suite de colonnes sur un moteur ; le premier joueur est 1. */
function rejouer(m, w, h, coups) {
  m.nouvelle(w, h);
  for (var i = 0; i < coups.length; i++) m.poser(coups[i], 1 + (i % 2));
}

function auTrait(coups) { return 1 + (coups.length % 2); }

/* Vrai si la position est terminee (alignement ou grille pleine). */
function terminee(m, coups) {
  if (!coups.length) return false;
  var c = coups[coups.length - 1];
  var r = m.hauteur() - m.hauteurs()[c];
  return !!m.ligne(r, c) || m.pleine();
}

/* Positions tirees au hasard : n coups legaux sans que la partie se termine. */
function positionAuHasard(m, w, h, n, tirage) {
  for (var essai = 0; essai < 200; essai++) {
    var coups = [];
    m.nouvelle(w, h);
    var ok = true;
    for (var i = 0; i < n; i++) {
      var libres = m.colonnes();
      if (!libres.length) { ok = false; break; }
      var c = libres[(tirage() * libres.length) | 0];
      var r = m.poser(c, 1 + (i % 2));
      coups.push(c);
      if (m.ligne(r, c)) { ok = false; break; }
    }
    if (ok && !m.pleine()) return coups;
  }
  return null;
}

function mediane(t) { return centile(t, 50); }
function centile(t, p) {
  if (!t.length) return NaN;
  var s = t.slice().sort(function (a, b) { return a - b; });
  var i = Math.min(s.length - 1, Math.max(0, Math.ceil(p / 100 * s.length) - 1));
  return s[i];
}

/* Intervalle de Wilson a 95 % pour une proportion k/n. */
function wilson(k, n) {
  if (!n) return [0, 1];
  var z = 1.96, p = k / n;
  var d = 1 + z * z / n;
  var c = p + z * z / (2 * n);
  var e = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - e) / d, (c + e) / d];
}

/* Petit journal « ok / ECHEC » commun aux bancs. */
function journal() {
  var ko = 0;
  return {
    dire: function (ok, texte) { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + texte); },
    note: function (texte) { console.log('      ' + texte); },
    echecs: function () { return ko; },
    finir: function (nom) {
      console.log(ko ? nom + ' : ' + ko + ' echec(s)' : nom + ' : tout passe');
      process.exit(ko ? 1 : 0);
    }
  };
}

module.exports = {
  RACINE: RACINE, FICHIER: FICHIER, REF_AVANT: REF_AVANT,
  lireActuel: lireActuel, lireAvant: lireAvant, scriptPrincipal: scriptPrincipal,
  entre: entre, texteFonction: texteFonction, alea: alea, moteur: moteur,
  rejouer: rejouer, auTrait: auTrait, terminee: terminee, positionAuHasard: positionAuHasard,
  mediane: mediane, centile: centile, wilson: wilson, journal: journal
};
