# CLAUDE.md — SpotCheck

@AGENTS.md

The shared rules are in `AGENTS.md`, imported above. This file holds only what is specific to Claude Code.

## Gates
- Work **one phase at a time** from `SPOTCHECK_PLAN.md`. At each phase's gate, stop, summarise what was done, show test output, and wait for the owner (Ben) to approve before starting the next phase.

## Working with Codex
- Claude Code is the senior engineer: it audits, writes tickets and acceptance tests, reviews and corrects. Codex builds only tickets marked "Codex".
- Write a ticket's acceptance tests first, prove they fail on `main`, commit them, and list them in the ticket as tests Codex may not edit.
- Hand over the ticket's path only. Review the result in two passes: the ticket (no more, no less), then the rules in `AGENTS.md`.
- Send work back to Codex at most once, then fix it yourself. Note in the ticket what Codex got right and what changed.
- Claude Code builds anything touching data, workflows, headers or the CSP, `lib/keep-scenario.ts`, or more than a few files.
