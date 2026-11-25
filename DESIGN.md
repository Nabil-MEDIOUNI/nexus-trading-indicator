# Design

Every design decision: what changed, before and after screenshots (design/), the reason and the principle or source.
One page per commit. A note in FROM-ME.md overrides any decision here.

## Standing decisions

Taken before PLAN.md, by the trader or with him. None is undone by accident.

- The cockpit's character stays: its colours, its type, its chart, its one accent. The craft is raised, the look is not
  restyled (the trader, 2026-09-26: a full redesign broke the app, improve never replace).
- Neutral colours, skeletons while loading, sticky table headers, a loader never flickers (content, loader, content).
- One look for every control: the shared classes of cockpit/web (.btn, .pill, .tabs, .review-seg, .review-dlg, the
  global input and select). Never a control styled from scratch.
- One empty state: emptyState({ icon, title, text, action }) from ui-kit.js. A "no match" line is emptyLine.
- The rail: icons only by default from 768 px, opened only by its fold button, remembered as nexusRail.
- No dash as punctuation and no semicolon in any text the cockpit shows. Plain English. Berlin time only. Everything in R.
- No uppercase coloured eyebrow over every title, no pill on everything, no card around every block, no decorative glyph,
  no invented cheerful copy. Nothing invented shown as his (2026-11-23).
- Spacing: the parent owns the space between its children. No border under a table's last row. A card's padding is even.
  Nothing touches an edge or a divider. A row that leads somewhere is clickable as a whole (2026-11-24, his three slips).
- The Simulator follows its wireframes (claude.ai artifact 4dxuxYoWNYsPBL5b1yA3FS): one surface a page, sections split by
  hairlines, tables in sections, figures in a row (decision 62).
- A page that changes size while loading waits hidden until its first real value. No layout shift of 0.001 or more.
- Live keeps its desk: the header stays, the rows scroll, the foot at the bottom. On a short screen its empty states fit
  their box (2026-11-24).
- Results in R carry their sign and their colour, a gain green and a loss red. "none" in the faint tone, never a blank.
- Tabular figures on numbers only, numbers right aligned.
- The layout check (cockpit/e2e/layout-rules.js) and the platform sweep (platform-layout.spec.js) hold every page at 320,
  390, 768, 1280, 1536 by 864 and 1920.

## Changes

## Rejected
