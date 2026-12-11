"""The desk's backup set (server/desk_backup.py) and its way back (tools/kraken_history.py restore SET): the history and the
market map of one moment, each checked, with a record; made only whole, never filling the disk, kept up to date by the
keeper, and put back on a computer with nothing but the set (2026-12-09, the trader: "a backup a fresh clone can start from,
so it's way faster, and backups up to date with the platform"). Every path is temporary, Kraken is never asked.
Run with: npm run test:server"""

import os
import shutil
import sqlite3
import tempfile
import unittest
from unittest import mock

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import desk_backup as B
import history_keeper
import kraken_history as K
import test_history_restore as R

MIN = 60000
T0 = R.T0
NOW = T0 + 10 * 86400000
GB = 10**9


def listing(folder):
    """What a folder holds, but the lock that keeps one backup at a time in it."""
    return sorted(f for f in os.listdir(folder) if f != ".backup.lock")


class Room:
    def __init__(self, free):
        self.free = free


def make_map(path, coins=("BTC",), to_t=T0):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    db = sqlite3.connect(path)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("CREATE TABLE built (coin TEXT, tf TEXT, version TEXT, to_t INTEGER)")
    db.execute(
        "CREATE TABLE events (coin TEXT, tf TEXT, id TEXT, layer TEXT, kind TEXT)"
    )
    for c in coins:
        db.execute("INSERT INTO built VALUES (?, '1h', 'v', ?)", (c, to_t))
        db.execute(
            "INSERT INTO events VALUES (?, '1h', 'e1', 'structure', 'bos')", (c,)
        )
    db.commit()
    db.close()
    return path


class Case(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-backup-")
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.hist = R.make_history(
            os.path.join(self.dir, "home", "kraken-history.sqlite"), n=300
        )
        self.map = make_map(
            os.path.join(self.dir, "home", "market-map.sqlite"), coins=("BTC", "ETH")
        )
        self.out = os.path.join(self.dir, "backups")
        # the trader's data folder: what a set takes (settings, reviews, drawings) and what builds itself again (left out)
        self.data = os.path.join(self.dir, "data")
        os.makedirs(os.path.join(self.data, "reviews"))
        os.makedirs(os.path.join(self.data, "drawings"))
        for rel, text in (
            ("settings.json", '{"riskPct": 1}'),
            ("reviews/trades.json", "[1, 2]"),
            ("drawings/BTC.json", "{}"),
            ("desk-alive.json", "{}"),
            ("settings.json.tmp", "half"),
        ):
            with open(os.path.join(self.data, *rel.split("/")), "w") as f:
                f.write(text)
        c = sqlite3.connect(os.path.join(self.data, "candles.sqlite"))
        c.execute("CREATE TABLE t (x)")
        c.commit()
        c.close()
        self.setups = os.path.join(self.dir, "setups.json")
        with open(self.setups, "w") as f:
            f.write('{"setups": []}')

    def make(self, **kw):
        kw.setdefault("free", lambda p: Room(100 * GB))
        kw.setdefault("data", self.data)
        kw.setdefault("setups", self.setups)
        return B.make(
            self.out, hist=self.hist, mapdb=self.map, now_ms=kw.pop("now_ms", NOW), **kw
        )


class MakeASet(Case):
    def test_a_set_holds_the_history_the_map_and_a_record_each_checked(self):
        got = self.make()
        self.assertTrue(os.path.basename(got["path"]).startswith("nexus-backup-"))
        for f in (B.HISTORY_FILE, B.MAP_FILE, B.RECORD_FILE):
            self.assertTrue(os.path.exists(os.path.join(got["path"], f)), f)
        self.assertEqual(R.m1_count(os.path.join(got["path"], B.HISTORY_FILE)), 300)
        rec = got["record"]
        self.assertEqual(rec["made"], NOW)
        self.assertEqual(rec["history"]["ends"], {"BTC": T0 + 300 * MIN})
        self.assertEqual(rec["map"]["markets"], ["BTC", "ETH"])
        # plain files: nothing beside them. The trader's data and setups are in it, what builds itself again is not
        self.assertEqual(
            sorted(os.listdir(got["path"])),
            sorted(
                [B.HISTORY_FILE, B.MAP_FILE, B.RECORD_FILE, B.DATA_DIR, B.SETUPS_FILE]
            ),
        )
        self.assertEqual(
            sorted(rec["files"]),
            [
                B.DATA_DIR + "/drawings/BTC.json",
                B.DATA_DIR + "/reviews/trades.json",
                B.DATA_DIR + "/settings.json",
                B.HISTORY_FILE,
                B.MAP_FILE,
                B.SETUPS_FILE,
            ],
        )
        self.assertEqual(len(rec["files"][B.HISTORY_FILE]["sha256"]), 64)
        self.assertEqual(rec["data"]["files"], 3)
        self.assertEqual(B.verify(got["path"]), [])
        self.assertEqual([s["path"] for s in B.sets(self.out)], [got["path"]])

    def test_never_fills_the_disk(self):
        with self.assertRaises(RuntimeError) as e:
            self.make(free=lambda p: Room(4 * GB))  # less than the 5 GB to spare
        self.assertIn("GB free", str(e.exception))
        self.assertEqual(listing(self.out), [], "nothing left behind")

    def test_a_history_with_no_candle_is_never_backed_up(self):
        empty = os.path.join(self.dir, "empty.sqlite")
        K.History(empty).close()
        with self.assertRaises(RuntimeError):
            B.make(self.out, hist=empty, mapdb=self.map, free=lambda p: Room(100 * GB))
        self.assertFalse(os.path.exists(self.out) and listing(self.out))

    def test_a_copy_that_fails_leaves_the_last_set_and_no_part(self):
        first = self.make(now_ms=NOW)["path"]
        real, calls = B._copy, []

        def copy(src, dst):
            calls.append(src)
            if len(calls) == 2:  # the map's copy: the disk goes away
                raise RuntimeError("the disk went away")
            return real(src, dst)

        with mock.patch.object(B, "_copy", side_effect=copy):
            with self.assertRaises(RuntimeError):
                self.make(now_ms=NOW + 86400000)
        self.assertEqual([s["path"] for s in B.sets(self.out)], [first])
        self.assertEqual(listing(self.out), [os.path.basename(first)])

    def test_only_the_newest_set_stays_and_nothing_of_the_traders_goes(self):
        first = self.make(now_ms=NOW)["path"]
        mine = os.path.join(self.out, "my-notes")
        os.makedirs(mine)
        old_file = os.path.join(
            self.out, "kraken-history-20261209-1100.sqlite"
        )  # a backup of before: kept
        open(old_file, "w").close()
        left = os.path.join(
            self.out, "nexus-backup-20261201-000000.part"
        )  # what a stop left
        os.makedirs(left)
        second = self.make(now_ms=NOW + 7 * 86400000)["path"]
        self.assertEqual([s["path"] for s in B.sets(self.out)], [second])
        self.assertFalse(os.path.exists(first))
        self.assertFalse(os.path.exists(left))
        self.assertTrue(os.path.isdir(mine))
        self.assertTrue(os.path.exists(old_file))

    def test_one_at_a_time_in_a_folder(self):
        os.makedirs(self.out, exist_ok=True)
        lock = history_keeper.take_lock(
            os.path.join(self.out, ".backup.lock")
        )  # the desk's keeper is making one
        try:
            with self.assertRaises(RuntimeError) as e:
                self.make()
            self.assertIn("another backup", str(e.exception))
        finally:
            lock.close()
        self.make()  # once it is done

    def test_a_desk_with_no_map_yet_makes_a_set_that_says_so(self):
        os.remove(self.map)
        got = self.make()
        self.assertIsNone(got["record"]["map"])
        self.assertFalse(os.path.exists(os.path.join(got["path"], B.MAP_FILE)))
        k = B.Keeper(lambda: True, folder=self.out)
        level, text, _ = B.row(NOW, keeper=k, folder=self.out)
        self.assertIn("It holds no market map.", text)


class TheKeeper(Case):
    def keeper(self, ready=True, maker=None):
        made = []

        def mk(folder=None, now_ms=None, say=None):
            if maker:
                return maker()
            got = B.make(
                folder,
                hist=self.hist,
                mapdb=self.map,
                now_ms=now_ms,
                free=lambda p: Room(100 * GB),
                say=say,
            )
            made.append(got)
            return got

        self.now = [NOW]
        k = B.Keeper(
            lambda: ready, folder=self.out, clock=lambda: self.now[0], maker=mk
        )
        return k, made

    def test_the_first_set_comes_once_the_desk_is_ready_then_one_a_week(self):
        k, made = self.keeper(ready=False)
        self.assertIsNone(k.once(), "never a set of a desk not ready")
        k.ready = lambda: True
        self.assertIsNotNone(k.once())
        self.assertIsNone(k.once(), "a set this week already")
        self.now[0] += 7 * 86400000 - MIN
        self.assertIsNone(k.once())
        self.now[0] += MIN
        self.assertIsNotNone(k.once())
        self.assertEqual(len(made), 2)
        self.assertEqual(len(B.sets(self.out)), 1)

    def test_the_trader_asks_and_one_is_made_at_once(self):
        k, made = self.keeper()
        k.once()
        k.ask()  # the same second as the last: two sets never share a name
        self.assertIsNotNone(k.once())
        self.assertEqual(len(made), 2)

    def test_a_try_that_fails_says_why_and_comes_again_an_hour_later(self):
        k, _ = self.keeper(
            maker=lambda: (_ for _ in ()).throw(
                RuntimeError("no backup: D: is not there")
            )
        )
        self.assertIsNone(k.once())
        st = k.snapshot()
        self.assertEqual(st["lastError"], "no backup: D: is not there")
        self.assertEqual(st["nextTry"], NOW + B.RETRY_MS)
        level, text, _ = B.row(NOW, keeper=k, folder=self.out)
        self.assertEqual(level, "working")
        self.assertIn("The last try failed at", text)
        self.assertIn("D: is not there", text)
        self.assertIn("The next try is at", text)
        self.now[0] += 30 * MIN
        self.assertIsNone(k.due(self.now[0]), "not before the hour")
        # its state is kept across a restart of the server
        again = B.Keeper(lambda: True, folder=self.out)
        self.assertEqual(again.snapshot()["nextTry"], NOW + B.RETRY_MS)


class TheRow(Case):
    def test_none_yet_then_made_with_its_reach_size_place_and_next_date(self):
        k = B.Keeper(lambda: False, folder=self.out)
        self.assertEqual(
            B.row(NOW, keeper=k, folder=self.out, ready=False)[1],
            "None yet. The first is made when the desk is ready.",
        )
        self.assertEqual(
            B.row(NOW, keeper=k, folder=self.out, ready=True)[1],
            "None yet. The first is being made.",
        )
        with mock.patch.object(
            B, "KEEPER", None
        ):  # a probe: it makes none, and says so
            self.assertEqual(
                B.row(NOW, folder=self.out)[1],
                "None here. Only the desk that keeps the history makes backups.",
            )
        got = self.make()
        level, text, at = B.row(NOW + MIN, keeper=k, folder=self.out)
        self.assertEqual((level, at), ("current", NOW))
        self.assertRegex(
            text,
            r"^Made \d\d:\d\d, every market to .+, 0\.0 GB, in .+nexus-backup-\d{8}-\d{6}\. It holds the history, "
            r"the market map, your data and your setups\. No copy elsewhere: name a folder in Settings, Your data, Backups "
            r"\(Google Drive or an outside drive\)\. The next on ",
        )
        self.assertIn(got["path"], text)


class RestoreASet(Case):
    def setUp(self):
        super().setUp()
        self.set = self.make()["path"]
        # the new computer: its own history and map elsewhere
        self.home2 = os.path.join(self.dir, "new")
        os.makedirs(self.home2)
        self.dest = os.path.join(self.home2, "kraken-history.sqlite")
        self.mdest = os.path.join(self.home2, "market-map.sqlite")
        self.data2 = os.path.join(self.home2, "data")
        self.setups2 = os.path.join(self.home2, "setups", "setups.json")
        env = mock.patch.dict(
            os.environ,
            {
                "NEXUS_KRAKEN_DB": self.dest,
                "NEXUS_MAP_DB": self.mdest,
                "NEXUS_JOURNAL_DIR": self.data2,
                "NEXUS_SETUPS_FILE": self.setups2,
            },
        )
        env.start()
        self.addCleanup(env.stop)

    def test_a_fresh_computer_gets_the_history_and_the_map(self):
        got = R.tool.restore_set(self.set, ask=lambda q: True, log=lambda m: None)
        self.assertEqual(R.m1_count(self.dest), 300)
        self.assertEqual(got["map"]["path"], os.path.abspath(self.mdest))
        db = sqlite3.connect(self.mdest)
        self.assertEqual(
            sorted(r[0] for r in db.execute("SELECT coin FROM built")), ["BTC", "ETH"]
        )
        db.close()
        self.assertEqual(got["made"], NOW)

    def test_old_files_are_moved_aside_never_deleted(self):
        R.make_history(self.dest, n=10)
        make_map(self.mdest, coins=("SOL",))
        R.tool.restore_set(self.set, ask=lambda q: True, log=lambda m: None)
        aside = [f for f in os.listdir(self.home2) if "before-restore" in f]
        self.assertTrue(
            any(f.startswith("kraken-history.before-restore") for f in aside), aside
        )
        self.assertTrue(
            any(f.startswith("market-map.before-restore") for f in aside), aside
        )

    def test_a_damaged_map_moves_nothing(self):
        with open(os.path.join(self.set, B.MAP_FILE), "r+b") as f:
            f.seek(0)
            f.write(b"not a database at all" * 10)
        R.make_history(self.dest, n=10)
        with self.assertRaises(R.tool.Refused) as e:
            R.tool.restore_set(self.set, ask=lambda q: True, log=lambda m: None)
        self.assertIn("Nothing was moved", str(e.exception))
        self.assertEqual(R.m1_count(self.dest), 10)

    def test_refused_while_the_desk_runs(self):
        lock = history_keeper.take_lock(self.dest + ".keeper.lock")
        self.addCleanup(lock.close)
        with self.assertRaises(R.tool.Refused):
            R.tool.restore_set(self.set, ask=lambda q: True, log=lambda m: None)
        self.assertFalse(os.path.exists(self.mdest))

    def test_a_fresh_clone_gets_the_traders_data_and_setups(self):
        got = R.tool.restore_set(self.set, ask=lambda q: True, log=lambda m: None)
        self.assertEqual(got["data"]["files"], 3)
        with open(os.path.join(self.data2, "reviews", "trades.json")) as f:
            self.assertEqual(f.read(), "[1, 2]")
        with open(self.setups2) as f:
            self.assertEqual(f.read(), '{"setups": []}')
        self.assertFalse(os.path.exists(os.path.join(self.data2, "candles.sqlite")))

    def test_data_already_there_is_moved_aside_after_a_yes_never_deleted(self):
        os.makedirs(self.data2)
        with open(os.path.join(self.data2, "settings.json"), "w") as f:
            f.write("mine")
        R.tool.restore_set(self.set, ask=lambda q: True, log=lambda m: None, now_ms=NOW)
        aside = [d for d in os.listdir(self.data2) if d.startswith("before-restore-")]
        self.assertEqual(len(aside), 1)
        with open(os.path.join(self.data2, aside[0], "settings.json")) as f:
            self.assertEqual(f.read(), "mine")
        # a no keeps it as it is
        with open(os.path.join(self.data2, "settings.json"), "w") as f:
            f.write("mine again")
        asked = []
        R.tool.restore_data(
            self.set, ask=lambda q: asked.append(q) or False, log=lambda m: None
        )
        with open(os.path.join(self.data2, "settings.json")) as f:
            self.assertEqual(f.read(), "mine again")
        self.assertEqual(len(asked), 1)

    def test_a_set_with_one_byte_changed_moves_nothing(self):
        p = os.path.join(self.set, B.DATA_DIR, "reviews", "trades.json")
        with open(p, "w") as f:
            f.write("[1, 3]")  # the same size, another byte
        R.make_history(self.dest, n=10)
        with self.assertRaises(R.tool.Refused) as e:
            R.tool.restore_set(self.set, ask=lambda q: True, log=lambda m: None)
        self.assertIn("differs from the record", str(e.exception))
        self.assertIn("Nothing was moved", str(e.exception))
        self.assertEqual(R.m1_count(self.dest), 10)
        self.assertFalse(os.path.exists(self.data2))

    def test_a_folder_that_is_no_set_is_refused(self):
        with self.assertRaises(R.tool.Refused):
            R.tool.restore_set(self.dir, ask=lambda q: True, log=lambda m: None)


class VerifyCopyAndDrop(Case):
    def test_verify_finds_a_missing_file_and_a_changed_size(self):
        p = self.make()["path"]
        os.remove(os.path.join(p, B.SETUPS_FILE))
        with open(os.path.join(p, B.DATA_DIR, "settings.json"), "a") as f:
            f.write(" ")
        bad = B.verify(p)
        self.assertEqual(len(bad), 2, bad)
        self.assertTrue(any("is missing" in b for b in bad))
        self.assertTrue(any("bytes, the record says" in b for b in bad))

    def test_the_paths_are_the_servers_own(self):
        import shared

        self.assertEqual(
            os.path.realpath(B.data_dir()), os.path.realpath(shared.JOURNAL_DIR)
        )
        self.assertEqual(
            os.path.realpath(B.setups_file()), os.path.realpath(shared.SETUPS_FILE)
        )

    def test_a_copy_off_the_disk_is_checked_and_keeps_only_the_newest_and_nothing_else_goes(
        self,
    ):
        dest = os.path.join(self.dir, "outside")
        os.makedirs(os.path.join(dest, "family photos"))
        first = B.copy_set(self.make(now_ms=NOW)["path"], dest)
        self.assertEqual(B.verify(first), [])
        second_src = self.make(now_ms=NOW + 7 * 86400000)["path"]
        second = B.copy_set(second_src, dest)
        self.assertEqual([s["path"] for s in B.sets(dest)], [second])
        self.assertEqual(
            listing(dest), sorted(["family photos", os.path.basename(second)])
        )
        # already there and whole: nothing copied again
        with mock.patch.object(
            B.shutil, "copytree", side_effect=AssertionError("copied again")
        ):
            self.assertEqual(B.copy_set(second_src, dest), second)

    def test_a_copy_that_does_not_check_is_never_named(self):
        src = self.make()["path"]
        dest = os.path.join(self.dir, "outside")
        real = B.shutil.copytree

        def broken(a, b, *args, **kw):
            got = real(a, b, *args, **kw)
            if b.endswith(".part"):  # the set's own folder, not one of its subfolders
                with open(os.path.join(b, B.SETUPS_FILE), "w") as f:
                    f.write("{}")  # a byte lost on the way
            return got

        with mock.patch.object(B.shutil, "copytree", side_effect=broken):
            with self.assertRaises(RuntimeError) as e:
                B.copy_set(src, dest)
        self.assertIn("failed its check", str(e.exception))
        self.assertEqual(listing(dest), [])

    def test_delete_everything_takes_the_data_out_of_every_set_and_they_still_check(
        self,
    ):
        p = self.make()["path"]
        dest = os.path.join(self.dir, "outside")
        c = B.copy_set(p, dest)
        with mock.patch.object(B, "copy_to", return_value=dest):
            got = B.drop_data(self.out)
        self.assertEqual(sorted(got), sorted([p, c]))
        for s in (p, c):
            self.assertFalse(os.path.exists(os.path.join(s, B.DATA_DIR)))
            self.assertFalse(os.path.exists(os.path.join(s, B.SETUPS_FILE)))
            self.assertEqual(B.verify(s), [])


class TheCopy(Case):
    def keeper(self, dest, copier=None):
        return B.Keeper(
            lambda: True,
            folder=self.out,
            clock=lambda: NOW + MIN,
            copy_dest=lambda: dest,
            copier=copier or B.copy_set,
        )

    def test_no_folder_named_says_so_and_copies_nothing(self):
        self.make()
        k = self.keeper(None)
        self.assertIsNone(k.copy_once())
        self.assertIn(
            "No copy elsewhere", B.row(NOW + MIN, keeper=k, folder=self.out)[1]
        )

    def test_a_drive_not_plugged_in_is_waited_for(self):
        self.make()
        k = self.keeper(
            "Q:\\Nexus backups" if os.name == "nt" else "/nonexistent-drive/x"
        )
        with mock.patch.object(B.os.path, "isdir", lambda p: False):
            self.assertIsNone(k.copy_once())
        level, text, _ = B.row(NOW + MIN, keeper=k, folder=self.out)
        self.assertEqual(level, "working")
        self.assertIn("The copy waits for", text)
        self.assertIn("plug in its drive", text)

    def test_the_set_copied_stays_and_a_later_set_not_of_this_desk_goes(self):
        # 2026-12-09: a rehearsal's set of a later name sat in the copy's folder beside the trader's own
        dest = os.path.join(self.dir, "drive")
        later = self.make(now_ms=NOW + 3 * MIN)["path"]
        theirs = B.copy_set(later, dest)
        shutil.rmtree(later)
        got = B.copy_set(self.make()["path"], dest)
        self.assertEqual([s["path"] for s in B.sets(dest)], [got])
        self.assertFalse(os.path.isdir(theirs))

    def test_copied_then_said_and_not_copied_again(self):
        self.make()
        dest = os.path.join(self.dir, "outside")
        calls = []
        k = self.keeper(dest, copier=lambda s, d: calls.append(s) or B.copy_set(s, d))
        got = k.copy_once()
        self.assertEqual(B.verify(got), [])
        k.copy_once()
        self.assertEqual(len(calls), 1)
        level, text, _ = B.row(NOW + MIN, keeper=k, folder=self.out)
        self.assertEqual(level, "current")
        self.assertIn(f"A copy checked file by file is in {dest}", text)

    def test_a_copy_that_failed_says_why_and_waits_an_hour(self):
        self.make()
        calls = []

        def fail(s, d):
            calls.append(s)
            raise RuntimeError("E: has 1.0 GB free")

        k = self.keeper(self.dir, copier=fail)
        k.copy_once()
        k.copy_once()  # within the hour: not tried again
        self.assertEqual(len(calls), 1)
        level, text, _ = B.row(NOW + MIN, keeper=k, folder=self.out)
        self.assertEqual(level, "working")
        self.assertIn("failed: E: has 1.0 GB free.", text)
        self.assertIn("The next try is at", text)


class TheCardsFacts(Case):
    def keeper(self, dest=None, **kw):
        return B.Keeper(
            lambda: True,
            folder=self.out,
            clock=lambda: NOW + MIN,
            copy_dest=lambda: dest,
            **kw,
        )

    def text(self, got, key):
        return next(r["text"] for r in got["rows"] if r["key"] == key)

    def test_one_fact_a_line_in_order_and_never_twice(self):
        self.make()
        got = B.facts(NOW + MIN, keeper=self.keeper(), folder=self.out)
        self.assertTrue(got["makes"])
        self.assertEqual(
            [r["name"] for r in got["rows"]],
            ["Last backup", "Kept in", "Next backup", "Extra copy"],
        )
        self.assertRegex(
            self.text(got, "last"),
            r"^Today \d\d:\d\d\. Every market to .+\. 0\.0 GB\.$",
        )
        self.assertEqual(self.text(got, "where"), os.path.abspath(self.out))
        self.assertEqual(
            self.text(got, "next"), "Sun 6 Dec 09:00."
        )  # a week ahead: its date
        self.assertEqual(
            self.text(got, "copy"),
            "None. A copy in your Google Drive folder survives a lost laptop.",
        )

    def test_the_extra_copy_line_says_where_it_stands(self):
        self.make()
        dest = os.path.join(self.dir, "drive")
        k = self.keeper(dest)
        self.assertEqual(
            self.text(B.facts(NOW + MIN, keeper=k, folder=self.out), "copy"),
            f"{dest}: the last backup is copied there next.",
        )
        k.copy_once()
        self.assertRegex(
            self.text(B.facts(NOW + MIN, keeper=k, folder=self.out), "copy"),
            r"\. The last backup is there, checked file by file today \d\d:\d\d\.$",
        )
        k.state.update(copyWaits=dest)
        got = B.facts(NOW + MIN, keeper=k, folder=self.out)
        self.assertEqual(
            self.text(got, "copy"),
            f"{dest}: waiting for the folder. Connect its drive or start Google Drive.",
        )
        self.assertEqual(
            next(r["level"] for r in got["rows"] if r["key"] == "copy"), "working"
        )

    def test_none_yet_and_a_desk_not_ready(self):
        got = B.facts(NOW, keeper=self.keeper(), folder=self.out, ready=False)
        self.assertEqual(
            self.text(got, "last"),
            "None yet. The first is made when every market is ready.",
        )
        self.assertEqual(self.text(got, "next"), "When every market is ready.")

    def test_the_next_backup_always_says_its_weekday_and_date(self):
        # 2026-12-11: "Wed 21:30" said two days after a Wednesday backup read as that same Wednesday
        self.make()
        got = B.facts(NOW + 2 * 86400000, keeper=self.keeper(), folder=self.out)
        self.assertEqual(self.text(got, "next"), "Sun 6 Dec 09:00.")

    def test_a_backup_can_be_made_now_only_when_the_desk_is_ready_and_idle(self):
        # 2026-12-11, the trader: "in settings page i want to be able to create a backup immediately"
        self.make()
        k = self.keeper()
        self.assertTrue(B.facts(NOW + MIN, keeper=k, folder=self.out)["canMake"])
        self.assertFalse(
            B.facts(NOW + MIN, keeper=k, folder=self.out, ready=False)["canMake"]
        )
        for step in ("history", "copy"):
            k.state.update(running=True, step=step, startedAt=NOW)
            self.assertFalse(
                B.facts(NOW + MIN, keeper=k, folder=self.out)["canMake"], step
            )

    def test_a_server_that_makes_none_reads_nothing(self):
        with (
            mock.patch.object(B, "KEEPER", None),
            mock.patch.object(B, "sets", side_effect=AssertionError("read")),
        ):
            got = B.facts(NOW)
        self.assertEqual(
            (got["makes"], got["canMake"], got["rows"]), (False, False, [])
        )


class TheRoute(base.ServerCase):
    def test_a_server_that_keeps_no_history_makes_no_backup(self):
        with mock.patch.object(B, "KEEPER", None):
            status, body = self.api.call("POST", "/api/status/backup", {})
        self.assertEqual(status, 409)
        self.assertEqual(body["code"], "no_backup")

    def test_a_server_that_makes_none_never_reads_the_backups_folder(self):
        with (
            mock.patch.object(B, "KEEPER", None),
            mock.patch.object(B, "sets", side_effect=AssertionError("read")),
        ):
            self.assertEqual(
                B.row(NOW)[1],
                "None here. Only the desk that keeps the history makes backups.",
            )

    def test_delete_everything_on_a_server_that_makes_no_backups_never_touches_a_set(
        self,
    ):
        # 2026-12-09: a test server's Delete everything stripped the trader's real set
        with (
            mock.patch.object(B, "KEEPER", None),
            mock.patch.object(B, "drop_data", side_effect=AssertionError("touched")),
        ):
            status, body = self.api.call(
                "POST", "/api/data/delete", {"confirm": "DELETE"}
            )
        self.assertEqual(status, 200)

    def test_tests_never_see_the_real_backups_folder(self):
        self.assertTrue(
            os.path.realpath(B.default_dir()).startswith(os.path.realpath(base.TMP)),
            B.default_dir(),
        )

    def test_the_status_has_its_backup_row(self):
        status, body = self.api.call("GET", "/api/status")
        self.assertEqual(status, 200)
        self.assertIn("backup", [r["key"] for r in body["rows"]])
        self.assertIn("ready", body)

    def test_the_copys_folder_is_any_full_path_google_drive_or_the_same_disk(self):
        # 2026-12-09, the trader: "remove the condition of not same disk, I'm going to save in Google Drive"
        import kraken_history

        # full paths of the system the test runs on: CI runs on Linux, where G:\ is no full path
        drive = os.path.splitdrive(os.path.abspath(kraken_history.default_db()))[0]
        same_disk = os.path.join(drive + os.sep, "Nexus backups")
        google = (
            "G:\\My Drive\\Nexus backups"
            if os.name == "nt"
            else "/mnt/g/My Drive/Nexus backups"
        )
        for v in (same_disk, google):
            status, body = self.api.call("POST", "/api/settings", {"backupCopyTo": v})
            self.assertEqual((status, body["settings"]["backupCopyTo"]), (200, v))
        status, body = self.api.call(
            "POST", "/api/settings", {"backupCopyTo": "backups"}
        )
        self.assertEqual(status, 400)
        self.assertIn("full path", body["error"])
        status, body = self.api.call(
            "POST", "/api/settings", {"backupCopyTo": B.default_dir()}
        )
        self.assertEqual(status, 400)
        self.assertIn("the folder of the backups themselves", body["error"])
        status, body = self.api.call("POST", "/api/settings", {"backupCopyTo": ""})
        self.assertIsNone(body["settings"]["backupCopyTo"])


if __name__ == "__main__":
    unittest.main()
