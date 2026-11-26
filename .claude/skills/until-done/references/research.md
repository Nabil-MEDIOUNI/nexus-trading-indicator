# Research: bring the best of what exists

Research comes before the first round and again whenever a check is new ground, a round failed for a reason you do not
understand, or two rounds made no progress. It is never a substitute for measuring.

## The order of sources

1. **The project itself**: its code, tests, docs, history (`git log -S`, `git blame`), earlier task folders, memory. The answer
   is often already here, and it is the only source that knows the local rules.
2. **Primary sources**: the official docs of the tool or library at the version in use, the spec or standard, the source
   code, the changelog and its migration notes, the paper.
3. **Working examples**: well kept open source projects that solve the same problem. Read how they do it, not their README.
4. **Experienced practitioners**: engineering blogs of the teams who built the tool, talks, books with a track record.
5. **Everything else** (forums, tutorials, AI summaries) only to find leads to check in 1 to 4.

Prefer recent over old when the tool moves fast, and say the date of what you cite. Two independent sources that agree beat
one confident one. A claim no source supports is your guess and is labelled as one.

## Reverse engineering what works

When something already does what the goal needs (a page you admire, a library, a competitor, an earlier version that worked):

1. Observe it from outside: what exactly does it do, measured the same way as your checks.
2. Open it up: the source, the network requests, the DOM, the CSS rules that apply, the data it reads.
3. Name the mechanism in one sentence, then rebuild the smallest version of that mechanism inside your project.
4. Measure the rebuild against the original with the same check. Keep it only if it matches.

## How much

- A question with a known answer: one primary source is enough.
- A design choice: two or three approaches, each with what it costs and what it risks, then a recommendation and the reason.
- New ground: a short reading list, read in parallel (subagents in Claude), each returning only its conclusion and the quotes
  that support it.

## What to write down

In the ledger, as part of the round: the question, the sources with links and dates, the answer, and what it changes on the
goal sheet or in the plan. Keep [sources.md](sources.md) for the sources of this skill itself.

## Private and borrowed material

- Search the web with generic terms. Never put internal names, ticket text, customer data or code into a search query or an
  outside service.
- Rebuild the mechanism in your own words and code. Check the licence before copying any code from outside.
- No web access (Codex with the network off): say so in the ledger, use the project and local docs, and label every claim
  that has no source as unsourced.

## Traps

- Reading instead of trying: when a small experiment answers the question faster than reading, run it.
- Copying a pattern without its reason: if you cannot say why it works, you cannot tell when it does not.
- Searching for confirmation: look for the strongest case against your plan too.
