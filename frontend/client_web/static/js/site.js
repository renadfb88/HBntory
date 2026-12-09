/* Client Web: shared behaviour (mobile menu) */
/* FILE: static/js/site.js - loaded on every page by base.html (defer).
   Pairs with: base.html header (.nav-menu-btn, #nav-links) and static/css/site.css.
   No backend data and no network calls.
   STATE: setOpen() toggles .is-open on #nav-links and aria-expanded on the button (both styled in site.css). */
(function () {
  "use strict";
  var btn = document.querySelector(".nav-menu-btn");
  var menu = document.getElementById("nav-links");
  if (!btn || !menu) return;

  function setOpen(open) {
    btn.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
  }
  btn.addEventListener("click", function () { setOpen(btn.getAttribute("aria-expanded") !== "true"); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
  document.addEventListener("click", function (e) {
    if (!menu.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  });
  /* DESIGN: 821px must stay 1px above the mobile-menu breakpoint in site.css (@media max-width: 820px). */
  window.matchMedia("(min-width: 821px)").addEventListener("change", function () { setOpen(false); });
})();