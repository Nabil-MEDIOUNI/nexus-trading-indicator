# The flashlight: showing him what is seen

His word, 24 December 2026: "highlight me points of the indcators/zones/candles/etc. flashlight", "have me belive that you see what i see", and "i don't
want complicated features". So it is one command. It lights a thing, says one short line, and the chart itself gives the number.

`python cockpit/tools/playground.py light "level PDH" "candle 14:00" --say "Price took {1.price}."` (with `NEXUS_JOURNAL_DIR` of the training desk).
`light` alone puts it out. His click on the chart or Escape does too.

## What can be lit
| Say | Lights | Numbers for the words |
|---|---|---|
| `candle 14:00`, `candle back=1`, `candle 14:00 to=15:00` | one candle or a run | open, high, low, close, volume |
| `candle 14:00 part=lower_wick` | body, upper_wick, lower_wick, high, low, open or close | the same |
| `volume 14:00` | the volume bar, or a run of them | volume |
| `ema both`, `ema fast`, `ema slow` | the last 48 candles of them | fast, slow, state |
| `break`, `swing`, `leg` (a time for an older one) | Nexus' BOS or CHoCH, a swing point, the line to it | word, dir, price, from, to |
| `level PDH`, `equal EQL`, `session London` | the line, the equal highs or lows, the box | price, high, low |
| `session London side=high` | that side's line, from the candle that made it to where price touched it | price, end |
| `sweep PDL 09:15` | what went past the level on that candle | level, by, side |
| `table tf=4H col=Swing` | a cell or a row of the Nexus table | says |
| `drawing ID` | a zone, a gap, a 0.5 line, A or B | high, low |

## Rules
- One idea a step, three things at the most. First the big thing, then the small one inside it.
- The words use `{1.price}`, never a number typed by hand: my own "closed near its top" was once said of a candle that closed down.
- A thing the chart does not show is not lit and its words are not shown. That is an answer: the reading was wrong. Read again.
- The view moves only when the thing lies outside it, and by as little as it can.
- Look at each new kind of light in Chrome before he sees it used.

## The plan, concept by concept
| Concept | What is lit, in this order |
|---|---|
| 1. Candles, highs and lows | the candle, its body, its wick, then the high and the low it is held against |
| 2. Structure | the swing point, the leg, the break and the candle that closed past it, then the table's cell |
| 3. Levels and sessions | the session's box, its high or low, the level, the candle that touched it |
| 4. Liquidity and the V | the level or zone, the wick past it (`sweep`), the leg down, the leg up, the CHoCH |
| 5. Zones | the candles of the pause, the one that left, then the zone, last whether price touched it |
| 6. FVG | the three candles, the gap between them, the candle that used it up |
| 7. The 0.5 | the leg, then the line, then the candle that came back to it |
| 8. EMAs | both lines, where they cross, the candle at them, the table's cell |
| 9. Volume | the candle, its bar, then the bars before it |
| 10. A and B | the zone, way A and its target, way B and its target, then the candle that decided |

## Where the idea comes from
- Pointing helps a learner find the right place: [the signaling principle](https://www.cambridge.org/core/books/abs/cambridge-handbook-of-multimedia-learning/signaling-or-cueing-principle-in-multimedia-learning/E1DB12F23DEC7C6BABF198FB991523F4).
- Simple steps, one after the other, no longer than needed: [Heer and Robertson](https://idl.uw.edu/papers/animated-transitions).
- The ring and the line that runs: [Manim](https://docs.manim.community/en/stable/reference/manim.animation.indication.html). Zoom only when needed: [TechSmith](https://www.techsmith.com/learn/tutorials/camtasia/animations/).
- No source compared a dark chart against other ways of pointing. That it is dark at 36 percent is our own choice, judged by eye.

## How it is tested
`node cockpit/tools/light-stress.js --base <a training desk> --days <its playground folder> --charts 120` holds random charts against their own scales and
the light's own pixels, `--spoil` moves every light aside and has to fail, `--moving` measures the frames. Tests: `chart-light.test.js`, `chart-light.spec.js`,
`test_day_playground.py`. Never on 1111.
