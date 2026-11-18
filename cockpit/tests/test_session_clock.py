"""The sessions are anchored on the New York clock, as the Nexus indicator anchors them, and every clock time the server
says is Berlin time. So a session's Berlin hours move by one hour in the weeks when the US and Europe change their clocks
on different dates. The four regimes of a year, and both offsets held to the time zone database over twenty years: never a
fixed offset."""

import datetime as dt
import unittest
from zoneinfo import ZoneInfo

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import reviews_clock
import server
import trader_book as TB

MIN, HOUR = 60000, 3600000
NY, BERLIN = ZoneInfo("America/New_York"), ZoneInfo("Europe/Berlin")
USUAL = {
    "Asia": ("02:00", "06:00"),
    "London": ("08:00", "11:00"),
    "New York AM": ("15:30", "17:00"),
    "New York PM": ("19:30", "22:00"),
}
EARLY = {
    "Asia": ("01:00", "05:00"),
    "London": ("07:00", "10:00"),
    "New York AM": ("14:30", "16:00"),
    "New York PM": ("18:30", "21:00"),
}
# the four regimes of 2026: the day, what it is, New York's hours behind UTC, Berlin's hours ahead, the Berlin hours
REGIMES = (
    ((2026, 1, 14), "both on winter time", 5, 1, USUAL),
    ((2026, 3, 18), "the US on summer time, Europe on winter time", 4, 1, EARLY),
    ((2026, 7, 15), "both on summer time", 4, 2, USUAL),
    ((2026, 10, 28), "Europe on winter time, the US on summer time", 4, 1, EARLY),
)


def utc(y, mo, d, h=0, mi=0):
    return int(dt.datetime(y, mo, d, h, mi, tzinfo=dt.timezone.utc).timestamp() * 1000)


class FourRegimes(unittest.TestCase):
    def test_the_offsets_of_each_regime(self):
        for day, what, ny, berlin, _ in REGIMES:
            with self.subTest(what):
                noon = utc(*day, 12)
                self.assertEqual(reviews_clock.ny_offset_hours(noon), ny)
                self.assertEqual(reviews_clock.berlin_offset_hours(noon), berlin)

    def test_the_session_boxes_say_the_berlin_hours_of_that_day(self):
        for day, what, _, berlin, want in REGIMES:
            with self.subTest(what):
                # 1m candles from the evening before to the end of the day
                t0 = utc(*day) - 6 * HOUR
                rows = [[t0 + k * MIN, 1, 1.01, 0.99, 1, 1] for k in range(30 * 60)]
                boxes = reviews_clock.sessions(rows, rows[-1][0] + MIN, keep=20)
                today = reviews_clock.berlin(utc(*day, 12))[:-6]
                said = {
                    b["name"]: (b["from"], b["to"])
                    for b in boxes
                    if b["day"] == today and b["name"] in want
                }
                self.assertEqual(said, want)

    def test_the_statistics_session_of_a_moment_follows_the_new_york_clock(self):
        for day, what, ny, _, _ in REGIMES:
            with self.subTest(what):
                london = utc(*day, 2) + ny * HOUR  # 02:00 New York
                self.assertIsNone(server.statistics_api.sess_of(london - MIN))
                self.assertEqual(server.statistics_api.sess_of(london), "London")
                self.assertEqual(
                    server.statistics_api.sess_of(london + 3 * HOUR - MIN), "London"
                )
                self.assertEqual(
                    server.statistics_api.sess_of(utc(*day, 9, 30) + ny * HOUR), "NYAM"
                )
                self.assertEqual(
                    server.statistics_api.sess_of(utc(*day, 13, 30) + ny * HOUR), "NYPM"
                )

    def test_the_account_day_starts_at_midnight_berlin_in_each_regime(self):
        for day, what, _, berlin, _ in REGIMES:
            with self.subTest(what):
                mid = utc(*day) - berlin * HOUR  # 00:00 Berlin
                self.assertEqual(TB.day_start(mid + 5 * HOUR), mid)
                self.assertEqual(TB._day(mid - 1) + 1, TB._day(mid))


class TheTimeZoneDatabase(unittest.TestCase):
    def test_both_offsets_are_the_databases_for_twenty_years(self):
        # every hour of the months a clock changes in (March, October, November), every sixth hour of the others
        t, end = utc(2013, 1, 1), utc(2033, 1, 1)
        changes = {"ny": 0, "berlin": 0}
        last = {}
        while t < end:
            at = dt.datetime.fromtimestamp(t / 1000, dt.timezone.utc)
            want_ny = -int(at.astimezone(NY).utcoffset().total_seconds() // 3600)
            want_be = int(at.astimezone(BERLIN).utcoffset().total_seconds() // 3600)
            got_ny, got_be = (
                reviews_clock.ny_offset_hours(t),
                reviews_clock.berlin_offset_hours(t),
            )
            self.assertEqual(got_ny, want_ny, at.isoformat())
            self.assertEqual(got_be, want_be, at.isoformat())
            for k, v in (("ny", got_ny), ("berlin", got_be)):
                if k in last and last[k] != v:
                    changes[k] += 1
                last[k] = v
            t += HOUR if at.month in (3, 10, 11) else 6 * HOUR
        self.assertEqual(changes, {"ny": 40, "berlin": 40})  # two changes a year

    def test_the_clock_the_trader_reads_is_berlins_on_both_sides_of_a_change(self):
        # Europe's change of 29 March 2026: 01:59 winter time, then 03:00 summer time
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 3, 29, 0, 59), day=False), "01:59"
        )
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 3, 29, 1, 0), day=False), "03:00"
        )
        # and of 25 October 2026: 02:59 summer time, then 02:00 winter time
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 10, 25, 0, 59), day=False), "02:59"
        )
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 10, 25, 1, 0), day=False), "02:00"
        )

    def test_the_times_claude_is_given_as_berlin_are_berlin(self):
        # the order's minute and the facts' minutes of the trader's turn were UTC clock times, one of them said to be Berlin
        import reviews_claude

        at = utc(2026, 7, 15, 7, 35)  # 09:35 Berlin, summer time
        trade = {"coin": "BTC", "side": 1, "tf": "5m", "entry": 1, "stop": 0.9}
        trade.update(target=1.2, entryTime=at)
        backtest_trade = {
            "setup": "A",
            "facts": [{"t": at - 10 * MIN, "text": "a fact"}],
        }
        p = reviews_claude.trader_turn_prompt(trade, backtest_trade, [], [])
        self.assertIn("the order at 09:35 Berlin", p)
        self.assertIn("  09:25  a fact", p)
        self.assertNotIn("07:35", p)
        self.assertNotIn("07:25", p)


if __name__ == "__main__":
    unittest.main()
