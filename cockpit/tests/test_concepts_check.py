"""Tests for check.py, the one script that ticks the ledger of the killzone research (research/autopsy/09_concepts/check.py,
item s0.13). Every test works on a temporary copy of a small ledger, items, results and rules, never on the real files.
Run with:  python -m unittest discover -s cockpit/tests -p "test_concepts_check.py"   (or npm run test:server)
Imports test_server first like every server test, so nothing here ever touches cockpit/data."""

import test_server  # noqa: F401  the convention of this folder, it points the server at a temporary journal

import contextlib
import hashlib
import importlib.util
import io
import json
import os
import shutil
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
CHECK_PATH = os.path.join(HERE, "..", "research", "autopsy", "09_concepts", "check.py")


def _load_check():
    spec = importlib.util.spec_from_file_location("concepts_check", CHECK_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


check = _load_check()

ITEMS = {
    "items": {
        "s0.1": {"stage": 0, "text": "Plain item"},
        "s0.2": {"stage": 0, "text": "Needs the trader", "needs_trader": True},
        "s1.1": {"stage": 1, "text": "Every suite green", "bar": {"failed": 0}},
        "s3.2": {"stage": 3, "text": "Kappa", "bar": {"kappa_min": 0.8}},
    }
}

LEDGER = """# The ledger

## Fingerprints

- `rules.md`: not signed off yet. The fingerprint is the SHA-256 of everything above its sign off line, written here by
  `check.py --sign` on the trader's word.
- Data: the Kraken 1m history.

## Stage 0

- [ ] s0.1 Plain item.
- [ ] s0.2 Needs the trader (approval needs the trader).

## Stage 1

- [ ] s1.1 Every suite green.
- [ ] s3.2 Kappa 0.8 or more.

## Sessions

- 2026-10-26 18:34 Berlin (13:34 New York): session 1 started.
"""

RULES = """# The rules

Rule one: the window is 60 minutes.

---- sign off ----

Signed off by the trader: not yet.
"""


def run(*argv):
    """Run check.main with the arguments and return (exit code, printed text)."""
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = check.main(list(argv))
    return code, out.getvalue()


class CheckCase(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="nexus-concepts-check-")
        self.addCleanup(shutil.rmtree, self.root, True)
        os.makedirs(os.path.join(self.root, "results"))
        self.write("items.json", json.dumps(ITEMS))
        self.write("ledger.md", LEDGER)
        self.write("rules.md", RULES)
        self.write("evidence.md", "the evidence")

    def write(self, name, text):
        path = os.path.join(self.root, name)
        with open(path, "w", encoding="utf-8", newline="") as handle:
            handle.write(text)
        return path

    def read(self, name):
        with open(os.path.join(self.root, name), encoding="utf-8") as handle:
            return handle.read()

    def result(self, item, **extra):
        body = {
            "item": item,
            "date": "2026-10-26",
            "number": "7 of 7",
            "pass": True,
            "evidence": ["evidence.md"],
            "note": "a note",
        }
        body.update(extra)
        self.write(os.path.join("results", item + ".json"), json.dumps(body))

    def line(self, item):
        for line in self.read("ledger.md").splitlines():
            if line.startswith("- [") and (" %s " % item) in line:
                return line
        return None


class Ticking(CheckCase):
    def test_pass_false_is_not_ticked(self):
        self.result("s0.1", **{"pass": False, "note": "the bar was missed"})
        code, out = run("--dir", self.root)
        self.assertEqual(code, 0)
        self.assertEqual(self.line("s0.1"), "- [ ] s0.1 Plain item.")
        self.assertIn("s0.1 refused: pass is not true: the bar was missed", out)

    def test_missing_evidence_is_not_ticked(self):
        self.result("s0.1", evidence=["evidence.md", "missing.md"])
        code, out = run("--dir", self.root)
        self.assertEqual(code, 0)
        self.assertEqual(self.line("s0.1"), "- [ ] s0.1 Plain item.")
        self.assertIn("evidence file missing: missing.md", out)

    def test_evidence_in_the_local_data_folder_is_found(self):
        # 2026-10-27: large outputs live in %LOCALAPPDATA%/nexus-trading-indicator, a result may cite them
        local = tempfile.mkdtemp(prefix="nexus-concepts-local-")
        self.addCleanup(shutil.rmtree, local, True)
        os.makedirs(os.path.join(local, "nexus-trading-indicator", "research"))
        with open(
            os.path.join(local, "nexus-trading-indicator", "research", "big.json"), "w"
        ) as handle:
            handle.write("{}")
        self.result(
            "s0.1",
            evidence=[
                "evidence.md",
                "%LOCALAPPDATA%/nexus-trading-indicator/research/big.json",
            ],
        )
        old = os.environ.get("LOCALAPPDATA")
        os.environ["LOCALAPPDATA"] = local
        try:
            code, out = run("--dir", self.root)
        finally:
            if old is None:
                os.environ.pop("LOCALAPPDATA", None)
            else:
                os.environ["LOCALAPPDATA"] = old
        self.assertEqual(code, 0)
        self.assertTrue(self.line("s0.1").startswith("- [x] s0.1"), out)

    def test_missing_local_data_evidence_is_not_ticked(self):
        self.result(
            "s0.1",
            evidence=["%LOCALAPPDATA%/nexus-trading-indicator/research/not-there.json"],
        )
        code, out = run("--dir", self.root)
        self.assertEqual(self.line("s0.1"), "- [ ] s0.1 Plain item.")
        self.assertIn(
            "evidence file missing: %LOCALAPPDATA%/nexus-trading-indicator/research/not-there.json",
            out,
        )

    def test_empty_evidence_is_not_ticked(self):
        self.result("s0.1", evidence=[])
        run("--dir", self.root)
        self.assertEqual(self.line("s0.1"), "- [ ] s0.1 Plain item.")

    def test_bar_missed_is_not_ticked(self):
        self.result("s1.1", number="2 failed", bar={"failed": 2})
        self.result("s3.2", number="kappa 0.71", bar={"kappa_min": 0.71})
        code, out = run("--dir", self.root)
        self.assertEqual(code, 0)
        self.assertEqual(self.line("s1.1"), "- [ ] s1.1 Every suite green.")
        self.assertEqual(self.line("s3.2"), "- [ ] s3.2 Kappa 0.8 or more.")
        self.assertIn("failed is 2, at most 0 allowed", out)
        self.assertIn("kappa_min is 0.71, at least 0.8 needed", out)

    def test_bar_without_bar_object_is_not_ticked(self):
        self.result("s1.1", number="0 failed")
        _code, out = run("--dir", self.root)
        self.assertEqual(self.line("s1.1"), "- [ ] s1.1 Every suite green.")
        self.assertIn("carries no bar object", out)

    def test_bar_met_is_ticked_with_its_number(self):
        self.result("s1.1", number="0 failed of 412", bar={"failed": 0})
        self.result("s3.2", number="kappa 0.86 lowest step", bar={"kappa_min": 0.86})
        code, out = run("--dir", self.root)
        self.assertEqual(code, 0)
        self.assertEqual(
            self.line("s1.1"),
            "- [x] s1.1 Every suite green. (2026-10-26, 0 failed of 412)",
        )
        self.assertEqual(
            self.line("s3.2"),
            "- [x] s3.2 Kappa 0.8 or more. (2026-10-26, kappa 0.86 lowest step)",
        )
        self.assertIn("ticked 2, open 2, refused 0", out)

    def test_plain_item_ticked_and_other_lines_untouched(self):
        self.result("s0.1", number="8 families")
        run("--dir", self.root)
        after = self.read("ledger.md")
        expected = LEDGER.replace(
            "- [ ] s0.1 Plain item.", "- [x] s0.1 Plain item. (2026-10-26, 8 families)"
        )
        self.assertEqual(after, expected)

    def test_tick_is_stable_on_a_second_run(self):
        self.result("s0.1", number="8 families")
        run("--dir", self.root)
        once = self.read("ledger.md")
        _code, out = run("--dir", self.root)
        self.assertEqual(self.read("ledger.md"), once)
        self.assertIn("ledger unchanged", out)

    def test_stale_tick_goes_back_with_a_note(self):
        self.result("s0.1", number="8 families")
        run("--dir", self.root)
        os.remove(os.path.join(self.root, "results", "s0.1.json"))
        _code, out = run("--dir", self.root)
        self.assertEqual(
            self.line("s0.1"), "- [ ] s0.1 Plain item. (not backed: no result file)"
        )
        self.assertIn("ticked by hand or stale: s0.1", out)
        self.result("s0.1", number="8 families")
        run("--dir", self.root)
        self.assertEqual(
            self.line("s0.1"), "- [x] s0.1 Plain item. (2026-10-26, 8 families)"
        )

    def test_result_naming_another_item_is_not_ticked(self):
        body = {
            "item": "s0.2",
            "date": "2026-10-26",
            "number": "1",
            "pass": True,
            "evidence": ["evidence.md"],
        }
        self.write(os.path.join("results", "s0.1.json"), json.dumps(body))
        _code, out = run("--dir", self.root)
        self.assertIn("result names another item: s0.2", out)
        self.assertEqual(self.line("s0.1"), "- [ ] s0.1 Plain item.")

    def test_needs_trader_shown_open(self):
        _code, out = run("--dir", self.root)
        self.assertIn("s0.2 open (needs the trader)", out)


class Verify(CheckCase):
    def test_verify_fails_on_a_hand_ticked_line(self):
        self.write(
            "ledger.md",
            LEDGER.replace("- [ ] s0.1 Plain item.", "- [x] s0.1 Plain item."),
        )
        code, out = run("--dir", self.root, "--verify")
        self.assertEqual(code, 1)
        self.assertIn("verify failed: 1 ticked line(s) not backed", out)
        self.assertEqual(
            self.line("s0.1"), "- [x] s0.1 Plain item.", "verify changes nothing"
        )

    def test_verify_passes_and_writes_nothing_when_a_tick_is_due(self):
        self.result("s0.1")
        code, out = run("--dir", self.root, "--verify")
        self.assertEqual(code, 0)
        self.assertIn("would change, nothing written", out)
        self.assertEqual(self.read("ledger.md"), LEDGER)


class Sign(CheckCase):
    def fingerprint(self):
        text = self.read("rules.md")
        above = text.split("---- sign off ----")[0]
        return hashlib.sha256(above.encode("utf-8")).hexdigest()

    def test_sign_refuses_not_yet(self):
        code, out = run("--dir", self.root, "--sign")
        self.assertEqual(code, 1)
        self.assertIn("refused", out)
        self.assertEqual(self.read("ledger.md"), LEDGER)

    def test_sign_refuses_words_that_are_not_a_date(self):
        self.write("rules.md", RULES.replace("not yet.", "soon."))
        code, _out = run("--dir", self.root, "--sign")
        self.assertEqual(code, 1)

    def test_sign_accepts_a_date_and_writes_the_fingerprint(self):
        self.write("rules.md", RULES.replace("not yet.", "2026-10-27."))
        code, out = run("--dir", self.root, "--sign")
        self.assertEqual(code, 0)
        sha = self.fingerprint()
        self.assertIn(sha, out)
        ledger = self.read("ledger.md")
        self.assertIn(
            "- `rules.md`: fingerprint `%s`, signed off by the trader on 2026-10-27"
            % sha,
            ledger,
        )
        self.assertNotIn("not signed off yet", ledger)
        self.assertNotIn(
            "`check.py --sign` on the trader's word",
            ledger,
            "the continuation line is replaced too",
        )
        self.assertIn("- Data: the Kraken 1m history.", ledger)
        self.assertIn("- [ ] s0.1 Plain item.", ledger)
        code, out = run("--dir", self.root, "--fingerprint")
        self.assertEqual(code, 0)
        self.assertIn("matches the ledger", out)

    def test_sign_refuses_a_second_fingerprint_that_differs(self):
        self.write("rules.md", RULES.replace("not yet.", "2026-10-27."))
        self.assertEqual(run("--dir", self.root, "--sign")[0], 0)
        self.write(
            "rules.md",
            RULES.replace("60 minutes", "90 minutes").replace(
                "not yet.", "2026-10-28."
            ),
        )
        code, out = run("--dir", self.root, "--sign")
        self.assertEqual(code, 1)
        self.assertIn("already holds fingerprint", out)


class Fingerprint(CheckCase):
    def test_fingerprint_before_sign_off_passes(self):
        code, out = run("--dir", self.root, "--fingerprint")
        self.assertEqual(code, 0)
        self.assertIn("not signed off yet", out)

    def test_fingerprint_fails_after_rules_change_above_the_line(self):
        self.write("rules.md", RULES.replace("not yet.", "2026-10-27."))
        self.assertEqual(run("--dir", self.root, "--sign")[0], 0)
        self.write(
            "rules.md",
            RULES.replace("60 minutes", "90 minutes").replace(
                "not yet.", "2026-10-27."
            ),
        )
        code, out = run("--dir", self.root, "--fingerprint")
        self.assertEqual(code, 1)
        self.assertIn("MISMATCH", out)

    def test_fingerprint_holds_when_only_the_part_below_the_line_changes(self):
        self.write("rules.md", RULES.replace("not yet.", "2026-10-27."))
        self.assertEqual(run("--dir", self.root, "--sign")[0], 0)
        signed = (
            RULES.replace("not yet.", "2026-10-27.")
            + "\n## 2026-10-28 change\n\nRule two added with the trader's word.\n"
        )
        self.write("rules.md", signed)
        code, _out = run("--dir", self.root, "--fingerprint")
        self.assertEqual(code, 0)

    def test_fingerprint_same_with_crlf_endings(self):
        plain = check.fingerprint_of(os.path.join(self.root, "rules.md"))[0]
        self.write("rules.md", RULES.replace("\n", "\r\n"))
        crlf = check.fingerprint_of(os.path.join(self.root, "rules.md"))[0]
        self.assertEqual(plain, crlf)


if __name__ == "__main__":
    unittest.main()
