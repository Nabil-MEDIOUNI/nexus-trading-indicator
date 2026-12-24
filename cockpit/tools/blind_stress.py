"""The blind days held against the truth and against every way a name could slip out (server/blind_days.py).

  python cockpit/tools/blind_stress.py [DAYS]     30 random days when not said, about a minute, in a folder of its own

Each day: every timeframe's candles are the true ones in disguise (the same ratios, the same weekday, Berlin and New York
hours), nothing older than 52 weeks, nothing after a cut, and no market, date or true price in anything the desk or the
skill's command says or keeps outside the sealed record. It reads the real history and prints counts only, never a day."""

import contextlib
import io
import json
import os
import random
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TMP = tempfile.mkdtemp(prefix="blind-stress-")
os.environ["NEXUS_JOURNAL_DIR"] = TMP
sys.path[:0] = [os.path.join(HERE, "..", "server"), HERE]

import blind_days as D  # noqa: E402
import day_playground as P  # noqa: E402
import market_candles  # noqa: E402
import playground as tool  # noqa: E402
import readable_days  # noqa: E402

NAMES = re.compile(
    r"\b(" + "|".join(P.MARKETS) + r"|bitcoin|ethereum|solana|ripple|dogecoin"
    r"|cardano|litecoin)(usd)?\b",
    re.I,
)
faults = []


def bad(what):
    faults.append(what)


def said(*argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            tool.main(list(argv))
        except SystemExit as e:
            print(e)
    return out.getvalue()


def true_rows(coin, tf, a, b):
    if tf == "1w":
        return market_candles.long_candles(coin, tf, a, b, allow_fetch=False)["candles"]
    return market_candles.candles().get(
        coin, tf, a, b, with_forming=False, allow_fetch=False
    )["candles"]


def one_day(k, count):
    got = P.day("random")
    r = D.one(got["id"])
    start, coin = D.start(r), r["coin"]
    true_start = readable_days.midnight(r["date"])
    clock = readable_days.reviews_clock
    for n in range(-119 * 24, 56 * 24, 7):
        a, b = true_start + n * 3600000, start + n * 3600000
        if (
            clock.berlin_offset_hours(a) != clock.berlin_offset_hours(b)
            or clock.ny_offset_hours(a) != clock.ny_offset_hours(b)
            or (a // D.B.DAY - b // D.B.DAY) % 7
        ):
            bad(f"day {k}: a clock or a weekday differs {n} hours from the day")
            break
    for tf, ms in D.B.TF_MS.items():
        a, b = true_start - 300 * ms, true_start + 60 * ms
        a, b = max(a, true_start - D.LEFT), min(b, true_start + D.RIGHT - 1)
        real = true_rows(coin, tf, a, b)
        seen = D.candles(r["id"], tf, a + r["shift"], b + r["shift"])["candles"]
        if (
            tf == "1w"
        ):  # the week the end lies in is cut there, so it is not the true one
            end = true_start + D.RIGHT
            real = [c for c in real if c[0] + ms <= end]
            seen = [c for c in seen if c[0] - r["shift"] + ms <= end]
        if len(real) != len(seen):
            bad(f"day {k} {tf}: {len(seen)} candles shown of {len(real)}")
            continue
        count["candles"] += len(seen)
        for x, y in zip(real, seen):
            if x[0] + r["shift"] != y[0]:
                bad(f"day {k} {tf}: a candle at another time")
                break
            if any(
                abs(q / (p * 100 / r["base"]) - 1) > 6e-6
                for p, q in zip(x[1:5], y[1:5])
            ):
                bad(f"day {k} {tf}: a price off its scale")
                break
        old = D.candles(r["id"], tf, start - 3 * D.LEFT, start - D.LEFT - 8 * D.B.DAY)[
            "candles"
        ]
        if old:
            bad(f"day {k} {tf}: candles older than 52 weeks")
        past = D.candles(r["id"], tf, start + D.RIGHT, start + 9 * D.RIGHT)["candles"]
        if past:
            bad(f"day {k} {tf}: candles more than 26 weeks after the day")
        cut = start + random.randrange(1, 1440) * 60000
        now = D.candles(r["id"], tf, cut - 5 * ms, cut + 5 * ms, until=cut)["candles"]
        if now:
            last = now[-1]
            mins = tool.day_minutes(r["id"])(last[0], cut)
            want = [max(m[2] for m in mins), min(m[3] for m in mins), mins[-1][4]]
            if last[0] >= cut or last[2:5] != want:
                bad(f"day {k} {tf}: the open candle holds more than its minutes")
    P.send_to(r["id"], start + random.randrange(60, 1400) * 60000, "15m")
    out = said("where") + said("read") + said("go", "+3", "--tf", "4h")
    # the wall: while the day is blind Claude hears no candle, and every number with decimals is a distance
    if re.search(r"\d+\.\d+(?!\d*%)", out):
        bad(f"day {k}: a price was said while the day was blind")
    for tf in ("5m", "1h", "1d", "1w"):
        no = said("candles", tf, "3")
        if "blind" not in no or re.search(r"\d+\.\d+", no):
            bad(f"day {k} {tf}: candles were shown while the day was blind")
    # he is done with it: now a reading in full must still name no market, no date and no true price
    out += said("open") + said("candles", "1h", "20")
    zone, last = (
        said("zone", "1h", "demand", "d-1 10:00", "d-1 12:00"),
        said("candles", "5m", "12"),
    )
    out += zone
    # a candle's line is its time, then open, high, low and close. Notes on equal prices may follow the candles
    lines = re.findall(r"^d[+-]\d+ \w+ \d\d:\d\d +(\S+) (\S+) (\S+) (\S+)", last, re.M)
    if not lines:
        return bad(f"day {k}: no last candle was said: {last[-200:]}")
    now = float(lines[-1][3])
    out += said("pos", "long", f"{now}", f"{now * 0.99:.3f}", f"{now * 1.01:.3f}")
    out += said("play", "10") + said("where") + said("score")
    out += (said("deal", "next") if k % 3 == 0 else "") + json.dumps(P.where())
    out += json.dumps(P.drawings(r["id"]))
    scan(k, out, r)
    if "Traceback" in out or "Drawn: rect" not in zone:
        bad(f"day {k}: a command failed: {zone[-200:]}")
    count["said"] += len(out)


def scan(where, text, r):
    m = NAMES.search(text)
    if m:
        bad(f"day {where}: a market's name was said")
    if r["date"] in text or str(readable_days.midnight(r["date"])) in text:
        bad(f"day {where}: the date was said")
    if re.search(r"\b20[012]\d-\d\d-\d\d\b", text):
        bad(f"day {where}: a date was said")
    true = re.escape(repr(r["base"]))
    if len(true) > 5 and re.search(rf"(?<![\d.]){true}(?!\d)", text):
        bad(f"day {where}: a true price was said")


def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    count = {"candles": 0, "said": 0}
    for k in range(days):
        one_day(k, count)
    every = list(D.rows().values())
    for root, _, files in os.walk(os.path.join(TMP, "playground")):
        for name in files:
            with open(
                os.path.join(root, name), encoding="utf-8", errors="replace"
            ) as f:
                text = name + " " + f.read()
            for r in every:
                scan(f"file {name if name != 'sealed.txt' else 'sealed'}", text, r)
    mix = {}
    for r in every:
        mix[r["coin"]] = mix.get(r["coin"], 0) + 1
    print(
        f"{days} days, {count['candles']} candles held against the truth, {count['said']} characters read for a name."
    )
    print(f"Markets dealt: {len(mix)}, the most often one {max(mix.values())} times.")
    print("Faults: none" if not faults else "Faults:\n  " + "\n  ".join(faults[:30]))
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main())
