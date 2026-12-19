/*
 * Styles au choix — les images : 3 styles × 8 jeux, toutes présentes, légères,
 * servies par le serveur en image/webp et gardées un an par le navigateur
 * (le dossier v1 porte la version : une image ne change jamais sous ce nom).
 *
 *   node jeux-qualite/tests/styles/fichiers.js      (port 3962)
 */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process');
const RACINE = path.resolve(__dirname, '../../..');
const PORT = 3962;
const STYLES = ['moderne', 'realiste', 'annees50'];
const PIECES = {
  bataille: ['a-leau', 'contre-torpilleur', 'coule', 'croiseur', 'porte-avions', 'sous-marin', 'torpilleur', 'touche'],
  solitaire: ['bille-selectionnee', 'bille', 'plateau-33-trous', 'trou-vide'],
  puissance4: ['case-percee', 'jeton-jaune', 'jeton-rouge', 'ligne-victoire'],
  morpion: ['case-papier', 'croix-gagnante', 'croix-neutre', 'croix-posee', 'rond-gagnante', 'rond-neutre', 'rond-posee'],
  dames: ['case-claire', 'case-sombre', 'dame-clair', 'dame-sombre', 'pion-clair', 'pion-sombre'],
  awale: ['graine', 'plateau', 'tas-12', 'tas-4'],
  memory: ['dos', 'retournement'],
  taquin: ['case-vide', 'tuile']
};
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const obtenir = (chemin, entetes) => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path: chemin, headers: entetes || {} }, (r) => {
    const morceaux = []; r.on('data', (d) => morceaux.push(d)); r.on('end', () => res({ statut: r.statusCode, entetes: r.headers, corps: Buffer.concat(morceaux) }));
  }).on('error', rej);
});

(async () => {
  /* 1. sur le disque : chaque pièce de chaque style, en WebP, de taille raisonnable */
  const manquent = [], lourdes = [];
  let total = 0, nb = 0;
  const parStyle = {};
  STYLES.forEach((s) => {
    parStyle[s] = 0;
    Object.keys(PIECES).forEach((j) => PIECES[j].forEach((p) => {
      const f = path.join(RACINE, 'styles/v1', s, j, p + '.webp');
      if (!fs.existsSync(f)) { manquent.push(s + '/' + j + '/' + p); return; }
      const t = fs.statSync(f).size; total += t; nb++; parStyle[s] += t;
      const tete = fs.readFileSync(f).subarray(0, 12).toString('latin1');
      if (!/^RIFF....WEBP$/s.test(tete)) manquent.push(s + '/' + j + '/' + p + ' (pas du WebP)');
      if (t > 60 * 1024) lourdes.push(s + '/' + j + '/' + p + ' ' + Math.round(t / 1024) + ' Ko');
    }));
  });
  dire(manquent.length === 0 && nb === 111, nb + ' images sur 111 (3 styles × 37 pièces)' + (manquent.length ? ' — manquent : ' + manquent.join(', ') : ''));
  dire(lourdes.length === 0, 'aucune image au-dessus de 60 Ko' + (lourdes.length ? ' : ' + lourdes.join(', ') : ''));
  dire(STYLES.every((s) => parStyle[s] < 450 * 1024), 'poids par style : ' + STYLES.map((s) => s + ' ' + Math.round(parStyle[s] / 1024) + ' Ko').join(', ') + ' (total ' + Math.round(total / 1024) + ' Ko)');

  /* 2. servies par le serveur */
  const srv = spawn(process.execPath, [path.join(RACINE, 'jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res) => { let j = ''; srv.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(); }); });
  try {
    const r = await obtenir('/styles/v1/realiste/bataille/touche.webp', { 'Accept-Encoding': 'gzip' });
    dire(r.statut === 200 && r.entetes['content-type'] === 'image/webp', 'servie : ' + r.statut + ' ' + r.entetes['content-type']);
    dire(/max-age=31536000/.test(r.entetes['cache-control'] || '') && /immutable/.test(r.entetes['cache-control'] || ''), 'gardée un an : ' + r.entetes['cache-control']);
    dire(!r.entetes['content-encoding'], 'pas recompressée (le WebP l\'est déjà) : ' + (r.entetes['content-encoding'] || 'aucun encodage'));
    const p = await obtenir('/bataille/');
    dire(p.statut === 200 && p.entetes['cache-control'] === 'no-cache', 'les pages restent en no-cache : ' + p.entetes['cache-control']);
    const hors = await obtenir('/styles/v1/../../jeux-serveur/serveur.js');
    dire(hors.statut === 404 || hors.statut === 403 || hors.statut === 400, 'pas de sortie du dossier : ' + hors.statut);
  } finally { srv.kill('SIGTERM'); }

  /* 3. les scripts de mise en ligne emportent le dossier */
  ['deploy-jeux.sh', 'retour-arriere.sh'].forEach((f) => {
    const t = fs.readFileSync(path.join(RACINE, 'jeux-serveur', f), 'utf8');
    dire(/^DOSSIERS="[^"]*\bstyles\b[^"]*"/m.test(t), f + ' copie le dossier styles');
  });
  console.log(ko ? ko + ' contrôle(s) en échec' : 'tout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
