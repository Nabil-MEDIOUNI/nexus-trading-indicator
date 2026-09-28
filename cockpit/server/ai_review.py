"""The optional AI review: the local Claude Code executable, never an API client. Advisory only.

Off unless the server runs with NEXUS_AI_REVIEW=1. Five separate kinds of record, one section each in <data>/ai-reviews.json:
  preEntry    the opinion on a fresh setup before entry (take, watch, skip, review), sent by the page or the watcher
  postTrade   the review of a closed losing trade: was the setup valid AT THE ENTRY, what kind of loss, which same-time
              alternative Nexus had (built by tools/post-review-snapshot.js before Claude sees anything), enriched later with
              the after-exit verdict
  corrections a correction a post-trade review proposed, in Nexus's own feature names ("skip:<feature>" or "only:<feature>")
  decisions   the trader's decision on a correction: keep (queue it for the nightly test), reject, later
  research    what the nightly test found for each kept correction (research/correction-study.js); never live by itself
Claude runs with no tools in an empty folder with a time limit. Its answer is validated field by field; anything else becomes
"unavailable". Nothing here changes the journal, the settings, a stop, a target or the risk, and nothing hides a setup or a trade.

Settings (environment): NEXUS_AI_REVIEW=1 turns it on, NEXUS_AI_THRESHOLD (0.7) the confidence an AI take alert needs,
NEXUS_AI_EVIDENCE the evidence states it accepts (supported,mixed), NEXUS_AI_TIMEOUT seconds per review (90),
NEXUS_AI_PARALLEL reviews at once (2), NEXUS_AI_MODEL an optional model name, CLAUDE_BIN the executable (claude, claude.cmd on
Windows), NEXUS_URL the server the snapshot tool reads from.
"""

import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import threading
import time

log = logging.getLogger("nexus.ai")

PROMPT_VERSION = "ai-prompt-1"
POST_PROMPT_VERSION = "ai-post-prompt-3"
RETRY_PENDING_MS = (
    15 * 60 * 1000
)  # a review still pending this long was cut off (server restart)
DECISIONS = ("take", "watch", "skip", "review")
FRESH_MS = (
    60 * 60 * 1000
)  # a setup is reviewed before entry only within the hour after its confirmation, like Enter now
SECTIONS = ("preEntry", "postTrade", "corrections", "decisions", "research")
TOOL = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "tools", "post-review-snapshot.js"
)

PROMPT = """You review one trading setup for a prop trader. Nexus, a rule-based detector, already found it and it passed every
rule. You only give a second opinion; you cannot change the setup, its stop, its target or the risk.
The setup is the JSON below: a killzone sweep on a crypto coin, the market structure on every timeframe seen from the trade
("with" means it agrees with the trade), RSI and volume facts, the fee, and the trader's recent results on similar trades.
Answer with exactly one JSON object and nothing else, no code fence, no text before or after:
{"decision": "take" | "watch" | "skip" | "review", "confidence": <number from 0 to 1>, "reason": "<one short sentence>", "risks": ["<short risk>", "<at most three>"]}
take: you would enter it now. watch: good idea but wait. skip: you would not. review: the data is contradictory, a human should look.
Keep the reason under 25 words and each risk under 12 words.

Setup:
"""

POST_PROMPT = """You review one closed trade of a prop trader, like a professional trading coach: a losing trade, or a trade the
trader added by hand (source manual, win or loss). Nexus, a rule-based detector, is the source of truth: its rules are in
"rules". You judge; you cannot change rules, stops, targets, risk or execution, and you cannot invent a new strategy, a later
entry, new indicators or new prices.
The JSON below has two parts. "entry" is everything that was known at the exact entry: candles that had closed by then, the
Nexus Market Direction Table (1 up, -1 down, 0 flat), RSI, volume, levels, the setup and its prices, the source (auto: Nexus
found it; manual: the trader entered it). "after" is what happened next. Judge the ENTRY only from "entry"; use "after" only
to explain the loss. Never call an entry invalid because price later hit the stop.
"candidates" are the only alternatives: no_trade, the original setup, other Nexus setups confirmed at the same moment, and
research variants of the same setup. Each has its settled result.
"engine.foundBy" is the Nexus engine that found the trade, "engine.today" the one in use now. "rules", "entry.nexusChecks" and
the candidates are today's. When foundBy is older than today, the trade was shown under the rules of that time: a check it
fails today is a rule added since, never a detector false positive or a bug; say whether today's rule would have skipped it.
Facts missing from the saved entry (null) were not measured by that older engine, they are not a failed check.
For an automatic trade, "entry.nexusChecks" shows every live check of today's rule at its trigger.
For a manual trade, "entry.nexusChecks" shows what Nexus saw in that killzone: its triggers, what it showed, and every live
check at its last trigger before the entry (pass or fail); "entry.matchedSetup" is the Nexus setup the trade matched, live or
not. Say which failed check kept Nexus from showing it ("blockingCheck", one of the failed ids) and whether the rule or the
trade was right. A loosening correction may only name a failed check ("relax:<id>" from "allowedRelax") or the not-live setup
("style:<id>" from "allowedStyles"); a tightening one "skip:" or "only:" a name from "allowedConditions". Never judge a rule
from one win or one loss: say how sure you are.
Answer with exactly one JSON object and nothing else:
{"entryVerdict": "valid" | "invalid" | "uncertain",
 "lossType": "normal_loss" | "detector_false_positive" | "stop_placement_issue" | "target_issue" | "execution_issue" | "rule_violation" | "insufficient_evidence" | "not_a_loss" (a winning trade),
 "blockingCheck": null or, for a manual trade, the id of the failed Nexus check that kept Nexus from showing it,
 "counterfactual": "no_trade" | "original_setup" | "same_time_candidate" | "uncertain",
 "candidateId": null or the id of one candidate (only with same_time_candidate),
 "correction": "" or one short sentence,
 "condition": "" or "skip:<name>" / "only:<name>" (a name from "allowedConditions") or a relax: / style: id from "allowedRelax" / "allowedStyles",
 "reason": "<one short professional sentence>",
 "nexusEvidence": ["<short fact from entry>", "<at most five>"],
 "confidence": <number from 0 to 1>,
 "risks": ["<short caveat>", "<at most three>"],
 "manualCompliance": null for auto; for manual one of "followed_strategy" | "partially_followed" | "outside_strategy" | "unknown"}
A normal loss inside the rules gets lossType normal_loss and an empty correction. For a manual trade without any Nexus candidate,
never answer detector_false_positive: Nexus did not make that trade. Keep the reason under 30 words.

Trade:
"""

LOSS_TYPES = (
    "normal_loss",
    "detector_false_positive",
    "stop_placement_issue",
    "target_issue",
    "execution_issue",
    "rule_violation",
    "insufficient_evidence",
    "not_a_loss",
)
COUNTERFACTUALS = ("no_trade", "original_setup", "same_time_candidate", "uncertain")
COMPLIANCE = ("followed_strategy", "partially_followed", "outside_strategy", "unknown")
POST_KEYS = {
    "entryVerdict",
    "lossType",
    "counterfactual",
    "candidateId",
    "correction",
    "condition",
    "reason",
    "nexusEvidence",
    "confidence",
    "risks",
    "manualCompliance",
    "blockingCheck",
}
TRADER_DECISIONS = ("keep", "reject", "later")


def enabled():
    return os.environ.get("NEXUS_AI_REVIEW", "0") == "1"


def evidence_policy():
    """The evidence states an AI take alert accepts (NEXUS_AI_EVIDENCE, comma separated). Default: supported and mixed."""
    allowed = ("supported", "mixed", "negative", "insufficient")
    raw = os.environ.get("NEXUS_AI_EVIDENCE", "supported,mixed")
    got = [x.strip() for x in raw.split(",") if x.strip() in allowed]
    return got or ["supported", "mixed"]


def threshold():
    try:
        return min(1.0, max(0.0, float(os.environ.get("NEXUS_AI_THRESHOLD", "0.7"))))
    except ValueError:
        return 0.7


def _timeout():
    try:
        return max(1.0, float(os.environ.get("NEXUS_AI_TIMEOUT", "90")))
    except ValueError:
        return 90.0


def _json_object(text):
    m = re.search(r"\{.*\}", str(text or ""), re.S)
    if not m:
        raise ValueError("no JSON object in the answer")
    try:
        d = json.loads(m.group(0))
    except ValueError as err:
        raise ValueError("the answer is not valid JSON") from err
    if not isinstance(d, dict):
        raise ValueError("the answer is not an object")
    return d


def _confidence(d):
    conf = d.get("confidence")
    if (
        isinstance(conf, bool)
        or not isinstance(conf, (int, float))
        or not 0 <= conf <= 1
    ):
        raise ValueError("confidence must be a number from 0 to 1")
    return round(float(conf), 3)


def _texts(d, key, most, longest):
    v = d.get(key, [])
    if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
        raise ValueError(f"{key} must be a list of texts")
    return [x.strip()[:longest] for x in v if x.strip()][:most]


def validate(text):
    """A pre-entry answer as a clean dict, or ValueError. Only the first JSON object in the text counts."""
    d = _json_object(text)
    decision = d.get("decision")
    if decision not in DECISIONS:
        raise ValueError("decision must be take, watch, skip or review")
    reason = d.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        raise ValueError("reason must be a short text")
    return {
        "decision": decision,
        "confidence": _confidence(d),
        "reason": reason.strip()[:300],
        "risks": _texts(d, "risks", 3, 120),
    }


def validate_post(text, snap):
    """A post-trade answer checked against its snapshot, or ValueError: exact values, lengths, a real same-time candidate,
    no field that could change a price or the risk, and the manual rules."""
    d = _json_object(text)
    extra = set(d) - POST_KEYS
    if extra:
        raise ValueError("unexpected fields: " + ", ".join(sorted(extra))[:80])
    if d.get("entryVerdict") not in ("valid", "invalid", "uncertain"):
        raise ValueError("entryVerdict must be valid, invalid or uncertain")
    if d.get("lossType") not in LOSS_TYPES:
        raise ValueError("lossType is not one of the allowed values")
    cf = d.get("counterfactual")
    if cf not in COUNTERFACTUALS:
        raise ValueError("counterfactual is not one of the allowed values")
    cands = {c.get("id"): c for c in snap.get("candidates", []) if isinstance(c, dict)}
    cid = d.get("candidateId")
    if cf == "same_time_candidate":
        c = cands.get(cid)
        if not c or c.get("kind") in ("no_trade", "original"):
            raise ValueError("candidateId must name another candidate of this trade")
        if c.get("confirmedAt") != snap.get("entryAt"):
            raise ValueError(
                "the candidate was not confirmed at the same moment as the trade"
            )
    elif cid not in (None, ""):
        raise ValueError("candidateId only goes with same_time_candidate")
    if cf == "original_setup" and "original" not in cands:
        raise ValueError("there is no original Nexus setup for this trade")
    correction = d.get("correction", "")
    if not isinstance(correction, str) or len(correction) > 200:
        raise ValueError("correction must be a short text")
    won = (
        isinstance((snap.get("after") or {}).get("rMultiple"), (int, float))
        and snap["after"]["rMultiple"] > 0
    )
    if won != (d["lossType"] == "not_a_loss"):
        raise ValueError(
            "lossType not_a_loss goes with a winning trade, and only with one"
        )
    condition = d.get("condition", "") or ""
    if condition:
        m = re.fullmatch(r"(skip|only):([a-z0-9+\-&]+)", str(condition))
        tighten = bool(m) and m.group(2) in set(snap.get("allowedConditions") or [])
        loosen = condition in set(snap.get("allowedRelax") or []) | set(
            snap.get("allowedStyles") or []
        )
        if not (tighten or loosen):
            raise ValueError(
                "condition must name an allowed skip:/only: feature, a failed relax: check or a style:"
            )
    failed = {
        c.get("id")
        for c in (
            ((snap.get("entry") or {}).get("nexusChecks") or {}).get("checks") or []
        )
        if isinstance(c, dict) and not c.get("pass")
    }
    blocking = d.get("blockingCheck")
    if blocking not in (None, "") and blocking not in failed:
        raise ValueError("blockingCheck must be one of the failed Nexus checks")
    reason = d.get("reason")
    if not isinstance(reason, str) or not reason.strip() or len(reason) > 400:
        raise ValueError("reason must be a short text")
    source = snap.get("source")
    mc = d.get("manualCompliance")
    if source == "manual":
        if mc not in COMPLIANCE:
            raise ValueError("a manual trade needs manualCompliance")
        nexus_made = any(c.get("kind") in ("original", "setup") for c in cands.values())
        if d["lossType"] == "detector_false_positive" and not nexus_made:
            raise ValueError(
                "a manual trade without a Nexus setup cannot blame the detector"
            )
    elif mc not in (None, ""):
        raise ValueError("manualCompliance only goes with a manual trade")
    out = {
        "entryVerdict": d["entryVerdict"],
        "lossType": d["lossType"],
        "counterfactual": cf,
        "candidateId": cid if cf == "same_time_candidate" else None,
        "correction": correction.strip(),
        "condition": condition,
        "reason": reason.strip()[:300],
        "nexusEvidence": _texts(d, "nexusEvidence", 5, 100),
        "confidence": _confidence(d),
        "risks": _texts(d, "risks", 3, 120),
        "manualCompliance": mc if source == "manual" else None,
        "blockingCheck": blocking or None,
    }
    if cf == "same_time_candidate":
        c = cands[cid]
        out["shadow"] = {
            k: c.get(k)
            for k in (
                "id",
                "text",
                "dir",
                "tf",
                "time",
                "entryTime",
                "confirmedAt",
                "entry",
                "stop",
                "target",
                "result",
            )
        }
    return out


def entry_is_clean(snap):
    """The time separation, checked again: nothing in the entry evidence may come from after the entry."""
    t = snap.get("entryAt")
    if not isinstance(t, (int, float)):
        return False
    entry = snap.get("entry") or {}
    for key, ms in (("candles15m", 900_000), ("candles1h", 3_600_000)):
        if any(not isinstance(b, list) or b[0] + ms > t for b in entry.get(key) or []):
            return False
    return all(
        c.get("kind") == "no_trade" or c.get("confirmedAt") == t
        for c in snap.get("candidates") or []
    )


def _check_snapshot(s, now_ms):
    """A pre-entry snapshot the page or the watcher sent, or ValueError. Only fresh setups are reviewed."""
    if not isinstance(s, dict):
        raise ValueError("snapshot must be an object")
    sid = s.get("setupId")
    if not (isinstance(sid, str) and 0 < len(sid) <= 300):
        raise ValueError("setupId must be a text of 1 to 300 characters")
    for k in ("entry", "stop", "target", "confirmedAt"):
        if isinstance(s.get(k), bool) or not isinstance(s.get(k), (int, float)):
            raise ValueError(f"{k} must be a number")
    # "now" is the moment the page or the watcher built the snapshot (the page may replay a past day), never later than the
    # server's clock: a snapshot from the future counts at the server's time
    made = s.get("createdAt")
    ref = (
        made
        if isinstance(made, (int, float))
        and not isinstance(made, bool)
        and made <= now_ms + 60_000
        else now_ms
    )
    if not 0 <= ref - s["confirmedAt"] <= FRESH_MS:
        raise LookupError("only a setup confirmed within the last hour is reviewed")
    if len(json.dumps(s)) > 20000:
        raise ValueError("snapshot is too large")
    return s


def should_review(e):
    """A closed losing trade, or any closed trade the trader added by hand (a win teaches why Nexus did not show it)."""
    return (
        isinstance(e, dict)
        and e.get("status") == "closed"
        and (is_loss(e) or e.get("source") != "auto")
    )


def is_loss(e):
    return (
        isinstance(e, dict)
        and e.get("status") == "closed"
        and isinstance(e.get("rMultiple"), (int, float))
        and e["rMultiple"] < 0
    )


def correction_key(c):
    """Two corrections are the same when they name the same Nexus condition (or, without one, the same words)."""
    return (
        c.get("condition")
        or "text:" + re.sub(r"\W+", " ", (c.get("text") or "").lower()).strip()
    )


def snapshot_of(trade_id, server_url):
    """Nexus builds the snapshot of a closed trade: the entry evidence, the after evidence and the same-time candidates
    (tools/post-review-snapshot.js). Used by the post-trade review and by the What if panel (whatif.py)."""
    env = dict(os.environ, NEXUS_URL=server_url or "")
    r = subprocess.run(
        [
            os.environ.get("NODE") or "node",
            TOOL,
            "--id",
            trade_id,
            "--url",
            server_url,
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=max(30.0, _timeout()),
        env=env,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if r.returncode != 0:
        raise RuntimeError(
            ("not enough entry context: " + (r.stderr or "").strip())[:200]
        )
    snap = json.loads(r.stdout)
    if not entry_is_clean(snap):
        raise RuntimeError("the entry evidence contains data from after the entry")
    return snap


class Reviewer:
    """Every AI record, one section per kind, in <data>/ai-reviews.json; snapshots in <data>/ai-snapshots/, written once."""

    def __init__(self, data_dir):
        self.dir = data_dir
        self.file = os.path.join(data_dir, "ai-reviews.json")
        self.snap_dir = os.path.join(data_dir, "ai-snapshots")
        self.work_dir = os.path.join(
            data_dir, "ai-work"
        )  # empty: Claude runs here and sees nothing of the repository
        self.lock = threading.Lock()
        self.slots = threading.Semaphore(
            max(1, int(os.environ.get("NEXUS_AI_PARALLEL", "2") or 2))
        )
        self.data = self._load()
        self.on_post_done = None  # the server backtests the suggested change (server.py _test_ai_suggestion)

    @property
    def reviews(self):
        """The pre-entry reviews (the first section; the name the page and the watcher use)."""
        return self.data["preEntry"]

    def _load(self):
        try:
            with open(self.file, encoding="utf-8") as f:
                d = json.load(f)
        except (OSError, ValueError):
            d = {}
        if not isinstance(d, dict):
            d = {}
        if (
            d.get("version") != 2
        ):  # the first format was only the pre-entry reviews, keyed by setup id
            d = {
                "version": 2,
                "preEntry": {k: v for k, v in d.items() if isinstance(v, dict)},
            }
        for s in SECTIONS:
            if not isinstance(d.get(s), dict):
                d[s] = {}
        return d

    def _save(self):
        tmp = self.file + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(self.data, f, indent=1)
        os.replace(tmp, self.file)

    def _snapshot_path(self, sid, kind="pre"):
        name = hashlib.sha1(sid.encode("utf-8")).hexdigest() + ".json"
        return os.path.join(self.snap_dir, name if kind == "pre" else f"post-{name}")

    def _write_once(self, path, obj):
        os.makedirs(self.snap_dir, exist_ok=True)
        if not os.path.exists(
            path
        ):  # immutable: the first snapshot is the one reviewed
            with open(path, "w", encoding="utf-8") as f:
                json.dump(obj, f, indent=1)

    # ---- pre-entry

    def request(self, snapshot, now_ms=None):
        """Queue a pre-entry review of a fresh setup. A setup id is reviewed once, ever: a repeat returns the saved review."""
        now_ms = int(time.time() * 1000) if now_ms is None else now_ms
        s = _check_snapshot(snapshot, now_ms)
        sid = s["setupId"]
        with self.lock:
            if sid in self.reviews:
                return self.reviews[sid], False
            self._write_once(self._snapshot_path(sid), s)
            rec = {
                "kind": "preEntry",
                "setupId": sid,
                "status": "pending",
                "requestedAt": now_ms,
                "promptVersion": PROMPT_VERSION,
                "snapshotVersion": s.get("version"),
                "levels": {
                    "entry": s["entry"],
                    "stop": s["stop"],
                    "target": s["target"],
                },
            }
            self.reviews[sid] = rec
            self._save()
        threading.Thread(target=self._run, args=(sid, s), daemon=True).start()
        return rec, True

    def _finish(self, section, key, **fields):
        with self.lock:
            rec = dict(self.data[section].get(key) or {})
            rec.update(fields)
            rec["decidedAt"] = int(time.time() * 1000)
            self.data[section][key] = rec
            self._save()
        return rec

    def _run(self, sid, snapshot):
        with self.slots:
            try:
                result = self.ask(
                    PROMPT + json.dumps(snapshot, separators=(",", ":")), validate
                )
                self._finish("preEntry", sid, status="done", **result)
            except Exception as err:  # noqa: BLE001 - every failure means "no opinion", never an approval
                log.warning("AI review of %s unavailable: %s", sid, err)
                self._finish(
                    "preEntry", sid, status="unavailable", error=str(err)[:200]
                )

    def ask(self, prompt, check):
        """Run the local Claude Code executable once with the prompt. Returns check(answer) plus the model, or raises."""
        name = os.environ.get("CLAUDE_BIN") or (
            "claude.cmd" if os.name == "nt" else "claude"
        )
        exe = shutil.which(name)
        if not exe:
            raise RuntimeError("Claude Code was not found")
        os.makedirs(self.work_dir, exist_ok=True)
        # no tools at all, no questions: it can only read the prompt and answer
        args = [
            exe,
            "-p",
            "--tools",
            "",
            "--permission-mode",
            "dontAsk",
            "--output-format",
            "text",
        ]
        model = os.environ.get("NEXUS_AI_MODEL")
        if model:
            args += ["--model", model]
        proc = subprocess.Popen(
            args,
            cwd=self.work_dir,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        try:
            out, err = proc.communicate(prompt, timeout=_timeout())
        except subprocess.TimeoutExpired:
            _kill(proc)
            raise RuntimeError("Claude took longer than the time limit") from None
        if proc.returncode != 0:
            raise RuntimeError(
                f"Claude stopped with code {proc.returncode}: {(err or '').strip()[:120]}"
            )
        try:
            answer = check(out)
        except ValueError as e:
            raise RuntimeError(f"invalid answer: {e}") from None
        answer["model"] = model or "default"
        return answer

    # ---- post-trade

    def request_post(self, trade_id, server_url, now_ms=None, retry=False):
        """Queue the post-trade review of a closed trade, once per trade. The snapshot is built by Nexus
        (tools/post-review-snapshot.js) in the background; the review starts right after the exit, before the after-exit
        window ends, and enrich_post adds that verdict later. retry (the trader's Try again) runs it once more only when
        the last attempt is unavailable, or still pending after RETRY_PENDING_MS (the server stopped mid-review)."""
        now_ms = int(time.time() * 1000) if now_ms is None else now_ms
        if not (isinstance(trade_id, str) and 0 < len(trade_id) <= 300):
            raise ValueError("id must be a text of 1 to 300 characters")
        with self.lock:
            old = self.data["postTrade"].get(trade_id)
            stuck = (
                old is not None
                and old.get("status") == "pending"
                and now_ms - (old.get("requestedAt") or 0) > RETRY_PENDING_MS
            )
            if old is not None and not (
                retry and (old.get("status") == "unavailable" or stuck)
            ):
                return old, False
            rec = {
                "kind": "postTrade",
                "tradeId": trade_id,
                "status": "pending",
                "requestedAt": now_ms,
                "promptVersion": POST_PROMPT_VERSION,
            }
            self.data["postTrade"][trade_id] = rec
            self._save()
        threading.Thread(
            target=self._run_post, args=(trade_id, server_url), daemon=True
        ).start()
        return rec, True

    def snapshot_of(self, trade_id, server_url):
        return snapshot_of(trade_id, server_url)

    def _run_post(self, trade_id, server_url):
        with self.slots:
            try:
                snap = self.snapshot_of(trade_id, server_url)
                self._write_once(self._snapshot_path(trade_id, "post"), snap)
                result = self.ask(
                    POST_PROMPT + json.dumps(snap, separators=(",", ":")),
                    lambda t: validate_post(t, snap),
                )
                entry = snap.get("entry") or {}
                info = {
                    "source": snap.get("source"),
                    "entryAt": snap.get("entryAt"),
                    "snapshotVersion": snap.get("version"),
                    "candidates": len(snap.get("candidates") or []),
                    "won": isinstance(
                        (snap.get("after") or {}).get("rMultiple"), (int, float)
                    )
                    and snap["after"]["rMultiple"] > 0,
                    "nexusChecks": entry.get("nexusChecks"),
                    "matchedSetup": entry.get("matchedSetup"),
                }
                self._finish("postTrade", trade_id, status="done", **info, **result)
                if result.get("correction") or result.get("condition"):
                    self._add_correction(trade_id, snap.get("source"), result)
                if self.on_post_done:
                    self.on_post_done(result)
            except Exception as err:  # noqa: BLE001 - every failure means "no review", never a change
                log.warning("post-trade review of %s unavailable: %s", trade_id, err)
                self._finish(
                    "postTrade", trade_id, status="unavailable", error=str(err)[:200]
                )

    def _add_correction(self, trade_id, source, result):
        c = {
            "kind": "aiCorrection",
            "id": trade_id,
            "tradeId": trade_id,
            "source": source,
            "text": result.get("correction") or "",
            "condition": result.get("condition") or "",
            "lossType": result.get("lossType"),
            "createdAt": int(time.time() * 1000),
        }
        with self.lock:
            key = correction_key(c)
            rejected = [
                cid
                for cid, d in self.data["decisions"].items()
                if d.get("decision") == "reject"
                and correction_key(self.data["corrections"].get(cid) or {}) == key
            ]
            if rejected:  # the trader rejected the same correction before: remembered, not proposed again
                c["suppressed"] = "rejected before"
            self.data["corrections"][trade_id] = c
            self._save()

    def enrich_post(self, entry, server_url=None):
        """The after-exit analysis finished for a trade: add its verdict to the same post-trade review (no new review).
        A loss without a review yet gets one now."""
        tid = entry.get("id")
        ae = entry.get("afterExit") or {}
        with self.lock:
            rec = self.data["postTrade"].get(tid)
        if rec is None:
            return (
                self.request_post(tid, server_url)[0]
                if should_review(entry) and server_url
                else None
            )
        verdict = ae.get("verdict")
        post_exit = {
            "verdict": verdict,
            "text": ae.get("text"),
            "reachedOldTarget": verdict == "stop-too-tight",
            "stopTooTight": verdict == "stop-too-tight",
            "continuedAgainst": verdict == "stop-was-right",
            "exitContextSaved": bool(entry.get("exitContext")),
            "at": int(time.time() * 1000),
        }
        with self.lock:
            rec = dict(self.data["postTrade"][tid])
            rec["postExit"] = post_exit
            self.data["postTrade"][tid] = rec
            self._save()
        return rec

    # ---- the trader and the research

    def decide(self, correction_id, decision, note=""):
        """The trader's decision on a correction. keep queues it for the nightly test, it never makes a rule live."""
        if decision not in TRADER_DECISIONS:
            raise ValueError("decision must be keep, reject or later")
        with self.lock:
            c = self.data["corrections"].get(correction_id)
            if not c:
                raise LookupError("no such correction")
            d = {
                "kind": "traderDecision",
                "correctionId": correction_id,
                "decision": decision,
                "note": str(note or "")[:1000],
                "at": int(time.time() * 1000),
            }
            self.data["decisions"][correction_id] = d
            self._save()
        return d

    def save_research(self, items):
        """What the nightly correction test found, per correction key. Research only: nothing becomes live here."""
        if not isinstance(items, list):
            raise ValueError("items must be a list")
        with self.lock:
            for it in items:
                if (
                    isinstance(it, dict)
                    and isinstance(it.get("key"), str)
                    and it["key"]
                ):
                    rec = dict(
                        it,
                        kind="researchValidation",
                        live=False,
                        at=int(time.time() * 1000),
                    )
                    self.data["research"][it["key"]] = rec
            self._save()
        return len(items)

    def all(self, journal_entries=None):
        """The pre-entry reviews, with the eventual outcome of their trade once the journal closed it (saved when known)."""
        by_id = {e.get("id"): e for e in (journal_entries or []) if isinstance(e, dict)}
        changed = False
        with self.lock:
            for sid, rec in self.reviews.items():
                e = by_id.get(sid)
                if (
                    e
                    and e.get("status") == "closed"
                    and isinstance(e.get("rMultiple"), (int, float))
                    and "outcome" not in rec
                ):
                    rec["outcome"] = {
                        "exitKind": e.get("exitKind"),
                        "rMultiple": e.get("rMultiple"),
                        "resolvedTime": e.get("resolvedTime"),
                    }
                    changed = True
            if changed:
                self._save()
            return dict(self.reviews)

    def sections(self, journal_entries=None):
        """Every section, for the page and the nightly study."""
        pre = self.all(journal_entries)
        with self.lock:
            return {
                "reviews": pre,
                "postTrade": dict(self.data["postTrade"]),
                "corrections": dict(self.data["corrections"]),
                "decisions": dict(self.data["decisions"]),
                "research": dict(self.data["research"]),
            }


def _kill(proc):
    """Stop Claude and everything it started (on Windows the .cmd wrapper has a child)."""
    try:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/pid", str(proc.pid), "/T", "/F"],
                capture_output=True,
                check=False,
            )
        else:
            proc.kill()
        proc.communicate(timeout=5)
    except (OSError, subprocess.TimeoutExpired):
        pass


if (
    __name__ == "__main__"
):  # pragma: no cover - a quick manual check of an answer: python ai_review.py < answer.txt
    print(validate(sys.stdin.read()))
