"""The trading styles of the Cockpit (docs/styles/design.md): Quick, Intraday and Multi-day (keys scalp, day, position), one profile each in
cockpit/styles/styles.json. The server, the page, the detector and the research read a style's numbers from that one file,
through this reader or engine/styles.js. A record without a style is a Day one (everything before the styles)."""

import json
import os

FILE = os.path.normpath(
    os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "styles", "styles.json"
    )
)


def load(path=FILE):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def keys(data=None):
    return list((data or load())["styles"])


def style_of(record, data=None):
    """The style of a setup, a finding or a trade: its own "style" when it names a known one, else the default."""
    data = data or load()
    s = (record or {}).get("style")
    return s if s in data["styles"] else data["default"]


def profile(key, data=None):
    data = data or load()
    return data["styles"][key if key in data["styles"] else data["default"]]
