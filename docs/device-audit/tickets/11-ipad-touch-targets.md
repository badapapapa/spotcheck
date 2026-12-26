# 11 Some buttons are shorter than 44px on iPad

**Builder:** not assigned. **Branch:** none yet. **Severity:** low.

## Problem

The timeline's 1Y / 5Y / 10Y / All buttons are 44px tall on phones but 36px from 640px wide, which includes iPads. DESIGN.md describes this as intended for wide screens, and 36px passes the WCAG 2.2 minimum of 24px. On an iPad they are still a smaller target than on a phone.

## Proposed change

Keep 44px on any touch screen (`pointer: coarse`), whatever its width. Laptops stay at 36px.

## Acceptance criteria

1. On an iPad-sized touch screen, each button is at least 44px tall.
2. On a laptop they stay 36px, and nothing else moves.

## Merge danger

Reversible with one revert. It changes how the timeline looks on iPad, so it needs the owner's decision first.
