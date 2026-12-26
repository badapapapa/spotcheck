# 03 Copy link jump

**Builder:** Codex. **Branch:** `fix/03-copy-link-jump`. **Severity:** low.

## Problem

"Link copied" is 15px wider than "Copy link". On some phone widths the links beside the button wrap to new rows for two seconds, then move back. Measured page growth: 20px at 375 and 440 wide, 54px at 390, 76px at 393.

Evidence: [after the tap](../iphone-17e/copy-link.jpg), [recording](../iphone-17e/copy-link.mov).

## Smallest complete fix

In `app/components/CopyLinkButton.tsx`, make the button reserve the width of its widest label, so changing the text never changes its size. Avoid a fixed pixel width: it would break with larger text.

## Acceptance criteria

1. At 375, 390, 393 and 440 wide, the button's size and the page's height are the same before, during and after the confirmation.
2. The button still shows "Link copied" for two seconds, and the link is copied.
3. **Negative:** screen readers hear one label at a time. The reserved text is hidden from them.
4. The browser's own layout-shift score is 0 from the tap until the label changes back.
5. **Negative:** "Copy link to that entry" (shown when the form has an error) is not cut off at 320 wide, and there is no sideways scroll.

## Tests

- New `e2e/copy-link-jump.spec.ts`, written by Claude first. **Codex may not edit it.**
- The clipboard test in `e2e/round-g.spec.ts` must pass unchanged.

## Re-check on

iPhone 17e.

## Merge danger

Reversible with one revert. Blast radius: one button on the Planner.

## Questions

## Review notes
