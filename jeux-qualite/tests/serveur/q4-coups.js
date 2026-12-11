/*
 * Coups numérotés : chaque « coup » porte numero = nombre de coups connus de
 * la page ; le serveur refuse (PERIME, sans pénalité) un numero différent de
 * etat.coups.length. Un coup renvoyé — même après une reprise — n'est donc
 * appliqué qu'une fois. Un coup sans numero reste accepté. À la bataille, la
 * pose de flotte n'est pas un coup numéroté.
 *
 *   node jeux-qualite/tests/serveur/q4-coups.js
 *
 * Lance sa propre instance du serveur (port 3948).
 */
const { connecter, lancer, arreter, attendre, pause, compteur } = require('./ws2');
const PORT = 3948;
const { dire, finir } = compteur();
const ip = (a) => ({ 'X-Real-IP': a });
const repond = (c) => attendre(c, (m) => m.type === 'etat' || m.type === 'erreur');
/* Les états diffusés à l'adversaire (et à chaque arrivée ou départ) restent en
   file : on vide la file avant chaque coup, pour lire la réponse à CE coup. */
async function jouer(c, m) { await pause(60); c.recues.splice(0); c.json(Object.assign({ type: 'coup' }, m)); return repond(c); }

async function paire(jeu, options) {
  const a = await connecter(PORT, '127.0.0.1', ip('10.1.0.1'));
  a.json({ type: 'creer', jeu, options, nom: 'A' });
  const sa = await attendre(a, 'salon');
  const b = await connecter(PORT, '127.0.0.1', ip('10.1.0.2'));
  b.json({ type: 'rejoindre', jeu, code: sa.code, nom: 'B' });
  const sb = await attendre(b, 'salon');
  const e = await attendre(a, (m) => m.type === 'etat' && m.joueurs[1].present);
  await attendre(b, 'etat');
  const [premier, second] = e.partie.trait === sa.place ? [a, b] : [b, a];
  return { a, b, sa, sb, premier, second, manche: e.manche };
}

(async () => {
  const srv = await lancer(PORT, {});

  /* ---- morpion : renvoi immédiat ---- */
  let p = await paire('morpion', { grille: '3' });
  p.premier.json({ type: 'coup', coup: 4, numero: 0 });
  let r = await repond(p.premier); await repond(p.second);
  dire(r && r.type === 'etat' && r.partie.coups === 1, 'morpion — coup numéro 0 appliqué (coups = ' + (r && r.partie && r.partie.coups) + ')');
  
  r = await jouer(p.premier, { coup: 4, numero: 0 });
  dire(r && r.code === 'PERIME', 'morpion — le même coup renvoyé (numéro 0) est refusé : ' + (r && (r.code || r.type)));
  
  r = await jouer(p.second, { coup: 0, numero: 5 });
  dire(r && r.code === 'PERIME', 'morpion — un numéro d’avance est refusé : ' + (r && (r.type === 'etat' ? 'appliqué' : r.code)));
  
  r = await jouer(p.second, { coup: 0, numero: '1' });
  dire(r && r.code === 'PERIME', 'morpion — un numéro en chaîne (« 1 ») est refusé : ' + (r && (r.code || r.type)));
  
  r = await jouer(p.second, { coup: 0, numero: 1 });
  dire(r && r.type === 'etat' && r.partie.coups === 2 && r.partie.cases[0] !== 0, 'morpion — sans pénalité : le bon numéro passe ensuite (coups = ' + (r && r.partie && r.partie.coups) + ')');
  await repond(p.premier);

  /* ---- morpion : renvoi après reprise ---- */
  p.premier.json({ type: 'coup', coup: 8, numero: 2 });
  await repond(p.premier); await repond(p.second);
  p.premier.fin();                                         /* coupure juste après le coup */
  const jeton = p.premier === p.a ? p.sa : p.sb;
  const neuve = await connecter(PORT, '127.0.0.1', ip('10.1.0.3'));
  neuve.json({ type: 'reprendre', jeu: 'morpion', code: p.sa.code, jeton: jeton.jeton });
  await attendre(neuve, 'salon');
  const apresReprise = await attendre(neuve, 'etat');
            /* la page renvoie le coup resté sans réponse */
  r = await jouer(neuve, { coup: 8, numero: 2 });
  dire(apresReprise && apresReprise.partie.coups === 3 && r && r.code === 'PERIME', 'morpion — après reprise, le coup renvoyé n’est pas rejoué : ' + (r && (r.code || r.type)) + ', l’état montrait déjà ' + (apresReprise && apresReprise.partie.coups) + ' coups');
        /* l'adversaire, en retard d'un état */
  r = await jouer(p.second, { coup: 2, numero: 2 });
  dire(r && r.code === 'PERIME', 'morpion — un coup qui ignore le dernier coup adverse est refusé : ' + (r && (r.type === 'etat' ? 'appliqué' : r.code)));
  
  r = await jouer(p.second, { coup: 2 });
  dire(r && r.type === 'etat' && r.partie.coups === 4, 'morpion — un coup sans numéro reste accepté (coups = ' + (r && r.partie && r.partie.coups) + ')');
  [p.a, p.b, neuve].forEach((x) => x.fin());

  /* ---- puissance 4 ---- */
  p = await paire('puissance4', { grille: '7x6' });
  await jouer(p.premier, { coup: 3, numero: 0 }); await repond(p.second);
  
  r = await jouer(p.premier, { coup: 3, numero: 0 });
  const s2 = await jouer(p.second, { coup: 3, numero: 1 });
  dire(r && r.code === 'PERIME' && s2 && s2.type === 'etat' && s2.partie.coups === 2 && s2.partie.cases.filter(Boolean).length === 2,
    'puissance 4 — le jeton renvoyé n’est pas posé deux fois (' + (r && r.code) + ', ' + (s2 && s2.partie && s2.partie.cases.filter(Boolean).length) + ' jetons)');
  /* le cas dangereux : le renvoi arrive quand c'est de nouveau son tour */
  await jouer(p.premier, { coup: 5, numero: 2 }); await repond(p.second);
  await jouer(p.second, { coup: 6, numero: 3 }); await repond(p.premier);
      /* renvoi tardif du coup numéro 2, c'est son tour */
  r = await jouer(p.premier, { coup: 5, numero: 2 });
  dire(r && r.code === 'PERIME', 'puissance 4 — renvoi tardif d’un coup déjà joué, arrivé quand c’est de nouveau son tour : refusé (' + (r && (r.type === 'etat' ? 'appliqué, coups = ' + r.partie.coups : r.code)) + ')');
  [p.a, p.b].forEach((x) => x.fin());

  /* ---- bataille : la flotte n'est pas numérotée, les tirs le sont ---- */
  const HAUT = [{ cle: 'porte-avions', depart: 0, sens: 'h' }, { cle: 'croiseur', depart: 10, sens: 'h' }, { cle: 'contre-torpilleur', depart: 20, sens: 'h' }, { cle: 'sous-marin', depart: 30, sens: 'h' }, { cle: 'torpilleur', depart: 40, sens: 'h' }];
  p = await paire('bataille', { mer: '10' });
  
  const fa = await jouer(p.a, { coup: { flotte: HAUT }, numero: 7 }); await repond(p.b);
  
  const fb = await jouer(p.b, { coup: { flotte: HAUT } }); await repond(p.a);
  dire(fa && fa.type === 'etat' && fb && fb.type === 'etat' && fb.partie.phase === 'bataille', 'bataille — la pose de flotte passe avec un numéro quelconque ou sans (' + (fa && (fa.code || fa.type)) + ', ' + (fb && (fb.code || fb.type)) + ')');
  
  r = await jouer(p.premier, { coup: 99, numero: 0 }); await repond(p.second);
  
  const r2 = await jouer(p.premier, { coup: 99, numero: 0 });
  dire(r && r.type === 'etat' && r.partie.coups === 1 && r2 && r2.code === 'PERIME', 'bataille — un tir renvoyé n’est appliqué qu’une fois (' + (r2 && (r2.code || r2.type)) + ')');
  [p.a, p.b].forEach((x) => x.fin());

  await arreter(srv, 'SIGKILL');
  finir();
})().catch((e) => { console.error('BANC EN ÉCHEC : ' + (e && e.stack || e)); process.exit(2); });
