/*
 * Bataille navale — E2 : téléphone en paysage (740 × 360), le plateau tient
 *                        dans la fenêtre, réglages et score à droite ;
 *                   E3 : tablette en paysage (1024 × 768), la page ne défile pas ;
 *                   et pas de débordement horizontal à 320 et 360 px de large.
 *
 *   node jeux-qualite/tests/bataille/revue5-ecrans.js [e2|e3|largeurs]
 *
 * Aucun serveur : la page est ouverte depuis le disque. Sans argument, les
 * trois séries sont jouées.
 */
const path = require('path');
const O = require('./revue5-outils');
const FICHIER = 'file://' + path.resolve(__dirname, '../../../bataille/index.html');
const serie = (process.argv[2] || '').toLowerCase();
const veut = (nom) => !serie || serie === nom;

/* Les situations de jeu à mesurer. */
const ETATS = {
  placement: (mer) => { window.__bataille.regler(mer, 'ia', 'moyen'); },
  bataille: (mer) => { const B = window.__bataille; B.regler(mer, 'ia', 'moyen'); B.flotteAuHasard(1); B.forcerBataille(); },
  passage: (mer) => {
    window.__bataille.regler(mer, 'duo', 'moyen');
    document.getElementById('btnHasard').click();
    document.getElementById('btnPret').click();
  }
};

const mesurer = (page) => page.evaluate(() => {
  /* offsetParent n'existe pas sur un élément SVG : la visibilité se lit aux boîtes. */
  const visible = (n) => !!n && n.getClientRects().length > 0;
  const boite = (id) => { const n = document.getElementById(id); return visible(n) ? n.getBoundingClientRect() : null; };
  const bas = (id) => { const b = boite(id); return b ? Math.round(b.bottom) : null; };
  const doc = document.documentElement;
  /* dans un conteneur réduit à un point et rogné (texte réservé au lecteur d'écran) */
  const rogne = (n) => {
    for (let a = n; a && a !== document.body; a = a.parentElement) {
      const st = getComputedStyle(a);
      if (st.position === 'absolute' && st.overflow === 'hidden' && a.offsetWidth <= 1) return true;
    }
    return false;
  };
  /* tout élément visible qui dépasse à droite, body ayant overflow-x: hidden */
  let droite = 0, fautif = '';
  document.querySelectorAll('body *').forEach((n) => {
    if (!visible(n) || rogne(n)) return;
    const r = n.getBoundingClientRect();
    if (r.width && r.right > droite) { droite = r.right; fautif = n.id || n.className || n.tagName; }
  });
  const moi = boite('grilleMoi'), cible = boite('grilleCible'), plateaux = boite('plateaux') || boite('panneau');
  const regl = document.querySelector('.reglages').getBoundingClientRect();
  const score = boite('tableauScore');
  const kase = document.querySelector('#grilleMoi [data-case="0"]');
  return {
    iw: window.innerWidth, ih: window.innerHeight, sw: doc.scrollWidth, sh: doc.scrollHeight,
    droite: Math.round(droite), fautif: String(fautif),
    basMoi: bas('grilleMoi'), basCible: bas('grilleCible'), basPanneau: bas('panneau'),
    largeurMoi: moi ? Math.round(moi.width) : null, largeurCible: cible ? Math.round(cible.width) : null,
    caseL: kase && moi ? Math.round(kase.getBoundingClientRect().width * 10) / 10 : null,
    droitePlateaux: plateaux ? Math.round(plateaux.right) : null,
    gaucheReglages: Math.round(regl.left), gaucheScore: score ? Math.round(score.left) : null,
    /* masqué à l'œil : absent, ou réduit à un point par son conteneur rogné */
    titreVisible: (function () {
      const h = document.querySelector('h1');
      if (!visible(h)) return false;
      const m = h.parentNode.getBoundingClientRect();
      return !(m.width <= 1 && m.height <= 1 && getComputedStyle(h.parentNode).overflow === 'hidden');
    })()
  };
});

O.executer(async (nav, c) => {
  const err = [];
  const voir = async (opts, etat, mer) => {
    const page = await O.ouvrir(nav, FICHIER, opts, err);
    await page.evaluate(ETATS[etat], mer || '10');
    await page.waitForTimeout(150);
    const m = await mesurer(page);
    await page.context().close();
    return m;
  };

  /* ---------- E2 : téléphone en paysage ---------- */
  if (veut('e2')) {
    for (const [l, h] of [[740, 360], [844, 390], [667, 375]]) {
      const opts = { viewport: { width: l, height: h }, hasTouch: true, isMobile: true };
      for (const mer of ['10', '8']) {
        const p = await voir(opts, 'placement', mer);
        c.dire(p.basMoi !== null && p.basMoi <= p.ih && p.sw <= p.iw && p.droite <= p.iw,
          'E2 ' + l + ' × ' + h + ' mer ' + mer + ', placement : bas du plateau ' + p.basMoi + ' px (fenêtre ' + p.ih +
          '), largeur de page ' + p.sw + ', plateau de ' + p.largeurMoi + ' px, case de ' + p.caseL + ' px');
        const b = await voir(opts, 'bataille', mer);
        c.dire(b.basMoi !== null && b.basCible !== null && b.basMoi <= b.ih && b.basCible <= b.ih && b.sw <= b.iw && b.droite <= b.iw,
          'E2 ' + l + ' × ' + h + ' mer ' + mer + ', bataille : bas des deux plateaux ' + b.basCible + ' et ' + b.basMoi + ' px (fenêtre ' + b.ih +
          '), largeur de page ' + b.sw + ', plateaux de ' + b.largeurCible + ' px, case de ' + b.caseL + ' px');
        if (mer === '10') {
          c.dire(!b.titreVisible && b.gaucheReglages >= b.droitePlateaux && b.gaucheScore >= b.droitePlateaux,
            'E2 ' + l + ' × ' + h + ' : titre ' + (b.titreVisible ? 'visible' : 'masqué') + ', réglages (x = ' + b.gaucheReglages +
            ') et score (x = ' + b.gaucheScore + ') à droite des plateaux (x = ' + b.droitePlateaux + ')');
        }
      }
      const t = await voir(opts, 'passage', '10');
      c.dire(t.sw <= t.iw && t.droite <= t.iw && t.basPanneau !== null,
        'E2 ' + l + ' × ' + h + ', écran de passage : largeur de page ' + t.sw + ', panneau jusqu’à ' + t.basPanneau + ' px');

      /* Le bouton « Tirer » (visée au doigt, B6) reste dans la fenêtre, sous la mer adverse. */
      const V = await O.ouvrir(nav, FICHIER, opts, err);
      await V.evaluate(ETATS.bataille, '10');
      const pt = await V.evaluate(() => { const r = document.querySelector('#grilleCible [data-case="34"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await V.touchscreen.tap(pt.x, pt.y);
      await V.waitForTimeout(150);
      const tir = await V.evaluate(() => {
        const b = document.getElementById('btnTirer'), g = document.getElementById('grilleCible').getBoundingClientRect();
        const r = b.getClientRects().length ? b.getBoundingClientRect() : null;
        return r ? { haut: Math.round(r.top), bas: Math.round(r.bottom), h: Math.round(r.height), basMer: Math.round(g.bottom),
                     basMoi: Math.round(document.getElementById('grilleMoi').getBoundingClientRect().bottom), ih: window.innerHeight } : null;
      });
      await V.context().close();
      c.dire(!!tir && tir.bas <= tir.ih && tir.haut >= tir.basMer && tir.h >= 44 && tir.basMoi <= tir.ih,
        'E2 ' + l + ' × ' + h + ', visée au doigt : bouton « Tirer » ' + (tir ? 'de ' + tir.haut + ' à ' + tir.bas + ' px, sous la mer adverse (' + tir.basMer + ' px), fenêtre ' + tir.ih : 'absent'));
    }
  }

  /* ---------- E3 : tablette en paysage ---------- */
  if (veut('e3')) {
    for (const tactile of [true, false]) {
      const opts = { viewport: { width: 1024, height: 768 }, hasTouch: tactile };
      for (const etat of ['placement', 'bataille', 'passage']) {
        for (const mer of ['10', '8']) {
          const m = await voir(opts, etat, mer);
          c.dire(m.sh <= m.ih && m.sw <= m.iw,
            'E3 1024 × 768 ' + (tactile ? 'tactile' : 'souris') + ', ' + etat + ', mer ' + mer + ' : hauteur de page ' + m.sh +
            ' px (fenêtre ' + m.ih + '), case de ' + m.caseL + ' px');
        }
      }
    }
  }

  /* ---------- largeurs étroites ---------- */
  if (veut('largeurs')) {
    for (const [l, h] of [[320, 568], [360, 640]]) {
      const opts = { viewport: { width: l, height: h }, hasTouch: true, isMobile: true };
      for (const etat of ['placement', 'bataille', 'passage']) {
        const m = await voir(opts, etat, '10');
        c.dire(m.sw === m.iw && m.droite <= m.iw,
          'largeur ' + l + ' px, ' + etat + ' : scrollWidth ' + m.sw + ' (fenêtre ' + m.iw + '), élément le plus à droite à ' + m.droite +
          ' px (' + m.fautif.slice(0, 24) + '), case de ' + m.caseL + ' px');
      }
    }
  }

  c.dire(err.length === 0, 'écrans : aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
