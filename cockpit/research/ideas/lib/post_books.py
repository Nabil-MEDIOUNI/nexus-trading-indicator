"""Every idea's current book to the Cockpit's Backtest page, in one import of the source "autopsy". The page shows that source
only and an import replaces it whole, so the books are always posted together: each idea keeps `idea-<nn>/book_post.py` with
a `findings()` that gives its book's trades (ids starting with its own `idea-<nn>|`), and this script gathers them all. Run it
at the end of every research round (docs/ideas/IDEA_TEMPLATE.md, step 7).

    python cockpit/research/ideas/lib/post_books.py           counts only
    python cockpit/research/ideas/lib/post_books.py --post    one write to the server on 1111
"""

import argparse
import glob
import importlib.util
import json
import os
import sys
import urllib.request

IDEAS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))


def price(x):
    """A price as the trader reads it: six significant digits, never a long tail like 76158.1464285714."""
    x = float(x)
    whole = len(str(int(abs(x)))) if abs(x) >= 1 else 0
    if whole:
        return f"{x:.{max(0, 6 - whole)}f}"
    return f"{x:.6g}" if abs(x) >= 1e-4 else f"{x:.10f}".rstrip("0")


def books(root=IDEAS):
    """{idea folder: its findings}, from every idea-*/ and play-*/book_post.py under root. Two never share a trade id."""
    out, seen = {}, set()
    # the ideas, then the playgrounds (play-<name>, proven apart, each on its own branch)
    paths = glob.glob(os.path.join(root, "idea-*", "book_post.py")) + glob.glob(
        os.path.join(root, "play-*", "book_post.py")
    )
    for path in sorted(paths):
        idea, here = os.path.basename(os.path.dirname(path)), os.path.dirname(path)
        sys.path.insert(0, here)
        try:
            spec = importlib.util.spec_from_file_location(
                f"{idea.replace('-', '_')}_book_post", path
            )
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            items = mod.findings()
        finally:
            sys.path.remove(here)
        for x in items:
            if not str(x.get("id", "")).startswith(f"{idea}|"):
                raise ValueError(
                    f"{idea}: a trade id must start with '{idea}|': {x.get('id')}"
                )
            if x["id"] in seen:
                raise ValueError(f"{idea}: the trade id {x['id']} is there twice")
            seen.add(x["id"])
        out[idea] = items
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--post", action="store_true")
    ap.add_argument("--port", type=int, default=1111)
    a = ap.parse_args()
    all_books = books()
    items = [x for v in all_books.values() for x in v]
    for idea, v in all_books.items():
        by = {}
        for x in v:
            by.setdefault(x["id"].split("|")[1], []).append(x)
        for k, xs in by.items():
            w = sum(1 for x in xs if (x.get("result") or {}).get("exit") == "target")
            print(f"{idea} {k}: {len(xs)} trades, {w} won")
    if a.post:
        req = urllib.request.Request(
            f"http://localhost:{a.port}/api/lab/findings/import",
            json.dumps({"source": "autopsy", "findings": items}).encode("utf8"),
            {"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=300) as r:
            print("imported:", json.loads(r.read().decode("utf8")))


if __name__ == "__main__":
    main()
