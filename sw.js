// دفتر الكاش — Service Worker صغير (v59)
// يترفع باسم sw.js جنب index.html بالظبط.
// network-first للصفحة حتى لا يعلق الدفتر على نسخة قديمة، والكاش احتياطي أوفلاين بس.
// لا يخزّن بيانات المستخدم ولا أي ردود Firebase أو EmailJS: صفحة الدفتر نفسها
// وTailwind وخطوط Google الثابتة فقط، وGET فقط.
const CACHE = 'daftar-cash-v59';
const STATIC_HOSTS = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html']).catch(() => {})));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isPage = sameOrigin && (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'));
  const isStatic = STATIC_HOSTS.includes(url.hostname);
  if (!isPage && !isStatic) return; // Firebase / EmailJS / أي API: شبكة مباشرة من غير كاش

  if (isPage) {
    // الشبكة أولًا: أي نسخة جديدة تترفع تبان فورًا؛ الكاش لما الإنترنت يقطع بس
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }
  // ملفات ثابتة: كاش أولًا مع تحديث في الخلفية
  event.respondWith(
    caches.match(req).then((hit) => {
      const refresh = fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => hit);
      return hit || refresh;
    })
  );
});
