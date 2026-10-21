"""A forward trade's exit (D160; the trader, 2026-10-19: "if the trade is open, still running, never close it. It will close
itself ... a wick is enough for the entry, stop loss, or take profit ... it's important to know the timing and to know the
price"). No time exit: a trade runs until a minute's wick reaches its stop or its target. The detector stamps an exit with
the open of the 5m candle it fell in: the server puts it on its 1m minute, and the detector's next run does not take it back.
Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

lab_store = base.server.lab_store
AT = 1791099300000
M = 60000
SHORT = {
    "id": "live|SOL|autopsy|L1|1|-1",
    "coin": "SOL",
    "tf": "5m",
    "side": -1,
    "kz": "London",
    "setup": "After London: London high or low reversal, 5m entry",
    "orderAt": AT,
    "touchAt": AT - 30 * M,
    "entry": 100.0,
    "stop": 101.0,
    "target": 98.5,
    "facts": [],
}


def flat(i, lo=99.6, hi=100.4):
    return [AT + i * M, 100, hi, lo, 100, 1]


class Exits(unittest.TestCase):
    def setUp(self):
        self.dir = base.server.LAB_DIR
        os.makedirs(self.dir, exist_ok=True)
        for f in os.listdir(self.dir):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(self.dir, f))

    def test_no_time_exit_a_trade_runs_until_a_wick_reaches_its_stop_or_target(self):
        rows = [flat(i) for i in range(0, 60 * 60)]  # 60 hours inside the range
        self.assertEqual(
            lab_store.outcome_from_minutes(SHORT, rows, AT + 60 * 3600 * 1000)["exit"],
            None,
        )
        rows.append(
            [AT + 3600 * M, 100, 100.2, 98.49, 100.1, 1]
        )  # a wick reaches the target 60 hours in, the close does not
        got = lab_store.outcome_from_minutes(SHORT, rows, AT + 61 * 3600 * 1000)
        self.assertEqual(
            (got["exit"], got["at"], got["R"]), ("target", AT + 3600 * M, 1.5)
        )

    def test_the_exit_goes_on_its_minute_and_the_next_import_keeps_it(self):
        five = dict(
            SHORT,
            live={"state": "closed", "since": AT},
            result={"exit": "target", "R": 1.5, "at": AT},
        )  # stamped at 16:00
        lab_store.import_findings(self.dir, [five], source="live")
        rows = [flat(0), flat(1), [AT + 2 * M, 100, 100.1, 98.4, 98.6, 1]]
        self.assertEqual(
            lab_store.place_exits(self.dir, lambda c, a, b: rows, now=AT + 10 * M),
            [five["id"]],
        )
        (f,) = [x for x in lab_store.findings(self.dir) if x["id"] == five["id"]]
        self.assertEqual(
            (f["result"]["at"], f["result"]["at5"], f["result"]["minute"]),
            (AT + 2 * M, AT, True),
        )
        lab_store.import_findings(
            self.dir, [five], source="live"
        )  # the detector says 16:00 again
        (f,) = [x for x in lab_store.findings(self.dir) if x["id"] == five["id"]]
        self.assertEqual(f["result"]["at"], AT + 2 * M)
        self.assertEqual(
            lab_store.place_exits(self.dir, lambda c, a, b: rows, now=AT + 10 * M), []
        )  # once

    def test_a_time_exit_of_the_detector_ends_nothing(self):
        timed = dict(
            SHORT,
            live={"state": "closed", "since": AT},
            result={"exit": "time", "R": 0.4, "at": AT + 36 * 3600 * 1000},
        )
        lab_store.import_findings(self.dir, [timed], source="live")
        (f,) = lab_store.findings(self.dir)
        self.assertEqual((f["result"], f["live"]["state"]), (None, "active"))


if __name__ == "__main__":
    unittest.main()
