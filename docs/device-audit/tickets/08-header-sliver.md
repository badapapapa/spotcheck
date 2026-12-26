# 08 A strip of the header shows under the Edit bar on very narrow phones

**Builder:** Claude (it sits on ticket 04). **Branch:** `fix/08-header-sliver`, based on `fix/04-phone-text-size`. **Severity:** low.

## Problem

On screens under 340px wide (such as the first iPhone SE, or a phone with display zoom on), the bottom 6px of the header shows under the Edit bar: a second line and the tops of clipped letters. Found while building ticket 04. Today's site does it too, at the normal text size.

## Cause

The Edit bar covers the header and is 56px tall. Under 340px the wordmark and "Historical data, not advice" don't fit on one line, so the header is 62px.

## Change

Under 340px the Edit bar is at least 62px tall. Nothing changes from 340px up.

Not chosen: letting the header scroll away on narrow phones. For part of the page no disclaimer would be in view.

## Acceptance criteria

1. At 300, 320 and 335px the Edit bar covers the whole header. Fails before the change.
2. At 339, 340 and 375px it still does.
3. "Not advice" stays in view with the Edit bar.
4. Screens 340px and wider look the same as before.

Tests: `e2e/narrow-header.spec.ts`.

## Merge danger

Reversible with one revert. One CSS rule, on very narrow phones only.

## Review notes

[Before and after at 320px](../fixed/08-before-after.jpg). The narrowest simulator here is the iPhone SE at 375px, so this was checked in Chromium and WebKit at 320px, not on a device.
