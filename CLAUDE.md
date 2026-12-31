# LegalCheck

Chrome extension (Manifest V3) for a cyber law course project. It scans the open page for possible violations of Israeli law, grouped by legal area:

- **נגישות**: regulation 35א, plus ת"י 5568, which is based on WCAG 2.0 AA.
- **פרטיות**: חוק הגנת הפרטיות (section 11 after amendment 13, sections 13-14) and the 2017 data security regulations.
- **ספאם**: חוק התקשורת (בזק ושידורים), section 30א. The law governs the ad messages, which the scanner never sees, so the checks look at how the site collects consent.
- **הגנת הצרכן**: חוק הגנת הצרכן, sections 14ג and 14ה (distance sales and cancellation) and 17ב (VAT-inclusive prices).
 Everything runs locally in the browser.

## Files

| Path | What it is |
|---|---|
| `extension/` | The extension. This is the folder to load in Chrome |
| `extension/rules.json` | All rules: every accessibility criterion from the official form plus 35ה, 2.4.2 and 3.1.1, then privacy, spam and consumer protection |
| `extension/popup.js` | Popup logic, plus two functions injected into the page: `runChecks(names)` and `highlight(name, label)` |
| `extension/popup.css` | Popup styles. Colors are CSS variables in `:root` |
| `demo-site/<prefix>-bad.html` | One deliberate violation per check of that area (`a11y`, `privacy`, `spam`, `consumer`) |
| `demo-site/<prefix>-good.html` | Valid version, plus edge cases that must not raise false alarms |
| `demo-site/demo.css` | Shared look for the demo pages: a made-up furniture store, "גב ישר", with a header, footer and product cards. Loaded before each page's own `<style>` so the deliberate violations still win, so it sets colors on elements or containers, never with a stronger selector on `p` or `a`. No `:focus` rules, no low-contrast colors and no removed underlines in paragraph links, so it never changes a check's result. The label bar comes from `data-demo` on `<body>` via `::before`, so checks don't see it as text |
| `demo-site/img/` | SVG illustrations for the demo store (products, map, logos) |
| `demo-site/run-checks.js` | Runs every check on its area's two demo pages. Area → prefix is the `PAGES` map |
| `docs/LegalCheck-summary.md` | Hebrew summary for the course: every rule, real-site results, points to verify, and all sources. Its rule tables were generated from `rules.json`, so update it when rules change |
| `docs/*.xlsx` | The commission's form, sheet "בדיקת נגישות לאינטרנט" |
| `init_project/` | Early prototype, not used by the extension |

## How it works

1. The popup loads `rules.json` and collects the `check` names.
2. `chrome.scripting.executeScript` runs `runChecks(names)` in the page. It returns `{ checkName: { pass, detail, marked? } }`. A check that flags specific elements also returns them as `els`. The wrapper at the end of `runChecks` keeps them in `window.__legalcheck` and replaces them with `marked`, their count. `window.__legalcheck` lives in the extension's isolated world, so the site cannot see it.
3. The popup loops over the rules and sorts each one into its area's failed or passed list, or the manual list. It shows a summary line, then a section per area: failures first, passed checks folded. Manual criteria are folded at the end. Each row expands to show `law`, `description` and the `partial` or `manual` note.
4. The failure count goes on the extension icon for that tab (`chrome.action.setBadgeText`), or ✓ if nothing failed.
5. A failed row with `marked > 0` has a "סמן בעמוד" button. It runs `highlight(check, label)`, which draws outlines over the elements in a closed shadow DOM attached to `<html>` and scrolls to the first one. A second click, Esc, or a new scan clears it. Only one check is highlighted at a time.

Each rule has `id, area, name, level, law, description, check`, and exactly one of:
- `partial`: `check` is a function name, and `partial` says in Hebrew what it does not cover.
- `manual`: `check` is `null`, and `manual` says in Hebrew why it cannot be automated.

Optional: `failures`, a list of W3C failure codes (e.g. `["F65", "F30"]`) that the check detects. The popup links each one to `https://www.w3.org/WAI/WCAG22/Techniques/failures/<code>`. Add a code only if its title on W3C matches what the check does. F77 (4.1.1) is obsolete in WCAG 2.2 but still applies, because ת"י 5568 is based on WCAG 2.0.

Rule ids: accessibility uses the criterion number. Other areas use a Hebrew letter and a running number (`פ1` privacy, `ס1` spam, `צ1` consumer protection), and the exact section goes in `law`.

## Coverage: 53 rules

- **Fully automatic: 0.** Human judgment is always needed, so a ✅ does not prove compliance.
- **Partial: 37**

### נגישות: 28 partial, 10 manual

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

### פרטיות: 3 partial, 2 manual

| Rule | Check | What it checks |
|---|---|---|
| פ1 | `privacyNotice` | Forms that collect personal data have privacy (or terms) text or a link in the form or its surrounding area. Login forms are exempt |
| פ2 | `trackersPolicy` | Known trackers on the page require a privacy (or terms) link |
| פ3 | `secureTransfer` | Forms with personal data or a password are not sent over http. localhost is exempt |

- **Manual: 2.** פ4 (content of the notice), פ5 (right of access and correction)
- A terms-only link (תקנון, תנאי שימוש) passes, but `detail` asks to confirm that it covers privacy.

### ספאם: 2 partial, 2 manual

| Rule | Check | What it checks |
|---|---|---|
| ס1 | `preCheckedConsent` | A checkbox whose label mentions marketing (דיוור, פרסומות, מבצעים, הטבות, ניוזלטר) is not ticked when the scan runs |
| ס2 | `bundledConsent` | Marketing consent is separate: not `required`, not in the same checkbox as agreeing to the terms, and not implied by submitting a form ("בשליחת הטופס אני מאשר קבלת דיוור") |

- **Manual: 2.** ס3 (content of the ad message), ס4 (unsubscribing)
- A form with only one personal field is treated as a newsletter signup, where signing up is the consent, so its "בהרשמה אני מאשר קבלת דיוור" text passes.
- Mentioning the privacy policy in a marketing checkbox (for example how to unsubscribe) is not bundling. Bundling needs an agreement phrase such as "מאשר את תנאי השימוש".
- Styled checkboxes, where the input is transparent or hidden and the label is shown, are checked too. Highlighting outlines the label.

### הגנת הצרכן: 4 partial, 2 manual

| Rule | Check | What it checks |
|---|---|---|
| צ1 | `businessDetails` | On a shop page: a business number (ח.פ., ע.מ.) or a terms link, and a way to make contact (phone, email, contact link) |
| צ2 | `cancellationPolicy` | On a shop page: a link or heading about cancellation, returns or refunds |
| צ3 | `vatIncluded` | No price is shown as "+ מע"מ", "לא כולל מע"מ" or "לפני מע"מ". Eilat prices are exempt |
| צ4 | `refundClaims` | No "אין החזרות", "זיכוי בלבד" or "no refunds", unless the sentence is about after 14 days or exempt goods |

- **Manual: 2.** צ5 (disclosure document, 14ג(ב)), צ6 (refund within 14 days, fee up to 5% or ₪100, 14ה)
- `isShop()` decides whether צ1 and צ2 apply: a buy or cart button or link, schema.org Product or Offer, or a credit card field. A page that sells nothing passes them, which is the "no violation" case from the presentation. "סל" alone is not a signal, because of words like סלולר.
- Like 35ה and פ2, צ1 passes with only a terms link, and `detail` asks to confirm that the terms include the business number.

## Constraints

- `runChecks` and `highlight` must be self-contained, because Chrome serializes them. `highlight` must stay above `runChecks` in the file, because the runner slices them apart.
- A check that flags specific elements returns them in `els`, with the same filter as its count. Page-level checks (title, lang, meta, links that should exist) return no `els`.
- Shared helpers (`visible`, `accName`, `background`, `contrastRatio`...) go inside `runChecks`, above `checks`.
- A check that throws does not stop the scan. The wrapper catches it and returns `null`, and the popup lists the rule as manual with "הבדיקה האוטומטית לא רצה". Use `innerText ?? textContent`, because elements such as MathML have no `innerText`.
- Check only displayed elements, using `visible(el)`. Exceptions: `autoplayAudio`, because hidden players are still heard, and checks on `<meta>`, `lang` or the title. `accStatement`, `trackersPolicy`, `businessDetails` and `cancellationPolicy` also accept a hidden link, and `trackersPolicy` reads tracker scripts and network entries, which are never displayed.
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

Every check must fail on its area's bad page and pass on its good page. Expected last line: `37/37 בדיקות התנהגו כמצופה`, exit code 0. This tests `runChecks`, not the popup UI. The runner blocks all http(s) requests, so the tracker tags in the demo pages never load. It also requires that a failing check with `els` marks at least one element, and that `highlight` runs on each of them and returns a number. A hidden element, such as an autoplay player with no controls, is marked but not drawn.

### In Chrome

1. Open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and choose `extension/`.
2. To scan the demo pages, either turn on "Allow access to file URLs" for the extension, or run `python3 -m http.server 8000` and open `http://localhost:8000/demo-site/a11y-bad.html`.
3. Open the popup and click "סרוק את האתר". On `a11y-bad.html` expect 28 ❌ under נגישות, on `a11y-good.html` 28 ✅, and the manual criteria on both. On `privacy-bad.html` expect 3 ❌ under פרטיות, and on `privacy-good.html` 3 ✅. On `spam-bad.html` expect 2 ❌ under ספאם, and on `spam-good.html` 2 ✅. On `consumer-bad.html` expect 4 ❌ under הגנת הצרכן, and on `consumer-good.html` 4 ✅. Manual criteria: 16 on every page. Opened in Chrome, the privacy demo pages do load the Google tag with a fake id.
4. After editing the extension, click its reload button in `chrome://extensions`.

Chrome blocks scanning on `chrome://` pages and the Chrome Web Store.

## Adding or changing a check

1. Add a violation to the area's bad page, and a valid version with edge cases to its good page. Keep the header and footer of a bad page free of anything that would make its area pass: for example, `privacy-bad.html` has no privacy or terms link and no `#` links, because `#x` resolves to `privacy-bad.html#x` and `trackersPolicy` matches "privacy" in the URL. `consumer-bad.html` has no contact details, business number or cancellation link, and `a11y-bad.html` has no skip link, search or accessibility statement. For a new area, set `area` on its rules, create a new pair of pages and add them to `PAGES` in `run-checks.js`.
2. In `rules.json`, set `check` and `partial`, and remove `manual`.
3. Run the script and confirm that the new check fails.
4. Add the function to `checks` in `runChecks`, returning `{ pass, detail }`. Run again until everything passes.
5. Try a few real sites to look for false alarms.
6. Commit separately, with the rule id in the message, e.g. `1.4.3: add contrast check` or `פ1: add privacy notice check`.
