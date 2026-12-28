// לחיצה על הכפתור: מריצים את הבדיקה על העמוד הפתוח
document.getElementById('scan').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: checkAccessibility
    });
    show(result);
  } catch (e) {
    document.getElementById('results').textContent = 'אי אפשר לסרוק את העמוד הזה. נסו אתר רגיל.';
  }
});

// הפונקציה הזו רצה בתוך העמוד עצמו
function checkAccessibility() {
  const noAlt = [...document.querySelectorAll('img')].filter(img => !img.hasAttribute('alt'));
  const lang = document.documentElement.getAttribute('lang');
  return [
    { name: 'תמונות עם טקסט חלופי', criterion: '1.1.1', pass: noAlt.length === 0,
      detail: noAlt.length ? `נמצאו ${noAlt.length} תמונות בלי alt` : 'לכל התמונות יש alt' },
    { name: 'שפת העמוד מוגדרת', criterion: '3.1.1', pass: !!lang,
      detail: lang ? `lang="${lang}"` : 'חסר מאפיין lang' }
  ];
}

// הצגת התוצאות בחלון
function show(checks) {
  const ul = document.getElementById('results');
  ul.innerHTML = '';
  for (const c of checks) {
    const li = document.createElement('li');
    li.textContent = `${c.pass ? '✅' : '❌'} ${c.name} (קריטריון ${c.criterion}, תקנה 35א): ${c.detail}`;
    ul.appendChild(li);
  }
}