"""A day nobody can name (the trader, 23 Dec 2026: "trial need to be blind both for me and you ... we shall only know a price
and time/day but no date and no market name for both machine and human").

Every day dealt gets a meaningless id. What it really is (market and date) stands in one place only, the sealed record
(<data>/playground/sealed.txt). Everything else, the address, the candles, the drawings, the pictures and what the skill's
command prints, uses the id and the shown day:

  time    moved back by a whole number of weeks into 1996 to 2005, where Berlin and New York kept the same clocks on every day
          around it (simulator_rounds.shifts). The weekday and every session's hour are true, the date is not.
  price   times one number, so the last price before the day started reads 100. A ratio, a gap and an R stay as they were.
  volume  times one number, so the usual 5 minute candle of the month before reads 100.
  left    the chart starts 52 weeks before the day for every market, so its length never says how old the market is, and the
          years a market is known by stay out of sight.
  right   and it ends 26 weeks after the day, for every day. Up to the present, the distance to the last candle was the date.

  school  a day dealt for Claude to look at in his Chrome wears one disguise more ("stretch"): every move is stretched or
          pressed until a usual day is 5 percent high to low, and half of the days stand upside down. Only calm days are
          dealt so. Claude named 5 of 21 stretched charts, all of a known shock (lab/school.py), and none of 40 calm ones.

The sealed record is packed, not encrypted: no search, listing or glance shows a name. Opening it takes a deliberate step.
A price history is public, and Claude knows most of it by its shape. The wall in tools/playground.py keeps that shape from
Claude, and docs/simulator.md says what was measured."""

import base64
import functools
import json
import math
import os
import secrets
import statistics
import threading
import zlib

import clock
import history_split
import readable_days
import shared
import simulator_blind as B
import simulator_rounds
from http_utils import HttpError

COIN = "BLIND"  # the market's name on every chart of such a day
LEFT = 52 * 7 * B.DAY  # how far left of the day the chart goes
RIGHT = (
    26 * 7 * B.DAY
)  # how far past it: the same for every day (23 Dec 2026: the way to the last candle told its date)
USUAL = 0.05  # a usual day of the school, high to low
_lock = threading.RLock()
_book = {"key": None, "rows": {}}


def path():
    return os.path.join(shared.JOURNAL_DIR, "playground", "sealed.txt")


def _pack(row):
    return base64.b64encode(zlib.compress(json.dumps(row).encode("utf-8"))).decode()


def _unpack(line):
    return json.loads(zlib.decompress(base64.b64decode(line)))


def rows():
    """{id: what it is}. Read again when the record changes. A line cut short is left out, never the others."""
    p = path()
    try:
        st = os.stat(p)
        key = (p, st.st_mtime_ns, st.st_size)
    except OSError:
        return {}
    with _lock:
        if _book["key"] != key:
            out = {}
            with open(p, encoding="ascii", errors="replace") as f:
                for line in f:
                    try:
                        r = _unpack(line)
                        out[r["id"]] = r
                    except (ValueError, KeyError, TypeError, zlib.error):
                        continue
            _book["key"], _book["rows"] = key, out
        return _book["rows"]


def one(day_id):
    r = rows().get(day_id) if isinstance(day_id, str) else None
    if not r:
        raise HttpError(404, "not_found", "That day is not there. Open a random day.")
    return r


def _seal(row):
    p = path()
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with _lock:
        cut_short = False
        if os.path.exists(p) and os.path.getsize(p):
            with open(p, "rb") as f:
                f.seek(-1, 2)
                cut_short = f.read(1) != b"\n"
        with open(p, "a", encoding="ascii", newline="\n") as f:
            f.write(("\n" if cut_short else "") + _pack(row) + "\n")
    return row


def _first_day(coin):
    """The market's first daily candle, or None."""
    now, step = clock.now_ms(), 4000 * B.DAY  # the store answers 5,000 at most
    for a in range(1262304000000, now, step):  # from 2010, before the first of them
        got = B.fetch(coin, "1d", a, min(now, a + step - B.DAY))
        if got:
            return int(got[0][0])
    return None


_firsts = {}


def first_date(coin):
    """The first date of a market that has its 52 weeks before it: a shorter chart would say it is a young one. None without
    a candle."""
    if coin not in _firsts:
        first = _first_day(coin)
        if first is None:
            return None
        _firsts[coin] = readable_days.date_of(first + LEFT + B.DAY)
    return _firsts[coin]


def disguise(coin, start, rnd=secrets):
    """The power every price of a school day is raised to, below 0 upside down. None for a day not calm: one of the 8 days
    before it, or of the days it is played into, moved more than twice the usual."""
    days = [r for r in B.fetch(coin, "1d", start - 29 * B.DAY, start + 6 * B.DAY) if r[3] > 0]  # fmt: skip
    if len(days) < 30:
        return None
    moves = [math.log(r[2] / r[3]) for r in days]
    before = [m for r, m in zip(days, moves) if r[0] + B.DAY <= start + B.DAY]
    usual = statistics.median(before)
    if not usual or max(moves[-14:]) > 2 * usual:
        return None
    return round(USUAL / usual, 4) * rnd.choice((1, -1))


def make(coin, date, how, cut=None, key=None, root=None, school=False, way=None):
    """A day sealed under a new id. None when it has no price before its start (nothing to count from). key: the same day of
    the same question again (an example of a trial) keeps its id. root: the day he came from by Previous or Next. cut: nothing at or after that true moment is ever sent. way: 1 or -1, the way up a school day must have."""
    with _lock:
        if key:
            for r in rows().values():
                if r.get("key") == key:
                    return r
        start = readable_days.midnight(date)
        stretch = disguise(coin, start) if school else None  # the quick question first
        if school and stretch is None:
            return None
        base = B.day_base(B.minutes(coin, start - B.DAY, start - B.M), start)
        if not base:
            return None
        if stretch and way:
            stretch = abs(stretch) * way
        month = B.fetch(coin, "5m", start - 16 * B.DAY, start - 5 * B.M)
        vols = [r[5] for r in month if len(r) > 5 and r[5]]
        choices = simulator_rounds.shifts(date) or simulator_rounds.shifts(date, 1, 1)
        row = {
            "id": secrets.token_hex(5),
            "coin": coin,
            "date": date,
            "shift": secrets.choice(choices),
            "base": base,
            "vol": statistics.median(vols) if vols else 1,
            "how": how,
            "at": clock.now_ms(),
        }
        if cut is not None:
            row["cut"] = cut
        for name, v in (("key", key), ("root", root), ("stretch", stretch)):
            if v:
                row[name] = v
        return _seal(row)


# ---- from what it is to what is shown, and back


def last_date():
    """The last date that can be dealt: its 26 weeks after end before the exam year starts, which nobody reads."""
    end = readable_days.midnight(history_split.exam_dates()[0])
    return readable_days.date_of(end - RIGHT - B.DAY)


def start(r):
    """The day's Berlin 00:00, as it is shown."""
    return readable_days.midnight(r["date"]) + r["shift"]


@functools.lru_cache(maxsize=65536)
def _six(v):
    """Six figures: finer than any tick matters, too coarse to read a market's own tick size off a price."""
    return float(f"{v:.6g}")


def price(r, p):
    if "stretch" in r:
        return _six(100.0 * (p / r["base"]) ** r["stretch"])
    return _six(p * 100.0 / r["base"])


def show(r, c):
    """A true candle as the day shows it."""
    v = c[5] if len(c) > 5 and c[5] else 0
    high, low = (3, 2) if r.get("stretch", 1) < 0 else (2, 3)
    return [
        c[0] + r["shift"],
        price(r, c[1]),
        price(r, c[high]),
        price(r, c[low]),
        price(r, c[4]),
        float(f"{v * 100.0 / r['vol']:.4g}"),
    ]


def drawing(r, d):
    """A drawing made on the true chart, as the day shows it (the days he watched before they were blind)."""
    d = simulator_rounds.moved_drawing(d, r["shift"])
    d["points"] = [{**p, "p": price(r, p["p"])} for p in d["points"]]
    if isinstance(d.get("seen"), (int, float)):
        d["seen"] += r["shift"]
    if isinstance(d.get("run"), dict):
        run = dict(d["run"])
        for k in ("from", "to", "last"):
            if isinstance(run.get(k), (int, float)):
                run[k] += r["shift"]
        for k in ("o", "c", "open", "close", "high", "low"):
            if isinstance(run.get(k), (int, float)):
                run[k] = price(r, run[k])
        d["run"] = run
    return d


def candles(day_id, tf, frm, to, until=None):
    """The day's candles of one timeframe with a shown open time in [frm, to]: [t, o, h, l, c, v]. until: as they stood at
    that shown moment, the open candle built from the minutes before it and nothing after."""
    import market_candles

    r = one(day_id)
    if tf not in B.TF_MS:
        raise HttpError(
            400, "bad_request", "A blind day has 1m to 1w. A month would name itself."
        )
    s, true_start = r["shift"], readable_days.midnight(r["date"])
    cut = min(r.get("cut") or true_start + RIGHT, true_start + RIGHT)
    if until is not None:
        cut = min(until - s, cut)
    left = B._week_start(true_start - LEFT)
    a, b = max(int(frm) - s, left), int(to) - s
    b = min(b, cut - 1)
    out = {"candles": [], "forming": None, "holes": []}
    if b < a:
        return {**out, "gone": int(to) - s < left}
    if tf == "1w":
        got = market_candles.long_candles(r["coin"], tf, a, b, allow_fetch=False)
        got = {**got, "candles": list(got.get("candles") or [])}
        if got.get("forming"):
            got["candles"].append(got["forming"])
    else:
        got = market_candles.candles().get(
            r["coin"], tf, a, b, with_forming=False, allow_fetch=False
        )
    true = got.get("candles") or []
    true = market_candles.cut_candles(r["coin"], tf, true, cut)
    out["candles"] = [show(r, c) for c in true]
    out["holes"] = [[x + s, y + s] for x, y in got.get("holes") or []]
    return {**out, "gone": bool(got.get("gone"))}


def tick(day_id):
    """The market's price step on the day's scale, for the strict player."""
    import position_result

    r = one(day_id)
    at = readable_days.midnight(r["date"])
    step = position_result.tick_of_rows(B.minutes(r["coin"], at - B.DAY, at - B.M))
    return (step or r["base"] * 1e-5) * 100.0 / r["base"] * abs(r.get("stretch", 1))
