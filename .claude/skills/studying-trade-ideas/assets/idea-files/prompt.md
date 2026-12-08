# <The idea's name>

Status: experiment

## 1. The idea, in the trader's words

<The trader's prompt, word for word. Never edited.>

## 2. How to run it

Work under the skill `studying-trade-ideas`. Each wake reads, in this order: the skill's `SKILL.md` and
`references/trader-facts.md`, then this folder's `progress.md`, `map.md`, the last `ledger.md` entries and the latest
`rules.md` section. Then it runs the next step `progress.md` names, by the round checklist of `SKILL.md`, and keeps going
until the book meets the trader's criteria or the stop judge allows the end.

- The folder: `<workspace>/play-<name>/`, branch `<branch>`, desk port `<port>`.
- The code: `cockpit/research/ideas/<idea>/`. The data: `%LOCALAPPDATA%/nexus-trading-indicator/<idea>/`.
