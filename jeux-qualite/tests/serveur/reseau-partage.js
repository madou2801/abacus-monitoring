/*
 * Une adresse partagée (école, entreprise, opérateur mobile) dont quelqu'un a
 * vidé le seau de codes refusés (Q9 : 20 jetons, un par seconde) : les autres joueurs de cette adresse
 * doivent pouvoir reprendre leur partie et rejoindre un salon, sans que le
 * balayage des codes redevienne possible.
 *
 *   node jeux-qualite/tests/serveur/reseau-partage.js
 *
 * Lance sa propre instance du serveur (port 3944).
 */
const path = require('path');
const { spawn } = require('child_process');
const { connecter } = require('./ws2');
const PORT = 3944;
let ko = 0;
const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
const ip = (a) => ({ 'X-Real-IP': a });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function attendre(c, type, ms) {
  for (let i = 0; i < 12; i++) {
    const t = await c.prochaine(ms || 1500);
    if (!t) return null;
    if (t.op === 0x8) return { type: 'ferme' };
    if (t.op !== 0x1) continue;
    let m; try { m = JSON.parse(t.charge.toString('utf8')); } catch (e) { continue; }
    if (!type || m.type === type || m.type === 'erreur') return m;
  }
  return null;
}
async function rejoindre(c, code) { c.json({ type: 'rejoindre', code: code, jeu: 'morpion', nom: 'X' }); return attendre(c, 'salon'); }

(async () => {
  const srv = spawn(process.execPath, [path.resolve(__dirname, '../../../jeux-serveur/serveur.js')], { env: Object.assign({}, process.env, { JEUX_PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res) => { let j = ''; srv.stdout.on('data', (d) => { j += d; if (/l'écoute/.test(j)) res(); }); });
  const ECOLE = '10.7.7.7';

  /* Une élève a une partie en cours, puis perd sa connexion. */
  const eleve = await connecter(PORT, '127.0.0.1', ip(ECOLE));
  eleve.json({ type: 'creer', jeu: 'morpion', nom: 'Élève' });
  const sien = await attendre(eleve, 'salon');
  eleve.fin();
  /* Un ami, ailleurs, ouvre un salon et dicte son code à quelqu'un de l'école. */
  const ami = await connecter(PORT, '127.0.0.1', ip('10.8.8.8'));
  ami.json({ type: 'creer', jeu: 'morpion', nom: 'Ami' });
  const salonAmi = await attendre(ami, 'salon');

  /* 21 codes faux depuis l'école, sept connexions de trois essais : les 20
     premiers sont examinés, le 21e trouve le seau vide. */
  let examines = 0, vide = null; const t0vide = Date.now();
  for (let n = 0; n < 7; n++) {
    const cx = await connecter(PORT, '127.0.0.1', ip(ECOLE));
    for (let k = 0; k < 3; k++) { const r = await rejoindre(cx, 'Z' + String(10000 + n * 3 + k).slice(1)); if (r && r.code === 'SALON_INCONNU') examines++; else vide = r; }
    cx.fin();
  }
  dire(examines === 20 && vide && vide.code === 'TROP_DE_TENTATIVES', '21 codes faux envoyés depuis l’adresse partagée : ' + examines + ' examinés, puis seau vide (' + (vide && vide.code) + ')');

  /* 1. la reprise d'une partie avec un jeton valide passe toujours */
  let cx = await connecter(PORT, '127.0.0.1', ip(ECOLE));
  cx.json({ type: 'reprendre', code: sien.code, jeton: sien.jeton, jeu: 'morpion' });
  let r = await attendre(cx, 'salon');
  dire(r && r.type === 'salon' && r.place === sien.place, 'S2 — reprise avec un jeton valide : acceptée (' + (r && (r.code && r.type === 'erreur' ? r.code : r.type)) + ')');
  cx.fin();

  /* 2. une reprise avec un jeton faux ne renseigne pas et n'entre pas */
  cx = await connecter(PORT, '127.0.0.1', ip(ECOLE));
  cx.json({ type: 'reprendre', code: sien.code, jeton: 'faux', jeu: 'morpion' });
  r = await attendre(cx, 'salon');
  dire(r && r.type === 'erreur' && r.code === 'REPRISE_IMPOSSIBLE', 'S2 — reprise avec un jeton faux, seau vide : refusée sans dire si le salon existe (' + (r && r.code) + ')');
  cx.fin();

  /* 3. un bon code est accepté en moins de deux secondes */
  await pause(1100);
  cx = await connecter(PORT, '127.0.0.1', ip(ECOLE));
  const t0 = Date.now(); let entre = null;
  while (Date.now() - t0 < 4000) {
    r = await rejoindre(cx, salonAmi.code);
    if (r && r.type === 'salon') { entre = Date.now() - t0; break; }
    await pause(250);
  }
  dire(entre !== null && entre < 2000, 'S2 — bon code depuis l’adresse partagée : accepté en ' + (entre === null ? 'jamais (' + (r && r.code) + ')' : entre + ' ms'));
  cx.json({ type: 'quitter' }); await attendre(cx, 'parti');
  cx.fin();

  /* 4. le balayage reste borné : en deux secondes de rafale, une poignée de codes examinés au plus */
  await pause(1100);
  const liens = [];
  for (let n = 0; n < 5; n++) liens.push(await connecter(PORT, '127.0.0.1', ip(ECOLE)));
  examines = 0; let ecartes = 0; const fin = Date.now() + 2000; let k = 0;
  while (Date.now() < fin) {
    const c = liens[k % liens.length];
    r = await rejoindre(c, 'Y' + String(1000 + (k++ % 900)).slice(1));
    if (r && r.code === 'SALON_INCONNU') examines++;
    else if (r && r.code === 'TROP_DE_TENTATIVES') ecartes++;
    else if (r && r.type === 'ferme') liens[(k - 1) % liens.length] = await connecter(PORT, '127.0.0.1', ip(ECOLE));
  }
  liens.forEach((c) => { try { c.fin(); } catch (e) {} });
  /* un jeton par seconde depuis que le seau s'est vidé, pas davantage */
  const permis = Math.ceil((Date.now() - t0vide) / 1000) + 1;
  dire(examines <= permis && ecartes > 20, 'S2 — seau vide, rafale de deux secondes sur cinq connexions : ' + examines + ' codes examinés (au plus ' + permis + ', un par seconde depuis le seau vide), ' + ecartes + ' écartés sans examen');

  /* 5. un autre réseau n'est pas touché */
  cx = await connecter(PORT, '127.0.0.1', ip('10.9.9.9'));
  r = await rejoindre(cx, salonAmi.code);
  dire(r && r.type === 'salon', 'un autre réseau rejoint sans attendre');
  cx.fin(); ami.fin();

  srv.kill('SIGTERM');
  console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
  process.exit(ko ? 1 : 0);
})();
