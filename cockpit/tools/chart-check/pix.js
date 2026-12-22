"use strict";
// What is on the screen: the colour of the picture where a level, a gap or a session line must be.
module.exports = async function pixels(p) {
  const shot = (await p.screenshot()).toString("base64");
  return p.evaluate(async (b64) => {
    const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode();
    const cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; const g = cv.getContext("2d"); g.drawImage(im, 0, 0);
    const c = ChartView.chart, s = c.state, boxes = [...document.querySelectorAll("canvas")].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 300 && r.height > 300).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const last = c.bars[c.bars.length - 1].time, step = c.bars[c.bars.length - 1].time - c.bars[c.bars.length - 2].time, out = [];
    const x0 = c.xOf(last), x1 = c.xOf(last - step);
    const dark = (px, py) => { if (px < 0 || py < 1) return null; const d = g.getImageData(Math.round(px) - 3, Math.round(py) - 2, 7, 5).data; let m = 255; for (let i = 0; i < d.length; i += 4) m = Math.min(m, (d[i] + d[i + 1] + d[i + 2]) / 3); return m; };
    const bg = 246;
    for (const l of s.overlay.levels || []) { const y = c.yOfPrice(l.y); if (y == null || y < 5 || y > c.mainPaneHeight() - 5) continue; const x = x0 + (x0 - x1) * 9; out.push({ what: "level " + l.text + " " + l.y, x, y, min: dark(boxes.left + x, boxes.top + y), bg }); }
    for (const l of s.liqHtf || []) { const y = c.yOfPrice(l.price); if (y == null || y < 5 || y > c.mainPaneHeight() - 5) continue; const x = x0 + (x0 - x1) * 1.5; out.push({ what: "level " + l.name + " " + l.price, x, y, min: dark(boxes.left + x, boxes.top + y), bg }); }
    for (const l of s.fvgs || []) for (const v of [l.top, l.bottom]) { const y = c.yOfPrice(v); if (y == null || y < 5 || y > c.mainPaneHeight() - 5) continue; let m = 255; for (let k = 2; k < 14; k++) m = Math.min(m, dark(boxes.left + x0 + (x0 - x1) * k, boxes.top + y)); out.push({ what: "gap edge " + l.name + " " + v, y, min: m, bg }); }
    return { out, rect: [boxes.left, boxes.top, boxes.width, boxes.height], x0, x1 };
  }, shot);
};
