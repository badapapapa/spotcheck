# 03 Copy link jump

**Builder:** Codex. **Branch:** `fix/03-copy-link-jump`. **Severity:** low.

## Problem

"Link copied" is 15px wider than "Copy link". On some phone widths the links beside the button wrap to new rows for two seconds, then move back. Measured page growth: 20px at 375 and 440 wide, 54px at 390, 76px at 393.

Evidence: [after the tap](../iphone-17e/copy-link.jpg), [recording](../iphone-17e/copy-link.mov).

## Smallest complete fix

In `app/components/CopyLinkButton.tsx`, make the button always reserve room for "Link copied", so confirming never changes its size. Don't also reserve room for "Copy link to that entry": that would widen the button for everyone. Avoid a fixed pixel width: it would break with larger text.

## Acceptance criteria

1. At 320, 375, 390, 393, 412 and 440 wide, the button's size and the page's height are the same before, during and after the confirmation.
2. The button still shows "Link copied" for two seconds, and the link is copied.
3. **Negative:** screen readers hear one label at a time. The reserved text is hidden from them.
4. The browser's own layout-shift score is 0 from the tap until the label changes back.
5. **Negative:** "Copy link to that entry" (shown when the form has an error) is not cut off at 320 wide, and there is no sideways scroll.

## Tests

- **Acceptance tests, Codex may not edit:** `e2e/copy-link-jump.spec.ts`. Run them with `npm run build`, then `npx playwright test e2e/copy-link-jump.spec.ts`.
- The clipboard test in `e2e/round-g.spec.ts` must pass unchanged.

## Re-check on

iPhone 17e.

## Merge danger

Reversible with one revert. Blast radius: one button on the Planner.

## Questions

## Review notes

- Acceptance tests on unfixed code, 26 December 2026: all 28 cases failed. With a throwaway fix, all 28 passed.
- **Codex:** the approach was right and stayed in one file. It reported honestly that its sandbox could not build, and that two time-limited unit tests failed. Both passed on a quieter machine: Claude was running a simulator at the time.
- **Claude changed two things:**
  - The label sat off centre, 46px button instead of 44px, because `row-start-1` was written right against `${` and Tailwind never generated the style. No test caught it. The iPhone SE re-check did.
  - Removed `max-w-full`, `whitespace-normal` and `shrink-0`. The ticket didn't ask for them, and they would have let the label wrap onto two lines.
- **New acceptance test:** "both labels sit in the middle of the button, beside the icon". It fails on Codex's version in all four projects.
- **Local results (Claude, 26 December 2026):** `npm run check` passed (673 unit tests), the full browser suite passed (908 passed, 168 skipped by design). The layout-shift score is 0 at all six widths.
- **Device re-checks, 26 December 2026:** on the iPhone SE and iPhone 17e the button keeps its size and the links stay where they are. [Before and after](../fixed/03-copy-link.jpg).
