// מסך התגובות של שיעור (נפרד מהנגן, כמו ביוטיוב מיוזיק), תפריט שלוש הנקודות, וההזמנה הקטנה לקבל את השיעורים במייל.
// הפעלת שיעור פותחת את הנגן בלבד; לתגובות נכנסים רק בלחיצה על "תגובות" (דניאל, 17.12.2026, מ-239).
// התגובות עצמן, השליחה והפניות נמצאות ב-community.js. הכתובת: #/s/<מזהה השיעור>.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const P = {
    x: 'M18 6 6 18M6 6l12 12', down: 'm6 9 6 6 6-6', check: 'M20 6 9 17l-5-5',
    me: 'M20 21v-1a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    play: 'M7 4.5v15l12.5-7.5Z', pause: 'M8 5v14M16 5v14', back: 'm9 6 6 6-6 6', dots: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
    next: 'M3 6h18M3 12h8M3 18h8M15 11.5v8l6-4Z', queue: 'M3 6h18M3 12h11M3 18h8M18 14v7M14.5 17.5h7', save: 'M6 3.5h12V21l-6-4.2L6 21Z',
    dl: 'M12 3v12M7 10.5l5 5 5-5M4.5 20.5h15', share: 'M12 15V3M7.5 7 12 2.8 16.5 7M5 12v8.5h14V12', file: 'M14 3H6v18h12V7ZM14 3v4h4M9 12h6M9 16h6',
    chat: 'M20.5 11.5a8 8 0 0 1-11.7 7.1L3.5 20.5l1.9-5.3a8 8 0 1 1 15.1-3.7Z', pin: 'M12 17v5M9 3h6l-1 7 4 3v3H6v-3l4-3-1-7Z',
    like: 'M7 10v11M15 5.9 14 10h5.8a2 2 0 0 1 2 2.6l-2.4 7a2 2 0 0 1-1.9 1.4H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z',
    send: 'M12 19V5m0 0-6 6m6-6 6 6',
    bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9m4.3 13a1.94 1.94 0 0 0 3.4 0',
    trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1Zm0 7v-7',
    edit: 'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z',
    mail: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5Zm1-.5 8 6 8-6',
    plus: 'M12 5v14M5 12h14',
    alert: 'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
    spark: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z',
  };
  const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
  const S = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('shiurim.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('shiurim.' + k, JSON.stringify(v)); } catch {} },
  };
  const isMob = () => !matchMedia('(min-width:1024px)').matches;
  const C = () => window.ShiurimCommunity;
  const label = id => C()?.label(id) || 'תגובות';
  let app = null;

  /* ---- מסך התגובות ---- */
  const href = id => '#/s/' + encodeURIComponent(id);
  const here = () => { try { const [, a, b] = location.hash.split('/'); return a === 's' ? decodeURIComponent(b) : null; } catch { return null; } };
  const saved = id => !!app.lists().find(l => l.fav)?.ids.includes(id);
  // לתצוגה בלבד: תשפ"ז (כך בנתונים) או תשפז (כך בשמות הקבצים) מוצג תשפ״ז. המזהים והנתונים עצמם לא משתנים
  const he = s => (app?.gersh || String)(s ?? '').replace(/(^|[^א-ת])(תש[פצ])"?([א-ט])(?![א-ת"״])/g, '$1$2״$3').replace(/(^|[^א-ת])תש"([פצ])(?![א-ת])/g, '$1תש״$2');
  const when = it => it.date ? app.rel(it.date) : name(it).includes(he(it.year)) ? '' : he(it.year); // בלי תאריך: השנה, אם היא לא כבר בשם
  const pic = (it, w, h) => esc(app.IMG(app.artOf(it), w, h));
  const name = it => { const f = he(app.fullName(it)).trim(), m = it.kind === 'm' && f.match(/^(.*) (\S+), (\S+)$/); return m ? `${m[1]} פרק ${m[2]}, משנה ${m[3]}` : f; };
  let back = null; // נכנסנו מהנגן המלא: "חזור" מחזיר אליו
  let spot = null; // המקום ברשימה שממנו נכנסנו
  const scroller = () => (isMob() ? document.scrollingElement : $('#main'));
  function page(id) {
    const it = app.byId[id];
    return `<article class="ls" data-ls="${esc(id)}"><img class="ls-amb" src="${pic(it, 480, 480)}" alt="">
      <a class="up-link" href="${app.seriesHref(it)}">${ic('back')}${back ? 'חזרה לנגן' : esc(it.kind === 'm' ? `מסכת ${it.masechet}` : it.iyun ? (app.seriesHref(it) === '#/iyun' ? 'עיון' : `עיון · ${app.seriesName(it)}`) : app.seriesName(it))}</a>
      <header class="ls-hd"><img src="${pic(it, 240, 240)}" alt=""><div><h1>${esc(name(it))}</h1><span>${esc(when(it))}</span></div>
        <button type="button" class="yt-btn ls-go">להאזנה</button></header>
      <div class="ls-cm"></div></article>`;
  }
  function setNpComments(open, id) {
    const np = $('#np'), box = $('#npComments'), body = $('#npCmBody'), btn = $('#np [data-feedback]');
    if (!np || !box || !body) return;
    if (!open || isMob()) {
      np.classList.remove('comments-open');
      box.hidden = true;
      box.dataset.for = '';
      body.innerHTML = '';
      $('.np-cm-head [data-cnt-n]', box)?.remove();
      btn?.setAttribute('aria-pressed', 'false');
      return;
    }
    np.classList.add('comments-open');
    box.hidden = false;
    btn?.setAttribute('aria-pressed', 'true');
    if (box.dataset.for !== id) {
      box.dataset.for = id;
      $('.np-cm-head [data-cnt-n]', box)?.remove();
      const n = C()?.count(id);
      $('.np-cm-head h3', box)?.append(el(`<span data-cnt-n="${esc(id)}">${n ? ` (${n})` : ''}</span>`));
      C()?.mountComments(body, id, { bare: true });
    }
  }
  function syncGo() {
    const p = $('.ls'); if (p) $('.ls-go', p).hidden = app.getNowId() === p.dataset.ls; // השיעור שמתנגן: הנגן כבר כאן למטה
    const np = $('#np'), cur = app.getNowId();
    if (np?.classList.contains('comments-open')) {
      if (np.hidden || isMob() || !cur) setNpComments(false);
      else if ($('#npComments')?.dataset.for !== cur) setNpComments(true, cur);
    }
  }
  function mount() {
    const id = here(), p = $('.ls'); document.documentElement.classList.toggle('is-lesson', !!p);
    if (!p) {
      const b = back, s = spot; back = spot = null;
      if (s?.hash === (location.hash || '#/')) scroller().scrollTop = s.y;
      if (b && b.hash === (location.hash || '#/') && b.id === app.getNowId()) setTimeout(() => app.openNP(), 0);
      return;
    }
    C()?.mountComments($('.ls-cm', p), id);
    $('.ls-go', p).onclick = () => app.play(id, true);
    $('.up-link', p).addEventListener('click', e => { if (back) { e.preventDefault(); e.stopPropagation(); history.back(); } });
    syncGo();
  }
  function openComments(id) {
    if (!id) { app.toast('בחרו שיעור כדי לקרוא ולכתוב תגובות'); return; }
    if (!Object.hasOwn(app.byId, id)) { app.toast('השיעור לא נמצא'); return; }
    const inNP = !$('#np').hidden;
    if (inNP && !isMob() && id === app.getNowId()) {
      const isOpen = $('#np').classList.contains('comments-open') && $('#npComments')?.dataset.for === id;
      setNpComments(!isOpen, id);
      return;
    }
    if (here() === id && $('.ls')) { if (inNP) $('#npClose').click(); return; } // כבר במסך התגובות, מתחת לנגן
    back = inNP && !here() ? { id, hash: location.hash || '#/' } : null;
    if (!here()) spot = { hash: location.hash || '#/', y: scroller().scrollTop };
    app.navigate(href(id));
  }

  /* ---- פעולות על שיעור, ותפריט שלוש הנקודות ---- */
  function act(k, id) {
    const it = app.byId[id]; if (!it) return;
    if (k === 'now') app.play(id, true);
    if (k === 'next') app.playNext(id);
    if (k === 'queue') app.addToQueue(id);
    if (k === 'cm') openComments(id);
    if (k === 'pdf') window.open(it.pdf, '_blank', 'noopener');
    if (k === 'save') {
      if (saved(id)) { const f = app.lists().find(l => l.fav); f.ids = f.ids.filter(x => x !== id); app.saveLists(); app.toast('הוסר מהשמורים'); } else app.saveToFav(id);
    }
    if (k === 'share') { const url = location.origin + location.pathname + app.seriesHref(it); (navigator.share ? navigator.share({ title: name(it), url }) : navigator.clipboard.writeText(url).then(() => app.toast('הקישור הועתק'))).catch(() => {}); }
    if (k === 'dl') { app.toast('השיעור יורד'); app.saveFile(id); }
  }
  let mn = null;
  function shutMenu(focus) {
    if (!mn) return; const { box, from, off } = mn; mn = null; off(); app.popOverlay('lmenu');
    from?.setAttribute('aria-expanded', false); box.classList.remove('on'); setTimeout(() => box.remove(), 240); if (focus) from?.focus({ preventScroll: true });
  }
  function openMenu(id, from) {
    if (mn) { const same = mn.from === from; shutMenu(); if (same) return; }
    const it = app.byId[id]; if (!it) return;
    const cur = app.getNowId(), sheet = isMob();
    const G = [cur && cur !== id ? [['next', 'next', 'לנגן אחרי השיעור הנוכחי'], ['queue', 'queue', 'להוסיף לסוף התור']] : cur === id ? [] : [['now', 'play', 'לנגן עכשיו']],
      [['cm', 'chat', C()?.count(id) ? label(id) : 'לכתוב תגובה']],
      [['save', 'save', saved(id) ? 'להסיר מהשמורים' : 'לשמור לאחר כך'], ['share', 'share', 'לשתף'], ['dl', 'dl', 'להוריד'], ...(it.pdf ? [['pdf', 'file', 'לסיכום הכתוב']] : [])]].filter(g => g.length);
    const box = el(`<div class="mn${sheet ? ' is-sheet' : ''}" data-mn="${esc(id)}"><div class="mn-dim"></div><div class="mn-p" role="menu" tabindex="-1" aria-label="${esc(name(it))}"><img class="yt-bg" src="${pic(it, 320, 320)}" alt="">
      <header><img src="${pic(it, 240, 135)}" alt=""><p><b>${esc(name(it))}</b><span>${esc(when(it))}</span></p></header>
      ${G.map(g => `<div>${g.map(([k, i, t]) => `<button type="button" role="menuitem" data-k="${k}"${k === 'save' && saved(id) ? ' class="is-set"' : ''}>${ic(i)}${esc(t)}</button>`).join('')}</div>`).join('')}</div></div>`);
    document.body.append(box); const pn = $('.mn-p', box), bs = $$('button', pn);
    if (!sheet) { // צמוד לכפתור, נפתח לצד שיש בו מקום
      const r = from.getBoundingClientRect(), w = pn.offsetWidth, h = pn.offsetHeight, up = r.bottom + h + 12 > innerHeight && r.top - h - 12 > 0;
      pn.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left)) + 'px'; pn.style.top = (up ? r.top - h - 6 : Math.max(12, Math.min(r.bottom + 6, innerHeight - h - 12))) + 'px';
      pn.style.transformOrigin = `${Math.round(r.left + r.width / 2 - parseFloat(pn.style.left))}px ${up ? '100%' : '0'}`;
    }
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shutMenu(true); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const k = bs.indexOf(document.activeElement); (k < 0 ? bs[e.key === 'ArrowDown' ? 0 : bs.length - 1] : bs[(k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]).focus(); }
      if (e.key === 'Tab') shutMenu(true);
    }, scr = e => { if (!sheet && !box.contains(e.target)) shutMenu(); }, rs = () => shutMenu();
    document.addEventListener('keydown', key, true); document.addEventListener('scroll', scr, true); window.addEventListener('resize', rs);
    mn = { box, from, off() { document.removeEventListener('keydown', key, true); document.removeEventListener('scroll', scr, true); window.removeEventListener('resize', rs); } };
    from?.setAttribute('aria-expanded', true); if (sheet) app.pushOverlay('lmenu', () => shutMenu());
    box.addEventListener('click', e => {
      e.stopPropagation(); const b = e.target.closest('[data-k]'); if (!b) { if (e.target.closest('.mn-dim')) shutMenu(true); return; }
      const k = b.dataset.k; shutMenu(); act(k, id);
    });
    if (sheet) { // גרירה למטה סוגרת
      let y = null; const hd = $('header', pn);
      hd.onpointerdown = e => { y = e.clientY; hd.setPointerCapture(e.pointerId); pn.style.transition = 'none'; };
      hd.onpointermove = e => { if (y != null) pn.style.transform = `translateY(${Math.max(0, e.clientY - y)}px)`; };
      hd.onpointerup = hd.onpointercancel = e => { const d = y == null ? 0 : e.clientY - y; y = null; pn.style.transition = pn.style.transform = ''; if (d > 70) shutMenu(); };
    }
    box.offsetWidth; box.classList.add('on'); pn.focus({ preventScroll: true });
  }

  /* ---- הזמנה קטנה לקבל את השיעורים במייל ----
     ההצגה האוטומטית בוטלה (דניאל, 21.12.2026) כדי לא להפריע בגלישה. ההרשמה למייל זמינה קבוע באזור האישי ובקישור ?subscribe. */
  let inv = null;
  const DAY = 864e5;
  function hideInvite() { if (!inv) return; const x = inv; inv = null; x.classList.remove('on'); setTimeout(() => x.remove(), 260); }
  function canInvite() {
    const m = S.get('mailAsk', {});
    return !m.joined && !(Date.now() - m.closed < 30 * DAY) && !(Date.now() - m.shown < DAY) && !inv && !mn && app.audio.paused
      && !app.isBuilding() && !$('#np').classList.contains('is-open') && !document.body.classList.contains('feedback-open') && !$('.ios-bg') && !$('.spot')
      && !/^#\/(contact|inbox|admin)/.test(location.hash) && !document.activeElement?.matches('input, textarea') && !$('.yt-new.is-on, .yt-dock') && !document.hidden && !C()?.isTeam();
  }
  const mark = o => S.set('mailAsk', { ...S.get('mailAsk', {}), ...o });
  function invite() {
    hideInvite();
    const it = app.items.filter(i => i.kind === 'p').sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0] || app.items[0]; if (!it || !C()) return;
    const x = inv = el(`<section class="inv" role="region" aria-label="השיעור הבא, ישר למייל"><img src="${pic(it, 700, 700)}" alt=""><div><h2>השיעור הבא, ישר למייל</h2><p>פרשה, מועדים ועיון, כשהם עולים לאתר.</p>
      <form novalidate><input type="email" dir="ltr" autocomplete="email" maxlength="254" aria-label="כתובת המייל" placeholder="name@example.com"><button class="yt-btn is-main">הצטרפות</button></form><p class="yt-err" role="alert" hidden></p>
      <button type="button" class="inv-q">אני כבר ברשימה</button></div><button type="button" class="yt-x" aria-label="לא עכשיו, סגירה">${ic('x')}</button></section>`);
    document.body.append(x); x.offsetWidth; x.classList.add('on'); const n = (S.get('mailAsk', {}).n || 0) + 1; mark({ shown: Date.now(), n, ...(n % 3 === 0 && { closed: Date.now() }) }); // שלוש פעמים בלי תגובה כמוהן כסגירה
    $('.yt-x', x).onclick = () => { mark({ closed: Date.now() }); hideInvite(); };
    $('.inv-q', x).onclick = () => { mark({ joined: true }); hideInvite(); app.toast('רשמנו. לא נציע שוב במכשיר הזה'); };
    const f = $('form', x), i = $('input', f), b = $('button', f), er = $('.yt-err', x);
    i.onfocus = () => C().warmUp();
    i.oninput = () => { i.classList.remove('is-missing'); er.hidden = true; };
    f.onsubmit = async e => {
      e.preventDefault(); if (b.disabled) return;
      b.disabled = true; b.textContent = 'שולח'; er.hidden = true;
      try {
        const msg = await C().subscribe(i.value, f);
        $('.inv-q', x).remove(); f.replaceWith(el(`<p class="inv-ok" role="status">${ic('check')}<span>${esc(msg)}</span></p>`));
      } catch (err) {
        er.textContent = err.message; er.hidden = false; b.disabled = false; b.textContent = 'הצטרפות';
        if (err.field) { i.classList.add('is-missing'); i.focus(); }
      }
    };
  }

  window.ShiurimLesson = {
    init(a) {
      if (app) return;
      app = a;
      ['play', 'loadedmetadata', 'emptied'].forEach(n => app.audio.addEventListener(n, syncGo));
      $('#npCmClose')?.addEventListener('click', () => setNpComments(false));
      $('#npClose')?.addEventListener('click', () => setNpComments(false));
      window.addEventListener('resize', () => { if (isMob() && $('#np')?.classList.contains('comments-open')) setNpComments(false); });
    },
    page, openComments, openMenu, act, href, ic, esc, el, name, he,
    onRoute() { shutMenu(); if (/^#\/(contact|inbox)/.test(location.hash)) hideInvite(); mount(); },
    joinedMail() { mark({ joined: true }); }, // ההזמנה נשארת פתוחה כדי להראות שההרשמה נקלטה
  };
  if (window.SHIURIM_APP) {
    window.ShiurimLesson.init(window.SHIURIM_APP);
    window.ShiurimLesson.onRoute();
  }
})();
