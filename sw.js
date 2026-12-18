// ============================================================
//  Service Worker של האתר המאוחד ("שיעורי הרב")
//  חל על כל האתר (scope "/"). מאז 15.10.2026 האתר כולו בכתובת הראשית;
//  /Shiurim-mishnhyot/ ו-/shiurim-parasha/ הם רק דפי הפניה + list.json.
//  לדפי הפרשות היה service worker משלו - דף ההפניה שם מסיר אותו.
//  - הדפים ורשימות ה-JSON: קודם מהרשת (תמיד הגרסה העדכנית), ורק אם אין
//    רשת - מהעותק השמור. לכן כל עדכון מופיע מיד. רשת שלא ענתה תוך 4 שניות - מציגים
//    את העותק השמור, והתשובה נשמרת לפעם הבאה.
//  - כתובת עם טביעה (?v=<גרסה> לקוד, ?h=<טביעת קובץ> לכריכות) ו-גופנים: מהעותק השמור, בלי
//    לפנות לרשת. תוכן חדש = כתובת חדשה = מיד.
//  - שאר הקבצים של האתר (אייקונים וכו'): מהעותק השמור, ומתעדכנים ברקע.
//  - קובצי השמע (R2) וטקסט המשנה (ספריא) לא עוברים כאן בכלל - ישר לרשת.
// ============================================================
const CACHE = 'shiurim-v7';
const CORE = ['/', '/manifest.webmanifest',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icons/favicon-32.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // מוחקים רק גרסאות ישנות של המטמון הזה - לא את של הפרשות
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('shiurim-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// מפתח קבוע בלי פרמטרים (?m=ברכות, ?t=123): כל כתובות האתר הן אותו דף
function cacheKey(req){
  const url = new URL(req.url);
  if (url.origin === self.location.origin) url.search = '';
  return url.href;
}

const SLOW_MS = 4000;
async function networkFirst(e){
  const req = e.request, cache = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res.ok && res.type === 'basic') e.waitUntil(cache.put(cacheKey(req), res.clone()));
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  const hit = await cache.match(cacheKey(req)) || (req.mode === 'navigate' && await cache.match('/'));
  if (!hit) return net;
  const slow = new Promise(r => setTimeout(() => r(hit), SLOW_MS));
  return Promise.race([net.catch(() => hit), slow]);
}

async function cacheFirst(e, pinned){
  const req = e.request, cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit && pinned) return hit;
  const refresh = fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone();
      // הגרסה הקודמת של אותו קובץ כבר לא נחוצה
      e.waitUntil((pinned ? cache.delete(req, { ignoreSearch: true }) : Promise.resolve()).then(() => cache.put(req, copy)).catch(() => {}));
    }
    return res;
  });
  if (hit){ e.waitUntil(refresh.catch(() => {})); return hit; }
  return refresh;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/manage')) return;
  if (url.pathname.startsWith('/v1/') || url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;
  const sameOrigin = url.origin === self.location.origin;
  if (/\.(m4a|mp3|mp4|pdf)$/i.test(url.pathname)) return;
  if (sameOrigin && req.mode === 'navigate' && url.pathname.toLowerCase().startsWith('/shiurim-parasha/')) return;
  if (req.mode === 'navigate' || (sameOrigin && /\.(json|html|webmanifest)$|\/$/.test(url.pathname))){
    e.respondWith(networkFirst(e));
  } else if (sameOrigin || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    const pinned = url.hostname === 'fonts.gstatic.com' || (sameOrigin && (url.searchParams.has('v') || url.searchParams.has('h')));
    e.respondWith(cacheFirst(e, pinned));
  }
  // כל השאר (קובצי השמע בענן, ספריא) - בלי התערבות
});

// ---- התראות מהתיבה האישית (18.12.2026, מ-239) ----
// השרת שולח {title, body, url, focus, root, tag}. לחיצה פותחת את האתר במקום הנכון: חלון פתוח עובר לשם, ואם אין, נפתח חדש.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'שיעורי הרב', {
      body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/favicon-32.png', dir: 'rtl', lang: 'he',
      tag: d.tag || undefined, data: { url: d.url || '/#/inbox', focus: d.focus || null, root: d.root || null },
    });
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      c.postMessage({ type: (d.url || '').startsWith('/manage') ? 'shiurim-admin' : 'shiurim-inbox' });
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { url = '/#/inbox', focus = null, root = null } = e.notification.data || {};
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const wantAdmin = url.startsWith('/manage');
    const win = wins.find(c => {
      const u = new URL(c.url);
      if (u.origin !== self.location.origin) return false;
      return wantAdmin ? u.pathname.startsWith('/manage') : (u.pathname === '/' || u.pathname === '/index.html');
    });
    if (win) {
      await win.focus();
      win.postMessage({ type: wantAdmin ? 'shiurim-admin' : 'shiurim-open', url, focus, root });
      return;
    }
    const to = new URL(url, self.location.origin);
    if (focus) { to.searchParams.set('seek', focus); if (root) to.searchParams.set('thread', root); }
    await self.clients.openWindow(to.href);
  })());
});
