# LegalCheck

A Chrome extension that scans the open page for possible violations of Israeli law in four areas: accessibility (נגישות), privacy (פרטיות), spam (ספאם) and consumer protection (הגנת הצרכן). Everything runs locally in the browser, and nothing is sent anywhere.

A ✓ means the automatic check found no problem. It does not prove that the site complies with the law. Every check, its legal basis and its sources are in [`docs/LegalCheck-summary.md`](docs/LegalCheck-summary.md).

## Install the extension

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder of this repo.
4. Optional: pin LegalCheck from the puzzle icon in the toolbar, so you can see the failure count on its icon.

After pulling new changes, click the extension's reload button in `chrome://extensions`.

## Run the demo sites

`demo-site/` has two pages for each area. The `-bad` page has one deliberate violation for each check, and the `-good` page is the valid version, with edge cases that must not raise false alarms.

### 1. Start a local server

From the repo root:

```sh
python -m http.server 8000
```

On macOS or Linux use `python3`. Leave the terminal open while you test, and press Ctrl+C to stop the server.

You can skip the server and open the files directly. In that case, turn on **Allow access to file URLs** in the extension's details in `chrome://extensions`.

### 2. Open a page and scan

| Area | With violations | Valid version |
|---|---|---|
| נגישות | http://localhost:8000/demo-site/a11y-bad.html | http://localhost:8000/demo-site/a11y-good.html |
| פרטיות | http://localhost:8000/demo-site/privacy-bad.html | http://localhost:8000/demo-site/privacy-good.html |
| ספאם | http://localhost:8000/demo-site/spam-bad.html | http://localhost:8000/demo-site/spam-good.html |
| הגנת הצרכן | http://localhost:8000/demo-site/consumer-bad.html | http://localhost:8000/demo-site/consumer-good.html |

Click the LegalCheck icon, then **סרוק את האתר**.

### 3. What to expect

| Page | Area checked | `-bad` | `-good` |
|---|---|---|---|
| a11y | נגישות | 28 ❌ | 28 ✅ |
| privacy | פרטיות | 3 ❌ | 3 ✅ |
| spam | ספאם | 2 ❌ | 2 ✅ |
| consumer | הגנת הצרכן | 4 ❌ | 4 ✅ |

- Each page is built to test only its own area. Results in the other areas can be anything.
- Every page also lists 16 criteria that need a manual check.
- The icon shows the number of failures for that tab, or ✓ if there are none.
- Open a failed row to see the legal section, the requirement and what the check does not cover. Accessibility rules also link to the matching W3C failures.
- **סמן בעמוד** outlines the problem elements on the page. Click it again or press Esc to clear.
- The bar at the top of each page says which version you are on: red for violations, green for valid.
- The privacy pages load the Google tag with a fake id, to show tracker detection. That's the only request that leaves your computer.

## Run the automated tests

Needs Node and an installed Google Chrome. From the repo root:

```sh
npm i --no-save playwright-core   # once
node demo-site/run-checks.js
```

Every check must fail on its area's `-bad` page and pass on its `-good` page. The last line should be `37/37 בדיקות התנהגו כמצופה`.

Chrome does not allow scanning `chrome://` pages or the Chrome Web Store.
