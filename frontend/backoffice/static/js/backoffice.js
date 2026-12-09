/* ==========================================================================
   HBntory Backoffice: page behaviour + data loading
   ==========================================================================
   FILE: frontend/backoffice/static/js/backoffice.js - loaded (deferred) on every page by base.html.

   The backend (backend/backoffice/routes.py) is a JSON API under /api. The HTML pages
   (page routes listed in docs/FRONTEND.md) are empty shells; this file fills them:
     - reads with fetch(GET /api/...)
     - writes with fetch(POST /api/..., JSON body) + header X-CSRFToken (Flask-WTF CSRFProtect)
   API replies look like {success: bool, message: string, data: any}.
   If the session has expired, the API redirects to /auth/login; we then reload that page.

   SECURITY: everything from the API is put on the page with textContent (never innerHTML).
   Each page is picked by its [data-page] attribute (see the template's header comment).
   ========================================================================== */
(function () {
  "use strict";

  var CSRF = (document.querySelector('meta[name="csrf-token"]') || {}).content || "";

  /* ===== SECTION: small helpers ===== */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmtNum(n) { return Number(n || 0).toLocaleString("en-US"); }
  /* "3 min ago" style dates. The backend sends ISO dates without a time zone (SQLite CURRENT_TIMESTAMP = UTC). */
  function ago(iso) {
    if (!iso) return "–";
    var d = new Date(/[zZ+]/.test(iso.slice(10)) ? iso : iso + "Z");
    var s = Math.round((Date.now() - d.getTime()) / 1000);
    if (isNaN(s)) return "–";
    if (s < 60) return "Just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 86400 * 7) return Math.floor(s / 86400) + " d ago";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  /* ===== SECTION: API calls =====
     api("GET", "/api/users") -> Promise<{ok, status, message, data}>. Never throws.
     status 0 = network error. */
  function api(method, url, body) {
    var opts = { method: method, credentials: "same-origin", headers: { "Accept": "application/json" } };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    if (method !== "GET") opts.headers["X-CSRFToken"] = CSRF;
    return fetch(url, opts).then(function (res) {
      if (res.redirected && /\/auth\/login/.test(res.url)) { window.location.href = res.url; return new Promise(function () {}); }
      return res.json().catch(function () { return {}; }).then(function (json) {
        return {
          ok: res.ok && json.success !== false,
          status: res.status,
          message: json.message || (res.ok ? "" : "Something went wrong (" + res.status + ")."),
          data: json.data
        };
      });
    }).catch(function () {
      return { ok: false, status: 0, message: "Can't reach the server. Check your connection and try again.", data: null };
    });
  }

  /* ===== SECTION: messages (#flash in layout.html) =====
     flash(text, "success" | "danger" | "warning" | "info"). flashNext() keeps a message for the next page. */
  function flash(text, kind) {
    var box = $("#flash");
    if (!box) { if (kind === "danger") window.alert(text); return; }
    box.textContent = "";
    var a = make("div", "alert alert-" + (kind || "info") + " rise-in");
    a.appendChild(make("span", null, text));
    box.appendChild(a);
    box.scrollIntoView({ block: "nearest" });
  }
  function flashNext(text, kind) {
    try { sessionStorage.setItem("hb-flash", JSON.stringify([text, kind])); } catch (e) { /* private mode */ }
  }
  try {
    var saved = sessionStorage.getItem("hb-flash");
    if (saved) { sessionStorage.removeItem("hb-flash"); var f = JSON.parse(saved); flash(f[0], f[1]); }
  } catch (e) { /* ignore */ }

  /* Field errors: <p class="field-error" data-error="<field>" hidden> under each input. */
  function clearErrors(form) {
    $$("[data-error]", form).forEach(function (p) { p.hidden = true; p.textContent = ""; });
    $$("[aria-invalid]", form).forEach(function (i) { i.removeAttribute("aria-invalid"); });
  }
  function fieldError(form, name, text) {
    var p = $('[data-error="' + name + '"]', form);
    var input = form.elements[name];
    if (input) { input.setAttribute("aria-invalid", "true"); input.focus(); }
    if (p) { p.textContent = text; p.hidden = false; } else { flash(text, "danger"); }
  }
  function busy(form, on) {
    $$("button[type=submit]", form).forEach(function (b) { b.disabled = on; b.setAttribute("aria-busy", on ? "true" : "false"); });
  }

  /* ===== SECTION: Product API helpers =====
     GET /api/products wraps the external Product API reply. The list may come as {results: [...]}
     (what seed.py reads) or as a plain array. Field names other than "sku" are not fixed by the
     contract, so productName() tries the common ones. */
  function productList(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.results)) return data.results;
    if (data && Array.isArray(data.products)) return data.products;
    if (data && Array.isArray(data.items)) return data.items;
    return [];
  }
  function productId(p) { return p.sku || p.id || p.product_id || ""; }
  function productName(p) { return (p && (p.name || p.title || p.product_name)) || productId(p || {}); }
  function loadProducts() {
    return api("GET", "/api/products").then(function (r) {
      var map = {};
      productList(r.data).forEach(function (p) { if (productId(p)) map[productId(p)] = p; });
      return { ok: r.ok, list: productList(r.data), byId: map, message: r.message };
    });
  }

  var STATUS = {
    in_stock: ["In stock", "badge-success"],
    low_stock: ["Low stock", "badge-warning"],
    out_of_stock: ["Out of stock", "badge-danger"]
  };
  function statusBadge(status) {
    var s = STATUS[status] || STATUS.in_stock;
    return make("span", "badge " + s[1], s[0]);
  }
  function emptyRow(tbody, cols, text) {
    tbody.textContent = "";
    var tr = make("tr"), td = make("td");
    td.colSpan = cols;
    td.appendChild(make("div", "empty", text));
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  /* ===== SECTION: shell - mobile sidebar and "/" shortcut ===== */
  var sidebar = $("#sidebar");
  var menuBtn = $(".topbar-menu");
  function setMenu(open) {
    if (!sidebar) return;
    sidebar.classList.toggle("is-open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (menuBtn) menuBtn.addEventListener("click", function () { setMenu(!sidebar.classList.contains("is-open")); });
  $$("[data-sidebar-close]").forEach(function (n) { n.addEventListener("click", function () { setMenu(false); }); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") setMenu(false);
    var t = e.target;
    var typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
    if (e.key === "/" && !typing) {
      var q = $("#stock-q") || $("#top-q") || $("#users-q");
      if (q) { e.preventDefault(); q.focus(); q.select(); }
    }
  });

  var page = $("[data-page]");
  var kind = page ? page.dataset.page : "";

  /* ===== SECTION: Users list (users.html) ===== */
  if (kind === "users") {
    var uBody = $("#users-body"), uCount = $("#users-count"), uQ = $("#users-q");
    var users = [];
    var drawUsers = function () {
      var q = uQ.value.trim().toLowerCase();
      var rows = users.filter(function (u) {
        return !q || u.username.toLowerCase().indexOf(q) > -1 || (u.branch_name || "").toLowerCase().indexOf(q) > -1;
      });
      var managers = users.filter(function (u) { return u.role !== "admin"; }).length;
      uCount.textContent = managers + (managers === 1 ? " store manager" : " store managers");
      if (!rows.length) return emptyRow(uBody, 5, q ? 'Nobody matches "' + uQ.value.trim() + '".' : "No store managers yet. Create the first account.");
      uBody.textContent = "";
      rows.forEach(function (u) {
        var tr = make("tr");
        var who = make("td"), wrap = make("div");
        wrap.style.cssText = "display:flex;align-items:center;gap:var(--space-3)";
        wrap.appendChild(make("span", "avatar avatar-sm", u.username.slice(0, 2).toUpperCase())).setAttribute("aria-hidden", "true");
        wrap.appendChild(make("span", "cell-main", u.username));
        who.appendChild(wrap);
        tr.appendChild(who);
        var role = make("td");
        role.appendChild(make("span", "badge " + (u.role === "admin" ? "badge-plain" : "badge-success"), u.role === "admin" ? "Administrator" : "Store manager"));
        tr.appendChild(role);
        tr.appendChild(make("td", u.branch_name ? null : "muted", u.branch_name || "All (no branch)"));
        tr.appendChild(make("td", "muted", ago(u.created_at)));
        var act = make("td", "actions");
        if (u.role !== "admin") {   /* the API refuses to edit or delete the admin (403) */
          var edit = make("a", "btn btn-sm btn-ghost", "Edit");
          edit.href = "/users/" + u.id;
          act.appendChild(edit);
          var del = make("button", "btn btn-sm btn-danger", "Delete");
          del.type = "button";
          del.addEventListener("click", function () {
            if (!window.confirm("Delete " + u.username + "? They won't be able to sign in.")) return;
            del.disabled = true;
            api("POST", "/api/users/" + u.id + "/delete/").then(function (r) {
              if (!r.ok) { del.disabled = false; return flash(r.message, "danger"); }
              users = users.filter(function (x) { return x.id !== u.id; });
              drawUsers();
              flash(u.username + " was deleted.", "success");
            });
          });
          act.appendChild(del);
        }
        tr.appendChild(act);
        uBody.appendChild(tr);
      });
    };
    uQ.addEventListener("input", drawUsers);
    api("GET", "/api/users").then(function (r) {
      if (!r.ok) { uCount.textContent = ""; return emptyRow(uBody, 5, r.message); }
      users = (r.data || []).sort(function (a, b) {
        return (a.role === "admin" ? -1 : 0) - (b.role === "admin" ? -1 : 0) || a.username.localeCompare(b.username);
      });
      drawUsers();
    });
  }

  /* ===== SECTION: User form (user_form.html) - create, edit, reset password, delete ===== */
  if (kind === "user-form") {
    var userId = page.dataset.userId;
    var form = $("#user-form");
    var branchSel = form.elements.branchID;

    var branchesReady = api("GET", "/api/branches").then(function (r) {
      branchSel.textContent = "";
      branchSel.appendChild(make("option", null, r.ok ? "Choose a branch…" : "Couldn't load branches")).value = "";
      (r.data || []).forEach(function (b) {
        var o = make("option", null, b.name + (b.location ? " · " + b.location : ""));
        o.value = b.id;
        branchSel.appendChild(o);
      });
      var pre = new URLSearchParams(location.search).get("branch");   /* "Assign" link on the admin overview */
      if (!userId && pre) branchSel.value = pre;
    });

    if (userId) {
      Promise.all([branchesReady, api("GET", "/api/users/" + userId)]).then(function (res) {
        var r = res[1];
        if (!r.ok) { flash(r.message, "danger"); return; }
        form.elements.username.value = r.data.username;
        branchSel.value = r.data.branchID || "";
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      clearErrors(form);
      var username = form.elements.username.value.trim();
      var branchID = parseInt(branchSel.value, 10);
      var password = form.elements.password ? form.elements.password.value : null;
      if (!username) return fieldError(form, "username", "Enter a username.");
      if (!branchID) return fieldError(form, "branchID", "Choose the branch this person works at.");
      if (!userId && !password.trim()) return fieldError(form, "password", "Enter a password.");

      var body = userId ? { username: username, branchID: branchID } : { username: username, password: password, branchID: branchID };
      var url = userId ? "/api/users/" + userId + "/edit/" : "/api/users";
      busy(form, true);
      api("POST", url, body).then(function (r) {
        busy(form, false);
        if (r.ok) {
          flashNext(userId ? "Saved changes to " + username + "." : username + " was created.", "success");
          window.location.href = "/users";
          return;
        }
        if (r.status === 409) return fieldError(form, "username", "That username is already taken.");
        if (/branch/i.test(r.message)) return fieldError(form, "branchID", r.message);
        if (/password/i.test(r.message)) return fieldError(form, "password", r.message);
        if (/username/i.test(r.message)) return fieldError(form, "username", r.message);
        flash(r.message, "danger");
      });
    });

    var pForm = $("#password-form");
    if (pForm) pForm.addEventListener("submit", function (e) {
      e.preventDefault();
      clearErrors(pForm);
      var pw = pForm.elements.password.value;
      if (!pw.trim()) return fieldError(pForm, "password", "Enter the new password.");
      busy(pForm, true);
      api("POST", "/api/users/" + userId + "/password", { password: pw }).then(function (r) {
        busy(pForm, false);
        if (!r.ok) return fieldError(pForm, "password", r.message);
        pForm.reset();
        flash("Password updated. Share it with them directly.", "success");
      });
    });

    var delBtn = $("#delete-user");
    if (delBtn) delBtn.addEventListener("click", function () {
      var name = form.elements.username.value || "this user";
      if (!window.confirm("Delete " + name + "? They won't be able to sign in.")) return;
      delBtn.disabled = true;
      api("POST", "/api/users/" + userId + "/delete/").then(function (r) {
        if (!r.ok) { delBtn.disabled = false; return flash(r.message, "danger"); }
        flashNext(name + " was deleted.", "success");
        window.location.href = "/users";
      });
    });
  }

  /* ===== SECTION: Branches (branches.html) - manager count comes from /api/users ===== */
  if (kind === "branches") {
    var bBody = $("#branches-body");
    Promise.all([api("GET", "/api/branches"), api("GET", "/api/users")]).then(function (res) {
      var br = res[0], us = res[1];
      if (!br.ok) return emptyRow(bBody, 3, br.message);
      var count = {};
      (us.data || []).forEach(function (u) { if (u.branchID) count[u.branchID] = (count[u.branchID] || 0) + 1; });
      if (!(br.data || []).length) return emptyRow(bBody, 3, "No branches yet. Run the seed script.");
      bBody.textContent = "";
      br.data.forEach(function (b) {
        var tr = make("tr");
        tr.appendChild(make("td", "cell-main", b.name));
        tr.appendChild(make("td", b.location ? null : "muted", b.location || "–"));
        tr.appendChild(make("td", "num", us.ok ? fmtNum(count[b.id] || 0) : "–"));
        bBody.appendChild(tr);
      });
    });
  }

  /* ===== SECTION: Stock list (stock.html) ===== */
  if (kind === "stock") {
    var sBody = $("#stock-body"), sQ = $("#stock-q");
    var rows = [], filter = new URLSearchParams(location.search).get("show") || "all";   /* ?show= from dashboard cards */
    var drawStock = function () {
      var q = sQ.value.trim().toLowerCase();
      var counts = { all: rows.length, in_stock: 0, low_stock: 0, out_of_stock: 0 };
      rows.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
      $$("[data-filter]").forEach(function (chip) {
        $("[data-count]", chip).textContent = counts[chip.dataset.filter] || 0;
        if (chip.dataset.filter === filter) chip.setAttribute("aria-current", "page"); else chip.removeAttribute("aria-current");
      });
      var shown = rows.filter(function (r) {
        return (filter === "all" || r.status === filter) &&
          (!q || r.product_id.toLowerCase().indexOf(q) > -1 || r.name.toLowerCase().indexOf(q) > -1);
      });
      if (!shown.length) return emptyRow(sBody, 5, q ? 'Nothing matches "' + sQ.value.trim() + '".' : rows.length ? "Nothing to show here." : "No stock at this branch yet. Use Add / remove stock.");
      sBody.textContent = "";
      shown.forEach(function (r) {
        var tr = make("tr");
        var p = make("td");
        var link = make("a", "cell-main", r.name);
        link.href = "/stock/" + encodeURIComponent(r.product_id);
        p.appendChild(link);
        if (r.name !== r.product_id) p.appendChild(make("span", "sku", r.product_id));
        tr.appendChild(p);
        var qty = make("td", "num" + (r.status === "out_of_stock" ? " is-out" : r.status === "low_stock" ? " is-low" : ""));
        qty.appendChild(make("strong", null, fmtNum(r.quantity)));
        tr.appendChild(qty);
        var st = make("td");
        st.appendChild(statusBadge(r.status));
        tr.appendChild(st);
        tr.appendChild(make("td", "muted", ago(r.updated_at)));
        var act = make("td", "actions");
        [["add", "Add"], ["remove", "Remove"]].forEach(function (k) {
          var a = make("a", "btn btn-sm btn-ghost", k[1]);
          a.href = "/stock/update?product=" + encodeURIComponent(r.product_id) + "&kind=" + k[0];
          a.setAttribute("aria-label", k[1] + " stock of " + r.name);
          act.appendChild(a);
        });
        tr.appendChild(act);
        sBody.appendChild(tr);
      });
    };
    $$("[data-filter]").forEach(function (chip) {
      chip.addEventListener("click", function () { filter = chip.dataset.filter; drawStock(); });
    });
    sQ.addEventListener("input", drawStock);
    Promise.all([api("GET", "/api/stock"), loadProducts()]).then(function (res) {
      var st = res[0], pr = res[1];
      if (!st.ok) return emptyRow(sBody, 5, st.message);
      $("#api-note").hidden = pr.ok;
      rows = (st.data || []).map(function (s) {
        return {
          product_id: s.product_id,
          name: productName(pr.byId[s.product_id] || { sku: s.product_id }),
          quantity: s.quantity, status: s.status, updated_at: s.updated_at
        };
      }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      drawStock();
    });
  }

  /* ===== SECTION: Stock form (stock_form.html) - add / remove with live preview ===== */
  if (kind === "stock-form") {
    var sf = page;
    var sel = sf.elements.product_id, qtyIn = sf.elements.quantity;
    var onhand = {};
    var params = new URLSearchParams(location.search);
    if (params.get("kind") === "remove") sf.elements.kind.value = "remove";

    var sync = function () {
      var k = sf.elements.kind.value;
      var have = onhand[sel.value] || 0;
      var n = parseInt(qtyIn.value, 10);
      $("[data-qty-label]", sf).textContent = k === "add" ? "Quantity to add" : "Quantity to remove";
      var hint = $("[data-onhand]", sf);
      hint.hidden = !sel.value;
      $("strong", hint).textContent = fmtNum(have);
      var prev = $("[data-preview]", sf);
      if (!sel.value || !(n > 0)) { prev.hidden = true; return; }
      var after = k === "add" ? have + n : have - n;
      prev.hidden = false;
      prev.classList.toggle("is-error", after < 0);
      prev.textContent = after < 0
        ? "That's more than the " + fmtNum(have) + " on hand."
        : "After saving: " + fmtNum(have) + " → " + fmtNum(after);
    };
    sf.addEventListener("change", sync);
    qtyIn.addEventListener("input", sync);

    Promise.all([loadProducts(), api("GET", "/api/stock")]).then(function (res) {
      var pr = res[0], st = res[1];
      (st.data || []).forEach(function (s) { onhand[s.product_id] = s.quantity; });
      sel.textContent = "";
      sel.appendChild(make("option", null, pr.ok ? "Choose a product…" : "Product API unavailable")).value = "";
      var list = pr.list.slice();
      if (!pr.ok) {   /* API down: removing still works for products this branch already stocks */
        Object.keys(onhand).forEach(function (id) { list.push({ sku: id }); });
        flash("Product API unavailable. You can still remove stock of products listed here; adding needs the API.", "warning");
      }
      list.sort(function (a, b) { return productName(a).localeCompare(productName(b)); }).forEach(function (p) {
        var id = productId(p);
        var o = make("option", null, productName(p) === id ? id : productName(p) + " · " + id);
        o.value = id;
        sel.appendChild(o);
      });
      if (params.get("product")) sel.value = params.get("product");
      sync();
    });

    sf.addEventListener("submit", function (e) {
      e.preventDefault();
      clearErrors(sf);
      var k = sf.elements.kind.value;
      var n = Number(qtyIn.value);
      if (!sel.value) return fieldError(sf, "product_id", "Choose a product.");
      if (!Number.isInteger(n) || n <= 0) return fieldError(sf, "quantity", "Enter a whole number above 0.");
      busy(sf, true);
      api("POST", "/api/stock/" + k, { product_id: sel.value, quantity: n }).then(function (r) {
        busy(sf, false);
        if (r.ok) {
          var label = sel.options[sel.selectedIndex].textContent;
          flashNext((k === "add" ? "Added " : "Removed ") + fmtNum(n) + " × " + label + ". On hand now: " + fmtNum(r.data.quantity) + ".", "success");
          window.location.href = "/stock/" + encodeURIComponent(sel.value);
          return;
        }
        if (r.status === 409 && r.data) {
          onhand[sel.value] = r.data.available_quantity;
          sync();
          return fieldError(sf, "quantity", "Only " + fmtNum(r.data.available_quantity) + " on hand. You can't remove " + fmtNum(n) + ".");
        }
        if (r.status === 404) return fieldError(sf, "product_id", k === "remove" ? "This branch has no stock of that product." : "That product isn't in the Product API.");
        if (/quantity/i.test(r.message)) return fieldError(sf, "quantity", r.message);
        flash(r.message, "danger");
      });
    });
  }

  /* ===== SECTION: Product page (stock_product.html) ===== */
  if (kind === "product") {
    var pid = page.dataset.productId;
    api("GET", "/api/stock/" + encodeURIComponent(pid)).then(function (r) {
      var qty = r.ok ? r.data.quantity : 0;
      $("#p-qty").textContent = fmtNum(qty);
      var st = $("#p-status");
      st.textContent = "";
      st.appendChild(statusBadge(r.ok ? r.data.status : "out_of_stock"));
      if (r.ok) st.appendChild(make("span", "muted", "  Updated " + ago(r.data.updated_at).toLowerCase()));
      else if (r.status === 404) st.appendChild(make("span", "muted", "  Never stocked at this branch"));
      var alert = r.ok && r.data.alert;
      if (alert) {
        var box = $("#p-alert");
        box.className = "alert alert-" + (alert.type === "danger" ? "danger" : "warning");
        box.textContent = alert.message;
        box.hidden = false;
      }
    });
    api("GET", "/api/products/" + encodeURIComponent(pid)).then(function (r) {
      var dl = $("#p-details");
      dl.textContent = "";
      if (!r.ok) {
        var d = make("div");
        d.appendChild(make("dd", "muted", r.status === 404 ? "This product isn't in the Product API." : "Product API unavailable. Details will show when it's back."));
        dl.appendChild(d);
        return;
      }
      var p = r.data || {};
      if (productName(p) && productName(p) !== pid) {
        $("#p-name").textContent = productName(p);
        document.title = productName(p) + " · HBntory";
      }
      /* Show every simple field the Product API sends (its field list isn't fixed in the contract). */
      Object.keys(p).forEach(function (key) {
        var v = p[key];
        if (v == null || typeof v === "object" || key === "name") return;
        var row = make("div");
        row.appendChild(make("dt", null, key.replace(/_/g, " ").replace(/^./, function (c) { return c.toUpperCase(); })));
        row.appendChild(make("dd", key === "sku" || key === "id" ? "mono" : null, String(v)));
        dl.appendChild(row);
      });
    });
  }

  /* ==========================================================================
     Restored pages: dashboards, alerts, history, activity log
     Parts that need an API the backend doesn't have yet (/api/stock/movements, /api/activity)
     show a short "not recorded yet" note when that API answers 404 / 405. See docs/FRONTEND.md.
     ========================================================================== */
  function notYet(r) { return r.status === 404 || r.status === 405; }
  function emptyBox(box, text, iconName) {
    box.textContent = "";
    var e = make("div", "empty", text);
    box.appendChild(e);
  }
  function rowItem(opts) {   /* compact row like the original design (.rows > .row-item) */
    var li = make("li", "row-item");
    var ic = make("span", "row-icon " + (opts.tone || ""));
    ic.textContent = opts.glyph || "";
    li.appendChild(ic);
    var main = make("span", "row-main");
    var title = make(opts.href ? "a" : "span", "row-title", opts.title);
    if (opts.href) title.href = opts.href;
    main.appendChild(title);
    main.appendChild(make("span", "row-meta", opts.meta));
    li.appendChild(main);
    if (opts.side != null) li.appendChild(make("span", "row-qty " + (opts.sideClass || ""), opts.side));
    return li;
  }
  function changeLabel(m) { return m.change === "remove" ? "Stock removed" : "Stock added"; }
  function signed(m) { return (m.change === "remove" ? "−" : "+") + fmtNum(m.quantity); }

  /* ===== SECTION: alert count (sidebar badge + bell dot) for store managers, on every page ===== */
  if ($("[data-alert-count]")) {
    api("GET", "/api/stock").then(function (r) {
      if (!r.ok) return;
      var n = (r.data || []).filter(function (s) { return s.status !== "in_stock"; }).length;
      var badge = $("[data-alert-count]"), dot = $("[data-alert-dot]");
      badge.textContent = n; badge.hidden = !n;
      if (dot) dot.hidden = !n;
      var bell = dot && dot.parentNode;
      if (bell) bell.setAttribute("aria-label", "Alerts (" + n + ")");
    });
  }

  /* ===== SECTION: 14-day flow chart (dashboard #flow-chart) =====
     series = [{label: "07 Dec", in: units added, out: units removed}, ...] oldest first.
     Colours come from backoffice.css (.chart ...). */
  function drawFlow(chart, data) {
    var tip = chart.querySelector(".chart-tip");
    var NS = "http://www.w3.org/2000/svg";
    var svg = null;
    function el(tag, attrs, parent) {
      var n = document.createElementNS(NS, tag);
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      parent.appendChild(n);
      return n;
    }
    function niceMax(v) {
      if (v <= 0) return 10;
      var p = Math.pow(10, Math.floor(Math.log10(v / 4)));
      var steps = [1, 2, 2.5, 5, 10];
      for (var i = 0; i < steps.length; i++) if (steps[i] * p * 4 >= v) return steps[i] * p * 4;
      return 40 * p;
    }
    function draw() {
      if (svg) svg.remove();
      var W = chart.clientWidth, H = 260;
      var pad = { l: 40, r: 44, t: 14, b: 28 };
      var iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
      var max = niceMax(Math.max.apply(null, data.map(function (d) { return Math.max(d["in"], d.out); })));
      var x = function (i) { return pad.l + (data.length < 2 ? iw / 2 : i * iw / (data.length - 1)); };
      var y = function (v) { return pad.t + ih - v / max * ih; };
      svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Units added and removed per day for the last 14 days. A table view follows." }, chart);
      for (var t = 0; t <= 4; t++) {
        var v = max / 4 * t, yy = Math.round(y(v)) + 0.5;
        el("line", { "class": "gridline", x1: pad.l, x2: W - pad.r, y1: yy, y2: yy }, svg);
        el("text", { "class": "tick", x: pad.l - 8, y: yy + 4, "text-anchor": "end" }, svg).textContent = fmtNum(v);
      }
      var every = W < 520 ? 4 : 2;
      data.forEach(function (d, i) {
        if ((data.length - 1 - i) % every === 0) el("text", { "class": "tick", x: x(i), y: H - 6, "text-anchor": "middle" }, svg).textContent = d.label;
      });
      function path(key) { return data.map(function (d, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(d[key]).toFixed(1); }).join(" "); }
      el("path", { "class": "area-in", d: path("in") + " L" + x(data.length - 1) + " " + y(0) + " L" + x(0) + " " + y(0) + " Z" }, svg);
      el("path", { "class": "line line-out", d: path("out") }, svg);
      el("path", { "class": "line line-in", d: path("in") }, svg);
      var last = data.length - 1;
      var ends = [["in", data[last]["in"]], ["out", data[last].out]];
      var yIn = y(ends[0][1]), yOut = y(ends[1][1]);
      if (Math.abs(yIn - yOut) < 14) { if (yIn <= yOut) { yIn -= 7; yOut += 7; } else { yIn += 7; yOut -= 7; } }
      ends.forEach(function (e, k) {
        el("circle", { "class": "dot dot-" + e[0], cx: x(last), cy: y(e[1]), r: 4 }, svg);
        el("text", { "class": "end-label", x: x(last) + 10, y: (k ? yOut : yIn) + 4 }, svg).textContent = fmtNum(e[1]);
      });
      var hover = el("g", { opacity: 0 }, svg);
      var cross = el("line", { "class": "crosshair", y1: pad.t, y2: pad.t + ih }, hover);
      var hIn = el("circle", { "class": "dot dot-in", r: 5 }, hover);
      var hOut = el("circle", { "class": "dot dot-out", r: 5 }, hover);
      var hit = el("rect", { x: pad.l - 10, y: 0, width: iw + 20, height: H, fill: "transparent" }, svg);
      function show(clientX) {
        var r = svg.getBoundingClientRect();
        var px = (clientX - r.left) * (W / r.width);
        var i = Math.max(0, Math.min(last, Math.round((px - pad.l) / (iw / Math.max(1, last)))));
        var d = data[i], cx = x(i);
        cross.setAttribute("x1", cx); cross.setAttribute("x2", cx);
        hIn.setAttribute("cx", cx); hIn.setAttribute("cy", y(d["in"]));
        hOut.setAttribute("cx", cx); hOut.setAttribute("cy", y(d.out));
        hover.setAttribute("opacity", 1);
        tip.textContent = "";
        tip.appendChild(make("strong", null, d.label));
        [["Added", d["in"], "swatch-in"], ["Removed", d.out, "swatch-out"]].forEach(function (row) {
          var line = make("div", "tip-row"), name = make("span");
          var sw = make("span", "swatch " + row[2]); sw.style.display = "inline-block"; sw.style.marginRight = "6px";
          name.appendChild(sw); name.appendChild(document.createTextNode(row[0]));
          line.appendChild(name); line.appendChild(make("span", null, fmtNum(row[1])));
          tip.appendChild(line);
        });
        var left = cx * (r.width / W) + 14;
        if (left + 160 > r.width) left = cx * (r.width / W) - 160 - 14;
        tip.style.transform = "translate(" + left + "px, " + (pad.t + 4) + "px)";
        tip.classList.add("is-on");
      }
      function hide() { hover.setAttribute("opacity", 0); tip.classList.remove("is-on"); }
      hit.addEventListener("pointermove", function (e) { show(e.clientX); });
      hit.addEventListener("pointerdown", function (e) { show(e.clientX); });
      hit.addEventListener("pointerleave", hide);
    }
    draw();
    var timer;
    window.addEventListener("resize", function () { clearTimeout(timer); timer = setTimeout(draw, 120); });
  }
  /* Movements -> 14 daily buckets (local days) */
  function flowSeries(moves) {
    var days = [], index = {};
    for (var i = 13; i >= 0; i--) {
      var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
      var key = d.toDateString();
      index[key] = days.length;
      days.push({ label: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), "in": 0, out: 0 });
    }
    moves.forEach(function (m) {
      var t = new Date(/[zZ+]/.test((m.created_at || "").slice(10)) ? m.created_at : m.created_at + "Z");
      var k = index[new Date(t.getFullYear(), t.getMonth(), t.getDate()).toDateString()];
      if (k == null) return;
      if (m.change === "remove") days[k].out += m.quantity; else days[k]["in"] += m.quantity;
    });
    return days;
  }
  function isToday(iso) {
    var t = new Date(/[zZ+]/.test((iso || "").slice(10)) ? iso : iso + "Z");
    return t.toDateString() === new Date().toDateString();
  }

  /* ===== SECTION: Manager dashboard (dashboard.html) ===== */
  if (kind === "dashboard") {
    Promise.all([api("GET", "/api/stock"), loadProducts(), api("GET", "/api/stock/movements")]).then(function (res) {
      var st = res[0], pr = res[1], mv = res[2];
      var stock = st.ok ? st.data || [] : [];
      var name = function (id) { return productName(pr.byId[id] || { sku: id }); };
      function kpi(k, v) { var n = $('[data-kpi="' + k + '"]'); if (n) n.textContent = v; }
      kpi("in_stock", st.ok ? stock.filter(function (s) { return s.quantity > 0; }).length : "–");
      kpi("units", st.ok ? fmtNum(stock.reduce(function (a, s) { return a + s.quantity; }, 0)) : "–");
      kpi("low", st.ok ? stock.filter(function (s) { return s.status === "low_stock"; }).length : "–");
      kpi("out", st.ok ? stock.filter(function (s) { return s.status === "out_of_stock"; }).length : "–");

      /* Needs attention */
      var att = $("#attention");
      var low = stock.filter(function (s) { return s.status !== "in_stock"; }).sort(function (a, b) { return a.quantity - b.quantity; }).slice(0, 6);
      if (!st.ok) emptyBox(att, st.message);
      else if (!low.length) emptyBox(att, "Everything has more than 5 units.");
      else {
        var ul = make("ul", "rows");
        low.forEach(function (s) {
          ul.appendChild(rowItem({
            tone: s.quantity <= 0 ? "is-danger" : "is-warning", glyph: "!",
            title: name(s.product_id), href: "/stock/" + encodeURIComponent(s.product_id),
            meta: (s.quantity <= 0 ? "Out of stock" : "Low stock") + " · " + s.product_id,
            side: fmtNum(s.quantity) + " left"
          }));
        });
        att.textContent = ""; att.appendChild(ul);
      }

      /* Units by category (category field from the Product API) */
      var bars = $("#bars");
      var cats = {};
      stock.forEach(function (s) {
        var p = pr.byId[s.product_id] || {};
        var c = p.category || p.category_name || "Uncategorised";
        cats[c] = (cats[c] || 0) + s.quantity;
      });
      var list = Object.keys(cats).map(function (c) { return { name: c, value: cats[c] }; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
      bars.textContent = "";
      if (!list.length) bars.appendChild(make("li", "empty", st.ok ? "No stock yet." : st.message));
      var top = list.length ? list[0].value || 1 : 1;
      list.forEach(function (b) {
        var li = make("li", "hbar");
        li.appendChild(make("span", "hbar-name", b.name));
        var track = make("span", "hbar-track");
        track.title = b.name + ": " + fmtNum(b.value) + " units";
        var fill = make("span", "hbar-fill");
        fill.style.setProperty("--value", (b.value / top * 100).toFixed(1));
        track.appendChild(fill);
        li.appendChild(track);
        li.appendChild(make("span", "hbar-value", fmtNum(b.value)));
        bars.appendChild(li);
      });

      /* Parts that need the movements API */
      var chart = $("#flow-chart"), recent = $("#recent");
      if (!mv.ok) {
        var msg = notYet(mv) ? "Not recorded yet: the backend doesn't save stock changes." : mv.message;
        kpi("today", "–");
        var note = $('[data-kpi-note="today"]'); if (note) note.textContent = notYet(mv) ? "History not recorded yet" : "Unavailable";
        chart.appendChild(make("div", "empty", msg));
        emptyBox(recent, msg);
        return;
      }
      var moves = mv.data || [];
      kpi("today", moves.filter(function (m) { return isToday(m.created_at); }).length);
      var series = flowSeries(moves);
      drawFlow(chart, series);
      var tbl = $("#flow-table"); tbl.hidden = false;
      var tb = $("tbody", tbl);
      series.forEach(function (d) {
        var tr = make("tr");
        tr.appendChild(make("td", null, d.label));
        tr.appendChild(make("td", "num", fmtNum(d["in"])));
        tr.appendChild(make("td", "num", fmtNum(d.out)));
        tb.appendChild(tr);
      });
      if (!moves.length) return emptyBox(recent, "No stock changes yet.");
      var rl = make("ul", "rows");
      moves.slice(0, 6).forEach(function (m) {
        var up = m.change !== "remove";
        rl.appendChild(rowItem({
          tone: up ? "is-in" : "is-out", glyph: up ? "↓" : "↑",
          title: name(m.product_id), href: "/stock/" + encodeURIComponent(m.product_id),
          meta: changeLabel(m) + " · " + (m.username || "System") + " · " + ago(m.created_at),
          side: signed(m), sideClass: up ? "qty-pos" : "qty-neg"
        }));
      });
      recent.textContent = ""; recent.appendChild(rl);
    });
  }

  /* ===== SECTION: Alerts (alerts.html) - built from /api/stock ===== */
  if (kind === "alerts") {
    var aBox = $("#alerts");
    Promise.all([api("GET", "/api/stock"), loadProducts()]).then(function (res) {
      var st = res[0], pr = res[1];
      aBox.textContent = "";
      if (!st.ok) { var p0 = make("div", "panel"); p0.appendChild(make("div", "empty", st.message)); aBox.appendChild(p0); return; }
      var items = (st.data || []).filter(function (s) { return s.status !== "in_stock"; });
      if (!items.length) {
        var p1 = make("div", "panel"); p1.appendChild(make("div", "empty", "No alerts. Every product has more than 5 units.")); aBox.appendChild(p1); return;
      }
      [["Out of stock", "out_of_stock", "danger"], ["Low stock", "low_stock", "warning"]].forEach(function (g) {
        var group = items.filter(function (s) { return s.status === g[1]; }).sort(function (a, b) { return a.quantity - b.quantity; });
        if (!group.length) return;
        var sec = make("section", "panel panel-flush");
        sec.style.marginBottom = "var(--space-5)";
        var head = make("div", "panel-head"), h = make("h2", "panel-title", g[0] + " ");
        h.appendChild(make("span", "badge badge-" + g[2], String(group.length)));
        head.appendChild(h); sec.appendChild(head);
        var wrap = make("div", "table-wrap");
        wrap.style.cssText = "border:0;border-radius:0;margin-top:var(--space-4)";
        var table = make("table", "table"), thead = make("thead"), htr = make("tr");
        ["Product", "On hand", "Alert", "Last change", ""].forEach(function (t, i) {
          var th = make("th", i === 1 ? "num" : i === 4 ? "actions" : null, t); htr.appendChild(th);
        });
        thead.appendChild(htr); table.appendChild(thead);
        var tb = make("tbody");
        group.forEach(function (s) {
          var tr = make("tr"), td = make("td");
          var a = make("a", "cell-main", productName(pr.byId[s.product_id] || { sku: s.product_id }));
          a.href = "/stock/" + encodeURIComponent(s.product_id);
          td.appendChild(a); td.appendChild(make("span", "sku", s.product_id)); tr.appendChild(td);
          tr.appendChild(make("td", "num is-" + (s.quantity <= 0 ? "out" : "low"), fmtNum(s.quantity)));
          tr.appendChild(make("td", "muted", s.alert ? s.alert.message : ""));
          tr.appendChild(make("td", "muted", ago(s.updated_at)));
          var act = make("td", "actions"), btn = make("a", "btn btn-sm btn-primary", "Add stock");
          btn.href = "/stock/update?product=" + encodeURIComponent(s.product_id) + "&kind=add";
          act.appendChild(btn); tr.appendChild(act);
          tb.appendChild(tr);
        });
        table.appendChild(tb); wrap.appendChild(table); sec.appendChild(wrap); aBox.appendChild(sec);
      });
    });
  }

  /* ===== SECTION: History (history.html) - needs GET /api/stock/movements ===== */
  if (kind === "history") {
    var hBody = $("#history-body"), hKind = "", moves = [], names = {};
    var drawHistory = function () {
      $$("[data-kind]").forEach(function (c) { if (c.dataset.kind === hKind) c.setAttribute("aria-current", "page"); else c.removeAttribute("aria-current"); });
      var shown = moves.filter(function (m) { return !hKind || m.change === hKind; });
      if (!shown.length) return emptyRow(hBody, 6, moves.length ? "No changes match this filter." : "No stock changes yet.");
      hBody.textContent = "";
      shown.forEach(function (m) {
        var tr = make("tr"), when = make("td");
        when.appendChild(make("span", "cell-main", ago(m.created_at)));
        tr.appendChild(when);
        var p = make("td"), a = make("a", "cell-main", productName(names[m.product_id] || { sku: m.product_id }));
        a.href = "/stock/" + encodeURIComponent(m.product_id);
        p.appendChild(a); p.appendChild(make("span", "sku", m.product_id)); tr.appendChild(p);
        tr.appendChild(make("td", null, changeLabel(m)));
        tr.appendChild(make("td", "num " + (m.change === "remove" ? "qty-neg" : "qty-pos"), signed(m)));
        tr.appendChild(make("td", "num", m.quantity_after != null ? fmtNum(m.quantity_after) : "–"));
        tr.appendChild(make("td", "muted", m.username || "System"));
        hBody.appendChild(tr);
      });
    };
    $$("[data-kind]").forEach(function (c) { c.addEventListener("click", function () { hKind = c.dataset.kind; drawHistory(); }); });
    Promise.all([api("GET", "/api/stock/movements"), loadProducts()]).then(function (res) {
      var mv = res[0]; names = res[1].byId;
      if (!mv.ok) {
        if (notYet(mv)) { $("#history-note").hidden = false; return emptyRow(hBody, 6, "No history to show yet."); }
        return emptyRow(hBody, 6, mv.message);
      }
      moves = mv.data || [];
      drawHistory();
    });
  }

  /* ===== SECTION: Admin overview (overview.html) ===== */
  if (kind === "overview") {
    Promise.all([api("GET", "/api/users"), api("GET", "/api/branches"), api("GET", "/api/activity")]).then(function (res) {
      var us = res[0], br = res[1], ac = res[2];
      var managers = (us.data || []).filter(function (u) { return u.role !== "admin"; });
      var branches = br.data || [];
      function kpi(k, v) { var n = $('[data-kpi="' + k + '"]'); if (n) n.textContent = v; }
      function note(k, v) { var n = $('[data-kpi-note="' + k + '"]'); if (n) n.textContent = v; }
      kpi("staff", us.ok ? managers.length : "–");
      kpi("branches", br.ok ? branches.length : "–");
      var uncovered = branches.filter(function (b) { return !managers.some(function (u) { return u.branchID === b.id; }); });
      note("branches", br.ok ? uncovered.length + " without staff" : "");

      var cov = $("#coverage");
      if (!br.ok) emptyBox(cov, br.message);
      else {
        var ul = make("ul", "rows");
        branches.forEach(function (b) {
          var staff = managers.filter(function (u) { return u.branchID === b.id; });
          var li = rowItem({ tone: staff.length ? "" : "is-warning", glyph: "⌂", title: b.name,
            meta: staff.length ? staff.map(function (u) { return u.username; }).join(", ") : "No staff assigned" + (b.location ? " · " + b.location : "") });
          if (staff.length) li.appendChild(make("span", "row-qty", String(staff.length)));
          else { var as = make("a", "btn btn-sm", "Assign"); as.href = "/users/new?branch=" + b.id; li.appendChild(as); }
          ul.appendChild(li);
        });
        cov.textContent = ""; cov.appendChild(ul);
      }

      var act = $("#activity");
      if (!ac.ok) {
        var msg = notYet(ac) ? "Not recorded yet: the backend doesn't keep an activity log." : ac.message;
        ["signins", "failed"].forEach(function (k) { kpi(k, "–"); note(k, notYet(ac) ? "Not recorded yet" : "Unavailable"); });
        return emptyBox(act, msg);
      }
      var day = Date.now() - 86400000;
      var recent24 = (ac.data || []).filter(function (a) { return new Date(a.created_at + (/[zZ+]/.test(a.created_at.slice(10)) ? "" : "Z")).getTime() >= day; });
      kpi("signins", recent24.filter(function (a) { return a.action === "login"; }).length);
      var failed = recent24.filter(function (a) { return a.action === "login.failed"; }).length;
      kpi("failed", failed);
      var fi = $('[data-kpi-icon="failed"]'); if (fi) fi.classList.toggle("is-danger", failed > 0);
      if (!(ac.data || []).length) return emptyBox(act, "No activity yet.");
      var al = make("ul", "rows");
      ac.data.slice(0, 6).forEach(function (a) {
        var li = make("li", "row-item");
        li.appendChild(make("span", "avatar avatar-sm", (a.username || "?").slice(0, 2).toUpperCase()));
        var main = make("span", "row-main");
        main.appendChild(make("span", "row-title", a.username || "Unknown"));
        main.appendChild(make("span", "row-meta", a.detail || a.action));
        li.appendChild(main);
        li.appendChild(make("span", "row-side", ago(a.created_at)));
        al.appendChild(li);
      });
      act.textContent = ""; act.appendChild(al);
    });
  }

  /* ===== SECTION: Activity log (activity.html) - needs GET /api/activity ===== */
  if (kind === "activity") {
    var aBody = $("#activity-body"), who = $("#act-user");
    var entries = [], action = new URLSearchParams(location.search).get("action") || "";
    var drawActivity = function () {
      $$("[data-action]").forEach(function (c) {
        var on = c.dataset.action === action || (action && c.dataset.action && action.indexOf(c.dataset.action) === 0 && !$('[data-action="' + action + '"]'));
        if (on) c.setAttribute("aria-current", "page"); else c.removeAttribute("aria-current");
      });
      var shown = entries.filter(function (a) {
        return (!action || a.action === action || a.action.indexOf(action + ".") === 0) && (!who.value || a.username === who.value);
      });
      if (!shown.length) return emptyRow(aBody, 4, entries.length ? "No activity matches this filter." : "No activity yet.");
      aBody.textContent = "";
      shown.forEach(function (a) {
        var tr = make("tr"), when = make("td");
        when.appendChild(make("span", "cell-main", ago(a.created_at)));
        tr.appendChild(when);
        var p = make("td");
        if (a.username) { p.appendChild(make("span", "cell-main", a.username)); p.appendChild(make("span", "cell-sub", a.role === "admin" ? "Administrator" : "Store manager")); }
        else p.appendChild(make("span", "muted", "Unknown"));
        tr.appendChild(p);
        var b = make("td"); b.appendChild(make("span", "badge " + (/failed$/.test(a.action) ? "badge-danger" : "badge-plain"), a.action)); tr.appendChild(b);
        tr.appendChild(make("td", null, a.detail || ""));
        aBody.appendChild(tr);
      });
    };
    $$("[data-action]").forEach(function (c) { c.addEventListener("click", function () { action = c.dataset.action; drawActivity(); }); });
    who.addEventListener("change", drawActivity);
    api("GET", "/api/activity").then(function (r) {
      if (!r.ok) {
        if (notYet(r)) { $("#activity-note").hidden = false; return emptyRow(aBody, 4, "No activity to show yet."); }
        return emptyRow(aBody, 4, r.message);
      }
      entries = r.data || [];
      var people = {};
      entries.forEach(function (a) { if (a.username) people[a.username] = 1; });
      Object.keys(people).sort().forEach(function (u) { var o = make("option", null, u); o.value = u; who.appendChild(o); });
      drawActivity();
    });
  }
})();
