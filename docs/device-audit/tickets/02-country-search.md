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

- New cases in `lib/__tests__/currency-search.test.ts`, written by Claude first. **Codex may not edit this file.**

## Re-check on

iPhone 17e: search "Holland".

## Merge danger

Reversible with one revert. Blast radius: picker search results only.

## Questions

## Review notes
