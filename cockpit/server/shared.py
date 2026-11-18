"""What every part of the server shares: where the files are, the journal's lock, and the few things one running
server holds (the detector, the reviewer, the notifier, the market map, its port). The areas import this module and read
its names at the moment they need them, so a test that points a name somewhere else reaches all of them. It imports no
area."""

import json
import math
import os
import threading
import time

import market_map


STARTED = time.time()  # when this server's code was read
SERVER_DIR = os.path.dirname(os.path.abspath(__file__))
COCKPIT_DIR = os.path.dirname(SERVER_DIR)
WEB_DIR = os.path.join(COCKPIT_DIR, "web")
ENGINE_DIR = os.path.join(COCKPIT_DIR, "engine")
DIST_DIR = os.path.join(COCKPIT_DIR, "dist")


# The setups the detector runs and the files beside them (their trades, their records, the scripts that change a
# setup). The clean start holds {"setups": []} only: every page and API says so in a sentence, never an error.
SETUPS_DIR = os.path.join(COCKPIT_DIR, "setups")
SETUPS_FILE = (
    os.environ.get("NEXUS_SETUPS_FILE") or os.path.join(SETUPS_DIR, "setups.json")
)  # the detector reads the same (tools/detect-live.js); the tests point it at an empty place
JOURNAL_DIR = os.path.abspath(
    os.environ.get("NEXUS_JOURNAL_DIR") or os.path.join(COCKPIT_DIR, "data")
)
SCREENSHOT_DIR = os.path.join(JOURNAL_DIR, "screenshots")
JOURNAL_FILE = os.path.join(JOURNAL_DIR, "journal.json")
REVIEWS_DIR = os.path.join(JOURNAL_DIR, "reviews")
EYES_DIR = os.path.join(REVIEWS_DIR, "eyes")
JOURNAL_LOCK = threading.RLock()  # one journal write at a time
MAP = market_map.MarketMap()  # read only; tools/build-map.js writes it
DETECTOR = None  # the live detector of the server that keeps the data (None in the tests and on a second server)
REVIEWER = (
    None  # Claude's reviews of the forward losses, on the server that keeps the data
)
NOTIFIER = None  # set where the detector starts (notify.Notifier on REVIEWS_DIR)
PORT = 1111  # this server's port (main sets it): the refresh posts its list here


def prod_enabled():
    return os.environ.get("NEXUS_PROD") == "1"


def read_json_file(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
