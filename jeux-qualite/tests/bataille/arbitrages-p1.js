/*
 * Bataille navale — point 1 : pages gardées en cache face à un serveur d'une
 * autre version. Matrice ancien/nouveau client × ancien/nouveau serveur, plus
 * un serveur « d'après » (protocole 3) pour la réaction du nouveau client.
 *
 *   node jeux-qualite/tests/bataille/arbitrages-p1.js     (ports 3913, 3914, 3915)
 *
 * Ancien client : `git show 7749f73:bataille/index.html`, servi tel quel.
 * Serveurs : SIMULÉS (arbitrages-outils.js), protocole 1 (comme 7749f73) et 2.
 * Critère commun : aucun échec muet. Après chaque geste, la page est soit dans
 * un salon, soit devant un panneau qui dit ce qui se passe (jamais le seul
 * « Connexion au serveur… », jamais rien).
 *
 * Les lignes « info » décrivent l'ancien client : elles ne comptent pas comme
 * contrôles (on ne corrige pas une page déjà en cache), sauf l'échec muet.
 */
'use strict';
const O = require('./revue5-outils');
const F = require('./arbitrages-outils');

O.executer(async (nav, c, menage) => {
  const ancien = F.ancienneVersion();
  const err = [];
  const S = {};
  for (const [nom, port, prot] of [['P2', 3913, 2], ['P1', 3914, 1]]) {
    S[nom] = await F.fauxServeur(port, { protocole: prot });
    S[nom].page('/ancien/', ancien);
    menage.push(() => S[nom].fermer());
  }
  const url = (srv, client) => 'http://127.0.0.1:' + srv.port + (client === 'ancien' ? '/ancien/' : '/bataille/');

  /* Ce que la page montre au joueur, 1,5 s après son geste. */
  const issue = async (page) => {
    await page.waitForTimeout(1500);
    return page.evaluate(() => {
      const t = (id) => { const n = document.getElementById(id); return n ? n.textContent.trim() : ''; };
      let place = null;
      try { place = JSON.parse(localStorage.getItem('bataille.salon')); } catch (e) {}
      const note = document.getElementById('noteServeur');
      const pan = !document.getElementById('panneau').hidden;
      const boutons = Array.prototype.filter.call(document.querySelectorAll('#panneau .panneau-actions button'), (b) => !b.hidden).map((b) => b.textContent.trim());
      return { mode: window.__bataille.etat().mode, panneau: pan, titre: pan ? t('panTitre') : '', texte: pan ? t('panTexte') : '',
               boutons: pan ? boutons : [], code: document.querySelector('.code-salon') && pan ? t('panCorps').slice(0, 8) : '',
               place: place && place.code, note: note && !note.hidden ? note.textContent.trim() : '' };
    });
  };
  const muet = (r) => !r.place && (!r.panneau || !r.texte || /^Connexion au serveur/.test(r.texte));
  const dit = (r) => (r.panneau ? '« ' + r.titre + ' » / « ' + r.texte.slice(0, 90) + ' » ' + JSON.stringify(r.boutons) : 'pas de panneau') +
    ', place ' + r.place + (r.note ? ', note « ' + r.note + ' »' : '');
  const info = (t) => console.log('info  ' + t);

  for (const client of ['nouveau', 'ancien']) {
    for (const nomSrv of ['P2', 'P1']) {
      const srv = S[nomSrv], cas = client + ' client × serveur ' + nomSrv;
      /* Création */
      const A = await O.ouvrir(nav, url(srv, client), null, err);
      await O.passerEnLigne(A);
      await A.getByRole('button', { name: 'Créer un salon' }).click();
      const rA = await issue(A);
      /* Rejoindre avec le code obtenu (ou un code inventé si la création a échoué) */
      const B = await O.ouvrir(nav, url(srv, client), null, err);
      await O.passerEnLigne(B);
      await B.fill('#champCode', rA.place || 'QWER');
      await B.getByRole('button', { name: 'Rejoindre' }).click();
      const rB = await issue(B);
      /* Reprise au chargement d'une place gardée d'avant la mise à jour */
      const s = srv.salonTout(nomSrv === 'P2' ? 'RPRS23' : 'RPRS');
      s.joueurs.push({ place: 1, nom: 'Ancien', jeton: 'j'.repeat(32), conn: null });
      const ctx = await nav.newContext();
      await ctx.addInitScript((code) => { if (!sessionStorage.getItem('fait')) { sessionStorage.setItem('fait', '1'); localStorage.setItem('bataille.salon', JSON.stringify({ code, place: 1, jeton: 'j'.repeat(32) })); } }, s.code);
      const C = await O.ouvrir(nav, url(srv, client), null, err, ctx);
      const rC = await issue(C);

      const ligne = (r) => (muet(r) ? 'ÉCHEC MUET ' : '') + dit(r);
      if (client === 'nouveau' && nomSrv === 'P2') {
        c.dire(rA.place && rA.place.length === 6 && !rA.note && /attente/i.test(rA.titre), 'P1a ' + cas + ', créer : ' + ligne(rA));
        c.dire(rB.place === rA.place && !rB.panneau && !rB.note, 'P1b ' + cas + ', rejoindre : ' + ligne(rB));
        c.dire(rC.place === s.code && /attente/i.test(rC.titre) && !rC.note, 'P1c ' + cas + ', reprise au chargement : ' + ligne(rC));
      } else if (client === 'nouveau') {
        const NOTE = 'Le serveur de jeu n’est pas encore à jour.';
        c.dire(rA.place && rA.place.length === 4 && rA.note === NOTE, 'P1d ' + cas + ', créer : ' + ligne(rA));
        c.dire(rB.place === rA.place && !rB.panneau && rB.note === NOTE, 'P1e ' + cas + ', rejoindre : ' + ligne(rB));
        c.dire(rC.place === s.code && rC.note === NOTE, 'P1f ' + cas + ', reprise au chargement : ' + ligne(rC));
        /* De retour au jeu local, la note disparaît. */
        await B.selectOption('#selMode', 'ia');
        const n = await B.evaluate(() => { const e = document.getElementById('noteServeur'); return !!e && !e.hidden; });
        c.dire(!n, 'P1g la note disparaît hors du jeu à distance (' + (n ? 'encore visible' : 'masquée') + ')');
      } else {
        info(cas + ', créer : ' + ligne(rA));
        info(cas + ', rejoindre : ' + ligne(rB));
        info(cas + ', reprise au chargement : ' + ligne(rC));
        c.dire(!muet(rA) && !muet(rB) && !muet(rC), 'P1' + (nomSrv === 'P2' ? 'h' : 'i') + ' ' + cas + ' : aucun échec muet sur créer, rejoindre, reprise');
      }
      for (const p of [A, B, C]) { try { await p.selectOption('#selMode', 'ia', { timeout: 1000 }); } catch (e) {} }
      await ctx.close();
    }
  }

  /* L'ancien client face à un code à 6 caractères (nouveau serveur) : saisie et lien. */
  {
    const s = S.P2.salonTout('ZX8KQ4');
    const D = await O.ouvrir(nav, url(S.P2, 'ancien'), null, err);
    await O.passerEnLigne(D);
    await D.fill('#champCode', 'ZX8KQ4');
    const v = await D.evaluate(() => document.getElementById('champCode').value);
    info('ancien client, saisie d’un code à 6 caractères : le champ garde « ' + v + ' » (maxlength 4)');
    const E = await O.ouvrir(nav, url(S.P2, 'ancien') + '?salon=ZX8KQ4', null, err);
    const r = await issue(E);
    info('ancien client, lien ?salon=ZX8KQ4 : mode ' + r.mode + ', ' + dit(r) + ', joueurs dans le salon : ' + s.joueurs.length +
      (r.mode !== 'ligne' && !r.panneau ? ' — ÉCHEC MUET de l’ancien client (le lien est ignoré, la page ouvre le jeu local)' : ''));
  }

  /* Serveur d'après (protocole 3), sur localhost pour le service worker. */
  const P3 = await F.fauxServeur(3915, { protocole: 3, minimum: 3 }, '127.0.0.1');
  menage.push(() => P3.fermer());
  const U3 = 'http://localhost:3915/bataille/';
  {
    const ctx = await nav.newContext();
    const G = await O.ouvrir(nav, U3, null, err, ctx);
    await G.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.getRegistration().then((r) => !!(r && r.active)), null, { timeout: 8000 }).catch(() => {});
    const swAvant = P3.requetesSw();
    await O.passerEnLigne(G);
    await G.getByRole('button', { name: 'Créer un salon' }).click();
    const r = await issue(G);
    const swApres = P3.requetesSw();
    const recus = P3.recus.length;
    c.dire(r.titre === 'Une nouvelle version est disponible' && /rechargez/i.test(r.texte) && r.boutons[0] === 'Recharger',
      'P1j nouveau client, MISE_A_JOUR reçu : ' + dit(r));
    c.dire(swApres > swAvant, 'P1k registration.update() demandé : sw.js demandé ' + swAvant + ' puis ' + swApres + ' fois');
    /* Ni la page revenue au premier plan ni le réseau revenu ne relancent rien. */
    await G.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
    await G.waitForTimeout(1600);
    c.dire(P3.recus.length === recus, 'P1l après MISE_A_JOUR, aucun nouvel essai de soi-même : ' + (P3.recus.length - recus) + ' message(s) de plus');
    const nav0 = await G.evaluate(() => performance.getEntriesByType('navigation').length && performance.timeOrigin);
    await Promise.all([G.waitForNavigation({ timeout: 5000 }).catch(() => null), G.getByRole('button', { name: 'Recharger' }).click()]);
    await G.waitForFunction(() => window.__bataille);
    const nav1 = await G.evaluate(() => performance.timeOrigin);
    c.dire(nav1 !== nav0, 'P1m « Recharger » recharge la page');
    await ctx.close();
  }
  {
    /* Serveur d'après qui accepte encore le protocole 2 : l'état annonce 3. */
    P3.regler({ minimum: 2 });
    const H = await O.ouvrir(nav, U3, null, err);
    await O.passerEnLigne(H);
    await H.getByRole('button', { name: 'Créer un salon' }).click();
    const r = await issue(H);
    /* D3 : en acceptant la page, le serveur plus récent l'a jugée compatible :
       on joue, une note propose de recharger. (Avant D3 : panneau bloquant.) */
    c.dire(/attente/i.test(r.titre) && /nouvelle version du jeu est disponible/i.test(r.note) && !!r.place,
      'P1n nouveau client, état d’un serveur de protocole 3 qui accepte la page : ' + dit(r));
  }
  c.dire(err.length === 0, 'P1o aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
