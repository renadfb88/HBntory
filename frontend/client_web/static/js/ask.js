/* ==========================================================================
   Ask page: chat with Hbot. Talks to POST /api/ask (docs/api-ask-contract.md).
   All server text is inserted with textContent, never as HTML.
   ========================================================================== */
/* FILE: static/js/ask.js - loaded only on GET /ask (ask.html), after bot.js.
   Pairs with: templates/ask.html (ids + <template> elements), static/css/ask.css, static/css/bot.css.
   Network: one call, POST /api/ask (see the API: note in ask() below). Response shape is in
   docs/api-ask-contract.md: status, answer, products[], plan, suggestions[], sources[].
   app.py forwards the question to the AI Query Service and adapts its {answer} reply to this JSON.
   SECURITY: keep using textContent / make() for server text; only static markup goes through
   innerHTML. Never put API text into innerHTML (XSS). */
(function () {
  "use strict";

  /* ===== SECTION: Setup - page elements (ids from ask.html), labels and moods ===== */
  var chat = document.getElementById("chat");
  var thread = document.getElementById("thread");
  var form = document.getElementById("ask-form");
  var input = document.getElementById("q");
  var send = document.getElementById("ask-send");
  var statusText = document.getElementById("bot-status");
  var hb = window.HBBot && HBBot.attach(document.getElementById("bot"));

  var busy = false;
  var typingTimer = null;

  /* DESIGN: STATUS_LABEL = text for stock status ok / low / out (API stock[].status).
     MOOD = bot face per API status (answered / not_found / unavailable / error). */
  var STATUS_LABEL = { ok: "In stock", low: "Low stock", out: "Out of stock" };
  var MOOD = { answered: "happy", not_found: "confused", unavailable: "offline", error: "confused" };

  function clone(id) { return document.getElementById(id).content.firstElementChild.cloneNode(true); }
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function scrollDown() {
    var last = thread.lastElementChild;
    if (last) last.scrollIntoView({ block: "end", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  /* STATE: .is-offline on #chat while the status text is "Offline" (ask.css). */
  function setStatus(text) {
    statusText.textContent = text;
    chat.classList.toggle("is-offline", text === "Offline");
  }

  /* ===== SECTION: Messages - user bubble and "thinking" bubble =====
     STATE: .rise-in = entry animation (ask.css). */
  /* ---------- Messages ---------- */
  function addUser(text) {
    var li = clone("tpl-user");
    li.querySelector(".bubble").textContent = text;
    li.classList.add("rise-in");
    thread.appendChild(li);
  }

  /* STATE: the mini bot gets data-state="thinking" and the box .answer-thinking while waiting. */
  function addThinking() {
    var li = clone("tpl-bot");
    li.querySelector(".bot").dataset.state = "thinking";
    var box = li.querySelector(".answer");
    box.classList.add("answer-thinking");
    var dots = make("span", "typing-dots");
    dots.innerHTML = "<span></span><span></span><span></span>";   // static markup, no user data
    box.appendChild(dots);
    box.appendChild(make("span", "sr-only", "Hbot is checking the stock…"));
    li.classList.add("rise-in");
    thread.appendChild(li);
    return li;
  }

  /* ===== SECTION: Product card - one per API products[] item =====
     API fields: sku, name, category, stock[] {branch_id, branch, qty, status},
     optional description, price, currency, image (only http/https URLs are used).
     STATE: badge-danger / badge-warning / badge-success on .product-badge; .stockbar gets
     .is-low / .is-empty and CSS var --value (0-100, animated fill). All in ask.css.
     DESIGN: bar scale is max(20, highest qty), so small stock never looks full.
     Branch names link to /branches#<branch_id> (must match ids in branches.json / DB). */
  function productCard(p) {
    var card = clone("tpl-product");
    card.querySelector(".product-sku").textContent = p.sku || "";
    card.querySelector(".product-name").textContent = p.name || "";
    card.querySelector(".product-cat").textContent = p.category || "";

    var rows = Array.isArray(p.stock) ? p.stock : [];
    var inStock = rows.filter(function (r) { return r.qty > 0; }).length;
    var badge = card.querySelector(".product-badge");
    if (inStock === 0) { badge.classList.add("badge-danger"); badge.textContent = "Out of stock"; }
    else if (rows.length === 1) {
      var only = rows[0];
      badge.classList.add(only.status === "low" ? "badge-warning" : "badge-success");
      badge.textContent = STATUS_LABEL[only.status] || "In stock";
    } else {
      badge.classList.add("badge-success");
      badge.textContent = "At " + inStock + " of " + rows.length + " branches";
    }

    // Product details (only when the answer is about one product's details)
    if (p.description || p.price != null || p.image) {
      var det = make("div", "product-details");
      if (p.image && /^https?:\/\//i.test(p.image)) {
        var img = document.createElement("img");
        img.className = "product-img"; img.alt = ""; img.loading = "lazy"; img.src = p.image;
        det.appendChild(img);
      }
      var txt = make("div", "product-details-text");
      if (p.description) txt.appendChild(make("p", "product-desc", p.description));
      if (p.price != null && !isNaN(Number(p.price))) {
        txt.appendChild(make("p", "product-price", Number(p.price).toFixed(2) + (p.currency ? " " + p.currency : "")));
      }
      det.appendChild(txt);
      card.querySelector(".product-head").after(det);
    }

    var max = Math.max(20, Math.max.apply(null, rows.map(function (r) { return r.qty || 0; }).concat(0)));
    var list = card.querySelector(".product-stock");
    rows.forEach(function (r) {
      var li = make("li", "stock-row");
      var name = make("a", "stock-row-name", r.branch);
      name.href = "/branches#" + encodeURIComponent(r.branch_id || "");
      var bar = make("span", "stockbar" + (r.status === "low" ? " is-low" : r.status === "out" ? " is-empty" : ""));
      bar.style.setProperty("--value", "0");
      bar.setAttribute("role", "img");
      bar.setAttribute("aria-label", (STATUS_LABEL[r.status] || "") + ": " + r.qty + " units at " + r.branch);
      var pct = Math.round(Math.min(100, (r.qty || 0) / max * 100));
      requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.setProperty("--value", String(pct)); }); });
      var qty = make("span", "stock-row-qty", r.qty === 0 ? "0" : String(r.qty));
      li.append(name, bar, qty);
      list.appendChild(li);
    });
    return card;
  }

  /* ===== SECTION: Plan card - API "plan" object (which branches to visit) =====
     API fields: plan.items[] {sku, name, qty}; plan.options[] {complete,
     branches[] {branch_id, branch, items[] {sku, qty}}, missing[] {sku, name, short}}.
     DESIGN: shows up to 2 options; the first gets .is-best (ask.css). Badge and label copy is below. */
  /* "Which branch(es) should I visit?" -> a route-like card */
  function planCard(plan) {
    var names = {};
    (plan.items || []).forEach(function (it) { names[it.sku] = it.name || it.sku; });
    var opts = Array.isArray(plan.options) ? plan.options : [];
    var wrap = make("div", "plan");
    opts.slice(0, 2).forEach(function (opt, i) {
      var card = make("article", "plan-option" + (i === 0 ? " is-best" : ""));
      var head = make("header", "plan-head");
      head.appendChild(make("span", "label", i === 0 ? "Best route" : "Also works"));
      var stops = Array.isArray(opt.branches) ? opt.branches : [];
      head.appendChild(make("span", "badge " + (opt.complete ? "badge-success" : "badge-warning"),
        opt.complete ? (stops.length === 1 ? "Everything in one stop" : stops.length + " stops, everything covered") : "Partly available"));
      card.appendChild(head);

      var ol = make("ol", "plan-stops");
      stops.forEach(function (stop, n) {
        var li = make("li", "plan-stop");
        li.appendChild(make("span", "plan-num", String(n + 1)));
        var body = make("div", "plan-body");
        var a = make("a", "plan-branch", stop.branch);
        a.href = "/branches#" + encodeURIComponent(stop.branch_id || "");
        body.appendChild(a);
        var ul = make("ul", "plan-items");
        (stop.items || []).forEach(function (it) {
          var row = make("li");
          row.appendChild(make("span", "plan-qty", it.qty + "×"));
          row.appendChild(document.createTextNode(" " + (names[it.sku] || it.sku)));
          ul.appendChild(row);
        });
        body.appendChild(ul);
        li.appendChild(body);
        ol.appendChild(li);
      });
      card.appendChild(ol);

      if (opt.missing && opt.missing.length) {
        var miss = make("p", "plan-missing");
        miss.textContent = "Not enough anywhere on this route: " + opt.missing.map(function (m) {
          return (m.name || m.sku) + " (short by " + m.short + ")";
        }).join(", ");
        card.appendChild(miss);
      }
      wrap.appendChild(card);
    });
    return wrap;
  }

  /* ===== SECTION: Fill an answer - turns one API response into the bot message =====
     STATE: mini bot data-state = mood; box class "answer answer-<status>" (answered, not_found,
     unavailable, error, or "network" = fetch failed in the browser). Styled in ask.css / bot.css.
     DESIGN: max 3 products and 3 suggestion chips; "Try again" only for unavailable / network.
     Order in the bubble: answer text, plan, products, retry, sources ("Based on"), suggestions. */
  function fillAnswer(li, data, question) {
    var mood = data.status === "network" ? "offline" : (MOOD[data.status] || "happy");
    li.querySelector(".bot").dataset.state = mood;
    var box = li.querySelector(".answer");
    box.className = "answer answer-" + (data.status || "answered");
    box.textContent = "";

    box.appendChild(make("p", "answer-text", data.answer || "Sorry, I don't have an answer for that."));

    if (data.plan && Array.isArray(data.plan.options) && data.plan.options.length) box.appendChild(planCard(data.plan));
    (data.products || []).slice(0, 3).forEach(function (p) { box.appendChild(productCard(p)); });

    if (data.status === "unavailable" || data.status === "network") {
      var retry = make("button", "btn btn-sm btn-inverse answer-retry", "Try again");
      retry.type = "button";
      retry.addEventListener("click", function () { ask(question); });
      box.appendChild(retry);
    }

    if (data.sources && data.sources.length) {
      var src = make("div", "sources");
      src.appendChild(make("span", "label", "Based on"));
      data.sources.forEach(function (s) { src.appendChild(make("span", "source", s)); });
      box.appendChild(src);
    }

    if (data.suggestions && data.suggestions.length) {
      var sug = make("div", "answer-suggestions");
      data.suggestions.slice(0, 3).forEach(function (s) {
        var chip = make("button", "chip", s);
        chip.type = "button";
        chip.dataset.ask = s;
        chip.title = s;   // full text when the chip is cut short
        sug.appendChild(chip);
      });
      box.appendChild(sug);
    }
  }

  /* ===== SECTION: Asking - one question at a time (busy flag disables the Ask button) ===== */
  /* ---------- Asking ---------- */
  function ask(question) {
    question = (question || "").trim().slice(0, 300);
    if (!question || busy) return;
    busy = true;
    send.disabled = true;
    chat.classList.add("has-messages");

    addUser(question);
    var pending = addThinking();
    scrollDown();
    if (hb) hb.set("thinking");
    setStatus("Checking stock…");

    /* API: POST /api/ask  (Client Web app.py, contract in docs/api-ask-contract.md)
       Request:  JSON {"question": "<1-300 chars>"}. No history, no session id.
       Response: JSON {status, answer, products[], plan?, suggestions[], sources[]}.
         HTTP 200 answered / not_found, 400 error (empty question), 503 unavailable
         (app.py sends 503 itself if the AI Service does not reply within 25 s).
       The HTTP code is not checked: the UI reacts to data.status only.
       Errors: body not JSON -> treated as "unavailable"; fetch fails (no network) -> status "network".
       UI per status: answered -> happy bot; not_found / error -> confused bot;
         unavailable / network -> offline bot, "Offline" status, Try again button, back to idle after 6 s.
       No client-side timeout: it waits for the server (which gives up after 25 s). */
    fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: question })
    })
      .then(function (res) {
        return res.json().catch(function () { return { status: "unavailable" }; });
      })
      .catch(function () {
        return { status: "network", answer: "I can't reach the server. Check your connection and try again." };
      })
      .then(function (data) {
        if (data.status === "unavailable" && !data.answer) data.answer = "I'm offline right now. Please try again in a minute.";
        fillAnswer(pending, data, question);
        /* DESIGN: happy / error face shows for 4 s; offline stays until the 6 s reset below. */
        var mood = data.status === "network" ? "offline" : (MOOD[data.status] || "happy");
        if (hb) hb.set(mood, mood === "offline" ? 0 : 4000);
        setStatus(mood === "offline" ? "Offline" : "Online");
        if (mood === "offline") setTimeout(function () { if (hb && hb.state === "offline") { hb.set("idle"); setStatus("Online"); } }, 6000);
        scrollDown();
      })
      .finally(function () {
        busy = false;
        send.disabled = false;
        input.focus({ preventScroll: true });
      });
  }

  /* ===== SECTION: Inputs - form submit, chips, typing, poke, new chat, "/" shortcut ===== */
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value;
    input.value = "";
    ask(q);
  });

  /* data-ask comes from the ask.html starter chips and from API suggestions[] (set as data, not HTML). */
  /* Any [data-ask] chip (starters and suggestions) asks its question */
  document.addEventListener("click", function (e) {
    var chip = e.target.closest("[data-ask]");
    if (chip) ask(chip.dataset.ask);
  });

  /* STATE: bot goes "listening" while typing, back to idle after 1.4 s (DESIGN: timing below). */
  /* The bot watches you type */
  input.addEventListener("input", function () {
    if (!hb || busy) return;
    if (hb.state === "idle" || hb.state === "listening") hb.set("listening");
    clearTimeout(typingTimer);
    typingTimer = setTimeout(function () { if (hb.state === "listening") hb.set("idle"); }, 1400);
  });
  input.addEventListener("blur", function () { if (hb && hb.state === "listening") hb.set("idle"); });

  /* New chat */
  document.getElementById("chat-new").addEventListener("click", function () {
    thread.textContent = "";
    chat.classList.remove("has-messages");
    if (hb) hb.set("idle");
    setStatus("Online");
    input.focus();
  });

  /* "/" focuses the box from anywhere */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) return;
    e.preventDefault();
    input.focus();
  });

  /* BACKEND: ?q= comes from the branches.html "Ask what's in stock here" links.
     It is removed from the address bar, then asked like a typed question. */
  /* /ask?q=... asks straight away (used by the branches page) */
  var preset = new URLSearchParams(location.search).get("q");
  if (preset) {
    history.replaceState(null, "", location.pathname);
    ask(preset);
  } else {
    input.focus({ preventScroll: true });
  }
})();