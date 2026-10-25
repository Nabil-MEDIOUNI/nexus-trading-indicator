import sqlite3
import unittest
from datetime import datetime, timezone

import second_calc as sc

UTC = timezone.utc
MIN = 60_000


def t(s):
    return int(datetime.fromisoformat(s).replace(tzinfo=UTC).timestamp() * 1000)


class Base(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute(
            "CREATE TABLE m1(pair TEXT, t INTEGER, o, h, l, c, v, n, PRIMARY KEY(pair, t))"
        )

    def flat(self, start, end, price=100.0):
        rows = [
            ("X", m, price, price, price, price, 1, 1)
            for m in range(t(start), t(end), MIN)
        ]
        self.db.executemany("INSERT INTO m1 VALUES (?,?,?,?,?,?,?,?)", rows)

    def put(self, when, h=None, low=None):
        if h is not None:
            self.db.execute("UPDATE m1 SET h=? WHERE pair='X' AND t=?", (h, t(when)))
        if low is not None:
            self.db.execute("UPDATE m1 SET l=? WHERE pair='X' AND t=?", (low, t(when)))

    def get(self, day, kind):
        return next(x for x in sc.levels(self.db, "X", day, 2) if x["kind"] == kind)


class Touch(Base):
    def test_exact_touch_counts_and_before_birth_does_not(self):
        self.flat("2024-06-03T00:00", "2024-06-07T00:00")
        # NY PM on 2024-06-04 (EDT): 17:30 to 20:00 UTC
        self.put("2024-06-04T18:00", h=110)
        self.put(
            "2024-06-04T19:00", h=110
        )  # same price later in the window, before birth
        self.put("2024-06-04T20:00", h=109.99)  # after birth, just short
        self.put("2024-06-04T21:07", h=110)  # exactly the level
        x = self.get("2024-06-04", "nypm_high")
        self.assertEqual(x["price"], 110)
        self.assertEqual(x["made_at"], t("2024-06-04T18:00"))
        self.assertEqual(x["born_at"], t("2024-06-04T20:00"))
        self.assertEqual(x["touched_at"], t("2024-06-04T21:07"))

    def test_low_untouched_is_null(self):
        self.flat("2024-06-03T00:00", "2024-06-07T00:00")
        self.put("2024-06-04T18:00", low=90)
        x = self.get("2024-06-04", "nypm_low")
        self.assertEqual(x["price"], 90)
        self.assertIsNone(x["touched_at"])


class Clock(Base):
    def test_march_dst_day(self):
        self.flat("2024-03-09T00:00", "2024-03-12T00:00")
        self.put("2024-03-10T06:59", h=150)  # 01:59 EST, before London
        self.put(
            "2024-03-10T07:00", h=120
        )  # 03:00 EDT, first London minute that exists
        self.put("2024-03-10T09:00", h=130)  # 05:00 EDT, after London
        x = self.get("2024-03-10", "london_high")
        self.assertEqual(x["price"], 120)
        self.assertEqual(x["made_at"], t("2024-03-10T07:00"))
        self.assertEqual(x["born_at"], t("2024-03-10T09:00"))
        self.assertEqual(x["touched_at"], t("2024-03-10T09:00"))
        self.assertEqual(
            self.get("2024-03-10", "nyam_high")["born_at"], t("2024-03-10T15:00")
        )
        self.assertEqual(
            self.get("2024-03-10", "nypm_high")["born_at"], t("2024-03-10T20:00")
        )
        # Asia of 2024-03-10: 2024-03-09 20:00 EST = 01:00 UTC to 05:00 UTC
        self.assertEqual(
            self.get("2024-03-10", "asia_high")["born_at"], t("2024-03-10T05:00")
        )

    def test_november_dst_day(self):
        self.flat("2024-11-02T00:00", "2024-11-05T00:00")
        self.put("2024-11-03T06:59", low=80)  # 01:59 EST, before London
        self.put("2024-11-03T07:00", low=90)  # 02:00 EST
        x = self.get("2024-11-03", "london_low")
        self.assertEqual(x["price"], 90)
        self.assertEqual(x["born_at"], t("2024-11-03T10:00"))
        self.assertIsNone(x["touched_at"])
        self.assertEqual(
            self.get("2024-11-03", "nypm_low")["born_at"], t("2024-11-03T21:00")
        )
        # Asia of 2024-11-03: 2024-11-02 20:00 EDT = 00:00 UTC to 04:00 UTC (midnight EDT)
        self.assertEqual(
            self.get("2024-11-03", "asia_low")["born_at"], t("2024-11-03T04:00")
        )

    def test_asia_belongs_to_next_day(self):
        self.flat("2024-06-03T00:00", "2024-06-07T00:00")
        self.put("2024-06-05T00:30", h=140)  # 2024-06-04 20:30 EDT
        self.assertEqual(self.get("2024-06-05", "asia_high")["price"], 140)
        self.assertEqual(self.get("2024-06-04", "asia_high")["price"], 100)
        self.assertEqual(self.get("2024-06-05", "asia_high")["owner"], "2024-06-05")

    def test_previous_day_range(self):
        self.flat("2024-06-03T00:00", "2024-06-07T00:00")
        self.put("2024-06-04T00:00", h=160)  # 2024-06-03 20:00 EDT: start of 06-04 Asia
        self.put("2024-06-04T20:00", h=170)  # 16:00 EDT: past NY PM end
        x = self.get("2024-06-05", "pday_high")
        self.assertEqual(x["price"], 160)
        self.assertEqual(x["born_at"], t("2024-06-04T20:00"))
        self.assertEqual(x["touched_at"], t("2024-06-04T20:00"))


if __name__ == "__main__":
    unittest.main()
