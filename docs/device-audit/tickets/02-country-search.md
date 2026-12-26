# 02 Holland and Bulgaria search

**Builder:** Codex. **Branch:** `fix/02-country-search`. **Severity:** low.

## Problem

Typing "Holland" in the currency picker gives "No currency matches". Bulgaria, which adopted the euro in January 2026, is missing from the same list.

Evidence: [iPhone](../iphone-17e/picker-holland.jpg), [Android](../medium-phone/picker-holland.jpg).

## Smallest complete fix

Add "Holland" and "Bulgaria" to the EUR entry in `lib/currency-search.ts`. The list is used for search only and is never shown. The rest of the euro list is current: with Bulgaria it has all 21 members.

## Acceptance criteria

1. "Holland", "holland" and "Bulgaria" each return EUR only.
2. "Netherlands" still returns EUR.
3. **Negative:** "zzz" still returns nothing.
4. **Negative:** the order with nothing typed does not change.

## Tests

- **Acceptance tests, Codex may not edit:** `lib/__tests__/currency-search.test.ts`. Run them with `npx vitest run lib/__tests__/currency-search.test.ts --coverage.enabled=false`.

## Re-check on

iPhone 17e: search "Holland".

## Merge danger

Reversible with one revert. Blast radius: picker search results only.

## Questions

## Review notes

- Acceptance tests on unfixed code, 26 December 2026: the new euro test failed and the other 5 passed. With a throwaway fix, all 6 passed.
- **Codex:** right first time, two lines, nothing outside the ticket.
- **Claude changed:** nothing in the code.
- **Local results (Claude, 26 December 2026):** `npm run check` passed (675 unit tests), the full browser suite passed (876 passed, 168 skipped by design).
- **Device re-checks, 26 December 2026:** "Holland" finds the euro on the iPhone SE and iPhone 17e. [Before and after](../fixed/02-holland.jpg).
