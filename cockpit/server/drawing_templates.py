"""The trader's own drawing templates: a look he saved from one of his drawings, kept by tool, listed on every chart beside
the ones the platform comes with (web/draw-tools.js TEMPLATES). One file in his data folder, chart-templates.json:
{"own": {tool: [{"name", "style"}]}, "hidden": {tool: [name]}}. hidden: the built in ones he took off the list. The names of
the built in ones are the page's, so the page says which name to hide."""

import json
import os
import threading

import chart_drawings
import reviews_files
import reviews_replies
import shared
from http_utils import HttpError


FILE = os.path.join(shared.JOURNAL_DIR, "chart-templates.json")
NAME_MOST = 40  # the page's name field holds as many (draw-tools.js)
STYLE_MOST = 10_000  # characters of one style
MOST = 100  # of his own, for one tool
RESERVED = {"default", "reset default", "template"}  # the list's own entries
_lock = threading.Lock()


def _bad(why):
    return HttpError(400, "bad_request", why)


def _shape(data):
    """What the file holds, less anything that is no template."""
    data = data if isinstance(data, dict) else {}
    own, hidden = data.get("own"), data.get("hidden")
    own = own if isinstance(own, dict) else {}
    hidden = hidden if isinstance(hidden, dict) else {}
    out = {"own": {}, "hidden": {}}
    for tool in chart_drawings.DRAWING_TOOLS:
        mine = own.get(tool) if isinstance(own.get(tool), list) else []
        gone = hidden.get(tool) if isinstance(hidden.get(tool), list) else []
        mine = [
            t
            for t in mine
            if isinstance(t, dict)
            and isinstance(t.get("name"), str)
            and isinstance(t.get("style"), dict)
        ]
        gone = [n for n in gone if isinstance(n, str)]
        if mine:
            out["own"][tool] = mine
        if gone:
            out["hidden"][tool] = gone
    return out


def load():
    return _shape(shared.read_json_file(FILE, {}))


def _write(data):
    os.makedirs(os.path.dirname(FILE), exist_ok=True)
    tmp = FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f)
    reviews_files.replace_file(tmp, FILE)


def _tool(body):
    if not isinstance(body, dict):
        raise _bad("A template is an object.")
    tool = body.get("tool")
    if not isinstance(tool, str) or tool not in chart_drawings.DRAWING_TOOLS:
        raise _bad("A template needs a known tool.")
    return tool


def _name(body):
    name = body.get("name")
    name = (
        " ".join(reviews_replies.plain_text(name).split())
        if isinstance(name, str)
        else ""
    )
    if not name:
        raise _bad("A template needs a name.")
    if len(name) > NAME_MOST:
        raise _bad(f"A template's name has {NAME_MOST} characters at most.")
    if name.casefold() in RESERVED or name.startswith("__"):
        raise _bad("That name is taken by the list itself. Pick another one.")
    return name


def _same(a, b):
    return a.casefold() == b.casefold()


def save(body):
    """A drawing's style kept under a name. A name he used before is refused (409, "taken") unless the page says replace."""
    tool, name, style = _tool(body), _name(body), body.get("style")
    if not isinstance(style, dict) or not style:
        raise _bad("A template needs the drawing's style.")
    if len(json.dumps(style)) > STYLE_MOST:
        raise _bad("The style is too large.")
    with _lock:
        data = _shape(reviews_files.read_strict(FILE, {}))
        mine = data["own"].setdefault(tool, [])
        at = next((i for i, t in enumerate(mine) if _same(t["name"], name)), None)
        if at is not None and body.get("replace") is not True:
            raise HttpError(409, "taken", f"A template named {name} is there already.")
        if at is None and len(mine) >= MOST:
            raise _bad(f"At most {MOST} templates for one tool.")
        if at is None:
            mine.append({"name": name, "style": style})
        else:
            mine[at] = {"name": name, "style": style}
        _write(data)
    return {"name": name, **data}


def delete(body):
    """One template off the list: his own is gone, and with hide the built in one of that name is hidden. No drawing is
    touched: each wears its own style."""
    tool, name = _tool(body), body.get("name")
    if not isinstance(name, str) or not name.strip():
        raise _bad("A template needs a name.")
    with _lock:
        data = _shape(reviews_files.read_strict(FILE, {}))
        mine = data["own"].get(tool, [])
        left = [t for t in mine if not _same(t["name"], name)]
        hide = body.get("hide") is True
        if len(left) == len(mine) and not hide:
            raise HttpError(404, "not_found", "That template is gone already.")
        data["own"][tool] = left
        hidden = data["hidden"].setdefault(tool, [])
        if (
            hide
            and len(name) <= NAME_MOST
            and name not in hidden
            and len(hidden) < MOST
        ):
            hidden.append(name)
        _write(data)
    return _shape(data)


def restore(body):
    """The built in templates of one tool he took off the list, back on it."""
    tool = _tool(body)
    with _lock:
        data = _shape(reviews_files.read_strict(FILE, {}))
        data["hidden"].pop(tool, None)
        _write(data)
    return _shape(data)
