// The markets of the Cockpit: the trader's Kraken prop list (2026-11-15), 73 markets. One list for the page, the engine,
// the server, the history keeper and the research.
//   coin      the name the Cockpit and the trader use
//   kraken    Kraken's name for it: a spot pair (its 1m history from Kraken's archives and trades) or a futures contract
//             (PF_..., its 1m history from Kraken's futures candles, from the day Kraken listed it)
//   kind      "spot" or "futures"
//   since     the first day Kraken has a trade of it
//   leverage  the prop account's leverage on it
//   decimals  the price's decimals as the prop platform shows them (the trader's list, 2026-11-15)
// The server reads the list between the two marker lines as JSON (server/markets.py): keep it plain JSON.
(function (root) {
  const MARKETS = /* MARKETS */ [
  {"coin": "AAVE", "kraken": "AAVEUSD", "kind": "spot", "since": "2020-12-15", "leverage": 5, "decimals": 2},
  {"coin": "ADA", "kraken": "ADAUSD", "kind": "spot", "since": "2018-09-28", "leverage": 5, "decimals": 4},
  {"coin": "AIXBT", "kraken": "AIXBTUSD", "kind": "spot", "since": "2025-02-21", "leverage": 2, "decimals": 5},
  {"coin": "ALGO", "kraken": "ALGOUSD", "kind": "spot", "since": "2020-01-22", "leverage": 2, "decimals": 5},
  {"coin": "APT", "kraken": "APTUSD", "kind": "spot", "since": "2022-10-19", "leverage": 5, "decimals": 4},
  {"coin": "ARB", "kraken": "ARBUSD", "kind": "spot", "since": "2023-03-23", "leverage": 5, "decimals": 5},
  {"coin": "ASTER", "kraken": "ASTERUSD", "kind": "spot", "since": "2025-10-20", "leverage": 5, "decimals": 4},
  {"coin": "ATOM", "kraken": "ATOMUSD", "kind": "spot", "since": "2019-04-22", "leverage": 2, "decimals": 3},
  {"coin": "AVAX", "kraken": "AVAXUSD", "kind": "spot", "since": "2021-12-21", "leverage": 5, "decimals": 3},
  {"coin": "BCH", "kraken": "BCHUSD", "kind": "spot", "since": "2017-08-01", "leverage": 5, "decimals": 2},
  {"coin": "BNB", "kraken": "BNBUSD", "kind": "spot", "since": "2025-04-22", "leverage": 5, "decimals": 2},
  {"coin": "BONK", "kraken": "BONKUSD", "kind": "spot", "since": "2023-12-22", "leverage": 2, "decimals": 9},
  {"coin": "BRENTOIL", "kraken": "PF_BRENTOILUSD", "kind": "futures", "since": "2026-08-20", "leverage": 5, "decimals": 2},
  {"coin": "BTC", "kraken": "XBTUSD", "kind": "spot", "since": "2013-10-06", "leverage": 10, "decimals": 1},
  {"coin": "CL", "kraken": "PF_WTIOILUSD", "kind": "futures", "since": "2026-05-28", "leverage": 5, "decimals": 3},
  {"coin": "COPPER", "kraken": "PF_XCUUSD", "kind": "futures", "since": "2026-08-13", "leverage": 10, "decimals": 4},
  {"coin": "CRV", "kraken": "CRVUSD", "kind": "spot", "since": "2020-09-17", "leverage": 5, "decimals": 4},
  {"coin": "DOGE", "kraken": "XDGUSD", "kind": "spot", "since": "2019-12-19", "leverage": 5, "decimals": 5},
  {"coin": "DOT", "kraken": "DOTUSD", "kind": "spot", "since": "2020-08-18", "leverage": 5, "decimals": 4},
  {"coin": "ENA", "kraken": "ENAUSD", "kind": "spot", "since": "2024-05-30", "leverage": 3, "decimals": 5},
  {"coin": "ETC", "kraken": "ETCUSD", "kind": "spot", "since": "2016-07-27", "leverage": 5, "decimals": 3},
  {"coin": "ETH", "kraken": "ETHUSD", "kind": "spot", "since": "2015-08-07", "leverage": 5, "decimals": 2},
  {"coin": "ETHFI", "kraken": "ETHFIUSD", "kind": "spot", "since": "2024-05-30", "leverage": 2, "decimals": 4},
  {"coin": "FARTCOIN", "kraken": "FARTCOINUSD", "kind": "spot", "since": "2025-01-23", "leverage": 2, "decimals": 4},
  {"coin": "FIL", "kraken": "FILUSD", "kind": "spot", "since": "2020-10-15", "leverage": 5, "decimals": 4},
  {"coin": "FLOKI", "kraken": "FLOKIUSD", "kind": "spot", "since": "2024-07-16", "leverage": 2, "decimals": 8},
  {"coin": "GOLD", "kraken": "PF_XAUUSD", "kind": "futures", "since": "2026-08-05", "leverage": 5, "decimals": 1},
  {"coin": "GRASS", "kraken": "GRASSUSD", "kind": "spot", "since": "2025-01-27", "leverage": 2, "decimals": 4},
  {"coin": "HBAR", "kraken": "HBARUSD", "kind": "spot", "since": "2025-07-10", "leverage": 5, "decimals": 5},
  {"coin": "HYPE", "kraken": "HYPEUSD", "kind": "spot", "since": "2026-01-28", "leverage": 3, "decimals": 3},
  {"coin": "ICP", "kraken": "ICPUSD", "kind": "spot", "since": "2022-03-18", "leverage": 2, "decimals": 3},
  {"coin": "INJ", "kraken": "INJUSD", "kind": "spot", "since": "2021-08-10", "leverage": 5, "decimals": 3},
  {"coin": "JTO", "kraken": "JTOUSD", "kind": "spot", "since": "2023-12-20", "leverage": 3, "decimals": 4},
  {"coin": "JUP", "kraken": "JUPUSD", "kind": "spot", "since": "2024-01-31", "leverage": 2, "decimals": 4},
  {"coin": "KAITO", "kraken": "KAITOUSD", "kind": "spot", "since": "2025-02-20", "leverage": 2, "decimals": 4},
  {"coin": "LDO", "kraken": "LDOUSD", "kind": "spot", "since": "2022-05-05", "leverage": 5, "decimals": 4},
  {"coin": "LIGHTER", "kraken": "LIGHTERUSD", "kind": "spot", "since": "2026-08-17", "leverage": 2, "decimals": 4},
  {"coin": "LINK", "kraken": "LINKUSD", "kind": "spot", "since": "2019-09-25", "leverage": 5, "decimals": 3},
  {"coin": "LTC", "kraken": "LTCUSD", "kind": "spot", "since": "2013-10-24", "leverage": 5, "decimals": 2},
  {"coin": "MON", "kraken": "MONUSD", "kind": "spot", "since": "2025-11-24", "leverage": 2, "decimals": 5},
  {"coin": "MOODENG", "kraken": "MOODENGUSD", "kind": "spot", "since": "2024-12-18", "leverage": 2, "decimals": 5},
  {"coin": "NATGAS", "kraken": "PF_NATGASUSD", "kind": "futures", "since": "2026-08-13", "leverage": 3, "decimals": 4},
  {"coin": "NEAR", "kraken": "NEARUSD", "kind": "spot", "since": "2022-06-16", "leverage": 3, "decimals": 3},
  {"coin": "ONDO", "kraken": "ONDOUSD", "kind": "spot", "since": "2024-04-11", "leverage": 3, "decimals": 4},
  {"coin": "OP", "kraken": "OPUSD", "kind": "spot", "since": "2023-09-29", "leverage": 2, "decimals": 5},
  {"coin": "PENDLE", "kraken": "PENDLEUSD", "kind": "spot", "since": "2024-06-06", "leverage": 2, "decimals": 3},
  {"coin": "PENGU", "kraken": "PENGUUSD", "kind": "spot", "since": "2025-01-28", "leverage": 3, "decimals": 6},
  {"coin": "PEPE", "kraken": "PEPEUSD", "kind": "spot", "since": "2023-05-16", "leverage": 3, "decimals": 9},
  {"coin": "PNUT", "kraken": "PNUTUSD", "kind": "spot", "since": "2024-12-18", "leverage": 2, "decimals": 5},
  {"coin": "POL", "kraken": "POLUSD", "kind": "spot", "since": "2023-12-21", "leverage": 2, "decimals": 5},
  {"coin": "POPCAT", "kraken": "POPCATUSD", "kind": "spot", "since": "2024-09-19", "leverage": 2, "decimals": 5},
  {"coin": "PUMP", "kraken": "PUMPUSD", "kind": "spot", "since": "2025-07-14", "leverage": 3, "decimals": 6},
  {"coin": "RENDER", "kraken": "RENDERUSD", "kind": "spot", "since": "2024-08-06", "leverage": 2, "decimals": 3},
  {"coin": "S", "kraken": "SUSD", "kind": "spot", "since": "2025-05-05", "leverage": 2, "decimals": 5},
  {"coin": "SHIB", "kraken": "SHIBUSD", "kind": "spot", "since": "2021-11-30", "leverage": 3, "decimals": 9},
  {"coin": "SILVER", "kraken": "PF_XAGUSD", "kind": "futures", "since": "2026-07-23", "leverage": 5, "decimals": 3},
  {"coin": "SOL", "kraken": "SOLUSD", "kind": "spot", "since": "2021-06-17", "leverage": 5, "decimals": 2},
  {"coin": "STX", "kraken": "STXUSD", "kind": "spot", "since": "2022-10-12", "leverage": 2, "decimals": 4},
  {"coin": "SUI", "kraken": "SUIUSD", "kind": "spot", "since": "2023-05-03", "leverage": 5, "decimals": 4},
  {"coin": "TAO", "kraken": "TAOUSD", "kind": "spot", "since": "2024-06-25", "leverage": 5, "decimals": 1},
  {"coin": "TIA", "kraken": "TIAUSD", "kind": "spot", "since": "2023-10-31", "leverage": 2, "decimals": 4},
  {"coin": "TRUMP", "kraken": "TRUMPUSD", "kind": "spot", "since": "2025-01-18", "leverage": 5, "decimals": 3},
  {"coin": "TRX", "kraken": "TRXUSD", "kind": "spot", "since": "2020-03-05", "leverage": 5, "decimals": 5},
  {"coin": "UNI", "kraken": "UNIUSD", "kind": "spot", "since": "2020-10-15", "leverage": 5, "decimals": 3},
  {"coin": "VIRTUAL", "kraken": "VIRTUALUSD", "kind": "spot", "since": "2025-02-12", "leverage": 2, "decimals": 4},
  {"coin": "WIF", "kraken": "WIFUSD", "kind": "spot", "since": "2024-02-01", "leverage": 2, "decimals": 4},
  {"coin": "WLD", "kraken": "WLDUSD", "kind": "spot", "since": "2025-03-05", "leverage": 3, "decimals": 4},
  {"coin": "XLM", "kraken": "XLMUSD", "kind": "spot", "since": "2017-01-17", "leverage": 2, "decimals": 5},
  {"coin": "XPL", "kraken": "XPLUSD", "kind": "spot", "since": "2025-09-25", "leverage": 3, "decimals": 5},
  {"coin": "XRP", "kraken": "XRPUSD", "kind": "spot", "since": "2017-05-18", "leverage": 5, "decimals": 4},
  {"coin": "XYZ100", "kraken": "PF_US100USD", "kind": "futures", "since": "2026-08-25", "leverage": 10, "decimals": 0},
  {"coin": "ZEC", "kraken": "ZECUSD", "kind": "spot", "since": "2016-10-29", "leverage": 3, "decimals": 2},
  {"coin": "ZRO", "kraken": "ZROUSD", "kind": "spot", "since": "2024-06-21", "leverage": 2, "decimals": 4}
] /* END MARKETS */;
  const BY_COIN = Object.fromEntries(MARKETS.map((m) => [m.coin, m]));
  const api = { MARKETS, BY_COIN, COINS: MARKETS.map((m) => m.coin), isFutures: (coin) => !!(BY_COIN[coin] && BY_COIN[coin].kind === "futures") };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NexusMarkets = api;
})(typeof window !== "undefined" ? window : globalThis);
