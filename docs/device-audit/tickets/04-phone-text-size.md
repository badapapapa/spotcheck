# 04 Phone text size

**Builder:** Claude (changes the type scale across the site). **Branch:** `fix/04-phone-text-size`. **Severity:** medium.

## Problem

People who set larger text on their phone see no change on SpotCheck. At the largest setting the heading stays 30px and body text 16px, on iOS and Android.

Evidence: [iPhone normal](../iphone-17e/planner-light.jpg), [iPhone largest](../iphone-17e/planner-light-large-text.jpg), [Android largest](../medium-phone/planner-light-large-text.jpg).

## Smallest complete fix

**Prototype approved on 26 December 2026, then built in full.**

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

- Chart labels: settled by the owner. They stay at today's size.

## Review notes

**Built in full, 27 December 2026.** At the largest text size: [phones, before and after](../fixed/04-phones-before-after.jpg), [iPhone SE in use](../fixed/04-iphone-se-in-use.jpg), [iPad](../fixed/04-ipad-before-after.jpg), [dark](../fixed/04-phones-dark.jpg), [landscape](../fixed/04-landscape.jpg).

- **How it works:** every text size is a multiple of one unit, `--u`. iOS sets it through Apple's body text style, Android through Chrome's `preferred-text-scale`. The planned `<meta name="text-scale">` does nothing on the installed Chrome (145), so it isn't used. DESIGN.md section 3 has the rules.
- **Limits:** body text grows up to 2 times, titles, large figures and icons 1.5, the fixed bars 1.25. Text never goes below today's size.
- **Criteria 1 and 4, default size unchanged:** 360 screenshots, 10 screen sizes from 320 to 1440 wide, light and dark, Chromium and WebKit, with menus, tips and disclosures open. All match the version before this ticket, pixel for pixel, apart from differences that also appear between two runs of the same version (a tooltip's edge, a focus ring).
- **Criterion 2:** body text is 32px at the largest setting, against 16px.
- **Criterion 3:** `e2e/text-size.spec.ts` checks ten screen sizes on all three pages for sideways scrolling, cut-off or overlapping text, squeezed charts, the disclaimer and the tabs. It also types an amount, uses Edit and switches tab at four phone sizes. It passes in Chromium and WebKit.
- **Criterion 5:** `tests/design-tokens.test.ts` is unchanged and passes.
- **Devices:** iPhone SE, iPhone 17e, iPad (A16) and Medium Phone (Android), at the default and largest size, light and dark, and the phones in landscape.
- **Found and fixed on the way:** the settings beside "More options" were cut off; the header showed under the Edit bar on narrow phones; Edit could leave the amount off screen; the option payoff chart was squeezed flat by its legend; the volatility hint was cut off.
- **Known, not changed:** at 320px wide the header takes two lines, so 6px of it shows under the Edit bar. Today's site does that at the normal size too.
- **Trade-off:** at the largest size on an iPhone, the amount field is below the first screen, one swipe down.
