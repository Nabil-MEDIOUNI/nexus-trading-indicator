// The Cockpit as an installed app (manifest.json, sw.js): the service worker that shows the offline page, and Safari's home
// screen icon. Safari takes no SVG for that icon, so the page draws the app's SVG icon into a PNG here, in the browser: no
// picture file is kept in the repo (the trader's rule) and the server needs no new route.
(function () {
  if ("serviceWorker" in navigator && window.isSecureContext) {
    addEventListener("load", () => { navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* no worker: the app works the same, only without the offline page */ }); });
  }
  if (!/Apple/.test(navigator.vendor || "")) return;
  const link = document.querySelector('link[rel="apple-touch-icon"]');
  if (!link) return;
  const img = new Image();
  img.onload = () => {
    try {
      const px = 180, c = document.createElement("canvas"); c.width = c.height = px;
      const g = c.getContext("2d"); g.fillStyle = "#0b5cad"; g.fillRect(0, 0, px, px); // the home screen rounds the corners itself
      g.drawImage(img, 0, 0, px, px);
      link.href = c.toDataURL("image/png");
    } catch (e) { /* the SVG link stays, Safari then shows a picture of the page */ }
  };
  img.src = "/icon-maskable.svg";
})();
