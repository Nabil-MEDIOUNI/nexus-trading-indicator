// The trading styles of the Cockpit (docs/styles/design.md): Sprint, Session and Swing, one profile each in
// cockpit/styles/styles.json. The twin of server/styles.py: the page gets the file from the server (/styles.json), the tools
// read it from disk. A record without a style is a Session one (everything before the styles).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusStyles = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // from(data) gives the reader of a loaded styles.json
  function from(data) {
    const keys = () => Object.keys(data.styles);
    const styleOf = (record) => { const s = record && record.style; return s && data.styles[s] ? s : data.default; };
    const profile = (key) => data.styles[data.styles[key] ? key : data.default];
    return { keys, styleOf, profile, data };
  }
  // on disk, for the tools and the tests
  function load(file) {
    const fs = require("fs"), path = require("path");
    return from(JSON.parse(fs.readFileSync(file || path.join(__dirname, "..", "styles", "styles.json"), "utf8")));
  }
  return { from, load };
});
