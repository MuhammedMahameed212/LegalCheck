// מריץ את runChecks על עמודי הדמו: כל בדיקה צריכה להיכשל בעמוד ה-bad של התחום שלה ולעבור בעמוד ה-good.
// הרצה (דורש Chrome מותקן): npm i --no-save playwright-core && node demo-site/run-checks.js
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

const ext = path.join(__dirname, '..', 'extension');
const rules = JSON.parse(fs.readFileSync(path.join(ext, 'rules.json'), 'utf8'));
const source = fs.readFileSync(path.join(ext, 'popup.js'), 'utf8');
// רק הפונקציה עצמה, כמו ב-executeScript. אם היא תלויה במשהו חיצוני, ההרצה תיכשל
const runChecks = source.slice(source.indexOf('function runChecks'));
// לכל תחום יש זוג עמודים: <קידומת>-bad.html ו-<קידומת>-good.html
const PAGES = { 'נגישות': 'a11y', 'פרטיות': 'privacy' };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const names = rules.filter(r => r.check).map(r => r.check);
  const scan = async file => {
    const page = await browser.newPage();
    // עמודי הדמו מכילים תגיות של שירותי מעקב. חוסמים כל בקשה שיוצאת מהמחשב
    await page.route(/^https?:/, route => route.abort());
    await page.goto(pathToFileURL(path.join(__dirname, file)).href);
    const res = await page.evaluate(`(${runChecks})(${JSON.stringify(names)})`);
    await page.close();
    return res;
  };
  try {
    const results = {};
    for (const area of new Set(rules.map(r => r.area))) {
      if (!PAGES[area]) throw new Error(`אין עמודי דמו לתחום "${area}"`);
      results[area] = { bad: await scan(`${PAGES[area]}-bad.html`), good: await scan(`${PAGES[area]}-good.html`) };
    }
    let failed = 0;
    for (const { id, area, check } of rules.filter(r => r.check)) {
      const b = results[area].bad[check], g = results[area].good[check];
      const ok = b && g && !b.pass && g.pass;
      if (!ok) failed++;
      console.log(`${ok ? 'OK  ' : 'FAIL'} ${id} ${check}\n     bad:  ${b ? `${b.pass ? '✅' : '❌'} ${b.detail}` : 'הבדיקה לא קיימת'}\n     good: ${g ? `${g.pass ? '✅' : '❌'} ${g.detail}` : 'הבדיקה לא קיימת'}`);
    }
    console.log(`\n${names.length - failed}/${names.length} בדיקות התנהגו כמצופה`);
    process.exitCode = failed ? 1 : 0;
  } finally {
    await browser.close();
  }
})();
