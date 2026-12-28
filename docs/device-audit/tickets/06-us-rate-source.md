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

Checked on 26 December 2026, before any code changed.

| Question                | Answer                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| Keyless download        | Yes: [the H.15 release page's zip](https://www.federalreserve.gov/releases/h15/data/FRB_h15_xml.zip), 4.3 MB |
| Series                  | `RIFSPFF_N.D`, federal funds effective rate, percent per year                                                |
| Marked as restricted    | No. The three notes on it cover method, weekly averages and the 360-day basis                                |
| History                 | 1 July 1954 to 22 December 2026; no missing day since 1 January 2005                                         |
| Weekends and holidays   | Included, 7 days a week                                                                                      |
| Rows compared           | 8,022                                                                                                        |
| Rows that differ        | **0**                                                                                                        |
| Rows only the Board has | 4 (19 to 22 December 2026, all 4.14%)                                                                        |

**Address:** the Board is retiring its Data Download Program: ready-made packages go on 31 March 2027 and the page on 1 July 2027. It points users to the XML on its release pages, so the fetcher uses that address. Both served the same file on the day.

**Hedging:** three plans compared with the live site. Every figure matched. Only the "to" date moved, from 18 to 21 December 2026.

## Merge danger

Reversible with one revert. Blast radius: the Hedging page's US rate and the daily data job.

## Review notes

- One old mention stays in a comment in `engine/currencies.ts` (line 9), because this ticket may not change `engine/`.
- The series keeps its internal name, `USD-DFF`: `engine/` refers to it, and the data job refuses new files.
- Local results on 26 December 2026: `npm run check` passed (690 unit tests, data validation 0 errors), the full browser suite passed (876 passed, 168 skipped by design), and a dry run of the whole data job against the live sources passed every check.
