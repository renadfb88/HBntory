/* ==========================================================================
   Hbot controller: eyes follow the pointer, random blinks, and moods.
   Usage:  var hb = HBBot.attach(element);
           hb.set("thinking");          // stays until changed
           hb.set("happy", 1800);       // returns to "idle" after 1.8s
           hb.poke();
   ========================================================================== */
/* FILE: static/js/bot.js - Hbot face controller (window.HBBot).
   Used on GET /ask (ask.html, driven by ask.js) and GET /about (about.html inline script).
   Markup comes from templates/_bot.html; all looks and moods are in static/css/bot.css.
   No backend data and no network calls.
   STATE: data-state on .bot = idle | listening | thinking | happy | confused | offline;
   classes .is-blinking and .is-poked; CSS vars --look-x / --look-y (eye position). */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function attach(el) {
    if (!el) return null;
    var state = el.dataset.state || "idle";
    var resetTimer = null, blinkTimer = null, frame = null;

    /* STATE: set() writes data-state on the bot element; bot.css styles each mood.
       ms = go back to "idle" after that many milliseconds (0 or none = stay). */
    function set(next, ms) {
      clearTimeout(resetTimer);
      state = next;
      el.dataset.state = next;
      if (ms) resetTimer = setTimeout(function () { set("idle"); }, ms);
    }

    /* DESIGN: 260 = distance in px for full eye reach; 0.09em / 0.06em = max eye shift x / y. */
    /* Eyes look toward the pointer (only while idle or listening) */
    function look(x, y) {
      var r = el.getBoundingClientRect();
      var dx = x - (r.left + r.width / 2);
      var dy = y - (r.top + r.height / 2);
      var dist = Math.max(1, Math.hypot(dx, dy));
      var reach = Math.min(1, dist / 260);        // looks further the further you are
      el.style.setProperty("--look-x", (dx / dist * reach * 0.09).toFixed(3) + "em");
      el.style.setProperty("--look-y", (dy / dist * reach * 0.06).toFixed(3) + "em");
    }
    function center() {
      el.style.setProperty("--look-x", "0em");
      el.style.setProperty("--look-y", "0em");
    }

    window.addEventListener("pointermove", function (e) {
      if (frame) return;
      frame = requestAnimationFrame(function () {
        frame = null;
        if (state === "idle" || state === "listening") look(e.clientX, e.clientY);
      });
    });
    document.addEventListener("pointerleave", center);

    /* Look at whatever gets keyboard focus (e.g. a chip you tabbed to) */
    document.addEventListener("focusin", function (e) {
      if (state !== "idle" || !e.target.getBoundingClientRect) return;
      var r = e.target.getBoundingClientRect();
      look(r.left + r.width / 2, r.top + r.height / 2);
    });

    /* STATE: .is-blinking (bot.css). DESIGN: blink 130ms, double blink 20% of the time,
       next blink every 2.2-6.4 s, first one after 1.5 s. No blinking with reduced motion. */
    /* Random blinks, sometimes a double blink */
    function blink() {
      if (state !== "offline" && state !== "happy" && !document.hidden) {
        el.classList.add("is-blinking");
        setTimeout(function () { el.classList.remove("is-blinking"); }, 130);
        if (Math.random() < 0.2) {
          setTimeout(function () {
            el.classList.add("is-blinking");
            setTimeout(function () { el.classList.remove("is-blinking"); }, 120);
          }, 260);
        }
      }
      blinkTimer = setTimeout(blink, 2200 + Math.random() * 4200);
    }
    if (!reduceMotion) blinkTimer = setTimeout(blink, 1500);

    /* STATE: .is-poked for 450ms (bounce in bot.css), then a 1.2 s "happy" mood. DESIGN: both timings here. */
    function poke() {
      el.classList.remove("is-poked");
      void el.offsetWidth;                         // restart the animation
      el.classList.add("is-poked");
      setTimeout(function () { el.classList.remove("is-poked"); }, 450);
      if (state === "idle" || state === "listening" || state === "happy") set("happy", 1200);
    }

    /* Public API used by ask.js and about.html: set(state, ms), poke(), state, lookAt(node). */
    return {
      set: set,
      poke: poke,
      get state() { return state; },
      lookAt: function (node) {
        var r = node.getBoundingClientRect();
        look(r.left + r.width / 2, r.top + r.height / 2);
      }
    };
  }

  window.HBBot = { attach: attach };
})();