# Design: a professional standard

No page may look as if a beginner made it, and none may look machine made. Keep the product's character: its colours, its
type, its main surface. Raise the craft, do not restyle.

## Principles

- **Tokens only.** Spacing steps, colours, type sizes and weights, radii and borders come from one tokens file written from
  the real CSS. Where pages disagree, pick the value used most, log it, fix that first.
- **The parent owns the space between its children** (a gap, or `* + *` margins, on the parent). A new block goes inside
  the container that spaces its siblings (Every Layout, the Stack).
- **Borders only between things:** none under a list's last row, none over its first, no divider that doubles an edge.
- **One inner space a box:** a card's padding even, its text where its heading starts.
- **More per screen by removing what carries nothing,** never by shrinking text: no card around a table, no title that
  repeats the tab, no box in a box.
- **Tables are the main surface:** rows of one height, numbers right aligned in tabular figures, the unit in the header.
- **Order by weight and tone before size.** Two or three text sizes a page.
- **Colour carries meaning only:** the one accent for the one main action, green and red for results, one warning colour.
- **Every state drawn:** empty, one, many, thousands, loading, error, "too few to say".
- **Speed you can feel:** a response to a click under 100 ms, a wait over 1 s says what it waits for, over 10 s shows
  progress and can be left. The address holds the state, so refresh and Back return to the same place.
- **Keys and reach:** every action has a key, the focus ring is visible, every target is at least 24 px.
- **Undo before "Are you sure?"** A confirmation only for what cannot be undone.

## Never

Gradients, glows, glass, shadows the product does not already use. Emoji, decorative icons, illustrations. Rows of three
equal cards, hero numbers, badges without a state. A wall of tiles where one table answers. A centred column or wide empty
margins on a working page. Pills around plain text. Tours, pop-up tips, welcome screens. Invented metrics and filler.

## How a page is designed

1. Write the one question the page answers and its one main action.
2. List what the user must see to answer it. Cut the rest.
3. Lay it out from existing components and tokens. Look at how the best tools solve the same problem, take the decision,
   never the look.
4. Screenshots at three widths in every state (`scripts/shots`). Judge them as pictures, not as code.
5. `scripts/layout-check <page>`: nothing overlapping or closer than the smallest step, nothing clipped, siblings on one top
   or baseline, every spacing a token step, contrast at WCAG AA, every control reachable by keys and 24 px or more.
6. A fresh design reviewer scores belongs, craft, function and words from 1 to 5. Under 4 on any, do it again.
7. Log before, after, the reason and the source. One page per commit.
