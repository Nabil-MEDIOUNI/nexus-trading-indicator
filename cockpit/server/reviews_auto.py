"""Claude's own reviews of the forward losses: which trades wait, the talk, the fill and the review of one trade
(reviews_reviewer.py is the thread that runs them)."""

import logging
import time

import reviews_claude
import reviews_replies
import reviews_moments
import reviews_store
import backtest_store
import reviews_ground
import shared
import claude_runner
import trade_picture
import reviews_api
import reviews_ask
import setup_trades
from http_utils import HttpError

log = logging.getLogger("nexus")


def pending_reviews():
    """The forward losses in review Claude has not reviewed yet, the oldest first: not submitted, not deleted."""
    trades = {
        t["id"]: t
        for t in reviews_store.load(shared.REVIEWS_DIR)
        if not t.get("deletedAt")
    }
    out, seen = [], set()
    for f in sorted(
        backtest_store.backtest_trades(shared.REVIEWS_DIR),
        key=lambda x: x.get("orderAt") or 0,
    ):
        t = trades.get(f.get("tradeId"))
        r = (f.get("result") or {}).get("R")
        if (
            f.get("source") != "live"
            or not t
            or not isinstance(r, (int, float))
            or r >= 0
        ):
            continue
        if t.get("submitted") or t.get("reviewedBy"):
            continue
        if setup_trades.archived(
            f
        ):  # a setup that left the detector gets no new reviews
            continue
        # the second reader: variants of one family raise the same position (one coin, order, entry and stop); it is
        # one trade and gets one review, copied to its twins (two reviews of it had said two causes)
        k = position_key(f)
        if k in seen:
            continue
        seen.add(k)
        out.append((f.get("orderAt") or 0, t["id"]))
    return [tid for _, tid in sorted(out)]


def position_key(f):
    return (
        f.get("coin"),
        f.get("orderAt"),
        round(float(f.get("entry") or 0), 10),
        round(float(f.get("stop") or 0), 10),
    )


TALK_TURNS = 5  # the trader's messages at most; the last is the page's Finish line
FINISH_LINE = "Finish the talk now. No more questions: for anything still open, take your best assumption, list everything settled, and say you are done."


def claude_talk(trade_id, backtest_trade):
    """The talk as the trader has it, both sides by Claude: the trader's side from the facts (reviews_claude.trader_turn_prompt),
    the app's Claude through ask_about_trade, until the app's Claude says it is done, then wrapped up like the page's Finish."""
    line = (
        trade_picture.trade_surroundings(
            reviews_api.reviews_call(reviews_store.get, trade_id),
            reviews_moments.moments,
        )
        or []
    )
    for turn in range(TALK_TURNS):
        trade = reviews_api.reviews_call(reviews_store.get, trade_id)
        dialog = trade.get("dialog") or []
        last = next((m for m in reversed(dialog) if m.get("from") == "claude"), None)
        if last and last.get("done"):
            break
        said = claude_runner.ask_claude(
            reviews_claude.trader_turn_prompt(trade, backtest_trade, dialog, line),
            effort="low",
        ).strip()
        words = reviews_replies.plain_text(said.strip().strip('"').strip())
        finish = (
            turn == TALK_TURNS - 1 or words.upper().startswith("FINISH") or not words
        )
        msg = FINISH_LINE if finish else words[:2000]
        trade = reviews_ask.ask_about_trade(
            {"id": trade_id, "message": msg, "finish": finish}
        )
        if finish:
            break
    # wrapped up (the page's Wrap up: the fill starts from a wrapped talk)
    trade = reviews_api.reviews_call(reviews_store.get, trade_id)
    dialog = list(trade.get("dialog") or [])
    for i in range(len(dialog) - 1, -1, -1):
        if dialog[i].get("from") == "claude":
            if not dialog[i].get("wrapped"):
                dialog[i] = dict(
                    dialog[i],
                    wrapped=True,
                    done=dialog[i].get("done") or "Finished by the reviewer.",
                )
                trade = reviews_api.reviews_call(
                    reviews_store.update, trade_id, {"dialog": dialog}
                )
            break
    return trade


def claude_fill(trade_id):
    """The fill as the page fills after the talk (reviews-view.js afterTalk): the story, the verdict with the lesson, the grade,
    its why and the quick answers where none stand, the settled lines and the drafted script into the family's script, filledAt."""
    reviews_ask.tell_story({"id": trade_id})
    got = reviews_ask.propose_verdict({"id": trade_id})["trade"]
    pr = got.get("proposal") or {}
    if not pr.get("grade"):
        raise HttpError(502, "no_verdict", "Claude gave no grade.")
    ch = {}
    if not got.get("grade"):
        ch["grade"] = pr["grade"]
    if not (got.get("gradeWhy") or "").strip() and pr.get("why"):
        ch["gradeWhy"] = pr["why"]
    if not got.get("tags"):
        tags = []
        for q in (pr.get("better") or []) + (pr.get("right") or []):
            if q not in tags:
                tags.append(q)
        ch["tags"] = tags[:8]
    if ch:
        got = reviews_api.reviews_call(reviews_store.update, trade_id, ch)
    name = (got.get("name") or "").strip()
    if name:
        ground = reviews_ground.ground(shared.REVIEWS_DIR)
        same = lambda a, b: (a or "").strip().lower() == (b or "").strip().lower()  # noqa: E731
        have = {
            g.get("text", "").strip().lower()
            for g in ground
            if same(g.get("setup"), name)
        }
        had_script = bool(have)  # the family had a script before this review
        settled = (
            next(
                (
                    m.get("settled")
                    for m in reversed(got.get("dialog") or [])
                    if m.get("from") == "claude" and m.get("settled")
                ),
                None,
            )
            or []
        )

        def add_line(text, kind, must, on):
            try:  # a full script never fails the review (the store's cap)
                reviews_api.reviews_call(
                    reviews_ground.ground_add, text, name, trade_id, kind, must, on
                )
            except HttpError as e:
                log.warning("a script line of %s was not kept: %s", name, e)

        for x in settled:
            text = (x.get("text") or "").strip()
            if text and text.lower() not in have:
                kind = (
                    x.get("kind") if x.get("kind") in ("valid", "invalid") else "step"
                )
                add_line(
                    text,
                    kind,
                    x.get("kind") != "nice",
                    "",
                )
                have.add(text.lower())
        # the drafted script only when the family has none yet (every review drafted its own wording and the family's
        # script grew by a dozen lines a review); the talk's settled lines above join it whenever they are new
        draft = None
        if not had_script:
            try:
                draft = reviews_ask.draft_script({"id": trade_id})["draft"]
            except HttpError:
                draft = None
        for x in (draft or {}).get("steps") or []:
            if x["text"].strip().lower() not in have:
                add_line(
                    x["text"],
                    "step",
                    bool(x.get("must")),
                    x.get("on") or "",
                )
                have.add(x["text"].strip().lower())
        for kind in ("valid", "invalid"):
            for text in (draft or {}).get(kind) or []:
                if text.strip().lower() not in have:
                    add_line(text, kind, True, "")
                    have.add(text.strip().lower())
    return reviews_api.reviews_call(
        reviews_store.update, trade_id, {"filledAt": int(time.time() * 1000)}
    )


def claude_review(trade_id):
    """One forward loss reviewed by Claude as the trader reviews: Go (ready, locked), the talk, the fill, the lesson checked
    on the minutes, submitted and marked as Claude's; the same review copied to the variants that raised the same position."""
    trade = reviews_api.reviews_call(reviews_store.get, trade_id)
    f = reviews_api.backtest_trade_of_review(trade_id)
    if trade.get("ready") is False:
        trade = reviews_api.reviews_call(
            reviews_store.update, trade_id, {"ready": True}
        )
    if not trade.get("locked"):
        reviews_api.lock_trade({"id": trade_id, "locked": True})
    if not any(m.get("from") == "trader" for m in trade.get("dialog") or []) or not any(
        m.get("done") for m in trade.get("dialog") or [] if m.get("from") == "claude"
    ):
        claude_talk(trade_id, f)
    got = claude_fill(trade_id)
    pr = got.get("proposal") or {}
    if f and pr.get("lesson"):
        got = reviews_api.check_trade_lesson(got, f) or got
    out = reviews_api.reviews_call(
        reviews_store.update, trade_id, {"reviewedBy": "claude", "submitted": True}
    )
    # the same position raised by the family's other variants: the same review, said as such
    if f:
        k = position_key(f)
        for g in backtest_store.backtest_trades(shared.REVIEWS_DIR):
            tid = g.get("tradeId")
            if (
                not tid
                or tid == trade_id
                or g.get("source") != "live"
                or position_key(g) != k
            ):
                continue
            twin = next(
                (t for t in reviews_store.load(shared.REVIEWS_DIR) if t["id"] == tid),
                None,
            )
            if not twin or twin.get("deletedAt") or twin.get("submitted"):
                continue
            if twin.get("ready") is False:
                reviews_api.reviews_call(reviews_store.update, tid, {"ready": True})
            if not twin.get("locked"):
                reviews_api.lock_trade({"id": tid, "locked": True})
            reviews_api.reviews_call(
                reviews_store.set_story, tid, out.get("story") or []
            )
            reviews_api.reviews_call(
                reviews_store.set_proposal, tid, dict(pr, samePositionAs=trade_id)
            )
            reviews_api.reviews_call(
                reviews_store.update,
                tid,
                {
                    "dialog": out.get("dialog") or [],
                    "grade": out.get("grade"),
                    "gradeWhy": out.get("gradeWhy") or "",
                    "tags": out.get("tags") or [],
                    "filledAt": int(time.time() * 1000),
                    "reviewedBy": "claude",
                    "submitted": True,
                },
            )
    return out


def reset_claude_reviews():
    """The trader: "manually delete all the review trades and review again": every review copy Claude made or that went
    to Reviews by itself is purged, its backtest trade is new again (not kept out), so the next detector run takes the losses back to
    Reviews and the reviewer reviews them the page's way. The trader's own reviews are not touched."""
    trades = {t["id"]: t for t in reviews_store.load(shared.REVIEWS_DIR)}
    gone, reset = 0, 0
    for f in backtest_store.backtest_trades(shared.REVIEWS_DIR):
        tid = f.get("tradeId")
        t = trades.get(tid) if tid else None
        if not t or not (t.get("reviewedBy") == "claude" or f.get("autoTaken")):
            continue
        if (
            t.get("reviewedBy") != "claude"
            and (t.get("dialog") or t.get("grade"))
            and not f.get("autoTaken")
        ):
            continue  # the trader worked on it
        if not t.get("deletedAt"):
            reviews_api.reviews_call(reviews_store.delete, tid)
        reviews_api.reviews_call(reviews_store.purge, tid)
        gone += 1
        backtest_store._set_backtest_trade(  # noqa: SLF001 - the store's own setter
            shared.REVIEWS_DIR,
            f["id"],
            lambda x: dict(
                {
                    k: v
                    for k, v in x.items()
                    if k not in ("tradeId", "takenAt", "autoTaken", "keptOut")
                },
                status="new",
            ),
        )
        reset += 1
    if shared.REVIEWER is not None:
        shared.REVIEWER.failed.clear()
    return {"purged": gone, "reset": reset}


def reviewer_status():
    """What Claude's reviewer is doing: the trades waiting, the ones it reviews now, the ones that failed."""
    waiting = pending_reviews()
    if shared.REVIEWER is None:
        return {"on": False, "waiting": len(waiting)}
    return dict(shared.REVIEWER.status(), on=True, waiting=len(waiting))
