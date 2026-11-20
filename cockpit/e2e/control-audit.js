// Every clickable element answers the hand and the keyboard (the trader, 2026-11-20: "clickable elements and their
// hover/click effects etc. and a11y"). For each visible control inside a root: it is 24 by 24 px at least (WCAG 2.2, 2.5.8),
// its pointer says it can be clicked, a hover changes how it looks, a press changes how it looks, and a keyboard focus draws a
// ring of 2px or more (WCAG 2.2, 2.4.7 and 1.4.11), never by colour alone. A disabled control says so: a not-allowed pointer
// and no hover. Returns one line a fault. Runs with Playwright's real mouse and keyboard (a hover from code is not a hover).
const LOOK = ["backgroundColor", "borderTopColor", "color", "boxShadow", "transform", "textDecorationLine", "outlineStyle", "opacity"];
const SEL = "button, a[href], select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), [role=button], [role=tab], summary";

async function controlAudit(page, root, { skip = null } = {}) {
  const faults = [];
  const handles = await page.locator(`${root} :is(${SEL})`).elementHandles();
  for (const h of handles) {
    const info = await h.evaluate((el, skipSel) => {
      if (skipSel && el.closest(skipSel)) return null;
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      if (r.width < 1 || r.height < 1 || s.visibility === "hidden" || el.closest("[hidden]")) return null;
      const name = `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${(el.getAttribute("aria-label") || el.innerText || el.value || "").trim().replace(/\s+/g, " ").slice(0, 30)}"`;
      return { name, w: r.width, h: r.height, disabled: el.disabled || el.getAttribute("aria-disabled") === "true", cursor: s.cursor };
    }, skip);
    if (!info) continue;
    if (info.w < 24 || info.h < 24) faults.push(`${info.name}: ${Math.round(info.w)} by ${Math.round(info.h)} px, under 24 by 24`);
    const look = () => h.evaluate((el, keys) => { const s = getComputedStyle(el); return keys.map((k) => s[k]).join("|"); }, LOOK);
    await page.mouse.move(0, 0);
    await h.evaluate((el) => el.blur());
    await page.waitForTimeout(150); // past the controls' transitions
    const rest = await look();
    if (info.disabled) {
      if (info.cursor !== "not-allowed") faults.push(`${info.name}: disabled, but its pointer is ${info.cursor}`);
      continue;
    }
    if (!/pointer/.test(info.cursor) && !/^(input|select)/.test(info.name)) faults.push(`${info.name}: its pointer is ${info.cursor}, not a hand`);
    await h.scrollIntoViewIfNeeded();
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
    await h.focus();
    await page.waitForTimeout(150);
    const ring = await h.evaluate((el) => {
      const s = getComputedStyle(el);
      const outline = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2;
      const shadow = /\d+px\s+\d+px\s+0px\s+[2-9]|0px 0px 0px [2-9]/.test(s.boxShadow);
      return { ok: el.matches(":focus-visible") && (outline || shadow), how: `${s.outlineStyle} ${s.outlineWidth} | ${s.boxShadow}` };
    });
    if (!ring.ok) faults.push(`${info.name}: no focus ring of 2px or more on a keyboard focus (${ring.how})`);
    await h.evaluate((el) => el.blur());
  }
  return faults;
}

module.exports = controlAudit;
