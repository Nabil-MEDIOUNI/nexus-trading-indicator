// The trading style switch of the top bar (docs/styles/design.md): All, Sprint, Session, Swing. One choice for the whole
// desk, kept in this browser. Backtest, Forward, Statistics and Accounts show the chosen style only, or every style for All.
// The account strip beside it always says the whole account. A change fires "nexus:style" on window, once, with the choice
// in detail.style ("" is All). The buttons and the phone's menu are in index.html, pressed before the first paint, so nothing
// moves while the page loads. A record with no style is a Session one.
(function (root) {
  const KEY = "nexusStyle", EVENT = "nexus:style";
  const seg = document.getElementById("styleSeg"), sel = document.getElementById("styleSelect");
  const say = (s) => (root.NexusText ? NexusText.plainText(s) : String(s == null ? "" : s));
  const buttons = () => (seg ? [...seg.querySelectorAll("button[data-style]")] : []);
  // until the server's profiles are read, the styles are the ones the buttons name (a unit test holds them to styles.json)
  let S = NexusStyles.from({ default: "session", styles: Object.fromEntries(buttons().filter((b) => b.dataset.style).map((b) => [b.dataset.style, { name: b.textContent.trim() }])) });
  let cur = "";
  try { cur = S.choice(localStorage.getItem(KEY)); } catch (e) { /* storage blocked: All */ }

  function paint() {
    for (const b of buttons()) b.setAttribute("aria-pressed", String(b.dataset.style === cur));
    if (sel) sel.value = cur;
    document.documentElement.dataset.style = cur || "all";
  }
  function set(key) {
    const next = S.choice(key);
    if (next === cur) { paint(); return; }
    cur = next;
    try { if (cur) localStorage.setItem(KEY, cur); else localStorage.removeItem(KEY); } catch (e) { /* storage blocked: the choice lasts until the page closes */ }
    paint();
    root.dispatchEvent(new CustomEvent(EVENT, { detail: { style: cur } }));
  }
  if (seg) seg.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("button[data-style]"); if (b) set(b.dataset.style); });
  if (sel) sel.addEventListener("change", () => set(sel.value));
  // another tab of this browser changed the choice: this one follows
  root.addEventListener("storage", (e) => { if (e.key === KEY) set(e.newValue || ""); });
  paint();
  let profiles = null;

  // the profiles (cockpit/styles/styles.json): each button says what its style is. The pages are told only when the answer
  // changes what a record's style is
  fetch("/api/styles").then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d || !d.styles) return;
    const before = JSON.stringify([S.keys(), S.data.default]);
    S = NexusStyles.from(d); profiles = d.styles;
    for (const b of buttons()) { const p = d.styles[b.dataset.style]; b.dataset.tip = say(p ? `${p.name}. ${p.what}` : "Every style together"); }
    if (S.choice(cur) !== cur) { set(""); return; }
    if (JSON.stringify([S.keys(), S.data.default]) !== before) root.dispatchEvent(new CustomEvent(EVENT, { detail: { style: cur } }));
    root.dispatchEvent(new CustomEvent(EVENT + "-profiles")); // a page that shows a style's bar paints it now
  }).catch(() => { /* the buttons' own names stay */ });

  root.NexusStyle = {
    EVENT,
    get: () => cur,
    set,
    keys: () => S.keys(),
    name: (key) => S.name(key),
    label: () => (cur ? S.name(cur) : "All"),
    profile: (key) => (profiles && profiles[key]) || null, // the style's profile once the server sent it, else null
    styleOf: (record) => S.styleOf(record),
    only: (records) => S.only(records, cur),
    split: (records) => S.split(records),
    accounts: (list) => S.accounts(list),
  };
})(window);
