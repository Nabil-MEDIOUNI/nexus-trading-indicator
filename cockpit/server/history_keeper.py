"""The keeper of the Kraken candle history (kraken_history.py): the thread that keeps every market's 1m candles current
while the server runs, and the lock that lets one server of this computer do that work."""

import os
import threading
import time

import line_state
import markets

from kraken_history import PAIRS, RateLimited


def take_lock(path):
    """An exclusive lock on a file, held as long as the returned file stays open (the system frees it when the process ends,
    however it ends), or None when another process holds it. The server that holds it does the background work of this
    computer: the keeper, the candle warmer and the map builder. Two servers each doing it wrote the same databases
    ("database is locked") and shared one Kraken limit ("Too many requests")."""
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


class Keeper(threading.Thread):
    """Keeps the history current while the server runs. Every cycle each coin gets the minutes closed since its coverage ends
    (Kraken's OHLC API, the last 12 hours). A coin that is further behind is filled from Kraken's trades in slices of
    `slice_calls` calls (about a minute each, one coin per cycle step), so the whole gap closes by itself while the app runs
    and no manual step is needed. A slice stops anywhere: the next one continues from the covered end."""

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
    ):
        super().__init__(daemon=True, name="kraken-history-keeper")
        # a market another writer loads (the first load, tools/first_load.py): left alone, one writer for each market
        self.skip = skip or (lambda coin: False)
        self.pause_between = (
            pause_between  # seconds between two spot coins (Kraken's public limit)
        )
        self.history = history
        self.coins = list(coins or PAIRS)
        self.cycle = cycle
        self.log = log or (lambda m: None)
        self.slice_calls = slice_calls
        self.fill = fill  # a fetch function for the trades (tests), else Kraken's
        self.ohlc = ohlc  # and for the OHLC rows
        # the check against Kraken's own candles (History.audit); with a fake trades fetch (a test) there is none to ask
        self.audit = audit or (history.audit if fill is None else None)
        self.fills_per_round = (
            1  # fill slices a round, so the coins that are current stay current
        )
        self.pause = pause
        self.behind = set()
        self.cool = 0  # seconds to wait after Kraken's rate limit: 30, 60, ... 600; 0 when all is well
        self.rounds = 0  # every 4th round one coin's last 72 hours are checked against Kraken's own candles (History.audit)
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def step(self, coin, fill=True):
        """One coin: top it up, or fill one slice when it is further behind than the API reaches. Returns what it did:
        "topped-up", "filled", or "waiting" (behind, and this round's fill slice went to another coin)."""
        if self.history.covered_until(coin) is None and not markets.is_futures_pair(
            PAIRS[coin]
        ):
            said = self.__dict__.setdefault("_said_new", set())
            if coin not in said:
                said.add(coin)
                self.log(
                    f"{coin}: no history yet, bring it in with: python cockpit/tools/kraken_history.py import {coin}, then fill {coin}"
                )
            return "waiting"
        got = self.history.top_up(coin, fetch=self.ohlc)
        if got is not None:
            self.behind.discard(coin)
            return "topped-up"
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
            fetch=self.fill,
            pause=self.pause,
            max_calls=self.slice_calls,
            log=lambda m: None,
        )
        self.history.rebuild_agg(coin, frm=before)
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
        now = int(time.time() * 1000)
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

    def worked(self):
        if self.cool:
            self.log(
                "Kraken answers again: the history keeper is back to once a minute"
            )
        self.cool = 0

    def one_round(self):
        """Every coin once: each topped up, and one fill slice a round for the coins further behind, taking turns. Returns
        [(coin, what it did)]. 2026-11-15, 73 markets: a round that filled every lagging coin took about an hour while new
        markets came in, and the current ones (BTC) were topped up once an hour."""
        n = len(self.coins)
        order = (
            self.coins[self.rounds % n :] + self.coins[: self.rounds % n] if n else []
        )
        fills, out = 0, []
        for coin in order:
            if self._halt.is_set():
                break
            if self.skip(coin):
                out.append((coin, "left"))  # the first load's: no call, no pause
                continue
            try:
                did = self.step(coin, fill=fills < self.fills_per_round)
                if did == "filled":
                    fills += 1
                if did in ("topped-up", "filled"):
                    line_state.ok()  # Kraken answered
                self.worked()
            except Exception as e:  # noqa: BLE001 - one coin never stops the others
                did = None
                if self.failed(coin, e):
                    out.append((coin, did))
                    self._halt.wait(self.cool)
                    break  # the rest of the round would only be refused too
            out.append((coin, did))
            # a futures market asks Kraken's futures host, which has its own limit: no pause needed for the spot one
            fut = markets.is_futures_pair(PAIRS.get(coin, ""))
            self._halt.wait(0.2 if did == "filled" or fut else self.pause_between)
        self.after_round()
        return out

    def run(self):
        try:  # a stop between a market's minutes and its higher candles: built first, from the minutes
            self.history.finish_pending(log=self.log)
        except Exception as e:  # noqa: BLE001 - the keeper still runs, and the next start tries again
            self.log(
                f"the higher candles a stop left out could not be built: {str(e)[:160]}"
            )
        while not self._halt.is_set():
            started = time.monotonic()
            try:
                self.one_round()
            except Exception as e:  # noqa: BLE001 - 2026-11-15: a round that failed killed the thread without a word
                self.log(
                    f"history keeper round failed: {str(e)[:160]}, trying again in a minute"
                )
                self._halt.wait(60)
                continue
            # while any coin is still behind, go straight on: the fill is the work, the cycle pause is for topping up
            if not self.behind:
                self._halt.wait(max(1.0, self.cycle - (time.monotonic() - started)))
