/*
 * Serveur — salons, cloisonnement entre jeux, reprise, arbitrage du morpion, départ volontaire.
 *
 *   node jeux-qualite/tests/serveur/salons.js
 *
 * Demande un serveur de jeu à l'écoute : le lanceur tout.js s'en charge ;
 * à la main, JEUX_PORT=3860 node jeux-serveur/serveur.js dans un autre terminal.
 */
/* Banc serveur : cloisonnement des jeux, codes d'erreur, limite de tentatives,
   et non-regression d'une partie complete. */
const { connecter } = require('./ws2');
const PORT = Number(process.argv[2] || process.env.JEUX_ESSAI_PORT || 3860);
let ko = 0;
const dire = (ok, texte) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + texte); };

const attendre = async (c, predicat, ms = 2000, max = 12) => {
  for (let i = 0; i < max; i++) {
    const t = await c.prochaine(ms);
    if (!t) return null;
    if (t.op === 0x8) return { ferme: true, code: t.charge.length >= 2 ? t.charge.readUInt16BE(0) : null };
    if (t.op !== 0x1) continue;
    let m; try { m = JSON.parse(t.charge.toString('utf8')); } catch (e) { continue; }
    if (predicat(m)) return m;
  }
  return null;
};

(async () => {
  /* ---------- 1. cloisonnement : rejoindre un salon de morpion depuis le P4 ---------- */
  {
    const a = await connecter(PORT);
    a.json({ type: 'creer', jeu: 'morpion', options: { grille: '3' }, nom: 'Alice' });
    const salon = await attendre(a, (m) => m.type === 'salon');
    dire(salon && salon.code, '1a salon de morpion cree : code ' + (salon && salon.code));

    const b = await connecter(PORT);
    b.json({ type: 'rejoindre', jeu: 'puissance4', code: salon.code, nom: 'Bob' });
    const refus = await attendre(b, (m) => m.type === 'erreur');
    dire(refus && refus.code === 'JEU_INCOMPATIBLE',
      '1b le P4 est refuse sur un salon de morpion : ' + JSON.stringify(refus));

    /* et le meme jeu passe toujours */
    const c = await connecter(PORT);
    c.json({ type: 'rejoindre', jeu: 'morpion', code: salon.code, nom: 'Chloe' });
    const ok = await attendre(c, (m) => m.type === 'salon');
    dire(ok && ok.place === 2, '1c le morpion rejoint normalement : place ' + (ok && ok.place));
    a.fin(); b.fin(); c.fin();
  }

  /* ---------- 2. codes d'erreur sur reprise ---------- */
  {
    const a = await connecter(PORT);
    a.json({ type: 'reprendre', jeu: 'morpion', code: 'ZZZZZZ', jeton: 'x' });
    const m1 = await attendre(a, (m) => m.type === 'erreur');
    dire(m1 && m1.code === 'REPRISE_IMPOSSIBLE', '2a salon inexistant -> ' + JSON.stringify(m1 && m1.code));

    a.json({ type: 'creer', jeu: 'morpion', options: { grille: '3' }, nom: 'A' });
    const s = await attendre(a, (m) => m.type === 'salon');
    const b = await connecter(PORT);
    b.json({ type: 'reprendre', jeu: 'morpion', code: s.code, jeton: 'faux' });
    const m2 = await attendre(b, (m) => m.type === 'erreur');
    dire(m2 && m2.code === 'REPRISE_IMPOSSIBLE', '2b jeton inconnu -> ' + JSON.stringify(m2 && m2.code));
    a.fin(); b.fin();
  }

  /* ---------- 3. limite de tentatives de code (seau de la connexion, Q9) ---------- */
  {
    const a = await connecter(PORT);
    const recus = [];
    for (let i = 0; i < 5; i++) {
      a.json({ type: 'rejoindre', jeu: 'morpion', code: 'AAAA' + String(i).padStart(2, '0'), nom: 'X' });
      const m = await attendre(a, (m) => m.type === 'erreur' || m.ferme, 900, 4);
      recus.push(m && (m.ferme ? 'ferme' : m.code));
    }
    dire(recus.slice(0, 3).every((c) => c === 'SALON_INCONNU') && recus.slice(3).every((c) => c === 'TROP_DE_TENTATIVES'),
      '3 trois codes faux examines, les suivants refuses sans examen, sans coupure : ' + recus.join(' '));
    a.fin();
  }

  /* ---------- 4. non-regression : une partie de morpion complete ---------- */
  {
    const a = await connecter(PORT);
    a.json({ type: 'creer', jeu: 'morpion', options: { grille: '3' }, nom: 'Alice' });
    const s = await attendre(a, (m) => m.type === 'salon');
    const b = await connecter(PORT);
    b.json({ type: 'rejoindre', jeu: 'morpion', code: s.code, nom: 'Bob' });
    await attendre(b, (m) => m.type === 'salon');
    await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].nom === 'Bob');

    const coups = [[a, 0], [b, 3], [a, 1], [b, 4], [a, 2]];
    let dernier = null;
    /* D2 : chaque coup porte sa manche et son numéro (coups déjà joués). */
    for (const [k, [qui, c]] of coups.entries()) {
      qui.json({ type: 'coup', coup: c, manche: 1, numero: k });
      dernier = await attendre(a, (m) => m.type === 'etat' && m.partie.cases[c] !== 0);
      if (!dernier) break;
    }
    dire(dernier && dernier.partie.fini === 1 && dernier.score[1] === 1 &&
         dernier.partie.ligne.length === 3,
      '4a Alice gagne : fini=' + (dernier && dernier.partie.fini) + ' score=' +
      JSON.stringify(dernier && dernier.score) + ' ligne=' + JSON.stringify(dernier && dernier.partie.ligne));

    a.json({ type: 'nouvelle', manche: 1 });
    const suite = await attendre(a, (m) => m.type === 'etat' && m.manche === 2);
    dire(suite && suite.partie.coups === 0 && suite.partie.trait === 2,
      '4b manche 2 ouverte par le perdant : trait=' + (suite && suite.partie.trait));

    /* coup hors tour et coup mal type */
    a.json({ type: 'coup', coup: 5, manche: 2, numero: 0 });
    const horsTour = await attendre(a, (m) => m.type === 'erreur');
    dire(!!horsTour, '4c coup hors tour refuse : ' + JSON.stringify(horsTour && horsTour.message));
    b.json({ type: 'coup', coup: '4', manche: 2, numero: 0 });
    const malType = await attendre(b, (m) => m.type === 'erreur');
    dire(!!malType, '4d coup en chaine refuse : ' + JSON.stringify(malType && malType.message));
    a.fin(); b.fin();
  }

  /* ---------- 5. quitter puis fermer : le serveur reste sain ---------- */
  {
    const a = await connecter(PORT);
    a.json({ type: 'creer', jeu: 'puissance4', options: { grille: '7x6' }, nom: 'A' });
    const s = await attendre(a, (m) => m.type === 'salon');
    a.json({ type: 'quitter' });
    const parti = await attendre(a, (m) => m.type === 'parti');
    a.fin();
    const b = await connecter(PORT);
    b.json({ type: 'creer', jeu: 'puissance4', options: { grille: '7x6' }, nom: 'B' });
    const s2 = await attendre(b, (m) => m.type === 'salon');
    dire(!!parti && !!s2, '5 depart volontaire puis nouveau salon : ' + (s2 && s2.code));
    b.fin();
  }

  console.log(ko ? ko + ' echec(s)' : 'banc serveur : tout passe');
  process.exit(ko ? 1 : 0);
})();
