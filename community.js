/* ============================================================================
 * מערכת תגובות ציבוריות לשיעורים ופניות פרטיות ("יצירת קשר") + מסך ניהול
 * משולב באתר "שיעורי הרב" (דף השער)
 * ============================================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const CONTACT_PHONE = '972552562033';
  const LOCAL_MODE = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && Boolean(window.__LOCAL_ADMIN_TOKENS);
  const API_BASE = LOCAL_MODE || location.pathname.startsWith('/manage') ? '' : (window.SHIURIM_API_BASE || '');
  let productionIdentity = { role: 'guest', actor_id: null };
  let productionConfig = null;
  let productionReady = Promise.resolve();
  let turnstileScript = null;

  let app = null;
  const lessonIdCache = new Map(); // mediaPath -> lesson_id

  // מצב מסך ניהול
  let adminReturnFocus = null;
  const adminDrafts = new Map(); // טקסט תשובה שנכתב ועוד לא נשלח; נשמר כשהרשימה נטענת מחדש

  function newUuid() {
    if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  }

  function setBusy(btn, busy, busyLabel = 'שולח…') {
    if (!btn) return;
    btn.disabled = busy;
    btn.classList.toggle('is-busy', busy);
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
    const span = btn.querySelector('span');
    if (span) {
      if (busy) {
        if (!btn.dataset.origLabel) btn.dataset.origLabel = span.textContent;
        span.textContent = busyLabel;
      } else if (btn.dataset.origLabel) {
        span.textContent = btn.dataset.origLabel;
      }
    }
  }

  const CFG_KEY = 'shiurim.cfg.v1';
  function readCachedConfig() {
    try {
      const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (c && c.v && Date.now() - c.at < 3600_000) return c.v;
    } catch {}
    return null;
  }
  function saveCachedConfig(cfg) {
    try { if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify({ at: Date.now(), v: cfg })); } catch {}
  }

  // התצורה נטענת בעליית האתר (ומטמון קצר מקומי מונע המתנה בביקור חוזר). אם הרשת נפלה באותו רגע, מנסים שוב כשצריך אותה.
  async function ensureConfig() {
    await productionReady;
    if (!productionConfig) {
      productionConfig = await apiFetch('/v1/config').catch(() => null);
      if (productionConfig) saveCachedConfig(productionConfig);
    }
    return productionConfig;
  }

  const CHALLENGE_BLOCKED = 'אימות הטופס לא נטען. ייתכן שהרשת או הסינון חוסמים אותו. מה שכתבתם נשמר, ואפשר לנסות שוב או לפנות בוואטסאפ.';

  function loadTurnstileScript() {
    if (window.turnstile) return Promise.resolve();
    if (!turnstileScript) {
      turnstileScript = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = () => { clearTimeout(timer); resolve(); };
        script.onerror = () => {
          clearTimeout(timer);
          script.remove();
          turnstileScript = null; // הניסיון הבא טוען מחדש
          reject(new Error(CHALLENGE_BLOCKED));
        };
        // סינון או רשת תקועה לא תמיד מחזירים שגיאה, ולכן לא מחכים בלי סוף
        const timer = setTimeout(script.onerror, 12000);
        document.head.appendChild(script);
      });
    }
    return turnstileScript;
  }

  function preloadTurnstile() {
    if (LOCAL_MODE || window.turnstile || turnstileScript) return;
    ensureConfig().then(() => {
      if (!productionConfig?.turnstile_sitekey || window.turnstile || turnstileScript) return;
      loadTurnstileScript().catch(() => {});
    });
  }

  async function makeChallengeToken(action, container) {
    if (LOCAL_MODE) return `pass:${action}:${newUuid()}`;
    await productionReady;
    if (action === 'comment_create' && productionIdentity.role !== 'guest') return '';
    await ensureConfig();
    if (!productionConfig?.turnstile_sitekey) throw new Error('אימות הטופס אינו זמין כרגע. הטקסט נשמר.');
    await loadTurnstileScript();
    const holder = document.createElement('div');
    holder.className = 'community-challenge';
    const note = document.createElement('p');
    note.className = 'community-challenge-note';
    note.textContent = 'מאמתים את הבקשה… אם מופיעה תיבת אימות, יש לסמן אותה.';
    note.hidden = true;
    const slot = document.createElement('div');
    holder.appendChild(note);
    holder.appendChild(slot);
    const anchor = container.querySelector('.yt-bar, .yt-row, .ct-a');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(holder, anchor);
    else container.appendChild(holder);
    return new Promise((resolve, reject) => {
      let widget, finished = false;
      const finish = (error, token) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        clearTimeout(hintTimer);
        if (widget !== undefined) { try { window.turnstile.remove(widget); } catch {} }
        holder.remove();
        error ? reject(new Error(error)) : resolve(token);
      };
      const hintTimer = setTimeout(() => {
        if (finished) return;
        note.hidden = false;
        holder.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      }, 1200);
      // אימות שקט אמור להסתיים בשניות. רק אם מוצגת תיבה לסימון נותנים זמן לאדם.
      let timer = setTimeout(() => finish(CHALLENGE_BLOCKED), 25000);
      try {
        widget = window.turnstile.render(slot, {
          sitekey: productionConfig.turnstile_sitekey, action, language: 'he', appearance: 'interaction-only',
          callback: token => finish(null, token),
          'before-interactive-callback': () => {
            clearTimeout(timer);
            timer = setTimeout(() => finish('אימות הטופס הסתיים ללא תשובה. הטקסט נשמר; נסו שוב.'), 120000);
          },
          'error-callback': () => finish('אימות הטופס נכשל. הטקסט נשמר; נסו שוב.'),
          'expired-callback': () => finish('פג תוקף האימות. נסו שוב.'),
        });
      } catch { finish('לא ניתן להפעיל אימות כרגע. הטקסט נשמר.'); }
    });
  }

  function getCurrentRole() {
    if (!LOCAL_MODE) return productionIdentity.role;
    if (window.__LOCAL_ADMIN_TOKENS?.admin) return 'admin';
    if (window.__LOCAL_ADMIN_TOKENS?.rabbi) return 'rabbi';
    return 'guest';
  }

  function getAdminHeaders(roleOverride) {
    if (!LOCAL_MODE) return {};
    const role = roleOverride || getCurrentRole();
    if (role === 'guest') return {};
    const tokens = window.__LOCAL_ADMIN_TOKENS || {};
    const token =
      (role === 'rabbi'
        ? tokens.rabbi
        : tokens.admin) || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  function isLocalOrAdmin() {
    return LOCAL_MODE || (productionIdentity.authenticated === true && ['admin', 'rabbi'].includes(productionIdentity.role));
  }

  async function refreshIdentity() {
    try {
      const identity = await apiFetch('/v1/auth/me');
      productionIdentity = identity.authenticated === true && ['admin', 'rabbi'].includes(identity.role)
        ? identity : { role: 'guest', actor_id: null };
    } catch {
      return; // תקלת רשת אינה יציאה מהחשבון: לא סוגרים את מסך הניהול באמצע כתיבה
    }
    adminOpenBtn.hidden = !isLocalOrAdmin();
    if (isLocalOrAdmin()) await refreshAdminBadge();
    else if (!adminLayer.hidden) closeAdmin();
  }

  // Drag only the handle/title. Content retains native touch scrolling and zoom.
  const sheetControllers = new WeakMap();
  function resetSheet(layer) { sheetControllers.get(layer)?.reset(); }
  function installSheetGesture(layer, close) {
    const panel = layer?.querySelector('.feedback-panel');
    if (!panel) return;
    let drag = null, animation = null;
    const mobile = () => matchMedia('(max-width: 680px)').matches;
    const reset = () => {
      const previous = drag;
      drag = null;
      animation?.cancel();
      animation = null;
      if (previous && panel.hasPointerCapture(previous.id)) panel.releasePointerCapture(previous.id);
      panel.style.removeProperty('transform');
      panel.classList.remove('sheet-moving', 'sheet-ready');
    };
    sheetControllers.set(layer, { reset });
    const settle = (offset, dismiss) => {
      const end = dismiss ? panel.getBoundingClientRect().height + 40 : 0;
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220;
      animation = panel.animate([
        { transform: `translate3d(0, ${offset}px, 0)` },
        { transform: `translate3d(0, ${end}px, 0)` },
      ], { duration, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      const current = animation;
      current.finished.then(() => {
        if (animation !== current) return;
        animation = null;
        panel.style.removeProperty('transform');
        panel.classList.remove('sheet-moving');
        if (dismiss) close();
      }).catch(() => {});
    };
    panel.addEventListener('pointerdown', e => {
      if (!mobile() || layer.hidden || drag || animation || !e.isPrimary || e.button !== 0) return;
      if (!e.target.closest('.sheet-grab, .feedback-head') || e.target.closest('button, a, input, select, textarea, [role="button"]')) return;
      panel.classList.add('sheet-ready');
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, offset: 0, moved: false,
        samples: [[e.timeStamp, e.clientY]] };
      panel.setPointerCapture(e.pointerId);
    });
    panel.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dy) < 7) return;
      if (!drag.moved && Math.abs(dx) > Math.abs(dy)) { reset(); return; }
      drag.moved = true;
      drag.offset = Math.max(-24, dy < 0 ? dy * .12 : dy);
      drag.samples.push([e.timeStamp, e.clientY]);
      while (drag.samples.length > 2 && e.timeStamp - drag.samples[0][0] > 100) drag.samples.shift();
      panel.classList.add('sheet-moving');
      panel.style.transform = `translate3d(0, ${drag.offset}px, 0)`;
      e.preventDefault();
    });
    const finish = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const done = drag;
      drag = null;
      if (panel.hasPointerCapture(done.id)) panel.releasePointerCapture(done.id);
      if (!done.moved) return;
      const first = done.samples[0];
      const speed = (e.clientY - first[1]) / Math.max(16, e.timeStamp - first[0]);
      const dismiss = e.type === 'pointerup' && (done.offset > Math.min(140, panel.offsetHeight * .28) || (done.offset > 45 && speed > .65));
      settle(done.offset, dismiss);
    };
    panel.addEventListener('pointerup', finish);
    panel.addEventListener('pointercancel', finish);
    panel.addEventListener('lostpointercapture', () => {
      if (!drag) return;
      const offset = drag.offset;
      drag = null;
      settle(offset, false);
    });
    window.addEventListener('resize', () => { if (!mobile() || drag) reset(); });
  }

  // לכל בקשה יש מגבלת זמן: שרת או סינון שלא עונים נגמרים בהודעה ובאפשרות לנסות שוב, לא ב"טוען" אינסופי.
  // err.status חסר = לא הגיעה תשובה. שליחה חוזרת בטוחה, כי מפתח השליחה (Idempotency-Key) נשמר.
  const READ_POSTS = ['/v1/lessons/resolve', '/v1/comment-counts/by-media', '/v1/tickets/lookup', '/v1/account/tickets', '/v1/inbox'];
  async function apiFetch(path, { method = 'GET', body, headers = {}, keepalive = false, timeout = method === 'GET' || READ_POSTS.includes(path) ? 12000 : 20000 } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      return await apiRequest(path, { method, body, headers, keepalive, signal: ctrl.signal });
    } catch (err) {
      if (err.status) throw err;
      throw new Error(ctrl.signal.aborted ? 'השרת לא ענה. אפשר לנסות שוב.' : 'אין חיבור לשרת כרגע. אפשר לנסות שוב.');
    } finally {
      clearTimeout(timer);
    }
  }

  async function apiRequest(path, { method, body, headers, keepalive, signal }) {
    const opts = {
      method,
      headers: {
        ...headers,
      },
      cache: 'no-store',
      credentials: 'include',
      keepalive, // הבקשה מסתיימת גם אם הדף נסגר
      signal,
    };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(API_BASE + path, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (err) {
      if (signal.aborted) throw err;
      data = null;
    }
    if (!res.ok) {
      const msg = (data && data.error) || `שגיאת תקשורת (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // בלי תשובה מהשרת: מרגיעים שהטקסט עדיין בטופס
  const withSaved = (err) => (err.status || /נשמר/.test(err.message) ? err.message : `${err.message} מה שכתבתם נשמר.`);

  function formatDateHe(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('he-IL', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

  // ---------- פרטי קשר: זיהוי מייל או טלפון, וקישור לתשובה פרטית ----------

  function contactChannel(contact) {
    const raw = String(contact || '');
    const email = raw.match(/[^\s@<>"'(),;:\\[\]]+@[^\s@<>"'(),;:\\[\]]+\.[^\s@<>"'(),;:\\[\]]{2,}/);
    if (email) return { kind: 'mail', value: email[0].replace(/\.+$/, '') };
    const phone = raw.match(/(?:\+|00)?\d[\d\s().-]{6,}\d/);
    if (!phone) return null;
    const international = /^(?:\+|00)/.test(phone[0]);
    const digits = phone[0].replace(/\D/g, '').replace(/^00/, '');
    if (digits.length < 9 || digits.length > 15) return null;
    if (/^05\d{8}$/.test(digits)) return { kind: 'whatsapp', value: `972${digits.slice(1)}` };
    if (/^9725\d{8}$/.test(digits) || (international && !digits.startsWith('972'))) return { kind: 'whatsapp', value: digits };
    return { kind: 'tel', value: international ? `+${digits}` : digits };
  }

  // קישור שפותח מייל, וואטסאפ או חיוג לפונה עם הטקסט שנכתב. השליחה עצמה נעשית שם, ביד.
  function makeContactLink(contact, subject, getText) {
    const channel = contactChannel(contact);
    if (!channel) return null;
    const link = document.createElement('a');
    link.className = 'btn btn-ghost btn-sm';
    link.dataset.contactLink = channel.kind;
    link.rel = 'noopener noreferrer';
    const update = () => {
      const body = encodeURIComponent(getText());
      const subj = encodeURIComponent(subject);
      if (channel.kind === 'whatsapp') link.href = `https://wa.me/${channel.value}?text=${body}`;
      else if (channel.kind === 'tel') link.href = `tel:${channel.value}`;
      else if (matchMedia('(pointer: coarse)').matches) link.href = `mailto:${encodeURIComponent(channel.value)}?subject=${subj}&body=${body}`;
      else link.href = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(channel.value)}&su=${subj}&body=${body}`;
      if (link.href.startsWith('https:')) link.target = '_blank';
    };
    link.textContent = channel.kind === 'mail' ? 'פתיחת מייל לפונה' : channel.kind === 'whatsapp' ? 'פתיחת וואטסאפ לפונה' : 'חיוג לפונה';
    link.addEventListener('click', update);
    update();
    return link;
  }

  // ---------- 1. סנכרון מוני תגובות בדפי הסדרות ובנגן ----------

  const countsAt = new Map(); // mediaPath -> timestamp of last fetch

  async function syncVisibleCommentBadges() {
    if (!app) return;
    showCounts(); // מה שכבר ידוע, עד שהשרת עונה
    const mediaPaths = new Set([app.getNowId?.(), ...$$('[data-cmt-badge]').map((b) => b.dataset.cmtBadge), ...$$('[data-cnt]').map((b) => b.dataset.cnt), ...$$('[data-cnt-n]').map((b) => b.dataset.cntN)].filter(Boolean));
    if (!mediaPaths.size) return;

    const now = Date.now();
    const itemsPayload = [];
    for (const mp of mediaPaths) {
      const it = app.byId[mp];
      if (!it) continue;
      if (counts.has(mp) && now - (countsAt.get(mp) || 0) < 60000) continue;
      itemsPayload.push({ source_kind: it.kind === 'p' ? 'p' : 'm', media_path: mp });
    }
    if (!itemsPayload.length) return;

    try {
      // השרת מקבל עד 60 שיעורים בבקשה
      for (let i = 0; i < itemsPayload.length; i += 60) {
        const chunk = itemsPayload.slice(i, i + 60);
        const res = await apiFetch('/v1/comment-counts/by-media', {
          method: 'POST',
          body: { items: chunk },
        });
        const t = Date.now();
        for (const item of chunk) countsAt.set(item.media_path, t);
        for (const [id, n] of Object.entries(res?.counts || {})) counts.set(id, Number(n) || 0);
      }
      showCounts();
    } catch {
      // כשל ברשת לא מפריע להאזנה
    }
  }

  async function resolveLessonId(mediaPath) {
    if (lessonIdCache.has(mediaPath)) return lessonIdCache.get(mediaPath);
    if (!mediaPath || !app?.byId || !Object.hasOwn(app.byId, mediaPath)) {
      throw new Error('השיעור לא נמצא בקטלוג');
    }
    const it = app.byId[mediaPath];
    const sourceKind = it.kind === 'p' ? 'p' : 'm';
    const displayTitle = app.fullName(it);
    const res = await apiFetch('/v1/lessons/resolve', {
      method: 'POST',
      body: {
        source_kind: sourceKind,
        media_path: mediaPath,
        display_title: displayTitle,
      },
    });
    if (res?.lesson?.id) {
      lessonIdCache.set(mediaPath, res.lesson.id);
      return res.lesson.id;
    }
    throw new Error('לא ניתן לזהות את השיעור');
  }

  // ---------- 2. תגובות על שיעור, בדף השיעור (סטייל יוטיוב מיוזיק / טיקטוק) ----------
  // שרשור לכל שיעור נשמר בזיכרון, כך שחזרה לדף מציגה אותו מיד ומרעננת ברקע. טיוטות נשמרות ב-sessionStorage.

  const { esc, el, ic } = window.ShiurimLesson;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const threads = new Map();   // mediaPath -> { lessonId, items, next, seq, sort, error, more, paged, loading }
  const counts = new Map();    // mediaPath -> מספר התגובות שבאתר
  const unfolded = new Set();
  const teamName = () => OFFICIAL_NAME[getCurrentRole()] || ''; // השרת קובע את השם; כאן רק מציגים אותו

  const kept = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
  };
  const SESS_DRAFTS = 'shiurim.drafts';
  const drafts = {
    _all() { try { return JSON.parse(sessionStorage.getItem(SESS_DRAFTS) || '{}') || {}; } catch { return {}; } },
    get(k) { return this._all()[k] || ''; },
    set(k, v) { const a = this._all(); if (v) a[k] = v; else delete a[k]; try { sessionStorage.setItem(SESS_DRAFTS, JSON.stringify(a)); } catch {} },
    delete(k) { this.set(k, ''); },
  };
  const authorName = () => { try { return (localStorage.getItem('shiurim.commentAuthor') || '').trim(); } catch { return ''; } };
  const saveAuthor = (name) => { try { localStorage.setItem('shiurim.commentAuthor', name); } catch {} };

  // מה שנשלח ומחכה לאישור מוצג לכותב בלבד, מהמכשיר שלו, עד שהוא מופיע באתר (ולכל היותר שבועיים)
  const MINE_KEY = 'shiurim.myComments';
  function myPending() {
    const list = kept.get(MINE_KEY, []);
    return Array.isArray(list) ? list.filter((c) => c && Date.now() - Date.parse(c.created_at) < 14 * 864e5) : [];
  }

  const count = (id) => counts.get(id) || 0;
  const label = (id) => (count(id) === 0 ? 'תגובות' : count(id) === 1 ? 'תגובה אחת' : `${count(id)} תגובות`);

  function showCounts() {
    const set = (badge, n) => { badge.textContent = String(n); badge.hidden = n <= 0; };
    for (const badge of $$('[data-cmt-badge]')) {
      set(badge, count(badge.dataset.cmtBadge));
      badge.closest('.ep-cmt')?.classList.toggle('has-comments', count(badge.dataset.cmtBadge) > 0);
    }
    const nowId = app?.getNowId?.();
    for (const badge of $$('[data-now-cmt-badge]')) set(badge, nowId ? count(nowId) : 0);
    for (const text of $$('[data-cnt]')) text.textContent = label(text.dataset.cnt);
    for (const text of $$('[data-cnt-n]')) text.textContent = count(text.dataset.cntN) ? ` (${count(text.dataset.cntN)})` : '';
  }

  function ago(iso) {
    const t = Date.parse(iso), m = (Date.now() - t) / 6e4;
    if (Number.isNaN(t)) return '';
    if (m < 1.5) return 'עכשיו';
    if (m < 50) return `לפני ${Math.round(m)} דקות`;
    if (m < 90) return 'לפני שעה';
    if (m < 150) return 'לפני שעתיים';
    if (m < 1440) return `לפני ${Math.round(m / 60)} שעות`;
    const days = Math.floor(m / 1440);
    if (days === 1) return 'אתמול';
    if (days === 2) return 'לפני יומיים';
    if (days < 7) return `לפני ${days} ימים`;
    if (days < 14) return 'לפני שבוע';
    if (days < 21) return 'לפני שבועיים';
    const d = new Date(t);
    return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  }

  // ---- תצוגה ----

  const HUES = [28, 62, 145, 195, 250, 310];
  function face(name, big) {
    const size = big ? ' is-big' : '', clean = String(name || '').trim();
    if (!clean) return `<span class="yt-av is-none${size}" aria-hidden="true">${ic('me')}</span>`;
    const hue = HUES[[...clean].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % HUES.length];
    return `<span class="yt-av${size}" style="--h:${hue}" aria-hidden="true">${esc([...clean][0])}</span>`;
  }

  // התגובות שבאתר, ועליהן מה שהכותב שלח מהמכשיר הזה ועוד מחכה
  function viewOf(id) {
    const items = (threads.get(id)?.items || []).map((c) => ({ ...c, replies: [...(c.replies || [])] }));
    const live = new Set(items.flatMap((c) => [c.id, ...(c.replies || []).map((r) => r.id)]));
    const mine = myPending().filter((c) => c.media === id && !live.has(c.id)).map((c) => ({ ...c, mine: true, replies: [] }));
    for (const c of mine) if (c.parent_id) items.find((x) => x.id === c.parent_id)?.replies.push(c);
    items.splice(items[0]?.pinned ? 1 : 0, 0, ...mine.filter((c) => !c.parent_id));
    return items;
  }

  function commentHtml(c, rootId, sub) {
    const isRabbi = c.author_role === 'rabbi', isAdmin = c.author_role === 'admin', team = isRabbi || isAdmin;
    const liked = kept.get('shiurim.liked', []).includes(c.id), likes = Number(c.likes) || 0;
    const replyTag = sub && c.reply_to_name ? `<span class="yt-to">← ${esc(c.reply_to_name)}</span> ` : '';
    const acts = c.mine
      ? '<p class="yt-own"><span class="yt-pend">ממתינה לאישור</span><span>מוצגת רק לכם עד לאישור קצר.</span></p>'
      : `<div class="yt-acts">
          ${c.likes === undefined ? '' : `<button type="button" data-like="${esc(c.id)}" aria-pressed="${liked}" aria-label="יישר כוח${likes ? `, ${likes}` : ''}">${ic('like')}<span>${likes || ''}</span></button>`}
          <button type="button" data-re="${esc(rootId)}" data-re-id="${esc(c.id)}" data-to="${esc(c.display_name)}">להשיב</button></div>`;
    return `<div class="yt-c${isRabbi ? ' is-rabbi' : ''}${c.mine ? ' is-mine' : ''}" data-c="${esc(c.id)}">${face(c.display_name, !sub)}<div class="yt-b">
      ${c.pinned ? `<p class="yt-pin">${ic('pin')}נעוץ על ידי צוות האתר</p>` : ''}
      <div class="yt-head-row"><p class="yt-who">${team ? `<b class="yt-chan${isRabbi ? ' is-rabbi' : ''}">${esc(c.display_name)}${ic('check')}</b>` : `<b dir="auto">${esc(c.display_name)}</b>`}<time datetime="${esc(c.created_at)}" title="${esc(formatDateHe(c.created_at))}">${ago(c.created_at)}</time></p>
      <button type="button" class="yt-more-btn" data-cmore="${esc(c.id)}" data-sub="${sub ? '1' : ''}" aria-label="עוד אפשרויות לתגובה" aria-haspopup="menu" aria-expanded="false">${ic('dots')}</button></div>
      <p class="yt-t" dir="auto">${replyTag}${esc(c.body)}</p>${acts}</div></div>`;
  }

  // תשובת הרב והצוות, ומה שכתבתם עכשיו, גלויים תמיד; שאר התשובות נפתחות בלחיצה
  function threadHtml(c) {
    const open = unfolded.has(c.id), n = c.replies.length;
    const shown = c.replies.filter((x) => open || x.mine || x.author_role === 'rabbi' || x.author_role === 'admin'), rest = n - shown.length;
    const text = open ? 'הסתרת התשובות' : shown.length ? (rest === 1 ? 'עוד תשובה אחת' : `עוד ${rest} תשובות`) : n === 1 ? 'תשובה אחת' : `${n} תשובות`;
    const toggle = rest || (open && n) ? `<button type="button" class="yt-un" data-un="${esc(c.id)}" aria-expanded="${open}">${ic('down')}${text}</button>` : '';
    const after = shown.length && !open;
    return `<article class="yt-th" data-th="${esc(c.id)}">${commentHtml(c, c.id)}<div class="yt-rs${shown.length ? ' has-r' : ''}">${after ? '' : toggle}${shown.map((x) => commentHtml(x, c.id, true)).join('')}${after ? toggle : ''}</div></article>`;
  }

  // מהתיבה אל תגובה מסוימת: פותחים את השרשור שלה, גוללים אליה ומדגישים אותה לרגע
  let seekTo = null;
  function seekComment(media, id, root) {
    if (!media || !id) return;
    seekTo = { media, id };
    if (root) unfolded.add(root);
    setTimeout(() => {
      const box = $$('.yt').find((v) => v.dataset.for === media);
      if (!box) return;
      draw(media);
      if (seekTo && seekTo.media === media && !threads.get(media)?.loading) loadThread(media);
    }, 0); // אם התגובות כבר מוצגות
  }
  function seek(id, list) {
    if (!seekTo || seekTo.media !== id) return;
    const node = $$('.yt-c', list).find((n) => n.dataset.c === seekTo.id);
    if (!node) { if (threads.get(id)?.items && !threads.get(id)?.loading) seekTo = null; return; }
    seekTo = null;
    node.classList.add('is-seek');
    setTimeout(() => node.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }), 80);
    setTimeout(() => node.classList.remove('is-seek'), 2800);
  }

  const drawn = new WeakMap();
  // מציירים מחדש רק שרשור שהשתנה, ושומרים טופס דיווח/עריכה פתוח בתוכו
  function draw(id) {
    const box = $$('.yt').find((v) => v.dataset.for === id);
    if (!box) return;
    const list = $('.yt-l', box), state = threads.get(id) || {}, sort = state.sort || 'new', items = viewOf(id);
    const sortBar = $('.yt-sorts', box);
    if (sortBar) {
      const hasAny = count(id) > 1 || items.length > 1 || sort !== 'new';
      sortBar.hidden = !hasAny;
      sortBar.parentElement.hidden = !hasAny && !$('h2', sortBar.parentElement);
      for (const b of $$('[data-sort]', sortBar)) b.setAttribute('aria-pressed', String(b.dataset.sort === sort));
    }
    const old = new Map($$('.yt-th', list).map((node) => [node.dataset.th, node]));
    const nodes = items.map((c) => {
      const html = threadHtml(c), was = old.get(c.id);
      if (was && drawn.get(was) === html) return was;
      const node = el(html);
      drawn.set(node, html);
      if (was) {
        for (const ask of $$('.yt-ask', was)) {
          const cid = ask.closest('[data-c]')?.dataset.c;
          const target = cid && $(`[data-c="${CSS.escape(cid)}"] .yt-b`, node);
          if (target) {
            if (ask.dataset.askKind === 'edit') { const t = $('.yt-t', target); if (t) { t.hidden = true; t.after(ask); } }
            else target.append(ask);
          }
        }
      }
      return node;
    });
    if (state.error) nodes.push(el(`<div class="yt-none" role="alert"><p>${esc(state.error)}</p><button type="button" class="yt-btn is-soft" data-again>לנסות שוב</button></div>`));
    else if (!state.items) nodes.push(el('<p class="yt-none" role="status">טוען תגובות…</p>'));
    else if (!items.length) nodes.push(el(`<p class="yt-none">${sort === 'rabbi' ? 'עוד אין תשובה של הרב בשיעור הזה.' : 'עוד אין תגובות על השיעור הזה. אפשר להיות הראשונים.'}</p>`));
    else if (state.next) nodes.push(el(`<button type="button" class="yt-btn is-soft yt-more" data-older${state.more ? ' disabled' : ''}>${state.more ? 'טוען…' : 'תגובות קודמות'}</button>`));
    const now = [...list.children];
    if (now.length === nodes.length && now.every((node, i) => node === nodes[i])) { seek(id, list); return; }
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    list.replaceChildren(...nodes);
    if (focused && focused !== document.activeElement && focused.isConnected) focused.focus({ preventScroll: true });
    seek(id, list);
  }

  // ---- טעינה ----

  async function loadThread(id, older = false) {
    const state = threads.get(id) || { seq: 0, sort: 'new' };
    threads.set(id, state);
    const sort = state.sort || 'new';
    const seq = ++state.seq, cursor = older ? state.next : null;
    state.error = '';
    state.loading = true;
    state.more = older;
    draw(id);
    try {
      state.lessonId = await resolveLessonId(id);
      const q = new URLSearchParams();
      if (sort !== 'new') q.set('sort', sort);
      if (cursor) q.set('cursor', cursor);
      else if (seekTo && seekTo.media === id) q.set('focus', seekTo.id);
      const qs = q.toString();
      const data = await apiFetch(`/v1/lessons/${encodeURIComponent(state.lessonId)}/comments${qs ? `?${qs}` : ''}`);
      if (seq !== state.seq) return;
      const got = data?.items || [], ids = new Set(got.map((c) => c.id)), last = got[got.length - 1]?.created_at;
      if (older) {
        state.items = [...state.items.filter((c) => !ids.has(c.id)), ...got];
        state.next = data.next_cursor || null;
        state.paged = true;
      } else if (state.paged && sort === 'new' && data?.next_cursor) {
        // רענון אחרי שנטענו עמודים קודמים: שומרים אותם מתחת לעמוד הראשון החדש
        state.items = [...got, ...state.items.filter((c) => !ids.has(c.id) && !c.pinned && c.created_at <= last)];
      } else {
        state.items = got;
        state.next = data?.next_cursor || null;
        state.paged = false;
      }
      const live = new Set(state.items.flatMap((c) => [c.id, ...(c.replies || []).map((r) => r.id)]));
      if (myPending().some((c) => live.has(c.id))) kept.set(MINE_KEY, myPending().filter((c) => !live.has(c.id)));
      if (!state.next && sort === 'new') { counts.set(id, live.size); showCounts(); }
    } catch (err) {
      if (seq !== state.seq) return;
      if (state.items) app?.toast?.(err.message); // יש מה להציג: לא מוחקים אותו בגלל תקלת רשת
      else state.error = err.message || 'לא ניתן לטעון תגובות כרגע.';
    }
    state.loading = false;
    state.more = false;
    draw(id);
  }

  // ---- כתיבה: שורת תגובה דביקה בתחתית (YouTube Music / TikTok style) ----

  function createDockComposer(id, onPosted) {
    let reply = null, sending = false, sendKey = newUuid();
    const draftKey = () => id + (reply ? `>${reply.root}` : '');
    const form = el(`<form class="yt-dock" novalidate>
      <div class="yt-replying" hidden><span>בתגובה לדברי <b dir="auto"></b></span><button type="button" class="yt-rep-x" aria-label="ביטול התשובה">${ic('x')}</button></div>
      <div class="yt-who-fold"><div><p class="yt-err" role="alert" hidden></p><div class="yt-who-row"><span class="yt-me"></span><button type="button" class="yt-btn is-quiet" data-no>ביטול</button></div></div></div>
      <div class="yt-bar">
        ${face(teamName() || authorName(), false)}
        <textarea rows="1" maxlength="3000" dir="auto" enterkeyhint="enter" aria-label="התגובה שלכם" placeholder="הוספת תגובה…">${esc(drafts.get(id) || '')}</textarea>
        <button type="submit" class="yt-send" disabled aria-label="שליחת תגובה">${ic('send')}</button>
      </div>
    </form>`);
    const text = $('textarea', form), send = $('.yt-send', form), who = $('.yt-me', form), error = $('.yt-err', form);
    const repBar = $('.yt-replying', form), repName = $('b', repBar);

    const fit = () => {
      text.style.height = 'auto';
      if (text.scrollHeight) text.style.height = `${Math.min(180, text.scrollHeight)}px`;
      send.disabled = sending || !text.value.trim();
      send.classList.toggle('is-busy', sending);
    };
    const fail = (message) => { error.textContent = message; error.hidden = !message; };
    const askName = (value = '') => { who.innerHTML = `<input class="yt-name" maxlength="60" autocomplete="name" aria-label="השם שלכם" placeholder="השם שלכם" value="${esc(value)}">`; };
    const showName = () => {
      const team = teamName(), name = team || authorName() || account?.name || '';
      if (!team && $('.yt-name', who)?.value.trim()) return;
      if (!name) { askName(); return; }
      who.innerHTML = `<span>בשם <b>${esc(name)}</b></span>${team ? '' : '<button type="button">שינוי</button>'}`;
      $('button', who)?.addEventListener('click', () => { askName(name); $('input', who).select(); });
      const av = $('.yt-bar .yt-av', form);
      if (av) av.outerHTML = face(name, false);
    };
    showName();
    productionReady.then(showName);

    const applyReply = (next) => {
      reply = next || null;
      repBar.hidden = !reply;
      if (reply) repName.textContent = reply.name || '';
      text.placeholder = reply ? `להשיב ל${reply.name}…` : 'הוספת תגובה…';
      text.setAttribute('aria-label', reply ? `תשובה ל${reply.name}` : 'התגובה שלכם');
      send.setAttribute('aria-label', reply ? 'שליחת תשובה' : 'שליחת תגובה');
      text.value = drafts.get(draftKey()) || '';
      sendKey = newUuid();
      fit();
    };

    const setReply = (next) => {
      applyReply(next);
      form.classList.add('is-on');
      preloadTurnstile();
      text.focus({ preventScroll: true });
    };

    $('.yt-rep-x', form).addEventListener('click', () => {
      if (sending) return;
      applyReply(null);
      if (!text.value.trim()) form.classList.remove('is-on');
    });

    text.addEventListener('focus', () => { form.classList.add('is-on'); preloadTurnstile(); });
    text.addEventListener('input', () => { drafts.set(draftKey(), text.value); sendKey = newUuid(); fit(); });
    who.addEventListener('input', () => { sendKey = newUuid(); $('input', who)?.classList.remove('is-missing'); });
    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); }
      if (e.key === 'Escape') { e.stopPropagation(); if (!text.value.trim()) $('[data-no]', form).click(); }
    });
    $('[data-no]', form).addEventListener('click', () => {
      if (sending) return;
      drafts.delete(draftKey());
      text.value = '';
      applyReply(null);
      fail('');
      form.classList.remove('is-on');
      text.blur();
      fit();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending) return;
      const body = text.value.trim(), input = $('input', who), team = teamName();
      if (!body) { text.focus(); return; }
      const name = team || (input ? input.value.trim() : authorName() || account?.name || '');
      if (name.length < 2) {
        form.classList.add('is-on');
        if (!input) askName(name);
        const field = $('input', who);
        field.classList.add('is-missing');
        field.placeholder = 'רק חסר שם';
        field.focus();
        return;
      }
      if (!team) saveAuthor(name);
      const postedRoot = reply?.root || null;
      const postedTarget = reply?.target && reply.target !== reply.root ? reply.target : null;
      const postedReplyToName = postedTarget ? (reply?.name || null) : null;
      const key = draftKey();
      sending = true;
      text.readOnly = true;
      fail('');
      fit();
      try {
        const lessonId = await resolveLessonId(id);
        const token = await makeChallengeToken('comment_create', form), signed = !team && Boolean(account);
        const res = await (signed ? accountFetch : apiFetch)('/v1/comments', {
          method: 'POST',
          headers: { ...(team ? getAdminHeaders() : {}), 'Idempotency-Key': sendKey },
          body: {
            lesson_id: lessonId,
            parent_id: postedRoot,
            ...(postedTarget ? { reply_to_id: postedTarget } : {}),
            display_name: name,
            body,
            publish_immediately: Boolean(team),
            challenge_token: token,
            owner_key: inboxKey(true),
          },
        });
        drafts.delete(key);
        sendKey = newUuid();
        text.value = '';
        applyReply(null);
        form.classList.remove('is-on');
        text.blur();
        who.replaceChildren();
        showName();
        if (postedRoot) unfolded.add(postedRoot);
        if (res?.status === 'published') await loadThread(id);
        else if (res?.id) {
          kept.set(MINE_KEY, [{
            id: res.id, media: id, parent_id: postedRoot, reply_to_name: postedReplyToName,
            display_name: name, body, created_at: res.created_at || new Date().toISOString(),
          }, ...myPending().filter((c) => c.id !== res.id)].slice(0, 30));
        }
        draw(id);
        const fresh = $(`[data-c="${CSS.escape(res?.id || '')}"]`);
        if (fresh) {
          fresh.classList.add('is-fresh');
          fresh.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
        } else app?.toast?.(res?.message || 'התגובה התקבלה');
        onPosted?.(res);
        refreshAdminBadge();
      } catch (err) {
        if (form.isConnected) { form.classList.add('is-on'); fail(withSaved(err)); }
        else app?.toast?.('התגובה לא נשלחה. הטקסט שמור בדף השיעור.');
      } finally {
        sending = false;
        text.readOnly = false;
        fit();
      }
    });
    if (drafts.get(id)?.trim()) form.classList.add('is-on');
    requestAnimationFrame(fit);
    return { form, setReply };
  }

  async function deleteMyPending(commentId, mediaId) {
    try {
      await (account ? accountFetch : apiFetch)(`/v1/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
        body: { owner_key: inboxKey(false) },
      });
    } catch (err) {
      if (err?.status !== 404) {
        app?.toast?.(err.message || 'לא ניתן לבטל את התגובה כרגע.');
        if (mediaId) loadThread(mediaId);
        return false;
      }
    }
    kept.set(MINE_KEY, myPending().filter((c) => c.id !== commentId));
    if (mediaId) draw(mediaId);
    app?.toast?.('התגובה הממתינה בוטלה ונמחקה');
    return true;
  }

  const findComment = (id, commentId) => (threads.get(id)?.items || []).flatMap((c) => [c, ...(c.replies || [])]).find((c) => c.id === commentId);

  async function toggleLike(id, btn) {
    const c = findComment(id, btn.dataset.like);
    if (!c || btn.dataset.busy) return;
    let device = kept.get('shiurim.device', null);
    if (!device) { device = newUuid(); kept.set('shiurim.device', device); }
    const on = btn.getAttribute('aria-pressed') !== 'true', before = Number(c.likes) || 0;
    const show = (liked, likes) => {
      c.likes = likes;
      const list = kept.get('shiurim.liked', []).filter((x) => x !== c.id);
      kept.set('shiurim.liked', liked ? [c.id, ...list].slice(0, 1000) : list);
      btn.setAttribute('aria-pressed', String(liked));
      btn.setAttribute('aria-label', `יישר כוח${likes ? `, ${likes}` : ''}`);
      $('span', btn).textContent = likes || '';
    };
    btn.dataset.busy = '1';
    show(on, Math.max(0, before + (on ? 1 : -1)));
    try {
      const res = await apiFetch(`/v1/comments/${encodeURIComponent(c.id)}/like`, { method: 'POST', body: { device, on } });
      show(on, Number(res.likes) || 0);
    } catch (err) {
      show(!on, before);
      app?.toast?.(err.message);
    } finally {
      delete btn.dataset.busy;
    }
  }

  // דיווח ועריכה נפתחים בתוך התגובה עצמה (דרך תפריט ⋮)
  function openReport(commentId, host) {
    if (!host) return;
    const was = $('.yt-ask', host);
    if (was) { was.remove(); if (was.dataset.askKind === 'report') return; }
    const form = el(`<form class="yt-ask" data-ask-kind="report" novalidate><p>מה הבעיה בתגובה?</p><div class="yt-chips">${['תוכן לא מתאים', 'טעות בתוכן', 'פרסומת'].map((r) => `<button type="button" aria-pressed="false">${r}</button>`).join('')}</div>
      <input maxlength="300" dir="auto" aria-label="פירוט, רשות" placeholder="אפשר לפרט (רשות)"><p class="yt-err" role="alert" hidden></p>
      <div class="yt-row"><span class="yt-me"></span><button type="button" class="yt-btn is-quiet" data-no>ביטול</button><button class="yt-btn is-main" disabled>דיווח</button></div></form>`);
    const send = $('.is-main', form), detail = $('input', form), error = $('.yt-err', form), chips = $$('.yt-chips button', form);
    let reason = '';
    const check = () => { send.disabled = !reason && detail.value.trim().length < 2; };
    for (const chip of chips) chip.addEventListener('click', () => {
      reason = reason === chip.textContent ? '' : chip.textContent;
      chips.forEach((x) => x.setAttribute('aria-pressed', String(x.textContent === reason)));
      check();
    });
    detail.addEventListener('input', check);
    $('[data-no]', form).addEventListener('click', () => { form.remove(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (send.disabled) return;
      send.disabled = true;
      error.hidden = true;
      try {
        await apiFetch(`/v1/comments/${encodeURIComponent(commentId)}/reports`, {
          method: 'POST',
          body: { reason: [reason, detail.value.trim()].filter(Boolean).join(': '), challenge_token: await makeChallengeToken('comment_report', form) },
        });
        form.replaceWith(el('<p class="yt-own" role="status">תודה, הדיווח הגיע לצוות האתר.</p>'));
        refreshAdminBadge();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        check();
      }
    });
    host.append(form);
    preloadTurnstile();
    chips[0].focus({ preventScroll: true });
    form.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  }

  // הרב ודניאל עורכים רק את מה שכתבו בעצמם; השרת בודק את זה שוב
  function openEdit(id, commentId, host) {
    const c = findComment(id, commentId);
    if (!c || !host || $('.yt-ask', host)) return;
    const shown = $('.yt-t', host);
    const form = el(`<form class="yt-ask" data-ask-kind="edit" novalidate><textarea rows="3" maxlength="3000" dir="auto" aria-label="עריכת התגובה">${esc(c.body)}</textarea><p class="yt-err" role="alert" hidden></p>
      <div class="yt-row"><span class="yt-me"></span><button type="button" class="yt-btn is-quiet" data-no>ביטול</button><button class="yt-btn is-main">שמירה</button></div></form>`);
    const close = () => { form.remove(); if (shown) shown.hidden = false; };
    $('[data-no]', form).addEventListener('click', close);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = $('textarea', form).value.trim(), send = $('.is-main', form), error = $('.yt-err', form);
      if (!text || send.disabled) return;
      send.disabled = true;
      try {
        const res = await apiFetch(`/v1/comments/${encodeURIComponent(c.id)}`, { method: 'PATCH', headers: getAdminHeaders(), body: { body: text, expected_version: c.version } });
        c.body = res?.comment?.body || text;
        c.version = res?.comment?.version || c.version;
        close();
        draw(id);
        app?.toast?.('השינוי נשמר');
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        send.disabled = false;
      }
    });
    if (shown) { shown.hidden = true; shown.after(form); } else host.append(form);
    $('textarea', form).focus();
  }

  async function togglePin(id, commentId) {
    const c = findComment(id, commentId);
    if (!c) return;
    try {
      await apiFetch(`/v1/admin/comments/${encodeURIComponent(c.id)}/pin`, { method: 'POST', headers: getAdminHeaders(), body: { pinned: !c.pinned, expected_version: c.version } });
      app?.toast?.(c.pinned ? 'הנעיצה בוטלה' : 'התגובה נעוצה בראש הרשימה');
      if (threads.get(id)) threads.get(id).paged = false;
      await loadThread(id);
    } catch (err) {
      app?.toast?.(err.message);
    }
  }

  // תפריט ⋮ צף בפינת התגובה (נעיצה / עריכה / ביטול תגובה ממתינה / דיווח)
  let activeMenu = null;
  function closeCommentMenu(returnFocus) {
    if (!activeMenu) return;
    const { pop, btn, off } = activeMenu;
    activeMenu = null;
    off();
    pop.remove();
    if (btn?.isConnected) {
      btn.setAttribute('aria-expanded', 'false');
      if (returnFocus) btn.focus({ preventScroll: true });
    }
  }

  function openCommentMenu(id, btn) {
    if (activeMenu?.btn === btn) { closeCommentMenu(); return; }
    closeCommentMenu();
    const cid = btn.dataset.cmore, sub = btn.dataset.sub === '1';
    const host = btn.closest('.yt-b'), head = btn.closest('.yt-head-row');
    if (!host || !head) return;
    const pub = findComment(id, cid);
    const pend = !pub && myPending().find((x) => x.id === cid);
    const c = pub || (pend ? { ...pend, mine: true } : null);
    if (!c) return;
    const role = getCurrentRole(), items = [];
    if (c.mine) {
      items.push(`<button type="button" role="menuitem" class="is-danger" data-mact="del">${ic('trash')}<span>ביטול ומחיקת התגובה</span></button>`);
    } else {
      if (role === 'admin' && !sub) items.push(`<button type="button" role="menuitem" data-mact="pin">${ic('pin')}<span>${c.pinned ? 'ביטול הנעיצה' : 'נעיצה בראש הרשימה'}</span></button>`);
      if (role !== 'guest' && role === c.author_role) items.push(`<button type="button" role="menuitem" data-mact="edit">${ic('edit')}<span>עריכת התגובה</span></button>`);
      if (role === 'guest' || role !== c.author_role) items.push(`<button type="button" role="menuitem" data-mact="report">${ic('flag')}<span>דיווח על התגובה</span></button>`);
    }
    if (!items.length) return;
    const pop = el(`<div class="yt-pop" role="menu">${items.join('')}</div>`);
    head.append(pop);
    btn.setAttribute('aria-expanded', 'true');
    const onDown = (e) => { if (!pop.contains(e.target) && !btn.contains(e.target)) closeCommentMenu(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeCommentMenu(true); } };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    activeMenu = {
      pop, btn,
      off: () => {
        document.removeEventListener('pointerdown', onDown, true);
        document.removeEventListener('keydown', onKey, true);
      },
    };
    pop.addEventListener('click', (e) => {
      const m = e.target.closest('[data-mact]');
      if (!m) return;
      const act = m.dataset.mact;
      closeCommentMenu();
      if (act === 'del') deleteMyPending(cid, id);
      else if (act === 'pin') togglePin(id, cid);
      else if (act === 'edit') openEdit(id, cid, host);
      else if (act === 'report') openReport(cid, host);
    });
    $('[role="menuitem"]', pop)?.focus({ preventScroll: true });
  }

  // הצעה עדינה להפעלת התראות או מעבר לתיבה אחרי שליחת תגובה ממתינה
  async function maybeShowPushNudge(slot) {
    if (!slot || !slot.isConnected) return;
    let dismissed = false;
    try { dismissed = sessionStorage.getItem('shiurim.nudgeOff') === '1'; } catch {}
    if (dismissed) return;
    const vapid = (await ensureConfig())?.vapid_public_key;
    const canAskPush = Boolean(vapid && pushOk() && Notification.permission !== 'denied' && !(Notification.permission === 'granted' && await pushSub()));
    if (!slot.isConnected) return;
    const card = el(`<aside class="yt-nudge" role="status">
      <div class="yt-nudge-ic" aria-hidden="true">${ic(canAskPush ? 'bell' : 'check')}</div>
      <div class="yt-nudge-b">
        <p>${canAskPush ? 'התגובה נשלחה וממתינה לאישור קצר. רוצים לקבל התראה כשהיא תאושר או כשיענו לכם?' : 'התגובה נשלחה וממתינה לאישור קצר. אפשר לעקוב אחריה או לבטל אותה באזור האישי.'}</p>
        <div class="yt-nudge-acts">
          ${canAskPush ? '<button type="button" class="yt-btn is-main" data-nudge-push>הפעלת התראות</button>' : ''}
          <a class="yt-btn is-soft" href="#/inbox">לאזור האישי</a>
        </div>
      </div>
      <button type="button" class="yt-nudge-x" aria-label="סגירה">${ic('x')}</button>
    </aside>`);
    $('.yt-nudge-x', card).addEventListener('click', () => {
      try { sessionStorage.setItem('shiurim.nudgeOff', '1'); } catch {}
      card.remove();
    });
    $('[data-nudge-push]', card)?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try {
        if (await enablePush()) { app?.toast?.('ההתראות הופעלו'); card.remove(); }
        else b.disabled = false;
      } catch (err) {
        app?.toast?.(err.message || 'לא הצלחנו להפעיל התראות כרגע.');
        b.disabled = false;
      }
    });
    slot.replaceChildren(card);
  }

  // bare: בחלונית שבנגן המלא הכותרת "תגובות" כבר נמצאת בראש החלונית, והמספר מוצג לידה
  function mountComments(host, id, { bare = false } = {}) {
    closeCommentMenu();
    const box = el(`<section class="yt" data-for="${esc(id)}" aria-label="תגובות על השיעור">
      <header class="yt-h">
        ${bare ? '' : `<h2 data-cnt="${esc(id)}">${label(id)}</h2>`}
        <div class="yt-sorts" role="group" aria-label="מיון תגובות" hidden>
          <button type="button" data-sort="top" aria-pressed="false">הכי מועילות</button>
          <button type="button" data-sort="new" aria-pressed="true">החדשות</button>
          <button type="button" data-sort="rabbi" aria-pressed="false">תשובות הרב</button>
        </div>
      </header>
      <div class="yt-nudge-slot"></div>
      <div class="yt-l"></div>
    </section>`);
    const dock = createDockComposer(id, (res) => {
      if (res?.status === 'pending') maybeShowPushNudge($('.yt-nudge-slot', box));
    });
    box.append(dock.form);
    box.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.closest('.yt-pop') || btn.closest('.yt-dock')) return;
      const d = btn.dataset;
      if (d.like) toggleLike(id, btn);
      else if (d.cmore) openCommentMenu(id, btn);
      else if (d.sort) {
        const state = threads.get(id) || { seq: 0, sort: 'new' };
        if (state.sort === d.sort) return;
        state.sort = d.sort;
        state.paged = false;
        threads.set(id, state);
        loadThread(id);
      } else if ('again' in d) loadThread(id);
      else if ('older' in d) loadThread(id, true);
      else if (d.un) {
        if (unfolded.has(d.un)) unfolded.delete(d.un); else unfolded.add(d.un);
        draw(id);
        $(`[data-un="${CSS.escape(d.un)}"]`, box)?.focus({ preventScroll: true });
      } else if (d.re) {
        dock.setReply({ root: d.re, target: d.reId || d.re, name: d.to || '' });
      }
    });
    host.replaceChildren(box);
    loadThread(id);
    productionReady.then(() => draw(id)); // "נעיצה" תלויה בזהות, שנטענת בנפרד
  }

  // ---------- 3. יצירת קשר: דף באתר (#/contact), והרשמה לרשימת התפוצה ----------

  const TOPICS = {
    bug: ['משהו לא עובד', 'מה קרה, ובאיזה שיעור?', 'דיווח על תקלה', 'alert', 'תקלה בשיעור או באתר'],
    improvement: ['יש לי הצעה', 'מה היה עוזר לכם?', 'הצעה לשיפור', 'spark', 'רעיון לשיפור החוויה'],
    question: ['שאלה אחרת', 'מה תרצו לשאול?', 'שאלה לצוות', 'chat', 'פנייה כללית לצוות'],
  };
  const SESS_TICKET = 'shiurim.ticketDraft';
  const ticketDraft = (() => {
    try { return { topic: '', body: '', name: '', contact: '', noReply: false, ...(JSON.parse(sessionStorage.getItem(SESS_TICKET) || '{}') || {}) }; }
    catch { return { topic: '', body: '', name: '', contact: '', noReply: false }; }
  })();
  const saveTicketDraft = () => { try { sessionStorage.setItem(SESS_TICKET, JSON.stringify(ticketDraft)); } catch {} };
  let ticketKey = newUuid(); // אותה פנייה שנשלחת שוב אחרי נפילת רשת לא נרשמת פעמיים
  let wantMail = false, wantTickets = false;
  const say = (node, message) => { node.textContent = message; node.hidden = !message; };

  const EMAIL_OK = /^[^\s@<>"'(),;:\\[\]]+@[^\s@<>"'(),;:\\[\]]+\.[^\s@<>"'(),;:\\[\]]{2,}$/;
  // השרת עונה אותה תשובה לכתובת חדשה ולכתובת שכבר ברשימה, כדי לא לגלות מי רשום
  async function subscribe(raw, container) {
    const email = String(raw || '').trim();
    if (!EMAIL_OK.test(email) || email.length > 254) throw Object.assign(new Error('כדאי לבדוק שוב את כתובת המייל.'), { field: true });
    const res = await apiFetch('/v1/subscriptions', { method: 'POST', body: { email, challenge_token: await makeChallengeToken('subscribe', container) } });
    window.ShiurimLesson.joinedMail();
    return res?.message || 'שלחנו אליכם מייל קצר לאישור. אחרי שתאשרו, השיעורים יתחילו להגיע.';
  }

  // הפניות שלי: מה שכתבו והתשובה, במכשיר שממנו כתבו. הדפדפן זוכר מזהה פנימי, שלא מוצג לאף אחד, ואת תחילת הנוסח.
  const TICKETS_KEY = 'shiurim.myTickets';
  const REF_RE = /^REF-[0-9A-F]{16}$/;

  function loadMyTickets() {
    const list = kept.get(TICKETS_KEY, []);
    return Array.isArray(list) ? list.filter((t) => t && REF_RE.test(t.reference)) : [];
  }

  function saveMyTickets(list) {
    try {
      localStorage.setItem(TICKETS_KEY, JSON.stringify(list.slice(0, 20)));
      return true;
    } catch {
      return false;
    }
  }

  function rememberTicket(ticket) {
    if (!REF_RE.test(ticket.reference || '')) return;
    saveMyTickets([
      { reference: ticket.reference, category: ticket.category, created_at: ticket.created_at, text: ticket.text, seen: null },
      ...loadMyTickets().filter((t) => t.reference !== ticket.reference),
    ]);
  }

  // ---- חשבון (רשות): כניסה עם Google, כדי ש"הפניות שלי" יופיע בכל מכשיר. נשמרים כאן מפתח כניסה, שם ומייל ----
  const ACCOUNT_KEY = 'shiurim.account';
  let account = null;
  try { account = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null'); } catch {}
  if (typeof account?.token !== 'string') account = null;

  function setAccount(next) {
    account = next;
    try { if (next) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(next)); else localStorage.removeItem(ACCOUNT_KEY); } catch {}
    paintProfile();
  }

  // כפתור הפרופיל בראש האתר (19.12.2026): עיגול אחד כמו ביוטיוב, במקום "יצירת קשר" והפעמון.
  // מחובר: האות הראשונה של השם (אין שם: של המייל), באותו צבע כמו באזור האישי. אורח: סמל אדם. מונה אחד לכל העדכונים
  let inboxUnread = 0;
  function paintProfile() {
    const btn = $('#inboxOpen'), av = $('#profileAv'), badge = $('#inboxBadge');
    if (!btn || !av) return;
    const who = account ? (String(account.name || '').trim() || String(account.email || '').trim()) : '';
    if (who) {
      av.className = 'pf-av is-in';
      av.style.setProperty('--h', HUES[[...who].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % HUES.length]);
      av.textContent = [...who][0];
    } else {
      av.className = 'pf-av';
      av.style.removeProperty('--h');
      av.innerHTML = '<svg class="i"><use href="#i-user"/></svg>';
    }
    const n = inboxUnread;
    if (badge) {
      badge.textContent = n > 9 ? '9+' : String(n);
      badge.hidden = n <= 0;
    }
    const base = who ? `האזור האישי של ${who}` : 'האזור האישי';
    btn.title = base;
    btn.setAttribute('aria-label', n > 0 ? `${base}, ${n === 1 ? 'עדכון חדש אחד' : `${n} עדכונים חדשים`}` : base);
  }
  paintProfile();

  async function accountFetch(path, opts = {}) {
    const token = account?.token;
    if (!token) throw Object.assign(new Error('החיבור לחשבון נגמר. אפשר להיכנס שוב, או להמשיך בלי חשבון.'), { status: 401 });
    try {
      return await apiFetch(path, { ...opts, headers: { ...opts.headers, Authorization: `Bearer ${token}` } });
    } catch (err) {
      if (err.status === 401 && account?.token === token) setAccount(null); // פג, או שהחשבון נמחק במכשיר אחר
      throw err;
    }
  }

  let googleScript = null;
  function loadGoogle() {
    if (window.google?.accounts?.id) return Promise.resolve();
    googleScript ||= new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = 'https://accounts.google.com/gsi/client';
      tag.async = true;
      tag.onload = resolve;
      tag.onerror = () => { googleScript = null; tag.remove(); reject(new Error('google')); };
      document.head.append(tag);
    });
    return googleScript;
  }

  // מחוברים: שם ויציאה. לא מחוברים: כפתור של Google. אם Google חסומה או לא הוגדרה, השורה פשוט לא מופיעה (או נשארת ככרטיס פרופיל).
  async function renderAccount(box, changed, opts = {}) {
    const profile = opts.profile === true;
    const say2 = (text) => { const p = $('.yt-err', box); if (p) say(p, text); };
    box.classList.toggle('is-in', Boolean(account));
    if (account) {
      box.hidden = false;
      if (profile) {
        box.innerHTML = `<div class="ct-prof-row">
          <div class="ct-prof-av is-in">${face(account.name || account.email, true)}</div>
          <div class="ct-prof-id">
            <div class="ct-prof-name"><h2>${esc(account.name || account.email)}</h2><span class="ct-sync-pill">${ic('check')}מסונכרן בכל המכשירים</span></div>
            ${account.name ? `<p class="ct-prof-sub" dir="ltr">${esc(account.email)}</p>` : ''}
          </div>
          <div class="ct-ua"><button type="button" data-out>יציאה</button><button type="button" data-del>מחיקת חשבון</button></div>
        </div><p class="yt-err" role="alert" hidden></p>`;
      } else {
        box.innerHTML = `<p>מחוברים בתור <b>${esc(account.name || account.email)}</b>${account.name ? `<small dir="ltr">${esc(account.email)}</small>` : ''}</p>
          <div class="ct-ua"><button type="button" data-out>יציאה</button><button type="button" data-del>מחיקת החשבון</button></div><p class="yt-err" role="alert" hidden></p>`;
      }
      $('[data-out]', box).addEventListener('click', () => {
        const token = account?.token;
        if (token) apiFetch('/v1/account/session', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
        window.google?.accounts?.id?.disableAutoSelect?.();
        setAccount(null);
        changed();
        signedChange();
      });
      $('[data-del]', box).addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'בטוח? למחוק'; say2('השם והמייל יימחקו. פניות שכבר נשלחו יישארו אצל צוות האתר, ולא יופיעו כאן יותר.'); return; }
        btn.disabled = true;
        try {
          await accountFetch('/v1/account', { method: 'DELETE' });
          setAccount(null);
          changed();
          signedChange();
          app?.toast?.('החשבון נמחק');
        } catch (err) {
          if (!account) { changed(); return; }
          btn.disabled = false;
          say2(err.message);
        }
      });
      return;
    }
    if (profile) {
      const guestName = authorName();
      box.hidden = false;
      box.innerHTML = `<div class="ct-prof-row">
        <div class="ct-prof-av">${face(guestName, true)}</div>
        <div class="ct-prof-id">
          <div class="ct-prof-name"><h2>${guestName ? `שלום, ${esc(guestName)}` : 'נכנסתם כאורחים'}</h2></div>
          <p class="ct-prof-sub">התגובות והפניות שלכם נשמרות בדפדפן הזה. אפשר להתחבר עם Google כדי לראות אותן בכל מכשיר.</p>
        </div>
        <div class="ct-g" hidden></div>
      </div><p class="yt-err" role="alert" hidden></p>`;
    } else {
      box.hidden = true;
      box.replaceChildren();
    }
    if (location.pathname.startsWith('/manage')) return;
    const id = (await ensureConfig())?.google_client_id;
    if (!id || account || !box.isConnected) return;
    try { await loadGoogle(); } catch { return; }
    if (account || !box.isConnected) return;
    if (!profile) {
      box.innerHTML = '<p>רוצים לראות את התשובות בכל מכשיר? אפשר להיכנס עם Google. לא חובה.</p><div class="ct-g"></div><p class="yt-err" role="alert" hidden></p>';
      box.hidden = false;
    }
    const gSlot = $('.ct-g', box);
    if (!gSlot) return;
    gSlot.hidden = false;
    window.google.accounts.id.initialize({
      client_id: id, ux_mode: 'popup', auto_select: false,
      callback: async ({ credential }) => {
        say2('');
        try {
          const res = await apiFetch('/v1/account/session', { method: 'POST', body: { credential, references: loadMyTickets().map((t) => t.reference), owner_key: inboxKey() } });
          setAccount({ token: res.token, name: res.account.name, email: res.account.email });
          if (res.account?.name) saveAuthor(res.account.name);
          saveMyTickets([]); // מעכשיו הן בחשבון
          changed();
          signedChange();
        } catch (err) {
          say2(err.message);
        }
      },
    });
    gSlot.innerHTML = '';
    window.google.accounts.id.renderButton(gSlot, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'he' });
  }

  async function lookupTickets(references, seen) {
    const res = await apiFetch('/v1/tickets/lookup', { method: 'POST', body: { references, seen } });
    return res?.items || [];
  }

  // ---- הפורטל האישי המאוחד: פרופיל, עדכונים, תגובות, פניות ויצירת קשר (#/inbox ו-#/contact) ----

  function ticketCardHtml(item, localTextMap) {
    const tKey = item.topic || item.category;
    const meta = TOPICS[tKey] || TOPICS.question;
    const wrote = item.body || localTextMap.get(item.reference) || meta[2];
    const answered = Boolean(item.reply_body);
    const badge = answered ? '<span class="inb-st is-ok">נענתה</span>' : '<span class="inb-st is-wait">בטיפול</span>';
    return `<article class="ct-tk${answered ? ' is-answered' : ''}" data-reference="${esc(item.reference)}">
      <header class="ct-tk-h">
        <span class="ct-tk-ic${answered ? ' is-ok' : ''}" aria-hidden="true">${ic(meta[3])}</span>
        <div class="ct-tk-meta">
          <div class="ct-tk-top"><b>${esc(meta[2])}</b>${badge}</div>
          <small><time datetime="${esc(item.created_at)}">${esc(ago(item.created_at))}</time></small>
        </div>
        <button type="button" class="ct-tk-del" data-hide-scope="tickets" data-hide-key="${esc(item.reference)}" aria-label="הסרת הפנייה מהתצוגה" title="הסרה מהתצוגה (לא מוחק מהאתר)">${ic('x')}</button>
      </header>
      <p class="ct-tk-msg" dir="auto">${esc(wrote)}</p>
      ${answered
        ? `<div class="ct-tk-ans"><header><span class="ct-tk-team">${ic('check')}צוות האתר</span><small><time datetime="${esc(item.replied_at)}">${esc(ago(item.replied_at))}</time></small></header><p dir="auto">${esc(item.reply_body)}</p></div>`
        : '<p class="ct-tk-wait"><i aria-hidden="true"></i>הפנייה ממתינה למענה מצוות האתר. כשנענה, התשובה תופיע כאן וגם ב"עדכונים".</p>'}
    </article>`;
  }

  function mountPersonalHub(host, initialTab = 'new', opts = {}) {
    let tab = initialTab;
    const focusMailOnLoad = opts.focusMailOnLoad === true;
    let updFilter = 'all', cmtFilter = 'all', tktFilter = 'all', ticketLimit = 6;
    let loaded = false, loadErr = '', unreadUpdates = 0, unreadTickets = 0;
    let hubData = { items: [], mine: { comments: [], tickets: [] } };
    let hubCleared = { updates: '', comments: '', tickets: '' };
    let hubHidden = { updates: new Set(), comments: new Set(), tickets: new Set() };
    let hubHiddenCounts = { updates: 0, comments: 0, tickets: 0 };
    let undoState = null, undoTimer = 0;

    const page = el(`<div class="ct inb-hub" data-hub-tab="${esc(tab)}">
      <div class="ct-head">
        <h1 class="page-title">האזור האישי</h1>
        <div class="inb-push-ctl" hidden></div>
      </div>

      <section class="ct-profile" aria-label="הפרופיל האישי">
        <div class="ct-u"></div>
        <div class="inb-info" hidden></div>
        <div class="ct-stats" hidden>
          <button type="button" class="ct-stat is-upd" data-ctab="updates"><b data-st-upd>0</b><span>עדכונים</span></button>
          <button type="button" class="ct-stat" data-ctab="comments"><b data-st-cmt>0</b><span>תגובות</span></button>
          <button type="button" class="ct-stat is-ok" data-go-tickets="all"><b data-st-tkt>0</b><span>פניות</span></button>
        </div>
      </section>

      <section class="ct-portal">
        <nav class="ct-tabs" role="tablist" aria-label="ניווט האזור האישי">
          <button type="button" role="tab" data-ctab="updates" aria-selected="false">${ic('bell')}<span>עדכונים</span><em class="ct-cnt" data-b-upd hidden>0</em></button>
          <button type="button" role="tab" data-ctab="comments" aria-selected="false">${ic('chat')}<span>תגובות</span><em class="ct-cnt" data-b-cmt hidden>0</em></button>
          <button type="button" role="tab" data-ctab="tickets" aria-selected="false">${ic('mail')}<span>פניות</span><em class="ct-cnt" data-b-tkt hidden>0</em></button>
          <button type="button" role="tab" data-ctab="new" aria-selected="false">${ic('plus')}<span>פנייה חדשה</span></button>
        </nav>

        <div class="ct-panel" data-cpanel="updates" role="tabpanel" hidden>
          <div class="inb-bar" data-upd-bar hidden>
            <div class="inb-chips" data-upd-chips role="group" aria-label="סינון עדכונים" hidden></div>
            <button type="button" class="inb-clear" data-clear-view="updates" title="מסיר את הרשימה מהתצוגה כאן בלבד. התכנים נשמרים באתר" hidden>${ic('trash')}<span>מחיקת היסטוריה</span></button>
          </div>
          <div class="inb-body" data-upd-body aria-live="polite"><p class="inb-none" role="status">טוען…</p></div>
        </div>

        <div class="ct-panel" data-cpanel="comments" role="tabpanel" hidden>
          <div class="inb-bar" data-cmt-bar hidden>
            <div class="inb-chips" data-cmt-chips role="group" aria-label="סינון תגובות" hidden></div>
            <button type="button" class="inb-clear" data-clear-view="comments" title="מסיר את ההיסטוריה מהתצוגה כאן בלבד. התגובות נשארות בשיעורים" hidden>${ic('trash')}<span>מחיקת היסטוריה</span></button>
          </div>
          <div class="inb-body" data-cmt-body aria-live="polite"><p class="inb-none" role="status">טוען…</p></div>
        </div>

        <div class="ct-panel" data-cpanel="tickets" role="tabpanel" hidden>
          <div class="ct-tbar">
            <div class="ct-flt" role="group" aria-label="סינון פניות">
              <button type="button" data-tflt="all" aria-pressed="true">הכול</button>
              <button type="button" data-tflt="answered" aria-pressed="false">נענו</button>
              <button type="button" data-tflt="open" aria-pressed="false">בטיפול</button>
            </div>
            <div class="ct-tbar-acts">
              <button type="button" class="inb-clear" data-clear-view="tickets" title="מסיר את ההיסטוריה מהתצוגה כאן בלבד. הפניות שמורות אצל הצוות" hidden>${ic('trash')}<span>מחיקת היסטוריה</span></button>
            </div>
          </div>
          <div class="ct-tk-body" aria-live="polite"><p class="inb-none" role="status">טוען פניות…</p></div>
        </div>
        <div class="inb-undo" role="status" aria-live="polite" hidden></div>

        <div class="ct-panel" data-cpanel="new" role="tabpanel" hidden>
          <div class="ct-panel-head">
            <h2>שליחת פנייה לצוות האתר</h2>
            <p class="ct-sub">רק צוות האתר רואה את ההודעה. התשובה תופיע אצלכם בלשונית "פניות" וב"עדכונים".</p>
          </div>
          <div class="ct-done" role="status" hidden></div>
          <form class="ct-f" novalidate>
            <div class="ct-topics" role="group" aria-label="נושא הפנייה">${Object.entries(TOPICS).map(([k, [name, , , icon, hint]]) =>
              `<button type="button" class="ct-topic" data-topic="${k}" aria-pressed="false"><span class="ct-topic-ic" aria-hidden="true">${ic(icon)}</span><span class="ct-topic-t"><b>${name}</b><small>${hint}</small></span></button>`).join('')}</div>
            <div class="ct-field">
              <div class="ct-flabel"><label for="ctBody">תוכן הפנייה</label><span class="ct-draft-tag" hidden>טיוטה נשמרת</span></div>
              <textarea id="ctBody" rows="4" maxlength="5000" dir="auto" aria-label="ההודעה שלכם"></textarea>
            </div>
            <div class="ct-2">
              <label>איך אפשר לחזור אליכם?<input name="back" maxlength="120" dir="auto" inputmode="email" autocomplete="email" placeholder="מייל או טלפון"></label>
              <label>שם (רשות)<input name="who" maxlength="60" autocomplete="name" dir="auto" placeholder="איך לפנות אליכם?"></label>
            </div>
            <label class="ct-n"><input name="no" type="checkbox"><span>לא צריך לחזור אליי</span></label>
            <p class="yt-err" role="alert" hidden></p>
            <div class="ct-a"><button class="yt-btn is-main">שליחת הפנייה</button><a class="yt-btn is-quiet" target="_blank" rel="noopener noreferrer">או בוואטסאפ</a></div>
          </form>
        </div>
      </section>

      <section class="ct-mail-card" id="contactMail" aria-label="השיעורים במייל">
        <div class="ct-mail-box">
          <div class="ct-mail-ic" aria-hidden="true">${ic('mail')}</div>
          <div>
            <h2>השיעורים החדשים, ישר למייל</h2>
            <p class="ct-sub">פרשה, מועדים ועיון יגיעו אליכם כשהם עולים לאתר. אפשר לבקש הסרה בכל עת, בתשובה לאחד המיילים.</p>
          </div>
        </div>
        <form class="ct-m" novalidate>
          <input type="email" inputmode="email" autocomplete="email" maxlength="254" dir="ltr" aria-label="כתובת המייל שלכם" placeholder="name@example.com">
          <button class="yt-btn is-main">הצטרפות</button>
        </form>
        <p class="yt-err" role="alert" hidden></p>
      </section>

      <p class="foot"><a href="/privacy.html" target="_blank" rel="noopener">מדיניות פרטיות</a></p>
    </div>`);

    const user = $('.ct-u', page), infoBox = $('.inb-info', page), doneBox = $('.ct-done', page), form = $('.ct-f', page);
    const updBar = $('[data-upd-bar]', page), updChips = $('[data-upd-chips]', page), updBody = $('[data-upd-body]', page);
    const cmtBar = $('[data-cmt-bar]', page), cmtChips = $('[data-cmt-chips]', page), cmtBody = $('[data-cmt-body]', page);
    const tkBody = $('.ct-tk-body', page), undoBar = $('.inb-undo', page);
    const clearBtn = (scope) => $(`[data-clear-view="${scope}"]`, page);
    const resetClearBtn = (btn) => {
      if (!btn) return;
      clearTimeout(btn._sureT);
      delete btn.dataset.sure;
      btn.classList.remove('is-sure');
      btn.disabled = false;
      btn.innerHTML = `${ic('trash')}<span>מחיקת היסטוריה</span>`;
    };
    const clearedEmptyHtml = (scope, iconName, title, hint) => `<div class="ct-empty">
      <span class="ct-empty-ic" aria-hidden="true">${ic(iconName)}</span>
      <h3>${title}</h3>
      <p>${hint}</p>
      <button type="button" class="yt-btn is-soft" data-restore-view="${scope}">שחזור ההיסטוריה</button>
    </div>`;
    const hiddenFootHtml = (scope) => {
      const n = Number(hubHiddenCounts[scope]) || 0;
      if (!n) return '';
      return `<div class="inb-hist-foot"><span>${n === 1 ? 'פריט אחד הוסר מהתצוגה' : `${n} פריטים הוסרו מהתצוגה`}</span><button type="button" class="inb-restore-link" data-restore-view="${scope}">הצגה מחדש</button></div>`;
    };
    const hideUndo = () => {
      clearTimeout(undoTimer);
      undoState = null;
      undoBar.hidden = true;
      undoBar.innerHTML = '';
    };
    const showUndo = (msg, state) => {
      clearTimeout(undoTimer);
      undoState = state;
      undoBar.innerHTML = `<span>${esc(msg)}</span><div class="inb-undo-acts">${state ? '<button type="button" class="inb-undo-btn" data-undo-hide>ביטול</button>' : ''}<button type="button" class="inb-undo-x" data-close-undo aria-label="סגירה">${ic('x')}</button></div>`;
      undoBar.hidden = false;
      undoTimer = setTimeout(hideUndo, 7000);
    };
    const text = $('textarea', form), who = $('[name=who]', form), back = $('[name=back]', form), no = $('[name=no]', form), send = $('.is-main', form), error = $('.yt-err', form), draftTag = $('.ct-draft-tag', form);

    function syncStats() {
      const updN = hubData.items.length;
      const cmtN = hubData.mine.comments.length;
      const tktN = hubData.mine.tickets.length;
      const ansN = hubData.mine.tickets.filter((x) => Boolean(x.reply_body)).length;
      const openN = tktN - ansN;
      // אין עדיין כלום: שלושה אפסים לא אומרים דבר למי שנכנס בפעם הראשונה, והשורה לא מוצגת
      $('.ct-stats', page).hidden = !(updN || cmtN || tktN);
      for (const [key, n, one, many] of [['upd', updN, 'עדכון', 'עדכונים'], ['cmt', cmtN, 'תגובה', 'תגובות'], ['tkt', tktN, 'פנייה', 'פניות']]) {
        const num = $(`[data-st-${key}]`, page);
        num.textContent = String(n);
        num.nextElementSibling.textContent = n === 1 ? one : many;
        num.closest('.ct-stat').classList.toggle('is-zero', n === 0);
      }
      $('.ct-stat.is-upd', page).classList.toggle('has-unread', unreadUpdates > 0);
      const bUpd = $('[data-b-upd]', page), bCmt = $('[data-b-cmt]', page), bTkt = $('[data-b-tkt]', page);
      bUpd.textContent = String(unreadUpdates > 0 ? unreadUpdates : updN);
      bUpd.hidden = updN <= 0;
      bUpd.classList.toggle('is-alert', unreadUpdates > 0);
      bCmt.textContent = String(cmtN);
      bCmt.hidden = cmtN <= 0;
      bTkt.textContent = String(tktN);
      bTkt.hidden = tktN <= 0;
      bTkt.classList.toggle('is-alert', unreadTickets > 0);
      $('[data-tflt="all"]', page).textContent = tktN ? `הכול (${tktN})` : 'הכול';
      $('[data-tflt="answered"]', page).textContent = ansN ? `נענו (${ansN})` : 'נענו';
      $('[data-tflt="open"]', page).textContent = openN ? `בטיפול (${openN})` : 'בטיפול';
    }

    function renderUpdates() {
      const clr = clearBtn('updates');
      if (loadErr) {
        updChips.hidden = true;
        clr.hidden = true;
        updBar.hidden = true;
        updBody.innerHTML = `<p class="inb-none" role="alert">${esc(loadErr)} <button type="button" class="yt-btn is-soft" data-retry>לנסות שוב</button></p>`;
        return;
      }
      if (!loaded) { updChips.hidden = true; clr.hidden = true; updBar.hidden = true; updBody.innerHTML = '<p class="inb-none" role="status">טוען…</p>'; return; }
      const kinds = new Set(hubData.items.map((x) => x.kind));
      updChips.hidden = kinds.size < 2;
      if (!updChips.hidden) {
        const optsList = [['all', 'הכול'], ['reply', 'תשובות'], ['approved', 'אישורים'], ['ticket', 'פניות']].filter(([k]) => k === 'all' || kinds.has(k));
        updChips.innerHTML = optsList.map(([k, l]) => `<button type="button" data-uflt="${k}" aria-pressed="${updFilter === k}">${l}</button>`).join('');
      }
      clr.hidden = !hubData.items.length;
      if (clr.hidden) resetClearBtn(clr);
      updBar.hidden = updChips.hidden && clr.hidden;
      const shown = updFilter === 'all' ? hubData.items : hubData.items.filter((x) => x.kind === updFilter);
      if (!shown.length) {
        if (!hubData.items.length && (hubCleared.updates || hubHiddenCounts.updates > 0)) {
          updBody.innerHTML = clearedEmptyHtml('updates', 'bell', 'היסטוריית העדכונים נוקתה', 'התגובות והפניות עצמן שמורות באתר ולא נמחקו.');
          return;
        }
        updBody.innerHTML = `<div class="ct-empty">
          <span class="ct-empty-ic" aria-hidden="true">${ic('bell')}</span>
          <h3>עוד אין כאן עדכונים</h3>
          <p>כשיענו לתגובה שלכם, כשתגובה שלכם תאושר או כשנענה לפנייה, זה יופיע כאן.</p>
        </div>`;
        return;
      }
      updBody.innerHTML = groupByTime(shown, (x) => x.at).map((g) => `<div class="inb-grp"><h3>${esc(g.label)}</h3><ul class="inb-l">${g.items.map(inboxRow).join('')}</ul></div>`).join('') + hiddenFootHtml('updates');
    }

    function renderComments() {
      const clr = clearBtn('comments');
      if (loadErr) {
        cmtChips.hidden = true;
        clr.hidden = true;
        cmtBar.hidden = true;
        cmtBody.innerHTML = `<p class="inb-none" role="alert">${esc(loadErr)} <button type="button" class="yt-btn is-soft" data-retry>לנסות שוב</button></p>`;
        return;
      }
      if (!loaded) { cmtChips.hidden = true; clr.hidden = true; cmtBar.hidden = true; cmtBody.innerHTML = '<p class="inb-none" role="status">טוען…</p>'; return; }
      const all = hubData.mine.comments;
      const pendN = all.filter((c) => c.status === 'pending').length;
      const pubN = all.length - pendN;
      cmtChips.hidden = !(pendN > 0 && pubN > 0);
      if (!cmtChips.hidden) {
        cmtChips.innerHTML = [['all', `הכול (${all.length})`], ['pub', `באתר (${pubN})`], ['pend', `ממתינות (${pendN})`]]
          .map(([k, l]) => `<button type="button" data-cflt="${k}" aria-pressed="${cmtFilter === k}">${l}</button>`).join('');
      }
      clr.hidden = !all.length;
      if (clr.hidden) resetClearBtn(clr);
      cmtBar.hidden = cmtChips.hidden && clr.hidden;
      const shown = all.filter((c) => cmtFilter === 'all' || (cmtFilter === 'pend' ? c.status === 'pending' : c.status !== 'pending'));
      if (!shown.length) {
        if (!all.length && (hubCleared.comments || hubHiddenCounts.comments > 0)) {
          cmtBody.innerHTML = clearedEmptyHtml('comments', 'chat', 'היסטוריית התגובות נוקתה', 'התגובות עצמן נשארות מפורסמות בשיעורים ולא נמחקו.');
          return;
        }
        cmtBody.innerHTML = `<div class="ct-empty">
          <span class="ct-empty-ic" aria-hidden="true">${ic('chat')}</span>
          <h3>עוד לא כתבתם תגובות</h3>
          <p>בכל שיעור אפשר ללחוץ על "תגובות" כדי לשאול שאלה או להשתתף בדיון, והכול יישמר כאן.</p>
        </div>`;
        return;
      }
      cmtBody.innerHTML = groupByTime(shown, (c) => c.created_at).map((g) => `<div class="inb-grp"><h3>${esc(g.label)}</h3><ul class="inb-l">${g.items.map(historyCommentRow).join('')}</ul></div>`).join('') + hiddenFootHtml('comments');
    }

    function renderTickets() {
      const clr = clearBtn('tickets');
      for (const b of $$('[data-tflt]', page)) b.setAttribute('aria-pressed', String(b.dataset.tflt === tktFilter));
      if (loadErr) {
        clr.hidden = true;
        tkBody.innerHTML = `<p class="inb-none" role="alert">${esc(loadErr)} <button type="button" class="yt-btn is-soft" data-retry>לנסות שוב</button></p>`;
        return;
      }
      if (!loaded) { clr.hidden = true; tkBody.innerHTML = '<p class="inb-none" role="status">טוען פניות…</p>'; return; }
      const all = hubData.mine.tickets;
      clr.hidden = !all.length;
      if (clr.hidden) resetClearBtn(clr);
      const list = all.filter((x) => tktFilter === 'all' || (tktFilter === 'answered' ? Boolean(x.reply_body) : !x.reply_body));
      if (!all.length) {
        if (hubCleared.tickets || hubHiddenCounts.tickets > 0) {
          tkBody.innerHTML = clearedEmptyHtml('tickets', 'mail', 'היסטוריית הפניות נוקתה', 'הפניות עצמן שמורות אצל צוות האתר ולא נמחקו.');
          return;
        }
        tkBody.innerHTML = `<div class="ct-empty">
          <span class="ct-empty-ic" aria-hidden="true">${ic('mail')}</span>
          <h3>עוד לא נשלחו פניות</h3>
          <p>יש שאלה, הצעה או תקלה בשיעור? אפשר לכתוב לנו, ותשובת הצוות תופיע כאן.</p>
          <button type="button" class="yt-btn is-main" data-go-new>${ic('plus')}<span>כתיבת פנייה ראשונה</span></button>
        </div>`;
        return;
      }
      if (!list.length) {
        tkBody.innerHTML = `<div class="ct-empty"><p>${tktFilter === 'answered' ? 'עוד אין פניות שנענו.' : 'אין כרגע פניות פתוחות בטיפול.'}</p><button type="button" class="yt-btn is-soft" data-tflt="all">הצגת כל הפניות</button></div>`;
        return;
      }
      const sorted = [...list].sort((a, b) => String(b.replied_at || b.created_at).localeCompare(String(a.replied_at || a.created_at)));
      const localMap = new Map(loadMyTickets().map((t) => [t.reference, t.text]));
      const visible = sorted.slice(0, ticketLimit), rest = sorted.length - visible.length;
      const groups = groupByTime(visible, (x) => x.replied_at || x.created_at);
      tkBody.innerHTML = groups.map((g) => `<div class="inb-grp"><h3>${esc(g.label)}</h3><div class="ct-tk-list">${g.items.map((item) => ticketCardHtml(item, localMap)).join('')}</div></div>`).join('')
        + (rest > 0 ? `<button type="button" class="yt-btn is-soft ct-more-tk" data-more-tk>הצגת עוד ${rest === 1 ? 'פנייה אחת' : `${rest} פניות`}</button>` : '')
        + hiddenFootHtml('tickets');
    }

    function renderAll() {
      if (!page.isConnected) return;
      syncStats();
      renderUpdates();
      renderComments();
      renderTickets();
    }

    function setTab(next, focusTarget) {
      tab = next;
      page.dataset.hubTab = tab;
      for (const b of $$('[data-ctab]', page)) b.setAttribute('aria-selected', String(b.dataset.ctab === tab));
      for (const p of $$('[data-cpanel]', page)) p.hidden = p.dataset.cpanel !== tab;
      if (tab === 'updates' && unreadUpdates > 0) markHubSeen();
      if (tab === 'tickets' && unreadTickets > 0) markHubSeen();
      if (focusTarget) requestAnimationFrame(() => $(focusTarget, page)?.focus({ preventScroll: true }));
    }

    async function markHubSeen() {
      try {
        await inboxFetch(true, false);
        unreadUpdates = 0;
        unreadTickets = 0;
        setInboxBadge(0);
        kept.set('shiurim.inboxTold', [...hubData.items.filter((x) => x.unread).map((x) => x.key), ...kept.get('shiurim.inboxTold', [])].slice(0, 80));
        syncStats();
      } catch {}
    }

    async function loadHub(markSeen = tab === 'updates') {
      loadErr = '';
      try {
        const res = await inboxFetch(markSeen, true);
        if (!page.isConnected) return;
        hubData = { items: res?.items || [], mine: res?.mine || { comments: [], tickets: [] } };
        hubCleared = { updates: res?.cleared?.updates || '', comments: res?.cleared?.comments || '', tickets: res?.cleared?.tickets || '' };
        hubHidden = {
          updates: new Set(res?.hidden_items?.updates || []),
          comments: new Set(res?.hidden_items?.comments || []),
          tickets: new Set(res?.hidden_items?.tickets || []),
        };
        hubHiddenCounts = {
          updates: Number(res?.hidden_counts?.updates) || 0,
          comments: Number(res?.hidden_counts?.comments) || 0,
          tickets: Number(res?.hidden_counts?.tickets) || 0,
        };
        const knownIds = new Set(hubData.mine.comments.map((c) => c.id));
        for (const p of myPending()) {
          if (hubCleared.comments && String(p.created_at || '') <= hubCleared.comments) continue;
          if (hubHidden.comments.has(p.id)) continue;
          if (!knownIds.has(p.id)) hubData.mine.comments.unshift({ id: p.id, root_id: p.parent_id || p.id, is_reply: Boolean(p.parent_id), body: p.body, status: 'pending', created_at: p.created_at, media_path: p.media, likes: 0, replies_count: 0 });
        }
        // גיבוי לפניות מקומיות ישנות ללא owner_hash
        if (!account && !hubData.mine.tickets.length) {
          const legacy = loadMyTickets();
          if (legacy.length) {
            try {
              const found = await lookupTickets(legacy.map((t) => t.reference), markSeen);
              hubData.mine.tickets = found.filter((t) => (!hubCleared.tickets || String(t.replied_at || t.created_at || '') > hubCleared.tickets) && !hubHidden.tickets.has(t.reference));
            } catch {}
          }
        }
        loaded = true;
        if (markSeen) {
          unreadUpdates = 0;
          unreadTickets = 0;
          setInboxBadge(0);
          kept.set('shiurim.inboxTold', [...hubData.items.filter((x) => x.unread).map((x) => x.key), ...kept.get('shiurim.inboxTold', [])].slice(0, 80));
        } else {
          unreadUpdates = Number(res?.unread) || 0;
          unreadTickets = hubData.items.filter((x) => x.kind === 'ticket' && x.unread).length;
          if (unreadTickets > 0 && tab === 'new' && !focusMailOnLoad && !ticketDraft.body.trim()) {
            setTab('tickets');
          }
        }
        renderAll();
      } catch (err) {
        if (!page.isConnected) return;
        loadErr = err.message || 'לא ניתן לטעון את האזור האישי כרגע.';
        loaded = true;
        renderAll();
      } finally {
        if (page.isConnected) renderAccount(user, switched, { profile: true });
      }
    }

    const fill = () => {
      if (!account) return;
      if (!who.value) who.value = account.name || '';
      if (!back.value) back.value = account.email;
      Object.assign(ticketDraft, { name: who.value, contact: back.value });
    };
    const switched = () => {
      if (!account) {
        who.value = back.value = '';
        Object.assign(ticketDraft, { name: '', contact: '' });
      }
      fill();
      ticketKey = newUuid();
      loaded = false;
      renderAll();
      loadHub(tab === 'updates');
      renderAccount(user, switched, { profile: true });
    };
    const show = () => {
      back.disabled = no.checked;
      text.placeholder = TOPICS[ticketDraft.topic]?.[1] || 'כתבו כאן את הפנייה שלכם…';
      draftTag.hidden = !text.value.trim();
      for (const card of $$('[data-topic]', form)) {
        const on = card.dataset.topic === ticketDraft.topic;
        card.setAttribute('aria-pressed', String(on));
        card.classList.toggle('is-on', on);
      }
      const body = ticketDraft.body.trim().slice(0, 1500);
      $('.ct-a a', form).href = `https://wa.me/${CONTACT_PHONE}?text=${encodeURIComponent(body ? `שלום דניאל,\n${body}` : 'שלום דניאל, פנייה מאתר שיעורי הרב:')}`;
    };
    const changed = () => { Object.assign(ticketDraft, { body: text.value, name: who.value, contact: back.value, noReply: no.checked }); saveTicketDraft(); ticketKey = newUuid(); show(); };
    text.value = ticketDraft.body;
    who.value = ticketDraft.name || authorName();
    back.value = ticketDraft.contact;
    no.checked = ticketDraft.noReply;
    fill();
    show();
    form.addEventListener('input', changed);
    form.addEventListener('focusin', preloadTurnstile, { once: true });
    for (const card of $$('[data-topic]', form)) card.addEventListener('click', () => { ticketDraft.topic = card.dataset.topic; changed(); text.focus(); });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (send.disabled) return;
      const body = text.value.trim(), contact = no.checked ? '' : back.value.trim(), channel = contactChannel(contact), topic = ticketDraft.topic || 'question', category = topic === 'question' ? 'improvement' : topic;
      say(error, '');
      if (body.length < 3) { say(error, 'עוד לא כתבתם מה תרצו לומר.'); text.focus(); return; }
      if (!no.checked && !channel) {
        say(error, contact ? 'כדאי לבדוק שוב את המייל או את הטלפון.' : 'כתבו מייל או טלפון, כדי שנוכל לחזור אליכם. אם לא צריך תשובה, סמנו את זה.');
        back.focus();
        return;
      }
      send.disabled = true;
      send.textContent = 'שולח…';
      for (const field of [text, who, back]) field.readOnly = true;
      try {
        const token = await makeChallengeToken('ticket_create', form), signed = Boolean(account);
        const res = await (signed ? accountFetch : apiFetch)('/v1/tickets', {
          method: 'POST',
          headers: { 'Idempotency-Key': ticketKey },
          body: {
            category, ...(topic === 'question' && { topic }), body, sender_name: who.value.trim() || null, contact: contact || null, no_reply: no.checked,
            site_reply: !no.checked && saveMyTickets(loadMyTickets()),
            ...(!no.checked && { owner_key: inboxKey(true) }),
            challenge_token: token,
          },
        });
        if (!no.checked && !signed) rememberTicket({ reference: res?.reference, category, created_at: res?.created_at, text: body.slice(0, 500) });
        const wasNoReply = no.checked;
        Object.assign(ticketDraft, { topic: '', body: '' });
        saveTicketDraft();
        ticketKey = newUuid();
        text.value = '';
        show();
        doneBox.innerHTML = `<div class="ct-done-ic" aria-hidden="true">${ic('check')}</div>
          <div class="ct-done-b">
            <b>הפנייה נשלחה בהצלחה</b>
            <p>${wasNoReply ? 'קיבלנו, תודה שכתבתם.' : 'כשתהיה תשובה היא תופיע בלשונית "פניות" וגם ב"עדכונים".'}</p>
            <div class="ct-done-acts">
              ${wasNoReply ? '' : '<button type="button" class="yt-btn is-main" data-go-tickets="all">צפייה בפניות שלי</button>'}
              <button type="button" class="yt-btn is-quiet" data-close-done>פנייה נוספת</button>
            </div>
          </div>`;
        doneBox.hidden = false;
        loadHub(false);
        if (doneBox.isConnected) doneBox.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
        else app?.toast?.('הפנייה התקבלה');
        refreshAdminBadge();
      } catch (err) {
        if (err.status === 401 && !account) renderAccount(user, switched, { profile: true });
        if (form.isConnected) say(error, withSaved(err)); else app?.toast?.('הפנייה לא נשלחה. הטקסט שמור באזור האישי.');
      } finally {
        send.disabled = false;
        send.textContent = 'שליחת הפנייה';
        for (const field of [text, who, back]) field.readOnly = false;
      }
    });

    const mail = $('#contactMail', page), mailForm = $('form', mail), mailInput = $('input', mail), mailBtn = $('button', mail), mailError = $('.yt-err', mail);
    mailInput.addEventListener('focus', preloadTurnstile, { once: true });
    mailForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (mailBtn.disabled) return;
      say(mailError, '');
      mailBtn.disabled = true;
      mailBtn.textContent = 'שולח…';
      try {
        const message = await subscribe(mailInput.value, mailForm);
        mailForm.replaceWith(el(`<p class="ct-ok" role="status">${ic('check')}<span>${esc(message)}</span></p>`));
      } catch (err) {
        say(mailError, err.message);
        mailBtn.disabled = false;
        mailBtn.textContent = 'הצטרפות';
        if (err.field) mailInput.focus();
      }
    });

    async function hideSingleItem(scope, itemKey, btn) {
      if (btn.disabled) return;
      btn.disabled = true;
      let removed = null, idx = -1;
      if (scope === 'updates') { idx = hubData.items.findIndex((x) => x.key === itemKey); if (idx >= 0) removed = hubData.items[idx]; }
      else if (scope === 'comments') { idx = hubData.mine.comments.findIndex((x) => x.id === itemKey); if (idx >= 0) removed = hubData.mine.comments[idx]; }
      else if (scope === 'tickets') { idx = hubData.mine.tickets.findIndex((x) => x.reference === itemKey); if (idx >= 0) removed = hubData.mine.tickets[idx]; }
      try {
        await inboxClear(scope, false, itemKey);
        hubHidden[scope].add(itemKey);
        if (scope === 'updates' && idx >= 0) {
          if (removed?.unread) { unreadUpdates = Math.max(0, unreadUpdates - 1); setInboxBadge(unreadUpdates); if (removed.kind === 'ticket') unreadTickets = Math.max(0, unreadTickets - 1); }
          hubData.items.splice(idx, 1);
        } else if (scope === 'comments' && idx >= 0) {
          hubData.mine.comments.splice(idx, 1);
        } else if (scope === 'tickets' && idx >= 0) {
          hubData.mine.tickets.splice(idx, 1);
        }
        hubHiddenCounts[scope] = (Number(hubHiddenCounts[scope]) || 0) + 1;
        renderAll();
        showUndo('הפריט הוסר מהתצוגה (התוכן נשמר באתר)', { kind: 'item', scope, itemKey, item: removed, idx });
      } catch (err) {
        btn.disabled = false;
        showUndo(err.message || 'לא ניתן להסיר כרגע.', null);
      }
    }

    async function undoHide() {
      const st = undoState;
      if (!st) return;
      hideUndo();
      try {
        await inboxClear(st.scope, true, st.itemKey);
        hubHidden[st.scope].delete(st.itemKey);
        hubHiddenCounts[st.scope] = Math.max(0, (Number(hubHiddenCounts[st.scope]) || 0) - 1);
        if (st.item) {
          const list = st.scope === 'updates' ? hubData.items : st.scope === 'comments' ? hubData.mine.comments : hubData.mine.tickets;
          list.splice(Math.min(Math.max(0, st.idx), list.length), 0, st.item);
          renderAll();
        } else {
          loaded = false;
          renderAll();
          await loadHub(false);
        }
        app?.toast?.('הפריט הוחזר לתצוגה');
      } catch (err) {
        app?.toast?.(err.message || 'לא ניתן לשחזר כרגע.');
      }
    }

    async function clearView(scope, btn) {
      if (!btn.dataset.sure) {
        btn.dataset.sure = '1';
        btn.classList.add('is-sure');
        btn.innerHTML = `${ic('trash')}<span>בטוח? מחיקת היסטוריה</span>`;
        btn._sureT = setTimeout(() => resetClearBtn(btn), 5000);
        return;
      }
      clearTimeout(btn._sureT);
      btn.disabled = true;
      const prevCount = scope === 'updates' ? hubData.items.length : scope === 'comments' ? hubData.mine.comments.length : hubData.mine.tickets.length;
      try {
        const res = await inboxClear(scope, false);
        hubCleared[scope] = res?.cleared_at || new Date().toISOString();
        hubHiddenCounts[scope] = (Number(hubHiddenCounts[scope]) || 0) + prevCount;
        if (scope === 'updates') { hubData.items = []; unreadUpdates = 0; unreadTickets = 0; setInboxBadge(0); }
        else if (scope === 'comments') { hubData.mine.comments = []; }
        else if (scope === 'tickets') { hubData.mine.tickets = []; }
        resetClearBtn(btn);
        renderAll();
        showUndo('ההיסטוריה נוקתה מהתצוגה (התכנים נשמרים באתר)', null);
      } catch (err) {
        resetClearBtn(btn);
        app?.toast?.(err.message || 'לא ניתן לנקות את ההיסטוריה כרגע.');
      }
    }

    async function restoreView(scope, btn) {
      btn.disabled = true;
      hideUndo();
      try {
        await inboxClear(scope, true);
        hubCleared[scope] = '';
        hubHidden[scope].clear();
        hubHiddenCounts[scope] = 0;
        loaded = false;
        renderAll();
        await loadHub(false);
        app?.toast?.('ההיסטוריה מוצגת שוב');
      } catch (err) {
        btn.disabled = false;
        app?.toast?.(err.message || 'לא ניתן לשחזר את התצוגה כרגע.');
      }
    }

    page.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (btn) {
        const d = btn.dataset;
        if (d.hideKey && d.hideScope) { hideSingleItem(d.hideScope, d.hideKey, btn); return; }
        if ('undoHide' in d) { undoHide(); return; }
        if ('closeUndo' in d) { hideUndo(); return; }
        if (d.ctab) { hideUndo(); setTab(d.ctab); return; }
        if ('goNew' in d) { doneBox.hidden = true; hideUndo(); setTab('new', '#ctBody'); return; }
        if (d.goTickets) { tktFilter = d.goTickets; ticketLimit = 6; setTab('tickets'); renderTickets(); return; }
        if ('closeDone' in d) { doneBox.hidden = true; text.focus(); return; }
        if (d.uflt) { updFilter = d.uflt; renderUpdates(); return; }
        if (d.cflt) { cmtFilter = d.cflt; renderComments(); return; }
        if (d.tflt) { tktFilter = d.tflt; ticketLimit = 6; renderTickets(); return; }
        if ('moreTk' in d) { ticketLimit += 10; renderTickets(); return; }
        if ('retry' in d) { loaded = false; renderAll(); loadHub(tab === 'updates'); return; }
        if (d.clearView) { clearView(d.clearView, btn); return; }
        if (d.restoreView) { restoreView(d.restoreView, btn); return; }
        if (d.delPending) {
          btn.disabled = true;
          const ok = await deleteMyPending(d.delPending, d.media);
          if (ok) {
            hubData.mine.comments = hubData.mine.comments.filter((c) => c.id !== d.delPending);
            renderAll();
          } else btn.disabled = false;
          return;
        }
      }
      const tkLink = e.target.closest('a[data-open-tickets]');
      if (tkLink) { e.preventDefault(); tktFilter = 'all'; setTab('tickets'); return; }
      const a = e.target.closest('a[data-seek]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      seekComment(a.dataset.media, a.dataset.seek, a.dataset.root);
      window.ShiurimLesson.openComments(a.dataset.media);
    });

    host.replaceWith(page);
    setTab(tab);
    renderAccount(user, switched, { profile: true });
    renderPush($('.inb-push-ctl', page), infoBox);
    loadHub(tab === 'updates');
    if (focusMailOnLoad) setTimeout(focusMail, 80);
  }

  function mountContact(host) {
    const startTab = wantTickets ? 'tickets' : 'new';
    const goMail = wantMail;
    wantMail = false;
    wantTickets = false;
    mountPersonalHub(host, startTab, { focusMailOnLoad: goMail });
  }

  function focusMail() {
    wantMail = false;
    $('#contactMail')?.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    $('#contactMail input')?.focus({ preventScroll: true });
  }

  function openContact(mail = false) {
    wantMail = mail === true;
    if (!app) location.hash = '#/contact';
    else if (wantMail && $('#contactMail')) focusMail();
    else app.navigate('#/contact');
  }

  // ---- אישור ההרשמה מהקישור שבמייל (?confirm=...): כרטיס אחד, כי לכאן מגיעים ישר מהמייל ----

  const feedback = $('#feedback');
  const confirmView = $('#mailConfirmView');
  const confirmBtn = $('#mailConfirmBtn');
  const confirmError = $('#mailConfirmError');
  let pendingConfirmToken = '';
  let earlyConfirmHandled = false;

  function confirmInvalid(message) {
    $('#mailConfirmTitle').textContent = 'הקישור אינו תקף';
    $('#mailConfirmText').hidden = true;
    $('#mailConfirmFoot').hidden = true;
    say(confirmError, message || 'ייתכן שעבר התוקף של הקישור או שההרשמה כבר אושרה.');
    confirmBtn.hidden = true;
    $('#mailConfirmRetry').hidden = false;
  }

  function openMailConfirm(token) {
    pendingConfirmToken = String(token || '').trim();
    feedback.hidden = false;
    document.body.classList.add('feedback-open');
    app?.pushOverlay?.('contact', () => closeMailConfirm(true));
    if (!/^[A-Za-z0-9_-]{30,80}$/.test(pendingConfirmToken)) confirmInvalid('ייתכן שעבר התוקף של הקישור או שההרשמה כבר אושרה. אפשר להירשם שוב.');
    feedback.querySelector('.feedback-panel').focus({ preventScroll: true });
  }

  function closeMailConfirm(fromPop = false) {
    resetSheet(feedback);
    feedback.hidden = true;
    if (fromPop !== true) app?.popOverlay?.('contact');
    if ($('#adminLayer').hidden) document.body.classList.remove('feedback-open');
  }

  confirmBtn?.addEventListener('click', async () => {
    say(confirmError, '');
    setBusy(confirmBtn, true, 'מאשר…');
    try {
      const res = await apiFetch('/v1/subscriptions/confirm', { method: 'POST', body: { token: pendingConfirmToken } });
      pendingConfirmToken = '';
      confirmView.hidden = true;
      if (res?.message) $('#mailConfirmDoneText').textContent = res.message;
      $('#mailConfirmDone').hidden = false;
      window.ShiurimLesson.joinedMail();
    } catch (err) {
      if (err.status) confirmInvalid(err.message);
      else say(confirmError, err.message); // לא הגיעה תשובה: הקישור עדיין תקף, והכפתור נשאר
    } finally {
      setBusy(confirmBtn, false);
    }
  });
  $('#mailConfirmRetry')?.addEventListener('click', () => { closeMailConfirm(); setTimeout(() => openContact(true), 60); });
  for (const id of ['#feedbackClose', '#mailConfirmClose']) $(id)?.addEventListener('click', () => closeMailConfirm());
  feedback?.addEventListener('click', (e) => { if (e.target === feedback) closeMailConfirm(); });

  function makeSvgIcon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'i');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${id}`);
    svg.appendChild(use);
    return svg;
  }

  // ---------- 4. מסך הניהול: רשימה אחת של מה שמחכה, והשיחה לידה (17.12.2026, מ-238) ----------
  // כל פעולה מוצגת מיד, אבל נשלחת לשרת רק כעבור כמה שניות (או בפעולה הבאה, או ביציאה מהדף). עד אז "ביטול" מבטל אותה לגמרי.

  const adminLayer = $('#adminLayer');
  const adminOpenBtn = $('#adminOpen');
  const adminPendingBadge = $('#adminPendingBadge');
  const admViews = $('#adminViews');
  const admKinds = $('#adminKinds');
  const admRows = $('#adminRows');
  const admConv = $('#adminConv');
  const admSearch = $('#adminSearch');
  const admQuery = $('#adminQuery');
  const admMenu = $('#adminMenu');
  const admToast = $('#adminToast');

  const ADMIN_UNDO_MS = 7000;
  const ADMIN_SMALL = matchMedia('(max-width: 859px)');
  const OPEN_TICKET = ['new', 'in_progress', 'waiting_for_sender'];
  const OFFICIAL_NAME = { rabbi: 'הרב ולדומירסקי', admin: 'דניאל (צוות האתר)' };

  let adminItems = null;      // תגובות ופניות יחד; null = עוד לא נטען
  let adminMore = { c: null, t: null }; // offset לעמוד הבא, אם יש מעבר לאצווה הראשונה
  let adminLoadingMore = false;
  let adminPushOn = false;
  let adminView = 'wait';     // 'wait' | 'done' | 'hidden'
  let adminKind = 'all';      // סינון בתוך התצוגה; ר' ADMIN_KINDS
  let adminCur = null;        // key של הפריט הפתוח
  let adminEdit = null;       // key של תשובה שנמצאת בעריכה
  let adminConvSig = '';      // מה מוצג בשיחה; לא מציירים מחדש באמצע כתיבה אם דבר לא השתנה
  let adminLoadSeq = 0;
  let adminLoadError = '';
  let adminLockUntil = 0;
  let adminOp = null;         // הפעולה האחרונה, כל עוד אפשר לבטל אותה
  let adminInflight = 0;
  let adminSaving = Promise.resolve();
  let adminFailure = null;
  let adminToastTimer = 0;
  let adminMenuBtn = null;
  const adminBump = new Map();     // `${key}:${version}` -> הגרסה אחרי פעולה שלנו
  const adminReplyKeys = new Map(); // אותו טקסט שנשלח שוב אחרי תקלה לא יתפרסם פעמיים

  function h(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else if (k in node && typeof v !== 'string') node[k] = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
    return node;
  }

  const isReported = (x) => x.kind === 'c' && x.status === 'published' && Number(x.open_reports_count) > 0;
  const adminGroup = (x) => {
    if (x.kind === 'c') return x.status === 'pending' || isReported(x) ? 'wait' : x.status === 'published' ? 'done' : 'hidden';
    return OPEN_TICKET.includes(x.state) ? 'wait' : x.state === 'spam' ? 'hidden' : 'done';
  };
  // תשובה רשמית שפורסמה מוצגת בתוך השיחה, לא כשורה נפרדת
  const isAdminRow = (x) => !(x.kind === 'c' && x.parent_id && x.author_role !== 'guest' && adminGroup(x) === 'done');
  const ADMIN_KINDS = {
    all: ['הכול', () => true],
    c: ['תגובות', (x) => x.kind === 'c'],
    t: ['פניות', (x) => x.kind === 't'],
    rep: ['דיווחים', isReported],
    prog: ['בטיפול', (x) => ['in_progress', 'waiting_for_sender'].includes(x.state)],
  };
  const adminKindsNow = () => (getCurrentRole() === 'rabbi' ? [] : adminView === 'wait' ? ['all', 'c', 't', 'rep', 'prog'] : ['all', 'c', 't']);

  // העדפות שנשמרות בדפדפן הזה בלבד: סדר הרשימה, ונוסחי תשובה לשימוש חוזר
  const ADMIN_PREFS_KEY = 'shiurim.adminPrefs';
  function adminPrefs(change) {
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(ADMIN_PREFS_KEY) || '{}') || {}; } catch {}
    if (change) {
      prefs = { ...prefs, ...change };
      try { localStorage.setItem(ADMIN_PREFS_KEY, JSON.stringify(prefs)); } catch {}
    }
    return { oldFirst: prefs.oldFirst === true, phrases: Array.isArray(prefs.phrases) ? prefs.phrases.filter((p) => typeof p === 'string') : [] };
  }

  const adminFind = (key) => (adminItems || []).find((x) => x.key === key) || null;
  const adminRootOf = (x) => (x.parent_id ? adminFind(`c:${x.parent_id}`) : x);
  const adminName = (x) => (x.kind === 'c' ? x.display_name : x.sender_name) || 'פונה בלי שם';
  const adminIsOwn = (m) => m.kind === 'c' && !m.temp && m.author_role === getCurrentRole() && (LOCAL_MODE || m.author_id === productionIdentity.actor_id);
  const adminLesson = (x) => (x.media_path && app?.byId?.[x.media_path]) || null;

  function adminTopic(x) {
    if (x.kind === 't') return x.topic === 'question' ? 'שאלה' : x.category === 'improvement' ? 'הצעה לשיפור' : 'דיווח על תקלה';
    const it = adminLesson(x);
    return window.ShiurimLesson.he((it && app.fullName?.(it)) || x.lesson_title || 'שיעור');
  }

  function adminVisible() {
    const flat = (s) => String(s).toLowerCase().replace(/["'״׳]/g, ''); // תשפז ותשפ״ז הם אותו חיפוש
    const q = flat(admQuery.value.trim());
    const list = (adminItems || []).filter(isAdminRow).filter((x) => (q
      ? [adminName(x), x.body, x.reply_body, adminTopic(x), x.contact, x.contact_if_provided, x.account_email, x.reference].filter(Boolean).map(flat).join(' ').includes(q)
      : adminGroup(x) === adminView && ADMIN_KINDS[adminKind][1](x)));
    return adminPrefs().oldFirst ? list.reverse() : list;
  }

  function adminAgo(iso) {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const minutes = Math.floor((now - d) / 60000);
    const time = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (minutes < 1) return 'עכשיו';
    if (minutes < 60) return minutes === 1 ? 'לפני דקה' : `לפני ${minutes} דק׳`;
    if (days <= 0) return `היום ${time}`;
    if (days === 1) return `אתמול ${time}`;
    if (days === 2) return 'לפני יומיים';
    if (days < 7) return `לפני ${days} ימים`;
    return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
  }
  const adminTime = (iso) => h('time', { datetime: iso || '', title: formatDateHe(iso) }, adminAgo(iso));

  // ---- טעינה ----

  async function loadAdmin(more = false) {
    const seq = ++adminLoadSeq;
    const role = getCurrentRole();
    const headers = getAdminHeaders(role);
    const cOff = more ? adminMore.c : 0;
    const tOff = more ? adminMore.t : 0;
    const [comments, tickets] = await Promise.all([
      cOff !== null ? apiFetch(`/v1/admin/comments${cOff ? `?offset=${cOff}` : ''}`, { headers }) : { items: [], has_more: false, next_offset: null },
      role === 'admin' && tOff !== null ? apiFetch(`/v1/admin/tickets${tOff ? `?offset=${tOff}` : ''}`, { headers }) : { items: [], has_more: false, next_offset: null },
    ]);
    // פעולה שעוד לא נשמרה: מה שעל המסך עדכני יותר. טוענים שוב אחרי השמירה.
    if (seq !== adminLoadSeq || adminOp || adminInflight) return;
    const fresh = [
      ...(comments.items || []).map((x) => ({ ...x, kind: 'c', key: `c:${x.id}` })),
      ...(tickets.items || []).map((x) => ({ ...x, kind: 't', key: `t:${x.id}` })),
    ];
    if (more && adminItems) {
      const seen = new Set(adminItems.map((x) => x.key));
      adminItems = [...adminItems, ...fresh.filter((x) => !seen.has(x.key))];
    } else {
      adminItems = fresh;
      adminBump.clear();
    }
    adminItems.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
    adminMore = {
      c: comments.has_more ? comments.next_offset : null,
      t: role === 'admin' && tickets.has_more ? tickets.next_offset : null,
    };
  }

  async function loadMoreAdmin() {
    if (adminLoadingMore || (adminMore.c === null && adminMore.t === null)) return;
    adminLoadingMore = true;
    renderAdminList();
    try {
      await loadAdmin(true);
    } catch (e) {
      showAdminToast(e.status ? e.message : 'לא ניתן לטעון עוד פריטים כרגע.', '', null, 5000);
    } finally {
      adminLoadingMore = false;
      renderAdmin();
    }
  }

  async function refreshAdminBadge() {
    const role = getCurrentRole();
    if (!isLocalOrAdmin() || role === 'guest') { adminOpenBtn.hidden = true; return; }
    adminOpenBtn.hidden = false;
    const label = adminOpenBtn.querySelector('span');
    if (label) label.textContent = role === 'rabbi' ? 'שאלות לרב' : 'ניהול';
    try {
      await loadAdmin();
      adminLoadError = '';
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        productionIdentity = { role: 'guest', actor_id: null };
        adminOpenBtn.hidden = true;
        if (!adminLayer.hidden) {
          closeAdmin();
          app?.toast?.('פג תוקף הכניסה לניהול. צריך להיכנס שוב.');
        }
        return;
      }
      adminLoadError = error.status ? error.message : 'אין חיבור לשרת.';
    }
    renderAdmin();
  }

  function renderAdmin() {
    const waiting = (adminItems || []).filter((x) => isAdminRow(x) && adminGroup(x) === 'wait').length;
    adminPendingBadge.textContent = String(waiting);
    adminPendingBadge.hidden = !waiting;
    if (adminLayer.hidden) return;
    if (adminCur && !adminFind(adminCur)) { adminCur = null; adminEdit = null; }
    if (!adminCur && !ADMIN_SMALL.matches) adminCur = adminVisible()[0]?.key ?? null;
    renderAdminList();
    renderAdminConv();
    if (!adminCur && adminLayer.classList.contains('is-open')) closeAdminConv();
  }

  // ---- הרשימה ----

  function adminThumb(x) {
    if (x.kind === 't') return h('span', { class: 'adm-thumb is-icon' }, makeSvgIcon(x.topic === 'question' ? 'message' : x.category === 'improvement' ? 'bulb' : 'alert'));
    const it = adminLesson(x);
    return it ? h('img', { class: 'adm-thumb', src: app.IMG(app.artOf(it), 160, 160), alt: '', loading: 'lazy' })
      : h('span', { class: 'adm-thumb is-icon' }, makeSvgIcon('message'));
  }

  function adminTag(x) {
    if (adminDrafts.has(x.key)) return ['טיוטה'];
    if (isReported(x)) return ['דווחה', true];
    if (x.kind === 'c' && x.pinned) return ['נעוצה'];
    if (['in_progress', 'waiting_for_sender'].includes(x.state)) return ['בטיפול'];
    if (admQuery.value.trim() && adminGroup(x) !== 'wait') return [adminGroup(x) === 'done' ? (x.kind === 'c' ? 'באתר' : 'טופל') : 'מוסתר'];
    return null;
  }

  function adminEmpty(title, sub, action) {
    return h('div', { class: 'adm-none' }, title && h('b', null, title), sub, action);
  }

  function renderAdminList() {
    const isRabbi = getCurrentRole() === 'rabbi';
    const searching = !admSearch.hidden;
    $('#adminTitle').textContent = isRabbi ? 'שאלות ותגובות' : 'תגובות ופניות';
    const waiting = (adminItems || []).filter((x) => isAdminRow(x) && adminGroup(x) === 'wait').length;
    const views = isRabbi ? [['wait', 'מחכה לרב'], ['done', 'באתר']] : [['wait', 'מחכה לך'], ['done', 'טופל'], ['hidden', 'מוסתר']];
    admViews.hidden = searching;
    admViews.replaceChildren(...views.map(([id, label]) => h('button', {
      type: 'button', 'data-adm-view': id, 'aria-pressed': String(adminView === id),
      onclick: () => {
        adminView = id;
        adminKind = 'all';
        adminEdit = null;
        adminCur = ADMIN_SMALL.matches ? null : adminVisible()[0]?.key ?? null;
        admRows.scrollTop = 0;
        renderAdmin();
      },
    }, label, id === 'wait' && waiting ? h('span', { class: 'n' }, String(waiting)) : null)));

    const kinds = adminKindsNow();
    admKinds.hidden = searching || !kinds.length;
    const inView = (adminItems || []).filter((x) => isAdminRow(x) && adminGroup(x) === adminView);
    admKinds.replaceChildren(...kinds.map((id) => {
      const n = inView.filter(ADMIN_KINDS[id][1]).length;
      return h('button', {
        type: 'button', 'data-adm-kind': id, 'aria-pressed': String(adminKind === id),
        onclick: () => {
          adminKind = id;
          adminEdit = null;
          adminCur = ADMIN_SMALL.matches ? null : adminVisible()[0]?.key ?? null;
          admRows.scrollTop = 0;
          renderAdmin();
          $$('[data-adm-kind]', admKinds).find((b) => b.dataset.admKind === id)?.focus({ preventScroll: true });
        },
      }, ADMIN_KINDS[id][0], id !== 'all' && n ? h('span', { class: 'n' }, String(n)) : null);
    }));

    const scroll = admRows.scrollTop;
    const focusKey = admRows.contains(document.activeElement) ? document.activeElement.closest('[data-key]')?.dataset.key : null;
    if (!adminItems) {
      admRows.replaceChildren(adminLoadError
        ? adminEmpty('הרשימה לא נטענה', adminLoadError, h('button', { type: 'button', class: 'adm-btn sec', onclick: () => { adminLoadError = ''; renderAdminList(); refreshAdminBadge(); } }, 'לנסות שוב'))
        : adminEmpty('', 'טוען…'));
      return;
    }
    const rows = adminVisible().map((x) => {
      const on = x.key === adminCur;
      const canApprove = !isRabbi && x.kind === 'c' && x.status === 'pending'; // הרב רק משיב; אישור אצל דניאל (26.11)
      const tag = adminTag(x);
      return h('div', { class: `adm-row${on ? ' is-on' : ''}${canApprove ? ' can-ok' : ''}`, 'data-key': x.key },
        h('button', { type: 'button', class: 'adm-row-main', 'aria-current': on ? 'true' : null, onclick: () => openAdminItem(x.key) },
          adminThumb(x),
          h('span', { class: 'adm-row-txt' },
            h('span', { class: 'adm-row-1' }, h('b', null, h('bdi', null, adminName(x))), adminTime(x.created_at)),
            h('span', { class: 'adm-row-2', dir: 'auto' }, x.body),
            h('span', { class: 'adm-row-3' }, tag && h('span', { class: `adm-tag${tag[1] ? ' is-warn' : ''}` }, tag[0]), tag && ' · ', adminTopic(x)))),
        canApprove && h('button', { type: 'button', class: 'adm-ok', 'data-adm-ok': '', title: 'אישור ופרסום', 'aria-label': `אישור ופרסום התגובה של ${adminName(x)}`, onclick: () => adminAct('publish', x) }, makeSvgIcon('check')));
    });
    const hasMore = adminMore.c !== null || adminMore.t !== null;
    const moreBtn = hasMore ? h('button', { type: 'button', class: 'adm-btn sec adm-more', disabled: adminLoadingMore, onclick: loadMoreAdmin }, adminLoadingMore ? 'טוען…' : 'טעינת עוד') : null;
    admRows.replaceChildren(...(rows.length ? [...rows, moreBtn].filter(Boolean) : [
      admQuery.value.trim() ? adminEmpty('לא נמצא', 'אפשר לנסות שם אחר או מילה אחרת.')
        : adminKind !== 'all' ? adminEmpty('', { c: 'אין כאן תגובות.', t: 'אין כאן פניות.', rep: 'אין תגובות שדווחו.', prog: 'אין פניות בטיפול.' }[adminKind])
        : adminView === 'wait' ? adminEmpty('הכול טופל', isRabbi ? 'אין תגובות שמחכות.' : 'אין תגובות או פניות שמחכות.')
          : adminEmpty('', 'אין כאן כלום.'),
      moreBtn].filter(Boolean)));
    admRows.scrollTop = scroll;
    if (focusKey) ($$('[data-key]', admRows).find((r) => r.dataset.key === focusKey) || $('[data-key]', admRows))?.querySelector('button')?.focus({ preventScroll: true });
  }

  // ---- השיחה ----

  function adminThread(x) {
    const root = x.parent_id || x.id;
    return adminItems
      .filter((m) => m.kind === 'c' && (m.id === root || m.parent_id === root) && (m.key === x.key || ['pending', 'published'].includes(m.status)))
      .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  }

  // לתגובה מוסתרת, או כזו שהתגובה הראשית שלה לא באתר, השרת לא מקבל תשובה
  function adminCanReply(x) {
    if (x.kind === 't') return x.state !== 'spam' && !x.reply_body && Boolean(x.site_reply || contactChannel(x.contact));
    return ['pending', 'published'].includes(x.status) && (!x.parent_id || adminRootOf(x)?.status === 'published');
  }

  // התשובה נשמרת באתר, והפונה רואה אותה תחת "הפניות שלי" במכשיר שממנו כתב. מייל, וואטסאפ וחיוג הם קישורים שדניאל פותח בעצמו.
  function ticketNote(x) {
    if (x.no_reply && !x.reply_body) return ['info', 'כתבו שלא צריך לחזור אליהם.'];
    if (x.account_id && !x.reply_seen_at) return x.reply_body ? ['clock', 'התשובה מחכה בחשבון שלהם באתר. עוד לא ראו אותה.'] : ['info', 'התשובה תופיע בחשבון שלהם באתר, בכל מכשיר.'];
    if (x.reply_body && x.reply_seen_at) return ['check', 'ראו את התשובה באתר.'];
    if (x.site_reply) return x.reply_body ? ['clock', 'התשובה מחכה להם באזור האישי באתר. עוד לא ראו אותה.'] : ['info', 'התשובה תופיע אצלם באתר, באזור האישי.'];
    return ['info', contactChannel(x.contact) ? 'התשובה לא תופיע אצלם באתר. אפשר לחזור ישירות, לפי הפרטים.' : 'לא השאירו פרטים, והתשובה לא תופיע אצלם באתר.', true];
  }

  function adminMessage({ name, at, body, official, muted, focused, label, tools }) {
    return h('article', { class: `adm-msg${official ? ' is-answer' : ''}${muted ? ' is-muted' : ''}${focused ? ' is-focus' : ''}` },
      h('div', { class: 'adm-msg-h' }, h('b', null, h('bdi', null, name)), adminTime(at), label && h('span', null, label), tools?.some(Boolean) && h('div', { class: 'adm-tools' }, ...tools)),
      h('div', { class: 'adm-msg-b', dir: 'auto' }, body));
  }
  const adminNote = (icon, text, warn) => h('p', { class: `adm-note${warn ? ' is-warn' : ''}` }, makeSvgIcon(icon), h('span', null, text));
  const adminTool = (label, fn) => h('button', { type: 'button', class: 'adm-tool', onclick: fn }, ...(label === 'עריכה' ? [makeSvgIcon('edit')] : []), label);


  function startAdminEdit(key) {
    adminEdit = key;
    renderAdminConv();
    const box = $('#adminReply');
    if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
  }

  // חיפוש שלא מצא כלום: לא משאירים לידו שיחה פתוחה שאינה ברשימה
  const adminNoMatch = () => Boolean(admQuery.value.trim()) && Boolean(adminItems) && !adminVisible().length;
  function renderAdminConv() {
    const x = adminNoMatch() ? null : adminFind(adminCur);
    const isRabbi = getCurrentRole() === 'rabbi';
    if (!x) {
      adminConvSig = '';
      // רשימה ריקה כבר אומרת בעצמה "הכול טופל" (או שאין כאן כלום); כאן רק רמז שקט, בלי לחזור עליה
      admConv.replaceChildren(!adminItems ? '' : adminVisible().length ? adminEmpty('בחרו תגובה מהרשימה', '') : adminEmpty('', 'כאן תוצג השיחה.'));
      return;
    }
    const thread = x.kind === 'c' ? adminThread(x) : [];
    const sig = JSON.stringify([x.key, x.version, x.status, x.pinned, x.state, x.reply_body, x.reply_seen_at, x.open_reports_count, adminEdit, isRabbi, adminCanReply(x), thread.map((m) => [m.key, m.version, m.status, m.pinned, m.body])]);
    if (sig === adminConvSig) return;
    const sameItem = admConv.dataset.key === x.key;
    const hadFocus = sameItem && document.activeElement?.id === 'adminReply';
    const keepScroll = sameItem ? $('.adm-thread', admConv)?.scrollTop : null;
    adminConvSig = sig;
    admConv.dataset.key = x.key;

    const it = x.kind === 'c' ? adminLesson(x) : null;
    const contact = x.kind === 't' ? x.contact : x.contact_if_provided;
    const moreBtn = h('button', { type: 'button', class: 'adm-ib', id: 'adminItemMenuBtn', 'aria-label': 'עוד אפשרויות', 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: (e) => openAdminMenu(e.currentTarget, adminItemMenu(x)) }, makeSvgIcon('more'));
    const head = h('header', { class: `adm-cover${it ? '' : ' is-plain'}` },
      it && h('img', { src: app.IMG(app.artOf(it), 1200, 500), alt: '' }),
      h('button', { type: 'button', class: 'adm-ib adm-back', 'data-adm-back': '', 'aria-label': 'חזרה לרשימה', onclick: () => closeAdminConv() }, makeSvgIcon('prev')),
      h('div', { class: 'adm-cover-txt' },
        h('h3', null, adminTopic(x)),
        h('p', null, ...(x.kind === 't' ? ['פנייה פרטית מאת ', h('bdi', null, adminName(x))] : [thread.length > 1 ? 'שיחה על השיעור' : 'תגובה על השיעור']))),
      moreBtn);

    const list = h('div', { class: 'adm-thread' });
    if (x.kind === 'c') {
      for (const m of thread) {
        const official = m.author_role !== 'guest';
        const lbl = m.pinned ? 'נעוצה בראש השיעור' : m.key !== x.key && m.status === 'pending' ? 'ממתינה לאישור' : null;
        list.append(adminMessage({
          name: m.display_name, at: m.created_at, body: m.body, official,
          muted: !official && m.key !== x.key,
          focused: thread.length > 1 && m.key === x.key,
          label: lbl,
          tools: m.temp ? [] : [
            adminIsOwn(m) && adminTool('עריכה', () => startAdminEdit(m.key)),
            !isRabbi && official && m.key !== x.key && m.status === 'published' && adminTool('הסתרה', () => adminAct('hide', m, { stay: true })),
          ],
        }));
      }
    } else {
      list.append(adminMessage({ name: adminName(x), at: x.created_at, body: x.body }));
      if (x.reply_body) list.append(adminMessage({ name: 'התשובה שלך', at: x.replied_at, body: x.reply_body, official: true, tools: [adminTool('עריכה', () => startAdminEdit(x.key))] }));
    }
    if (isReported(x)) list.append(adminNote('flag', `${Number(x.open_reports_count) > 1 ? `${x.open_reports_count} מאזינים דיווחו` : 'מאזין דיווח'}: ${x.report_reasons || 'בלי פירוט'}. התגובה עדיין מוצגת באתר.`, true));
    if (x.kind === 'c' && x.parent_id && !adminCanReply(x) && adminGroup(x) !== 'hidden') list.append(adminNote('info', 'התגובה הראשית בשיחה הזו מוסתרת, ולכן אי אפשר לענות כאן.'));
    if (contact) list.append(adminNote(contactChannel(contact)?.kind === 'mail' ? 'mail' : 'message', h('span', null, x.kind === 't' ? 'הפרטים: ' : 'פרטי קשר שהושארו: ', h('bdi', null, contact))));
    if (x.account_email && !String(contact || '').toLowerCase().includes(x.account_email)) list.append(adminNote('mail', h('span', null, 'נכנסו עם Google: ', h('bdi', null, x.account_email))));
    if (x.kind === 't') list.append(adminNote(...ticketNote(x)));

    const foot = h('footer', { class: 'adm-comp' });
    const editing = adminEdit ? adminFind(adminEdit) : null;
    if (adminEdit && !editing) adminEdit = null;
    if (editing || adminCanReply(x)) {
      const hint = editing ? (editing.kind === 'c' && !adminIsOwn(editing) ? 'עריכת נוסח התגובה' : 'עריכת התשובה') : x.kind === 't' ? 'תשובה אישית לפונה' : isRabbi ? 'תשובת הרב' : 'תשובה שתופיע מתחת לתגובה';
      const box = h('textarea', { id: 'adminReply', rows: 1, maxLength: 3000, dir: 'auto', placeholder: hint, 'aria-label': hint });
      const key = editing ? `edit:${editing.key}` : x.key;
      const original = editing ? (editing.kind === 't' ? editing.reply_body : editing.body) : '';
      box.value = adminDrafts.get(key) ?? original;
      box.addEventListener('input', () => {
        const was = adminDrafts.has(key);
        if (box.value.trim() && box.value !== original) adminDrafts.set(key, box.value);
        else adminDrafts.delete(key);
        growAdminReply();
        renderAdminActs(x);
        if (was !== adminDrafts.has(key)) renderAdminList();
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && box.value.trim()) { e.preventDefault(); $('#adminActs [data-adm-primary]')?.click(); }
      });
      foot.append(box);
    }
    foot.append(h('div', { class: 'adm-acts', id: 'adminActs' }));
    admConv.replaceChildren(head, list, foot);
    adminActsSig = '';
    renderAdminActs(x);
    growAdminReply();
    if (keepScroll !== null && keepScroll !== undefined) list.scrollTop = keepScroll;
    else if (thread.length > 1) list.scrollTop = list.scrollHeight;
    if (hadFocus) $('#adminReply')?.focus({ preventScroll: true });
  }

  // נוסחי תשובה שחוזרים על עצמם: שומרים פעם אחת ובוחרים מהרשימה
  function adminPhraseMenu(btn) {
    const box = $('#adminReply');
    const { phrases } = adminPrefs();
    const text = box.value.trim();
    const short = (p) => (p.length > 60 ? `${p.slice(0, 60)}…` : p);
    return [
      !phrases.length && !text && { label: 'כתבו תשובה שחוזרת על עצמה, ואז שמרו אותה כאן לשימוש חוזר.' },
      ...phrases.map((p) => ({ icon: 'reply', label: short(p), run: () => {
        box.value = (box.value.trim() ? `${box.value.trimEnd()}\n${p}` : p).slice(0, 3000);
        box.dispatchEvent(new Event('input', { bubbles: true }));
        box.focus();
      } })),
      text && !phrases.includes(text) && { icon: 'plus', label: 'לשמור את מה שכתבתי', run: () => { adminPrefs({ phrases: [...phrases, text].slice(-12) }); } },
      phrases.length && { icon: 'trash', label: 'הסרת נוסח…', run: () => openAdminMenu(btn, [
        { label: 'איזה נוסח להסיר?' },
        ...phrases.map((p) => ({ icon: 'trash', label: short(p), run: () => { adminPrefs({ phrases: adminPrefs().phrases.filter((q) => q !== p) }); } })),
      ]) },
    ];
  }

  function growAdminReply() {
    const box = $('#adminReply');
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight + 2}px`;
    box.style.overflowY = box.scrollHeight > box.clientHeight ? 'auto' : 'hidden';
  }

  // כפתור ראשי אחד, לפי מה שיש בתיבה: ריקה = החלטה, יש טקסט = תשובה
  let adminActsSig = '';
  function renderAdminActs(x) {
    const host = $('#adminActs');
    if (!host) return;
    const isRabbi = getCurrentRole() === 'rabbi';
    const text = ($('#adminReply')?.value || '').trim();
    const editing = adminEdit ? adminFind(adminEdit) : null;
    let pri = null;  // [תווית, פעולה, רגוע, כבוי]
    let sec = null;
    if (editing) {
      const original = (editing.kind === 't' ? editing.reply_body : editing.body) || '';
      pri = ['שמירת השינויים', () => adminAct('edit', editing, { text: $('#adminReply').value.trim(), stay: true }), false, !text || text === original.trim()];
      sec = ['ביטול', () => { adminDrafts.delete(`edit:${editing.key}`); adminEdit = null; renderAdmin(); }];
    } else if (x.kind === 't') {
      if (x.state === 'resolved' && !text) sec = ['החזרה לטיפול', () => adminAct('reopen', x)];
      if (x.state === 'spam') pri = ['החזרה לרשימה', () => adminAct('reopen', x), true];
      else if (x.reply_body) pri = adminGroup(x) === 'wait' ? ['סימון כטופל', () => adminAct('resolve', x), true] : null;
      else if (adminCanReply(x) && (text || adminGroup(x) === 'done')) pri = [x.site_reply ? 'שליחת התשובה' : 'שמירת התשובה', () => adminAct('reply', x, { text: $('#adminReply').value.trim() }), false, !text];
      else if (adminGroup(x) === 'done') pri = null;
      else {
        pri = ['סימון כטופל', () => adminAct('resolve', x), true];
        if (x.state === 'new') sec = ['אחזור לזה', () => adminAct('later', x)];
      }
    } else if (adminGroup(x) === 'hidden') pri = ['החזרה לאתר', () => adminAct('publish', x), true];
    else {
      const reply = () => adminAct('reply', x, { text: $('#adminReply').value.trim() });
      if (isRabbi) pri = adminCanReply(x) ? ['פרסום התשובה', reply, false, !text] : null;
      else if (x.status === 'pending') pri = text ? ['אישור ופרסום התשובה', reply] : ['אישור ופרסום', () => adminAct('publish', x)];
      else if (isReported(x)) pri = text ? ['פרסום התשובה', reply] : ['להשאיר באתר', () => adminAct('keep', x), true];
      else if (adminCanReply(x)) pri = ['פרסום התשובה', reply, false, !text];
      if (!isRabbi && !text) sec = ['הסתרה', () => adminAct('hide', x)];
    }
    // מציירים מחדש רק כשהכפתורים באמת משתנים, לא בכל אות
    const sig = JSON.stringify([adminConvSig, pri && [pri[0], Boolean(pri[3])], sec?.[0]]);
    if (sig === adminActsSig) return;
    adminActsSig = sig;
    const contact = isRabbi || editing ? null : makeContactLink(x.kind === 't' ? x.contact : x.contact_if_provided,
      x.kind === 't' ? 'תשובה לפנייה שלכם באתר שיעורי הרב' : 'תשובה מאתר שיעורי הרב', () => ($('#adminReply')?.value || x.reply_body || '').trim());
    if (contact) {
      const kind = contact.dataset.contactLink;
      contact.className = 'adm-btn sec';
      contact.replaceChildren(makeSvgIcon(kind === 'mail' ? 'mail' : 'message'), kind === 'mail' ? 'במייל' : kind === 'whatsapp' ? 'בוואטסאפ' : 'חיוג');
    }
    host.replaceChildren(...[
      pri && h('button', { type: 'button', class: `adm-btn ${pri[2] ? 'calm' : 'pri'}`, 'data-adm-primary': '', disabled: Boolean(pri[3]), onclick: pri[1] }, pri[0]),
      sec && h('button', { type: 'button', class: 'adm-btn sec', 'data-adm-secondary': '', onclick: sec[1] }, sec[0]),
      contact,
    ].filter(Boolean));
    host.hidden = !host.childElementCount;
  }

  function openAdminItem(key) {
    if (adminCur !== key) adminEdit = null;
    adminCur = key;
    renderAdminList();
    renderAdminConv();
    if (ADMIN_SMALL.matches && !adminLayer.classList.contains('is-open')) {
      adminLayer.classList.add('is-open');
      app?.pushOverlay?.('admin-conv', () => closeAdminConv(true));
      admConv.focus({ preventScroll: true });
    }
  }

  function closeAdminConv(fromPop = false) {
    if (!adminLayer.classList.contains('is-open')) return;
    const key = adminCur;
    adminLayer.classList.remove('is-open');
    closeAdminMenu();
    adminEdit = null;
    if (ADMIN_SMALL.matches) adminCur = null;
    if (fromPop !== true) app?.popOverlay?.('admin-conv');
    renderAdminList();
    $$('[data-key]', admRows).find((r) => r.dataset.key === key)?.querySelector('button')?.focus({ preventScroll: true });
  }

  // ---- פעולות, ביטול ושמירה ----

  const adminVersion = (key, seen) => {
    let v = seen;
    while (adminBump.has(`${key}:${v}`)) v = adminBump.get(`${key}:${v}`);
    return v;
  };

  // כל פעולה: מה משתנה על המסך (change), מה נשלח (send), ומה אומרים
  function adminPlan(type, x, text) {
    const role = getCurrentRole();
    const headers = getAdminHeaders(role);
    const seen = x.version;
    const send = (path, method, body) => apiFetch(path, { method, headers, body: { ...body, expected_version: adminVersion(x.key, seen) }, keepalive: true });
    const id = encodeURIComponent(x.id);
    const moderate = (status, said) => ({ said, change: { status, open_reports_count: 0, ...(status !== 'published' && { pinned: false }) }, send: async () => (await send(`/v1/admin/comments/${id}/moderation`, 'POST', { status })).comment.version });
    const move = (state, said) => ({ said, change: { state }, send: async () => (await send(`/v1/admin/tickets/${id}`, 'PATCH', { state })).ticket.version });
    const answer = (said, draft) => ({
      said, draft, change: { reply_body: text, replied_at: new Date().toISOString(), reply_seen_at: null, state: 'resolved' },
      send: async () => (await send(`/v1/admin/tickets/${id}/reply`, 'POST', { body: text })).ticket.version,
    });
    switch (type) {
      case 'publish': return moderate('published', x.status === 'pending' ? 'התגובה פורסמה' : 'התגובה חזרה לאתר');
      case 'hide': return moderate('hidden', 'התגובה הוסתרה');
      case 'pin': return { said: 'התגובה נעוצה בראש השיעור', change: { pinned: true }, unpinOthers: true, send: async () => (await send(`/v1/admin/comments/${id}/pin`, 'POST', { pinned: true })).comment.version };
      case 'unpin': return { said: 'הנעיצה בוטלה', change: { pinned: false }, send: async () => (await send(`/v1/admin/comments/${id}/pin`, 'POST', { pinned: false })).comment.version };
      case 'keep': return { said: 'התגובה נשארה באתר', change: { open_reports_count: 0 }, send: async () => (await send(`/v1/admin/comments/${id}/dismiss-reports`, 'POST', {})).comment.version };
      case 'resolve': return move('resolved', 'סומן כטופל');
      case 'later': return move('in_progress', 'נשאר ברשימה, מסומן בטיפול');
      case 'spam': return move('spam', 'הועבר למוסתרים');
      case 'reopen': return move('new', 'חזר לרשימה');
      case 'edit': return x.kind === 't'
        ? answer('התשובה עודכנה', `edit:${x.key}`)
        : adminIsOwn(x)
          ? { said: 'התשובה עודכנה', draft: `edit:${x.key}`, change: { body: text }, send: async () => (await send(`/v1/comments/${id}`, 'PATCH', { body: text })).comment.version }
          : { said: 'נוסח התגובה עודכן', draft: `edit:${x.key}`, change: { body: text }, send: async () => (await send(`/v1/admin/comments/${id}/moderation`, 'POST', { status: x.status, body: text })).comment.version };
      case 'reply': {
        if (x.kind === 't') return answer(x.site_reply ? 'התשובה מופיעה אצלם באתר' : 'התשובה נשמרה', x.key);
        const replyId = `${x.key}\n${text}`;
        if (!adminReplyKeys.has(replyId)) adminReplyKeys.set(replyId, newUuid());
        const handles = x.status === 'pending' || isReported(x); // התשובה גם מאשרת את התגובה או סוגרת את הדיווח
        return {
          said: 'התשובה פורסמה', draft: x.key, change: handles ? { status: 'published', open_reports_count: 0 } : {},
          add: { kind: 'c', key: `c:temp-${newUuid()}`, id: 'temp', temp: true, lesson_id: x.lesson_id, parent_id: x.parent_id || x.id, media_path: x.media_path, lesson_title: x.lesson_title, display_name: OFFICIAL_NAME[role], author_role: role, body: text, status: 'published', created_at: new Date().toISOString(), version: 1 },
          send: async () => {
            const data = await apiFetch('/v1/comments', {
              method: 'POST', keepalive: true,
              headers: { ...headers, 'Idempotency-Key': adminReplyKeys.get(replyId) },
              body: {
                lesson_id: x.lesson_id, parent_id: x.parent_id || x.id, display_name: OFFICIAL_NAME[role], body: text, publish_immediately: true,
                ...(handles && { handles: { id: x.id, expected_version: adminVersion(x.key, seen) } }),
              },
            });
            adminReplyKeys.delete(replyId);
            return data.handled_version;
          },
        };
      }
      default: return null;
    }
  }

  function adminAct(type, x, { text = '', stay = false } = {}) {
    // אחרי פעולה הפריט הבא נכנס לאותו מקום על המסך: לחיצה כפולה לא תחול עליו
    if (performance.now() < adminLockUntil) return;
    x = adminFind(x.key); // הכפתור יכול להחזיק עותק מלפני טעינה מחדש
    if (!x) return;
    const plan = adminPlan(type, x, text);
    if (!plan) return;
    adminLockUntil = performance.now() + 700;
    commitAdminOp();
    const list = adminVisible();
    const at = list.findIndex((i) => i.key === x.key);
    const before = { cur: adminCur, edit: adminEdit, open: adminLayer.classList.contains('is-open'), view: adminView, kind: adminKind };
    const prev = { ...x };
    const draft = plan.draft ? adminDrafts.get(plan.draft) ?? text : null;

    const prevPinned = plan.unpinOthers ? adminItems.filter((i) => i.kind === 'c' && i.lesson_id === x.lesson_id && i.key !== x.key && i.pinned).map((i) => i.key) : [];
    for (const k of prevPinned) { const other = adminFind(k); if (other) other.pinned = false; }
    Object.assign(x, plan.change);
    if (plan.add) adminItems.push(plan.add);
    if (plan.draft) adminDrafts.delete(plan.draft);
    if (type === 'edit') adminEdit = null;

    adminOp = {
      key: x.key, before, send: plan.send, seen: prev.version,
      revert() {
        const cur = adminFind(x.key);
        if (cur) Object.assign(cur, prev);
        for (const k of prevPinned) { const other = adminFind(k); if (other) other.pinned = true; }
        if (plan.add) adminItems = adminItems.filter((i) => i.key !== plan.add.key);
        if (plan.draft) adminDrafts.set(plan.draft, draft);
      },
    };
    adminOp.timer = setTimeout(commitAdminOp, ADMIN_UNDO_MS);

    const leaves = !adminVisible().some((i) => i.key === x.key);
    const finish = () => {
      if (adminLayer.hidden) return;
      if (!stay && adminCur === x.key) {
        const rest = list.filter((i) => i.key !== x.key);
        const next = leaves || type === 'later' ? rest[at] || rest[at - 1] || (leaves ? null : x) : x;
        adminEdit = null;
        if (next) {
          adminCur = next.key;
          renderAdmin();
          if (next.key !== x.key) admConv.focus({ preventScroll: true });
        } else if (before.open) { closeAdminConv(); renderAdmin(); } else { adminCur = null; renderAdmin(); }
      } else renderAdmin();
      showAdminToast(plan.said, 'ביטול', undoAdminOp, ADMIN_UNDO_MS);
    };
    const row = leaves && $$('[data-key]', admRows).find((r) => r.dataset.key === x.key);
    if (row && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      row.style.maxHeight = `${row.offsetHeight}px`;
      void row.offsetHeight;
      row.classList.add('is-leaving');
      setTimeout(finish, 200);
    } else finish();
  }

  function undoAdminOp() {
    const op = adminOp;
    if (!op) return;
    adminOp = null;
    clearTimeout(op.timer);
    op.revert();
    adminLockUntil = 0;
    adminView = op.before.view;
    adminKind = op.before.kind;
    adminEdit = op.before.edit;
    if (op.before.open && op.before.cur) openAdminItem(op.before.cur);
    else if (!ADMIN_SMALL.matches) adminCur = op.before.cur;
    adminEdit = op.before.edit;
    renderAdmin();
    if (!adminInflight) refreshAdminBadge();
  }

  // שולח את הפעולה שממתינה. אם אין שמירה קודמת באוויר הבקשה יוצאת מיד, ולכן זה עובד גם כשהדף נסגר.
  function commitAdminOp() {
    const op = adminOp;
    if (!op) return;
    adminOp = null;
    clearTimeout(op.timer);
    if (admToast.dataset.action === 'ביטול') hideAdminToast();
    const job = adminInflight ? adminSaving.then(op.send) : op.send();
    adminInflight++;
    adminSaving = job.then((version) => {
      if (Number.isInteger(version)) adminBump.set(`${op.key}:${op.seen}`, version);
    }, (error) => {
      op.revert();
      adminFailure = { key: op.key, text: !error.status ? 'אין חיבור לשרת. מה שכתבתם נשמר כאן.' : error.status === 409 ? 'משהו השתנה כאן בינתיים. הרשימה עודכנה ואפשר לנסות שוב.' : error.message };
      if (adminOp) commitAdminOp();
    }).then(async () => {
      adminInflight--;
      if (adminInflight) return;
      if (!adminOp) await refreshAdminBadge();
      syncVisibleCommentBadges();
      if (adminFailure) {
        const { key, text } = adminFailure;
        adminFailure = null;
        renderAdmin();
        if (adminLayer.hidden) app?.toast?.(`לא נשמר: ${text}`);
        else showAdminToast(`לא נשמר: ${text}`, adminFind(key) ? 'לפתוח' : '', () => { const item = adminFind(key); if (!item) return; admQuery.value = ''; admSearch.hidden = true; adminKind = 'all'; adminView = adminGroup(item); openAdminItem(key); }, 12000);
      }
    });
  }

  function showAdminToast(text, action, fn, ms) {
    clearTimeout(adminToastTimer);
    admToast.dataset.action = action || '';
    admToast.replaceChildren(h('span', null, text), action ? h('button', { type: 'button', onclick: () => { hideAdminToast(); fn(); } }, action) : '');
    const foot = $('.adm-comp', admConv);
    const overConv = !ADMIN_SMALL.matches || adminLayer.classList.contains('is-open');
    admToast.style.setProperty('--adm-toast-b', `${foot && overConv ? foot.offsetHeight + 18 : 24}px`);
    admToast.hidden = false;
    adminToastTimer = setTimeout(hideAdminToast, ms);
  }
  function hideAdminToast() {
    clearTimeout(adminToastTimer);
    admToast.hidden = true;
    admToast.dataset.action = '';
  }

  // ---- תפריטים ----

  function closeAdminMenu(refocus) {
    if (admMenu.hidden) return;
    admMenu.hidden = true;
    adminMenuBtn?.setAttribute('aria-expanded', 'false');
    if (refocus) adminMenuBtn?.focus();
    adminMenuBtn = null;
  }

  function openAdminMenu(btn, entries) {
    const same = adminMenuBtn === btn;
    closeAdminMenu();
    if (same) return;
    admMenu.replaceChildren(...entries.filter(Boolean).map(({ icon, label, run, href, danger, ask }) => {
      if (!run && !href) return h('p', null, label);
      const node = h(href ? 'a' : 'button', { class: danger ? 'is-danger' : null, ...(href ? { href, target: '_blank', rel: 'noopener' } : { type: 'button' }) }, makeSvgIcon(icon), h('span', null, label));
      let asked = !ask;
      node.addEventListener('click', () => {
        if (!asked) { asked = true; node.lastChild.textContent = ask; return; }
        closeAdminMenu(true);
        run?.();
      });
      return node;
    }));
    admMenu.hidden = false;
    adminMenuBtn = btn;
    btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect();
    const own = adminLayer.getBoundingClientRect();
    const below = r.bottom - own.top + 6;
    admMenu.style.top = `${below}px`;
    admMenu.style.maxHeight = `${own.height - below - 8}px`;
    admMenu.style.left = `${Math.max(8, Math.min(r.left - own.left, own.width - admMenu.offsetWidth - 8))}px`;
    $('button, a', admMenu)?.focus({ preventScroll: true });
  }

  function adminItemMenu(x) {
    const isRabbi = getCurrentRole() === 'rabbi';
    const group = adminGroup(x);
    const sameLesson = x.kind === 'c' ? adminItems.filter((i) => isAdminRow(i) && i.lesson_id === x.lesson_id).length : 0;
    const extra = [
      !isRabbi && !adminEdit && $('#adminReply') && { icon: 'text', label: 'נוסחים שמורים', run: () => { const btn = $('#adminItemMenuBtn'); openAdminMenu(btn, adminPhraseMenu(btn)); } },
      { icon: 'file', label: 'העתקת הטקסט', run: async () => {
        let said = 'הטקסט הועתק';
        try { await navigator.clipboard.writeText(x.body); } catch { said = 'הטקסט לא הועתק'; }
        if (!adminOp) showAdminToast(said, '', null, 2500); // לא דורסים "ביטול" שעוד פתוח
      } },
    ];
    if (x.kind === 't') {
      return [
        group === 'wait' && { icon: 'check', label: 'סימון כטופל', run: () => adminAct('resolve', x) },
        group === 'wait' && { icon: 'x', label: 'ספאם', run: () => adminAct('spam', x) },
        group === 'done' && { icon: 'reply', label: 'החזרה לטיפול', run: () => adminAct('reopen', x) },
        ...extra,
      ];
    }
    return [
      x.media_path && { icon: 'book', label: 'פתיחת השיעור', href: `/?open_comments=${encodeURIComponent(x.media_path)}` },
      sameLesson > 1 && { icon: 'search', label: `כל התגובות על השיעור (${sameLesson})`, run: () => { closeAdminConv(); setAdminSearch(true); admQuery.value = adminTopic(x); renderAdmin(); } },
      !isRabbi && !x.parent_id && x.status === 'published' && { icon: 'check', label: x.pinned ? 'ביטול הנעיצה' : 'נעיצה בראש השיעור', run: () => adminAct(x.pinned ? 'unpin' : 'pin', x, { stay: true }) },
      !isRabbi && !adminIsOwn(x) && { icon: 'edit', label: 'עריכת נוסח התגובה', run: () => startAdminEdit(x.key) },
      ...extra,
      !isRabbi && group !== 'hidden' && { icon: 'x', label: 'הסתרה', run: () => adminAct('hide', x) },
      !isRabbi && x.status === 'hidden' && { icon: 'trash', label: 'מחיקה לצמיתות', danger: true, ask: 'בטוח? אי אפשר לבטל', run: () => deleteAdminComment(x) },
    ];
  }

  async function deleteAdminComment(x) {
    commitAdminOp();
    await adminSaving;
    const version = adminFind(x.key)?.version ?? x.version;
    try {
      await apiFetch(`/v1/admin/comments/${encodeURIComponent(x.id)}?expected_version=${encodeURIComponent(version)}`, { method: 'DELETE', headers: getAdminHeaders('admin') });
      adminItems = adminItems.filter((i) => i.key !== x.key && i.parent_id !== x.id);
      if (adminCur === x.key) adminCur = null;
      renderAdmin();
      showAdminToast('התגובה נמחקה לצמיתות', '', null, 4000);
    } catch (e) {
      showAdminToast(`לא נמחק: ${e.status ? e.message : 'אין חיבור לשרת.'}`, '', null, 8000);
    }
    refreshAdminBadge();
  }

  async function exportAdminBackup() {
    try {
      const snap = await apiFetch('/v1/admin/exports', { method: 'POST', headers: getAdminHeaders(), timeout: 90000 });
      const url = URL.createObjectURL(new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' }));
      const a = h('a', { href: url, download: `shiurim-community-backup-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showAdminToast('קובץ הגיבוי ירד', '', null, 4000);
    } catch (e) {
      showAdminToast(e.status ? e.message : 'הגיבוי לא ירד. אין חיבור לשרת.', '', null, 8000);
    }
  }

  async function syncAdminPushStatus() {
    if (LOCAL_MODE || !pushOk() || Notification.permission !== 'granted') { adminPushOn = false; return; }
    try {
      const sub = await pushSub();
      if (!sub) { adminPushOn = false; return; }
      const res = await apiFetch('/v1/admin/push/status', { method: 'POST', headers: getAdminHeaders(), body: { endpoint: sub.endpoint } });
      adminPushOn = Boolean(res?.active);
    } catch { adminPushOn = false; }
  }

  async function toggleAdminPush() {
    if (!pushOk()) { showAdminToast('הדפדפן הזה לא תומך בהתראות.', '', null, 5000); return; }
    try {
      if (adminPushOn) {
        const sub = await pushSub();
        if (sub) await apiFetch('/v1/admin/push', { method: 'DELETE', headers: getAdminHeaders(), body: { endpoint: sub.endpoint } });
        adminPushOn = false;
        showAdminToast('התראות הניהול כובו במכשיר הזה', '', null, 4000);
        return;
      }
      const vapid = (await ensureConfig())?.vapid_public_key;
      if (!vapid) { showAdminToast('ההתראות עוד לא זמינות בשרת.', '', null, 5000); return; }
      if ((await Notification.requestPermission()) !== 'granted') { showAdminToast('ההתראות חסומות בדפדפן הזה.', '', null, 5000); return; }
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('הדפדפן לא הכין את ההתראות. כדאי לרענן ולנסות שוב.')), 10000))]);
      const want = keyBytes(vapid);
      let sub = await reg.pushManager.getSubscription(), created = false;
      if (sub && sub.options?.applicationServerKey && !sameKey(sub.options.applicationServerKey, want)) { await sub.unsubscribe(); sub = null; }
      if (!sub) { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want }); created = true; }
      try {
        await apiFetch('/v1/admin/push', { method: 'POST', headers: getAdminHeaders(), body: { subscription: sub.toJSON() } });
      } catch (err) {
        if (created) await sub.unsubscribe().catch(() => {});
        throw err;
      }
      adminPushOn = true;
      showAdminToast('התראות הניהול הופעלו במכשיר הזה', '', null, 4000);
    } catch (e) {
      showAdminToast(e.status ? e.message : e.message?.match(/[א-ת]/) ? e.message : 'לא הצלחנו להפעיל התראות בדפדפן הזה.', '', null, 6000);
    }
  }

  $('#adminMainMenuBtn')?.addEventListener('click', (e) => openAdminMenu(e.currentTarget, [
    { icon: 'cont', label: 'רענון הרשימה', run: () => { commitAdminOp(); adminSaving.then(refreshAdminBadge).then(() => { if (adminLoadError) showAdminToast(adminLoadError, '', null, 5000); }); } },
    { icon: adminPrefs().oldFirst ? 'down' : 'up', label: adminPrefs().oldFirst ? 'החדש קודם' : 'הישן קודם', run: () => { adminPrefs({ oldFirst: !adminPrefs().oldFirst }); admRows.scrollTop = 0; renderAdminList(); } },
    !LOCAL_MODE && pushOk() && productionConfig?.vapid_public_key && { icon: 'bell', label: adminPushOn ? 'כיבוי התראות ניהול' : 'הפעלת התראות ניהול', run: toggleAdminPush },
    getCurrentRole() === 'admin' && { icon: 'download', label: 'הורדת גיבוי', run: exportAdminBackup },
    { icon: document.documentElement.dataset.theme === 'day' ? 'moon' : 'sun', label: document.documentElement.dataset.theme === 'day' ? 'מצב לילה' : 'מצב יום', run: () => $('#themeBtn')?.click() },
    { icon: 'home', label: 'חזרה לאתר', run: () => closeAdmin() },
  ]));

  function setAdminSearch(on) {
    admSearch.hidden = !on;
    $('#adminSearchBtn').setAttribute('aria-expanded', String(on));
    admQuery.value = '';
    renderAdmin();
    (on ? admQuery : $('#adminSearchBtn')).focus();
  }
  $('#adminSearchBtn')?.addEventListener('click', () => setAdminSearch(admSearch.hidden));
  $('#adminSearchClose')?.addEventListener('click', () => setAdminSearch(false));
  admQuery?.addEventListener('input', () => { renderAdminList(); renderAdminConv(); });
  adminLayer?.addEventListener('click', (e) => {
    if (!admMenu.hidden && e.target.isConnected && !admMenu.contains(e.target) && !adminMenuBtn?.contains(e.target)) closeAdminMenu();
  });

  // ---- פתיחה וסגירה ----

  let adminInert = [];
  async function openAdmin(triggerEl) {
    if (!LOCAL_MODE) {
      await productionReady;
      if (!isLocalOrAdmin() || API_BASE) {
        await ensureConfig();
        const rawUrl = productionConfig?.admin_url;
        if (rawUrl) {
          try {
            const parsed = new URL(rawUrl, location.origin);
            const trustedOrigin = API_BASE ? new URL(API_BASE, location.origin).origin : location.origin;
            if (parsed.protocol === 'https:' && (parsed.origin === trustedOrigin || parsed.origin === location.origin)) {
              location.assign(parsed.href);
              return;
            }
          } catch {}
        }
        app?.toast?.('הכניסה לניהול עדיין אינה זמינה.');
        return;
      }
    }
    if (adminLayer.hidden) {
      adminReturnFocus = triggerEl || document.activeElement;
      adminView = 'wait';
      adminKind = 'all';
      adminCur = null;
      adminEdit = null;
      admSearch.hidden = true;
      admQuery.value = '';
      adminLayer.dataset.role = getCurrentRole();
      adminLayer.hidden = false;
      adminInert = [...document.body.children].filter((el) => el !== adminLayer && el.id !== 'toast' && !el.inert);
      adminInert.forEach((el) => { el.inert = true; });
      document.body.classList.add('feedback-open');
      app?.pushOverlay?.('admin', () => closeAdmin(true));
      fitAdminToKeyboard();
    }
    renderAdmin();
    if (!adminOp && !adminInflight) refreshAdminBadge();
    syncAdminPushStatus();
  }

  function closeAdmin(fromPop = false) {
    if (adminLayer.hidden) return;
    commitAdminOp();
    closeAdminMenu();
    hideAdminToast();
    if (adminLayer.classList.contains('is-open')) closeAdminConv(fromPop);
    adminLayer.hidden = true;
    adminConvSig = '';
    adminInert.forEach((el) => { el.inert = false; });
    adminInert = [];
    if (fromPop !== true) app?.popOverlay?.('admin');
    if (feedback.hidden) document.body.classList.remove('feedback-open');
    if (location.hash === '#/admin') history.replaceState(history.state, '', location.pathname + location.search);
    if (adminReturnFocus && adminReturnFocus.isConnected) adminReturnFocus.focus();
  }

  // המקלדת בטלפון מכסה את תחתית הדף; מקצרים את המסך לגובה שנשאר, כך שהשאלה והתיבה נראות יחד
  function fitAdminToKeyboard() {
    const vv = window.visualViewport;
    if (!vv || adminLayer.hidden) return;
    const keyboard = ADMIN_SMALL.matches && vv.scale < 1.05 && window.innerHeight - vv.height > 120;
    adminLayer.style.setProperty('--adm-h', keyboard ? `${vv.height}px` : '100%');
    adminLayer.style.setProperty('--adm-top', keyboard ? `${vv.offsetTop}px` : '0px');
  }
  window.visualViewport?.addEventListener('resize', fitAdminToKeyboard);
  window.visualViewport?.addEventListener('scroll', fitAdminToKeyboard);
  ADMIN_SMALL.addEventListener('change', () => { closeAdminMenu(); if (!adminLayer.hidden) renderAdmin(); });
  window.addEventListener('pagehide', commitAdminOp);
  document.addEventListener('visibilitychange', () => { if (document.hidden) commitAdminOp(); });

  adminOpenBtn?.addEventListener('click', (e) => openAdmin(e.currentTarget));

  // Escape: במסך הניהול סוגר תפריט, חיפוש או עריכה, אבל לא את המסך עצמו; חצים למעלה/למטה עוברים ברשימה
  document.addEventListener('keydown', (e) => {
    if (!adminLayer.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && admMenu.hidden && !document.activeElement?.matches('input, textarea, select')) {
      const list = adminVisible();
      if (!list.length) return;
      e.preventDefault();
      const idx = list.findIndex((i) => i.key === adminCur);
      const next = list[idx < 0 ? 0 : Math.max(0, Math.min(list.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next && next.key !== adminCur) {
        openAdminItem(next.key);
        $$('[data-key]', admRows).find((r) => r.dataset.key === next.key)?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (e.key !== 'Escape') return;
    if (!adminLayer.hidden) {
      e.preventDefault();
      e.stopPropagation();
      if (!admMenu.hidden) closeAdminMenu(true);
      else if (!admSearch.hidden) setAdminSearch(false);
      else if (adminEdit) { adminEdit = null; renderAdmin(); }
    } else if (!feedback.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeMailConfirm();
    }
  });

  installSheetGesture(feedback, closeMailConfirm);

  // ---------- 4ב. האזור האישי (דניאל, 18.12.2026, מ-239) ----------
  // מה מגיע לתיבה: תשובה לתגובה שלכם, תגובה שלכם שאושרה, ותשובה לפנייה שלכם. המונה על כפתור הפרופיל מראה כמה חדשות יש.
  // מי שלא נכנס לחשבון מזוהה במפתח אקראי שנוצר כשכותבים בפעם הראשונה; השרת שומר רק טביעה שלו.
  const INBOX_KEY = 'shiurim.inboxKey';
  function inboxKey(create) {
    let k = null;
    try { k = localStorage.getItem(INBOX_KEY); } catch {}
    if (k && /^[A-Za-z0-9_-]{32,64}$/.test(k)) return k;
    if (!create) return null;
    k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try { localStorage.setItem(INBOX_KEY, k); } catch { return null; }
    return k;
  }

  // כפתור הפרופיל מוצג תמיד (דניאל, 18.12: "שיופיע תמיד"); המונה שלו — paintProfile למעלה
  let inboxAt = 0, inboxBusy = null;
  function setInboxBadge(n) {
    inboxUnread = Math.max(0, Number(n) || 0);
    paintProfile();
  }
  async function inboxFetch(seen, history = false) {
    const tickets = account ? [] : loadMyTickets().map((t) => t.reference);
    const key = inboxKey(tickets.length > 0);
    if (!key && !account) return { items: [], unread: 0, mine: { comments: [], tickets: [] }, cleared: { updates: '', comments: '', tickets: '' } };
    const body = { owner_key: key, seen, ...(history && { history: true }), ...(tickets.length && { references: tickets }) };
    return account ? accountFetch('/v1/inbox', { method: 'POST', body }) : apiFetch('/v1/inbox', { method: 'POST', body });
  }
  async function inboxClear(scope, restore = false, itemKey = null) {
    const key = inboxKey(false);
    if (!key && !account) return { ok: true, scope, cleared_at: null };
    const body = { owner_key: key, scope, ...(restore && { restore: true }), ...(itemKey ? { item_key: itemKey } : {}) };
    return account ? accountFetch('/v1/inbox/clear', { method: 'POST', body }) : apiFetch('/v1/inbox/clear', { method: 'POST', body });
  }
  // בעליית האתר, כשחוזרים אליו, וכל חמש דקות כשהוא פתוח. הודעה קטנה רק על מה שעוד לא הודענו עליו
  async function refreshInbox(force) {
    if (LOCAL_MODE || (!force && (document.hidden || Date.now() - inboxAt < 60000))) return;
    inboxAt = Date.now();
    inboxBusy ||= (async () => {
      try {
        const { items = [], unread = 0 } = await inboxFetch(false);
        if ($('.ct[data-hub-tab="updates"]')) { setInboxBadge(0); return; } // לשונית העדכונים פתוחה עכשיו
        setInboxBadge(unread);
        const told = new Set(kept.get('shiurim.inboxTold', []));
        const fresh = items.filter((x) => x.unread && !told.has(x.key));
        if (fresh.length) {
          app?.toast?.(fresh.length === 1 ? inboxTitle(fresh[0]) : `יש לכם ${fresh.length} עדכונים חדשים באזור האישי`);
          kept.set('shiurim.inboxTold', [...fresh.map((x) => x.key), ...told].slice(0, 80));
        }
      } catch {
        // תקלת רשת: ננסה בפעם הבאה
      } finally {
        inboxBusy = null;
      }
    })();
    return inboxBusy;
  }

  const inboxTitle = (x) => (x.kind === 'reply' ? `${x.who} השיב לתגובה שלכם` : x.kind === 'approved' ? 'התגובה שלכם אושרה ומופיעה באתר' : 'יש תשובה לפנייה שלכם');

  // ---- התראות דפדפן ----
  const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const onIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const keyBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
  const sameKey = (a, b) => { const x = new Uint8Array(a); return x.length === b.length && x.every((v, i) => v === b[i]); };
  async function pushSub() {
    if (!pushOk()) return null;
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
  }
  async function savePush(sub) {
    const body = { owner_key: inboxKey(true), subscription: sub.toJSON() };
    await (account ? accountFetch : apiFetch)('/v1/push/subscription', { method: 'POST', body });
    kept.set('shiurim.pushSync', Date.now());
  }
  async function enablePush() {
    const vapid = (await ensureConfig())?.vapid_public_key;
    if (!vapid) throw new Error('ההתראות עוד לא זמינות באתר.');
    if ((await Notification.requestPermission()) !== 'granted') return false;
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('הדפדפן לא הכין את ההתראות. כדאי לרענן את הדף ולנסות שוב.')), 10000))]);
    const want = keyBytes(vapid);
    let sub = await reg.pushManager.getSubscription(), created = false;
    if (sub && sub.options?.applicationServerKey && !sameKey(sub.options.applicationServerKey, want)) { await sub.unsubscribe(); sub = null; }
    if (!sub) { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want }); created = true; }
    try {
      await savePush(sub);
    } catch (error) {
      if (created) await sub.unsubscribe().catch(() => {});
      throw error;
    }
    return true;
  }
  async function disablePush() {
    const sub = await pushSub();
    if (!sub) return;
    apiFetch('/v1/push/subscription', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  }
  // אחרי כניסה ויציאה, ופעם ביום: השרת יודע לאיזה חשבון שייך המכשיר
  async function syncPush(force) {
    try {
      if (!pushOk() || Notification.permission !== 'granted') return;
      if (!force && Date.now() - (kept.get('shiurim.pushSync', 0) || 0) < 864e5) return;
      const sub = await pushSub();
      if (sub) await savePush(sub);
    } catch {}
  }
  function signedChange() {
    syncPush(true);
    inboxAt = 0;
    refreshInbox(true);
  }

  async function renderPush(box, infoBox) {
    const vapid = (await ensureConfig())?.vapid_public_key;
    if (!vapid || !box.isConnected) return;
    let btnHtml = '', help = '';
    if (!pushOk()) {
      if (onIOS() && !installed()) {
        btnHtml = `<button type="button" class="inb-pill" data-help>${ic('bell')}<span>התראות באייפון</span></button>`;
        help = 'באייפון ההתראות פועלות אחרי הוספת האתר למסך הבית: כפתור השיתוף ← "הוספה למסך הבית", ואז פתיחה מהסמל.';
      } else {
        box.hidden = true;
        return;
      }
    } else if (Notification.permission === 'denied') {
      btnHtml = `<button type="button" class="inb-pill is-muted" data-help>${ic('bell')}<span>התראות חסומות</span></button>`;
      help = 'ההתראות חסומות בדפדפן הזה. אפשר לאפשר אותן בסמל שליד שורת הכתובת.';
    } else if (Notification.permission === 'granted' && (await pushSub())) {
      btnHtml = `<button type="button" class="inb-pill is-on" data-off aria-pressed="true">${ic('check')}<span>התראות פועלות</span></button>`;
    } else {
      btnHtml = `<button type="button" class="inb-pill is-cta" data-on aria-pressed="false">${ic('bell')}<span>הפעלת התראות</span></button>`;
    }
    if (!box.isConnected) return;
    box.innerHTML = btnHtml;
    box.hidden = false;
    if (infoBox) { infoBox.hidden = true; infoBox.innerHTML = ''; }
    $('[data-help]', box)?.addEventListener('click', () => {
      if (!infoBox) return;
      if (!infoBox.hidden) { infoBox.hidden = true; return; }
      infoBox.innerHTML = `<p>${esc(help)}</p>`;
      infoBox.hidden = false;
    });
    $('[data-on]', box)?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      let errMsg = '';
      try {
        if (await enablePush()) app?.toast?.('ההתראות הופעלו');
      } catch (error) {
        errMsg = error.status ? error.message : error.message?.match(/[א-ת]/) ? error.message : 'לא הצלחנו להפעיל התראות בדפדפן הזה.';
      }
      renderPush(box, infoBox).then(() => {
        if (errMsg && infoBox && infoBox.isConnected) { infoBox.innerHTML = `<p class="yt-err" role="alert">${esc(errMsg)}</p>`; infoBox.hidden = false; }
      });
    });
    $('[data-off]', box)?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try { await disablePush(); app?.toast?.('ההתראות כובו במכשיר הזה'); } catch {}
      renderPush(box, infoBox);
    });
  }

  // ---- התיבה האישית וההיסטוריה: קיבוץ לפי זמן, פילטרים ותמונות כריכה ----
  function timeBucket(iso) {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return 'מוקדם יותר';
    const now = new Date();
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (days <= 0) return 'היום';
    if (days === 1) return 'אתמול';
    if (days < 7) return 'השבוע';
    return 'מוקדם יותר';
  }
  function groupByTime(list, getAt) {
    const groups = [];
    for (const x of list) {
      const label = timeBucket(getAt(x));
      let g = groups.find((k) => k.label === label);
      if (!g) { g = { label, items: [] }; groups.push(g); }
      g.items.push(x);
    }
    return groups;
  }

  function inboxThumb(it) {
    return it ? `<img class="inb-thumb" src="${esc(app.IMG(app.artOf(it), 160, 160))}" alt="" loading="lazy">` : '';
  }

  function inboxRow(x) {
    const it = x.media_path && app?.byId?.[x.media_path];
    const where = x.kind === 'ticket' ? 'פנייה לצוות האתר' : it ? window.ShiurimLesson.name(it) : '';
    const text = x.kind === 'approved' ? '' : `<span class="inb-t" dir="auto">${esc(x.body)}</span>`;
    const quote = x.kind === 'approved' ? x.body : x.context;
    const tone = x.kind === 'reply' && x.role === 'rabbi' ? 'is-rabbi' : x.kind === 'approved' ? 'is-ok' : x.kind === 'ticket' ? 'is-tkt' : 'is-re';
    const iconName = x.kind === 'approved' ? 'check' : x.kind === 'ticket' ? 'mail' : 'chat';
    const inner = `<span class="inb-ic ${tone}" aria-hidden="true">${ic(iconName)}</span>
      <span class="inb-b"><span class="inb-top"><b>${esc(inboxTitle(x))}</b>${x.unread ? '<i class="inb-dot" aria-label="חדש"></i>' : ''}</span>
        ${text}${quote ? `<span class="inb-q" dir="auto">${x.kind === 'ticket' ? 'הפנייה שלכם: ' : x.kind === 'reply' ? 'התגובה שלכם: ' : ''}${esc(quote)}</span>` : ''}
        <small>${esc(where)}${where ? ' · ' : ''}<time datetime="${esc(x.at)}">${ago(x.at)}</time></small></span>${inboxThumb(it)}`;
    const rm = `<button type="button" class="inb-rm" data-hide-scope="updates" data-hide-key="${esc(x.key)}" aria-label="הסרת העדכון מהתצוגה" title="הסרה מהתצוגה (לא מוחק מהאתר)">${ic('x')}</button>`;
    if (x.kind === 'ticket') return `<li class="inb-i${x.unread ? ' is-new' : ''}"><a href="#/contact" data-open-tickets>${inner}</a>${rm}</li>`;
    if (!it) return `<li class="inb-i${x.unread ? ' is-new' : ''}"><div>${inner}</div>${rm}</li>`;
    return `<li class="inb-i${x.unread ? ' is-new' : ''}"><a href="${esc(window.ShiurimLesson.href(x.media_path))}" data-seek="${esc(x.comment_id)}" data-root="${esc(x.root_id || '')}" data-media="${esc(x.media_path)}">${inner}</a>${rm}</li>`;
  }

  function historyCommentRow(c) {
    const it = c.media_path && app?.byId?.[c.media_path];
    const where = it ? window.ShiurimLesson.name(it) : 'שיעור';
    const pending = c.status === 'pending';
    const badge = pending ? '<span class="inb-st is-wait">ממתינה לאישור</span>' : '<span class="inb-st is-ok">באתר</span>';
    const stats = !pending && (c.likes || c.replies_count)
      ? ` · ${[c.likes ? `${c.likes} יישר כוח` : '', c.replies_count ? (c.replies_count === 1 ? 'תשובה אחת' : `${c.replies_count} תשובות`) : ''].filter(Boolean).join(' · ')}`
      : '';
    const meta = `<small>${esc(where)} · <time datetime="${esc(c.created_at)}">${ago(c.created_at)}</time>${stats}</small>`;
    const body = `<span class="inb-b"><span class="inb-top"><b>${c.is_reply ? 'תשובה שכתבתם' : 'תגובה שכתבתם'}</b>${badge}</span>
      <span class="inb-t" dir="auto">${esc(c.body)}</span>${meta}</span>${inboxThumb(it)}`;
    const rm = `<button type="button" class="inb-rm" data-hide-scope="comments" data-hide-key="${esc(c.id)}" aria-label="הסרת התגובה מהתצוגה" title="הסרה מהתצוגה (לא מוחק מהאתר)">${ic('x')}</button>`;
    if (pending) {
      return `<li class="inb-i is-hist has-acts" data-hc="${esc(c.id)}"><div><span class="inb-ic is-wait" aria-hidden="true">${ic('chat')}</span>${body}</div>${rm}
        <div class="inb-hacts">${it ? `<a class="yt-btn is-quiet" href="${esc(window.ShiurimLesson.href(c.media_path))}">לשיעור</a>` : ''}<button type="button" class="yt-btn is-quiet is-danger" data-del-pending="${esc(c.id)}" data-media="${esc(c.media_path || '')}">ביטול ומחיקת התגובה</button></div></li>`;
    }
    if (!it) return `<li class="inb-i is-hist"><div><span class="inb-ic is-ok" aria-hidden="true">${ic('chat')}</span>${body}</div>${rm}</li>`;
    return `<li class="inb-i is-hist"><a href="${esc(window.ShiurimLesson.href(c.media_path))}" data-seek="${esc(c.id)}" data-root="${esc(c.root_id || '')}" data-media="${esc(c.media_path)}"><span class="inb-ic is-ok" aria-hidden="true">${ic('chat')}</span>${body}</a>${rm}</li>`;
  }

  function mountInbox(host) {
    mountPersonalHub(host, 'updates');
  }

  // פתיחה מההתראה: מהתיבה, מהודעה של sw.js כשהאתר פתוח, או מכתובת ?seek= כשהוא נפתח מחדש
  function openFromPush(url, focus, root) {
    let u;
    try { u = new URL(url || '/#/inbox', location.origin); } catch { return; }
    if (u.origin !== location.origin) return;
    const m = u.hash.match(/^#\/s\/(.+)$/);
    let media = null;
    try { media = m && decodeURIComponent(m[1]); } catch {}
    if (media && focus) seekComment(media, focus, root);
    if (media && app?.byId?.[media]) window.ShiurimLesson.openComments(media);
    else app?.navigate?.(u.hash || '#/inbox');
    inboxAt = 0;
    refreshInbox(true);
  }

  // ---------- 5. אתחול וחיבור ל-app.js ----------

  function init(shiurimApp) {
    if (app) return;
    app = shiurimApp;
    const urgent = location.pathname.startsWith('/manage') ||
      /^#\/(s|contact|inbox|admin)(\/|$)/.test(location.hash || '') ||
      /[?&](confirm|seek|subscribe|open_comments|open_contact|open_admin)(=|&|$)/.test(location.search || '');
    if (!LOCAL_MODE) {
      const cachedCfg = readCachedConfig();
      if (cachedCfg) productionConfig = cachedCfg;
      const startNetwork = () => {
        const cfgReq = cachedCfg
          ? Promise.resolve().then(() => { apiFetch('/v1/config').then(c => { productionConfig = c; saveCachedConfig(c); }).catch(() => {}); })
          : apiFetch('/v1/config').then(config => { productionConfig = config; saveCachedConfig(config); }).catch(() => {});
        const p = Promise.all([cfgReq, refreshIdentity()]);
        refreshInbox(true); // התיבה סופרת גם תשובות לפניות (עד 18.12 הסימון היה על "יצירת קשר")
        syncPush();
        return p;
      };
      if (urgent) productionReady = startNetwork();
      else {
        productionReady = new Promise(resolve => {
          const run = () => startNetwork().then(resolve, resolve);
          if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 600 });
          else setTimeout(run, 150);
        });
      }
      setInterval(() => refreshInbox(), 5 * 60000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { refreshIdentity(); refreshInbox(); }
      });
      navigator.serviceWorker?.addEventListener('message', (e) => {
        const d = e.data || {};
        if (d.type === 'shiurim-open') openFromPush(d.url, d.focus, d.root);
        if (d.type === 'shiurim-inbox') { inboxAt = 0; refreshInbox(true); }
        if (d.type === 'shiurim-admin' && isLocalOrAdmin()) { refreshAdminBadge(); if (adminLayer.hidden && location.pathname.startsWith('/manage')) openAdmin(); }
      });
      window.addEventListener('pageshow', e => { if (e.persisted) refreshIdentity(); });
    }
    if (isLocalOrAdmin()) {
      adminOpenBtn.hidden = false;
      refreshAdminBadge();
    }
    syncVisibleCommentBadges();
    const q = new URLSearchParams(location.search);
    if (earlyConfirmHandled) {
      if (!feedback.hidden) app?.pushOverlay?.('contact', () => closeMailConfirm(true));
    } else if (q.has('confirm')) {
      const confirmToken = q.get('confirm') || '';
      try { history.replaceState(history.state, '', location.pathname + (location.hash && location.hash !== '#/' ? location.hash : '')); } catch {}
      openMailConfirm(confirmToken);
    } else if (q.get('seek')) {
      const focus = q.get('seek'), root = q.get('thread');
      try { history.replaceState(history.state, '', location.pathname + location.hash); } catch {}
      const m = location.hash.match(/^#\/s\/(.+)$/);
      let media = null;
      try { media = m && decodeURIComponent(m[1]); } catch {}
      if (media && app?.byId?.[media]) seekComment(media, focus, root);
      else setTimeout(() => openFromPush(location.href, focus, root), 80);
    } else if (q.get('open_comments')) {
      setTimeout(() => window.ShiurimLesson.openComments(q.get('open_comments')), 80);
    } else if (q.has('subscribe')) {
      // קישור לשיתוף: https://vladomirsky.com/?subscribe פותח ישר את טופס ההרשמה למייל
      setTimeout(() => openContact(true), 80);
    } else if (q.has('open_contact')) {
      setTimeout(() => openContact(), 80);
    } else if (q.has('open_admin')) {
      setTimeout(() => openAdmin(), 80);
    }
  }

  // פתיחה מיידית של חלונית האישור (?confirm=...) בלי להמתין להורדת כל רשימות השיעורים (live.js)
  {
    const earlyQ = new URLSearchParams(location.search);
    if (earlyQ.has('confirm')) {
      earlyConfirmHandled = true;
      const t = earlyQ.get('confirm') || '';
      try { history.replaceState(history.state, '', location.pathname + (location.hash && location.hash !== '#/' ? location.hash : '')); } catch {}
      openMailConfirm(t);
    }
  }

  window.ShiurimCommunity = {
    init,
    mountComments,
    count,
    label,
    subscribe,
    warmUp: preloadTurnstile,
    isTeam: () => getCurrentRole() !== 'guest',
    openContact,
    openAdmin,
    closeAdmin,
    onRoute() {
      closeCommentMenu();
      const contact = $('#contactPage');
      if (contact) mountContact(contact);
      const inbox = $('#inboxPage');
      if (inbox) mountInbox(inbox);
      syncVisibleCommentBadges();
    },
    onNowChange() {
      syncVisibleCommentBadges();
    },
  };
  if (window.SHIURIM_APP) {
    window.ShiurimCommunity.init(window.SHIURIM_APP);
    window.ShiurimCommunity.onRoute();
  }
})();
