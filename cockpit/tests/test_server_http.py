"""Tests for the HTTP layer of server.py: compression, caching headers, static file safety, the Kraken cache,
input limits and the same-machine check. Run with: npm run test:server"""

import gzip
import http.client
import json
import os
import threading
import unittest

import test_server as base  # the shared server setup; only its module is imported so its tests are not run twice

server = base.server


class RawApi:
    """One HTTP/1.1 connection with full control of the request headers."""

    made = []  # every connection a test opened, closed when the tests end (no ResourceWarning in the run)

    def __init__(self, port):
        self.conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
        RawApi.made.append(self.conn)

    def get(self, path, headers=None, method="GET", body=None):
        self.conn.request(method, path, body=body, headers=headers or {})
        res = self.conn.getresponse()
        return res, res.read()


def tearDownModule():
    for conn in RawApi.made:
        conn.close()


class PerformanceTests(base.ServerCase):
    def raw(self):
        return RawApi(self.httpd.server_address[1])

    def test_a_text_file_is_gzipped_when_the_browser_accepts_it(self):
        res, body = self.raw().get("/style.css", {"Accept-Encoding": "gzip"})
        self.assertEqual(res.status, 200)
        self.assertEqual(res.getheader("Content-Encoding"), "gzip")
        self.assertEqual(res.getheader("Vary"), "Accept-Encoding")
        self.assertEqual(res.getheader("Content-Type"), "text/css; charset=utf-8")
        with open(os.path.join(server.shared.WEB_DIR, "style.css"), "rb") as f:
            self.assertEqual(gzip.decompress(body), f.read())

    def test_the_lists_backtest_rows_come_lean_and_whole_one_by_one_and_large_answers_compressed(
        self,
    ):
        # the lists' load was 21 MB, nine tenths the backtest's facts and study text: a backtest row comes without them,
        # its whole record by /api/backtest/trades/one, a large answer gzipped when the browser takes it
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        path = os.path.join(server.shared.REVIEWS_DIR, "backtest-trades.json")
        facts = [{"t": 1, "text": "x" * 200}] * 8
        rows = [
            {
                "id": f"found|BTC|{i}|1|a",
                "source": "backtest",
                "coin": "BTC",
                "side": 1,
                "setup": "A: x, y",
                "orderAt": 1000 + i,
                "entry": 1.0,
                "stop": 0.99,
                "target": 1.015,
                "facts": facts,
                "study": "s" * 300,
                "result": {"exit": "target", "R": 1.5, "at": 2000 + i},
            }
            for i in range(2000)
        ] + [
            {
                "id": "live|BTC|a|1|1",
                "source": "live",
                "coin": "BTC",
                "side": 1,
                "setup": "A: x, y",
                "orderAt": 5,
                "entry": 1.0,
                "stop": 0.99,
                "target": 1.015,
                "facts": facts,
                "live": {"state": "active", "since": 5},
            }
        ]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(rows, f)
        try:
            res, body = self.raw().get(
                "/api/backtest/trades?archived=1&lean=1", {"Accept-Encoding": "gzip"}
            )
            self.assertEqual(res.status, 200)
            self.assertEqual(res.getheader("Content-Encoding"), "gzip")
            got = {f["id"]: f for f in json.loads(gzip.decompress(body))["trades"]}
            bt = got["found|BTC|7|1|a"]
            self.assertTrue(bt["lean"])
            self.assertNotIn("facts", bt)
            self.assertNotIn("study", bt)
            self.assertEqual(
                len(got["live|BTC|a|1|1"]["facts"]), 8
            )  # a live row keeps its facts
            res, body = self.raw().get(
                "/api/backtest/trades/one?id=" + "found%7CBTC%7C7%7C1%7Ca"
            )
            one = json.loads(body)["trade"]
            self.assertEqual(len(one["facts"]), 8)
            self.assertEqual(one["study"], "s" * 300)
            res, _ = self.raw().get("/api/backtest/trades/one?id=nope")
            self.assertEqual(res.status, 404)
            res, body = self.raw().get(
                "/api/backtest/trades?archived=1&lean=1"
            )  # no gzip asked: plain
            self.assertIsNone(res.getheader("Content-Encoding"))
            self.assertIn("trades", json.loads(body))
        finally:
            os.remove(path)

    def test_no_other_site_may_frame_the_page_or_guess_a_type(self):
        # a click inside a hidden frame on another site could press Start fresh
        for path in ("/", "/style.css", "/api/settings"):
            res, _ = self.raw().get(path)
            self.assertEqual(res.getheader("X-Frame-Options"), "DENY", path)
            self.assertEqual(
                res.getheader("Content-Security-Policy"), "frame-ancestors 'none'", path
            )
            self.assertEqual(res.getheader("X-Content-Type-Options"), "nosniff", path)
            self.assertEqual(res.getheader("Referrer-Policy"), "no-referrer", path)

    def test_no_gzip_when_the_browser_does_not_ask_for_it(self):
        res, _ = self.raw().get("/style.css", {"Accept-Encoding": "identity"})
        self.assertIsNone(res.getheader("Content-Encoding"))

    def test_the_second_request_with_the_etag_is_a_304_without_a_body(self):
        api = self.raw()
        res, _ = api.get("/style.css", {"Accept-Encoding": "gzip"})
        etag = res.getheader("ETag")
        self.assertTrue(etag)
        res2, body2 = api.get(
            "/style.css", {"Accept-Encoding": "gzip", "If-None-Match": etag}
        )
        self.assertEqual(res2.status, 304)
        self.assertEqual(body2, b"")

    def test_sources_are_revalidated_and_fonts_are_cached_for_a_year(self):
        api = self.raw()
        res, _ = api.get("/main.js")
        self.assertEqual(res.getheader("Cache-Control"), "no-cache")
        fonts = os.path.join(server.shared.WEB_DIR, "fonts")
        font = next(f for f in os.listdir(fonts) if f.endswith(".woff2"))
        res2, _ = api.get("/fonts/" + font)
        self.assertEqual(
            res2.getheader("Cache-Control"), "public, max-age=31536000, immutable"
        )
        self.assertEqual(res2.getheader("Content-Type"), "font/woff2")

    def test_api_answers_are_never_cached(self):
        res, _ = self.raw().get("/api/journal")
        self.assertEqual(res.getheader("Cache-Control"), "no-store")

    def test_the_connection_stays_open_between_requests(self):
        api = self.raw()
        for path in ("/api/health", "/style.css", "/api/journal"):
            res, _ = api.get(path)
            self.assertEqual(res.version, 11)
            self.assertNotEqual((res.getheader("Connection") or "").lower(), "close")
            self.assertIsNotNone(res.getheader("Content-Length"))

    def test_head_has_the_headers_and_no_body(self):
        res, body = self.raw().get("/style.css", method="HEAD")
        self.assertEqual(res.status, 200)
        self.assertEqual(body, b"")

    def test_health(self):
        status, data = self.api.call("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])


class StaticSafetyTests(base.ServerCase):
    def test_private_and_code_files_are_not_served(self):
        for path in (
            "/data/journal.json",
            "/data/tv-drawings.json",
            "/../data/journal.json",
            "/server/server.py",
            "/server.py",
            "/http_utils.py",
            "/tests/test_server.py",
            "/tools/review.js",
            "/data/cache/x.json",
            "/../server/server.py",
            "/%2e%2e/server/server.py",
            "/engine/../server/server.py",
            "/engine/%2e%2e/server/server.py",
            "/engine/../data/journal.json",
            "/fonts/",
            "/fonts",
        ):
            status, _ = self.api.call("GET", path)
            self.assertEqual(status, 404, path)

    def test_the_page_and_the_engine_scripts_are_served(self):
        for path in ("/", "/main.js", "/engine/market.js", "/engine/trade-state.js"):
            status, _ = self.api.call("GET", path)
            self.assertEqual(status, 200, path)

    def test_the_page_itself_is_served(self):
        status, body = self.api.call("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn(b"<title>", body)


class KrakenProxyTests(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.calls = []
        self.old = server.market_candles.KRAKEN
        self.answer = (
            b'{"error":[],"result":{"XALGOZUSD":[[1,"1","2","0.5","1","1","1",1]]}}'
        )

        def fake(url, timeout):
            self.calls.append((url, timeout))
            return 200, self.answer

        server.market_candles.KRAKEN = server.http_utils.KrakenProxy(
            fetch=fake, ttl=30.0, timeout=3.0
        )

    def tearDown(self):
        server.market_candles.KRAKEN = self.old

    def test_identical_requests_share_one_answer(self):
        api = RawApi(self.httpd.server_address[1])
        res1, body1 = api.get("/api/kraken?pair=ALGOUSD&interval=5")
        res2, body2 = api.get("/api/kraken?interval=5&pair=ALGOUSD")
        self.assertEqual(
            (res1.getheader("X-Cache"), res2.getheader("X-Cache")), ("MISS", "HIT")
        )
        self.assertEqual(body1, body2)
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.calls[0][1], 3.0)

    def test_different_requests_are_not_mixed_up(self):
        self.api.call("GET", "/api/kraken?pair=ALGOUSD&interval=5")
        self.api.call("GET", "/api/kraken?pair=ALGOUSD&interval=15")
        self.assertEqual(len(self.calls), 2)

    def test_concurrent_identical_requests_make_one_call_to_kraken(self):
        threads = [
            threading.Thread(
                target=self.api.call, args=("GET", "/api/kraken?pair=BTCUSD&interval=1")
            )
            for _ in range(8)
        ]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(len(self.calls), 1)

    def test_an_answer_with_a_kraken_error_is_not_cached(self):
        self.answer = b'{"error":["EQuery:Unknown asset pair"],"result":{}}'
        self.api.call("GET", "/api/kraken?pair=NOPE&interval=5")
        self.api.call("GET", "/api/kraken?pair=NOPE&interval=5")
        self.assertEqual(len(self.calls), 2)

    def test_bad_endpoints_and_parameters_are_refused_before_any_call(self):
        for q in (
            "endpoint=Withdraw&pair=X",
            "pair=A%20B",
            "pair=ALGOUSD&evil=1",
            "pair=ALGOUSD&pair=BTCUSD",
        ):
            status, _ = self.api.call("GET", "/api/kraken?" + q)
            self.assertEqual(status, 400, q)
        self.assertEqual(self.calls, [])

    def test_an_unreachable_kraken_is_a_502_with_the_usual_error_list(self):
        def down(url, timeout):
            raise OSError("no route")

        server.market_candles.KRAKEN = server.http_utils.KrakenProxy(fetch=down)
        status, data = self.api.call("GET", "/api/kraken?pair=ALGOUSD&interval=5")
        self.assertEqual(status, 502)
        self.assertTrue(data["error"][0].startswith("Kraken could not be reached"))

    def test_a_slow_kraken_is_a_504(self):
        def slow(url, timeout):
            raise TimeoutError("timed out")

        server.market_candles.KRAKEN = server.http_utils.KrakenProxy(fetch=slow)
        status, _ = self.api.call("GET", "/api/kraken?pair=ALGOUSD&interval=5")
        self.assertEqual(status, 504)


class BoundaryTests(base.ServerCase):
    def test_a_request_from_another_site_is_refused(self):
        raw = RawApi(self.httpd.server_address[1])
        body = json.dumps({"id": "evil", "status": "open"})
        res, _ = raw.get(
            "/api/journal",
            {"Origin": "https://evil.example", "Content-Type": "application/json"},
            "POST",
            body,
        )
        self.assertEqual(res.status, 403)
        self.assertEqual(self.api.call("GET", "/api/journal")[1]["entries"], [])

    def test_a_name_that_points_at_this_computer_is_refused(self):
        res, _ = RawApi(self.httpd.server_address[1]).get(
            "/api/journal", {"Host": "evil.example:8000"}
        )
        self.assertEqual(res.status, 403)

    def test_the_own_origin_of_the_page_is_allowed(self):
        port = self.httpd.server_address[1]
        res, _ = RawApi(port).get(
            "/api/journal",
            {
                "Origin": "http://127.0.0.1:%d" % port,
                "Content-Type": "application/json",
            },
            "POST",
            json.dumps(
                {
                    "id": "ok-1",
                    "status": "open",
                    "coin": "ALGO",
                    "dir": 1,
                    "entry": 1.0,
                    "stop": 0.9,
                    "target": 1.2,
                }
            ),
        )
        self.assertEqual(res.status, 200)

    def test_no_wildcard_cors_header(self):
        res, _ = RawApi(self.httpd.server_address[1]).get("/api/journal")
        self.assertIsNone(res.getheader("Access-Control-Allow-Origin"))

    def test_a_body_over_the_limit_is_a_413_and_nothing_is_saved(self):
        raw = RawApi(self.httpd.server_address[1])
        raw.conn.request(
            "POST",
            "/api/journal",
            headers={
                "Content-Length": str(server.http_utils.MAX_BODY + 1),
                "Content-Type": "application/json",
            },
        )
        res = raw.conn.getresponse()
        self.assertEqual(res.status, 413)
        self.assertEqual(json.loads(res.read())["code"], "too_large")
        self.assertEqual(self.api.call("GET", "/api/journal")[1]["entries"], [])

    def test_wrong_types_are_a_clear_400(self):
        for body in (
            {"id": 5, "status": "open"},
            {"id": "a", "status": "half"},
            {"id": "a", "dir": 2},
            {"id": "a", "entry": "1.5"},
            {"id": "a", "entry": True},
            {"id": "a", "taken": "yes"},
            {"id": "a", "source": "robot"},
            {"id": "a", "snapshot": [1]},
            {"id": "a", "entryCandles": "x"},
            {"id": "a" * 301},
        ):
            status, data = self.api.call("POST", "/api/journal", body)
            self.assertEqual(status, 400, body)
            self.assertIn("error", data)
        self.assertEqual(self.api.call("GET", "/api/journal")[1]["entries"], [])

    def test_a_json_list_is_a_400_not_a_crash(self):
        status, _ = self.api.call("POST", "/api/journal", [1, 2])
        self.assertEqual(status, 400)

    def test_unknown_api_paths_are_a_json_404(self):
        status, data = self.api.call("GET", "/api/nothing")
        self.assertEqual((status, data["code"]), (404, "not_found"))

    def test_concurrent_saves_never_lose_an_entry(self):
        def save(i):
            self.api.call(
                "POST",
                "/api/journal",
                {
                    "id": "t-%d" % i,
                    "status": "open",
                    "coin": "ALGO",
                    "dir": 1,
                    "entry": 1.0,
                    "stop": 0.9,
                    "target": 1.2,
                },
            )

        threads = [threading.Thread(target=save, args=(i,)) for i in range(20)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        ids = {e["id"] for e in self.api.call("GET", "/api/journal")[1]["entries"]}
        self.assertEqual(ids, {"t-%d" % i for i in range(20)})


class OldAddressTests(base.ServerCase):
    """A page's address of before forwards to the address that carries the page's name, and keeps its query."""

    def raw(self):
        return RawApi(self.httpd.server_address[1])

    def test_an_old_page_address_forwards_to_the_pages_own_with_its_query(self):
        for old, new in (
            ("/stats", "/statistics"),
            ("/review", "/reviews"),
            ("/backtest/found", "/backtest"),
            ("/stats?asof=5", "/statistics?asof=5"),
            ("/backtest/found?setup=A%20b", "/backtest?setup=A%20b"),
        ):
            res, _ = self.raw().get(old)
            self.assertEqual(res.status, 302, old)
            self.assertEqual(res.getheader("Location"), new, old)
            self.assertEqual(res.getheader("Cache-Control"), "no-store", old)

    def test_every_page_answers_at_the_address_of_its_name_and_an_old_trade_address_opens_the_app(
        self,
    ):
        for p in (
            "/",
            "/live",
            "/chart",
            "/reviews",
            "/backtest",
            "/forward",
            "/accounts",
            "/statistics",
            "/improve",
            "/help",
            "/settings",
            "/review/x",  # a trade's address of before: the app writes it as /trade/x
        ):
            res, body = self.raw().get(p)
            self.assertEqual(res.status, 200, p)
            self.assertIn(b"<title>", body, p)


if __name__ == "__main__":
    unittest.main()
