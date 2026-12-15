"""The lab's playground (research/lab/PLAYGROUND.md): what the page reads of the cases the lab built, and the anonymous deck.
Read only on the history and on the lab's files, but for the trader's named tries and his deck answers, which go to the
lab's folder of the data home, never to cockpit/data.

  GET  /api/lab/playground?setup=<s>&coin=<c>&before=<ms>    the cases of the setup before the Berlin date of `before`,
                                                              each marked mine when it is of `coin`. Never a market's name
                                                              or a date: a case carries a day key (for the range of luck),
                                                              and whether it is of the four recent years
  GET  /api/lab/playground?setup=<s>&deck=<sheet>&n=<n>       the same for a deck day: every case but the deck day's date,
                                                              mine when it is of the deck day's market. Only once its
                                                              answer is saved (the cone never shows before it)
  GET  /api/lab/playground/tries?setup=<s>                    the ledger's tries for the setup, and the tries named here
  POST /api/lab/playground/tries {setup, kind, what, reason}  one try named, with its reason, before its result is shown
  GET  /api/lab/deck/candles?sheet=&n=&tf=&from=&to=          a deck day's candles: the day's market, its clock shifted,
                                                              prices scaled, no volume, never a candle past the day's 23:59
  POST /api/lab/deck/answer {sheet, n, reading, choice, why, moment, seen}   his reading and his trade, or no trade
  GET  /api/lab/deck/answers?sheet=                           his answers of the deck, by day
  GET  /api/lab/deck/reveal?sheet=&n=                         once answered: what the lab read at the touch, and what each
                                                              trade of the menu did that day
"""

import datetime
import hashlib
import json
import os
import re
import secrets
import threading
from zoneinfo import ZoneInfo

import clock
from http_utils import HttpError

import lab_answers

M = 60000
DAY = 1440 * M
DECK_HISTORY = 182 * DAY
LISTING_GAP = 30 * DAY
ANSWER_WINDOW = (
    30 * M
)  # a deck day's answer: up to half an hour after the touch is known
TF_MS = {
    "1m": M,
    "5m": 5 * M,
    "15m": 15 * M,
    "1h": 60 * M,
    "4h": 240 * M,
    "1d": DAY,
    "1w": 7 * DAY,
}
SETUPS = ("early", "london", "late")
KINDS = ("split", "trade")
SPLIT_IDS = (
    "bias",
    "d1swing",
    "h4swing",
    "h1swing",
    "m5ema",
    "m15ema",
    "h1ema",
    "h4ema",
    "d1ema",
    "board",
    "htf",
    "prevDay",
    "at8",
)
RECENT_FROM = "2021-11-01"  # the four recent years (LAB.md, More words)
BERLIN = ZoneInfo("Europe/Berlin")
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LEDGER = os.path.join(REPO, "research", "ideas", "london", "LEDGER.md")
SHEET = re.compile(
    r"pg-deck-(early|london|late)"
)  # used with fullmatch: no trailing newline slips through
WHY_MAX = 2000
_LOCK = threading.Lock()
_cache = {}  # path -> (stamp, value)
# the day keys group one answer's cases by day (the range of luck draws whole days). A new salt for every answer: a key held
# over the server's life let a search over `before` find a deck case's date (2026-12-15, an adversarial test)


def _home():
    return os.path.dirname(
        lab_answers.ROOT
    )  # the lab's folder (a test moves lab_answers.ROOT)


def _read(path):
    """A JSON file of the lab, kept in memory until the file changes."""
    try:
        st = os.stat(path)
    except FileNotFoundError:
        return None
    stamp = (st.st_mtime_ns, st.st_size, st.st_ino)
    got = _cache.get(path)
    if got and got[0] == stamp:
        return got[1]
    with open(path, encoding="utf-8") as fh:
        value = json.load(fh)
    _cache[path] = (stamp, value)
    return value


def _setup(s):
    if s not in SETUPS:
        raise HttpError(400, "bad_request", "Send the setup: early, london or late.")
    return s


def _data(setup):
    d = _read(os.path.join(_home(), "playground", setup + ".json"))
    if d is None:
        raise HttpError(
            404, "not_found", "The lab has not built the playground's cases yet."
        )
    return d


def berlin_date(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, BERLIN).date().isoformat()


def _day_before(date):
    return (datetime.date.fromisoformat(date) - datetime.timedelta(days=1)).isoformat()


def _plain(c, mine, salt, trades=True):
    """A case as the page gets it: no market, no date, no name. Its trades only when they ended before the day on the
    screen began: a trade is held up to 24 hours after its 15:30, so a case of the day before plays into the morning on
    screen (2026-12-15, a fresh review)."""
    keep = {
        k: c[k]
        for k in (
            "weekend",
            "side",
            "tags",
            "touch",
            "ny",
            "end",
            "ref",
            "facts",
            "path",
            "raceLine",
            "raceStart",
            "normal",
            "level",
            "events",
            "plays",
            "before",
            "reach",
            "table",
        )
        if k in c
    }
    if not trades:
        keep.pop("plays", None)
    keep["mine"] = mine
    keep["recent"] = c["date"] >= RECENT_FROM
    keep["day"] = hashlib.sha256((salt + c["date"]).encode()).hexdigest()[:12]
    return keep


def cases(query):
    setup = _setup(query.get("setup"))
    d = _data(setup)
    if query.get("deck"):
        day = _deck_day(query.get("deck"), query.get("n"))
        if not _answered(query.get("deck"), day["n"]):
            raise HttpError(
                403, "not_yet", "The cases of this day show once your answer is saved."
            )
        if setup != SHEET.fullmatch(query["deck"]).group(1):
            raise HttpError(400, "bad_request", "The deck is of another setup.")
        # never this market's count: it would name the market (a fresh review: London's counts per market are nearly unique).
        # Never a date of a deck day not yet answered: its case would be its outcome before he plays it, found by its Asia
        # range (an adversarial test matched 30 days of 40). In no order: the builder's order runs by market and by date
        deck = _read(os.path.join(_home(), "playground", f"deck-{setup}.json")) or {
            "days": []
        }
        done = answers(query["deck"])["answers"]
        closed = {x["date"] for x in deck["days"] if f"d{x['n']}" not in done} | {
            day["date"]
        }
        salt = secrets.token_hex(8)
        out = [_plain(c, False, salt) for c in d["cases"] if c["date"] not in closed]
        secrets.SystemRandom().shuffle(out)
    else:
        try:
            before = int(query.get("before"))
            if (
                not 0 < before < 4102444800000
            ):  # 2100: a moment of a chart, never a number that breaks the clock
                raise ValueError
        except (TypeError, ValueError):
            raise HttpError(
                400, "bad_request", "Send before: the chart's moment in milliseconds."
            ) from None
        until, coin = berlin_date(before), query.get("coin") or ""
        last = _day_before(until)
        salt = secrets.token_hex(8)
        out = [
            _plain(c, c["coin"] == coin, salt, c["date"] < last)
            for c in d["cases"]
            if c["date"] < until
        ]
    stamp = {
        k: d["stamp"][k]
        for k in (
            "made",
            "commit",
            "seed",
            "plays",
            "codes",
            "distance",
            "menu",
            "orderInMinutes",
            "maxStop",
        )
    }
    stamp["markets"] = len(d["stamp"]["markets"])
    return {"setup": setup, "stamp": stamp, "cases": out}


# ---- the tries: the ledger's lines for a setup, and those named here
_LEDGER_ROWS = {"key": None, "rows": []}


def _ledger_rows():
    """The ledger's lines, kept until the file changes (its time and size)."""
    try:
        st = os.stat(LEDGER)
    except FileNotFoundError:
        return []
    key = (st.st_mtime_ns, st.st_size)
    if _LEDGER_ROWS["key"] != key:
        with open(LEDGER, encoding="utf-8") as fh:
            _LEDGER_ROWS["rows"] = [
                x for x in fh.read().splitlines() if re.match(r"^\| \d+ \|", x)
            ]
        _LEDGER_ROWS["key"] = key
    return _LEDGER_ROWS["rows"]


def _ledger_count(setup):
    """The ledger's tries that read the setup: every line of its table, but a line for another setup only."""
    rows = _ledger_rows()
    names = {"early": "Early Sweep", "london": "London Sweep", "late": "Late Sweep"}
    other = [v for k, v in names.items() if k != setup]
    return sum(1 for r in rows if not any(f"{o} only" in r for o in other))


def _tries_file():
    return os.path.join(_home(), "playground", "tries.json")


def tries(setup):
    setup = _setup(setup)
    named = (_read(_tries_file()) or {}).get("tries", [])
    d = _read(os.path.join(_home(), "playground", setup + ".json")) or {"stamp": {}}
    return {
        "setup": setup,
        "ledger": _ledger_count(setup),
        "named": [t for t in named if t["setup"] == setup],
        "limit": 20,
        "menu": d["stamp"].get(
            "menu"
        ),  # the menu in the builder's words, for the page's pickers
        "plays": d["stamp"].get("plays"),
    }


# each split's number of groups (lab-playground.js SPLITS): a mix names the group read, by its place in the list
SPLIT_GROUPS = {
    "bias": 3,
    "d1swing": 2,
    "h4swing": 2,
    "h1swing": 2,
    "m5ema": 3,
    "m15ema": 3,
    "h1ema": 3,
    "h4ema": 3,
    "d1ema": 3,
    "board": 2,
    "htf": 2,
    "prevDay": 6,
    "at8": 2,
}
TOOL_IDS = ("close5", "choch5", "choch15", "brk5", "gapBack", "gapOn", "other")
_MIX_PART = re.compile(
    r"cell:(1d|4h|1h|15m|5m)\.(internal|swing|ema)=[wan]|split:([a-zA-Z0-9]{2,12})=([0-9])|tool:([a-zA-Z0-9]{2,12}):[01]"
)


def _is_mix(what, setup):
    """Two conditions or more read together in the playground: its Nexus table's cells, at most one split with its group
    and at most one tool with its state, sorted, each once (2026-12-15, a fresh review: any name was counted)."""
    if not what.startswith("mix:") or len(what) > 300:
        return False
    parts = what[4:].split("|")
    if not (2 <= len(parts) <= 17 and parts == sorted(set(parts))):
        return False
    splits = tools = 0
    for p in parts:
        m = _MIX_PART.fullmatch(p)
        if not m:
            return False
        if m.group(3) is not None:
            splits += 1
            n = SPLIT_GROUPS.get(m.group(3))
            if (
                n is None
                or int(m.group(4)) >= n
                or (m.group(3) == "at8" and setup != "early")
            ):
                return False
        if m.group(5) is not None:
            tools += 1
            if m.group(5) not in TOOL_IDS:
                return False
    return splits <= 1 and tools <= 1


def name_try(body):
    body = body if isinstance(body, dict) else {}
    setup = _setup(body.get("setup"))
    if body.get("kind") not in KINDS:
        raise HttpError(400, "bad_request", "Send the kind: split or trade.")
    what, reason = body.get("what"), body.get("reason")
    # a try is a mix of the menu (a trade) or a split of the playground: never a made up name counted toward the 20
    ok = _data(setup)["stamp"]["plays"] if body["kind"] == "trade" else SPLIT_IDS
    if not isinstance(what, str) or (
        what not in ok and not (body["kind"] == "split" and _is_mix(what, setup))
    ):
        raise HttpError(
            400,
            "bad_request",
            "Say what the try is: a mix of the menu, or a split of the playground.",
        )
    if not isinstance(reason, str) or len(reason.strip()) < 3 or len(reason) > WHY_MAX:
        raise HttpError(
            400, "bad_request", "Write your reason first, in a few words of your own."
        )
    with _LOCK:
        f = _tries_file()
        all_ = (_read(f) or {}).get("tries", [])
        if any(t["setup"] == setup and t["what"] == what for t in all_):
            return tries(setup)  # named once: the same try is not counted twice
        all_ = all_ + [
            {
                "setup": setup,
                "kind": body["kind"],
                "what": what,
                "reason": reason.strip(),
                "at": clock.now_ms(),
            }
        ]
        os.makedirs(os.path.dirname(f), exist_ok=True)
        tmp = f + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({"tries": all_}, fh, indent=1)
        os.replace(tmp, f)
    return tries(setup)


# ---- the deck
def _deck_day(sheet, n):
    m = SHEET.fullmatch(sheet or "")
    if not m:
        raise HttpError(400, "bad_request", "Send the deck's sheet.")
    try:
        n = int(n)
    except (TypeError, ValueError):
        raise HttpError(400, "bad_request", "Send the day's number.") from None
    deck = _read(os.path.join(_home(), "playground", f"deck-{m.group(1)}.json"))
    if deck is None:
        raise HttpError(404, "not_found", "The lab has not dealt this deck yet.")
    day = next((x for x in deck["days"] if x["n"] == n), None)
    if day is None:
        raise HttpError(404, "not_found", "The deck has no such day.")
    return dict(day, setup=m.group(1))


def _answers_file(sheet):
    return os.path.join(lab_answers.ROOT, sheet + ".json")


def answers(sheet):
    if not SHEET.fullmatch(sheet or ""):
        raise HttpError(400, "bad_request", "Send the deck's sheet.")
    return {
        "sheet": sheet,
        "answers": (_read(_answers_file(sheet)) or {}).get("answers", {}),
    }


def _answered(sheet, n):
    return f"d{n}" in answers(sheet)["answers"]


READINGS = {
    "bias": ("with", "against", "mixed"),
    "d1ema": (1, 0, -1),
    "h4swing": (1, -1),
    "h1swing": (1, -1),
    "level": ("yes", "no"),
}


def save_answer(body):
    body = body if isinstance(body, dict) else {}
    sheet = body.get("sheet")
    day = _deck_day(sheet, body.get("n"))
    reading = body.get("reading") or {}
    if not isinstance(reading, dict) or any(
        k not in READINGS or isinstance(v, bool) or v not in READINGS[k]
        for k, v in reading.items()
    ):
        raise HttpError(400, "bad_request", "Send your reading of the chart's tools.")
    choice = body.get("choice")
    if choice is not None:
        d = _data(day["setup"])
        key = (
            f"{choice.get('story')}.{choice.get('entry')}.{choice.get('stop')}.{choice.get('target')}"
            if isinstance(choice, dict)
            else ""
        )
        if key not in d["stamp"]["plays"]:
            raise HttpError(
                400,
                "bad_request",
                "Pick the story, the entry, the stop and the target from the menu.",
            )
        choice = {k: choice[k] for k in ("story", "entry", "stop", "target")}
    case = next((x for x in _data(day["setup"])["cases"] if x["id"] == day["id"]), None)
    m = body.get("moment")
    if not isinstance(m, int) or isinstance(m, bool):
        raise HttpError(400, "bad_request", "Send the replay's moment.")
    if case is not None and m - day["shift"] > case["start"] + ANSWER_WINDOW:
        raise HttpError(
            409,
            "late",
            "Your answer is taken up to half an hour after the touch. Play back to then to answer.",
        )
    why = body.get("why") if isinstance(body.get("why"), str) else ""
    if len(why) > WHY_MAX:
        raise HttpError(
            400, "bad_request", f"Say why in {WHY_MAX} characters or fewer."
        )
    with _LOCK:
        f = _answers_file(sheet)
        all_ = dict((_read(f) or {}).get("answers", {}))
        now = {
            "answer": "trade" if choice else "no trade",
            "reading": reading,
            "choice": choice,
            "why": why.strip(),
            "at": clock.now_ms(),
        }
        for k in ("moment", "seen"):
            v = body.get(k)
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                now[k] = int(v)
        # the first answer is the record: once saved, the day's result is shown, and a second answer would be read after it
        if all_.get(f"d{day['n']}"):
            raise HttpError(
                409,
                "answered",
                "This day is answered already. Your first answer is your record.",
            )
        all_[f"d{day['n']}"] = now
        os.makedirs(os.path.dirname(f), exist_ok=True)
        tmp = f + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({"sheet": sheet, "answers": all_}, fh, indent=1)
        os.replace(tmp, f)
    return answers(sheet)


def reveal(sheet, n):
    day = _deck_day(sheet, n)
    if not _answered(sheet, day["n"]):
        raise HttpError(403, "not_yet", "The day shows once your answer is saved.")
    c = next((x for x in _data(day["setup"])["cases"] if x["id"] == day["id"]), None)
    if c is None:
        raise HttpError(
            404, "not_found", "The case of this day is not in the cases built."
        )
    return {
        "n": day["n"],
        "facts": c["facts"],
        "side": c["side"],
        "raceLine": c["raceLine"],
        "raceStart": c["raceStart"],
        "events": c["events"],
        "plays": c["plays"],
        "touch": c["touch"],
        "ny": c["ny"],
        "end": c["end"],
        "path": c["path"],
    }


_FIRST = {}


def _first_candle(coin):
    """The market's first daily candle (tests replace it here). A deck day's chart starts a month after it at the earliest:
    the first days of a market spike, and its first candle says it is new (2026-12-15, an adversarial test)."""
    if coin not in _FIRST:
        rows = _fetch(coin, "1d", 0, 4102444800000)
        _FIRST[coin] = int(rows[0][0]) if rows else 0
    return _FIRST[coin]


def _fetch(coin, tf, frm, to):
    """The stored candles of a timeframe, at once (tests replace it here)."""
    import simulator_blind

    return simulator_blind.fetch(coin, tf, frm, to)


def deck_candles(query):
    """A deck day's candles of one timeframe in [from, to], in its shifted clock: [t, o, h, l, c, 0]. Only candles closed by
    the day's 23:59: the replay builds the one forming at its moment from the smaller candles, as on a batch day."""
    day = _deck_day(query.get("sheet"), query.get("n"))
    tf = query.get("tf")
    if tf not in TF_MS:
        return {"candles": []}  # a month has no shifted calendar: the deck has none
    try:
        frm, to = int(query.get("from")), int(query.get("to"))
    except (TypeError, ValueError):
        raise HttpError(
            400, "bad_request", "Send from and to in milliseconds."
        ) from None
    s, span = day["shift"], TF_MS[tf]
    from_real, to_real = frm - s, to - s
    from_ms = datetime.datetime.fromisoformat(day["date"]).replace(tzinfo=BERLIN)
    day_end = int((from_ms + datetime.timedelta(days=1)).timestamp() * 1000)
    asia = _asia_open(day["date"])
    # half a year before the day at most: enough for the daily and weekly tools (EMAs of 8 and 14), never the market's
    # first candle or its whole history, which would name it and its years (2026-12-15, a fresh review)
    from_real = max(
        from_real, asia - DECK_HISTORY, _first_candle(day["coin"]) + LISTING_GAP
    )
    base = _scale_base(day["coin"], asia)
    if not base:
        raise HttpError(404, "not_found", "This day has no price at its Asia open.")
    last = min(to_real, day_end - span)
    if last < from_real:
        return {"candles": []}
    if tf == "1w":
        rows = _weeks(
            _fetch(day["coin"], "1d", from_real - 7 * DAY, last + 7 * DAY), day_end
        )
        rows = [r for r in rows if from_real <= r[0] <= last]
    else:
        rows = [
            r
            for r in _fetch(day["coin"], tf, from_real, last)
            if r[0] + span <= day_end
        ]
    k = 100.0 / base
    return {
        "candles": [
            # three decimals of a price that starts at 100: the legend reads like a market's, never 14 digits
            [
                int(r[0]) + s,
                round(r[1] * k, 3),
                round(r[2] * k, 3),
                round(r[3] * k, 3),
                round(r[4] * k, 3),
                0,
            ]
            for r in rows
        ]
    }


def _asia_open(date):
    """20:00 in New York on the evening before the morning: the Asia open (research/lab/clocks.js)."""
    ny = ZoneInfo("America/New_York")
    d = datetime.date.fromisoformat(date) - datetime.timedelta(days=1)
    return int(
        datetime.datetime(d.year, d.month, d.day, 20, 0, tzinfo=ny).timestamp() * 1000
    )


def _scale_base(coin, asia):
    """The price at the Asia open: the open of its first minute, or the close of the last one before it."""
    rows = _fetch(coin, "1m", asia - 120 * M, asia + 120 * M)
    after = [r for r in rows if r[0] >= asia]
    if after:
        return after[0][1]
    before = [r for r in rows if r[0] < asia]
    return before[-1][4] if before else None


def _weeks(days, day_end):
    """Weekly candles from daily ones, Monday 00:00 UTC, only the weeks closed by the day's end."""
    out, cur = [], None
    for r in days:
        day = r[0] - r[0] % DAY
        start = day - ((day // DAY + 3) % 7) * DAY
        if cur and cur[0] == start:
            cur[2], cur[3], cur[4] = max(cur[2], r[2]), min(cur[3], r[3]), r[4]
        else:
            cur = [start, r[1], r[2], r[3], r[4], 0]
            out.append(cur)
    return [w for w in out if w[0] + 7 * DAY <= day_end]
