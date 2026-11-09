// A small markdown renderer for the research pages (D143, 10.10): headings, paragraphs, bullet and numbered lists, tables, bold,
// code spans and fenced code, links. The text is escaped first, so a file can never bring markup into the page. What it does
// not know it shows as a paragraph. Each piece of text passes plainText (D105: no dash as punctuation and no semicolon on any
// page), after the markdown marks are read, so a list's dash and a table's rule stay what they are.
const NexusMarkdown = (function () {
  const plain = (s) => (window.NexusText ? NexusText.plainText(s) : s);
  const esc = (s) => plain(String(s == null ? "" : s)).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // the inline marks on an escaped line: code, bold, links
  function inline(s) {
    return s
      .replace(/`([^`]+)`/g, (m, c) => `<code>${c}</code>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*|[\w./-]+\.md[^)\s]*)\)/g, (m, t, h) => `<a href="${h}"${/^https?:/.test(h) ? ' target="_blank" rel="noopener noreferrer"' : ""}>${t}</a>`);
  }
  function render(text) {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n"), out = [];
    let i = 0;
    const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    while (i < lines.length) {
      const raw = lines[i], line = esc(raw);
      if (/^\s*$/.test(raw)) { i++; continue; }
      if (/^```/.test(raw)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(esc(lines[i++])); i++; out.push(`<pre><code>${buf.join("\n")}</code></pre>`); continue; }
      const h = /^(#{1,6})\s+(.*)$/.exec(raw);
      // a file's "# title" is an h2 with the h1's look: the page has one h1, the app's name in the top bar
      if (h) { const t = inline(esc(h[2])), n = h[1].length; out.push(n === 1 ? `<h2 class="md-top" id="${slug(t)}">${t}</h2>` : `<h${n} id="${slug(t)}">${t}</h${n}>`); i++; continue; }
      if (/^\|/.test(raw)) {
        const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
        const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => inline(esc(c.trim())));
        const head = cells(rows[0]), body = rows.slice(/^\|\s*:?-+/.test(rows[1] || "") ? 2 : 1).map(cells);
        out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
        continue;
      }
      const li = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(raw);
      if (li) {
        const ordered = /\d/.test(li[2]), items = [];
        while (i < lines.length) {
          const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
          if (m && /\d/.test(m[2]) === ordered) { items.push(esc(m[3])); i++; }
          else if (/^\s{2,}\S/.test(lines[i] || "") && items.length) { items[items.length - 1] += " " + esc(lines[i].trim()); i++; } // a wrapped item
          else break;
        }
        out.push(`<${ordered ? "ol" : "ul"}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
        continue;
      }
      // a paragraph runs to the next blank line
      const buf = [line]; i++;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,6}\s|\||```|\s*([-*]|\d+\.)\s)/.test(lines[i])) buf.push(esc(lines[i++]));
      out.push(`<p>${inline(buf.join(" "))}</p>`);
    }
    return out.join("\n");
  }
  // the headings of a text, for a table of contents
  const headings = (text) => String(text || "").split("\n").map((l) => /^(#{1,3})\s+(.*)$/.exec(l)).filter(Boolean).map((m) => ({ level: m[1].length, text: m[2] }));
  return { render, headings, esc };
})();
window.NexusMarkdown = NexusMarkdown;
