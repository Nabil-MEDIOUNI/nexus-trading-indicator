"""check.py: the one script that ticks the ledger of the killzone research (item s0.13 of 00_program.md).

What it does. It reads items.json (every item with its text, its stage, an optional bar and whether it needs the trader) and
results/<item>.json (what a stage wrote when it finished an item: item, date, number, pass, evidence, note, and a bar object
when items.json gives a bar). An item is ticked only when all of this holds: the result file exists and names the item, pass
is true, every evidence file exists (paths relative to 09_concepts, at least one), and every key of the bar is met. The keys
failed, mismatch and differences are "at most" bars, every other key is "at least". Writing "done" anywhere ticks nothing.

It rewrites only the checklist lines of ledger.md, in place: "- [ ] s0.4 text" becomes "- [x] s0.4 text (2026-10-26, number)"
and a ticked line whose result no longer holds goes back to "- [ ] s0.4 text (not backed: reason)". Every other line of the
ledger is left exactly as it is.

How to run it, from any folder:
  python -I check.py                 tick what is backed, untick what is not, print ticked, open and refused with the reason
  python -I check.py --verify        print only, change nothing, exit 1 when a ticked line is not backed by a result
  python -I check.py --sign          fingerprint rules.md (SHA-256 of everything above the line "---- sign off ----"), require
                                     "Signed off by the trader: <date>" below it, write the fingerprint into the ledger
  python -I check.py --fingerprint   print the fingerprint of rules.md and whether it matches the ledger's, exit 1 on a mismatch
  --dir <folder>                     use another folder holding items.json, ledger.md, rules.md and results/ (the tests do)

What it writes: ledger.md in the same folder (the checklist lines, and the rules.md bullet of the Fingerprints section on
--sign). Nothing else.
"""

import datetime as _dt
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SIGN_LINE = "---- sign off ----"
SIGNED_PREFIX = "Signed off by the trader:"
LOCAL_PREFIX = "%LOCALAPPDATA%/"
AT_MOST_KEYS = ("failed", "mismatch", "differences")

ITEM_LINE = re.compile(
    r"^(?P<indent>\s*)- \[(?P<mark>[ xX])\] (?P<id>s\d+\.\d+)(?P<text>.*)$"
)
TICK_SUFFIX = re.compile(r" \(\d{4}-\d{2}-\d{2}, .*\)$")
UNTICK_SUFFIX = re.compile(r" \(not backed: .*\)$")
FINGERPRINT_LINE = re.compile(r"^- `rules\.md`: fingerprint `(?P<sha>[0-9a-f]{64})`")
NOT_SIGNED_LINE = re.compile(r"^- `rules\.md`: not signed off yet")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}")


def read_text(path):
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def write_text(path, text):
    with open(path, "w", encoding="utf-8", newline="") as handle:
        handle.write(text)


def split_lines(text):
    """The lines of a file and the line ending it uses, so the file is written back with the same ending."""
    ending = "\r\n" if "\r\n" in text else "\n"
    lines = text.split("\n")
    lines = [line[:-1] if line.endswith("\r") else line for line in lines]
    return lines, ending


def clean_text(text):
    """The item's text without a tick suffix "(date, number)" or an untick note "(not backed: reason)"."""
    text = TICK_SUFFIX.sub("", text)
    text = UNTICK_SUFFIX.sub("", text)
    return text


def load_items(root):
    data = json.loads(read_text(os.path.join(root, "items.json")))
    items = data.get("items") if isinstance(data, dict) else None
    if not isinstance(items, dict):
        raise SystemExit("items.json holds no items object")
    return items


def judge(item_id, spec, root):
    """Decide whether an item is backed. Returns (ok, date, number, reason)."""
    path = os.path.join(root, "results", item_id + ".json")
    if not os.path.isfile(path):
        return False, None, None, "no result file"
    try:
        result = json.loads(read_text(path))
    except (OSError, ValueError) as error:
        return False, None, None, "result file unreadable: " + str(error).split("\n")[0]
    if not isinstance(result, dict):
        return False, None, None, "result file is not an object"
    if result.get("item") != item_id:
        return (
            False,
            None,
            None,
            "result names another item: " + str(result.get("item")),
        )
    date = result.get("date")
    if not isinstance(date, str) or not DATE.match(date):
        return False, None, None, "result has no date"
    number = result.get("number")
    if number is None or str(number).strip() == "":
        return False, date, None, "result has no number"
    number = str(number).strip()
    if result.get("pass") is not True:
        note = result.get("note")
        reason = "pass is not true"
        if isinstance(note, str) and note.strip():
            reason += ": " + note.strip()
        return False, date, number, reason
    evidence = result.get("evidence")
    if not isinstance(evidence, list) or not evidence:
        return False, date, number, "no evidence listed"
    for entry in evidence:
        if not isinstance(entry, str) or not entry.strip():
            return False, date, number, "evidence entry is not a path"
        if entry.startswith(LOCAL_PREFIX):
            # 2026-10-27: large outputs live outside OneDrive (program section 8), cited as %LOCALAPPDATA%/...
            base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
            if not os.path.isfile(os.path.join(base, entry[len(LOCAL_PREFIX) :])):
                return False, date, number, "evidence file missing: " + entry
            continue
        if os.path.isabs(entry):
            return (
                False,
                date,
                number,
                "evidence path is absolute, paths are relative to 09_concepts: "
                + entry,
            )
        if not os.path.isfile(os.path.join(root, entry)):
            return False, date, number, "evidence file missing: " + entry
    bar = spec.get("bar") if isinstance(spec, dict) else None
    if bar:
        got = result.get("bar")
        if not isinstance(got, dict):
            return (
                False,
                date,
                number,
                "the item has a bar and the result carries no bar object",
            )
        for key, limit in bar.items():
            if key not in got:
                return False, date, number, "bar key missing in the result: " + key
            value = got[key]
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                return False, date, number, "bar value is not a number: " + key
            if key in AT_MOST_KEYS:
                if value > limit:
                    return (
                        False,
                        date,
                        number,
                        "bar missed: %s is %s, at most %s allowed"
                        % (key, value, limit),
                    )
            elif value < limit:
                return (
                    False,
                    date,
                    number,
                    "bar missed: %s is %s, at least %s needed" % (key, value, limit),
                )
    return True, date, number, ""


def process(root, write):
    """Walk the ledger's checklist lines. Returns (new_text, changed, ticked, open_items, refused, unbacked)."""
    items = load_items(root)
    ledger_path = os.path.join(root, "ledger.md")
    text = read_text(ledger_path)
    lines, ending = split_lines(text)
    seen = set()
    ticked, open_items, refused, unbacked = [], [], [], []
    for index, line in enumerate(lines):
        match = ITEM_LINE.match(line)
        if not match:
            continue
        item_id = match.group("id")
        seen.add(item_id)
        spec = items.get(item_id)
        was_ticked = match.group("mark") != " "
        base = clean_text(match.group("text"))
        if spec is None:
            refused.append((item_id, "not in items.json, line left alone"))
            if was_ticked:
                unbacked.append((item_id, "not in items.json"))
            continue
        ok, date, number, reason = judge(item_id, spec, root)
        if ok:
            ticked.append((item_id, date, number))
            new_line = "%s- [x] %s%s (%s, %s)" % (
                match.group("indent"),
                item_id,
                base,
                date,
                number,
            )
        else:
            needs = " (needs the trader)" if spec.get("needs_trader") else ""
            if reason == "no result file":
                open_items.append((item_id, needs))
            else:
                refused.append((item_id, reason + needs))
            if was_ticked:
                unbacked.append((item_id, reason))
                new_line = "%s- [ ] %s%s (not backed: %s)" % (
                    match.group("indent"),
                    item_id,
                    base,
                    reason,
                )
            else:
                new_line = line
        lines[index] = new_line
    missing = [item_id for item_id in items if item_id not in seen]
    new_text = ending.join(lines)
    changed = new_text != text
    if write and changed:
        write_text(ledger_path, new_text)
    return changed, ticked, open_items, refused, unbacked, missing


def print_summary(ticked, open_items, refused, unbacked, missing, changed, write):
    print(
        "ticked %d, open %d, refused %d" % (len(ticked), len(open_items), len(refused))
    )
    for item_id, date, number in ticked:
        print("  [x] %s (%s, %s)" % (item_id, date, number))
    for item_id, needs in open_items:
        print("  [ ] %s open%s" % (item_id, needs))
    for item_id, reason in refused:
        print("  [ ] %s refused: %s" % (item_id, reason))
    for item_id, reason in unbacked:
        print("  ticked by hand or stale: %s (%s)" % (item_id, reason))
    for item_id in missing:
        print("  warning: %s is in items.json and not in the ledger" % item_id)
    if changed:
        print("ledger " + ("written" if write else "would change, nothing written"))
    else:
        print("ledger unchanged")


def fingerprint_of(rules_path):
    """The SHA-256 of everything above the sign off line, line endings read as \\n. Returns (sha, signed_value)."""
    lines, _ending = split_lines(read_text(rules_path))
    if SIGN_LINE not in lines:
        raise SystemExit("rules.md has no line " + SIGN_LINE)
    cut = lines.index(SIGN_LINE)
    above = "\n".join(lines[:cut]) + "\n"
    sha = hashlib.sha256(above.encode("utf-8")).hexdigest()
    signed = None
    for line in lines[cut + 1 :]:
        if line.strip().startswith(SIGNED_PREFIX):
            signed = line.strip()[len(SIGNED_PREFIX) :].strip().rstrip(".").strip()
            break
    return sha, signed


def ledger_fingerprint(ledger_text):
    for line in split_lines(ledger_text)[0]:
        match = FINGERPRINT_LINE.match(line)
        if match:
            return match.group("sha")
    return None


def do_fingerprint(root):
    sha, signed = fingerprint_of(os.path.join(root, "rules.md"))
    held = ledger_fingerprint(read_text(os.path.join(root, "ledger.md")))
    print("rules.md fingerprint " + sha)
    print("sign off: " + (signed or "none"))
    if held is None:
        print("ledger holds no fingerprint, rules.md is not signed off yet")
        return 0
    if held == sha:
        print("matches the ledger")
        return 0
    print("MISMATCH: the ledger holds " + held)
    print(
        "rules.md changed above the sign off line after the sign off. A change is a dated section below the line."
    )
    return 1


def do_sign(root):
    rules_path = os.path.join(root, "rules.md")
    ledger_path = os.path.join(root, "ledger.md")
    sha, signed = fingerprint_of(rules_path)
    if signed is None:
        print("refused: no line '%s <date>' below the sign off line" % SIGNED_PREFIX)
        return 1
    if signed.lower().startswith("not yet") or not DATE.match(signed):
        print(
            "refused: rules.md is not signed off, it says '%s %s'"
            % (SIGNED_PREFIX, signed)
        )
        return 1
    signed_date = signed[:10]
    text = read_text(ledger_path)
    held = ledger_fingerprint(text)
    if held is not None and held != sha:
        print(
            "refused: the ledger already holds fingerprint %s and rules.md now gives %s"
            % (held, sha)
        )
        print(
            "a change after the sign off is a dated section below the sign off line, never an edit above"
        )
        return 1
    lines, ending = split_lines(text)
    start = None
    for index, line in enumerate(lines):
        if NOT_SIGNED_LINE.match(line) or FINGERPRINT_LINE.match(line):
            start = index
            break
    if start is None:
        print(
            "refused: the ledger's Fingerprints section has no rules.md line to replace"
        )
        return 1
    end = start + 1
    while end < len(lines) and lines[end].startswith("  ") and lines[end].strip():
        end += 1
    today = _dt.date.today().isoformat()
    new_line = (
        "- `rules.md`: fingerprint `%s`, signed off by the trader on %s, written by `check.py --sign` on %s."
        % (
            sha,
            signed_date,
            today,
        )
    )
    lines[start:end] = [new_line]
    write_text(ledger_path, ending.join(lines))
    print(
        "signed: fingerprint %s for the sign off of %s written into the ledger"
        % (sha, signed_date)
    )
    return 0


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    root = HERE
    if "--dir" in argv:
        at = argv.index("--dir")
        if at + 1 >= len(argv):
            print("--dir needs a folder")
            return 2
        root = os.path.abspath(argv[at + 1])
        del argv[at : at + 2]
    modes = [arg for arg in argv if arg.startswith("--")]
    if len(modes) > 1 or any(
        arg not in ("--verify", "--sign", "--fingerprint") for arg in argv
    ):
        print(__doc__)
        return 2
    mode = modes[0] if modes else "--tick"
    if mode == "--fingerprint":
        return do_fingerprint(root)
    if mode == "--sign":
        return do_sign(root)
    write = mode == "--tick"
    changed, ticked, open_items, refused, unbacked, missing = process(root, write)
    print_summary(ticked, open_items, refused, unbacked, missing, changed, write)
    if mode == "--verify" and unbacked:
        print("verify failed: %d ticked line(s) not backed by a result" % len(unbacked))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
