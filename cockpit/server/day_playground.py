"""The day playground (the trader, 21 Dec 2026): random days thrown at him on a near full screen chart. A day runs from 00:00
to 23:59 Berlin, he moves forward and back as he wishes, Reset takes him back to the first hour, and Previous and Next go to
the same market's neighbouring days. When he sees a pattern he knows, he marks the moment with a note. The marks are the
start of an idea (the skill's step 2), never a trade.

Only his 7 markets, only readable weekdays (80 percent of their 5 minute candles there), only days wholly inside the Study
weeks: the Check weeks and the exam year stay sealed for the years test. Every day dealt is logged as seen, so a later test
can leave it out.

  GET  /play                                     a random day: the chart's address of it (302)
  GET  /api/playground/day?go=random|prev|next&coin=&from=   {coin, date, weekday, href} of the day asked
  GET  /api/playground/marks?coin=&from=         his marks of that day
  POST /api/playground/marks {coin, from, moment, tf, note}  one mark saved
"""

import bisect
import datetime
import json
import os
import random
import threading

import clock
import history_split
import readable_days
import shared
import simulator_rounds
from http_utils import HttpError

MARKETS = (
    "BTC",
    "ETH",
    "SOL",
    "XRP",
    "DOGE",
    "ADA",
    "LTC",
)  # his 7 markets with no gaps
READABLE_PCT = 80
HOUR, MIN = 3600000, 60000
_lock = threading.Lock()
_cache = {"key": None, "pool": None}


def _dir():
    d = os.path.join(shared.JOURNAL_DIR, "playground")
    os.makedirs(d, exist_ok=True)
    return d


def _iso(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).strftime(
        "%Y-%m-%dT%H:%MZ"
    )


def pool():
    """{coin: [dates]}: the days each market can deal, sorted. Read again when the index changes."""
    path = simulator_rounds.INDEX()
    try:
        st = os.stat(path)
        key = (path, st.st_mtime_ns, st.st_size)
    except OSError:
        return {}
    with _lock:
        if _cache["key"] == key:
            return _cache["pool"]
        before = readable_days.date_of(history_split._ready()["exam_from"])
        got = readable_days.pool(path, MARKETS, READABLE_PCT, before, False)
        out = {
            c: [d for d in got.get(c, []) if simulator_rounds.in_study(d)]
            for c in MARKETS
        }
        _cache["key"], _cache["pool"] = key, out
        return out


def href(coin, date):
    """The chart's address of a day: the replay at 01:00, back to 00:00 at most, never past 23:59."""
    start = readable_days.midnight(date)
    last = readable_days.midnight(readable_days.next_date(date)) - MIN
    return f"/chart/{coin}/5m?at={_iso(start + HOUR)}&from={_iso(start)}&cut={_iso(last)}&play=1"


def _answer(coin, date, how):
    with open(os.path.join(_dir(), "days.jsonl"), "a", encoding="utf-8") as f:
        f.write(
            json.dumps({"at": clock.now_ms(), "coin": coin, "date": date, "how": how})
            + "\n"
        )
    wd = datetime.date.fromisoformat(date).strftime("%A")
    return {"coin": coin, "date": date, "weekday": wd, "href": href(coin, date)}


def _date_of_from(q):
    try:
        return readable_days.date_of(
            int(
                datetime.datetime.strptime(q, "%Y-%m-%dT%H:%MZ")
                .replace(tzinfo=datetime.timezone.utc)
                .timestamp()
                * 1000
            )
        )
    except (TypeError, ValueError):
        raise HttpError(
            400,
            "bad_request",
            "The day: its first minute, as the chart's address gives it.",
        ) from None


def day(go="random", coin=None, frm=None):
    """The day asked: a random one of every market, or the same market's previous or next day."""
    p = pool()
    if go == "random":
        pairs = [(c, d) for c in MARKETS for d in p.get(c, [])]
        if not pairs:
            raise HttpError(
                409,
                "no_day",
                "No day can be dealt yet. The days are counted once the history is in.",
            )
        c, d = random.SystemRandom().choice(pairs)
        return _answer(c, d, "random")
    if go not in ("prev", "next"):
        raise HttpError(400, "bad_request", "Go: random, prev or next.")
    if coin not in MARKETS:
        raise HttpError(
            400, "bad_request", "The market: one of " + ", ".join(MARKETS) + "."
        )
    date, days = _date_of_from(frm), p.get(coin, [])
    i = (
        bisect.bisect_left(days, date) - 1
        if go == "prev"
        else bisect.bisect_right(days, date)
    )
    if not 0 <= i < len(days):
        raise HttpError(
            409,
            "no_day",
            f"No {'earlier' if go == 'prev' else 'later'} day of {coin} in the Study weeks.",
        )
    return _answer(coin, days[i], go)


def marks(coin, frm):
    date = _date_of_from(frm)
    path = os.path.join(_dir(), "marks.jsonl")
    if not os.path.exists(path):
        return {"marks": []}
    with open(path, encoding="utf-8") as f:
        rows = [json.loads(x) for x in f if x.strip()]
    return {
        "marks": [m for m in rows if m.get("coin") == coin and m.get("date") == date]
    }


def save_mark(body):
    body = body if isinstance(body, dict) else {}
    coin, note, tf = (
        body.get("coin"),
        str(body.get("note") or "").strip(),
        str(body.get("tf") or ""),
    )
    if coin not in MARKETS:
        raise HttpError(
            400, "bad_request", "The market: one of " + ", ".join(MARKETS) + "."
        )
    date = _date_of_from(body.get("from"))
    moment = body.get("moment")
    start = readable_days.midnight(date)
    if not isinstance(moment, int) or not start <= moment < readable_days.midnight(
        readable_days.next_date(date)
    ):
        raise HttpError(
            400, "bad_request", "The moment: a minute of the day on the chart."
        )
    if len(note) > 2000:
        raise HttpError(400, "bad_request", "The note: 2,000 characters at most.")
    m = {
        "at": clock.now_ms(),
        "coin": coin,
        "date": date,
        "moment": moment,
        "tf": tf[:4],
        "note": note,
    }
    with open(os.path.join(_dir(), "marks.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(m) + "\n")
    return {"mark": m}
