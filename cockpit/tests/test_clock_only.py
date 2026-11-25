"""The one clock (server/clock.py, PLAN.md Chapter 15 part 2). The server reads the time of day only through it, and its
mock clock starts, runs fast, stops and jumps, and is the same time in a tool the server starts. Run with:
npm run test:server"""

import json
import os
import re
import subprocess
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import clock

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.join(HERE, "..", "server")

# the code that talks to Kraken and keeps the history stays as it is (PLAN.md, Never): it keeps the system's clock, and the
# test world stands in front of it instead (Chapter 15, part 3)
KRAKEN = {"kraken_history.py", "history_keeper.py", "market_candles.py"}
READS = re.compile(
    r"time\.time\(\)|datetime\.(datetime\.)?now\(|\bdate\.today\(\)|utcnow\(|(?<!clock)\.now\(\s*(berlin|tz|dt\.timezone)"
)


class OnlyTheClock(unittest.TestCase):
    def test_no_server_file_reads_the_time_of_day_but_the_clock(self):
        found = []
        for f in sorted(os.listdir(SERVER)):
            if not f.endswith(".py") or f == "clock.py" or f in KRAKEN:
                continue
            with open(os.path.join(SERVER, f), encoding="utf-8") as fh:
                for i, line in enumerate(fh, 1):
                    code = line.split("#", 1)[0]
                    if READS.search(code):
                        found.append(f"{f}:{i}: {line.strip()}")
        self.assertEqual(found, [], "read the time through clock.py")

    def test_the_check_finds_a_read(self):
        self.assertTrue(READS.search("now = int(time.time() * 1000)"))
        self.assertTrue(READS.search("d = dt.datetime.now(berlin)"))
        self.assertFalse(READS.search("took = time.perf_counter()"))
        self.assertFalse(READS.search("d = clock.now(berlin).date()"))


class TheMockClock(unittest.TestCase):
    def tearDown(self):
        clock.reset()

    def test_without_a_mock_it_is_the_system_clock(self):
        clock.reset()
        self.assertFalse(clock.mocked())
        self.assertLess(abs(clock.now_ms() - int(time.time() * 1000)), 50)
        self.assertNotIn("NEXUS_CLOCK", os.environ)

    def test_it_starts_at_a_moment_and_runs_at_its_speed(self):
        start = 1_772_323_200_000  # 2026-03-01 00:00 UTC
        clock.set(at=start, speed=3600)  # an hour a second
        time.sleep(0.2)
        got = clock.now_ms() - start
        self.assertGreater(got, 0.15 * 3600 * 1000)
        self.assertLess(got, 2.0 * 3600 * 1000)

    def test_it_stops_and_jumps(self):
        start = 1_772_323_200_000
        clock.set(at=start, speed=0)
        time.sleep(0.05)
        self.assertEqual(clock.now_ms(), start, "a stopped clock does not move")
        clock.set(at=start + 86_400_000)
        self.assertEqual(
            clock.now_ms(), start + 86_400_000, "a jump of a day, still stopped"
        )
        clock.set(at=start - 3_600_000)
        self.assertEqual(clock.now_ms(), start - 3_600_000, "and back an hour")

    def test_now_in_a_zone_is_the_same_moment(self):
        import zoneinfo

        clock.set(
            at=1_774_746_000_000, speed=0
        )  # 2026-03-29 01:00 UTC, the Berlin clock change
        b = clock.now(zoneinfo.ZoneInfo("Europe/Berlin"))
        self.assertEqual(int(b.timestamp() * 1000), 1_774_746_000_000)
        self.assertEqual(b.hour, 3, "03:00 summer time")

    def test_a_tool_started_later_reads_the_same_time(self):
        start = 1_772_323_200_000
        clock.set(at=start, speed=0)
        out = subprocess.run(
            [
                "node",
                "-e",
                "require(process.argv[1]); process.stdout.write(JSON.stringify([Date.now(), new Date().getTime()]))",
                os.path.join(HERE, "..", "tools", "clock.js"),
            ],
            capture_output=True,
            text=True,
            timeout=30,
            env=os.environ.copy(),
        )
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(json.loads(out.stdout), [start, start])

    def test_a_bad_clock_value_is_no_mock(self):
        self.assertIsNone(clock._parse("not a time"))
        self.assertIsNone(clock._parse("1,2,-1"), "no clock runs backwards")


if __name__ == "__main__":
    unittest.main()


class TheClockOverHttp(test_server.ServerCase):
    """The clock's routes, and a body no route read never spoils the next request on the same connection."""

    def conn(self):
        import http.client

        return http.client.HTTPConnection(
            "127.0.0.1", self.httpd.server_address[1], timeout=10
        )

    def test_the_clock_answers_and_only_the_test_world_moves_it(self):
        import shared

        c = self.conn()
        c.request("GET", "/api/clock")
        r = c.getresponse()
        self.assertEqual(r.status, 200)
        self.assertEqual(json.loads(r.read())["mock"], False)
        self.assertIsNone(
            r.getheader("Set-Cookie"), "no clock cookie outside the test world"
        )
        self.assertFalse(shared.TEST_WORLD)
        c.request(
            "POST",
            "/api/test-world/clock",
            body=b'{"at": 1}',
            headers={"Content-Type": "application/json"},
        )
        r = c.getresponse()
        r.read()
        self.assertNotEqual(r.status, 200, "no clock to move outside the test world")
        self.assertEqual(clock.mocked(), False)
        c.close()

    def test_a_body_no_route_read_never_spoils_the_next_request(self):
        c = self.conn()
        c.request(
            "POST",
            "/api/no-such-thing",
            body=b'{"a": 1, "b": "a body of some length"}',
            headers={"Content-Type": "application/json"},
        )
        r = c.getresponse()
        r.read()
        c.request("GET", "/api/clock")  # the same connection, kept alive
        r = c.getresponse()
        self.assertEqual(r.status, 200)
        self.assertIn("now", json.loads(r.read()))
        c.close()

    def test_in_the_test_world_every_answer_carries_the_clock(self):
        import shared

        shared.TEST_WORLD = True
        try:
            c = self.conn()
            c.request(
                "POST",
                "/api/test-world/clock",
                body=b'{"at": 1772323200000, "speed": 0}',
                headers={"Content-Type": "application/json"},
            )
            r = c.getresponse()
            self.assertEqual(
                (r.status, json.loads(r.read())["now"]), (200, 1772323200000)
            )
            c.request("GET", "/api/clock")
            r = c.getresponse()
            r.read()
            self.assertIn("nexus_clock=1772323200000_", r.getheader("Set-Cookie") or "")
            c.close()
        finally:
            shared.TEST_WORLD = False
            clock.reset()
