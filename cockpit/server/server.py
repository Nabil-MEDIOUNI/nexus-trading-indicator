#!/usr/bin/env python3
"""
Local server for the Nexus Cockpit.

Four jobs:
  1. Serve the page (cockpit/web) and the engine scripts it loads (cockpit/engine, under /engine/).
  2. Proxy Kraken's public REST API (Kraken sends no CORS headers, so the
     page can't call it directly, a same-origin call to this server can).
  3. Keep the journal of trades the trader logs by hand: cockpit/data/journal.json,
     with optional screenshots in cockpit/data/screenshots/.
  4. Draw a trade as a position on the TradingView chart, through cockpit/tools/tradingview.js.

Run with:  python cockpit/server/server.py [port] [--prod]
Then open: http://localhost:1111

--prod serves the minified bundle in cockpit/dist/ (made by npm run build) and turns hot reload off.
Without dist/ it falls back to the source files.

This file is the entry point: the handler with its route table, and the start. Each area lives in its own module,
and none of them imports this one:
  shared.py          the paths, the journal's lock, the detector, the reviewer, the notifier, the map, the port
  market_candles.py  the candle store and its reads          journal_api.py     the journal and its routes
  settings_store.py  the settings, the trader's data         chart_drawings.py  the Chart page's drawings
  price_alerts.py    the price alerts                        tv_bridge.py       the TradingView bridge and its routes
  static_files.py    the page's files, hot reload            claude_runner.py   one call of Claude
  trade_picture.py   what Claude is shown of a trade         reviews_api.py     the Reviews page's trades
  reviews_ask.py     the trader's questions to Claude        reviews_auto.py    Claude's own reviews
  setup_trades.py    the backtest and forward trades         statistics_api.py  the Statistics page's trades
  accounts_api.py    the Accounts page, the book             live_runner.py     Live, the detector's runner
  tray.py            the tray icon

Environment:
  NEXUS_JOURNAL_DIR      where the journal and screenshots live (default cockpit/data, tests use a temp folder)
  NEXUS_TV_MCP_DIR       the TradingView MCP folder (read by tradingview.js)
  NEXUS_TV_BRIDGE_MOCK   1 = pretend to draw, "notrunning" or "chart" = pretend an error (tests only)
  NEXUS_PROD             1 = same as --prod
  NEXUS_DEV_RELOAD       0 = hot reload off
"""

import argparse
import gzip
import json
import logging
import os
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import datetime as dt
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import kraken_history
import setup_stats
import reviews_store
import backtest_store
import reviews_files
import notify
import console_log
import http_utils
import shared
import market_candles
import journal_api
import settings_store
import chart_drawings
import price_alerts
import tv_bridge
import static_files
import claude_runner
import reviews_api
import reviews_ask
import setup_trades
import reviews_auto
import statistics_api
import accounts_api
import live_runner
from http_utils import HttpError

log = logging.getLogger("nexus")
SECURITY_HEADERS = {
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


# the page addresses of before: each forwards to the address that carries the page's name
OLD_PAGES = {
    "/stats": "/statistics",
    "/review": "/reviews",
    "/backtest/found": "/backtest",
}


class AppHandler(
    static_files.StaticRoutes,
    market_candles.MarketRoutes,
    journal_api.JournalRoutes,
    tv_bridge.TvRoutes,
    BaseHTTPRequestHandler,
):
    # HTTP/1.1 keeps the connection open, so the page's 15 or so files do not each pay for a new one.
    # Every answer therefore carries a Content-Length (the event stream closes its connection on purpose).
    protocol_version = "HTTP/1.1"
    server_version = "Nexus"
    sys_version = ""

    def log_message(self, fmt, *args):
        pass  # keep the console quiet

    # ---- sending

    def _send(self, status, headers, body=b""):
        self.send_response(status)
        for k, v in headers.items():
            self.send_header(k, v)
        # no other site may show the Cockpit in a frame (a click there could press Start fresh), guess a type or
        # learn its address from a link
        for k, v in SECURITY_HEADERS.items():
            if k not in headers:
                self.send_header(k, v)
        if "Content-Length" not in headers and status != 304:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body and self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status, payload):
        body, head = (
            json.dumps(payload).encode(),
            {"Content-Type": "application/json", "Cache-Control": "no-store"},
        )
        # a large answer goes compressed when the browser takes it (a list of thousands of trades, a tenth of the bytes)
        if len(body) > 256 * 1024 and "gzip" in (
            self.headers.get("Accept-Encoding") or ""
        ):
            body = gzip.compress(body, compresslevel=1, mtime=0)
            head = dict(head, **{"Content-Encoding": "gzip", "Vary": "Accept-Encoding"})
        self._send(status, head, body)

    def _json_ready(self, status, body, packed):
        """A JSON answer whose bytes are already made (http_utils.json_bytes): the same answer _json gives."""
        head = {"Content-Type": "application/json", "Cache-Control": "no-store"}
        if packed is not None and "gzip" in (self.headers.get("Accept-Encoding") or ""):
            body = packed
            head = dict(head, **{"Content-Encoding": "gzip", "Vary": "Accept-Encoding"})
        self._send(status, head, body)

    def _error(self, err):
        # The request body may be unread (a refused host or an oversized body), so the next bytes on this
        # connection would be read as a new request. Close it after any error answer.
        body = json.dumps({"error": err.message, "code": err.code}).encode()
        self._send(
            err.status,
            {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
                "Connection": "close",
            },
            body,
        )

    # ---- reading

    def read_json_body(self, limit=http_utils.MAX_BODY):
        """The JSON object of the request, or None when it is not valid JSON. Too large is a 413."""
        try:
            return http_utils.read_json(self.headers, self.rfile, limit)
        except HttpError as err:
            if err.status == 413:
                self.close_connection = (
                    True  # the unread body would confuse the next request
                )
                raise
            return None

    # ---- one guard for every route: same machine only, structured errors, a crash never kills the thread

    def _dispatch(self, unsafe, route):
        try:
            http_utils.check_local(self.headers, unsafe)
            route()
        except HttpError as err:
            try:
                self._error(err)
            except OSError:  # a stopped call: the page left before the answer
                self.close_connection = True
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            self.close_connection = True  # the browser left, nothing to answer
        except (
            reviews_files.StoreError
        ) as e:  # a store refusal outside reviews_call, in the same words and shape
            unavailable = isinstance(e, reviews_files.StoreUnavailable)
            try:
                self._error(
                    HttpError(
                        503 if unavailable else 400,
                        "store_unavailable" if unavailable else "bad_request",
                        str(e),
                    )
                )
            except OSError:
                self.close_connection = True
        except Exception:  # noqa: BLE001 - the last line of defence, logged with the request
            log.exception("%s %s failed", self.command, self.path)
            try:
                self._json(500, {"error": "internal error", "code": "internal"})
            except OSError:
                self.close_connection = True

    def do_GET(self):
        self._dispatch(False, self._get)

    def do_HEAD(self):
        self._dispatch(False, self._get)

    def do_POST(self):
        claude_runner._claude_call.id = (self.headers.get("X-Claude-Call") or "")[
            :64
        ] or None
        self._dispatch(True, self._post)

    def do_DELETE(self):
        self._dispatch(True, self._delete)

    # ---- routes

    def _get(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/kraken":
            self.proxy_kraken(parsed)
        elif parsed.path == "/api/candles":
            self.serve_candles(parsed)
        elif parsed.path == "/api/map":
            self.serve_map(parsed)
        elif parsed.path == "/api/alerts":
            self._json(200, {"alerts": price_alerts.load_alerts()})
        elif parsed.path == "/api/settings":
            self._json(200, {"settings": settings_store.load_settings()})
        elif parsed.path == "/api/accounts":  # every account the book played
            self._json(200, accounts_api.accounts_api())
        elif parsed.path == "/api/live/log":  # Today's log
            q = urllib.parse.parse_qs(parsed.query)
            try:
                self._json(200, live_runner.day_log((q.get("day") or [None])[0]))
            except ValueError:
                raise HttpError(400, "bad_request", "Send the day as YYYY-MM-DD.")
        elif (
            parsed.path == "/api/live/status"
        ):  # when the detector last ran, whether it is catching up
            self._json(200, live_runner.live_status())
        elif (
            parsed.path == "/api/reviews/reviewer"
        ):  # Claude's reviews of the forward losses
            self._json(200, reviews_auto.reviewer_status())
        elif (
            parsed.path == "/api/backtest/setups"
        ):  # the setups the detector runs, for the Backtest's diagrams
            setups = setup_trades.running_setups()
            self._json(
                200,
                {"setups": setups}
                if setups
                else {"setups": [], "say": setup_trades.NO_SETUPS},
            )
        elif (
            parsed.path == "/api/setups/records"
        ):  # each family's backtest and forward record, ranked by trust
            setups = setup_trades.running_setups()
            # the families' four year records, written with the system (each with its rank); the file's time in
            # the cache key, so a system just applied ranks by its own records at once
            fb_path = os.path.join(
                os.path.dirname(shared.SETUPS_FILE), "family-backtest.json"
            )  # beside the setups the detector runs (the tests point both at their own folder)
            fb = (shared.read_json_file(fb_path, {}) or {}).get("families") or None
            fbt = os.path.getmtime(fb_path) if os.path.exists(fb_path) else 0
            fams = statistics_api.memo(
                f"families:{fbt}",
                lambda: setup_stats.families(
                    setup_trades.trades_for_records(), setups, fb
                ),
            )
            self._json(
                200,
                {
                    "families": fams,
                    # every running setup numbered by the same trust, with its family's number
                    "setups": statistics_api.memo(
                        f"setups-ranked:{fbt}",
                        lambda: setup_stats.setups_ranked(
                            setup_trades.trades_for_records(),
                            setups,
                            fams,
                            own=bool(fb),
                        ),
                    ),
                },
            )
        elif (
            parsed.path == "/api/reviews/setups"
        ):  # every setup's record, Backtest and the trader's
            self._json(
                200,
                {
                    "setups": reviews_api.reviews_call(
                        lambda _d: setup_trades.setup_records()
                    )
                },
            )
        elif parsed.path == "/api/reviews/similar":
            q = urllib.parse.parse_qs(parsed.query)
            self._json(
                200,
                reviews_api.reviews_call(
                    lambda _d: setup_trades.similar_trades((q.get("id") or [""])[0])
                ),
            )
        elif parsed.path == "/api/drawings":
            coin = (urllib.parse.parse_qs(parsed.query).get("coin") or [""])[0]
            self._json(
                200, {"coin": coin, "drawings": chart_drawings.load_drawings(coin)}
            )
        elif parsed.path == "/api/health":
            self._json(
                200,
                {
                    "ok": True,
                    "uptime": round(time.time() - shared.STARTED, 1),
                    "prod": shared.prod_enabled(),
                },
            )
        elif parsed.path == "/api/journal":
            try:
                entries = journal_api.load_journal()
            except (ValueError, OSError) as err:
                # Plain text on purpose: the page treats an answer it cannot parse as JSON as "could not load the journal".
                log.error("journal file cannot be read: %s", err)
                self._send(
                    500,
                    {
                        "Content-Type": "text/plain; charset=utf-8",
                        "Cache-Control": "no-store",
                    },
                    b"The journal file cannot be read. Fix or restore cockpit/data/journal.json (journal.json.bak is one step back).",
                )
                return
            self._json(200, {"entries": entries})
        elif parsed.path == "/api/version":
            self._json(200, static_files.code_version())
        elif parsed.path == "/api/reviews/trades":
            self._json_ready(200, *reviews_api.reviews_trades_answer())
        elif parsed.path == "/api/reviews/ground":
            self._json(200, reviews_api.ground_api("GET", None, {}))
        elif parsed.path == "/api/reviews/flags":
            self._json(200, reviews_api.flags_api())
        elif (
            parsed.path == "/api/backtest/trades/check"
        ):  # a system trade read again on the 1m candles
            fid = (urllib.parse.parse_qs(parsed.query).get("id") or [""])[0]
            self._json(200, setup_trades.check_backtest_trade(fid))
        elif (
            parsed.path == "/api/backtest/trades/one"
        ):  # one trade's whole record (a lean list's row, when it is opened)
            fid = (urllib.parse.parse_qs(parsed.query).get("id") or [""])[0]
            got = next(
                (
                    f
                    for f in reviews_api.reviews_call(backtest_store.backtest_trades)
                    if f.get("id") == fid
                ),
                None,
            )
            if got is None:
                raise HttpError(404, "not_found", "No such trade.")
            self._json(200, {"trade": got})
        elif parsed.path == "/api/backtest/trades":  # the Backtest list
            live = (urllib.parse.parse_qs(parsed.query).get("live") or [""])[0] == "1"
            if live and "brief=1" in (parsed.query or ""):
                notify.page_seen()  # a page is open, it rings itself (alerts.js), the server stays quiet
            if (
                live
                and shared.DETECTOR is not None
                and time.time() - live_runner._settled["at"] > 20
            ):
                live_runner.settle_live()  # what the page reads is ended where the stored minutes ended it
            q = urllib.parse.parse_qs(parsed.query)
            if (q.get("archived") or [""])[
                0
            ] == "1":  # the archived forward trades too, each marked (the Reviews page)
                items = [
                    dict(f, archived=True) if setup_trades.archived(f) else f
                    for f in reviews_api.reviews_call(backtest_store.backtest_trades)
                ]
            else:
                items = setup_trades.visible_backtest_trades()
            if live:
                # the detector's trades only (the page polls them every 30 seconds)
                items = [f for f in items if f.get("source") == "live"]
            # the account: every live trade's mark and the account's state (Live's panel and its path)
            bk = accounts_api.book_of(items)
            if bk["marks"]:
                items = [
                    dict(f, book=bk["marks"][f["id"]])
                    if f.get("id") in bk["marks"]
                    else f
                    for f in items
                ]
            if live:
                items = live_runner.watch_items(items)  # Closes today
            if (urllib.parse.parse_qs(parsed.query).get("brief") or [""])[0] == "1":
                # the tables need the position and the result, not the facts (a tenth of the bytes)
                keep = (
                    "id",
                    "coin",
                    "tf",
                    "side",
                    "kz",
                    "setup",
                    "orderAt",
                    "touchAt",
                    "entry",
                    "stop",
                    "target",
                    "result",
                    "source",
                    "status",
                    "live",
                    "plan",  # a forming trade's level and planned position
                    "tradeId",
                    "autoTaken",
                    "keptOut",
                    "formingSince",  # when its forming row first showed
                    "archived",
                    "book",  # in the account, or next
                    "shownLate",
                    "closes",  # the odds of closing today
                )
                items = [{k: f.get(k) for k in keep} for f in items]
            elif (q.get("lean") or [""])[0] == "1":
                # the trader: "production ready and fast in all aspects changing pages": the lists' load was 21 MB, nine
                # tenths of it the backtest's facts and study text, read only on the trade that is opened: a backtest row comes
                # without them (lean), its whole record from /api/backtest/trades/one when it is opened
                items = [
                    f
                    if f.get("source") == "live"
                    else dict(
                        {k: v for k, v in f.items() if k not in ("facts", "study")},
                        lean=True,
                    )
                    for f in items
                ]
            cur = bk["accounts"][-1]
            self._json(
                200,
                {
                    "trades": items,
                    "status": live_runner.live_status(),
                    "book": dict(
                        bk["state"],
                        # the account's path (its closed trades in order) and how many accounts came before it
                        path=[
                            [t.get("exitAt"), t.get("pnlPct")]
                            for t in cur["trades"]
                            if t.get("exitAt")
                        ],
                        accounts=len(bk["accounts"]),
                        passed=sum(
                            1 for a in bk["accounts"] if a["result"] == "passed"
                        ),
                        failed=sum(
                            1 for a in bk["accounts"] if a["result"] == "failed"
                        ),
                    ),
                },
            )
        elif parsed.path == "/api/tradingview/drawings":
            self._json(200, {"drawings": tv_bridge.load_tv_drawings()})
        elif parsed.path == "/api/statistics/trades":
            self._json(200, statistics_api.statistics_trades())
        elif parsed.path == "/api/data/export":
            body = json.dumps(settings_store.export_data(), indent=1).encode("utf-8")
            self._send(
                200,
                {
                    "Content-Type": "application/json",
                    "Content-Disposition": 'attachment; filename="nexus-cockpit-data.json"',
                    "Cache-Control": "no-store",
                },
                body,
            )
        elif parsed.path == "/api/dev/reload":
            self.serve_dev_reload()
        elif parsed.path == "/api/tradingview/health":
            self._json(200, tv_bridge.run_tv_bridge("health", {}))
        elif parsed.path.startswith("/screenshots/"):
            self.serve_screenshot(parsed.path)
        elif parsed.path.startswith("/api/"):
            self._json(404, {"error": "not found", "code": "not_found"})
        elif parsed.path in OLD_PAGES:
            # a page's address of before forwards to the page's own, with its query
            self._send(
                302,
                {
                    "Location": OLD_PAGES[parsed.path]
                    + ("?" + parsed.query if parsed.query else ""),
                    "Cache-Control": "no-store",
                },
            )
        elif (
            parsed.path
            in (
                # the desk: the Journal is home, the Chart, the Backtest, Settings
                "/journal",
                "/journal/closed",
                "/forward",
                "/reviews",
                "/statistics",
                "/improve",
                "/accounts",
                "/help",
                "/chart",
                "/backtest",
                "/settings",
            )
            or parsed.path.startswith("/settings/")
            or parsed.path.startswith("/help/")
            or parsed.path.startswith("/trade/")
            or parsed.path.startswith("/backtest/")
            or parsed.path.startswith("/forward/")
            or parsed.path == "/live"
            or parsed.path.startswith("/live/")  # a live trade's page
            or parsed.path.startswith(
                "/chart/"
            )  # the Chart at a coin, a timeframe and a replay moment
        ):
            # the desk's pages: the app
            self.serve_static("/index.html")
        elif parsed.path.startswith("/review/"):
            # a trade's address of before (/review/<trade id>, /review/new): the app, which writes it as /trade/<id>
            self.serve_static("/index.html")
        else:
            self.serve_static(parsed.path)

    def _post(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/journal":
            try:
                self.handle_journal_write()
            except HttpError:
                raise
            except Exception:  # noqa: BLE001 - logged in full, the page gets plain words
                log.exception("journal save failed")
                self._json(
                    500,
                    {
                        "error": "The trade could not be saved. The server log says why.",
                        "code": "save_failed",
                    },
                )
        elif parsed.path == "/api/alerts":
            self._json(200, {"alert": price_alerts.set_alert(self.read_json_body())})
        elif parsed.path == "/api/settings":
            self._json(
                200, {"settings": settings_store.set_settings(self.read_json_body())}
            )
        elif parsed.path == "/api/alerts/fired":
            self._json(200, {"alert": price_alerts.alert_fired(self.read_json_body())})
        elif parsed.path == "/api/alerts/delete":
            self._json(200, price_alerts.delete_alert(self.read_json_body()))
        elif parsed.path == "/api/drawings":
            d = self.read_json_body() or {}
            self._json(
                200,
                {
                    "ok": True,
                    "saved": chart_drawings.save_drawings(
                        d.get("coin"), d.get("drawings")
                    ),
                },
            )
        elif parsed.path == "/api/reviews/trades":
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        reviews_store.create, self.read_json_body()
                    )
                },
            )
        elif parsed.path == "/api/reviews/ground":
            self._json(200, reviews_api.ground_api("POST", self.read_json_body(), {}))
        elif parsed.path == "/api/reviews/ground/update":
            self._json(200, reviews_api.ground_api("UPDATE", self.read_json_body(), {}))
        elif parsed.path == "/api/data/delete":
            self._json(200, settings_store.delete_data(self.read_json_body()))
        elif parsed.path == "/api/data/fresh":  # Start fresh
            self._json(200, accounts_api.start_fresh(self.read_json_body()))
        elif parsed.path == "/api/reviews/trades/story":
            self._json(200, reviews_ask.tell_story(self.read_json_body()))
        elif parsed.path == "/api/reviews/trades/verdict":
            self._json(200, reviews_ask.propose_verdict(self.read_json_body()))
        elif (
            parsed.path == "/api/backtest/trades/import"
        ):  # the backtest's trades in one go, or the detector's run
            # four years of trades (about 16 MB), sent from this computer
            body = self.read_json_body(64 * 1024 * 1024) or {}
            items = body.get("trades")
            if (body.get("source") or "backtest") == "live" and isinstance(items, list):
                items = setup_trades.live_keep(items)
            self._json(
                200,
                reviews_api.reviews_call(
                    backtest_store.import_backtest_trades,
                    items,
                    body.get("source") or "backtest",
                ),
            )
        elif parsed.path == "/api/backtest/trades/take":
            body = self.read_json_body() or {}
            backtest_trade, trade = reviews_api.reviews_call(
                backtest_store.take_backtest_trade, body.get("id")
            )
            self._json(200, {"trade": backtest_trade, "review": trade})
        elif (
            parsed.path == "/api/reviews/reviewer/reset"
        ):  # the reviews deleted and done again
            self._json(200, reviews_auto.reset_claude_reviews())
        elif (
            parsed.path == "/api/backtest/trades/untake"
        ):  # out of review, the system's trade stays
            body = self.read_json_body() or {}
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        backtest_store.untake_backtest_trade, body.get("id")
                    )
                },
            )
        elif parsed.path == "/api/backtest/trades/dismiss":
            body = self.read_json_body() or {}
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        backtest_store.dismiss_backtest_trade,
                        body.get("id"),
                        body.get("why"),
                    )
                },
            )
        elif parsed.path == "/api/backtest/trades/reopen":
            body = self.read_json_body() or {}
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        backtest_store.reopen_backtest_trade, body.get("id")
                    )
                },
            )
        elif parsed.path == "/api/reviews/flags/check":
            self._json(200, reviews_ask.check_flag(self.read_json_body()))
        elif parsed.path == "/api/reviews/flags/fixed":
            self._json(200, reviews_api.set_flags_api(self.read_json_body(), "fixed"))
        elif parsed.path == "/api/reviews/flags/not-a-bug":
            self._json(
                200, reviews_api.set_flags_api(self.read_json_body(), "not a bug")
            )
        elif parsed.path == "/api/reviews/flags/open":
            self._json(200, reviews_api.set_flags_api(self.read_json_body(), "open"))
        elif parsed.path == "/api/reviews/trades/redo":
            self._json(200, reviews_ask.redo_review(self.read_json_body()))
        elif parsed.path == "/api/reviews/trades/redo/use":
            b = self.read_json_body() or {}
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        reviews_store.use_redo, b.get("id"), b.get("parts")
                    )
                },
            )
        elif parsed.path == "/api/reviews/trades/version/delete":
            b = self.read_json_body() or {}
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        reviews_store.drop_version, b.get("id"), b.get("n")
                    )
                },
            )
        elif parsed.path == "/api/reviews/trades/redo/dismiss":
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        reviews_store.drop_redo, (self.read_json_body() or {}).get("id")
                    )
                },
            )
        elif parsed.path == "/api/reviews/trades/restart":
            self._json(
                200,
                {
                    "trade": (
                        lambda b: reviews_api.reviews_call(
                            reviews_store.restart,
                            b.get("id"),
                            b.get("kind") or "review",
                        )
                    )(self.read_json_body() or {})
                },
            )
        elif parsed.path == "/api/reviews/trades/script":
            self._json(200, reviews_ask.draft_script(self.read_json_body()))
        elif parsed.path == "/api/reviews/trades/read":
            self._json(200, reviews_api.read_trade(self.read_json_body()))
        elif parsed.path == "/api/reviews/trades/lock":
            self._json(200, {"trade": reviews_api.lock_trade(self.read_json_body())})
        elif parsed.path == "/api/reviews/trades/purge":
            self._json(
                200,
                reviews_api.reviews_call(
                    reviews_store.purge, (self.read_json_body() or {}).get("id")
                ),
            )
        elif parsed.path in ("/api/reviews/trades/names", "/api/reviews/trades/why"):
            what = "names" if parsed.path.endswith("names") else "why"
            self._json(200, reviews_ask.suggest(self.read_json_body(), what))
        elif parsed.path in (
            "/api/reviews/trades/update",
            "/api/reviews/trades/restore",
        ):
            b = self.read_json_body() or {}
            if parsed.path.endswith("update"):
                reviews_api.check_order(b.get("id"), b.get("changes"))
                self._json(
                    200,
                    {
                        "trade": reviews_api.reviews_call(
                            reviews_store.update, b.get("id"), b.get("changes")
                        )
                    },
                )
            else:
                self._json(
                    200,
                    {
                        "trade": reviews_api.reviews_call(
                            reviews_store.restore, b.get("id")
                        )
                    },
                )
        elif parsed.path == "/api/reviews/phrase":
            self._json(200, reviews_ask.phrase(self.read_json_body()))
        elif parsed.path == "/api/reviews/stop":
            self._json(200, claude_runner.stop_claude(self.read_json_body()))
        elif parsed.path == "/api/reviews/trades/ask":
            self._json(
                200, {"trade": reviews_ask.ask_about_trade(self.read_json_body())}
            )
        elif parsed.path == "/api/tradingview/position":
            self.handle_tv_position()
        elif parsed.path == "/api/tradingview/remove":
            self.handle_tv_remove()
        elif parsed.path == "/api/tradingview/open":
            self.handle_tv_open()
        else:
            self._json(404, {"error": "not found", "code": "not_found"})

    def _delete(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/journal":
            self.handle_journal_delete()
        elif parsed.path == "/api/reviews/trades":
            q = urllib.parse.parse_qs(parsed.query)
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        reviews_store.delete, (q.get("id") or [""])[0]
                    )
                },
            )
        elif parsed.path == "/api/reviews/ground":
            self._json(
                200,
                reviews_api.ground_api(
                    "DELETE", None, urllib.parse.parse_qs(parsed.query)
                ),
            )
        else:
            self._json(404, {"error": "not found", "code": "not_found"})


class NexusServer(ThreadingHTTPServer):
    """One server per port. On Windows the default lets a second copy share a port silently and answer some requests
    with old code, so the port is taken exclusively and a second start fails with a clear message."""

    daemon_threads = True
    allow_reuse_address = os.name != "nt"

    def server_bind(self):
        if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class NexusServer6(NexusServer):
    """The same server on the IPv6 loopback. Windows resolves "localhost" to ::1 first; with the server on 127.0.0.1 only,
    every request from http://localhost:8000 waited about 200 ms for that try to fail before it fell back (measured: 3 ms on
    127.0.0.1 against 205 ms on localhost for the same answer). Loopback only, never every address: the Cockpit stays private."""

    address_family = socket.AF_INET6


def serve_ipv6_loopback(port, handler):
    """Answers on ::1 too, in a thread beside the main server; a machine without IPv6 simply goes on without it."""
    try:
        httpd6 = NexusServer6(("::1", port), handler)
    except OSError:
        return None
    threading.Thread(target=httpd6.serve_forever, daemon=True).start()
    return httpd6


def supervise_enabled():
    """The supervisor runs around a server started by hand in development: not in production, not when hot reload is off (the
    tests), not when asked not to (NEXUS_SUPERVISE=0), and never inside the child it started (NEXUS_CHILD)."""
    return (
        static_files.dev_reload_enabled()
        and os.environ.get("NEXUS_SUPERVISE", "1") != "0"
        and not os.environ.get("NEXUS_CHILD")
    )


class Supervisor:
    """Runs a command as a child and starts it again when a watched file changes. A change ends the child with its whole process
    tree (the map builder it spawned too, so no second builder writes the map) and starts the command again."""

    def __init__(self, cmd, watch_dirs, exts=(".py",), settle=0.3):
        self.cmd, self.dirs, self.exts, self.settle = (
            list(cmd),
            list(watch_dirs),
            tuple(exts),
            settle,
        )
        self.proc = None
        self.snap = self._snapshot()

    def _snapshot(self):
        snap = {}
        for base in self.dirs:
            for root, dirs, files in os.walk(base):
                dirs[:] = [d for d in dirs if not d.startswith((".", "__"))]
                for name in files:
                    if name.endswith(self.exts):
                        full = os.path.join(root, name)
                        try:
                            snap[full] = os.stat(full).st_mtime_ns
                        except OSError:
                            pass  # replaced while saving
        return snap

    def start(self):
        env = dict(os.environ, NEXUS_CHILD="1")
        self.proc = subprocess.Popen(self.cmd, env=env)
        return self.proc

    def stop(self):
        p = self.proc
        if p is None or p.poll() is not None:
            return
        if (
            os.name == "nt"
        ):  # the whole tree: terminate() alone would leave a map builder running
            subprocess.run(
                ["taskkill", "/pid", str(p.pid), "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            p.terminate()
        try:
            p.wait(timeout=10)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait(timeout=10)

    def check(self):
        """True when a watched file changed and the child was started again."""
        snap = self._snapshot()
        if snap == self.snap:
            return False
        # a save often writes twice, and a change of several files (a commit, a merge) arrives over seconds: wait until the
        # files are quiet for `settle`, so the server starts again once, on the whole change
        old, last = self.snap, snap
        while True:
            time.sleep(self.settle)
            now = self._snapshot()
            if now == last:
                break
            last = now
        self.snap = last
        changed = sorted(
            os.path.basename(f)
            for f in set(old) | set(self.snap)
            if old.get(f) != self.snap.get(f)
        )
        log.info(
            "%s changed: starting the server again",
            ", ".join(changed[:3])
            + (f" and {len(changed) - 3} more" if len(changed) > 3 else ""),
        )
        self.stop()
        self.start()
        return True

    def run(self, poll=1.0):
        """Watch until the child ends on its own (its exit code is returned) or Ctrl+C."""
        self.start()
        try:
            while True:
                code = self.proc.poll()
                if code is not None and not self.check():
                    if code not in (0, 1):
                        log.error("the server ended with exit code %s", code)
                    return code
                time.sleep(poll)
                self.check()
        except KeyboardInterrupt:
            self.stop()
            return 0


def short_path(p):
    """A path as the trader reads it: under the repo from the repo, under the local app data from %LOCALAPPDATA%."""
    p = os.path.normpath(p)
    repo = os.path.normpath(os.path.join(shared.COCKPIT_DIR, ".."))
    local = os.environ.get("LOCALAPPDATA")
    if p.lower().startswith(repo.lower() + os.sep):
        return os.path.relpath(p, repo)
    if local and p.lower().startswith(os.path.normpath(local).lower() + os.sep):
        return "%LOCALAPPDATA%" + p[len(os.path.normpath(local)) :]
    return p


def port_holder(port):
    """Who holds the port, in words: a Cockpit server answers /api/version (its pid and when it started)."""
    import urllib.request

    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/version", timeout=3
        ) as r:
            v = json.loads(r.read().decode("utf-8"))
    except Exception:  # noqa: BLE001 - another program, or nothing that answers
        return None
    when = (
        dt.datetime.fromtimestamp(v["started"] / 1000, console_log.BERLIN).strftime(
            "%H:%M"
        )
        if isinstance(v.get("started"), (int, float))
        else "earlier"
    )
    return (
        f"a Cockpit server already runs there (started {when} Berlin, in the background or in another terminal). "
        f"Open http://localhost:{port}, or stop it first: npm run background:off"
    )


def keep_awake(on=True):
    """2026-11-06: the detector and the alerts need a computer that is awake. While the server runs, Windows does not go to
    sleep by itself (the screen still turns off, closing the lid or the power button still sleep it). NEXUS_KEEP_AWAKE=0
    turns it off. Returns whether it is on."""
    if (
        os.name != "nt"
        or os.environ.get("NEXUS_KEEP_AWAKE") == "0"
        or os.environ.get("NEXUS_WARM") == "0"
    ):
        return False
    try:
        import ctypes

        flags = 0x80000000 | (
            0x00000001 if on else 0
        )  # ES_CONTINUOUS, ES_SYSTEM_REQUIRED
        return bool(ctypes.windll.kernel32.SetThreadExecutionState(flags)) and on
    except Exception:  # noqa: BLE001 - not on this Windows: the server runs as before
        return False


def start_rows(port, mode, warm, color, awake=False):
    """The banner's rows: where to open it, what runs, where the data and the log are."""
    restarts = (
        "restarts itself when cockpit/server changes"
        if os.environ.get("NEXUS_CHILD")
        else "no restart on change"
    )
    n = setup_trades.setups_count()
    paused = bool(settings_store.load_settings().get("paused"))
    if not warm:
        detector = "off (NEXUS_WARM=0: no history keeper, no detector)"
    elif os.environ.get("NEXUS_LIVE_DETECT", "1") == "0":
        detector = "off (NEXUS_LIVE_DETECT=0)"
    else:
        detector = (
            "paused, resume it on Live" if paused else "running every 5 minutes"
        ) + (f", {n} setup{'s' if n != 1 else ''}" if n else ", no setup yet")
    history = kraken_history.default_db()
    try:
        size = f", {os.path.getsize(history) / 1e9:.1f} GB"
    except OSError:
        size = ", not found"
    alerts = (
        "off (NEXUS_NOTIFY=0)"
        if os.environ.get("NEXUS_NOTIFY") == "0"
        else "Windows notifications when no page is open"
    )
    if os.environ.get("NEXUS_NTFY_TOPIC"):
        alerts += ", and ntfy to the phone"
    return [
        ("Local", f"http://localhost:{port}"),
        ("Mode", f"{mode}, {restarts}"),
        ("Detector", detector),
        ("Alerts", alerts),
        ("Journal", short_path(shared.JOURNAL_FILE)),
        ("History", short_path(history) + size),
        ("Log file", short_path(console_log.log_file()) + ", one a day, 14 days kept"),
        (
            "Sleep",
            "Windows stays awake while the server runs, NEXUS_KEEP_AWAKE=0 lets it sleep"
            if awake
            else "Windows may sleep as usual (the detector catches up on waking)",
        ),
        (
            "Tray",
            "the N icon beside the Windows clock: its colour is the detector's state, right click for its menu"
            if warm and os.name == "nt" and os.environ.get("NEXUS_TRAY") != "0"
            else "no icon",
        ),
        (
            "Colors",
            ("on" if color else "off")
            + ", NO_COLOR=1 turns them off, FORCE_COLOR=1 on",
        ),
        ("Stop", "Ctrl+C"),
    ]


def move_old_data():
    """The data folder's names of before (data/lab, findings.json) moved to today's, once, at the start. A move that
    fails leaves the data where it is: this run reads it there and the next start tries again."""
    use = reviews_files.move_old_data(
        shared.JOURNAL_DIR, lambda text, level="info": getattr(log, level)(text)
    )
    if use != shared.REVIEWS_DIR:
        shared.REVIEWS_DIR = use
        shared.EYES_DIR = os.path.join(use, "eyes")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Local server for the Nexus Cockpit.")
    parser.add_argument(
        "port",
        nargs="?",
        type=int,
        default=1111,
        help="port to listen on (default 1111)",
    )
    parser.add_argument(
        "--prod",
        action="store_true",
        help="serve the minified bundle in dist/ (npm run build)",
    )
    parser.add_argument(
        "--background",
        action="store_true",
        help="run with no console (pythonw, npm run background:on): the log in its file only. It starts itself again when "
        "cockpit/server changes, once the files are quiet for 5 seconds",
    )
    args = parser.parse_args(argv)
    shared.PORT = args.port
    os.environ["NEXUS_PORT"] = str(args.port)  # the alerts open this port's page
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")
    if args.prod:
        os.environ["NEXUS_PROD"] = "1"
    if supervise_enabled():
        # the watcher only says when it starts the server again: the server's own lines and its file come from the child
        # (in the background there is no console: the watcher's lines go to the file too)
        console_log.setup(to_file=bool(args.background))
        # the trader, 2026-11-12: the page must never sit on "the server is running older code": the background server
        # starts itself again too, once the changed files are quiet for 5 seconds (one restart for a whole commit)
        return Supervisor(
            [sys.executable, os.path.abspath(__file__)]
            + list(sys.argv[1:] if argv is None else argv),
            [shared.SERVER_DIR],
            settle=5.0 if args.background else 0.3,
        ).run()
    color = console_log.setup()
    os.makedirs(shared.JOURNAL_DIR, exist_ok=True)
    try:
        httpd = NexusServer(("127.0.0.1", args.port), AppHandler)
    except OSError as err:
        log.error(
            "cannot start on port %s: %s", args.port, port_holder(args.port) or err
        )
        console_log.flush()
        return 1
    # after the port is ours: a start that cannot run (another server holds the port) never moves the data under it
    move_old_data()
    awake = keep_awake()
    serve_ipv6_loopback(args.port, AppHandler)
    mode = (
        "production bundle"
        if static_files.static_root() == shared.DIST_DIR
        else "source files"
    )
    if shared.prod_enabled() and static_files.static_root() != shared.DIST_DIR:
        log.warning(
            "dist/ is missing, so the source files are served. Run npm run build first"
        )
    warm = os.environ.get("NEXUS_WARM", "1") != "0"
    if warm:
        threading.Thread(
            target=live_runner.background_work, daemon=True, name="background-work"
        ).start()
    # the rules setups' results under the trader's rule, worked out once (about 9 s for 41): now, not at the first page load
    threading.Thread(
        target=lambda: reviews_api.reviews_trades(), daemon=True, name="review-results"
    ).start()
    rows = start_rows(args.port, mode, warm, color, awake)
    log.debug(
        "started: " + ", ".join(f"{k} {v}" for k, v in rows)
    )  # the file's own record of the start
    console_log.banner(
        rows,
        took=time.time() - shared.STARTED,
        color=color,
    )

    def stop(*_):
        threading.Thread(
            target=httpd.shutdown, daemon=True
        ).start()  # shutdown must not run on the serving thread

    signal.signal(signal.SIGINT, stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, stop)
    try:
        httpd.serve_forever()
    finally:
        httpd.server_close()
    log.info("stopped")
    if awake:
        keep_awake(False)
    console_log.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
