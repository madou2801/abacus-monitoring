/*
 * Mise en page — revue n° 5, constats E1, E2 et E3, pour les huit jeux sans serveur
 * (solitaire, taquin, taupes, memory, dames, échecs, mots, awale).
 *
 *   node jeux-qualite/tests/ecrans/mise-en-page.js <jeu> [e1] [e2] [e3] [--detail]
 *   node jeux-qualite/tests/ecrans/mise-en-page.js tous
 *
 * Sans e1/e2/e3, les trois séries sont jouées. Chaque configuration du jeu
 * (plateau, taille de grille, mode, nombre de joueurs, niveau) est mesurée.
 *
 *   E1  téléphone debout, 320 × 568 et 360 × 640 : pas de défilement horizontal
 *       (scrollWidth === innerWidth) et rien ne dépasse du bord droit.
 *   E2  téléphone couché, 740 × 360 (et 568 × 320, 667 × 375, 844 × 390,
 *       932 × 430) : le bas du plateau tient dans la fenêtre, sans défilement
 *       horizontal, le plateau garde une taille jouable et aucune commande ne
 *       le recouvre.
 *   E3  tablette couchée, 1024 × 768 : la page en partie ne défile pas
 *       (scrollHeight <= innerHeight). Portable, 1366 × 650 : le plateau entier
 *       est au-dessus du pli.
 *
 * Les téléphones et la tablette sont mesurés au doigt (pointer: coarse, les
 * commandes y font 46 px de haut), la tablette et le portable aussi à la souris.
 *
 * Polices : les pages demandent Archivo et Bricolage Grotesque à Google Fonts.
 * Le banc attend leur chargement avant de mesurer et dit, à la fin, avec
 * quelles polices il a mesuré. Avec --repli il coupe ces requêtes et mesure
 * avec les polices de repli (le cas d'un appareil hors ligne) : les deux
 * passes doivent être vertes.
 */
const path = require('path');
const { chromium } = require('playwright');

const RACINE = path.resolve(__dirname, '../../..');
const DETAIL = process.argv.includes('--detail');
const REPLI = process.argv.includes('--repli');

/* ---------- les jeux : leur plateau, leurs configurations ---------- */

const choisir = async (page, sel, valeur) => { await page.selectOption(sel, valeur); };
const valeurs = (page, sel) => page.evaluate((s) => [].map.call(document.querySelectorAll(s + ' option'), (o) => o.value), sel);

const JEUX = {
  solitaire: {
    crochet: '__solitaire', plateau: '.board-wrap', forme: 'carre',
    configs: async () => {
      const out = [];
      for (const v of ['octogone', 'croix', 'triangle', 'petit', 'decouverte']) {
        for (const m of ['libre', 'chrono', 'defi']) {
          for (const r of ['libre', 'pro']) out.push({ nom: v + ' / ' + m + ' / rythme ' + r, v, m, r });
        }
      }
      /* le formulaire du défi et le panneau « Au tour de… » remplacent le plateau : largeur seulement */
      out.push({ nom: 'défi, formulaire à quatre joueurs', v: 'octogone', m: 'formulaire', r: 'libre', seulement: ['e1'] });
      out.push({ nom: 'défi, panneau « Au tour de »', v: 'octogone', m: 'attente', r: 'libre', seulement: ['e1'] });
      return out;
    },
    appliquer: async (page, c) => {
      await choisir(page, '#variantSel', c.v);
      await choisir(page, '#paceSel', c.r);
      if (c.m === 'formulaire' || c.m === 'attente') {
        await choisir(page, '#modeSel', 'defi');
        await choisir(page, '#defiNombre', '4');
        if (c.m === 'attente') await page.evaluate(() => document.getElementById('panBtn').click());
      } else if (c.m === 'defi') {
        await choisir(page, '#modeSel', 'defi');
        await choisir(page, '#defiPlateau', c.v);
        await page.evaluate(() => document.getElementById('panBtn').click());     /* « Lancer le défi » */
        await page.evaluate(() => document.getElementById('panBtn').click());     /* « Commencer » */
      } else {
        await choisir(page, '#modeSel', c.m);
      }
    }
  },
  taquin: {
    crochet: '__taquin', plateau: '#bac', forme: 'carre',
    configs: async () => ['3', '4', '5'].map((t) => ({ nom: t + ' × ' + t, t })),
    appliquer: async (page, c) => { await choisir(page, '#selTaille', c.t); }
  },
  taupes: {
    crochet: '__taupes', plateau: '#toile', forme: 'large',
    configs: async (page) => (await page.evaluate(() => [].map.call(document.querySelectorAll('#selNiveau option'), (o) => ({ t: o.value, nom: 'niveau ' + o.textContent.trim() })))),
    appliquer: async (page, c) => { await choisir(page, '#selNiveau', c.t); }
  },
  memory: {
    crochet: '__memory', plateau: '#cartes', forme: 'carre', cartes: '#cartes > *',
    configs: async () => {
      const out = [];
      for (const t of ['12', '16', '20', '30']) for (const j of ['1', '2', '3', '4']) out.push({ nom: t + ' cartes / ' + j + ' joueur(s)', t, j });
      return out;
    },
    appliquer: async (page, c) => { await choisir(page, '#selJoueurs', c.j); await choisir(page, '#selTaille', c.t); }
  },
  dames: {
    crochet: '__dames', plateau: '#damier', forme: 'carre',
    configs: async () => [{ nom: 'contre la machine', m: 'ia' }, { nom: 'à deux', m: 'duo' }],
    appliquer: async (page, c) => { await choisir(page, '#selMode', c.m); }
  },
  mots: {
    crochet: '__mots', plateau: '#grille', forme: 'carre',
    configs: async (page) => {
      const themes = await valeurs(page, '#selTheme'), out = [];
      for (const t of ['8', '10', '12']) for (const th of themes) out.push({ nom: t + ' × ' + t + ' / ' + th, t, th });
      return out;
    },
    appliquer: async (page, c) => { await choisir(page, '#selTheme', c.th); await choisir(page, '#selTaille', c.t); }
  },
  echecs: {
    crochet: '__echecs', plateau: '#echiquier', forme: 'carre',
    configs: async () => [{ nom: 'contre la machine', m: 'ia' }, { nom: 'à deux', m: 'duo' }],
    appliquer: async (page, c) => { await choisir(page, '#selMode', c.m); }
  },
  awale: {
    crochet: '__awale', plateau: '#plateau', forme: 'large',
    configs: async () => [{ nom: 'contre la machine', m: 'ia' }, { nom: 'à deux', m: 'duo' }],
    appliquer: async (page, c) => { await choisir(page, '#selMode', c.m); }
  }
};

/* ---------- la mesure, dans la page ---------- */

const mesurer = (page, jeu) => page.evaluate(({ sel, cartes }) => {
  window.scrollTo(0, 0);
  const de = document.documentElement, iw = window.innerWidth, ih = window.innerHeight;
  const el = document.querySelector(sel);
  const r = el.getBoundingClientRect();
  const visible = (e) => {
    const b = e.getBoundingClientRect();
    if (!b.width || !b.height) return false;
    const s = getComputedStyle(e);
    return s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) > 0;
  };
  /* masqué aux yeux exprès : dans une boîte d'un pixel qui rogne son contenu
     (.sr, ou le titre du téléphone couché) */
  const masque = (e) => {
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      if (n.clientWidth <= 2 && n.clientHeight <= 2 && getComputedStyle(n).overflow === 'hidden') return true;
    }
    return false;
  };
  const nomDe = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '');
  /* l'élément HTML visible qui va le plus loin à droite (le SVG et ses enfants
     sont comptés par leur conteneur ; les textes cachés aux yeux sont ignorés) */
  let droite = 0, coupable = '';
  [].forEach.call(document.querySelectorAll('body *'), (e) => {
    if (e.namespaceURI !== 'http://www.w3.org/1999/xhtml' && e.tagName.toLowerCase() !== 'svg') return;
    if (!visible(e) || masque(e)) return;
    const b = e.getBoundingClientRect();
    if (b.right > droite + 0.5) { droite = b.right; coupable = nomDe(e); }
  });
  /* les commandes (boutons, listes) hors du plateau qui le recouvrent */
  const dessus = [];
  [].forEach.call(document.querySelectorAll('button, select, summary'), (e) => {
    if (el.contains(e) || !visible(e)) return;
    const b = e.getBoundingClientRect();
    const lx = Math.min(b.right, r.right) - Math.max(b.left, r.left), ly = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
    if (lx > 1 && ly > 1) dessus.push(nomDe(e));
  });
  /* les commandes coupées par le bord droit ou gauche de la fenêtre */
  const coupees = [];
  [].forEach.call(document.querySelectorAll('button, select, summary'), (e) => {
    if (!visible(e)) return;
    const b = e.getBoundingClientRect();
    if (b.left < -0.5 || b.right > iw + 0.5) coupees.push(nomDe(e));
  });
  /* les textes rognés par leur boîte (une cellule trop étroite cache la fin du mot) */
  const rognes = [];
  [].forEach.call(document.querySelectorAll('button, select, dt, dd, h1, h2, summary, label'), (e) => {
    if (!visible(e) || !e.clientWidth || masque(e)) return;
    if (e.scrollWidth > e.clientWidth + 1) rognes.push(nomDe(e) + ' (' + e.scrollWidth + ' > ' + e.clientWidth + ')');
  });
  /* les libellés qui sortent de leur bouton (contenu centré : il déborde des deux côtés sans changer scrollWidth) */
  [].forEach.call(document.querySelectorAll('button'), (e) => {
    if (!visible(e) || masque(e) || !e.textContent.trim()) return;
    const boite = e.getBoundingClientRect(), plage = document.createRange();
    plage.selectNodeContents(e);
    const c = plage.getBoundingClientRect();
    if (c.width && (c.left < boite.left - 1 || c.right > boite.right + 1)) rognes.push(nomDe(e) + ' (libellé de ' + Math.round(c.width) + ' px dans ' + Math.round(boite.width) + ')');
  });
  /* jusqu'où descend le contenu réel (la coque fait au moins la hauteur de l'écran : scrollHeight ne dit pas la marge) */
  let basContenu = 0;
  [].forEach.call(document.querySelectorAll('button, select, summary, svg, canvas, dt, dd, p, li, h2'), (e) => {
    if (!visible(e) || masque(e)) return;
    if (e.tagName !== 'SUMMARY' && e.closest('details:not([open])')) return;      /* règle du jeu repliée */
    const b = e.getBoundingClientRect();
    if (b.bottom > basContenu) basContenu = b.bottom;
  });
  let basCartes = null, nbCartes = 0;
  if (cartes) {
    [].forEach.call(document.querySelectorAll(cartes), (c) => { const b = c.getBoundingClientRect(); nbCartes++; if (basCartes === null || b.bottom > basCartes) basCartes = b.bottom; });
  }
  const A = (v) => Math.round(v * 10) / 10;
  return {
    iw, ih, sw: de.scrollWidth, sh: de.scrollHeight,
    haut: A(r.top), bas: A(r.bottom), gauche: A(r.left), droiteP: A(r.right), l: A(r.width), h: A(r.height),
    droite: A(droite), coupable, dessus, coupees, rognes, basContenu: A(basContenu), basCartes: basCartes === null ? null : A(basCartes), nbCartes
  };
}, { sel: jeu.plateau, cartes: jeu.cartes || null });

/* ---------- les séries ---------- */

const SERIES = {
  e1: [
    { nom: '320 × 568 au doigt', w: 320, h: 568, doigt: true },
    { nom: '360 × 640 au doigt', w: 360, h: 640, doigt: true }
  ],
  /* 740 × 360 est l'écran du constat ; les autres sont les téléphones couchés
     courants, du plus petit au plus grand, pour que la règle ne soit pas
     ajustée à une seule taille */
  e2: [
    { nom: '740 × 360 au doigt', w: 740, h: 360, doigt: true },
    { nom: '568 × 320 au doigt', w: 568, h: 320, doigt: true },
    { nom: '667 × 375 au doigt', w: 667, h: 375, doigt: true },
    { nom: '844 × 390 au doigt', w: 844, h: 390, doigt: true },
    { nom: '932 × 430 au doigt', w: 932, h: 430, doigt: true }
  ],
  e3: [
    { nom: '1024 × 768 au doigt', w: 1024, h: 768, doigt: true, regle: 'page' },
    { nom: '1024 × 768 à la souris', w: 1024, h: 768, doigt: false, regle: 'page' },
    { nom: '1366 × 650 à la souris', w: 1366, h: 650, doigt: false, regle: 'plateau' }
  ]
};

const juger = (serie, ecran, jeu, m) => {
  const pb = [];
  if (serie === 'e1') {
    if (m.sw !== m.iw) pb.push('scrollWidth ' + m.sw + ' ≠ innerWidth ' + m.iw);
    if (m.droite > m.iw + 0.5) pb.push(m.coupable + ' dépasse à droite (' + m.droite + ' px)');
    if (m.rognes.length) pb.push('texte rogné : ' + m.rognes.join(', '));
  } else if (serie === 'e2') {
    if (m.bas > m.ih + 0.5) pb.push('bas du plateau ' + m.bas + ' px > ' + m.ih);
    if (m.haut < -0.5) pb.push('haut du plateau ' + m.haut + ' px');
    if (m.sw !== m.iw) pb.push('scrollWidth ' + m.sw + ' ≠ innerWidth ' + m.iw);
    if (m.droite > m.iw + 0.5) pb.push(m.coupable + ' dépasse à droite (' + m.droite + ' px)');
    /* un plateau qui tient parce qu'il est devenu minuscule ne compte pas */
    const jouable = jeu.forme === 'carre' ? m.h >= 0.6 * m.ih : m.l >= 0.5 * m.iw;
    if (!jouable) pb.push('plateau trop petit (' + m.l + ' × ' + m.h + ')');
    if (m.dessus.length) pb.push('commandes sur le plateau : ' + m.dessus.join(', '));
    if (m.coupees.length) pb.push('commandes coupées : ' + m.coupees.join(', '));
    if (m.rognes.length) pb.push('texte rogné : ' + m.rognes.join(', '));
  } else {
    if (ecran.regle === 'page') {
      if (m.sh > m.ih) pb.push('scrollHeight ' + m.sh + ' > innerHeight ' + m.ih);
    } else {
      const bas = m.basCartes !== null ? m.basCartes : m.bas;
      if (bas > m.ih + 0.5) pb.push('bas du plateau ' + bas + ' px > ' + m.ih);
    }
    if (m.sw !== m.iw) pb.push('scrollWidth ' + m.sw + ' ≠ innerWidth ' + m.iw);
  }
  return pb;
};

const resume = (serie, m) => serie === 'e1'
  ? 'scrollWidth ' + m.sw + '/' + m.iw + ', bord droit ' + m.droite
  : serie === 'e2'
    ? 'plateau ' + m.l + ' × ' + m.h + ', bas ' + m.bas + '/' + m.ih + ', scrollWidth ' + m.sw + '/' + m.iw
    : 'scrollHeight ' + m.sh + '/' + m.ih + ', dernier élément à ' + m.basContenu + ', bas du plateau ' + (m.basCartes !== null ? m.basCartes : m.bas);

(async () => {
  const args = process.argv.slice(2).filter((a) => a.indexOf('--') !== 0);
  /* sans argument (lanceur général) : les sept jeux */
  const quoi = args[0] || 'tous';
  if (!quoi || (quoi !== 'tous' && !JEUX[quoi])) {
    console.error('usage : node mise-en-page.js <' + Object.keys(JEUX).join('|') + '|tous> [e1] [e2] [e3] [--detail]');
    process.exit(2);
  }
  const noms = quoi === 'tous' ? Object.keys(JEUX) : [quoi];
  const series = args.slice(1).filter((a) => SERIES[a]);
  const aJouer = series.length ? series : Object.keys(SERIES);

  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const polices = {};
  /* attend la fin du chargement des polices ; dit si Archivo est là */
  const attendrePolices = (page) => page.evaluate(() => Promise.race([
    document.fonts.ready, new Promise((r) => setTimeout(r, 4000))
  ]).then(() => ([...document.fonts].some((f) => f.status === 'loaded' && /Archivo/.test(f.family)) ? 'web' : 'repli')));

  for (const nom of noms) {
    const jeu = JEUX[nom];
    const url = 'file://' + path.join(RACINE, nom, 'index.html');
    for (const serie of aJouer) {
      for (const ecran of SERIES[serie]) {
        const ctx = await nav.newContext({ viewport: { width: ecran.w, height: ecran.h }, hasTouch: !!ecran.doigt });
        if (REPLI) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
        const erreurs = [];
        let page = await ctx.newPage();
        page.on('pageerror', (e) => erreurs.push(e.message.split('\n')[0]));
        await page.goto(url);
        await page.waitForFunction((c) => window[c], jeu.crochet);
        const configs = (await jeu.configs(page)).filter((c) => !c.seulement || c.seulement.indexOf(serie) >= 0);
        const mauvais = [], lignes = [];
        let pire = null;
        for (const c of configs) {
          /* une page neuve par configuration : pas d'état hérité de la précédente */
          await page.close();
          await ctx.clearCookies();
          page = await ctx.newPage();
          page.on('pageerror', (e) => erreurs.push(e.message.split('\n')[0]));
          await page.addInitScript(() => { try { window.localStorage.clear(); } catch (e) {} });
          await page.goto(url);
          await page.waitForFunction((k) => window[k], jeu.crochet);
          await jeu.appliquer(page, c);
          polices[await attendrePolices(page)] = true;
          await page.waitForTimeout(60);
          const m = await mesurer(page, jeu);
          const pb = juger(serie, ecran, jeu, m);
          lignes.push('        ' + (pb.length ? '✗ ' : '· ') + c.nom + ' : ' + resume(serie, m) + (pb.length ? '  →  ' + pb.join(' ; ') : ''));
          if (pb.length) mauvais.push(c.nom + ' : ' + pb.join(' ; '));
          const note = serie === 'e1' ? Math.max(m.sw, m.droite) : serie === 'e2' ? m.bas : (ecran.regle === 'page' ? Math.max(m.sh, m.basContenu) : (m.basCartes !== null ? m.basCartes : m.bas));
          if (pire === null || note > pire.note) pire = { note, nom: c.nom, m };
        }
        const etiquette = serie.toUpperCase() + ' ' + nom + ' ' + ecran.nom + ' : ' + configs.length + ' configuration(s)';
        dire(mauvais.length === 0, etiquette + (mauvais.length
          ? ', ' + mauvais.length + ' en défaut ; par exemple ' + mauvais[0]
          : ' ; la plus serrée : ' + pire.nom + ' (' + resume(serie, pire.m) + ')'));
        if (DETAIL || mauvais.length) lignes.forEach((l) => { if (DETAIL || l.indexOf('✗') >= 0) console.log(l); });
        if (erreurs.length) dire(false, serie.toUpperCase() + ' ' + nom + ' ' + ecran.nom + ' : erreurs de page ' + erreurs.slice(0, 3).join(' | '));
        await ctx.close();
      }
    }
  }
  await nav.close();
  console.log('\npolices : ' + (polices.web && polices.repli ? 'MÉLANGE (certaines mesures avec Archivo, d’autres avec le repli)'
    : polices.web ? 'Archivo et Bricolage Grotesque chargées' : 'polices de repli (Google Fonts ' + (REPLI ? 'coupé par --repli' : 'injoignable') + ')'));
  console.log(ko ? ko + ' échec(s)' : 'tout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
