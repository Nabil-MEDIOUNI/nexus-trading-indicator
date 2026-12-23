"""The school: a Claude reads random charts and decides, before the script is trusted to (the trader, 23 Dec 2026: "let claude do
the same thing over and over on ramdom charts and let it learn ... correct itself when doing something wrong", "over confidence
is bad", "when we can and shoud include ai into taking decisions").

A case is one moment of a Study week of his 7 markets. Three of four are moments the reader (lab/reader.js) sets an order at, one
of four is any moment of his hours. The case never says which. The chart is in disguise: price now is 100, the market and the date
are never said, and half of the cases are turned upside down (1 over the price). Moves are stretched or pressed until the usual day
of every market is 5 percent, a day has a number and no weekday, and a thin week is left out: a fresh agent that saw plain percents
and weekdays named 7 of 21 charts (23 Dec 2026). One that saw them stretched named 5, all in weeks of a known shock, so such a
week and the weeks when only one side changed its clock are left out, and an answer says when the reader believes it knows the chart. An order is played on the real minutes, so its R is the true one.
The answer is written before anything after the moment is seen: long, short, wait some hours and look again, or skip.

  python cockpit/lab/school.py deal NAME [--n 40] [--half learn|confirm] [--exam] [--like OTHER]
  python cockpit/lab/school.py show NAME K               the chart in words at the case's moment
  python cockpit/lab/school.py answer NAME K JSON        {"do": "long|short|wait|skip", ...}, see ANSWER below
  python cockpit/lab/school.py score NAME                the class against the script and against chance

After an answer a class says what price did. An exam says nothing. --like gives a new class the very cases of another one, so two
readers are held against each other on the same charts. The truth of a case stands in sealed.json alone: a reader never opens it.
Everything is in <data home>/school/NAME."""

import argparse
import collections
import datetime
import json
import math
import os
import random
import re
import sqlite3
import statistics
import subprocess
import sys
import zoneinfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "server")]
import data_home  # noqa: E402
import no_window  # noqa: E402
import node_path  # noqa: E402
import reader_count as C  # noqa: E402

C_NEW_YORK = zoneinfo.ZoneInfo("America/New_York")
MIN, HOUR, DAY = 60000, 3600000, 86400000
TF = {"1w": 7 * DAY, "1d": DAY, "4h": 4 * HOUR, "1h": HOUR, "15m": 15 * MIN, "5m": 5 * MIN}  # fmt: skip
TABLE = {"1d": 8, "4h": 16, "1h": 14, "15m": 12}  # the candles said one by one
USUAL = 0.05  # the usual high to low of a day in a case, whatever the market
LOOKS, LONGEST = (
    4,
    24,
)  # a case is looked at so often at most, a wait lasts so many hours at most
ANSWER = """{"do": "long" or "short", "entry": price, "stop": price, "target": price, "sure": 0 to 100, "known": "" or the market and year you believe it is, "way": "A" or "B",
 "why": "...", "wrong": "what would prove it wrong"}
{"do": "wait", "hours": 1 to 24, "why": "what you wait for"}
{"do": "skip", "why": "..."}"""


def folder(name=""):
    return data_home.data_home("school", name) if name else data_home.data_home("school")  # fmt: skip


def load(name, file, empty=None):
    try:
        with open(os.path.join(folder(name), file), encoding="utf-8") as f:
            return json.load(f)
    except OSError:
        if empty is None:
            raise SystemExit(f"No class {name}.") from None
        return empty


def save(name, file, data):
    path = os.path.join(folder(name), file)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".new", "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(path + ".new", path)


_OPEN = []


def database():
    _OPEN.append(sqlite3.connect(f"file:{data_home.history_db()}?mode=ro", uri=True, timeout=60))  # fmt: skip
    return _OPEN[-1]


def orders_of(coin, weeks):
    run = subprocess.run(
        [node_path.node(), os.path.join(HERE, "reader-orders.js"), coin],
        input=json.dumps(weeks),
        capture_output=True,
        text=True,
        check=True,
        creationflags=no_window.flags(0),
    )
    return [json.loads(x) for x in run.stdout.splitlines()]


def cmd_deal(a):
    if os.path.exists(os.path.join(folder(a.name), "sealed.json")):
        raise SystemExit(f"The class {a.name} exists. Another name.")
    if a.like:
        cases = [dict(c, looks=1) for c in load(a.like, "sealed.json")["cases"]]
        for c in cases:
            c["t"] = c["first"]
    else:
        db = database()
        rnd = random.Random(f"school {a.name} {a.seed}")
        weeks, cases, used = [w for w in C.study_weeks() if C.half(w) == a.half], [], set()  # fmt: skip
        while len(cases) < a.n:
            coin, week = rnd.choice(C.COINS), rnd.choice(weeks)
            if (coin, week) in used:
                continue
            used.add((coin, week))
            got = orders_of(coin, [week])
            if not got:
                continue  # the market is too young there
            start, end = C.ms_of(week), C.ms_of(week) + 5 * DAY
            if thin(coin, start):
                continue
            told = [o for o in got if "order" in o and o["t"] < end]
            if rnd.random() < 0.75 and told:
                o = rnd.choice(told)
                case = {"t": o["t"], "script": {k: o[k] for k in ("way", "dir", "order")}}  # fmt: skip
            else:
                t = rnd.randrange(start + DAY, end, TF["15m"])
                if not C.awake(t):
                    continue
                case = {"t": t, "script": None}
            case.update(coin=coin, week=week, turned=rnd.random() < 0.5, looks=1)
            case["first"] = case["t"]
            if famous(case, db):
                continue
            cases.append(case)
        for c in cases:
            c["price"] = bars(db, c, "5m", 1, raw=True)[-1][4]
            days = [math.log(d[2] / d[3]) for d in bars(db, c, "1d", 20, raw=True)]
            c["stretch"] = USUAL / statistics.median(days)
    save(a.name, "sealed.json", {"exam": a.exam, "cases": cases})
    save(a.name, "answers.json", {})
    print(f"{a.name}: {len(cases)} cases. show {a.name} 1")


def power(c):
    """How a real move becomes a shown one: shown = 100 * (real / price) to this power. Below 0 the case is upside down."""
    return c.get("stretch", 1) * (-1 if c["turned"] else 1)


def shown(c, x):
    return 100 * (x / c["price"]) ** power(c)


def real(c, x):
    return c["price"] * (x / 100) ** (1 / power(c))


def disguise(c, rows):
    """Candles in the case's disguise. Upside down the highest wick is the lowest."""
    out = []
    for r in rows:
        o, h, lo, cl = (shown(c, x) for x in r[1:5])
        out.append((r[0], o, max(h, lo), min(h, lo), cl))
    return out


def bars(db, c, tf, n, raw=False):
    """The last n candles of a timeframe closed by the case's moment. Never one still open, never one after it."""
    rows = db.execute(
        "SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf=? AND t<=? ORDER BY t DESC LIMIT ?",
        (c["coin"], tf, c["t"] - TF[tf], n),
    ).fetchall()[::-1]
    return rows if raw else disguise(c, rows)


def node(script, ask):
    run = subprocess.run(
        [node_path.node(), os.path.join(HERE, script)],
        input=json.dumps(ask),
        capture_output=True,
        text=True,
        check=True,
        creationflags=no_window.flags(0),
        encoding="utf-8",
    )
    return run.stdout.strip()


def thin(coin, start):
    """A week with missing or flat quarter hours names an early, small market."""
    db = database()
    rows = db.execute(
        "SELECT h, l FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<?",
        (coin, start - 7 * DAY, start + 5 * DAY),
    ).fetchall()
    return sum(h > lo for h, lo in rows) < 0.97 * 12 * 96


def famous(c, db):
    """A week a model may know by heart: a day more than twice the usual one among those shown, or New York and Berlin
    not six hours apart, which only a few weeks a year are."""
    days = [math.log(d[2] / d[3]) for d in bars(db, c, "1d", 28, raw=True)]
    gap = berlin(c["t"]).utcoffset() - berlin(c["t"]).astimezone(C_NEW_YORK).utcoffset()
    return max(days[-TABLE["1d"] :]) > 2 * statistics.median(days) or gap != datetime.timedelta(hours=6)  # fmt: skip


def berlin(t):
    return datetime.datetime.fromtimestamp(t / 1000, C.BERLIN)


def when(c, t, tf=""):
    """A time as a reader sees it: the day counted from the case's own, never a weekday. A daily candle has no hour, which would
    tell summer from winter."""
    if "stretch" not in c:
        return f"{berlin(t):%a %H:%M}"
    day = (berlin(t).date() - berlin(c["t"]).date()).days
    return f"d{day:+d}" + ("" if tf == "1d" else f" {berlin(t):%H:%M}")


def unnamed(text):
    text = re.sub(r"(d[+-]\d+) (Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b", r"\1", text)
    return re.sub(r"Last \d+ candles", "Lately", text)


def one(name, k):
    cases = load(name, "sealed.json")["cases"]
    if not 1 <= k <= len(cases):
        raise SystemExit(f"The cases of {name}: 1 to {len(cases)}.")
    return cases[k - 1]


def cmd_show(a):
    c, db = one(a.name, a.k), database()
    by = {tf: bars(db, c, tf, 600 if tf == "5m" else 1000) for tf in TF}
    at = berlin(c["t"])
    start = at.replace(hour=0, minute=0, second=0, microsecond=0).timestamp() * 1000
    print(f"CASE {a.k}, look {c['looks']} of {LOOKS}. {when(c, c['t'])} Berlin. d+0 is today.")  # fmt: skip
    text = node(os.path.join("..", "tools", "read-chart.js"), {"moment": c["t"], "start": start, "bars": by, "show": ["1w", "1d", "4h", "1h", "15m"]})  # fmt: skip
    print(unnamed(text) if "stretch" in c else text)
    steps = json.loads(node("reader.js", {"bars": {k: v for k, v in by.items() if k != "5m"}, "from": c["t"]}))  # fmt: skip
    print("THE MAP (none on another, the closest first):")
    for side, zs in steps[0]["zones"].items():
        # a far one names the market to a model that knows old charts, and says nothing of the next days
        for z in [z for z in zs if z["far"] / steps[0]["price"] < 0.25][:4]:
            print(f"  {side} {z['lo']:.2f} to {z['hi']:.2f}, {z['tf']} zone, place from the {z['from']}, price came back {z['tested']} times")  # fmt: skip
    for tf, n in TABLE.items():
        print(f"{tf.upper()} candles, oldest first (open high low close):")
        for t, o, h, lo, cl in by[tf][-n:]:
            print(f"  {when(c, t, tf)} {o:.2f} {h:.2f} {lo:.2f} {cl:.2f}")


def minutes(db, c, t, days=5):
    """The case's own real minutes from a moment to the end of its Study week."""
    end = min(t + days * DAY, C.ms_of(c["week"]) + C.WEEK)
    return db.execute(
        "SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
        (c["coin"], t, end),
    ).fetchall()


def check(c, a, price):
    """Why an order cannot be, or None. His rules: at least 1R, 08:00 to 22:00, one stop and one target on their sides."""
    side = 1 if a["do"] == "long" else -1
    try:
        e, s, g = (float(a[k]) for k in ("entry", "stop", "target"))
    except (KeyError, TypeError, ValueError):
        return "entry, stop and target are prices"
    if not all(math.isfinite(x) and x > 0 for x in (e, s, g)):
        return "entry, stop and target are prices"
    if side * (e - s) <= 0 or side * (g - e) <= 0:
        return "the stop and the target stand on the wrong sides"
    if (g - e) / (e - s) < 1:
        return "the target is under 1R"
    if not C.awake(c["t"]):
        return "it is outside 08:00 to 22:00 Berlin: wait or skip"
    if abs(e / price - 1) > 0.25:
        return "the entry is too far from price"
    return None


def result(db, c, t, side, order):
    """An order of the disguise played by the strict player on the real minutes from t on: { R, end, state }."""
    side, order = (
        side * (-1 if c["turned"] else 1),
        {k: real(c, v) for k, v in order.items()},
    )
    rows = minutes(db, c, t)
    if not rows:
        return {"R": None, "state": "no candles after it"}
    p = db.execute(
        "SELECT c FROM m1 WHERE pair=? AND t<? ORDER BY t DESC LIMIT 1", (c["coin"], t)
    ).fetchone()[0]
    tick = C.position_result.tick_of_rows(rows[:1440]) or 1e-6
    r, end = C.played(rows, [x[0] for x in rows], t, side, p, order, tick)
    r = None if r == C.OPEN else r  # still open where the weeks end: no known result
    return {"R": None if r is None else round(r, 2), "end": end, "state": "played" if r is not None else "never filled, or no known result"}  # fmt: skip


def truth(c):
    """The script's order in the case's disguise: (side, order), or None."""
    s = c["script"]
    if not s:
        return None
    order = {k: shown(c, s["order"][k]) for k in ("entry", "stop", "target")}
    return (-s["dir"] if c["turned"] else s["dir"]), order


def cmd_answer(a):
    sealed, answers = load(a.name, "sealed.json"), load(a.name, "answers.json", {})
    c, key, db = one(a.name, a.k), str(a.k), database()
    if answers.get(key, {}).get("done"):
        raise SystemExit("This case has its answer. An answer is never changed.")
    try:
        got = json.loads(a.json)
        do = got["do"]
        assert do in ("long", "short", "wait", "skip")
        assert str(got.get("why", "")).strip()
    except (ValueError, KeyError, TypeError, AssertionError):
        raise SystemExit("An answer is one of these, with its why:\n" + ANSWER) from None  # fmt: skip
    said = answers.setdefault(key, {"said": [], "done": False})
    now = bars(db, c, "5m", 1)[-1][4]
    if do == "wait":
        try:
            hours = int(got["hours"])
        except (KeyError, TypeError, ValueError):
            hours = 0
        if not 1 <= hours <= LONGEST:
            raise SystemExit(f"wait: hours 1 to {LONGEST}.")
        if c["looks"] >= LOOKS or c["t"] + hours * HOUR >= C.ms_of(c["week"]) + 6 * DAY:
            raise SystemExit("No more waiting on this case: long, short or skip.")
    elif do != "skip":
        why = check(c, got, now)
        if why:
            said["refused"] = said.get("refused", 0) + 1
            save(a.name, "answers.json", answers)
            raise SystemExit(f"Refused: {why}.")
    said["said"].append({"t": c["t"], "price": now, **got})
    if do == "wait":
        c["t"] += hours * HOUR
        c["looks"] += 1
        sealed["cases"][a.k - 1] = c
        save(a.name, "sealed.json", sealed)
        save(a.name, "answers.json", answers)
        print(f"Noted. {hours} hours later: show {a.name} {a.k}")
        return
    said["done"] = True
    if do != "skip":
        order = {k: float(got[k]) for k in ("entry", "stop", "target")}
        said["result"] = result(db, c, c["t"], 1 if do == "long" else -1, order)
    s = truth(c)
    if s:
        said["script"] = result(db, c, c["first"], *s)
    save(a.name, "answers.json", answers)
    if sealed["exam"]:
        print("Noted.")
        return
    print("Noted. " + lesson(db, c, said, s))


def path_of(db, c, a, r):
    """When the order filled, how far price went its way before the end, and whether it reached the target after a stop."""
    if r["R"] is None:
        return ""
    up, (e, s, g) = (
        a["do"] == "long",
        (float(a[k]) for k in ("entry", "stop", "target")),
    )
    rows = disguise(c, minutes(db, c, c["t"]))
    price = float(a["price"])
    hit = lambda x, p: x[2] >= p if p > price else x[3] <= p  # noqa: E731
    i = next((i for i, x in enumerate(rows) if hit(x, e)), None)
    if i is None:
        return ""
    held = [x for x in rows[i:] if x[0] <= r["end"]]
    best = max(((x[2] - e) if up else (e - x[3])) / abs(e - s) for x in held)
    after = r["R"] < 0 and any((x[2] >= g if up else x[3] <= g) for x in rows if x[0] > r["end"])  # fmt: skip
    return f"Filled {when(c, rows[i][0])}, over {when(c, r['end'])}, at best {best:+.1f}R." + (" Price reached the target after the stop." if after else "")  # fmt: skip


def lesson(db, c, said, s):
    """What price did after the answer, for a class: the order's end, both sides' reach, and the script's order."""
    rows, out = disguise(c, minutes(db, c, c["t"], 2)), []
    if "result" in said:
        r = said["result"]
        out.append(path_of(db, c, said["said"][-1], r))
        out.append(f"Your order: {r['state']}" + (f", {r['R']:+.2f}R." if r["R"] is not None else "."))  # fmt: skip
    if rows:
        hi, lo = max(rows, key=lambda x: x[2]), min(rows, key=lambda x: x[3])
        out.append(f"In the 2 days after: highest {hi[2]:.2f} ({when(c, hi[0])}), lowest {lo[3]:.2f} ({when(c, lo[0])}), last {rows[-1][4]:.2f}.")  # fmt: skip
    if s:
        side, o = s
        r = said["script"]
        out.append(f"The script ({c['script']['way']}) at the first look: {'long' if side == 1 else 'short'} {o['entry']:.2f}, stop {o['stop']:.2f}, target {o['target']:.2f}: " + (f"{r['R']:+.2f}R." if r["R"] is not None else r["state"] + "."))  # fmt: skip
    else:
        out.append("The script had no order here.")
    return " ".join(x for x in out if x)


def line(name, rs):
    if not rs:
        return f"{name:<44} none"
    m = statistics.fmean(rs)
    wide = 1.96 * statistics.stdev(rs) / math.sqrt(len(rs)) if len(rs) > 1 else float("nan")  # fmt: skip
    return f"{name:<44}{len(rs):>4}  {sum(r > 0 for r in rs) / len(rs) * 100:>4.0f}% won  {m:+.2f}R, 95 in 100 between {m - wide:+.2f} and {m + wide:+.2f}"  # fmt: skip


def cmd_score(a):
    sealed, answers = load(a.name, "sealed.json"), load(a.name, "answers.json", {})
    done = {int(k): v for k, v in answers.items() if v["done"]}
    print(f"{a.name}: {len(done)} of {len(sealed['cases'])} answered.")
    last = {k: v["said"][-1] for k, v in done.items()}
    count = collections.Counter(x["do"] for x in last.values())
    waited = sum(len(v["said"]) > 1 for v in done.values())
    print(f"  {dict(count)}, {waited} after waiting, {sum(v.get('refused', 0) for v in done.values())} orders refused by his rules")  # fmt: skip
    known = lambda v, k: v.get(k) and v[k]["R"] is not None  # noqa: E731
    known_ = {k for k, x in last.items() if str(x.get("known") or "").strip()}
    if known_:
        right = sum(sealed["cases"][k - 1]["coin"].lower() in str(last[k]["known"]).lower() and sealed["cases"][k - 1]["week"][:4] in str(last[k]["known"]) for k in known_)  # fmt: skip
        print(
            f"  {len(known_)} believed known, {right} of them rightly: left out below"
        )
        done = {k: v for k, v in done.items() if k not in known_}
    print(line("The reader's trades", [v["result"]["R"] for v in done.values() if known(v, "result")]))  # fmt: skip
    print(line("The script's trades, every one", [v["script"]["R"] for v in done.values() if known(v, "script")]))  # fmt: skip
    side = lambda k: 1 if last[k]["do"] == "long" else -1 if last[k]["do"] == "short" else 0  # noqa: E731, E501  # fmt: skip
    groups = collections.defaultdict(list)
    for k, v in done.items():
        if known(v, "script"):
            s = truth(sealed["cases"][k - 1])[0]
            groups["the same side" if side(k) == s else "skipped" if not side(k) else "the other side"].append(v["script"]["R"])  # fmt: skip
    for g in ("the same side", "skipped", "the other side"):
        print(line(f"  the script where the reader took {g}" if g != "skipped" else "  the script where the reader skipped", groups[g]))  # fmt: skip
    for lo, hi in ((0, 50), (50, 70), (70, 101)):
        rs = [v["result"]["R"] for k, v in done.items() if known(v, "result") and lo <= float(last[k].get("sure") or 0) < hi]  # fmt: skip
        print(line(f"  the reader {lo} to {min(hi, 100)} sure", rs))


def main(argv=None):
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)  # fmt: skip
    sub = p.add_subparsers(dest="cmd", required=True)
    d = sub.add_parser("deal")
    d.add_argument("name")
    d.add_argument("--n", type=int, default=40)
    d.add_argument("--half", choices=("learn", "confirm"), default="learn")
    d.add_argument("--seed", default="1")
    d.add_argument("--exam", action="store_true")
    d.add_argument("--like")
    for cmd in ("show", "answer"):
        x = sub.add_parser(cmd)
        x.add_argument("name")
        x.add_argument("k", type=int)
    x.add_argument("json")
    sub.add_parser("score").add_argument("name")
    a = p.parse_args(argv)
    try:
        globals()[f"cmd_{a.cmd}"](a)
    finally:
        while _OPEN:
            _OPEN.pop().close()


if __name__ == "__main__":
    main()
