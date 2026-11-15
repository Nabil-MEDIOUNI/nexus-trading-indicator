// The markets of the Cockpit: the trader's Kraken prop list (2026-11-15), 73 markets. One list for the page, the engine,
// the server, the history keeper and the research.
//   coin      the name the Cockpit and the trader use
//   kraken    Kraken's name for it: a spot pair (its 1m history from Kraken's archives and trades) or a futures contract
//             (PF_..., its 1m history from Kraken's futures candles, from the day Kraken listed it)
//   kind      "spot" or "futures"
//   since     the first day Kraken has a trade of it
//   leverage  the prop account's leverage on it
//   decimals  the price's decimals as the prop platform shows them (the trader's list, 2026-11-15)
//   group     its group in the watchlist: Majors, Altcoins, Meme coins, Metals, Energy, Indices
// The server reads the list between the two marker lines as JSON (server/markets.py): keep it plain JSON.
(function (root) {
  const MARKETS = /* MARKETS */ [
  {"coin": "AAVE", "kraken": "AAVEUSD", "kind": "spot", "since": "2020-12-15", "leverage": 5, "decimals": 2, "group": "Altcoins"},
  {"coin": "ADA", "kraken": "ADAUSD", "kind": "spot", "since": "2018-09-28", "leverage": 5, "decimals": 4, "group": "Majors"},
  {"coin": "AIXBT", "kraken": "AIXBTUSD", "kind": "spot", "since": "2025-02-21", "leverage": 2, "decimals": 5, "group": "Altcoins"},
  {"coin": "ALGO", "kraken": "ALGOUSD", "kind": "spot", "since": "2020-01-22", "leverage": 2, "decimals": 5, "group": "Altcoins"},
  {"coin": "APT", "kraken": "APTUSD", "kind": "spot", "since": "2022-10-19", "leverage": 5, "decimals": 4, "group": "Altcoins"},
  {"coin": "ARB", "kraken": "ARBUSD", "kind": "spot", "since": "2023-03-23", "leverage": 5, "decimals": 5, "group": "Altcoins"},
  {"coin": "ASTER", "kraken": "ASTERUSD", "kind": "spot", "since": "2025-10-20", "leverage": 5, "decimals": 4, "group": "Altcoins"},
  {"coin": "ATOM", "kraken": "ATOMUSD", "kind": "spot", "since": "2019-04-22", "leverage": 2, "decimals": 3, "group": "Altcoins"},
  {"coin": "AVAX", "kraken": "AVAXUSD", "kind": "spot", "since": "2021-12-21", "leverage": 5, "decimals": 3, "group": "Altcoins"},
  {"coin": "BCH", "kraken": "BCHUSD", "kind": "spot", "since": "2017-08-01", "leverage": 5, "decimals": 2, "group": "Majors"},
  {"coin": "BNB", "kraken": "BNBUSD", "kind": "spot", "since": "2025-04-22", "leverage": 5, "decimals": 2, "group": "Majors"},
  {"coin": "BONK", "kraken": "BONKUSD", "kind": "spot", "since": "2023-12-22", "leverage": 2, "decimals": 9, "group": "Meme coins"},
  {"coin": "BRENTOIL", "kraken": "PF_BRENTOILUSD", "kind": "futures", "since": "2026-08-20", "leverage": 5, "decimals": 2, "group": "Energy"},
  {"coin": "BTC", "kraken": "XBTUSD", "kind": "spot", "since": "2013-10-06", "leverage": 10, "decimals": 1, "group": "Majors"},
  {"coin": "CL", "kraken": "PF_WTIOILUSD", "kind": "futures", "since": "2026-05-28", "leverage": 5, "decimals": 3, "group": "Energy"},
  {"coin": "COPPER", "kraken": "PF_XCUUSD", "kind": "futures", "since": "2026-08-13", "leverage": 10, "decimals": 4, "group": "Metals"},
  {"coin": "CRV", "kraken": "CRVUSD", "kind": "spot", "since": "2020-09-17", "leverage": 5, "decimals": 4, "group": "Altcoins"},
  {"coin": "DOGE", "kraken": "XDGUSD", "kind": "spot", "since": "2019-12-19", "leverage": 5, "decimals": 5, "group": "Majors"},
  {"coin": "DOT", "kraken": "DOTUSD", "kind": "spot", "since": "2020-08-18", "leverage": 5, "decimals": 4, "group": "Altcoins"},
  {"coin": "ENA", "kraken": "ENAUSD", "kind": "spot", "since": "2024-05-30", "leverage": 3, "decimals": 5, "group": "Altcoins"},
  {"coin": "ETC", "kraken": "ETCUSD", "kind": "spot", "since": "2016-07-27", "leverage": 5, "decimals": 3, "group": "Altcoins"},
  {"coin": "ETH", "kraken": "ETHUSD", "kind": "spot", "since": "2015-08-07", "leverage": 5, "decimals": 2, "group": "Majors"},
  {"coin": "ETHFI", "kraken": "ETHFIUSD", "kind": "spot", "since": "2024-05-30", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "FARTCOIN", "kraken": "FARTCOINUSD", "kind": "spot", "since": "2025-01-23", "leverage": 2, "decimals": 4, "group": "Meme coins"},
  {"coin": "FIL", "kraken": "FILUSD", "kind": "spot", "since": "2020-10-15", "leverage": 5, "decimals": 4, "group": "Altcoins"},
  {"coin": "FLOKI", "kraken": "FLOKIUSD", "kind": "spot", "since": "2024-07-16", "leverage": 2, "decimals": 8, "group": "Meme coins"},
  {"coin": "GOLD", "kraken": "PF_XAUUSD", "kind": "futures", "since": "2026-08-05", "leverage": 5, "decimals": 1, "group": "Metals"},
  {"coin": "GRASS", "kraken": "GRASSUSD", "kind": "spot", "since": "2025-01-27", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "HBAR", "kraken": "HBARUSD", "kind": "spot", "since": "2025-07-10", "leverage": 5, "decimals": 5, "group": "Altcoins"},
  {"coin": "HYPE", "kraken": "HYPEUSD", "kind": "spot", "since": "2026-01-28", "leverage": 3, "decimals": 3, "group": "Altcoins"},
  {"coin": "ICP", "kraken": "ICPUSD", "kind": "spot", "since": "2022-03-18", "leverage": 2, "decimals": 3, "group": "Altcoins"},
  {"coin": "INJ", "kraken": "INJUSD", "kind": "spot", "since": "2021-08-10", "leverage": 5, "decimals": 3, "group": "Altcoins"},
  {"coin": "JTO", "kraken": "JTOUSD", "kind": "spot", "since": "2023-12-20", "leverage": 3, "decimals": 4, "group": "Altcoins"},
  {"coin": "JUP", "kraken": "JUPUSD", "kind": "spot", "since": "2024-01-31", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "KAITO", "kraken": "KAITOUSD", "kind": "spot", "since": "2025-02-20", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "LDO", "kraken": "LDOUSD", "kind": "spot", "since": "2022-05-05", "leverage": 5, "decimals": 4, "group": "Altcoins"},
  {"coin": "LIGHTER", "kraken": "LIGHTERUSD", "kind": "spot", "since": "2026-08-17", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "LINK", "kraken": "LINKUSD", "kind": "spot", "since": "2019-09-25", "leverage": 5, "decimals": 3, "group": "Majors"},
  {"coin": "LTC", "kraken": "LTCUSD", "kind": "spot", "since": "2013-10-24", "leverage": 5, "decimals": 2, "group": "Majors"},
  {"coin": "MON", "kraken": "MONUSD", "kind": "spot", "since": "2025-11-24", "leverage": 2, "decimals": 5, "group": "Altcoins"},
  {"coin": "MOODENG", "kraken": "MOODENGUSD", "kind": "spot", "since": "2024-12-18", "leverage": 2, "decimals": 5, "group": "Meme coins"},
  {"coin": "NATGAS", "kraken": "PF_NATGASUSD", "kind": "futures", "since": "2026-08-13", "leverage": 3, "decimals": 4, "group": "Energy"},
  {"coin": "NEAR", "kraken": "NEARUSD", "kind": "spot", "since": "2022-06-16", "leverage": 3, "decimals": 3, "group": "Altcoins"},
  {"coin": "ONDO", "kraken": "ONDOUSD", "kind": "spot", "since": "2024-04-11", "leverage": 3, "decimals": 4, "group": "Altcoins"},
  {"coin": "OP", "kraken": "OPUSD", "kind": "spot", "since": "2023-09-29", "leverage": 2, "decimals": 5, "group": "Altcoins"},
  {"coin": "PENDLE", "kraken": "PENDLEUSD", "kind": "spot", "since": "2024-06-06", "leverage": 2, "decimals": 3, "group": "Altcoins"},
  {"coin": "PENGU", "kraken": "PENGUUSD", "kind": "spot", "since": "2025-01-28", "leverage": 3, "decimals": 6, "group": "Meme coins"},
  {"coin": "PEPE", "kraken": "PEPEUSD", "kind": "spot", "since": "2023-05-16", "leverage": 3, "decimals": 9, "group": "Meme coins"},
  {"coin": "PNUT", "kraken": "PNUTUSD", "kind": "spot", "since": "2024-12-18", "leverage": 2, "decimals": 5, "group": "Meme coins"},
  {"coin": "POL", "kraken": "POLUSD", "kind": "spot", "since": "2023-12-21", "leverage": 2, "decimals": 5, "group": "Altcoins"},
  {"coin": "POPCAT", "kraken": "POPCATUSD", "kind": "spot", "since": "2024-09-19", "leverage": 2, "decimals": 5, "group": "Meme coins"},
  {"coin": "PUMP", "kraken": "PUMPUSD", "kind": "spot", "since": "2025-07-14", "leverage": 3, "decimals": 6, "group": "Meme coins"},
  {"coin": "RENDER", "kraken": "RENDERUSD", "kind": "spot", "since": "2024-08-06", "leverage": 2, "decimals": 3, "group": "Altcoins"},
  {"coin": "S", "kraken": "SUSD", "kind": "spot", "since": "2025-05-05", "leverage": 2, "decimals": 5, "group": "Altcoins"},
  {"coin": "SHIB", "kraken": "SHIBUSD", "kind": "spot", "since": "2021-11-30", "leverage": 3, "decimals": 9, "group": "Meme coins"},
  {"coin": "SILVER", "kraken": "PF_XAGUSD", "kind": "futures", "since": "2026-07-23", "leverage": 5, "decimals": 3, "group": "Metals"},
  {"coin": "SOL", "kraken": "SOLUSD", "kind": "spot", "since": "2021-06-17", "leverage": 5, "decimals": 2, "group": "Majors"},
  {"coin": "STX", "kraken": "STXUSD", "kind": "spot", "since": "2022-10-12", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "SUI", "kraken": "SUIUSD", "kind": "spot", "since": "2023-05-03", "leverage": 5, "decimals": 4, "group": "Altcoins"},
  {"coin": "TAO", "kraken": "TAOUSD", "kind": "spot", "since": "2024-06-25", "leverage": 5, "decimals": 1, "group": "Altcoins"},
  {"coin": "TIA", "kraken": "TIAUSD", "kind": "spot", "since": "2023-10-31", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "TRUMP", "kraken": "TRUMPUSD", "kind": "spot", "since": "2025-01-18", "leverage": 5, "decimals": 3, "group": "Meme coins"},
  {"coin": "TRX", "kraken": "TRXUSD", "kind": "spot", "since": "2020-03-05", "leverage": 5, "decimals": 5, "group": "Majors"},
  {"coin": "UNI", "kraken": "UNIUSD", "kind": "spot", "since": "2020-10-15", "leverage": 5, "decimals": 3, "group": "Altcoins"},
  {"coin": "VIRTUAL", "kraken": "VIRTUALUSD", "kind": "spot", "since": "2025-02-12", "leverage": 2, "decimals": 4, "group": "Altcoins"},
  {"coin": "WIF", "kraken": "WIFUSD", "kind": "spot", "since": "2024-02-01", "leverage": 2, "decimals": 4, "group": "Meme coins"},
  {"coin": "WLD", "kraken": "WLDUSD", "kind": "spot", "since": "2025-03-05", "leverage": 3, "decimals": 4, "group": "Altcoins"},
  {"coin": "XLM", "kraken": "XLMUSD", "kind": "spot", "since": "2017-01-17", "leverage": 2, "decimals": 5, "group": "Altcoins"},
  {"coin": "XPL", "kraken": "XPLUSD", "kind": "spot", "since": "2025-09-25", "leverage": 3, "decimals": 5, "group": "Altcoins"},
  {"coin": "XRP", "kraken": "XRPUSD", "kind": "spot", "since": "2017-05-18", "leverage": 5, "decimals": 4, "group": "Majors"},
  {"coin": "XYZ100", "kraken": "PF_US100USD", "kind": "futures", "since": "2026-08-25", "leverage": 10, "decimals": 0, "group": "Indices"},
  {"coin": "ZEC", "kraken": "ZECUSD", "kind": "spot", "since": "2016-10-29", "leverage": 3, "decimals": 2, "group": "Altcoins"},
  {"coin": "ZRO", "kraken": "ZROUSD", "kind": "spot", "since": "2024-06-21", "leverage": 2, "decimals": 4, "group": "Altcoins"}
] /* END MARKETS */;
  const BY_COIN = Object.fromEntries(MARKETS.map((m) => [m.coin, m]));
  const GROUPS = ["Majors", "Altcoins", "Meme coins", "Metals", "Energy", "Indices"];
  const api = { MARKETS, BY_COIN, GROUPS, COINS: MARKETS.map((m) => m.coin), isFutures: (coin) => !!(BY_COIN[coin] && BY_COIN[coin].kind === "futures") };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NexusMarkets = api;
})(typeof window !== "undefined" ? window : globalThis);
