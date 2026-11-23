"""Tests for the HTTP layer of server.py: compression, caching headers, static file safety, the Kraken cache,
input limits and the same-machine check. Run with: npm run test:server"""

import gzip
import http.client
import json
import os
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
        res, _ = self.raw().get("/api/alerts")
        self.assertEqual(res.getheader("Cache-Control"), "no-store")

    def test_the_connection_stays_open_between_requests(self):
        api = self.raw()
        for path in ("/api/version", "/style.css", "/api/alerts"):
            res, _ = api.get(path)
            self.assertEqual(res.version, 11)
            self.assertNotEqual((res.getheader("Connection") or "").lower(), "close")
            self.assertIsNotNone(res.getheader("Content-Length"))

    def test_head_has_the_headers_and_no_body(self):
        res, body = self.raw().get("/style.css", method="HEAD")
        self.assertEqual(res.status, 200)
        self.assertEqual(body, b"")

    def test_removed_routes_are_a_json_404(self):
        for path in ("/api/health", "/api/kraken?pair=ALGOUSD&interval=5", "/api/map"):
            status, data = self.api.call("GET", path)
            self.assertEqual((status, data["code"]), (404, "not_found"), path)


class StaticSafetyTests(base.ServerCase):
    def test_private_and_code_files_are_not_served(self):
        for path in (
            "/data/settings.json",
            "/../data/settings.json",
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
            "/engine/../data/settings.json",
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


class BoundaryTests(base.ServerCase):
    def test_a_body_no_route_read_never_spoils_the_next_request_on_the_connection(self):
        # 2026-12-09: a refusal before the body (another site, an address of nothing) left the body on the kept-alive
        # connection. The next request read it as its first line, or Windows cut the connection while the client still
        # sent (test_a_request_from_another_site_is_refused failed now and then). Moved from simulator's 8d36edc
        raw = RawApi(self.httpd.server_address[1])
        body = json.dumps({"coin": "ALGO", "price": 1.0, "pad": "x" * 2000})
        for path, headers, status in (
            ("/api/nothing-here", {"Content-Type": "application/json"}, 404),
            (
                "/api/alerts",
                {"Origin": "https://evil.example", "Content-Type": "application/json"},
                403,
            ),
        ):
            with self.subTest(path=path):
                res, _ = raw.get(path, headers, "POST", body)
                self.assertEqual(res.status, status)
                res, got = raw.get("/api/version")
                self.assertEqual(res.status, 200, got[:200])
                self.assertIn(b"started", got)

    def test_a_request_from_another_site_is_refused(self):
        raw = RawApi(self.httpd.server_address[1])
        body = json.dumps({"coin": "ALGO", "price": 1.0})
        res, _ = raw.get(
            "/api/alerts",
            {"Origin": "https://evil.example", "Content-Type": "application/json"},
            "POST",
            body,
        )
        self.assertEqual(res.status, 403)
        self.assertEqual(self.api.call("GET", "/api/alerts")[1]["alerts"], [])

    def test_a_name_that_points_at_this_computer_is_refused(self):
        res, _ = RawApi(self.httpd.server_address[1]).get(
            "/api/alerts", {"Host": "evil.example:8000"}
        )
        self.assertEqual(res.status, 403)

    def test_the_own_origin_of_the_page_is_allowed(self):
        port = self.httpd.server_address[1]
        res, _ = RawApi(port).get(
            "/api/alerts",
            {
                "Origin": "http://127.0.0.1:%d" % port,
                "Content-Type": "application/json",
            },
            "POST",
            json.dumps({"coin": "ALGO", "price": 1.0}),
        )
        self.assertEqual(res.status, 200)

    def test_no_wildcard_cors_header(self):
        res, _ = RawApi(self.httpd.server_address[1]).get("/api/alerts")
        self.assertIsNone(res.getheader("Access-Control-Allow-Origin"))

    def test_a_body_over_the_limit_is_a_413_and_nothing_is_saved(self):
        raw = RawApi(self.httpd.server_address[1])
        raw.conn.request(
            "POST",
            "/api/alerts",
            headers={
                "Content-Length": str(server.http_utils.MAX_BODY + 1),
                "Content-Type": "application/json",
            },
        )
        res = raw.conn.getresponse()
        self.assertEqual(res.status, 413)
        self.assertEqual(json.loads(res.read())["code"], "too_large")
        self.assertEqual(self.api.call("GET", "/api/alerts")[1]["alerts"], [])

    def test_a_json_list_is_a_400_not_a_crash(self):
        status, _ = self.api.call("POST", "/api/settings", [1, 2])
        self.assertEqual(status, 400)

    def test_unknown_api_paths_are_a_json_404(self):
        status, data = self.api.call("GET", "/api/nothing")
        self.assertEqual((status, data["code"]), (404, "not_found"))


class OldAddressTests(base.ServerCase):
    """Since the Simulator is home (docs/simulator.md), a system page's address of before leads to the Simulator
    and keeps its query. The system pages answer under /systems/<id>/."""

    def raw(self):
        return RawApi(self.httpd.server_address[1])

    def test_an_old_page_address_leads_to_the_simulator_with_its_query(self):
        for old, new in (
            ("/stats", "/simulator"),
            ("/review", "/simulator"),
            ("/backtest/found", "/simulator"),
            ("/live", "/simulator"),
            ("/stats?asof=5", "/simulator?asof=5"),
            ("/backtest/found?setup=A%20b", "/simulator?setup=A%20b"),
            ("/review/x", "/simulator"),
        ):
            res, _ = self.raw().get(old)
            self.assertEqual(res.status, 302, old)
            self.assertEqual(res.getheader("Location"), new, old)
            self.assertEqual(res.getheader("Cache-Control"), "no-store", old)

    def test_every_page_answers_at_the_address_of_its_name(self):
        for p in (
            "/",
            "/simulator",
            "/chart",
            "/help",
            "/settings",
            "/systems/c_abcdef12/live",
            "/systems/c_abcdef12/reviews",
            "/systems/c_abcdef12/trade/x",
        ):
            res, body = self.raw().get(p)
            self.assertEqual(res.status, 200, p)
            self.assertIn(b"<title>", body, p)


class ManyRequestsAtOnce(unittest.TestCase):
    """2026-12-09, the walk of a fresh clone: a chart asks about twenty answers at once, and while the server's threads were
    busy (a first load, the keeper building candles) the thread that takes new connections fell behind. Windows refused
    every connection past the five the listen queue held, and the chart stayed empty. The queue holds many more now."""

    def test_sixty_connections_at_once_to_a_busy_server_are_all_answered(self):
        import socket
        import threading
        import time
        from http.server import BaseHTTPRequestHandler

        class Busy(BaseHTTPRequestHandler):
            def do_GET(self):
                end = time.perf_counter() + 0.02
                while (
                    time.perf_counter() < end
                ):  # work in Python, as an answer of candles is
                    pass
                body = b"ok"
                self.send_response(200)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *a):
                pass

        httpd = server.NexusServer(("127.0.0.1", 0), Busy)
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        stop = threading.Event()

        def burn():  # the server's other work, holding the interpreter
            while not stop.is_set():
                sum(range(2000))

        burners = [threading.Thread(target=burn, daemon=True) for _ in range(4)]
        for t in burners:
            t.start()
        results = []

        def one():
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=20) as c:
                    c.sendall(b"GET / HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n")
                    got = b""
                    while chunk := c.recv(4096):
                        got += chunk
                results.append("ok" if got.startswith(b"HTTP/1.0 200") else got[:40])
            except OSError as e:
                results.append(type(e).__name__)

        try:
            clients = [threading.Thread(target=one) for _ in range(60)]
            for t in clients:
                t.start()
            for t in clients:
                t.join(30)
        finally:
            stop.set()
            httpd.shutdown()
            httpd.server_close()
        self.assertEqual([r for r in results if r != "ok"], [])
        self.assertEqual(len(results), 60)


class AddressOfNothingTests(base.ServerCase):
    """An address that leads nowhere (docs/simulator-design.md, decision 57): a page's address that is no page is the
    app, answered 404, so the app can say so with the way home. A missing file is a short 404. A page's name in
    capitals is that page."""

    def raw(self):
        return RawApi(self.httpd.server_address[1])

    def test_an_address_that_reads_as_a_page_is_the_app_answered_404(self):
        for p in (
            "/foo",
            "/foo/bar",
            "/simulatorx",
            "/settingsx/data",
            "/a-b_c",
            "/foo?x=1",
        ):
            res, body = self.raw().get(p)
            self.assertEqual(res.status, 404, p)
            self.assertTrue(
                res.getheader("Content-Type", "").startswith("text/html"), p
            )
            self.assertIn(b"<title>", body, p)
            self.assertEqual(res.getheader("Cache-Control"), "no-store", p)

    def test_a_missing_file_or_api_address_stays_a_short_404(self):
        for p in ("/nothing.js", "/img/none.png", "/favicon.ico", "/api/nothing"):
            res, body = self.raw().get(p)
            self.assertEqual(res.status, 404, p)
            self.assertTrue(
                res.getheader("Content-Type", "").startswith("application/json"), p
            )

    def test_a_page_name_in_capitals_is_that_page(self):
        for p, to in (
            ("/SIMULATOR", "/simulator"),
            ("/Simulator/c_abcdef12", "/simulator/c_abcdef12"),
            ("/HELP?asof=5", "/help?asof=5"),
            ("/Settings/Data", "/settings/data"),
            ("/settings/Data", "/settings/data"),
            ("/help/What-To-Do", "/help/what-to-do"),
            ("/Chart/BTC/15m", "/chart/BTC/15m"),
            ("/Simulator/C_ABCDEF12/days/R2", "/simulator/c_abcdef12/days/r2"),
            (
                "/SYSTEMS/C_ABCDEF12/LIVE/trade/live%7CALGO%7Ca",
                "/systems/c_abcdef12/live/trade/live%7CALGO%7Ca",
            ),
            ("/LIVE", "/live"),
            ("/Backtest/trade/found%7CBTC", "/backtest/trade/found%7CBTC"),
            ("/Systems/c_abcdef12/live", "/systems/c_abcdef12/live"),
        ):
            res, _ = self.raw().get(p)
            self.assertEqual(res.status, 301, p)
            self.assertEqual(res.getheader("Location"), to, p)

    def test_an_address_already_in_small_letters_a_coin_and_a_trade_id_stay(self):
        for p in (
            "/simulator",
            "/chart/BTC/15m",
            "/settings/data",
            "/help",
            "/systems/c_abcdef12/live/trade/live%7CALGO%7Ca%7C1%7C-1",
            "/systems/c_abcdef12/backtest/trade/found%7CBTC%7C1",
            "/systems/c_abcdef12",
            "/systems/c_abcdef12/",
        ):
            res, _ = self.raw().get(p)
            self.assertEqual(res.status, 200, p)

    def test_a_systems_address_with_no_page_of_its_own_is_an_address_of_nothing(self):
        for p in (
            "/systems/c_abcdef12/nothing",
            "/systems/c_abcdef12/livex",
            "/systems/c_abcdef12/settings",
        ):
            res, body = self.raw().get(p)
            self.assertEqual(res.status, 404, p)
            self.assertIn(b"<title>", body, p)

    def test_a_path_that_climbs_out_never_reaches_a_file_outside_the_page(self):
        for p in (
            "/%2e%2e/%2e%2e/server/server.py",
            "/..%2f..%2fserver%2fserver.py",
            "/simulator/..%2f..%2fserver.py",
        ):
            res, body = self.raw().get(p)
            self.assertNotIn(b"import ", body, p)


if __name__ == "__main__":
    unittest.main()
