/*
 * Ce qui conditionne la mise en ligne : l'interface d'écoute, la page
 * d'accueil servie à « / », les dossiers demandés sans barre finale, la
 * validation de cache.
 *
 *   node jeux-qualite/tests/serveur/mise-en-ligne.js
 *
 * Lance ses propres instances du serveur (ports 3895 et 3896).
 */
const http = require('http'), net = require('net'), os = require('os'), path = require('path'), zlib = require('zlib');
const { spawn } = require('child_process');
const SERVEUR = path.resolve(__dirname, '../../../jeux-serveur/serveur.js');
let rates = 0;
const dire = (ok, quoi) => { console.log((ok ? 'ok    ' : 'ECHEC ') + quoi); if (!ok) rates++; };

function demarrer(port, env) {
  return new Promise((res) => {
    const p = spawn(process.execPath, [SERVEUR], { env: Object.assign({}, process.env, { JEUX_PORT: String(port) }, env || {}), stdio: ['ignore', 'pipe', 'pipe'] });
    let j = ''; p.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(p); });
    p.stderr.on('data', (d) => { j += d; });
  });
}
function get(port, chemin, entetes, hote) {
  return new Promise((res) => {
    const r = http.get({ host: hote || '127.0.0.1', port, path: chemin, headers: entetes || {} }, (rep) => {
      const blocs = []; rep.on('data', (d) => blocs.push(d)); rep.on('end', () => res({ code: rep.statusCode, h: rep.headers, corps: Buffer.concat(blocs) }));
    });
    r.on('error', (e) => res({ code: 0, erreur: e.code }));
    r.setTimeout(3000, () => { r.destroy(); res({ code: 0, erreur: 'DELAI' }); });
  });
}
function joignable(port, hote) {
  return new Promise((res) => {
    const s = net.connect({ host: hote, port });
    s.on('connect', () => { s.destroy(); res(true); });
    s.on('error', () => res(false));
    s.setTimeout(2000, () => { s.destroy(); res(false); });
  });
}

(async () => {
  const srv = await demarrer(3895);

  /* --- D2 : interface d'écoute ----------------------------------------- */
  const dehors = [].concat(...Object.values(os.networkInterfaces())).filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address)[0];
  if (!dehors) console.log('      (aucune interface non locale sur cette machine : contrôle d’écoute sauté)');
  else {
    dire(!(await joignable(3895, dehors)), 'D2 — par défaut, le port n’est pas joignable par l’interface ' + dehors);
    const ouvert = await demarrer(3896, { JEUX_HOTE: '0.0.0.0' });
    dire(await joignable(3896, dehors), 'D2 — JEUX_HOTE=0.0.0.0 rouvre l’écoute pour qui le demande');
    ouvert.kill('SIGTERM');
  }
  dire((await get(3895, '/sante')).code === 200, 'D2 — la boucle locale répond toujours');

  /* --- D3 : « / » et les dossiers sans barre finale --------------------- */
  let r = await get(3895, '/');
  dire(r.code === 302 && r.h.location === '/site/', 'D3 — « / » renvoie vers /site/ (reçu ' + r.code + ' ' + (r.h && r.h.location || '') + ')');
  for (const d of ['site', 'morpion', 'dames']) {
    r = await get(3895, '/' + d);
    dire(r.code === 302 && r.h.location === '/' + d + '/', 'D3 — « /' + d + ' » renvoie vers /' + d + '/ (reçu ' + r.code + ')');
  }
  r = await get(3895, '/morpion?salon=ABCD');
  dire(r.code === 302 && r.h.location === '/morpion/?salon=ABCD', 'D3 — la redirection garde les paramètres (reçu ' + (r.h && r.h.location) + ')');
  r = await get(3895, '/inconnu');
  dire(r.code === 404, 'D3 — un dossier inconnu reste un 404');
  r = await get(3895, '/.git');
  dire(r.code === 404, 'D3 — un dossier caché reste un 404');
  for (const f of ['manifest.webmanifest', 'icon.svg', 'sw.js']) {
    r = await get(3895, '/site/' + f);
    dire(r.code === 200, 'D3 — depuis /site/, ' + f + ' répond 200');
  }

  /* --- S5 : validation de cache ---------------------------------------- */
  r = await get(3895, '/taquin/');
  const etiquette = r.h && r.h.etag;
  dire(!!etiquette, 'S5 — une page porte un ETag (' + etiquette + ')');
  if (etiquette) {
    const r2 = await get(3895, '/taquin/', { 'If-None-Match': etiquette });
    dire(r2.code === 304 && r2.corps.length === 0, 'S5 — If-None-Match identique : 304 sans corps (reçu ' + r2.code + ', ' + r2.corps.length + ' octets)');
    const r3 = await get(3895, '/taquin/', { 'If-None-Match': '"autre"' });
    dire(r3.code === 200 && r3.corps.length === r.corps.length, 'S5 — If-None-Match différent : 200 et la page entière');
  }
  r = await get(3895, '/taquin/', { 'Accept-Encoding': 'gzip' });
  const plein = (await get(3895, '/taquin/')).corps;
  let rendu = null; try { rendu = r.h['content-encoding'] === 'gzip' ? zlib.gunzipSync(r.corps) : null; } catch (e) {}
  dire(!!rendu && rendu.equals(plein) && r.corps.length < plein.length / 2, 'S5 — avec Accept-Encoding: gzip, la page arrive compressée et identique (' + r.corps.length + ' octets au lieu de ' + plein.length + ')');
  dire(/Accept-Encoding/i.test(r.h.vary || ''), 'S5 — la réponse dit Vary: Accept-Encoding');
  r = await get(3895, '/taquin/');
  dire(!r.h['content-encoding'], 'S5 — sans Accept-Encoding, la page arrive en clair');

  /* --- S3 : une erreur dans la lecture d'un fichier reste confinée ------ */
  const essai = await demarrer(3896, { JEUX_ESSAI: '1' });
  let mort = false; essai.on('exit', () => { mort = true; });
  const avant = JSON.parse((await get(3896, '/sante')).corps.toString());
  r = await get(3896, '/taquin/?essai-panne-fichier');
  await new Promise((res) => setTimeout(res, 500));
  const apres = await get(3896, '/sante');
  dire(!mort && apres.code === 200, 'S3 — une exception dans le rappel de lecture ne fait pas tomber le serveur (requête fautive : ' + (r.code || r.erreur) + ')');
  dire(r.code === 500, 'S3 — la requête fautive reçoit une réponse 500, pas un silence (reçu ' + (r.code || r.erreur) + ')');
  dire((await get(3896, '/taquin/')).code === 200, 'S3 — la requête suivante est servie');
  dire(avant.statut === 'ok', 'S3 — (témoin) le serveur d’essai répondait avant');
  if (!mort) essai.kill('SIGTERM');

  srv.kill('SIGTERM');
  console.log(rates ? 'BANC EN ÉCHEC (' + rates + ')' : 'tout passe');
  process.exit(rates ? 1 : 0);
})();
