"""Where this Cockpit keeps what it builds, outside OneDrive and outside git.

One home for every derived or research output: %LOCALAPPDATA%/nexus-trading-indicator/ (the home folder when LOCALAPPDATA is not
set). The market map, the detector's zone cache, the refresh records and every research table go under it.

The one thing shared with the trader's first Cockpit is the raw Kraken 1m history: %LOCALAPPDATA%/nexus-cockpit/
kraken-history.sqlite (NEXUS_KRAKEN_DB moves it). It is read there, and only the history keeper writes it (its lock stops two
servers from keeping it at once). tools/data-home.js says the same for the scripts, tests/test_data_home.py holds both to it.
"""

import os

HOME_NAME = "nexus-trading-indicator"  # the Cockpit platform's own outputs, the raw history stays in nexus-cockpit
HISTORY_HOME_NAME = "nexus-cockpit"  # the raw candles only, shared, never written here except by the history keeper


def _base():
    return os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")


def data_home(*parts):
    """%LOCALAPPDATA%/nexus-trading-indicator, or a path under it. With NEXUS_BUILD set, a research output (a path that starts with
    "research") goes to builds/<version>/research/..., so a rebuild never overwrites one (FULL_RUN_PROMPT.md section 10)."""
    build = os.environ.get("NEXUS_BUILD")
    if build and parts and parts[0] == "research":
        parts = ("builds", build) + parts
    return os.path.join(_base(), HOME_NAME, *parts)


def history_db():
    """The raw Kraken 1m history, shared with the first Cockpit (NEXUS_KRAKEN_DB moves it)."""
    if os.environ.get("NEXUS_KRAKEN_DB"):
        return os.environ["NEXUS_KRAKEN_DB"]
    base = os.environ.get("LOCALAPPDATA") or os.path.join(
        os.path.expanduser("~"), ".nexus-cockpit"
    )
    return os.path.join(base, HISTORY_HOME_NAME, "kraken-history.sqlite")
