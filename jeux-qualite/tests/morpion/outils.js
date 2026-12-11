/* Outils communs aux bancs du morpion.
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
var FICHIER = path.resolve(RACINE, 'morpion', 'index.html');
/* Version de reference « avant » : le dernier commit anterieur a ce chantier. */
var REF_AVANT = 'fc945a8';

function lireActuel() { return fs.readFileSync(FICHIER, 'utf8'); }

function lireAvant() {
  return childProcess.execFileSync('git', ['show', REF_AVANT + ':morpion/index.html'],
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
 *   options.retouche : fonction (texte du moteur) -> texte, pour une variante
 */
function moteur(html, options) {
  options = options || {};
  var script = scriptPrincipal(html);
  var corps = entre(script, '/* ---------------- Moteur ---------------- */', '/* ---------------- Rendu ---------------- */');
  if (options.retouche) corps = options.retouche(corps);

  var M = Object.create(Math);
  M.random = options.hasard || Math.random;
  var D = { now: options.horloge || function () { return Date.now(); } };

  var source =
    '"use strict";\n' +
    'var N = 3, ALIGN = 3, cells = null, windows = [], level = "moyen";\n' +
    corps + '\n' +
    'return {\n' +
    '  nouvelle: function (n, align) { N = n; ALIGN = align; cells = new Int8Array(N * N); buildWindows(); },\n' +
    '  niveau: function (n) { level = n; },\n' +
    '  taille: function () { return N; }, cases: function () { return cells; },\n' +
    '  poser: function (i, p) { cells[i] = p; }, retirer: function (i) { cells[i] = 0; },\n' +
    '  ligne: lineAt, libres: emptyCells, candidats: candidates, evaluer: evaluate, negamax: negamax,\n' +
    '  choisir: chooseMove, GAIN: WIN,\n' +
    '  derniere: function () { return (typeof derniereRecherche !== "undefined") ? derniereRecherche : null; },\n' +
    '  regler: function (nom, v) { if (typeof reglages !== "undefined") reglages[nom] = v; }\n' +
    '};\n';
  var m = new Function('Math', 'Date', source)(M, D);
  m.hasard = M;
  return m;
}

/* Rejoue une suite de cases sur un moteur ; le premier joueur est 1. */
function rejouer(m, n, align, coups) {
  m.nouvelle(n, align);
  for (var i = 0; i < coups.length; i++) m.poser(coups[i], 1 + (i % 2));
}

function auTrait(coups) { return 1 + (coups.length % 2); }

/* Position tiree au hasard : n coups pris dans le voisinage des signes (comme
   une vraie partie de 11 x 11), sans alignement. */
function positionAuHasard(m, n, align, nb, tirage) {
  for (var essai = 0; essai < 200; essai++) {
    var coups = [], ok = true;
    m.nouvelle(n, align);
    for (var i = 0; i < nb; i++) {
      var libres = m.candidats();
      if (!libres.length) { ok = false; break; }
      var c = libres[(tirage() * libres.length) | 0];
      m.poser(c, 1 + (i % 2));
      coups.push(c);
      if (m.ligne(c)) { ok = false; break; }
    }
    if (ok && m.libres().length) return coups;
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
  rejouer: rejouer, auTrait: auTrait, positionAuHasard: positionAuHasard,
  mediane: mediane, centile: centile, wilson: wilson, journal: journal
};
