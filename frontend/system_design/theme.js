/* ==========================================================================
   HBntory — Theme switcher
   Load in <head> WITHOUT defer/async so the saved theme applies before
   the first paint (no light/dark flash).

   - No saved choice  -> follows the OS (prefers-color-scheme)
   - Saved choice     -> <html data-theme="light|dark">
   - Any element with [data-theme-toggle] becomes a toggle button.
   ========================================================================== */
// FILE GUIDE (theme.js)
// What: light/dark switch for both apps and the styleguide.
// Who loads it: client_web/templates/base.html and the backoffice layout, as /ds/theme.js, and styleguide.html.
// LOAD ORDER: a plain <script> in <head>, BEFORE the CSS and WITHOUT defer/async, so the saved theme is set
// before first paint. Do not move it to the end of <body> or add defer.
// STATE it controls: data-theme="light"|"dark" on <html>. tokens.css switches color-scheme from it, and every
// light-dark() token follows. components.css .theme-toggle swaps the sun/moon icon from it.
// Public API: window.hbTheme.current(), .set("light"|"dark"), .toggle(). Fires a "themechange" event on document.
// A designer does not need to edit this file to restyle; only the toggle markup and icons live in templates.
(function () {
  // localStorage key that remembers the user's choice. Changing it resets everyone to the OS default.
  var KEY = "hbntory-theme";
  var root = document.documentElement;
  var media = window.matchMedia("(prefers-color-scheme: dark)");

  function read() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function write(value) {
    try { localStorage.setItem(KEY, value); } catch (e) { /* private mode: ignore */ }
  }
  function current() {
    var forced = root.getAttribute("data-theme");
    if (forced === "light" || forced === "dark") return forced;
    return media.matches ? "dark" : "light";
  }
  // A11Y: keeps the toggle's aria-label/title in sync ("Switch to light/dark mode"). Icon-only buttons need this label.
  function syncToggles() {
    var theme = current();
    var label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    document.querySelectorAll("[data-theme-toggle]").forEach(function (el) {
      el.setAttribute("aria-label", label);
      el.setAttribute("title", label);
    });
  }

  var saved = read();
  if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);

  window.hbTheme = {
    current: current,
    set: function (theme) {
      root.setAttribute("data-theme", theme);
      write(theme);
      syncToggles();
      document.dispatchEvent(new CustomEvent("themechange", { detail: theme }));
    },
    toggle: function () {
      this.set(current() === "dark" ? "light" : "dark");
    }
  };

  // Any element with the data-theme-toggle attribute acts as the toggle button (no extra JS needed).
  document.addEventListener("click", function (event) {
    if (event.target.closest("[data-theme-toggle]")) window.hbTheme.toggle();
  });
  document.addEventListener("DOMContentLoaded", syncToggles);
  media.addEventListener("change", syncToggles);
})();
