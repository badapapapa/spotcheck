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

- Blocked until the GitHub billing lock is cleared.

## Review notes
