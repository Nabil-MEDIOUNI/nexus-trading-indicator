"""Block J, alerts that arrive: the road every alert takes. The phone is tried three times within two minutes and then
written as failed, never sent later. Every alert text carries its minute in Berlin time. Every alert is written down with
what became of it, and the status panel reads the last 20 lines. A test alert takes the same road and answers per way. The
phone topic is a secret: it is never logged and never written down. No real push leaves: a fake ntfy server on this
computer, or a replaced function on notify. Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import json
import logging
import os
import threading
import time
import unittest
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

import notify

server = base.server
TOPIC = "nexus-test-topic-7f3a9c2b1d"
T0 = 1_792_000_000_000 - (1_792_000_000_000 % 60000)  # 2026-10-15 19:46 Berlin (UTC+2)


class FakeNtfy:
    """A local ntfy: refuses the first `fail` posts with a 503, then takes them. Keeps every body it got."""

    def __init__(self, fail=0):
        self.got, self.fail = [], fail
        fake = self

        class H(BaseHTTPRequestHandler):
            def do_POST(self):
                n = int(self.headers.get("Content-Length") or 0)
                fake.got.append(json.loads(self.rfile.read(n)))
                ok = len(fake.got) > fake.fail
                self.send_response(200 if ok else 503)
                self.send_header("Content-Length", "2")
                self.end_headers()
                self.wfile.write(b"{}")

            def log_message(self, *a):
                pass

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.url = "http://127.0.0.1:%d" % self.httpd.server_address[1]

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class Road(unittest.TestCase):
    def setUp(self):
        self.sleeps = []
        self.patches = [
            mock.patch.object(notify, "_sleep", self.sleeps.append),
            mock.patch.object(notify, "_run_toast", return_value=(True, None)),
            mock.patch.object(notify, "_ntfy_post", base.REAL_NTFY_POST),
            mock.patch.object(notify.os, "name", "nt"),
        ]
        for p in self.patches:
            p.start()
        if os.path.exists(notify.journal_path()):
            os.remove(notify.journal_path())

    def tearDown(self):
        for p in self.patches:
            p.stop()

    def test_the_phone_is_tried_three_times_within_two_minutes_then_failed(self):
        ntfy = FakeNtfy(fail=99)
        try:
            env = {"NEXUS_NTFY_TOPIC": TOPIC, "NEXUS_NTFY_SERVER": ntfy.url}
            with mock.patch.dict(os.environ, env):
                line = notify.deliver(
                    "BTC long: setting up", "Fam A", due=T0, wait=True
                )
        finally:
            ntfy.close()
        phone = line["ways"][1]
        self.assertEqual(
            (phone["way"], phone["state"], phone["tries"]), ("phone", "failed", 3)
        )
        self.assertEqual(len(ntfy.got), 3)
        self.assertLessEqual(sum(self.sleeps) + 3 * notify.PHONE_TIMEOUT, 120)
        self.assertIn("503", phone["why"])
        self.assertEqual(notify.last_alerts()[0]["ways"][1]["state"], "failed")

    def test_the_second_try_that_goes_through_is_sent(self):
        ntfy = FakeNtfy(fail=1)
        try:
            env = {"NEXUS_NTFY_TOPIC": TOPIC, "NEXUS_NTFY_SERVER": ntfy.url}
            with mock.patch.dict(os.environ, env):
                line = notify.deliver(
                    "ETH short: entered at 2374.23", "Stop 2414.87", due=T0, wait=True
                )
        finally:
            ntfy.close()
        self.assertEqual(
            (line["ways"][1]["state"], line["ways"][1]["tries"]), ("sent", 2)
        )
        self.assertEqual(ntfy.got[-1]["topic"], TOPIC)
        self.assertEqual(ntfy.got[-1]["priority"], 4)
        self.assertEqual(ntfy.got[-1]["title"], "19:46 ETH short: entered at 2374.23")

    def test_a_phone_push_past_its_two_minutes_is_never_sent_later(self):
        posts = []
        with (
            mock.patch.dict(os.environ, {"NEXUS_NTFY_TOPIC": TOPIC}),
            mock.patch.object(notify, "_ntfy_post", lambda *a: posts.append(a)),
        ):
            got = notify.phone_push("t", "b", due_s=time.monotonic() - 121)
        self.assertEqual((got["state"], got["tries"], posts), ("failed", 0, []))

    def test_every_alert_text_carries_its_minute_in_berlin_time(self):
        line = notify.deliver("BTC reached 80000", "the high", due=T0, wait=True)
        self.assertEqual(line["title"], "19:46 BTC reached 80000")
        winter = 1_800_014_820_000  # 15 January 2027, 12:07 UTC: Berlin is UTC+1
        self.assertEqual(notify.with_minute("x", winter), "13:07 x")

    def test_every_alert_is_written_down_and_the_last_20_lines_are_read_newest_first(
        self,
    ):
        for k in range(25):
            notify.not_rung(
                f"alert {k}", "b", kind="trade", due=T0 + k * 60000, why="old"
            )
        got = notify.last_alerts()
        self.assertEqual(len(got), 20)
        self.assertEqual(got[0]["title"], "20:10 alert 24")
        self.assertEqual((got[0]["rung"], got[0]["why"]), (False, "old"))
        line = notify.deliver("BTC long: setting up", "Fam A", due=T0, wait=True)
        self.assertEqual(line["ways"][0]["state"], "sent")
        self.assertIsInstance(line["ways"][0]["at"], int)
        self.assertEqual(
            notify.last_alerts(1)[0]["title"], "19:46 BTC long: setting up"
        )

    def test_the_computer_failure_is_written_with_its_reason(self):
        with mock.patch.object(
            notify, "_run_toast", return_value=(False, "Windows refused it")
        ):
            line = notify.deliver("x", "y", due=T0, wait=True)
        self.assertEqual(
            line["ways"][0],
            {
                "way": "computer",
                "state": "failed",
                "at": line["ways"][0]["at"],
                "why": "Windows refused it",
            },
        )

    def test_the_topic_is_never_logged_nor_written_down(self):
        def refuse(server_url, data, timeout):
            raise OSError(f"no route to {server_url}/{TOPIC}")

        with (
            mock.patch.dict(os.environ, {"NEXUS_NTFY_TOPIC": TOPIC}),
            mock.patch.object(notify, "_ntfy_post", refuse),
            self.assertLogs("nexus.alerts", level=logging.INFO) as logs,
        ):
            line = notify.deliver("x", "y", due=T0, wait=True)
        self.assertIn("the topic", line["ways"][1]["why"])
        self.assertNotIn(TOPIC, "\n".join(logs.output))
        with open(notify.journal_path(), encoding="utf-8") as f:
            self.assertNotIn(TOPIC, f.read())

    def test_the_toast_never_gets_the_topic(self):
        seen = {}
        with (
            mock.patch.dict(os.environ, {"NEXUS_NTFY_TOPIC": TOPIC}),
            mock.patch.object(
                notify, "_run_toast", lambda env: seen.update(env) or (True, None)
            ),
            mock.patch.object(notify, "_ntfy_post", lambda *a: None),
        ):
            notify.deliver("x", "y", due=T0, wait=True)
        self.assertNotIn("NEXUS_NTFY_TOPIC", seen)
        self.assertEqual(seen["NEXUS_TOAST_TITLE"], "19:46 x")


class TestAlertRoute(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.p = [
            mock.patch.object(notify, "_sleep", lambda s: None),
            mock.patch.object(notify, "_run_toast", return_value=(True, None)),
            mock.patch.object(notify, "_ntfy_post", base.REAL_NTFY_POST),
            mock.patch.object(notify.os, "name", "nt"),
        ]
        for p in self.p:
            p.start()

    def tearDown(self):
        for p in self.p:
            p.stop()

    def test_the_test_alert_takes_the_same_road_and_answers_per_way(self):
        ntfy = FakeNtfy(fail=0)
        try:
            env = {"NEXUS_NTFY_TOPIC": TOPIC, "NEXUS_NTFY_SERVER": ntfy.url}
            with mock.patch.dict(os.environ, env):
                status, got = self.api.call("POST", "/api/alerts/test", {})
        finally:
            ntfy.close()
        self.assertEqual(status, 200)
        self.assertEqual(got["ways"]["computer"], {"state": "sent", "why": None})
        self.assertEqual(got["ways"]["phone"], {"state": "sent", "why": None})
        self.assertTrue(got["ok"])
        self.assertIn("Test", ntfy.got[0]["title"])
        self.assertIn("Test", ntfy.got[0]["message"])
        self.assertEqual(notify.last_alerts(1)[0]["kind"], "test")
        self.assertNotIn(TOPIC, json.dumps(got))

    def test_a_failing_way_is_named_with_its_reason(self):
        ntfy = FakeNtfy(fail=99)
        try:
            env = {"NEXUS_NTFY_TOPIC": TOPIC, "NEXUS_NTFY_SERVER": ntfy.url}
            with mock.patch.dict(os.environ, env):
                _, got = self.api.call("POST", "/api/alerts/test", {})
        finally:
            ntfy.close()
        self.assertEqual(got["ways"]["computer"]["state"], "sent")
        self.assertEqual(got["ways"]["phone"]["state"], "failed")
        self.assertIn("503", got["ways"]["phone"]["why"])
        self.assertFalse(got["ok"])

    def test_no_topic_says_the_phone_gets_nothing(self):
        with mock.patch.dict(os.environ, {}):
            os.environ.pop("NEXUS_NTFY_TOPIC", None)
            _, got = self.api.call("POST", "/api/alerts/test", {})
        self.assertEqual(got["ways"]["phone"]["state"], "off")
        self.assertIn("phone gets nothing", got["ways"]["phone"]["why"])

    def test_another_site_cannot_ring_the_test_alert(self):
        req = urllib.request.Request(
            self.api.base + "/api/alerts/test",
            data=b"{}",
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Origin": "https://evil.example",
            },
        )
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req, timeout=10)
        self.assertEqual(ctx.exception.code, 403)
        ctx.exception.close()


if __name__ == "__main__":
    unittest.main()
