"""The played round of levels and sessions (concept 3, the plan: blind-trial skill, references/plans/levels.md). Say it, then play it.

  python cockpit/lab/levels.py open       the next chart: its closed candles in numbers. One day gives five, from the 5m up to the daily
  python cockpit/lab/levels.py say FILE   what the reader says there: written down, judged, shown, then the chart plays on
  python cockpit/lab/levels.py score      the charts so far, and the situations seen

FILE holds {"over": [PRICE, NAMES] or null, "under": [PRICE, NAMES] or null, "session": NAME or null, "did": [[NAME, HOW], ...],
"clock": [WHAT, ...], "last": the newest candle read}.
over, under: the nearest level that stands above and below the last close, with all its names. A running session's high and low are not
levels yet. session: the one open at the last candle. did: what the candles since the last stop did to the levels said then, in time's
order: HOW is touched, wick or closed. NAMES as the chart has them: P4HH, P4HL, PDH, PDL, PWH, PWL, "Asia high", "New York PM low".
clock: what the clock changed since the last stop, in any order: "London opens", "London ends", "a new 4H", "a new day", "a new week", and
"midnight" for Berlin's on a chart with sessions (the critic, 25 Dec 2026: a session that opened and ended between two stops was ticked unasked).
The chart stops when a candle reaches a price the READER named, or after twelve candles, never because of what the code knows. The script
answers every close from the candles up to it. The judge reads the raw minutes alone (levels-check.js), with today's clock rule, for a
blind day stands in an old year."""

import json
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import deal as D  # noqa: E402
import played as R  # noqa: E402
import train as T  # noqa: E402

G, B, P, MIN = T.G, T.B, T.P, T.MIN
TFS, CHART, DONE = T.TFS, "levels-chart.json", "levels-played.jsonl"
MOST, LONG, PACE = (
    12,
    5,
    0.45,
)  # candles between two stops, stops of one chart, seconds a candle stands
CYCLE = (
    "5m",
    "15m",
    "1h",
    "5m",
    "15m",
    "4h",
    "5m",
    "15m",
    "1d",
    "5m",
    "15m",
)  # kill zones stand on the 5m and 15m alone
AHEAD, SPREAD = 40, {"5m": 330, "15m": 200, "1h": 110, "4h": 80, "1d": 60}
ZONES = ("Asia", "London", "New York AM", "New York Lunch", "New York PM")
# what has to happen live before the concept can be passed (the critic, 25 Dec 2026)
NEED = {
    "a session line taken over": 10,
    "a session line taken under": 10,
    "session touched over": 1,
    "session touched under": 1,
    **{f"{z} {w}": 2 for z in ZONES for w in ("opens", "ends", "taken")},
    "midnight ends a kill zone's line": 5,
    "a new 4H": 5,
    "a new day": 5,
    "a new week": 3,
    "two names at one price": 5,
    **{
        f"{p} {how} {side}": 2
        for p in ("P4", "PD")
        for how in ("wick", "closed")
        for side in ("over", "under")
    },
}
WORDS = {"touched": "touched {n} {p:.2f} to the tick", "wick": "went {s} {n} {p:.2f} and closed back", "closed": "closed {s} {n} {p:.2f}"}  # fmt: skip
SPAN = {
    "5m": 9,
    "15m": 12,
    "1h": 20,
    "4h": 40,
    "1d": 60,
}  # days of minutes the judge reads


def bars(day, tf, moment):
    """What the script reads: its timeframe and those the levels come from."""
    w = {"id": day, "moment": moment}
    return {k: [c[:5] for c in G.bars_at(w, k, 1000 if k == tf else 80)] for k in dict.fromkeys((tf, "1h", "4h", "1d", "1w"))}  # fmt: skip


def readings(day, tf, moments):
    """The script and the judge at each close, both cut at it."""
    b = bars(day, tf, moments[-1])
    # back from the first moment: from the last one, a daily chart picked 99 days ahead had no minutes at its first ones (25 Dec 2026)
    raw = T.minutes(day, moments[0] - SPAN[tf] * 1440 * MIN, moments[-1])
    got = json.loads(G.ask_node({"tf": tf, "moments": moments, "bars": b, "minutes": [c[:5] for c in raw]}, os.path.join("..", "lab", "levels-ask.js")))  # fmt: skip
    return got["script"], got["judge"]


def want(read, did):
    near = lambda x: [x["p"], sorted(x["names"])] if x else None  # noqa: E731
    return {"over": near(read["over"]), "under": near(read["under"]), "session": read["session"], "did": did}  # fmt: skip


def plain(names):
    """Names in any order and any spelling: capitals (24 Dec 2026: "New York lunch high" was called wrong), and NY for New York (25 Dec 2026)."""
    return sorted(re.sub(r"^ny\b", "new york", n.casefold()) for n in names)


def judge(truth, said, room):
    """What is wrong in an answer. room: how far a price by eye may be off."""
    out = []
    for k in ("over", "under"):
        a, b = truth[k], said.get(k)
        if (a is None) != (b is None) or (a and (abs(a[0] - b[0]) > room + 1e-9 or plain(a[1]) != plain(b[1]))):  # fmt: skip
            out.append(k)
    if plain([truth["session"] or ""]) != plain([said.get("session") or ""]):
        out.append("session")
    if [[*plain([n]), how] for n, how in truth["did"]] != [[*plain([n]), how] for n, how in said.get("did") or []]:  # fmt: skip
        out.append("did")
    if plain(truth.get("clock") or []) != plain(said.get("clock") or []):
        out.append("clock")
    return out


def clock(tf, reads, cs, since):
    """What the clock changed over these closes: sessions that open and end, a new 4H, day and week, and Berlin's midnight where sessions show."""
    out, was = [], since
    row = lambda r, p: [x for x in r["list"] if x[0].startswith(p)]  # noqa: E731
    for a, b, c in zip(reads, reads[1:], cs, strict=False):
        at = c[0] + G.TF_MIN[tf] * MIN
        if a["session"] != b["session"]:
            out += [f"{x['session']} {w}" for x, w in ((a, "ends"), (b, "opens")) if x["session"]]  # fmt: skip
        out += [name for p, name in (("P4", "a new 4H"), ("PD", "a new day"), ("PW", "a new week")) if row(a, p) != row(b, p)]  # fmt: skip
        if G.TF_MIN[tf] < 60 and day_of(was) != day_of(at):
            out.append("midnight")
        was = at
    return out


def met(reads, cs):
    """What each candle did to the two levels said at the stop before: [name, how], and the candle of each. reads: the levels at that stop
    and after each candle. Only while the level lives (his rule, 24 Dec 2026): from the first candle of a new period the old one is dead.
    Chart 9 would have called a low under Wednesday's low news on a Friday morning. A session's line lives while the reading itself lists it, so
    the first touch and Berlin's midnight end it for the script and the judge each by its own rule. Chart 68 told New York AM's high as closed
    over twice, by a candle that never came near it. A period's level stays after a close past it, and is then met from its other side."""
    out, at, dead, on = [], [], set(), {"over": 1, "under": -1}
    for n, c in enumerate(cs):
        stood, now = ({x[0]: x[1] for x in reads[m]["list"]} for m in (n, n + 1))
        for side, s in list(on.items()):
            x = reads[0][side]
            if not x:
                continue
            for name in x["names"]:
                if (now if name.startswith("P") else stood).get(name) != x["p"]:
                    dead.add(name)
            names = sorted(m for m in x["names"] if m not in dead)
            far = c[2] if s == 1 else c[3]
            if names and far * s >= x["p"] * s:
                how = "touched" if far == x["p"] else "closed" if c[4] * s > x["p"] * s else "wick"  # fmt: skip
                out += [[name, how] for name in names]
                at.append((c, "over" if s == 1 else "under", {"p": x["p"], "names": names}, how))  # fmt: skip
            if (c[4] - x["p"]) * s > 0:  # it stands on the other side now
                on[side] = -s
    return out, at


def day_of(ms):
    return T.G._there(ms).date()


def stop_at(cs, over, under):
    for n, c in enumerate(cs[:MOST], 1):
        if (over is not None and c[2] >= over) or (under is not None and c[3] <= under):
            return n
    return min(MOST, len(cs))


def light_of(name):
    """How the flashlight finds a level by its name."""
    if name.startswith("P"):
        return {"on": "level", "name": name}
    who, side = name.rsplit(" ", 1)
    return {"on": "session", "name": who, "side": side}


def ends(name):
    """What ends a level, for who listens."""
    if name.startswith("P"):
        return f"until the next {dict(P4='4H candle', PD='day', PW='week')[name[:2]]}"  # fmt: skip
    return "until a touch or midnight"


def say_near(read, side):
    """Each name with what ends it: at one price a session's line ends at the touch and the last 4H low stays (24 Dec 2026, chart 1)."""
    x = read[side]
    if not x:
        return f"No level {side} price."
    names = sorted(x["names"])
    if len(names) == 1:
        return f"{side.capitalize()} price: {names[0]} {x['p']:.2f}, {ends(names[0])}."  # fmt: skip
    short = lambda n: ends(n).replace(" or midnight", "").replace(" candle", "")  # noqa: E731  # one line a side (chart 40)
    return f"{side.capitalize()} price, {x['p']:.2f}: " + ", ".join(f"{n} {short(n)}" for n in names) + "."  # fmt: skip


def after(x):
    """What is left of the names at a price a candle met."""
    names = sorted(x["names"])
    gone = [n for n in names if not n.startswith("P")]
    stay = [n for n in names if n.startswith("P")]
    if len(names) == 1:
        return "Its line ends here." if gone else "The level stays."
    out = []
    if gone:
        out.append(f"{' and '.join(gone)} end{'s' if len(gone) == 1 else ''} here.")
    if stay:
        out.append(f"{' and '.join(stay)} stay{'s' if len(stay) == 1 else ''}.")
    return " ".join(out)


def words(read):
    open_ = f"{read['session']} is open." if read["session"] else ""
    return f"{say_near(read, 'over')}\n{say_near(read, 'under')}\n{open_}".strip()


def show(w, read):
    """Both levels in the light, each read back from the chart: its price under every name it has (the critic, 25 Dec 2026: of two names at
    one price only the first was looked at)."""
    on, bad = [], []
    for side in ("over", "under"):
        x = read[side]
        if x:
            on += [(light_of(n), n, x["p"]) for n in sorted(x["names"])]
    if not on:
        G.tell(w, words(read))
        return bad
    got = T.seen(w, [g for g, *_ in on], words(read))
    for (_, name, p), told in zip(on, got, strict=True):
        if abs(told.get("price", 1e9) - p) > 1e-6 or told.get("word") != name:
            bad.append(f"Nexus shows {told.get('word')} {told.get('price')}, it was {name} {p}")  # fmt: skip
    return bad


PAIR = {
    "a new 4H": "A new 4H candle began: P4HH and P4HL are the last one's now.",
    "a new day": "A new day began: PDH and PDL are yesterday's now.",
    "a new week": "A new week began: PWH and PWL are last week's now.",
}


def news(tf, changed):
    """What the clock did, told after the answer, the newest three lines. It was said while the chart played, a hint before the answer, and
    midnight and a new period were not told at all (25 Dec 2026)."""
    out = ["Midnight in Berlin: the kill zone lines of the day are dead."] if "midnight" in changed else []  # fmt: skip
    for x in dict.fromkeys(changed if G.TF_MIN[tf] < 60 else []):
        who, _, how = x.rpartition(" ")
        if how == "ends":
            out.append(f"{who} is over: its high and low are levels now.")
        elif how == "opens" and f"{who} ends" not in changed:
            out.append(f"{who} opened: its high and low still move.")
    return "\n".join((out + [v for k, v in PAIR.items() if k in changed])[-3:])


def tell(w, tf, reads, cs, off, since):
    """The stretch just played: the candle that met a level, then what stands now."""
    # wide again first: a hand may have moved the chart since the last step (26 Dec 2026)
    T.move(w, {**w, "tf": tf})
    bad = []
    now, (_, at) = reads[-1], met(reads, cs)
    for c, side, x, how in at[
        -2:
    ]:  # the stop is the first meeting, one candle can take both sides
        names = sorted(x["names"])
        part = None if how == "closed" else "high" if side == "over" else "low"
        line = f"This candle {WORDS[how].format(n=' and '.join(names), p=x['p'], s=side)}. {after(x)}"
        T.seen(w, [{"on": "candle", "t": c[0], **({"part": part} if part else {})}], line)  # fmt: skip
        for name in [n for n in names if not n.startswith("P")]:
            told = T.seen(w, [light_of(name)], line)[0]
            if told.get("end") != c[0]:
                bad.append(f"the line of {name} ends at {told.get('end')}, it was {c[0]}")  # fmt: skip
    if line := news(tf, clock(tf, reads, cs, since)):
        G.tell(w, line)
    if off:
        G.tell(w, f"I missed {off}. " + words(now))
    return bad


def happened(tf, reads, cs, since):
    """What these closes held, by the judge, and only what the answer has to say (the critic, 25 Dec 2026: "seen" ticked meetings nobody was
    asked about)."""
    out = []
    for _, side, x, how in met(reads, cs)[1]:
        for n in x["names"]:
            who = n[:2] if n.startswith("P") else "session"
            out += [f"{who} {how} {side}", *([] if who != "session" else [f"a session line taken {side}", n.rsplit(" ", 1)[0] + " taken"])]  # fmt: skip
    for n, c in enumerate(cs):
        for x in clock(tf, reads[n : n + 2], [c], cs[n - 1][0] + G.TF_MIN[tf] * MIN if n else since):  # fmt: skip
            lived = [y for y in reads[n]["list"] if not y[0].startswith("P")]
            out += [x] if x != "midnight" else ["midnight ends a kill zone's line"] if lived else []  # fmt: skip
    for side in ("over", "under"):
        x = reads[-1][side]
        out += ["two names at one price"] if x and len(x["names"]) > 1 else []
        out += [f"nothing {side} price"] if not x else []
    return out


def edges(tf, ts):
    """Whether a period or a session changes at each of these moments: what stood is over, and Nexus draws the new one with the next candle. A
    stop never stands there, so what the next candle can meet and what the chart shows are the same. The sessions are asked for all of them at
    once (25 Dec 2026: one question a candle made a new chart wait)."""
    spans = {"1d": [7 * 1440]}.get(tf, [1440] if tf == "4h" else [240, 1440])
    period = lambda t: any((t - (4 * 1440 * MIN if x == 7 * 1440 else 0)) % (x * MIN) == 0 for x in spans)  # noqa: E731  # fmt: skip
    if G.TF_MIN[tf] >= 60 or not ts:
        return [period(t) for t in ts]
    clock = json.loads(G.ask_node({"zones": [x for t in ts for x in (t - 1, t)]}, os.path.join("..", "lab", "levels-ask.js")))  # fmt: skip
    return [period(t) or clock[2 * n] != clock[2 * n + 1] or day_of(t - 1) != day_of(t) for n, t in enumerate(ts)]  # fmt: skip


def edge(tf, t):
    return edges(tf, [t])[0]


def can(what, tf):
    """Whether it can happen on this timeframe at all: a week's pair stands on the daily, kill zones under 1H, the 4H's pair up to 1H, the
    day's up to 4H."""
    if what == "a new week":
        return tf == "1d"
    if what == "two names at one price":
        return True
    if what.startswith("P4") or what == "a new 4H":
        return G.TF_MIN[tf] <= 60
    if what.startswith("PD") or what == "a new day":
        return G.TF_MIN[tf] <= 240
    return G.TF_MIN[tf] < 60


def played(tf, cs, read, i, turns):
    """What a chart from candle i on holds until it ends, stop by stop, as say() plays it. The dealer looked 40 candles ahead, and most charts
    were over before what they were dealt for had come (25 Dec 2026)."""
    out, stops = [], 1
    while stops <= LONG and i + 1 < len(cs):
        lines = [read[i][k] and read[i][k]["p"] for k in ("over", "under")]
        n = stop_at(cs[i + 1 :], *lines)
        while i + n + 1 < len(cs) and turns[i + n]:
            n += 1
        part = cs[i + 1 : i + n + 1]
        out += happened(tf, read[i : i + n + 1], part, cs[i][0] + G.TF_MIN[tf] * MIN)
        stops, was, i = stops + 1, i, i + n
        if stops > 2 and met(read[was : i + 1], part)[0]:  # fmt: skip
            break
    return out


def done():
    try:
        with open(T.path(DONE), encoding="utf-8") as f:
            return [json.loads(x) for x in f]
    except FileNotFoundError:
        return []


def candles(day, tf, now):
    """The candles a reader needs: those of the last two days on a chart with sessions, the last sixty on the others. Above the timeframe the
    4H, day and week candles as they stood, so every name can be found by reading."""
    step = G.TF_MIN[tf] * MIN
    many = {"5m": 340, "15m": 200, "1h": 60, "4h": 24, "1d": 24}[tf]
    first, hour, was = now - many * step, 60 * MIN, (now - 1) // (1440 * MIN) * 1440 * MIN - 1440 * MIN  # fmt: skip
    if step < hour and first > was:
        # 25 Dec 2026, chart 28: yesterday's high stood in the hours before the first 5m candle given, so it could not be read
        print("Yesterday's hours before them, 1h. Candle, high, low, close:")
        print(R.numbers(R.rows(day, "1h", was, -(-first // hour) * hour)))
    print(f"{tf}. Candle (its open, UTC), high, low, close:")
    print(R.numbers(R.rows(day, tf, now - many * step, now)))


def pick(day, tf, first, seen):
    """A moment on this day from first on (deal.py), never one where a period changes."""
    step = G.TF_MIN[tf] * MIN
    cs = R.rows(day, tf, first, first + (SPREAD[tf] + AHEAD) * step)
    ms = [c[0] + step for c in cs]
    if len(ms) <= AHEAD + 1:
        return -(-first // step) * step
    read, free = readings(day, tf, ms)[1], ms[: len(ms) - AHEAD]
    turns = edges(tf, ms)
    ok = [i for i in range(len(free)) if not turns[i]]
    lack = {k for k, n in NEED.items() if seen.get(k, 0) < n}
    return D.pick([ms[i] for i in ok], [played(tf, cs, read, i, turns) for i in ok], lack)  # fmt: skip


def open_chart():
    T.planned("levels")
    r, got = T.kept(CHART), exam()
    if r and not r.get("end"):
        print("The chart is still being played.")
    else:
        lack = {k for k, n in NEED.items() if D.counted(got).get(k, 0) < n}
        cycle = (
            D.thin(got, TFS)
            or [x for x in CYCLE if any(can(k, x) for k in lack)]
            or CYCLE
        )
        tf, same = D.next_tf(got, cycle)
        midnight, had = lambda d: B.start(B.one(d)), {x["id"] for x in done()}  # noqa: E731
        day = r["id"] if r and same else D.rare_day([midnight(d) for d in {x["id"] for x in got}], lambda: P.day("random", school=True, played=had)["id"], midnight, spare=P.unopened(had))  # fmt: skip
        first = r["moment"] if r and same else B.start(B.one(day)) + 60 * MIN
        r = {"id": day, "tf": tf, "moment": pick(day, tf, first, D.counted(got)), "stops": []}  # fmt: skip
    T.kept(CHART, r)
    w = {"id": r["id"], "moment": r["moment"], "start": B.start(B.one(r["id"]))}
    P.save_skill(r["id"], [])
    T.move(w, r)
    n = len(done()) + 1
    P.say(r["id"], f"Chart {n}, {G.NAMES.get(r['tf'], r['tf'].upper())}. I look for the nearest level over and under price.")  # fmt: skip
    print(f"Chart {n}.", end=" ")
    candles(r["id"], r["tf"], r["moment"])


def misread(off, truth):
    out = [say_near({k: truth[k] and {"p": truth[k][0], "names": truth[k][1]}}, k) for k in ("over", "under") if k in off]  # fmt: skip
    return " ".join(out + [f"the {dict(session='open session', did='meeting', clock='turn of the clock')[k]}" for k in ("session", "did", "clock") if k in off])  # fmt: skip


def say(file):
    r = T.kept(CHART)
    if not r or r.get("end"):
        raise SystemExit("No chart is open: open.")
    with open(file, encoding="utf-8") as f:
        said = json.load(f)
    if r["stops"] and r["stops"][-1]["moment"] == r["moment"]:
        said = r["stops"].pop()["said"]
        print("Answered before: the first answer stands.")
    day, tf, now, step = r["id"], r["tf"], r["moment"], G.TF_MIN[r["tf"]] * MIN
    lack = [
        k for k in ("over", "under", "session", "did", "clock", "last") if k not in said
    ]
    if lack:
        raise SystemExit(f"Say it whole first: {', '.join(lack)}.")
    newest = R.rows(day, tf, now - 1000 * step, now)[-1]
    last = R.stamp(newest[0])
    if said["last"] != last:
        raise SystemExit(f"Read up to the newest candle first. The answer ends at {said['last']}.")  # fmt: skip
    begun = r.get("begun", now)
    cs = R.rows(day, tf, begun, now) if r["stops"] else []
    script, truth = readings(day, tf, [begun, *(c[0] + step for c in cs)])
    right = want(truth[-1], met(truth, cs)[0])
    got = want(script[-1], met(script, cs)[0])
    right["clock"], got["clock"] = (clock(tf, x, cs, begun) for x in (truth, script))
    off, off2 = judge(right, said, T.DIGITS * newest[4]), judge(right, got, 0)
    if script[-1]["list"] != truth[-1]["list"]:
        off2.append("a level further off")
    w = {"id": day, "moment": now, "start": B.start(B.one(day))}
    one = {"moment": now, "said": said, "script": got, "truth": right, "eye_wrong": off, "script_wrong": off2, "happened": happened(tf, truth, cs, begun) if cs else [], "chart_wrong": []}  # fmt: skip
    r["stops"].append(one)
    T.kept(CHART, r)  # the verdict is kept before anybody reads it
    print(f"Said: {'right' if not off else 'WRONG ' + ', '.join(f'{k} {said[k]}, it was {right[k]}' for k in off)}. Script: {'right' if not off2 else 'WRONG ' + str(off2)}.")  # fmt: skip
    print("Happened: " + (", ".join(one["happened"]) or "nothing yet"))
    over = (right["did"] and len(r["stops"]) > 2) or len(r["stops"]) > LONG
    ahead = [] if over else R.rows(day, tf, now, now + 60 * step)
    n = stop_at(ahead, *(said[k] and said[k][0] for k in ("over", "under")))
    while n < len(ahead) and edge(tf, ahead[n - 1][0] + step):
        n += 1
    ahead = ahead[:n]
    print("The chart is done." if over else f"Next {len(ahead)}:\n" + R.numbers(ahead), flush=True)  # fmt: skip
    one["chart_wrong"] = tell(w, tf, script, cs, misread(off, right), begun)  # fmt: skip
    one["chart_wrong"] += show(w, script[-1])
    if (
        hidden := T.hidden()
    ):  # what the page itself measured (25 Dec 2026: two charts were counted as clean by eye)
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
    P.say(
        day,
        words(script[-1]) + " I press play.",
    )
    for c in ahead:
        P.send_to(day, c[0] + step, tf)
        G.shown({**w, "moment": c[0] + step})
        if c is ahead[-1]:  # nothing of the last candle before the answer
            P.say(day, "I read it again before the script says it.")
        time.sleep(PACE)
    T.kept(CHART, r)


def exam():
    """The charts that count: from the one the critic's repairs began with."""
    return [x for x in done() if x["stops"] and "happened" in x["stops"][0]]


def score():
    D.show(exam(), NEED, tfs=TFS)


if __name__ == "__main__":
    T.desk()
    do = sys.argv[1] if len(sys.argv) > 1 else ""
    if do == "open":
        open_chart()
    elif do == "say":
        say(sys.argv[2])
    elif do == "score":
        score()
    else:
        raise SystemExit(__doc__)
