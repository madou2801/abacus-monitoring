/*
 * Bataille navale côté serveur : un joueur part pendant le placement, un
 * autre prend sa place. Le remplaçant ne doit rien hériter.
 *
 *   node jeux-qualite/tests/serveur/bataille-depart.js
 *
 * Demande un serveur de jeu à l'écoute (JEUX_ESSAI_PORT, 3860 par défaut).
 */
const { connecter } = require('../outils/ws');
const PORT = Number(process.argv[2] || process.env.JEUX_ESSAI_PORT || 3860);
let ko = 0;
const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
const attendre = async (c, predicat, ms = 2000, max = 14) => {
  for (let i = 0; i < max; i++) {
    const t = await c.prochaine(ms);
    if (!t) return null;
    if (t.op !== 0x1) continue;
    let m; try { m = JSON.parse(t.charge.toString('utf8')); } catch (e) { continue; }
    if (predicat(m)) return m;
  }
  return null;
};
const HAUT = [
  { cle: 'porte-avions', depart: 0, sens: 'h' }, { cle: 'croiseur', depart: 10, sens: 'h' },
  { cle: 'contre-torpilleur', depart: 20, sens: 'h' }, { cle: 'sous-marin', depart: 30, sens: 'h' },
  { cle: 'torpilleur', depart: 40, sens: 'h' }
];
const BAS = [
  { cle: 'porte-avions', depart: 95, sens: 'h' }, { cle: 'croiseur', depart: 85, sens: 'h' },
  { cle: 'contre-torpilleur', depart: 75, sens: 'h' }, { cle: 'sous-marin', depart: 65, sens: 'h' },
  { cle: 'torpilleur', depart: 55, sens: 'h' }
];
const etatDe = (m) => m && (m.etat || m.partie || m);

async function scenario(nom, bAussi) {
  const a = await connecter(PORT);
  a.json({ type: 'creer', jeu: 'bataille', options: { mer: '10' }, nom: 'Alice' });
  const salon = await attendre(a, (m) => m.type === 'salon');
  const b = await connecter(PORT);
  b.json({ type: 'rejoindre', code: salon.code, jeu: 'bataille', nom: 'Bob' });
  await attendre(b, (m) => m.type === 'salon');
  let vueA = await attendre(a, (m) => m.type === 'etat' && m.joueurs && m.joueurs.length === 2);
  const mancheAvant = vueA && vueA.manche;

  a.json({ type: 'coup', coup: { flotte: HAUT }, manche: mancheAvant });
  await attendre(a, (m) => m.type === 'etat' && etatDe(m).maFlotte);
  if (bAussi) { b.json({ type: 'coup', coup: { flotte: BAS }, manche: mancheAvant }); await attendre(b, (m) => m.type === 'etat' && etatDe(m).maFlotte); }

  a.json({ type: 'quitter' });
  await attendre(a, (m) => m.type === 'parti');

  const c = await connecter(PORT);
  c.json({ type: 'rejoindre', code: salon.code, jeu: 'bataille', nom: 'Chloé' });
  const salonC = await attendre(c, (m) => m.type === 'salon');
  const vueC = await attendre(c, (m) => m.type === 'etat');
  const e = etatDe(vueC) || {};
  const place = salonC && salonC.place;
  dire(!!vueC && e.maFlotte === null, nom + ' — la remplaçante ne reçoit aucune flotte (reçu ' + JSON.stringify(e.maFlotte).slice(0, 60) + ')');
  dire(!!vueC && e.pret && e.pret[place] === false, nom + ' — sa place n’est pas marquée prête (pret = ' + JSON.stringify(e.pret) + ', place ' + place + ')');

  c.json({ type: 'coup', coup: { flotte: BAS }, manche: vueC && vueC.manche });
  const apres = await attendre(c, (m) => m.type === 'etat' || m.type === 'erreur');
  dire(apres && apres.type === 'etat' && Array.isArray(etatDe(apres).maFlotte), nom + ' — sa propre flotte est acceptée (' + (apres && (apres.type === 'erreur' ? apres.message : 'état') ) + ')');
  [a, b, c].forEach((x) => { try { x.fermer(); } catch (err) {} });
}

(async () => {
  await scenario('A place puis part', false);
  await scenario('A et B placent, A part', true);
  console.log(ko ? 'BANC EN ÉCHEC (' + ko + ')' : 'tout passe');
  process.exit(ko ? 1 : 0);
})();
