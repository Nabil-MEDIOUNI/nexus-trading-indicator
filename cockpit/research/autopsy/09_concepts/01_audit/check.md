# check.py: how the trader runs it

`check.py` is the only thing that ticks a box in `ledger.md`. It reads `items.json` and one result file per item in
`results/`, and it ticks an item only when its result file exists, says pass, every evidence file it names exists, and its
numbers meet the bar of `items.json` where there is one (the keys failed, mismatch and differences must be at most the bar,
every other key at least). Writing "done" anywhere ticks nothing. A tick that lost its backing goes back to open with the
reason on the line.

Run it from the folder `cockpit/research/autopsy/09_concepts`, or give the full path to `check.py`.

| Command | What it does |
|---|---|
| `python -I check.py` | Ticks what is backed, unticks what is not, prints ticked, open and refused with the reason |
| `python -I check.py --verify` | Prints the same and changes nothing, exit code 1 when a ticked line has no result behind it |
| `python -I check.py --fingerprint` | Prints the fingerprint of `rules.md` and whether it matches the one in the ledger, exit code 1 on a mismatch |
| `python -I check.py --sign` | Writes the fingerprint of `rules.md` into the ledger once the trader has signed it off |

## Signing off rules.md

1. Read `rules.md` to the line `---- sign off ----`.
2. Below that line, change `Signed off by the trader: not yet.` to `Signed off by the trader: 2026-10-27.` with the date of
   the day (Berlin).
3. Run `python -I check.py --sign`. It computes the SHA-256 of everything above the sign off line and writes it into the
   Fingerprints section of `ledger.md` with the date. Every later stage runs `--fingerprint` and stops when the text above
   the line changed.
4. A change after the sign off is a new dated section below the sign off line with its reason and the trader's word. The
   fingerprint stays valid because only the text above the line counts. An edit above the line fails `--fingerprint` and
   `--sign` refuses to overwrite a fingerprint that differs.

## Tests

`cockpit/tests/test_concepts_check.py`, 21 tests on a temporary copy of a small ledger, items, results and rules, never on
the real files. Run from the repo root with `python -m unittest discover -s cockpit/tests -p "test_concepts_check.py"`.
