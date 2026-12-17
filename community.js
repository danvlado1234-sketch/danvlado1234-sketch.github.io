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
  const commentDrafts = new Map(); // mediaPath -> { body, replyToId, replyToName }

  // מצב חלונית תגובות לשיעור
  let currentMediaPath = null;
  let currentLessonId = null;
  let currentReplyTo = null; // { id, name }
  let activeRequestSeq = 0;
  let commentsReturnFocus = null;
  let commentsShown = 0;
  let commentIdempotencyKey = null;

  // מצב חלונית יצירת קשר (פניות פרטיות)
  let contactKind = null; // 'bug' | 'improvement' | 'whatsapp'
  let contactReturnFocus = null;
  let ticketIdempotencyKey = null;
  let ticketKeyKind = null;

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

  // התצורה נטענת בעליית האתר. אם הרשת נפלה באותו רגע, מנסים שוב כשצריך אותה ולא חוסמים את הטפסים עד רענון.
  async function ensureConfig() {
    await productionReady;
    if (!productionConfig) productionConfig = await apiFetch('/v1/config').catch(() => null);
    return productionConfig;
  }

  const CHALLENGE_BLOCKED = 'אימות הטופס לא נטען. ייתכן שהרשת או הסינון חוסמים אותו. מה שכתבתם נשמר, ואפשר לנסות שוב או לפנות בווטסאפ.';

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
    const target = container || (action === 'ticket_create' ? $('#feedbackForm') : $('#commentsForm'));
    const holder = document.createElement('div');
    holder.className = 'community-challenge';
    const note = document.createElement('p');
    note.className = 'community-challenge-note';
    note.textContent = 'מאמתים את הבקשה… אם מופיעה תיבת אימות, יש לסמן אותה.';
    note.hidden = true;
    const slot = document.createElement('div');
    holder.appendChild(note);
    holder.appendChild(slot);
    const anchor = target.querySelector('.comments-form-acts, .cmt-inline-edit-acts, .feedback-submit-btn');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(holder, anchor);
    else target.appendChild(holder);
    return new Promise((resolve, reject) => {
      let widget, finished = false;
      const finish = (error, token) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        clearTimeout(hintTimer);
        if (widget !== undefined) window.turnstile.remove(widget);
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
  const READ_POSTS = ['/v1/lessons/resolve', '/v1/comment-counts/by-media', '/v1/tickets/lookup'];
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

  const CONTACT_INVALID = 'בשדה החזרה אפשר לכתוב מייל או טלפון, או להשאיר אותו ריק.';

  // קישור שפותח מייל, ווטסאפ או חיוג לפונה עם הטקסט שנכתב. השליחה עצמה נעשית שם, ביד.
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
    link.textContent = channel.kind === 'mail' ? 'פתיחת מייל לפונה' : channel.kind === 'whatsapp' ? 'פתיחת ווטסאפ לפונה' : 'חיוג לפונה';
    link.addEventListener('click', update);
    update();
    return link;
  }

  // ---------- 1. סנכרון מוני תגובות בדפי הסדרות ובנגן ----------

  async function syncVisibleCommentBadges() {
    if (!app) return;
    const badgeEls = $$('[data-cmt-badge]');
    const mediaPaths = new Set();
    const nowId = app.getNowId?.();
    if (nowId) mediaPaths.add(nowId);
    for (const el of badgeEls) {
      if (el.dataset.cmtBadge) mediaPaths.add(el.dataset.cmtBadge);
    }
    if (!mediaPaths.size) return;

    const itemsPayload = [];
    for (const mp of mediaPaths) {
      const it = app.byId[mp];
      if (!it) continue;
      itemsPayload.push({ source_kind: it.kind === 'p' ? 'p' : 'm', media_path: mp });
    }
    if (!itemsPayload.length) return;

    try {
      // השרת מקבל עד 60 שיעורים בבקשה
      const counts = {};
      for (let i = 0; i < itemsPayload.length; i += 60) {
        const res = await apiFetch('/v1/comment-counts/by-media', {
          method: 'POST',
          body: { items: itemsPayload.slice(i, i + 60) },
        });
        Object.assign(counts, res?.counts);
      }
      for (const el of badgeEls) {
        const cnt = Number(counts[el.dataset.cmtBadge] || 0);
        el.textContent = String(cnt);
        el.hidden = cnt <= 0;
        const btn = el.closest('.ep-cmt');
        if (btn) btn.classList.toggle('has-comments', cnt > 0);
      }
      if (nowId) {
        const nowCnt = Number(counts[nowId] || 0);
        for (const el of $$('[data-now-cmt-badge]')) {
          el.textContent = String(nowCnt);
          el.hidden = nowCnt <= 0;
        }
      }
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

  // ---------- 2. חלונית תגובות ציבוריות לשיעור (W5) ----------

  const commentsLayer = $('#commentsLayer');
  const commentsTitle = $('#commentsTitle');
  const commentsKicker = $('#commentsKicker');
  const commentsCountLabel = $('#commentsCountLabel');
  const commentsWriteToggle = $('#commentsWriteToggle');
  const commentsForm = $('#commentsForm');
  const commentsReplyBanner = $('#commentsReplyBanner');
  const commentsReplyTarget = $('#commentsReplyTarget');
  const commentAuthor = $('#commentAuthor');
  const commentContact = $('#commentContact');
  const commentBody = $('#commentBody');
  const commentError = $('#commentError');
  const commentSubmitBtn = $('#commentSubmitBtn');
  const commentsNotice = $('#commentsNotice');
  const commentsList = $('#commentsList');
  const commentsScroll = $('#commentsScroll');

  function saveCurrentCommentDraft() {
    if (!currentMediaPath) return;
    const text = commentBody.value;
    if (text.trim()) {
      commentDrafts.set(currentMediaPath, {
        body: text,
        replyTo: currentReplyTo,
      });
    } else {
      commentDrafts.delete(currentMediaPath);
    }
  }

  function attachAutoGrow(textarea, minPx = 92, maxPx = 260) {
    if (!textarea) return;
    const resize = () => {
      textarea.style.height = 'auto';
      const next = Math.min(Math.max(textarea.scrollHeight, minPx), maxPx);
      textarea.style.height = `${next}px`;
    };
    textarea.addEventListener('input', resize);
  }

  attachAutoGrow(commentBody, 96, 260);

  // לרב ולמנהל השרת קובע את השם; ממלאים אותו כדי שהטופס לא ידרוש שם מיותר
  function fillOfficialName() {
    const role = getCurrentRole();
    if (role === 'rabbi') commentAuthor.value = 'הרב ולדומירסקי';
    else if (role === 'admin') commentAuthor.value = 'דניאל (צוות האתר)';
    return role !== 'guest';
  }

  function setReplyTarget(replyObj) {
    currentReplyTo = replyObj || null;
    commentIdempotencyKey = newUuid();
    if (currentReplyTo) {
      preloadTurnstile();
      commentsReplyBanner.hidden = false;
      commentsReplyTarget.textContent = `מענה לתגובה של ${currentReplyTo.name}`;
      commentsForm.hidden = false;
      fillOfficialName();
      setTimeout(() => {
        commentsForm.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        commentBody.focus();
      }, 40);
    } else {
      commentsReplyBanner.hidden = true;
      commentsReplyTarget.textContent = '';
    }
  }

  function makeSvgIcon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'i');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${id}`);
    svg.appendChild(use);
    return svg;
  }

  function getInitialMonogram(name, role) {
    if (role === 'rabbi') return 'הרב';
    if (role === 'admin') return 'צ';
    const clean = String(name || '').trim();
    return clean ? clean[0] : 'מ';
  }

  function createCommentCardDom(item, isReply = false) {
    const isOfficial = item.author_role === 'rabbi' || item.author_role === 'admin';
    const card = document.createElement('article');
    card.className = [
      'cmt-card',
      isReply ? 'cmt-reply' : '',
      isOfficial ? `is-official-card is-role-${item.author_role}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    card.dataset.commentId = item.id;

    const head = document.createElement('header');
    head.className = 'cmt-card-head';

    const authorWrap = document.createElement('div');
    authorWrap.className = 'cmt-author-wrap';

    const avatar = document.createElement('span');
    avatar.className = `cmt-avatar${isOfficial ? ' is-official' : ''}`;
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = getInitialMonogram(item.display_name, item.author_role);
    authorWrap.appendChild(avatar);

    const authorMeta = document.createElement('div');
    authorMeta.className = 'cmt-author-meta';

    const nameRow = document.createElement('div');
    nameRow.className = 'cmt-name-row';

    const nameEl = document.createElement('strong');
    nameEl.className = 'cmt-author';
    nameEl.dir = 'auto';
    nameEl.textContent = item.display_name;
    nameRow.appendChild(nameEl);

    if (isOfficial) {
      const badge = document.createElement('span');
      badge.className = `cmt-role-badge role-${item.author_role}`;
      badge.textContent = item.author_role === 'rabbi' ? 'תשובת הרב' : 'צוות האתר';
      nameRow.appendChild(badge);
    }

    const timeEl = document.createElement('time');
    timeEl.className = 'cmt-time';
    timeEl.dateTime = item.created_at || '';
    timeEl.textContent = formatDateHe(item.created_at);

    authorMeta.appendChild(nameRow);
    authorMeta.appendChild(timeEl);
    authorWrap.appendChild(authorMeta);
    head.appendChild(authorWrap);
    card.appendChild(head);

    const bodyEl = document.createElement('p');
    bodyEl.className = 'cmt-body';
    bodyEl.dir = 'auto';
    bodyEl.textContent = item.body;
    card.appendChild(bodyEl);

    const foot = document.createElement('footer');
    foot.className = 'cmt-foot';

    if (!isReply) {
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'cmt-act-btn';
      replyBtn.appendChild(makeSvgIcon('reply'));
      const replySpan = document.createElement('span');
      replySpan.textContent = 'מענה';
      replyBtn.appendChild(replySpan);
      replyBtn.addEventListener('click', () => {
        setReplyTarget({ id: item.id, name: item.display_name });
      });
      foot.appendChild(replyBtn);
    }

    const reportBtn = document.createElement('button');
    reportBtn.type = 'button';
    reportBtn.className = 'cmt-act-btn cmt-report-btn';
    reportBtn.appendChild(makeSvgIcon('flag'));
    const reportSpan = document.createElement('span');
    reportSpan.textContent = 'דיווח';
    reportBtn.appendChild(reportSpan);
    foot.appendChild(reportBtn);

    const reportBox = document.createElement('div');
    reportBox.className = 'cmt-report-box';
    reportBox.hidden = true;

    const reportTitle = document.createElement('div');
    reportTitle.className = 'cmt-report-title';
    reportTitle.textContent = 'סיבת הדיווח למנהל האתר:';
    reportBox.appendChild(reportTitle);

    const reasonsRow = document.createElement('div');
    reasonsRow.className = 'cmt-report-reasons';
    const reportInput = document.createElement('input');
    reportInput.type = 'text';
    reportInput.maxLength = 300;
    reportInput.dir = 'auto';
    reportInput.className = 'cmt-report-input';
    reportInput.placeholder = 'בחרו סיבה למעלה או פרטו בקצרה…';

    for (const preset of ['תוכן לא מתאים', 'טעות בתוכן', 'ספאם / פרסומת']) {
      const rChip = document.createElement('button');
      rChip.type = 'button';
      rChip.className = 'cmt-reason-chip';
      rChip.textContent = preset;
      rChip.addEventListener('click', () => {
        $$('.cmt-reason-chip', reasonsRow).forEach((c) => c.classList.toggle('is-on', c === rChip));
        reportInput.value = preset;
      });
      reasonsRow.appendChild(rChip);
    }
    reportBox.appendChild(reasonsRow);
    reportBox.appendChild(reportInput);

    const reportActs = document.createElement('div');
    reportActs.className = 'cmt-inline-edit-acts';

    const reportCancelBtn = document.createElement('button');
    reportCancelBtn.type = 'button';
    reportCancelBtn.className = 'btn btn-ghost btn-sm';
    reportCancelBtn.textContent = 'ביטול';
    reportCancelBtn.addEventListener('click', () => {
      reportBox.hidden = true;
    });

    const reportSendBtn = document.createElement('button');
    reportSendBtn.type = 'button';
    reportSendBtn.className = 'btn btn-sm feedback-submit-btn';
    reportSendBtn.textContent = 'שליחת דיווח';
    reportSendBtn.addEventListener('click', async () => {
      const reasonText = reportInput.value.trim() || 'תוכן לא מתאים';
      reportSendBtn.disabled = true;
      try {
        await apiFetch(`/v1/comments/${encodeURIComponent(item.id)}/reports`, {
          method: 'POST',
          body: { reason: reasonText, challenge_token: await makeChallengeToken('comment_report', reportBox) },
        });
        reportBox.replaceChildren();
        const doneMsg = document.createElement('div');
        doneMsg.className = 'cmt-report-done';
        doneMsg.textContent = '✓ הדיווח נשלח ומופיע כעת בממשק הניהול לבדיקה.';
        reportBox.appendChild(doneMsg);
        reportBtn.disabled = true;
        reportSpan.textContent = 'דווח ✓';
        app?.toast?.('הדיווח נשלח לבדיקת מנהל האתר');
        refreshAdminBadge();
      } catch (err) {
        app?.toast?.(err.message || 'שגיאה בשליחת הדיווח');
        reportSendBtn.disabled = false;
      }
    });

    reportActs.appendChild(reportCancelBtn);
    reportActs.appendChild(reportSendBtn);
    reportBox.appendChild(reportActs);

    reportBtn.addEventListener('click', () => {
      if (reportBtn.disabled) return;
      reportBox.hidden = !reportBox.hidden;
      if (!reportBox.hidden) {
        preloadTurnstile();
        setTimeout(() => {
          reportBox.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
          reportInput.focus();
        }, 40);
      }
    });

    // עריכת תשובה עצמית בלבד (הרב על תשובותיו או דניאל על תגובותיו)
    const activeRole = getCurrentRole();
    const canEditSelf =
      isLocalOrAdmin() &&
      (activeRole === 'rabbi' || activeRole === 'admin') &&
      item.author_role === activeRole && (LOCAL_MODE || item.can_edit === true);

    let editBox = null;
    if (canEditSelf) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'cmt-act-btn cmt-edit-btn';
      editBtn.textContent = '✎ עריכה';
      foot.appendChild(editBtn);

      editBox = document.createElement('div');
      editBox.className = 'cmt-inline-edit';
      editBox.hidden = true;

      const editInput = document.createElement('textarea');
      editInput.rows = 3;
      editInput.dir = 'auto';
      editInput.value = item.body;
      attachAutoGrow(editInput, 84, 240);
      editBox.appendChild(editInput);

      const editActs = document.createElement('div');
      editActs.className = 'cmt-inline-edit-acts';

      const cancelEditBtn = document.createElement('button');
      cancelEditBtn.type = 'button';
      cancelEditBtn.className = 'btn btn-ghost btn-sm';
      cancelEditBtn.textContent = 'ביטול';
      cancelEditBtn.addEventListener('click', () => {
        editInput.value = item.body;
        editBox.hidden = true;
      });

      const saveEditBtn = document.createElement('button');
      saveEditBtn.type = 'button';
      saveEditBtn.className = 'btn btn-sm feedback-submit-btn';
      saveEditBtn.textContent = 'שמירת שינויים';
      saveEditBtn.addEventListener('click', async () => {
        const nextText = editInput.value.trim();
        if (!nextText) return;
        saveEditBtn.disabled = true;
        try {
          const res = await apiFetch(`/v1/comments/${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            headers: getAdminHeaders(activeRole),
            body: { body: nextText, expected_version: item.version },
          });
          item.body = res?.comment?.body || nextText;
          item.version = res?.comment?.version || item.version;
          bodyEl.textContent = item.body;
          editBox.hidden = true;
          app?.toast?.('השינויים בתשובה נשמרו');
        } catch (err) {
          app?.toast?.(err.message || 'שגיאה בשמירת העריכה');
        } finally {
          saveEditBtn.disabled = false;
        }
      });

      editActs.appendChild(cancelEditBtn);
      editActs.appendChild(saveEditBtn);
      editBox.appendChild(editActs);

      editBtn.addEventListener('click', () => {
        editBox.hidden = !editBox.hidden;
        if (!editBox.hidden) {
          editInput.value = item.body;
          setTimeout(() => {
            editBox.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
            editInput.focus();
          }, 40);
        }
      });
    }

    card.appendChild(foot);
    card.appendChild(reportBox);
    if (editBox) card.appendChild(editBox);

    if (!isReply && Array.isArray(item.replies) && item.replies.length > 0) {
      const repliesBox = document.createElement('div');
      repliesBox.className = 'cmt-replies';
      for (const rep of item.replies) {
        repliesBox.appendChild(createCommentCardDom(rep, true));
      }
      card.appendChild(repliesBox);
    }

    return card;
  }

  // data: תשובת השרת (עמוד של 20 תגובות ראשיות). append: הוספת עמוד נוסף לרשימה הקיימת
  function renderCommentsList(data, lessonId, append = false) {
    const items = data?.items || [];
    if (!append) {
      commentsList.replaceChildren();
      commentsShown = 0;
    }
    for (const root of items) {
      commentsShown += 1 + (Array.isArray(root.replies) ? root.replies.length : 0);
    }
    commentsCountLabel.textContent =
      commentsShown === 0
        ? 'עדיין אין תגובות מפורסמות לשיעור זה'
        : data.next_cursor
        ? `${commentsShown} התגובות האחרונות`
        : commentsShown === 1
        ? 'תגובה אחת'
        : `${commentsShown} תגובות`;

    if (commentsShown === 0) {
      const empty = document.createElement('div');
      empty.className = 'cmt-empty';
      empty.textContent = 'היו הראשונים להוסיף הארה, שאלה או נקודה למחשבה על השיעור.';
      commentsList.appendChild(empty);
      return;
    }

    for (const root of items) {
      commentsList.appendChild(createCommentCardDom(root, false));
    }
    if (data.next_cursor) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'btn btn-ghost cmt-more';
      more.textContent = 'תגובות קודמות';
      more.addEventListener('click', async () => {
        more.disabled = true;
        const reqSeq = activeRequestSeq;
        try {
          const next = await apiFetch(`/v1/lessons/${encodeURIComponent(lessonId)}/comments?cursor=${encodeURIComponent(data.next_cursor)}`);
          if (reqSeq !== activeRequestSeq || !more.isConnected) return;
          more.remove();
          renderCommentsList(next, lessonId, true);
        } catch (err) {
          app?.toast?.(err.message || 'לא ניתן לטעון תגובות כרגע');
          more.disabled = false;
        }
      });
      commentsList.appendChild(more);
    }
  }

  async function openComments(mediaPath, triggerEl) {
    const targetPath = mediaPath || app?.getNowId?.();
    if (!targetPath) {
      app?.toast?.('בחרו שיעור כדי לצפות או להוסיף תגובות');
      return;
    }
    if (!app?.byId || !Object.hasOwn(app.byId, targetPath)) {
      app?.toast?.('השיעור המבוקש לא נמצא');
      return;
    }

    if (currentMediaPath && currentMediaPath !== targetPath) {
      saveCurrentCommentDraft();
    }

    currentMediaPath = targetPath;
    currentLessonId = null;
    commentsReturnFocus = triggerEl || document.activeElement;
    commentIdempotencyKey = newUuid();

    const it = app.byId[targetPath];
    const artEl = $('#commentsArt');
    if (it && app?.artOf && app?.IMG && artEl) {
      artEl.src = app.IMG(app.artOf(it), 160, 160);
      artEl.hidden = false;
    } else if (artEl) {
      artEl.hidden = true;
    }
    if (it) {
      const sName = it.kind === 'm' ? `מסכת ${it.masechet} · סדר ${it.seder}` : app.seriesName(it);
      commentsKicker.textContent = sName;
      commentsTitle.textContent = app.epName(it) || app.fullName(it);
    } else {
      commentsKicker.textContent = 'תגובות על השיעור';
      commentsTitle.textContent = targetPath;
    }
    commentsNotice.hidden = true;
    commentError.hidden = true;

    // שחזור טיוטה אם נשמרה לשיעור זה
    const saved = commentDrafts.get(targetPath);
    if (saved) {
      commentBody.value = saved.body;
      setReplyTarget(saved.replyTo || null);
      commentsForm.hidden = false;
    } else {
      commentBody.value = '';
      setReplyTarget(null);
      commentsForm.hidden = true;
    }

    // שמירת שם המגיב במכשיר לנוחות (או מילוי אוטומטי כשמחוברים כרב)
    if (!fillOfficialName()) {
      const savedName = localStorage.getItem('shiurim.commentAuthor') || '';
      if (savedName && !commentAuthor.value) commentAuthor.value = savedName;
    }

    resetSheet(commentsLayer);
    commentsLayer.hidden = false;
    document.body.classList.add('feedback-open');
    app?.pushOverlay?.('comments', () => closeComments(true));
    commentsScroll.scrollTop = 0;
    commentsWriteToggle.focus();
    await loadComments(targetPath);
  }

  async function loadComments(targetPath) {
    commentsCountLabel.textContent = 'טוען תגובות…';
    const loadingEl = document.createElement('p');
    loadingEl.className = 'cmt-loading';
    loadingEl.textContent = 'טוען תגובות לשיעור…';
    commentsList.replaceChildren(loadingEl);

    const reqSeq = ++activeRequestSeq;
    try {
      const lessonId = await resolveLessonId(targetPath);
      if (reqSeq !== activeRequestSeq) return;
      currentLessonId = lessonId;

      const data = await apiFetch(`/v1/lessons/${encodeURIComponent(lessonId)}/comments`);
      if (reqSeq !== activeRequestSeq) return;
      renderCommentsList(data, lessonId);
    } catch (err) {
      if (reqSeq !== activeRequestSeq) return;
      commentsCountLabel.textContent = 'לא ניתן לטעון תגובות כרגע';
      commentsList.replaceChildren();
      const errBox = document.createElement('p');
      errBox.className = 'cmt-empty';
      errBox.textContent = err.message || 'שגיאה בטעינת התגובות.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn btn-ghost cmt-more';
      retry.textContent = 'לנסות שוב';
      retry.addEventListener('click', () => {
        commentsWriteToggle.focus(); // הכפתור הזה נעלם; לא מאבדים את המיקוד
        loadComments(targetPath);
      });
      commentsList.append(errBox, retry);
    }
  }

  function closeComments(fromPop = false) {
    saveCurrentCommentDraft();
    resetSheet(commentsLayer);
    commentsLayer.hidden = true;
    if (fromPop !== true) app?.popOverlay?.('comments');
    if ($('#feedback').hidden && $('#adminLayer').hidden) {
      document.body.classList.remove('feedback-open');
    }
    if (commentsReturnFocus && commentsReturnFocus.isConnected) {
      commentsReturnFocus.focus();
    }
  }

  commentsWriteToggle?.addEventListener('click', () => {
    commentsForm.hidden = !commentsForm.hidden;
    commentError.hidden = true;
    if (!commentsForm.hidden) {
      preloadTurnstile();
      fillOfficialName();
      (commentAuthor.value.trim() ? commentBody : commentAuthor).focus();
    }
  });

  $('#commentFormCancel')?.addEventListener('click', () => {
    commentsForm.hidden = true;
    setReplyTarget(null);
    commentError.hidden = true;
  });

  $('#commentsCancelReply')?.addEventListener('click', () => {
    setReplyTarget(null);
  });

  $('#commentsClose')?.addEventListener('click', closeComments);
  commentsLayer?.addEventListener('click', (e) => {
    if (e.target === commentsLayer) closeComments();
  });

  commentsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    commentError.hidden = true;

    const displayName = commentAuthor.value.trim();
    const bodyText = commentBody.value.trim();
    const contactText = commentContact.value.trim();
    const submittedPath = currentMediaPath;
    const submittedParent = currentReplyTo ? currentReplyTo.id : null;
    const submittedKey = commentIdempotencyKey || (commentIdempotencyKey = newUuid());

    if (!displayName) {
      commentError.textContent = 'נא להזין שם להצגה.';
      commentError.hidden = false;
      commentAuthor.focus();
      return;
    }
    if (!bodyText) {
      commentError.textContent = 'נא לכתוב את תוכן התגובה.';
      commentError.hidden = false;
      commentBody.focus();
      return;
    }
    if (contactText && !contactChannel(contactText)) {
      commentError.textContent = CONTACT_INVALID;
      commentError.hidden = false;
      commentContact.focus();
      return;
    }

    setBusy(commentSubmitBtn, true);
    try {
      const activeRole = getCurrentRole();
      const isOfficial = activeRole === 'rabbi' || activeRole === 'admin';
      if (!isOfficial) {
        localStorage.setItem('shiurim.commentAuthor', displayName);
      }
      const lessonId = currentLessonId || (await resolveLessonId(submittedPath));
      if (currentMediaPath === submittedPath) currentLessonId = lessonId;

      const res = await apiFetch('/v1/comments', {
        method: 'POST',
        headers: {
          ...(isOfficial ? getAdminHeaders(activeRole) : {}),
          'Idempotency-Key': submittedKey,
        },
        body: {
          lesson_id: lessonId,
          parent_id: submittedParent,
          display_name: displayName,
          body: bodyText,
          contact_if_provided: contactText || null,
          publish_immediately: isOfficial,
          challenge_token: await makeChallengeToken('comment_create'),
        },
      });

      // תשובה מאוחרת אינה מנקה טיוטה של שיעור אחר או טקסט שנערך בזמן ההמתנה.
      if (currentMediaPath !== submittedPath || commentBody.value.trim() !== bodyText ||
          commentAuthor.value.trim() !== displayName || commentContact.value.trim() !== contactText ||
          (currentReplyTo ? currentReplyTo.id : null) !== submittedParent) {
        app?.toast?.(res?.message || 'התגובה הקודמת נקלטה במערכת.');
        syncVisibleCommentBadges();
        return;
      }
      // ניקוי הטופס והטיוטה רק לאחר הצלחה
      commentBody.value = '';
      commentDrafts.delete(currentMediaPath);
      setReplyTarget(null);
      commentsForm.hidden = true;
      commentIdempotencyKey = newUuid();

      if (res?.status === 'published') {
        commentsNotice.textContent =
          activeRole === 'rabbi'
            ? 'תשובת הרב פורסמה מיד באתר.'
            : 'התגובה הרשמית פורסמה מיד באתר.';
        commentsNotice.hidden = false;
        const fresh = await apiFetch(`/v1/lessons/${encodeURIComponent(lessonId)}/comments`);
        if (currentMediaPath === submittedPath) renderCommentsList(fresh, lessonId);
        await syncVisibleCommentBadges();
      } else {
        commentsNotice.textContent =
          res?.message || 'התגובה נשלחה ונקלטה במערכת. היא תופיע באתר לאחר אישור קצר.';
        commentsNotice.hidden = false;
      }
      refreshAdminBadge();
    } catch (err) {
      if (currentMediaPath === submittedPath) {
        commentError.textContent = (err.message && withSaved(err)) || 'שגיאה בשליחת התגובה. הטקסט שכתבתם נשמר.';
        commentError.hidden = false;
      } else app?.toast?.('שליחת התגובה הקודמת לא אושרה. הטיוטה נשמרה.');
      // מפתח השליחה נשמר אחרי אובדן תשובת רשת; טוקן האימות יוחלף בניסיון הבא.
    } finally {
      setBusy(commentSubmitBtn, false);
    }
  });

  // ---------- 3. חלונית יצירת קשר — פניות פרטיות ווואטסאפ (W6) ----------

  const feedback = $('#feedback');
  const feedbackTitle = $('#feedbackTitle');
  const feedbackContext = $('#feedbackContext');
  const contactChoices = $('#contactChoices');
  const feedbackForm = $('#feedbackForm');
  const feedbackWhatsappView = $('#feedbackWhatsappView');
  const feedbackSuccess = $('#feedbackSuccess');
  const feedbackSender = $('#feedbackSender');
  const feedbackContact = $('#feedbackContact');
  const feedbackText = $('#feedbackText');
  const feedbackError = $('#feedbackError');
  const feedbackSubmitBtn = $('#feedbackSubmitBtn');
  const feedbackRefCode = $('#feedbackRefCode');
  const feedbackWhatsappText = $('#feedbackWhatsappText');
  const feedbackSend = $('#feedbackSend');

  for (const field of [commentAuthor, commentContact, commentBody]) {
    field?.addEventListener('input', () => { commentIdempotencyKey = newUuid(); });
  }
  for (const field of [feedbackSender, feedbackContact, feedbackText]) {
    field?.addEventListener('input', () => { ticketIdempotencyKey = newUuid(); });
  }

  const CONTACT_META = {
    bug: {
      title: 'דיווח על תקלה',
      ctx: 'דיווח פרטי לצוות האתר — אינו מתפרסם באתר.',
      ph: 'מה לא עבד כשורה? (למשל: הקלטה שלא מתנגנת, טעות בסיכום, או כפתור שלא מגיב)',
    },
    improvement: {
      title: 'הצעה לשיפור',
      ctx: 'הצעה פרטית לצוות האתר — נשמרת במערכת הפניות.',
      ph: 'איזה שיפור או תוספת יקלו עליכם בלימוד או בהאזנה?',
    },
    whatsapp: {
      title: 'פנייה בווטסאפ',
      ctx: 'מעבר לוואטסאפ לשליחת הודעה ישירה לדניאל.',
    },
    mail: {
      title: 'קבלת השיעורים במייל',
      ctx: 'הצטרפות לרשימת התפוצה של שיעורי הרב.',
    },
  };
  const feedbackKicker = $('#feedbackKicker');
  const feedbackPanel = feedback?.querySelector('.feedback-panel');
  const feedbackMailView = $('#feedbackMailView');
  const feedbackMailConfirmView = $('#feedbackMailConfirmView');
  const feedbackMailConfirmIcon = $('#feedbackMailConfirmIcon');
  const feedbackMailConfirmTitle = $('#feedbackMailConfirmTitle');
  const feedbackMailConfirmText = $('#feedbackMailConfirmText');
  const feedbackMailConfirmError = $('#feedbackMailConfirmError');
  const feedbackMailConfirmBtn = $('#feedbackMailConfirmBtn');
  const feedbackMailConfirmRetry = $('#feedbackMailConfirmRetry');
  const feedbackMailConfirmFoot = $('#feedbackMailConfirmFoot');
  const feedbackMailDone = $('#feedbackMailDone');
  const feedbackMailDoneTitle = $('#feedbackMailDoneTitle');
  const feedbackMailClose = $('#feedbackMailClose');
  const feedbackMailEmail = $('#feedbackMailEmail');
  const feedbackMailError = $('#feedbackMailError');
  const feedbackMailSubmit = $('#feedbackMailSubmit');
  let pendingConfirmToken = '';
  let earlyConfirmHandled = false;

  function setCenteredCard(on) {
    feedbackPanel?.classList.toggle('is-centered-card', Boolean(on));
  }

  function showContactChoicesView() {
    contactKind = null;
    setCenteredCard(false);
    if (feedbackKicker) feedbackKicker.textContent = 'פנייה לצוות האתר';
    feedbackTitle.textContent = 'יצירת קשר';
    feedbackContext.textContent = 'פנייה פרטית לצוות האתר — אינה מתפרסמת באתר.';
    contactChoices.hidden = false;
    feedbackForm.hidden = true;
    feedbackWhatsappView.hidden = true;
    feedbackSuccess.hidden = true;
    feedbackError.hidden = true;
    if (feedbackMailView) feedbackMailView.hidden = true;
    if (feedbackMailConfirmView) feedbackMailConfirmView.hidden = true;
    if (feedbackMailDone) feedbackMailDone.hidden = true;
    $('[data-contact-type]')?.focus();
  }

  function openContactChoice(kind) {
    const meta = CONTACT_META[kind];
    if (!meta) return;
    setCenteredCard(false);
    if (contactKind && contactKind !== kind && !feedbackText.value.trim()) {
      feedbackError.hidden = true;
    }
    contactKind = kind;
    // אותו סוג פנייה ואותו טקסט = אותה שליחה. כך ניסיון חוזר אחרי נפילת רשת לא יוצר פנייה כפולה
    if (ticketKeyKind !== kind) { ticketKeyKind = kind; ticketIdempotencyKey = newUuid(); }
    if (feedbackKicker) feedbackKicker.textContent = kind === 'mail' ? 'רשימת התפוצה' : 'פנייה לצוות האתר';
    feedbackTitle.textContent = meta.title;
    feedbackContext.textContent = meta.ctx;
    contactChoices.hidden = true;
    feedbackSuccess.hidden = true;
    feedbackError.hidden = true;

    if (feedbackMailView) feedbackMailView.hidden = kind !== 'mail';
    if (feedbackMailConfirmView) feedbackMailConfirmView.hidden = true;
    if (feedbackMailDone) feedbackMailDone.hidden = true;
    if (feedbackMailDoneTitle) feedbackMailDoneTitle.textContent = 'הבקשה התקבלה';
    if (feedbackMailClose) feedbackMailClose.textContent = 'סגירה';
    if (kind === 'mail') {
      feedbackForm.hidden = true;
      feedbackWhatsappView.hidden = true;
      feedbackMailError.hidden = true;
      feedbackMailEmail.focus();
    } else if (kind === 'whatsapp') {
      feedbackForm.hidden = true;
      feedbackWhatsappView.hidden = false;
      updateWhatsappHref();
      feedbackWhatsappText.focus();
    } else {
      feedbackWhatsappView.hidden = true;
      feedbackForm.hidden = false;
      feedbackText.placeholder = meta.ph;
      feedbackText.focus();
    }
  }

  function showConfirmInvalid(message) {
    if (feedbackMailConfirmIcon) {
      feedbackMailConfirmIcon.classList.add('is-err');
      feedbackMailConfirmIcon.querySelector('use')?.setAttribute('href', '#i-alert');
    }
    if (feedbackMailConfirmTitle) feedbackMailConfirmTitle.textContent = 'הקישור אינו תקף';
    if (feedbackMailConfirmText) feedbackMailConfirmText.hidden = true;
    if (feedbackMailConfirmError) {
      feedbackMailConfirmError.textContent = message || 'ייתכן שעבר התוקף של הקישור או שההרשמה כבר אושרה.';
      feedbackMailConfirmError.hidden = false;
    }
    if (feedbackMailConfirmBtn) feedbackMailConfirmBtn.hidden = true;
    if (feedbackMailConfirmRetry) feedbackMailConfirmRetry.hidden = false;
    if (feedbackMailConfirmFoot) feedbackMailConfirmFoot.hidden = true;
  }

  function openMailConfirm(token) {
    openContact();
    contactKind = 'mail_confirm';
    pendingConfirmToken = String(token || '').trim();
    setCenteredCard(true);
    contactChoices.hidden = true;
    feedbackForm.hidden = true;
    feedbackWhatsappView.hidden = true;
    feedbackSuccess.hidden = true;
    feedbackError.hidden = true;
    if (feedbackMailView) feedbackMailView.hidden = true;
    if (feedbackMailDone) feedbackMailDone.hidden = true;
    if (!feedbackMailConfirmView) return;
    feedbackMailConfirmView.hidden = false;
    const valid = /^[A-Za-z0-9_-]{30,80}$/.test(pendingConfirmToken);
    if (valid) {
      if (feedbackMailConfirmIcon) {
        feedbackMailConfirmIcon.classList.remove('is-err');
        feedbackMailConfirmIcon.querySelector('use')?.setAttribute('href', '#i-mail');
      }
      if (feedbackMailConfirmTitle) feedbackMailConfirmTitle.textContent = 'אישור קבלת השיעורים במייל';
      if (feedbackMailConfirmText) feedbackMailConfirmText.hidden = false;
      if (feedbackMailConfirmError) feedbackMailConfirmError.hidden = true;
      if (feedbackMailConfirmBtn) { feedbackMailConfirmBtn.hidden = false; setBusy(feedbackMailConfirmBtn, false); }
      if (feedbackMailConfirmRetry) feedbackMailConfirmRetry.hidden = true;
      if (feedbackMailConfirmFoot) feedbackMailConfirmFoot.hidden = false;
    } else {
      showConfirmInvalid('ייתכן שעבר התוקף של הקישור או שההרשמה כבר אושרה. אפשר להירשם מחדש בקלות.');
    }
    feedbackPanel?.setAttribute('tabindex', '-1');
    feedbackPanel?.focus({ preventScroll: true });
  }

  feedbackMailConfirmRetry?.addEventListener('click', () => openContactChoice('mail'));
  feedbackMailConfirmBtn?.addEventListener('click', async () => {
    if (!pendingConfirmToken) return;
    if (feedbackMailConfirmError) feedbackMailConfirmError.hidden = true;
    setBusy(feedbackMailConfirmBtn, true, 'מאשר…');
    try {
      const res = await apiFetch('/v1/subscriptions/confirm', {
        method: 'POST',
        body: { token: pendingConfirmToken },
      });
      pendingConfirmToken = '';
      if (feedbackMailConfirmView) feedbackMailConfirmView.hidden = true;
      if (feedbackMailDoneTitle) feedbackMailDoneTitle.textContent = 'ההרשמה אושרה';
      if (res?.message) $('#feedbackMailDoneText').textContent = res.message;
      if (feedbackMailClose) feedbackMailClose.textContent = 'לאתר השיעורים';
      if (feedbackMailDone) feedbackMailDone.hidden = false;
    } catch (err) {
      if (err.status) showConfirmInvalid(err.message || 'לא ניתן לאשר כרגע. נסו להירשם מחדש.');
      else if (feedbackMailConfirmError) { // לא הגיעה תשובה: הקישור עדיין תקף, והכפתור נשאר
        feedbackMailConfirmError.textContent = err.message;
        feedbackMailConfirmError.hidden = false;
      }
    } finally {
      setBusy(feedbackMailConfirmBtn, false);
    }
  });

  function updateWhatsappHref() {
    const msg = feedbackWhatsappText?.value?.trim() || '';
    const textParam = msg ? `שלום דניאל,\n${msg}` : 'שלום דניאל, פנייה מאתר שיעורי הרב:';
    if (feedbackSend) {
      feedbackSend.href = `https://wa.me/${CONTACT_PHONE}?text=${encodeURIComponent(textParam)}`;
    }
  }

  feedbackWhatsappText?.addEventListener('input', updateWhatsappHref);

  // ---------- הפניות שלי: התשובה לפנייה פרטית מופיעה אצל הפונה ----------
  // הדפדפן זוכר רק את מספר האסמכתא, הסוג והתאריך. נוסח הפנייה לא נשמר במכשיר.

  const TICKETS_KEY = 'shiurim.myTickets';
  const REF_RE = /^REF-[0-9A-F]{16}$/;
  const myTicketsList = $('#myTicketsList');
  const contactReplyBadge = $('#contactReplyBadge');
  const ticketLookupForm = $('#ticketLookup');
  const ticketLookupInput = $('#ticketLookupInput');
  const ticketLookupError = $('#ticketLookupError');

  function loadMyTickets() {
    try {
      const list = JSON.parse(localStorage.getItem(TICKETS_KEY) || '[]');
      return Array.isArray(list) ? list.filter((t) => t && REF_RE.test(t.reference)) : [];
    } catch {
      return [];
    }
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
      { reference: ticket.reference, category: ticket.category, created_at: ticket.created_at, seen: null },
      ...loadMyTickets().filter((t) => t.reference !== ticket.reference),
    ]);
  }

  function setReplyBadge(count) {
    contactReplyBadge.textContent = String(count);
    contactReplyBadge.hidden = count <= 0;
    $('#contactOpen')?.setAttribute('aria-label', count > 0 ? 'יצירת קשר, יש תשובה לפנייה שלכם' : 'יצירת קשר');
  }

  async function lookupTickets(references, seen) {
    const res = await apiFetch('/v1/tickets/lookup', { method: 'POST', body: { references, seen } });
    return res?.items || [];
  }

  // בעליית האתר: רק מי ששלח פנייה מהמכשיר הזה בודק אם ענו לו
  async function checkMyReplies() {
    const mine = loadMyTickets();
    if (!mine.length) return;
    try {
      const items = await lookupTickets(mine.map((t) => t.reference), false);
      const seen = new Map(mine.map((t) => [t.reference, t.seen]));
      setReplyBadge(items.filter((x) => x.reply_body && x.replied_at !== seen.get(x.reference)).length);
    } catch {
      // תקלת רשת: ננסה שוב בביקור הבא
    }
  }

  function renderMyTickets(items) {
    myTicketsList.replaceChildren();
    myTicketsList.hidden = !items.length;
    for (const item of [...items].sort((a, b) => Boolean(b.reply_body) - Boolean(a.reply_body))) {
      const card = document.createElement('article');
      card.className = `my-ticket${item.reply_body ? ' is-answered' : ''}`;
      card.dataset.reference = item.reference;
      const head = document.createElement('div');
      head.className = 'my-ticket-head';
      const title = document.createElement('b');
      const what = item.category === 'improvement' ? 'ההצעה שלכם' : 'הדיווח שלכם';
      title.textContent = item.reply_body ? `תשובה על ${what}` : what;
      const when = document.createElement('small');
      when.textContent = new Date(item.reply_body ? item.replied_at : item.created_at).toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'my-ticket-remove';
      remove.setAttribute('aria-label', 'הסרת הפנייה מהמכשיר הזה');
      remove.title = 'הסרה מהמכשיר הזה';
      remove.appendChild(makeSvgIcon('x'));
      remove.addEventListener('click', () => {
        saveMyTickets(loadMyTickets().filter((t) => t.reference !== item.reference));
        card.remove();
        myTicketsList.hidden = !myTicketsList.children.length;
      });
      head.append(title, when, remove);
      card.appendChild(head);
      const body = document.createElement('p');
      body.className = item.reply_body ? 'cmt-body' : 'my-ticket-wait';
      body.dir = 'auto';
      body.textContent = item.reply_body || 'הפנייה התקבלה. עוד לא נכתבה תשובה.';
      card.appendChild(body);
      myTicketsList.appendChild(card);
    }
  }

  async function showMyTickets() {
    const mine = loadMyTickets();
    if (!mine.length) { renderMyTickets([]); return; }
    try {
      const items = await lookupTickets(mine.map((t) => t.reference), true);
      renderMyTickets(items);
      const replied = new Map(items.filter((x) => x.reply_body).map((x) => [x.reference, x.replied_at]));
      saveMyTickets(loadMyTickets().map((t) => (replied.has(t.reference) ? { ...t, seen: replied.get(t.reference) } : t)));
      setReplyBadge(0);
    } catch {
      // בלי רשת: הטפסים עדיין נגישים, והתשובות ייטענו בפתיחה הבאה
    }
  }

  $('#ticketLookupToggle')?.addEventListener('click', () => {
    ticketLookupForm.hidden = !ticketLookupForm.hidden;
    if (!ticketLookupForm.hidden) ticketLookupInput.focus();
  });
  ticketLookupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    ticketLookupError.hidden = true;
    const showError = (message) => {
      ticketLookupError.textContent = message;
      ticketLookupError.hidden = false;
      ticketLookupInput.focus();
    };
    const code = ticketLookupInput.value.toUpperCase().replace(/[\s‎‏]/g, '').replace(/^(?:REF-?)?/, 'REF-');
    if (!REF_RE.test(code)) { showError('נא להקליד את מספר האסמכתא כמו שהוא הופיע בסיום השליחה.'); return; }
    const btn = $('#ticketLookupBtn');
    btn.disabled = true;
    try {
      const [found] = await lookupTickets([code], false);
      if (!found) { showError('לא נמצאה פנייה עם המספר הזה.'); return; }
      rememberTicket(found);
      ticketLookupInput.value = '';
      ticketLookupForm.hidden = true;
      await showMyTickets();
      myTicketsList.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      showError(err.message || 'הבדיקה לא הצליחה. נסו שוב בעוד רגע.');
    } finally {
      btn.disabled = false;
    }
  });

  function openContact(triggerEl) {
    contactReturnFocus = triggerEl || document.activeElement;
    preloadTurnstile();
    resetSheet(feedback);
    feedback.hidden = false;
    document.body.classList.add('feedback-open');
    app?.pushOverlay?.('contact', () => closeContact(true));
    showContactChoicesView();
    showMyTickets();
  }

  function closeContact(fromPop = false) {
    resetSheet(feedback);
    feedback.hidden = true;
    if (fromPop !== true) app?.popOverlay?.('contact');
    if (commentsLayer.hidden && $('#adminLayer').hidden) {
      document.body.classList.remove('feedback-open');
    }
    if (contactReturnFocus && contactReturnFocus.isConnected) {
      contactReturnFocus.focus();
    }
  }

  $$('[data-contact-type]').forEach((btn) => {
    btn.addEventListener('click', () => openContactChoice(btn.dataset.contactType));
  });

  $('#feedbackBack')?.addEventListener('click', showContactChoicesView);
  $('#feedbackMailBack')?.addEventListener('click', showContactChoicesView);
  $('#feedbackMailClose')?.addEventListener('click', () => closeContact());

  // הרשמה לרשימת התפוצה: השרת שומר בקשה; מייל האישור נשלח מהמחשב של דניאל בתוך יממה
  feedbackMailView?.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackMailError.hidden = true;
    const email = feedbackMailEmail.value.trim();
    if (!/^[^\s@<>"'(),;:\\[\]]+@[^\s@<>"'(),;:\\[\]]+\.[^\s@<>"'(),;:\\[\]]{2,}$/.test(email) || email.length > 254) {
      feedbackMailError.textContent = 'נא לבדוק את כתובת המייל.';
      feedbackMailError.hidden = false;
      feedbackMailEmail.focus();
      return;
    }
    setBusy(feedbackMailSubmit, true);
    try {
      const res = await apiFetch('/v1/subscriptions', {
        method: 'POST',
        body: { email, challenge_token: await makeChallengeToken('subscribe', feedbackMailView) },
      });
      if (res?.message) $('#feedbackMailDoneText').textContent = res.message;
      feedbackMailEmail.value = '';
      feedbackMailView.hidden = true;
      feedbackMailDone.hidden = false;
      $('#feedbackMailClose')?.focus();
    } catch (err) {
      feedbackMailError.textContent = err.message || 'ההרשמה לא נשלחה. נסו שוב בעוד רגע.';
      feedbackMailError.hidden = false;
    } finally {
      setBusy(feedbackMailSubmit, false);
    }
  });
  $('#feedbackWhatsappBack')?.addEventListener('click', showContactChoicesView);
  $('#feedbackNewBtn')?.addEventListener('click', () => {
    feedbackText.value = '';
    showContactChoicesView();
    showMyTickets();
  });
  $('#feedbackDoneBtn')?.addEventListener('click', closeContact);
  $('#feedbackClose')?.addEventListener('click', closeContact);
  feedback?.addEventListener('click', (e) => {
    if (e.target === feedback) closeContact();
  });

  feedbackForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackError.hidden = true;

    const bodyText = feedbackText.value.trim();
    const submittedKind = contactKind;
    const submittedSender = feedbackSender.value.trim();
    const submittedContact = feedbackContact.value.trim();
    const submittedKey = ticketIdempotencyKey || (ticketIdempotencyKey = newUuid());
    if (!bodyText) {
      feedbackError.textContent = 'נא לכתוב את תוכן הפנייה.';
      feedbackError.hidden = false;
      feedbackText.focus();
      return;
    }
    if (submittedContact && !contactChannel(submittedContact)) {
      feedbackError.textContent = CONTACT_INVALID;
      feedbackError.hidden = false;
      feedbackContact.focus();
      return;
    }

    setBusy(feedbackSubmitBtn, true);
    try {
      const res = await apiFetch('/v1/tickets', {
        method: 'POST',
        headers: {
          'Idempotency-Key': submittedKey,
        },
        body: {
          category: submittedKind === 'improvement' ? 'improvement' : 'bug',
          body: bodyText,
          sender_name: submittedSender || null,
          contact: submittedContact || null,
          site_reply: saveMyTickets(loadMyTickets()), // האם הדפדפן מצליח לזכור את הפנייה
          challenge_token: await makeChallengeToken('ticket_create'),
        },
      });

      rememberTicket({ reference: res?.reference, category: submittedKind, created_at: res?.created_at });

      if (contactKind !== submittedKind || feedbackText.value.trim() !== bodyText ||
          feedbackSender.value.trim() !== submittedSender || feedbackContact.value.trim() !== submittedContact) {
        app?.toast?.(`הפנייה הקודמת נקלטה: ${res?.reference || ''}`);
        return;
      }
      feedbackText.value = '';
      feedbackForm.hidden = true;
      feedbackRefCode.textContent = res?.reference || 'REF-OK';
      feedbackSuccess.hidden = false;
      ticketIdempotencyKey = newUuid();
      refreshAdminBadge();
    } catch (err) {
      feedbackError.textContent = (err.message && withSaved(err)) || 'שגיאה בשליחת הפנייה. הטקסט שכתבתם נשמר.';
      feedbackError.hidden = false;
    } finally {
      setBusy(feedbackSubmitBtn, false);
    }
  });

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
    if (x.kind === 't') return x.category === 'improvement' ? 'הצעה לשיפור' : 'דיווח על תקלה';
    const it = adminLesson(x);
    return (it && app.fullName?.(it)) || x.lesson_title || 'שיעור';
  }

  function adminVisible() {
    const q = admQuery.value.trim();
    const list = (adminItems || []).filter(isAdminRow).filter((x) => (q
      ? [adminName(x), x.body, adminTopic(x), x.reference, x.contact, x.contact_if_provided].filter(Boolean).join(' ').includes(q)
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

  async function loadAdmin() {
    const seq = ++adminLoadSeq;
    const role = getCurrentRole();
    const headers = getAdminHeaders(role);
    const [comments, tickets] = await Promise.all([
      apiFetch('/v1/admin/comments', { headers }),
      role === 'admin' ? apiFetch('/v1/admin/tickets', { headers }) : { items: [] },
    ]);
    // פעולה שעוד לא נשמרה: מה שעל המסך עדכני יותר. טוענים שוב אחרי השמירה.
    if (seq !== adminLoadSeq || adminOp || adminInflight) return;
    adminItems = [
      ...(comments.items || []).map((x) => ({ ...x, kind: 'c', key: `c:${x.id}` })),
      ...(tickets.items || []).map((x) => ({ ...x, kind: 't', key: `t:${x.id}` })),
    ].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
    adminBump.clear();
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
    if (x.kind === 't') return h('span', { class: 'adm-thumb is-icon' }, makeSvgIcon(x.category === 'improvement' ? 'bulb' : 'alert'));
    const it = adminLesson(x);
    return it ? h('img', { class: 'adm-thumb', src: app.IMG(app.artOf(it), 160, 160), alt: '', loading: 'lazy' })
      : h('span', { class: 'adm-thumb is-icon' }, makeSvgIcon('message'));
  }

  function adminTag(x) {
    if (adminDrafts.has(x.key)) return ['טיוטה'];
    if (isReported(x)) return ['דווחה', true];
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
    admRows.replaceChildren(...(rows.length ? rows : [
      admQuery.value.trim() ? adminEmpty('לא נמצא', 'אפשר לנסות שם אחר או מילה אחרת.')
        : adminKind !== 'all' ? adminEmpty('', { c: 'אין כאן תגובות.', t: 'אין כאן פניות.', rep: 'אין תגובות שדווחו.', prog: 'אין פניות בטיפול.' }[adminKind])
        : adminView === 'wait' ? adminEmpty('הכול טופל', isRabbi ? 'אין תגובות שמחכות.' : 'אין תגובות או פניות שמחכות.')
          : adminEmpty('', 'אין כאן כלום.')]));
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
    if (x.kind === 't') return x.state !== 'spam' && !x.reply_body;
    return ['pending', 'published'].includes(x.status) && (!x.parent_id || adminRootOf(x)?.status === 'published');
  }

  function adminMessage({ name, at, body, official, muted, label, tools }) {
    return h('article', { class: `adm-msg${official ? ' is-answer' : ''}${muted ? ' is-muted' : ''}` },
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

  function renderAdminConv() {
    const x = adminFind(adminCur);
    const isRabbi = getCurrentRole() === 'rabbi';
    if (!x) {
      adminConvSig = '';
      const clear = adminItems && adminView === 'wait' && !adminVisible().length;
      admConv.replaceChildren(adminItems ? adminEmpty(clear ? 'הכול טופל' : 'בחרו תגובה מהרשימה', clear ? (isRabbi ? 'אין תגובות שמחכות.' : 'אין תגובות או פניות שמחכות.') : '') : '');
      return;
    }
    const thread = x.kind === 'c' ? adminThread(x) : [];
    const sig = JSON.stringify([x.key, x.version, x.status, x.state, x.reply_body, x.reply_seen_at, x.open_reports_count, adminEdit, isRabbi, adminCanReply(x), thread.map((m) => [m.key, m.version, m.status, m.body])]);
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
        list.append(adminMessage({
          name: m.display_name, at: m.created_at, body: m.body, official,
          muted: !official && m.key !== x.key,
          label: m.key !== x.key && m.status === 'pending' ? 'ממתינה לאישור' : null,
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
    if (contact) list.append(adminNote(contactChannel(contact)?.kind === 'mail' ? 'mail' : 'message', h('span', null, 'פרטי קשר שהושארו: ', h('bdi', null, contact))));
    if (x.kind === 't') {
      if (x.reply_body) list.append(adminNote(x.reply_seen_at ? 'check' : 'clock', x.reply_seen_at ? 'הפונה ראה את התשובה.' : 'הפונה עוד לא ראה את התשובה.'));
      else if (adminGroup(x) === 'wait') {
        list.append(adminNote('info', x.site_reply
          ? 'התשובה תחכה לפונה באתר, תחת "יצירת קשר".'
          : `הפנייה לא נשמרה במכשיר של הפונה, ולכן הוא יראה את התשובה רק אם יקליד את מספר האסמכתא.${contactChannel(contact) ? ' עדיף לענות לו ישירות.' : ''}`));
      }
    }

    const foot = h('footer', { class: 'adm-comp' });
    const editing = adminEdit ? adminFind(adminEdit) : null;
    if (adminEdit && !editing) adminEdit = null;
    if (editing || adminCanReply(x)) {
      const hint = editing ? 'עריכת התשובה' : x.kind === 't' ? 'תשובה אישית לפונה' : isRabbi ? 'תשובת הרב' : 'תשובה שתופיע מתחת לתגובה';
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
      else if (text || adminGroup(x) === 'done') pri = ['שליחת התשובה', () => adminAct('reply', x, { text: $('#adminReply').value.trim() }), false, !text];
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
      contact.replaceChildren(makeSvgIcon(kind === 'mail' ? 'mail' : 'message'), kind === 'mail' ? 'במייל' : kind === 'whatsapp' ? 'בווטסאפ' : 'חיוג');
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
    const moderate = (status, said) => ({ said, change: { status, open_reports_count: 0 }, send: async () => (await send(`/v1/admin/comments/${id}/moderation`, 'POST', { status })).comment.version });
    const move = (state, said) => ({ said, change: { state }, send: async () => (await send(`/v1/admin/tickets/${id}`, 'PATCH', { state })).ticket.version });
    switch (type) {
      case 'publish': return moderate('published', x.status === 'pending' ? 'התגובה פורסמה' : 'התגובה חזרה לאתר');
      case 'hide': return moderate('hidden', 'התגובה הוסתרה');
      case 'keep': return { said: 'התגובה נשארה באתר', change: { open_reports_count: 0 }, send: async () => (await send(`/v1/admin/comments/${id}/dismiss-reports`, 'POST', {})).comment.version };
      case 'resolve': return move('resolved', 'סומן כטופל');
      case 'later': return move('in_progress', 'נשאר ברשימה, מסומן בטיפול');
      case 'spam': return move('spam', 'הועבר למוסתרים');
      case 'reopen': return move('new', 'חזר לרשימה');
      case 'edit': return x.kind === 't'
        ? { said: 'התשובה עודכנה', draft: `edit:${x.key}`, change: { reply_body: text, reply_seen_at: null, replied_at: new Date().toISOString(), state: 'resolved' }, send: async () => (await send(`/v1/admin/tickets/${id}/reply`, 'POST', { body: text })).ticket.version }
        : { said: 'התשובה עודכנה', draft: `edit:${x.key}`, change: { body: text }, send: async () => (await send(`/v1/comments/${id}`, 'PATCH', { body: text })).comment.version };
      case 'reply': {
        if (x.kind === 't') return { said: 'התשובה נשלחה', draft: x.key, change: { reply_body: text, replied_at: new Date().toISOString(), reply_seen_at: null, state: 'resolved' }, send: async () => (await send(`/v1/admin/tickets/${id}/reply`, 'POST', { body: text })).ticket.version };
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

    Object.assign(x, plan.change);
    if (plan.add) adminItems.push(plan.add);
    if (plan.draft) adminDrafts.delete(plan.draft);
    if (type === 'edit') adminEdit = null;

    adminOp = {
      key: x.key, before, send: plan.send, seen: prev.version,
      revert() {
        const cur = adminFind(x.key);
        if (cur) Object.assign(cur, prev);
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
        else showAdminToast(`לא נשמר: ${text}`, adminFind(key) ? 'לפתוח' : '', () => { admQuery.value = ''; admSearch.hidden = true; adminKind = 'all'; adminView = adminGroup(adminFind(key)); openAdminItem(key); }, 12000);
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
        { label: h('span', null, 'מספר אסמכתא', h('bdi', { dir: 'ltr' }, x.reference)) },
      ];
    }
    return [
      x.media_path && { icon: 'book', label: 'פתיחת השיעור', href: `/?open_comments=${encodeURIComponent(x.media_path)}` },
      sameLesson > 1 && { icon: 'search', label: `כל התגובות על השיעור (${sameLesson})`, run: () => { closeAdminConv(); setAdminSearch(true); admQuery.value = adminTopic(x); renderAdmin(); } },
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

  $('#adminMainMenuBtn')?.addEventListener('click', (e) => openAdminMenu(e.currentTarget, [
    { icon: 'cont', label: 'רענון הרשימה', run: () => { commitAdminOp(); adminSaving.then(refreshAdminBadge).then(() => { if (adminLoadError) showAdminToast(adminLoadError, '', null, 5000); }); } },
    { icon: adminPrefs().oldFirst ? 'down' : 'up', label: adminPrefs().oldFirst ? 'החדש קודם' : 'הישן קודם', run: () => { adminPrefs({ oldFirst: !adminPrefs().oldFirst }); admRows.scrollTop = 0; renderAdminList(); } },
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
  admQuery?.addEventListener('input', () => renderAdminList());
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
    if (commentsLayer.hidden && feedback.hidden) document.body.classList.remove('feedback-open');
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

  // Escape: במסך הניהול סוגר תפריט, חיפוש או עריכה, אבל לא את המסך עצמו; בשאר החלוניות סוגר אותן
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!adminLayer.hidden) {
      e.preventDefault();
      e.stopPropagation();
      if (!admMenu.hidden) closeAdminMenu(true);
      else if (!admSearch.hidden) setAdminSearch(false);
      else if (adminEdit) { adminEdit = null; renderAdmin(); }
    } else if (!commentsLayer.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeComments();
    } else if (!feedback.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeContact();
    }
  });

  installSheetGesture(feedback, closeContact);
  installSheetGesture(commentsLayer, closeComments);

  // ---------- 5. אתחול וחיבור ל-app.js ----------

  function init(shiurimApp) {
    app = shiurimApp;
    if (!LOCAL_MODE) {
      productionReady = Promise.all([
        apiFetch('/v1/config').then(config => { productionConfig = config; }).catch(() => {}),
        refreshIdentity(),
      ]);
      checkMyReplies();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refreshIdentity();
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
      if (!feedback.hidden) app?.pushOverlay?.('contact', () => closeContact(true));
    } else if (q.has('confirm')) {
      const confirmToken = q.get('confirm') || '';
      try { history.replaceState(history.state, '', location.pathname + (location.hash && location.hash !== '#/' ? location.hash : '')); } catch {}
      openMailConfirm(confirmToken);
    } else if (q.get('open_comments')) {
      setTimeout(() => openComments(q.get('open_comments')), 80);
    } else if (q.has('subscribe')) {
      // קישור לשיתוף: https://vladomirsky.com/?subscribe פותח ישר את טופס ההרשמה למייל
      setTimeout(() => { openContact(); openContactChoice('mail'); }, 80);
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
    openComments,
    closeComments,
    openContact,
    closeContact,
    openAdmin,
    closeAdmin,
    onRoute() {
      syncVisibleCommentBadges();
    },
    onNowChange() {
      syncVisibleCommentBadges();
    },
  };
})();
