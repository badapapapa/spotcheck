# 06 US rate source

**Builder:** Claude (data). **Branch:** `fix/06-us-rate-source`. **Done first.**

## Problem

FRED's [legal terms](https://fred.stlouisfed.org/legal/) prohibit storing or archiving its content, and this public repo commits the series.

## Smallest complete fix

Read the same series from the Federal Reserve Board's H.15 release and credit the Board. The Board's site is [public domain unless marked otherwise](https://www.federalreserve.gov/disclaimer.htm) and asks to be cited.

## Acceptance criteria

1. The fetcher reads only federalreserve.gov for the US rate, without a key.
2. The whole series is rebuilt from the Board's file. Validation, retries and the shrink guard are unchanged.
3. No FRED code, key or credit remains in the app, workflow, README or rule files.
4. `engine/` logic is unchanged and Hedging results match unless a rate differs.
5. **Negative:** a changed file format or a failed download stops the job and leaves the existing data untouched.
6. **Negative:** a missing value is never read as zero.

## Source comparison

## Merge danger

Reversible with one revert. Blast radius: the Hedging page's US rate and the daily data job.

## Review notes
