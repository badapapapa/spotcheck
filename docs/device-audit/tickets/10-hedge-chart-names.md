# 10 A row name runs over its bar in the Hedging history chart

**Builder:** Claude. **Branch:** `fix/10-hedge-chart-names`, based on `release/larger-text`. **Severity:** medium (visible on every laptop and tablet).

## Problem

In "How each hedge would have worked out", the name "Unhedged (same as Wait until deadline)" is wider than the chart's name column, so it runs 50 to 60px over its own range line. Found while testing iPad journeys. Today's site does it too, from 592px wide up.

## Cause

The name column is a fixed 168px. The name is about 254px wide. Phones already use short names ("Unhedged", "Forward", "Call option").

## Change

When a full name doesn't fit the column, the chart uses the short names for every row. The full names stay in the line under the chart when a row is pointed at, and in the table below it. The bars don't move.

Not chosen: a wider column. It would squeeze every bar to make room for one name.

## Acceptance criteria

1. At 640, 820, 1024 and 1440px no row name reaches its range line. Fails before the change.
2. The planner's chart keeps its full names.
3. The bars, axis and medians stay where they were.
4. Pointing at a row still shows its full name under the chart.

Tests: `e2e/hedge-chart-names.spec.ts`.

## Merge danger

Reversible with one revert. One line in one component.

## Review notes

[Before and after at 1280px](../fixed/10-hedge-names-before-after.jpg).

- The new tests failed at all four widths before the change: the name ran 49 to 63px over its line. All pass after it.
- **Local results, 27 December 2026:** `npm run check` passed (694 unit tests). Chromium: 1,091 passed, 309 skipped by design. WebKit: 286 passed, 63 skipped. 0 failed. In the first check run the engine's 300 ms speed test failed. This change doesn't touch the engine, and the re-runs passed.
- Checked in browsers at 640, 820, 1024 and 1440px, not on a simulator.
