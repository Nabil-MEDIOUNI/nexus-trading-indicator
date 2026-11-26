# Accuracy

Does it do exactly what the item says, in every case the item names? Ask each question, and write which ones apply.

- **The spec:** every line of the item done, word for word. Nothing it says left out, nothing added it did not ask for.
- **No data:** the first run, an empty list, a missing file, a field that is absent.
- **Bad data:** the wrong type, a value out of range, a broken file, a half written record, an answer cut in half.
- **Twice:** the same action sent twice, a double click, a retry after a timeout. It happens once.
- **Closed mid-way:** the page closed, the process killed, the network cut in the middle of a save. Nothing is half saved,
  and the work resumes or says what to redo.
- **Same number everywhere:** one value shows the same on every page, report and export that shows it, and opens the
  records behind it, which add up to it.
- **Order:** steps taken out of order, through the address bar or the API, are refused or handled.
- **Time:** values known only after a moment never reach anything before that moment.
- **Old versions:** data saved by an earlier version still opens, and nothing is rewritten without a kept copy.
