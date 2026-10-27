# Item s0.5, the traded price, part one: the fetch of Kraken perpetual 1m candles for a sample of days.
#
# What it does. For each of the 15 coins it draws 24 whole UTC days of the learning years (2022-04-25 to 2026-04-25) with
# a seeded random (seed 20261026), skipping days before the perpetual's first full day. It counts how many takes of the
# families (04_setups/found.json) fall on those coin days and, when fewer than 150 do, adds the days of up to 150 more
# takes drawn with the same seeded random. It then fetches every sampled coin day from the public futures charts API, one
# request a day, at most one request a second, a 10 second pause and a retry on 429.
#
# How to run (detached through the queue, name futures-fetch):
#   python -I cockpit/research/autopsy/09_concepts/01_audit/futures.py            plan and fetch
#   python -I cockpit/research/autopsy/09_concepts/01_audit/futures.py --plan     plan only, nothing fetched
#
# What it writes, all under %LOCALAPPDATA%/nexus-cockpit/research/concepts/futures (untrusted data, read with python -I):
#   instruments.json          the instruments list as the API returned it
#   days.json                 the plan: the seed, the symbols, the first full day of every perpetual, the sampled days with
#                             their reason (random or take), the number of takes they hold
#   raw/<coin>-<date>.json    the API response of one coin day, saved as returned. A file already there is kept only when it
#                             parses and holds candles, otherwise it is fetched again (s0.5b, job futures-fetch2)
#   fetch-log.json            the counts of the fetch, the failures with their last error
# It never writes to the Kraken history, it only reads found.json.

import datetime as dt
import json
import os
import random
import subprocess
import sys
import time

SEED = 20261026
DAYS_PER_COIN = 24
MIN_TAKES = 150
LEARN_FROM = dt.date(2022, 4, 25)
LEARN_TO = dt.date(2026, 4, 25)
SYMBOLS = {
    "BTC": "PF_XBTUSD",
    "ETH": "PF_ETHUSD",
    "SOL": "PF_SOLUSD",
    "XRP": "PF_XRPUSD",
    "DOGE": "PF_DOGEUSD",
    "LTC": "PF_LTCUSD",
    "ADA": "PF_ADAUSD",
    "ALGO": "PF_ALGOUSD",
    "BNB": "PF_BNBUSD",
    "DOT": "PF_DOTUSD",
    "JUP": "PF_JUPUSD",
    "ATOM": "PF_ATOMUSD",
    "CRV": "PF_CRVUSD",
    "LINK": "PF_LINKUSD",
    "JTO": "PF_JTOUSD",
}
COINS = list(SYMBOLS)

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
FOUND = os.path.join(REPO, "cockpit", "research", "autopsy", "04_setups", "found.json")
OUT = os.path.join(
    os.environ.get("LOCALAPPDATA", ""),
    "nexus-cockpit",
    "research",
    "concepts",
    "futures",
)
RAW = os.path.join(OUT, "raw")
INSTRUMENTS_URL = "https://futures.kraken.com/derivatives/api/v3/instruments"
CHARTS_URL = (
    "https://futures.kraken.com/api/charts/v1/trade/{symbol}/1m?from={a}&to={b}"
)
HEADERS = {
    "User-Agent": "nexus-research/1.0 (futures against spot audit)",
    "Accept": "application/json",
}

_last_request = 0.0


def get(url, tries=6):
    """One GET with the gentle rate: at least one second between requests, 10 seconds after a 429.

    The request goes through curl.exe because Python's own SSL cannot verify the certificate chain on this machine
    (a proxy certificate without the critical basic constraints), while curl uses the Windows store and verifies it."""
    global _last_request
    last = None
    tmp = os.path.join(OUT, "download.tmp")
    for attempt in range(tries):
        wait = 1.0 - (time.monotonic() - _last_request)
        if wait > 0:
            time.sleep(wait)
        _last_request = time.monotonic()
        try:
            r = subprocess.run(
                [
                    "curl",
                    "-s",
                    "-m",
                    "60",
                    "-A",
                    HEADERS["User-Agent"],
                    "-H",
                    "Accept: application/json",
                    "-o",
                    tmp,
                    "-w",
                    "%{http_code}",
                    url,
                ],
                capture_output=True,
                text=True,
                timeout=90,
            )
            code = r.stdout.strip()
            if code == "200" and os.path.exists(tmp):
                with open(tmp, "rb") as f:
                    body = f.read()
                if body.lstrip()[:1] in (b"{", b"["):
                    return body
                last = "HTTP 200 but no JSON body"
                time.sleep(5)
            elif code == "429":
                last = "HTTP 429"
                time.sleep(10)
            else:
                last = "HTTP %s, curl exit %d %s" % (
                    code or "none",
                    r.returncode,
                    r.stderr.strip()[:200],
                )
                time.sleep(5)
        except (subprocess.TimeoutExpired, OSError) as e:
            last = "%s: %s" % (type(e).__name__, e)
            time.sleep(5)
    raise RuntimeError(
        "gave up on %s after %d tries, last error %s" % (url, tries, last)
    )


def utc_day(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).date()


def day_start_s(d):
    return int(dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc).timestamp())


def load_instruments():
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "instruments.json")
    if not os.path.exists(path) or os.path.getsize(path) < 100:
        body = get(INSTRUMENTS_URL)
        with open(path + ".tmp", "wb") as f:
            f.write(body)
        os.replace(path + ".tmp", path)
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    by = {}
    for i in data.get("instruments", []):
        if isinstance(i, dict) and isinstance(i.get("symbol"), str):
            by[i["symbol"].upper()] = i
    first_full = {}
    for coin, sym in SYMBOLS.items():
        i = by.get(sym)
        if i is None:
            raise RuntimeError("symbol %s not in the instruments list" % sym)
        opened = dt.datetime.strptime(str(i.get("openingDate"))[:10], "%Y-%m-%d").date()
        first_full[coin] = (opened + dt.timedelta(days=1)).isoformat()
    return first_full


def load_takes():
    with open(FOUND, encoding="utf-8") as f:
        trades = json.load(f)
    takes = []
    for t in trades:
        d = utc_day(int(t["touchAt"]))
        if LEARN_FROM <= d <= LEARN_TO:
            takes.append((t["coin"], d.isoformat(), t["id"]))
    return takes


def plan():
    first_full = load_instruments()
    rng = random.Random(SEED)
    chosen = {}
    for coin in COINS:
        start = max(LEARN_FROM, dt.date.fromisoformat(first_full[coin]))
        days = []
        d = start
        while d <= LEARN_TO:
            days.append(d.isoformat())
            d += dt.timedelta(days=1)
        for day in sorted(rng.sample(days, DAYS_PER_COIN)):
            chosen[(coin, day)] = "random"
    takes = load_takes()
    on_days = [t for t in takes if (t[0], t[1]) in chosen]
    added = 0
    if len(on_days) < MIN_TAKES:
        others = [t for t in takes if (t[0], t[1]) not in chosen]
        rng2 = random.Random(SEED + 1)
        rng2.shuffle(others)
        for coin, day, _id in others:
            if added >= MIN_TAKES:
                break
            if (coin, day) not in chosen:
                chosen[(coin, day)] = "take"
            added += 1
        on_days = [t for t in takes if (t[0], t[1]) in chosen]
    out = {
        "seed": SEED,
        "days_per_coin": DAYS_PER_COIN,
        "learning": [LEARN_FROM.isoformat(), LEARN_TO.isoformat()],
        "symbols": SYMBOLS,
        "first_full_day": first_full,
        "takes_in_learning_years": len(takes),
        "takes_on_random_days": len(
            [t for t in takes if chosen.get((t[0], t[1])) == "random"]
        ),
        "takes_added": added,
        "takes_on_sampled_days": len(on_days),
        "days": [
            {"coin": c, "date": d, "reason": r} for (c, d), r in sorted(chosen.items())
        ],
    }
    with open(os.path.join(OUT, "days.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)
    return out


def valid(path):
    """A raw file is kept only when it parses as JSON and holds at least one candle (s0.5b: a size check alone would
    keep an error body)."""
    if not os.path.exists(path) or os.path.getsize(path) < 100:
        return False
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return False
    candles = data.get("candles") if isinstance(data, dict) else None
    return isinstance(candles, list) and len(candles) > 0


def fetch(plan_out):
    os.makedirs(RAW, exist_ok=True)
    done = 0
    skipped = 0
    invalid = 0
    failed = {}
    total = len(plan_out["days"])
    t0 = time.time()
    for n, row in enumerate(plan_out["days"], 1):
        coin, day = row["coin"], row["date"]
        path = os.path.join(RAW, "%s-%s.json" % (coin, day))
        if valid(path):
            skipped += 1
            continue
        if os.path.exists(path):
            invalid += 1
        a = day_start_s(dt.date.fromisoformat(day))
        url = CHARTS_URL.format(symbol=SYMBOLS[coin], a=a, b=a + 86400 - 60)
        try:
            body = get(url)
            with open(path + ".tmp", "wb") as f:
                f.write(body)
            os.replace(path + ".tmp", path)
            done += 1
        except Exception as e:
            failed["%s-%s" % (coin, day)] = str(e)
        if n % 25 == 0 or n == total:
            print(
                "%d of %d, %d fetched, %d skipped, %d failed, %.0f s"
                % (n, total, done, skipped, len(failed), time.time() - t0),
                flush=True,
            )
    log = {
        "total": total,
        "fetched": done,
        "already_there": skipped,
        "refetched_invalid": invalid,
        "failed": failed,
        "seconds": round(time.time() - t0),
    }
    with open(os.path.join(OUT, "fetch-log.json"), "w", encoding="utf-8") as f:
        json.dump(log, f, indent=1)
    print(
        json.dumps({k: v for k, v in log.items() if k != "failed"}),
        "failed:",
        len(failed),
    )
    return log


def main():
    p = plan()
    print(
        "plan: %d coin days, %d takes on them (%d on the random days, %d takes added)"
        % (
            len(p["days"]),
            p["takes_on_sampled_days"],
            p["takes_on_random_days"],
            p["takes_added"],
        )
    )
    if "--plan" in sys.argv:
        return 0
    log = fetch(p)
    return 1 if log["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
