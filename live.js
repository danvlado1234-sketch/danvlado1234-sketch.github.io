/* הנתונים החיים: list.json + uploads.json של שני הריפואים (אותו דומיין) → window.SNAP, ואז טוען את app.js.
   זה הפענוח של שמות הקבצים באתר (מה שהיה parseFilename ב-index.html של האתרים הקודמים) — חייב להתאים
   ל-upload.ps1 בשני הריפואים. רשימת המועדים — ALL_MOADIM ב-app.js, זהה ל-$MOADIM ב-upload.ps1. */
(() => {
  // גרסת הקבצים נקראת מ-live.js?v=... כדי ש-index.html יוכל להפעיל CSP מחמיר ללא script-src 'unsafe-inline'
  try {
    const cs = document.currentScript && document.currentScript.src;
    if (cs && !window.APP_V) window.APP_V = new URL(cs, location.href).searchParams.get('v') || '';
  } catch {}
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__bip = e; });
  if (!location.pathname.startsWith('/manage') && 'serviceWorker' in navigator) {
    // אחרי שהדף עלה: ההתקנה מורידה את קובצי האתר למטמון, ולא צריכה להתחרות בתמונות של ראש הדף
    const reg = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
    window.addEventListener('shiurim:settled', reg, { once: true }); // app.js
    window.addEventListener('load', () => setTimeout(reg, 8000), { once: true }); // גם אם app.js לא עלה
  }
  // החלת מצב יום/לילה מוקדמת (בלי הבהוב כהה→בהיר), שחרור גופנים בלי חסימת ציור, וחימום תמונת ה-LCP
  try {
    const docEl = document.documentElement;
    if (docEl && typeof localStorage !== 'undefined') {
      const qp = new URLSearchParams(location.search);
      const tp = qp.get('theme');
      const saved = tp === 'day' || tp === 'night' ? tp : JSON.parse(localStorage.getItem('stream.theme') || 'null');
      const theme = saved || (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night');
      docEl.dataset.theme = theme;
      const heroHint = localStorage.getItem('shiurim.hero.' + theme);
      if (heroHint && document.head) {
        const pl = document.createElement('link');
        pl.rel = 'preload'; pl.as = 'image'; pl.fetchPriority = 'high'; pl.href = heroHint;
        document.head.append(pl);
      } else if (document.head) {
        // ביקור ראשון: מחממים את תמונת הרב מיד כש-gen.js נטען, במקביל להורדת רשימות השיעורים
        const preloadHero = () => {
          const h = window.GENH || {};
          const u = theme === 'day'
            ? (h['img/rabbi-crop'] ? `img/rabbi-crop-900.webp?h=${h['img/rabbi-crop']}` : 'img/rabbi-crop.jpg')
            : `img/rabbi-night.webp${h['img/rabbi-night'] ? `?h=${h['img/rabbi-night']}` : ''}`;
          const pl = document.createElement('link');
          pl.rel = 'preload'; pl.as = 'image'; pl.fetchPriority = 'high'; pl.href = u;
          document.head.append(pl);
        };
        // רק אחרי ש-gen.js רץ. בלי הטביעות שלו היינו מורידים את הקובץ הלא נכון
        if (window.GENH) preloadHero();
        else document.addEventListener('DOMContentLoaded', preloadHero, { once: true });
      }
    }
    const enableFonts = () => {
      const link = document.getElementById && document.getElementById('gfonts');
      if (!link || link.media === 'all') return;
      const on = () => { link.media = 'all'; };
      link.addEventListener('load', on, { once: true });
      if (link.sheet) on();
      else setTimeout(on, 2500);
    };
    const needCommNow = location.pathname.startsWith('/manage') ||
      /^#\/(s|contact|inbox|admin)(\/|$)/.test(location.hash || '') ||
      /[?&](confirm|seek|subscribe|open_comments|open_contact|open_admin)(=|&|$)/.test(location.search || '');
    enableFonts();
    if (needCommNow && document.head) {
      const cl = document.createElement('link');
      cl.id = 'commCss'; cl.rel = 'stylesheet'; cl.href = 'community.css' + (window.APP_V ? '?v=' + window.APP_V : '');
      cl.onerror = () => { cl.id = ''; };
      document.head.append(cl);
    }
  } catch {}
})();
// קישורים ישנים (?parasha=, ?m=) → הכתובת החדשה. רץ אחרי שהדף נקרא.
const oldLinks = () => {
  window.START_SEARCH = location.search; // analytics.js נטען אחרי שהפרמטרים הוסרו מהכתובת, וצריך את מקור הכניסה
  const q = new URLSearchParams(location.search);
  window.WANT_INSTALL = q.has('install');
  if (!q.toString() || location.hash.length > 2) return;
  const e = encodeURIComponent; let h = null;
  if (q.get('parasha')) h = '#/p/' + e(q.get('parasha'));
  else if (q.get('chumash')) h = '#/book/' + e(q.get('chumash'));
  else if (q.get('m')) h = '#/m/' + e(q.get('m')) + (parseInt(q.get('p'), 10) ? '/' + parseInt(q.get('p'), 10) : '');
  else if (q.get('seder')) h = '#/seder/' + e(q.get('seder'));
  else if (q.has('search') || q.has('q')) h = '#/search';
  else if (q.has('list')) h = '#/library';
  else if (q.has('new') || q.has('app') || q.has('install')) h = '';
  if (h !== null) history.replaceState(null, '', location.pathname + h);
};
(async () => {
  // מקור חלופי הוא כלי לפיתוח מקומי בלבד, ותמיד מאותו שרת.
  const ROOT = (() => {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return '/';
    const root = new URLSearchParams(location.search).get('root');
    if (!root) return '/';
    try {
      const url = new URL(root, location.href);
      return url.origin === location.origin ? url.pathname.replace(/\/?$/, '/') : '/';
    } catch { return '/'; }
  })();

  const GEM = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ל': 30 };
  const hebNum = s => [...s.replace(/['"]/g, '')].reduce((a, c) => a + (GEM[c] || 0), 0);
  // פרשה שנקראת לבד בשנה פשוטה (ויקהל) — באותו דף כמו המחוברת (ויקהל פקודי). זהה ל-$PAIRS ב-upload.ps1.
  const PAIRS = [['ויקהל', 'פקודי'], ['תזריע', 'מצורע'], ['אחרי מות', 'קדושים'], ['בהר', 'בחוקותי'], ['מטות', 'מסעי'], ['נצבים', 'וילך']];
  const pageKey = t => { const p = PAIRS.find(p => t === p[0] || t === p[1]); return p ? p.join(' ') : t; };
  // איות חלופי בשם הקובץ → השם שברשימת הפרשות (CHUMASH ב-app.js)
  const SPELL = { 'חקת': 'חוקת', 'פנחס': 'פינחס' };

  function buildSnap(mList, mUp, pList, pUp, pVer, failed) {
    const mishna = [];
    for (const path of mList) {
      if (!/\.(m4a|mp3)$/.test(path)) continue;
      const name = path.split('/').pop().replace(/\.[^.]+$/, '').replace(/^_+|_+$/g, '');
      const m = name.match(/^(.+?)_פרק_([א-ת]+)_משנה_(.+)$/);
      const legacy = !m && name.match(/^(.+?)_(\d+)_(\d+)(?:_.*)?$/);
      if (!m && !legacy) continue;
      const nums = (m ? m[3].split(/[,_-]+/).filter(Boolean).map(hebNum) : [+legacy[3]]).filter(n => n > 0);
      const perek = m ? hebNum(m[2]) : +legacy[2];
      if (!perek || !nums.length) continue;
      mishna.push({ m: (m || legacy)[1].replace(/_/g, ' '), p: perek, n: nums, f: path, d: mUp[path] || null });
    }
    const pdfs = new Set(pList.filter(x => x.endsWith('.pdf')));
    const parasha = [];
    for (const path of pList) {
      if (!/\.(m4a|mp3)$/.test(path)) continue;
      const parts = path.split('/'), moed = parts[0] === 'מועדים';
      let toks = parts[parts.length - 1].replace(/\.[^.]+$/, '').split('_');
      if (toks[0] === 'פרשת' || toks[0] === 'מועד') toks = toks.slice(1);
      // השנה באה אחרי שם השיעור; "תשעה" ב"תשעה באב" אינה שנה.
      const yi = toks.findIndex((t, i) => i > 0 && /^תש[א-ת]{0,3}$/.test(t));
      if (yi < 0) continue;
      let rest = toks.slice(yi + 1), iyun = null;
      const k = rest.indexOf('עיון');
      if (k >= 0) { iyun = rest.slice(k + 1).join(' ').replace(/''/g, '"') || 'שיעור עיון'; rest = rest.slice(0, k); }
      const y = toks[yi], t0 = toks.slice(0, yi).join(' '), t = SPELL[t0] || t0, key = moed ? t : pageKey(t);
      // pv = גרסת ה-PDF (pdf-versions.json, מ-upload.ps1) — נכנסת לקישור, כדי שסיכום שהוחלף לא ייפתח מהמטמון
      const pdf = path.replace(/\.[^.]+$/, '.pdf');
      parasha.push({ t: key, moed, book: moed ? parts[1] : parts[0], y: y.slice(0, -1) + '"' + y.slice(-1),
        tag: [key !== t ? t : '', ...rest].filter(Boolean).join(' '), iyun, f: path, d: pUp[path] || null, pdf: pdfs.has(pdf) ? pdf : null, pv: pVer[pdf] || null });
    }
    return { mishna, parasha, failed };
  }

  async function fetchFresh(revalidating) {
    // כל רשימה נטענת בנפרד: כשל באחת (רשת חלשה) לא עוצר את כל האתר — ממשיכים עם מה שיש.
    const failed = [];
    const opts = revalidating ? { cache: 'no-cache' } : undefined;
    const get = async p => {
      const list = p.endsWith('list.json');
      try {
        const r = await fetch(ROOT + p, opts);
        if (!r.ok) throw r.status;
        const data = await r.json();
        if (list ? !Array.isArray(data) || data.some(x => typeof x !== 'string')
                 : !data || typeof data !== 'object' || Array.isArray(data)) throw Error(p);
        return data;
      } catch {
        failed.push(p);
        return list ? [] : {};
      }
    };
    const [mList, mUp, pList, pUp, pVer] = await Promise.all([
      get('Shiurim-mishnhyot/list.json'), get('Shiurim-mishnhyot/uploads.json'),
      get('shiurim-parasha/list.json'), get('shiurim-parasha/uploads.json'), get('shiurim-parasha/pdf-versions.json'),
    ]);
    const snap = buildSnap(mList, mUp, pList, pUp, pVer, failed);
    // כשל במקור אחד לא מסתיר עדכונים מהאחרים. משלימים רק את החסר מהעותק הקודם.
    if (revalidating && failed.length) {
      for (const [key, dir] of [['mishna', 'Shiurim-mishnhyot/'], ['parasha', 'shiurim-parasha/']]) {
        const prev = cached.snap[key];
        if (failed.includes(dir + 'list.json')) {
          snap[key] = prev;
          continue;
        }
        const datesMissing = failed.includes(dir + 'uploads.json');
        const versionsMissing = key === 'parasha' && failed.includes(dir + 'pdf-versions.json');
        if (!datesMissing && !versionsMissing) continue;
        const old = new Map(prev.map(it => [it.f, it]));
        for (const it of snap[key]) {
          const prior = old.get(it.f);
          if (datesMissing) it.d = prior?.d ?? null;
          if (versionsMissing && it.pdf && it.pdf === prior?.pdf) it.pv = prior.pv;
        }
      }
    }
    return snap;
  }

  const SNAP_KEY = 'shiurim.snap.v2:' + ROOT;
  const readCached = () => {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(SNAP_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.mishna) && Array.isArray(parsed.parasha) && (parsed.mishna.length || parsed.parasha.length)) {
        return { snap: { mishna: parsed.mishna, parasha: parsed.parasha, failed: [] }, raw };
      }
    } catch {}
    return null;
  };
  const serialize = snap => JSON.stringify({ mishna: snap.mishna, parasha: snap.parasha });
  function persist(raw) {
    try { localStorage.setItem(SNAP_KEY, raw); } catch {} // מכסה מלאה לא מונעת הצגה
  }

  const cached = readCached();
  // מתחילים להוריד את 5 הרשימות החיות מיד, במקביל לפרסור ה-HTML
  const freshPromise = fetchFresh(!!cached);
  // גם במצב interactive ייתכן ש-gen.js עדיין ממתין לרשת.
  if (document.readyState === 'loading' || (document.readyState === 'interactive' && !window.GENH)) {
    await new Promise(resolve => {
      document.addEventListener('DOMContentLoaded', resolve, { once: true });
      window.addEventListener('load', resolve, { once: true });
    });
  }

  if (cached) {
    // ביקור חוזר: עולים מיד מהעותק השמור (0ms המתנה לרשת), ומרעננים ברקע כשהרשימות החדשות מגיעות
    oldLinks();
    window.SNAP = cached.snap;
    const s = document.createElement('script'); s.src = 'app.js?v=' + (window.APP_V || ''); document.body.append(s);
    freshPromise.then(fresh => {
      if (fresh.failed.includes('Shiurim-mishnhyot/list.json') && fresh.failed.includes('shiurim-parasha/list.json')) return;
      const newRaw = serialize(fresh);
      if (newRaw !== cached.raw) {
        persist(newRaw);
        window.SNAP = fresh;
        window.SHIURIM_APP?.refreshData?.(fresh);
      }
    });
    return;
  }

  const snap = await freshPromise;
  // הקובץ נטען ב-<head> במקביל לדף, כדי שהרשימות יתחילו לרדת מיד. app.js צריך את הדף ואת gen.js — מחכים להם.
  oldLinks();
  if (!new URLSearchParams(location.search).has('confirm') && snap.failed.includes('Shiurim-mishnhyot/list.json') && snap.failed.includes('shiurim-parasha/list.json')) {
    document.getElementById('view').innerHTML = `<div class="view-in"><h1 class="page-title">השיעורים לא נטענו</h1>
      <p class="note">כנראה אין כרגע חיבור לאינטרנט, או שהוא חלש. <a href="" style="text-decoration:underline">לנסות שוב</a></p></div>`;
    return;
  }
  if (!snap.failed.length) persist(serialize(snap));
  window.SNAP = snap;
  const s = document.createElement('script'); s.src = 'app.js?v=' + (window.APP_V || ''); document.body.append(s);
})();
