"""The engine's lookups Claude asks in a talk (PLAN.md Chapter 5, c5-002): a fixed set of 30 questions with known answers
is answered correctly from them. The answers come from the planted history's own key (tests/fixtures/known-history.js:
each day's Asia range, its low and high, the minute London took the Asia low), never from the code under test. Six
planted days, five questions each, every day at 23:59. Run with: npm run test:server, and after every change to the
chat."""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_day as TD

import reviews_clock as RC
import simulator_asks as A
import simulator_courses as C

# six planted days on six dates: a date seen in one simulation is never dealt in another
DAYS = [
    ("BTC", "taken", 0),
    ("BTC", "taken", 1),
    ("ETH", "taken", 0),
    ("BTC", "near", 0),
    ("BTC", "none", 1),
    ("ETH", "none", 3),
]


def close(a, b):
    return a is not None and b is not None and abs(a - b) <= 1e-6 * max(1.0, abs(b))


class TheThirtyQuestions(TD.DayBase):
    def ask(self, name, args=None):
        c = C.course(self.c["id"])
        got = A.run(c, self.r["id"], name, args or {})
        self.assertTrue(got["ok"], got)
        return got

    def test_thirty_questions_with_known_answers_are_answered_from_the_lookups(self):
        asked, wrong = 0, []
        for coin, kind, nth in DAYS:
            c, r, d = self.day(kind, coin, nth)
            self.to(1379, f"end-{coin}-{kind}-{nth}")  # 23:59
            k = self.k
            asia = next(
                s for s in self.ask("sessions")["sessions"] if s["name"] == "Asia"
            )
            levels = self.ask("levels")["levels"]
            crossed = self.ask("crossed", {"level": "Asia low"})
            rng = self.ask("range")
            questions = [
                ("the Asia low", asia["low"] * k, d["asiaLow"], close),
                ("the Asia high", asia["high"] * k, d["asiaHigh"], close),
                (
                    "was the Asia low swept",
                    levels["Asia low"]["swept"],
                    kind == "taken",
                    lambda a, b: a == b,
                ),
                (
                    "when London first traded under the Asia low",
                    crossed["crossed_at"],
                    RC.berlin(d["takenAt"], day=False) if d["takenAt"] else None,
                    lambda a, b: a == b,
                ),
            ]
            # the planted day before it on this market, from the same key: the previous day's high and low (review 5, M8)
            prev = self.prev_day(coin, d)
            if prev is not None:
                lv = self.ask("levels")["levels"]
                questions = (
                    questions[:1]
                    + questions[2:4]
                    + [
                        (
                            "the previous day's high",
                            lv["previous day high"]["price"] * k,
                            prev["high"],
                            close,
                        ),
                        (
                            "the previous day's low",
                            lv["previous day low"]["price"] * k,
                            prev["low"],
                            close,
                        ),
                    ]
                )
            elif kind == "taken":
                questions.append(
                    (
                        "the day's low and its time",
                        (rng["low"] * k, rng["low_at"]),
                        (d["low"], RC.berlin(d["lowAt"], day=False)),
                        lambda a, b: close(a[0], b[0]) and a[1] == b[1],
                    )
                )
            elif prev is None:
                questions.append(("the day's high", rng["high"] * k, d["high"], close))
            for q, got, want, same in questions:
                asked += 1
                if not same(got, want):
                    wrong.append(f"{coin} {kind} {nth}, {q}: {got} where {want}")
            # its name freed for the next planted day of the same kind and number on another market
            st, _, got = self.req(
                "POST",
                f"/api/v1/courses/{self.c['id']}/rename",
                {"name": f"Asked {asked}"},
                key=f"rn-{asked}",
            )
            self.assertEqual(st, 200, got)
        self.assertEqual(asked, 30)
        self.assertEqual(wrong, [])

    def prev_day(self, coin, d):
        """The planted day the Berlin day before this one, on this market, or None (a Monday's Sunday is not planted)."""
        return next(
            (
                x
                for x in self.known["days"]
                if x["coin"] == coin and x["berlinStart"] == d["berlinStart"] - 86400000
            ),
            None,
        )

    def test_a_lookup_never_reads_past_the_cursor(self):
        c, r, d = self.day("taken", "BTC", 0)
        self.to(420, "m1")  # 08:00: London has not gone under the Asia low yet (08:24)
        self.assertIsNone(self.ask("crossed", {"level": "Asia low"})["crossed_at"])
        self.assertFalse(self.ask("levels")["levels"]["Asia low"]["swept"])
        got = A.run(
            C.course(self.c["id"]),
            self.r["id"],
            "measure",
            {"from": "07:00", "to": "09:00"},
        )
        self.assertEqual(
            got, {"ok": False, "why": "after the cursor: the day has not reached it"}
        )

    def test_asks_are_read_from_a_reply(self):
        self.assertEqual(
            A.asks_in('Let me look.\nASK levels {}\nASK state {"tf": "1h"}'),
            [("levels", {}), ("state", {"tf": "1h"})],
        )
        self.assertEqual(A.asks_in("Your stop sat under the sweep."), [])


if __name__ == "__main__":
    unittest.main()
