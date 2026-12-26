<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md: SpotCheck

Rules for every coding agent in this repo. `CLAUDE.md` imports this file and adds what only Claude Code needs. The step-by-step build plan is in `SPOTCHECK_PLAN.md`.

## What this project is

SpotCheck is a free, static web app for students going on exchange. It replays how different ways of converting SGD into a foreign currency would have played out historically. An advanced tab prices forward and option hedges. It is educational only and a portfolio project, with **no monetisation**.

## Hard rules (never break these)

1. **No secrets in the repo or the frontend bundle.** The only secret is `FRED_API_KEY`. It lives in GitHub Actions secrets and is read only by the data-fetch job. Never hard-code a key, token or credential. Never print one in logs. Never commit `.env`.
2. **No personal data.** No accounts, no databases, no forms that store anything, no cookies. Scenario state lives in the URL only.
3. **No financial advice.** The UI shows historical scenarios and hedge costs only. Never write "best", "recommended", "you should", "buy now" or similar wording. Keep the disclaimer visible on every page.
4. **Employer separation.** Build only from public concepts, public data and new code. Do not reproduce anything resembling the owner's employer's internal tools, code, templates, naming or methods. If a request seems to depend on non-public material, stop and ask.
5. **No paid services.** Only free tiers: GitHub, GitHub Actions, Cloudflare Pages, Frankfurter, MAS, FRED.
6. **Engine purity.** `engine/` is pure TypeScript: no React, no network, no `Date.now()`, no randomness. All inputs are passed in.

## Working style

- Ask before adding any dependency not listed in the plan.
- Ask before downloading or installing anything on my machine — including npm packages outside package.json, Playwright browsers, Homebrew/pip tools, or any other binaries — and say what it is, where it comes from, and roughly how big it is. Re-running npm ci for existing locked dependencies is fine.
- Write tests alongside code. A phase is not done until `npm run check` passes (type-check, lint, tests).
- Small, focused commits with clear messages, e.g. `engine: add equal-tranche strategy`.
- When the plan is ambiguous or a data source doesn't behave as described, report it and propose an option. Don't silently improvise.
- Explain non-obvious code in short comments. The owner must be able to explain every module in an interview.
- Never weaken a safeguard or a test to fit new code or copy. Change the code or the copy.

## Design

All UI work must follow DESIGN.md. Read it before changing any component.

## Conventions

- FX rates are always stored and passed as **SGD per 1 unit of foreign currency**. Frankfurter returns foreign per SGD, so invert at ingestion, once, in one tested function.
- Interest rates are decimals (0.0325, not 3.25). Time is in years, ACT/365.
- Dates are ISO strings `YYYY-MM-DD` in Singapore business-day terms. Never use local-time getters.
- TypeScript strict mode. No `any`. Validate external data with Zod.

## Commands

- `npm run dev`: local dev server
- `npm run check`: type-check, lint and all tests
- `npm run test`: Vitest only
- `npm run build`: static export to `out/`
- `npm run fetch-data`: run the data fetchers locally (needs `FRED_API_KEY` in a local `.env`)
- `npm run e2e`: Playwright tests against `out/` (build first)
- `npm run e2e:webkit`: the same tests in WebKit, run by CI (`npm run e2e` is Chromium only). Needs a browser download, so ask first

## Codex

Codex builds small tickets written by Claude Code. These rules apply to Codex on top of everything above.

- **Scope:** work only on the ticket file you are given (`docs/device-audit/tickets/NN-name.md`), on that ticket's own branch (`fix/NN-name`). Claude Code creates the branch, with the acceptance tests on it, before handing over. Don't create, switch or rebase branches. Make the smallest complete change that meets its acceptance criteria.
- **Never edit:** `engine/`, `data/`, `scripts/fetch/`, `scripts/quality/`, `.github/`, `public/_headers`, `lib/keep-scenario.ts`, `scripts/csp-hashes.ts`, `package.json`, `package-lock.json`, `AGENTS.md`, `CLAUDE.md`, `DESIGN.md`, or any existing test, including the ticket's acceptance tests. New tests go in new files.
- **No new dependencies and no downloads** of any kind.
- **No committing, pushing or merging.** Leave the changes in the working tree. Claude Code reviews and commits them.
- **Prove it:** run `npm run check` and the ticket's tests, then report the exact commands and their results, including failures. If something stops a command from running, say so. Don't work around it.
- **Don't guess:** if the ticket is unclear or can't be done within these rules, write the question in the ticket under "Questions" and stop.
