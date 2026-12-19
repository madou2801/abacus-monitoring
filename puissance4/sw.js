/*
 * Cache hors ligne. La page elle-même passe par le réseau d'abord : sans cela,
 * un joueur qui a ouvert le jeu une fois resterait sur cette version pour
 * toujours, et une correction ne lui parviendrait jamais. Le cache ne sert
 * qu'en secours, quand le réseau ne répond pas.
 */
const PREFIXE = 'puissance4-';
const CACHE = PREFIXE + 'v5';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
/* Les polices sont communes à tous les jeux : un cache à part, que les jeux
   ne purgent pas (chacun n'efface que ses propres versions). Leurs noms sont
   versionnés, un fichier ne change donc jamais sous le même nom. */
const POLICES = 'polices-v1';
const FICHIERS_POLICES = ['/polices/archivo-v1.woff2', '/polices/bricolage-grotesque-v1.woff2'];
/* Les images des styles au choix (styles/v1/…) : cache commun lui aussi, jamais
   purgé par un jeu. Rien n'y est mis à l'installation : une image n'y entre
   que lorsque la page la demande, c'est-à-dire quand le joueur a choisi un
   style en image. Le dossier v1 porte la version : une image ne change jamais. */
const STYLES = 'styles-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS))
      /* une police manquante n'empêche pas l'installation : la page a son repli */
      .then(() => caches.open(POLICES).then((c) => c.addAll(FICHIERS_POLICES)).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      /* Tous les jeux partagent la même origine, donc la même liste de caches :
         on n'efface que les anciennes versions du sien, jamais celui d'un voisin. */
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf(PREFIXE) === 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function aJour(req) {
  return fetch(req).then((res) => {
    if (res && res.ok) {
      const copie = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copie)).catch(() => {});
    }
    return res;
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // La page : réseau d'abord, cache en secours.
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(aJour(req).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))));
    return;
  }

  // Une police : cache d'abord, sans rafraîchissement, elle ne change jamais.
  if (new URL(req.url).pathname.indexOf('/polices/') === 0) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) { const copie = res.clone(); caches.open(POLICES).then((c) => c.put(req, copie)).catch(() => {}); }
      return res;
    })));
    return;
  }

  // Une image de style : cache d'abord, sans rafraîchissement, elle ne change jamais.
  if (new URL(req.url).pathname.indexOf('/styles/v1/') === 0) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) { const copie = res.clone(); caches.open(STYLES).then((c) => c.put(req, copie)).catch(() => {}); }
      return res;
    })));
    return;
  }

  // Le reste : cache d'abord, mais rafraîchi en arrière-plan.
  event.respondWith(
    caches.match(req).then((hit) => {
      const reseau = aJour(req).catch(() => hit);
      return hit || reseau;
    })
  );
});
