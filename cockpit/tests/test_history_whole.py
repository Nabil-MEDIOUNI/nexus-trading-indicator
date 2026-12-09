"""No stop leaves a hole in the history (PLATFORM-READY.md, blocks D and G). A stop between a market's minutes and the
higher candles above them left minutes stored and covered with no 5m to 1M candles, and no later run saw it. Each of the
four stops of the first load is played here: after a market's minutes, inside its higher timeframes, after a quarter, and
inside a slice of the fill. After the next start, the higher candles equal a full rebuild from the same minutes."""

import importlib.util
import io
import os
import random
import shutil
import tempfile
import unittest
from contextlib import redirect_stdout

import test_server  # noqa: F401  (first: the temporary data folder)
import history_keeper
import kraken_history as K

MIN = 60000
T0 = 1_780_272_000_000  # 2026-06-01 00:00 UTC
TOOL = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "tools", "kraken_history.py"
)


def minutes(start, n, seed=7):
    """n minutes from start, about one in five without a trade (no candle)."""
    rnd, p, out = random.Random(seed), 100.0, []
    for i in range(n):
        if rnd.random() < 0.2:
            continue
        o = p
        p = max(1.0, p + rnd.uniform(-1, 1))
        out.append(
            (
                start + i * MIN,
                o,
                max(o, p) + 0.5,
                min(o, p) - 0.5,
                p,
                rnd.uniform(1, 9),
                rnd.randint(1, 5),
            )
        )
    return out


def agg(h, coin):
    return h.db.execute(
        "SELECT tf, t, o, h, l, c, v, n FROM agg WHERE pair=? ORDER BY tf, t", (coin,)
    ).fetchall()


class NoHole(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-whole-")
        self.path = os.path.join(self.dir, "h.sqlite")
        self.h = K.History(self.path)

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, True)

    def reopen(self):
        """The stop: the process ends, the next one opens the file."""
        self.h.close()
        self.h = K.History(self.path)

    def assert_whole(self, coin):
        """The higher candles equal a full rebuild from the same minutes, and nothing is pending."""
        self.assertEqual(self.h.pending(), {})
        got = agg(self.h, coin)
        self.h.rebuild_agg(coin)
        self.assertEqual(got, agg(self.h, coin))
        self.assertTrue(got, "there are higher candles")

    def test_a_stop_after_a_markets_minutes(self):
        rows = minutes(T0, 3 * 24 * 60)
        self.h.insert_m1("ALGO", rows)
        self.h.add_span("ALGO", "archive", T0, T0 + 3 * 24 * 60 * MIN)
        self.reopen()  # stopped before rebuild_agg
        self.assertEqual(set(self.h.pending()["ALGO"]), set(K.AGG_TFS))
        self.assertEqual(min(self.h.pending()["ALGO"].values()), rows[0][0])
        self.assertEqual(self.h.finish_pending(), ["ALGO"])
        self.assert_whole("ALGO")

    def test_a_market_another_writer_has_in_hand_is_left_to_it(self):
        # 2026-12-09, the walk of a fresh clone: the keeper's start built BTC's higher candles while the first load imported
        # BTC. Had it cleared the job's pending mark and the job been killed, the minutes after would have had none
        self.h.insert_m1("ALGO", minutes(T0, 24 * 60))
        self.h.insert_m1("BTC", minutes(T0, 24 * 60))
        self.reopen()
        self.assertEqual(self.h.finish_pending(skip=lambda c: c == "BTC"), ["ALGO"])
        self.assertEqual(
            list(self.h.pending()), ["BTC"], "BTC's mark is the other writer's"
        )
        self.assertEqual(agg(self.h, "BTC"), [])

    def test_a_stop_inside_its_higher_timeframes(self):
        self.h.insert_m1("ALGO", minutes(T0, 2 * 24 * 60))
        self.h.rebuild_agg("ALGO", tfs=("5m", "15m", "1h"))
        self.reopen()
        self.assertEqual(set(self.h.pending()["ALGO"]), {"4h", "1d", "1w", "1M"})
        self.h.finish_pending()
        self.assert_whole("ALGO")

    def test_a_stop_after_a_quarter(self):
        self.h.insert_m1("ALGO", minutes(T0, 24 * 60, seed=1))
        self.h.rebuild_agg("ALGO")
        self.assertEqual(self.h.pending(), {}, "a full rebuild leaves nothing pending")
        q0 = T0 + 30 * 24 * 60 * MIN
        self.h.insert_m1("ALGO", minutes(q0, 24 * 60, seed=2))
        self.reopen()
        self.assertEqual(
            min(self.h.pending()["ALGO"].values()), q0, "pending from the quarter only"
        )
        self.h.finish_pending()
        self.assert_whole("ALGO")

    def test_a_stop_inside_a_slice_of_the_fill(self):
        trades = [
            (100.0 + i % 7, 1.5, (T0 + i * 20000) / 1000, i + 1) for i in range(3000)
        ]

        def fetch(pair, since_ns, timeout=30):
            got = [t for t in trades if int(t[2] * 1e9) > since_ns][:1000]
            last = int(got[-1][2] * 1e9) if got else since_ns
            return got, str(last)

        self.h.add_span("ALGO", "archive", T0 - MIN, T0)
        self.h.fill_trades(
            "ALGO",
            now_ms=T0 + 3000 * 20000 + 5 * MIN,
            fetch=fetch,
            max_calls=2,
            pause=0,
        )
        self.reopen()  # the slice stopped before its rebuild
        self.assertIn("ALGO", self.h.pending())
        self.h.finish_pending()
        self.assert_whole("ALGO")

    def test_a_market_that_went_through_whole_has_nothing_pending(self):
        self.h.insert_m1("ALGO", minutes(T0, 600))
        self.h.rebuild_agg("ALGO", frm=T0)
        self.assertEqual(self.h.pending(), {})

    def test_a_later_rebuild_does_not_clear_older_pending_minutes(self):
        self.h.insert_m1("ALGO", minutes(T0, 600))
        self.h.rebuild_agg("ALGO", frm=T0 + 2 * 24 * 60 * MIN)  # starts after them
        # 5m to 1d start after them: still pending. Their week and month start on 1 June, so those were built over them
        self.assertEqual(set(self.h.pending()["ALGO"]), {"5m", "15m", "1h", "4h", "1d"})

    def test_the_keeper_builds_them_when_it_starts(self):
        self.h.insert_m1("ALGO", minutes(T0, 600))
        self.reopen()
        said = []
        k = history_keeper.Keeper(self.h, coins=["ALGO"], log=said.append)
        k._halt.set()  # one start, no rounds
        k.run()
        self.assertTrue(
            any("higher candles a stop left out are built" in s for s in said), said
        )
        self.assert_whole("ALGO")

    def test_status_names_a_market_with_higher_candles_to_build(self):
        spec = importlib.util.spec_from_file_location("kh_tool", TOOL)
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        self.h.insert_m1("ALGO", minutes(T0, 100))
        out = io.StringIO()
        with redirect_stdout(out):
            tool.cmd_status(self.h, ["ALGO"])
        self.assertIn("higher candles still to build", out.getvalue())


if __name__ == "__main__":
    unittest.main()
