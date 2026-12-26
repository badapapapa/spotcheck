# 04 Phone text size

**Builder:** Claude (changes the type scale across the site). **Branch:** `fix/04-phone-text-size`. **Severity:** medium.

## Problem

People who set larger text on their phone see no change on SpotCheck. At the largest setting the heading stays 30px and body text 16px, on iOS and Android.

Evidence: [iPhone normal](../iphone-17e/planner-light.jpg), [iPhone largest](../iphone-17e/planner-light-large-text.jpg), [Android largest](../medium-phone/planner-light-large-text.jpg).

## Smallest complete fix

**Prototype only for now.** Stop and show the owner screenshots at the largest text size on iPhone and Android, with the first-screen test still passing, before building it fully.

I haven't tried either platform's method, so the first step is a throwaway page tested on both simulators:

- Change the type scale in `app/globals.css` from px to rem, with the same sizes at the default setting.
- iOS: take the root size from Apple's system text style (`-apple-system-body`).
- Android: opt in to Chrome's text scaling (`<meta name="text-scale" content="scale">`), if the installed versions support it.

If the prototype fails on a platform, stop and report before changing the site. Update DESIGN.md section 3 in the same pull request.

## Acceptance criteria

1. At the default setting, every text size matches today's.
2. At the largest iOS setting and Android font scale 2.0, body text is visibly larger, measured on both.
3. At those settings, no page scrolls sideways or cuts off text at 390 and 411 wide, and the tab bar and Edit bar stay usable.
4. **Negative:** desktop browsers show no change at their default setting.
5. **Negative:** `tests/design-tokens.test.ts` still rejects one-off sizes. It is not loosened.

## Tests

- New `e2e/text-size.spec.ts`: sizes at the default root size, and layout at a doubled root size.
- The platform settings can only be checked on the simulators.

## Re-check on

iPhone 17e, iPad A16 and Medium Phone, at default and largest text, light and dark.

## Merge danger

Reversible with one revert, but wide: every page and chart label. Merge it last and alone.

## Questions

- Chart labels are drawn at fixed positions. Should they grow too, or stay fixed with the tables carrying the same figures?

## Review notes
