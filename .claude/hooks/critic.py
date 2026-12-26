"""The trigger of the critic agent (the trader, 25 December 2026: "have this reliably exist all the time by itself to trigger").

A hook runs this after every tool call and before a turn ends. It counts what was done since the critic's last report: training charts played,
commits, hours of work. When enough has piled up it says so to the session, with the part of the work that is looked at next, and it goes on
saying so until the critic was started. It never starts a program and never reads a chart.

  python .claude/hooks/critic.py status        what has piled up, and when it is due
  python .claude/hooks/critic.py start         the critic is being started: prints its focus, and is quiet for two hours
  python .claude/hooks/critic.py done REPORT   its report is written: the counts begin again
  python .claude/hooks/critic.py desk FOLDER   the data folder of the training desk, whose played charts are counted
"""

import glob
import json
import os
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOME = os.environ.get("NEXUS_CRITIC") or os.path.join(os.environ.get("LOCALAPPDATA", ROOT), "nexus-trading-indicator", "critic")  # fmt: skip
STATE = os.path.join(HOME, "state.json")
CHARTS, COMMITS, HOURS = 12, 6, 3  # any one of them makes it due
QUIET, AGAIN, GAP = (
    2 * 3600,
    600,
    900,
)  # after a start, between two reminders, and a longer silence is no work
FOCUS = [
    "the concept in training now: its rule against the sources, situations never played, the scripts and their judge, one own round on desk 3",
    "the look and the way the chart moves: every timeframe, narrow and wide, transitions, lag, flicker, overlaps, colours, highlights, words",
    "the concepts already passed: do they still hold on new charts and years, and where do two timeframes or two concepts disagree",
    "the story: would this be a good video tutorial, held against the best teachers and interface guidelines, what is missing to tell it",
    "the scripts alone, without an AI: lookahead, gaps, live candles, futures, speed, a backtest's and Live's answers the same",
]


def load():
    """What was kept. Only a file that is not there is an empty memory: one another hook is just writing is read again, and one that stays unreadable
    stops this call. On 26 December 2026 such a moment was taken for an empty memory and saved: the desk, the reports and the turn were gone, and
    the played charts were counted as 0 from then on."""
    for n in range(20):
        try:
            with open(STATE, encoding="utf-8") as f:
                return json.load(f)
        except FileNotFoundError:
            if not os.path.isdir(HOME) or n > 2:
                return {}
        except (OSError, ValueError):
            if n == 19:
                raise
        time.sleep(0.02)


def save(s):
    os.makedirs(HOME, exist_ok=True)
    part = f"{STATE}.{os.getpid()}"
    with open(part, "w", encoding="utf-8") as f:
        json.dump(s, f, indent=1)
    try:
        os.replace(part, STATE)
    except OSError:  # another hook writes at this very moment: its count is as good
        os.remove(part)


def charts(folder):
    n = 0
    for p in glob.glob(os.path.join(folder or "", "playground", "*played.jsonl")):
        with open(p, encoding="utf-8") as f:
            n += sum(1 for _ in f)
    return n


def commits():
    # the reflog holds one line a commit: read as a file, no git is started after every tool call
    try:
        with open(os.path.join(ROOT, ".git", "logs", "HEAD"), encoding="utf-8") as f:
            return sum("\tcommit" in x for x in f)
    except OSError:
        return 0


def tick(s, now):
    """The time worked: the space between two calls, a long silence left out."""
    gone = now - s.get("seen", now)
    s["worked"] = s.get("worked", 0) + (gone if 0 < gone < GAP else 0)
    s["seen"] = now


def piled(s):
    c, k = charts(s.get("desk")), commits()
    s.setdefault("charts", c)
    s.setdefault("commits", k)
    return c - s["charts"], k - s["commits"], s.get("worked", 0) / 3600


def due(s, now):
    a, b, h = piled(s)
    if now - s.get("started", 0) < QUIET or not (a >= CHARTS or b >= COMMITS or h >= HOURS):  # fmt: skip
        return None
    return f"{a} charts, {b} commits and {h:.1f} hours of work since the critic's last report"


def order(s, why):
    return (f"THE CRITIC IS DUE ({why}). The trader's standing rule 235. At the next point between two charts: run `python .claude/hooks/critic.py start`, then start "  # fmt: skip
            "the agent `cockpit-critic` in the background (or a general-purpose agent told to follow .claude/agents/cockpit-critic.md word for word when that type is "  # fmt: skip
            f"not listed) with this focus: {FOCUS[s.get('turn', 0) % len(FOCUS)]}. Its last report's open points come first.")  # fmt: skip


def hook():
    data = json.load(sys.stdin)
    if data.get(
        "agent_id"
    ):  # inside an agent: the critic is never told to start the critic
        return
    s, now, event = load(), time.time(), data.get("hook_event_name")
    tick(s, now)
    why = due(s, now)
    if event == "Stop":
        save(s)
        if why and not data.get("stop_hook_active"):
            print(json.dumps({"decision": "block", "reason": order(s, why)}))
        return
    if why and now - s.get("told", 0) > AGAIN:
        s["told"] = now
        print(json.dumps({"hookSpecificOutput": {"hookEventName": event, "additionalContext": order(s, why)}}))  # fmt: skip
    save(s)


def main(a):
    if not a:
        return hook()
    s, now = load(), time.time()
    if a[0] == "start":
        s["started"] = now
        print(f"Focus: {FOCUS[s.get('turn', 0) % len(FOCUS)]}")
    elif a[0] == "done":
        if not os.path.getsize(a[1]):
            raise SystemExit("The report is empty.")
        head = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()  # fmt: skip
        s.update(charts=charts(s.get("desk")), commits=commits(), worked=0, started=0, turn=s.get("turn", 0) + 1, report=a[1], at=head)  # fmt: skip
        print("Kept. The counts begin again.")
    elif a[0] == "desk":
        s["desk"] = os.path.abspath(a[1])
    elif a[0] != "status":
        raise SystemExit(__doc__)
    n = piled(s)
    save(s)
    if not s.get("desk"):
        print("NO DESK IS NAMED: the played charts are not counted. Name it with `critic.py desk FOLDER`.")  # fmt: skip
    print(f"Since the last report: {n[0]} of {CHARTS} charts, {n[1]} of {COMMITS} commits, {n[2]:.1f} of {HOURS} hours. {'Due.' if due(s, now) else 'Not due.'}")  # fmt: skip


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except SystemExit:
        raise
    except Exception as e:  # a hook never stands in the way of the work
        print(f"critic.py: {e}", file=sys.stderr)
        sys.exit(0 if len(sys.argv) < 2 else 1)
