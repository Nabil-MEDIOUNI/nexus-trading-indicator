"use strict";
// The lock inside a rule's own process (tools/rule-child.js), beside node's --permission and --frozen-intrinsics. Node's
// permission model does not cover node:sqlite (a review, 2026-11-23), so once the kit has loaded nothing more of node's own
// is given out, and only files of the engine, the tools and the folders named may be loaded. The lock keeps its own copies
// of what it checks and pins its hooks: a rule cannot swap them back (the next review undid a lock that read them afresh).
const Module = require("module");
const path = require("path");

function lock(dirs = []) {
  const ok = [__dirname, path.join(__dirname, "..", "engine"), ...dirs].map((d) => path.resolve(d) + path.sep);
  const load = Module._load, resolve = Module._resolveFilename, isBuiltin = Module.isBuiltin;
  const guarded = function (request, parent, isMain) {
    if (typeof request !== "string" || isBuiltin(request)) throw new Error(`a rule may not load ${String(request)}`);
    const file = resolve.call(Module, request, parent, isMain);
    if (typeof file !== "string" || isBuiltin(file) || !ok.some((d) => file.startsWith(d))) throw new Error("a rule may not load a file outside its folder");
    return load.call(Module, file, parent, isMain);
  };
  const pin = (obj, key, value) => Object.defineProperty(obj, key, { value, writable: false, configurable: false, enumerable: false });
  pin(Module, "_load", guarded);
  pin(Module, "_resolveFilename", resolve);
  pin(Module, "isBuiltin", isBuiltin);
  for (const k of ["getBuiltinModule", "binding", "_linkedBinding", "dlopen"]) {
    try { pin(process, k, undefined); } catch (e) { /* already gone */ }
  }
}

module.exports = { lock };
