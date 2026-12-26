"""The training: one concept at a time, by eye, by script and by the raw minutes (the trader, 24 Dec 2026: "read the chart with your own
eyes first and write your answer down. Only then let the script answer. Then check both against the raw candles").

  python cockpit/lab/train.py deal CONCEPT N      N charts never asked before, the first one on the desk
  python cockpit/lab/train.py look K              chart K of them, bare, it stands until the next is asked
  python cockpit/lab/train.py answer FILE         the answers by eye, a list in the order dealt. Then the script answers, the minutes judge both,
                                                  and each chart comes back with what was read lit on it
  python cockpit/lab/train.py again               the last charts read again by the script and shown, nothing graded
  python cockpit/lab/train.py score               the last 20 of each concept: by eye, by script, faults of the drawings
  python cockpit/lab/train.py fault N WORDS           a drawing fault seen on chart N of the last answers
  python cockpit/lab/train.py stress CONCEPT N    no chart: the script against the minutes at N random moments, hard ones first

Passed: 19 of the last 20 by eye, 19 by script, no drawing fault, all after the last change of a rule. The desk is a training desk
(NEXUS_JOURNAL_DIR), never his. No market and no date is ever said."""

import argparse
import json
import os
import random
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import playground as G  # noqa: E402

P, B, MIN = G.P, G.blind_days, G.MIN
EYE = 0.25  # how far a price by eye may be off, in average candles
# in the played rounds the reader gets numbers, six digits long. Nothing more is allowed: on chart 55 of structure the turn before the
# newest one was named, 0.05 off, and counted as right (the critic, 25 Dec 2026)
DIGITS = 6e-6  # of the price
TFS = ("5m", "15m", "1h", "4h", "1d")
FORM = {
    "candles": '{"side": "up|down|flat", "kind": "strength|shift up|shift down|indecision|flat", "past": "closed over|closed under|wick over|wick under|both wicks|inside", "word 1": "HH|LH|HL|LL|High|Low", "price 1": PRICE, ... "word 4", "price 4"}  the last four swing points of Nexus, the newest last. Only those on the screen. On 5m and 15m the dashed swings too: "dash 1": "HH|LH|HL|LL|High|Low", "dash price 1": PRICE, ...',
    "structure": '{"break 1": "BOS up|BOS down|CHoCH up|CHoCH down", "level 1": PRICE, "turn 1": "DD HH:MM", "shut 1": "DD HH:MM", ... "break 3", "newest": "closed|open|none", "internal": "up|down|mixed", "swing": "up|down|mixed", "swing turn": "HH|LH|HL|LL|High|Low", "swing price": PRICE, "swing at": "DD HH:MM", "swing made": "DD HH:MM", "next up": PRICE or null, "next down": PRICE or null}  the last three breaks whose turn is on the screen, the newest last, found on bare candles: the candle that made the turn and the one that closed past it, in UTC. swing: the last turn that stands, on this timeframe, and the candle that made it stand',
}


def bars(day, moment):
    w = {"id": day, "moment": moment}
    return {tf: [c[:5] for c in G.bars_at(w, tf, 1000)] for tf in TFS}


# ---- the raw minutes, read apart from the script: its own candles, its own words
def minutes(day, a, b, tf="1m"):
    """The closed candles from a to b in pieces: the desk hands out 5,000 at a time."""
    out, step = [], 3000 * MIN * G.TF_MIN[tf]
    while a < b:
        out += B.candles(day, tf, a, min(b, a + step) - 1, until=b)["candles"]
        a += step
    return out


def built(day, tf, moment, n):
    """The last n closed candles of a timeframe, put together minute by minute."""
    step = G.TF_MIN[tf] * MIN
    end = moment // step * step
    back = n + 1
    while True:
        box = {}
        for t, o, h, l, c, *_ in minutes(day, end - back * step, end):  # noqa: E741
            k = t - t % step
            if k not in box:
                box[k] = [k, o, h, l, c]
            else:
                x = box[k]
                box[k] = [k, x[1], max(x[2], h), min(x[3], l), c]
        if len(box) >= n or back > 3 * n + 50:
            return [box[k] for k in sorted(box)][-n:]
        back += n  # quiet stretches have no candle at all, so more time holds as many of them


RAW_MIN = 15000  # minutes put together for the second reading: every candle on 5m to 1h that can still matter, the last ten on the daily


def judged(day, tf, moment):
    """The candles the second reading gets: the newest ones put together from the raw minutes, older ones as they are kept. Both readings on
    the same kept candles would miss the same wrong close (the critic, 24 Dec 2026)."""
    out = bars(day, moment)
    raw = built(day, tf, moment, max(10, RAW_MIN // G.TF_MIN[tf] // 2))
    step = G.TF_MIN[tf] * MIN
    out[tf] = [c for c in out[tf] if c[0] < raw[0][0]] + raw + [c for c in out[tf] if c[0] + step > moment]  # fmt: skip
    return out


def shape(o, h, l, c):  # noqa: E741
    if h == l:
        return "flat"
    share = {"strength": abs(c - o), "shift down": h - max(o, c), "shift up": min(o, c) - l}  # fmt: skip
    for word in ("strength", "shift up", "shift down"):
        if share[word] / (h - l) >= 0.5:
            return word
    return "indecision"


def second(day, tf, moment, concept="candles"):
    """The second build's reading (lab/concepts-check.js): the swing points, or the structure."""
    ask = [{"concept": concept, "tf": tf, "moment": moment, "bars": judged(day, tf, moment)}]  # fmt: skip
    return json.loads(G.ask_node(ask, os.path.join("..", "lab", "concepts-check.js")))[
        0
    ]


def raw_candles(day, tf, moment):
    rows = built(day, tf, moment, 2)
    (_, _, ph, pl, _), (_, o, h, l, c) = rows[-2:]  # noqa: E741
    past = "inside"
    if h > ph:
        past = "wick over"
    if l < pl:
        past = "both wicks" if h > ph else "wick under"
    if c > ph:
        past = "closed over"
    if c < pl:
        past = "closed under"
    return {
        "side": "flat" if c == o else "up" if c > o else "down",
        "kind": shape(o, h, l, c),
        "past": past,
        **second(day, tf, moment),
    }


def raw_structure(day, tf, moment):
    return second(day, tf, moment, "structure")


RAW = {"candles": raw_candles, "structure": raw_structure}


# ---- what the reading looks like on the chart: the flashlight on each thing, and what the light has to say of it
def show_candles(tf, got):
    """Each step: what is lit, the words, and the numbers the chart itself must give back."""
    at = got["at"]
    last, before = ({"on": "candle", "t": at[k]} for k in ("last", "before"))
    side = {"up": "It closed up", "down": "It closed down", "flat": "It closed where it opened"}[got["side"]]  # fmt: skip
    yield [last], f"{G.NAMES.get(tf, tf.upper())}, the last closed candle. {side}, {{1.open}} to {{1.close}}.", {}  # fmt: skip
    part = {"strength": "body", "shift up": "lower wick", "shift down": "upper wick"}.get(got["kind"])  # fmt: skip
    kinds = {"strength": f"Strength {got['side']}: the body is half of it or more.", "shift up": "Pushed down and bought back: the lower wick is half of it or more.", "shift down": "Pushed up and sold back: the upper wick is half of it or more.", "indecision": "Indecision: no part is half of it, no side won.", "flat": "Flat: price did not move."}  # fmt: skip
    yield [{**last, "part": part} if part else last], kinds[got["kind"]], {}
    past = {"closed over": "It closed over the candle before", "closed under": "It closed under the candle before", "wick over": "Only its wick went over the candle before", "wick under": "Only its wick went under the candle before", "both wicks": "Its wicks went past both ends of the candle before", "inside": "It stayed inside the candle before"}  # fmt: skip
    yield [before, last], f"{past[got['past']]}, {{1.low}} to {{1.high}}.", {}
    points = [{"on": "swing", "t": t} for t in got["points"]]
    named = ", ".join(f"{{{k}.word}} {{{k}.price}}" for k in range(1, len(points) + 1))
    whose = (
        "1H swing" if tf in ("5m", "15m") else f"{G.NAMES.get(tf, tf.upper())} swing"
    )
    yield points, f"{whose}, as Nexus names it: {named}.", {k: {"word": got[f"word {k + 1}"], "price": got[f"price {k + 1}"]} for k in range(len(points))}  # fmt: skip
    inner = [{"on": "inner", "t": t} for t in got.get("inner", [])]
    if inner:
        turns = ", ".join(f"{{{k}.word}} {{{k}.price}}" for k in range(1, len(inner) + 1))  # fmt: skip
        yield inner, f"The dashed line is the {tf}'s own swing: {turns}.", {k: {"word": got[f"dash {k + 1}"], "price": got[f"dash price {k + 1}"]} for k in range(len(inner))}  # fmt: skip


def show_structure(tf, got):
    """What makes it, thing by thing: the swing turn and the candle that made it stand, each break with its turn and its close, the table, what is next."""
    at, name = got["at"], G.NAMES.get(tf, tf.upper())
    word = got.get("swing turn")
    if word:
        top = word in ("HH", "LH", "High")
        side = "low is the lowest" if top else "high is the highest"
        yield [{"on": "inner" if at["inner"] else "swing", "t": at["turn"], "how": True}], f"{name}, the last swing {'high' if top else 'low'}, {{1.word}} {{1.price}}. It stands since a later candle's {side} of ten.", {0: {"word": word, "price": got["swing price"]}}  # fmt: skip
    for k, t in enumerate(at["breaks"], 1):
        if t is None:  # Nexus took it off the chart, nothing to point at
            continue
        word, side = got[f"break {k}"].split()
        turn, where = ("high", "over") if side == "up" else ("low", "under")
        last = got["newest"] == "open" and k == len(at["breaks"])
        why = f"The break before went {'the other' if word == 'CHoCH' else 'the same'} way: {word} {side}."  # fmt: skip
        did = f"is {where} it now, but still open: nothing counts yet." if last else f"closed {where} it."  # fmt: skip
        yield [{"on": "break", "t": t, "how": True}], f"The small {turn} {{1.price}}. A later candle {did} {why}", {0: {"word": word, "dir": side, "price": got[f"level {k}"]}}  # fmt: skip
    row = {"5m": "5m", "15m": "15m", "1h": "1H", "4h": "4H", "1d": "Daily"}[tf]
    one, two, live = got["internal"], got["swing"], at["live"]
    past = "over the last swing high" if live in ("HH", "High") else "under the last swing low" if live in ("LL", "Low") else None  # fmt: skip
    # the live turn passed no swing turn: both turns name one way, or they do not and the swing stays
    ways = {**dict.fromkeys(("HH", "High", "HL"), "up"), **dict.fromkeys(("LH", "LL", "Low"), "down")}  # fmt: skip
    agree = live and ways[live] == ways.get(got.get("swing turn"))
    why = f"price went {past}" if past else f"{got.get('swing turn')} and {live} both say {ways[live]}" if agree else "no swing turn passed since, so it stays"  # fmt: skip
    yield [{"on": "table", "tf": row}], f"Internal\u00a0{one}: the way of the last break. Swing\u00a0{two}: {why}.", {0: {"internal": one, "swing": two}}  # fmt: skip
    lit, words = [], []
    for side, where in (("up", "over"), ("down", "under")):
        p = got[f"next {side}"]
        if p is None:
            words.append(f"No new turn to break {side} yet.")
            continue
        word = "BOS" if one == side else "CHoCH" if one != "mixed" else "break"
        end = at["last"] + 12 * G.TF_MIN[tf] * MIN
        lit.append({"on": "path", "tag": f"{word} {side}", "points": [{"t": at[side], "p": p}, {"t": end, "p": p}]})  # fmt: skip
        words.append(f"A close {where} {p:.2f}: {word} {side}.")
    if lit:
        yield lit, "What comes next. " + " ".join(words), {}


SHOW = {"candles": show_candles, "structure": show_structure}


# ---- the round
def path(name):
    return os.path.join(P._dir(), name)


def kept(name, new=None):
    if new is not None:
        with open(path(name), "w", encoding="utf-8") as f:
            json.dump(new, f)
        return new
    try:
        with open(path(name), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def rows():
    try:
        with open(path("trained.jsonl"), encoding="utf-8") as f:
            return [json.loads(line) for line in f]
    except FileNotFoundError:
        return []


def script(items):
    """The script's reading of each {concept, id, tf, moment}."""
    asks = []
    for s in items:
        asks.append({"concept": s["concept"], "tf": s["tf"], "moment": s["moment"], "bars": bars(s["id"], s["moment"])})  # fmt: skip
    return json.loads(G.ask_node(asks, os.path.join("..", "lab", "concepts.js")))


def wrong(truth, said, room=0.0):
    """The parts that are not right. room: how far a price may be off."""
    out = []
    for k, v in truth.items():
        x = said.get(k) if isinstance(said, dict) else None
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            if not isinstance(x, (int, float)) or abs(v - x) > room + 1e-9:
                out.append(k)
        elif x != v:
            out.append(k)
    # a point named that is not there is wrong too: a daily has as many as its 40 candles show
    more = said if isinstance(said, dict) else {}
    return out + [k for k in more if k.startswith(("word ", "price ", "dash ", "break ", "level ", "turn ", "shut ")) and k not in truth]  # fmt: skip


NAMES = {"HH", "LH", "HL", "LL", "High", "Low"}
WAYS = {"up", "down", "mixed"}
KNOWN = {
    "candles": {
        "side": {"up", "down", "flat"},
        "kind": {"strength", "shift up", "shift down", "indecision", "flat"},
        "past": {"closed over", "closed under", "wick over", "wick under", "both wicks", "inside"},
        "word": NAMES, "dash": NAMES,
    },
    "structure": {
        "break": {"BOS up", "BOS down", "CHoCH up", "CHoCH down"},
        "newest": {"closed", "open", "none"}, "internal": WAYS, "swing": WAYS, "swing turn": NAMES,
    },
}  # fmt: skip


def unclear(concept, said):
    """What an answer says in no word of its form. Asked before anything is shown: 24 Dec 2026 a whole round said "BOS" without
    its way, was held against the truth and lost. It reads the answer alone, never the truth."""
    if not isinstance(said, dict):
        return ["an answer is one list of names and values"]
    known, out = KNOWN[concept], []
    for k, v in said.items():
        words = known.get(k) or known.get(k.rstrip(" 0123456789"))
        if words and v not in words:
            out.append(f"{k}: {v}, it is one of {', '.join(sorted(words))}")
    return out + [f"{k}: not said" for k in known if k in ("side", "kind", "past", "newest", "internal", "swing") and k not in said]  # fmt: skip


def average(day, tf, moment):
    return G.averages(G.bars_at({"id": day, "moment": moment}, tf, 200))[-1]


def desk():
    if not os.environ.get("NEXUS_JOURNAL_DIR"):
        raise SystemExit("Only on a training desk: set NEXUS_JOURNAL_DIR. Without it this is his chart.")  # fmt: skip


PLANS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".claude", "skills", "blind-trial", "references", "plans")  # fmt: skip


def planned(concept, root=PLANS):
    """No chart before the thinking (the trader, 24 Dec 2026: "think deeply how to do tests"). Candles were passed before this rule."""
    page = os.path.join(root, f"{concept}.md")
    if concept != "candles" and not os.path.exists(page):
        raise SystemExit(f"No plan for {concept} yet. Read references/how-we-test.md, answer its eight questions in references/plans/{concept}.md, then deal.")  # fmt: skip


def deal(concept, n):
    planned(concept)
    if kept("round.json") and not kept("round.json").get("done"):
        raise SystemExit("The last charts wait for their answers: answer FILE.")
    rnd = random.SystemRandom()
    asked = {r["id"] for r in rows()}
    had = [r["tf"] for r in rows() if r["concept"] == concept]
    items = []
    for _ in range(n):
        tf = min(TFS, key=lambda x: (had.count(x), rnd.random()))
        had.append(tf)
        while True:
            day = P.day("random", school=True)["id"]
            if day not in asked:
                break
        asked.add(day)
        at = B.start(B.one(day)) + rnd.randrange(8 * 12, 22 * 12) * 5 * MIN
        items.append({"concept": concept, "id": day, "tf": tf, "moment": at})
    kept("round.json", {"items": items, "at": G.desk_clock.now_ms()})
    print(FORM[concept])
    for i, s in enumerate(items, 1):
        print(f"{i}. {s['tf']}, {G.clock(s['moment'], B.start(B.one(s['id'])))}")
    look(1)


def look(k):
    """Chart k of the round as it is, for the eye: nothing drawn, wide, and it stands until the next one is asked."""
    items = kept("round.json")["items"]
    s = items[k - 1]
    w = {"id": s["id"], "moment": s["moment"], "start": B.start(B.one(s["id"]))}
    G.P.save_skill(s["id"], [])
    move(w, s)
    G.tell(w, f"Chart {k} of {len(items)}. I read it by eye first.")


def move(w, s, many=None):
    """The chart to a timeframe, wide, or so many candles when something small is looked at from close by."""
    # no words on the way: the last chart's stood under this one until it had arrived (25 Dec 2026, chart 23 of the levels). The new ones come
    # after it, as a page that opens another day leaves out what was said before it
    P.say(s["id"], "")
    P.send_to(s["id"], s["moment"], s["tf"], min(many or 9999, G.wide(w, s["tf"])) * G.TF_MIN[s["tf"]] * MIN)  # fmt: skip
    G.shown(w)


def seen(w, on, words, wait=60):
    """The light's answer. A page still on its way to the day has not answered yet: waited for, never taken for a wrong chart (24 Dec 2026)."""
    end = time.time() + wait
    while (told := G.light(w, on, words)) is None:
        if time.time() > end:
            raise SystemExit("No page of the training desk is open on this day, so nothing was checked.")  # fmt: skip
        time.sleep(0.5)
    place = told[0].get("newest") if told else None
    if told and not place:
        # not measured is not clean (the critic, 25 Dec 2026)
        HIDDEN.append("the page could not find the newest candle")
    if place and place.get("at", 0) > EDGE:
        # the wide view was lost once and nobody but the eye saw it (26 Dec 2026)
        HIDDEN.append(f"the newest candle stands at {place['at']} percent, not at 70")
    if place and place["under"]:
        HIDDEN.append(f"the newest candle lies under {' and '.join(place['under'])}")
    return told


EDGE = 85  # percent of the width: past it the view is not the wide one asked for
HIDDEN = []  # what the page itself measured as hidden, since the last look


def hidden():
    out = sorted(set(HIDDEN))
    HIDDEN.clear()
    return out


def show(items, stand):
    """Each chart again, the reading pointed at a step at a time. The chart's own numbers are held against the raw minutes."""
    for i, s in enumerate(items, 1):
        w = {"id": s["id"], "moment": s["moment"], "start": B.start(B.one(s["id"]))}
        G.P.save_skill(s["id"], [])
        move(w, s)
        off = []
        for on, words, must in SHOW[s["concept"]](s["tf"], s["script"]):
            told = seen(w, on, words)
            for n, facts in must.items():
                it = told[n] if n < len(told) else {}
                off += [f"{k} {it.get(k)}, it was {v}" for k, v in facts.items() if (abs(it.get(k, 1e9) - v) > 1e-6 if isinstance(v, float) else it.get(k) != v)]  # fmt: skip
        print(f"{i}. shown" + (f", WRONG on the chart: {'. '.join(off)}" if off else ""), flush=True)  # fmt: skip
        if off:
            fault(i, "the light: " + ". ".join(off))
        if i < len(items):  # the last one stays lit: he looks at it and says yes or no
            time.sleep(stand)
            G.light(w, [])


def answer(file, stand):
    r = kept("round.json")
    if not r or r.get("done"):
        raise SystemExit("Nothing waits for an answer: deal.")
    with open(file, encoding="utf-8") as f:
        said = json.load(f)
    items = r["items"]
    if len(said) != len(items):
        raise SystemExit(f"{len(items)} charts were dealt, {len(said)} answers came.")
    bad = [f"{i}. {x}" for i, (s, a) in enumerate(zip(items, said, strict=True), 1) for x in unclear(s["concept"], a)]  # fmt: skip
    if bad:
        raise SystemExit(
            "Nothing was shown. Say it whole first:\n  " + "\n  ".join(bad)
        )
    # the eye is written down before anything answers it
    kept("round.json", {**r, "eye": said})
    out = []
    for i, (s, eye, code) in enumerate(zip(items, said, script(items), strict=True), 1):
        truth, unit = (
            RAW[s["concept"]](s["id"], s["tf"], s["moment"]),
            average(s["id"], s["tf"], s["moment"]),
        )
        row = {**s, "at": G.desk_clock.now_ms(), "eye": eye, "script": code, "truth": truth, "unit": unit,
               "eye_wrong": wrong(truth, eye, EYE * unit), "script_wrong": wrong(truth, code)}  # fmt: skip
        out.append(row)
        print(f"{i}. {s['tf']}: eye {'right' if not row['eye_wrong'] else 'WRONG'}, script {'right' if not row['script_wrong'] else 'WRONG'}")  # fmt: skip
        for who, bad in (("eye", row["eye_wrong"]), ("script", row["script_wrong"])):
            for k in bad:
                print(f"     {who}: {k} {row[who].get(k)}, it was {truth.get(k)}")
    with open(path("trained.jsonl"), "a", encoding="utf-8") as f:
        f.writelines(json.dumps(x) + "\n" for x in out)
    kept("round.json", {"items": out, "done": True})
    show(out, stand)


def fault(n, words):
    """A fault of a drawing, written beside its chart."""
    s = kept("round.json")["items"][n - 1]
    all_ = rows()
    for x in all_:
        if x["id"] == s["id"] and x["concept"] == s["concept"]:
            x["fault"] = words
    with open(path("trained.jsonl"), "w", encoding="utf-8") as f:
        f.writelines(json.dumps(x) + "\n" for x in all_)


def score():
    got = rows()
    for c in dict.fromkeys(r["concept"] for r in got):
        l = [r for r in got if r["concept"] == c]  # noqa: E741
        last = l[-20:]
        eye, code = (sum(not r[k] for r in last) for k in ("eye_wrong", "script_wrong"))
        bad = sum(bool(r.get("fault")) for r in last)
        done = len(last) == 20 and eye >= 19 and code >= 19 and not bad
        print(f"{c}: {len(l)} charts. The last {len(last)}: eye {eye}, script {code}, drawing faults {bad}. {'PASSED' if done else 'Not passed.'}")  # fmt: skip


def hard(day):
    """The moments of a day where a candle is easy to get wrong: the opens of a day, a week, a 4H, and a minute beside them."""
    s = B.start(B.one(day))
    week = G.opened(s, 10080 * MIN)
    for t in (week, week + 7 * 1440 * MIN, s + 60 * MIN, s + 120 * MIN, s + 600 * MIN):
        yield from (t - MIN, t, t + MIN, t + 7 * MIN)


def stress(concept, n):
    """The script against the minutes, no chart. One value in each hundred is spoilt on purpose and must be found."""
    rnd = random.Random(7)
    days = [d for d in B.rows() if G.may_look(d)]
    rnd.shuffle(days)
    items = []
    for day in days:
        s = B.start(B.one(day))
        at = [*hard(day)][:: rnd.choice((1, 2, 3))] + [s + rnd.randrange(1440) * MIN for _ in range(6)]  # fmt: skip
        items += [{"concept": concept, "id": day, "tf": rnd.choice(TFS), "moment": t} for t in at]  # fmt: skip
        if len(items) >= n:
            break
    items, bad, spoilt, found = items[:n], 0, 0, 0
    t0 = time.monotonic()
    for i, (s, code) in enumerate(zip(items, script(items), strict=True)):
        truth = RAW[concept](s["id"], s["tf"], s["moment"])
        off = wrong(truth, code)
        if off:
            bad += 1
            if bad < 6:
                print(s["tf"], G.clock(s["moment"], B.start(B.one(s["id"]))), {k: (code.get(k), truth[k]) for k in off})  # fmt: skip
        if i % 10 == 0:
            k = rnd.choice(list(truth))
            v = truth[k]
            spoilt += 1
            found += wrong({**truth, k: v + 0.01 if isinstance(v, float) else "x"}, code) != off  # fmt: skip
    print(f"{concept}: {len(items)} moments, {bad} differ. {found} of {spoilt} spoilt ones found. {time.monotonic() - t0:.0f} s")  # fmt: skip
    return bad == 0 and found == spoilt


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)  # fmt: skip
    sub = a.add_subparsers(dest="do", required=True)
    p = sub.add_parser("deal")
    p.add_argument("concept", choices=FORM)
    p.add_argument("n", type=int)
    p = sub.add_parser("look")
    p.add_argument("k", type=int)
    p = sub.add_parser("answer")
    p.add_argument("file")
    p.add_argument("--stand", type=float, default=5)
    p = sub.add_parser("again")
    p.add_argument("--stand", type=float, default=5)
    sub.add_parser("score")
    p = sub.add_parser("fault")
    p.add_argument("n", type=int)
    p.add_argument("words")
    p = sub.add_parser("stress")
    p.add_argument("concept", choices=FORM)
    p.add_argument("n", type=int)
    a = a.parse_args(argv)
    desk()
    if a.do == "deal":
        deal(a.concept, a.n)
    elif a.do == "answer":
        answer(a.file, a.stand)
    elif a.do == "look":
        look(a.k)
    elif a.do == "again":
        items = kept("round.json")[
            "items"
        ]  # read again: a rule he corrected shows at once
        show([{**s, "script": x} for s, x in zip(items, script(items), strict=True)], a.stand)  # fmt: skip
    elif a.do == "fault":
        fault(a.n, a.words)
    elif a.do == "stress":
        sys.exit(0 if stress(a.concept, a.n) else 1)
    else:
        score()


if __name__ == "__main__":
    main()
