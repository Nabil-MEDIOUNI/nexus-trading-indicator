// The tools of the chart's left rail that share a button (the trader, 22 Dec 2026: the chart as a canvas), as TradingView's
// groups do: the button holds the group's last used tool, the small arrow beside it opens the others at its side, with each
// one's key. A second click on the tool in hand, or a right click, opens the list too. The list is the chart's shared menu
// (chart-menu.js). What each tool does is draw-tools.js and draw-shapes.js.
//   const rail = ToolRail.attach({ bar, wrap, el, home, pick(tool) })
//   rail.onTool(tool)   the tool in hand changed: its group's button shows it
const ToolRail = (function () {
  const S = DrawShapes, KEY = "nexusToolGroups";
  const kept = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
  const nameOf = (t) => S.TOOL_NAMES[t] || DrawTools.NAMES[t];
  function attach({ bar, wrap, el, home, pick }) {
    const boxes = [...bar.querySelectorAll("[data-grp]")], of = (g) => boxes.find((b) => b.dataset.grp === g);
    const groupOf = (t) => Object.keys(S.GROUPS).find((g) => S.GROUPS[g].includes(t));
    let open = null;
    // a rail longer than its room scrolls: an arrow on a fade at the cut edge says that more is there, as in a long menu
    // (23 Dec 2026: at 600 px high the last button was cut and nothing said so)
    const edge = (way) => { const d = document.createElement("div"); d.className = "cx-more cx-" + way; d.setAttribute("aria-hidden", "true"); d.innerHTML = '<svg class="ic sm" focusable="false"><use href="#i-down"/></svg>'; return d; };
    bar.prepend(edge("up")); bar.append(edge("down"));
    const cut = () => { const left = bar.scrollHeight - bar.clientHeight; bar.classList.toggle("more-up", left > 1 && bar.scrollTop > 1); bar.classList.toggle("more-down", left > 1 && bar.scrollTop < left - 1); };
    bar.addEventListener("scroll", cut, { passive: true }); new ResizeObserver(cut).observe(bar); cut();
    const menu = ChartMenu.attach({ wrap, el, home, run: (act, name) => pick(name) });
    function wear(g, t) {
      const b = of(g).querySelector("[data-tool]"); if (b.dataset.tool === t) return;
      b.dataset.tool = t; b.setAttribute("aria-label", nameOf(t)); b.dataset.tip = `${nameOf(t)}${S.HINT[t] ? `: ${S.HINT[t]}` : ""} (${S.KEYS[t]})`;
      b.querySelector("use").setAttribute("href", `#i-${S.iconOf(t)}`);
    }
    for (const [g, t] of Object.entries(kept())) if (S.GROUPS[g] && S.GROUPS[g].includes(t) && of(g)) wear(g, t); // as he left them
    function list(g) {
      const box = of(g), tool = box.querySelector("[data-tool]"), r = box.getBoundingClientRect(), w = wrap.getBoundingClientRect(), on = tool.dataset.tool;
      open = g; tool.setAttribute("aria-expanded", "true");
      menu.open(() => S.GROUPS[g].map((t) => ["tool", nameOf(t), S.KEYS[t], false, S.iconOf(t), { worn: t === on, name: t }]), r.right - w.left + 4, r.top - w.top - 7);
    }
    // the list went, whatever closed it: its arrow says so
    new MutationObserver(() => { if (el.hidden && open) { of(open).querySelector("[data-tool]").setAttribute("aria-expanded", "false"); open = null; } }).observe(el, { attributes: true, attributeFilter: ["hidden"] });
    let wasOpen = null; window.addEventListener("pointerdown", (e) => { const g = e.target.closest && e.target.closest("[data-grp]"); wasOpen = g && g.dataset.grp === open ? open : null; }, true); // the press itself shuts the list: the same button does not open it again
    bar.addEventListener("click", (e) => {
      const box = e.target.closest("[data-grp]"), more = e.target.closest(".dt-more"), b = e.target.closest("[data-grp] [data-tool]"); if (!box) return;
      if (more || (b && b.getAttribute("aria-pressed") === "true")) { e.stopPropagation(); if (wasOpen !== box.dataset.grp) list(box.dataset.grp); }
      wasOpen = null;
    }, true);
    bar.addEventListener("contextmenu", (e) => { const g = e.target.closest("[data-grp]"); e.preventDefault(); if (g) list(g.dataset.grp); });
    bar.addEventListener("keydown", (e) => { const g = e.target.closest("[data-grp]"); if (g && e.key === "ArrowRight") { e.preventDefault(); list(g.dataset.grp); } });
    return {
      onTool(t) { const g = groupOf(t); if (!g || !of(g)) return; wear(g, t); try { localStorage.setItem(KEY, JSON.stringify({ ...kept(), [g]: t })); } catch (e) { /* storage blocked */ } },
      close: () => menu.close(),
    };
  }
  return { attach };
})();
