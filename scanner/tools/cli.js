// Small shared helpers for the command line tools: validated flags, one place for errors and clean shutdown.

// flag(argv, "days", 700, { type: "int", min: 30, max: 2000 }). Types: int, number, string, list. Throws a clear Error on bad input.
function flag(argv, name, def, o = {}) {
  const i = argv.indexOf("--" + name);
  if (i < 0) return def;
  const raw = argv[i + 1];
  if (raw === undefined || raw.startsWith("--")) throw new Error(`--${name} needs a value`);
  const type = o.type || "string";
  if (type === "string") return raw;
  if (type === "list") {
    const list = raw.split(",").map((x) => x.trim()).filter(Boolean);
    if (!list.length) throw new Error(`--${name} needs at least one value`);
    if (o.allowed) for (const x of list) if (!o.allowed.includes(x)) throw new Error(`--${name}: unknown value "${x}". Allowed: ${o.allowed.join(", ")}`);
    return list;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || (type === "int" && !Number.isInteger(n))) throw new Error(`--${name} must be ${type === "int" ? "a whole number" : "a number"}, got "${raw}"`);
  if (o.min !== undefined && n < o.min) throw new Error(`--${name} must be at least ${o.min}, got ${n}`);
  if (o.max !== undefined && n > o.max) throw new Error(`--${name} must be at most ${o.max}, got ${n}`);
  return n;
}

// Runs a tool's main function: any error prints one clear line and exits 1, Ctrl+C and termination exit cleanly.
function run(main, { name = "tool" } = {}) {
  const verbose = process.argv.includes("--verbose");
  const fail = (e) => { console.error(`${name}: ${verbose && e && e.stack ? e.stack : (e && e.message) || e}`); process.exit(1); };
  process.on("unhandledRejection", fail);
  process.on("SIGINT", () => { console.error(`\n${name}: stopped`); process.exit(130); });
  process.on("SIGTERM", () => { console.error(`${name}: terminated`); process.exit(143); });
  return Promise.resolve().then(main).catch(fail);
}

module.exports = { flag, run };
