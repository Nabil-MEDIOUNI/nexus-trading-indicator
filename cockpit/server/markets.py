"""The markets of the Cockpit, read from the one list the page and the engine use (cockpit/engine/markets.js).

MARKETS  every market: {coin, kraken, kind, since, leverage}
COINS    the coin names, in the list's order
PAIRS    coin -> Kraken's name (a spot pair, or a futures contract PF_...)
FUTURES  the coins that are Kraken futures contracts
"""

import json
import os

SOURCE = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "engine", "markets.js"
)


def _read(path=SOURCE):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    a = text.index("/* MARKETS */") + len("/* MARKETS */")
    b = text.index("/* END MARKETS */")
    return json.loads(text[a:b])


MARKETS = _read()
COINS = tuple(m["coin"] for m in MARKETS)
PAIRS = {m["coin"]: m["kraken"] for m in MARKETS}
FUTURES = frozenset(m["coin"] for m in MARKETS if m["kind"] == "futures")


def is_futures_pair(pair):
    """Kraken's futures contracts are named PF_<base>USD; spot pairs never start so."""
    return str(pair).startswith("PF_")
