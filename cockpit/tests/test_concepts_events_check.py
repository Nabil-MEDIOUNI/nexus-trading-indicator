"""The compare of the events table against the independent level calculator (research/autopsy/09_concepts, item s3.5),
on hand made levels. research/autopsy/09_concepts/02_common/events_check.py is held to: the reading span of a daily level
runs to the close of the New York window holding its period's end (winter and summer), a box is read to After PM's close,
a calculator touch after the span is no touch, a touch or a price that differs is a difference, a level only on one side is
counted on that side, the Lunch box and a level of another day are not the day's.
Run with:  python -m unittest discover -s cockpit/tests -p "test_concepts_events_check.py"
Imports test_server first like every server test, so nothing here ever touches cockpit/data."""

import test_server  # noqa: F401  the convention of this folder, it points the server at a temporary journal

import importlib.util
import os
import unittest
from datetime import date, datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(
    HERE, "..", "research", "autopsy", "09_concepts", "02_common", "events_check.py"
)
spec = importlib.util.spec_from_file_location("events_check", PATH)
EC = importlib.util.module_from_spec(spec)
spec.loader.exec_module(EC)

HOUR = 3_600_000


def utc(*a):
    return int(datetime(*a, tzinfo=timezone.utc).timestamp() * 1000)


def calc(kind, price, born, touched):
    return {
        "kind": kind,
        "owner": "x",
        "price": price,
        "born_at": born,
        "touched_at": touched,
    }


def ev(name, price, born, kind="daily", **kw):
    e = {
        "id": f"{name}|{born}",
        "name": name,
        "price": price,
        "born": born,
        "levelKind": kind,
        "expire": 0,
    }
    e.update(kw)
    return e


class SpanTest(unittest.TestCase):
    def test_4h_winter_runs_to_after_pm_close(self):
        # born 20:00 UTC (15:00 New York), the period ends 00:00 UTC = 19:00 New York inside After PM, which closes 20:00
        lv = calc("h4_high", 1.0, utc(2026, 1, 5, 20), None)
        self.assertEqual(EC.span_end(lv, date(2026, 1, 5)), utc(2026, 1, 6, 1))

    def test_4h_summer_runs_to_london_close(self):
        # born 04:00 UTC (00:00 New York), the period ends 08:00 UTC = 04:00 New York inside London, which closes 05:00
        lv = calc("h4_low", 1.0, utc(2026, 7, 6, 4), None)
        self.assertEqual(EC.span_end(lv, date(2026, 7, 6)), utc(2026, 7, 6, 9))

    def test_4h_on_a_boundary_ends_with_its_period(self):
        # born 12:00 UTC in summer, the period ends 16:00 UTC = 12:00 New York, the close of Before Lunch
        lv = calc("h4_low", 1.0, utc(2026, 7, 6, 12), None)
        self.assertEqual(EC.span_end(lv, date(2026, 7, 6)), utc(2026, 7, 6, 16))

    def test_boxes(self):
        d = date(2026, 7, 6)
        self.assertEqual(
            EC.span_end(calc("london_high", 1, 0, None), d), utc(2026, 7, 7, 0)
        )  # 20:00 New York
        self.assertEqual(
            EC.span_end(calc("nypm_low", 1, 0, None), d), utc(2026, 7, 7, 4)
        )  # next midnight New York


class CompareTest(unittest.TestCase):
    day = date(2026, 1, 5)

    def test_touch_after_the_span_is_no_touch(self):
        born = utc(2026, 1, 5, 20)
        m, oc, oe, diffs = EC.compare(
            [calc("h4_high", 2.0, born, utc(2026, 1, 6, 2))],
            [ev("P4HH", 2.0, born)],
            {},
            self.day,
        )
        self.assertEqual((m, oc, oe, diffs), (1, 0, 0, []))

    def test_touch_inside_the_span_must_agree(self):
        born, t = utc(2026, 1, 5, 20), utc(2026, 1, 5, 21)
        e = ev("P4HH", 2.0, born)
        self.assertEqual(
            EC.compare([calc("h4_high", 2.0, born, t)], [e], {e["id"]: t}, self.day)[
                :3
            ],
            (1, 0, 0),
        )
        m, oc, oe, diffs = EC.compare(
            [calc("h4_high", 2.0, born, t)], [e], {e["id"]: t + 60_000}, self.day
        )
        self.assertEqual((m, oc, oe), (0, 1, 1))
        self.assertEqual(diffs[0]["why"], "differ: touch")
        m, oc, oe, diffs = EC.compare(
            [calc("h4_high", 2.0, born, t)], [e], {}, self.day
        )
        self.assertEqual(diffs[0]["why"], "differ: touch")

    def test_price_and_one_sided(self):
        born = utc(2026, 1, 5, 0)
        m, oc, oe, diffs = EC.compare(
            [calc("utcday_high", 3.0, born, None), calc("utcday_low", 1.0, born, None)],
            [ev("PDH", 3.5, born), ev("PWL", 1.0, born)],
            {},
            self.day,
        )
        self.assertEqual((m, oc, oe), (0, 2, 2))
        self.assertEqual(
            sorted(x["why"] for x in diffs),
            ["differ: price", "only in the calculator", "only in the events"],
        )


class OwnedTest(unittest.TestCase):
    def test_owned(self):
        d = date(2026, 1, 7)  # a Wednesday
        self.assertTrue(EC.owned(ev("Asia high", 1, 0, "kz", ownerDay="2026-01-07"), d))
        self.assertFalse(
            EC.owned(ev("Lunch high", 1, 0, "kz", ownerDay="2026-01-07"), d)
        )
        self.assertFalse(
            EC.owned(ev("Asia high", 1, 0, "kz", ownerDay="2026-01-06"), d)
        )
        self.assertTrue(EC.owned(ev("PDH", 1, utc(2026, 1, 7)), d))
        self.assertTrue(EC.owned(ev("P4HL", 1, 0, ownerStart=utc(2026, 1, 7, 20)), d))
        self.assertFalse(EC.owned(ev("P4HL", 1, 0, ownerStart=utc(2026, 1, 8, 0)), d))
        self.assertTrue(EC.owned(ev("PWH", 1, 0, ownerStart=utc(2025, 12, 29)), d))
        self.assertEqual(EC.ev_name("nyam_high"), "NYAM high")
        self.assertEqual(EC.ev_name("week_low"), "PWL")


if __name__ == "__main__":
    unittest.main()
