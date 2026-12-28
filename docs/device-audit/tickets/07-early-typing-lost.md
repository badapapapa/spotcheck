# 07 Typing at the moment rates arrive can be lost

**Builder:** Claude (timing inside React, easy to get wrong). **Branch:** `fix/07-early-typing-lost`, based on `fix/01-amount-editing`. **Severity:** low.

## Problem

If you type in the amount box at the exact moment the exchange-rate data arrives, the box can go back to its old number and lose what you typed. The box and the results still agree with each other, so nothing wrong is shown, but the entry has to be typed again.

Found by the first WebKit run (ticket 05). It is in today's app and is not caused by tickets 01 to 06.

## Cause

The box's text is held by React. When the data arrives, React queues a redraw. If a key is pressed just then, the browser changes the box first, the queued redraw puts React's old text back, and only then does the app's typing handler run. It reads the old text, so the typing is gone. Recorded in the failing runs: the box held "0" when the input event started and "15,000" about 13 ms later, in the same event.

## How often

- Existing test "errors state the real limits" (`e2e/robustness.spec.ts`), which types straight after opening the page, repeated on its own in WebKit: 3 of 60, 18 of 60 and, with the other fixes merged, 9 of 60 and once in 3 full runs.
- Same test in Chromium: 0 of 60.
- Typing 25 keys one after another while the page loads, 100 page loads in each browser: none lost.
- Not tried by hand on an iPhone.

## Acceptance criteria

1. "errors state the real limits" passes 300 times in a row in WebKit, unchanged.
2. A new test holds the rate data back, releases it as a key is pressed, and shows the key is kept. It fails on the unfixed code.
3. The same holds for the other number fields and on Hedging.
4. **Negative:** a link, back/forward or a currency change still replaces what is in the box.
5. Everything in ticket 01 still passes.

## Merge danger

Reversible with one revert. Blast radius: every field in the form on both pages. Do it after ticket 01, which changes the same file.

## Review notes

**Fixed, 27 December 2026.**

- **Cause, confirmed:** a key press reaches React in two passes, down to the box and back up. In 13 of 200 traced WebKit runs, a redraw waiting for the rates ran between the two and wrote the old number back.
- **Fix:** `app/components/TextInput.tsx` reads the box on the way down, before that redraw can run. Every text and date field in the form uses it, and so does Hedging's volatility.
- **Criterion 1:** 300 of 300 in WebKit, test unchanged.
- **Criteria 2 and 3:** `e2e/early-typing.spec.ts` holds the data back and releases it in the middle of a key press. Before the fix it failed on every number field on both pages, in Chromium and WebKit.
- **Criterion 4:** the same file checks a new plan in the address, back, and a currency change.
- **Criterion 5:** ticket 01's tests pass, unchanged.
- **Left as is:** the strike slider can miss one step of a drag at the same moment. The next movement corrects it.
