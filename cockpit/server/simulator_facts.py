"""The chart's facts at a moment of a day: every tool on every timeframe, read from the history, then said as words of a
fixed set (never a price or a date). The next step of the teach plan reads them to tell what he used on a position
(docs/simulator-teach-plan.md, Next)."""

import json
import os
import subprocess

TOOL = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "tools",
    "entry-state.js",
)
TIMEOUT = 10  # seconds: the tool takes about 0.2 s on the real history (2026-11-21), and the course waits while it runs


class FactsFailed(Exception):
    """The facts tool did not answer (no node, a timeout, a locked history, a crash): unlike a gap, it may answer later."""


def facts_at(coin, at, price=None):
    """Every tool on every timeframe at the moment, from the history (read only) through tools/entry-state.js: each frame
    keeps only candles closed by the moment, the forming one read from the minutes before it. `price` is where above and
    below are read from (the price at the moment). {} when the history holds no frame there (a gap). Raises FactsFailed
    when the tool does not answer. Tests replace it here."""
    args = ["node", "--no-warnings", TOOL, str(coin), str(int(at))]
    if price is not None:
        args.append(repr(float(price)))
    try:
        r = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=TIMEOUT,
            stdin=subprocess.DEVNULL,
        )
    except (OSError, subprocess.SubprocessError) as e:
        raise FactsFailed(str(e)) from e
    if r.returncode != 0:
        raise FactsFailed((r.stderr or "").strip()[:200] or f"exit {r.returncode}")
    try:
        got = json.loads(r.stdout or "{}")
    except ValueError as e:
        raise FactsFailed("not JSON") from e
    if not isinstance(got, dict):
        raise FactsFailed("not an object")
    return got


def words(state, tfs):
    """The facts as {slot: word}: on each timeframe the swing's side, the internal state, the last break, the EMA channel,
    where the gaps are, the last swept side and the volume. A timeframe the state lacks gives no slot."""
    out = {}
    for tf in tfs:
        f = (state or {}).get(tf)
        if not isinstance(f, dict):
            continue
        sw, it, em = f.get("swing") or {}, f.get("internal") or {}, f.get("ema") or {}
        out[f"{tf} swing"] = str(sw.get("bias"))
        out[f"{tf} internal"] = str(it.get("state"))
        b = it.get("lastBreak")
        out[f"{tf} break"] = (
            f"{b.get('kind')} {b.get('dir')}" if isinstance(b, dict) else "none"
        )
        out[f"{tf} ema"] = str(em.get("state"))
        gap = f.get("fvg") or {}
        if gap.get("inside"):
            out[f"{tf} gap"] = "inside " + str(gap["inside"].get("dir"))
        else:
            out[f"{tf} gap"] = {
                (True, True): "above and below",
                (True, False): "above",
                (False, True): "below",
            }.get((bool(gap.get("above")), bool(gap.get("below"))), "none")
        swept = [
            x
            for x in (f.get("liquidity") or {}).get("swept") or []
            if isinstance(x, dict)
        ]
        last = max(swept, key=lambda x: x.get("sweptAt") or 0) if swept else None
        out[f"{tf} swept"] = str(last.get("side")) if last else "none"
        vol = f.get("volume") or {}
        v = vol.get("lastVsAverage")
        out[f"{tf} volume"] = (
            "none" if v is None else "above average" if v >= 1 else "below average"
        )
        legs = vol.get("legs")
        ratio = legs.get("ratio") if isinstance(legs, dict) else None
        out[f"{tf} legs"] = (
            "none"
            if ratio is None
            else f"{legs.get('last')} leg {'heavier' if ratio >= 1 else 'lighter'}"
        )  # a leg with no ratio is not a light one (a fresh review, N5)
    return out
