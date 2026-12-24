"""Are the days of planned US news worse days for a turn? The trader's rule on news as a confluence, and DodgysDD's day before the jobs
report (youtu.be/lVX67RYizV8). The dates are in news-days.json, each known days ahead, so nothing here knows the future.

  python cockpit/lab/news_count.py FILE        the trades of feature_count.py as JSON lines"""

import datetime
import json
import os
import sys
from zoneinfo import ZoneInfo

import feature_count as fc

HERE = os.path.dirname(os.path.abspath(__file__))
BERLIN = ZoneInfo("Europe/Berlin")
with open(os.path.join(HERE, "news-days.json"), encoding="utf-8") as f:
    DAYS = json.load(f)
RELEASES = {*DAYS["rates"], *DAYS["inflation"], *DAYS["jobs"]}


def ask(t):
    """{ news, eve } of the Berlin day a trade was set on, or None where the dates do not reach."""
    day = datetime.datetime.fromtimestamp(t / 1000, BERLIN).date()
    if not DAYS["from"] <= day.isoformat() <= DAYS["to"]:
        return None
    after = (day + datetime.timedelta(days=1)).isoformat()
    return {"news": day.isoformat() in RELEASES, "eve": after in DAYS["jobs"]}


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        rows = [json.loads(x) for x in f]
    known = [{**x, "facts": got} for x in rows if x["R"] is not None and (got := ask(x["t"]))]  # fmt: skip
    for name in ("news", "eve"):
        weeks, n, means, t = fc.compare(known, name)
        print(f"{name}: yes {n[True]} {means[True]:+.3f}R, no {n[False]} {means[False]:+.3f}R, less {means[True] - means[False]:+.3f}R (t {t:+.3f}), weeks {weeks[True]}")  # fmt: skip


if __name__ == "__main__":
    main()
