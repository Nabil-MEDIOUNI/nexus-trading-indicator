"use strict";
// The lock a rule module runs under, beside node's --permission (server/system_rules.py, fenced). Node's permission model
// does not cover node:sqlite: with read access only, a rule could still create and write a database anywhere (a review,
// 2026-11-23). So once the trusted code has loaded, nothing more of node's own is given out, and only files of the engine,
// the tools and the folders named may be loaded. A text check alone is not enough: names can be built from strings.
const Module = require("module");
const path = require("path");

function lock(dirs = []) {
  const ok = [__dirname, path.join(__dirname, "..", "engine"), ...dirs].map((d) => path.resolve(d) + path.sep);
  const load = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Module.isBuiltin(request)) throw new Error(`a rule may not load ${request}`);
    const file = Module._resolveFilename(request, parent, isMain);
    if (!ok.some((d) => file.startsWith(d))) throw new Error("a rule may not load a file outside its folder");
    return load.call(this, request, parent, isMain);
  };
  for (const k of ["getBuiltinModule", "binding", "_linkedBinding", "dlopen"]) {
    try { Object.defineProperty(process, k, { value: undefined, configurable: false, writable: false }); } catch (e) { /* already gone */ }
  }
}

module.exports = { lock };
