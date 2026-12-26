"""The played round of liquidity and the V (concept 4, the plan: blind-trial skill, references/plans/liquidity.md). Say it, then play it.

  python cockpit/lab/taken.py open       the next chart: its closed candles in numbers, with the average candle, and Nexus's equal highs and lows
  python cockpit/lab/taken.py in "DD HH:MM"  the candles inside that candle, one timeframe down, up to the moment
  python cockpit/lab/taken.py say FILE   what the reader says there: written down, judged, shown, then the chart plays on
  python cockpit/lab/taken.py fault N WORDS  a fault of a drawing the eye found on chart N, kept beside it
  python cockpit/lab/taken.py score      the charts so far, and the situations seen

FILE holds {"over": [PRICE, NAMES] or null, "under": [PRICE, NAMES] or null, "did": [[CANDLE, NAME, HOW], ...], "open": [[NAME, PRICE], ...],
"turns": [[CANDLE, WAY, LINE, POINT, NAMES], ...], "vees": [[CANDLE, SIDE, WORD, LINE], ...], "bigger": [[CANDLE, NAME, WORD], ...], "last": the newest candle read}. CANDLE is its open, "DD HH:MM" UTC.
over, under: the nearest level that still STANDS on each side, with every name at that price. A level is met once: the first candle that
reaches it uses it up, whatever the chart goes on drawing. did: what each candle since the last stop did to any level that stood, in any
order: touched (to the tick), swept (past it, closed back), past (closed past it), late (closed back over one that was past for four candles at most: still a sweep) or back (closed back after more
than four: price had stood there, a run and no sweep).
bigger: each candle of the next timeframe up that closed since the last stop and first took a level inside it: "past" when it closed past the
level, "back" when it did not. CANDLE is its open. The daily asks none.
open: the levels price is past at this moment, closed past and not come back, while they are watched (a period's until it is replaced
once more, a session's until Berlin's midnight). turns: each CHoCH of the stretch: up or down, the line it closed past, the point the
turn started from and the levels swept on the way to that point. vees: each wick, one or two candles that took a level and closed back,
by the candle that closed back, over or under, read one timeframe down (the trader, 25 Dec 2026: "V happens on higher TF and be visible V
shape on lower"). The lower timeframe turns with the first line it closes past after the point, and the turn counts at the close that is also
back over the level and an average candle and a half from the point. "V", "V, lost" (price went past the point again before the next candle
closed), "no V" (another shape, or not far enough in time), all with that first line. "waiting" (no turn that counts yet), "no turn" (none by
the end of the next candle) or "failed" (price past the point first), all three with null.
The script answers every close from the candles up to it, the judge from the raw minutes (sweeps-check.js, turns-check.js,
vees-check.js)."""

import calendar
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import deal as D  # noqa: E402
import levels as L  # noqa: E402
import played as R  # noqa: E402
import train as T  # noqa: E402

G, B, P, MIN, DAY = T.G, T.B, T.P, T.MIN, 1440 * T.MIN
TFS, CHART, DONE = T.TFS, "taken-chart.json", "taken-played.jsonl"
MOST, LONG, PACE, READ = 12, 5, 0.45, 3.0
FAR, CLOSE = (
    150,
    60,
)  # candles of the lower timeframe: a wick further back is told up here, and the closest view
CYCLE = ("5m", "15m", "1h", "15m", "4h", "5m", "15m", "1h", "1d", "5m", "15m")
AHEAD, SPREAD = 60, {"5m": 300, "15m": 200, "1h": 110, "4h": 60, "1d": 40}
# days both readings start before the first moment, on a Monday: 2,000 candles, as the page has in a replay (REPLAY_WARM). Less, and a pair of equal
# highs is one for the page and none for the script (26 Dec 2026, chart 20). A blind chart begins a year before its day, the 4H and the daily there
BACK = {"5m": 7, "15m": 21, "1h": 84, "4h": 340, "1d": 400}
HOLD = 4  # candles price may stand past a level and the way back is still a sweep. Teachers say one to four, the exact number is ours
KIND = {"P4": "a 4H level", "PD": "a day's level", "PW": "a week's level", "EQ": "equal highs or lows"}  # fmt: skip
CLOCK = "a small chart in a week with one clock changed"
NEED = {
    **{f"{how} {side}": n for how, n in (("swept", 5), ("past", 5), ("late", 3), ("touched", 1)) for side in ("over", "under")},
    "one candle at two prices of a side": 3,
    "a 4H level taken": 3,
    "a day's level taken": 3,
    "a week's level taken": 1,
    "a session's level taken": 5,
    "EQH taken": 3,
    "EQL taken": 3,
    "a used level met again, no news": 5,
    "a wick, a V up": 3,
    "a wick, a V down": 3,
    "a wick, no V": 3,
    "a wick, no turn yet": 2,
    "a wick, none came or failed": 2,
    "a wick of two candles": 2,
    "a CHoCH after a level swept": 5,
    "a CHoCH with no level": 5,
    # each timeframe on its own: yesterday's level was taken 16 times on 4H and never on 5m, and the count was full (the critic, 26 Dec 2026)
    "back over": 2,
    "back under": 2,
    "the bigger candle closed past": 5,
    "the bigger candle came back": 5,
    "a day's level taken, 5m": 3,
    "a day's level taken, 15m": 3,
    "equal highs or lows taken, 1h": 2,
    "London's level taken, 5m": 2,
    "a wick, a V up, 5m": 3,
    "a wick, a V up, 1d": 1,
    CLOCK: 2,
}  # fmt: skip
LOW = {
    "5m": "1m",
    "15m": "1m",
    "1h": "5m",
    "4h": "15m",
    "1d": "1h",
}  # lab/vees.js LOWER
# where a turn comes first (lab/first.js)
DOWN = {"5m": "1m", "15m": "5m", "1h": "15m", "4h": "1h", "1d": "4h"}
UP = {"5m": "15m", "15m": "1h", "1h": "4h", "4h": "1d"}  # the next timeframe up
OPEN = ("waiting", "no turn", "failed")


def squeeze(raw, tf):
    """The judge's minutes as 5m candles on the 1H and as 15m candles above it: the same candles come of them, and a year of minutes is no
    longer sent about."""
    if G.TF_MIN[tf] < 60:
        return [c[:5] for c in raw]
    out, size = [], 5 if tf == "1h" else 15
    for t, o, h, l, c, *_ in raw:  # noqa: E741
        k = t - t % (size * MIN)
        if out and out[-1][0] == k:
            x = out[-1]
            x[2], x[3], x[4] = max(x[2], h), min(x[3], l), c
        else:
            out.append([k, o, h, l, c])
    return out


def begins(tf, moment):
    """The Monday both readings start at: the average of the equal highs remembers its first candle."""
    return (moment - (BACK[tf] + 4) * DAY) // (7 * DAY) * 7 * DAY + 4 * DAY


def ask(day, tf, moments):
    """Script and judge at each close, and the pairs Nexus marked."""
    start, w = begins(tf, moments[0]), {"id": day, "moment": moments[-1]}
    many = (moments[-1] - start) // MIN
    bars = {k: [c[:5] for c in G.bars_at(w, k, many // G.TF_MIN[k] + 2) if c[0] >= start] for k in dict.fromkeys((tf, "4h", "1d", "1w", *([UP[tf]] if tf in UP else [])))}  # fmt: skip
    minutes = T.minutes(day, start, moments[-1])
    raw = squeeze(minutes, tf)
    for low in {LOW[tf], DOWN[tf]} - set(bars):
        small = minutes if low == "1m" else T.minutes(day, start, moments[-1], low)
        bars[low] = [c[:5] for c in small]
    got = json.loads(G.ask_node({"tf": tf, "moments": moments, "bars": bars, "minutes": raw}, os.path.join("..", "lab", "sweeps-ask.js")))  # fmt: skip
    if tf in UP:
        size = G.TF_MIN[UP[tf]] * MIN
        kept, seen = {c[0]: c[4] for c in bars[UP[tf]]}, {}
        for t, *_, x in raw:  # the judge's own candle: the last close of its minutes
            seen[t - t % size] = x
        for reads, closes in ((got["script"], kept), (got["judge"], seen)):
            bigger(reads, moments, G.TF_MIN[tf] * MIN, size, closes)
    return got["script"], got["judge"], got["marks"]


def bigger(reads, moments, step, size, closes):
    """Beside each reading the candles of the next timeframe up that closed since the one before, with the levels first taken inside them:
    [its open, name, past or back, what the small candle did, price]. What the first reading took is of before."""
    open_ = {}
    for k, (r, m) in enumerate(zip(reads, moments, strict=True)):
        r["bigger"] = []
        if k:
            a = (m - step) // size * size
            open_.setdefault(a, []).extend(
                x for x in r["did"] if x[1] in ("swept", "past")
            )
        for a in sorted(a for a in open_ if a + size <= m):
            for n, how, p in open_.pop(a):
                s = 1 if side_of(n) == "over" else -1
                r["bigger"].append(
                    [a, n, "past" if (closes[a] - p) * s > 0 else "back", how, p]
                )


def hows(r):
    """What a candle did to each level. Back after more than HOLD candles past is no sweep, and it has its own word: "late" was right after 2
    candles and after 27 (the critic, 26 Dec 2026)."""
    ago = iter(r.get("ago", []))
    return [
        (n, "back" if how == "late" and next(ago, 1) > HOLD else how, p)
        for n, how, p in r["did"]
    ]


def word_of(v):
    return v["word"] if v["word"] in OPEN else "no V" if v["word"] != "V" else "V, lost" if v.get("lost") else "V"  # fmt: skip


def wicks(reads):
    """Each wick as the stretch left it: its newest word. One that says what it said at the stop before is no news, and one that a newer wick
    took in while it still waited is part of that one."""
    key = lambda v: (v["side"], v["back"])  # noqa: E731
    out, told = {}, {key(v): word_of(v) for v in reads[0].get("vees", [])}
    for r in reads[1:]:
        now = {key(v): v for v in r.get("vees", [])}
        out = {k: v for k, v in out.items() if k in now or v["word"] != "waiting"} | now
    out = {k: v for k, v in out.items() if word_of(v) != told.get(k)}
    return sorted(out.values(), key=lambda v: (v["back"], v["side"]))


def want(reads, cs):
    """The whole answer out of the readings: one of the stop before, one a candle since."""
    now = reads[-1]
    near = lambda x: [x["p"], sorted(x["names"])] if x else None  # noqa: E731
    return {
        "over": near(now["over"]),
        "under": near(now["under"]),
        "did": [
            [R.stamp(c[0]), n, how]
            for r, c in zip(reads[1:], cs, strict=True)
            for n, how, _ in hows(r)
        ],  # fmt: skip
        "open": now["open"],
        "turns": [
            [
                R.stamp(c[0]),
                "up" if t["dir"] == 1 else "down",
                t["level"],
                t["point"],
                t["swept"],
            ]
            for r, c in zip(reads[1:], cs, strict=True)
            if (t := r["turn"])
        ],  # fmt: skip
        "vees": [
            [
                R.stamp(v["back"] - v["step"]),
                v["side"],
                word_of(v),
                None if v["word"] in OPEN else v["line"],
            ]
            for v in wicks(reads)
        ],  # fmt: skip
        "bigger": [
            [R.stamp(x[0]), *x[1:3]] for r in reads[1:] for x in r.get("bigger", [])
        ],
    }


def judge(truth, said, room):
    """What is wrong in an answer. room: how far a price may be off."""
    out, low = [], lambda l: L.plain(str(x) for x in l)  # noqa: E741
    off = lambda a, b: abs(a - b) > room + 1e-9  # noqa: E731
    for k in ("over", "under"):
        a, b = truth[k], said.get(k)
        if (a is None) != (b is None) or (a and (off(a[0], b[0]) or low(a[1]) != low(b[1]))):  # fmt: skip
            out.append(k)
    if sorted(low(x) for x in truth["did"]) != sorted(low(x) for x in said["did"]):
        out.append("did")
    if sorted(low(x) for x in truth["bigger"]) != sorted(
        low(x) for x in said["bigger"]
    ):
        out.append("bigger")
    a, b = (sorted(([*L.plain([n]), p] for n, p in x["open"])) for x in (truth, said))
    if [x[0] for x in a] != [x[0] for x in b] or any(off(x[1], y[1]) for x, y in zip(a, b, strict=True)):  # fmt: skip
        out.append("open")
    a, b = truth["turns"], said["turns"]
    if len(a) != len(b) or any(x[:2] != y[:2] or off(x[2], y[2]) or off(x[3], y[3]) or low(x[4]) != low(y[4]) for x, y in zip(a, b, strict=True)):  # fmt: skip
        out.append("turns")
    a, b = (sorted(x["vees"], key=lambda v: v[:2]) for x in (truth, said))
    if len(a) != len(b) or any(x[:3] != y[:3] or (x[3] is None) != (y[3] is None) or (x[3] is not None and off(x[3], y[3])) for x, y in zip(a, b, strict=True)):  # fmt: skip
        out.append("vees")
    return out


LONDON, EQUAL = "London's level taken", "equal highs or lows taken"


def with_tf(held, tf):
    """What was held, and each of it with its timeframe."""
    return [*held, *(f"{k}, {tf}" for k in held)]


def counted(got):
    """How often each thing was held, on all timeframes and on each. A chart of before the words London and equal highs has them in its truth."""
    out = {}
    for x in got:
        for s in x["stops"]:
            held = list(s.get("happened") or [])
            if LONDON not in held and EQUAL not in held:
                for _, n, how in (s.get("truth") or {}).get("did", []):
                    if how in ("swept", "past", "touched"):
                        held += (
                            [LONDON]
                            if n.startswith("London")
                            else [EQUAL]
                            if n[:2] == "EQ"
                            else []
                        )
            for k in with_tf(held, x["tf"]):
                out[k] = out.get(k, 0) + 1
        if x["tf"] in ("5m", "15m") and clock_week(x["moment"]):
            out[CLOCK] = out.get(CLOCK, 0) + 1
    return out


def clock_week(t):
    """Whether only one of New York and Berlin has its summer clock: the kill zones then stand an hour off for him."""
    d = time.gmtime(t / 1000)
    days = lambda m: range(1, calendar.monthrange(d.tm_year, m)[1] + 1)  # noqa: E731
    sunday = lambda m, nth: [k for k in days(m) if calendar.weekday(d.tm_year, m, k) == 6][nth]  # noqa: E731  # fmt: skip
    day = (d.tm_mon, d.tm_mday)
    return ((3, sunday(3, 1)) <= day < (11, sunday(11, 0))) != (
        (3, sunday(3, -1)) <= day < (10, sunday(10, -1))
    )


def kind(name):
    return KIND.get(name[:2], "a session's level")


def happened(reads, cs):
    """What these closes held, by the judge."""
    out = []
    for before, r, c in zip(reads, reads[1:], cs, strict=False):
        prices = {}
        for n, how, p in hows(r):
            side = side_of(n)
            out.append(f"{how} {side}")
            if how not in ("late", "back"):
                out.append(f"{n if n[:2] == 'EQ' else kind(n)} taken")
                out += [LONDON] if n.startswith("London") else []
                out += [EQUAL] if n[:2] == "EQ" else []
                prices.setdefault(side, set()).add(p)
        out += ["one candle at two prices of a side" for x in prices.values() if len(x) > 1]  # fmt: skip
        out += ["a used level met again, no news" for p, side in before.get("spent", []) if (c[1] <= p < c[2] if side == "over" else c[1] >= p > c[3])][:1]  # fmt: skip
        out += ["the bigger candle " + ("closed past" if x[2] == "past" else "came back") for x in r.get("bigger", [])]  # fmt: skip
        if t := r["turn"]:
            out.append("a CHoCH with no level" if t["v"] == "no level" else "a CHoCH after a level swept")  # fmt: skip
    for v in wicks(reads):
        word = word_of(v)
        out.append({"V, lost": f"a wick, a V {'down' if v['side'] == 'over' else 'up'}", "V": f"a wick, a V {'down' if v['side'] == 'over' else 'up'}", "no V": "a wick, no V", "waiting": "a wick, no turn yet"}.get(word, "a wick, none came or failed"))  # fmt: skip
        out += [f"the wick: {v['word']}"] if v["word"] not in ("V", "waiting") else []
        out += ["a V that did not hold"] if word == "V, lost" else []
        out += ["a wick of two candles"] if v["back"] - v["from"] > v["step"] else []
    for side in ("over", "under"):
        out += [f"nothing stands {side}"] if not reads[-1][side] else []
    return out


def side_of(name):
    return "over" if name.endswith(("H", "high")) else "under"


def spend(reads, drawn=()):
    """Beside each reading the levels already used up and back in their place, so a second wick past one can be counted as no news."""
    used = {tuple(x) for x in drawn}
    for r in reads:
        used |= {(p, side_of(n)) for n, how, p in r["did"] if how != "past"}
        open_ = {p for _, p in r["open"]}
        r["spent"] = sorted(x for x in used if x[0] not in open_)
    return reads


def can(what, tf):
    """Whether it can happen on this timeframe at all."""
    if what == CLOCK:
        return G.TF_MIN[tf] < 60
    if (at := what.rpartition(", "))[2] in TFS:
        return at[2] == tf
    if what.startswith("the bigger candle"):
        return tf in UP
    if what == "a session's level taken":
        return G.TF_MIN[tf] < 60
    if what == "a 4H level taken":
        return G.TF_MIN[tf] <= 60
    if what == "a day's level taken":
        return G.TF_MIN[tf] <= 240
    return tf == "1d" if what == "a week's level taken" else True


def over_now(stops, part):
    """Whether the chart is done: from the third stop on after a wick that turned, or after five stretches. part: from the stop before on."""
    return stops > LONG or (stops > 2 and any(v["word"] not in OPEN for v in wicks(part)))  # fmt: skip


def played(cs, reads, i, turns):
    """What a chart from candle i on holds until it ends, as say() plays it."""
    out, stops = [], 1
    while stops <= LONG and i + 1 < len(cs):
        n = L.stop_at(cs[i + 1 :], *(reads[i][k] and reads[i][k]["p"] for k in ("over", "under")))  # fmt: skip
        while i + n + 1 < len(cs) and turns[i + n]:
            n += 1
        out += happened(reads[i : i + n + 1], cs[i + 1 : i + n + 1])
        stops, was, i = stops + 1, i, i + n
        if over_now(stops, reads[was : i + 1]):
            break
    return out


def done():
    try:
        with open(T.path(DONE), encoding="utf-8") as f:
            return [json.loads(x) for x in f]
    except FileNotFoundError:
        return []


def in_numbers(c, x, before):
    """High, low, close and the average candle. A high or low of the same price as the candle before has "=" behind it: on the chart two of one
    height are seen at a glance, in a list they were overlooked four times (26 Dec 2026, charts 19, 26, 31 and 34).
    Two that print the same and differ by a hair say "+" (over the one before) or "-" (the critic, 26 Dec 2026)."""

    def same(k):
        if not before or f"{before[k]:.6g}" != f"{c[k]:.6g}":
            return ""
        return "=" if before[k] == c[k] else "+" if c[k] > before[k] else "-"

    return f"{c[2]:.6g}{same(2)} {c[3]:.6g}{same(3)} {c[4]:.6g} ~{x:.2g}"


def table(day, tf, a, b):
    """Closed candles in numbers, each with the average candle at its close (a V is measured in it)."""
    every = R.rows(day, tf, 0, b)
    cs = [(c, x, b4) for c, x, b4 in zip(every, G.averages(every), [None, *every], strict=False) if c[0] >= a]  # fmt: skip
    out, d = [], None
    for c, x, b4 in cs:
        now, t = R.stamp(c[0]).split()
        out.append(f"{now + ' ' if now != d else ''}{t} {in_numbers(c, x, b4)}")
        d = now
    return "\n".join(" | ".join(out[k : k + 8]) for k in range(0, len(out), 8))


def since_then(cs, p, s, newer=None):
    """How far price went past an old pair before the list begins, by wick and by close, and how far it closed back after its first close past it.
    newer: when the next pair of its kind was known. Not reached by then it is gone, whatever price did later (chart 77, 26 Dec 2026: the line
    said "past and not back" of a pair that a newer one had replaced untouched)."""
    if newer is not None and not any((c[2 if s == 1 else 3] - p) * s >= 0 for c in cs if c[0] < newer):  # fmt: skip
        return ", replaced untouched by the next pair"
    far = max if s == 1 else min
    way = far(c[2 if s == 1 else 3] for c in cs)
    out = f", from there to the first candle of the list price went to {way:.6g}"
    first = next((n for n, c in enumerate(cs) if (c[4] - p) * s > 0), None)
    # the first candle to reach a level uses it up. A wick that closed back did, and a close past it days later is no news (chart 86, 26 Dec 2026)
    met = next((c for c in cs if (c[2 if s == 1 else 3] - p) * s >= 0), None)
    if met:
        out += f", first reached at {R.stamp(met[0])} by a candle that closed at {met[4]:.6g}"
    if way * s < p * s or first is None:
        return out
    back = (min if s == 1 else max)(c[4] for c in cs[first:])
    return out + f", closed at {far(c[4] for c in cs):.6g} at the furthest and then back to {back:.6g}"  # fmt: skip


def pairs(day, tf, marks, now, first, since=0):
    """The equal highs and lows Nexus marked by now, the last two of each kind, and for those older than the list how far price went after."""
    for k, s in (("EQH", 1), ("EQL", -1)):
        two = [m for m in marks if m[0] == k and m[5] <= now][-2:]
        for n, (_, t1, p1, t2, p2, known) in enumerate(two):
            newer = two[n + 1][5] if n + 1 < len(two) else None
            if known <= since:
                continue
            far, old = (p1, t1) if p1 * s > p2 * s else (p2, t2), ""
            if far[1] < first:
                l = R.rows(day, tf, far[1] + 1, first)  # noqa: E741
                old = since_then(l, p1 if far[1] == t1 else p2, s, newer if newer and newer <= first else None) if l else ""  # fmt: skip
            print(f"Nexus marked {k}: {p1:.6g} at {R.stamp(t1)} and {p2:.6g} at {R.stamp(t2)}, known at {R.stamp(known)}{old}.")  # fmt: skip


def candles(day, tf, now, marks):
    step = G.TF_MIN[tf] * MIN
    first = now - {"5m": 340, "15m": 200, "1h": 80, "4h": 60, "1d": 60}[tf] * step
    # the day before yesterday too: a level of that day price closed past yesterday is watched until tonight (25 Dec 2026, chart 1)
    hour, was = 60 * MIN, (now - 1) // DAY * DAY - 2 * DAY
    if step < hour and first > was:
        print("The hours of the two days before today, 1h. Candle, high, low, close:")
        print(R.numbers(R.rows(day, "1h", was, -(-first // hour) * hour)))
    print(f"{tf}. Candle (its open, UTC), high, low, close, ~the average candle:")
    print(table(day, tf, first, now))
    pairs(day, tf, marks, now, first)


def within(at):
    """The candles inside one candle of the chart, one timeframe down, up to the moment: how the reader looks into a wick."""
    r = T.kept(CHART)
    low, now = LOW[r["tf"]], r["moment"]
    step = G.TF_MIN[low] * MIN
    # on the daily a day of the month comes twice in 60 candles: the older one is never meant (26 Dec 2026, chart 33)
    back = 27 if r["tf"] == "1d" else 60
    a = next((c[0] for c in reversed(R.rows(r["id"], r["tf"], now - back * G.TF_MIN[r["tf"]] * MIN, now)) if R.stamp(c[0]) == at), None)  # fmt: skip
    if a is None:  # never the same day of the month before (25 Dec 2026)
        raise SystemExit(
            f"No {r['tf']} candle opened at {at} in the last {back}: the replay stands at {R.stamp(now)}."
        )
    every = R.rows(r["id"], low, a - 600 * step, now)
    rows = [(c, x, b4) for c, x, b4 in zip(every, G.averages(every), [None, *every], strict=False) if c[0] >= a - 30 * step]  # fmt: skip
    print(
        f"{low}, from 30 candles before {at}. Candle, high, low, close, ~the average candle:"
    )
    out = [f"{R.stamp(c[0]).split()[1]} {in_numbers(c, x, b4)}" for c, x, b4 in rows]
    print("\n".join(" | ".join(out[k : k + 8]) for k in range(0, len(out), 8)))


def pick(day, tf, first, seen):
    step = G.TF_MIN[tf] * MIN
    cs = R.rows(day, tf, first, first + (SPREAD[tf] + AHEAD) * step)
    ms = [c[0] + step for c in cs]
    if len(ms) <= AHEAD + 1:
        return -(-first // step) * step
    reads, turns = spend(ask(day, tf, ms)[1]), L.edges(tf, ms)
    ok = [i for i in range(len(ms) - AHEAD) if not turns[i]]
    lack = {k for k, n in NEED.items() if seen.get(k, 0) < n}
    held = [with_tf(played(cs, reads, i, turns), tf) for i in ok]
    own = {
        k for k in lack if k.endswith(f", {tf}")
    }  # what this timeframe alone can give comes first
    return D.pick(
        [ms[i] for i in ok], held, own if any(own & set(h) for h in held) else lack
    )


def open_chart():
    T.planned("liquidity")
    r, got = T.kept(CHART), exam()
    if r and not r.get("end"):
        print("The chart is still being played.")
    else:
        seen = counted(got)
        lack = {k for k, n in NEED.items() if seen.get(k, 0) < n}
        cycle = D.thin(got, TFS) if len(got) > 10 else []
        cycle = cycle or [x for x in CYCLE if any(k == CLOCK and can(k, x) or k.endswith(f", {x}") for k in lack)]  # fmt: skip
        cycle = cycle or [x for x in CYCLE if any(can(k, x) for k in lack)] or CYCLE
        tf, same = D.next_tf(got, cycle)
        midnight, had = lambda d: B.start(B.one(d)), {x["id"] for x in done()}  # noqa: E731
        dealt = {}

        def deal():
            got = P.day("random", school=True, played=had)
            dealt[got["id"]] = bool(got.get("again"))
            return got["id"]

        spare = P.unopened(had)
        if (
            CLOCK in lack
            and can(CLOCK, tf)
            and (odd := [d for d in spare if clock_week(midnight(d))])
        ):
            spare = odd
        day = r["id"] if r and same else D.rare_day([midnight(d) for d in {x["id"] for x in got}], deal, midnight, spare=spare)  # fmt: skip
        again = r.get("again", False) if r and same else dealt.get(day, False)
        first = r["moment"] if r and same else B.start(B.one(day)) + 60 * MIN
        r = {"id": day, "tf": tf, "moment": pick(day, tf, first, seen), "stops": [], "again": again}  # fmt: skip
    T.kept(CHART, r)
    w = {"id": r["id"], "moment": r["moment"], "start": B.start(B.one(r["id"]))}
    P.save_skill(r["id"], [])
    T.move(w, r)
    P.say(r["id"], f"Chart {len(done()) + 1}, {G.NAMES.get(r['tf'], r['tf'].upper())}. I look for the levels price has not reached yet: stops rest behind them.")  # fmt: skip
    print(f"Chart {len(done()) + 1}.", end=" ")
    if r["stops"]:
        return print("Answer the last stretch.")
    candles(r["id"], r["tf"], r["moment"], ask(r["id"], r["tf"], [r["moment"]])[2])


# ---- what he sees


def words(read, lit=False):
    """What still holds liquidity, a line a side. lit: they come with the light, which says itself when a level lies out of the view."""
    out, n = [], 1
    for side in ("over", "under"):
        x = read[side]
        if not x:
            out.append(f"No untouched level {side} price.")
            continue
        out.append(f"{side.capitalize()} price, untouched: {named(sorted(x['names']))} {x['p']:.2f}{f'{{{n}.away}}' if lit else ''}.")  # fmt: skip
        n += len(x["names"])
    return "\n".join(out)


def light_of(name, p, marks, now):
    """How the flashlight finds a level: a pair of equal highs by its second turn. near: one far from the view is told, not lit, or the way to
    it would press every candle flat (chart 104, 26 Dec 2026: equal highs 20 percent over price)."""
    if name[:2] != "EQ":
        return {**L.light_of(name), "near": True}
    pair = [m for m in marks if m[0] == name and m[5] <= now and p in (m[2], m[4])]
    return (
        {"on": "equal", "name": name, "t": pair[-1][3], "near": True}
        if pair
        else {"on": "price", "p": p, "near": True}
    )


def differs(told, name, p):
    """What Nexus shows in another way than it was said."""
    if name[:2] == "EQ":
        same = told.get("word") == name and any(abs(x - p) < 1e-6 for x in told.get("prices", []))  # fmt: skip
    else:
        same = told.get("word") == name and abs(told.get("price", 1e9) - p) < 1e-6
    return [] if same else [f"Nexus shows {told.get('word')} {told.get('price') or told.get('prices')}, it was {name} {p}"]  # fmt: skip


def show(w, read, marks):
    on = [(n, read[s]["p"]) for s in ("over", "under") if read[s] for n in sorted(read[s]["names"])]  # fmt: skip
    if not on:
        G.tell(w, words(read))
        return []
    got = T.seen(
        w, [light_of(n, p, marks, w["moment"]) for n, p in on], words(read, True)
    )
    return [x for (n, p), told in zip(on, got, strict=True) for x in differs(told, n, p)]  # fmt: skip


def named(names):
    """The names once each, as a sentence joins them: A, B and C."""
    one = list(dict.fromkeys(names))
    return " and ".join([", ".join(one[:-1]), one[-1]] if len(one) > 1 else one)


def lines(c, tf, taken_now):
    """The levels a line speaks of, in the light with their names: from a few candles before to the candle that met them. The chart no longer
    draws a level once price took it, so the words named a thing nobody saw (the critic, 26 Dec 2026)."""
    at = {}
    for name, _, p in taken_now:
        at.setdefault(p, []).append(name)
    back = 12 * G.TF_MIN[tf] * MIN
    return [{"on": "path", "tag": f"{named(who)} {p:.2f}", "points": [{"t": c[0] - back, "p": p}, {"t": c[0], "p": p}]} for p, who in list(at.items())[:3]]  # fmt: skip


def back_words(ago):
    """How long price stood past a level before it came back. A count nobody can picture is told by the clock (26 Dec 2026, chart 16: 38 candles
    were called a few). Levels closed past at different candles are told without one."""
    if len(set(ago)) != 1:
        return "Swept late", ""
    n = ago[0]
    if n == 1:
        return "Swept", ", one candle later"
    return (
        "Swept late",
        f", {n} candles later",
    )


def with_price(l, twice):  # noqa: E741
    """The names of [name, how, p]. A name one candle did two things at has its price beside it, or two P4HH seem one (chart 27)."""
    return [f"{x[0]} ({x[2]:.2f})" if x[0] in twice else x[0] for x in l]


def lost_words(c, gone, tf, twice=()):
    """A level taken before that this candle closed past: [name, was, p] of one side and one word."""
    way = "over" if side_of(gone[0][0]) == "over" else "under"
    if gone[0][1] == "stood":  # hours past it before: that was no sweep (chart 28)
        return [{"on": "candle", "t": c[0], "part": "close"}, *lines(c, tf, gone)], f"Closed {way} {named(with_price(gone, twice))} again."  # fmt: skip
    after = "The sweep did not hold." if gone[0][1] == "swept" else "It was only touched before."  # fmt: skip
    return [{"on": "candle", "t": c[0], "part": "close"}, *lines(c, tf, gone)], f"Closed {way} {named(with_price(gone, twice))} after all. {after}"  # fmt: skip


def candle_lines(c, r, tf):
    """Every word one candle earns, the close last: a candle that swept one level and closed past the next did both (the critic, 26 Dec 2026)."""
    ago, out = iter(r.get("ago", [])), []
    did = [(x, next(ago, 1) if x[1] == "late" else 0) for x in r["did"]]
    # a level of the same name that still stands is another one too: "Back under PWH" while PWH stood untouched (the critic, 26 Dec 2026)
    stands = [[n, "", x["p"]] for x in (r["over"], r["under"]) if x for n in x["names"]]
    all_ = [
        *r["did"],
        *r.get("undone", []),
        *stands,
        *([n, "", p] for n, p in (*r["rest"], *r["open"])),
    ]
    twice = {x[0] for x in all_ if len({y[2] for y in all_ if y[0] == x[0]}) > 1}
    for side in ("over", "under"):
        mine = [x for x in did if side_of(x[0][0]) == side]
        pick = lambda how, n=0, m=mine: [x for x, k in m if x[1] == how and k == n]  # noqa: E731
        for how in ("touched", "swept"):
            if pick(how):
                out.append(one_candle(c, pick(how), [], tf=tf, twice=twice))
        for n in sorted({k for x, k in mine if x[1] == "late"}):
            out.append(one_candle(c, [], pick("late", n), [n], tf, twice))
        for was in ("touched", "swept", "stood"):
            gone = [x for x in r.get("undone", []) if x[1] == was and side_of(x[0]) == side]  # fmt: skip
            if gone:
                out.append(lost_words(c, gone, tf, twice))
        if pick("past"):
            out.append(one_candle(c, pick("past"), [], tf=tf, twice=twice))
    return out


def earlier(news):
    """The candles too far back to be shown one by one, in one line, so none is left out in silence."""
    word = {"swept": "swept", "late": "taken back", "past": "closed past", "touched": "touched"}  # fmt: skip
    got = {}
    for _, r in news:
        for n, how, _p in r["did"]:
            got.setdefault(how, []).append(n)
    return "Earlier on the way: " + ", ".join(f"{named(got[h])} {w}" for h, w in word.items() if h in got) + "."  # fmt: skip


def one_candle(c, met, late, ago=(), tf="5m", twice=()):
    """What one candle did, in one short line, and what is lit: the candle and the levels. met: [name, how, p] of one side, the furthest first."""
    s = 1 if side_of((met or late)[0][0]) == "over" else -1
    names = lambda l: named(with_price(l, twice))  # noqa: E731, E741
    if not met:
        way, back = ("over", "under") if s == 1 else ("under", "over")
        if (
            min(ago, default=0) > HOLD
        ):  # hours past a level are no sweep: price had accepted it (the critic, 26 Dec 2026)
            return [{"on": "candle", "t": c[0], "part": "close"}, *lines(c, tf, late)], f"Back {back} {names(late)}. Price had stood {way} {'it' if len({x[0] for x in late}) == 1 else 'them'} for {lasted(max(ago), tf)}."  # fmt: skip
        how, when = back_words(ago)
        return [{"on": "candle", "t": c[0], "part": "close"}, *lines(c, tf, late)], f"{how}: price is back {'under' if s == 1 else 'over'} {names(late)}{when}."  # fmt: skip
    how, p = met[0][1], met[0][2]
    same = [x for x in met if x[1] == how]
    way = "over" if s == 1 else "under"
    if how == "touched":
        return [{"on": "candle", "t": c[0], "part": "high" if s == 1 else "low"}, *lines(c, tf, same)], f"{names(same)} touched to the tick. Nothing went past it: used up, not swept."  # fmt: skip
    if how == "past":
        many = max(len({x[0] for x in same}), len({x[2] for x in same}))
        return [{"on": "candle", "t": c[0], "part": "close"}, *lines(c, tf, same)], f"This candle closed {way} {names(same)}. Past {('it', 'both')[many - 1] if many < 3 else 'all of them'}, not back yet."  # fmt: skip
    return [{"on": "sweep", "p": p, "t": c[0]}, *lines(c, tf, same)], f"Swept: this candle went {way} {names(same)} and closed back."  # fmt: skip


def spoken(reads):
    """Every level the reader has in mind: the ones that stand now and the ones this stretch took. Name to prices."""
    out, r = {}, reads[-1]
    for n, _, p in (d for x in reads[1:] for d in x["did"]):
        out.setdefault(n, set()).add(p)
    for x in (r["over"], r["under"]):
        for n in (x or {}).get("names", []):
            out.setdefault(n, set()).add(x["p"])
    for n, p in r["rest"]:
        out.setdefault(n, set()).add(p)
    return out


def turn_words(t, lit=True, now=None, gone=()):
    """now: spoken(). A level of a name that has another price there too is told with its price, or two PWL seem one (the critic, 26 Dec 2026).
    gone: (name, price) of each sweep told as one that did not hold. "Swept" would contradict it, so the way back is told (chart 25)."""
    way = "up" if t["dir"] == 1 else "down"
    if t["v"] == "no level":
        # its own side, or it contradicts the line before: a low just swept, then a CHoCH down (26 Dec 2026, chart 23)
        return f"No {'low' if t['dir'] == 1 else 'high'} was swept before {'this CHoCH' if lit else 'this turn'} {way}."  # fmt: skip
    # of two levels of one name the last one before the turn: the furthest (26 Dec 2026, chart 20: 107.22 was told of three down to 104.61)
    now, price = (
        now or {},
        {
            x[0]: x[1]
            for x in sorted(t.get("took") or [], key=lambda x: -t["dir"] * x[1])
        },  # fmt: skip
    )

    # its price alone: "the older" was said of the newest one too (the critic, 26 Dec 2026)
    def old(n):  # the days' and weeks' names come again, a session's is today's alone
        return n in price and now.get(n, set()) - {price[n]} and n[:2] in ("P4", "PD", "PW", "EQ")  # fmt: skip

    who = named(f"{n} ({price[n]:.2f})" if old(n) else n for n in t["swept"])  # fmt: skip
    if any(n in t["swept"] and price.get(n, p) == p for n, p in gone):
        return f"Price came back {'over' if t['dir'] == 1 else 'under'} {who}, then {'the CHoCH' if lit else f'it turned {way}'}."  # fmt: skip
    return f"{who[0].upper()}{who[1:]} swept, then {'the CHoCH' if lit else f'price turned {way}'}."  # fmt: skip


def tf_name(tf):
    """A timeframe as its button says it: 1H, not 1h."""
    return {"1h": "1H", "4h": "4H", "1d": "daily"}.get(tf, tf)


def lasted(n, tf):
    """A stretch of the clock in words: 4 minutes, 2 hours."""
    m = n * G.TF_MIN[tf]
    if m == 60:
        return "1 hour"
    if m < 120:
        return f"{m} minute{'' if m == 1 else 's'}"
    if m >= 2880:  # nobody pictures 176 hours (25 Dec 2026, chart 9)
        return f"{m // 1440} days"
    return f"{m // 60} hours" + (f" and {m % 60} minutes" if m % 60 else "")


def wick_words(v, lit=True):
    """What the lower timeframe shows inside the wick, in two short lines. lit: Nexus still draws the break. When it does not, the words never
    name it: the reader would look for it and find another one (the critic, 25 Dec 2026)."""
    up = v["side"] == "over"
    there, back = ("up", "down") if up else ("down", "up")
    end = "high" if up else "low"
    head = f"{'Over' if up else 'Under'} {named(v['levels'])}, on {tf_name(v['low'])}:"
    if v["word"] == "waiting":
        return f"{head} no turn {back} yet.\nThe next candle may still bring it."
    if v["word"] == "failed":
        return f"{head} price went past the {end} again.\nNo turn came first, so there is no V."  # fmt: skip
    if v["word"] == "no turn":
        return f"{head} no turn {back} came in time.\nThere is no V."
    if v["word"] == "short":
        return f"{head} it turned {back}, but not far enough in time.\nThere is no V."
    arms = f"{there.capitalize()} in {lasted(v['in'], v['low'])}, back {back} in {lasted(v['out'], v['low'])}"  # fmt: skip
    name = f"{'CHoCH' if v['kind'] == 'choch' else 'BOS'} {back}"
    if v["word"] == "V":
        shape = f"{'an upside down' if up else 'a'} V"
        # "The sweep did not hold", then a good V with no word of it: the V came first (the critic, 26 Dec 2026)
        first = ", before the level broke" if v.get("broke_later") else ""
        if v.get("lost"):
            return f"{head} {shape} that did not hold.\n{arms}, then past the {end} again."  # fmt: skip
        return f"{head} {shape}{first}.\n{arms}{f', with the {name}' if lit else ''}."
    why = {"U": f"price rested at the {end}", "slow back": "too slow", "slow in": "it went there slowly", "wide": "wide and flat"}[v["word"]]  # fmt: skip
    return f"{head} {f'a {name}' if lit else f'it turned {back}'}, but no V.\n{arms}: {why}."  # fmt: skip


def broken(w, t, beside, instead, words, unlit):
    """The break Nexus draws at a candle, in the light. It keeps the last two: an older one is gone, then only what stays is lit. The play
    stopped there on 25 Dec 2026, chart 2: the first of two wicks had turned three breaks before."""
    try:
        return T.seen(w, [{"on": "break", "t": t}, *beside], words)[0]
    except SystemExit as e:
        if "no break" not in str(e):
            raise
    T.seen(w, instead, unlit)
    return None


def below(w, tf, wicks, turns):
    """What the lower timeframes show, from high to low: where the turn came first, then the wicks. The chart goes down once, one timeframe after
    the other, and comes back up once (the critic, 26 Dec 2026: it went down, up, down and up again)."""
    small, bad, trip = LOW[tf], [], {}
    ago = lambda v: (w["moment"] - v["from"]) // (G.TF_MIN[small] * MIN)  # noqa: E731
    down = [v for v in wicks if ago(v) <= FAR]
    for v in wicks:
        if (
            v not in down
        ):  # it stands left of the lower chart: its candle is lit up here, never drawn half
            at = v["at"] - (v["at"] - v["from"]) % v["step"]
            T.seen(w, [{"on": "candle", "t": at, "part": part(v)}], wick_words(v, False))  # fmt: skip
            time.sleep(READ)
    # the newest turn that had taken a level, seen where it began (the trader, 25 Dec 2026, 236)
    turns = [(c, t) for c, t in turns if t["v"] != "no level" and t.get("first")]
    far = lambda t: (w["moment"] - t["first"]["t"]) // (G.TF_MIN[DOWN[tf]] * MIN)  # noqa: E731
    if turns and far(turns[-1][1]) <= FAR:
        c, t = turns[-1]
        trip[DOWN[tf]] = [(far(t), lambda: came_first(w, tf, c, t))]
    for v in down:
        trip.setdefault(small, []).append((ago(v), lambda v=v: inside(w, v)))
    for low, looks in trip.items():
        # close by, or the V is five candles among two hundred (the critic, 25 Dec 2026)
        T.move(w, {"id": w["id"], "moment": w["moment"], "tf": low}, max(CLOSE, max(n for n, _ in looks) + CLOSE // 3))  # fmt: skip
        for _, look in looks:
            bad += look()
            time.sleep(READ)
    if trip:
        T.move(w, {"id": w["id"], "moment": w["moment"], "tf": tf})
    return bad


def part(v):
    return "high" if v["side"] == "over" else "low"


def inside(w, v):
    """One wick, read on the lower timeframe the chart stands on."""
    step, small, bad = G.TF_MIN[v["low"]] * MIN, v["low"], []
    point = {"on": "candle", "t": v["at"], "part": part(v)}
    # the level it took, which Nexus often does not draw down here (the critic, 26 Dec 2026: "Under PWL, on 1H: a V", and no PWL to see)
    at = {}
    for n, p in v.get("took", []):
        at.setdefault(p, []).append(n)
    end = max(v.get("done", v["at"]), v["at"] + 6 * step) - step
    level = [{"on": "path", "tag": f"{named(who)} {p:.2f}", "points": [{"t": min(v.get("start", v["from"]), v["at"] - 6 * step), "p": p}, {"t": min(end, w["moment"] - step), "p": p}]} for p, who in at.items()]  # fmt: skip
    if "done" not in v:
        T.seen(w, [point, *level], wick_words(v))
    else:
        end = v["broke"] - step
        on = {"on": "path", "tag": "", "points": [{"t": v["start"], "p": v["height"]}, {"t": v["at"], "p": v["point"]}, {"t": v["done"] - step, "p": v["height"]}]}  # fmt: skip
        told = broken(
            w, end, [on, *level], [on, *level], wick_words(v), wick_words(v, False)
        )
        name, way = "CHoCH" if v["kind"] == "choch" else "BOS", "down" if v["side"] == "over" else "up"  # fmt: skip
        if told and (told.get("word") != name or told.get("dir") != way or abs(told.get("price", 1e9) - v["line"]) > 1e-6):  # fmt: skip
            bad.append(f"Nexus shows {told.get('word')} {told.get('dir')} {told.get('price')} on {small}, it was {name} {way} {v['line']}")  # fmt: skip
    return bad


def told_turns(turns):
    """The turns worth a word: every one that had taken a level, else the last. The trader, 25 Dec 2026, chart 1: "this V btw". It had swept two
    highs, and the page spoke of the small turn after it alone."""
    level = [x for x in turns if x[1]["v"] != "no level"][-2:]
    # the newest is always told, or the last word on the way price goes is the wrong one (the critic, 26 Dec 2026: 8 of 298 stops)
    return level + [x for x in turns[-1:] if x not in level]


def since_told(v, cs):
    """A V whose point price has gone past by the moment it is shown is no good V any more (the critic, 26 Dec 2026: 15 of 70). The answer the
    reader gives stays the one of the next candle's close."""
    up = v["side"] == "under"
    past = any(c[0] >= v["back"] and (c[3] < v["point"] if up else c[2] > v["point"]) for c in cs)  # fmt: skip
    return {**v, "lost": True} if v["word"] == "V" and past else v


def first_words(t, tf, at, lit=True):
    """The turn one timeframe down, and how long before."""
    one, way = t["first"], "up" if t["dir"] == 1 else "down"
    early = (at - one["at"]) // (G.TF_MIN[one["tf"]] * MIN)
    if not early:  # nothing came first then (26 Dec 2026, chart 19: "it turned down first, at the same close")
        return f"On {tf_name(one['tf'])} it turned {way} at the same close.\nBoth timeframes turned together."  # fmt: skip
    when = f"{lasted(early, one['tf'])} earlier"
    n, high = one.get("again", 0), f"the {tf_name(tf)} {'CHoCH' if lit else 'turn'}"
    after = f"It turned back {'once' if n == 1 else 'twice' if n == 2 else f'{n} times'} before {high} came." if n else f"T{high[1:]} grew out of this one."  # fmt: skip
    return f"On {tf_name(one['tf'])} it turned {way} first, {when}.\n{after}"


def came_first(w, tf, c, t):
    """The turn where it began, on the lower timeframe the chart stands on."""
    one, small = t["first"], DOWN[tf]
    at, way = c[0] + G.TF_MIN[tf] * MIN, "up" if t["dir"] == 1 else "down"
    told = broken(w, one["t"], [], [{"on": "candle", "t": one["t"], "part": "close"}], first_words(t, tf, at), first_words(t, tf, at, False))  # fmt: skip
    if told and (told.get("word") != "CHoCH" or told.get("dir") != way or abs(told.get("price", 1e9) - one["level"]) > 1e-6):  # fmt: skip
        return [f"Nexus shows {told.get('word')} {told.get('dir')} {told.get('price')} on {small}, it was CHoCH {way} {one['level']}"]  # fmt: skip
    return []


def tell(w, tf, reads, cs, off, before=()):
    """The stretch just played, the newest things: candles that took a level, then the turn. before: (name, price) of what the stops before
    told as undone."""
    # wide again first: a hand may have moved the chart since the last step (26 Dec 2026)
    T.move(w, {**w, "tf": tf})
    bad = []
    pairs = list(zip(reads[1:], cs, strict=True))
    news = [(c, r) for r, c in pairs if r["did"]]
    # what was undone is told wherever it stands in the stretch (the critic, 26 Dec 2026: 23 of 141 died in silence)
    late = [c[0] for r, c in pairs if r.get("undone")][-2:]
    if far := [x for x in news[:-3] if x[0][0] not in late]:
        G.tell(w, earlier(far))
    shown = {c[0] for c, _ in news[-3:]} | set(late)
    turns, now = told_turns([(c, r["turn"]) for r, c in zip(reads[1:], cs, strict=True) if r["turn"]]), spoken(reads)  # fmt: skip
    turned, gone = {c[0]: t for c, t in turns}, {tuple(x) for x in before}
    for (
        r,
        c,
    ) in pairs:  # by the clock: on one candle the level before the turn (the critic, 26 Dec 2026)
        if c[0] in shown:
            gone |= {(x[0], x[2]) for x in r.get("undone", [])}
            for on, line in candle_lines(c, r, tf):
                T.seen(w, on, line)
        if c[0] not in turned:
            continue
        t = turned[c[0]]
        way = "up" if t["dir"] == 1 else "down"
        told = broken(w, c[0], [], [{"on": "candle", "t": c[0], "part": "close"}], turn_words(t, True, now, gone), turn_words(t, False, now, gone))  # fmt: skip
        if told and (told.get("word") != "CHoCH" or told.get("dir") != way or abs(told.get("price", 1e9) - t["level"]) > 1e-6):  # fmt: skip
            bad.append(f"Nexus shows {told.get('word')} {told.get('dir')} {told.get('price')}, it was CHoCH {way} {t['level']}")  # fmt: skip
    for on, line in upstairs(tf, reads, cs):
        T.seen(w, on, line)
    vees = [since_told(v, cs) for v in wicks(reads)[-3:]]
    bad += below(w, tf, [{**v, "broke_later": any(tuple(x) in gone for x in v.get("took", []))} for v in vees], turns)  # fmt: skip
    if off:
        G.tell(w, off)
    return bad


def upstairs(tf, reads, cs):
    """The newest candle one timeframe up that says another word of a level than the small one did: swept here and closed past there, or past
    here and only a wick there (the trader, 236: how the timeframes lean on each other)."""
    rows = [
        x
        for r in reads[1:]
        for x in r.get("bigger", [])
        if (x[2] == "past") != (x[3] == "past")
    ]
    if not rows:
        return []
    size, name = G.TF_MIN[UP[tf]] * MIN, tf_name(UP[tf])
    rows = [
        x
        for x in rows
        if x[0] == rows[-1][0]
        and x[2] == rows[-1][2]
        and side_of(x[1]) == side_of(rows[-1][1])
    ]
    a, last = rows[0][0], [c for c in cs if c[0] < rows[0][0] + size][-1]
    way = side_of(rows[0][1])
    who = named(with_price([[x[1], "", x[4]] for x in rows], ()))
    line = f"The {name} candle closed {way} {who}.\nPast it up there, not only a wick." if rows[0][2] == "past" else f"The {name} candle went {way} {who} and closed back.\nUp there it is only a wick."  # fmt: skip
    at = {}
    for x in rows:
        at.setdefault(x[4], []).append(x[1])
    on = [{"on": "path", "tag": f"{named(n)} {p:.2f}", "points": [{"t": min(a, last[0] - G.TF_MIN[tf] * MIN), "p": p}, {"t": last[0], "p": p}]} for p, n in list(at.items())[:3]]  # fmt: skip
    return [([{"on": "candle", "t": last[0], "part": "close"}, *on], line)]


MISS = dict(bigger="what the bigger candle said", did="what a candle did to a level", open="a level price is still past", turns="the turn", vees="the V inside a wick")  # fmt: skip


def alone():
    """One show at a time: a second answer given while the first one still played was dropped (the critic, 26 Dec 2026). The lock goes with the
    process that holds it."""
    global LOCK
    LOCK = open(T.path("taken.lock"), "a+", encoding="utf-8")  # noqa: SIM115  held until the process ends
    try:
        if os.name == "nt":
            import msvcrt

            LOCK.seek(0)
            msvcrt.locking(LOCK.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(LOCK, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        raise SystemExit("A show still runs. Answer when it has ended.") from None


def moments_of(day, tf, r):
    """The closes both readings are asked for: from the stop before on, and in front of it the small candles of the bigger one still open there."""
    now, step = r["moment"], G.TF_MIN[tf] * MIN
    begun = r.get("begun", now)
    if not r["stops"]:
        return [begun], 0
    cs, front = R.rows(day, tf, begun, now), []
    if tf in UP:
        first, open_ = r["stops"][0]["moment"], begun - begun % (G.TF_MIN[UP[tf]] * MIN)
        ms = [c[0] + step for c in R.rows(day, tf, open_ - 40 * step, begun)]
        old = [m for m in ms if m <= max(first, open_)]
        front = [
            m for m in old[-1:] + [m for m in ms if m > max(first, open_)] if m < begun
        ]
    return [*front, begun, *(c[0] + step for c in cs)], len(front)


def fault(n, words):
    """A fault of a drawing the eye found, written beside its chart: the page itself measures the newest candle alone."""
    all_ = done()
    all_[n - 1]["fault"] = sorted({*(all_[n - 1].get("fault") or []), words})
    with open(T.path(DONE) + ".new", "w", encoding="utf-8") as f:
        f.writelines(json.dumps(x) + "\n" for x in all_)
    os.replace(T.path(DONE) + ".new", T.path(DONE))


def say(file):
    alone()
    r = T.kept(CHART)
    if not r or r.get("end"):
        raise SystemExit("No chart is open: open.")
    with open(file, encoding="utf-8") as f:
        said = json.load(f)
    if r["stops"] and r["stops"][-1]["moment"] == r["moment"]:
        said = r["stops"].pop()["said"]
        print("Answered before: the first answer stands.")
        T.move(
            {"id": r["id"], "moment": r["moment"], "start": B.start(B.one(r["id"]))}, r
        )  # the show may have broken off on the lower timeframe
    day, tf, now, step = r["id"], r["tf"], r["moment"], G.TF_MIN[r["tf"]] * MIN
    lack = [k for k in ("over", "under", "did", "open", "turns", "vees", "bigger", "last") if k not in said]  # fmt: skip
    if lack:
        raise SystemExit(f"Say it whole first: {', '.join(lack)}.")
    newest = R.rows(day, tf, now - 1000 * step, now)[-1]
    if said["last"] != R.stamp(newest[0]):
        raise SystemExit(f"Read up to the newest candle first. The answer ends at {said['last']}.")  # fmt: skip
    begun = r.get("begun", now)
    cs = R.rows(day, tf, begun, now) if r["stops"] else []
    asked, front = moments_of(day, tf, r)
    script, truth, marks = ask(day, tf, asked)
    script, truth = script[front:], truth[front:]
    for x in (*script, *truth):  # a wick of before the chart began was never asked
        x["vees"] = [
            v
            for v in x["vees"]
            if v["back"] > (r["stops"][0]["moment"] if r["stops"] else now)
        ]
    right, got = want(truth, cs), want(script, cs)
    off, off2 = judge(right, said, T.DIGITS * newest[4]), judge(right, got, 0)
    if script[-1]["rest"] != truth[-1]["rest"]:
        off2.append("a level further off")
    if any((x["turn"] or {}).get(k) != (y["turn"] or {}).get(k) for x, y in zip(script, truth, strict=True) for k in ("first", "took")):  # fmt: skip
        off2.append("where a turn came first")
    w = {"id": day, "moment": now, "start": B.start(B.one(day))}
    spent = [tuple(x) for s in r["stops"] for x in s.get("used", [])]
    held = happened(spend(truth, spent), cs) if cs else []
    one = {"moment": now, "said": said, "script": got, "truth": right, "eye_wrong": off, "script_wrong": off2, "happened": held, "chart_wrong": [], "used": [[p, side_of(n)] for x in truth[1:] for n, how, p in x["did"] if how != "past"], "undone": [[n, p] for x in script[1:] for n, _, p in x.get("undone", [])]}  # fmt: skip
    r["stops"].append(one)
    T.kept(CHART, r)  # the verdict is kept before anybody reads it
    print(f"Said: {'right' if not off else 'WRONG ' + ', '.join(f'{k} {said[k]}, it was {right[k]}' for k in off)}. Script: {'right' if not off2 else 'WRONG ' + str(off2)}.")  # fmt: skip
    print("Happened: " + (", ".join(held) or "nothing yet"))
    over = over_now(len(r["stops"]), truth)
    ahead = [] if over else R.rows(day, tf, now, now + 60 * step)
    n = L.stop_at(ahead, *(said[k] and said[k][0] for k in ("over", "under")))
    turns = L.edges(tf, [c[0] + step for c in ahead])
    while n < len(ahead) and turns[n - 1]:
        n += 1
    ahead = ahead[:n]
    if over:
        print("The chart is done.", flush=True)
    else:
        then = ahead[-1][0] + step
        print(f"Next {len(ahead)}:\n" + table(day, tf, now, then))
        pairs(day, tf, ask(day, tf, [then])[2], then, now, since=now)
        sys.stdout.flush()
    miss = " ".join([L.misread([k for k in off if k in ("over", "under")], right), *(MISS[k] + "." for k in off if k in MISS)]).strip()  # fmt: skip
    one["chart_wrong"] = tell(
        w,
        tf,
        script,
        cs,
        miss and f"I missed: {miss}",
        [x for s in r["stops"][:-1] for x in s.get("undone", [])],
    )
    one["chart_wrong"] += show(w, script[-1], marks)
    if hidden := T.hidden():
        r["fault"] = sorted({*(r.get("fault") or []), *hidden})
        print("DRAWING FAULT: " + ". ".join(hidden))
    print(f"Nexus on the chart: {one['chart_wrong'] or 'the same'}.", flush=True)
    if over:
        r["end"] = True
        T.kept(CHART, r)
        eye, scr, bad = (any(x[k] for x in r["stops"]) for k in ("eye_wrong", "script_wrong", "chart_wrong"))  # fmt: skip
        with open(T.path(DONE), "a", encoding="utf-8") as f:
            f.write(json.dumps({**r, "eye": not eye, "script": not scr, "chart": not bad}) + "\n")  # fmt: skip
        return
    r["begun"], r["moment"] = now, ahead[-1][0] + step
    G.light(w, [])
    P.say(day, words(script[-1]) + " I press play.")
    for c in ahead:
        P.send_to(day, c[0] + step, tf)
        G.shown({**w, "moment": c[0] + step})
        if c is ahead[-1]:  # nothing of the last candle before the answer
            P.say(day, "I read it again before the script says it.")
        time.sleep(PACE)
    T.kept(CHART, r)


FIRST = 24  # the exam. 1 to 12 were warm up. At 24 the rule of a sweep before a turn grew truer (lab/turns.js, HOLD), so it began again


def exam():
    return done()[FIRST:]


def score():
    D.show(exam(), NEED, tfs=TFS, seen=counted(exam()))


if __name__ == "__main__":
    T.desk()
    do = sys.argv[1] if len(sys.argv) > 1 else ""
    if do == "open":
        open_chart()
    elif do == "say":
        say(sys.argv[2])
    elif do == "fault":
        fault(int(sys.argv[2]), " ".join(sys.argv[3:]))
    elif do == "in":
        within(sys.argv[2])
    elif do == "score":
        score()
    else:
        raise SystemExit(__doc__)
