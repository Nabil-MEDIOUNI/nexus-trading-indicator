"""The data fingerprint of a numbered build (FULL_RUN_PROMPT.md section 10: every build is a numbered, read only version with
its code commit and data fingerprint). Hashes every file the builders wrote under builds/<n>/research/concepts and
builds/<n>/research/edge (never the search's own outputs, which are derived from them later) and writes the list and one
fingerprint over it into builds/<n>/fingerprint.json and the build's manifest.

Run: python cockpit/tools/build_fingerprint.py <build>
"""

import hashlib
import json
import os
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import data_home  # noqa: E402

PARTS = ("concepts", "edge")


def sha256_of(path, block=1 << 22):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(block), b""):
            h.update(chunk)
    return h.hexdigest()


def fingerprint(build_dir):
    """Every builder output under the build's research folder: {relative path: {size, sha256}} and the fingerprint over the
    sorted list (sha256 of 'path size sha' lines)."""
    files = {}
    research = os.path.join(build_dir, "research")
    for part in PARTS:
        top = os.path.join(research, part)
        for root, _dirs, names in os.walk(top):
            for n in names:
                p = os.path.join(root, n)
                rel = os.path.relpath(p, research).replace(os.sep, "/")
                files[rel] = {"size": os.path.getsize(p), "sha256": sha256_of(p)}
    lines = "".join(
        f"{k} {v['size']} {v['sha256']}\n" for k, v in sorted(files.items())
    )
    return files, hashlib.sha256(lines.encode("utf-8")).hexdigest()


def main():
    build = sys.argv[1]
    d = data_home.data_home("builds", build)
    files, fp = fingerprint(d)
    with open(os.path.join(d, "fingerprint.json"), "w", encoding="utf-8") as f:
        json.dump({"build": int(build), "fingerprint": fp, "files": files}, f, indent=1)
    mpath = os.path.join(d, "manifest.json")
    with open(mpath, encoding="utf-8") as f:
        man = json.load(f)
    man["dataFingerprint"] = {
        "sha256": fp,
        "files": len(files),
        "bytes": sum(v["size"] for v in files.values()),
    }
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(man, f, indent=1)
    print(f"build {build}: {len(files)} files, fingerprint {fp}")


if __name__ == "__main__":
    main()
