#!/usr/bin/env python3
"""
Local server for the Nexus Cockpit.

It serves the page (cockpit/web) and the engine scripts it loads (cockpit/engine, under /engine/), and answers the
page's API: the candles, the trades, the reviews, the accounts, the settings and the alerts.

Run with:  python cockpit/server/server.py [port] [--prod]
Then open: http://localhost:1111

--prod serves the minified bundle in cockpit/dist/ (made by npm run build) and turns hot reload off.
Without dist/ it falls back to the source files.

This file is the entry point: the handler with its route table, and the start. Each area lives in its own module,
and none of them imports this one:
  shared.py          the paths, the detector, the notifier, the map, the port
  market_candles.py  the candle store and its reads
  settings_store.py  the settings, the trader's data         chart_drawings.py  the Chart page's drawings
  price_alerts.py    the price alerts                        drawing_templates.py  his own drawing templates
  static_files.py    the page's files, hot reload            claude_runner.py   one call of Claude
  trade_picture.py   what Claude is shown of a trade         reviews_api.py     the Reviews page's trades
  reviews_ask.py     the trader's questions to Claude
  setup_trades.py    the backtest and forward trades         statistics_api.py  the Statistics page's trades
  accounts_api.py    the Accounts page, the book             live_runner.py     Live, the detector's runner
  tray.py            the tray icon

Environment:
  NEXUS_JOURNAL_DIR      where the trader's data lives (default cockpit/data, tests use a temp folder)
  NEXUS_PROD             1 = same as --prod
  NEXUS_DEV_RELOAD       0 = hot reload off
"""

import argparse
import gzip
import json
import logging
import os
import re
import signal
import socket
import subprocess
import sys
import threading
import time
import zoneinfo

try:  # Windows has no time zone database of its own: the package tzdata brings it (requirements.txt)
    zoneinfo.ZoneInfo("Europe/Berlin")
except zoneinfo.ZoneInfoNotFoundError:
    sys.exit(
        "The Berlin time zone is missing on this computer. Install it with: python -m pip install -r requirements.txt"
    )

import clock
import urllib.parse
import datetime as dt
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import kraken_history
import setup_stats
import reviews_store
import backtest_store
import blind_days
import reviews_files
import notify
import console_log
import http_utils
import shared
import market_candles
import settings_store
import chart_drawings
import drawing_templates
import shown_charts
import price_alerts
import simulator_courses
import desk_mode
import day_playground
import static_files
import claude_runner
import reviews_api
import reviews_ask
import setup_trades
import statistics_api
import accounts_api
import live_runner
import live_choices
import first_load_state
import lab_answers
import lab_playground
import trials_api
import desk_backup
import status_api
from http_utils import HttpError
from power import keep_awake
import node_path

log = logging.getLogger("nexus")
SECURITY_HEADERS = {
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


# the page addresses of before. Since the Simulator is home (docs/simulator.md) the system pages live under
# /systems/<id>/, so each of these, and their trade pages, leads to the Simulator
OLD_PAGES = (
    "/live",
    "/forward",
    "/backtest",
    "/reviews",
    "/statistics",
    "/improve",
    "/accounts",
    "/stats",
    "/review",
)
OLD_PAGE_TREES = (
    "/live/",
    "/forward/",
    "/backtest/",
    "/trade/",
    "/review/",
    "/statistics/",
    "/accounts/",
    "/improve/",
    "/reviews/",
)
# a system's page: /systems/<a course's id> and what follows. /systems alone or with an id of another shape leads home.
SYSTEM_PAGE = re.compile(r"^/systems/c_[a-z0-9]{6,24}(/|$)")
# the names of the desk's pages: the first part of their address
PAGE_NAMES = ("simulator", "settings", "help", "chart", "systems")
# a system's own pages, the part after /systems/<id>/ (with the addresses of before that still lead to them)
SYSTEM_PAGE_NAMES = (
    "live",
    "forward",
    "backtest",
    "reviews",
    "statistics",
    "improve",
    "accounts",
    "trade",
    "stats",
    "review",
)
SYSTEM_PAGE_KNOWN = re.compile(
    r"^/systems/c_[a-z0-9]{6,24}/?($|(" + "|".join(SYSTEM_PAGE_NAMES) + r")(/|$))"
)


def _capitals(path):
    """The address with its names in small letters when one of them was written with capitals, else None. Only the
    names are lowered: a page's name, a system's id and its page's name, the parts of Settings and Help, a
    simulation's id and its day. A trade's id (its coin in capitals) and a coin on the Chart keep their letters."""
    parts = path.split("/")
    if len(parts) < 2:
        return None
    first = parts[1].lower()
    if first in ("settings", "help", "simulator"):
        to = path.lower()  # every part of these is a name in small letters
    elif first == "systems":
        to = "/".join(
            p.lower() if i <= 3 else p for i, p in enumerate(parts)
        )  # /systems/<id>/<page>, the rest kept
    elif first == "chart" or first in SYSTEM_PAGE_NAMES:
        to = (
            "/" + first + path[len(parts[1]) + 1 :]
        )  # the page's name only: a coin, a trade's id keep theirs
    else:
        return None
    return to if to != path else None


class AppHandler(
    static_files.StaticRoutes,
    market_candles.MarketRoutes,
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
        if self._is_v1():  # the API of version 1 answers every refusal as problem details, even one made before its route
            return self._send_problem(
                simulator_courses.Problem(
                    err.status, err.code.replace("_", "-"), err.message, err.message
                )
            )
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
        self._body_read = True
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
        self._body_read = False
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
        # a body no route read (an address of nothing, a refusal before the body) stays on the kept-alive connection and
        # would be read as the start of the next request, or Windows cuts the connection while the client still sends it.
        # It is read and dropped after the answer; too large to read, the connection closes (from simulator's 8d36edc)
        if not self._body_read and (
            self.headers.get("Content-Length") or "0"
        ).strip() not in ("", "0"):
            try:
                http_utils.read_body(self.headers, self.rfile)
            except (HttpError, OSError, ValueError):
                self.close_connection = True

    def end_headers(self):
        # the test world's mock clock rides on every response, so the page reads the same time as the server
        # (web/fake-clock.js). Outside the test world nothing is added
        if clock.mocked():
            self.send_header(
                "Set-Cookie",
                f"nexus_clock={os.environ.get('NEXUS_CLOCK', '').replace(',', '_')}; Path=/; SameSite=Strict",
            )
        super().end_headers()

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

    def do_PUT(self):
        self._dispatch(True, self._put)

    def do_PATCH(self):
        self._dispatch(True, self._put)  # the API answers it: not allowed

    def do_OPTIONS(self):
        self._dispatch(False, self._put)  # the API answers it: not allowed

    def send_error(self, code, message=None, explain=None):
        """A method no handler knows (FOO): the standard library's page, but the API's own shape on /api/v1."""
        if code == 501 and getattr(self, "path", None) and self._is_v1():
            return self._send_problem(
                simulator_courses.Problem(
                    501,
                    "method-not-known",
                    "Not a method of the API",
                    "The API takes GET, POST and PUT.",
                )
            )
        return super().send_error(code, message, explain)

    # ---- the API of version 1 (the Simulator's courses): answers and refusals in its own shapes (simulator_courses.py)

    def _is_v1(self):
        p = urllib.parse.urlparse(self.path).path
        return p == "/api/v1" or p.startswith("/api/v1/")

    def _send_problem(self, p):
        body = json.dumps(p.body()).encode()
        head = dict(
            p.headers,
            **{
                "Content-Type": "application/problem+json",
                "Cache-Control": "no-store",
                "Connection": "close",
            },
        )
        self.close_connection = True  # an unread body never confuses the next request
        self._send(p.status, head, body)

    def _v1(self, parsed):
        read = {"done": False}

        def body():
            read["done"] = True
            return self.read_json_body()

        try:
            status, head, payload = simulator_courses.handle(
                self.command,
                parsed.path,
                self.headers,
                body,
                parsed.query,
            )
        except HttpError:
            raise  # a body too large: _error answers it as a problem
        except Exception:  # noqa: BLE001 - the last line of defence, logged, answered in the API's shape
            log.exception("%s %s failed", self.command, self.path)
            return self._send_problem(
                simulator_courses.Problem(
                    500,
                    "internal",
                    "Something went wrong",
                    "The server could not answer. Nothing was written.",
                )
            )
        if isinstance(payload, simulator_courses.Problem):
            if not read["done"]:
                # a refusal before the body was read (an address of nothing): it is read first, or the connection is
                # cut while the client still sends it and the client sees no answer at all
                self._body_read = True
                try:
                    http_utils.read_body(self.headers, self.rfile)
                except HttpError:
                    pass  # too large to read: the connection closes after the answer, as before
            return self._send_problem(payload)
        self._send(
            status,
            dict(
                head,
                **{"Content-Type": "application/json", "Cache-Control": "no-store"},
            ),
            json.dumps(payload).encode(),
        )

    def _put(self):
        parsed = urllib.parse.urlparse(self.path)
        if self._is_v1():
            return self._v1(parsed)
        raise HttpError(
            405, "method_not_allowed", "PUT is only for the API of version 1."
        )

    # ---- routes

    def _get(self):
        parsed = urllib.parse.urlparse(self.path)
        if self._is_v1():
            return self._v1(parsed)
        if (
            parsed.path == "/api/clock"
        ):  # the one clock (clock.py): the time, its speed, whether it is a mock
            return self._json(200, clock.state())
        if parsed.path == "/api/candles":
            self.serve_candles(parsed)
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
        elif parsed.path == "/api/live/choices":  # his calls on the alerts, scored in R
            self._json(200, live_choices.answer())
        elif parsed.path == "/api/live/choices/record":  # the record shown on one alert
            q = urllib.parse.parse_qs(parsed.query)
            self._json(200, live_choices.record_of((q.get("id") or [""])[0]))
        elif (
            parsed.path == "/api/live/status"
        ):  # when the detector last ran, whether it is catching up
            self._json(200, live_runner.live_status())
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
            fams = statistics_api.memo(
                "families",
                lambda: setup_stats.families(setup_trades.trades_for_records(), setups),
            )
            self._json(
                200,
                {
                    "families": fams,
                    # every running setup numbered by the same trust, with its family's number
                    "setups": statistics_api.memo(
                        "setups-ranked",
                        lambda: setup_stats.setups_ranked(
                            setup_trades.trades_for_records(), setups, fams
                        ),
                    ),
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
        elif parsed.path == "/api/drawings/templates":
            self._json(200, drawing_templates.load())
        elif parsed.path == "/api/drawings":
            coin = (urllib.parse.parse_qs(parsed.query).get("coin") or [""])[0]
            self._json(
                200, {"coin": coin, "drawings": chart_drawings.load_drawings(coin)}
            )
        elif parsed.path == "/api/history/status":
            # how current the Kraken history is: the footer's line
            self._json(200, market_candles.history_status())
        elif parsed.path in (
            "/api/status",
            "/api/status/log",
        ):  # the desk's one status (block H)
            status_api.refuse_other_site(self.headers)
            self._json(
                200,
                status_api.build()
                if parsed.path == "/api/status"
                else status_api.log_tail(),
            )
        elif (
            parsed.path == "/api/status/backup"
        ):  # the Backups card of Settings: its facts, one a line
            status_api.refuse_other_site(self.headers)
            self._json(
                200,
                desk_backup.facts(clock.now_ms(), ready=status_api.desk_ready()),
            )
        elif parsed.path == "/api/version":
            self._json(200, static_files.code_version())
        elif (
            parsed.path == "/api/lab/sheet"
        ):  # a sheet the lab saved, for its quick pages
            q = urllib.parse.parse_qs(parsed.query)
            self._json(200, lab_answers.sheet_of((q.get("name") or [""])[0]))
        elif (
            parsed.path == "/api/lab/answers"
        ):  # the lab's quick pages: what the trader answered (LAB.md)
            q = urllib.parse.parse_qs(parsed.query)
            self._json(200, lab_answers.read((q.get("sheet") or [""])[0]))
        elif parsed.path.startswith(
            ("/api/lab/playground", "/api/lab/deck/")
        ):  # the lab's playground and its deck (cockpit/lab/PLAYGROUND.md)
            q = {k: v[0] for k, v in urllib.parse.parse_qs(parsed.query).items()}
            if parsed.path == "/api/lab/playground":
                self._json(200, lab_playground.cases(q))
            elif parsed.path == "/api/lab/playground/tries":
                self._json(200, lab_playground.tries(q.get("setup")))
            elif parsed.path == "/api/lab/deck/candles":
                self._json(200, lab_playground.deck_candles(q))
            elif parsed.path == "/api/lab/deck/answers":
                self._json(200, lab_playground.answers(q.get("sheet")))
            elif parsed.path == "/api/lab/deck/reveal":
                self._json(200, lab_playground.reveal(q.get("sheet"), q.get("n")))
            else:
                self._json(404, {"error": "not_found"})
        elif parsed.path in (
            "/api/playground/day",
            "/api/playground/candles",
            "/api/playground/drawings",
            "/api/playground/where",
        ):
            # the day playground: a blind day dealt, its candles and its drawings (day_playground.py, blind_days.py)
            status_api.refuse_other_site(self.headers)
            q = {k: v[0] for k, v in urllib.parse.parse_qs(parsed.query).items()}
            if parsed.path == "/api/playground/day":
                self._json(
                    200,
                    day_playground.day(q.get("go") or "random", q.get("id")),
                )
            elif parsed.path == "/api/playground/drawings":
                self._json(
                    200, day_playground.drawings(q.get("id"), q.get("see") == "1")
                )
            elif parsed.path == "/api/playground/where":
                self._json(200, day_playground.where())
            else:
                try:
                    frm, to = int(q.get("from") or ""), int(q.get("to") or "")
                except ValueError:
                    raise HttpError(
                        400, "bad_request", "from and to must be milliseconds."
                    ) from None
                self._json(200, blind_days.candles(q.get("id"), q.get("tf"), frm, to))
        elif parsed.path == "/play":
            # a random day of the playground on the chart, or the Trials page when no day can be dealt yet
            try:
                to = day_playground.day("random")["href"]
            except HttpError:
                to = "/trials"
            self._send(302, {"Location": to, "Cache-Control": "no-store"})
        elif (
            parsed.path.startswith("/chart/")
            and day_playground.is_old(parsed.path, parsed.query)
        ):  # a day's address of before it was blind named its market: the same day, under its id
            to = day_playground.old_address(parsed.path, parsed.query)
            self._send(302, {"Location": to, "Cache-Control": "no-store"})
        elif parsed.path.startswith("/chart/") and (
            to := day_playground.right_address(parsed.path, parsed.query)
        ):
            self._send(302, {"Location": to, "Cache-Control": "no-store"})
        elif parsed.path == "/api/trials" or parsed.path.startswith(
            "/api/trials/"
        ):  # the Trials page: a Blind Trial's folder, read only (trials_api.py)
            status_api.refuse_other_site(self.headers)
            q = {k: v[0] for k, v in urllib.parse.parse_qs(parsed.query).items()}
            parts = parsed.path.split("/")[3:]
            if parsed.path == "/api/trials":
                self._json(200, trials_api.trials())
            elif len(parts) == 1:
                self._json(200, trials_api.trial(parts[0]))
            elif len(parts) == 2 and parts[1] == "paths":
                self._json(200, trials_api.paths(parts[0], q.get("n")))
            else:
                self._json(404, {"error": "not found", "code": "not_found"})
        elif parsed.path == "/api/reviews/trades":
            self._json_ready(200, *reviews_api.reviews_trades_answer())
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
            ring = (urllib.parse.parse_qs(parsed.query).get("ring") or [""])[0]
            if live and ring:
                notify.page_seen(
                    ring
                )  # a visible page that rings (alerts.js): the computer stays quiet
            if (
                live
                and shared.DETECTOR is not None
                and clock.now_s() - live_runner._settled["at"] > 20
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
                    "keptOut",
                    "formingSince",  # when its forming row first showed
                    "archived",
                    "book",  # in the account, or next
                    "shownLate",
                    "stopEntry",  # a stop entry's order, so its alert and its note say a stop order (setups/near7)
                    "order",
                    "expiresAt",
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
            # the account of the first slot now (several at once: each slot is in bk["state"]["lanes"])
            cur = next(a for a in bk["accounts"] if a["id"] == bk["state"]["accountId"])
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
        elif parsed.path.startswith("/api/"):
            self._json(404, {"error": "not found", "code": "not_found"})
        elif _capitals(parsed.path):
            # a page's name in capitals is that page: only its first part is the page's name (a coin keeps its case)
            self._send(
                301,
                {
                    "Location": _capitals(parsed.path)
                    + ("?" + parsed.query if parsed.query else ""),
                    "Cache-Control": "no-store",
                },
            )
        elif parsed.path == "/desk.js":
            # the mode of the desk, read by index.html before its first paint (desk_mode.py)
            self._send(
                200,
                {
                    "Content-Type": "text/javascript; charset=utf-8",
                    "Cache-Control": "no-store",
                },
                desk_mode.script().encode("utf-8"),
            )
        elif desk_mode.on() and (
            desk_mode.home_of(parsed.path)
            or parsed.path.rstrip("/") in OLD_PAGES
            or parsed.path.startswith(OLD_PAGE_TREES)
            or (
                (parsed.path == "/systems" or parsed.path.startswith("/systems/"))
                and not SYSTEM_PAGE.match(parsed.path)
            )
        ):
            # the Simulator hidden: home and the addresses of before lead to the desk system's pages, with their query
            to = desk_mode.home_of(parsed.path) or (
                "/systems/" + desk_mode.DESK_ID + parsed.path
                if parsed.path.rstrip("/") in OLD_PAGES
                or parsed.path.startswith(OLD_PAGE_TREES)
                else desk_mode.HOME
            )
            self._send(
                302,
                {
                    "Location": to + ("?" + parsed.query if parsed.query else ""),
                    "Cache-Control": "no-store",
                },
            )
        elif (
            parsed.path.rstrip("/") in OLD_PAGES
            or parsed.path.startswith(OLD_PAGE_TREES)
            or (
                (parsed.path == "/systems" or parsed.path.startswith("/systems/"))
                and not SYSTEM_PAGE.match(parsed.path)
            )
        ):
            # a page's address of before leads to the Simulator, with its query
            self._send(
                302,
                {
                    "Location": "/simulator"
                    + ("?" + parsed.query if parsed.query else ""),
                    "Cache-Control": "no-store",
                },
            )
        elif (
            parsed.path
            in (
                # the desk: the Simulator is home, the Chart, Settings, Help
                "/simulator",
                "/search",  # the Search page (plan-additions A9)
                "/help",
                "/chart",
                "/settings",
                "/trials",  # the Trials page (trials_api.py)
            )
            or parsed.path.startswith("/trials/")  # one trial
            or parsed.path.startswith(
                "/systems/"
            )  # a graduated system's pages: Live, Backtest, Forward, Reviews, Statistics, Improve, Accounts
            or parsed.path.startswith("/settings/")
            or parsed.path.startswith("/help/")
            or parsed.path.startswith(
                "/simulator/"
            )  # a course's day: the app (simulator-view.js routes them)
            or parsed.path.startswith(
                "/chart/"
            )  # the Chart at a coin, a timeframe and a replay moment
        ):
            # the desk's pages: the app. A system's address with no page of its own is an address of nothing
            if parsed.path.startswith("/systems/") and not SYSTEM_PAGE_KNOWN.match(
                parsed.path
            ):
                self.serve_not_found_page()
            else:
                self.serve_static("/index.html")
        else:
            self.serve_static(parsed.path)

    def _post(self):
        parsed = urllib.parse.urlparse(self.path)
        if self._is_v1():
            return self._v1(parsed)
        if parsed.path == "/api/test-world/clock" and shared.TEST_WORLD:
            # the test world moves its clock: {"at": ms, "speed": n}. Unknown on any other server
            body = self.read_json_body() or {}
            try:
                return self._json(
                    200, clock.set(at=body.get("at"), speed=body.get("speed"))
                )
            except (TypeError, ValueError) as err:
                return self._json(400, {"error": str(err)})
        if (
            parsed.path == "/api/lab/answers"
        ):  # a lab quick page saves one answer of the trader (LAB.md)
            status_api.refuse_other_site(self.headers)
            return self._json(200, lab_answers.save(self.read_json_body()))
        if parsed.path == "/api/lab/playground/tries":  # a try named, its reason first
            status_api.refuse_other_site(self.headers)
            return self._json(200, lab_playground.name_try(self.read_json_body()))
        if (
            parsed.path == "/api/lab/deck/answer"
        ):  # his reading and his trade on a deck day
            status_api.refuse_other_site(self.headers)
            return self._json(200, lab_playground.save_answer(self.read_json_body()))
        if (
            parsed.path == "/api/playground/where"
        ):  # where he is on the day (day_playground.py)
            status_api.refuse_other_site(self.headers)
            return self._json(
                200, day_playground.set_where(self.read_json_body(), page=True)
            )
        if parsed.path == "/api/playground/seen":  # what the page has shown
            status_api.refuse_other_site(self.headers)
            return self._json(200, day_playground.set_seen(self.read_json_body()))
        if (
            parsed.path == "/api/playground/drawings"
        ):  # his own drawings of the day (day_playground.py)
            status_api.refuse_other_site(self.headers)
            return self._json(200, day_playground.save_mine(self.read_json_body()))
        if (
            parsed.path == "/api/playground/skill"
        ):  # Claude's drawings, kept as his or cleared (day_playground.py)
            status_api.refuse_other_site(self.headers)
            return self._json(200, day_playground.change_skill(self.read_json_body()))
        if (
            parsed.path == "/api/chart/shown"
        ):  # a chart shown to Claude (shown_charts.py)
            status_api.refuse_other_site(self.headers)
            return self._json(200, shown_charts.save(self.read_json_body()))
        trial_answer = re.fullmatch(
            r"/api/trials/([a-z0-9-]{1,48})/answer", parsed.path
        )
        if (
            trial_answer
        ):  # his yes or no on a trial's example (trials_api.py, through tools/trial.js)
            status_api.refuse_other_site(self.headers)
            return self._json(
                200, trials_api.answer(trial_answer.group(1), self.read_json_body())
            )
        if (
            parsed.path == "/api/live/choices/cancel"
        ):  # his word that he cancelled an order
            status_api.refuse_other_site(self.headers)
            return self._json(200, {"call": live_choices.cancel(self.read_json_body())})
        if parsed.path == "/api/live/choices":  # his take or skip of one alert
            status_api.refuse_other_site(self.headers)
            return self._json(200, {"call": live_choices.choose(self.read_json_body())})
        if parsed.path == "/api/alerts":
            self._json(200, {"alert": price_alerts.set_alert(self.read_json_body())})
        elif parsed.path == "/api/settings":
            self._json(
                200, {"settings": settings_store.set_settings(self.read_json_body())}
            )
        elif parsed.path == "/api/alerts/fired":
            self._json(200, {"alert": price_alerts.alert_fired(self.read_json_body())})
        elif parsed.path == "/api/alerts/delete":
            self._json(200, price_alerts.delete_alert(self.read_json_body()))
        elif (
            parsed.path == "/api/alerts/page"
        ):  # a page became hidden (or visible again)
            body = self.read_json_body() or {}
            page = body.get("page")
            if not isinstance(page, str) or not page:
                raise HttpError(400, "bad_request", "Send the page's id.")
            if body.get("visible") is True:
                notify.page_seen(page)
            else:
                notify.page_hidden(page)
            self._json(200, {"ok": True, "pageRings": notify.page_open()})
        elif (
            parsed.path == "/api/alerts/test"
        ):  # the test alert: every way, each answered sent or failed
            self._json(200, notify.send_test_alert())
        elif (
            parsed.path == "/api/status/backup"
        ):  # the status panel's Make a backup now
            status_api.refuse_other_site(self.headers)
            k = desk_backup.KEEPER
            if k is None:
                raise HttpError(
                    409,
                    "no_backup",
                    "This server makes no backups: only the desk on this computer does.",
                )
            if not status_api.desk_ready():
                raise HttpError(
                    409, "not_ready", "A backup is made when every market is ready."
                )
            k.ask()
            self._json(200, k.snapshot())
        elif parsed.path == "/api/history/first-load":  # the status panel's one button
            status_api.refuse_other_site(self.headers)
            body = self.read_json_body() or {}
            if not isinstance(body.get("pause"), bool):
                raise HttpError(400, "bad_request", "Send pause, true or false.")
            self._json(200, first_load_state.set_paused(body["pause"]))
        elif parsed.path == "/api/drawings/templates":
            self._json(200, drawing_templates.save(self.read_json_body()))
        elif parsed.path == "/api/drawings/templates/delete":
            self._json(200, drawing_templates.delete(self.read_json_body()))
        elif parsed.path == "/api/drawings/templates/restore":
            self._json(200, drawing_templates.restore(self.read_json_body()))
        elif parsed.path == "/api/drawings":
            d = self.read_json_body() or {}
            if "drawings" in d:  # the whole list
                n = chart_drawings.save_drawings(d.get("coin"), d.get("drawings"))
                return self._json(200, {"ok": True, "saved": n})
            got = chart_drawings.merge_drawings(
                d.get("coin"),
                d.get("put") or [],
                d.get("drop") or [],
                d.get("ages"),
                d.get("back"),
            )
            self._json(200, {"ok": True, **got})
        elif parsed.path == "/api/reviews/trades":
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        reviews_store.create, self.read_json_body()
                    )
                },
            )
        elif parsed.path == "/api/data/delete":
            self._json(200, settings_store.delete_data(self.read_json_body()))
        elif parsed.path == "/api/data/fresh":  # Start fresh
            self._json(200, accounts_api.start_fresh(self.read_json_body()))
        elif parsed.path == "/api/reviews/trades/story":
            self._json(200, reviews_ask.tell_story(self.read_json_body()))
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
        elif parsed.path == "/api/reviews/trades/names":
            self._json(200, reviews_ask.suggest(self.read_json_body()))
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
        else:
            self._json(404, {"error": "not found", "code": "not_found"})

    def _delete(self):
        parsed = urllib.parse.urlparse(self.path)
        if self._is_v1():
            return self._v1(parsed)
        if parsed.path == "/api/reviews/trades":
            q = urllib.parse.parse_qs(parsed.query)
            self._json(
                200,
                {
                    "trade": reviews_api.reviews_call(
                        reviews_store.delete, (q.get("id") or [""])[0]
                    )
                },
            )
        else:
            self._json(404, {"error": "not found", "code": "not_found"})


class NexusServer(ThreadingHTTPServer):
    """One server per port. On Windows the default lets a second copy share a port silently and answer some requests
    with old code, so the port is taken exclusively and a second start fails with a clear message."""

    daemon_threads = True
    allow_reuse_address = os.name != "nt"
    # the listen queue: Python's default of 5 made Windows refuse the chart's burst of answers while the server was busy
    # (2026-12-09, the walk of a fresh clone: 24 of 60 connections refused). test_server_http.ManyRequestsAtOnce
    request_queue_size = 128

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

    def __init__(self, cmd, watch_dirs, exts=(".py",), settle=0.3, trial=None):
        # trial: a command that says whether the changed code can start at all (exit code 0). While it cannot, the server
        # that runs goes on (22 Dec 2026: a file saved halfway through a change stopped the trader's desk, and it stayed down)
        self.trial = list(trial) if trial else None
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

    def cannot_start(self):
        """Why the changed code cannot start, in its last line, or None when it can."""
        if not self.trial:
            return None
        try:
            r = subprocess.run(
                self.trial,
                capture_output=True,
                text=True,
                timeout=60,
                env=dict(os.environ, NEXUS_CHILD="1"),
            )
        except (OSError, subprocess.TimeoutExpired) as err:
            return str(err)
        if r.returncode == 0:
            return None
        lines = [x for x in (r.stderr or "").splitlines() if x.strip()]
        return lines[-1].strip() if lines else f"exit code {r.returncode}"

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
        names = ", ".join(changed[:3]) + (
            f" and {len(changed) - 3} more" if len(changed) > 3 else ""
        )
        why = self.cannot_start()
        if why:
            log.error(
                "%s changed and cannot start (%s): the server goes on with the code it has, until the next change",
                names,
                why,
            )
            return False
        log.info("%s changed: starting the server again", names)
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


def node_line():
    """Block K: where node was found when the server started, or the fix (node_path.status)."""
    s = node_path.status()
    if not s["path"]:
        return "not found: " + s["fix"]
    return s["path"] + (f", {s['version']}" if s["version"] else "")


def start_rows(port, mode, warm, color, awake=False):
    """The banner's rows: where to open it, what runs, where the data and the log are."""
    restarts = (
        "restarts itself when cockpit/server changes"
        if os.environ.get("NEXUS_CHILD")
        else "no restart on change"
    )
    n = setup_trades.setups_count()
    paused = bool(settings_store.load_settings().get("paused"))
    # block E: the banner says where the history stands, in the words of the page's footer
    hist = market_candles.history_status()
    if not warm:
        detector = "off (NEXUS_WARM=0: no history keeper, no detector)"
    elif hist.get("state") in ("absent", "loading", "stopped"):
        detector = "nothing runs yet: it starts when the history is here"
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
        size = ""
    size += ". " + hist.get("text", "") if hist.get("text") else ""
    alerts = (
        "off (NEXUS_NOTIFY=0)"
        if os.environ.get("NEXUS_NOTIFY") == "0"
        else "Windows notifications when no visible page rings them"
    )
    if os.environ.get("NEXUS_NOTIFY") != "0":
        alerts += (
            ", and every alert to the phone by ntfy"
            if os.environ.get("NEXUS_NTFY_TOPIC")
            else ", no phone topic set so the phone gets nothing"
        )
    return [
        ("Local", f"http://localhost:{port}"),
        ("Mode", f"{mode}, {restarts}"),
        ("Detector", detector),
        ("Alerts", alerts),
        ("Data", short_path(shared.JOURNAL_DIR)),
        ("History", short_path(history) + size),
        ("Node", node_line()),
        ("Log file", short_path(console_log.log_file()) + ", one a day, 14 days kept"),
        (
            "Sleep",
            "Windows stays awake while the server runs, NEXUS_KEEP_AWAKE=0 lets it sleep"
            if awake
            else "Windows may sleep as usual (the detector catches up on waking)",
        ),
        (
            "Tray",
            "the icon beside the Windows clock: it shows the desk's status, click it for its menu"
            if warm and __import__("tray").enabled()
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
            trial=[
                sys.executable,
                "-c",
                f"import sys; sys.path.insert(0, {shared.SERVER_DIR!r}); import server",
            ],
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
    # node looked up once, at the start: every tool runs it by this full path
    if not node_path.look():
        log.error("the desk is stopped: %s", node_path.FIX)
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
    status_api.start_watch()  # the last break: from when to when, for the status and the welcome-back strip
    rows = start_rows(args.port, mode, warm, color, awake)
    log.debug(
        "started: " + ", ".join(f"{k} {v}" for k, v in rows)
    )  # the file's own record of the start
    console_log.banner(
        rows,
        took=clock.now_s() - shared.STARTED,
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
