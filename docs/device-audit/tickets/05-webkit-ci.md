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

- WebKit has not run yet. It needs either CI, once the GitHub billing lock is cleared, or an 86 MB download on this Mac.

## Review notes

- **Built, 26 December 2026:** a `mobile-safari` project (iPhone 17 profile), `npm run e2e:webkit`, and a separate CI job. 260 cases are set to run in WebKit.
- **Phone-only tests** now ask whether the device is a phone, not whether the project is called "mobile", so they also apply to the iPhone project.
- **Left out of WebKit:** the mouse wheel test (Playwright has no wheel in mobile WebKit), the two clipboard tests and the memory test. The last three need Chromium and already said so.
- **Criterion 2, met:** the Chromium list is identical, all 1,044 cases. `npm run check` passed (673 unit tests), the full Chromium suite passed (876 passed, 168 skipped by design).
- **Criteria 1 and 3, not checked:** both need WebKit to run. Expect some tests to need attention the first time.
