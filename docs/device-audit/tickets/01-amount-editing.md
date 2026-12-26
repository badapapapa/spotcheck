# 01 Amount editing

**Builder:** Codex. **Branch:** `fix/01-amount-editing`. **Severity:** high.

## Problem

The amount field shows "9,000". Typing a 0 at the end gives "9,0000", which the parser reads as a decimal comma, so the user sees "Use a dot for decimals, e.g. 0.5." and results stay on the old amount. Deleting a digit ("9,00") fails the same way.

Evidence: [iPhone](../iphone-17e/keyboard-amount.jpg), [iPad](../ipad-a16/amount-append-digit.jpg), [Android](../medium-phone/amount-append-digit.jpg), [recording](../medium-phone/amount-append-digit.mp4).

## Smallest complete fix

In `app/components/ScenarioForm.tsx`, show the amount without commas while the field has focus and is valid ("9000"). Leaving the field already puts the commas back. Leave `lib/number-input.ts` alone: its strict rules are deliberate.

## Acceptance criteria

1. Focusing "9,000" shows "9000". Leaving without typing shows "9,000" and does not change the plan.
2. From 9,000, adding a 0 gives 90,000 with no error, and the results update.
3. From 15,000, deleting the last digit gives 1,500 with no error.
4. The Edit button in the sticky bar behaves the same way.
5. It works on the Planner and Hedging.
6. **Negative:** typing "15,5" still shows "Use a dot for decimals, e.g. 0.5.", and "15.000" still shows its thousands message.
7. **Negative:** focusing a field that holds an error leaves the typed text as it is.
8. **Negative:** focusing without typing moves nothing below the field. The "= USD 9,000" hint must not appear until the text is edited.
9. After a tap at the end of the number, typing continues at the end.

10. A digit typed at the start, middle or end of "9,000" gives 19,000 / 91,000 or similar / 90,000 with no error, and the results match.
11. Pasting "90000", "90,000" or " 9000 " over the field works.
12. Decimals ("1500.50"), the maximum amount and digits deleted one at a time work.
13. **Negative:** letters and an empty field show the existing range message, and the results stay on the last valid entry.
14. All of this holds in the de-DE project.

## Tests

- New `e2e/amount-editing.spec.ts`, written by Claude first. **Codex may not edit it.**
- Existing tests in `e2e/robustness.spec.ts`, `e2e/planner.spec.ts` and `lib/__tests__/number-input.test.ts` must pass unchanged.

## Re-check on

iPhone, iPad A16 and Medium Phone, before and after.

## Merge danger

Reversible with one revert. Blast radius: the main input on two pages. No data or link format changes.

## Questions

## Review notes
