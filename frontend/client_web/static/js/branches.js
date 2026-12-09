/* Our branches: open/closed status from the hours, today's row, map <-> card highlight */
/* FILE: static/js/branches.js - loaded only on GET /branches (branches.html).
   Pairs with static/css/branches.css.
   No network calls. Data comes from the server-rendered page: each .branch card's data-hours
   attribute (JSON of hours from data/branches.json today, later the Backoffice / Inventory DB).
   BACKEND: hours format {mon..sun: ["HH:MM","HH:MM"] or null}. If the real DB sends another
   format, keep the template output the same or adapt status() here. */
(function () {
  "use strict";

  var DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  var NAMES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

  function minutes(hhmm) { var p = hhmm.split(":"); return +p[0] * 60 + +p[1]; }

  /* DESIGN: status texts ("Open · closes", "Closing soon", "Closed · opens") and the
     60-minute "Closing soon" threshold are set in status() below. */
  /* Status uses the visitor's clock (fine while all branches share one time zone) */
  function status(hours, now) {
    var day = DAYS[now.getDay()];
    var mins = now.getHours() * 60 + now.getMinutes();
    var today = hours[day];
    if (today && mins >= minutes(today[0]) && mins < minutes(today[1])) {
      var left = minutes(today[1]) - mins;
      return { open: true, soon: left <= 60, text: (left <= 60 ? "Closing soon · " : "Open · closes ") + today[1], today: today };
    }
    if (today && mins < minutes(today[0])) return { open: false, text: "Closed · opens " + today[0], today: today };
    for (var i = 1; i <= 7; i++) {
      var d = DAYS[(now.getDay() + i) % 7];
      if (hours[d]) return { open: false, text: "Closed · opens " + (i === 1 ? "tomorrow " : NAMES[d] + " ") + hours[d][0], today: today };
    }
    return { open: false, text: "Closed", today: today };
  }

  /* ===== SECTION: Update cards and pins - runs on load and every 60 s =====
     STATE (styled in branches.css): badge-success / badge-warning / badge-plain on [data-status],
     .is-open on .branch and .map-pin, .is-today on the matching hours row.
     Text is set with textContent (safe). DESIGN: refresh interval is 60 * 1000 below. */
  function update() {
    var now = new Date();
    var todayKey = DAYS[now.getDay()];
    document.querySelectorAll(".branch").forEach(function (card) {
      if (!card.dataset.hours) return;   /* no opening hours in the data yet: no status badge */
      var hours = JSON.parse(card.dataset.hours);
      var s = status(hours, now);
      var badge = card.querySelector("[data-status]");
      badge.textContent = s.text;
      badge.className = "badge branch-status " + (s.open ? (s.soon ? "badge-warning" : "badge-success") : "badge-plain");
      card.classList.toggle("is-open", s.open);

      card.querySelector("[data-today]").textContent = s.today
        ? "Today " + s.today[0] + " – " + s.today[1]
        : "Closed today";
      card.querySelectorAll("tr[data-day]").forEach(function (tr) {
        tr.classList.toggle("is-today", tr.dataset.day === todayKey);
      });

      var pin = document.querySelector('.map-pin[data-branch="' + card.dataset.branch + '"]');
      if (pin) pin.classList.toggle("is-open", s.open);
    });
  }
  update();
  setInterval(update, 60 * 1000);

  /* ===== SECTION: Card <-> pin highlight =====
     STATE: .is-hot on every [data-branch] element with the same id (card + map pin), styled in branches.css. */
  /* Hover or focus a card -> its pin lights up, and the other way round */
  function link(id, on) {
    document.querySelectorAll('[data-branch="' + id + '"]').forEach(function (n) { n.classList.toggle("is-hot", on); });
  }
  document.querySelectorAll("[data-branch]").forEach(function (n) {
    var id = n.dataset.branch;
    n.addEventListener("pointerenter", function () { link(id, true); });
    n.addEventListener("pointerleave", function () { link(id, false); });
    n.addEventListener("focusin", function () { link(id, true); });
    n.addEventListener("focusout", function () { link(id, false); });
  });

  /* ===== SECTION: Spotlight the selected branch =====
     Clicking a map pin (or opening /branches#<id>) selects that branch: its card and pin stand out,
     the other cards blur and fade. Click the same pin again, click a blurred card, or press Escape to change/clear.
     STATE: body.branch-focus + .is-selected on the card and pin (styled in branches.css). */
  function select(id) {
    document.querySelectorAll(".is-selected").forEach(function (n) { n.classList.remove("is-selected"); });
    var nodes = id ? document.querySelectorAll('[data-branch="' + id + '"]') : [];
    nodes.forEach(function (n) { n.classList.add("is-selected"); });
    document.body.classList.toggle("branch-focus", nodes.length > 0);
  }
  function clearSelection() {
    select(null);
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  }
  document.querySelectorAll(".map-pin").forEach(function (pin) {
    pin.addEventListener("click", function (e) {
      if (pin.classList.contains("is-selected")) { e.preventDefault(); clearSelection(); }
    });
  });
  document.querySelectorAll(".branch").forEach(function (card) {
    card.addEventListener("click", function (e) {
      if (!document.body.classList.contains("branch-focus") || card.classList.contains("is-selected")) return;
      if (e.target.closest("a, button, summary")) return;   // let links and the hours toggle work
      history.replaceState(null, "", "#" + card.id);
      select(card.dataset.branch);
    });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") clearSelection(); });
  window.addEventListener("hashchange", function () { select(location.hash.slice(1)); });
  if (location.hash) select(decodeURIComponent(location.hash.slice(1)));
})();