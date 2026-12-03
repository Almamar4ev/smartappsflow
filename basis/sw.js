/* Basis service worker.
   Cache first so the UI only changes after the user taps Update.
   VERSION comes from js/version.js so the app footer and cache stay in sync. */
importScripts('./js/version.js');
const VERSION = self.BASIS_VERSION;
const CACHE = `basis-${VERSION}-b${self.BASIS_BUILD || 0}`;

function updateNote(lines) { return lines.join('\n'); }
const CHANGELOG = {
  ar: updateNote([
    'حجم الصفقة: تحت سعر الوقف نسبته من سعر الدخول، ورسالة أوضح إن كان الهدف في الجهة الخطأ.‏',
    '«خطط خطوتك التالية» صارت ضمن Basis Pro في تطبيق Android. الحاسبات الأربع والحفظ تبقى مجانية.‏',
  ]),
  en: updateNote([
    'Trade size: the stop now shows its % of the entry, and a clearer note when the target is on the wrong side.',
    '"Plan your next move" is now part of Basis Pro in the Android app. The four calculators and saving stay free.',
  ]),
  es: updateNote([
    'Tamaño de la operación: el stop muestra su % del precio de entrada, y un aviso más claro si el objetivo está del lado equivocado.',
    '«Planifica tu próximo paso» ahora forma parte de Basis Pro en la app de Android. Las cuatro calculadoras y el guardado siguen gratis.',
  ]),
  pt: updateNote([
    'Tamanho da operação: o stop mostra a sua % do preço de entrada, e um aviso mais claro se o alvo estiver do lado errado.',
    '«Planeje o próximo passo» agora faz parte do Basis Pro no app Android. As quatro calculadoras e o salvamento continuam grátis.',
  ]),
};

const CORE = [
  './',
  './index.html',
  './css/app.css',
  './js/version.js',
  './js/boot-theme.js',
  './js/app.js',
  './js/calc.js',
  './js/i18n.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './fonts/IBMPlexSansArabic-Regular.woff2',
  './fonts/IBMPlexSansArabic-Medium.woff2',
  './fonts/IBMPlexSansArabic-SemiBold.woff2',
  './fonts/IBMPlexSansArabic-Bold.woff2',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser HTTP cache (GitHub Pages sends max-age=600); without it a new
  // version could be packed with the previous version's files and the update would not show.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Every app on smartappsflow.net shares Cache Storage: delete only this app's old caches.
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('basis-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'GET_VERSION_INFO') {
    if (event.source) event.source.postMessage({ type: 'VERSION_INFO', version: VERSION, changelog: CHANGELOG });
    return;
  }
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;
  // The share link (basis/get) is a redirect page: always from the network, never the cached app,
  // so its target can change on the site.
  if (/\/basis\/get(\/|\/index\.html)?$/.test(url.pathname)) return;

  event.respondWith(
    caches.match(request).then((hit) => {
      if (hit) return hit;
      return fetch(request).then((response) => {
        if (!response || !response.ok) return response;
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        return response;
      }).catch(() => {
        if (request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
