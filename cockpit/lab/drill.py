"""The backbone, one concept at a time (the trader, 24 Dec 2026: "each has to be tested separately", "we need backbone confirmed").
A drill shows a random moment of a random school day on the training desk and asks one thing. The answer by eye comes first, then the
one checked with numbers, and only then the code says what is right (lab/drill.js, the definitions in the blind-trial skill,
references/backbone.md). Every answer is kept in playground/drills.jsonl of the desk's folder.

  python cockpit/lab/drill.py ask CONCEPT        candle, extremes, break, gap, zone, draw, then levels, session, ema, topdown, ways
  python cockpit/lab/drill.py eye JSON           what the picture alone says. Nothing is graded out loud yet
  python cockpit/lab/drill.py say JSON           the answer after `candles`. Now it is graded. For draw: say drawn
  python cockpit/lab/drill.py score              right answers by concept, by eye and in the end, and the last 20

A concept is passed at 19 of its last 20 by a reader who had only the page. The market and the date are never said."""

import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import playground as G  # noqa: E402

CONCEPTS = ("candle", "extremes", "break", "gap", "zone", "draw", "levels", "session", "ema", "topdown", "ways")  # fmt: skip
FORM = {
    "candle": '{"side": "up|down|flat", "past": "closed over|closed under|wick over|wick under|both wicks|inside"}',
    "extremes": '{"high": PRICE, "low": PRICE}, the last 48 closed candles',
    "break": '{"kind": "CHoCH|BOS", "dir": "up|down", "line": PRICE}',
    "gap": '{"dir": "up|down", "high": PRICE, "low": PRICE} or null, the newest in the last 48 closed candles',
    "zone": '{"demand": {"high": PRICE, "low": PRICE} or null, "supply": the same}',
    "draw": "draw the nearest demand and supply as places with show, then: say drawn",
    "levels": '{"pdh": PRICE, "pdl": PRICE, "pdh_state": "not reached|closed back|closed past", "pdl_state": the same}',
    "session": '{"now": NAME or "none", "last": NAME, "high": PRICE, "low": PRICE}',
    "topdown": '{"daily": "up|down", "four": "up|down", "bias": "up|down|split", "inside": "demand|supply|both|none", "above": {"tf": "4h|1h", "high": PRICE, "low": PRICE} or null, "below": the same}',
    "ways": '{"place": {"tf": "4h|1h", "side": "demand|supply", "high": PRICE, "low": PRICE} or null, "a": PRICE or null, "b": PRICE or null, "turn": "yes|no"}',
    "ema": '{"fast": "over|under" the slow one, "price": "over both|between|under both"}',
}
EYE, END = (
    0.25,
    0.02,
)  # how far a price may be off, in average candles: by eye, and in the end
# a day asks a concept once on each timeframe, then another day comes: a second question there showed the same numbers again, and the first
# reader's 20 breaks were only 13 fresh ones (24 Dec 2026)
FRAMES = {"levels": ("1h",), "session": ("15m",), "topdown": ("15m",), "ways": ("15m",)}


def frames_left(concept, asked):
    """The timeframes this day has not yet asked the concept on."""
    return [
        tf
        for tf in FRAMES.get(concept, ("15m", "1h", "4h"))
        if [concept, tf] not in asked
    ]


def printed(p):
    """A price as `candles` prints it."""
    return float(f"{p:.2f}" if p >= 10 else f"{p:.4g}")


def _path(name):
    return os.path.join(G.P._dir(), name)


def _state(new=None):
    if new is not None:
        with open(_path("drill.json"), "w", encoding="utf-8") as f:
            json.dump(new, f)
        return new
    try:
        with open(_path("drill.json"), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def right(key, said, unit, room):
    """{part: whether it is right}, and how far each price is off in average candles."""
    parts, off = {}, {}

    def look(k, s, name=""):
        if isinstance(k, dict):
            for p in k:
                if p != "ago":
                    look(k[p], s.get(p) if isinstance(s, dict) else None, f"{name}.{p}".strip("."))  # fmt: skip
        elif isinstance(k, (int, float)):
            good = isinstance(s, (int, float)) and not isinstance(s, bool)
            if good:
                off[name] = round(abs(k - s) / unit, 3)
            # the numbers are printed with two decimals, so half a cent is no mistake
            parts[name] = good and abs(k - s) <= room * unit + 0.0051
        else:
            parts[name] = k == s

    if key is None:
        parts["none"] = said is None
    else:
        look(key, said)
    return parts, off


def key_of(s, as_printed=False, bend=1, flat=False, **more):
    w = {"id": s["id"], "moment": s["moment"]}
    bars = {tf: G.bars_at(w, tf, n) for tf, n in (("15m", 600), ("1h", 500), ("4h", 400), ("1d", 200))}  # fmt: skip
    px = printed if as_printed else float
    rows = {k: [[r[0], *map(px, r[1:5])] for r in l] for k, l in bars.items()}  # noqa: E741
    ask = {
        "concept": s["concept"],
        "tf": s["tf"],
        "moment": s["moment"],
        "bend": bend,
        "flat": flat,
        "bars": rows,
        **more,
    }
    return json.loads(G.ask_node(ask, os.path.join("..", "lab", "drill.js")))


def apart(key, unit):
    """Whether a demand and a supply can both be drawn: never one on the other, their names a candle apart (tools/clean_drawings.py)."""
    a, b = key["demand"], key["supply"]
    if not (a and b):
        return True
    names = abs(a["high"] + a["low"] - b["high"] - b["low"]) / 2
    return min(a["high"], b["high"]) <= max(a["low"], b["low"]) and names >= unit


BEND = 1.25  # how clear of a limit in average candles a question must stand


def settled(s):
    """The key when the question has one plain answer, else None: the printed numbers give the key too, and no limit is near."""
    k = key_of(s)
    if s["concept"] == "ways" and k["key"]["place"] == "several":
        return None
    if s["concept"] == "draw" and (
        not any(k["key"].values()) or not apart(k["key"], k["unit"])
    ):
        return None
    if k["key"] is None and key_of(s, bend=1 / BEND)["key"] is not None:
        return None
    others = [key_of(s, True), key_of(s, bend=BEND), key_of(s, bend=1 / BEND), key_of(s, flat=True)]  # fmt: skip
    if all(all(right(k["key"], o["key"], k["unit"], END)[0].values()) for o in others):
        return k
    return None


WAYS = {"none": 2, "poor": 2, "a": 4, "b": 6, "turned": 6}  # how often a ways question is of each kind: left to chance, 20 questions held no B and no turn (24 Dec 2026)  # fmt: skip


def kinds(key):
    """What a ways question has in it."""
    if not key["place"]:
        return {"none"}
    got = {k for k in ("a", "b") if key[k] is not None} or {"poor"}
    return got | ({"turned"} if key["turn"] == "yes" else set())


def next_kind(rows, rnd):
    """The kind that lies furthest behind its share of the ways questions answered so far."""
    had = [kinds(r["key"]) for r in rows if r["concept"] == "ways"]
    return min(WAYS, key=lambda k: (sum(k in h for h in had) / WAYS[k], rnd.random()))


def look_for(want, rnd, most=60):
    """(day, moment, its key) of a clear ways question that has `want` in it."""
    # a look costs no day: looking on new ones had used up a whole desk (24 Dec 2026). Every reader is a fresh one, so a day of an
    # earlier round is as good as any, and one of this round never comes twice
    asked = {r["id"] for r in _rows()}
    ids = [i for i in G.blind_days.rows() if i not in asked and G.may_look(i)]
    rnd.shuffle(ids)
    for n in range(most):
        got = G.P.dealt(ids[n]) if n < len(ids) else G.P.day("random", school=True)
        start = G.blind_days.start(G.blind_days.one(got["id"]))
        at = [start + q * 15 * G.MIN for q in rnd.sample(range(8 * 4, 22 * 4), 14 * 4)]
        s = {"id": got["id"], "concept": "ways", "tf": "15m", "moment": max(at)}
        tried = 0
        for moment, key in zip(at, key_of(s, moments=at), strict=True):
            if key["place"] == "several" or want not in kinds(key):
                continue
            k = settled({**s, "moment": moment})
            tried += 1
            if k and want in kinds(k["key"]):
                return got, moment, k
            if tried == 6:  # such moments of one day look alike
                break
    raise SystemExit("No clear question found. Ask again.")


def ask(concept):
    s = _state()
    if s.get("open"):
        raise SystemExit(f"First the open one: {s['concept']} on the {s['tf']}. {FORM[s['concept']]}")  # fmt: skip
    if concept not in CONCEPTS:
        raise SystemExit(f"One of: {', '.join(CONCEPTS)}.")
    rnd = random.SystemRandom()
    if concept == "ways":
        got, moment, k = look_for(next_kind(_rows(), rnd), rnd)
        s = {"id": got["id"], "href": got["href"], "asked": [], "concept": concept, "tf": "15m", "moment": moment, "eye": None}  # fmt: skip
        return put(s, k)
    if not isinstance(s.get("asked"), list) or not frames_left(concept, s["asked"]):
        got = G.P.day("random", school=True)
        s = {"id": got["id"], "href": got["href"], "asked": []}
    start = G.blind_days.start(G.blind_days.one(s["id"]))
    for _ in range(20):
        tf = rnd.choice(frames_left(concept, s["asked"]))
        step = G.TF_MIN[tf] * G.MIN
        at = start + rnd.randrange(8 * 60, 22 * 60) * G.MIN
        s |= {"concept": concept, "tf": tf, "moment": at // step * step, "eye": None}
        k = settled(s)
        if k:
            break
    else:
        _state({"id": None})
        raise SystemExit("This day holds no clear question. Ask again.")
    put(s, k)


def put(s, k):
    """The question on the desk: its moment, its timeframe, Claude's old drawings gone."""
    concept, tf, step = s["concept"], s["tf"], G.TF_MIN[s["tf"]] * G.MIN
    start = G.blind_days.start(G.blind_days.one(s["id"]))
    s |= {"open": True, "asked": [*s["asked"], [concept, tf]]}
    old = [d for d in G.P.drawings(s["id"])["skill"] if d.get("was")]
    G.P.save_skill(s["id"], old)
    G.P.send_to(s["id"], s["moment"], tf, G.WIDE * step)
    _state(s)
    sizes = {tf: k["unit"], **k.get("units", {})}
    print(f"{concept}, on the {tf}, at {G.clock(s['moment'], start)} An average candle: {', '.join(f'{u:.2f} on the {f}' for f, u in sizes.items())}.")  # fmt: skip
    if len(s["asked"]) == 1:
        print("A new day. The page you have open follows by itself. Only when none is open yet: " + s["href"])  # fmt: skip
    print(FORM[concept])


def _read(text):
    try:
        return json.loads(text)
    except ValueError:
        raise SystemExit("No JSON.") from None


def eye(text):
    s = _state()
    if not s.get("open") or s["concept"] == "draw":
        raise SystemExit("No question is open that is read by eye.")
    if s["eye"] is not None:
        raise SystemExit("The eye had its answer. Now candles, then say.")
    _state({**s, "eye": [_read(text)]})
    print("Kept. Now check it with candles, then say.")


def drawn(s, key, unit):
    """What stands on the chart against the key: the prices, and the zone's first candle."""
    got, wrong = {"demand": None, "supply": None}, []
    for d in G.P.drawings(s["id"])["skill"]:
        if d["tool"] == "rect" and d.get("zone"):
            ps = sorted(p["p"] for p in d["points"])
            side = d["zone"]["side"]
            if got[side]:
                wrong.append(f"two {side}s are drawn")
            if d["zone"]["tf"] != s["tf"]:
                wrong.append(f"the {side} says {d['zone']['tf']}, the question {s['tf']}")  # fmt: skip
            first = min(p["t"] for p in d["points"])
            got[side] = {"high": ps[1], "low": ps[0], "first": str(int(first))}
    parts, off = right(key, got, unit, END)
    return got, parts | {w: False for w in wrong}, off


def say(text):
    s = _state()
    if not s.get("open"):
        raise SystemExit("No question is open: ask.")
    if s["eye"] is None and s["concept"] != "draw":
        raise SystemExit("First what the picture alone says: eye.")
    k = key_of(s)
    key, unit = k["key"], k["unit"]
    if s["concept"] == "draw":
        said, parts, off = drawn(s, key, unit)
    else:
        said = _read(text)
        parts, off = right(key, said, unit, END)
    row = {"at": G.desk_clock.now_ms(), "id": s["id"], "moment": s["moment"], "concept": s["concept"], "tf": s["tf"], "said": said, "key": key, "right": all(parts.values()), "wrong": [p for p, ok in parts.items() if not ok], "off": off}  # fmt: skip
    if s["eye"]:
        p, o = right(key, s["eye"][0], unit, EYE)
        row |= {"eye": s["eye"][0], "eye_right": all(p.values()), "eye_wrong": [x for x, ok in p.items() if not ok], "eye_off": o}  # fmt: skip
    with open(_path("drills.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")
    _state({**s, "open": False})
    start = G.blind_days.start(G.blind_days.one(s["id"]))
    told = {side: z and {**z, "first": G.clock(int(z["first"]), start)} for side, z in key.items()} if s["concept"] == "draw" else key  # fmt: skip
    print("Right." if row["right"] else f"Wrong: {', '.join(row['wrong'])}.")
    print(f"The key: {json.dumps(told, ensure_ascii=False)}")
    if s["eye"]:
        print(f"By eye: {'right' if row['eye_right'] else 'wrong in ' + ', '.join(row['eye_wrong'])}.")  # fmt: skip


def _rows():
    try:
        with open(_path("drills.jsonl"), encoding="utf-8") as f:
            return [json.loads(line) for line in f]
    except FileNotFoundError:
        return []


def score():
    rows = _rows()
    if not rows:
        raise SystemExit("No drill was answered yet.")
    for c in CONCEPTS:
        l = [r for r in rows if r["concept"] == c]  # noqa: E741
        if l:
            e, last = [r for r in l if "eye_right" in r], l[-20:]
            print(f"{c:<9}{sum(r['right'] for r in l):>4} of {len(l)}, the last {len(last)}: {sum(r['right'] for r in last)}" + (f", by eye {sum(r['eye_right'] for r in e)} of {len(e)}" if e else ""))  # fmt: skip


def main(argv):
    if len(argv) == 2 and argv[0] in ("ask", "eye", "say"):
        {"ask": ask, "eye": eye, "say": say}[argv[0]](argv[1])
    elif argv == ["score"]:
        score()
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
