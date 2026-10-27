# The perpetual 1m candles (item perp)

Written 2026-10-26 23:05 Berlin (18:05 New York). The decision "the price" of `rules.md`: a family that holds at stage 9 is
run again on Kraken perpetual 1m candles for the learning years (2022-04-25 to 2026-04-25) and the new weeks, and must
hold there too. `perp_fetch.py` in this folder fetches those candles once, so stage 9 never waits on the network.

## What it fetches

Every whole UTC day of the 15 perpetuals, from the later of 2022-04-25 and the perpetual's first full day to 2026-10-25:
22,650 coin days. The symbols are those of `01_audit/futures.py` (PF_XBTUSD for BTC, PF_ETHUSD for ETH and so on). The
first full days come from `01_audit/futures.md`: 2022-03-23 for BTC, ETH, SOL, XRP, LTC, ADA, DOT, ATOM and LINK (so they
start on 2022-04-25), DOGE 2022-06-21, CRV 2022-06-28, ALGO 2022-07-07, BNB 2023-11-23, JTO 2023-12-22, JUP 2024-02-02.

The source is the public charts API `https://futures.kraken.com/api/charts/v1/trade/<symbol>/1m?from=<s>&to=<s>`, one
request a coin day (a further page only when the answer says `more_candles`). The 360 sampled coin days of item s0.5 in
`%LOCALAPPDATA%/nexus-cockpit/research/concepts/futures/raw/` are read first and stored without asking again.

Every answer is untrusted data. The script runs with `python -I`, keeps the answer in memory only (no raw file), and keeps a
candle only when its time is a whole minute inside its day, its prices are finite numbers above 0, its volume is finite and
not below 0, its high is at least its low and its minute is not a repeat. A candle that fails is left out and counted in
`day.bad` and in the progress.

## Where it goes

`%LOCALAPPDATA%/nexus-cockpit/research/concepts/perp/perp.sqlite`, outside OneDrive. The table `m1` has the schema of the
Kraken history (`pair, t, o, h, l, c, v, n`, the pair being the coin as in spot, `t` the minute's open in ms UTC). As in the
spot history a row is a minute that traded: the API fills a quiet minute itself (volume 0, every price at the previous
close), such a minute is left out and the reader fills it the way it fills spot. The API gives no trade count, so `n` is 1
for a minute with volume. The table `day` holds one row per stored coin day (rows kept, candles read, candles left out,
source `api` or `s0.5 raw`), `meta` says the above. About 1,400 rows a liquid coin day, so about 30 million rows and two
gigabytes in all.

## How long it takes

One request a second at most, about 1.3 to 1.5 seconds a coin day with the answer's own time: 22,290 days to ask for, so
about eight to nine hours. Started 2026-10-26 23:03 Berlin (18:03 New York) as job `perp-fetch` of the queue. The first 30
days took 46 seconds with no error and no 429, which puts the finish near 2026-10-27 08:30 Berlin (03:30 New York). The
progress file always holds the current estimate.

## The progress

`%LOCALAPPDATA%/nexus-cockpit/research/concepts/perp/progress.json`, rewritten after every coin day: `coins_done`,
`days_stored`, `days_left`, `errors` (coin day and reason), `empty_days`, `requests`, `rate_limited`, `seconds_per_day`,
`expected_finish` in Berlin and New York, `current`. The queue's records are `jobs/perp-fetch.out`, `.err` and `.done`
under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/`. The job ends with exit 0 when every day is stored, 1 when some
days stayed errors.

## How to resume

Run the same command again. A coin day already in the `day` table is skipped, so a stopped run, a reboot or a run that
ended with errors picks up exactly the days still missing:

    powershell -NoProfile -File cockpit/research/autopsy/09_concepts/run_detached.ps1 -Name perp-fetch -Cmd "python -I cockpit/research/autopsy/09_concepts/02_common/perp_fetch.py"

A 429 waits 10 seconds and asks again (60 times in a row at most), any other error is retried three times after 5 seconds,
then the day is written to `errors` and the run moves on. A day is stored in one transaction with its `day` row, so a stop
in the middle never leaves half a day counted as stored.

## The test

`cockpit/tests/test_concepts_perp.py` (5 tests, no network): the candle checks, the flat minute left out, the 429 wait,
three retries and then an error, the second page, the resume that asks only for the failed day, the import of the raw days,
the plan of 22,650 days.
