"""Claude's drawings on a chart, each purpose apart, and refused when the chart would be hard to read.

The trader, 23 Dec 2026: "be sure not to cause a messed up drawings on my chart ... readable and clean and separate concerns".
Four layers, one after the other as a reading goes:

  places  the supply and demand that stand. They stay while the reading goes on
  ways    A and B, where price can go from here
  entry   the one box where price is awaited after the confirmation
  trade   the order: entry, stop, target

Places stay. A and B stay too until price has taken one of them or new ones are drawn (the trader, 24 Dec 2026: "you can keep them until
confirmation no?"). Of the entry and the trade one stands at a time. A drawing shows on the
timeframe it was read on and on the lower ones, where it has a size, never as a sliver on a higher one."""

LAYERS = ("places", "ways", "entry", "trade")
TFS = ("1w", "1d", "4h", "1h", "15m", "5m", "1m")
ROOM = 45  # candles a way may run ahead: the view holds about 70 beside the newest one, the Nexus table at their end
APART = 0.045  # two names closer than this part of the view's height lie on each other
THIN = 0.008  # a box lower than this part of the view is a line, not a place
EDGE = 0.1  # how far past the candles a way may end, as a part of the view
WORDS = 26  # the letters of a name
MOST = 3  # places a side


def higher(tf):
    """Where a drawing of this timeframe is switched off: every timeframe above it."""
    return {x: False for x in TFS[: TFS.index(tf)]}


def leave(layer):
    """The layers a new one takes away. New ways are a new idea, so the entry and the trade of the one before go."""
    if layer == "places":
        return {layer}
    return {"ways", "entry", "trade"} if layer == "ways" else {"entry", "trade"}


def box(d):
    p = [q["p"] for q in d["points"]]
    return min(p), max(p)


def too_fast(d, bars, step):
    """The legs of a way that run further than price ever did in as many candles of the view: no picture of what it can do."""
    out = []
    for a, b in zip(d["points"], d["points"][1:], strict=False):
        n = max(1, round((b["t"] - a["t"]) / step))
        most = [
            max(c[2] for c in bars[i : i + n]) - min(c[3] for c in bars[i : i + n])
            for i in range(len(bars) - n + 1)
        ]
        if most and abs(b["p"] - a["p"]) > max(most):
            out.append((n, abs(b["p"] - a["p"]) / max(most)))
    return out


def faults(drawings, views, bars=None):
    """What would make the chart hard to read, in words. views: {timeframe: (low, high) of the candles in its wide view}.
    bars: {timeframe: (the candles of that view, a candle's length)}, to hold the ways against how price really moves."""
    out = []
    name = lambda d: (d.get("style") or {}).get("text") or d["tool"]  # noqa: E731
    places = [d for d in drawings if d.get("layer") == "places"]
    for side in ("supply", "demand"):
        n = sum(1 for d in places if d["zone"]["side"] == side)
        if n > MOST:
            out.append(f"{n} places of {side}: {MOST} at the most, the nearest.")
    for i, a in enumerate(places):
        for b in places[i + 1 :]:
            (lo, hi), (lo2, hi2) = box(a), box(b)
            if min(hi, hi2) > max(lo, lo2):
                out.append(
                    f"{name(a)} and {name(b)} lie on each other: keep one, or cut the bigger one."
                )
    for d in drawings:
        if len(name(d)) > WORDS:
            out.append(f'"{name(d)}" is too long: {WORDS} letters at the most.')
    for tf, (low, high) in views.items():
        tall = (high - low) or 1
        seen = [
            d
            for d in drawings
            if (d.get("vis") or {}).get(tf) is not False and d.get("layer")
        ]
        named = []
        for d in seen:
            lo, hi = box(d)
            if hi < low or lo > high:
                continue  # out of the view
            if d["tool"] == "rect":
                if (hi - lo) / tall < THIN and tf == d.get("tf"):
                    out.append(
                        f"{name(d)} is a line on the {tf}, not a place: draw it on a lower timeframe."
                    )
                named.append((max(lo, low) / 2 + min(hi, high) / 2, d))
            elif d["tool"] == "path":
                named.append((d["points"][-1]["p"], d))
                if lo < low - tall * EDGE or hi > high + tall * EDGE:
                    out.append(
                        f"{name(d)} runs out of the {tf} view: {low:.2f} to {high:.2f}."
                    )
                for n, over in too_fast(d, *bars[tf]) if bars and tf in bars else ():
                    out.append(
                        f"{name(d)}: a leg of {n} candles goes {over:.1f} times as far as price did in any {n} of the {tf} view."
                    )
        named.sort(key=lambda x: x[0])
        for (p, a), (q, b) in zip(named, named[1:], strict=False):
            same = (a["tool"] == "path") == (
                b["tool"] == "path"
            )  # a way's name stands at its end, a place's at the edge
            if same and (q - p) / tall < APART:
                out.append(
                    f"On the {tf} the names of {name(a)} and {name(b)} lie on each other."
                )
    return out
