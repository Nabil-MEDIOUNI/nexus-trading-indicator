#!/usr/bin/env node
"use strict";
// Production bundle: node cockpit/tools/build.js   (npm run build)
//
// The app is plain scripts that share globals, so nothing is turned into modules. The script tags between
// `<!-- scripts:start -->` and `<!-- scripts:end -->` in cockpit/web/index.html are joined in order, minified with esbuild
// (transform only, top level names stay global) and written to cockpit/dist/app.<hash>.js. The stylesheets the page links
// (style.css and the style-*.css after it) are joined in that order, so the cascade stays as it is, minified the same way
// and written as one file. dist/index.html points at the two hashed files, which the server caches for a year. Brotli and
// gzip copies are written next to each text file, the server sends them as they are.
//
// Serve it with: python cockpit/server/server.py 1111 --prod   (npm start)

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");

const COCKPIT = path.resolve(__dirname, "..");
const WEB = path.join(COCKPIT, "web");
const DIST = path.join(COCKPIT, "dist");
const KEEP_OUT = new Set(["dev-reload.js"]); // hot reload is a development tool

const kb = (n) => (n / 1024).toFixed(1) + " KB";
const hash = (text) => crypto.createHash("sha256").update(text).digest("hex").slice(0, 8);
// The page loads engine scripts as engine/<file> (served from cockpit/engine) and everything else from cockpit/web.
const source = (file) => ((file = file.replace(/^\//, "")), file.startsWith("engine/") ? path.join(COCKPIT, file) : path.join(WEB, file)); // index.html roots its files at /
const read = (file) => fs.readFileSync(source(file), "utf8");

function fail(message) {
  console.error("build failed: " + message);
  process.exit(1);
}

function loadEsbuild() {
  try {
    return require("esbuild");
  } catch (err) {
    return fail("esbuild is not installed. Run npm install first. (" + err.code + ")");
  }
}

// The external scripts in the order the page loads them.
function scriptList(html) {
  const region = html.match(/<!--\s*scripts:start[^>]*-->([\s\S]*?)<!--\s*scripts:end\s*-->/);
  const scope = region ? region[1] : html;
  const files = [];
  for (const m of scope.matchAll(/<script\s+src="([^"]+)"[^>]*><\/script>/g)) {
    const file = m[1].split("?")[0];
    if (KEEP_OUT.has(file)) continue;
    if (!fs.existsSync(source(file))) fail(`index.html loads ${file}, but the file does not exist.`);
    files.push(file);
  }
  if (!files.length) fail("no script tags found in index.html.");
  return { region: region ? region[0] : null, files };
}

// The stylesheets in the order the page links them: a later one overrides an earlier one, so the order is kept.
const STYLE_LINK = /<link rel="stylesheet" href="\/?(style[\w-]*\.css)[^"]*">(\r?\n)?/g;
function styleList(html) {
  const files = [...html.matchAll(STYLE_LINK)].map((m) => m[1]);
  if (!files.length) fail("no stylesheet link found in index.html.");
  for (const file of files) if (!fs.existsSync(source(file))) fail(`index.html links ${file}, but the file does not exist.`);
  return files;
}

function tidyHtml(html) {
  return html
    .replace(/<!--(?!\[)[\s\S]*?-->/g, "") // comments (the icon licence stays in the source file)
    .replace(/^[ \t]+/gm, "")
    .replace(/\n{2,}/g, "\n");
}

function writeCompressed(file) {
  const raw = fs.readFileSync(file);
  fs.writeFileSync(file + ".gz", zlib.gzipSync(raw, { level: 9 }));
  fs.writeFileSync(
    file + ".br",
    zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }),
  );
  return { raw: raw.length, gz: fs.statSync(file + ".gz").size, br: fs.statSync(file + ".br").size };
}

async function main() {
  if (process.argv.includes("--help")) {
    console.log("Usage: node cockpit/tools/build.js\nWrites the minified production bundle to cockpit/dist/.");
    return;
  }
  const esbuild = loadEsbuild();
  const started = performance.now();
  const html = read("index.html");
  const { region, files } = scriptList(html);

  const joined = files.map((f) => `/* ${f} */\n${read(f)}`).join("\n;\n");
  const js = (await esbuild.transform(joined, { minify: true, target: "es2020", legalComments: "none", charset: "utf8" })).code;
  const styles = styleList(html);
  const css = (await esbuild.transform(styles.map(read).join(""), { loader: "css", minify: true, target: "es2020", legalComments: "none" })).code;
  const jsName = `app.${hash(js)}.js`, cssName = `style.${hash(css)}.css`;

  let first = true; // the first stylesheet link becomes the bundle's, the others leave with their line
  let page = html
    .replace(STYLE_LINK, (link, file, end) => (first ? ((first = false), `<link rel="preload" href="/${jsName}" as="script">\n<link rel="stylesheet" href="/${cssName}">${end || ""}`) : ""))
    .replace(/<script\s+src="\/?dev-reload\.js"[^>]*><\/script>\s*/, "");
  page = region ? page.replace(region, `<script src="/${jsName}" defer></script>`) : page;
  if (!page.includes(jsName) || !page.includes(cssName)) fail("could not rewrite index.html (the stylesheet link or the script region changed shape).");
  page = tidyHtml(page);

  if (path.basename(DIST) !== "dist") fail("refusing to clean " + DIST);
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  fs.writeFileSync(path.join(DIST, jsName), js);
  fs.writeFileSync(path.join(DIST, cssName), css);
  fs.writeFileSync(path.join(DIST, "index.html"), page);
  fs.cpSync(path.join(WEB, "fonts"), path.join(DIST, "fonts"), { recursive: true });
  if (fs.existsSync(path.join(WEB, "img"))) fs.cpSync(path.join(WEB, "img"), path.join(DIST, "img"), { recursive: true }); // the pictures of How it works, gone since Help has none
  // the installed app (round 6): the manifest and the icons as they are, the offline page and the service worker with the
  // bundled stylesheet's name, the worker's cache named after it so a new build drops the copies of before
  for (const f of ["manifest.json", "icon.svg", "icon-maskable.svg"]) fs.copyFileSync(path.join(WEB, f), path.join(DIST, f));
  const offline = read("offline.html").replace('href="/style.css"', `href="/${cssName}"`);
  const sw = read("sw.js").replace('"/style.css"', `"/${cssName}"`).replace(/const VERSION = "[^"]+"/, `const VERSION = "nexus-offline-${hash(cssName + offline)}"`);
  if (!offline.includes(cssName) || !sw.includes(cssName)) fail("could not rewrite offline.html or sw.js (the stylesheet's name changed shape).");
  fs.writeFileSync(path.join(DIST, "offline.html"), offline);
  fs.writeFileSync(path.join(DIST, "sw.js"), sw);

  const rows = [];
  for (const name of [jsName, cssName, "index.html"]) {
    const file = path.join(DIST, name);
    if (!fs.existsSync(file)) continue;
    const s = writeCompressed(file);
    rows.push(`${name.padEnd(22)} ${kb(s.raw).padStart(9)}  gzip ${kb(s.gz).padStart(8)}  brotli ${kb(s.br).padStart(8)}`);
  }
  const before = [...files, ...styles].reduce((n, f) => n + fs.statSync(source(f)).size, 0);
  console.log(rows.join("\n"));
  console.log(`\n${files.length} scripts and ${styles.length} stylesheets, ${kb(before)} of source, built in ${Math.round(performance.now() - started)} ms -> ${path.relative(process.cwd(), DIST)}`);
}

process.on("unhandledRejection", (err) => fail(String((err && err.stack) || err)));
main().catch((err) => fail(String((err && err.message) || err)));
