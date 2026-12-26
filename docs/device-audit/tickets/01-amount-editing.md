# 01 Amount editing

**Builder:** Codex. **Branch:** `fix/01-amount-editing`. **Severity:** high.

## Problem

The amount field shows "9,000". Typing a 0 at the end gives "9,0000", which the parser reads as a decimal comma, so the user sees "Use a dot for decimals, e.g. 0.5." and results stay on the old amount. Deleting a digit ("9,00") fails the same way.

Evidence: [iPhone](../iphone-17e/keyboard-amount.jpg), [iPad](../ipad-a16/amount-append-digit.jpg), [Android](../medium-phone/amount-append-digit.jpg), [recording](../medium-phone/amount-append-digit.mp4).

## Smallest complete fix

In `app/components/ScenarioForm.tsx`, show the amount without commas while the field has focus and is valid ("9000"). Leaving the field already puts the commas back. Leave `lib/number-input.ts` alone: its strict rules are deliberate.

The field's width follows the length of its text, so removing the comma alone would narrow it and shift the sentence. Keep the width it has with the comma.

Replacing the text also drops the selection. Someone who tabs into the field and types 20000 must get 20000, not 900020000. Swap the text just after the focus event, once the browser has set its selection, and select everything again if everything was selected.

## Acceptance criteria

1. Focusing "9,000" shows "9000". Leaving without typing shows "9,000" and does not change the plan.
2. From 9,000, adding a 0 gives 90,000 with no error, and the results update.
3. From 15,000, deleting the last digit gives 1,500 with no error.
4. The Edit button in the sticky bar behaves the same way.
5. It works on the Planner and Hedging.
6. **Negative:** typing "15,5" still shows "Use a dot for decimals, e.g. 0.5.", and "15.000" still shows its thousands message.
7. **Negative:** focusing a field that holds an error leaves the typed text as it is.
8. **Negative:** focusing without typing moves nothing below the field. The "= USD 9,000" hint must not appear until the text is edited. The field, the picker and the date keep their exact positions.
9. After a tap at the end of the number, typing continues at the end.
10. A digit typed at the start, middle or end of "9,000" gives 19,000, 95,000 or 90,000 with no error, and the results match.
11. Pasting "90000", "90,000" or " 9000 " over the field works.
12. Decimals ("1500.50"), the maximum amount and digits deleted one at a time work.
13. **Negative:** letters and an empty field show the existing range message, and the results stay on the last valid entry.
14. All of this holds in the de-DE project.
15. Tabbing into the field keeps the whole amount selected, so typing replaces it. The same goes for text selected just before the field gets focus.

## Tests

- **Acceptance tests, Codex may not edit:** `e2e/amount-editing.spec.ts`. Run them with `npm run build`, then `npx playwright test e2e/amount-editing.spec.ts`.
- Existing tests in `e2e/robustness.spec.ts`, `e2e/planner.spec.ts` and `lib/__tests__/number-input.test.ts` must pass unchanged. In `e2e/robustness.spec.ts`, "the mouse wheel doesn't change a focused number" now expects "15000" in the focused field: the owner approved this on 26 December 2026 and Claude changed it. It counts as an acceptance test.

## Re-check on

iPhone, iPad A16 and Medium Phone, before and after.

## Merge danger

Reversible with one revert. Blast radius: the main input on two pages. No data or link format changes.

## Questions

## Review notes

- Acceptance tests on unfixed code, 26 December 2026: 61 cases failed and 24 passed (the 24 cover behaviour that must not change); 3 phone-only cases are skipped elsewhere. With a throwaway fix, all of them passed.
- **Codex:** one file changed, nothing outside the ticket. It also keeps a caret or partial selection in place, which criteria 9 and 10 need. Its sandbox could not build or run browser tests, and it said so.
- **Claude changed:** one line. Codex removed the comma on a timer, so a key pressed before the timer ran, on a slow or busy phone, still gave "9,0000". It now happens straight after the focus event. Claude's first review missed this; a full run of all fixes together caught it.
- **New acceptance test:** "typing straight after focus works while the page is busy". It fails on Codex's version in all four projects.
- **Local results (Claude, 26 December 2026):** `npm run check` passed (673 unit tests), the full browser suite passed (965 passed, 171 skipped by design), and the ticket's tests passed six times in a row.
- **Device re-checks, 26 December 2026:** passed on the iPhone SE, iPhone 17e, iPad (A16) and Medium Phone (Android). Tapping shows "9000", typing 0 gives "90000", with no error. On Android, deleting four digits leaves "9", also with no error. [iPhone SE](../fixed/01-iphone-se.jpg), [other devices](../fixed/01-other-devices.jpg).
- **First WebKit run, 26 December 2026:** four of these cases failed, all a test problem. They moved the caret with Home and End, which WebKit on a Mac ignores in every text box, including a bare one with none of SpotCheck's code. The app itself gave the right amounts. The test now uses arrow keys. It still fails all 24 of its cases on the unfixed code.
