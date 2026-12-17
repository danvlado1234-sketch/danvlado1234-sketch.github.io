// דף שיעור כמו דף צפייה ביוטיוב: השיעור למעלה, התגובות מתחתיו, השיעורים הבאים לצידו. וגם תפריט שלוש הנקודות,
// וההזמנה הקטנה לקבל את השיעורים במייל. (דניאל, 17.12.2026, מ-239; ההדמיה: design-studio/projects/shiurim/mocks/comments)
// התגובות עצמן, השליחה והפניות נמצאות ב-community.js. הכתובת של שיעור: #/s/<מזהה השיעור>.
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

  /* ---- דף השיעור ---- */
  const href = id => '#/s/' + encodeURIComponent(id);
  const here = () => { try { const [, a, b] = location.hash.split('/'); return a === 's' ? decodeURIComponent(b) : null; } catch { return null; } };
  const saved = id => !!app.lists().find(l => l.fav)?.ids.includes(id);
  const when = it => it.date ? app.rel(it.date) : it.year || '';
  const pic = (it, w, h) => esc(app.IMG(app.artOf(it), w, h));
  const name = it => { const f = app.fullName(it).trim(), m = it.kind === 'm' && f.match(/^(.*) (\S+), (\S+)$/); return m ? `${m[1]} פרק ${m[2]}, משנה ${m[3]}` : f; };
  function nextOf(it) {
    if (it.kind === 'm') {
      const all = app.items.filter(i => i.kind === 'm' && i.masechet === it.masechet).sort((a, b) => a.perek - b.perek || a.nums[0] - b.nums[0]), k = all.indexOf(it);
      return { t: all[k + 1] ? 'השיעורים הבאים' : 'עוד במסכת', l: [...all.slice(k + 1), ...all.slice(0, k).reverse()].slice(0, 8) };
    }
    const rest = app.items.filter(i => i.kind === it.kind && i !== it).sort((a, b) => (b.date || '').localeCompare(a.date || '')), same = rest.filter(i => i.title === it.title);
    return { t: 'עוד שיעורים', l: [...same, ...rest.filter(i => !same.includes(i))].slice(0, 8) };
  }
  function page(id) {
    const it = app.byId[id], nx = nextOf(it);
    return `<article class="ls" data-ls="${esc(id)}"><img class="ls-amb" src="${pic(it, 480, 480)}" alt="">
      <a class="up-link" href="${app.seriesHref(it)}">${ic('back')}${esc(it.kind === 'm' ? `מסכת ${it.masechet}` : it.iyun ? 'עיון' : app.seriesName(it))}</a>
      <div class="ls-g"><div class="ls-st"><img src="${pic(it, 1280, 720)}" alt="">
          <button type="button" class="ls-pl" aria-label="נגינה">${ic('play')}</button>
          <div class="ls-sc" dir="ltr" hidden><span data-t0>0:00</span><input type="range" min="0" max="1000" value="0" aria-label="מיקום בשיעור"><span data-t1></span></div></div>
        <div class="ls-in"><h1>${esc(name(it))}</h1>
          <div class="ls-by"><i class="ls-rav" aria-hidden="true"></i><p><b>הרה״ג רבי יצחק ולדומירסקי</b><span>${esc(when(it))}</span></p></div>
          <div class="ls-ac">${it.pdf ? `<a class="ls-b is-key" href="${esc(it.pdf)}" target="_blank" rel="noopener">${ic('file')}סיכום כתוב</a>` : ''}
            <button type="button" class="ls-b" data-a="cm">${ic('chat')}<span data-cnt="${esc(id)}">${label(id)}</span></button>
            <button type="button" class="ls-b" data-a="save" aria-pressed="${saved(id)}">${ic('save')}<span>${saved(id) ? 'שמור' : 'שמירה'}</span></button>
            <button type="button" class="ls-b" data-a="share">${ic('share')}שיתוף</button>
            <button type="button" class="ls-b is-ic" data-more="${esc(id)}" aria-label="עוד פעולות" aria-haspopup="menu">${ic('dots')}</button></div>
          ${it.kind === 'm' ? '<button type="button" class="ls-tx" aria-expanded="false"><span class="ls-t">טוען את לשון המשנה</span><b>להצגת כל המשנה</b></button>' : ''}</div>
        ${nx.l.length ? `<aside class="ls-nx"><h2>${nx.t}</h2><div>${nx.l.map((x, k) => `<a href="${href(x.id)}" data-go="${esc(x.id)}"><img loading="lazy" src="${pic(x, 400, 225)}" alt="" style="object-position:${(k * 37 + 20) % 100}% ${(k * 23 + 30) % 100}%"><span><b>${esc(name(x))}</b><small>${esc(when(x))}</small></span></a>`).join('')}</div></aside>` : ''}
        <div class="ls-cm"></div></div></article>`;
  }
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function syncStage() {
    const p = $('.ls'); if (!p) return;
    const a = app.audio, me = app.getNowId() === p.dataset.ls, on = me && !a.paused, b = $('.ls-pl', p);
    if (b.dataset.on !== String(on)) { b.dataset.on = on; b.innerHTML = ic(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? 'השהיה' : 'נגינה'); }
    const sc = $('.ls-sc', p), r = $('input', sc), d = a.duration; sc.hidden = !me || !(d > 0);
    if (sc.hidden) return;
    if (!r.matches(':active')) r.value = a.currentTime / d * 1000;
    r.style.setProperty('--p', r.value / 10 + '%'); r.setAttribute('aria-valuetext', `${clock(a.currentTime)} מתוך ${clock(d)}`);
    $('[data-t0]', sc).textContent = clock(a.currentTime); $('[data-t1]', sc).textContent = clock(d);
  }
  const start = id => { if (app.getNowId() !== id) app.play(id); else if (app.audio.paused) app.audio.play().catch(() => {}); };
  function enter(id) { if (here() !== id) app.navigate(href(id)); start(id); }
  let toCm = false;
  function mount() {
    const id = here(), p = $('.ls'); document.documentElement.classList.toggle('is-lesson', !!p); if (!p) return;
    const it = app.byId[id];
    C()?.mountComments($('.ls-cm', p), id);
    $('.ls-pl', p).onclick = () => { if (app.getNowId() === id && !app.audio.paused) app.audio.pause(); else start(id); };
    $('.ls-sc input', p).oninput = e => { const a = app.audio; if (a.duration) a.currentTime = e.target.value / 1000 * a.duration; e.target.style.setProperty('--p', e.target.value / 10 + '%'); };
    $$('[data-a]', p).forEach(b => { b.onclick = () => act(b.dataset.a, id); });
    const tx = $('.ls-tx', p);
    if (tx) {
      const t = $('.ls-t', tx), fit = () => { $('b', tx).hidden = tx.getAttribute('aria-expanded') !== 'true' && t.scrollHeight <= t.clientHeight + 2; };
      tx.onclick = () => { const o = tx.getAttribute('aria-expanded') !== 'true'; tx.setAttribute('aria-expanded', o); $('b', tx).textContent = o ? 'פחות' : 'להצגת כל המשנה'; fit(); };
      app.sefariaPerek(it.masechet, it.perek).then(a => { const s = a && it.nums.map(n => a[n - 1]).filter(Boolean).join(' '); if (s) { t.textContent = s; fit(); } else tx.remove(); });
    }
    syncStage();
    if (toCm) { toCm = false; setTimeout(() => $('.ls-cm', p)?.scrollIntoView({ block: 'start' }), 60); }
  }
  function openComments(id) {
    if (!id) { app.toast('בחרו שיעור כדי לקרוא ולכתוב תגובות'); return; }
    if (!Object.hasOwn(app.byId, id)) { app.toast('השיעור לא נמצא'); return; }
    if (here() === id && $('.ls')) { // כבר בדף: סוגרים את הנגן המלא אם הוא פתוח, ויורדים לתגובות
      if ($('#np').classList.contains('is-open')) $('#npClose').click();
      $('.ls-cm').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    toCm = true; app.navigate(href(id));
  }
  document.addEventListener('click', e => {
    const go = e.target.closest('[data-go]'); if (!go || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); e.stopImmediatePropagation(); enter(go.dataset.go);
  }, true);

  /* ---- פעולות על שיעור, ותפריט שלוש הנקודות ---- */
  function act(k, id) {
    const it = app.byId[id]; if (!it) return;
    if (k === 'now') start(id);
    if (k === 'next') app.playNext(id);
    if (k === 'queue') app.addToQueue(id);
    if (k === 'open') app.navigate(href(id));
    if (k === 'cm') openComments(id);
    if (k === 'pdf') window.open(it.pdf, '_blank', 'noopener');
    if (k === 'save') {
      if (saved(id)) { const f = app.lists().find(l => l.fav); f.ids = f.ids.filter(x => x !== id); app.saveLists(); app.toast('הוסר מהשמורים'); } else app.saveToFav(id);
      $$('.ls [data-a=save]').forEach(b => { b.setAttribute('aria-pressed', saved(id)); $('span', b).textContent = saved(id) ? 'שמור' : 'שמירה'; });
    }
    if (k === 'share') { const url = location.origin + '/' + href(id); (navigator.share ? navigator.share({ title: name(it), url }) : navigator.clipboard.writeText(url).then(() => app.toast('הקישור לשיעור הועתק'))).catch(() => {}); }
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
    const cur = app.getNowId(), onPage = here() === id && from?.closest('.ls'), sheet = isMob();
    const G = [cur && cur !== id ? [['next', 'next', 'לנגן אחרי השיעור הנוכחי'], ['queue', 'queue', 'להוסיף לסוף התור']] : cur === id ? [] : [['now', 'play', 'לנגן עכשיו']],
      onPage ? [] : [['open', 'back', 'לדף השיעור'], ['cm', 'chat', C()?.count(id) ? label(id) : 'לכתוב תגובה']],
      onPage ? [['dl', 'dl', 'להוריד']] : [['save', 'save', saved(id) ? 'להסיר מהשמורים' : 'לשמור לאחר כך'], ['share', 'share', 'לשתף'], ['dl', 'dl', 'להוריד'], ...(it.pdf ? [['pdf', 'file', 'לסיכום הכתוב']] : [])]].filter(g => g.length);
    if (onPage && cur === id) G.push([['pl', 'queue', 'לתור ההשמעה']]);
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
      const k = b.dataset.k; shutMenu(); if (k === 'pl') $('#barQueue').click(); else act(k, id);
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
     לכל היותר פעם ביום, לא באמצע האזנה או כתיבה, ו-30 יום שקט אחרי סגירה. לא מוצגת למי שנרשם או סימן שהוא ברשימה במכשיר הזה.
     אין בדיקה מול השרת אם כתובת רשומה: הוא בכוונה לא מגלה את זה. */
  let inv = null;
  const DAY = 864e5;
  function hideInvite() { if (!inv) return; const x = inv; inv = null; x.classList.remove('on'); setTimeout(() => x.remove(), 260); }
  function canInvite() {
    const m = S.get('mailAsk', {});
    return !m.joined && !(Date.now() - m.closed < 30 * DAY) && !(Date.now() - m.shown < DAY) && !inv && !mn && app.audio.paused
      && !app.isBuilding() && !$('#np').classList.contains('is-open') && !document.body.classList.contains('feedback-open') && !$('.ios-bg')
      && !/^#\/(contact|admin)/.test(location.hash) && !document.activeElement?.matches('input, textarea') && !$('.yt-new.is-on') && !document.hidden && !C()?.isTeam();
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
      app = a;
      ['play', 'pause', 'timeupdate', 'loadedmetadata', 'emptied'].forEach(n => app.audio.addEventListener(n, syncStage));
      // אחרי 40 שניות באתר, ואז בודקים שוב מדי דקה אם זה רגע שקט
      const tick = () => { if (canInvite()) invite(); else if (!S.get('mailAsk', {}).joined) setTimeout(tick, 60000); };
      setTimeout(tick, 40000);
    },
    page, enter, openComments, openMenu, act, href, ic, esc, el, name,
    onRoute() { shutMenu(); if (/^#\/contact/.test(location.hash)) hideInvite(); mount(); },
    joinedMail() { mark({ joined: true }); }, // ההזמנה נשארת פתוחה כדי להראות שההרשמה נקלטה
  };
})();
