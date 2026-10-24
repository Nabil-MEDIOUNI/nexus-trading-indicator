"""The Found list's second look (D134): every finding read by the system as a review reads a trade, to the order and no further,
then judged by Claude as the trader would, from the trader's scripts and reviewed trades. Read only; writes a JSON file.
    python cockpit/tools/vet_findings.py IN.json OUT.json [--workers 3] [--only-filled] [--post http://localhost:8000]
IN: the finder's findings (cockpit/tools/find-setups.js --out). OUT: the same findings with
    checks   the entry checklist (lab_checks, D83): every rule with its fact and its minute
    claude   {verdict: TAKE or SKIP, why, against}: never told what happened after the order
The trader's other trades are read the same way, once, as the examples. Uses the history and the market map read-only (a
probe of its own: NEXUS_WARM=0, the entry states cached in a folder of its own); the trader's server keeps the data (D58)."""

import pathlib
import concurrent.futures
import json
import os
import re
import sys
import tempfile
import threading

os.environ.setdefault("NEXUS_WARM", "0")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "server"))
import server  # noqa: E402

server.EYES_DIR = os.path.join(tempfile.gettempdir(), "nexus-vet-eyes")
import lab_checks  # noqa: E402
import lab_eyes  # noqa: E402
import lab_store  # noqa: E402

PARTS = (
    "context",
    "before",
    "entry",
)  # never during, exit or after: the outcome stays out
RULES_NY = """FOR NEW YORK: the trader has reviewed no New York trade yet, so no script and no example of this kind exists, and that is
never a reason to skip. The standard is the trader's written killzone checklist below and their rules for every setup; the
London trades show only the quality the trader expects (a clean level, a clear trigger, a retracement entry, room to the
target), never the kind of setup.
From the trader's killzone checklist (docs/trading-rules.md, Step by step), the rules for New York:
1 Bias: the Daily and 4H swing point the same way, else no trade. 2 Structure: the swing labels of the trading timeframe agree.
3 Timing: London, New York AM or New York PM, never lunch. 4 Ignore the first 20 to 40 minutes of the killzone (the fake move).
5 The sweep: this killzone broke the high or low of the killzone right before it. 6 Read the close: closed beyond it is a
continuation (trade with the sweep), closed back inside is a reversal (trade against it). 7 Level backed: the sweep sits on a
previous 4H high or low or took equal highs or lows (else half size or skip). 8 The trigger: a CHoCH or BOS in the direction on a
closed candle, never early. 9 The stop just beyond the swept high or low, the first realistic target at least 1.5R (the opposite
edge of the session box, the EMA, the previous 4H level). Always: the entry from a retracement zone, never chase; the EMA is
confluence, never the bias; if a sweep keeps going without a CHoCH or BOS, do not chase it. No clear story means no trade."""


LONDON_NEW = """THE TRADER'S NEWEST LONDON RULE (2026-10-16, over anything older): London is not valid when the Asia high or low was
touched after Asia and before London opened, and only the first Asia side London takes counts (a change of character at the
other side after one side was swept is no setup). The SOL sell of Mon 5 Oct below breaks this rule (the Asia low was traded
under before London): it stands as an example of the rest of the setup, not of this rule."""


def trade_of(f):
    return {
        "id": f["id"],
        "source": "mine",
        "coin": f["coin"],
        "tf": f.get("tf") or "5m",
        "side": f["side"],
        "entryTime": f["orderAt"],
        "entry": f["entry"],
        "stop": f["stop"],
        "target": f["target"],
        "name": f.get("setup") or "",
        "entryChart": {
            "coin": f["coin"],
            "timeframe": f.get("tf") or "5m",
            "moment": lab_eyes._iso(f["orderAt"]),
        },
    }


def read(trade, others):
    """The checklist and the line of moments to the order, as the Review reads them."""

    def see(*a):
        return {
            "checks": lab_checks.checklist(*a, others=others),
            "moments": [m for m in lab_eyes.moments(*a) if m["part"] in PARTS],
        }

    return server.trade_surroundings(trade, see) or {}


def script_of(ground, name):
    mine = [
        g
        for g in ground
        if (g.get("setup") or "").strip().lower() == (name or "").strip().lower()
    ]
    general = [g for g in ground if not g.get("setup")]

    def say(g):
        return f"  {g.get('kind') or 'step'}{' must' if g.get('must') else ''} | {g['text']}"

    return ("\n".join(say(g) for g in mine) or "  (no script yet)"), (
        "\n".join(say(g) for g in general) or "  (none)"
    )


def prompt(f, got, examples, script, general):
    checks = (
        lab_checks.checklist_text(got.get("checks") or [])
        if got.get("checks")
        else "(not read)"
    )
    facts = "\n".join(
        f"  {lab_eyes.berlin(x['t'])}  {x['text']}" for x in f.get("facts") or []
    )
    line = "\n".join(f"  {m['clock']}  {m['text']}" for m in got.get("moments") or [])
    ny = RULES_NY if f["kz"] != "London" else LONDON_NEW
    return f"""You judge a setup the system found, as this trader would, before anything after the order is known. Times are Berlin.
The trader trades London, New York AM and New York PM on the Nexus indicator, R only. Their reviewed trades below are the
standard: TAKE only a setup as clean as those by the trader's own script and rules, SKIP anything less. Be strict: a setup that
breaks a must step, trades against what the script requires, chases, or has no clear story is a SKIP.

THE SETUP'S SCRIPT (the trader's, with Claude):
{script}
THE TRADER'S RULES FOR EVERY SETUP:
{general}
{ny}
THE TRADER'S REVIEWED TRADES (graded A+ by the trader), each as the system read it:
{examples}

THE SETUP FOUND: {f["coin"]} {"buy" if f["side"] == 1 else "sell"}, {f["setup"]}, {f["kz"]}, the order at {lab_eyes.berlin(f["orderAt"])},
entry {f["entry"]:.8g}, stop {f["stop"]:.8g}, target {f["target"]:.8g} (1.5R).
What the finder saw:
{facts}
The system's checklist at the order (every timeframe from the market map and the candles):
{checks}
The line of moments before the order (structure, levels, EMA, RSI, volume, FVG on every timeframe):
{line}

Answer in exactly three lines, plain words, no dash used as punctuation and no semicolon:
VERDICT: TAKE or SKIP
WHY: one or two sentences, the facts that decide, with their times
AGAINST: the checklist items or script steps against it, comma separated, or none"""


# the floor (D134): every item of the checklist that each of the trader's reviewed trades passed (2026-10-16: timing, sweep,
# level, zone, stop and target; the trigger all but the late variant); for New York also what the trader's killzone checklist
# asks (the bias with the trade, the structure, the 1H EMA not against)
FLOOR = ("timing", "sweep", "level", "zone", "stop", "target")
FLOOR_NY = ("direction", "structure", "ema")


def floor(f, checks):
    ok = {c["key"]: c.get("ok") for c in checks or []}
    if f["kz"] != "London":
        # the killzone checklist: level backed (step 7, else half size or skip: for the best, skip); a reversal as the
        # trader's own five trades, the 5m structure against it allowed
        rev = "reversal" in (f.get("setup") or "")
        keys = (
            FLOOR
            + ("trigger",)
            + tuple(k for k in FLOOR_NY if not (rev and k == "structure"))
        )
    else:
        keys = FLOOR + (() if "late CHoCH" in (f.get("setup") or "") else ("trigger",))
    return [k for k in keys if ok.get(k) is not True]


def parse(text):
    v = re.search(r"VERDICT:\s*(TAKE|SKIP)", text or "", re.I)
    w = re.search(r"WHY:\s*(.+)", text or "")
    a = re.search(r"AGAINST:\s*(.+)", text or "")
    if not v:
        return None
    return {
        "verdict": v.group(1).upper(),
        "why": (w.group(1).strip() if w else "")[:400],
        "against": (a.group(1).strip() if a else "")[:300],
    }


def main():
    args = sys.argv[1:]
    src, dst = args[0], args[1]
    workers = int(args[args.index("--workers") + 1]) if "--workers" in args else 3
    found = json.loads(pathlib.Path(src).read_text(encoding="utf-8"))
    if "--only-filled" in args:
        found = [f for f in found if (f.get("outcome") or {}).get("filled")]
    mine = [
        t
        for t in lab_store.load(server.LAB_DIR)
        if t.get("source") == "mine" and not t.get("deletedAt") and t.get("grade")
    ]
    ground = lab_store.ground(server.LAB_DIR)
    blocks = []
    for (
        t
    ) in mine:  # the trader's reviewed trades, read once the same way (to their order)
        got = read(dict(t, entryTime=lab_eyes.order_at(t)), mine)
        blocks.append(
            f"--- {t['coin']} {'buy' if t['side'] == 1 else 'sell'} {lab_eyes.berlin(t['entryTime'])}, {t.get('name')}, grade {t.get('grade')}\n"
            f"  the trader's quick answers: {', '.join(t.get('tags') or [])}\n"
            + lab_checks.checklist_text(got.get("checks") or [])
        )
    examples = "\n".join(blocks)
    reads, lock, out = {}, threading.Lock(), []
    for k, f in enumerate(
        found
    ):  # the system's reading first (the entry states, one at a time)
        try:
            reads[f["id"]] = read(trade_of(f), mine)
        except Exception as e:  # noqa: BLE001
            reads[f["id"]] = {"error": str(e)[:200]}
        sys.stderr.write(f"\rread {k + 1}/{len(found)}")
    sys.stderr.write("\n")

    def judge(f):
        got = reads.get(f["id"]) or {}
        missed = floor(f, got.get("checks"))
        checks = [
            {
                "key": c["key"],
                "title": c.get("title"),
                "ok": c.get("ok"),
                "fact": c.get("fact"),
                "t": c.get("t"),
            }
            for c in got.get("checks") or []
        ]
        if missed:  # under the floor: not asked
            with lock:
                out.append(
                    dict(
                        f,
                        checks=checks,
                        claude={
                            "verdict": "SKIP",
                            "why": "Under the floor of the trader's trades: "
                            + ", ".join(missed),
                            "against": ", ".join(missed),
                        },
                        floor=missed,
                    )
                )
            return
        script, general = script_of(ground, f.get("setup"))
        try:
            ans = parse(server.ask_claude(prompt(f, got, examples, script, general)))
        except Exception as e:  # noqa: BLE001
            ans = {"verdict": None, "why": f"not judged: {str(e)[:160]}", "against": ""}
        with lock:
            out.append(dict(f, checks=checks, claude=ans))
            sys.stderr.write(f"\rjudged {len(out)}/{len(found)}")
            pathlib.Path(dst).write_text(json.dumps(out, indent=1), encoding="utf-8")

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        list(ex.map(judge, found))
    sys.stderr.write("\n")
    takes = sum(1 for x in out if (x["claude"] or {}).get("verdict") == "TAKE")
    print(json.dumps({"judged": len(out), "take": takes, "skip": len(out) - takes}))
    if (
        "--winners" in args
    ):  # --winners atr=alt1.json,sweep=alt2.json: only what won, the losers adjusted where a stop holds
        global ONLY_WON
        ONLY_WON = True
        spec = args[args.index("--winners") + 1]
        alts = {
            k: json.loads(pathlib.Path(v).read_text(encoding="utf-8"))
            for k, v in (x.split("=", 1) for x in spec.split(","))
        }
        out = winners_and_adjusted(out, alts)
        pathlib.Path(dst).write_text(json.dumps(out, indent=1), encoding="utf-8")
        print(
            json.dumps(
                {
                    "won as found": sum(1 for x in out if not x.get("adjusted")),
                    "adjusted": sum(1 for x in out if x.get("adjusted")),
                }
            )
        )
    if "--post" in args:
        print(json.dumps(post(args[args.index("--post") + 1], out)))


STOP_SAID = {
    "sweep": "just past the sweep",
    "atr": "half the 1H ATR past the sweep",
    "h1swing": "past the last 1H swing point beyond the sweep",
    "pd": "past the untaken previous day's level",
}


# set by --winners: the list holds what won (as found or adjusted) over the checklist's floor, Claude's view shown, not used to
# cut (the trader, 2026-10-17: "the ones that bring more trades": Claude would take 10 of 171, the floor keeps 98)
ONLY_WON = False


def winners_and_adjusted(judged, alts):
    """D136 (the trader, 2026-10-16: "only profitable trades. And the losing ones, that they can be adjusted"): the findings
    over the checklist's floor that won as found; each one that lost, taken from a run with another stop rule (the same sweep at the same
    minute) when that one reached its target, marked adjusted with what it was. In hindsight: what would have worked, never a rule.
    alts: {rule: [findings]}."""
    key = lambda f: (f["coin"], f["kz"], f.get("touchAt"), f["side"])  # noqa: E731
    by = {r: {key(f): f for f in fs} for r, fs in alts.items()}
    out = []
    for x in judged:
        if x.get("floor"):
            continue
        o = x.get("outcome") or {}
        if o.get("exit") == "target":
            out.append(x)
            continue
        for rule, fs in by.items():
            y = fs.get(key(x))
            yo = (y or {}).get("outcome") or {}
            if y and yo.get("exit") == "target" and abs(y["stop"] - x["stop"]) > 1e-12:
                note = {
                    "t": x["orderAt"],
                    "text": f"Adjusted afterwards: as found the stop at {x['stop']:.8g} was taken (-1R). With the stop {STOP_SAID.get(rule, rule)} ({y['stop']:.8g}) the same setup reached its target. Hindsight, not a rule",
                }
                out.append(
                    dict(
                        x,
                        entry=y["entry"],
                        stop=y["stop"],
                        target=y["target"],
                        outcome=yo,
                        facts=(x.get("facts") or [])[:11] + [note],
                        adjusted=True,
                    )
                )
                break
    return out


def post(url, judged):
    """The Found list (D134): the findings over the floor that Claude judged worth the trader's look, each with its checklist,
    Claude's view and its result (shown as the trader's own trades show theirs, never used to choose)."""
    import urllib.request

    chosen = []
    for x in judged:
        if x.get("floor") or (
            not ONLY_WON and (x.get("claude") or {}).get("verdict") != "TAKE"
        ):
            continue
        if ONLY_WON and (x.get("outcome") or {}).get("exit") != "target":
            continue
        o = x.get("outcome") or {}
        f = {k: v for k, v in x.items() if k not in ("outcome", "floor")}
        if o.get("exit"):
            f["result"] = {"exit": o["exit"], "R": o["R"], "at": o.get("exitAt")}
        chosen.append(f)
    req = urllib.request.Request(
        url.rstrip("/") + "/api/lab/findings/import",
        data=json.dumps({"findings": chosen}).encode("utf-8"),
        method="POST",
        headers={"content-type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return dict(json.loads(r.read().decode("utf-8")), posted=len(chosen))


if __name__ == "__main__":
    main()
