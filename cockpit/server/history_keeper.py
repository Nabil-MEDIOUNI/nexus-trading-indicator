"""The keeper of the Kraken candle history (kraken_history.py): the thread that keeps every market's 1m candles current
while the server runs, and the lock that lets one server of this computer do that work.

After a break (PLATFORM-READY.md block G, 8 December 2026): candles first, and fast.
  * Kraken's clock decides. The offset to Kraken's Time is read at each start, each wake and each hour, and a minute is
    closed when Kraken's time has passed its end. A laptop clock 20 s ahead stores no open minute.
  * After a start or a wake the first round waits until Kraken answers once. While it does not, the keeper says whose
    problem it is: no internet on this laptop, Kraken silent, or Kraken in maintenance (its SystemStatus call).
  * A market whose candles end more than 12 hours back is not asked for Kraken's candles (they cannot reach it), and no
    pause follows a market that asked nothing.
  * His markets first: the markets with an open trade, then BTC, ETH and SOL, then the rest in turn.
  * Up to WORKERS markets side by side, one writer for each market, one call a second each.
  * Each market has its own state (current, or behind with the minute its candles reach), and the pace of the last ten
    minutes gives the time left (facts()).
  * Each piece ends whole or not at all: the minutes and their pending mark are stored in one transaction, and a stop in
    between is built at the next start (History.finish_pending)."""

import collections
import errno
import socket
import threading
import urllib.error

import clock
import desk_status
import line_state
import markets

import kraken_history as K
from kraken_history import PAIRS, RateLimited

MIN = K.MIN
REACH_MS = (
    12 * 3600000
)  # Kraken's 1m candles reach 720 minutes back: a market further behind is filled from its trades
WORKERS = 8  # markets side by side, as the first load (tools/first_load.py, Kraken allowed 8 pairs at once, 8 December)
FRONT = ("BTC", "ETH", "SOL")
CLOCK_EVERY_S = 3600.0  # Kraken's clock read again each hour
CURRENT_MS = 3 * MIN  # a market whose candles reach within 3 minutes of now is current
TICK_S = 15.0  # the watch on the clock: a jump of more than WAKE_S past a tick is a wake (the detector's rule)
WAKE_S = 60.0
LINE_WAIT_S = (
    5.0,
    60.0,
)  # waiting for the line: 5 s, then twice as long each time, a minute at most
LONG_BREAK_MS = (
    30 * 86400000
)  # months away: the map is built market by market with no cut, as the first load does it
PACE_WINDOW_S = 600.0  # the pace of the last ten minutes
ROUND_AFTER_MS = 2000  # a round starts this long after a minute closes on Kraken's clock (its last trades are in by then)
TRIES = 3  # a trades page tried 3 times before the keeper asks whose problem it is (8 in the commands)
KEEPER = None  # the keeper of this server once it runs: facts() reads it

OFFLINE_ERRNOS = {
    errno.ENETUNREACH,
    errno.EHOSTUNREACH,
    errno.ENETDOWN,
    10050,  # WSAENETDOWN
    10051,  # WSAENETUNREACH
    10065,  # WSAEHOSTUNREACH
}


def take_lock(path):
    """An exclusive lock on a file, held as long as the returned file stays open (the system frees it when the process ends,
    however it ends), or None when another process holds it. The server that holds it does the background work of this
    computer: the keeper, the candle warmer and the map builder. Two servers each doing it wrote the same databases
    ("database is locked") and shared one Kraken limit ("Too many requests")."""
    import os

    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    f = open(path, "a+b")
    try:
        if os.name == "nt":
            import msvcrt

            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    return f


def line_problem(e):
    """Whose problem a failed call is: "offline" (this laptop has no internet: no name found, no network), "kraken" (the
    line works and Kraken does not answer: refused, timed out, an error page, EService) or None (a market's own failure,
    such as an unknown pair). Kraken's rate limit is neither: the keeper slows down for it."""
    seen = set()
    while e is not None and id(e) not in seen:
        seen.add(id(e))
        if isinstance(e, RateLimited):
            return None
        if isinstance(e, socket.gaierror):
            return "offline"
        if isinstance(e, urllib.error.HTTPError):
            return "kraken" if e.code >= 500 else None
        if isinstance(e, urllib.error.URLError):
            r = e.reason
            if isinstance(r, BaseException):
                e = r
                continue
            return "kraken"
        if isinstance(e, OSError) and (
            e.errno in OFFLINE_ERRNOS or getattr(e, "winerror", None) in OFFLINE_ERRNOS
        ):
            return "offline"
        if isinstance(e, (TimeoutError, ConnectionError, OSError)):
            return "kraken"
        text = str(e)
        if "EService" in text or "could not be read" in text:
            nxt = e.__cause__ or e.__context__
            if nxt is not None and line_problem(nxt) == "offline":
                return "offline"
            return "kraken"
        e = e.__cause__ or e.__context__
    return None


class Pace:
    """The minutes still to fetch against the time, over the last ten minutes: how many hours of history an hour."""

    def __init__(self, window=PACE_WINDOW_S):
        self.window, self.samples = window, collections.deque()

    def add(self, t_s, left_ms):
        self.samples.append((t_s, left_ms))
        while len(self.samples) > 2 and self.samples[1][0] <= t_s - self.window:
            self.samples.popleft()

    def reset(self):
        self.samples.clear()

    def eta(self, now_s):
        """When the last market is current (ms), from the pace of the last ten minutes, or None while it is not measured."""
        if len(self.samples) < 2:
            return None
        (t0, a), (t1, b) = self.samples[0], self.samples[-1]
        if t1 - t0 < 60 or b >= a:
            return None
        per_s = (a - b) / (t1 - t0)
        return int((now_s + b / per_s) * 1000)


class Keeper(threading.Thread):
    """Keeps the history current while the server runs. Every round each market gets the minutes closed since its coverage
    ends (Kraken's 1m candles, the last 12 hours). A market further behind is filled from Kraken's trades in slices of
    `slice_calls` calls (about a minute each), up to `workers` markets side by side, so the whole gap closes by itself while
    the app runs. A slice stops anywhere: the next one continues from the covered end.

    wall: the laptop's clock in ms (clock.now_ms). kraken_time and kraken_status: Kraken's Time and SystemStatus. scale:
    the speed of a movable clock (tests): every wait is that many times shorter."""

    def __init__(
        self,
        history,
        coins=None,
        cycle=60.0,
        log=None,
        slice_calls=50,
        fill=None,
        pause=1.1,
        ohlc=None,
        audit=None,
        pause_between=1.1,
        skip=None,
        first=None,
        workers=WORKERS,
        wall=None,
        kraken_time=None,
        kraken_status=None,
        scale=1.0,
    ):
        super().__init__(daemon=True, name="kraken-history-keeper")
        # a market another writer loads (the first load, tools/first_load.py): left alone, one writer for each market
        self.skip = skip or (lambda coin: False)
        # the markets with an open trade (backtest_store.open_coins): asked first, before BTC, ETH and SOL
        self.first = first or (lambda: ())
        self.pause_between = pause_between  # seconds between two calls of one worker (Kraken's public limit)
        self.history = history
        self.coins = list(coins or PAIRS)
        self.cycle = cycle
        self.log = log or (lambda m: None)
        self.slice_calls = slice_calls
        self.fill = fill  # a fetch function for the trades (tests), else Kraken's
        self.ohlc = ohlc  # and for the OHLC rows
        # the check against Kraken's own candles (History.audit); with a fake trades fetch (a test) there is none to ask
        self.audit = audit or (history.audit if fill is None else None)
        self.workers = max(1, int(workers))
        # fill slices a round: one for each worker, so the markets that are current stay current
        self.fills_per_round = self.workers
        self.pause = pause
        self.wall = wall or clock.now_ms
        self.kraken_time = kraken_time or K.fetch_time
        self.kraken_status = kraken_status or K.fetch_status
        self.scale = float(scale) or 1.0
        self.behind = set()
        self.unreached = set()  # near enough for Kraken's candles, and they did not reach: filled from the trades
        self.cool = 0  # seconds to wait after Kraken's rate limit: 30, 60, ... 600; 0 when all is well
        self.rounds = 0  # every 4th round one coin's last 72 hours are checked against Kraken's own candles (History.audit)
        self.turn = 0  # where the next round's fills start among the markets that are not in front
        self.offset = 0  # Kraken's clock minus the laptop's, ms
        self.offset_at = None  # when it was read (the laptop's ms)
        self.line = {"state": "ok", "since": None, "kraken": None, "error": None}
        self.woke = None  # {"from", "to"} of the last wake the watch saw
        self.long_break = (
            False  # a break of months: the map waits, then is built market by market
        )
        self.map_full = []  # the markets whose map is built with no cut once they are current again
        self.catching = None  # since when markets are behind (ms), None while every market is current
        self.pace = Pace()
        self.calls = (
            0  # Kraken calls of the rounds (not the clock), for the tests and the log
        )
        self.line_down = (
            None  # (whose problem, the error) when the last round stopped on the line
        )
        self._halt = threading.Event()
        self._nudge = threading.Event()  # a wake or a stop ends a wait at once
        self._local = threading.local()

    # ---- waits and the clock
    def stop(self):
        self._halt.set()
        self._nudge.set()

    def wait(self, seconds):
        """A wait on the keeper's own time (a movable clock's `scale` shortens it). True when the keeper stops."""
        if seconds > 0:
            self._halt.wait(seconds / self.scale)
        return self._halt.is_set()

    def _pause(self, seconds):
        self.wait(seconds)

    def now_ms(self):
        """Kraken's time as this laptop knows it: its own clock and the offset read from Kraken. A minute is closed once
        this has passed its end."""
        return int(self.wall() + self.offset)

    def read_clock(self):
        """The offset to Kraken's Time: one call. Kraken gives whole seconds, and its answer was made at the latest when it
        arrived, so the offset is read on the early side: this clock is never ahead of Kraken's. Said once when the
        laptop's clock is more than 5 s off."""
        k = self.kraken_time()
        b = self.wall()
        off = int(k - b)
        if abs(off) > 5000 and (
            self.offset_at is None or abs(off - self.offset) > 5000
        ):
            side = "behind" if off > 0 else "ahead of"
            self.log(
                f"this laptop's clock is {abs(off) / 1000:.0f} s {side} Kraken's: Kraken's clock decides which minute is closed"
            )
        self.offset, self.offset_at = off, b
        return off

    def say_line(self, state, e=None):
        """The line's state: "ok", "offline" or "kraken" (with Kraken's own word when it gives one). Said once a change."""
        was = self.line
        now = self.wall()
        if state == "ok":
            if was["state"] != "ok":
                away = (now - (was["since"] or now)) / 60000
                self.log(
                    f"Kraken answers again after {away:.0f} min: the history keeper catches up"
                )
            self.line = {"state": "ok", "since": None, "kraken": None, "error": None}
            return self.line
        word = None
        if state == "kraken":
            try:
                word = self.kraken_status()
            except Exception:  # noqa: BLE001 - its status call fails too: Kraken does not answer
                word = None
        if was["state"] != state or was["kraken"] != word:
            since = was["since"] if was["state"] == state else now
            t = desk_status.when(since, now)
            if state == "offline":
                text = "this laptop has no internet"
            elif word == "maintenance":
                text = "Kraken is in maintenance"
            else:
                text = "Kraken does not answer"
            self.log(
                f"{text} since {t} Berlin: the history keeper waits for the line, nothing is lost"
                + (f" ({str(e)[:120]})" if e is not None else "")
            )
            self.line = {
                "state": state,
                "since": since,
                "kraken": word,
                "error": str(e)[:160] if e is not None else None,
            }
        return self.line

    def wait_line(self):
        """Until Kraken answers once (its Time call, which also reads the offset). True when it did, False on a stop."""
        wait = LINE_WAIT_S[0]
        while not self._halt.is_set():
            try:
                self.read_clock()
                self.say_line("ok")
                return True
            except Exception as e:  # noqa: BLE001 - the line or Kraken: said once, then waited for
                self.say_line(line_problem(e) or "kraken", e)
            if self.wait(wait):
                break
            wait = min(LINE_WAIT_S[1], wait * 2)
        return False

    def watch(self):
        """The watch on the clock: a jump of the laptop's clock well past its tick is a wake (a closed lid, a sleep)."""
        before = self.wall()
        while not self.wait(TICK_S):
            now = self.wall()
            if now - before > (TICK_S + WAKE_S) * 1000:
                self.woke = {"from": before, "to": now}
                self.log(
                    f"the computer was away {round((now - before) / 60000)} minutes: the history keeper waits for the "
                    "line, then catches up"
                )
                if now - before >= LONG_BREAK_MS:
                    self.long_break = True
                self._nudge.set()
            before = now

    # ---- one market
    def _fetchers(self, coin):
        """The calls of one market, counted for this worker: (its 1m candles, its trades or futures candles)."""
        loc = self._local

        def ohlc(*a, **k):
            loc.asked = getattr(loc, "asked", 0) + 1
            return (self.ohlc or K.fetch_ohlc)(*a, **k)

        if self.fill is not None:
            base = self.fill
        elif markets.is_futures_pair(PAIRS[coin]):

            def base(*a, **k):
                return K.fetch_futures(*a, sleep=self._pause, **k)
        else:

            def base(*a, **k):
                return K.fetch_trades(*a, tries=TRIES, sleep=self._pause, **k)

        def trades(*a, **k):
            loc.asked = getattr(loc, "asked", 0) + 1
            return base(*a, **k)

        return ohlc, trades

    def far(self, coin, now=None):
        """True when the market's candles end further back than Kraken's 1m candles reach (or it has none)."""
        cov = self.history.covered_until(coin)
        now = self.now_ms() if now is None else now
        return cov is None or cov < now - REACH_MS

    def step(self, coin, fill=True):
        """One coin: top it up, or fill one slice when it is further behind than the API reaches. Returns what it did:
        "topped-up", "filled", or "waiting" (behind, and this round's fill slices went to other markets: no call)."""
        cov = self.history.covered_until(coin)
        if cov is None and not markets.is_futures_pair(PAIRS[coin]):
            said = self.__dict__.setdefault("_said_new", set())
            if coin not in said:
                said.add(coin)
                self.log(
                    f"{coin}: no history yet, bring it in with: python cockpit/tools/kraken_history.py import {coin}, then fill {coin}"
                )
            return "waiting"
        now = self.now_ms()
        ohlc, trades = self._fetchers(coin)
        far = self.far(coin, now)
        if not far:
            got = self.history.top_up(coin, now_ms=now, fetch=ohlc)
            if got is not None:
                self.behind.discard(coin)
                self.unreached.discard(coin)
                return "topped-up"
            self.unreached.add(coin)  # near the edge of the window: its trades close it
        if not fill:
            self.behind.add(coin)
            return "waiting"
        if coin not in self.behind:
            self.log(
                f"{coin}: history ends more than 12 hours ago, filling it from Kraken's trades in the background"
            )
        self.behind.add(coin)
        before = self.history.covered_until(coin)
        self.history.fill_trades(
            coin,
            now_ms=now,
            fetch=trades,
            pause=self.pause,
            max_calls=self.slice_calls,
            log=lambda m: None,
            sleep=self._pause,
        )
        self.history.rebuild_agg(coin, frm=before)
        self.unreached.discard(coin)
        return "filled"

    def failed(self, coin, e):
        """What a failed step means: the seconds to wait before the next round. Kraken's rate limit is not a coin's failure:
        the round stops and the keeper waits, longer each time (30 s to 10 minutes), and says so once. Nothing is lost: the
        next top-up asks for every minute since the coin's coverage ends."""
        line_state.failed(
            e
        )  # the status's line to Kraken: no internet, or Kraken silent (block H)
        if isinstance(e, RateLimited):
            if not self.cool:
                self.log(
                    "Kraken's rate limit: the history keeper is slowing down until Kraken answers again (nothing is lost, "
                    "every minute since the last one stored is asked for again)"
                )
            self.cool = min(600, max(30, self.cool * 2))
            return self.cool
        self.log(f"{coin}: history update failed: {str(e)[:120]}")
        return 0

    def after_round(self):
        """Every 4th round one coin's last 72 hours are checked against Kraken's own hourly candles and repaired where they
        differ (History.audit), each coin in turn: about once an hour each. Not while a coin is being filled or Kraken limits."""
        self.rounds += 1
        # every round, each coin's higher timeframes of the last 3 days against the minutes under them, built again where
        # they are short (a hole the chart would show as complete)
        now = self.now_ms()
        for c in self.coins:
            if self.skip(c):
                continue
            try:
                tfs = ("5m", "15m", "1h", "4h", "1d") + (
                    ("1w", "1M") if self.rounds % 10 == 0 else ()
                )
                got = self.history.heal_agg(c, now - 3 * 24 * 3600000, now, tfs=tfs)
                if got:
                    self.log(
                        f"{c}: the {', '.join(got)} candles differed from their minutes, built again"
                    )
            except Exception as e:  # noqa: BLE001 - the next round tries again
                self.log(
                    f"{c}: the check of the higher timeframes failed: {str(e)[:120]}"
                )
        if self.behind or self.cool or self.rounds % 4 or not self.audit:
            return
        coin = self.coins[(self.rounds // 4) % len(self.coins)]
        if self.skip(coin):
            return
        try:
            self.audit(coin, log=self.log, pause=self.pause)
        except Exception as e:  # noqa: BLE001 - a check that fails is tried again at the coin's next turn
            if isinstance(e, RateLimited):
                self.failed(coin, e)

    def round_wait(self, started_ms, now_ms):
        """Seconds until the next round: a moment after the next minute closes on Kraken's clock, or at once when a minute
        closed since this round started. 2026-12-15, the lab's watch: a fixed minute after each round let the rounds drift
        across the minute. A 5m candle that closed just after its market was read waited a whole round, 44 to 70 s late."""
        step = max(1, int(self.cycle * 1000))
        at = now_ms // step * step + ROUND_AFTER_MS
        if at <= started_ms:  # the minute's round has run: the next minute's
            at += step
        return max(0.0, (at - now_ms) / 1000)

    def worked(self):
        if self.cool:
            self.log(
                "Kraken answers again: the history keeper is back to once a minute"
            )
        self.cool = 0

    # ---- one round
    def order(self):
        """His markets first: the markets with an open trade, then BTC, ETH and SOL, then the rest from this round's turn."""
        try:
            mine = [c for c in self.first() if c in self.coins]
        except Exception:  # noqa: BLE001 - the trades cannot be read: BTC, ETH and SOL still come first
            mine = []
        front = list(dict.fromkeys(mine + [c for c in FRONT if c in self.coins]))
        rest = [c for c in self.coins if c not in front]
        k = self.turn % len(rest) if rest else 0
        return front, rest[k:] + rest[:k]

    def one_round(self):
        """Every coin once, up to `workers` side by side: each topped up, and one fill slice for each worker among the
        markets further behind, his markets first and the rest taking turns. Returns [(coin, what it did)]: "left" for a
        market another writer loads, None for a failure, "not asked" when the round stopped before it."""
        front, rest = self.order()
        order = front + rest
        out = {}
        queue = collections.deque(c for c in order)
        fills = [self.fills_per_round]
        took = threading.Lock()
        stop = threading.Event()
        failures = []  # (coin, error)
        asked_n = [0]

        def worker():
            while not self._halt.is_set() and not stop.is_set():
                with took:
                    if not queue:
                        return
                    coin = queue.popleft()
                    if self.skip(coin):
                        out[coin] = "left"  # the first load's: no call, no pause
                        continue
                    need = coin in self.unreached or self.far(coin)
                    fill = need and fills[0] > 0
                    if fill:
                        fills[0] -= 1
                self._local.asked = 0
                try:
                    out[coin] = self.step(coin, fill=fill)
                    if out[coin] in ("topped-up", "filled"):
                        line_state.ok()  # Kraken answered (the status's line, block H)
                    self.worked()
                except Exception as e:  # noqa: BLE001 - one coin never stops the others
                    out[coin] = None
                    with took:
                        failures.append((coin, e))
                    if isinstance(e, RateLimited) or line_problem(e):
                        stop.set()  # the rest of the round would only be refused too
                n = self._local.asked
                with took:
                    asked_n[0] += n
                if n:  # one call a second each: no pause follows a market that asked nothing
                    self.wait(self.pause_between)

        n = min(self.workers, len(queue)) or 1
        threads = [
            threading.Thread(target=worker, daemon=True, name=f"keeper-{i}")
            for i in range(n)
        ]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.calls += asked_n[0]
        # the next round's fills start after the last market of the rest that filled this round
        filled = [i for i, c in enumerate(rest) if out.get(c) == "filled"]
        if filled and rest:
            self.turn = (self.turn + filled[-1] + 1) % len(rest)
        self.round_failed(failures, sum(1 for c in order if out.get(c) is not None))
        self.after_round()
        self.note_pace()
        return [(c, out.get(c, "not asked")) for c in order]

    def round_failed(self, failures, worked):
        """A failure is said once a round: the line or Kraken (one event, the keeper then waits for the line), the rate
        limit (the keeper slows down), a round where every call failed (one line), or each market's own failure."""
        self.line_down = None
        if not failures:
            return
        limited = [e for _, e in failures if isinstance(e, RateLimited)]
        if limited:
            self.failed(failures[0][0], limited[0])
            return
        line = [(line_problem(e), e) for _, e in failures if line_problem(e)]
        if line:
            self.line_down = line[0]
            self.say_line(*line[0])
            return
        if not worked and len(failures) > 1:
            self.log(
                f"every market's update failed this round ({len(failures)} markets): {str(failures[0][1])[:120]}"
            )
            return
        for coin, e in failures:
            self.failed(coin, e)

    # ---- what the status reads
    def left_ms(self, now=None):
        """The minutes still to fetch, in ms, summed over the markets that are behind."""
        now = self.now_ms() if now is None else now
        top = now // MIN * MIN
        left = 0
        for c in self.coins:
            if self.skip(c):
                continue
            cov = self.history.covered_until(c)
            if cov is not None and cov < top - CURRENT_MS:
                left += top - cov
        return left

    def note_pace(self):
        now = self.now_ms()
        left = self.left_ms(now)
        if left:
            if self.catching is None:
                self.catching = now
                self.pace.reset()
            self.pace.add(now / 1000, left)
        else:
            if self.catching is not None and self.long_break:
                self.map_full = [c for c in self.coins if not self.skip(c)]
                self.long_break = False
            self.catching = None
            self.pace.reset()

    def market_states(self, now=None):
        """Each market's own state: {"state": "current" | "behind" | "loading" | "absent", "reach": ms | None}."""
        now = self.now_ms() if now is None else now
        top = now // MIN * MIN
        out = {}
        for c in self.coins:
            cov = self.history.covered_until(c)
            if self.skip(c):
                st = "loading"
            elif cov is None:
                st = "absent"
            elif cov >= top - CURRENT_MS:
                st = "current"
            else:
                st = "behind"
            out[c] = {"state": st, "reach": cov}
        return out

    def facts(self):
        """What the keeper knows, for the one status (desk_status.headline's "line", "lineSince" and "history"), and more:
        Kraken's own word, the clock's offset, each market's state and the time left."""
        now = self.now_ms()
        states = self.market_states(now)
        behind = sorted(c for c, s in states.items() if s["state"] == "behind")
        return {
            "line": self.line["state"],
            "lineSince": self.line["since"],
            "kraken": {"status": self.line["kraken"], "error": self.line["error"]},
            "clock": {"offsetMs": self.offset, "readAt": self.offset_at},
            "history": {
                "state": "behind" if behind else "current",
                "behind": len(behind),
                "since": self.catching,
                "eta": self.pace.eta(now / 1000) if behind else None,
                "left": self.left_ms(now),
            },
            "markets": states,
            "woke": self.woke,
        }

    def map_waits(self):
        """True while a break of months is caught up: the map's small steps wait for the build with no cut."""
        return self.long_break

    def take_map_full(self):
        """The markets whose map is built market by market with no cut, once, after a break of months."""
        got, self.map_full = self.map_full, []
        return got

    # ---- the thread
    def run(self):
        """The keeper's thread. It is the server's keeper (facts) while it runs, and lets go when it ends (2026-12-08: a
        keeper that had ended stayed the one the status asked, with its history closed)."""
        global KEEPER
        KEEPER = self
        try:
            self._run()
        finally:
            if KEEPER is self:
                KEEPER = None

    def _run(self):
        try:  # a stop between a market's minutes and its higher candles: built first, from the minutes
            # never a market the first load has in hand: its pending mark is the job's, cleared by the job once its
            # minutes are in (2026-12-09: the keeper built BTC's while the job imported it, 50 s of a second writer)
            self.history.finish_pending(log=self.log, skip=self.skip)
        except Exception as e:  # noqa: BLE001 - the keeper still runs, and the next start tries again
            self.log(
                f"the higher candles a stop left out could not be built: {str(e)[:160]}"
            )
        if self._halt.is_set():
            return
        try:  # a server that starts after months away: the same as a wake after months
            now = self.wall()
            ends = [
                self.history.covered_until(c) for c in self.coins if not self.skip(c)
            ]
            if any(e is not None and now - e >= LONG_BREAK_MS for e in ends):
                self.long_break = True
        except Exception:  # noqa: BLE001 - the map then follows by its small steps
            pass
        threading.Thread(target=self.watch, daemon=True, name="keeper-watch").start()
        need_line = True  # a start: the first round waits until Kraken answers once
        while not self._halt.is_set():
            if self.woke is not None and self.woke.get("seen") is None:
                self.woke["seen"] = True
                need_line = True  # a wake: the same
            if (
                need_line
                or self.offset_at is None
                or self.wall() - self.offset_at >= CLOCK_EVERY_S * 1000
            ):
                if need_line:
                    if not self.wait_line():
                        break
                else:
                    try:
                        self.read_clock()
                    except Exception as e:  # noqa: BLE001 - the hour's read failed: the line is waited for
                        self.say_line(line_problem(e) or "kraken", e)
                        need_line = True
                        continue
                need_line = False
            self._nudge.clear()
            started = self.now_ms()
            try:
                self.one_round()
            except Exception as e:  # noqa: BLE001 - 2026-11-15: a round that failed killed the thread without a word
                self.log(
                    f"history keeper round failed: {str(e)[:160]}, trying again in a minute"
                )
                self.wait(60)
                continue
            if getattr(self, "line_down", None):
                need_line = True
                continue
            if self.cool:
                self._nudge.wait(self.cool / self.scale)
                continue
            # while any coin is still behind, go straight on: the fill is the work, the cycle pause is for topping up
            if not self.behind:
                self._nudge.wait(self.round_wait(started, self.now_ms()) / self.scale)


def facts():
    """The running keeper's facts (Keeper.facts), or None when this server keeps no history."""
    k = KEEPER
    return k.facts() if k is not None else None
