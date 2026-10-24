"""D180: the three diagrams of How it works (web/index.html), drawn from computed geometry: every arrow starts and ends GAP
pixels from its box, no label sits on a line (e2e: "How it works: one height ..." measures it).

    python cockpit/tools/help_diagrams.py            writes the three diagrams into cockpit/web/index.html
    python cockpit/tools/help_diagrams.py cycle      prints one (cycle, flow, parts)
"""

import math
import pathlib

GAP = 7


def cycle():
    cx, cy, rx, ry = 280, 202, 196, 136
    W, H = 150, 54
    nodes = [
        ("1", "Backtest", "four years, when you press"),
        ("2", "Live", "the setups that pass"),
        ("3", "Forward", "won or lost, a wick counts"),
        ("4", "Review", "you choose, Claude helps"),
        ("5", "Improve", "a fading setup, tested"),
    ]
    ang = [math.radians(-90 + 72 * i) for i in range(5)]
    pt = lambda a: (cx + rx * math.cos(a), cy + ry * math.sin(a))  # noqa: E731
    centers = [pt(a) for a in ang]

    def inside(p, c):
        return abs(p[0] - c[0]) <= W / 2 + GAP and abs(p[1] - c[1]) <= H / 2 + GAP

    def leave(
        i, d
    ):  # the angle where the ellipse leaves box i (plus GAP), going in direction d
        a = ang[i]
        while inside(pt(a), centers[i]):
            a += d * 0.002
        return a

    arcs = []
    for i in range(5):
        a0, a1 = leave(i, 1), leave((i + 1) % 5, -1)
        if a1 < a0:
            a1 += 2 * math.pi
        n = 40
        ps = [pt(a0 + (a1 - a0) * k / n) for k in range(n + 1)]
        arcs.append("M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in ps))
    out = [
        '<svg class="hc" viewBox="0 0 560 400" role="img" aria-hidden="true" focusable="false">',
        '          <defs><marker id="hcArrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>',
        '          <g class="hc-arrows">'
        + "".join(f'<path d="{d}" marker-end="url(#hcArrow)"/>' for d in arcs)
        + "</g>",
        f'          <g class="hc-mid" transform="translate({cx},{cy - 4})"><text y="-14">Your criteria</text><text class="hc-s" y="6">60% won in every year</text><text class="hc-s" y="24">enough trades, no time exit</text></g>',
    ]
    for (n, t, s), (x, y) in zip(nodes, centers):
        out.append(
            f'          <g class="hc-node" transform="translate({x:.0f},{y:.0f})"><rect x="{-W // 2}" y="{-H // 2}" width="{W}" height="{H}" rx="12"/><text class="hc-t" y="-4"><tspan class="hc-n">{n}</tspan> {t}</text><text class="hc-s" y="15">{s}</text></g>'
        )
    out.append("        </svg>")
    return "\n".join(out)


def flow():
    # two lanes, four boxes on a grid, every arrow straight or with right angles, no line crosses another or a label
    live, fwd, imp, rev = (
        (150, 62, 180, 52),
        (410, 62, 180, 52),
        (150, 222, 200, 64),
        (410, 222, 180, 52),
    )
    top = lambda b: b[1] - b[3] / 2  # noqa: E731
    bot = lambda b: b[1] + b[3] / 2  # noqa: E731
    left = lambda b: b[0] - b[2] / 2  # noqa: E731
    right = lambda b: b[0] + b[2] / 2  # noqa: E731
    mid_y = 128
    arrows = [
        f"M{right(live) + GAP:.0f} {live[1]} H{left(fwd) - GAP:.0f}",  # Live finds, Forward ends
        f"M{fwd[0] + 30:.0f} {bot(fwd) + GAP:.0f} V{top(rev) - GAP:.0f}",  # a trade to learn from
        f"M{fwd[0] - 40:.0f} {bot(fwd) + GAP:.0f} V{mid_y} H{imp[0] + 70:.0f} V{top(imp) - GAP:.0f}",  # the losses
        f"M{imp[0] - 75:.0f} {top(imp) - GAP:.0f} V{bot(live) + GAP:.0f}",  # better setups run live
    ]
    node = lambda b, t, subs, cls="": (  # noqa: E731
        f'<g class="hc-node{cls}" transform="translate({b[0]},{b[1]})"><rect x="{-b[2] / 2:.0f}" y="{-b[3] / 2:.0f}" width="{b[2]}" height="{b[3]}" rx="10"/>'
        + (
            f'<text class="hc-t" y="-4">{t}</text><text class="hc-s" y="14">{subs[0]}</text>'
            if len(subs) == 1
            else f'<text class="hc-t" y="-9">{t}</text><text class="hc-s" y="9">{subs[0]}</text><text class="hc-s" y="23">{subs[1]}</text>'
        )
        + "</g>"
    )
    out = [
        '<svg class="hc hf" viewBox="0 0 560 270" role="img" aria-hidden="true" focusable="false">',
        '            <defs><marker id="hfArrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>',
        '            <g class="hf-lane"><rect x="0" y="0" width="560" height="114" rx="10"/><text x="14" y="20">BY ITSELF</text></g>',
        '            <g class="hf-lane you"><rect x="0" y="160" width="560" height="110" rx="10"/><text x="14" y="180">YOU</text></g>',
        '            <g class="hc-arrows">'
        + "".join(f'<path d="{d}" marker-end="url(#hfArrow)"/>' for d in arrows)
        + "</g>",
        f'            <g class="hc-labels"><text x="{(fwd[0] - 40 + imp[0] + 70) / 2:.0f}" y="{mid_y - 6}" text-anchor="middle">the losses</text><text x="{fwd[0] + 38:.0f}" y="{mid_y + 13}">a trade to learn from</text><text x="{imp[0] - 67:.0f}" y="{mid_y + 22}">better setups run live</text></g>',
        "            " + node(live, "Live", ["finds trades every 5 minutes"]),
        "            " + node(fwd, "Forward", ["a trade ends at stop or target"]),
        "            " + node(rev, "Reviews", ["if you want, Claude helps"]),
        "            "
        + node(
            imp,
            "Improve",
            ["1 Backtest, then Use it", "2 Fix the losses  3 Check"],
            " hf-main",
        ),
        "          </svg>",
    ]
    return "\n".join(out)


def parts():
    H, cy = 120, 82
    boxes = [
        (
            104,
            188,
            "The scout",
            [
                "every setup, every coin",
                "forward tests all of them",
                "measures each setup",
            ],
        ),
        (
            322,
            168,
            "The bodyguard",
            ["one trade at a time", "1% a trade, 1% a day", "never the -6% floor"],
        ),
        (498, 104, "You", ["take, wait, stop"]),
    ]
    out = [
        '<svg class="hc" viewBox="0 0 560 210" role="img" aria-hidden="true" focusable="false">',
        '            <defs><marker id="hpArrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>',
    ]
    for x, w, t, subs in boxes:
        body = (
            f'<text class="hc-t" y="{-6 if len(subs) == 1 else -30}">{t}</text>'
            + "".join(
                f'<text class="hc-s" y="{(16 if len(subs) == 1 else -6 + 20 * k)}">{s}</text>'
                for k, s in enumerate(subs)
            )
        )
        out.append(
            f'            <g class="hc-node" transform="translate({x},{cy})"><rect x="{-w // 2}" y="{-H // 2}" width="{w}" height="{H}" rx="12"/>{body}</g>'
        )
    a = [
        (boxes[0][0] + boxes[0][1] / 2 + GAP, boxes[1][0] - boxes[1][1] / 2 - GAP),
        (boxes[1][0] + boxes[1][1] / 2 + GAP, boxes[2][0] - boxes[2][1] / 2 - GAP),
    ]
    out.append(
        '            <g class="hc-arrows">'
        + "".join(
            f'<path d="M{x0:.0f} {cy} H{x1:.0f}" marker-end="url(#hpArrow)"/>'
            for x0, x1 in a
        )
        + "</g>"
    )
    mid = (a[0][0] + a[0][1]) / 2
    out.append(
        f'            <text class="hc-s" x="{mid:.0f}" y="{cy + H / 2 + 26:.0f}" text-anchor="middle">reads the scout\'s numbers,</text><text class="hc-s" x="{mid:.0f}" y="{cy + H / 2 + 44:.0f}" text-anchor="middle">never changes them</text>'
    )
    out.append("          </svg>")
    return "\n".join(out)


def write():
    import os

    path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "web", "index.html"
    )
    s = pathlib.Path(path).read_text(encoding="utf-8")
    for start, svg in (
        ('<svg class="hc" viewBox="0 0 560 400"', cycle()),
        ('<svg class="hc hf"', flow()),
        ('<svg class="hc" viewBox="0 0 560 210"', parts()),
    ):
        i = s.index(start)
        j = s.index("</svg>", i) + len("</svg>")
        s = s[:i] + svg.strip() + s[j:]
    with open(path, "w", encoding="utf-8") as f:
        f.write(s)


if __name__ == "__main__":
    import sys

    if len(sys.argv) > 1:
        print({"cycle": cycle, "flow": flow, "parts": parts}[sys.argv[1]]())
    else:
        write()
