// The trading style switch of the top bar (docs/styles/design.md): Quick, Intraday, Multi-day (keys scalp, day, position). One choice for the whole desk,
// kept in this browser, and one style is always chosen (Day until the trader picks another). Backtest, Forward and
// Statistics show the chosen style only. Accounts and the account strip always say the whole account. A change fires
// "nexus:style" on window, once, with the choice in detail.style. The buttons and the phone's menu are in index.html, pressed before the first paint, so nothing
// moves while the page loads. A record with no style is a Day one.
(function (root) {
  const KEY = "nexusStyle", EVENT = "nexus:style";
  const seg = document.getElementById("styleSeg"), sel = document.getElementById("styleSelect");
  const say = (s) => (root.NexusText ? NexusText.plainText(s) : String(s == null ? "" : s));
  const buttons = () => (seg ? [...seg.querySelectorAll("button[data-style]")] : []);
  // until the server's profiles are read, the styles are the ones the buttons name (a unit test holds them to styles.json)
  const first = (buttons().find((b) => b.getAttribute("aria-pressed") === "true") || buttons()[0] || { dataset: { style: "day" } }).dataset.style;
  let S = NexusStyles.from({ default: "day", styles: Object.fromEntries(buttons().map((b) => [b.dataset.style, { name: b.textContent.trim() }])) });
  let cur = S.choice(first);
  try { cur = S.choice(localStorage.getItem(KEY) || cur); } catch (e) { /* storage blocked: the default style */ }

  function paint() {
    for (const b of buttons()) b.setAttribute("aria-pressed", String(b.dataset.style === cur));
    if (sel) sel.value = cur;
    document.documentElement.dataset.style = cur;
  }
  function set(key) {
    const next = S.choice(key);
    if (next === cur) { paint(); return; }
    cur = next;
    try { localStorage.setItem(KEY, cur); } catch (e) { /* storage blocked: the choice lasts until the page closes */ }
    paint();
    root.dispatchEvent(new CustomEvent(EVENT, { detail: { style: cur } }));
  }
  if (seg) seg.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("button[data-style]"); if (b) set(b.dataset.style); });
  if (sel) sel.addEventListener("change", () => set(sel.value));
  // another tab of this browser changed the choice: this one follows
  root.addEventListener("storage", (e) => { if (e.key === KEY) set(e.newValue); });
  paint();
  let profiles = null;

  // the profiles (cockpit/styles/styles.json): each button says what its style is. The pages are told only when the answer
  // changes what a record's style is
  fetch("/api/styles").then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d || !d.styles) return;
    const before = JSON.stringify([S.keys(), S.data.default]);
    S = NexusStyles.from(d); profiles = d.styles;
    for (const b of buttons()) { const p = d.styles[b.dataset.style]; if (p) b.dataset.tip = say(`${p.name}. ${p.what}`); }
    if (S.choice(cur) !== cur) { set(S.data.default); return; }
    if (JSON.stringify([S.keys(), S.data.default]) !== before) root.dispatchEvent(new CustomEvent(EVENT, { detail: { style: cur } }));
    root.dispatchEvent(new CustomEvent(EVENT + "-profiles")); // a page that shows a style's bar paints it now
  }).catch(() => { /* the buttons' own names stay */ });

  root.NexusStyle = {
    EVENT,
    get: () => cur,
    set,
    keys: () => S.keys(),
    name: (key) => S.name(key),
    label: () => S.name(cur),
    profile: (key) => (profiles && profiles[key]) || null, // the style's profile once the server sent it, else null
    styleOf: (record) => S.styleOf(record),
    only: (records) => S.only(records, cur),
    split: (records) => S.split(records),
    accounts: (list) => S.accounts(list),
  };
})(window);
