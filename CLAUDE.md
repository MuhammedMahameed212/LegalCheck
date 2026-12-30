# LegalCheck

Chrome extension (Manifest V3) for a cyber law course project. It scans the open page for compliance with the Israeli accessibility rules: regulation 35א, plus ת"י 5568, which is based on WCAG 2.0 AA. Everything runs locally in the browser.

## Files

| Path | What it is |
|---|---|
| `extension/` | The extension. This is the folder to load in Chrome |
| `extension/rules.json` | All criteria from the official form, plus 35ה (accessibility statement) |
| `extension/popup.js` | Popup logic, and `runChecks(names)`, which is injected into the page |
| `demo-site/a11y-bad.html` | One deliberate violation per check |
| `demo-site/a11y-good.html` | Valid version, plus edge cases that must not raise false alarms |
| `demo-site/run-checks.js` | Runs every check on both demo pages |
| `docs/*.xlsx` | The commission's form, sheet "בדיקת נגישות לאינטרנט" |
| `init_project/` | Early prototype, not used by the extension |

## How it works

1. The popup loads `rules.json` and collects the `check` names.
2. `chrome.scripting.executeScript` runs `runChecks(names)` in the page. It returns `{ checkName: { pass, detail } }`.
3. The popup loops over the rules and shows ✅ or ❌, with an expandable "בדיקה חלקית" note. Manual criteria are in an expandable list at the end.

Each rule has `id, name, level, law, description, check`, and exactly one of:
- `partial`: `check` is a function name, and `partial` says in Hebrew what it does not cover.
- `manual`: `check` is `null`, and `manual` says in Hebrew why it cannot be automated.

## Coverage: 38 rules

- **Fully automatic: 0.** Human judgment is always needed, so a ✅ does not prove compliance.
- **Partial: 28**

| Rule | Check | Rule | Check |
|---|---|---|---|
| 35ה | `accStatement` | 2.4.1 | `skipLink` |
| 1.1.1 | `imgAlt` | 2.4.2 | `pageTitle` |
| 1.2.1 | `audioTranscript` | 2.4.3 | `tabindexOrder` |
| 1.2.2 | `videoCaptions` | 2.4.4 | `emptyLinks` |
| 1.2.3 | `mediaAlternative` | 2.4.5 | `multipleWays` |
| 1.3.1 | `dataTables` | 2.4.6 | `emptyHeadings` |
| 1.4.1 | `linkColor` | 2.4.7 | `focusVisible` |
| 1.4.2 | `autoplayAudio` | 2.4.10 | `headings` |
| 1.4.3 | `contrast` | 3.1.1 | `pageLang` |
| 1.4.4 | `viewportZoom` | 3.1.2 | `langParts` |
| 2.1.1 | `keyboardAccess` | 3.2.1 | `onFocusChange` |
| 2.2.1 | `metaRefresh` | 3.2.2 | `onInputChange` |
| 2.2.2 | `movingContent` | 3.3.2 | `formLabels` |
| 4.1.1 | `duplicateIds` | 4.1.2 | `buttonNames` |

- **Manual: 10.** 1.2.5, 1.3.2, 1.3.3, 1.4.5, 2.1.2, 2.3.1, 3.2.3, 3.2.4, 3.3.1 (includes 3.3.3), 3.3.4

## Constraints

- `runChecks` must be self-contained, because Chrome serializes it. Shared helpers (`visible`, `accName`, `background`, `contrastRatio`...) go inside it, above `checks`.
- Check only displayed elements, using `visible(el)`. Exceptions: `autoplayAudio`, because hidden players are still heard, and checks on `<meta>`, `lang` or the title. `accStatement` also accepts a hidden link.
- No external libraries, no data sent anywhere, no permissions beyond `activeTab` and `scripting`.
- User-facing text and code comments are in Hebrew. `detail` includes a count when there is one.
- Keep the structure of the rules loop in `popup.js`.

## How to check

### Automated

Needs Node and an installed Google Chrome. From the repo root:

```sh
npm i --no-save playwright-core   # once; do not commit node_modules
node demo-site/run-checks.js
```

Every check must fail on the bad page and pass on the good page. Expected last line: `28/28 בדיקות התנהגו כמצופה`, exit code 0. This tests `runChecks`, not the popup UI.

### In Chrome

1. Open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and choose `extension/`.
2. To scan the demo pages, either turn on "Allow access to file URLs" for the extension, or run `python3 -m http.server 8000` and open `http://localhost:8000/demo-site/a11y-bad.html`.
3. Open the popup and click "סרוק את האתר". Expect 28 ❌ on the bad page, 28 ✅ on the good page, and 10 manual criteria on both.
4. After editing the extension, click its reload button in `chrome://extensions`.

Chrome blocks scanning on `chrome://` pages and the Chrome Web Store.

## Adding or changing a check

1. Add a violation to `a11y-bad.html`, and a valid version with edge cases to `a11y-good.html`.
2. In `rules.json`, set `check` and `partial`, and remove `manual`.
3. Run the script and confirm that the new check fails.
4. Add the function to `checks` in `runChecks`, returning `{ pass, detail }`. Run again until everything passes.
5. Try a few real sites to look for false alarms.
6. Commit separately, with the criterion number in the message, e.g. `1.4.3: add contrast check`.
