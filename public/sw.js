// Service worker KakaoKita: aplikasi tetap bisa dibuka tanpa sinyal.
//   - Halaman (HTML) : jaringan dulu; bila gagal, pakai salinan terakhir yang pernah dibuka.
//   - Aset statis    : cache dulu (nama file berisi hash, jadi aman disimpan lama).
//   - Supabase (domain lain) tidak pernah di-cache; data offline disimpan aplikasi di IndexedDB.
const CACHE = 'kakaokita-v3';
const PRECACHE = ['/offline.html', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const ASET = ['/_next/static/', '/icons/', '/images/'];

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Permintaan data internal Next.js (RSC): biarkan ke jaringan. Saat offline gagal,
  // lalu Next otomatis membuka halamannya penuh, yang dilayani dari cache di bawah.
  if (url.searchParams.has('_rsc') || req.headers.get('RSC')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const tipe = res.headers.get('content-type') || '';
          if (res.ok && res.type === 'basic' && tipe.includes('text/html')) {
            const salinan = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, salinan));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('/offline.html')))
    );
    return;
  }

  if (ASET.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && res.type === 'basic') {
              const salinan = res.clone();
              caches.open(CACHE).then((cache) => cache.put(req, salinan));
            }
            return res;
          })
      )
    );
  }
});
