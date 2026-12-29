// מריץ את runChecks על שני עמודי הדמו: כל בדיקה צריכה להיכשל ב-bad ולעבור ב-good.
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

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const names = rules.filter(r => r.check).map(r => r.check);
  const scan = async file => {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(__dirname, file)).href);
    const res = await page.evaluate(`(${runChecks})(${JSON.stringify(names)})`);
    await page.close();
    return res;
  };
  try {
    const bad = await scan('a11y-bad.html');
    const good = await scan('a11y-good.html');
    let failed = 0;
    for (const { id, check } of rules.filter(r => r.check)) {
      const b = bad[check], g = good[check];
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
