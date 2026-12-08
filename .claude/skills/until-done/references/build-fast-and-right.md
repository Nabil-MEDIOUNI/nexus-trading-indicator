# Build fast and right

How to build anything quickly with an agent and still hand over something that works and looks right. General, for any
product: a project skill adds its own rules on top.

## Thin slices, end to end

- Plan the work as slices that each cross every layer and end in something the user can open and act on: the data, the
  logic, the screen, and the way in and out of it. A finished layer with nothing on top of it is invisible work.
- Each slice lists the user's actions it makes possible (create, open, edit, close, delete, undo) before it is built.
  Read only is a state to justify, never a default.
- Keep slices small: a small diff is easy to review, to test and to undo.

## The user's walk

At a phase's finish, before its full suites, use the running product as the user would:

1. Start where the user starts (a fresh account or an empty state, then a realistic one).
2. Follow the path to the thing the phase should produce, doing every step the user would do, with real input.
3. On every page touched: act on every control, open every row, leave and come back, reload in the middle.
4. Write down every dead end, every control that does nothing, every word the user would not understand. Each is a
   failed check, fixed before the commit.

A last phase of any large build walks the whole product from the first step to its final result, as the user, and fixes
what it finds.

## Matching a reference design

When there is a reference (wireframes, a mockup, an earlier approved screen), it is the spec:

- Open the reference and the render side by side at desktop and phone width. Any difference in order, layout, spacing,
  border, colour, type or wording is a defect, even when nothing is broken.
- Check each page against this list before showing it:
  - every gap between siblings comes from one spacing scale (for example 4, 8, 12, 16, 24 px), never 0 between two blocks
  - a container's padding is the same on its four sides, nothing inside touches its edge or a divider
  - the last row of a list or table inside a card has no bottom border, the first no top border
  - a row that leads somewhere is clickable across its whole width, with a hover and a focus state
  - numbers right aligned with tabular figures, labels left, baselines aligned across a row
  - nothing overflows at the smallest width, long words wrap
- Automate what can be: an overflow check, a layout shift check, a screenshot compared with the last approved one.

## When tests run

- The deciding test is written when a phase starts and seen to fail.
- Each change brings the test that fails without it, and only the touched tests run while building.
- Full suites, browser tests and the user's walk run once, at a phase's finish and before a commit, one heavy job at a
  time.
- A long or flaky run is never repeated hoping for green: read its failure, fix the cause, rerun only what failed.

## Sources

- Vertical tracer bullet slices for agent built software: https://orium.com/blog/vibe-coding-production-ai-agents-engineering-discipline
- Testing the running app, not only the diff: https://vercel.com/i/agentic-coding
- Small slices are easier to review, roll back and test: https://dev.to/truongpx396/building-production-grade-fullstack-products-with-ai-coding-agents-a-practical-playbook-2idd
- Tests as the main job in agentic work: https://dev.to/stravukarl/coding-with-ai-agents-best-practices-for-2026-2h8o
- A design QA checklist (order, alignment, spacing, overlap): https://21st.dev/blog/design-qa-checklist
- Any mismatch with the mockup is a defect: https://infinum.com/handbook/qa/knowledge/common-design-implementation-mistakes
- Overlay comparison and visual regression: https://dev.to/pixelperfect_pro/how-to-ensure-pixel-perfect-ui-in-react-apps-251k
