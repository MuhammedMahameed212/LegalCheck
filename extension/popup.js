// LegalCheck – סריקה משפטית לפי מאגר הכללים (rules.json)

const $ = id => document.getElementById(id);
let tabId;   // הלשונית שנסרקה, בשביל כפתורי הסימון

// מריץ פונקציה בתוך הלשונית ומחזיר את התוצאה שלה
async function inPage(func, args) {
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return result;
}

// מציגים את האתר שייסרק כבר בפתיחת החלון
chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
  try { if (/^https?:/.test(tab.url)) $('site').textContent = new URL(tab.url).hostname; } catch (e) { /* נשארים עם הטקסט הרגיל */ }
});

document.getElementById('scan').addEventListener('click', async () => {
  const out = $('results'), status = $('status'), button = $('scan');
  button.disabled = true;
  button.textContent = 'סורק…';
  status.textContent = '';
  status.className = 'status';
  out.replaceChildren();

  // 1. טוענים את מאגר הכללים מהקובץ
  const rules = await (await fetch('rules.json')).json();

  // 2. מריצים בעמוד את כל הבדיקות האוטומטיות שמופיעות במאגר
  const names = rules.filter(r => r.check).map(r => r.check);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab.id;
  let results;
  try {
    await inPage(highlight, [null, '']);   // מנקים סימון מסריקה קודמת
    results = await inPage(runChecks, [names]);
  } catch (e) {
    status.textContent = 'אי אפשר לסרוק את העמוד הזה. Chrome לא מאפשר לסרוק דפי chrome:// ואת חנות התוספים. פתחו אתר רגיל ונסו שוב.';
    status.className = 'status error';
    button.disabled = false;
    button.textContent = 'סרוק את האתר';
    return;
  }

  // 3. לולאה על כל סעיפי המאגר: כל כלל נכנס לרשימת הבעיות או התקינים של התחום שלו
  const areas = new Map(), manual = [];
  for (const rule of rules) {
    const r = rule.check ? results[rule.check] : null;
    if (!r) { manual.push(ruleItem(rule, null)); continue; }   // אין בדיקה אוטומטית → בדיקה ידנית
    if (!areas.has(rule.area)) areas.set(rule.area, { fail: [], pass: [] });
    areas.get(rule.area)[r.pass ? 'pass' : 'fail'].push(ruleItem(rule, r));
  }

  // 4. סיכום, ואחריו תחום אחרי תחום: קודם הבעיות, והבדיקות שעברו מקופלות
  const all = [...areas.values()];
  const fails = all.reduce((n, a) => n + a.fail.length, 0);
  const checked = all.reduce((n, a) => n + a.fail.length + a.pass.length, 0);
  const verdict = el('section', fails ? 'verdict' : 'verdict clean');
  verdict.append(
    el('p', 'verdict-title', fails ? count(fails, 'בעיה אפשרית אחת', 'בעיות אפשריות', 'נמצאה', 'נמצאו') : 'לא נמצאו בעיות בבדיקה האוטומטית'),
    el('p', 'verdict-sub', `${checked} בדיקות אוטומטיות ב-${areas.size} תחומים. ${count(manual.length, 'קריטריון אחד דורש', 'קריטריונים דורשים')} בדיקה ידנית.`));
  out.append(verdict);

  // מספר הבעיות על אייקון התוסף, ללשונית הזו בלבד
  chrome.action.setBadgeText({ tabId, text: fails ? String(fails) : '✓' });
  chrome.action.setBadgeBackgroundColor({ tabId, color: fails ? '#B42318' : '#1D7044' });
  if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ tabId, color: '#FFFFFF' });

  for (const [area, { fail, pass }] of areas) {
    const section = el('section', 'area');
    const h2 = el('h2');
    h2.append(el('span', null, area),
      el('span', fail.length ? 'tally' : 'tally ok', fail.length ? count(fail.length, 'בעיה אחת', 'בעיות') : 'לא נמצאו בעיות'));
    section.append(h2);
    if (fail.length) section.append(list(fail));
    if (pass.length) section.append(fold(count(pass.length, 'בדיקה אחת עברה', 'בדיקות עברו'), list(pass)));
    out.append(section);
  }
  if (manual.length) {
    const box = fold(count(manual.length, 'קריטריון אחד לבדיקה ידנית', 'קריטריונים לבדיקה ידנית'), list(manual));
    box.classList.add('manual-all');
    out.append(box);
  }

  button.disabled = false;
  button.textContent = 'סרוק שוב';
  verdict.scrollIntoView({ block: 'nearest' });
});

// אלמנט עם מחלקה וטקסט
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

// מספר עם שם עצם בעברית: "בעיה אחת" או "3 בעיות". אפשר להוסיף פועל לפני המספר
function count(n, one, many, verbOne = '', verbMany = '') {
  return n === 1 ? `${verbOne} ${one}`.trim() : `${verbMany} ${n} ${many}`.trim();
}

function list(items) {
  const ul = el('ul', 'rules');
  ul.append(...items);
  return ul;
}

// רשימה מקופלת שנפתחת בלחיצה או במקלדת
function fold(title, content) {
  const details = el('details', 'fold');
  details.append(el('summary', null, title), content);
  return details;
}

// כפתור שמסמן בעמוד את האלמנטים שהבדיקה מצאה. לחיצה נוספת מסתירה. רק כפתור אחד לחוץ בכל רגע
function showButton(rule, n) {
  const button = el('button', 'show', `סמן בעמוד (${n})`);
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', async () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    for (const b of document.querySelectorAll('.show')) b.setAttribute('aria-pressed', 'false');
    try {
      const shown = await inPage(highlight, on ? [rule.check, `${rule.id} ${rule.name}`] : [null, '']);
      button.setAttribute('aria-pressed', String(on && shown > 0));
      if (on && !shown) button.textContent = 'האלמנטים מוסתרים בעמוד, ואי אפשר לסמן אותם';
    } catch (e) {
      button.textContent = 'העמוד השתנה. סרקו שוב';
    }
  });
  return button;
}

// שורה של כלל: בשורה הסגורה התוצאה, ובפתוחה הבסיס החוקי, הדרישה ומה הבדיקה לא מכסה
function ruleItem(rule, r) {
  const state = !r ? 'manual' : r.pass ? 'pass' : 'fail';
  const li = el('li', `rule ${state}`);
  const details = el('details');
  const summary = el('summary');
  summary.append(
    el('span', 'icon', { pass: '✓', fail: '✕', manual: '?' }[state]),
    el('span', 'sr-only', { pass: 'עבר: ', fail: 'נכשל: ', manual: 'בדיקה ידנית: ' }[state]),
    el('span', 'name', rule.name),
    el('span', 'id', rule.id),
    el('span', 'detail', r ? r.detail : rule.area));
  const more = el('div', 'more');
  if (r && !r.pass && r.marked) more.append(showButton(rule, r.marked));
  more.append(el('p', 'law', rule.law), el('p', 'desc', rule.description));
  // כשלים מתועדים של W3C שהבדיקה מבוססת עליהם, עם קישור לכל אחד
  if (rule.failures) {
    const p = el('p', 'w3c', 'כשלים מתועדים של W3C: ');
    rule.failures.forEach((f, i) => {
      const a = el('a', null, f);
      a.href = `https://www.w3.org/WAI/WCAG22/Techniques/failures/${f}`;
      a.target = '_blank';
      a.rel = 'noopener';
      p.append(i ? ', ' : '', a);
    });
    more.append(p);
  }
  if (rule.partial) {
    const p = el('p', 'partial');
    p.append(el('strong', null, 'בדיקה חלקית: '), rule.partial);
    more.append(p);
  }
  if (rule.manual) {
    const p = el('p', 'partial');
    p.append(el('strong', null, 'למה ידני: '), rule.manual);
    more.append(p);
  }
  details.append(summary, more);
  li.append(details);
  return li;
}

// מסמן בעמוד את האלמנטים שבדיקה מצאה. רצה בתוך העמוד אחרי runChecks, ולכן גם היא חייבת להיות עצמאית.
// name = null מנקה את הסימון. מחזירה את מספר האלמנטים שסומנו
function highlight(name, label) {
  const HOST = 'legalcheck-highlight';
  const old = document.getElementById(HOST);
  if (old) old.remove();
  const els = name && window.__legalcheck ? (window.__legalcheck[name] || []).filter(el => el.isConnected) : [];
  const boxes = els.map(el => el.getBoundingClientRect()).map((r, i) => ({ r, el: els[i] }))
    .filter(({ r }) => r.width > 0 || r.height > 0);
  if (!boxes.length) return 0;

  // שכבה מעל העמוד, בתוך shadow DOM: העיצוב של האתר לא משפיע עליה, והיא לא משנה את האתר
  const host = document.createElement('div');
  host.id = HOST;
  host.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none';
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    .box { position: absolute; outline: 3px solid #B42318; outline-offset: 2px; border-radius: 2px;
           background: rgba(180, 35, 24, .08); }
    .tag { position: absolute; bottom: 100%; right: -5px; margin-bottom: 5px; max-width: 280px;
           padding: 2px 8px; border-radius: 4px; background: #B42318; color: #fff;
           font: 600 12px/1.5 "Segoe UI", Arial, sans-serif; white-space: nowrap;
           overflow: hidden; text-overflow: ellipsis; direction: rtl; }
    .tag.inside { bottom: auto; top: 0; right: 0; margin: 0; border-radius: 0 0 0 4px; }`;
  root.append(style);
  boxes.forEach(({ r }, i) => {
    const box = document.createElement('div');
    box.className = 'box';
    box.style.cssText = `left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px`;
    const tag = document.createElement('div');
    // אלמנט בראש העמוד: התווית נכנסת לתוך המסגרת, כדי שלא תצא מהמסך
    tag.className = r.top + scrollY < 30 ? 'tag inside' : 'tag';
    tag.textContent = i === 0 ? `${label} (${boxes.length})` : String(i + 1);
    box.append(tag);
    root.append(box);
  });
  document.documentElement.append(host);

  // Esc מנקה את הסימון
  document.addEventListener('keydown', function esc(e) {
    if (e.key !== 'Escape') return;
    host.remove();
    document.removeEventListener('keydown', esc);
  });
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  boxes[0].el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
  return boxes.length;
}

// הפונקציה הזו רצה בתוך העמוד. כל בדיקה חדשה מתווספת כאן, עם אותו שם כמו בשדה check ב-rules.json
function runChecks(names) {
  // האלמנט מוצג על המסך
  const visible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
  // השם הנגיש של אלמנט (קירוב): aria, title, טקסט, alt או כותרת של svg
  const accName = el => {
    const refs = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
      .map(id => (document.getElementById(id) || {}).textContent || '').join(' ');
    const img = [...el.querySelectorAll('img[alt]')].map(i => i.alt).join(' ');
    const svg = [...el.querySelectorAll('svg title')].map(t => t.textContent).join(' ');
    return [refs, el.getAttribute('aria-label'), el.title, el.innerText, img, svg].join(' ').trim();
  };
  // יש בעמוד קישור, כפתור או כותרת של תמליל
  const hasTranscript = () => [...document.querySelectorAll('a, button, summary, h1, h2, h3, h4, h5, h6')]
    .some(el => visible(el) && /תמליל|תסריט|transcript/i.test(accName(el)));
  // וידאו מושתק בלי פקדים הוא בדרך כלל רקע בלי פס קול
  const videos = () => [...document.querySelectorAll('video')].filter(v => visible(v) && !(v.muted && !v.controls));
  const hasTrack = (v, kinds) => [...v.textTracks].some(t => kinds.includes(t.kind));
  // המרת צבע מחושב ל-[r, g, b, a]. פורמטים חדשים (oklch וכו') מומרים דרך canvas
  let ctx;
  const rgba = color => {
    if (/^rgba?\(/.test(color)) {
      const [r, g, b, a = 1] = color.match(/[\d.]+/g).map(Number);
      return [r, g, b, a];
    }
    ctx = ctx || document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  // צבע שקוף חלקית מעל רקע אטום
  const blend = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  // רקע אפקטיבי לפי האבות. null אם יש תמונת רקע או שקיפות, כי אי אפשר לחשב
  const background = el => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage !== 'none' || cs.opacity < 1) return null;
      const c = rgba(cs.backgroundColor);
      layers.push(c);
      if (c[3] === 1) break;
    }
    return layers.reduceRight((under, c) => blend(c, under), [255, 255, 255, 1]);
  };
  // יחס ניגודיות לפי נוסחת WCAG
  const luminance = c => {
    const [r, g, b] = c.slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrastRatio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  // כל צמתי הטקסט שמוצגים בעמוד
  const textNodes = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) {
      const t = walker.currentNode, el = t.parentElement;
      if (t.data.trim() && el && !el.closest('script, style, noscript, svg') && visible(el)) nodes.push(t);
    }
    return nodes;
  };
  const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [contenteditable], [tabindex]';
  // קוד בתוך מאפיין HTML שגורם לשינוי משמעותי: חלון חדש, מעבר עמוד או שליחת טופס
  const CONTEXT_CHANGE = /window\.open|location|\.submit\(|requestSubmit/;
  // --- פרטיות ---
  // קישור או טקסט שמזכירים פרטיות. הרבה אתרים בישראל כוללים את מדיניות הפרטיות בתקנון או בתנאי השימוש
  const PRIVACY = /פרטיות|privacy/i, TERMS = /תקנון|תנאי ה?שימוש|terms/i;
  // textContent: יש אתרים שבהם הקישור מוצג אבל innerText שלו ריק
  const findLink = (scope, re, onlyVisible) => [...scope.querySelectorAll('a[href]')].some(a =>
    (!onlyVisible || visible(a)) && re.test(`${accName(a)} ${a.textContent} ${a.href}`));
  // שדה שאוסף מידע אישי, לפי הסוג, השם, ה-autocomplete או התווית שלו
  const PERSONAL = /e-?mail|phone|mobile|\btel\b|\bname\b|full.?name|first.?name|last.?name|surname|address|zip|postal|birth|id.?number|שם|טלפון|נייד|מייל|דוא"?ל|כתובת|מיקוד|תאריך לידה|ת\.?\s?ז|תעודת זהות/i;
  const NOT_DATA = ['hidden', 'submit', 'button', 'reset', 'image', 'search', 'checkbox', 'radio', 'file', 'range', 'color', 'password'];
  const personalField = el => !NOT_DATA.includes((el.type || '').toLowerCase()) && (
    ['email', 'tel'].includes(el.type) ||
    PERSONAL.test([el.name, el.id, el.placeholder, el.autocomplete, el.getAttribute('aria-label'),
      ...[...(el.labels || [])].map(l => l.innerText)].join(' ')));
  // הטפסים שאוספים מידע אישי. שדות בלי תגית form מקובצים לפי האזור שלהם
  const personalForms = () => {
    const groups = new Map();
    for (const el of document.querySelectorAll('input, select, textarea')) {
      if (!visible(el) || !personalField(el)) continue;
      const box = el.form || el.parentElement.closest('section, article, aside, footer, dialog, main') || document.body;
      groups.set(box, (groups.get(box) || 0) + 1);
    }
    // טופס כניסה: שדה אישי אחד וסיסמה. זה לא איסוף של מידע חדש
    return [...groups].filter(([box, n]) => !(n === 1 && box.querySelector('input[type="password"]'))).map(([box]) => box);
  };
  // אתר שרץ על המחשב המקומי, בזמן פיתוח
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
  const insecure = url => { try { const u = new URL(url, location.href); return u.protocol === 'http:' && !LOCAL.test(u.hostname); } catch (e) { return false; } };
  // --- ספאם ---
  // טקסט שמזכיר דיוור או פרסומות. "עדכונים" לבד לא נחשב, כי הוא יכול להיות על ההזמנה עצמה
  const MARKETING = /דיוור|פרסומ|מבצע|הטבות|שיווק|ניוזלטר|newsletter|marketing|promotion|special offers/i;
  // הטקסט של תיבת סימון: תווית, aria, ואם אין תווית – הטקסט הקצר שלידה
  const boxText = el => {
    const refs = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
      .map(id => (document.getElementById(id) || {}).textContent || '');
    const labels = [...(el.labels || [])].map(l => l.innerText);
    const near = !labels.length && el.parentElement && el.parentElement.innerText.length < 200 ? el.parentElement.innerText : '';
    return [el.getAttribute('aria-label'), ...refs, ...labels, near].join(' ');
  };
  // תיבות הסכמה לדיוור. גם תיבה מעוצבת, שהקלט שלה מוסתר והתווית שלה מוצגת
  const marketingBoxes = () => [...document.querySelectorAll('input[type="checkbox"], [role="checkbox"]')].filter(el =>
    (visible(el) || [...(el.labels || [])].some(visible)) && MARKETING.test(boxText(el)));
  const isChecked = el => el.matches('[role="checkbox"]') ? el.getAttribute('aria-checked') === 'true' : el.checked;
  // לסימון בעמוד: התווית, כי הקלט עצמו יכול להיות שקוף
  const shown = el => (el.labels && el.labels[0]) || el;
  // --- הגנת הצרכן ---
  // העמוד מוכר מוצרים: כפתור קנייה, מוצר מסומן לפי schema.org, או שדה של כרטיס אשראי
  // גם קישור לעגלת הקניות. "סל" לבד לא נחשב, כי הוא מופיע במילים כמו סלולר
  const BUY = /הוסף? לסל|הוספה לסל|הוסיפו לסל|הוספה לעגלה|לרכישה|קנה עכשיו|קנו עכשיו|לקופה|מעבר לתשלום|עגלת קניות|עגלה(\s*-|\s*$)|סל (ה)?קניות|הסל שלי|add to (cart|bag|basket)|buy now|checkout|shopping (cart|bag)|view cart|my cart/i;
  const isShop = () =>
    [...document.querySelectorAll('button, a, input[type="submit"], input[type="button"], [role="button"]')]
      .some(el => visible(el) && BUY.test(accName(el) || el.value || '')) ||
    !!document.querySelector('[itemtype*="schema.org/Product" i], input[autocomplete^="cc-"]') ||
    [...document.querySelectorAll('script[type="application/ld+json"]')].some(s => /"@type"\s*:\s*"(Product|Offer)"/.test(s.textContent));
  const NOT_SHOP = { pass: true, detail: 'לא זוהתה חנות או אפשרות רכישה בעמוד' };
  // קטעי טקסט מוצגים, כל אחד עם האלמנט שלו. טקסט ארוך מדי נחתך לצמתים הישירים בלבד
  // רכיבים כמו MathML אין להם innerText, ולכן textContent
  const textBlocks = () => [...new Set(textNodes().map(t => t.parentElement))].map(el => {
    const full = el.innerText ?? el.textContent;
    const text = full.length <= 400 ? full
      : [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(' ');
    return { el, lines: text.split(/[.!?\n]/).map(l => l.trim()).filter(Boolean) };
  });
  const checks = {
    imgAlt() {
      const imgs = [...document.querySelectorAll('img')].filter(visible);
      // F65: תמונה בלי alt
      const missing = imgs.filter(img => !img.hasAttribute('alt'));
      // F30: alt שהוא שם קובץ או מילת מילוי, ולא תיאור
      const FILLER = /^(\S+\.(jpe?g|png|gif|svg|webp|bmp|tiff?)|(img|image|dsc|photo|screenshot)[-_ ]?\d+|image|img|picture|photo|graphic|placeholder|תמונה|צילום|איור)$/i;
      const filler = imgs.filter(img => FILLER.test((img.getAttribute('alt') || '').trim()));
      // F39: תמונה דקורטיבית (מרווח, קו) עם alt שאינו ריק. צריך alt="".
      // לא לפי גודל: תמונות שנטענות בעצלות הן פיקסל אחד עד שהן נטענות, וה-alt שלהן נכון
      const SPACER = /^(spacer|space|blank|transparent|pixel|dot|line|separator|filler|decoration|[*_\-.|])$/i;
      const decorative = imgs.filter(img => SPACER.test((img.getAttribute('alt') || '').trim()));
      // F65: אזור במפת תמונה בלי alt, במפה של תמונה מוצגת
      const maps = imgs.filter(img => img.useMap).map(img => document.querySelector(`map[name="${CSS.escape(img.useMap.replace(/^#/, ''))}"]`)).filter(Boolean);
      const areas = maps.flatMap(m => [...m.querySelectorAll('area[href]')]).filter(a => !a.hasAttribute('alt'));
      // מולטימדיה משובצת (שורה ראשונה של 1.1.1 בטופס): role="img", object ו-embed בלי חלופה טקסטואלית
      const embedded = [...document.querySelectorAll('[role="img"], object, embed')].filter(el =>
        visible(el) && el.offsetWidth > 1 && el.offsetHeight > 1 && !el.closest('a, button') &&
        !(el.tagName === 'OBJECT' ? accName(el) || el.textContent.trim() : accName(el)));

      const problems = [];
      if (missing.length) problems.push(`נמצאו ${missing.length} תמונות בלי alt`);
      if (filler.length) problems.push(`נמצאו ${filler.length} תמונות שה-alt שלהן הוא שם קובץ או מילת מילוי`);
      if (decorative.length) problems.push(`נמצאו ${decorative.length} תמונות דקורטיביות עם alt שאינו ריק`);
      if (areas.length) problems.push(`נמצאו ${areas.length} אזורים במפת תמונה בלי alt`);
      if (embedded.length) problems.push(`נמצאו ${embedded.length} רכיבי מולטימדיה משובצים בלי חלופה טקסטואלית`);
      // אזור במפה אין לו מסגרת משלו, אז מסמנים את התמונה של המפה
      const mapImg = a => imgs.find(img => img.useMap && img.useMap.replace(/^#/, '') === a.parentElement.name);
      return {
        pass: problems.length === 0,
        detail: problems.length ? problems.join('; ') : `${imgs.length} תמונות, לכולן יש alt מתאים`,
        els: missing.concat(filler, decorative, areas.map(mapImg).filter(Boolean), embedded)
      };
    },
    pageLang() {
      const lang = document.documentElement.getAttribute('lang');
      return { pass: !!lang, detail: lang ? `lang="${lang}"` : 'חסר מאפיין lang' };
    },
    pageTitle() {
      const t = document.title.trim();
      return { pass: !!t, detail: t ? `"${t.slice(0, 40)}"` : 'לעמוד אין כותרת' };
    },
    formLabels(){
      const fields = [...document.querySelectorAll('input, select, textarea')].filter(el => visible(el) &&
        !['hidden', 'submit', 'button', 'reset', 'image'].includes((el.type || '').toLowerCase()));

      const bad = fields.filter(el =>
        !(el.labels && el.labels.length) &&
        !el.getAttribute('aria-label') &&
        !el.getAttribute('aria-labelledby')&&
        !el.title);

        return{
            pass: bad.length ==0,
             detail: bad.length ? `נמצאו ${bad.length} שדות בלי תווית`
              : (fields.length ? 'לכל השדות יש תווית' : 'אין שדות טופס בעמוד'),
            els: bad
        };
      
    },
    emptyLinks(){
      const links = [...document.querySelectorAll('a[href]')].filter(visible);

      const bad = links.filter(a => { 
        const text = (a.innerText || '').trim();
        const label = accName(a);
        const imgAlt = [...a.querySelectorAll('img[alt]')].some(img =>img.alt.trim());
        return !text && !label && !imgAlt;
      });

      return{
        pass:bad.length ===0,
        detail: bad.length ? `נמצאו ${bad.length} קישורים בלי טקסט` : 'לכל הקישורים יש טקסט',
        els: bad
      };
    },
    accStatement(){
         const found = [...document.querySelectorAll('a[href]')].some(a =>
        /נגישות|accessibility/i.test(
          (a.innerText || '') + ' ' + (a.getAttribute('aria-label') || '') + ' ' + a.href));
      return {
        pass: found,
        detail: found ? 'נמצא קישור להצהרת נגישות' : 'לא נמצא קישור להצהרת נגישות'
      };
    },
    headings(){
      const hs = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(visible);
      const problems = [], els = [];

      if(!hs.some(h=> h.tagName ==='H1')) problems.push('אין כותרת H1');
      for(let i = 1; i<hs.length; i++){
        const prev = +hs[i-1].tagName[1], cur = +hs[i].tagName[1];
        if(cur > prev +1) { problems.push(`דילוג מ-H${prev} ל-H${cur}`); els.push(hs[i]); }
      }
      return {
        pass: problems.length === 0,
        detail: problems.length ? problems.slice(0, 3).join('; ')
                                : `${hs.length} כותרות, המבנה תקין`,
        els
      };
    },
    buttonNames(){
      const btns = [...document.querySelectorAll('button, [role="button"], input[type="button"], input[type="image"]')].filter(visible);
      const badBtns = btns.filter(b => !accName(b) && !(b.type === 'image' ? b.alt : b.value));
      // הטופס דורש גם title לכל iframe. מדלגים על פיקסלים של מעקב
      const badFrames = [...document.querySelectorAll('iframe')].filter(f =>
        visible(f) && f.offsetWidth > 1 && f.offsetHeight > 1 && !accName(f));

      const problems = [];
      if (badBtns.length) problems.push(`נמצאו ${badBtns.length} כפתורים בלי שם`);
      if (badFrames.length) problems.push(`נמצאו ${badFrames.length} מסגרות iframe בלי title`);
      return {
        pass: problems.length === 0,
        detail: problems.length ? problems.join('; ') : `${btns.length} כפתורים, לכולם יש שם`,
        els: badBtns.concat(badFrames)
      };
    },
    audioTranscript(){
      const players = [...document.querySelectorAll('audio')].filter(visible), n = players.length;
      const pass = !n || hasTranscript();
      return { pass, detail: !n ? 'אין נגני אודיו בעמוד' : pass ? 'נמצא תמליל בעמוד' : `נמצאו ${n} נגני אודיו בלי תמליל בעמוד`, els: pass ? [] : players };
    },
    videoCaptions(){
      const vids = videos();
      const els = vids.filter(v => !hasTrack(v, ['captions', 'subtitles'])), n = els.length;
      // אי אפשר לקרוא את תוכן הנגן המוטמע, אז רק מזכירים אותו
      const embeds = [...document.querySelectorAll('iframe[src]')].filter(f =>
        visible(f) && /youtube|youtu\.be|vimeo/i.test(f.src)).length;
      return {
        pass: n === 0,
        detail: (n ? `נמצאו ${n} סרטונים בלי כתוביות` : vids.length ? 'לכל הסרטונים יש כתוביות' : 'אין תגיות video בעמוד')
          + (embeds ? `; ${embeds} סרטונים מוטמעים לבדיקה ידנית` : ''),
        els
      };
    },
    mediaAlternative(){
      const vids = videos();
      const els = hasTranscript() ? [] : vids.filter(v => !hasTrack(v, ['descriptions'])), n = els.length;
      return {
        pass: n === 0,
        detail: n ? `נמצאו ${n} סרטונים בלי תיאור או תמליל` : vids.length ? 'נמצא תיאור או תמליל לסרטונים' : 'אין תגיות video בעמוד',
        els
      };
    },
    dataTables(){
      // טבלת נתונים: לפחות 2 שורות ו-2 עמודות, בלי טבלה פנימית ובלי role של עימוד
      const tables = [...document.querySelectorAll('table')].filter(t =>
        visible(t) && !/^(presentation|none)$/.test(t.getAttribute('role') || '') &&
        !t.querySelector('table') && t.rows.length > 1 && [...t.rows].some(r => r.cells.length > 1));
      const els = tables.filter(t => !t.querySelector('th, [scope], [role="columnheader"], [role="rowheader"]')), n = els.length;
      return {
        pass: n === 0,
        detail: n ? `נמצאו ${n} טבלאות בלי תאי כותרת (th)` : tables.length ? 'לכל הטבלאות יש תאי כותרת' : 'אין טבלאות נתונים בעמוד',
        els
      };
    },
    autoplayAudio(){
      // בכוונה בלי סינון לפי תצוגה: גם נגן מוסתר נשמע. עד 3 שניות מותר
      const els = [...document.querySelectorAll('audio[autoplay], video[autoplay]')].filter(m =>
        !m.muted && !m.controls && !(m.duration <= 3 && !m.loop)), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} נגנים שמתנגנים אוטומטית בלי פקדי עצירה` : 'אין סאונד אוטומטי בלי פקדים', els };
    },
    contrast(){
      const els = new Set(textNodes().filter(t => /[\p{L}\p{N}]/u.test(t.data)).map(t => t.parentElement));
      let n = 0, min = 21;
      const bad = [];
      for (const el of els) {
        const box = el.getBoundingClientRect();
        // מדלגים על טקסט לקוראי מסך בלבד, טקסט שקוף לגמרי ופקדים מושבתים
        if (box.width <= 1 || box.height <= 1 || el.closest(':disabled, [aria-disabled="true"]') ||
            !el.checkVisibility({ checkOpacity: true })) continue;
        const bg = background(el);
        if (!bg) continue;
        const cs = getComputedStyle(el), size = parseFloat(cs.fontSize);
        const large = size >= 24 || (size >= 18.66 && cs.fontWeight >= 700);   // 18pt, או 14pt מודגש
        const ratio = contrastRatio(blend(rgba(cs.color), bg), bg);
        if (ratio < (large ? 3 : 4.5)) { n++; min = Math.min(min, ratio); bad.push(el); }
      }
      return {
        pass: n === 0,
        detail: n ? `נמצאו ${n} רכיבי טקסט בניגודיות נמוכה (הנמוכה ביותר ${(Math.floor(min * 100) / 100)}:1)` : 'הניגודיות תקינה בטקסטים שנבדקו',
        els: bad
      };
    },
    linkColor(){
      const bad = [...document.querySelectorAll('p a[href], li a[href], dd a[href], td a[href]')].filter(a => {
        const parent = a.parentElement, cs = getComputedStyle(a), ps = getComputedStyle(parent);
        // רק קישור שמשולב בתוך משפט
        const around = [...parent.childNodes].filter(c => c.nodeType === 3).map(c => c.data.trim()).join('');
        if (!visible(a) || !a.innerText.trim() || around.length < 10 || cs.display !== 'inline') return false;
        // סימון שאינו צבע: קו תחתון, מסגרת, רקע, משקל, הטיה, גודל או אייקון
        const underline = [a, ...a.querySelectorAll('*')].some(e => getComputedStyle(e).textDecorationLine !== 'none');
        const marked = underline || parseFloat(cs.borderBottomWidth) > 0 || cs.backgroundImage !== 'none' ||
          rgba(cs.backgroundColor)[3] > 0 || cs.fontWeight !== ps.fontWeight || cs.fontStyle !== ps.fontStyle ||
          cs.fontSize !== ps.fontSize || a.querySelector('img, svg');
        return !marked && contrastRatio(rgba(cs.color), rgba(ps.color)) < 3;
      });
      return {
        pass: bad.length === 0,
        detail: bad.length ? `נמצאו ${bad.length} קישורים שנבדלים מהטקסט רק בצבע` : 'לא נמצאו קישורים שמסומנים רק בצבע',
        els: bad
      };
    },
    viewportZoom(){
      const meta = document.querySelector('meta[name="viewport" i]');
      const content = meta ? meta.content : '';
      const max = content.match(/maximum-scale\s*=\s*([\d.]+)/i);
      // צריך לאפשר הגדלה של 200% לפחות
      const blocked = /user-scalable\s*=\s*(no|0)/i.test(content) || (max && +max[1] < 2);
      return { pass: !blocked, detail: blocked ? `ההגדלה חסומה: ${content}` : 'ההגדלה לא חסומה' };
    },
    keyboardAccess(){
      // מדלגים על תוויות ועל עטיפות שיש בתוכן פקד רגיל
      const els = [...document.querySelectorAll('body [onclick]')].filter(el =>
        visible(el) && !el.matches(FOCUSABLE) && !el.closest('label, a[href], button') && !el.querySelector(FOCUSABLE)), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} אלמנטים לחיצים שלא נגישים במקלדת` : 'לא נמצאו אלמנטים עם onclick שלא נגישים במקלדת', els };
    },
    tabindexOrder(){
      const els = [...document.querySelectorAll('[tabindex]')].filter(el => visible(el) && el.tabIndex > 0), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} אלמנטים עם tabindex חיובי` : 'אין tabindex חיובי', els };
    },
    metaRefresh(){
      // 0 הוא הפניה מיידית, ומעל 20 שעות יש פטור
      const times = [...document.querySelectorAll('meta[http-equiv="refresh" i]')].map(m => parseFloat(m.content))
        .filter(s => s > 0 && s <= 72000);
      return { pass: times.length === 0, detail: times.length ? `העמוד מתרענן או עובר אוטומטית אחרי ${times[0]} שניות` : 'אין רענון אוטומטי בתגית meta' };
    },
    movingContent(){
      const els = [...document.querySelectorAll('marquee, blink')].filter(visible), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} תגיות marquee או blink` : 'אין תגיות marquee או blink', els };
    },
    skipLink(){
      const found = [...document.querySelectorAll('a[href*="#"]')].some(a => {
        if (!visible(a) || !/דלג|דילוג|skip|jump to/i.test(accName(a))) return false;
        let id = a.hash.slice(1);
        try { id = decodeURIComponent(id); } catch (e) { /* נשארים עם הערך המקורי */ }
        return !!id && !!(document.getElementById(id) || document.getElementsByName(id).length);
      });
      return { pass: found, detail: found ? 'נמצא קישור דילוג לתוכן' : 'לא נמצא קישור "דלג לתוכן" עם יעד קיים' };
    },
    multipleWays(){
      const search = [...document.querySelectorAll('input[type="search"], [role="search"], input[name="q"], input[name="s"]')].some(visible);
      const sitemap = [...document.querySelectorAll('a[href]')].some(a => visible(a) && /מפת ה?אתר|site ?map/i.test(accName(a)));
      return {
        pass: search || sitemap,
        detail: search ? 'נמצא חיפוש באתר' : sitemap ? 'נמצא קישור למפת אתר' : 'לא נמצאו חיפוש או מפת אתר'
      };
    },
    emptyHeadings(){
      const els = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(h => visible(h) && !accName(h)), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} כותרות ריקות` : 'אין כותרות ריקות', els };
    },
    focusVisible(){
      const removes = [], adds = [];   // סלקטורים שמבטלים קו מתאר, וסלקטורים שנותנים סימון פוקוס
      const collect = list => {
        for (const rule of list) {
          if (rule.media && !matchMedia(rule.media.mediaText).matches) continue;
          if (rule.selectorText) {
            const s = rule.style, focus = rule.selectorText.includes(':focus');
            const none = s.outlineStyle === 'none' || parseFloat(s.outlineWidth) === 0;
            const shown = (s.outlineStyle && !none) ||
              /(^|;)\s*(box-shadow|border|background|text-decoration)[\w-]*:\s*(?!none|0|initial)/.test(s.cssText);
            for (const sel of rule.selectorText.split(',')) {
              if (none && !shown && !sel.includes(':not(:focus-visible)')) removes.push(sel);
              if (focus && shown && sel.includes(':focus')) adds.push(sel);
            }
          } else if (rule.cssRules) collect(rule.cssRules);
        }
      };
      for (const sheet of document.styleSheets) {
        try { collect(sheet.cssRules); } catch (e) { /* קובץ עיצוב מאתר אחר, הדפדפן חוסם קריאה */ }
      }
      // בודקים אם הסלקטור יחול על האלמנט כשיהיה בפוקוס
      const applies = (el, sel) => {
        const base = sel.replace(/::[\w-]+/g, '').replace(/:focus(-visible|-within)?/g, '').trim().replace(/^$|([>+~\s])$/, '$1*');
        try { return sel.includes(':focus-within') ? !!el.closest(base) : el.matches(base); } catch (e) { return false; }
      };
      const els = [...document.querySelectorAll(FOCUSABLE)].filter(el =>
        visible(el) && !el.disabled && el.tabIndex >= 0 &&
        (el.style.outlineStyle === 'none' || removes.some(s => applies(el, s))) &&
        !adds.some(s => applies(el, s))), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} רכיבים בלי סימון פוקוס` : 'לא נמצא ביטול של סימון הפוקוס', els };
    },
    langParts(){
      const scripts = { he: /[\u0590-\u05FF]/g, ar: /[\u0600-\u06FF]/g, ru: /[\u0400-\u04FF]/g, en: /[A-Za-z\u00C0-\u024F]/g };
      // לכל שפה מוכרת – האותיות שלה
      const family = { he: 'he', iw: 'he', yi: 'he', ar: 'ar', fa: 'ar', ur: 'ar', ru: 'ru', uk: 'ru', bg: 'ru',
        en: 'en', fr: 'en', es: 'en', de: 'en', it: 'en', pt: 'en', nl: 'en', pl: 'en', ro: 'en', tr: 'en' };
      const nodes = textNodes().filter(t => {
        const holder = t.parentElement.closest('[lang]');
        const expected = holder && family[holder.getAttribute('lang').toLowerCase().split('-')[0]];
        if (!expected || t.data.trim().split(/\s+/).length < 5 || t.parentElement.closest('code, pre')) return false;
        const count = k => (t.data.match(scripts[k]) || []).length;
        const total = Object.keys(scripts).reduce((sum, k) => sum + count(k), 0);
        return total >= 15 && count(expected) / total < 0.2;
      }), n = nodes.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} קטעים בשפה אחרת בלי lang מתאים` : 'לא נמצאו קטעים ארוכים בשפה שלא סומנה',
        els: nodes.map(t => t.parentElement) };
    },
    onFocusChange(){
      const els = [...document.querySelectorAll('[onfocus]')].filter(el => {
        const code = el.getAttribute('onfocus');
        return visible(el) && (CONTEXT_CHANGE.test(code) || /\.blur\(/.test(code));
      }), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} רכיבים שגורמים לשינוי כשהם מקבלים פוקוס` : 'לא נמצא שינוי בעת קבלת פוקוס', els };
    },
    onInputChange(){
      const els = [...document.querySelectorAll('[onchange], [oninput]')].filter(el =>
        visible(el) && CONTEXT_CHANGE.test(`${el.getAttribute('onchange')} ${el.getAttribute('oninput')}`)), n = els.length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} שדות שגורמים לשינוי אוטומטי כשמשנים ערך` : 'לא נמצא שינוי אוטומטי בעת קלט', els };
    },
    duplicateIds(){
      const count = {};
      for (const el of document.querySelectorAll('[id]')) {
        // המפתח עם # כדי שמזהים כמו constructor לא יתנגשו
        if (el.id && visible(el)) count['#' + el.id] = (count['#' + el.id] || 0) + 1;
      }
      const dups = Object.keys(count).filter(k => count[k] > 1);
      return {
        pass: dups.length === 0,
        detail: dups.length ? `נמצאו ${dups.length} מזהים כפולים: ${dups.slice(0, 3).join(', ')}` : 'כל המזהים ייחודיים',
        els: [...document.querySelectorAll('[id]')].filter(el => visible(el) && dups.includes('#' + el.id))
      };
    },
    privacyNotice(){
      const forms = personalForms();
      // ההודעה צריכה להיות בטופס עצמו או באזור שסביבו, לא רק בקצה אחר של העמוד
      const scope = box => box.tagName === 'FORM' && !box.parentElement.matches('body, main') ? box.parentElement : box;
      const has = (box, re) => re.test(scope(box).innerText) || findLink(scope(box), re, true);
      const bad = forms.filter(box => !has(box, PRIVACY) && !has(box, TERMS));
      const termsOnly = forms.filter(box => !has(box, PRIVACY) && has(box, TERMS)).length;
      return {
        pass: bad.length === 0,
        detail: (!forms.length ? 'לא נמצאו טפסים שאוספים מידע אישי'
          : bad.length ? `נמצאו ${bad.length} מתוך ${forms.length} טפסים שאוספים מידע אישי בלי הודעת פרטיות`
          : `ליד כל ${forms.length} הטפסים שאוספים מידע אישי יש הודעת פרטיות`)
          + (termsOnly ? `; ליד ${termsOnly} מהם יש רק קישור לתקנון. צריך לוודא שהוא כולל את פרטי האיסוף` : ''),
        els: bad
      };
    },
    trackersPolicy(){
      // בכוונה בלי סינון לפי תצוגה: סקריפטים ופיקסלים של מעקב לא מוצגים
      const TRACKERS = {
        'Google Analytics': /google-analytics\.com|googletagmanager\.com/,
        'Google Ads': /doubleclick\.net|googleadservices\.com/,
        'Meta Pixel': /connect\.facebook\.net|facebook\.com\/tr/,
        'Hotjar': /hotjar\.com/,
        'Microsoft Clarity': /clarity\.ms/,
        'TikTok Pixel': /analytics\.tiktok\.com/,
        'LinkedIn Insight': /snap\.licdn\.com|px\.ads\.linkedin\.com/,
        'Taboola': /taboola\.com/,
        'Outbrain': /outbrain\.com/
      };
      const urls = [...document.querySelectorAll('script[src], iframe[src], img[src]')].map(e => e.src)
        .concat(performance.getEntriesByType('resource').map(e => e.name));
      const found = Object.keys(TRACKERS).filter(name => urls.some(u => TRACKERS[name].test(u)));
      // כמו בהצהרת נגישות, גם קישור מוסתר (למשל בתפריט סגור) נחשב
      const policy = findLink(document, PRIVACY, false), terms = findLink(document, TERMS, false);
      return {
        pass: !found.length || policy || terms,
        detail: !found.length ? 'לא נמצאו שירותי מעקב מוכרים'
          : `נמצאו ${found.length} שירותי מעקב (${found.join(', ')})` + (policy ? ' ויש קישור למדיניות פרטיות'
          : terms ? ' ויש רק קישור לתקנון או לתנאי שימוש. צריך לוודא שהם מתארים את המעקב' : ' בלי קישור למדיניות פרטיות')
      };
    },
    secureTransfer(){
      // טפסים עם מידע אישי או סיסמה
      const boxes = new Set(personalForms());
      for (const el of document.querySelectorAll('input[type="password"]')) if (visible(el)) boxes.add(el.form || document.body);
      const bad = [...boxes].filter(box => insecure(location.href) ||
        (box.tagName === 'FORM' && insecure(box.getAttribute('action') ? box.action : location.href)));
      return {
        pass: bad.length === 0,
        detail: !boxes.size ? 'לא נמצאו טפסים שאוספים מידע אישי'
          : bad.length ? `נמצאו ${bad.length} טפסים שנשלחים בחיבור לא מוצפן (http)`
          : `אף אחד מ-${boxes.size} הטפסים עם מידע אישי לא נשלח ב-http`,
        els: bad
      };
    },
    preCheckedConsent(){
      const boxes = marketingBoxes(), bad = boxes.filter(isChecked);
      return {
        pass: bad.length === 0,
        detail: !boxes.length ? 'לא נמצאו תיבות הסכמה לדיוור'
          : bad.length ? `נמצאו ${bad.length} תיבות הסכמה לדיוור שמסומנות מראש`
          : `${boxes.length} תיבות הסכמה לדיוור, אף אחת לא מסומנת מראש`,
        els: bad.map(shown)
      };
    },
    bundledConsent(){
      const boxes = marketingBoxes();
      const required = boxes.filter(el => el.required || el.getAttribute('aria-required') === 'true');
      // הסכמה לתקנון באותה תיבה. אזכור של מדיניות הפרטיות (למשל איך להסיר את עצמך) לא נחשב
      const AGREE_TERMS = /(קראתי|מאשר|מסכים|מסכימ|agree|accept)[^.!?\n]{0,40}(תקנון|תנאי|מדיניות|terms|policy)/i;
      const withTerms = boxes.filter(el => !required.includes(el) && AGREE_TERMS.test(boxText(el)));
      // "בשליחת הטופס אני מאשר קבלת דיוור" בטופס שאוסף יותר משדה אישי אחד.
      // טופס עם שדה אחד הוא בדרך כלל הרשמה לניוזלטר, ושם ההרשמה היא ההסכמה
      const IMPLIED = /(בלחיצה|בשליחת|בהרשמה|בהשארת|במילוי|by (clicking|submitting|signing))[^.!?\n]{0,100}(מאשר|מסכים|מסכימ|agree|consent)/i;
      const implied = [...document.forms].filter(f => visible(f) &&
        [...f.elements].filter(el => visible(el) && personalField(el)).length >= 2 &&
        f.innerText.split(/[.!?\n]/).some(line => IMPLIED.test(line) && MARKETING.test(line)));
      const problems = [];
      if (required.length) problems.push(`נמצאו ${required.length} תיבות דיוור שהן חובה`);
      if (withTerms.length) problems.push(`נמצאו ${withTerms.length} תיבות שמחברות תקנון ודיוור`);
      if (implied.length) problems.push(`נמצאו ${implied.length} טפסים שבהם השליחה נחשבת להסכמה לדיוור`);
      return {
        pass: problems.length === 0,
        detail: problems.length ? problems.join('; ') : 'לא נמצאה הסכמה לדיוור שמחוברת לפעולה אחרת',
        els: required.concat(withTerms).map(shown).concat(implied)
      };
    },
    businessDetails(){
      if (!isShop()) return NOT_SHOP;
      const text = document.body.innerText;
      // מספר עוסק, ח"פ או מספר חברה: 8-9 ספרות אחרי הכינוי
      const id = /(ח\.?\s?פ|ע\.?\s?מ|עוסק מורשה|עוסק פטור|מספר עוסק|מס['׳]? עוסק|מספר חברה|ח\.?\s?צ|company (no|number)|vat (no|number))\D{0,15}\d{8,9}/i.test(text);
      const terms = findLink(document, TERMS, false);
      const phone = /(^|\D)(0\d{1,2}[-\s]?\d{7}|\*\d{4}|1[-\s]?[78]00[-\s]?\d{2,3}[-\s]?\d{3,4})(\D|$)/.test(text);
      const contact = phone || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text) ||
        findLink(document, /צור קשר|צרו קשר|יצירת קשר|contact|mailto:|tel:/i, false);
      const missing = [];
      if (!id && !terms) missing.push('מספר עוסק או ח"פ');
      if (!contact) missing.push('דרך ליצור קשר');
      return {
        pass: missing.length === 0,
        detail: missing.length ? `חסרים בעמוד: ${missing.join(', ')}`
          : id ? 'נמצאו מספר עוסק ודרך ליצור קשר'
          : 'נמצאה דרך ליצור קשר. מספר העוסק לא מופיע בעמוד, צריך לוודא שהוא מופיע בתקנון'
      };
    },
    cancellationPolicy(){
      if (!isShop()) return NOT_SHOP;
      const CANCEL = /ביטול עסקה|ביטול הזמנה|מדיניות ביטול|ביטולים|החזרות|מדיניות החזרה|החזרת מוצר|החזר כספי|refund|returns|return policy|cancellation/i;
      // כמו בהצהרת נגישות, גם קישור מוסתר (בתפריט סגור) נחשב
      const link = findLink(document, CANCEL, false);
      const heading = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, summary')].some(h => visible(h) && CANCEL.test(h.innerText));
      return {
        pass: link || heading,
        detail: link ? 'נמצא קישור למדיניות ביטול או החזרות' : heading ? 'נמצא פרק על ביטול עסקה בעמוד' : 'לא נמצאו קישור או פרק על ביטול עסקה'
      };
    },
    vatIncluded(){
      const EXCL = /(לא|ללא|לפני|אינו|אינם|אינה)\s*(כולל|כוללים|כוללת)?\s*מע["״']?מ|\+\s*מע["״']?מ|excl(\.|uding)?\s*vat|\+\s*vat|plus vat/i;
      // צריך מספר באותו משפט. באילת אין מע"מ, ומותר לכתוב זאת
      const bad = textBlocks().filter(({ lines }) => lines.some(l => EXCL.test(l) && /\d/.test(l) && !/אילת/.test(l))).map(b => b.el);
      return {
        pass: bad.length === 0,
        detail: bad.length ? `נמצאו ${bad.length} מחירים שמוצגים בלי מע"מ` : 'לא נמצאו מחירים שמוצגים בלי מע"מ',
        els: bad
      };
    },
    refundClaims(){
      const NO_REFUND = /(אין|לא\s(יתקבלו|תתקבלנה|ניתן(\sלבצע)?|נבצע|יינתנו?|מתבצעות|מקבלים))\s(החזרות|החזר כספי|ביטולים|ביטול עסקה)|(זיכוי|לזיכוי|בזיכוי|החלפה)\s(בלבד|רק)|רק\s(זיכוי|החלפה|בזיכוי)|no refunds?|store credit only|all sales (are )?final/i;
      // מותר: אחרי 14 יום (או אחרי תקופת הביטול), ומוצרים שהחוק פוטר
      const later = l => [...l.matchAll(/(\d+)\s*(יום|ימים|ימי|days)/g)].some(m => +m[1] >= 14) || /שבועיים|תקופת הביטול/.test(l);
      const EXEMPT = /(יוצרו|שיוצרו|יוצר|הוזמנו|בהזמנה|מותאמים)\s(במיוחד|אישית|לפי)|מזון|הלבשה תחתונה|בגדי ים|מוצרי היגיינה|תוכנה|פגום|פגומים/;
      const bad = textBlocks().filter(({ lines }) => lines.some(l => NO_REFUND.test(l) && !later(l) && !EXEMPT.test(l))).map(b => b.el);
      return {
        pass: bad.length === 0,
        detail: bad.length ? `נמצאו ${bad.length} הודעות ששוללות ביטול או החזר כספי` : 'לא נמצאה שלילה של זכות הביטול',
        els: bad
      };
    }
  }
  // els: האלמנטים שהבדיקה מצאה. אי אפשר להחזיר אותם לחלון התוסף, אז מחזירים רק את מספרם,
  // ושומרים אותם בעולם המבודד של התוסף. highlight מוצאת אותם שם, והאתר עצמו לא רואה אותם
  const out = {}, found = {};
  for (const name of names) {
    // בדיקה שנכשלת בשגיאה לא מפילה את כל הסריקה. היא עוברת לרשימה הידנית, עם "הבדיקה האוטומטית לא רצה"
    let r = null;
    try { r = checks[name] ? checks[name]() : null; } catch (e) { r = null; }
    if (r && r.els) {
      found[name] = [...new Set(r.els)].filter(el => el && el !== document.body && el !== document.documentElement);
      r.marked = found[name].length;
      delete r.els;
    }
    out[name] = r;
  }
  window.__legalcheck = found;
  return out;
}
