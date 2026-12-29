/* Service worker généré par outils/build.py. Ne touche jamais aux appels Google (API, connexion). */
const VERSION = 'organisation-307c3a1462';
const FICHIERS = [
 "./",
 "index.html",
 "manifest.webmanifest",
 "icons/icon.svg",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/r-bilan.png",
 "icons/r-journee.png",
 "icons/r-course.png",
 "icons/r-dicter.png",
 "icons/r-soir.png",
 "icons/r-imprevu.png",
 "icons/r-rdv.png",
 "icons/r-semaine.png",
 "css/app.css?v=307c3a1462",
 "js/vendor/Sortable.min.js?v=307c3a1462",
 "config.js?v=307c3a1462",
 "js/schema.js?v=307c3a1462",
 "js/moteur.js?v=307c3a1462",
 "js/util.js?v=307c3a1462",
 "js/api.js?v=307c3a1462",
 "js/store.js?v=307c3a1462",
 "js/ui.js?v=307c3a1462",
 "js/pages/accueil.js?v=307c3a1462",
 "js/pages/semaine.js?v=307c3a1462",
 "js/pages/trajets.js?v=307c3a1462",
 "js/pages/rentree.js?v=307c3a1462",
 "js/pages/routines.js?v=307c3a1462",
 "js/pages/journee.js?v=307c3a1462",
 "js/pages/idees.js?v=307c3a1462",
 "js/pages/dressing.js?v=307c3a1462",
 "js/pages/chantiers.js?v=307c3a1462",
 "js/pages/notifs.js?v=307c3a1462",
 "js/pages/courses.js?v=307c3a1462",
 "js/pages/menus.js?v=307c3a1462",
 "js/pages/taches.js?v=307c3a1462",
 "js/pages/echeances.js?v=307c3a1462",
 "js/pages/bagages.js?v=307c3a1462",
 "js/pages/projets.js?v=307c3a1462",
 "js/pages/regles.js?v=307c3a1462",
 "js/pages/activites.js?v=307c3a1462",
 "js/pages/plus.js?v=307c3a1462",
 "js/pages/reglages.js?v=307c3a1462",
 "js/pages/guide.js?v=307c3a1462",
 "js/pages/petitsplus.js?v=307c3a1462",
 "js/pages/pensees.js?v=307c3a1462",
 "js/pages/carnet.js?v=307c3a1462",
 "js/pages/famille.js?v=307c3a1462",
 "js/pages/paspresse.js?v=307c3a1462",
 "js/pages/cadeaux.js?v=307c3a1462",
 "js/pages/bilan.js?v=307c3a1462",
 "js/pages/impression.js?v=307c3a1462",
 "js/app.js?v=307c3a1462"
];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('organisation-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Fichiers numérotés par version : pris sur le téléphone, l'ouverture est immédiate
  if (/\/(js|css)\//.test(url.pathname) && url.search) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) { const c = n.clone(); caches.open(VERSION).then(k => k.put(e.request, c)); } return n; })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { const copie = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copie)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match('index.html'))));
});

/* ---------- Notifications : le serveur réveille le téléphone, qui vient chercher le message ---------- */
const reglagesNotif = async () => { const r = await (await caches.open('notifications')).match('reglages'); return r ? r.json() : null; };
const serveur = async (action, data) => {
  const g = await reglagesNotif();
  if (!g) throw new Error('notifications désactivées');
  const r = await fetch(g.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, data: { secret: g.secret, ...data } }), redirect: 'follow' });
  const rep = await r.json();
  if (!rep.success) throw new Error(rep.error && rep.error.message);
  return rep.data;
};
const afficher = (n) => self.registration.showNotification(n.titre, { body: n.texte, tag: n.id, icon: 'icons/icon-192.png', lang: 'fr', data: { id: n.id, url: n.url },
  actions: (n.actions || []).map(([action, title]) => ({ action, title })) });

self.addEventListener('push', e => e.waitUntil((async () => {
  let liste = [];
  try { liste = await serveur('Notif_lire'); } catch (x) { /* hors connexion : message général */ }
  if (!liste.length) return self.registration.showNotification('Organisation', { body: 'Il y a du nouveau.', tag: 'general', icon: 'icons/icon-192.png', data: { url: '#/journee' } });
  await Promise.all(liste.map(afficher));
  await serveur('Notif_vu', { ids: liste.map(n => n.id) }).catch(() => {});
})()));

self.addEventListener('notificationclick', e => {
  const { id, url } = e.notification.data || {};
  e.notification.close();
  e.waitUntil((async () => {
    if (e.action) {
      let texte;
      try { texte = (await serveur('Notif_repondre', { id, reponse: e.action })).texte; } catch (x) { texte = 'Réponse non envoyée. Ouvrez l\'application pour répondre.'; }
      return self.registration.showNotification(texte, { tag: id, silent: true, icon: 'icons/icon-192.png', data: { url } });
    }
    const pages = await self.clients.matchAll({ type: 'window' });
    const cible = new URL('./' + (url || ''), self.registration.scope).href;
    if (pages[0]) { await pages[0].focus(); return pages[0].navigate(cible).catch(() => {}); }
    return self.clients.openWindow(cible);
  })());
});

/* ---------- « Partager › Organisation » : le message est posé dans un tiroir local, puis l'application s'ouvre ---------- */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'POST' || !new URL(e.request.url).pathname.endsWith('/partager')) return;
  e.respondWith((async () => {
    const f = await e.request.formData(), c = await caches.open('partage'), photo = f.get('photo');
    await c.put('message', new Response(JSON.stringify({ titre: f.get('titre') || '', texte: f.get('texte') || '', url: f.get('url') || '' })));
    if (photo && photo.size) await c.put('photo', new Response(photo));
    return Response.redirect('./?partage=1#/journee', 303);
  })());
});
