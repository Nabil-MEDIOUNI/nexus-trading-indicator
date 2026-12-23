"""The Trials page (web/trials-view.js): what a Blind Trial wrote in its folder, read only, and the trader's answers to its
examples, saved through the runner itself (tools/trial.js answer), so the page and the skill share one code.

  GET  /api/trials                       every trial: its name, version, the last step run and how it stands
  GET  /api/trials/<id>                  one trial: his words, the card read back, the bar with its hash and time, the eight
                                         steps, the examples with his answers, the numbers of each step, the trades in date
                                         order (the Check's only once the Check ran), the accounts and the proof of his rules
  GET  /api/trials/<id>/paths?n=<n>      the paths at example n: the fan of past Study cases and of random moments, of dates
                                         before the example's. Only once he answered it, and never a date
  POST /api/trials/<id>/answer {n, answer, why}   his yes or no on example n

The folder is <data home>/trials/<id>/ (NEXUS_TRIALS_DIR moves it), never in git and never in cockpit/data. Nothing here
sorts by result: the trades keep the date order the runner wrote.
"""

import json
import os
import re
import subprocess

import blind_days
import data_home
import day_playground
import market_candles
import node_path
import readable_days
from http_utils import HttpError

STEPS = ("card", "bar", "examples", "count", "study", "check", "accounts", "exam")
RESULTS = ("count", "study", "check", "accounts", "exam")
ID = re.compile(r"[a-z0-9][a-z0-9-]{0,47}")
TOOL = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "tools", "trial.js"
)
WHY_MAX = 2000


def home():
    """The trials' folder: NEXUS_TRIALS_DIR, or inside a probe's or a test's own data (NEXUS_JOURNAL_DIR), so a server on
    a copy of the data never reads or writes the trader's trials, or the data home's."""
    if os.environ.get("NEXUS_TRIALS_DIR"):
        return os.environ["NEXUS_TRIALS_DIR"]
    if os.environ.get("NEXUS_JOURNAL_DIR"):
        return os.path.join(os.environ["NEXUS_JOURNAL_DIR"], "trials")
    return data_home.data_home("trials")


def _dir(tid):
    if not isinstance(tid, str) or not ID.fullmatch(tid):
        raise HttpError(
            400, "bad_request", "A trial's name is small letters, digits and dashes."
        )
    d = os.path.join(home(), tid)
    if not os.path.isfile(os.path.join(d, "trial.json")):
        raise HttpError(404, "not_found", "There is no trial of that name.")
    return d


def _read(d, name):
    try:
        with open(os.path.join(d, name), encoding="utf8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _read_back(d):
    try:
        with open(os.path.join(d, "card.txt"), encoding="utf8") as f:
            text = f.read()
    except OSError:
        return ""
    return text.split("Read back: ", 1)[1].strip() if "Read back: " in text else ""


def _step(d, step, files, answers, examples):
    """One step as the runner's status says it (tools/trial.js stepOf): not run, waiting, passed, failed or too rare."""
    if step == "card":
        return {"step": step, "state": "passed"}
    if step == "bar":
        bar = _read(d, "bar.json")
        return {"step": step, "state": "passed" if bar else "not run"}
    if step == "examples":
        if not examples:
            return {"step": step, "state": "not run"}
        dealt = examples.get("list") or []
        said = [e for e in dealt if str(e["n"]) in answers]
        no = sum(1 for e in said if answers[str(e["n"])].get("answer") == "no")
        state = "failed" if no else "waiting" if len(said) < len(dealt) else "passed"
        return {
            "step": step,
            "state": state,
            "dealt": len(dealt),
            "answered": len(said),
            "no": no,
        }
    f = files.get(step)
    if not f:
        return {"step": step, "state": "not run"}
    state = "too rare" if f.get("rare") else "passed" if f.get("passed") else "failed"
    return {"step": step, "state": state, "reasons": f.get("reasons") or []}


def _numbers(f):
    if not f:
        return None
    return {k: v for k, v in f.items() if k != "list"}


def _trades(f):
    """The trades of a step in the date order the runner wrote, never by result."""
    keep = (
        "coin",
        "side",
        "formed",
        "filled",
        "entry",
        "stop",
        "target",
        "exit",
        "R",
        "at",
        "thin",
        "valuedR",
    )
    return [{k: t[k] for k in keep if k in t} for t in (f or {}).get("list") or []]


def trials():
    root = home()
    out = []
    if os.path.isdir(root):
        for tid in os.listdir(root):
            d = os.path.join(root, tid)
            t = _read(d, "trial.json") if ID.fullmatch(tid) else None
            if not t:
                continue
            files = {s: _read(d, f"{s}.json") for s in RESULTS}
            answers = _read(d, "answers.json") or {}
            steps = [
                _step(d, s, files, answers, _read(d, "examples.json")) for s in STEPS
            ]
            last = next(
                (s for s in reversed(steps) if s["state"] != "not run"), steps[0]
            )
            card = _read(d, "card.json") or {}
            out.append(
                {
                    "id": tid,
                    "name": card.get("name") or "",
                    "said": card.get("said") or "",
                    "version": t.get("version"),
                    "createdAt": t.get("createdAt"),
                    "step": last["step"],
                    "state": last["state"],
                }
            )
    out.sort(key=lambda x: x.get("createdAt") or "", reverse=True)
    return {"trials": out}


def _key(tid, e):
    return f"trial:{tid}:{e['n']}"


def _blind(tid, e):
    """An example as the page may know it: its number, its kind and the chart's address of its day under an id, cut at its
    moment on the server (blind_days.py). Never its market or its date (the trader, 23 Dec 2026). No address while its
    candles are not there."""
    out = {k: e[k] for k in ("n", "kind", "failed") if k in e}
    r = None
    try:
        there = any(r.get("key") == _key(tid, e) for r in blind_days.rows().values())
        # a desk with no history yet opens no store for it
        r = (there or market_candles.has_history()) and blind_days.make(
            e["coin"],
            readable_days.date_of(e["t"]),
            "example",
            cut=e["t"],
            key=_key(tid, e),
        )
    except (HttpError, KeyError, TypeError):
        pass
    if not r:
        return {**out, "t": None, "href": None}
    t = e["t"] + r["shift"]
    iso = lambda ms: day_playground._iso(ms)  # noqa: E731
    hour = 3600000
    return {
        **out,
        "t": t,
        "href": f"/chart/{blind_days.COIN}/5m?at={iso(t - 3 * hour)}&from={iso(t - 12 * hour)}"
        f"&cut={iso(t - 60000)}&b={r['id']}&trial={tid}&n={e['n']}",
    }


def trial(tid):
    d = _dir(tid)
    t = _read(d, "trial.json") or {}
    card = _read(d, "card.json") or {}
    bar = _read(d, "bar.json")
    files = {s: _read(d, f"{s}.json") for s in RESULTS}
    answers = _read(d, "answers.json") or {}
    examples = _read(d, "examples.json")
    steps = [_step(d, s, files, answers, examples) for s in STEPS]
    ex = []
    for e in (examples or {}).get("list") or []:
        a = answers.get(str(e["n"]))
        ex.append(
            {
                **_blind(tid, e),
                **({"answer": a.get("answer"), "why": a.get("why") or ""} if a else {}),
            }
        )
    acc = files.get("accounts")
    return {
        "id": tid,
        "trial": t,
        "card": {k: card.get(k) for k in ("name", "said", "why", "markets")},
        "readBack": _read_back(d),
        "bar": bar,
        "steps": steps,
        "examples": ex,
        "paths": os.path.isfile(os.path.join(d, "paths.json")),
        "count": _numbers(files.get("count")),
        "study": _numbers(files.get("study")),
        "check": _numbers(files.get("check")),
        "exam": _numbers(files.get("exam")),
        "trades": {
            "study": _trades(files.get("study")),
            # the Check's trades only once the Check step ran
            **({"check": _trades(files.get("check"))} if files.get("check") else {}),
        },
        "accounts": (
            {
                "passed": acc.get("passed"),
                "reasons": acc.get("reasons") or [],
                "real": acc.get("real"),
                "shuffled": acc.get("shuffled"),
                "proof": acc.get("proof"),
            }
            if acc
            else None
        ),
    }


def paths(tid, n):
    d = _dir(tid)
    try:
        k = int(n)
    except (TypeError, ValueError):
        raise HttpError(400, "bad_request", "An example's number.")
    answers = _read(d, "answers.json") or {}
    if str(k) not in answers:
        # what came next is shown only once his answer is saved
        raise HttpError(
            409,
            "not_answered",
            "Answer the example first. The paths show after your answer.",
        )
    got = _read(d, "paths.json")
    if not got:
        return {"n": k, "ready": False}
    one = (got.get("examples") or {}).get(str(k))
    return {
        "n": k,
        "ready": True,
        "yardstick": got.get("yardstick"),
        **(one or {"mine": None, "random": None}),
    }


def answer(tid, body):
    d = _dir(tid)
    body = body if isinstance(body, dict) else {}
    n, said, why = body.get("n"), body.get("answer"), body.get("why") or ""
    if not isinstance(n, int) or isinstance(n, bool):
        raise HttpError(400, "bad_request", "An example's number.")
    if said not in ("yes", "no"):
        raise HttpError(400, "bad_request", "An answer is yes or no.")
    if not isinstance(why, str) or len(why) > WHY_MAX:
        raise HttpError(400, "bad_request", f"Your why: at most {WHY_MAX} characters.")
    env = {**os.environ, "NEXUS_TRIALS_DIR": home()}
    r = subprocess.run(
        [
            node_path.node(),
            "--no-warnings",
            TOOL,
            "answer",
            os.path.basename(d),
            str(n),
            said,
            why,
            "--json",
        ],
        capture_output=True,
        text=True,
        encoding="utf8",
        timeout=60,
        env=env,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if r.returncode == 2:
        raise HttpError(
            409, "refused", (r.stderr or "").replace("Refused: ", "", 1).strip()
        )
    if r.returncode != 0:
        raise HttpError(500, "failed", "The answer could not be saved. Try again.")
    return json.loads(r.stdout)
