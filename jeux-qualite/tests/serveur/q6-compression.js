/*
 * Compression (point 6 du propriétaire) : gzip calculé une fois par fichier et
 * par version (date de modification + taille), gardé en mémoire dans un cache
 * borné ; Vary: Accept-Encoding ; HEAD sans corps avec les bons en-têtes ;
 * client sans gzip servi en clair ; ETag inchangé (SHA-1 du contenu, -gz pour
 * la variante compressée).
 *
 *   node jeux-qualite/tests/serveur/q6-compression.js
 *
 * Lance ses propres instances (port 3942 ; pas en même temps que lot-c.js),
 * sur une copie jetable de trois dossiers. Le serveur, sous JEUX_ESSAI=1,
 * journalise chaque compression (« gzip calculé : … »).
 */
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { lancer, arreter, get, pause, compteur } = require('./ws2');
const PORT = 3942;
const { dire, finir } = compteur();
const DEPOT = path.resolve(__dirname, '../../..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jeux-q6-'));
for (const d of ['taquin', 'site', 'memory']) fs.cpSync(path.join(DEPOT, d), path.join(TMP, d), { recursive: true });
const PAGE = path.join(TMP, 'taquin', 'index.html');
const GZ = { 'Accept-Encoding': 'gzip, deflate, br' };
const compressions = (p) => (p.journal.match(/gzip calculé : /g) || []).length;
const empreinte = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 20);

(async () => {
  let p = await lancer(PORT, { JEUX_RACINE: TMP, JEUX_ESSAI: '1' });
  const contenu = fs.readFileSync(PAGE);

  /* ---- une compression par fichier et par version ---- */
  const reps = [];
  for (let k = 0; k < 10; k++) reps.push(await get(PORT, '/taquin/', GZ));
  const enParallele = await Promise.all(Array.from({ length: 10 }, () => get(PORT, '/taquin/', GZ)));
  const r = reps[0];
  let rendu = null; try { rendu = zlib.gunzipSync(r.corps); } catch (e) {}
  dire(compressions(p) === 1, '20 requêtes gzip de /taquin/ (10 à la suite, 10 en parallèle) : ' + compressions(p) + ' compression(s) calculée(s)');
  dire(rendu && rendu.equals(contenu) && reps.concat(enParallele).every((x) => x.code === 200 && x.corps.equals(r.corps)) && r.h['content-encoding'] === 'gzip',
    'les 20 réponses sont identiques et se décompressent en la page (' + r.corps.length + ' octets pour ' + contenu.length + ')');
  dire(r.h.etag === '"' + empreinte(contenu) + '-gz"', 'ETag de la variante gzip : SHA-1 du contenu, suffixe -gz, comme avant (' + r.h.etag + ')');
  dire(/Accept-Encoding/i.test(r.h.vary || '') && Number(r.h['content-length']) === r.corps.length, 'Vary: Accept-Encoding, Content-Length exact (' + r.h['content-length'] + ')');

  /* ---- client sans gzip ---- */
  const avant = compressions(p);
  const clair = await get(PORT, '/taquin/', {});
  const id = await get(PORT, '/taquin/', { 'Accept-Encoding': 'identity' });
  dire(clair.code === 200 && !clair.h['content-encoding'] && clair.corps.equals(contenu) && id.corps.equals(contenu) && !id.h['content-encoding'] && compressions(p) === avant,
    'sans gzip (en-tête absent ou « identity ») : la page en clair, sans compression calculée');
  dire(clair.h.etag === '"' + empreinte(contenu) + '"' && /Accept-Encoding/i.test(clair.h.vary || '') && Number(clair.h['content-length']) === contenu.length,
    'variante en clair : ETag ' + clair.h.etag + ', Vary, Content-Length ' + clair.h['content-length']);

  /* ---- HEAD ---- */
  const hg = await get(PORT, '/taquin/', GZ, 'HEAD');
  const hc = await get(PORT, '/taquin/', {}, 'HEAD');
  dire(hg.code === 200 && hg.corps.length === 0 && hg.h['content-encoding'] === 'gzip' && hg.h.etag === r.h.etag && Number(hg.h['content-length']) === r.corps.length && /Accept-Encoding/i.test(hg.h.vary || ''),
    'HEAD avec gzip : aucun corps, Content-Encoding, ETag, Vary et Content-Length (' + hg.h['content-length'] + ') de la réponse GET');
  dire(hc.code === 200 && hc.corps.length === 0 && !hc.h['content-encoding'] && hc.h.etag === clair.h.etag && Number(hc.h['content-length']) === contenu.length,
    'HEAD sans gzip : aucun corps, en-têtes de la variante en clair (Content-Length ' + hc.h['content-length'] + ')');

  /* ---- 304 ---- */
  const v1 = await get(PORT, '/taquin/', Object.assign({ 'If-None-Match': r.h.etag }, GZ));
  const v2 = await get(PORT, '/taquin/', { 'If-None-Match': 'W/' + clair.h.etag });
  dire(v1.code === 304 && v1.corps.length === 0 && v2.code === 304 && /Accept-Encoding/i.test(v1.h.vary || ''), '304 sur If-None-Match, pour chaque variante (étiquette faible W/ acceptée, comme nginx la rend)');

  /* ---- nouvelle version du fichier ---- */
  const neuf = Buffer.concat([contenu, Buffer.from('\n<!-- modifié -->\n')]);
  fs.writeFileSync(PAGE, neuf);
  const t = new Date(Date.now() + 5000); fs.utimesSync(PAGE, t, t);
  const n1 = await get(PORT, '/taquin/', GZ);
  const n2 = await get(PORT, '/taquin/', GZ);
  let nr = null; try { nr = zlib.gunzipSync(n1.corps); } catch (e) {}
  dire(nr && nr.equals(neuf) && n2.corps.equals(n1.corps) && compressions(p) === 2 && n1.h.etag === '"' + empreinte(neuf) + '-gz"',
    'fichier modifié : nouvelle page servie, une seule nouvelle compression (' + compressions(p) + ' en tout), nouvel ETag');
  /* même taille, même contenu ou non : seule la date compte avec la taille */
  const meme = Buffer.from(neuf); meme[meme.length - 3] = 0x2b;   /* même taille, un octet changé */
  fs.writeFileSync(PAGE, meme); const t2 = new Date(Date.now() + 9000); fs.utimesSync(PAGE, t2, t2);
  const n3 = await get(PORT, '/taquin/', GZ);
  dire(zlib.gunzipSync(n3.corps).equals(meme) && compressions(p) === 3, 'même taille, date changée : recalculé (' + compressions(p) + ')');

  /* ---- petits fichiers et types non textuels : jamais compressés ---- */
  const petits = fs.readdirSync(path.join(TMP, 'site')).filter((f) => fs.statSync(path.join(TMP, 'site', f)).size < 1024 && /\.(svg|js|json|webmanifest)$/.test(f));
  if (petits.length) {
    const x = await get(PORT, '/site/' + petits[0], GZ);
    dire(!x.h['content-encoding'] && Number(x.h['content-length']) === x.corps.length, 'fichier de moins de 1 Kio (' + petits[0] + ') : servi en clair');
  }
  await arreter(p, 'SIGKILL');

  /* ---- cache borné ---- */
  p = await lancer(PORT, { JEUX_RACINE: TMP, JEUX_ESSAI: '1', JEUX_MAX_CACHE_FICHIERS: '2' });
  for (const c of ['/taquin/', '/site/', '/memory/', '/taquin/']) await get(PORT, c, GZ);
  const borne = compressions(p);
  await arreter(p, 'SIGKILL');
  p = await lancer(PORT, { JEUX_RACINE: TMP, JEUX_ESSAI: '1' });
  for (const c of ['/taquin/', '/site/', '/memory/', '/taquin/']) await get(PORT, c, GZ);
  dire(borne === 4 && compressions(p) === 3, 'cache borné (JEUX_MAX_CACHE_FICHIERS=2) : trois pages puis la première, ' + borne + ' compressions (la plus ancienne a été évincée) ; sans borne : ' + compressions(p));
  await arreter(p, 'SIGKILL');

  fs.rmSync(TMP, { recursive: true, force: true });
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
