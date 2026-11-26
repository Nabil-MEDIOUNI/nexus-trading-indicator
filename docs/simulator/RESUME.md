# Resume the Nexus simulator — 26 November 2026

Use this file as the opening prompt for Claude Code or Codex. Continue the simulator on the simulator branch. Work from this checkout even if its directory has a different name. A fresh machine can start with `git clone --branch simulator https://github.com/Nabil-MEDIOUNI/nexus-trading-indicator.git`. Check the branch and working tree before editing. Preserve any newer changes. No previous conversation is required.

## Start a new agent session

Open a terminal in a fresh clone of the simulator branch. Start Claude Code with `claude` once it is installed and signed in. Paste this as the first message.

> Continue Nexus on the simulator branch. Read docs/simulator/RESUME.md and check the current commit and PROGRESS.json. Tell me the active item and the next acceptance check in a few lines, then continue that item. Use the existing test world if Claude, the desk records, or Kraken history are unavailable. Keep my real desk data separate. Apply the linked UX plans when their work is due.

Read [FROM-ME.md](../../FROM-ME.md) for owner direction, then check recent commits and [PROGRESS.json](../../PROGRESS.json) for the active item. The checkpoint below is historical if later work has already passed it. Follow [Search starts on the chart](search-experience.md) and [Trader experience and release checks](trader-experience.md) for the newer UX requirements. Keep the active speed item in its existing order. Then address H1, the blank first-launch history experience, before extending Search. Use X1 to X6 as acceptance checks in their owning chapters. These are updates to the simulator work, not a separate platform rewrite.

A fresh Claude session does not need the old conversation or its schedule. Use the work loop in PLAN.md if the original skill is unavailable. One agent owns edits to a checkout at a time. Check for a running worker before starting another. Without Claude network access, open the same checkout in Codex and use the same prompt.


## Where the build stopped

The original conversation was “Studying trade ideas”, UUID 16714f60-2ccd-4b67-94a6-cd8ec38a6546. Its concepts-research label belongs to the parent checkout. The simulator is a linked worktree with its own branch. On the original machine the outer repository has no remote. The nested repository owns the GitHub remote and the separate sibling simulator directory. The desk served a detached build at 6d9f4444. Do not assume a running desk serves the files you are editing.

Read FROM-ME.md first, then UPDATE-1.md, PLAN.md, DESIGN.md, DECISIONS.md, docs/simulator/plan-additions.md, and PROGRESS.json. Use current tracker notes ahead of older “next” lines in PROGRESS.md. At the recovery checkpoint 59 of 203 tracker items passed. c16-001 (three ideas through examples, count, Paths and plain backtest) and c16-s03 (the move explains the result without the level) passed. Commit 4e502ed2 contains the move comparison and fixes a single-condition idea waiting for impossible near misses.

If c16-s15 is still the active item, resume it. Stage 1 was edited in cockpit/tools/search.js and cockpit/tests/idea-paths.test.js. It holds sorted minutes for up to two markets per connection. The previous session reported equal results with and without the cache and an improvement from about 94 to 56 seconds for ONE market over five years. It stopped while checking this change. The full count previously exceeded ten minutes. Neither the one-market profile nor the older 551 passing unit tests establish that stage 1 meets the full-world target. The two captured stress result JSON files were empty.

## First run on either machine

1. Check git status, branch, and subsequent commits. Check for a live build or test before starting another. Read the current c16-s15 note. Use Node with node:sqlite (original runner v24.11.0), Python and the repo lockfile. Use npm ci in a clean clone. Read .until-done.json for the applicable checks and README.md for project setup.
2. Run `node --test cockpit/tests/idea-paths.test.js` at the repository root. Compare cached and uncached output for Paths, comparisons, facts and plain trades. Cover empty windows, exact half-open bounds, returning to an evicted market, isolated connections and missing minutes. Keep Study/Check/Exam boundaries intact.
3. Use an idle machine with a 6 GiB free-memory floor. From cockpit run `node tools/test-world/stress-speed.js <dedicated-local-directory> 3`. Use a new directory if the SQLite file is incomplete. The tool builds a synthetic 12-market, five-year world. The original file occupied about 3 GB. Allow space for the build and SQLite temporary files. Capture stderr, exit status and complete JSON. A timeout, killed process, empty result or partial run is an open item. Time the real fresh reader, including initialization. Require first cases under 3 seconds and full count under 30 seconds. If slow, profile cold market loads and window scans next, prove equal results again before using an index or parallel readers.
4. Run the affected server and UI checks from the tracker and update its note with observed results. Keep c16-s15 open until the budgets pass. Use the plan’s ordered stages for the next item. Advance the separate desk only after a verified green commit. Preserve drawings, reviews and account settings when initializing a desk.

## If the old laptop is gone

The source, fixtures, simulator decisions, review findings and synthetic generator travel in Git. Synthetic work can proceed with no Claude login, logs, Kraken database or live account. Use the test-world stand-in where specified. Label synthetic results. A fresh clone cannot recreate a trader’s saved drawings, individual reviews, original account settings, exact historical feed gaps or chat attachments. Mark checks needing those as awaiting the original data. Never substitute generated examples for the trader’s records.

On the original Windows profile look in these locations (expand the variables on that machine):

- %USERPROFILE%/.claude/projects/ under the encoded parent Nexus project name: the UUID above names the 259.3 MiB JSONL session and its companion directory. The project's memory/ includes simulator design, desk operation, research preferences and the memory floor.
- %TEMP%/claude/80c72ddf770fd636/<session UUID>/scratchpad/ holds measurement scripts, review evidence and screenshots, including stress-speed-2026-11-26/. Treat old process IDs and partial logs as historical.
- The outer project’s .agents/skills/studying-trade-ideas and .claude/agents, and %USERPROFILE%/.agents/handoff/until-done/simulator-vision and _retired/simulator-* contain workflow and earlier ledgers. The active plan and tracker are in this branch. PLAN.md documents the fallback when a local skill is unavailable.
- %LOCALAPPDATA%/nexus-trading-indicator/simulator-desk/data/ holds settings.json, drawings/, reviews/, simulator/ and candle files. Also inspect simulator-desk-old and simulator-probe before deciding which desk contains the current records. Keep separate desk identities. The original desk start.ps1 and build-index.ps1 live beside data/.
- %LOCALAPPDATA%/nexus-cockpit/ contains kraken-history.sqlite and backups/. %LOCALAPPDATA%/nexus-trading-indicator/search/ contains the facts index. Keep private records and large databases outside Git. For restoration use a consistent SQLite backup, including committed WAL contents, or rebuild derived indexes from restored history. Real coverage needs separate verification.


For chart rebuild commands, private desk restoration and migration checks, see [MIGRATION.md](MIGRATION.md).

The branch bundles [until-done](../../.claude/skills/until-done/SKILL.md) and [studying-trade-ideas](../../.claude/skills/studying-trade-ideas/SKILL.md). Read [verification workflow](verification-workflow.md) for the smoke check and the full release checks.

Use the [trader research register](trader-research-ideas.md) for new ideas, agent-assisted statistics and the unseen-idea acceptance check.
