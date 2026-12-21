# R001. London reaches an untouched Asia level

[Canonical research question, unresolved choices and report requirements](../../../docs/simulator/trader-research-ideas.md). Status: draft. No measured returns.

## Mock cases for discussion

Suppose the completed Asia range is 100 to 110. Use the configured session calendar. Confirm whether equality counts as a touch before fixing the expected matching IDs.

| Case | What was observable | Expected reading |
| --- | --- | --- |
| A | Prices strictly inside before London. London high exactly 110. | Match if equality counts; exclude if penetration is required. |
| B | High of 110.1 before London. London later trades 111. | Exclude: the prior untouched condition failed. |
| C | Both levels untouched. London first trades 99.9 and keeps falling. | Low-side event qualifies even with no reversal. |
| D | One minute missing between sessions. London trades 111. | Unknown eligibility. Count as a coverage exclusion. |
| E | Both untouched. One London candle spans 99 to 111. | First side is unknowable from this bar. Report separately. |

Show one qualifying and one disagreeing chart up to the trigger. After confirmation, align paths by touched side. Count continuation first, reversal first, neither by expiry and unresolved order at the agreed thresholds. Compare with a matched market/session baseline. An occurrence can be measured before entry, stop and target have been defined. These are hand-checkable examples for future executable fixtures.
