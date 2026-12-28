# 09 The start date box sticks out of its card on iPhone and iPad

**Builder:** Claude. **Branch:** `fix/09-ios-date-field`, based on `release/larger-text`. **Severity:** medium (visible to every iPhone and iPad user who opens "More options").

## Problem

Under "More options", the "Start converting from" box is about 27px wider and 3px taller than the boxes around it. On iPhone it crosses the card's right edge. On iPad and on Hedging it runs into the "Exchange fee" box. Found while testing iPad journeys. Today's site does it too, at every text size.

## Cause

Safari on iPhone and iPad ignores the site's box sizing on date fields that keep the system look: it adds the padding and border on top of the 100% width. Safari on Mac doesn't, and neither does Playwright's WebKit, so no browser test shows it.

## Change

On iPhone and iPad only, form date fields drop the system look (`appearance: none`), so they size like every other box. The system date picker still opens. The deadline box in the sentence isn't full width, so nothing overflows there, and it stays as it is.

## Acceptance criteria

1. On iPhone and iPad, the start date box lines up with the boxes around it, on the Planner and on Hedging.
2. The date stays left-aligned, and tapping it still opens the system date picker.
3. The rule applies only on iPhone and iPad. Every other browser looks the same as before.

Tests: `tests/ios-date-field.test.ts` checks that the rule exists and is limited to iPhone and iPad. Criteria 1 and 2 need a simulator.

## Merge danger

Reversible with one revert. One CSS rule, on iPhone and iPad only.

## Review notes

[Before and after on iPhone and iPad](../fixed/09-date-box-before-after.jpg).

- **On simulators, 27 December 2026:** on the iPhone 18 Pro Max (Planner) and the iPad (Planner and Hedging) the box lines up with its neighbours and the date stays left-aligned. On the iPhone the system date picker opened, and the date picked there was used.
- **Local results:** `npm run check` passed (696 unit tests). Chromium: 1,085 passed, 291 skipped by design. WebKit: 282 passed, 61 skipped. 0 failed.
