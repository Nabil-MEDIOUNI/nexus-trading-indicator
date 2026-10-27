# The survivorship control (s0.6)

Written 2026-10-26, 19:00 Berlin (14:00 New York). Script `01_audit/survivors.py`, run detached as `survivors-fetch` from
18:54 to 18:55 Berlin (13:54 to 13:55 New York), 88 seconds, exit 0, 224 MB read from Kraken's archive by HTTP range requests.
Commit 72924f8 on `concepts-research`. The trader's history database was not opened: importing `server/kraken_history.py`
makes no sqlite connection (checked by wrapping `sqlite3.connect` during the import, zero calls), and the script builds only
the archive reader `RemoteParts` and a `zipfile.ZipFile` over it.

## Why a survivorship control

The 15 coins of the research are the coins that matter on Kraken in 2026. Judging 2019 on them alone reads the exam years
with knowledge the exam years did not have: these 15 survived. The control adds coins that were traded on Kraken in 2019
and faded or left since, so the exam also sees coins a trader of 2019 could have picked and lost with.

## The choice rule, written before the run

Candidates: EOS, XLM, XMR, DASH, ZEC, ETC, BCH, GNO, REP, QTUM, MLN, each as its USD pair, 1m file `<PAIR>USD_1.csv` of
`Kraken_OHLCVT_Full_2026Q2.zip`. All eleven have a file in the archive.

- The 2019 traded value: the sum of volume times close over the 1m candles of 2019, divided by the days the pair traded in
  2019, from the archive.
- The recent traded value: the same per day over the last 90 closed days of Kraken's public daily candles (OHLC, interval
  1440) read on 2026-10-26. A pair the public API no longer lists is delisted and counts as zero.
- Eligible: delisted, or recent under half of 2019.
- Chosen: the three eligible with the highest 2019 traded value, delisted ranked first.

## The candidates

| Coin | First candle on Kraken | 2019 traded value per day | Recent per day | Ratio | API status | Eligible |
|---|---|---|---|---|---|---|
| EOS | 2017-07-01 | 839,757 | 0 | 0.000 | not listed | yes |
| XLM | 2017-01-17 | 422,321 | 3,772,659 | 8.933 | online | no |
| XMR | 2017-01-02 | 350,861 | 4,402,443 | 12.548 | online | no |
| DASH | 2017-04-12 | 186,899 | 1,758,580 | 9.409 | online | no |
| ZEC | 2016-10-29 | 149,965 | 30,620,525 | 204.185 | online | no |
| ETC | 2016-07-27 | 179,612 | 159,463 | 0.888 | online | no |
| BCH | 2017-08-01 | 2,821,592 | 1,704,485 | 0.604 | online | no |
| GNO | 2017-05-01 | 8,602 | 9,232 | 1.073 | online | no |
| REP | 2016-10-04 | 46,268 | 0 | 0.000 | not listed | yes |
| QTUM | 2018-09-28 | 98,230 | 10,887 | 0.111 | online | yes |
| MLN | 2019-12-19 | 1,411 | 21,427 | 15.191 | online | no |

BTC for scale: 174,155,376 per day over the same 90 days. BCH faded to 0.604 of its 2019 value and misses the rule by a
tenth, it is the first candidate not chosen and is noted here only. MLN listed on Kraken on 2019-12-19 and is no 2019 coin.

**Chosen: EOS and REP (delisted from Kraken, the API no longer lists their USD pairs on 2026-10-26) and QTUM (faded to 11
percent of its 2019 traded value).**

## What was stored

`%LOCALAPPDATA%/nexus-cockpit/research/concepts/survivors/survivors.sqlite`, table `m1 (pair, t, o, h, l, c, v, n)`, the
same schema as `kraken-history.sqlite`, `t` in ms UTC, `pair` the coin's short name. 2019-01-01 00:00 to 2020-06-30 23:59
UTC. Every candidate's exam window candles stay in `survivors-candidates.sqlite` beside it (table `m1` and the table `cand`
with the measurements), and `survivors-summary.json` holds every number of this page. The staging file is 93.5 MB, the
final 25.4 MB, both outside OneDrive.

| Coin | Candles | 2019 | 2020 to June | First | Last |
|---|---|---|---|---|---|
| EOS | 119,893 | 84,660 | 35,233 | 2019-01-01 00:00 | 2020-06-30 23:44 |
| REP | 60,629 | 36,472 | 24,157 | 2019-01-01 00:00 | 2020-06-30 23:22 |
| QTUM | 185,047 | 169,139 | 15,908 | 2019-01-01 00:08 | 2020-06-30 23:06 |
| Total | 365,569 | 290,271 | 75,298 | | |

Recounted by a second script (`numpy` over the stored minutes, from the definition): 3 coins, 365,569 candles, the same
counts per coin, the same outage counts and the same longest outage per coin as the script's summary.

### Candles per coin and month

| Month | Minutes | EOS | REP | QTUM |
|---|---|---|---|---|
| 2019-01 | 44,640 | 4,768 | 3,659 | 2,212 |
| 2019-02 | 40,320 | 6,477 | 1,576 | 1,476 |
| 2019-03 | 44,640 | 6,428 | 2,765 | 2,535 |
| 2019-04 | 43,200 | 8,757 | 3,083 | 3,273 |
| 2019-05 | 44,640 | 13,927 | 3,022 | 3,552 |
| 2019-06 | 43,200 | 14,039 | 2,898 | 8,519 |
| 2019-07 | 44,640 | 9,840 | 2,807 | 30,235 |
| 2019-08 | 44,640 | 4,272 | 2,666 | 28,202 |
| 2019-09 | 43,200 | 4,957 | 3,864 | 26,840 |
| 2019-10 | 44,640 | 3,918 | 2,711 | 20,075 |
| 2019-11 | 43,200 | 4,427 | 4,964 | 24,717 |
| 2019-12 | 44,640 | 2,850 | 2,457 | 17,503 |
| 2020-01 | 44,640 | 7,324 | 4,871 | 2,166 |
| 2020-02 | 41,760 | 8,219 | 3,722 | 3,223 |
| 2020-03 | 44,640 | 7,105 | 5,926 | 2,563 |
| 2020-04 | 43,200 | 4,626 | 2,158 | 2,002 |
| 2020-05 | 44,640 | 4,135 | 3,728 | 3,164 |
| 2020-06 | 43,200 | 3,824 | 3,752 | 2,790 |

QTUM's January 2019 counts 44,632 minutes, from its first exam candle at 00:08.

## Missing minutes and outages

Kraken writes a 1m candle only for a minute that had a trade. A missing minute is a minute of the window without a candle.
An outage is a run of at least 10 missing minutes (rules.md section 5). The share is outage minutes over the minutes of the
year.

| Coin | Year | Minutes | Candles | Missing | Missing share | Outages | Outage minutes | Outage share | Longest outage |
|---|---|---|---|---|---|---|---|---|---|
| EOS | 2019 | 525,600 | 84,660 | 440,940 | 83.9% | 12,447 | 321,439 | 61.2% | 470 min from 2019-10-13 00:13 UTC |
| EOS | 2020 to June | 262,080 | 35,233 | 226,847 | 86.6% | 6,614 | 168,752 | 64.4% | |
| REP | 2019 | 525,600 | 36,472 | 489,128 | 93.1% | 10,822 | 434,151 | 82.6% | 924 min from 2019-12-25 17:10 UTC |
| REP | 2020 to June | 262,080 | 24,157 | 237,923 | 90.8% | 5,714 | 200,324 | 76.4% | |
| QTUM | 2019 | 525,592 | 169,139 | 356,453 | 67.8% | 7,286 | 260,294 | 49.5% | 832 min from 2019-01-05 22:52 UTC |
| QTUM | 2020 to June | 262,080 | 15,908 | 246,172 | 93.9% | 5,822 | 221,364 | 84.5% | |

Runs of 60 minutes or more: EOS 1,288, REP 2,745, QTUM 1,984 in the 18 months. The longest run is 924 minutes (REP,
15.4 hours over Christmas 2019). None of these runs is an exchange outage: a run of minutes without a trade on a thin pair
is a quiet market, and the trader's history treats such a minute inside a covered span the same way (`kraken_history.py`,
"a minute without trades inside a covered range is real"). The per month table above shows the thinness is steady, not a
few long holes, apart from QTUM's six dense months from July to December 2019 (60 to 68 percent of minutes with a candle).

The same measure on the trader's own coins in 2019, from `kraken-history.sqlite` read only: BTC 466,937 candles of 525,600
minutes (88.8 percent), ETH 376,492 (71.6), XRP 257,253 (48.9), LTC 191,701 (36.5), ADA 92,842 (17.7), ATOM 39,878 from
2019-04-22, LINK 11,204 from 2019-09-25. SOL, ALGO (from 2020), BNB, DOT, JUP, CRV and JTO have no 2019 candles on Kraken.
So EOS (16.1 percent) sits beside ADA, and REP (6.9) and QTUM (32.2) frame it. The survivors are thin coin years the way most
of the trader's coins were thin in 2019.

**What this means for the rule.** Read as written, "a coin year with more than 1 percent of its minutes in outages leaves the
set" removes every survivor coin year, and it also removes most of the trader's own 2019 coin years, since a run of 10
quiet minutes counts as an outage on any thin pair. Item s0.4 measures the 15 coins with the same definition. The research
does not change the rule here. The numbers are on this page for the trader, who decides in `rules.md` whether an outage is
a run of missing minutes or an exchange outage, and the survivors are judged under whatever that decision is, the same as
the 15 coins.

## The plain statement

These three coins, EOS, REP and QTUM, are judged apart in the final exam (2019-01-01 to 2020-06-30) and never in the
learning years. No search, map, rule or threshold is built on them. They enter only once, at the end, in stage 9, as their
own column beside the 15 coins, so the exam shows how the method fares on coins a trader of 2019 could have chosen and
that did not survive. They are not one of your trades and never run live.

## Files

- `01_audit/survivors.py`: the script, how to run it and what it writes are in its header.
- `%LOCALAPPDATA%/nexus-cockpit/research/concepts/survivors/survivors.sqlite`: the control's candles.
- `%LOCALAPPDATA%/nexus-cockpit/research/concepts/survivors/survivors-candidates.sqlite`: every candidate's exam candles.
- `%LOCALAPPDATA%/nexus-cockpit/research/concepts/survivors/survivors-summary.json`: every number above.
- `%LOCALAPPDATA%/nexus-cockpit/research/concepts/jobs/survivors-fetch.out`: the run's log.
