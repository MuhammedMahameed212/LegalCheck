// LegalCheck – סריקת נגישות לפי מאגר הכללים (rules.json)

document.getElementById('scan').addEventListener('click', async () => {
  const out = document.getElementById('results');
  out.textContent = 'סורק…';

  // 1. טוענים את מאגר הכללים מהקובץ
  const rules = await (await fetch('rules.json')).json();

  // 2. מריצים בעמוד את כל הבדיקות האוטומטיות שמופיעות במאגר
  const names = rules.filter(r => r.check).map(r => r.check);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let results;
  try {
    [{ result: results }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: runChecks,
      args: [names]
    });
  } catch (e) {
    out.textContent = 'אי אפשר לסרוק את העמוד הזה. נסו אתר רגיל.';
    return;
  }

  // 3. לולאה על כל סעיפי המאגר
  out.innerHTML = '';
  let manual = 0;
  for (const rule of rules) {
    const r = rule.check ? results[rule.check] : null;
    if (!r) { manual++; continue; }        // אין בדיקה אוטומטית → בדיקה ידנית
    const li = document.createElement('li');
    li.textContent = `${r.pass ? '✅' : '❌'} ${rule.id} ${rule.name}: ${r.detail}`;
    li.title = rule.law;                    // מעבר עכבר מציג את הבסיס החוקי
    out.appendChild(li);
  }
  const li = document.createElement('li');
  li.textContent = `ℹ️ ${manual} קריטריונים נוספים דורשים בדיקה ידנית`;
  out.appendChild(li);
});

// הפונקציה הזו רצה בתוך העמוד. כל בדיקה חדשה מתווספת כאן, עם אותו שם כמו בשדה check ב-rules.json
function runChecks(names) {
  const checks = {
    imgAlt() {
      const n = [...document.querySelectorAll('img')].filter(img => !img.hasAttribute('alt')).length;
      return { pass: n === 0, detail: n ? `נמצאו ${n} תמונות בלי alt` : 'לכל התמונות יש alt' };
    },
    pageLang() {
      const lang = document.documentElement.getAttribute('lang');
      return { pass: !!lang, detail: lang ? `lang="${lang}"` : 'חסר מאפיין lang' };
    },
    pageTitle() {
      const t = document.title.trim();
      return { pass: !!t, detail: t ? `"${t.slice(0, 40)}"` : 'לעמוד אין כותרת' };
    }
  };
  const out = {};
  for (const name of names) out[name] = checks[name] ? checks[name]() : null;
  return out;
}
