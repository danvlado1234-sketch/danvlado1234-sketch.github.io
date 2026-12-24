/* שיעורי הרב — האתר. העיצוב: הסטודיו (design-studio/projects/shiurim/mocks/stream). הנתונים: live.js (list.json החי),
   הקול: R2, טקסט המשנה: ספריא. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
  const icon = (id, cls = 'i') => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
  // גרשיים וגרש עבריים בתוך ראשי תיבות ושנים (תשפ״ז, הרי״ף, ד׳ מינים) — רק בתצוגה. הנתונים (it.year, שמות קבצים) נשארים כמו שהם.
  // מירכאות רגילות סביב מילה לא נוגעים: ההמרה רק לפני האות האחרונה של מילה.
  const gersh = s => String(s ?? '').replace(/([א-ת])"(?=[א-ת](?![א-ת]))/g, '$1״').replace(/([א-ת])'(?![א-ת])/g, '$1׳');
  // "שיעור אחד" / "12 שיעורים" — המספר והמילה תמיד באותה שורה
  const nLessons = n => n === 1 ? 'שיעור אחד' : `${n}\u00A0שיעורים`;
  const nRecorded = n => n === 1 ? 'שיעור אחד הוקלט' : `${nLessons(n)} הוקלטו`;

  // ---------- כריכות (Unsplash — רק גיבוי אם gen.js לא נטען) ----------
  // gen:<id> = כריכה שנוצרה (סגנון ב) · אחרת — צילום Unsplash
  // כריכות: נטענת הגרסה הקטנה שמתאימה לרוחב (covers/img/sm, נוצרות ב-כלי-קלוד/site-images.py). GENH ב-gen.js = טביעת הקובץ,
  // שנכנסת לכתובת (?h=): כריכה שהוחלפה מופיעה מיד, והשאר נשארות במטמון. בלי רישום שם — הקובץ המלא.
  const GENH = window.GENH || {};
  const genImg = (n, w) => { const v = GENH[n], s = v && !n.startsWith('wide-') && [160, 480, 720].find(x => w * ((window.devicePixelRatio || 1) < 1.5 ? 0.7 : 1) <= x); // הרוחב המבוקש כפול מהמוצג; במסך רגיל די בפחות
    return s ? `covers/img/sm/${n}-${s}.webp?h=${v}` : `covers/img/series/${n}.jpg${v ? `?h=${v}` : ''}`; };
  const PHOTO = (n, w) => GENH[`img/${n}`] ? `img/${n}-${w}.webp?h=${GENH[`img/${n}`]}` : `img/${n}.jpg`;
  const NIGHT_IMG = n => `img/${n}.webp${GENH[`img/${n}`] ? `?h=${GENH[`img/${n}`]}` : ''}`;
  // גרסה קטנה שלא נטענה (קובץ חסר, דפדפן ישן בלי WebP) — חוזרים לקובץ המלא
  document.addEventListener('error', e => {
    const el = e.target; if (el?.tagName !== 'IMG') return;
    const src = el.getAttribute('src') || '', full = src.replace(/^covers\/img\/sm\/(.+)-\d+\.webp.*$/, 'covers/img/series/$1.jpg').replace(/^img\/(.+)-\d+\.webp.*$/, 'img/$1.jpg');
    if (full !== src) el.src = full;
  }, true);
  const IMG = (id, w = 800, h) => id.startsWith('gen:') ? genImg(id.slice(4), w) : `https://images.unsplash.com/photo-${id}?w=${w}${h ? `&h=${h}` : ''}&q=72&auto=format&fit=crop`;
  const ART = {
    // מסכתות
    'ברכות': '1609970774353-3e2ee33d8cb3', 'פאה': '1594842059196-5b6b8fa73187', 'דמאי': '1488459716781-31db52582fe9',
    'כלאים': '1637181156153-bedd1098f8c1', 'שביעית': '1698036867785-a8aeb0f59c48', 'זבחים': '1625119161833-57f8a7009f7b',
    'בכורות': '1554755209-85e44182e019', 'ערכין': '1606385838720-5ff10ab1d32b',
    // פרשות
    'בראשית': '1531874993088-51b60dda4452', 'נח': '1584820537082-8e19daff36bd', 'דברים': '1547235001-d703406d3f17',
    'ואתחנן': '1538426923164-6869f58ccae5', 'עקב': '1646684662890-a5076aef9010', 'ראה': '1563514227147-6d2ff665a6a0',
    'שופטים': '1522442676585-c751dab71864', 'כי תצא': '1470093014438-2ede8d7a4818', 'כי תבוא': '1609780447631-05b93e5a88ea',
    'נצבים וילך': '1470240731273-7821a6eeb6bd', 'האזינו': '1488866022504-f2584929ca5f', 'וזאת הברכה': '1588406320565-9fa6d9901d1d',
    // מועדים
    'חנוכה': '1701187260247-fef58f0ba2a7', 'יום כיפור': '1601922046210-41e129a3e64a', 'לג בעומר': '1569430251091-da3b108cff29',
    'סוכות': '1701190092059-7424fcf38a8e', 'פורים': '1536675572774-1b66ac2e26e9', 'פסח': '1547234935-80c7145ec969',
    'ראש השנה': '1574709755254-fcd942d09d5a', 'שבועות': '1618468355232-88a329df0182', 'שמחת תורה': '1595123550441-d377e017de6a',
    'תשעה באב': '1760183439136-d2949909c1ff',
  };
  const SEDER_ART = { 'זרעים': '1529511582893-2d7e684dd128', 'מועד': '1561212856-44e9bae482aa', 'נשים': '1592290435338-682c400cb6f8',
    'נזיקין': '1544475925-9199e8ed85ab', 'קדשים': '1539978411915-9f883018db6e', 'טהרות': '1501691223387-dd0500403074' };
  const SEDER_TINT = { 'זרעים': 'oklch(0.55 0.12 95)', 'מועד': 'oklch(0.45 0.12 260)', 'נשים': 'oklch(0.48 0.14 350)',
    'נזיקין': 'oklch(0.45 0.05 230)', 'קדשים': 'oklch(0.47 0.15 25)', 'טהרות': 'oklch(0.5 0.08 195)' };
  const FALLBACK = 'gen:daybg-sky';
  // שלט/כותרת רחבה: גרסה רחבה שנוצרה, אם יש; אחרת הכריכה
  const HERO = (a, w = 1800) => a.startsWith('gen:') && (window.GENW || []).includes(a.slice(4)) ? genImg('wide-' + a.slice(4), w) : IMG(a, w);
  // כמה פיקסלים אמיתיים צריך לרוחב הזה במסך הזה. מקטינים תמונה רק כשהיא נשארת חדה
  const need = css => css * (window.devicePixelRatio || 1);
  const MART = {}; // כריכות מסכתות (נפרד: "שבועות" ו"ראש השנה" הם גם מסכת וגם מועד)
  for (const [k, id] of Object.entries(window.GEN || {})) {
    if (k.startsWith('סדר:')) SEDER_ART[k.slice(4)] = 'gen:' + id; else if (k.startsWith('מסכת:')) MART[k.slice(5)] = 'gen:' + id; else ART[k] = 'gen:' + id;
  }
  // איות שונה בקובץ הכריכות (gen.js) מאשר ברשימות כאן
  for (const [a, b] of [['חקת', 'חוקת'], ['פנחס', 'פינחס']]) if (ART[a] && !ART[b]) ART[b] = ART[a];
  if (MART['ידיים'] && !MART['ידים']) MART['ידים'] = MART['ידיים'];
  const mArt = n => (has(MART, n) ? MART[n] : null) || (has(ART, n) ? ART[n] : null);
  const artOf = it => ((window.GENL && has(window.GENL, it.id)) ? 'gen:' + window.GENL[it.id] : null) || (it.kind === 'm' ? mArt(it.masechet) : (has(ART, it.title) ? ART[it.title] : null)) || (has(SEDER_ART, it.seder) ? SEDER_ART[it.seder] : null) || FALLBACK;

  // ---------- המשנה ----------
  const SEDARIM = [
    ['זרעים', ['ברכות','פאה','דמאי','כלאים','שביעית','תרומות','מעשרות','מעשר שני','חלה','ערלה','ביכורים']],
    ['מועד', ['שבת','עירובין','פסחים','שקלים','יומא','סוכה','ביצה','ראש השנה','תענית','מגילה','מועד קטן','חגיגה']],
    ['נשים', ['יבמות','כתובות','נדרים','נזיר','סוטה','גיטין','קידושין']],
    ['נזיקין', ['בבא קמא','בבא מציעא','בבא בתרא','סנהדרין','מכות','שבועות','עדיות','עבודה זרה','אבות','הוריות']],
    ['קדשים', ['זבחים','מנחות','חולין','בכורות','ערכין','תמורה','כריתות','מעילה','תמיד','מידות','קינים']],
    ['טהרות', ['כלים','אהלות','נגעים','פרה','טהרות','מקוואות','נדה','מכשירין','זבים','טבול יום','ידים','עוקצין']],
  ];
  const PEREK_COUNTS = { 'ברכות':9,'פאה':8,'דמאי':7,'כלאים':9,'שביעית':10,'תרומות':11,'מעשרות':5,'מעשר שני':5,'חלה':4,'ערלה':3,'ביכורים':4,
    'שבת':24,'עירובין':10,'פסחים':10,'שקלים':8,'יומא':8,'סוכה':5,'ביצה':5,'ראש השנה':4,'תענית':4,'מגילה':4,'מועד קטן':3,'חגיגה':3,
    'יבמות':16,'כתובות':13,'נדרים':11,'נזיר':9,'סוטה':9,'גיטין':9,'קידושין':4,'בבא קמא':10,'בבא מציעא':10,'בבא בתרא':10,'סנהדרין':11,
    'מכות':3,'שבועות':8,'עדיות':8,'עבודה זרה':5,'אבות':6,'הוריות':3,'זבחים':14,'מנחות':13,'חולין':12,'בכורות':9,'ערכין':9,'תמורה':7,
    'כריתות':6,'מעילה':6,'תמיד':7,'מידות':5,'קינים':3,'כלים':30,'אהלות':18,'נגעים':14,'פרה':12,'טהרות':10,'מקוואות':10,'נדה':10,
    'מכשירין':6,'זבים':5,'טבול יום':4,'ידים':4,'עוקצין':3 };
  // השם בספריא (Mishnah_<מסכת>; אבות — Pirkei_Avot)
  const SEFARIA = { 'ברכות':'Mishnah_Berakhot','פאה':'Mishnah_Peah','דמאי':'Mishnah_Demai','כלאים':'Mishnah_Kilayim','שביעית':'Mishnah_Sheviit','תרומות':'Mishnah_Terumot','מעשרות':'Mishnah_Maasrot','מעשר שני':'Mishnah_Maaser_Sheni','חלה':'Mishnah_Challah','ערלה':'Mishnah_Orlah','ביכורים':'Mishnah_Bikkurim','שבת':'Mishnah_Shabbat','עירובין':'Mishnah_Eruvin','פסחים':'Mishnah_Pesachim','שקלים':'Mishnah_Shekalim','יומא':'Mishnah_Yoma','סוכה':'Mishnah_Sukkah','ביצה':'Mishnah_Beitzah','ראש השנה':'Mishnah_Rosh_Hashanah','תענית':'Mishnah_Taanit','מגילה':'Mishnah_Megillah','מועד קטן':'Mishnah_Moed_Katan','חגיגה':'Mishnah_Chagigah','יבמות':'Mishnah_Yevamot','כתובות':'Mishnah_Ketubot','נדרים':'Mishnah_Nedarim','נזיר':'Mishnah_Nazir','סוטה':'Mishnah_Sotah','גיטין':'Mishnah_Gittin','קידושין':'Mishnah_Kiddushin','בבא קמא':'Mishnah_Bava_Kamma','בבא מציעא':'Mishnah_Bava_Metzia','בבא בתרא':'Mishnah_Bava_Batra','סנהדרין':'Mishnah_Sanhedrin','מכות':'Mishnah_Makkot','שבועות':'Mishnah_Shevuot','עדיות':'Mishnah_Eduyot','עבודה זרה':'Mishnah_Avodah_Zarah','אבות':'Pirkei_Avot','הוריות':'Mishnah_Horayot','זבחים':'Mishnah_Zevachim','מנחות':'Mishnah_Menachot','חולין':'Mishnah_Chullin','בכורות':'Mishnah_Bekhorot','ערכין':'Mishnah_Arakhin','תמורה':'Mishnah_Temurah','כריתות':'Mishnah_Keritot','מעילה':'Mishnah_Meilah','תמיד':'Mishnah_Tamid','מידות':'Mishnah_Middot','קינים':'Mishnah_Kinnim','כלים':'Mishnah_Kelim','אהלות':'Mishnah_Oholot','נגעים':'Mishnah_Negaim','פרה':'Mishnah_Parah','טהרות':'Mishnah_Tahorot','מקוואות':'Mishnah_Mikvaot','נדה':'Mishnah_Niddah','מכשירין':'Mishnah_Makhshirin','זבים':'Mishnah_Zavim','טבול יום':'Mishnah_Tevul_Yom','ידים':'Mishnah_Yadayim','עוקצין':'Mishnah_Oktzin' };
  const ABOUT = {
    'ברכות': 'מה אומרים בקריאת שמע ובתפילה, ואיזו ברכה מברכים בכל מצב?',
    'פאה': 'חלקם של העניים ביבול השדה והכרם, מפאה ולקט ועד שכחה ופרט.',
    'דמאי': 'פירות שקונים מעם הארץ, ואין ידוע אם הופרשו מהם תרומות ומעשרות.',
    'כלאים': 'דיני כלאיים בזרעים, בכרם, בבהמה ובבגד.',
    'שביעית': 'שנת השמיטה: עבודת הארץ, קדושת הפירות ושמיטת כספים.',
    'זבחים': 'סדר עבודת הקרבנות ומה שפוסל את השחיטה, הקבלה, ההולכה והזריקה.',
    'בכורות': 'קדושת הבכור באדם ובבהמה, דיני הפדיון והמומים.',
    'ערכין': 'כמה נותן להקדש מי שנודר "ערכי עליי"?',
  };
  const sederOf = {};
  for (const [s, ms] of SEDARIM) for (const m of ms) sederOf[m] = s;

  const HEB = ['', 'א','ב','ג','ד','ה','ו','ז','ח','ט','י','יא','יב','יג','יד','טו','טז','יז','יח','יט','כ','כא','כב','כג','כד','כה','כו','כז','כח','כט','ל'];
  const heb = n => HEB[n] || String(n);

  // ---------- מועדים — לפי הקרוב (תשפ"ז) ----------
  const MOED_NAME = { 'לג בעומר': 'ל״ג בעומר', 'טו בשבט': 'ט״ו בשבט' };
  // כל מועד — לפי הקרוב (מועד שהתחיל לפני עד שבוע עדיין בראש). תאריכי ההתחלה: Hebcal, ארץ ישראל, עד 2032 (scratchpad: moadim.json)
  const MOED_DATES = '2025-12-30|עשרה בטבת;2026-02-02|טו בשבט;2026-03-02|תענית אסתר;2026-03-03|פורים;2026-04-02|פסח;2026-05-05|לג בעומר;2026-05-22|שבועות;2026-07-02|שבעה עשר בתמוז;2026-07-23|תשעה באב;2026-09-12|ראש השנה;2026-09-21|יום כיפור;2026-09-26|סוכות;2026-10-03|שמחת תורה;2026-12-04|חנוכה;2026-12-20|עשרה בטבת;2027-01-23|טו בשבט;2027-03-22|תענית אסתר;2027-03-23|פורים;2027-04-22|פסח;2027-05-25|לג בעומר;2027-06-11|שבועות;2027-07-22|שבעה עשר בתמוז;2027-08-12|תשעה באב;2027-10-02|ראש השנה;2027-10-11|יום כיפור;2027-10-16|סוכות;2027-10-23|שמחת תורה;2027-12-24|חנוכה;2028-01-09|עשרה בטבת;2028-02-12|טו בשבט;2028-03-09|תענית אסתר;2028-03-12|פורים;2028-04-11|פסח;2028-05-14|לג בעומר;2028-05-31|שבועות;2028-07-11|שבעה עשר בתמוז;2028-08-01|תשעה באב;2028-09-21|ראש השנה;2028-09-30|יום כיפור;2028-10-05|סוכות;2028-10-12|שמחת תורה;2028-12-12|חנוכה;2028-12-28|עשרה בטבת;2029-01-31|טו בשבט;2029-02-28|תענית אסתר;2029-03-01|פורים;2029-03-31|פסח;2029-05-03|לג בעומר;2029-05-20|שבועות;2029-07-01|שבעה עשר בתמוז;2029-07-22|תשעה באב;2029-09-10|ראש השנה;2029-09-19|יום כיפור;2029-09-24|סוכות;2029-10-01|שמחת תורה;2029-12-01|חנוכה;2029-12-16|עשרה בטבת;2030-01-19|טו בשבט;2030-03-18|תענית אסתר;2030-03-19|פורים;2030-04-18|פסח;2030-05-21|לג בעומר;2030-06-07|שבועות;2030-07-18|שבעה עשר בתמוז;2030-08-08|תשעה באב;2030-09-28|ראש השנה;2030-10-07|יום כיפור;2030-10-12|סוכות;2030-10-19|שמחת תורה;2030-12-20|חנוכה;2031-01-05|עשרה בטבת;2031-02-08|טו בשבט;2031-03-06|תענית אסתר;2031-03-09|פורים;2031-04-08|פסח;2031-05-11|לג בעומר;2031-05-28|שבועות;2031-07-08|שבעה עשר בתמוז;2031-07-29|תשעה באב;2031-09-18|ראש השנה;2031-09-27|יום כיפור;2031-10-02|סוכות;2031-10-09|שמחת תורה;2031-12-09|חנוכה;2031-12-25|עשרה בטבת;2032-01-28|טו בשבט;2032-02-25|תענית אסתר;2032-02-26|פורים;2032-03-27|פסח;2032-04-29|לג בעומר;2032-05-16|שבועות;2032-06-27|שבעה עשר בתמוז;2032-07-18|תשעה באב;2032-09-06|ראש השנה;2032-09-15|יום כיפור;2032-09-20|סוכות;2032-09-27|שמחת תורה;2032-11-27|חנוכה;2032-12-12|עשרה בטבת'.split(';').map(x => x.split('|'));
  const MOED_NEXT = (() => { const n = new Date(), t = new Date(n - 7 * 864e5 - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), first = {};
    for (const [d, m] of MOED_DATES) if (d >= t && !first[m]) first[m] = d;
    return Object.keys(first).sort((x, y) => first[x].localeCompare(first[y])); })();
  const MOED_MONTH = { 'חנוכה':'כסלו','פורים':'אדר','פסח':'ניסן','לג בעומר':'אייר','שבועות':'סיון','תשעה באב':'אב','ראש השנה':'תשרי','יום כיפור':'תשרי','סוכות':'תשרי','שמחת תורה':'תשרי', 'עשרה בטבת':'טבת', 'טו בשבט':'שבט', 'תענית אסתר':'אדר', 'שבעה עשר בתמוז':'תמוז' };
  const BOOK_ORDER = ['בראשית','שמות','ויקרא','במדבר','דברים'];

  // ---------- מודל ----------
  const MBASE = 'https://pub-ebfc0fe34f6e49f5a45ba2d358d2ae0d.r2.dev';
  const PBASE = 'https://pub-c502103793ec448b9964b8779d053cd4.r2.dev';
  const enc = p => p.split('/').map(encodeURIComponent).join('/');
  const SNAP = window.SNAP;
  const items = [];
  for (const x of SNAP.mishna) items.push({ kind: 'm', id: x.f, masechet: x.m, seder: sederOf[x.m], perek: x.p, nums: x.n, date: x.d, url: `${MBASE}/${enc(x.f)}` });
  for (const x of SNAP.parasha) items.push({ kind: 'p', id: x.f, title: x.t, moed: x.moed, book: x.book, year: x.y, tag: x.tag, iyun: x.iyun, date: x.d, pdf: x.pdf ? `${PBASE}/${enc(x.pdf)}${x.pv ? '?v=' + encodeURIComponent(x.pv) : ''}` : null, url: `${PBASE}/${enc(x.f)}` });
  // עיון עצמאי (דניאל, 23.12): שיעור שלא שייך לפרשה או למועד, גם אם שם הקובץ מתחיל בהם. בלי אריח ודף משלו: כרטיס של שיעור אחד במדור העיון,
  // וכתוב עליו "שיעור עיון". המפתח — נתיב הקובץ, שלא משתנה לעולם; הערך — הנושא שמוצג
  const IYUN_SOLO = { 'בראשית/פרשת_ויחי_תשפז_עיון_באמירת_ברוך_שם_כבוד_מלכותו.m4a': 'בדין אמירת ברוך שם' };
  for (const it of items) if (it.iyun && has(IYUN_SOLO, it.id)) Object.assign(it, { solo: true, words: `${it.iyun} ${it.title}`, iyun: IYUN_SOLO[it.id] });
  const byId = Object.fromEntries(items.map(i => [i.id, i]));
  const mItems = items.filter(i => i.kind === 'm').sort((a, b) => a.masechet.localeCompare(b.masechet, 'he') || a.perek - b.perek || a.nums[0] - b.nums[0] || (a.nums[a.nums.length - 1] - b.nums[b.nums.length - 1]) || a.id.localeCompare(b.id));
  const masechet = {};
  for (const it of mItems) {
    const s = masechet[it.masechet] ||= { name: it.masechet, seder: it.seder, items: [], perakim: {} };
    s.items.push(it);
    (s.perakim[it.perek] ||= []).push(it);
  }
  for (const s of Object.values(masechet)) s.last = s.items.reduce((m, i) => (i.date || '') > m ? i.date : m, '');
  const pItems = items.filter(i => i.kind === 'p');
  const groups = {};
  // שיעורי עיון לא נכנסים לדף המועד/הפרשה — יש להם מדור משלו, #/iyun (דניאל, 30.10)
  for (const it of pItems) if (!it.iyun) (groups[it.title] ||= { title: it.title, moed: it.moed, book: it.book, items: [] }).items.push(it);
  // ...ולעיון — קבוצות משלו לפי המועד, לדפי העיון (#/iyun/<מועד>)
  const iyGroups = {};
  for (const it of pItems) if (it.iyun && !it.solo) (iyGroups[it.title] ||= { title: it.title, moed: it.moed, book: it.book, items: [] }).items.push(it);
  for (const g of Object.values(groups)) g.items.sort((a, b) => b.year.localeCompare(a.year) || a.tag.localeCompare(b.tag));
  const iySort = (a, b) => b.year.localeCompare(a.year) || (b.date || '').localeCompare(a.date || '') || a.iyun.localeCompare(b.iyun);
  for (const g of Object.values(iyGroups)) g.items.sort(iySort);

  const seriesName = it => it.kind === 'm' ? it.masechet : it.solo ? 'שיעור עיון' : it.moed ? (MOED_NAME[it.title] || it.title) : `פרשת ${it.title}`;
  const epName = it => {
    if (it.kind === 'm') return `פרק ${heb(it.perek)} · משנה ${it.nums.map(heb).join(' עד ')}`;
    if (it.iyun) return gersh(it.iyun);
    return gersh([it.year, it.tag].filter(Boolean).join(' · '));
  };
  const fullName = it => it.kind === 'm' ? `${it.masechet} ${heb(it.perek)}, ${it.nums.map(heb).join(' עד ')}` : (it.iyun ? `${seriesName(it)}${it.solo ? '' : ':'} ${epName(it)}` : `${seriesName(it)} ${epName(it)}`);
  const playLbl = it => `האזנה: ${fullName(it)}`; // השם שנקרא בכפתורי הפעלה; בזמן ניגון — "השהיה: ..." (syncPlayBtns)
  const seriesHref = it => it.kind === 'm' ? `#/m/${encodeURIComponent(it.masechet)}/${it.perek}` : it.iyun ? (!it.solo && hasIyun(it.title) ? `#/iyun/${encodeURIComponent(it.title)}` : '#/iyun') : `#/p/${encodeURIComponent(it.title)}`;

  // ---------- תאריכים ----------
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const FMT_HEB_DATE = (() => { try { return new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long' }); } catch { return null; } })();
  const FMT_HEB_YEAR = (() => { try { return new Intl.DateTimeFormat('he-u-ca-hebrew', { year: 'numeric' }); } catch { return null; } })();
  const daysCache = new Map();
  const days = d => { if (!d) return 9999; let v = daysCache.get(d); if (v === undefined) { v = Math.round((today - new Date(d + 'T00:00:00')) / 864e5); daysCache.set(d, v); } return v; };
  const MONTHS = ['בינואר','בפברואר','במרץ','באפריל','במאי','ביוני','ביולי','באוגוסט','בספטמבר','באוקטובר','בנובמבר','בדצמבר'];
  // מעל שבוע — תאריך עברי ("עלה בי״ט בכסלו"); לפני כמעט שנה ויותר — גם השנה, כדי שלא ייראה כמו השנה הזו
  const relCache = new Map();
  const rel = d => { if (!d) return ''; let hit = relCache.get(d); if (hit !== undefined) return hit;
    const n = days(d);
    if (n <= 0) hit = 'עלה היום'; else if (n === 1) hit = 'עלה אתמול'; else if (n === 2) hit = 'עלה לפני יומיים'; else if (n < 7) hit = `עלה לפני ${n}\u00A0ימים`;
    else { const x = new Date(d + 'T12:00:00'), h = hebDate(x), y = hebYearOf(x);
      hit = h ? `עלה ב${h}${y && n > 330 ? '\u00A0' + gersh(y) : ''}` : `עלה בתאריך ${x.getDate()} ${MONTHS[x.getMonth()]}`; }
    relCache.set(d, hit); return hit; };
  const maxDate = items.reduce((m, i) => (i.date || '') > m ? i.date : m, '');
  const isNew = it => it.date && days(it.date) <= 7;

  // ---------- זיכרון מקומי ----------
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('stream.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('stream.' + k, JSON.stringify(v)); } catch {} } };
  const params = new URLSearchParams(location.search);
  let building = null; // {name, ids} — רשימה בבנייה
  // המשך האזנה מהאתרים הקודמים (אותו דומיין): mishna:progress / parasha:progress → prog, פעם אחת
  if (!store.get('migrated')) {
    const old = {};
    for (const k of ['mishna:progress', 'parasha:progress']) { try { Object.assign(old, JSON.parse(localStorage.getItem(k)) || {}); } catch {} }
    const p0 = store.get('prog', {});
    for (const [id, v] of Object.entries(old)) if (v && v.d && !p0[id]) p0[id] = [v.done ? v.d : (v.t || 0), v.d, v.at || 0];
    store.set('prog', p0); store.set('migrated', true);
  }
  let prog = store.get('prog', {});
  const fracOf = id => { const p = prog[id]; return p && p[1] ? p[0] / p[1] : 0; };
  const inProgress = () => Object.keys(prog).filter(id => byId[id] && fracOf(id) > 0.02 && fracOf(id) < 0.95).sort((a, b) => (prog[b][2] || 0) - (prog[a][2] || 0)).map(id => byId[id]);

  // ---------- כרטיסים ----------
  const wideCard = (it, { showProg } = {}) => `
    <a class="wide" href="${seriesHref(it)}" data-play="${esc(it.id)}" aria-label="${esc(fullName(it))}">
      <div class="pic"><img loading="lazy" decoding="async" fetchpriority="low" src="${IMG(artOf(it), 640, 360)}" alt="">
        ${isNew(it) && !showProg ? '<span class="badge">חדש</span>' : ''}
        <span class="pic-title">${esc(seriesName(it))}<small>${esc(epName(it))}</small></span>
        <span class="over"><span>${icon('play')}</span></span>
        ${showProg ? `<span class="prog"><i style="width:${Math.round(fracOf(it.id) * 100)}%"></i></span>` : ''}
      </div>
      <div class="cap"><span>${showProg ? `נשארו ${remain(it.id)}` : rel(it.date)}</span></div>
    </a>`;
  const remain = id => { const p = prog[id]; const s = Math.max(0, (p[1] - p[0]) | 0); return s >= 60 ? `${Math.round(s / 60)} דק׳` : `${s} שנ׳`; };
  // "משנה חדשה" רק במסכת שלומדים עכשיו: זו שהמשנה האחרונה שעלתה שייכת לה, אם עלתה בשבוע האחרון. מסכת שהסתיימה חוזרת לשם הסדר (23.12)
  const newestOf = list => [...list].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.perek - a.perek || b.nums[0] - a.nums[0])[0];
  let nowMasechet = (it => it && days(it.date) <= 7 ? it.masechet : '')(newestOf(mItems));
  const posterCard = name => {
    const s = masechet[name];
    const art = mArt(name) || SEDER_ART[sederOf[name]];
    const sub = s ? nLessons(s.items.length) : 'טרם הוקלט';
    return `<a class="poster${s ? '' : ' is-empty'}" href="#/m/${encodeURIComponent(name)}" aria-label="מסכת ${esc(name)}">
      <div class="pic"><img loading="lazy" decoding="async" fetchpriority="low" src="${IMG(art, 420, 630)}" alt="">
        ${s && name === nowMasechet ? '<span class="badge">משנה חדשה</span>' : `<span class="seder">${esc(sederOf[name])}</span>`}
        <span class="pic-title">${esc(name)}<small>${sub}</small></span></div></a>`;
  };
  // iy === true — אריח המועד בעיון: רק שיעורי העיון שלו, ומוביל לדף העיון של המועד
  const squareCard = (g, iy) => {
    iy = iy === true;
    const its = iy ? iyItems(g.title) : g.items, it = its[0];
    const name = g.moed ? (MOED_NAME[g.title] || g.title) : `פרשת ${g.title}`;
    const n = nLessons(its.length);
    const sub = g.moed ? `${MOED_MONTH[g.title] || ''} · ${n}` : iy ? `חומש ${g.book} · ${n}` : `${gersh(it.year)}${its.length > 1 ? ` · ${n}` : ''}`;
    return `<div class="sq-wrap"><a class="sq" href="#/${iy ? 'iyun' : 'p'}/${encodeURIComponent(g.title)}" aria-label="${esc(name)}">
      <div class="pic"><img loading="lazy" decoding="async" fetchpriority="low" src="${IMG((iy ? iyArt(g.title) : ART[g.title]) || FALLBACK, 400, 400)}" alt="">
        ${!g.moed && g.title === weekParasha.name ? '<span class="badge">השבוע</span>' : its.some(isNew) ? '<span class="badge">חדש</span>' : ''}
        <span class="pic-title">${esc(g.moed ? name : g.title)}</span>
        <button class="fabmini" data-play="${esc(it.id)}" aria-label="${esc(playLbl(it))}">${icon('play')}</button></div>
      <div class="cap"><b>${esc(name)}</b><span>${esc(sub)}</span></div></a></div>`;
  };
  // עיון — מועדים שיש בהם עיון, מסודרים לפי הקרבה לתאריך היום (עבר ועתיד; מועד פעיל או קרוב קדימה בעדיפות על פני עבר רחוק)
  // לכל שיעור עיון תמונה משלו (gen.js: window.GENL, לפי נתיב הקובץ). שיעור בלי תמונה — לא מוצג בעיון, ומועד בלי
  // שיעור כזה — לא מוצג בכלל (דניאל, 1.11). אריח המועד ודף המועד בעיון — כריכה נפרדת: הכריכה הרגילה של המועד
  const iyItems = t => iyGroups[t] ? iyGroups[t].items.filter(i => (window.GENL || {})[i.id]) : [];
  const iyArt = t => ART[t];
  const hasIyun = t => iyItems(t).length > 0;
  const iyunSq = g => squareCard(g, true);
  const MOED_LEN = { 'ראש השנה': 2, 'סוכות': 7, 'חנוכה': 8, 'פסח': 7 };
  const distCache = new Map();
  const moedDist = m => {
    let best = 99999; const len = MOED_LEN[m] || 1;
    for (const [d, name] of MOED_DATES) {
      if (name !== m) continue;
      const df = -days(d), end = df + len - 1;
      const v = df <= 0 && end >= 0 ? 0 : df > 0 ? df : -end + 7;
      if (v < best) best = v;
    }
    return best;
  };
  // עיון כללי (דניאל, 21.12): גם פרשה שיש בה שיעור עיון מקבלת אריח משלה, לצד המועדים. מרחק הפרשה — עד השבת שבה קוראים אותה
  const parashaDist = p => {
    let best = 99999;
    for (const [d, name] of SHABBATOT) {
      if (name !== p) continue;
      const df = -days(d);
      const v = df >= 0 && df < 7 ? 0 : df > 0 ? df : -df + 7;
      if (v < best) best = v;
    }
    return best;
  };
  const iyunDist = t => { let v = distCache.get(t); if (v === undefined) { v = ALL_MOADIM.includes(t) ? moedDist(t) : parashaDist(t); distCache.set(t, v); } return v; };
  let _iyunMoadim = null, _soloItems = null, _iyunAll = null, _seriesList = null;
  const clearDerivedCaches = () => { _iyunMoadim = _soloItems = _iyunAll = _seriesList = null; };
  const iyunMoadim = () => _iyunMoadim ||= [...ALL_MOADIM, ...PARASHA_ORDER].filter(hasIyun).sort((a, b) => {
    const d = iyunDist(a) - iyunDist(b);
    if (d) return d;
    const ia = MOED_NEXT.indexOf(a), ib = MOED_NEXT.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || ALL_MOADIM.indexOf(a) - ALL_MOADIM.indexOf(b) || PARASHA_ORDER.indexOf(a) - PARASHA_ORDER.indexOf(b);
  });
  const soloItems = () => _soloItems ||= pItems.filter(i => i.solo && (window.GENL || {})[i.id]).sort(iySort);
  const iyunAll = () => _iyunAll ||= [...soloItems(), ...iyunMoadim().flatMap(iyItems)]; // כל שיעורי העיון שמוצגים, לפי הסדר במדור
  const soloOf = t => !hasIyun(t) && soloItems().some(i => i.title === t); // קישור ישן לדף הפרשה בעיון (כמו במייל מ-22.12) — פותח את מדור העיון
  const soloSq = it => `<div class="sq-wrap"><a class="sq" href="#/iyun" data-play="${esc(it.id)}" aria-label="${esc(playLbl(it))}">
      <div class="pic"><img loading="lazy" decoding="async" src="${IMG(artOf(it), 400, 400)}" alt="">
        ${isNew(it) ? '<span class="badge">חדש</span>' : ''}
        <span class="pic-title">${esc(gersh(it.iyun))}</span>
        <span class="fabmini" aria-hidden="true">${icon('play')}</span></div>
      <div class="cap"><b>${esc(seriesName(it))}</b><span>${esc(gersh(it.year))}${it.pdf ? ' · עם סיכום כתוב' : ''}</span></div></a></div>`;
  const iyunGrid = () => `<div class="grid sq-grid">${soloItems().map(soloSq).join('')}${iyunMoadim().map(t => iyunSq(iyGroups[t])).join('')}</div>`;
  // דף הבית: כרטיס גדול לכל שיעור עיון, בתמונה שלו — גודל אחר משורות האריחים, כמו בנטפליקס (דניאל, 1.11). לחיצה — מנגנת
  const iyunCard = it => `<a class="iyun" href="${seriesHref(it)}" data-play="${esc(it.id)}" aria-label="${esc(playLbl(it))}">
      <img loading="lazy" decoding="async" fetchpriority="low" src="${IMG(artOf(it), need(360) <= 480 ? 480 : 700, 700)}" alt="">
      <q>${esc(gersh(it.iyun))}</q>
      <span class="meta"><span>${esc([seriesName(it), gersh(it.year)].join(' · '))}${it.pdf ? '<br>עם סיכום כתוב' : ''}</span><span class="playbtn" aria-hidden="true">${icon('play')}</span></span></a>`;
  // הדפדפן מקדים גם כריכות שבקצה הרחוק של שורה אופקית. מקרבים לפי שני צירי הגלילה.
  const covers = typeof IntersectionObserver !== 'undefined' && 'scrollMargin' in IntersectionObserver.prototype
    ? new IntersectionObserver((entries, obs) => {
        for (const { target: img, isIntersecting } of entries) {
          if (!isIntersecting || !img.isConnected) continue;
          img.src = img.dataset.cover;
          obs.unobserve(img);
        }
      }, { rootMargin: '1200px 0px', scrollMargin: '1200px 320px' }) : null;
  // בכניסה לאתר התמונות של ראש הדף יורדות ראשונות. כל השאר (כריכות למטה, תגובות, מטמון) מתחיל אחריהן, או אחרי 2.5 שניות
  let headDone; const settled = new Promise(r => { headDone = r; });
  function watchHead() {
    const head = $$('.sys-photo, .dp img, .dm img', view).map(i => i.complete ? 0 : new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }));
    Promise.race([Promise.all(head), new Promise(r => setTimeout(r, 2500))]).then(headDone);
  }
  const row = (title, cards, more) => cards.length ? `
    <section class="row"><div class="row-head"><h2>${title}</h2>${more ? `<a href="${more[1]}">${more[0]}</a>` : ''}</div>
      <button class="row-nav prev" data-dir="1" aria-label="הקודמים">${icon('prev')}</button>
      <div class="track">${covers ? cards.join('').replace(/(<img loading="lazy"[^>]*?) src=/g, '$1 data-cover=') : cards.join('')}</div>
      <button class="row-nav next" data-dir="-1" aria-label="הבאים">${icon('next')}</button></section>` : '';
  const tile = (href, title, sub, tint, art) => `<a class="tile" href="${href}" style="--c:${tint}">${esc(title)}<small>${esc(sub)}</small><img loading="lazy" decoding="async" fetchpriority="low" src="${IMG(art, 240, 240)}" alt=""></a>`;
  const tiles = () => `<div class="tiles">${SEDARIM.map(([s, ms]) => {
    const n = ms.reduce((a, m) => a + (masechet[m]?.items.length || 0), 0);
    return tile(`#/seder/${encodeURIComponent(s)}`, `סדר ${s}`, n ? nLessons(n) : 'טרם הוקלט', SEDER_TINT[s], SEDER_ART[s]);
  }).join('')}</div>`;
  // חומשים, מועדים, עיון — לגלישה
  const CHUMASH = {
    'בראשית': ['בראשית','נח','לך לך','וירא','חיי שרה','תולדות','ויצא','וישלח','וישב','מקץ','ויגש','ויחי'],
    'שמות': ['שמות','וארא','בא','בשלח','יתרו','משפטים','תרומה','תצוה','כי תשא','ויקהל פקודי'],
    'ויקרא': ['ויקרא','צו','שמיני','תזריע מצורע','אחרי מות קדושים','אמור','בהר בחוקותי'],
    'במדבר': ['במדבר','נשא','בהעלותך','שלח','קרח','חוקת','בלק','פינחס','מטות מסעי'],
    'דברים': ['דברים','ואתחנן','עקב','ראה','שופטים','כי תצא','כי תבוא','נצבים וילך','האזינו','וזאת הברכה'],
  };
  const PARASHA_ORDER = Object.values(CHUMASH).flat();
  const BOOK_TINT = { 'בראשית': 'oklch(0.44 0.1 240)', 'שמות': 'oklch(0.5 0.12 50)', 'ויקרא': 'oklch(0.42 0.11 300)', 'במדבר': 'oklch(0.5 0.08 100)', 'דברים': 'oklch(0.45 0.12 25)' };
  // זהה ל-$MOADIM ב-upload.ps1 (שיעורי פרשה). מועד שלא כאן — לא יופיע ברשימת המועדים.
  const ALL_MOADIM = ['ראש השנה','יום כיפור','סוכות','שמחת תורה','חנוכה','עשרה בטבת','טו בשבט','תענית אסתר','פורים','פסח','לג בעומר','שבועות','שבעה עשר בתמוז','תשעה באב'];
  const bookTiles = () => `<div class="tiles">${Object.entries(CHUMASH).map(([b, ps]) => {
    const n = pItems.filter(i => !i.moed && !i.iyun && i.book === b).length;
    return tile(`#/book/${encodeURIComponent(b)}`, `חומש ${b}`, n ? nLessons(n) : 'טרם הוקלט', BOOK_TINT[b], ART[ps.find(p => ART[p] && ART[p].startsWith('gen:')) || ps[0]] || FALLBACK);
  }).join('')}${tile('#/moadim', 'מועדים', nLessons(pItems.filter(i => i.moed && !i.iyun).length), 'oklch(0.48 0.1 75)', ART['חנוכה'] || FALLBACK)}${tile('#/iyun', 'עיון · סוגיות', nLessons(iyunAll().length), 'oklch(0.42 0.07 170)', ART['סוכות'] || FALLBACK)}</div>`;
  const ghostSq = (name, title) => {
    const isWeek = name === weekParasha.name;
    return `<div class="sq-wrap"><a class="sq ${isWeek ? 'is-soon' : 'is-empty'}" href="#/p/${encodeURIComponent(name)}" aria-label="${esc(title)}. ${isWeek ? 'יעלה בקרוב' : 'טרם הוקלט'}"><div class="pic"><img loading="lazy" decoding="async" src="${IMG(ART[name] || FALLBACK, 400, 400)}" alt="">${isWeek ? `<span class="badge">השבוע</span><span class="sc-soon">יעלה בקרוב</span>` : ''}<span class="pic-title">${esc(MOED_NAME[name] || name)}</span></div><div class="cap"><b>${esc(title)}</b><span>${isWeek ? 'יעלה בקרוב' : 'טרם הוקלט'}</span></div></a></div>`;
  };

  // ---------- תצוגות ----------
  const view = $('#view');
  let filter = 'all';

  function billboard(it, tag, desc) {
    const hasText = it.kind === 'm' || it.pdf;
    return `<section class="billboard">
      <img src="${HERO(artOf(it))}" alt="" fetchpriority="high">
      <div class="bb-in">
        <span class="bb-tag"><span class="dot"></span>${tag}</span>
        <h1 class="bb-title">${esc(seriesName(it))}</h1>
        <div class="bb-meta"><span class="new">${rel(it.date)}</span><span>${esc(epName(it))}</span>${hasText ? `<span>${it.kind === 'm' ? 'עם טקסט המשנה' : 'עם סיכום כתוב'}</span>` : ''}</div>
        <p class="bb-desc">${esc(desc)}</p>
        <div class="bb-actions">
          <button class="btn btn-play" data-play="${esc(it.id)}">${icon('play')}האזנה</button>
          <a class="btn btn-ghost" href="${seriesHref(it)}">${icon('info')}לכל השיעורים</a>
        </div>
      </div></section>`;
  }

  // רקע דף הבית: בינתיים הצילום של הרב בשיעור (דניאל, 14.10). null = קיר הכריכות
  // ביום — הגרסה החתוכה (הרקע שלה נמס לתוך השמיים); בלילה (24.12) — הרב והתלמידים גזורים, מול שמי הלילה. applyTheme מחליף כשעוברים מצב.
  const HERO_PHOTO = () => document.documentElement.dataset.theme === 'day' ? PHOTO('rabbi-crop', 900) : NIGHT_IMG('rabbi-night');
  // דף הבית: כותרת, שם הרב, שורת המספר, ו"עכשיו באתר" (כיוון ד, דניאל 23.12): הפרשה תמונה גדולה, והמשנה דף לימוד קטן עם מילות הפתיחה שלה.
  // ההחלטות: design-studio/projects/shiurim/DIRECTION.md. בטלפון שני הכרטיסים במסך הראשון.
  // תגית כרטיס המשנה בראש דף הבית: "מסכת חדשה" רק במשנה הראשונה של מסכת שזה עתה התחילה; משם ואילך "המשנה היומית".
  const mishnaHeroBadge = (it, seriesItems = []) =>
    it && it.perek === 1 && it.nums?.[0] === 1 && seriesItems.length > 0 && seriesItems.every(x => x.perek === 1 && x.nums?.[0] === 1)
      ? 'מסכת חדשה' : 'המשנה היומית';
  // מילות הפתיחה של המשנה לכרטיס: חותכים בסימן פיסוק, עד כשתי שורות
  const letters = s => s.replace(/[\u0591-\u05C7]/g, '').length;
  const opening = t => {
    const s = t.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim(); let o = '';
    for (const part of s.match(/[^,.:;?—]+[,.:;?—]*\s*/g) || []) { if (letters(o + part) > 48) break; o += part; }
    if (letters(o) < 12) { o = ''; for (const w of s.split(' ')) { if (letters(o + w) > 44) break; o += w + ' '; } }
    o = o.trim();
    return o.length < s.length && !o.endsWith('?') ? o.replace(/[\s,:;—.]+$/, '') + '…' : o;
  };
  function systemHero(latestP, latestM) {
    const g = groups[weekParasha.name], pit = g ? g.items[0] : latestP;
    // השיעור על הפרשה עולה כל שבוע לקראת סוף השבוע; עד אז הכרטיס נשאר עם תמונת הפרשה, בלי כפתור.
    // פרשה שעוד לא הוקלטה — לא מנגנים במקומה את הקודמת (דניאל, 19.10)
    const pHref = `#/p/${encodeURIComponent(weekParasha.name)}`, pName = `פרשת ${esc(weekParasha.label)}`;
    const pArt = ART[weekParasha.name] || (pit ? artOf(pit) : FALLBACK);
    const playBtn = (id, cls) => id ? `<button class="${cls}" data-play="${esc(id)}" aria-label="${esc(playLbl(byId[id]))}">${icon('play')}</button>` : '';
    // זמן יחסי בלשון נקבה (המשנה עלתה), בלי תאריך לועזי
    const ago = d => { if (!d) return ''; const n = days(d); if (n <= 0) return 'עלתה היום'; if (n === 1) return 'עלתה אתמול'; if (n === 2) return 'עלתה שלשום';
      if (n < 7) return `עלתה לפני ${n}\u00A0ימים`; if (n < 14) return 'עלתה לפני שבוע'; if (n < 21) return 'עלתה לפני שבועיים';
      if (n < 30) return `עלתה לפני ${Math.round(n / 7)} שבועות`; if (n < 45) return 'עלתה לפני חודש'; if (n < 75) return 'עלתה לפני חודשיים';
      if (n < 365) return `עלתה לפני ${Math.round(n / 30)} חודשים`; return 'עלתה לפני יותר משנה'; };
    let mCard = '';
    if (latestM) {
      // בלי מקפים: משנה אחת "ג", שתיים "ג, ד", יותר "ג עד ה"
      const ns = latestM.nums.map(heb), range = ns.length < 3 ? ns.join(', ') : `${ns[0]} עד ${ns[ns.length - 1]}`;
      const mBadge = mishnaHeroBadge(latestM, masechet[latestM.masechet]?.items);
      mCard = `<a class="dm" href="${seriesHref(latestM)}"><span class="dm-tx"><span class="dm-k">${mBadge}</span><q class="dm-q" data-q></q><span class="dm-c"><b>${esc(`${latestM.masechet} ${heb(latestM.perek)}, ${range}`)}</b><span><i> · </i>${ago(latestM.date)}</span></span></span><span class="dm-pic"><img decoding="async" src="${IMG(artOf(latestM), need(116) <= 160 ? 160 : 400, 400)}" alt=""></span>${playBtn(latestM.id, 'nw-play')}</a>`;
      // הטקסט מגיע מספריא אחרי שהדף כבר מוצג. אם לא הגיע, הכרטיס מציג את שם המשנה בגדול
      queueMicrotask(() => sefariaPerek(latestM.masechet, latestM.perek).then(x => {
        const q = $('[data-q]'), t = x?.[latestM.nums[0] - 1]; if (!q) return;
        if (t) { q.textContent = opening(t); q.classList.add('on'); } else q.closest('.dm').classList.add('no-q');
      }));
    }
    const wl = weekLessons(), multi = wl.length > 1;
    const weekYear = hebYearOf(weekParasha.date);
    const isOldWeek = !!(g && weekYear && g.items[0].year !== weekYear);
    const yrTag = isOldWeek ? `${esc(gersh(g.items[0].year))} · ` : '';
    const pSub = g ? `${yrTag}שבת ${esc(hebDate(weekParasha.date))}${multi ? ` · <b>${wl.length === 2 ? 'שני שיעורים' : nLessons(wl.length)}</b>` : ''}` : 'השיעור יעלה לקראת\u00A0שבת';
    // כמה שיעורים לפרשת השבוע: המספר כתוב ליד התאריך. הפליי מנגן את הראשון (דניאל, 23.12: פליי במקום חץ), והלחיצה על הכרטיס פותחת את דף השיעורים שעלו השבוע
    const pPlay = g ? playBtn(g.items[0].id, 'nw-play') : '';
    const pCard = `<a class="dp${g ? '' : ' dp-wait'}" href="${multi ? pHref + '/week' : pHref}"><img src="${IMG(pArt, need(Math.min(innerWidth - 32, 440)) <= 720 ? 720 : 1000, 700)}" alt="" fetchpriority="high" decoding="async"><span class="dp-tx"><span class="dp-k">פרשת השבוע</span><b class="dp-t">${pName}</b><span class="dp-c">${pSub}</span></span>${pPlay}</a>`;
    return `<section class="sys has-photo">
      <img class="sys-photo" src="${HERO_PHOTO()}" alt="" fetchpriority="high">
      <div class="sys-in">
        <h1 class="sys-title">שיעורי הרב <span>ולדומירסקי</span></h1>
        <p class="sys-by">הרה״ג רבי יצחק ולדומירסקי שליט״א</p>
        <p class="sys-sub"><b class="num">${items.length}</b>\u00A0שיעורים פתוחים להאזנה וללימוד</p>
        <div class="now"><h2 class="shelf-head">עכשיו באתר</h2><div class="nws">${pCard}${mCard}</div></div>
      </div></section>`;
  }
  const coverHTML = it => `<img src="${IMG(artOf(it), 120, 120)}" alt="">`;

  // לשוניות למעלה (דניאל, 15.10): לא שיעור אחרון בגדול — אלא המבנה של כל חלק
  const chumashTiles = () => `<div class="tiles">${Object.entries(CHUMASH).map(([b, ps]) => {
    const n = pItems.filter(i => !i.moed && !i.iyun && i.book === b).length;
    return tile(`#/book/${encodeURIComponent(b)}`, `חומש ${b}`, n ? nLessons(n) : 'טרם הוקלט', BOOK_TINT[b], ART[ps.find(p => ART[p] && ART[p].startsWith('gen:')) || ps[0]] || FALLBACK);
  }).join('')}</div>`;
  // פרשת השבוע לפי הלוח, ארץ ישראל: תאריך|מפתח באתר[|השם באותה שבת, כשפרשה מחוברת נקראת לבד]. נוצר מ-Hebcal (15.10.2026),
  // מכסה עד סוף 2031 — לפני כן להשלים שנים (scratchpad: mkshab.js). שבת שהיא חג — מדלגים לפרשה הבאה.
  const SHABBATOT = '2026-09-05|נצבים וילך;2026-09-19|האזינו;2026-10-10|בראשית;2026-10-17|נח;2026-10-24|לך לך;2026-10-31|וירא;2026-11-07|חיי שרה;2026-11-14|תולדות;2026-11-21|ויצא;2026-11-28|וישלח;2026-12-05|וישב;2026-12-12|מקץ;2026-12-19|ויגש;2026-12-26|ויחי;2027-01-02|שמות;2027-01-09|וארא;2027-01-16|בא;2027-01-23|בשלח;2027-01-30|יתרו;2027-02-06|משפטים;2027-02-13|תרומה;2027-02-20|תצוה;2027-02-27|כי תשא;2027-03-06|ויקהל פקודי|ויקהל;2027-03-13|ויקהל פקודי|פקודי;2027-03-20|ויקרא;2027-03-27|צו;2027-04-03|שמיני;2027-04-10|תזריע מצורע|תזריע;2027-04-17|תזריע מצורע|מצורע;2027-05-01|אחרי מות קדושים|אחרי מות;2027-05-08|אחרי מות קדושים|קדושים;2027-05-15|אמור;2027-05-22|בהר בחוקותי|בהר;2027-05-29|בהר בחוקותי|בחוקותי;2027-06-05|במדבר;2027-06-12|נשא;2027-06-19|בהעלותך;2027-06-26|שלח;2027-07-03|קרח;2027-07-10|חוקת;2027-07-17|בלק;2027-07-24|פינחס;2027-07-31|מטות מסעי;2027-08-07|דברים;2027-08-14|ואתחנן;2027-08-21|עקב;2027-08-28|ראה;2027-09-04|שופטים;2027-09-11|כי תצא;2027-09-18|כי תבוא;2027-09-25|נצבים וילך;2027-10-09|האזינו;2027-10-30|בראשית;2027-11-06|נח;2027-11-13|לך לך;2027-11-20|וירא;2027-11-27|חיי שרה;2027-12-04|תולדות;2027-12-11|ויצא;2027-12-18|וישלח;2027-12-25|וישב;2028-01-01|מקץ;2028-01-08|ויגש;2028-01-15|ויחי;2028-01-22|שמות;2028-01-29|וארא;2028-02-05|בא;2028-02-12|בשלח;2028-02-19|יתרו;2028-02-26|משפטים;2028-03-04|תרומה;2028-03-11|תצוה;2028-03-18|כי תשא;2028-03-25|ויקהל פקודי;2028-04-01|ויקרא;2028-04-08|צו;2028-04-22|שמיני;2028-04-29|תזריע מצורע;2028-05-06|אחרי מות קדושים;2028-05-13|אמור;2028-05-20|בהר בחוקותי;2028-05-27|במדבר;2028-06-03|נשא;2028-06-10|בהעלותך;2028-06-17|שלח;2028-06-24|קרח;2028-07-01|חוקת;2028-07-08|בלק;2028-07-15|פינחס;2028-07-22|מטות מסעי;2028-07-29|דברים;2028-08-05|ואתחנן;2028-08-12|עקב;2028-08-19|ראה;2028-08-26|שופטים;2028-09-02|כי תצא;2028-09-09|כי תבוא;2028-09-16|נצבים וילך;2028-09-23|האזינו;2028-10-14|בראשית;2028-10-21|נח;2028-10-28|לך לך;2028-11-04|וירא;2028-11-11|חיי שרה;2028-11-18|תולדות;2028-11-25|ויצא;2028-12-02|וישלח;2028-12-09|וישב;2028-12-16|מקץ;2028-12-23|ויגש;2028-12-30|ויחי;2029-01-06|שמות;2029-01-13|וארא;2029-01-20|בא;2029-01-27|בשלח;2029-02-03|יתרו;2029-02-10|משפטים;2029-02-17|תרומה;2029-02-24|תצוה;2029-03-03|כי תשא;2029-03-10|ויקהל פקודי;2029-03-17|ויקרא;2029-03-24|צו;2029-04-07|שמיני;2029-04-14|תזריע מצורע;2029-04-21|אחרי מות קדושים;2029-04-28|אמור;2029-05-05|בהר בחוקותי|בהר;2029-05-12|בהר בחוקותי|בחוקותי;2029-05-19|במדבר;2029-05-26|נשא;2029-06-02|בהעלותך;2029-06-09|שלח;2029-06-16|קרח;2029-06-23|חוקת;2029-06-30|בלק;2029-07-07|פינחס;2029-07-14|מטות מסעי;2029-07-21|דברים;2029-07-28|ואתחנן;2029-08-04|עקב;2029-08-11|ראה;2029-08-18|שופטים;2029-08-25|כי תצא;2029-09-01|כי תבוא;2029-09-08|נצבים וילך|נצבים;2029-09-15|נצבים וילך|וילך;2029-09-22|האזינו;2029-10-06|בראשית;2029-10-13|נח;2029-10-20|לך לך;2029-10-27|וירא;2029-11-03|חיי שרה;2029-11-10|תולדות;2029-11-17|ויצא;2029-11-24|וישלח;2029-12-01|וישב;2029-12-08|מקץ;2029-12-15|ויגש;2029-12-22|ויחי;2029-12-29|שמות;2030-01-05|וארא;2030-01-12|בא;2030-01-19|בשלח;2030-01-26|יתרו;2030-02-02|משפטים;2030-02-09|תרומה;2030-02-16|תצוה;2030-02-23|כי תשא;2030-03-02|ויקהל פקודי|ויקהל;2030-03-09|ויקהל פקודי|פקודי;2030-03-16|ויקרא;2030-03-23|צו;2030-03-30|שמיני;2030-04-06|תזריע מצורע|תזריע;2030-04-13|תזריע מצורע|מצורע;2030-04-27|אחרי מות קדושים|אחרי מות;2030-05-04|אחרי מות קדושים|קדושים;2030-05-11|אמור;2030-05-18|בהר בחוקותי|בהר;2030-05-25|בהר בחוקותי|בחוקותי;2030-06-01|במדבר;2030-06-08|נשא;2030-06-15|בהעלותך;2030-06-22|שלח;2030-06-29|קרח;2030-07-06|חוקת;2030-07-13|בלק;2030-07-20|פינחס;2030-07-27|מטות מסעי;2030-08-03|דברים;2030-08-10|ואתחנן;2030-08-17|עקב;2030-08-24|ראה;2030-08-31|שופטים;2030-09-07|כי תצא;2030-09-14|כי תבוא;2030-09-21|נצבים וילך;2030-10-05|האזינו;2030-10-26|בראשית;2030-11-02|נח;2030-11-09|לך לך;2030-11-16|וירא;2030-11-23|חיי שרה;2030-11-30|תולדות;2030-12-07|ויצא;2030-12-14|וישלח;2030-12-21|וישב;2030-12-28|מקץ;2031-01-04|ויגש;2031-01-11|ויחי;2031-01-18|שמות;2031-01-25|וארא;2031-02-01|בא;2031-02-08|בשלח;2031-02-15|יתרו;2031-02-22|משפטים;2031-03-01|תרומה;2031-03-08|תצוה;2031-03-15|כי תשא;2031-03-22|ויקהל פקודי;2031-03-29|ויקרא;2031-04-05|צו;2031-04-19|שמיני;2031-04-26|תזריע מצורע;2031-05-03|אחרי מות קדושים;2031-05-10|אמור;2031-05-17|בהר בחוקותי;2031-05-24|במדבר;2031-05-31|נשא;2031-06-07|בהעלותך;2031-06-14|שלח;2031-06-21|קרח;2031-06-28|חוקת;2031-07-05|בלק;2031-07-12|פינחס;2031-07-19|מטות מסעי;2031-07-26|דברים;2031-08-02|ואתחנן;2031-08-09|עקב;2031-08-16|ראה;2031-08-23|שופטים;2031-08-30|כי תצא;2031-09-06|כי תבוא;2031-09-13|נצבים וילך;2031-09-20|האזינו;2031-10-11|בראשית;2031-10-18|נח;2031-10-25|לך לך;2031-11-01|וירא;2031-11-08|חיי שרה;2031-11-15|תולדות;2031-11-22|ויצא;2031-11-29|וישלח;2031-12-06|וישב;2031-12-13|מקץ;2031-12-20|ויגש;2031-12-27|ויחי'.split(';').map(x => x.split('|'));
  const weekParasha = (() => { const t = new Date(today - today.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); const e = SHABBATOT.find(([d]) => d >= t) || SHABBATOT[SHABBATOT.length - 1];
    return { name: e[1], label: e[2] || e[1], date: new Date(e[0] + 'T12:00:00') }; })();

  const hebDate = d => { try { if (!FMT_HEB_DATE) return ''; const p = FMT_HEB_DATE.formatToParts(d);
    const n = +p.find(x => x.type === 'day').value, m = p.find(x => x.type === 'month').value.replace(/^ב/, '');
    const g = heb(n); return `${g.length > 1 ? g.slice(0, -1) + '״' + g.slice(-1) : g + '׳'} ב${m}`; } catch { return ''; } };
  const hebYearOf = d => { try { if (!FMT_HEB_YEAR) return ''; const y = +FMT_HEB_YEAR.format(d);
    if (!Number.isFinite(y) || y < 5700 || y > 5799) return '';
    const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'][((y % 100) / 10) | 0];
    const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][y % 10];
    const s = 'תש' + tens + ones; return s.slice(0, -1) + '"' + s.slice(-1); } catch { return ''; } };
  const weekLessons = () => { const g = groups[weekParasha.name]; return g ? g.items.filter(i => i.year === g.items[0].year) : []; };
  function weekCard() {
    const w = weekParasha, g = groups[w.name], art = ART[w.name] || FALLBACK;
    const last = g && g.items[0];
    return `<section class="week${g ? '' : ' is-soon'}">
      <img src="${HERO(art)}" alt="">
      <div class="week-in">
        <span class="week-k"><i></i>פרשת השבוע · שבת ${esc(hebDate(w.date))}</span>
        <h2>פרשת ${esc(w.label)}</h2>
        ${g ? '' : `<div class="soon-pill">יעלה בקרוב</div>`}
        <p>${g ? `${nLessons(g.items.length)} על הפרשה · האחרון: ${esc(gersh(last.year))}${last.pdf ? ' · עם סיכום כתוב' : ''}` : 'השיעור על הפרשה יעלה לקראת שבת'}</p>
        <div class="week-acts">${g ? `<button class="btn btn-play" data-play="${esc(last.id)}">${icon('play')}להאזנה</button><a class="btn btn-ghost" href="#/p/${encodeURIComponent(w.name)}">לכל השיעורים</a>` : `<a class="btn btn-ghost" href="#/book/${encodeURIComponent(Object.keys(CHUMASH).find(b => CHUMASH[b].includes(w.name)) || 'בראשית')}">לחומש</a>`}</div>
      </div></section>`;
  }
  function sectionPage(f) {
    const head = (t, sub) => `<header class="sec-head"><h1 class="page-title">${t}</h1><p class="note">${sub}</p></header>`;
    const cont = (pred) => row('המשך האזנה', inProgress().filter(pred).map(i => wideCard(i, { showProg: true })));
    if (f === 'm') {
      let h = head('משנה', `ששת סדרי משנה · ${Object.keys(masechet).length} מסכתות הוקלטו · ${nLessons(mItems.length)}`);
      h += `<section class="row" style="margin-top:8px">${tiles()}</section>`;
      h += cont(i => i.kind === 'm');
      for (const [sd, ms] of SEDARIM) if (ms.some(m => masechet[m])) h += row(`סדר ${sd}`, ms.map(posterCard), [`כל מסכתות סדר ${sd}`, `#/seder/${encodeURIComponent(sd)}`]);
      return h;
    }
    if (f === 'p') {
      let h = head('פרשת השבוע', `חמשת חומשי תורה · ${nLessons(pItems.filter(i => !i.moed && !i.iyun).length)}`);
      h += weekCard();
      h += `<section class="row"><div class="row-head"><h2>חמשת חומשי תורה</h2></div>${chumashTiles()}</section>`;
      h += cont(i => i.kind === 'p' && !i.moed && !i.iyun);
      // החומש של השבוע ראשון; כל הפרשות בשורה (גם שלא הוקלטו), כדי שהשורה לא תהיה חצי ריקה
      const wb = Object.keys(CHUMASH).find(b => CHUMASH[b].includes(weekParasha.name));
      for (const b of [wb, ...BOOK_ORDER.filter(x => x !== wb)]) { if (!b || !CHUMASH[b].some(t => groups[t])) continue;
        h += row(`חומש ${b}`, CHUMASH[b].map(t => groups[t] ? squareCard(groups[t]) : ghostSq(t, `פרשת ${t}`)), ['לכל הפרשות', `#/book/${encodeURIComponent(b)}`]); }
      return h;
    }
    if (f === 'h') {
      let h = head('מועדים', 'מועדי השנה לפי הסדר');
      h += cont(i => i.moed && !i.iyun);
      h += `<div class="grid sq-grid" style="margin-top:8px">${[...MOED_NEXT, ...ALL_MOADIM.filter(m => !MOED_NEXT.includes(m))].map(t => groups[t] ? squareCard(groups[t]) : ghostSq(t, MOED_NAME[t] || t)).join('')}</div>`;
      return h;
    }
    let h = head('עיון', 'שיעורי העיון לפי מועדי השנה ופרשות\u00A0השבוע');
    h += cont(i => i.iyun);
    return h + `<div style="margin-top:8px">${iyunGrid()}</div>`;
  }

  function home() {
    const latestP = pItems.filter(i => !i.moed && !i.iyun).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    const latestM = newestOf(mItems);
    const fresh = items.filter(isNew).sort((a, b) => b.date.localeCompare(a.date) || (b.perek || 0) - (a.perek || 0) || (b.nums?.[0] || 0) - (a.nums?.[0] || 0));
    const cont = inProgress();
    const recorded = Object.values(masechet).sort((a, b) => b.last.localeCompare(a.last)).map(s => s.name);
    const books = BOOK_ORDER.filter(b => pItems.some(i => !i.moed && !i.iyun && i.book === b));
    const moadim = MOED_NEXT.filter(t => groups[t]).map(t => groups[t]);
    const want = k => filter === 'all' || filter === k;
    if (filter !== 'all') return sectionPage(filter);
    let html = '';
    html += systemHero(latestP, latestM) + '<div class="calm">';
    html += row('המשך האזנה', cont.filter(i => filter === 'all' || (filter === 'm' ? i.kind === 'm' : filter === 'i' ? i.iyun : i.kind === 'p' && !i.iyun)).map(i => wideCard(i, { showProg: true })));
    // כל שיעור שעלה ב־7 הימים האחרונים מקבל כרטיס משלו (מהחדש לישן), בלי השיעורים שכבר מוצגים למעלה ב"עכשיו באתר"
    const heroIds = new Set([latestM?.id, ...weekLessons().map(i => i.id)].filter(Boolean));
    const freshCards = fresh.filter(i => !heroIds.has(i.id));
    html += row('חדש השבוע', freshCards.map(it => wideCard(it)));
    html += promoBoard();
    if (want('m')) html += row('סדרות המשנה', recorded.map(posterCard), ['כל ששת הסדרים', '#/search']);
    if (want('p')) for (const b of [...books].sort((x, y) => { const last = k => pItems.filter(i => !i.moed && !i.iyun && i.book === k).reduce((m, i) => (i.date || '') > m ? i.date : m, ''); return last(y).localeCompare(last(x)); })) {
      const gs = PARASHA_ORDER.filter(t => groups[t] && groups[t].book === b).map(t => groups[t]);
      html += row(`חומש ${b}`, gs.map(squareCard));
    }
    if (want('p')) html += row('מועדי השנה', moadim.map(squareCard));
    if (want('p') || want('i')) html += row('עיון', iyunAll().map(iyunCard), ['לכל העיונים', '#/iyun']);
    if (filter === 'm') for (const [s, ms] of SEDARIM) { const r = ms.filter(m => masechet[m]); if (r.length) html += row(`סדר ${s}`, ms.map(posterCard)); }
    if (want('m')) html += `<section class="row"><div class="row-head"><h2>ששת סדרי משנה</h2></div>${tiles()}</section>`;
    return html + '</div>';
  }

  const txtCache = {};
  function sefariaPerek(name, perek) {
    const en = SEFARIA[name]; if (!en) return Promise.resolve(null);
    const ref = `${en}.${perek}`;
    if (txtCache[ref]) return txtCache[ref];
    const key = 'txt.' + ref; const c = store.get(key, null); if (c) return (txtCache[ref] = Promise.resolve(c));
    return (txtCache[ref] = fetch(`https://www.sefaria.org/api/v3/texts/${ref}?version=hebrew&return_format=text_only`)
      .then(r => { if (!r.ok) throw new Error('sefaria ' + r.status); return r.json(); })
      .then(d => {
        const arr = d.versions?.[0]?.text;
        if (!Array.isArray(arr) || !arr.length) throw new Error('empty');
        const t = arr.map(s => String(s).replace(/<[^>]+>/g, '').trim());
        store.set(key, t); return t;
      })
      .catch(() => { delete txtCache[ref]; return null; }));
  }
  function sefariaBartenura(name, perek) {
    const en = SEFARIA[name]; if (!en) return Promise.resolve(null);
    const ref = `Bartenura_on_${en}.${perek}`;
    if (txtCache[ref]) return txtCache[ref];
    const key = 'bart2.' + ref; const c = store.get(key, null);
    if (Array.isArray(c) && c.length) return (txtCache[ref] = Promise.resolve(c));
    return (txtCache[ref] = fetch(`https://www.sefaria.org/api/v3/texts/${ref}?version=hebrew`)
      .then(r => { if (!r.ok) throw new Error('sefaria ' + r.status); return r.json(); })
      .then(d => {
        const arr = d.versions?.[0]?.text;
        if (!Array.isArray(arr) || !arr.length) throw new Error('empty');
        const t = arr.map(entry => Array.isArray(entry) ? entry.flat(2).filter(Boolean).map(String) : entry ? [String(entry)] : []);
        bartRemember(key, t);
        return t;
      })
      // תקלה או תשובה ריקה — לא נשמרת, כדי שבפעם הבאה ינסה שוב
      .catch(() => { delete txtCache[ref]; return null; }));
  }
  // פירוש לפרק תופס כ־11 אלף תווים: שומרים רק את הפרקים האחרונים, כדי שהזיכרון בדפדפן לא יתמלא
  const BART_KEEP = 30;
  function bartRemember(key, t) {
    const idx = store.get('bart2.idx', []).filter(k => k !== key);
    idx.push(key);
    while (idx.length > BART_KEEP) { try { localStorage.removeItem('stream.' + idx.shift()); } catch {} }
    store.set(key, t); store.set('bart2.idx', idx);
  }
  function formatBartenuraComment(rawHtml) {
    const doc = new DOMParser().parseFromString(String(rawHtml || '').replace(/<br\s*\/?>/gi, ' '), 'text/html');
    let hasBold = false;
    const walk = (node, inBold = false) => {
      if (node.nodeType === 3) return esc(node.nodeValue);
      if (node.nodeType !== 1) return '';
      const tag = node.tagName;
      if (!inBold && (tag === 'B' || tag === 'STRONG')) {
        const inner = [...node.childNodes].map(c => walk(c, true)).join('').trim();
        if (!inner) return '';
        hasBold = true;
        return `<strong class="dh">${inner}</strong>`;
      }
      return [...node.childNodes].map(c => walk(c, inBold)).join('');
    };
    const out = walk(doc.body).replace(/\s{2,}/g, ' ').trim();
    if (hasBold) return out;
    const plain = (doc.body.textContent || '').replace(/\s{2,}/g, ' ').trim();
    const m = plain.match(/^([^.:\n]{2,70}?(?:\s*[-–—:]|\.(?=\s)))(\s+[\s\S]*)$/);
    return m ? `<strong class="dh">${esc(m[1])}</strong>${esc(m[2])}` : esc(plain);
  }

  const resumeOf = (list, last, frac) => {
    if (last && frac < 0.95) return { it: last, cont: true };
    const nx = last && list[list.indexOf(last) + 1];
    return nx ? { it: nx, cont: true } : { it: list[0], cont: false };
  };
  function masechetPage(name, perekArg) {
    const s = has(masechet, name) ? masechet[name] : null;
    const seder = has(sederOf, name) ? sederOf[name] : null;
    if (!seder) return notFound();
    const total = PEREK_COUNTS[name] || 0;
    const art = mArt(name) || SEDER_ART[seder];
    if (!s) return `<section class="hero"><img src="${IMG(art, 1800)}" alt="" style="filter:grayscale(1) brightness(.5)">
      <div><a class="kick-link" href="#/seder/${encodeURIComponent(seder)}">${icon('prev')}סדר ${esc(seder)}</a><h1>מסכת ${esc(name)}</h1><p>עוד לא הוקלטו שיעורים במסכת הזו. כשתעלה המשנה הראשונה, היא תופיע כאן, ובשורת "חדש השבוע".</p>
      <div class="acts"><a class="btn btn-ghost" href="#/seder/${encodeURIComponent(seder)}">לכל מסכתות סדר ${seder}</a></div></div></section>`;
    if (perekArg && !(+perekArg >= 1 && +perekArg <= total)) return notFound(); // פרק שאין במסכת (כתובת שגויה)
    const lastP = Object.keys(prog).map(id => byId[id]).filter(i => i && i.kind === 'm' && i.masechet === name).sort((a, b) => (prog[b.id][2] || 0) - (prog[a.id][2] || 0))[0];
    const perek = +perekArg || lastP?.perek || +Object.keys(s.perakim).sort((a, b) => b - a)[0];
    // מה להציע: מי שבאמצע שיעור ממשיך אותו; מי שסיים — השיעור המוקלט הבא; מאזין חדש, או מי שסיים את המסכת — השיעור הראשון
    const { it: resume, cont: goesOn } = resumeOf(s.items, lastP, lastP ? fracOf(lastP.id) : 0);
    const eps = s.perakim[perek] || [];
    const html = `<section class="hero"><img src="${HERO(art)}" alt="">
      <div><a class="kick-link" href="#/seder/${encodeURIComponent(seder)}">${icon('prev')}סדר ${esc(seder)}</a><h1>${esc(name)}</h1>
        <div class="bb-meta"><span>${total}\u00A0פרקים</span><span>${nRecorded(s.items.length)}</span><span class="new">${rel(s.last)}</span></div>
        <p>${esc(ABOUT[name] || '')}</p>
        <div class="acts"><button class="fab" data-play="${esc(resume.id)}" aria-label="${esc(playLbl(resume))}">${icon('play')}</button>
          <span class="kick">${goesOn ? 'המשך: ' : 'התחלה: '}${esc(epName(resume))}</span></div></div></section>
      <div class="series">
        <div class="seasons" role="tablist" aria-label="פרקים">${Array.from({ length: total }, (_, i) => i + 1).map(p =>
          `<a class="season${p === perek ? ' is-on' : ''}" role="tab" aria-selected="${p === perek}" ${s.perakim[p] ? `href="#/m/${encodeURIComponent(name)}/${p}"` : 'aria-disabled="true" tabindex="-1" title="טרם הוקלט"'}>פרק ${heb(p)}</a>`).join('')}</div>
        <div class="ep-head"><h2>פרק ${heb(perek)}</h2><span>${eps.length ? nRecorded(eps.length) : 'טרם הוקלט'}</span></div>
        <div id="eps">${eps.map((it, k) => `
          <div class="ep${nowId === it.id ? ' is-now' : ''}" data-play="${esc(it.id)}" data-queue="${esc(name)}" role="button" tabindex="0" aria-label="${esc(playLbl(it))}">
            <span class="ep-n">${it.nums.map(heb).join(' עד ')}</span>
            <div class="pic"><img loading="lazy" decoding="async" src="${IMG(art, 400, 225)}" alt="" style="object-position:${(k * 37) % 100}% ${(k * 23 + 30) % 100}%">
              <span class="over"><span>${icon('play')}</span></span>${fracOf(it.id) > 0.02 ? `<span class="prog"><i style="width:${Math.round(fracOf(it.id) * 100)}%"></i></span>` : ''}</div>
            <div class="ep-body"><b>משנה ${it.nums.map(heb).join(' עד ')}<span>${rel(it.date)}</span></b><p class="wait" data-n="${it.nums.join(',')}">טוען את לשון המשנה…</p></div>
            ${moreBtn(it)}
          </div>`).join('') || '<p class="note">הפרק הזה עוד לא הוקלט.</p>'}</div>
      </div>`;
    // התשובה מספריא נכתבת רק לרשימה של הדף הזה — אם בינתיים עברו לפרק אחר, הרשימה כבר לא בדף
    queueMicrotask(() => { const box = $('#eps'); sefariaPerek(name, perek).then(t => {
      if (!box || !box.isConnected) return;
      $$('p[data-n]', box).forEach(p => {
        const ns = p.dataset.n.split(',').map(Number);
        const line = t && ns.map(n => t[n - 1]).filter(Boolean).join(' ');
        p.textContent = line || 'הטקסט לא נטען. אפשר לפתוח בספריא';
        if (line) p.classList.remove('wait');
      });
    }); });
    return html;
  }

  // כפתור "עוד" לכל שיעור — נגן הבא / הוסף לתור / שמירה לרשימה (כמו ביוטיוב מיוזיק)
  // במצב "בניית רשימה" — במקום ⋮ מופיע + (✓ כשכבר ברשימה)
  const addBtn = it => { const on = !!building && building.ids.includes(it.id); return `<button class="addb${on ? ' is-on' : ''}" data-addl="${esc(it.id)}" aria-pressed="${on}" aria-label="${on ? 'הסרה מהרשימה' : 'הוספה לרשימה'}: ${esc(fullName(it))}">${icon(on ? 'check' : 'plus')}</button>`; };
  const lessonRow = it => `<div class="res res-l"><img src="${IMG(artOf(it), 120, 120)}" alt=""><div><b>${esc(it.kind === 'm' ? fullName(it) : gersh(it.iyun || seriesName(it)))}</b><span>${esc((it.kind === 'm' ? [`מסכת ${it.masechet}`, rel(it.date)] : [seriesName(it), gersh(it.year), gersh(it.tag)]).filter(Boolean).join(' · '))}</span></div>${addBtn(it)}</div>`;
  const cmtBtn = it => `<button class="ep-cmt" type="button" data-comments="${esc(it.id)}" aria-label="תגובות ל${esc(fullName(it))}" title="תגובות על השיעור">${icon('message')}<span class="ep-cmt-n" data-cmt-badge="${esc(it.id)}" hidden>0</span></button>`;
  const moreBtn = it => building ? addBtn(it) : `<div class="ep-acts">${cmtBtn(it)}<button class="more" data-more="${esc(it.id)}" aria-label="אפשרויות ל${esc(fullName(it))}">${icon('more')}</button></div>`;

  // iy — דף העיון של המועד (#/iyun/<מועד>); onlyWeek — רק השיעורים שעלו השבוע/השנה (#/p/<פרשה>/week)
  function groupPage(title, iy, onlyWeek) {
    const map = iy ? iyGroups : groups;
    const g0 = has(map, title) ? map[title] : null;
    if (!g0) {
      if (iy) return notFound();
      const book = Object.keys(CHUMASH).find(b => CHUMASH[b].includes(title));
      const isMoed = !book && ALL_MOADIM.includes(title);
      if (!book && !isMoed) return notFound();
      const isWeek = !isMoed && title === weekParasha.name;
      const name = isMoed ? (MOED_NAME[title] || title) : `פרשת ${isWeek ? weekParasha.label : title}`;
      const art = (has(ART, title) ? ART[title] : null) || FALLBACK;
      return `<section class="hero hero-soon"><img src="${HERO(art)}" alt="">
        <div>
          <a class="kick-link" href="${isMoed ? '#/moadim' : `#/book/${encodeURIComponent(book)}`}">${icon('prev')}${isMoed ? 'מועדים' : `חומש ${esc(book)}`}</a>
          <h1>${esc(name)}</h1>
          <div class="soon-pill">יעלה בקרוב</div>
          <p>${isWeek
            ? `השיעור על ${esc(name)} יעלה בקרוב, לקראת שבת ${esc(hebDate(weekParasha.date))}.`
            : isMoed
              ? `השיעור ל${esc(name)} יעלה בקרוב.`
              : `השיעור על ${esc(name)} יעלה בקרוב.`}</p>
          <div class="acts">
            <a class="btn btn-ghost" href="${isMoed ? '#/moadim' : `#/book/${encodeURIComponent(book)}`}">${isMoed ? 'לכל המועדים' : `לכל פרשות חומש ${esc(book)}`}</a>
            <a class="btn btn-ghost" href="#/">חזרה לדף הבית</a>
          </div>
        </div></section>`;
    }
    if (iy && !hasIyun(title)) return notFound();
    const weekOnly = !iy && !!onlyWeek && g0.items.length > 0;
    const weekItems = weekOnly ? g0.items.filter(i => i.year === g0.items[0].year) : null;
    const hasOlder = weekOnly && g0.items.length > weekItems.length;
    const g = iy ? { ...g0, items: iyItems(title) } : weekOnly ? { ...g0, items: weekItems } : g0;
    const name = g.moed ? (MOED_NAME[title] || title) : `פרשת ${weekOnly && title === weekParasha.name ? weekParasha.label : title}`;
    const art = (iy ? iyArt(title) : (has(ART, title) ? ART[title] : null)) || FALLBACK;
    const parentHref = iy ? '#/iyun' : g.moed ? '#/moadim' : `#/book/${encodeURIComponent(g.book)}`;
    const parentLbl = iy ? 'עיון' : g.moed ? 'מועדים' : `חומש ${g.book}`;
    return `<section class="hero"><img src="${HERO(art)}" alt="">
      <div><a class="kick-link" href="${parentHref}">${icon('prev')}${esc(parentLbl)}</a><h1>${esc(name)}</h1>
        <div class="bb-meta"><span>${nLessons(g.items.length)}</span>${g.items.some(i => i.pdf) ? '<span>עם סיכום כתוב</span>' : ''}</div>
        <p>${iy ? `שיעורי העיון של הרב ל${esc(name)}, ${g.moed ? 'סוגיות ההלכה של החג' : 'סוגיות הלכה שעולות מן הפרשה'}, מהחדש\u00A0לישן.` : g.moed ? `שיעורי הרב ל${esc(name)}, הוורט לחג, מהחדש\u00A0לישן. את שיעורי העיון תמצאו במדור\u00A0העיון.` : weekOnly ? `השיעורים שעלו על ${esc(name)} (${esc(gersh(g.items[0].year))}).` : `השיעורים על ${esc(name)} מכל השנים, מהחדש\u00A0לישן.`}</p>
        <div class="acts"><button class="fab" data-play="${esc(g.items[0].id)}" aria-label="${esc(playLbl(g.items[0]))}">${icon('play')}</button><span class="kick">${esc(epName(g.items[0]) || gersh(g.items[0].year))}</span>${hasOlder ? `<a class="btn btn-ghost" href="#/p/${encodeURIComponent(title)}">לכל השנים (${g0.items.length})</a>` : ''}</div></div></section>
      <div class="series"><div class="ep-head"><h2>השיעורים</h2><span>${g.items.length}</span></div>
      ${g.items.map((it, k) => `<div class="ep${nowId === it.id ? ' is-now' : ''}" data-play="${esc(it.id)}" role="button" tabindex="0" aria-label="${esc(playLbl(it))}">
          <span class="ep-n" style="font-size:1.6rem">${heb(k + 1)}</span>
          <div class="pic"><img loading="lazy" decoding="async" src="${IMG(iy ? artOf(it) : art, 400, 225)}" alt="" style="object-position:${iy ? 50 : (k * 41) % 100}% 50%"><span class="over"><span>${icon('play')}</span></span>${fracOf(it.id) > 0.02 ? `<span class="prog"><i style="width:${Math.round(fracOf(it.id) * 100)}%"></i></span>` : ''}</div>
          <div class="ep-body"><b>${esc(it.iyun && !iy ? 'עיון · ' + epName(it) : epName(it))}<span>${it.date ? rel(it.date) : esc(gersh(it.year))}</span></b>
            <p class="wait">${it.iyun ? (iy ? esc(gersh(it.year)) : `${esc(gersh(it.year))} · שיעור עיון`) : g.moed ? 'וורט לחג' : 'וורט על הפרשה'}${it.pdf ? ' · יש סיכום כתוב' : ''}</p></div>${moreBtn(it)}</div>`).join('')}</div>`;
  }

  function sederPage(s) {
    const e = SEDARIM.find(x => x[0] === s); if (!e) return notFound();
    const n = e[1].reduce((a, m) => a + (masechet[m]?.items.length || 0), 0);
    return `<a class="up-link" href="#/mishna">${icon('prev')}משנה</a><h1 class="page-title">סדר ${s}</h1><p class="note">${e[1].length}\u00A0מסכתות · ${n ? nLessons(n) : 'טרם הוקלט'}. כל המסכתות מופיעות, גם מה שעוד לא הוקלט.</p><br><div class="grid">${e[1].map(posterCard).join('')}</div>`;
  }

  function searchPage(q = '') {
    const toQ = building && building.target === 'queue';
    return `<h1 class="page-title">${building ? (toQ ? 'הוספה לתור' : 'הוספת שיעורים לרשימה') : 'חיפוש'}</h1>
      ${building ? `<p class="note" style="margin-top:-8px">לחצו + ליד כל שיעור${toQ ? '. הוא ייכנס לתור מיד אחרי מה שמתנגן.' : isMob() ? '.' : '. הרשימה נבנית בצד.'}</p><br>` : ''}
      <div class="searchbox">${icon('search')}<input id="q" type="search" dir="rtl" placeholder="${isMob() ? 'מסכת, פרשה, מועד או נושא' : 'מסכת, פרשה, מועד או נושא, למשל ערכין ד ג'}" value="${esc(q)}" autocomplete="off"></div>
      <div id="res"></div>`;
  }
  // ---------- חיפוש: התאמת שמות ----------
  // plain — בלי ניקוד, גרשיים ומקפים. bare — גם בלי ו' וי' באמצע מילה, כדי שכתיב מלא וחסר ייפגשו (חקת/חוקת, פנחס/פינחס, ידיים/ידים,
  // מקואות/מקוואות). bare משווה גם מילים שונות (שביעית/שבועות), ולכן משתמשים בו רק כשאין שום התאמה רגילה.
  const plain = s => String(s ?? '').replace(/[־–—-]/g, ' ').replace(/[\u0591-\u05C7"'״׳`]/g, '').replace(/\s+/g, ' ').trim();
  const bare = s => plain(s).split(' ').map(w => w.slice(0, 1) + w.slice(1).replace(/[וי]/g, '')).join(' ');
  const KINDS = { 'מסכת': 'm', 'פרשת': 'p', 'פרשה': 'p', 'סדר': 'seder', 'חומש': 'book', 'עיון': 'iyun' };
  const parashaBook = t => Object.keys(CHUMASH).find(b => CHUMASH[b].includes(t));
  const sumOf = ms => ms.reduce((a, m) => a + (masechet[m]?.items.length || 0), 0);
  const bookOf = b => pItems.filter(i => !i.moed && !i.iyun && i.book === b).length;
  const seriesList = () => _seriesList ||= [
    ...SEDARIM.flatMap(([s, ms]) => ms.map(name => ({ k: 'm', name, in: s, n: masechet[name]?.items.length || 0 }))),
    ...PARASHA_ORDER.map(name => ({ k: 'p', name, in: parashaBook(name), n: groups[name]?.items.length || 0 })),
    ...ALL_MOADIM.map(name => ({ k: 'h', name, n: groups[name]?.items.length || 0 })),
    ...SEDARIM.map(([name, ms]) => ({ k: 'seder', name, n: sumOf(ms) })),
    ...BOOK_ORDER.map(name => ({ k: 'book', name, n: bookOf(name) })),
  ].map(x => ({ ...x, p: plain(x.name), b: bare(x.name) }));
  // מחזיר { hits: שיעורי משנה לפי פרק ומשנה (null אם לא חיפשו פרק), series: סדרות, iyun: שיעורי עיון, rest: מה שחיפשו בלי "מסכת"/"פרשת" }
  function lookup(raw) {
    const words = plain(raw).split(' '), kind = has(KINDS, words[0]) ? KINDS[words[0]] : null;
    const rest = (kind ? words.slice(1) : words).join(' ');
    let hits = null;
    const ref = (!kind || kind === 'm') && rest.match(/^(.+?)\s+(?:פרק\s+)?([א-ת]{1,2})(?:\s+(?:משנה\s+)?([א-ת]{1,2}))?$/);
    if (ref) {
      const names = Object.keys(masechet), name = names.find(x => plain(x) === ref[1]) || names.find(x => bare(x) === bare(ref[1]));
      const p = HEB.indexOf(ref[2]), n = ref[3] ? HEB.indexOf(ref[3]) : 0;
      if (name && p > 0 && n >= 0) hits = (masechet[name].perakim[p] || []).filter(i => !n || i.nums.includes(n));
    }
    const all = seriesList(), iyuns = !kind || kind === 'iyun' ? iyunAll() : [];
    const find = isBare => {
      const f = isBare ? bare : plain, prop = isBare ? 'b' : 'p';
      const key = f(rest), toks = key.split(' ').filter(Boolean);
      if (isBare && key.length < 2) return { series: [], iyun: [] };
      const fits = x => x[prop].includes(key) || ` ${key} `.includes(` ${x[prop]} `);
      const rank = x => { const v = x[prop]; return (x.n ? 0 : 10) + (v === key ? 0 : v.startsWith(key) ? 1 : 2); }; // מה שהוקלט — לפני "טרם הוקלט"
      let series = kind === 'iyun' ? [] : all.filter(x => (!kind || x.k === kind) && fits(x));
      // "סדר קדשים" / "חומש בראשית" — גם מה שבתוכם
      if (kind === 'seder' || kind === 'book') series = [...series, ...all.filter(x => x.k === (kind === 'seder' ? 'm' : 'p') && series.some(s => s.name === x.in))];
      return { series: series.map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]),
        iyun: iyuns.filter(it => { const t = f(`${it.iyun} ${seriesName(it)} ${it.words || ''}`); return toks.every(w => t.includes(w)); }) };
    };
    let r = find(false);
    if (!r.series.length && !r.iyun.length) r = find(true);
    return { hits, rest, ...r };
  }
  // ---------- סוף התאמת השמות ----------

  // חיפוש במצב בניית רשימה: מחזיר שיעורים בודדים עם +. חיפוש רחב (סדר שלם) — 60 בכל פעם, עם כפתור להמשך
  const BUILD_STEP = 60;
  let buildMax = BUILD_STEP;
  function buildLessons(q, pre) {
    const { hits, series, iyun } = pre || lookup(q);
    if (hits) return { list: hits, known: hits.length > 0 };
    const list = [...series.flatMap(x => x.k === 'm' ? masechet[x.name]?.items || [] : x.k === 'p' || x.k === 'h' ? groups[x.name]?.items || [] : []), ...iyun];
    return { list: [...new Set(list)], known: series.length > 0 };
  }
  function buildResults(q, pre) {
    if (!q) {
      const fresh = items.filter(i => i.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
      return `<section class="row" style="margin-top:0"><div class="row-head"><h2>עלו לאחרונה</h2></div><div class="results">${fresh.map(lessonRow).join('')}</div></section>
        <section class="row"><div class="row-head"><h2>לפי סדרה</h2></div>
        <div class="results">${Object.values(masechet).map(s => `<a class="res" href="#/m/${encodeURIComponent(s.name)}"><img loading="lazy" decoding="async" src="${IMG(mArt(s.name), 120, 120)}" alt=""><div><b>מסכת ${esc(s.name)}</b><span>${nLessons(s.items.length)}</span></div></a>`).join('')}
        ${Object.values(groups).map(g => `<a class="res" href="#/p/${encodeURIComponent(g.title)}"><img loading="lazy" decoding="async" src="${IMG(ART[g.title] || FALLBACK, 120, 120)}" alt=""><div><b>${esc(g.moed ? (MOED_NAME[g.title] || g.title) : 'פרשת ' + g.title)}</b><span>${nLessons(g.items.length)}</span></div></a>`).join('')}</div></section>`;
    }
    const { list, known } = buildLessons(q, pre), left = list.length - buildMax;
    if (!list.length) return `<div class="results"><p class="note">${known ? `עוד לא הוקלטו שיעורים ב"${esc(q)}".` : `לא נמצא "${esc(q)}". נסו: ערכין ד · ברכות · נח · סוכות`}</p></div>`;
    return `<div class="results">${list.slice(0, buildMax).map(lessonRow).join('')}</div>${left > 0 ? `<button class="btn-new" type="button" data-moreres style="width:auto;padding:0 22px;margin:14px auto">הצגת עוד ${nLessons(Math.min(left, BUILD_STEP))} מתוך ${list.length}</button>` : ''}`;
  }
  // כמה תוצאות יש — נרשם ב-data-count על #res, לסטטיסטיקות. שדה ריק = 0
  function showResults() {
    const raw = $('#q').value, q = plain(raw.trim()) ? raw.trim() : '', box = $('#res');
    const pre = q ? lookup(q) : null;
    if (building) {
      box.innerHTML = buildResults(q, pre);
      box.dataset.count = q ? buildLessons(q, pre).list.length : 0;
      return;
    }
    box.innerHTML = searchResults(q, pre);
    box.dataset.count = pre ? (pre.hits?.length ? 1 : 0) + pre.series.length + pre.iyun.length : 0;
  }
  function searchResults(q, pre) {
    q = q.trim();
    if (!plain(q)) q = '';
    if (building) return buildResults(q, pre);
    // דף החיפוש — אריחי צבע בלי תמונות (החלטה 15.10): כלי ניווט מהיר, לא עוד קיר כריכות
    if (!q) return `<div class="plain-tiles"><section class="row" style="margin-top:0"><div class="row-head"><h2>משנה · ששת הסדרים</h2></div>${tiles()}</section>
      <section class="row"><div class="row-head"><h2>פרשת השבוע, מועדים ועיון</h2></div>${bookTiles()}</section></div>`;
    const { hits, series, iyun } = pre || lookup(q), out = [], hit = hits?.[0];
    const res = (href, art, name, sub) => `<a class="res" href="${href}"><img src="${IMG(art, 120, 120)}" alt=""><div><b>${esc(name)}</b><span>${esc(sub)}</span></div></a>`;
    if (hit) out.push(`<a class="res res-play" href="${seriesHref(hit)}" data-play="${esc(hit.id)}"><img src="${IMG(artOf(hit), 120, 120)}" alt=""><div><b>${esc(fullName(hit))}</b><span>משנה · להאזנה עכשיו</span></div></a>`);
    const line = x => {
      const n = x.n ? nLessons(x.n) : x.k === 'p' && x.name === weekParasha.name ? 'יעלה בקרוב' : 'טרם הוקלט', id = encodeURIComponent(x.name);
      if (x.k === 'm') return res(`#/m/${id}`, mArt(x.name) || SEDER_ART[x.in], `מסכת ${x.name}`, `סדר ${x.in} · ${n}`);
      if (x.k === 'seder') return res(`#/seder/${id}`, SEDER_ART[x.name], `סדר ${x.name}`, `משנה · ${n}`);
      if (x.k === 'book') return res(`#/book/${id}`, ART[CHUMASH[x.name].find(p => ART[p])] || FALLBACK, `חומש ${x.name}`, `פרשת השבוע · ${n}`);
      return res(`#/p/${id}`, ART[x.name] || FALLBACK, x.k === 'h' ? (MOED_NAME[x.name] || x.name) : `פרשת ${x.name}`, `${x.k === 'h' ? 'מועד' : 'חומש ' + x.in} · ${n}`);
    };
    // קודם מה שאפשר לשמוע (סדרות ואז שיעורי עיון), ובסוף מה שטרם הוקלט
    out.push(...series.filter(x => x.n).map(line));
    out.push(...iyun.map(it => `<a class="res${it.solo ? ' res-play' : ''}" href="${seriesHref(it)}" data-play="${esc(it.id)}"><img src="${IMG(artOf(it), 120, 120)}" alt=""><div><b>${esc(epName(it))}</b><span>${it.solo ? '' : 'עיון · '}${esc(seriesName(it))}</span></div></a>`));
    out.push(...series.filter(x => !x.n).map(line));
    return `<div class="results">${out.join('') || `<p class="note">לא נמצא "${esc(q)}". נסו שם מסכת (ברכות), פרשה (נח) או מועד (סוכות).</p>`}</div>`;
  }

  function libraryPage() {
    const cont = inProgress();
    // רשימה = תיקייה: הכרטיס פותח את דף הרשימה, העיגול ▶ מנגן אותה (דניאל, 30.10)
    const lc = l => { const f = l.ids.map(id => byId[id]).find(Boolean); return `<div class="sq-wrap"><a class="sq" href="#/l/${esc(l.at)}" aria-label="${esc(l.name)}">
      <div class="pic">${f ? `<img loading="lazy" src="${IMG(artOf(f), 400, 400)}" alt="">` : ''}<span class="pic-title">${esc(l.name)}</span>
        ${l.ids.length ? `<span class="fabmini" data-list="${esc(l.at)}" role="button" aria-label="האזנה לרשימה: ${esc(l.name)}">${icon('play')}</span>` : ''}</div>
      <div class="cap"><b>${esc(l.name)}</b><span>${nLessons(l.ids.length)}</span></div></a></div>`; };
    return `<h1 class="page-title">הספרייה שלי</h1>
      <div style="padding:0 var(--gutter)"><button class="btn-new" data-newlist style="width:auto;padding:0 22px">${icon('plus')}רשימה חדשה</button></div>
      ${lists.length ? row('הרשימות שלכם', lists.map(lc)) : '<p class="note" style="margin-top:14px">כאן יופיעו הרשימות שלכם. לחצו על "רשימה חדשה", חפשו שיעורים, ולחצו על + ליד כל שיעור שתרצו\u00A0להוסיף.</p>'}
      ${cont.length ? row('המשך האזנה', cont.map(i => wideCard(i, { showProg: true }))) : '<p class="note">כאן יופיעו השיעורים שהתחלתם לשמוע. אפשר להמשיך בדיוק מאיפה שעצרתם, גם אחרי סגירת\u00A0הדפדפן.</p>'}
      ${row('המסכתות שלכם', [...new Set(cont.filter(i => i.kind === 'm').map(i => i.masechet))].map(posterCard))}`;
  }
  function listPage(at) {
    const l = listBy(at); if (!l) return notFound();
    const its = l.ids.map(id => byId[id]).filter(Boolean), f = its[0];
    const art = f ? artOf(f) : FALLBACK;
    return `<section class="hero"><img src="${HERO(art)}" alt="">
      <div><a class="kick-link" href="#/library">${icon('prev')}הספרייה שלי</a><h1>${esc(l.name)}</h1>
        <div class="bb-meta"><span>${nLessons(its.length)}</span></div>
        <div class="acts lacts">${its.length ? `<button class="fab" data-list="${esc(l.at)}" aria-label="האזנה לרשימה: ${esc(l.name)}">${icon('play')}</button>` : ''}
          <button class="btn btn-ghost" data-ladd>${icon('plus')}הוספת שיעורים</button>
          <button class="ib" data-lren aria-label="שינוי שם" title="שינוי שם">${icon('edit')}</button>
          <button class="ib" data-ldel aria-label="מחיקת הרשימה" title="מחיקת הרשימה">${icon('trash')}</button></div></div></section>
      <div class="series" data-lat="${esc(l.at)}"><div class="ep-head"><h2>השיעורים</h2><span>${its.length}</span></div>
      ${its.map((it, k) => `<div class="ep${nowId === it.id ? ' is-now' : ''}" data-play="${esc(it.id)}" data-lk="${k}" role="button" tabindex="0" aria-label="${esc(playLbl(it))}">
          <span class="ep-n" style="font-size:1.6rem">${heb(k + 1)}</span>
          <div class="pic"><img loading="lazy" src="${IMG(artOf(it), 400, 225)}" alt=""><span class="over"><span>${icon('play')}</span></span>${fracOf(it.id) > 0.02 ? `<span class="prog"><i style="width:${Math.round(fracOf(it.id) * 100)}%"></i></span>` : ''}</div>
          <div class="ep-body"><b>${esc(it.kind === 'm' ? fullName(it) : gersh(it.iyun || seriesName(it)))}<span>${it.date ? rel(it.date) : esc(gersh(it.year))}</span></b>
            <p class="wait">${esc(it.kind === 'm' ? `מסכת ${it.masechet} · סדר ${it.seder}` : `${seriesName(it)} · ${gersh(it.year)}`)}</p></div>
          <button class="more" data-lrm="${esc(it.id)}" aria-label="הסרה מהרשימה: ${esc(fullName(it))}" title="הסרה מהרשימה">${icon('x')}</button></div>`).join('')
        || '<p class="note">הרשימה ריקה. לחצו על "הוספת שיעורים", חפשו, ולחצו על + ליד כל שיעור שתרצו\u00A0להוסיף.</p>'}</div>`;
  }
  const notFound = () => `<h1 class="page-title">לא נמצא</h1><p class="note"><a href="#/" style="text-decoration:underline">חזרה לדף הבית</a></p>`;

  // ---------- ניתוב וניווט לוגי ----------
  const scroller = () => matchMedia('(min-width:1024px)').matches ? $('#main') : document.scrollingElement;
  // המקום בגלילה של כל דף בהיסטוריה (מפתח: מקום במחסנית + כתובת). "חזור" מחזיר אליו; כניסה חדשה לדף מתחילה מלמעלה.
  const SCROLL_KEY = 'shiurim.scroll';
  let shownKey = null, startAtTop = false;
  const scrolls = (() => { try { const s = JSON.parse(sessionStorage.getItem(SCROLL_KEY)); return s && typeof s === 'object' ? s : {}; } catch { return {}; } })();
  try { history.scrollRestoration = 'manual'; } catch {}
  function rememberScroll() {
    if (!shownKey) return;
    delete scrolls[shownKey]; scrolls[shownKey] = Math.round(scroller().scrollTop);
    const keys = Object.keys(scrolls); while (keys.length > 60) delete scrolls[keys.shift()];
    try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(scrolls)); } catch {}
  }
  addEventListener('pagehide', rememberScroll);
  // מגלגל רצועה אופקית כך שהפריט הנבחר ייראה, בלי להזיז את הדף
  function reveal(strip, el) {
    if (!strip || !el || !strip.clientWidth) return;
    const s = strip.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.left >= s.left + 4 && r.right <= s.right - 4) return;
    strip.scrollLeft += r.left + r.width / 2 - (s.left + s.width / 2);
  }
  const revealChips = () => reveal($('#topChips'), $('#topChips .chip.is-on'));
  // כותרת הלשונית לכל דף; דף הבית — הכותרת שב-index.html
  const HOME_TITLE = document.title, SITE_NAME = 'שיעורי הרב ולדומירסקי';
  function pageTitle(a, b, c) {
    const fixed = { mishna: 'משנה', parasha: 'פרשת השבוע', moadim: 'מועדים', search: 'חיפוש', library: 'הספרייה שלי', contact: 'יצירת קשר', inbox: 'האזור האישי' };
    if (has(fixed, a)) return fixed[a];
    const gName = t => ALL_MOADIM.includes(t) ? (MOED_NAME[t] || t) : `פרשת ${t}`;
    if (a === 'iyun') return b && !soloOf(b) ? `עיון: ${gName(b)}` : 'עיון';
    if (a === 'm') return `מסכת ${b}${+c ? `, פרק ${heb(+c)}` : ''}`;
    if (a === 'p') return gName(b);
    if (a === 'seder') return `סדר ${b}`;
    if (a === 'book') return `חומש ${b}`;
    if (a === 'l') return listBy(b)?.name || '';
    if (a === 's' && has(byId, b)) return window.ShiurimLesson?.name?.(byId[b]) || fullName(byId[b]);
    return '';
  }
  const top = $('#top');
  const SECTION_HASH = { all: '#/', m: '#/mishna', p: '#/parasha', h: '#/moadim', i: '#/iyun' };
  const HASH_SECTION = { '': 'all', mishna: 'm', parasha: 'p', moadim: 'h', iyun: 'i' };
  const normHash = h => (!h || h === '#' || h === '#/') ? '#/' : h.startsWith('#/') ? h : '#/' + h.replace(/^#?\/?/, '');
  const urlFor = h => h === '#/' ? (location.pathname + location.search) : h;
  function parseHash(h = location.hash) {
    const nh = normHash(h);
    let a = '', b = '', c = '', bad = false;
    try { [, a = '', b = '', c = ''] = nh.split('/').map(decodeURIComponent); } catch { bad = true; a = 'x'; }
    return { a, b, c, bad, nh };
  }
  function routeMeta(h = location.hash) {
    const { a, b, c, bad, nh } = parseHash(h);
    if (bad || !a || a === 'admin') return { a: '', b: '', c: '', nh: '#/', depth: 0, key: 'home' };
    if (['mishna', 'parasha', 'moadim', 'search', 'library', 'contact', 'inbox'].includes(a) || (a === 'iyun' && !b)) {
      return { a, b: '', c: '', nh, depth: 1, key: a };
    }
    if (a === 's') return { a, b, c: '', nh, depth: 4, key: `s/${b}` };
    if (a === 'seder' || a === 'book') return { a, b, c: '', nh, depth: 2, key: `${a}/${b}` };
    if (a === 'm' || a === 'p' || a === 'iyun' || a === 'l') return { a, b, c, nh, depth: 3, key: `${a}/${b}` };
    return { a, b, c, nh, depth: 1, key: `${a}/${b}` };
  }
  const STACK_KEY = 'shiurim.navStack';
  function readStack() { try { const s = JSON.parse(sessionStorage.getItem(STACK_KEY)); return Array.isArray(s) ? s : []; } catch { return []; } }
  function writeStack(s) { try { sessionStorage.setItem(STACK_KEY, JSON.stringify(s.slice(0, 12))); } catch {} }
  let renderedHash = null;
  let pendingReplace = null;
  const overlayStack = [];
  let popTimer = null;
  function curNavIdx() { return (history.state && typeof history.state.idx === 'number') ? history.state.idx : 0; }
  function syncStackAt(idx, nh) {
    const s = readStack().slice(0, Math.max(0, idx));
    s[idx] = nh;
    writeStack(s);
  }
  function initNavState() {
    const { a, nh } = parseHash(location.hash);
    const fParam = params.get('f');
    const target = (a === 'admin') ? '#/' : (!a && fParam && SECTION_HASH[fParam]) ? SECTION_HASH[fParam] : nh;
    if (history.state?.np || history.state?.ov) {
      const idx = Math.max(0, curNavIdx() - 1);
      history.replaceState({ nav: 1, idx, h: target }, '', urlFor(target));
      syncStackAt(idx, target);
    } else if (history.state?.nav) {
      const idx = curNavIdx();
      if (target !== nh || (target === '#/' && location.hash)) history.replaceState({ nav: 1, idx, h: target }, '', urlFor(target));
      syncStackAt(idx, target);
    } else {
      history.replaceState({ nav: 1, idx: 0, h: target }, '', urlFor(target));
      writeStack([target]);
    }
    if (a === 'admin') whenCommunityReady(() => window.ShiurimCommunity.openAdmin());
  }
  function pushOverlay(id, closeSilent) {
    const k = overlayStack.findIndex(o => o.id === id);
    if (k >= 0) { overlayStack[k].closeSilent = closeSilent; return; }
    if (popTimer) {
      clearTimeout(popTimer); popTimer = null;
      overlayStack.push({ id, closeSilent });
      history.replaceState({ ov: id, idx: Math.max(1, curNavIdx()) }, '');
      return;
    }
    const idx = curNavIdx() + 1;
    overlayStack.push({ id, closeSilent });
    history.pushState({ ov: id, idx }, '');
  }
  function popOverlay(id) {
    const k = overlayStack.findIndex(o => o.id === id);
    if (k < 0) return;
    overlayStack.splice(k, 1);
    if (history.state?.ov === id) {
      if (popTimer) clearTimeout(popTimer);
      popTimer = setTimeout(() => {
        popTimer = null;
        if (history.state?.ov === id) history.back();
      }, 0);
    }
  }
  function closeAllOverlaysSilent() {
    while (overlayStack.length) {
      const topOv = overlayStack.pop();
      try { topOv.closeSilent(); } catch {}
    }
  }
  function navigate(rawHash) {
    const target = normHash(rawHash);
    const cur = routeMeta(location.hash);
    const next = routeMeta(target);
    if (popTimer) {
      clearTimeout(popTimer); popTimer = null;
      const idx = Math.max(0, curNavIdx() - 1);
      history.replaceState({ nav: 1, idx, h: target }, '', urlFor(target));
      syncStackAt(idx, target);
      route();
      return;
    }
    if (overlayStack.length) {
      const ovCount = overlayStack.length;
      closeAllOverlaysSilent();
      if (ovCount === 1 && history.state?.ov) {
        const idx = Math.max(0, curNavIdx() - 1);
        history.replaceState({ nav: 1, idx, h: target }, '', urlFor(target));
        syncStackAt(idx, target);
        route();
        return;
      }
    }
    const idx = curNavIdx();
    const stack = readStack();
    if (cur.nh === target) {
      if (target === '#/' && location.hash) history.replaceState(history.state, '', urlFor(target));
      scroller().scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // מעבר רוחבי באותה סדרה (פרקים, week → לכל השנים) או בין טאבים/עמודים באותו עומק: לא צוברים היסטוריה
    if (cur.key === next.key || (cur.depth >= 1 && cur.depth === next.depth)) {
      history.replaceState({ nav: 1, idx, h: target }, '', urlFor(target));
      syncStackAt(idx, target);
      route();
      return;
    }
    // חזרה למעלה / לבית: מקצרים אחורה במחסנית האמיתית כדי לא ליצור טיול ארוך ב"אחורה"
    if (next.depth < cur.depth) {
      const backAt = stack.slice(0, idx).lastIndexOf(target);
      if (backAt >= 0 && stack[idx] === cur.nh) {
        startAtTop = true; // לחיצה על קישור, לא "חזור"
        history.go(backAt - idx);
        return;
      }
      if (next.depth === 1 && idx > 1 && stack[0] === '#/' && stack[idx] === cur.nh) {
        pendingReplace = { idx: 1, hash: target };
        history.go(1 - idx);
        return;
      }
      history.replaceState({ nav: 1, idx, h: target }, '', urlFor(target));
      syncStackAt(idx, target);
      route();
      return;
    }
    const nextIdx = idx + 1;
    history.pushState({ nav: 1, idx: nextIdx, h: target }, '', urlFor(target));
    syncStackAt(nextIdx, target);
    route();
  }

  let lastKey = '', firstView = true, quiet = false; // quiet: אותו דף מצויר שוב עם נתונים חדשים, בלי אנימציית כניסה
  // back — הגענו ב"חזור"/"קדימה" או ברענון: חוזרים למקום שבו היינו בדף
  function route(back = false) {
    const { a, b, c, bad, nh } = parseHash(location.hash);
    rememberScroll();
    if (nh === '#/' && location.hash) history.replaceState(history.state, '', urlFor('#/'));
    renderedHash = nh;
    let html, flat = true, nav = '', activeChip = 'all';
    if (bad) html = notFound();
    else if (!a) { filter = 'all'; html = home(); flat = false; nav = 'home'; activeChip = 'all'; }
    else if (a === 'mishna') { filter = 'm'; html = sectionPage('m'); flat = false; nav = 'home'; activeChip = 'm'; }
    else if (a === 'parasha') { filter = 'p'; html = sectionPage('p'); flat = false; nav = 'home'; activeChip = 'p'; }
    else if (a === 'moadim') { filter = 'h'; html = sectionPage('h'); flat = false; nav = 'home'; activeChip = 'h'; }
    else if (a === 'iyun' && (!b || soloOf(b))) { filter = 'i'; html = sectionPage('i'); flat = false; nav = 'home'; activeChip = 'i'; }
    else if (a === 'm') html = masechetPage(b, c);
    else if (a === 'p') html = groupPage(b, false, c === 'week');
    else if (a === 's' && has(byId, b)) html = window.ShiurimLesson && window.ShiurimCommunity ? window.ShiurimLesson.page(b) : (loadExtras(), '<div class="ls-wait"><p class="note">טוען תגובות…</p></div>');
    else if (a === 'contact') { html = '<div id="contactPage"></div>'; loadExtras(); }
    else if (a === 'inbox') { html = '<div id="inboxPage"></div>'; loadExtras(); }
    else if (a === 'seder') html = sederPage(b);
    else if (a === 'book' && has(CHUMASH, b)) html = `<a class="up-link" href="#/parasha">${icon('prev')}פרשת השבוע</a><h1 class="page-title">חומש ${esc(b)}</h1><p class="note">${CHUMASH[b].length} פרשות · כל הפרשות מופיעות, גם מה שעוד לא הוקלט.</p><br>
      <div class="grid sq-grid">${CHUMASH[b].map(t => groups[t] ? squareCard(groups[t]) : ghostSq(t, `פרשת ${t}`)).join('')}</div>`;
    else if (a === 'iyun' && b) html = groupPage(b, true);
    else if (a === 'search') { html = searchPage(); nav = 'search'; }
    else if (a === 'library') { html = libraryPage(); nav = 'library'; }
    else if (a === 'l') { html = listPage(b); nav = 'library'; }
    else if (a === 'admin') { filter = 'all'; html = home(); flat = false; nav = 'home'; activeChip = 'all'; whenCommunityReady(() => window.ShiurimCommunity.openAdmin()); }
    else html = notFound();
    const key = bad ? '' : `${a}/${b}`, keep = a === 'm' && key === lastKey; lastKey = key;
    const sc = scroller(), y = sc.scrollTop, sx = $('.seasons')?.scrollLeft;
    covers?.disconnect();
    if (covers && !flat) html = html.replace(/(<a class="tile"[^]*?<img loading="lazy"[^>]*?) src=/g, '$1 data-cover=');
    view.innerHTML = `${building ? buildBar() : ''}<div class="view-in${keep || quiet || (firstView && !a) ? ' no-in' : ''}">${html}</div>`;
    if (firstView) watchHead();
    firstView = false;
    if (covers) settled.then(() => $$('img[data-cover]', view).forEach(img => covers.observe(img)));
    const title = html === notFound() ? 'לא נמצא' : pageTitle(a, b, c);
    document.title = title ? `${title} · ${SITE_NAME}` : HOME_TITLE;
    setPageBg(a, b);
    top.classList.toggle('is-flat', flat);
    $$('#topChips .chip').forEach(x => x.classList.toggle('is-on', x.dataset.f === activeChip));
    $$('[data-nav]').forEach(x => x.classList.toggle('is-on', x.dataset.nav === nav));
    revealChips();
    if (a === 'search') {
      // מה שחיפשו נשמר ברשומה של הדף בהיסטוריה, כדי שיחכה כשחוזרים מתוצאה
      const q = $('#q'); q.value = history.state?.q || ''; buildMax = BUILD_STEP; showResults();
      q.addEventListener('input', () => { buildMax = BUILD_STEP; showResults(); try { history.replaceState({ ...history.state, q: q.value }, ''); } catch {} });
      if (matchMedia('(hover:hover)').matches) q.focus({ preventScroll: true });
    }
    shownKey = `${curNavIdx()}|${nh}`;
    sc.scrollTop = keep ? y : back ? scrolls[shownKey] || 0 : 0;
    if (keep && sx != null && $('.seasons')) $('.seasons').scrollLeft = sx;
    reveal($('.seasons'), $('.season.is-on'));
    sysTitleEl = $('.sys-title');
    lastRouteAB = [a, b];
    runScroll();
    if (typeof syncPlayBtns === 'function' && nowId) syncPlayBtns();
    window.ShiurimLesson?.onRoute();
    window.ShiurimCommunity?.onRoute();
    window.SHIURIM_ANALYTICS?.onRoute?.();
    mountCampaign();
  }
  // רקע לפי הדף (מצב יום): הבית — נוף/שמיים; כל סדרה — מהכריכה שלה, מטושטש (כמו ספוטיפיי/אפל מיוזיק)
  const pageBg = document.createElement('div'); pageBg.className = 'pagebg'; pageBg.setAttribute('aria-hidden', 'true'); document.body.prepend(pageBg);
  // שמי הלילה (24.12): שכבה קבועה לכל האתר, ומעליה אותם שמיים עם אור ירח, רק בראש דף הבית (onScroll מעמעם אותה)
  const nightSky = document.createElement('div'); nightSky.className = 'nightsky'; nightSky.setAttribute('aria-hidden', 'true'); nightSky.innerHTML = '<i></i><i class="lit"></i>'; document.body.prepend(nightSky);
  const litSky = nightSky.querySelector('.lit');
  for (const n of ['sky-d', 'sky-m', 'lit-d', 'lit-m']) nightSky.style.setProperty(`--${n}`, `url("${NIGHT_IMG(`night-${n}`)}")`);
  let bgNow = '', lastRouteAB = ['', ''];
  function bgFor(a, b) {
    const firstGen = list => list.map(t => (has(ART, t) ? ART[t] : null)).find(v => v && v.startsWith('gen:'));
    if (a === 'm') return mArt(b) || (has(sederOf, b) ? SEDER_ART[sederOf[b]] : null);
    if (a === 's') return has(byId, b) ? artOf(byId[b]) : null;
    if (a === 'p') return has(ART, b) ? ART[b] : null;
    if (a === 'seder') return has(SEDER_ART, b) ? SEDER_ART[b] : null;
    if (a === 'book') return firstGen(has(CHUMASH, b) ? CHUMASH[b] : []);
    if (a === 'iyun' && b && !soloOf(b)) return has(ART, b) ? iyArt(b) : null;
    if (a === 'l') { const f = byId[listBy(b)?.ids[0]]; return f ? artOf(f) : null; }
    return null; // בית, מדורים ראשיים, חיפוש, ספרייה — רקע הבית
  }
  function setPageBg(a, b) {
    const art = bgFor(a, b);
    document.documentElement.classList.toggle('has-blur-bg', !!art);
    if (document.documentElement.dataset.theme === 'night') return; // בלילה .pagebg מוסתר — לא מורידים תמונת רקע מיותרת
    const url = art ? IMG(art, 480, 480) : (has(DAY_BG, bgKey) ? DAY_BG[bgKey] : null);
    if (!url || url === bgNow) return; bgNow = url;
    const layer = document.createElement('i');
    layer.style.backgroundImage = `url("${url}")`;
    if (art) layer.className = 'blur';
    pageBg.append(layer);
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('on')));
    setTimeout(() => { while (pageBg.children.length > 1) pageBg.firstChild.remove(); }, 800);
  }
  function handleHistoryChange() {
    while (overlayStack.length && history.state?.ov !== overlayStack[overlayStack.length - 1].id) {
      const topOv = overlayStack.pop();
      try { topOv.closeSilent(); } catch {}
    }
    if (pendingReplace) {
      const pr = pendingReplace; pendingReplace = null;
      history.replaceState({ nav: 1, idx: pr.idx, h: pr.hash }, '', urlFor(pr.hash));
      syncStackAt(pr.idx, pr.hash);
      route();
      return;
    }
    const nh = normHash(location.hash);
    if (nh === '#/' && location.hash) history.replaceState(history.state, '', urlFor('#/'));
    if (nh !== renderedHash) { const back = !startAtTop && !!history.state?.nav; startAtTop = false; route(back); }
  }
  window.addEventListener('popstate', handleHistoryChange);
  window.addEventListener('hashchange', handleHistoryChange);
  document.addEventListener('click', e => {
    const d = e.target.closest('.door[data-f], .qk[data-f]'); if (!d) return;
    e.preventDefault(); navigate(SECTION_HASH[d.dataset.f] || '#/');
  });
  $('#topChips').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    navigate(SECTION_HASH[b.dataset.f] || '#/');
  });
  const mainEl = $('#main'), mqDesk = matchMedia('(min-width:1024px)');
  let sysTitleEl = null, scrollRaf = 0, lastSolid = null, lastAtHero = null, lastMoon = '';
  function runScroll() {
    scrollRaf = 0;
    const y = mqDesk.matches ? mainEl.scrollTop : window.scrollY;
    // מסיימים קריאות פריסה לפני שינוי מחלקות.
    const atHero = !!(sysTitleEl && sysTitleEl.getBoundingClientRect().bottom > 100);
    const solid = y > 40;
    if (solid !== lastSolid) { lastSolid = solid; top.classList.toggle('is-solid', solid); }
    // בדף הבית השם מופיע בסרגל רק אחרי שהכותרת הגדולה נגללה
    if (atHero !== lastAtHero) { lastAtHero = atHero; document.documentElement.classList.toggle('at-hero', atHero); }
    if (document.documentElement.dataset.theme === 'night') {
      const moon = sysTitleEl ? Math.max(0, 1 - y / (innerHeight * 0.75)).toFixed(3) : '0';
      if (moon !== lastMoon) { lastMoon = moon; litSky.style.opacity = moon; }
    }
  }
  function onScroll() { if (!scrollRaf) scrollRaf = requestAnimationFrame(runScroll); }
  window.addEventListener('scroll', onScroll, { passive: true });
  mainEl.addEventListener('scroll', onScroll, { passive: true });

  // ספרייה בסרגל הצד (בנייד מוסתר — בונים רק במסך מחשב כדי לחסוך 400+ צמתי DOM)
  let libF = 'all';
  function sideList() {
    if (!mqDesk.matches) return;
    const cnt = nLessons;
    const ms = Object.values(masechet).sort((a, b) => b.last.localeCompare(a.last)).map(s => ({ href: `#/m/${encodeURIComponent(s.name)}`, art: mArt(s.name) || SEDER_ART[s.seder] || FALLBACK, t: `מסכת ${s.name}`, sub: `סדר ${s.seder} · ${cnt(s.items.length)}`, k: 'm' }));
    const ps = [...BOOK_ORDER.flatMap(b => PARASHA_ORDER.filter(t => groups[t]?.book === b)), ...MOED_NEXT.filter(t => groups[t])].map(t => groups[t]).map(g => ({ href: `#/p/${encodeURIComponent(g.title)}`, art: ART[g.title] || FALLBACK, t: g.moed ? (MOED_NAME[g.title] || g.title) : `פרשת ${g.title}`, sub: `${g.moed ? 'מועד' : 'חומש ' + g.book} · ${cnt(g.items.length)}`, k: 'p' }));
    const iys = soloItems().map(it => ({ href: '#/iyun', play: it.id, art: artOf(it), t: gersh(it.iyun), sub: seriesName(it), k: 'p' })).concat(iyunMoadim().map(t => ({ href: `#/iyun/${encodeURIComponent(t)}`, art: iyArt(t) || FALLBACK, t: `עיון · ${iyGroups[t].moed ? (MOED_NAME[t] || t) : `פרשת ${t}`}`, sub: `עיון · ${cnt(iyItems(t).length)}`, k: 'p' })));
    const ls = lists.map(l => { const f = l.ids.map(id => byId[id]).find(Boolean) || items[0]; return { href: `#/l/${esc(l.at)}`, art: f ? artOf(f) : FALLBACK, t: l.name, sub: `רשימה שלכם · ${cnt(l.ids.length)}`, k: 'l' }; });
    $('#sideList').innerHTML = [...ls, ...ms, ...ps, ...iys].filter(x => libF === 'all' || x.k === libF || x.k === 'l').map(x => `<li><a href="${x.href}"${x.play ? ` data-play="${esc(x.play)}"` : ''}><img loading="lazy" decoding="async" src="${IMG(x.art, 96, 96)}" alt=""><div><b>${esc(x.t)}</b><span>${esc(x.sub)}</span></div></a></li>`).join('');
  }
  mqDesk.addEventListener('change', () => { if (mqDesk.matches) sideList(); });
  $('.side-chips').addEventListener('click', e => { const b = e.target.closest('[data-lib]'); if (!b) return; libF = b.dataset.lib; $$('.side-chips .chip').forEach(x => x.classList.toggle('is-on', x === b)); sideList(); });

  document.addEventListener('click', e => { if (e.target.closest('[data-moreres]')) { buildMax += BUILD_STEP; showResults(); } });

  // חיצי שורות
  document.addEventListener('click', e => {
    const n = e.target.closest('.row-nav'); if (!n) return;
    const t = n.parentElement.querySelector('.track');
    t.scrollBy({ left: +n.dataset.dir * t.clientWidth * 0.85, behavior: 'smooth' });
  });

  // ---------- נגן ----------
  const audio = new Audio(); audio.preload = 'metadata';
  const SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75];
  let nowId = null, speed = store.get('speed', 1), pendingSeek = null, audioLoadedId = null, loadSeq = 0, tintSeq = 0;
  // שני דברים נפרדים (דניאל, 14.10):
  //   userQ  — "התור שלכם": מה שהמאזין הוסיף, מכל סוג, בסדר שלו. נשמר גם כשמנגנים משהו אחר (כמו ספוטיפיי).
  //   contQ  — "ניגון רציף": המשך המסכת לפי הסדר, רק למשניות, עם מתג. נעצר בסוף המסכת עם הודעה.
  // קודם התור שלך, אחריו הניגון הרציף. בשניהם אפשר למחוק ולגרור (רק מהידית ≡).
  let fromList = false; // הניגון הנוכחי התחיל מרשימה שמורה
  let userQ = [], contQ = [], contOn = store.get('contOn', true), nowFrom = 'direct', nowOrigin = 'series';
  const hist = []; // [{ id, origin, via, prevCont?, prevUser? }]
  const HIST_MAX = 80;
  const pushHist = entry => {
    if (!entry || !entry.id) return;
    hist.push(entry);
    if (hist.length > HIST_MAX) hist.shift();
  };
  const contFor = it => {
    const arr = it && it.kind === 'm' && masechet[it.masechet]?.items;
    if (!arr) return [];
    const k = arr.indexOf(it);
    return k >= 0 ? arr.slice(k + 1).map(x => x.id) : [];
  };
  const fmt = s => { s = Math.max(0, s | 0); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, ss = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };
  const bar = $('#bar'), np = $('#np');

  // פרשות ומועדים — רק שיעורים של אותה שנה, לפי סדר הקריאה. "וזאת הברכה" נקראת בשמחת תורה, לפני בראשית של אותה שנה, ולכן ראשונה.
  // אחרי האחרון שהוקלט השנה אין "הבא" (לא קופצים לשנה אחרת). עיון — לפי נושאים, בלי הגבלת שנה.
  const YEAR_ORDER = ['וזאת הברכה', ...PARASHA_ORDER.filter(t => t !== 'וזאת הברכה')];
  function seriesFor(it) {
    if (!it) return [];
    const sameYear = list => list.filter(x => x.year === it.year).map(x => x.id);
    if (it.kind === 'm') return (masechet[it.masechet]?.items || []).map(x => x.id);
    if (it.iyun) {
      const vis = iyunAll().map(x => x.id);
      if (vis.includes(it.id)) return vis;
      return pItems.filter(x => x.iyun).map(x => x.id);
    }
    if (it.moed) {
      const order = [...ALL_MOADIM, ...Object.keys(groups).filter(t => groups[t].moed && !ALL_MOADIM.includes(t))];
      return sameYear(order.flatMap(t => groups[t]?.moed ? groups[t].items : []));
    }
    const order = [...YEAR_ORDER, ...Object.keys(groups).filter(t => !groups[t].moed && !PARASHA_ORDER.includes(t))];
    return sameYear(order.flatMap(t => (groups[t] && !groups[t].moed) ? groups[t].items : []));
  }
  function seriesStep(id, delta) {
    const it = byId[id]; if (!it) return null;
    const list = seriesFor(it), k = list.indexOf(id), to = k + delta;
    return (k >= 0 && to >= 0 && to < list.length) ? list[to] : null;
  }
  const nextValid = list => list.find(id => id && id !== nowId && byId[id]) || null;
  function peekNext(auto = false) {
    if (!nowId) return null;
    const u = nextValid(userQ);
    if (u) return { id: u, from: 'user' };
    if (contOn) {
      const c = nextValid(contQ);
      if (c) return { id: c, from: 'cont' };
    }
    if (auto || nowOrigin === 'user') return null;
    const s = seriesStep(nowId, 1);
    return s ? { id: s, from: 'cont' } : null;
  }
  function peekPrev() {
    if (!nowId) return null;
    for (let i = hist.length - 1; i >= 0; i--) {
      const e = hist[i];
      if (e && e.id && e.id !== nowId && byId[e.id]) return { id: e.id, histIndex: i };
    }
    if (nowOrigin === 'user') return null;
    const s = seriesStep(nowId, -1);
    return s ? { id: s, histIndex: -1 } : null;
  }
  // כריכה מעוצבת: צילום + שם הסדרה בגדול + שורת משנה (כמו כריכת אלבום / כרטיס נטפליקס)
  function cover(it, w = 600) {
    const big = it.kind === 'm' ? it.masechet : it.solo ? seriesName(it) : it.moed ? (MOED_NAME[it.title] || it.title) : it.title;
    const small = it.kind === 'm' ? `פרק ${heb(it.perek)}` : gersh(it.iyun && !it.solo ? `עיון · ${it.year}` : it.year);
    return `<img src="${IMG(artOf(it), w, w)}" alt=""><span class="cv-mark">שיעורי הרב</span><span class="cv-t">${esc(big)}</span><span class="cv-s">${esc(small)}</span>`;
  }
  const npTitle = it => it.kind === 'm' ? `משנה ${it.nums.map(heb).join(' עד ')}` : gersh(it.iyun || seriesName(it));
  const npSub = it => it.kind === 'm' ? `${it.masechet} · פרק ${heb(it.perek)}` : gersh(it.iyun ? `${it.solo ? '' : 'עיון · '}${seriesName(it)} · ${it.year}` : `${it.moed ? 'וורט לחג' : 'וורט על הפרשה'} · ${it.year}${it.tag ? ' · ' + it.tag : ''}`);
  // open: לחיצה על שיעור פותחת ישר את הנגן המלא, כמו יוטיוב מיוזיק (דניאל, 30.10).
  // בלי open (תור, בניית רשימה) — רק הסרגל הקטן.
  function play(id, open = false) {
    const it = byId[id]; if (!it) return;
    if (nowId === id) { toggle(); return; }
    hist.length = 0;
    userQ = userQ.filter(x => x !== id);
    nowFrom = 'direct'; nowOrigin = 'series'; fromList = false; contQ = contFor(it); load(it, true);
    if (open && !building) openNP();
  }
  // טעינת קובץ השמע מהמקום at. גם לניסיון חוזר אחרי תקלה (toggle)
  function loadAudio(it, autoplay, at) {
    const seq = ++loadSeq;
    audioLoadedId = null;
    pendingSeek = at > 0 ? at : null;
    audio.defaultPlaybackRate = speed;
    audio.src = it.url; audio.playbackRate = speed;
    updTime();
    setLoading(!!autoplay);
    setPlayIcons();
    if (autoplay) audio.play().catch(() => { if (loadSeq === seq) { setLoading(false); setPlayIcons(); } });
  }
  function load(it, autoplay) {
    if (nowId && audioLoadedId === nowId) saveProg();
    nowId = it.id;
    const p = prog[it.id];
    loadAudio(it, autoplay, p && p[1] && p[0] / p[1] < 0.95 ? p[0] : 0);
    const art = IMG(artOf(it), 1800, 1800); // JPG: מסך הנעילה לא בכל מכשיר מציג WebP
    $('#barArt').innerHTML = `<span class="cover sm">${cover(it, 160)}</span>`;
    $('#barTitle').textContent = npTitle(it); $('#barSub').textContent = npSub(it);
    $('#npCover').innerHTML = cover(it, 900);
    $('#npMiniCover').innerHTML = cover(it, 160);
    $('#npTitle').textContent = $('#npMiniTitle').textContent = npTitle(it);
    $('#npSub').textContent = $('#npMiniSub').textContent = npSub(it);
    $('#npFrom').textContent = it.kind === 'm' ? `מסכת ${it.masechet} · סדר ${it.seder}` : seriesName(it);
    $('#npTabText').textContent = it.kind === 'm' ? 'טקסט המשנה' : 'סיכום'; $('#npTextLbl').textContent = it.kind === 'm' ? 'טקסט' : 'סיכום';
    // ספריא (משנה) או הסיכום הכתוב (פרשה/מועד)
    const sf = $('#npSefaria');
    if (it.kind === 'm') { sf.href = `https://www.sefaria.org.il/${SEFARIA[it.masechet] || ''}.${it.perek}.${it.nums[0]}`; $('#npSefariaLbl').textContent = 'ספריא'; sf.hidden = true; } // במשנה יש קישור לספריא בסוף הטקסט — בלי כפתור כפול (דניאל, 22.11)
    else { sf.href = it.pdf || '#'; $('#npSefariaLbl').textContent = 'סיכום'; sf.hidden = !it.pdf; }
    // בפרשה "טקסט" היה רק הפניה לאותו סיכום — כפתור אחד, בולט. במשנה הבולט הוא הטקסט.
    $('#npTextBtn').hidden = it.kind !== 'm'; $('#npTextBtn').classList.toggle('is-key', it.kind === 'm'); sf.classList.toggle('is-key', it.kind !== 'm');
    // ניגון רציף פועל רק במשניות, ולכן הכפתור מוצג רק בהן (דניאל, 22.12). ההגדרה השמורה (contOn) לא משתנה. display ולא hidden, כי .opt קובע display בעצמו
    $('#npCont').style.display = it.kind === 'm' ? '' : 'none';
    $('#bartToggle')?.setAttribute('aria-pressed', bartOn);
    syncReadBar();
    // הנגן הבינוני
    $('#dockCover').innerHTML = cover(it, 700);
    $('#dockTitle').textContent = npTitle(it); $('#dockSub').textContent = npSub(it); 
    $('#dockTextTitle').textContent = it.kind === 'm' ? 'טקסט המשנה' : 'על השיעור';
    const dft = $('#dockTextCard [data-full=text]'); if (dft) dft.textContent = it.kind === 'm' ? 'לימוד עם טקסט' : 'למסך מלא';
    const ds = $('.dock-acts [data-act=study]'); if (ds) ds.hidden = it.kind !== 'm';
    const da = $('.dock-acts [data-act=sefaria]'); da.href = sf.href; da.hidden = sf.hidden; da.classList.toggle('act-main', it.kind !== 'm'); $('.act-sf').textContent = it.kind === 'm' ? 'ספריא' : 'סיכום כתוב';
    bar.hidden = false; document.body.classList.add('has-bar');
    tint(IMG(artOf(it), 48, 48));
    renderText(it); renderQueue();
    $$('.ep').forEach(e => e.classList.toggle('is-now', e.dataset.play === it.id));
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: $('#npTitle').textContent, artist: 'הרה״ג רבי יצחק ולדומירסקי', album: $('#npSub').textContent, artwork: [{ src: art, sizes: '1000x1000', type: 'image/jpeg' }] });
        navigator.mediaSession.setActionHandler('seekbackward', () => skip(-15));
        navigator.mediaSession.setActionHandler('seekforward', () => skip(15));
      } catch {}
    }
    window.ShiurimCommunity?.onNowChange(it.id);
  }
  // ההודעה כשאין מה לנגן אחרי השיעור: "סיימתם את המסכת" רק כשהגענו לסופה בניגון הרציף, לא כשרשימה או תור נגמרו במשנה
  function endMessage() {
    const it = byId[nowId];
    if (contOn && nowOrigin !== 'user' && it && it.kind === 'm' && !seriesStep(nowId, 1)) return `סיימתם את מסכת ${it.masechet}`;
    return fromList ? 'הרשימה נגמרה' : 'התור נגמר';
  }
  function next(auto = false) {
    if (!nowId) return;
    let id = null, from = null, origin = 'series', prevCont = null;
    while (userQ.length) {
      const cand = userQ.shift();
      if (cand && cand !== nowId && byId[cand]) { id = cand; from = 'user'; origin = 'user'; break; }
    }
    if (!id && contOn) {
      while (contQ.length) {
        const cand = contQ.shift();
        if (cand && cand !== nowId && byId[cand]) { id = cand; from = 'cont'; origin = 'series'; break; }
      }
    }
    if (!id && !auto && nowOrigin !== 'user') {
      const s = seriesStep(nowId, 1);
      if (s && byId[s]) {
        id = s; from = 'cont'; origin = 'series';
        prevCont = [...contQ];
        contQ = contFor(byId[s]);
      }
    }
    if (!id) {
      if (auto) toast(endMessage());
      renderQueue(); return;
    }
    pushHist({ id: nowId, origin: nowOrigin, via: from, prevCont, prevUser: null });
    nowFrom = from; nowOrigin = origin;
    load(byId[id], true);
  }
  function prev() {
    if (!nowId) return;
    let entry = null;
    while (hist.length) {
      const e = hist.pop();
      if (e && e.id && e.id !== nowId && byId[e.id]) { entry = e; break; }
    }
    if (entry) {
      if (entry.prevUser) {
        userQ = entry.prevUser;
      } else if (nowOrigin === 'user') {
        userQ = [nowId, ...userQ.filter(x => x !== nowId)];
      }
      if (entry.prevCont) {
        contQ = entry.prevCont;
      } else if (entry.via === 'cont' && byId[nowId]?.kind === 'm' && byId[entry.id]?.kind === 'm' && byId[nowId].masechet === byId[entry.id].masechet) {
        contQ = [nowId, ...contQ.filter(x => x !== nowId)];
      } else if (nowOrigin !== 'user') {
        contQ = contFor(byId[entry.id]);
      }
      nowFrom = 'back'; nowOrigin = entry.origin;
      load(byId[entry.id], true);
      return;
    }
    if (nowOrigin === 'user') { renderQueue(); return; }
    const backId = seriesStep(nowId, -1);
    if (!backId || !byId[backId]) { renderQueue(); return; }
    if (byId[backId].kind === 'm') {
      contQ = (byId[nowId]?.kind === 'm' && byId[nowId].masechet === byId[backId].masechet)
        ? [nowId, ...contQ.filter(x => x !== nowId)]
        : contFor(byId[backId]);
    } else {
      contQ = [];
    }
    nowFrom = 'back'; nowOrigin = 'series';
    load(byId[backId], true);
  }
  // ---------- לוח התור: מתנגן עכשיו · התור שלכם · ניגון רציף ----------
  const qRow = (x, src) => `<li class="qrow" data-id="${esc(x.id)}"><button class="qi${src === 'now' ? ' is-now' : ''}" ${src === 'now' ? '' : `data-q="${esc(x.id)}" data-src="${src}"`}><span class="cover sm">${cover(x, 120)}</span><span><b>${esc(npTitle(x))}</b><span>${esc(npSub(x))}${src === 'build' && x.date ? ' · ' + rel(x.date) : ''}</span></span></button>${src === 'now' || src === 'peek' ? '' :
    `<button class="ib qrm" data-rm="${esc(x.id)}" data-src="${src}" aria-label="הסרה: ${esc(fullName(x))}">${icon('x')}</button><button class="qh" data-src="${src}" aria-label="גרירה לשינוי מיקום (או חצים למעלה/למטה)">${icon('grip')}</button>`}</li>`;
  const CONT_SHOW = 40;
  function queueHTML() {
    const it = byId[nowId];
    const ctxM = it.kind === 'm' ? it.masechet : (contQ[0] && byId[contQ[0]].masechet);
    const sw = `<button class="switch-w" data-cont role="switch" aria-checked="${contOn}" aria-label="ניגון רציף"><span>${contOn ? 'פועל' : 'כבוי'}</span><span class="switch"><i></i></span></button>`;
    return `<li class="qsec"><h3>מתנגן עכשיו</h3><ol class="qlist">${qRow(it, 'now')}</ol></li>
      <li class="qsec"><div class="qsec-h"><h3>התור שלכם${userQ.length ? ` · ${userQ.length}` : ''}</h3>${userQ.length ? '<button class="lnk" data-clear>ניקוי</button>' : ''}</div>
        ${userQ.length ? `<ol class="qlist" data-ql="user">${userQ.map(id => qRow(byId[id], 'user')).join('')}</ol>` : '<p class="qempty">התור ריק. מה שתוסיפו יתנגן לפני הניגון הרציף.</p>'}
        <button class="btn-new" data-addq>${icon('plus')}הוספה לתור</button></li>
      <li class="qsec"><div class="qsec-h"><h3>ניגון רציף</h3>${sw}</div>
        <p class="qempty">${!contOn ? 'כבוי. אחרי התור שלכם הנגינה תיעצר.' : ctxM ? `ממשיך במסכת ${esc(ctxM)} לפי הסדר, ועוצר בסוף המסכת.` : 'פועל במשניות: אחרי כל משנה תתנגן המשנה הבאה בתור לפי\u00A0הסדר.'}</p>
        ${contOn && contQ.length ? `<ol class="qlist" data-ql="cont">${contQ.slice(0, CONT_SHOW).map(id => qRow(byId[id], 'cont')).join('')}</ol>${contQ.length > CONT_SHOW ? `<p class="qempty">ועוד ${nLessons(contQ.length - CONT_SHOW)} עד סוף המסכת</p>` : ''}` : ''}</li>`;
  }
  function upNext(n) { return [...userQ, ...(contOn ? contQ : [])].slice(0, n); }
  function syncNavBtns() {
    const pv = peekPrev(), nx = peekNext(false);
    const prevIt = pv && byId[pv.id], nextIt = nx && byId[nx.id];
    const prevLbl = prevIt ? `השיעור הקודם: ${fullName(prevIt)}` : 'אין שיעור קודם';
    const nextLbl = nextIt ? `השיעור הבא: ${fullName(nextIt)}` : 'אין שיעור הבא';
    for (const b of [$('#npPrev'), $('#barPrev'), $('#dockPrev')]) {
      b.disabled = !prevIt; b.setAttribute('aria-label', prevLbl); b.title = prevLbl;
    }
    for (const b of [$('#npNext'), $('#barNext'), $('#dockNext')]) {
      b.disabled = !nextIt; b.setAttribute('aria-label', nextLbl); b.title = nextLbl;
    }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('previoustrack', prevIt ? () => prev() : null);
        navigator.mediaSession.setActionHandler('nexttrack', nextIt ? () => next() : null);
      } catch {}
    }
  }
  function renderQueue() {
    if (!nowId) return;
    $('#npQueue').innerHTML = queueHTML();
    $('#dockQ').innerHTML = queueHTML();
    const nx = upNext(3);
    $('#dockQueue').innerHTML = nx.length ? `<ol class="qlist">${nx.map(id => qRow(byId[id], 'peek')).join('')}</ol>` : `<p class="src" style="margin:0;color:oklch(1 0 0 / .7)">אין עוד בתור</p>`;
    syncNavBtns();
    $('#npCont').setAttribute('aria-pressed', contOn);
  }
  // לחיצה על שיעור בתור: מנגן אותו, ומדלג על מה שלפניו באותו חלק (כמו ספוטיפיי)
  function jump(id, src) {
    const list = src === 'cont' ? contQ : userQ; const k = list.indexOf(id); if (k < 0 || !byId[id]) return;
    const prevCont = src === 'cont' ? [...contQ] : null;
    const prevUser = src === 'user' ? [...userQ] : null;
    list.splice(0, k + 1);
    pushHist({ id: nowId, origin: nowOrigin, via: src, prevCont, prevUser });
    nowFrom = src; nowOrigin = src === 'user' ? 'user' : 'series';
    load(byId[id], true);
  }
  function unqueue(id, src) {
    if (src !== 'cont') userQ = userQ.filter(x => x !== id);
    if (src === 'cont') contQ = contQ.filter(x => x !== id);
  }
  function playNext(id) {
    if (!nowId) return play(id);
    if (id === nowId) return; unqueue(id); userQ.unshift(id); renderQueue();
    toast(`יתנגן הבא: ${fullName(byId[id])}`);
  }
  // שיעור שכבר ממתין בניגון הרציף לא נכנס שוב לתור — רק הודעה (דניאל, 26.10)
  const inCont = id => contOn && contQ.includes(id);
  function addToQueue(id) {
    if (!nowId) return play(id);
    if (id === nowId) return; if (inCont(id)) return toast('כבר בתור'); unqueue(id); userQ.push(id); renderQueue();
    if (!building) toast(`נוסף לתור: ${fullName(byId[id])}`);
  }
  function setCont(on) {
    contOn = on; store.set('contOn', on);
    const it = byId[nowId];
    if (on && it && it.kind === 'm' && !contQ.length) contQ = contFor(it);
    renderQueue(); toast(on ? 'ניגון רציף פועל' : 'ניגון רציף כבוי');
  }
  // רשימות השמעה — נשמרות במכשיר (בלי הרשמה)
  let lists = store.get('lists', []);
  { const seen = new Set(); for (const l of lists) { let id = Number(l.at); if (!Number.isFinite(id) || id <= 0) id = Date.now(); while (seen.has(id)) id++; l.at = id; seen.add(id); } }
  const listBy = at => lists.find(l => String(l.at) === String(at));
  const saveLists = () => { store.set('lists', lists); sideList(); };
  function saveList(name, ids) {
    name = (name || '').trim() || `הרשימה שלי ${lists.length + 1}`;
    lists.unshift({ name, ids, at: Math.max(Date.now(), ...lists.map(l => l.at + 1)) }); saveLists();
    toast(`נשמרה הרשימה "${name}" · בספרייה`);
  }
  function saveToFav(id) {
    let fav = lists.find(l => l.fav);
    if (!fav) { fav = { name: 'השמורים שלי', ids: [], at: Date.now(), fav: true }; lists.unshift(fav); }
    if (!fav.ids.includes(id)) fav.ids.push(id);
    store.set('lists', lists); sideList(); toast(`נשמר ב"השמורים שלי"`);
  }
  function playList(at, k = 0) {
    const l = listBy(at); if (!l) return;
    const ids = l.ids.filter(id => byId[id]); if (!ids[k]) return;
    hist.length = 0; fromList = true;
    for (let i = 0; i < k; i++) pushHist({ id: ids[i], origin: 'user', via: 'user', prevCont: null, prevUser: null });
    userQ = ids.slice(k + 1);
    contQ = [];
    nowOrigin = 'user';
    if (ids[k] === nowId) { renderQueue(); if (audio.paused) toggle(); }
    else { nowFrom = 'direct'; load(byId[ids[k]], true); }
    if (!building) openNP();
  }
  // ניהול רשימה מהדף שלה: ניגון משיעור, הסרת שיעור, הוספה, שינוי שם, מחיקה
  document.addEventListener('click', e => {
    const box = e.target.closest('.view-in'); const at = box && $('[data-lat]', box)?.dataset.lat; if (!at) return;
    const l = listBy(at); if (!l) return;
    const rm = e.target.closest('[data-lrm]');
    if (rm) { e.stopPropagation(); l.ids = l.ids.filter(x => x !== rm.dataset.lrm); saveLists(); route(); toast('הוסר מהרשימה'); return; }
    if (e.target.closest('[data-ladd]')) { startBuild('list', l); return; }
    if (e.target.closest('[data-lren]')) { const n = prompt('שם הרשימה', l.name); if (n && n.trim()) { l.name = n.trim(); saveLists(); route(); } return; }
    if (e.target.closest('[data-ldel]')) { if (!confirm(`למחוק את הרשימה "${l.name}"?`)) return; lists = lists.filter(x => x !== l); saveLists(); toast('הרשימה נמחקה'); navigate('#/library'); return; }
    const row = e.target.closest('[data-lk]');
    if (row && !e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); playList(at, +row.dataset.lk); }
  }, true);
  for (const box of [$('#npQueue'), $('#dockQ'), $('#dockQueue')]) box.addEventListener('click', e => {
    if (e.target.closest('.qh')) return;
    const rm = e.target.closest('[data-rm]');
    if (rm) { if (building && building.target === 'queue' && building.ids.includes(rm.dataset.rm)) toggleAdd(rm.dataset.rm); else { unqueue(rm.dataset.rm, rm.dataset.src); renderQueue(); } return; }
    if (e.target.closest('[data-cont]')) { setCont(!contOn); return; }
    if (e.target.closest('[data-clear]')) { userQ = []; renderQueue(); toast('התור נוקה'); return; }
    const b = e.target.closest('[data-q]'); if (b) jump(b.dataset.q, b.dataset.src);
  });
  // גרירה — רק מהידית ≡ (עכבר ומגע), ובמקלדת: חצים על הידית
  let drag = null;
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('.qh'); if (!h) return;
    e.preventDefault();
    const row = h.closest('.qrow'), list = row.parentElement;
    drag = { row, list, src: h.dataset.src }; row.classList.add('dragging'); list.classList.add('is-sorting');
    try { h.setPointerCapture(e.pointerId); } catch {}
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    const y = e.clientY;
    for (const r of drag.list.children) {
      if (r === drag.row) continue;
      const b = r.getBoundingClientRect();
      if (y < b.top + b.height / 2) { if (drag.row.nextElementSibling !== r) drag.list.insertBefore(drag.row, r); return; }
    }
    if (drag.list.lastElementChild !== drag.row) drag.list.appendChild(drag.row);
  });
  // גם pointercancel — אחרת שורה נשארת "תלויה" באמצע גרירה כשהדפדפן לוקח את המגע
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => {
    if (!drag) return;
    const ids = [...drag.list.children].map(r => r.dataset.id);
    const src = drag.src;
    if (src === 'user') userQ = ids; else if (src === 'cont') contQ = [...ids, ...contQ.slice(ids.length)]; else if (src === 'build' && building) building.ids = ids;
    drag.row.classList.remove('dragging'); drag = null;
    if (src === 'build') { if (building) buildPanel(); } else renderQueue();
  });
  document.addEventListener('keydown', e => {
    const h = e.target.closest && e.target.closest('.qh'); if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    // build = הרשימה שבבנייה (לוח הצד) — לא נוגעים בתור
    const src = h.dataset.src, id = h.closest('.qrow').dataset.id;
    const list = src === 'build' ? (building ? building.ids : []) : src === 'cont' ? contQ : userQ, k = list.indexOf(id), to = k + (e.key === 'ArrowUp' ? -1 : 1);
    if (k < 0 || to < 0 || to >= list.length) return;
    list.splice(k, 1); list.splice(to, 0, id);
    if (src === 'build') buildPanel(); else renderQueue();
    const scope = src === 'build' ? '#dockB' : h.closest('#npQueue') ? '#npQueue' : '#dockQ';
    const again = $(`${scope} .qrow[data-id="${CSS.escape(id)}"] .qh`); if (again) again.focus();
  });

  document.addEventListener('click', e => { const a = e.target.closest('[data-list]'); if (!a) return; e.preventDefault(); playList(a.dataset.list); });

  // ---------- בניית רשימה: "הוספת שיעורים" → האתר עם + ליד כל שיעור, והרשימה נבנית בלוח בצד ----------
  function buildBar() {
    const n = building.ids.length;
    if (building.target === 'queue') return `<div class="buildbar"><span><b>מוסיפים לתור</b> · ${n === 1 ? 'נוסף שיעור אחד' : n ? `נוספו ${nLessons(n)}` : 'לחצו + ליד שיעור'}</span>
      <button class="lnk show-mob" data-bopen>לתור</button><button class="btn-save" data-bsave>סיום</button></div>`;
    return `<div class="buildbar"><span><b>${esc(building.name || 'רשימה חדשה')}</b>${n && isMob() ? '' : ` · ${n ? nLessons(n) : 'עוד ריקה'}`}</span>
      ${n ? `<button class="lnk show-mob" data-bopen>הרשימה (${n})</button>` : ''}<button class="btn-save" data-bsave ${n ? '' : 'disabled'}>${isMob() ? 'שמירה' : 'סיום ושמירה'}</button>
      <button class="ib bx" data-bcancel aria-label="יציאה בלי לשמור" title="ביטול">${icon('x')}</button></div>`;
  }
  function buildPanel() {
    const its = building.ids.map(id => byId[id]).filter(Boolean);
    $('#dockB').innerHTML = `<input class="bname" id="bName" dir="auto" value="${esc(building.name)}" placeholder="שם הרשימה, למשל: לנסיעה" aria-label="שם הרשימה">
      <p class="bhint">${its.length ? nLessons(its.length) : `חפשו שיעורים${isMob() ? '' : ' מימין'} ולחצו על + לידם. הם יופיעו\u00A0כאן.`}</p>
      <div class="blist">${its.map(x => qRow(x, 'build')).join('')}</div>
      <div class="bact"><button class="btn-save" data-bsave ${its.length ? '' : 'disabled'}>שמירת הרשימה</button><button class="lnk" data-bcancel>ביטול</button></div>`;
    const bar = $('.buildbar'); if (bar) bar.outerHTML = buildBar();
  }
  function startBuild(target = 'list', edit = null) {
    if (np.classList.contains('is-open')) { shutNP(); popOverlay('np'); } // מהנגן המלא — סוגרים אותו כדי שהחיפוש ייראה
    building = edit ? { name: edit.name, ids: [...edit.ids], target, at: edit.at } : { name: '', ids: [], target }; document.body.classList.add('building');
    if (!isMob()) openDock(target === 'queue' && nowId ? 'queue' : 'build');
    else minDock();
    buildPanel();
    if (normHash(location.hash) === '#/search') route(); else navigate('#/search');
  }
  function endBuild(save) {
    const b = building; building = null; document.body.classList.remove('building');
    if (b.target === 'queue') { if (nowId) openDock('queue'); if (b.ids.length) toast(`${b.ids.length === 1 ? 'נוסף שיעור אחד' : `נוספו ${nLessons(b.ids.length)}`} לתור`); route(); return; }
    const l = b.at && listBy(b.at);
    if (save && l) { l.ids = b.ids; l.name = (b.name || '').trim() || l.name; saveLists(); toast('הרשימה עודכנה'); }
    else if (save && b.ids.length) saveList(b.name, b.ids);
    minDock(); // הלוח נפתח רק מלחיצה
    // שמירה וגם ביטול (X) חוזרים לדף הרשימות — או לרשימה שהוסיפו אליה (דניאל, 30.10)
    const to = l ? `#/l/${l.at}` : '#/library';
    if (normHash(location.hash) === to) route(); else navigate(to);
  }
  function toggleAdd(id) {
    if (!building) return;
    const k = building.ids.indexOf(id);
    if (building.target === 'queue' && k < 0 && nowId && (id === nowId || inCont(id))) { toast(id === nowId ? 'מתנגן עכשיו' : 'כבר בתור'); return; }
    if (k >= 0) building.ids.splice(k, 1); else building.ids.push(id);
    if (building.target === 'queue') { // ישר לתור, בסדר ההוספה
      if (k >= 0) { unqueue(id); renderQueue(); }
      else if (!nowId) { play(id); building.ids = [id]; }
      else addToQueue(id);
      if (nowId && !isMob()) openDock('queue');
    }
    const on = k < 0;
    $$(`[data-addl="${CSS.escape(id)}"]`).forEach(b => { b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); b.innerHTML = icon(on ? 'check' : 'plus'); });
    buildPanel();
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-newlist]')) { e.preventDefault(); startBuild(); return; }
    if (e.target.closest('[data-addq]')) { e.preventDefault(); startBuild('queue'); return; }
    const ad = e.target.closest('[data-addl]'); if (ad) { e.preventDefault(); e.stopPropagation(); toggleAdd(ad.dataset.addl); return; }
    const rm = e.target.closest('#dockB [data-rm]'); if (rm) { toggleAdd(rm.dataset.rm); return; }
    if (e.target.closest('[data-bsave]')) { endBuild(true); return; }
    if (e.target.closest('[data-bcancel]')) { const was = building.at ? listBy(building.at)?.ids.join() : ''; if (building.target !== 'queue' && building.ids.join() !== was && building.ids.length && !confirm('לצאת בלי לשמור את הרשימה?')) return; endBuild(false); return; }
    if (e.target.closest('[data-bopen]')) { openDock('build'); return; }
  }, true);
  document.addEventListener('input', e => { if (e.target.id === 'bName' && building) { building.name = e.target.value; const b = $('.buildbar b'); if (b) b.textContent = building.name || 'רשימה חדשה'; } });

  // מאזין אחד גם בזמן הטעינה. לחיצה חוזרת מחליפה את הבקשה הממתינה.
  let pendingAction = 0;
  function whenCommunityReady(action) {
    const seq = ++pendingAction;
    const hash = location.hash;
    if (window.ShiurimLesson && window.ShiurimCommunity && !extrasLoading) return action();
    loadExtras().then(ok => {
      if (ok && seq === pendingAction && location.hash === hash) action();
    });
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-comments], [data-more], [data-feedback]');
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    const id = t.dataset.more || t.dataset.comments || nowId;
    whenCommunityReady(() => {
      if (t.dataset.more) {
        if (t.isConnected) window.ShiurimLesson.openMenu(id, t);
      } else window.ShiurimLesson.openComments(id);
    });
  }, true);

  // האזור האישי (עדכונים, תגובות, פניות ויצירת קשר) — כפתור פרופיל אחד, כמו ביוטיוב (19.12.2026)
  $('#inboxOpen')?.addEventListener('click', () => navigate('#/inbox'));

  // אחרי תקלת טעינה play() לבדו לא עושה כלום — טוענים את הקובץ מחדש וממשיכים מאותו מקום
  function toggle() {
    if (!nowId) return;
    if (audio.error) { loadAudio(byId[nowId], true, audioLoadedId === nowId ? audio.currentTime : pendingSeek); return; }
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
  }
  function skip(s) {
    if (!nowId || audioLoadedId !== nowId || !isFinite(audio.duration) || !audio.duration) return;
    pendingSeek = null;
    audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + s));
  }
  const isOn = () => !audio.paused && !audio.error;
  const btnLbl = (it, on) => !it ? 'האזנה' : on ? `השהיה: ${fullName(it)}` : playLbl(it);
  function setPlayIcons() {
    const on = isOn(), lbl = btnLbl(byId[nowId], on);
    for (const b of [$('#barPlay'), $('#npPlay'), $('#dockPlay')]) { b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', lbl); }
    np.classList.toggle('is-paused', !on);
    syncPlayBtns();
  }
  // כפתורי נגן בדפים (השלט של מסכת/פרשה, להאזנה, קיצורים): של השיעור שמתנגן עכשיו — השהיה; כל השאר — נגן
  function syncPlayBtns() {
    const on = isOn();
    for (const b of $$('[data-play]')) {
      const u = b.querySelector(':scope > svg > use'); if (!u || !/^#i-(play|pause)$/.test(u.getAttribute('href'))) continue;
      const me = on && b.dataset.play === nowId;
      u.setAttribute('href', me ? '#i-pause' : '#i-play');
      if (b.hasAttribute('aria-label') && !b.classList.contains('ep')) b.setAttribute('aria-label', btnLbl(byId[b.dataset.play], me));
    }
  }
  function setLoading(on) {
    for (const b of [$('#barPlay'), $('#npPlay'), $('#dockPlay')]) {
      b.classList.toggle('is-loading', on);
      b.setAttribute('aria-busy', on ? 'true' : 'false');
    }
  }
  audio.addEventListener('play', setPlayIcons); audio.addEventListener('pause', setPlayIcons);
  audio.addEventListener('waiting', () => { if (!audio.paused) setLoading(true); });
  for (const ev of ['playing', 'canplay', 'pause', 'ended']) audio.addEventListener(ev, () => setLoading(false));
  audio.addEventListener('error', () => {
    if (audio.error && audio.error.code === 1) return; // MEDIA_ERR_ABORTED במעבר מהיר בין שיעורים
    saveProg(); audio.pause(); // אחרי תקלה הדפדפן נשאר "מנגן" — בלי זה הכפתור מראה השהיה
    setLoading(false); setPlayIcons();
    if (nowId && audio.getAttribute('src')) toast('השמע לא נטען כרגע. בדקו את החיבור לרשת ונסו שוב');
  });
  audio.addEventListener('loadedmetadata', () => {
    audioLoadedId = nowId;
    audio.playbackRate = speed;
    if (pendingSeek != null && isFinite(audio.duration) && audio.duration > 0) {
      const t = Math.min(pendingSeek, Math.max(0, audio.duration - 1));
      pendingSeek = null;
      try { audio.currentTime = t; } catch {}
    }
    updTime();
  });
  audio.addEventListener('ended', () => {
    if (loopOn) { pendingSeek = null; audio.currentTime = 0; audio.play().catch(() => {}); return; }
    if (nowId && isFinite(audio.duration) && audio.duration > 0) {
      prog[nowId] = [audio.duration, audio.duration, Date.now()]; store.set('prog', prog);
    }
    next(true); // אם אין הבא — השיעור נשאר טעון, ואפשר להפעיל אותו שוב מההתחלה
  });
  let lastSave = 0;
  function updTime() {
    const ready = !!(nowId && audioLoadedId === nowId && isFinite(audio.duration) && audio.duration > 0);
    const d = ready ? audio.duration : 0, t = ready ? audio.currentTime : 0, pct = d ? t / d * 100 : 0;
    $('#barProg').style.width = pct + '%';
    for (const [s, c, du] of [[$('#barSeek'), $('#barCur'), $('#barDur')], [$('#npSeek'), $('#npCur'), $('#npDur')], [$('#dockSeek'), $('#dockCur'), $('#dockDur')]]) {
      if (!s.matches(':active')) { s.value = pct * 10; s.style.setProperty('--p', pct + '%'); }
      c.textContent = d ? fmt(t) : '–:––'; du.textContent = d ? '-' + fmt(d - t) : '–:––';
    }
    if (Date.now() - lastSave > 4000 && d && !audio.paused) saveProg();
  }
  // שמירת המקום: תוך כדי ניגון כל 4 שניות, וגם בהשהיה, בקפיצה, וכשיוצאים מהאפליקציה/מהלשונית
  function saveProg() {
    const d = audio.duration, t = audio.currentTime;
    if (!nowId || audioLoadedId !== nowId || !d || !isFinite(d)) return; // באמצע החלפת שיעור אין עדיין אורך — לא שומרים
    lastSave = Date.now(); prog[nowId] = [t, d, Date.now()]; store.set('prog', prog);
  }
  for (const ev of ['timeupdate', 'seeked', 'emptied']) audio.addEventListener(ev, updTime);
  audio.addEventListener('pause', saveProg); audio.addEventListener('seeked', saveProg);
  addEventListener('pagehide', saveProg);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveProg(); });
  for (const s of [$('#barSeek'), $('#npSeek'), $('#dockSeek')]) s.addEventListener('input', () => { pendingSeek = null; s.style.setProperty('--p', s.value / 10 + '%'); if (audio.duration) audio.currentTime = s.value / 1000 * audio.duration; });
  for (const k of ['bar', 'np', 'dock']) {
    $(`#${k}Play`).addEventListener('click', toggle);
    $(`#${k}Back`).addEventListener('click', () => skip(-15)); $(`#${k}Fwd`).addEventListener('click', () => skip(15));
    $(`#${k}Prev`).addEventListener('click', prev); $(`#${k}Next`).addEventListener('click', () => next());
  }

  // ---------- נייד: שני מצבים — סרגל ⇄ נגן מלא. מחשב: סרגל + לוח בצד מלחיצה + מסך מלא ----------
  const dock = $('#dock');
  const isMob = () => !matchMedia('(min-width:1024px)').matches;
  // mode: 'now' = מתנגן עכשיו · 'queue' = התור ורשימות
  function openDock(mode = 'now') {
    if (isMob() && mode !== 'build') { openNP(mode === 'queue' ? 'queue' : null); return; } // בנייד אין לוח ביניים
    if (building && mode === 'now') mode = building.target === 'queue' && nowId ? 'queue' : 'build';
    if (building && building.target === 'queue' && mode === 'build') mode = 'queue';
    if (!nowId && mode !== 'build') return;
    dock.classList.toggle('mode-queue', mode === 'queue');
    dock.classList.toggle('mode-build', mode === 'build');
    $('#dockFrom').textContent = mode === 'build' ? 'רשימה חדשה' : mode === 'queue' ? 'התור' : 'מתנגן עכשיו';
    syncBarBtns(mode);
    if (!dock.hidden && !dock.classList.contains('is-enter')) return;
    dock.hidden = false; document.body.classList.add('dock-open');
    if (isMob()) { dock.classList.add('is-enter'); requestAnimationFrame(() => requestAnimationFrame(() => dock.classList.remove('is-enter'))); }
  }
  function minDock() {
    document.body.classList.remove('dock-open'); syncBarBtns(null);
    if (isMob()) { dock.classList.add('is-enter'); setTimeout(() => { if (!document.body.classList.contains('dock-open')) { dock.hidden = true; dock.classList.remove('is-enter'); } }, 450); }
    else dock.hidden = true;
  }
  const dockMode = () => dock.hidden ? null : dock.classList.contains('mode-build') ? 'build' : dock.classList.contains('mode-queue') ? 'queue' : 'now';
  function syncBarBtns(mode) { $('#barPanel').setAttribute('aria-pressed', mode === 'now'); $('#barQueue').setAttribute('aria-pressed', mode === 'queue'); }
  // שלושה כפתורים, שלוש פעולות שונות: לוח "מתנגן עכשיו" · לוח "התור" · מסך מלא
  $('#barPanel').addEventListener('click', () => dockMode() === 'now' ? minDock() : openDock('now'));
  $('#barQueue').addEventListener('click', () => dockMode() === 'queue' ? minDock() : openDock('queue'));
  $('#dockMin').addEventListener('click', minDock);
  $('#dockExpand').addEventListener('click', () => openNP(dockMode() === 'queue' ? 'queue' : null));
  $('#dockCover').addEventListener('click', () => openNP());
  $('#dockCover').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNP(); } });
  $$('#dock [data-full]').forEach(b => b.addEventListener('click', () => b.dataset.full === 'queue' && !isMob() ? openDock('queue') : openNP(b.dataset.full)));
  // נייד: גרירה — למעלה למסך מלא, למטה לסרגל
  let dragY = null;
  for (const h of [$('#dockGrab'), $('.dock-head')]) h.addEventListener('pointerdown', e => { if (!isMob() || e.target.closest('button')) return; dragY = e.clientY; dock.classList.add('is-drag'); h.setPointerCapture(e.pointerId); });
  document.addEventListener('pointermove', e => { if (dragY == null) return; dock.style.setProperty('--drag', Math.max(-120, e.clientY - dragY) + 'px'); });
  const dockDrop = e => {
    if (dragY == null) return; const dy = e.clientY - dragY; dragY = null;
    dock.classList.remove('is-drag'); dock.style.removeProperty('--drag');
    if (e.type === 'pointercancel') return; // הדפדפן לקח את המגע — חוזרים למקום, בלי לפתוח/לסגור
    if (dy < -50) openNP(); else if (dy > 90) minDock();
  };
  document.addEventListener('pointerup', dockDrop); document.addEventListener('pointercancel', dockDrop);
  for (const b of [$('#barSpeed'), $('#npSpeed')]) b.addEventListener('click', () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; audio.defaultPlaybackRate = audio.playbackRate = speed;
    store.set('speed', speed); showSpeed();
  });
  function showSpeed() { $('#barSpeed span').textContent = $('#npSpeed .spd').textContent = speed + '×'; }
  if (!SPEEDS.includes(speed)) speed = 1;
  showSpeed(); // המהירות מהביקור הקודם
  // "חזור" (בטלפון) סוגר קודם את הנגן המלא, והלחיצה הבאה חוזרת בדפים (דניאל, 26.10):
  // פתיחה מוסיפה רשומת שכבה להיסטוריה; סגירה בכל דרך אחרת מורידה אותה.
  function openNP(pane) {
    pushOverlay('np', shutNP);
    np.hidden = false; npWant = true;
    setPane(pane || null);
    document.body.style.overflow = 'hidden';
    if (isMob()) { morphBegin(true); morphAt(mo.p); morphTo(1); return; }
    requestAnimationFrame(() => { if (npWant) np.classList.add('is-open'); });
  }
  let npWant = false;
  function shutNP() {
    npWant = false; document.body.style.overflow = '';
    if (isMob() && !np.hidden) { if (mo && mo.to === 0) return; morphBegin(true); morphTo(0); return; }
    np.classList.remove('is-open'); setTimeout(() => { if (!np.classList.contains('is-open')) np.hidden = true; }, 520);
  }

  // ---------- נייד: הנגן נפתח מתוך הסרגל (כמו אפל מיוזיק, דניאל 27.10) ----------
  // מצב אחד, p: 0 = הסרגל הקטן · 1 = נגן מלא. הגיליון עולה מגובה הסרגל, הכריכה גדלה מהתמונה הקטנה שבסרגל,
  // הרקע ואחריו הפקדים מופיעים בהדרגה. אותו p משמש לגרירה ולסגירה בגרירה — אפשר לעצור באמצע ולחזור.
  // נגיעה (פתיחה, חץ, "חזור") — slide: גיליון אטום שעולה ישר מתחתית המסך, כמו יוטיוב מיוזיק (דניאל, 27.10):
  // ככה רואים שזה גיליון שאפשר למשוך בחזרה למטה.
  const MORPH_COVER = !!(window.CSS && CSS.supports('translate', '1px') && CSS.supports('scale', '1')); // אייפון ישן: בלי הכריכה המעופפת
  const clamp01 = v => Math.min(1, Math.max(0, v)), lerp = (a, b, t) => a + (b - a) * t;
  // עקומת הגיליון של iOS — cubic-bezier(0.32, 0.72, 0, 1)
  const sheetEase = (() => {
    const B = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
    return x => { let lo = 0, hi = 1, t = x; for (let i = 0; i < 24; i++) { const v = B(0.32, 0, t); if (Math.abs(v - x) < 1e-4) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; } return B(0.72, 1, t); };
  })();
  let mo = null; // { p, to, top, c, slide, raf }
  // מודד מחדש בכל התחלה (גם באמצע מעבר) — ממשיך מאותו p ובאותו סוג תנועה
  function morphBegin(slide = false) {
    const cov = $('#npCover'), art = $('#barArt');
    if (mo) cancelAnimationFrame(mo.raf);
    const p = mo ? mo.p : np.classList.contains('is-open') ? 1 : 0;
    if (mo) slide = mo.slide;
    np.hidden = false; np.classList.add('is-morph');
    cov.style.translate = cov.style.scale = cov.style.borderRadius = '';
    const b = !bar.hidden && bar.getBoundingClientRect(), hasBar = !!(b && b.height);
    const n = np.getBoundingClientRect(), c = cov.getBoundingClientRect(), a = hasBar && art.getBoundingClientRect();
    mo = { p, p0: p, to: null, slide, top: hasBar && !slide ? b.top : innerHeight,
      c: !slide && MORPH_COVER && a && a.width && c.width ? { w: c.width, cx: c.left + c.width / 2 - n.left, cy: c.top + c.height / 2 - n.top, tw: a.width, tx: a.left + a.width / 2, ty: a.top + a.height / 2 } : null };
    art.style.visibility = mo.c ? 'hidden' : '';
  }
  function morphAt(p) {
    mo.p = p;
    const t = (1 - p) * mo.top;
    np.style.transform = `translateY(${t}px)`;
    if (mo.slide) return; // הגיליון כולו, אטום, עולה כמו שהוא
    np.style.setProperty('--bgo', clamp01(p / 0.35));
    np.style.setProperty('--fo', clamp01((p - 0.3) / 0.45));
    bar.style.opacity = 1 - clamp01(p / 0.3);
    const c = mo.c; if (!c) return;
    const cov = $('#npCover'), sc = lerp(c.tw, c.w, p) / c.w;
    cov.style.translate = `${lerp(c.tx, c.cx, p) - c.cx}px ${lerp(c.ty, c.cy, p) - (t + c.cy)}px`;
    cov.style.scale = sc;
    cov.style.borderRadius = lerp(6, 12, clamp01(p)) / sc + 'px';
  }
  function morphTo(to, done) {
    const from = mo.p, t0 = performance.now();
    const dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500 * Math.max(0.5, Math.min(1, Math.abs(to - from)));
    mo.to = to;
    const step = now => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1;
      morphAt(lerp(from, to, sheetEase(k)));
      if (k < 1) { mo.raf = requestAnimationFrame(step); return; }
      morphEnd(to === 1); done && done();
    };
    mo.raf = requestAnimationFrame(step);
  }
  function morphEnd(open) {
    const cov = $('#npCover');
    mo = null;
    np.classList.remove('is-morph'); np.classList.toggle('is-open', open);
    np.style.transform = ''; np.style.removeProperty('--bgo'); np.style.removeProperty('--fo');
    bar.style.opacity = ''; $('#barArt').style.visibility = '';
    cov.style.translate = cov.style.scale = cov.style.borderRadius = '';
    if (!open) np.hidden = true;
  }
  function closeNP() { shutNP(); popOverlay('np'); }
  // pane: 'text' / 'queue' / null (נייד: null = כריכה; מחשב: הלוח תמיד פתוח, ברירת מחדל טקסט)
  let pane = null;
  let bartOn = store.get('bartOn', false);
  // מדרגות קבועות של גודל הכתב; 1 = הגודל הרגיל, כך שתמיד אפשר לחזור אליו בדיוק
  const TEXT_SIZES = [0.85, 0.92, 1, 1.1, 1.2, 1.32, 1.45];
  let sizeIdx = TEXT_SIZES.indexOf(store.get('textSize', 1));
  if (sizeIdx < 0) sizeIdx = TEXT_SIZES.indexOf(1);
  function applyTextSize() {
    const s = TEXT_SIZES[sizeIdx];
    store.set('textSize', s); document.documentElement.style.setProperty('--read-scale', s);
    const dn = $('#fontDown'), up = $('#fontUp');
    if (dn) dn.disabled = sizeIdx === 0;
    if (up) up.disabled = sizeIdx === TEXT_SIZES.length - 1;
  }
  applyTextSize();
  function syncReadBar() {
    const rb = $('#npReadBar'); if (!rb) return;
    const it = byId[nowId];
    const shown = pane || 'text';
    rb.hidden = !it || it.kind !== 'm' || shown !== 'text';
  }
  function setPane(p) {
    pane = p;
    const shown = p || 'text';
    np.classList.toggle('panel-open', !!p);
    $$('.np-tabs [role=tab]').forEach(t => t.setAttribute('aria-selected', t.dataset.pane === shown));
    $$('.np-pane').forEach(x => { x.hidden = x.dataset.pane !== shown; });
    $('#npTextBtn').setAttribute('aria-pressed', p === 'text'); $('#npQueueBtn').setAttribute('aria-pressed', p === 'queue');
    syncReadBar();
  }
  $('#bartToggle')?.addEventListener('click', () => {
    bartOn = !bartOn; store.set('bartOn', bartOn);
    $('#bartToggle').setAttribute('aria-pressed', bartOn);
    const it = byId[nowId]; if (!it || it.kind !== 'm') return;
    if (bartOn) fillBart(it); else $$('#npText .bart-slot').forEach(s => { s.innerHTML = ''; });
  });
  $('#fontDown')?.addEventListener('click', () => { if (sizeIdx > 0) { sizeIdx--; applyTextSize(); } });
  $('#fontUp')?.addEventListener('click', () => { if (sizeIdx < TEXT_SIZES.length - 1) { sizeIdx++; applyTextSize(); } });
  $('#barOpen').addEventListener('click', () => (isMob() ? openNP() : dockMode() === 'now' ? minDock() : openDock('now'))); // נייד: ישר לנגן המלא · מחשב: הכריכה פותחת/סוגרת את הלוח
  $('#barExpand').addEventListener('click', () => openNP());
  // הורדה: שמירה כקובץ עם שם קריא; אם הדפדפן חוסם (הרשאות הדלי) — פותח את הקובץ בלשונית חדשה
  async function download(btn) {
    const lbl = btn.querySelector('span'); if (!nowId || btn.classList.contains('is-busy')) return;
    btn.classList.add('is-busy'); lbl.textContent = 'מוריד…';
    await saveFile(nowId);
    btn.classList.remove('is-busy'); lbl.textContent = 'הורדה';
  }
  async function saveFile(id) {
    const it = byId[id]; if (!it) return;
    try {
      const r = await fetch(it.url); if (!r.ok) throw new Error(r.status);
      const blob = await r.blob(), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `${fullName(it).replace(/[\\/:*?"<>|]/g, '')}.${(it.id.match(/\.(m4a|mp3)$/i) || [, 'm4a'])[1].toLowerCase()}`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('השיעור נשמר בהורדות');
    } catch { window.open(it.url, '_blank', 'noopener'); toast('הקובץ נפתח בלשונית חדשה. שם אפשר לשמור'); }
  }
  $('#npDownload').addEventListener('click', e => download(e.currentTarget));
  $('#dock [data-act=download]').addEventListener('click', e => download(e.currentTarget));
  $('#dock [data-act=share]').addEventListener('click', () => $('#npShare').click());
  // חזרה על השיעור (לופ) — מתג בסרגל ובלוח
  let loopOn = false;
  function setLoop(on) {
    loopOn = on;
    for (const b of $$('[data-loop]')) { b.setAttribute('aria-pressed', on); const l = b.querySelector('span'); if (l) l.textContent = on ? 'חזרה: פועל' : 'חזרה'; }
    toast(on ? 'השיעור יתנגן שוב בסיום' : 'חזרה על השיעור כבויה');
  }
  $$('[data-loop]').forEach(b => b.addEventListener('click', () => setLoop(!loopOn)));
  // לימוד עם טקסט — נגן מלא, לשונית הטקסט
  $('#dock [data-act=study]').addEventListener('click', () => openNP('text'));
  $('#npCont').addEventListener('click', () => setCont(!contOn));
  $('#npClose').addEventListener('click', closeNP);
  $('#npMini').addEventListener('click', () => setPane(null));
  for (const b of [$('#npTextBtn'), $('#npQueueBtn'), ...$$('.np-tabs [role=tab]')]) b.addEventListener('click', () => setPane(pane === b.dataset.pane && !b.matches('[role=tab]') ? null : b.dataset.pane));
  $('#npShare').addEventListener('click', () => {
    const it = byId[nowId]; const url = location.origin + location.pathname + seriesHref(it);
    (navigator.share ? navigator.share({ title: fullName(it), url }) : navigator.clipboard.writeText(url).then(() => toast('הקישור הועתק'))).catch(() => {});
  });

  // ---------- נייד: מגע כמו ספוטיפיי / אפל מיוזיק (דניאל, 15.10) ----------
  // שני מצבים בלבד: סרגל קטן ⇄ נגן מלא. הנגן עוקב אחרי האצבע; ההחלטה בשחרור לפי מרחק *או* מהירות.
  // עקומה ומשך כמו גיליון של iOS (Vaul): cubic-bezier(0.32, 0.72, 0, 1), 500ms.
  const SHEET = 'transform .5s cubic-bezier(0.32, 0.72, 0, 1)';
  const buzz = () => { try { navigator.vibrate && navigator.vibrate(8); } catch {} };
  document.addEventListener('touchstart', () => {}, { passive: true }); // בלי זה ספארי לא מראה :active — כפתור לא "נלחץ" מתחת לאצבע
  // מחווה אחת: נועלת כיוון אחרי 8px, מודדת מהירות מ-5 הנקודות האחרונות, ומבטלת את הקליק שאחרי גרירה
  function gesture(el, { ok = () => true, start, move, end }) {
    let s = null;
    el.addEventListener('pointerdown', e => {
      if (!isMob() || (e.pointerType === 'mouse' && e.button !== 0) || !ok(e)) return;
      s = { x: e.clientX, y: e.clientY, id: e.pointerId, lock: null, pts: [[performance.now(), 0, 0]] };
    });
    el.addEventListener('pointermove', e => {
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.lock) {
        if (Math.hypot(dx, dy) < 8) return;
        s.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (start(s.lock, dx, dy) === false) { s = null; return; }
        try { el.setPointerCapture(e.pointerId); } catch {}
      }
      s.pts.push([performance.now(), dx, dy]); if (s.pts.length > 5) s.pts.shift();
      move(s.lock, dx, dy);
    });
    const fin = e => {
      if (!s || e.pointerId !== s.id) return;
      const g = s; s = null; if (!g.lock) return;
      const a = g.pts[0], b = g.pts[g.pts.length - 1], dt = Math.max(16, b[0] - a[0]);
      el._dragged = true; setTimeout(() => { el._dragged = false; }, 0);
      end(g.lock, b[1], b[2], (b[1] - a[1]) / dt, (b[2] - a[2]) / dt, e.type === 'pointercancel');
    };
    el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
    el.addEventListener('click', e => { if (el._dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  // מעבר עם העקומה של הגיליון, ואז ניקוי (מבטל מעבר קודם כדי שמחווה מהירה לא תשבור את התנועה)
  function cancelSettle(el) {
    if (el && el._cancelSettle) { el._cancelSettle(); el._cancelSettle = null; }
  }
  function settle(el, prop, value, after) {
    cancelSettle(el);
    el.style.transition = prop === 'transform' ? SHEET : `${prop} .5s cubic-bezier(0.32, 0.72, 0, 1)`;
    let done = false, timer = null, raf = null;
    const cleanup = () => {
      el.removeEventListener('transitionend', onEnd);
      if (timer) { clearTimeout(timer); timer = null; }
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      if (el._cancelSettle === cancel) el._cancelSettle = null;
    };
    const cancel = () => { if (done) return; done = true; cleanup(); el.style.transition = ''; };
    const fin = () => { if (done) return; done = true; cleanup(); el.style.transition = ''; after && after(); };
    // רק סוף המעבר של האלמנט עצמו — מעבר של כפתור/כריכה בפנים "מבעבע" למעלה וסגר את התנועה באמצע
    const onEnd = e => { if (e.target === el) fin(); };
    el._cancelSettle = cancel;
    el.addEventListener('transitionend', onEnd);
    timer = setTimeout(fin, 600);
    raf = requestAnimationFrame(() => { raf = null; if (done) return; if (prop === 'transform') el.style.transform = value; else el.style.setProperty(prop, value); });
  }
  const noDrag = t => t.closest('button, a, input, .np-panel, .np-tools, .np-ctl');
  const forward = dx => dx < 0; // בעברית "קדימה" זה שמאלה — החלקה שמאלה = השיעור הבא
  // אין שיעור בכיוון ההחלקה: ההחלקה "נמתחת" וחוזרת, במקום לעוף החוצה ולחזור בלי שינוי
  const blockedSwipe = dx => forward(dx) ? !peekNext(false) : !peekPrev();
  const pull = dx => blockedSwipe(dx) ? dx * 0.25 : dx;

  // 1) הסרגל: החלקה למעלה פותחת את הנגן צמוד לאצבע · החלקה הצידה מחליפה שיעור · נגיעה פותחת
  const barNow = $('#barOpen');
  gesture(bar, {
    ok: e => !e.target.closest('.bar-ctl, .bar-end'),
    start(lock, dx, dy) {
      if (lock === 'y') { if (dy > 0) return false; setPane(null); morphBegin(); morphAt(mo.p); return; }
      cancelSettle(barNow);
      barNow.classList.add('is-drag');
    },
    move(lock, dx, dy) {
      if (lock === 'y') morphAt(clamp01(mo.p0 - dy / mo.top));
      else barNow.style.setProperty('--sx', pull(dx) + 'px');
    },
    end(lock, dx, dy, vx, vy, cancelled) {
      if (lock === 'y') {
        const open = !cancelled && (-dy > innerHeight * 0.2 || vy < -0.45);
        // כמו פתיחה בנגיעה: רשומה בהיסטוריה, כדי ש"חזור" בטלפון יסגור את הנגן ולא ייצא מהאתר
        if (open) { buzz(); pushOverlay('np', shutNP); npWant = true; document.body.style.overflow = 'hidden'; morphTo(1); }
        else morphTo(0);
        return;
      }
      barNow.classList.remove('is-drag');
      const go = !cancelled && (Math.abs(dx) > 70 || Math.abs(vx) > 0.45) && !blockedSwipe(dx);
      if (!go) { settle(barNow, '--sx', '0px'); return; }
      const fwd = forward(dx); buzz();
      settle(barNow, '--sx', (fwd ? -1 : 1) * innerWidth * 0.6 + 'px', () => {
        fwd ? next() : prev();
        barNow.style.setProperty('--sx', (fwd ? 1 : -1) * innerWidth * 0.6 + 'px');
        void barNow.offsetWidth;
        settle(barNow, '--sx', '0px');
      });
    },
  });

  // 2) הנגן המלא: גרירה למטה סוגרת (עוקב אחרי האצבע, מעלה — התנגדות) · הכריכה: הצידה מחליפה שיעור
  gesture(np, {
    ok: e => !noDrag(e.target) && np.classList.contains('is-open'),
    start(lock) { if (lock !== 'y') return false; morphBegin(); },
    move(lock, dx, dy) { morphAt(mo.p0 - (dy > 0 ? dy : dy * 0.12) / mo.top); }, // הגיליון צמוד לאצבע; למעלה — התנגדות
    end(lock, dx, dy, vx, vy, cancelled) {
      if (!cancelled && (dy > innerHeight * 0.22 || vy > 0.45)) {
        buzz(); npWant = false; document.body.style.overflow = '';
        morphTo(0, () => { popOverlay('np'); });
      } else morphTo(1);
    },
  });
  const npCov = $('#npCover');
  gesture(npCov, {
    ok: () => np.classList.contains('is-open'),
    start(lock) { if (lock !== 'x') return false; cancelSettle(npCov); npCov.classList.add('is-drag'); },
    move(lock, dx) { npCov.style.setProperty('--sx', pull(dx) + 'px'); npCov.style.opacity = String(1 - Math.min(0.5, Math.abs(pull(dx)) / innerWidth)); },
    end(lock, dx, dy, vx, vy, cancelled) {
      npCov.classList.remove('is-drag');
      const go = !cancelled && (Math.abs(dx) > innerWidth * 0.25 || Math.abs(vx) > 0.45) && !blockedSwipe(dx);
      if (!go) { npCov.style.opacity = ''; settle(npCov, '--sx', '0px'); return; }
      const fwd = forward(dx); buzz();
      settle(npCov, '--sx', (fwd ? -1 : 1) * innerWidth + 'px', () => {
        fwd ? next() : prev();
        npCov.style.setProperty('--sx', (fwd ? 1 : -1) * innerWidth + 'px'); npCov.style.opacity = '';
        void npCov.offsetWidth;
        settle(npCov, '--sx', '0px');
      });
    },
  });

  // 3) פס ההתקדמות מתעבה בזמן גרירה (כמו אפל מיוזיק)
  for (const s of [$('#npSeek'), $('#dockSeek')]) {
    const wrap = s.closest('.np-scrub');
    s.addEventListener('pointerdown', () => wrap.classList.add('is-scrub'));
    for (const ev of ['pointerup', 'pointercancel', 'blur']) s.addEventListener(ev, () => wrap.classList.remove('is-scrub'));
  }

  let textSeq = 0;
  function renderText(it) {
    const seq = ++textSeq;
    const box = $('#npText'), dbox = $('#dockText');
    if (it.kind === 'p') {
      box.innerHTML = `<span class="ln-n">${esc(npSub(it))}</span><p class="ln">${esc(npTitle(it))}</p>
        ${it.pdf ? `<p class="src">לשיעור יש סיכום כתוב. עיקרי הדברים, לקריאה ולהדפסה.</p><a class="pdf" href="${esc(it.pdf)}" target="_blank" rel="noopener">${icon('file')}פתיחת הסיכום</a>` : '<p class="src">לשיעור הזה אין סיכום כתוב.</p>'}`;
      dbox.innerHTML = `${esc(npTitle(it))}<br><span class="src">${it.pdf ? 'יש סיכום כתוב לשיעור. בכפתור "סיכום" למעלה' : 'לשיעור הזה אין סיכום כתוב'}</span>`;
      return;
    }
    box.innerHTML = dbox.innerHTML = '<p class="src">טוען את לשון המשנה…</p>';
    sefariaPerek(it.masechet, it.perek).then(t => {
      if (nowId !== it.id || seq !== textSeq) return;
      if (!t) { box.innerHTML = dbox.innerHTML = '<p class="src">הטקסט לא נטען כרגע.</p>'; return; }
      dbox.textContent = it.nums.map(n => t[n - 1] || '').join(' ');
      // המשנה מוצגת מיד; הפירוש נכנס למקומות השמורים כשהוא מגיע (fillBart)
      box.innerHTML = it.nums.map(n => {
        // בלי lookbehind — ספארי לפני 16.4 לא מכיר אותו, ואז כל הקובץ לא נטען (אתר ריק באייפון ישן)
        const lines = (t[n - 1] || '').replace(/([.:])\s+/g, '$1\n').split('\n').filter(Boolean);
        return `<span class="ln-n">משנה ${heb(n)}</span>${lines.map(l => `<p class="ln">${esc(l)}</p>`).join('')}<div class="bart-slot" data-n="${n}"></div>`;
      }).join('') + `<p class="src">הטקסט מספריא · <a href="https://www.sefaria.org.il/${SEFARIA[it.masechet]}.${it.perek}.${it.nums[0]}" target="_blank" rel="noopener" style="text-decoration:underline">לפתוח בספריא</a></p>`;
      if (bartOn) fillBart(it);
    });
  }
  // ממלא את כרטיסי הברטנורא בטקסט שכבר מוצג. בלי לבנות מחדש את המשנה — המקום בגלילה נשמר
  function fillBart(it) {
    const seq = textSeq;
    const slots = () => $$('#npText .bart-slot');
    const card = body => `<div class="bart-card"><div class="bart-head">פירוש רבי עובדיה מברטנורא</div>${body}</div>`;
    slots().forEach(s => { s.innerHTML = card('<p class="bart-empty">טוען את הפירוש…</p>'); });
    sefariaBartenura(it.masechet, it.perek).then(bart => {
      if (nowId !== it.id || seq !== textSeq || !bartOn) return;
      slots().forEach(s => {
        if (!bart) { s.innerHTML = card('<p class="bart-empty">הפירוש לא נטען כרגע. בדקו את החיבור לרשת ונסו שוב.</p>'); return; }
        const comments = bart[+s.dataset.n - 1];
        s.innerHTML = card(comments && comments.length
          ? comments.map(c => `<p class="bart-p">${formatBartenuraComment(c)}</p>`).join('')
          : '<p class="bart-empty">לא נמצא פירוש ברטנורא למשנה זו.</p>');
      });
    });
  }

  // צבע מהתמונה — כמו בספוטיפיי ובאפל מיוזיק
  function tint(src) {
    const seq = ++tintSeq;
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (seq !== tintSeq) return;
      try {
        const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 12, 12);
        const d = x.getImageData(0, 0, 12, 12).data;
        // שלושה אזורים (עליון, תחתון, אמצע) → צבע רווי וכהה מכל אחד, כמו הרקע החי באפל מיוזיק
        const avg = (y0, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let xx = 0; xx < 12; xx++) { const i = (y * 12 + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n]; };
        const vivid = ([r, g, b], L) => { // HSL: רוויה למעלה, בהירות קבועה
          r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
          if (mx !== mn) { const dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn); h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h *= 60; }
          return `hsl(${h | 0} ${Math.min(70, s * 100 * 1.5 + 12) | 0}% ${L}%)`;
        };
        const root = document.documentElement.style;
        root.setProperty('--np-a', vivid(avg(0, 5), 38)); root.setProperty('--np-b', vivid(avg(7, 12), 24));
        root.setProperty('--np-d', vivid(avg(4, 8), 30)); root.setProperty('--np-c', vivid(avg(0, 12), 14));
      } catch {}
    };
    img.src = src;
  }

  // השיעור שכבר מתנגן: כפתור עם סימן ניגון/השהיה — משהה; שורה או כרטיס — פותחים את הנגן המלא
  // (ואם היה מושהה — ממשיכים), כמו יוטיוב מיוזיק (דניאל, 30.10; דף שיעור שנפתח בהפעלה נוסה ובוטל, 17.12)
  function tapPlay(p) {
    const id = p.dataset.play, isBtn = !!p.querySelector(':scope > svg > use[href="#i-play"], :scope > svg > use[href="#i-pause"]');
    if (id === nowId && !isBtn && !building) { if (audio.paused) toggle(); openNP(); return; }
    play(id, true);
  }
  // לחיצה על כל דבר עם data-play
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-play]'); if (!p) return;
    // כרטיס עיון = שיעור אחד (נושא משלו) — לחיצה בכל מקום מנגנת אותו, לא פותחת את דף המועד (דניאל, 15.10)
    // תוצאת חיפוש מדויקת ("נגן עכשיו", .res-play) — מנגנת, כמו שכתוב עליה
    const onCard = p.matches('.wide, .res:not(.res-play)');
    if (onCard && !e.target.closest('.over, .playbtn') && !e.metaKey) return; // לחיצה על הכרטיס — פותחת את הסדרה
    e.preventDefault(); tapPlay(p);
  });
  // יירוט קישורים פנימיים (#/...) דרך navigate() כדי לשמור על היסטוריה לוגית בלי הצטברות כרטיסיות/פרקים
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href^="#/"]');
    if (!a || a.target) return;
    e.preventDefault();
    navigate(a.getAttribute('href'));
  });
  document.addEventListener('keydown', e => {
    const fb = $('#feedback'), ad = $('#adminLayer');
    if ((fb && !fb.hidden) || (ad && !ad.hidden)) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.ep')) { e.preventDefault(); if (e.repeat) return; const at = e.target.closest('[data-lat]')?.dataset.lat; if (at) playList(at, +e.target.dataset.lk); else tapPlay(e.target); }
    if (e.key === ' ' && !e.target.matches('input, textarea, button, a, [role=button]')) { e.preventDefault(); toggle(); }
    if (e.key === 'Escape' && np.classList.contains('is-open')) closeNP();
  });

  let tt; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('is-on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('is-on'), 2200); }

  // מצב יום/לילה: ברירת מחדל לפי המכשיר, מתג ידני נשמר
  const mqDay = matchMedia('(prefers-color-scheme: light)');
  function applyTheme() {
    const t = store.get('theme', null) || (mqDay.matches ? 'day' : 'night');
    document.documentElement.dataset.theme = t;
    const heroUrl = HERO_PHOTO();
    try { localStorage.setItem('shiurim.hero.' + t, heroUrl); } catch {}
    const photo = $('.sys-photo'); if (photo) photo.src = heroUrl;
    if (t === 'day') setPageBg(lastRouteAB[0], lastRouteAB[1]);
    else { lastMoon = ''; runScroll(); }
    const b = $('#themeBtn'); b.setAttribute('aria-pressed', t === 'day'); b.querySelector('span').textContent = t === 'day' ? 'יום' : 'לילה';
    b.querySelector('use').setAttribute('href', t === 'day' ? '#i-sun' : '#i-moon');
    document.querySelector('meta[name=theme-color]').content = t === 'day' ? '#f4f1ea' : '#0a0e18';
  }
  // רקע מצב יום: השמיים ברזולוציה המלאה, ב-WebP. מסך עומד מקבל רק את החלק שרואים (חיתוך סביב 30% מהרוחב, כמו background-position ב-style.css)
  const SKY_BG = NIGHT_IMG(innerWidth <= 1023 && innerWidth + 120 <= 0.95 * (innerHeight + 120) ? 'daybg-sky-m' : 'daybg-sky-d');
  const DAY_BG = {
    books: IMG('1535905496755-26ae35d0ae54', 2000),
    wheat: IMG('1529511582893-2d7e684dd128', 2000), olive: IMG('1544475925-9199e8ed85ab', 2000),
    land: 'covers/img/series/p-vezot-haberakhah.jpg', valley: 'covers/img/series/p-eikev.jpg',
    sky: SKY_BG, 'gen-stone': 'covers/img/series/daybg-stone.jpg', 'gen-library': 'covers/img/series/daybg-library.jpg', 'gen-hills': 'covers/img/series/daybg-hills.jpg',
  };
  const DAY_BG_DEFAULT = 'sky'; // דניאל (15.10): בית = שמיים; שאר הדפים — מהכריכה שלהם
  const bgKey = params.get('bg') || DAY_BG_DEFAULT;
  if (bgKey === 'none' || !has(DAY_BG, bgKey)) document.documentElement.classList.add('no-day-bg');
  $('#themeBtn').addEventListener('click', () => { store.set('theme', document.documentElement.dataset.theme === 'day' ? 'night' : 'day'); applyTheme(); });
  mqDay.addEventListener('change', applyTheme);
  const themeParam = params.get('theme');
  if (themeParam === 'day' || themeParam === 'night') store.set('theme', themeParam);
  if (params.has('blend')) document.documentElement.classList.add('blend');
  applyTheme();

  // ---------- התקנת האפליקציה (מהשער הישן, 15.10) ----------
  // כפתור קטן ליד יום/לילה — בלי הודעה קופצת. לא מופיע בתוך האפליקציה המותקנת.
  // אנדרואיד/מחשב (כרום): מתקין ישירות (beforeinstallprompt; נתפס כבר ב-index.html, לפני שהקוד הזה נטען).
  // אייפון: אפל לא מאפשרת לאתר להתקין את עצמו — הכפתור פותח הדרכה לפי הדפדפן, שמות הכפתורים בעברית ובאנגלית.
  // באייפון אין לאתר דרך לדעת שהותקן — לכן "כבר התקנתי" בהדרכה מסתיר את הכפתור בדפדפן הזה.
  {
    const KEY = 'installDone';
    const UA = navigator.userAgent;
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const isIOS = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isIPad = /ipad/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const iosBrowser = !isIOS ? '' : /FBAN|FBAV|Instagram|Line\/|GSA\/|Twitter|LinkedInApp|Snapchat|TikTok|musical_ly|Telegram|WhatsApp/i.test(UA) ? 'inapp'
      : /CriOS/.test(UA) ? 'chrome' : /FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo/.test(UA) ? 'other' : 'safari';
    const safariVer = +((UA.match(/Version\/(\d+)/) || [])[1] || 0);
    // אנדרואיד כשהדפדפן לא מציע התקנה ישירה (סמסונג, פיירפוקס, בתוך אפליקציה אחרת): הכפתור פותח הדרכה (דניאל, 26.10)
    const isAndroid = /android/i.test(UA);
    const andBrowser = !isAndroid ? '' : /FBAN|FBAV|Instagram|Line\/|; wv\)|Telegram/i.test(UA) ? 'inapp'
      : /SamsungBrowser/.test(UA) ? 'samsung' : /Firefox/.test(UA) ? 'firefox' : 'chrome';
    const btn = $('#installBtn');
    let evt = window.__bip || null;
    const guided = isIOS || isAndroid;
    const show = () => { btn.hidden = standalone || (!evt && !guided) || (!evt && guided && store.get(KEY, false) && !window.WANT_INSTALL); };
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); evt = e; show(); });
    window.addEventListener('appinstalled', () => { evt = null; btn.hidden = true; toast('האפליקציה הותקנה. "שיעורי הרב" במסך הבית'); });
    const SVG = d => `<svg class="ios-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const I_SHARE = SVG('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2"/>');
    const I_MORE = SVG('<circle cx="12" cy="12" r="10"/><circle cx="7.5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="16.5" cy="12" r="1.2" fill="currentColor" stroke="none"/>');
    const I_ADD = SVG('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>');
    // שם הכפתור כמו בתפריט של האייפון — בעברית, ובאנגלית לטלפון שמוגדר באנגלית
    const nm = (he, en) => `<b>"${he}"</b> <span class="en" dir="ltr">(${en})</span>`;
    const SHARE = nm('שיתוף', 'Share'), ADDBTN = nm('הוסף', 'Add');
    const ADD = `${nm('הוספה למסך הבית', 'Add to Home Screen')} ${I_ADD}<br><small>לא רואים? גוללים למטה ברשימה, או ${nm('עוד', 'More')}</small>`;
    const I_DOTS = SVG('<circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none"/>');
    const I_LINES = SVG('<path d="M4 6h16M4 12h16M4 18h16"/>');
    function guide() {
      const where = isIPad ? 'בשורת הכתובת למעלה' : 'בתחתית המסך';
      let steps, lead = '', note = '', copy = false;
      if (isAndroid) {
        const INSTALL = `${nm('התקנת אפליקציה', 'Install app')} או ${nm('הוספה למסך הבית', 'Add to Home screen')}`;
        if (andBrowser === 'samsung') {
          steps = [`לוחצים על ${I_LINES} (שלושה קווים) בתחתית המסך`, `בוחרים ${nm('הוסף דף אל', 'Add page to')} ← ${nm('מסך הבית', 'Home screen')}`, `לוחצים ${nm('הוסף', 'Add')}`];
        } else if (andBrowser === 'firefox') {
          steps = [`לוחצים על ${I_DOTS} (שלוש נקודות) ליד שורת הכתובת`, `בוחרים ${INSTALL}`, `לוחצים ${nm('הוסף', 'Add')}`];
        } else if (andBrowser === 'inapp') {
          lead = 'האתר נפתח בתוך אפליקציה אחרת, ומשם אי אפשר להתקין. צריך לפתוח אותו ב<b>כרום</b> (Chrome):';
          steps = [`לוחצים על ${I_DOTS} בפינה למעלה ובוחרים ${nm('פתיחה בדפדפן', 'Open in browser')}`, `בכרום: ${I_DOTS} ← ${INSTALL}`];
          note = 'אם אין אפשרות כזו, מעתיקים את הקישור בכפתור למטה ופותחים אותו בכרום.'; copy = true;
        } else {
          steps = [`לוחצים על ${I_DOTS} (שלוש נקודות) בפינה למעלה`, `בוחרים ${INSTALL}`, `לוחצים ${nm('התקנה', 'Install')}`];
          note = `אם בתפריט כתוב ${nm('פתיחה באפליקציה', 'Open in app')}, האפליקציה כבר מותקנת אצלכם.`;
        }
      } else if (iosBrowser === 'safari' && safariVer >= 26) {
        steps = [`לוחצים על ${I_MORE} (שלוש נקודות) ליד שורת הכתובת ${where}, ובוחרים ${SHARE} ${I_SHARE}`, `בוחרים ${ADD}`,
          `מוודאים שהאפשרות ${nm('פתיחה כאפליקציית רשת', 'Open as Web App')} מופעלת, ולוחצים ${ADDBTN}`];
        note = 'אם כפתור השיתוף מופיע ישר בשורת הכתובת, אפשר ללחוץ עליו מיד.';
      } else if (iosBrowser === 'safari') {
        steps = [`לוחצים על כפתור השיתוף ${I_SHARE} ${where}`, `בוחרים ${ADD}`, `לוחצים ${ADDBTN} בפינה למעלה`];
      } else if (iosBrowser === 'chrome') {
        steps = [`לוחצים על כפתור השיתוף ${I_SHARE} בשורת הכתובת (או בתפריט ⋯ ← ${SHARE})`, `בוחרים ${ADD}`, `לוחצים ${ADDBTN}`];
        note = 'אם האפשרות לא מופיעה, פותחים את האתר בספארי ומתקינים משם.'; copy = true;
      } else {
        lead = iosBrowser === 'inapp'
          ? 'האתר נפתח בתוך אפליקציה אחרת (וואטסאפ, מייל וכדומה), ומשם אי אפשר להתקין. צריך לפתוח אותו ב<b>ספארי</b> (Safari):'
          : 'מהדפדפן הזה ההתקנה לא תמיד אפשרית. הכי פשוט לפתוח את האתר ב<b>ספארי</b> (Safari):';
        steps = ['מעתיקים את הקישור בכפתור למטה', 'פותחים את <b>ספארי</b>, מדביקים בשורת הכתובת ונכנסים', `שם: כפתור השיתוף ${I_SHARE} ← ${ADD}`];
        if (iosBrowser === 'inapp') note = `לפעמים בתפריט של האפליקציה (⋯ או ↗) יש ${nm('פתיחה בספארי', 'Open in Safari')} לחיסכון בזמן.`;
        copy = true;
      }
      const arrow = iosBrowser === 'safari' && safariVer < 26 && !isIPad;
      return `<div class="ios-bg${arrow ? ' to-top' : ''}" id="iosBg"><div class="ios-sh" role="dialog" aria-modal="true" aria-labelledby="iosT">
        <div class="ios-hd"><img src="/icons/icon-192.png" alt=""><div><div class="ios-t" id="iosT">התקנת האפליקציה ${isAndroid ? 'בטלפון' : 'באייפון'}</div>
          <div class="ios-sub" dir="ltr">Install on ${isAndroid ? 'Android' : 'iPhone'}</div></div><button class="ios-x" id="iosX" aria-label="סגירה">${icon('x')}</button></div>
        ${lead ? `<p class="ios-lead">${lead}</p>` : ''}
        <ol class="ios-steps">${steps.map((s, i) => `<li><i>${i + 1}</i><span>${s}</span></li>`).join('')}</ol>
        ${note ? `<p class="ios-note">${note}</p>` : ''}
        <p class="ios-note">אחרי זה האייקון "שיעורי הרב" יופיע במסך הבית, ונפתח כמו אפליקציה רגילה.</p>
        <div class="ios-acts">${copy ? '<button class="ios-copy" id="iosCopy">העתקת הקישור לאתר</button>' : ''}<button class="ios-done" id="iosDone">כבר התקנתי</button></div>
      </div>${arrow ? '<div class="ios-arrow" aria-hidden="true">' + icon('down') + '</div>' : ''}</div>`;
    }
    const shutGuide = () => $('#iosBg')?.remove();
    const closeGuide = () => { shutGuide(); popOverlay('install'); };
    const openGuide = () => { shutGuide(); document.body.insertAdjacentHTML('beforeend', guide()); pushOverlay('install', shutGuide); $('#iosX').focus(); };
    document.addEventListener('click', e => {
      if (!$('#iosBg')) return;
      if (e.target.id === 'iosBg' || e.target.closest('#iosX')) closeGuide();
      if (e.target.closest('#iosDone')) { store.set(KEY, true); window.WANT_INSTALL = false; closeGuide(); show(); toast('הכפתור הוסתר. אפשר להמשיך כאן או מהאייקון במסך הבית'); }
      const c = e.target.closest('#iosCopy');
      if (c) { const url = location.origin + '/', done = () => { c.textContent = 'הקישור הועתק ✓'; };
        navigator.clipboard ? navigator.clipboard.writeText(url).then(done, () => { c.textContent = url; }) : (c.textContent = url); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeGuide(); });
    btn.addEventListener('click', () => {
      if (evt) { evt.prompt(); evt.userChoice.finally(() => { evt = null; window.__bip = null; show(); }); }
      else if (guided) openGuide();
    });
    show();
    if (window.WANT_INSTALL && isIOS && !standalone) openGuide();
  }

  // ---------- תשדיר קמפיין מובנה בדף הבית (פעיל ל-3 ימים: 21.12–24.12.2026, בלי כותרת מעל, עם מושן ומשיחות צבע) ----------
  const PROMO_UNTIL = Date.parse('2026-12-24T23:59:59+02:00');
  const CAMP_KEY = 'campDismissed';
  const CAMP_VER = '2026-12-21';
  let campCtrl = null;
  function promoBoard() {
    const forced = params.get('spot');
    if (!forced) {
      if (Date.now() > PROMO_UNTIL) return '';
      if (store.get(CAMP_KEY, '') === CAMP_VER) return '';
    }
    const startIdx = forced === '2' ? 1 : 0;
    const count = masechet['ערכין']?.items.length || 49;
    const orn = `<div class="camp-glow" aria-hidden="true"></div><div class="camp-frame" aria-hidden="true"></div><svg class="camp-orn" viewBox="0 0 560 248" preserveAspectRatio="none" aria-hidden="true"><path d="M536 24 L536 16 L528 16 M540 20 L540 12 L532 12 M536 224 L536 232 L528 232 M540 228 L540 236 L532 236" fill="none" stroke="#e8c373" stroke-width="1.2" opacity="0.65"/></svg>`;
    const camp1 = GENH['img/learning-window'] ? NIGHT_IMG('learning-window') : 'img/learning-window.gif';
    const camp2 = GENH['img/study-partners'] ? NIGHT_IMG('study-partners') : 'img/study-partners.gif';
    return `<section class="camp" id="campBanner" aria-label="תשדירים" data-start="${startIdx}">
      <article class="camp-s1">
        <img class="camp-pic" loading="lazy" decoding="async" src="img/learning-window.jpg" data-still="img/learning-window.jpg" data-gif="${camp1}" alt="">
        ${orn}<span class="camp-wm" aria-hidden="true">ט׳</span>
        <div class="camp-body">
          <div class="camp-top">
            <span class="camp-k"><i class="dia" aria-hidden="true"></i>הדרן עלך · סדר קדשים</span>
            <i class="camp-rule" aria-hidden="true"></i>
            <div class="camp-beats" aria-hidden="true">
              <strong class="cb b1">סיימנו</strong>
              <strong class="cb b2">מסכת</strong>
              <strong class="cb b3 is-gold">ערכין</strong>
            </div>
            <div class="camp-final">
              <h2>מסכת ערכין</h2>
              <p>ט׳ פרקים · ${count}\u00A0שיעורים מלאים להאזנה</p>
            </div>
          </div>
        </div>
      </article>
      <article class="camp-s2" inert>
        <img class="camp-pic" loading="lazy" decoding="async" src="img/study-partners.jpg" data-still="img/study-partners.jpg" data-gif="${camp2}" alt="">
        ${orn}<span class="camp-wm" aria-hidden="true">״</span>
        <div class="camp-body">
          <div class="camp-top">
            <span class="camp-k"><i class="dia" aria-hidden="true"></i>חדש באתר</span>
            <i class="camp-rule" aria-hidden="true"></i>
            <div class="camp-beats" aria-hidden="true">
              <strong class="cb q1">יש שאלה?</strong>
              <strong class="cb q2 is-gold">שואלים על השיעור</strong>
            </div>
            <div class="camp-final">
              <h2>יש שאלה על השיעור?</h2>
              <p>שואלים בתגובות השיעור,<br>ועוקבים אחרי התשובות באזור האישי</p>
            </div>
          </div>
        </div>
      </article>
      <a class="camp-link" href="#/m/${encodeURIComponent('ערכין')}">לכל שיעורי ערכין</a>
      <button class="camp-x" aria-label="סגירת התשדיר">${icon('x')}</button>
      <div class="camp-nav">
        <button aria-label="סיום מסכת ערכין"></button><button aria-label="האזור האישי"></button>
        <button class="camp-toggle"></button>
      </div>
    </section>`;
  }
  function mountCampaign() {
    campCtrl?.stop();
    campCtrl = null;
    const el = $('#campBanner');
    if (!el) return;
    const panels = [...el.querySelectorAll('article')];
    const tabs = [...el.querySelectorAll('.camp-nav button:not(.camp-toggle)')];
    const link = $('.camp-link', el);
    const toggle = $('.camp-toggle', el);
    const pictures = panels.map(panel => panel.querySelector('img'));
    const durations = [8000, 6000];
    let current = Number(el.dataset.start), visible = false, timer, disposed = false, sequence = 0;
    let stopped = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function sync() {
      clearTimeout(timer);
      const turn = ++sequence;
      toggle.textContent = stopped ? '▶' : 'Ⅱ';
      toggle.setAttribute('aria-label', stopped ? 'המשך מעבר בין תשדירים' : 'השהיית התשדירים');
      const run = visible && !document.hidden && !stopped && !disposed;
      el.classList.toggle('is-paused', !run);
      pictures.forEach((picture, i) => {
        if (i !== current || !run) picture.src = picture.dataset.still;
      });
      if (!run) return;
      const picture = pictures[current];
      const panel = panels[current];
      picture.src = picture.dataset.gif;
      function schedule() {
        if (turn !== sequence || disposed) return;
        panel.classList.remove('is-go');
        void panel.offsetWidth;
        panel.classList.add('is-go');
        timer = setTimeout(() => show(1 - current), durations[current]);
      }
      picture.decode().then(schedule, () => {
        if (turn !== sequence || disposed) return;
        picture.src = picture.dataset.still;
        schedule();
      });
    }
    function show(index) {
      current = index;
      link.href = index ? '#/inbox' : '#/m/' + encodeURIComponent('ערכין');
      link.textContent = index ? 'לאזור האישי' : 'לכל שיעורי ערכין';
      el.dataset.start = index;
      panels.forEach((panel, i) => {
        panel.inert = i !== index;
        panel.classList.remove('is-go');
        tabs[i].setAttribute('aria-pressed', String(i === index));
      });
      sync();
    }
    const io = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].intersectionRatio >= .25;
      sync();
    }, {threshold: .25});
    io.observe(el);
    document.addEventListener('visibilitychange', sync);
    tabs.forEach((tab, i) => tab.onclick = () => show(i));
    toggle.onclick = () => { stopped = !stopped; sync(); };
    function stop() {
      disposed = true;
      sequence++;
      clearTimeout(timer);
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    }
    $('.camp-x', el).onclick = () => {
      stop();
      if (!params.get('spot')) store.set(CAMP_KEY, CAMP_VER);
      el.remove();
    };
    show(current);
    campCtrl = {stop};
  }
  function initSpots() { mountCampaign(); }

  // חימום חיבור ל-R2 לפני הלחיצה הראשונה על ניגון — חוסך TLS handshake של ~300ms
  const preconnected = new Set();
  function warmAudioOrigin(kind) {
    const href = kind === 'm' ? MBASE : PBASE;
    if (preconnected.has(href) || !document.head) return;
    preconnected.add(href);
    const l = document.createElement('link'); l.rel = 'preconnect'; l.href = href;
    document.head.append(l);
  }
  document.addEventListener('pointerdown', e => {
    const p = e.target.closest?.('[data-play]');
    if (p && byId[p.dataset.play]) warmAudioOrigin(byId[p.dataset.play].kind);
  }, { passive: true, capture: true });

  // מורידים במקביל ומריצים את community רק אחרי שני הקבצים שהוא צריך.
  const loaded = new Map();
  let extrasPromise = null, extrasLoading = false;
  function asset(file, css = false) {
    if (loaded.has(file)) return loaded.get(file);
    const url = file + (window.APP_V ? '?v=' + window.APP_V : '');
    const existing = css && document.getElementById('commCss');
    const el = existing || document.createElement(css ? 'link' : 'script');
    const p = new Promise((resolve, reject) => {
      if (existing && el.sheet) return resolve();
      el.onload = () => resolve();
      el.onerror = () => {
        loaded.delete(file);
        if (css) el.id = '';
        reject(Error(file));
      };
      if (existing) return;
      if (css) {
        el.id = 'commCss'; el.rel = 'stylesheet'; el.href = url;
        document.head.append(el);
      } else {
        el.src = url;
        document.body.append(el);
      }
    });
    loaded.set(file, p);
    return p;
  }
  function loadExtras() {
    if (extrasPromise) return extrasPromise;
    if (!document.body || typeof window.APP_V === 'undefined') return Promise.resolve(false);
    extrasLoading = true;
    const css = asset('community.css', true);
    const deps = Promise.all([asset('community-config.js'), asset('lesson.js')]);
    if (!document.getElementById('commPreload')) {
      const hint = document.createElement('link');
      hint.id = 'commPreload'; hint.rel = 'preload'; hint.as = 'script';
      hint.href = 'community.js' + (window.APP_V ? '?v=' + window.APP_V : '');
      document.head.append(hint);
    }
    asset('community-config.js').then(() => asset('analytics.js')).catch(() => {}); // כתובת שרת הסטטיסטיקות מוגדרת ב-community-config.js
    extrasPromise = Promise.all([css, deps.then(() => asset('community.js'))]).then(() => {
      extrasLoading = false;
      if (parseHash(location.hash).a === 's' && $('.ls-wait')) route(true);
      return true;
    }).catch(() => {
      extrasPromise = null;
      extrasLoading = false;
      const slot = $('.ls-wait, #contactPage:empty, #inboxPage:empty');
      if (slot) {
        slot.innerHTML = '<button class="btn-new" type="button">הטעינה נכשלה. לנסות שוב</button>';
        slot.firstChild.onclick = () => route(true);
      } else toast('טעינת התגובות נכשלה. אפשר לנסות שוב');
      return false;
    });
    return extrasPromise;
  }

  // עדכון חי ברקע כשעלו שיעורים חדשים בזמן שעלינו מיד מהמטמון (live.js)
  function refreshData(fresh) {
    if (!fresh) return;
    // דף תגובות, פנייה או תיבה שכבר פתוח לא מצויר מחדש, כדי שטקסט שהוקלד לא יימחק
    const cur = parseHash(location.hash), stay = cur.a === 'contact' || cur.a === 'inbox' || (cur.a === 's' && has(byId, cur.b));
    items.length = 0;
    for (const k of Object.keys(byId)) delete byId[k];
    for (const k of Object.keys(masechet)) delete masechet[k];
    for (const k of Object.keys(groups)) delete groups[k];
    for (const k of Object.keys(iyGroups)) delete iyGroups[k];
    for (const x of fresh.mishna) items.push({ kind: 'm', id: x.f, masechet: x.m, seder: sederOf[x.m], perek: x.p, nums: x.n, date: x.d, url: `${MBASE}/${enc(x.f)}` });
    for (const x of fresh.parasha) items.push({ kind: 'p', id: x.f, title: x.t, moed: x.moed, book: x.book, year: x.y, tag: x.tag, iyun: x.iyun, date: x.d, pdf: x.pdf ? `${PBASE}/${enc(x.pdf)}${x.pv ? '?v=' + encodeURIComponent(x.pv) : ''}` : null, url: `${PBASE}/${enc(x.f)}` });
    for (const it of items) if (it.iyun && has(IYUN_SOLO, it.id)) Object.assign(it, { solo: true, words: `${it.iyun} ${it.title}`, iyun: IYUN_SOLO[it.id] });
    for (const it of items) byId[it.id] = it;
    mItems.length = 0;
    mItems.push(...items.filter(i => i.kind === 'm').sort((a, b) => a.masechet.localeCompare(b.masechet, 'he') || a.perek - b.perek || a.nums[0] - b.nums[0] || (a.nums[a.nums.length - 1] - b.nums[b.nums.length - 1]) || a.id.localeCompare(b.id)));
    for (const it of mItems) {
      const s = masechet[it.masechet] ||= { name: it.masechet, seder: it.seder, items: [], perakim: {} };
      s.items.push(it); (s.perakim[it.perek] ||= []).push(it);
    }
    for (const s of Object.values(masechet)) s.last = s.items.reduce((m, i) => (i.date || '') > m ? i.date : m, '');
    pItems.length = 0;
    pItems.push(...items.filter(i => i.kind === 'p'));
    for (const it of pItems) if (!it.iyun) (groups[it.title] ||= { title: it.title, moed: it.moed, book: it.book, items: [] }).items.push(it);
    for (const it of pItems) if (it.iyun && !it.solo) (iyGroups[it.title] ||= { title: it.title, moed: it.moed, book: it.book, items: [] }).items.push(it);
    for (const g of Object.values(groups)) g.items.sort((a, b) => b.year.localeCompare(a.year) || a.tag.localeCompare(b.tag));
    for (const g of Object.values(iyGroups)) g.items.sort(iySort);
    nowMasechet = (it => it && days(it.date) <= 7 ? it.masechet : '')(newestOf(mItems));
    clearDerivedCaches();
    sideList();
    if (document.activeElement?.id === 'q') showResults();
    else if (!stay && !document.activeElement?.matches?.('input, textarea')) { quiet = true; try { route(true); } finally { quiet = false; } }
  }

  // ממשק משותף לנגן ולקהילה
  window.SHIURIM_APP = { items, byId, fullName, seriesName, epName, seriesHref, toast, artOf, IMG, getNowId: () => nowId, audio, getNowFrom: () => nowFrom, navigate, pushOverlay, popOverlay,
    isBuilding: () => !!building, openNP, play, playNext, addToQueue, saveToFav, saveLists, saveFile, lists: () => lists, sefariaPerek, rel, gersh, refreshData };
  window.ShiurimLesson?.init(window.SHIURIM_APP);
  window.ShiurimCommunity?.init(window.SHIURIM_APP);
  const reloaded = !!history.state; // רענון, או חזרה מאתר אחר: ממשיכים מאותו מקום בדף
  initNavState();
  sideList();
  route(reloaded);
  try { window.dispatchEvent?.(new Event('shiurim:ready')); } catch {}
  settled.then(() => { try { window.dispatchEvent?.(new Event('shiurim:settled')); } catch {} });
  if (!window.ShiurimCommunity && typeof window.APP_V === 'string') {
    const needNow = location.pathname.startsWith('/manage') ||
      /^#\/(s|contact|inbox|admin)(\/|$)/.test(location.hash || '') ||
      /[?&](confirm|seek|subscribe|open_comments|open_contact|open_admin)(=|&|$)/.test(location.search || '');
    if (needNow) loadExtras();
    else {
      settled.then(() => {
        if (typeof requestIdleCallback === 'function') requestIdleCallback(() => loadExtras(), { timeout: 1500 });
        else setTimeout(loadExtras, 100);
      });
    }
  }
  document.fonts?.ready.then(revealChips); // רוחב הכפתורים משתנה כשהגופן נטען
  if ((SNAP.failed || []).some(p => p.endsWith('list.json'))) toast('חלק מהשיעורים לא נטענו. כדאי לרענן את הדף');
})();
