// دفتر الكاش — Service Worker صغير (v59.1)
// يترفع باسم sw.js جنب index.html بالظبط.
//
// إصلاح v59.1: Cloudflare بيحوّل /index.html إلى / ، وSafari بيرفض أي رد
// جاي من Service Worker ومرّ بتحويلة عند فتح الصفحة:
// "Response served by service worker has redirections".
// عشان كده هنا بنطلب عنوان الجذر الرسمي بس، وبنعيد بناء رد HTML جديد
// قبل عرضه أو تخزينه، فمفيش redirected flag يوصل لSafari أبدًا.
//
// network-first للصفحة حتى لا يعلق الدفتر على نسخة قديمة، والكاش احتياطي
// أوفلاين بس. لا يخزّن بيانات المستخدم ولا أي ردود Firebase أو EmailJS:
// صفحة الدفتر نفسها وTailwind وخطوط Google الثابتة فقط، وGET فقط.
const CACHE = 'daftar-cash-v59-1';
const STATIC_HOSTS = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const SCOPE_URL = new URL(self.registration.scope);
const APP_URL = SCOPE_URL.href;

async function cleanHtmlResponse(response) {
  const html = await response.text();
  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

async function fetchAndCacheApp(cacheMode) {
  const response = await fetch(APP_URL, {
    cache: cacheMode,
    credentials: 'same-origin',
    redirect: 'follow'
  });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return response;

  const clean = await cleanHtmlResponse(response);
  if (clean.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(APP_URL, clean.clone());
  }
  return clean;
}

function isAppNavigation(request, url) {
  if (request.mode !== 'navigate' || url.origin !== SCOPE_URL.origin) return false;
  const scopePath = SCOPE_URL.pathname;
  return url.pathname === scopePath ||
    url.pathname === scopePath.replace(/\/$/, '') ||
    url.pathname === scopePath + 'index.html';
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try { await fetchAndCacheApp('reload'); } catch (_) { /* أول فتح ناجح هيملأ الكاش */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (isAppNavigation(request, url)) {
    event.respondWith((async () => {
      try {
        const fresh = await fetchAndCacheApp('no-cache');
        if (fresh.ok) return fresh;
        return (await caches.match(APP_URL)) || fresh;
      } catch (_) {
        return (await caches.match(APP_URL)) || new Response(
          '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>دفتر الكاش</title><p>مفيش إنترنت، ولسه مفيش نسخة أوفلاين محفوظة. افتح الدفتر مرة والنت شغال.</p>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  if (!STATIC_HOSTS.includes(url.hostname)) return;

  // ملفات ثابتة: كاش أولًا مع تحديث في الخلفية.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    const refresh = fetch(request).then(async (response) => {
      if (response.ok || response.type === 'opaque') {
        await cache.put(request, response.clone());
      }
      return response;
    });
    if (hit) {
      event.waitUntil(refresh.catch(() => {}));
      return hit;
    }
    return refresh;
  })());
});
