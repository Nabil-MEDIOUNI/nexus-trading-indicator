# Move the Nexus simulator to a new laptop

Use [RESUME.md](RESUME.md) to restart the engineering work. Use this guide to bring back the desk and its data. First restore into a new checkout and a separate data directory. Keep the old desk available until the restored desk has been checked.

## What to keep

| Material | Recovery |
| --- | --- |
| Simulator code, tests, plans and progress | Git branch `simulator`. Retain a verified Git bundle on approved storage if GitHub is unavailable. Keep the outer workspace's separate Git history in its own bundle. |
| Reviews, drawings, simulations and settings | Save the whole desk journal directory privately, including active, archived and deleted records. Check `simulator-desk`, `simulator-desk-old` and `simulator-probe` under `%LOCALAPPDATA%/nexus-trading-indicator`. Keep each copy separate. Close its writers before copying, or take SQLite online backups for databases with active writers. Record the desk commit, configuration variable names, and where each directory came from. Restore credentials separately through their original provider. |
| Raw Kraken candles | The default `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` was about 6.8 GB on the source laptop. A verified snapshot saves time and preserves the exact inputs. Make it with the checked backup command below. |
| Derived chart data | Rebuild readable days, facts and other derived indexes from the restored candles with the matching source commit. Treat a stale or interrupted index as rebuildable. Preserve private chart annotations separately. |
| Claude session, notes and scratch evidence | Keep a private copy if you need to revisit the original reasoning. The recovery prompt and tracker carry the engineering state. Temporary output may disappear and old process IDs have no meaning on the new machine. |

## Restore Kraken history or rebuild it

If the old database is available, run `python cockpit/tools/kraken_history.py backup <approved-backup-directory>` from the simulator root. The script uses SQLite backup and checks the result. The operation can run while the history keeper writes. Check available space and the script's retention behavior before using a directory that already has backups. Keep an independently stored copy. Restore into an empty location, set `NEXUS_KRAKEN_DB` to the restored file and run the status command before connecting the desk.

If there is no snapshot, set `NEXUS_KRAKEN_DB` to a new local path and run the following from the simulator root. The optional argument is a comma-separated market list. Start with one market, confirm the output, then run for the markets the desk uses.

```text
python cockpit/tools/kraken_history.py import
python cockpit/tools/kraken_history.py fill
python cockpit/tools/kraken_history.py agg
python cockpit/tools/kraken_history.py status
python cockpit/tools/kraken_history.py check-archive
python cockpit/tools/kraken_history.py check-live
```

The importer uses Kraken's public archives. The fill step uses trades for spot markets and the futures candles endpoint for futures. The scripts resume from stored progress. Allow time for ZIP downloads, rate limits and database writes. Compare status with the needed markets and date ranges, especially the Study, Check and Exam periods. Archive changes, endpoint history limits and different gap repairs can change the result. An exact rerun needs the original snapshot and source commit.

The desk's old build-index.ps1 contains a machine-specific path. The underlying builder is portable. Run this from the simulator root with `NEXUS_KRAKEN_DB` pointing to the restored or rebuilt database. Substitute an empty destination and keep existing index files until the rebuild succeeds.

```text
python -c "import sys; sys.path.insert(0,'cockpit/server'); import kraken_history as k, readable_days as r; r.build(k.default_db(),sys.argv[1],list(k.PAIRS))" <new-readable-days.sqlite>
```

Set `NEXUS_READABLE_INDEX` to the rebuilt index and `NEXUS_JOURNAL_DIR` to the restored journal. Start with `NEXUS_WARM=0` and `NEXUS_TRAY=0`, then run `python cockpit/server/server.py 1112` as described in README.md. Check that it serves the expected checkout. In the browser, open an old and a recent chart, confirm a saved drawing and review, and open an archived simulation. If all private records are missing, use a fresh journal and mark these checks pending. The synthetic speed benchmark and Paths tests can still run.

The facts index can be rebuilt by the normal search runner or directly with the build export in cockpit/tools/facts-index.js. Use the exact market list and date bounds of the search, write to a fresh index path, and retain the engine version with any saved result.

## Verify the move

Confirm the restored commit, inspect SQLite integrity and market coverage, and run the Paths test in the new checkout. Verify the selected desk data before starting background writers. Keep the original snapshot until the new desk passes those checks. If the branch is still local, a verified Git bundle can be cloned with `git clone --branch simulator <bundle-path> <new-folder>`. The recovery is complete once the code can be restored independently of the old laptop and the records you intend to keep can be opened from your private copy.
