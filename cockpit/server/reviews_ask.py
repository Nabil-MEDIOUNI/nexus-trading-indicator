"""The trader's questions to Claude about a trade: a phrase, a suggestion, the talk, a flag checked, the story,
the review done again, the verdict and the script."""

import json
import logging
import re
import time

import reviews_claude
import reviews_replies
import reviews_eyes
import reviews_moments
import reviews_store
import reviews_flags
import shared
import claude_runner
import trade_picture
import reviews_api
from http_utils import HttpError

log = logging.getLogger("nexus")


def phrase(body):
    """Any text the trader writes about a trade (the first message, a reply), phrased clearly by Claude for the trader to use or
    not. Nothing is saved."""
    text = body.get("text") if isinstance(body, dict) else None
    if not isinstance(text, str) or not text.strip() or len(text) > 4000:
        raise HttpError(
            400, "bad_request", "Write a few words first (at most 4000 characters)."
        )
    trade = reviews_api.reviews_call(reviews_store.get, body.get("id"))
    prompt = reviews_claude.phrase_prompt(
        trade,
        text,
        story_=trade_picture.trade_story(trade),
        **trade_picture.claude_picture(trade),
    )
    return {"text": claude_runner.ask_claude(prompt)}


def suggest(body, what):
    """Claude suggests three names for a trade's setup, or three lines of why for its grade, from the trade, the
    entry read, what the price did before the entry, the conversation and the names in use."""
    trade = reviews_api.reviews_call(reviews_store.get, (body or {}).get("id"))
    if what == "why" and not trade.get("grade"):
        raise HttpError(
            400,
            "bad_request",
            "Grade the trade first: the why is the why of its grade.",
        )
    names = sorted(
        {
            t.get("name")
            for t in reviews_store.load(shared.REVIEWS_DIR)
            if t.get("name") and not t.get("deletedAt")
        }
    )
    text = reviews_claude.suggest_prompt(
        trade,
        what,
        trade_picture.trade_story(trade),
        names,
        **trade_picture.claude_picture(trade),
    )
    # a list marker at the start goes ("1. ", "2) ", "- "), a line's own digits stay ("1H FVG reclaim", "121.27 swept")
    lines = [
        re.sub(r"^\s*(?:[-*]|\d+[.)])\s+", "", x).strip().strip("*").strip()
        for x in claude_runner.ask_claude(text).splitlines()
    ]
    return {"names" if what == "names" else "whys": [x for x in lines if x][:3]}


def ask_about_trade(body):
    """The trader's message (if any) goes into the trade's conversation, then Claude answers from the trade, the entry read, the
    chart at the entry, the chart now and the conversation as it stands (edited and deleted messages as the trader left them)."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "Send the trade's id.")
    message = body.get("message")
    chart = body.get("chart")
    picture = body.get("picture")
    if message is not None and (not isinstance(message, str) or len(message) > 8000):
        raise HttpError(
            400, "bad_request", "The message is longer than 8000 characters."
        )
    if chart is not None and (
        not isinstance(chart, dict) or len(json.dumps(chart)) > 60000
    ):
        raise HttpError(400, "bad_request", "chart must be the chart's snapshot.")
    trade = reviews_api.reviews_call(reviews_store.get, body.get("id"))
    dialog = list(trade.get("dialog") or [])
    now = int(time.time() * 1000)
    if message and message.strip():
        dialog.append(
            {"id": f"t{now}", "from": "trader", "text": message.strip(), "at": now}
        )
        trade = reviews_api.reviews_call(
            reviews_store.update, trade["id"], {"dialog": dialog}
        )
    if not any(m["from"] == "trader" for m in dialog):
        raise HttpError(400, "bad_request", "Write what you see first.")
    first = not any(m["from"] == "claude" for m in dialog)
    name = (
        trade_picture.save_picture(trade["id"], picture)
        if picture
        else trade_picture.picture_of(trade["id"])
    )
    reply = claude_runner.ask_claude(
        reviews_claude.prompt(
            trade,
            chart,
            first,
            trade_picture.trade_story(trade),
            picture=name,
            candles=trade_picture.trade_surroundings(trade, reviews_eyes.candles_text)
            or "(no candles)",
            notes=reviews_flags.system_notes(shared.REVIEWS_DIR),
            **trade_picture.claude_picture(trade),
        ),
        look_in=shared.EYES_DIR if name else None,
    )
    got = reviews_replies.parse_reply(reply, int(trade["entryTime"]))
    # the trader's Finish finishes the talk even when Claude forgets its DONE line
    finish = bool(body.get("finish")) or (message or "").strip().lower().startswith(
        "finish the talk now"
    )
    if finish and not got["done"]:
        got["done"] = "Finished at the trader's word."
    answer = {
        "id": f"c{int(time.time() * 1000)}",
        "from": "claude",
        "text": got["text"] or reply,
        "at": int(time.time() * 1000),
    }
    for k in (
        "quick",
        "replies",
        "actions",
        "checks",
        "settled",
        "open",
        "done",
        "system",
    ):
        if got[k]:
            answer[k] = got[k]
    if finish:  # the trader finished it, so the talk is wrapped up (Claude's DONE alone only proposes it)
        answer["wrapped"] = True
    if got["system"]:
        reviews_api.reviews_call(
            reviews_flags.add_system_notes, trade["id"], got["system"], answer["id"]
        )
    return reviews_api.reviews_call(
        reviews_store.update, trade["id"], {"dialog": dialog + [answer]}
    )


def check_flag(body):
    """Check a flag again: the trade read with the code of now, and Claude says whether the flag still holds."""
    fid = (body or {}).get("id") if isinstance(body, dict) else None
    flag = next(
        (x for x in reviews_flags.flags(shared.REVIEWS_DIR) if x["id"] == fid), None
    )
    if not flag:
        raise HttpError(404, "not_found", "No such flag.")
    trade = reviews_api.reviews_call(reviews_store.get, flag["trade"])
    line = trade_picture.trade_surroundings(trade, reviews_moments.moments)
    got = reviews_replies.parse_flag_check(
        claude_runner.ask_claude(
            reviews_claude.flag_check_prompt(
                flag, trade, reviews_claude.moments_text(line)
            )
        )
    )
    if not got:
        raise HttpError(
            502,
            "claude_unavailable",
            "Claude did not say whether the flag holds. Nothing was changed.",
        )
    status, why = got
    return {
        "flags": reviews_api.reviews_call(
            lambda d: reviews_flags.set_flags(d, [fid], status, checked=why)
        )
    }


def tell_story(body):
    """What happened on a trade, told by Claude from the system's observations and the candles. Kept with the trade."""
    trade = reviews_api.reviews_call(reviews_store.get, (body or {}).get("id"))
    candles_ = (
        trade_picture.trade_surroundings(trade, reviews_eyes.candles_text)
        or "(no candles)"
    )
    picture = trade_picture.claude_picture(trade)
    pic = trade_picture.picture_of(trade["id"])
    text = reviews_claude.story_prompt(
        trade, candles_, story_=trade_picture.trade_story(trade), picture=pic, **picture
    )
    at = int(trade["entryTime"])
    look = shared.EYES_DIR if pic else None
    story = reviews_replies.parse_story(
        claude_runner.ask_claude(text, look_in=look), at
    )
    # a line that contradicts the outcome goes back to Claude once, with why; what is still wrong is dropped
    wrong = reviews_replies.check_story(story, trade, picture["line"])
    if wrong:
        log.warning(
            "story of %s: %d wrong lines, asking again", trade["id"], len(wrong)
        )
        story = reviews_replies.parse_story(
            claude_runner.ask_claude(
                text + "\n\n" + reviews_claude.wrong_text(wrong), look_in=look
            ),
            at,
        )
        bad = [x for x, _ in reviews_replies.check_story(story, trade, picture["line"])]
        story = [x for x in story if x not in bad]
    return {
        "trade": reviews_api.reviews_call(reviews_store.set_story, trade["id"], story)
    }


def redo_review(body, setup=None):
    """Claude's whole new review of a trade, from everything there is about it; kept as a proposal beside the trader's.
    What happened is checked against the outcome; what the system missed goes to the list the detection fixes are
    worked from. setup: {name, brief}, the trade's setup in the trader's words, when a whole setup is redone."""
    trade = reviews_api.reviews_call(reviews_store.get, (body or {}).get("id"))
    candles_ = (
        trade_picture.trade_surroundings(trade, reviews_eyes.candles_text)
        or "(no candles)"
    )
    picture = trade_picture.claude_picture(trade)
    pic = trade_picture.picture_of(trade["id"])
    text = reviews_claude.redo_prompt(
        trade,
        candles_,
        story_=trade_picture.trade_story(trade),
        picture=pic,
        setup=setup,
        **picture,
    )
    at = int(trade["entryTime"])
    look = shared.EYES_DIR if pic else None
    redo = reviews_replies.parse_redo(claude_runner.ask_claude(text, look_in=look), at)
    wrong = reviews_replies.check_story(redo["story"], trade, picture["line"])
    if wrong:
        log.warning(
            "redo of %s: %d wrong story lines, asking again", trade["id"], len(wrong)
        )
        redo = reviews_replies.parse_redo(
            claude_runner.ask_claude(
                text + "\n\n" + reviews_claude.wrong_text(wrong), look_in=look
            ),
            at,
        )
        bad = [
            x
            for x, _ in reviews_replies.check_story(
                redo["story"], trade, picture["line"]
            )
        ]
        redo["story"] = [x for x in redo["story"] if x not in bad]
    got = reviews_api.reviews_call(reviews_store.set_redo, trade["id"], redo)
    reviews_api.reviews_call(
        reviews_flags.add_system_notes, trade["id"], got["redo"]["system"]
    )
    return {"trade": got}


def propose_verdict(body):
    """Claude's proposal for a trade's verdict: short answers to pick from and the grade it would give, from the whole
    review and the trader's other trades. Kept with the trade; the trader's own answers are not touched."""
    trade = reviews_api.reviews_call(reviews_store.get, (body or {}).get("id"))
    labels = sorted(
        {
            q
            for t in reviews_store.load(shared.REVIEWS_DIR)
            if not t.get("deletedAt")
            for q in t.get("tags") or []
        }
    )
    pic = trade_picture.picture_of(trade["id"])
    f = reviews_api.backtest_trade_of_review(trade["id"])
    system = None
    if f:  # a system trade's verdict asks its cause and its lesson
        r = (f.get("result") or {}).get("R")
        system = {
            "setup": f.get("setup"),
            "result": f"{'won' if r > 0 else 'lost'} {r:+.2f}R"
            if isinstance(r, (int, float))
            else None,
        }
    text = reviews_claude.verdict_prompt(
        trade,
        labels,
        story_=trade_picture.trade_story(trade),
        picture=pic,
        system=system,
        **trade_picture.claude_picture(trade),
    )
    got = reviews_api.reviews_call(
        reviews_store.set_proposal,
        trade["id"],
        reviews_replies.parse_verdict(
            claude_runner.ask_claude(text, look_in=shared.EYES_DIR if pic else None)
        ),
    )
    lesson = (got.get("proposal") or {}).get("lesson")
    if f and lesson:
        got = reviews_api.check_trade_lesson(got, f) or got
    return {"trade": got}


def draft_script(body):
    """Claude's draft of the script of a trade's setup, from the review of this trade. Nothing is saved: the trader takes
    the lines they agree with."""
    trade = reviews_api.reviews_call(reviews_store.get, (body or {}).get("id"))
    if not (trade.get("name") or "").strip():
        raise HttpError(
            400,
            "bad_request",
            "Name the setup first: a script belongs to a setup's name.",
        )
    text = reviews_claude.script_prompt(
        trade,
        story_=trade_picture.trade_story(trade),
        **trade_picture.claude_picture(trade),
    )
    return {
        "draft": reviews_replies.parse_script(
            claude_runner.ask_claude(text), int(trade["entryTime"])
        )
    }
