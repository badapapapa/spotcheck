# 05 Mobile Safari in CI

**Builder:** Claude (touches a workflow). **Branch:** `fix/05-webkit-ci`. **Severity:** improvement.

## Problem

All 1,044 browser cases run in Chromium. Nothing automatic covers the engine that iPhones use.

## Smallest complete fix

Add a "mobile-safari" project (Playwright's iPhone profile, WebKit) and run it as a separate CI job, so it runs alongside the current one. `npm run e2e` on this Mac keeps running only the Chromium projects, so nothing has to be downloaded here.

## Acceptance criteria

1. The new job runs the existing tests in WebKit and passes. Any skipped test has a stated reason, such as clipboard permission.
2. The existing Playwright job runs the same cases as before.
3. **Negative:** a deliberately broken WebKit check, tried on the branch and then removed, fails the job.
4. No test is weakened to pass in WebKit. A real difference becomes a new ticket.

## Tests

The job is the test. Report its time against the 2 to 4 minute estimate.

## Re-check on

No device. Read the CI run.

## Merge danger

Reversible with one revert. Blast radius: CI only. It may be flaky at first, so keep it out of the required checks until it has passed for a week.

## Questions

None open.

## Review notes

- **Built, 26 December 2026:** a `mobile-safari` project (iPhone 17 profile), `npm run e2e:webkit`, and a separate CI job of 260 cases.
- **Phone-only tests** now ask whether the device is a phone, not whether the project is called "mobile", so they also apply to the iPhone project.
- **First WebKit run, on this Mac, 26 December 2026 (WebKit 27.2, Playwright build 2388):** 197 passed, 63 skipped, 0 failed, in 49 seconds. Three times over: 591 passed, 0 failed.
- **The two clipboard tests now run in WebKit.** They had been skipped as a Playwright limit, which was wrong: WebKit only lacks the "clipboard-write" permission, and doesn't need it. With both on: 199 passed, 61 skipped.
- **Still left out, both Playwright limits, checked:** the mouse wheel test ("Mouse wheel is not supported in mobile WebKit") and the memory test ("CDP session is only available in Chromium"). The other skipped cases need a mouse, a keyboard or a desktop, or check files that are the same in every browser.
- **Criterion 1, met on this Mac only.** CI runs WebKit on Linux, which can differ, so read the first CI run before relying on it.
- **Criterion 2, met:** the Chromium list is identical, all 1,044 cases. `npm run check` passed (673 unit tests), the full Chromium suite passed (876 passed, 168 skipped by design).
- **Criterion 3, met:** a check broken on purpose made `npm run e2e:webkit` fail (exit code 1). It was then removed.
- **With all the fixes merged:** four of ticket 01's cases failed, a test problem, fixed there. After that, one full run passed (230 passed, 61 skipped). Three times over gave 689 passed and 1 failed. That one is a real, rare bug in today's app, now [ticket 07](07-early-typing-lost.md).
