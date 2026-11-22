// Every clickable element answers the hand and the keyboard (the trader, 2026-11-20: "clickable elements and their
// hover/click effects etc. and a11y"). For each visible control inside a root: it is 24 by 24 px at least (WCAG 2.2, 2.5.8),
// its pointer says it can be clicked, a hover changes how it looks, a press changes how it looks, and a keyboard focus draws a
// ring of 2px or more (WCAG 2.2, 2.4.7 and 1.4.11), never by colour alone. A disabled control says so: a not-allowed pointer
// and no hover. Returns one line a fault. Runs with Playwright's real mouse and keyboard (a hover from code is not a hover).
const LOOK = ["backgroundColor", "borderTopColor", "color", "boxShadow", "transform", "textDecorationLine", "outlineStyle", "opacity"];
// a chip or a switch is its label: the checkbox inside it is hidden or small, the label is what the hand meets
const SEL = "button, a[href], select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), [role=button], [role=tab], summary, label:has(> input[type=checkbox])";

async function controlAudit(page, root, { skip = null } = {}) {
  const faults = [];
  const handles = await page.locator(`${root} :is(${SEL})`).elementHandles();
  for (const h of handles) {
    const info = await h.evaluate((el, skipSel) => {
      if (skipSel && el.closest(skipSel)) return null;
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      // inside a closed fold (details): not shown and not reachable, though Chrome still gives it a box
      const folded = !!el.closest("details:not([open])") && !el.closest("summary");
      if (r.width < 1 || r.height < 1 || s.visibility === "hidden" || el.closest("[hidden]") || folded) return null;
      const name = `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${(el.getAttribute("aria-label") || el.innerText || el.value || "").trim().replace(/\s+/g, " ").slice(0, 30)}"`;
      const box = el.tagName === "LABEL" ? el.querySelector("input") : null; // a chip or a switch is as disabled as its checkbox
      return { name, w: r.width, h: r.height, disabled: el.disabled || el.getAttribute("aria-disabled") === "true" || !!(box && box.disabled), cursor: s.cursor };
    }, skip);
    if (!info) continue;
    if (info.w < 24 || info.h < 24) faults.push(`${info.name}: ${Math.round(info.w)} by ${Math.round(info.h)} px, under 24 by 24`);
    // what the eye sees: the control, and for a label its visible part (a chip's span) too
    // an input drawn invisible over its label (a color swatch): what the eye sees is the label around it
    const look = () => h.evaluate((el, keys) => { const seen = getComputedStyle(el).opacity === "0" && el.closest("label") ? el.closest("label") : el; return [seen, seen.tagName === "LABEL" ? seen.querySelector("span") : null].filter(Boolean).map((x) => { const s = getComputedStyle(x); return keys.map((k) => s[k]).join("|"); }).join("||"); }, LOOK);
    await page.mouse.move(0, 0);
    await h.evaluate((el) => el.blur());
    await page.waitForTimeout(150); // past the controls' transitions
    const rest = await look();
    if (info.disabled) {
      if (info.cursor !== "not-allowed") faults.push(`${info.name}: disabled, but its pointer is ${info.cursor}`);
      continue;
    }
    if (!/pointer/.test(info.cursor) && !/^(input|select)/.test(info.name)) faults.push(`${info.name}: its pointer is ${info.cursor}, not a hand`);
    await h.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" })); // never under a fixed bar at an edge, and done before the box is read (the page scrolls smoothly)
    const box = await h.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(150);
    const hover = await look();
    if (hover === rest) faults.push(`${info.name}: a hover changes nothing`);
    await page.mouse.down();
    await page.waitForTimeout(150);
    const press = await look();
    await page.mouse.move(0, 0); // away before the release: no click
    await page.mouse.up();
    if (press === hover && press === rest) faults.push(`${info.name}: a press changes nothing`);
    await page.keyboard.press("Shift"); // the last input a key: a focus from here is a keyboard focus
    const target = (await h.evaluate((el) => el.tagName === "LABEL")) ? await h.$("input") : h; // a label's focus is its checkbox's
    await target.focus();
    await page.waitForTimeout(150);
    const ring = await target.evaluate((el) => {
      // the ring may be drawn on the control or on what shows it (a chip's span after its hidden checkbox)
      const drawn = [el, el.nextElementSibling].filter(Boolean).map((x) => getComputedStyle(x));
      const has = (s) => (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2) || /\d+px\s+\d+px\s+0px\s+[2-9]|0px 0px 0px [2-9]/.test(s.boxShadow);
      return { ok: el.matches(":focus-visible") && drawn.some(has), how: drawn.map((s) => `${s.outlineStyle} ${s.outlineWidth} | ${s.boxShadow}`).join(" / ") };
    });
    if (!ring.ok) faults.push(`${info.name}: no focus ring of 2px or more on a keyboard focus (${ring.how})`);
    await target.evaluate((el) => el.blur());
  }
  return faults;
}

module.exports = controlAudit;
