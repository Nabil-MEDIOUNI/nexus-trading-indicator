# Search starts on the chart

This update changes how the trader uses Search. It supplements [Update 1](../../UPDATE-1.md), Chapter 16, and takes precedence over the Search page layout in [A9 and A10](plan-additions.md). Finish the current platform item in its existing order. Plan this work as a separate Search improvement before expanding the Search surface again. The current speed benchmark keeps its own status and budgets.

## One chart, two ways to start

Open Search on a chart with two visible actions: **Draw an example** and **Describe an idea**. Keep the chart in view while the trader defines the idea, answers questions and checks matches. Use the chart's market, timeframe and cursor as context and let the trader change them there. Put manual rule editing under **Edit exact rules** for the people who need it, including when AI is unavailable.

- **Draw an example.** Use the existing chart tools. The trader can draw a Fib, box or level and point to the event that matters without reentering its market and timestamp. Let them mark more examples on the chart if one example leaves a choice open. Read the selected drawing and the engine facts known at that moment. Show what each anchor or mark could mean. Ask which definition to use where it affects the matches. Keep the original drawing intact.
- **Describe an idea.** Put a short text input beside the chart. Use the words and visible chart context to propose an annotated example on that chart or the first eligible Study example. Draw the proposed trigger, anchors and levels in a distinct style. Let the trader correct the drawing or the words in place. If the engine cannot map a phrase, explain which part is missing and leave the draft editable. Do not draw a plausible substitute or present a match as confirmed.
- Both paths lead to the same editable rule and **Find examples** action. Show the trigger, order of events and bounds of the search in plain language. If two readings would find different cases, show a disagreeing case on the chart and let the trader choose. Keep the selected rule, draft and result list when they open a case or go back.

Keep A10's hourly candle resemblance out of the primary Search flow. Leave it available as a separately named experiment if it still has a use. A similar shape may suggest a chart to inspect. It never supplies a rule or proves that the setup occurred.

## What counts as a result

Use the existing engine and its versioned condition for every candidate. A drawing gives the engine an example to interpret. The search applies the agreed interpretation across eligible Study history. Keep the example confirmation rounds, deterministic selection, seen-day accounting and Study/Check/Exam/Forward boundaries. Candidate charts for confirmation stop where the required facts become known. Previewing a rule or moving a suggested drawing must not expose future outcomes. Keep counts, Paths and custom backtest results distinct. A plain backtest must identify its own generic rules.

Show whether Search is waiting for a definition, finding candidates, counting, or blocked. Give a no-match result a reason where the engine can identify the narrowing clause. Distinguish no matches, no data for that market/date, a sealed date, and a missing engine fact. If Claude is down, keep the drawing and draft and offer the manual rule editor. Preserve the existing first-case and full-count targets under c16-s15. Show first cases as they are ready and let the trader leave and return to a long count. Keep the running state and avoid starting a second count when they return.

## Acceptance on the chart

1. With a Study chart open, draw a Fib for **a bullish 4H CHoCH, first 0.5 pullback, −0.236 target**. Run the same journey from words. Both journeys keep the chart in view and require no typing of market, timestamp or rule fields to get to the first candidate.
2. The proposed drawing labels the 4H break and its confirmation time, both anchors, 0.5 and −0.236. Where the wording or drawing leaves a choice open, show it on the chart. Ask about swing selection, touch or close, expiry or stop only when it changes the result. Separate the search trigger and entry criteria from the target outcome. A custom backtest needs a stop and explicit fill rules.
3. In a world with known answers, include a clean match, a 0.5 touch before the anchors were knowable, a later touch after expiry, and a chart with a similar shape and no CHoCH. The two entry paths must produce the same rule and ordered results once the interpretation agrees. Verify targets and stops separately and preserve the existing outcome rules. If the available facts cannot express the intended rule, show that outcome clearly and leave the draft available.
4. Walk the flow on desktop and narrow layouts. Check keyboard access, date and market continuity, visible status, switching between cases, and reopening a draft. Exercise empty history, an unavailable translator, no matches and a sealed day. A reviewer unfamiliar with the implementation must be able to explain what will be found, choose the right interpretation and return to the original chart without an explanation from the author.
5. Before claiming the experience works on the desk, walk one real Study idea from its chart or words through the rule read-back and cases. Use synthetic tests to prove behavior and record the live walkthrough separately. The speed result is reported on its existing benchmark.

Use this review method at later chapter checkpoints too. Start from a task the trader actually wants to finish, walk it on the running desk, and check that the next action and its result are clear without an explanation. Log specific gaps with a reproduction and an acceptance check. Route each gap to the relevant feature without reopening unrelated work.

Use the [trader research register](trader-research-ideas.md) for new ideas, agent-assisted statistics and the unseen-idea acceptance check.

[Search evidence and Monte Carlo chart acceptance checks](search-evidence.md).
