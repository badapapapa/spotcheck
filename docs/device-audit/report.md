# Device audit, 26 December 2026

Site: https://spotcheck-fx.pages.dev at commit `c3827f4`. Read-only: no app code was changed.

## Verdict

SpotCheck works on every phone and tablet tested. Pages fit, touch works, scenarios survive tab changes, and the bars stay clear of the Dynamic Island and home indicator. One bug needs fixing first: **editing the amount usually shows a wrong error**, because the field rejects the comma SpotCheck itself adds. Three smaller fixes follow.

Two problems outside the app also need the owner. **GitHub has locked the account over a billing issue**, so no workflow has started since 23 December and the rates have stopped updating. Before that, **the keyless FRED download had started to fail** on some days.

## Scorecard

| Area                                         | Result                                          |
| -------------------------------------------- | ----------------------------------------------- |
| Layout, light and dark                       | Pass                                            |
| Amount entry                                 | **Fix** (ticket 01)                             |
| Currency search                              | Small fix (ticket 02)                           |
| Copy link                                    | Works; small layout jump (ticket 03)            |
| Phone text-size setting                      | **Ignored** (ticket 04)                         |
| Dates, tabs, timeline, sticky bars, rotation | Pass                                            |
| Excel export                                 | Download works on both; iPhone preview is blank |
| Offline and slow network (Android only)      | Pass, with one known limit                      |
| Automated data updates                       | **Stopped** (owner action)                      |

## Owner actions

**A. GitHub billing lock.** All CI and data runs from 23 to 26 December failed within seconds with "The job was not started because your account is locked due to a billing issue." The same commit passed on 22 December. Live rates end on 22 December. Until this is cleared, no pull request can pass CI.

**B. FRED without a key.** The repo runs without a `FRED_API_KEY` by choice, using FRED's public CSV page. That page answered "HTTP 403" on 19 and 21 December, so nothing was written on those days. The runs on 20 and 22 December worked. The owner decided to stop using FRED: its terms prohibit storing its content, and this repo commits the series. Ticket 06 replaces it.

## Findings, most severe first

### 1. Editing the amount shows a wrong error (high, ticket 01)

- **Devices:** iPhone 17e (iOS 27.2), iPad A16 (iOS 27.2), Medium Phone (Android 17, Chrome 145).
- **Steps:** open `/?c=USD&a=9000`, tap the amount, type `0`.
- **Expected:** 90,000. **Actual:** the field reads "9,0000", the error says "Use a dot for decimals, e.g. 0.5.", and results stay on the old amount.
- On Android, 4 of 5 ordinary edits failed, including deleting the last digit. The error stays after leaving the field.
- **Evidence:** [iPhone](iphone-17e/keyboard-amount.jpg), [iPad](ipad-a16/amount-append-digit.jpg), [Android](medium-phone/amount-append-digit.jpg), [Android recording](medium-phone/amount-append-digit.mp4).
- **Reproduced twice:** yes, and on three devices.

### 2. The phone's text-size setting has no effect (medium, ticket 04)

- **Devices:** iPhone 17e and iPhone 17 (measured), iPhone 18 Pro Max and iPad (screenshots), Medium Phone (measured).
- **Steps:** set the largest accessibility text size (iOS) or font scale 2.0 (Android), then open any page.
- **Expected:** larger text. **Actual:** identical sizes; the heading stays 30px and body text 16px.
- **Cause:** every size in `app/globals.css` is in px. Many sites behave this way: Wikipedia's body text also stayed at 16px on Android.
- **Evidence:** [normal](iphone-17e/planner-light.jpg), [largest](iphone-17e/planner-light-large-text.jpg), [Android largest](medium-phone/planner-light-large-text.jpg).
- **Reproduced twice:** yes.

### 3. "Holland" finds no currency (low, ticket 02)

- **Devices:** iPhone 17e, Medium Phone.
- **Steps:** open the currency picker and type "Holland".
- **Expected:** EUR. **Actual:** "No currency matches “Holland”." Reading the list also showed that Bulgaria, a euro country since January 2026, is missing.
- **Evidence:** [iPhone](iphone-17e/picker-holland.jpg), [Android](medium-phone/picker-holland.jpg).
- **Reproduced twice:** yes, once on each platform.

### 4. Copy link makes the page jump (low, ticket 03)

- **Devices:** iPhone 17e; also measured in desktop Chromium at phone widths.
- **Steps:** open the planner at 390px wide and tap Copy link.
- **Expected:** only the button's text changes. **Actual:** "Link copied" is 15px wider, so the links beside it wrap and the page grows for two seconds: 20px at 375 and 440 wide, 54px at 390, 76px at 393. There is no jump at 320, 360, 402 or 411.
- **Evidence:** [after the tap](iphone-17e/copy-link.jpg), [recording](iphone-17e/copy-link.mov).
- **Reproduced twice:** yes.

### 5. The Excel preview is blank on iPhone (low, accepted)

- **Device:** iPhone 17e. Safari asks "View" or "Download". Download saves a working file, even after waiting at the prompt. View shows only the sheet names.
- **Cause:** Safari applies the site's security policy to its own preview. The same file previewed properly without that header and was blank with it.
- **Evidence:** [with the header](iphone-17e/excel-view-with-site-headers.jpg), [without](iphone-17e/excel-view-without-headers.jpg), [prompt](iphone-17e/excel-download.jpg).
- **Reproduced twice:** yes.
- **Accepted limit** (owner, 26 December 2026). Fixing it would mean loosening the security policy, which the project rules forbid.

### 6. Tapping a tab while offline leaves the site (low, accepted)

- **Device:** Medium Phone, 2 of 2. Chrome's own offline page appears. Avoiding it needs a service worker, which is a lot of machinery for this site.
- **Evidence:** [screenshot](medium-phone/offline-tab.jpg).
- **Accepted limit** (owner, 26 December 2026).

### Not a bug: invalid shared links

`/?c=XXX&a=-5&d=notadate&k=999` opens the default USD 15,000 plan without a notice. This is deliberate (`lib/url-state.ts`) and tested. [Screenshot](medium-phone/link-invalid.jpg).

## What passed

- **Layout:** no sideways scroll or cut-off content on the four pages, in light and dark. Measured on the Medium Phone, iPhone 17e and iPhone 17; checked by eye on the Pro Max and iPad. The iPad uses the desktop layout in landscape.
- **Shared links:** USD, EUR and JPY load correctly on Android; the same three were opened on the iPhone.
- **Picker:** "Türkiye" (Android) and "Turkiye" (iPhone) find TRY. An emoji or nonsense gives a helpful message (Android).
- **Dates:** both native pickers update the plan. Android's field shows 10/01/2027, and the words under it ("1 Oct 2027") remove the doubt.
- **Tabs:** the scenario carries over on both platforms, including an early tap on Hedging at 400 kbps (Android, 2 of 2).
- **Keyboard:** the amount field stays visible on both.
- **Bars:** the Edit bar and tab bar stay clear of the system areas, and Edit returns to the amount field.
- **Timeline:** dragging picks a period on both, and a vertical swipe still scrolls on Android. [iPhone recording](iphone-17e/timeline-drag.mov).
- **Copy link:** the iPhone clipboard held the full plan. Android showed "Link copied".
- **Excel:** the file saves on both. [Android recording](medium-phone/excel-download.mp4).
- **Rotation:** both phones keep the plan. In Android landscape the two bars take about a third of the page height, and the timeline chart still fits between them.
- **Offline (Android):** changing currency shows the error, and Try again works once back online (2 of 2).

## What wasn't covered

- **Pixel_9:** in use by another project, so it got only a first look in light mode. The Medium Phone has the same Android version and width.
- **iPhone SE:** not installed. The smallest iPhone used was the 17e (390px wide).
- **iOS offline and slow network:** a simulator shares the Mac's connection. Testing it needs a new tool or a real iPhone.
- **Dark mode at the largest text size** on the Pro Max and iPad.
- **iPad journeys** beyond page layout and amount entry.
- **Safari's console**, which needs a new tool.
- **Android clipboard contents.**
- **Real devices and real speed.** Simulator timings are relative only.

## Preflight

| Item             | Result                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| Xcode            | 27.3 (27C47)                                                                                                      |
| iOS runtimes     | 27.2 (oldest) and 27.3, plus a 27.2 build for iPhone Duo                                                          |
| Used             | iPhone 17e and iPad A16 on 27.2; iPhone 17 and 18 Pro Max on 27.3                                                 |
| Android          | Pixel_9 (Chrome 159) and Medium Phone (Chrome 145), both Android 17                                               |
| adb and emulator | Work by full path; not on PATH                                                                                    |
| Maestro          | 2.14.0. It can't read web page content, so taps went through the simulator tools, adb and Chrome's debugging port |
| Codex            | 0.180.0, signed in and ready                                                                                      |
| Downloads needed | None                                                                                                              |

Playwright's `_android` driver isn't installed, so I attached Playwright through Chrome's debugging port instead.

## Proposal: Mobile Safari tests in CI

Every browser test runs in Chromium today. Ticket 05 proposes a WebKit project using an iPhone profile.

- **CI time:** the four Chromium projects took 6.9 minutes for 1,044 cases on 22 December, about 1.7 minutes each. I estimate 2 to 4 minutes for WebKit plus setup. As its own job it runs alongside the current one (9.7 minutes), so the total wait should not grow.
- **CI download:** 106 MB per run, on GitHub's machine.
- **Local download:** not needed for CI. Running it on this Mac needs WebKit from Playwright's CDN, 86 MB zipped. The cached copy is an older version.
- **Limit:** Playwright's WebKit is not Safari itself. It would not catch the blank Excel preview or text-size behaviour.

## Tickets

| Ticket                                                         | Builder | Size                           |
| -------------------------------------------------------------- | ------- | ------------------------------ |
| [01 Amount editing](tickets/01-amount-editing.md)              | Codex   | One component                  |
| [02 Holland and Bulgaria search](tickets/02-country-search.md) | Codex   | One list                       |
| [03 Copy link jump](tickets/03-copy-link-jump.md)              | Codex   | One component                  |
| [04 Phone text size](tickets/04-phone-text-size.md)            | Claude  | Styles across the site         |
| [05 Mobile Safari in CI](tickets/05-webkit-ci.md)              | Claude  | Workflow and test config       |
| [06 US rate source](tickets/06-us-rate-source.md)              | Claude  | Data fetcher, credits and docs |
