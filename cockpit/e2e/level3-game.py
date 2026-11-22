"""A game brought to level 3 for a browser test: run with the test server's data folder and the game's id. It writes the
days a player would have played to the game's log, as the server writes them (level 1's exam days, then 20 level 2 days
and 8 that came back), every day ended. The server reads the log again when its file changes.

    python cockpit/e2e/level3-game.py <data folder> <game id>"""

import datetime
import os
import sys

# a test's own data folder only: an empty one would fall back to cockpit/data, the trader's (a review, N9)
if (
    len(sys.argv) < 3
    or not sys.argv[1]
    or os.path.abspath(sys.argv[1])
    == os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
):
    sys.exit("a test's own data folder and a game id, never the trader's folder")
os.environ["NEXUS_JOURNAL_DIR"] = sys.argv[1]
sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)

import simulator_games as G  # noqa: E402
import simulator_rounds as S  # noqa: E402

gid = sys.argv[2]
HIS = ["up", "down", "up", "down", "up", "down"]
MIRROR = ["up", "down", "up", "down", "up", "neither"]
AGAIN = ["up", "down", "up", "down", "neither", "down"]


def rid_of(key):
    return f"r{G.LOG.event_of(gid, key)['n']}"


def end(rid):
    G._write(
        gid,
        f"end-{rid}",
        "round.moved",
        {"round": rid, "to": G.game(gid)["rounds"][rid]["end"]},
    )


# level 1: five exam days, every tool marked right on four timeframes
for i, date in enumerate(
    ["2023-06-05", "2023-06-06", "2023-06-07", "2023-06-08", "2023-06-09"]
):
    G._write(
        gid, f"exam-{i}", "round.dealt", {"kind": "blind", "coin": "ALGO", "date": date}
    )
    rid = rid_of(f"exam-{i}")
    for unit in S.UNITS:
        for tf in ("5m", "15m", "1h", "4h"):
            G._write(
                gid,
                f"exam-{i}-{unit}-{tf}",
                "round.read",
                {
                    "round": rid,
                    "unit": unit,
                    "tf": tf,
                    "shown": "a reading",
                    "verdict": "right",
                    "note": "",
                },
            )
    end(rid)
assert G.game(gid)["level"] == 2, G.game(gid)["level"]


def play(date, sides, of=None):
    key = f"day-{date}-{of}"
    G._write(
        gid,
        key,
        "round.dealt",
        {
            **({"kind": "repeat", "of": of} if of else {"kind": "blind"}),
            "coin": "ALGO",
            "date": date,
        },
    )
    rid = rid_of(key)
    g = G.game(gid)
    for i, at in enumerate(S.stops(g, g["rounds"][rid])):
        if i:
            G._write(gid, f"m-{rid}-{i}", "round.moved", {"round": rid, "to": at})
        p = {"up": 0.2, "down": 0.2, "neither": 0.2, MIRROR[i]: 0.6}
        G._write(
            gid,
            f"p-{rid}-{i}",
            "round.predicted",
            {
                "round": rid,
                "at": at,
                "facts": {"1h ema": "up"},
                "p": p,
                "side": MIRROR[i],
                "basis": "neighbours",
                "near": [],
                "reads": 0,
            },
        )
        G._write(
            gid,
            f"l-{rid}-{i}",
            "round.leaned",
            {
                "round": rid,
                "at": at,
                "side": sides[i],
                "sure": 2,
                "words": "plan" if not i else "",
            },
        )
    end(rid)
    return rid


first = {}
for n in range(20):
    date = (datetime.date(2023, 2, 6) + datetime.timedelta(days=n)).isoformat()
    first[date] = play(date, HIS)
for date in sorted(first)[:8]:
    play(date, AGAIN, of=first[date])
assert G.game(gid)["level"] == 3, G.game(gid)["level"]
print("level 3")

# with a third argument "4": 40 level 3 days, each ended with one trade to its target, as the server tests write them
# (test_simulator_deciding.write_day), so level 4 opens
if len(sys.argv) > 3 and sys.argv[3] == "4":
    day, n = datetime.date(2022, 1, 3), 0
    while n < 40:
        if day.weekday() < 5:
            date = day.isoformat()
            key = f"l3-{date}"
            G._write(
                gid, key, "round.dealt", {"kind": "blind", "coin": "ALGO", "date": date}
            )
            rid = rid_of(key)
            start, last = S.day_bounds(date)
            G._write(
                gid,
                f"p-{rid}",
                "round.placed",
                {
                    "round": rid,
                    "at": start,
                    "side": "long",
                    "entry": 1.0,
                    "stop": 0.99,
                    "target": 1.02,
                    "base": 1.0,
                    "tick": 0.0001,
                    "given": [99, 102],
                },
            )
            G._write(
                gid, f"m-{rid}", "round.moved", {"round": rid, "to": start + 3600000}
            )
            G._write(
                gid,
                f"c-{rid}",
                "round.closed",
                {
                    "round": rid,
                    "at": start,
                    "exit": "target",
                    "R": 2.0,
                    "closed_at": start + 1800000,
                    "ran_to": start + 1800000,
                    "mins": 30,
                    "gap": False,
                },
            )
            G._write(gid, f"e-{rid}", "round.moved", {"round": rid, "to": last})
            n += 1
        day += datetime.timedelta(days=1)
    assert G.game(gid)["level"] == 4, G.game(gid)["level"]
    print("level 4")
