/* ==========================================================================
   Landing page: a winding line of 3D boxes in perspective (SVG), sketch style.
   - Boxes travel along an S-shaped route, from far away (top left) to close up (bottom right)
   - Each box turns with the route; shaded sides and floor shadows are hatched like a pen sketch
   - A "Located" tag picks a box now and then and follows it
   Purely decorative: the SVG is aria-hidden.
   ========================================================================== */
/* FILE: static/js/landing.js - loaded only on GET / (landing.html).
   Pairs with static/css/landing.css (all colours) and the #floor SVG / #locate-tag in landing.html.
   No backend data and no network calls: everything shown is decorative.
   STATE (styled in landing.css): .bx / .bx.sand on each box group, .f-top / .f-lit / .f-shade on faces
   (lit/shade swaps as a box turns), .is-target on the located box, .is-on on .ping and #locate-tag,
   CSS vars --px / --py on .floor-stage (parallax). */
(function () {
  "use strict";

  var svg = document.getElementById("floor");
  if (!svg) return;

  var NS = "http://www.w3.org/2000/svg";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, attrs, parent) {
    var node = document.createElementNS(NS, tag);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    (parent || svg).appendChild(node);
    return node;
  }

  /* ===== SECTION: Settings =====
     DESIGN: everything you might want to tweak about the scene. */
  var BOX = 2.0;          // box width/depth (world units)
  var BOX_H = 1.8;        // box height
  var SPACING = 2.55;     // distance between boxes along the route (bigger = fewer boxes)
  var SPEED = 0.55;       // world units per second the line moves forward
  var SAND_RANK = 1;      // the box in this spot from the front is sand (#F3CE90): 0 = front box, 1 = second; the rest are blue
  var FADE = 0.07;        // fraction of the route used to fade boxes in (start) and out (end)
  var FOCAL = 760;        // camera lens: bigger = flatter perspective
  /* The route on the floor, as (x, z) points. z grows toward the viewer. */
  var ROUTE = [
    [-9, -12], [-4.5, -12.2], [0, -12], [3.6, -10.6], [4.6, -8], [2.8, -5.8],
    [-0.6, -4.6], [-2.8, -2.4], [-2.6, 0.6], [-0.6, 3], [2.4, 4.6], [5.4, 5.8]
  ];
  var CAMERA = [0.5, 9.5, 12.5];   // camera position (x, height, z)
  var TARGET = [0.2, 0, -2.5];    // point the camera looks at
  var LIGHT = norm([-1, 1.5, 0.55]);   // light from the left, above, slightly in front

  /* ===== SECTION: 3D maths (vectors + perspective camera) ===== */
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }

  var fwd = norm(sub3(TARGET, CAMERA));
  var right = norm(cross(fwd, [0, 1, 0]));
  var up = cross(right, fwd);

  function project(p) {             // world point -> [svg x, svg y, depth]
    var d = sub3(p, CAMERA);
    var z = dot(d, fwd);
    return [FOCAL * dot(d, right) / z, -FOCAL * dot(d, up) / z, z];
  }
  function ptsStr(list) {
    return list.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
  }

  /* ===== SECTION: Route (Catmull-Rom curve, sampled by distance) ===== */
  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return [0, 1].map(function (i) {
      return 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
                    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3);
    });
  }
  var samples = [];   // [{x, z, s}] with s = distance from the start
  (function () {
    var pts = [ROUTE[0]].concat(ROUTE, [ROUTE[ROUTE.length - 1]]);
    var dist = 0, prev = null;
    for (var i = 0; i < pts.length - 3; i++) {
      for (var k = 0; k < 40; k++) {
        var q = catmull(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], k / 40);
        if (prev) dist += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
        samples.push({ x: q[0], z: q[1], s: dist });
        prev = q;
      }
    }
  })();
  var LENGTH = samples[samples.length - 1].s;

  function along(s) {               // position + heading at distance s
    var lo = 0, hi = samples.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (samples[mid].s < s) lo = mid; else hi = mid; }
    var a = samples[lo], b = samples[hi], f = (s - a.s) / ((b.s - a.s) || 1);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, angle: Math.atan2(b.z - a.z, b.x - a.x) };
  }

  /* ===== SECTION: SVG layers + hatch patterns =====
     STATE/DESIGN: pattern colours come from landing.css (.hatch-*). */
  var defs = el("defs", {});
  function hatch(id, gap, cls) {
    var p = el("pattern", { id: id, width: gap, height: gap, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: gap, height: gap, "class": cls + "-bg" }, p);
    el("line", { x1: 0, y1: 0, x2: 0, y2: gap, "class": cls + "-line" }, p);
  }
  hatch("hb-hatch-blue", 6, "hatch-blue");
  hatch("hb-hatch-sand", 6, "hatch-sand");
  hatch("hb-hatch-shadow", 4.5, "hatch-shadow");
  /* A slight wobble on the lines makes them look hand-drawn. DESIGN: raise scale for a rougher sketch. */
  var filter = el("filter", { id: "hb-sketch", x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs);
  el("feTurbulence", { type: "fractalNoise", baseFrequency: "0.035", numOctaves: "2", seed: "7", result: "n" }, filter);
  el("feDisplacementMap", { "in": "SourceGraphic", in2: "n", scale: "2.2", xChannelSelector: "R", yChannelSelector: "G" }, filter);

  var layerRoute = el("g", {});
  var layerShadows = el("g", { "class": "shadows" });
  var layerBoxes = el("g", { "class": "boxes" });
  /* DESIGN: the wobble filter is the most expensive part; it is only used with a mouse (desktop). */
  if (window.matchMedia("(pointer: fine)").matches) layerBoxes.setAttribute("filter", "url(#hb-sketch)");

  /* Faint dashed route line on the floor (the path the boxes follow) */
  el("polyline", { "class": "route", points: ptsStr(samples.filter(function (_, i) { return i % 3 === 0; })
    .map(function (q) { return project([q.x, 0, q.z]); })) }, layerRoute);

  /* ===== SECTION: Boxes ===== */
  var COUNT = Math.floor(LENGTH / SPACING);
  var GAP = LENGTH / COUNT;   // even spacing so the loop has no visible seam
  var boxes = [];
  for (var i = 0; i < COUNT; i++) {
    var g = el("g", { "class": "bx" }, layerBoxes);
    var faces = [];
    for (var f = 0; f < 5; f++) faces.push(el("polygon", {}, g));   // top + 4 sides
    var tape = el("polyline", { "class": "tape" }, g);
    var shadow = el("polygon", { "class": "shadow" }, layerShadows);
    boxes.push({ g: g, faces: faces, tape: tape, shadow: shadow, sand: false, base: i * GAP, depth: 0, top: [0, 0] });
  }

  /* Convex hull (for the shadow outline) */
  function hull(points) {
    points = points.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function turn(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lower = [], upper = [];
    points.forEach(function (p) { while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
    points.slice().reverse().forEach(function (p) { while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); });
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  /* Corners of a box standing at (x, z), turned by angle: 0-3 bottom, 4-7 top */
  function corners(x, z, angle) {
    var c = Math.cos(angle), s = Math.sin(angle), h = BOX / 2, out = [];
    [[-h, -h], [h, -h], [h, h], [-h, h]].forEach(function (o) {
      out.push([x + o[0] * c - o[1] * s, 0, z + o[0] * s + o[1] * c]);
    });
    return out.concat(out.map(function (p) { return [p[0], BOX_H, p[2]]; }));
  }
  var SIDES = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];

  function drawBox(b, s) {
    var pos = along(s);
    var cs = corners(pos.x, pos.z, pos.angle);
    var P = cs.map(project);
    var center = [pos.x, BOX_H / 2, pos.z];
    var toCam = norm(sub3(CAMERA, center));

    // Fade in at the start of the route and out at the end
    var t = s / LENGTH;
    var op = Math.min(1, t / FADE, (1 - t) / FADE);
    b.g.style.opacity = Math.max(0, op).toFixed(3);
    b.shadow.style.opacity = Math.max(0, op).toFixed(3);

    // Top face (always visible: the camera is above)
    b.faces[0].setAttribute("points", ptsStr([P[4], P[5], P[6], P[7]]));
    b.faces[0].setAttribute("class", "f-top");

    // Side faces: draw only those facing the camera; hatch those turned away from the light
    SIDES.forEach(function (idx, k) {
      var face = b.faces[k + 1];
      var a = cs[idx[0]], bb = cs[idx[1]];
      var n = norm(cross(sub3(cs[idx[3]], a), sub3(bb, a)));
      var mid = [(a[0] + bb[0]) / 2, BOX_H / 2, (a[2] + bb[2]) / 2];
      if (dot(n, sub3(mid, center)) < 0) n = [-n[0], -n[1], -n[2]];   // make normal point outward
      if (dot(n, toCam) <= 0.02) { face.setAttribute("visibility", "hidden"); return; }
      face.setAttribute("visibility", "visible");
      face.setAttribute("points", ptsStr(idx.map(function (j) { return P[j]; })));
      face.setAttribute("class", dot(n, LIGHT) > 0.15 ? "f-lit" : "f-shade");
    });

    // Packing tape: a line across the middle of the top, then down the front edge
    var m1 = project([(cs[4][0] + cs[5][0]) / 2, BOX_H, (cs[4][2] + cs[5][2]) / 2]);
    var m2 = project([(cs[6][0] + cs[7][0]) / 2, BOX_H, (cs[6][2] + cs[7][2]) / 2]);
    b.tape.setAttribute("points", ptsStr([m1, m2]));

    // Shadow: the top corners pushed down to the floor along the light, joined with the footprint
    var floor = cs.slice(0, 4).map(function (p) { return [p[0], p[2]]; });
    cs.slice(4).forEach(function (p) { floor.push([p[0] - LIGHT[0] / LIGHT[1] * p[1], p[2] - LIGHT[2] / LIGHT[1] * p[1]]); });
    b.shadow.setAttribute("points", ptsStr(hull(floor).map(function (q) { return project([q[0], 0, q[1]]); })));

    b.depth = project(center)[2];
    var tp = project([pos.x, BOX_H, pos.z]);
    b.top = [tp[0], tp[1]];
    b.s = s;
  }

  /* ===== SECTION: Fit the viewBox to the whole route once ===== */
  (function () {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    samples.forEach(function (q, i) {
      if (i % 4) return;
      corners(q.x, q.z, 0).concat(corners(q.x, q.z, Math.PI / 4)).forEach(function (p) {
        var r = project(p);
        minX = Math.min(minX, r[0]); maxX = Math.max(maxX, r[0]);
        minY = Math.min(minY, r[1]); maxY = Math.max(maxY, r[1]);
      });
    });
    var pad = 30;
    svg.setAttribute("viewBox", [minX - pad, minY - pad - 60, maxX - minX + pad * 2, maxY - minY + pad * 2 + 60].map(function (v) { return v.toFixed(0); }).join(" "));
  })();

  var ping = el("ellipse", { rx: 34, ry: 20, cx: 0, cy: 0, "class": "ping" });

  /* ===== SECTION: Animation loop =====
     The whole line slides forward by SPEED units per second; boxes that reach the end wrap to the start.
     A11Y: with reduced motion a single still frame is drawn. */
  var offset = 0, last = null, order = "";
  function frame(now) {
    if (last !== null) offset += Math.min(0.05, (now - last) / 1000) * SPEED;   // cap jumps after a pause
    last = now;
    boxes.forEach(function (b) { drawBox(b, (b.base + offset) % LENGTH); });

    // Paint far boxes first; only re-order the DOM when the order changes
    var sorted = boxes.slice().sort(function (a, b) { return b.depth - a.depth; });
    var key = sorted.map(function (b) { return boxes.indexOf(b); }).join(",");
    if (key !== order) { sorted.forEach(function (b) { layerBoxes.appendChild(b.g); }); order = key; }

    // Sand colour stays with a spot in the line (SAND_RANK from the front), handed from box to box
    var byFront = boxes.slice().sort(function (a, b) { return b.s - a.s; });
    byFront.forEach(function (b, rank) {
      var sand = rank === SAND_RANK;
      if (sand !== b.sand) { b.g.classList.toggle("sand", sand); b.sand = sand; }
    });

    followTag();
    if (!reduceMotion) requestAnimationFrame(frame);
  }

  /* ===== SECTION: "Located" tag that picks a box and follows it ===== */
  var tag = document.getElementById("locate-tag");
  var bg = tag && tag.parentElement;
  /* BACKEND: placeholder - fake product codes and branch names for the decorative tag.
     Not real stock. Keep them in sync with real names by hand, or leave them as decoration. */
  var PRODUCTS = ["HB-LAP-1001", "HB-LAP-1002", "HB-MON-2001", "HB-KEY-3001", "HB-MOU-3002", "HB-HDP-4001"];   /* decorative only */
  var BRANCHES = ["Malqa District", "Olaya District"];
  var current = null, hideTimer = null;

  function toPage(p) {              // svg coords -> position inside .hero-bg
    var m = svg.getScreenCTM(), area = bg.getBoundingClientRect();
    if (!m) return null;
    var pt = svg.createSVGPoint(); pt.x = p[0]; pt.y = p[1];
    var r = pt.matrixTransform(m);
    return [r.x - area.left, r.y - area.top, area];
  }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  /* DESIGN: only boxes in the right part of the hero, in the middle of the route, can be located. */
  function locate() {
    if (!tag || window.innerWidth <= 900) return;
    var list = boxes.filter(function (b) {
      var t = b.s / LENGTH, p = toPage(b.top);
      return p && t > 0.3 && t < 0.8 && p[0] > p[2].width * 0.55 && p[0] < p[2].width - 120 && p[1] > 190 && p[1] < p[2].height - 100;
    });
    if (!list.length) return;
    var others = list.filter(function (b) { return b !== current; });
    var box = pick(others.length ? others : list);
    if (current) current.g.classList.remove("is-target");
    box.g.classList.add("is-target");
    current = box;

    tag.querySelector('[data-field="id"]').textContent = pick(PRODUCTS);
    tag.querySelector('[data-field="qty"]').textContent = 3 + Math.floor(Math.random() * 58);
    tag.querySelector('[data-field="branch"]').textContent = pick(BRANCHES);
    followTag();
    ping.classList.remove("is-on");
    void ping.getBoundingClientRect();   // restart the ring animation
    ping.classList.add("is-on");
    tag.classList.add("is-on");

    if (!reduceMotion) {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () {
        tag.classList.remove("is-on");
        if (current) current.g.classList.remove("is-target");
      }, 3000);
    }
  }
  function followTag() {            // keep the tag and ring on the moving box
    if (!current || !tag) return;
    ping.setAttribute("cx", current.top[0].toFixed(1));
    ping.setAttribute("cy", current.top[1].toFixed(1));
    var p = toPage(current.top);
    if (!p) return;
    tag.style.left = p[0].toFixed(1) + "px";
    tag.style.top = p[1].toFixed(1) + "px";
  }

  /* DESIGN: a new box is located every 4.2 s (first after 1.2 s); the tag hides after 3 s.
     No hopping with reduced motion. */
  requestAnimationFrame(frame);
  setTimeout(locate, 1200);
  if (!reduceMotion) setInterval(function () { if (!document.hidden) locate(); }, 4200);
  window.addEventListener("resize", function () { if (tag) tag.classList.remove("is-on"); });

  /* DESIGN: parallax strength is -14px (x) / -10px (y) below. */
  /* ---------- Gentle parallax that follows the pointer ---------- */
  var stage = svg.parentElement;
  if (!reduceMotion && window.matchMedia("(pointer: fine)").matches) {
    var raf = null;
    window.addEventListener("pointermove", function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        stage.style.setProperty("--px", ((e.clientX / window.innerWidth - 0.5) * -14).toFixed(1) + "px");
        stage.style.setProperty("--py", ((e.clientY / window.innerHeight - 0.5) * -10).toFixed(1) + "px");
        raf = null;
      });
    });
  }

  /* Keyboard: "/" goes to the href of #hero-cta (/ask). Keep that id in landing.html. */
  /* ---------- "/" jumps straight to the assistant ---------- */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    var tagName = (document.activeElement && document.activeElement.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tagName)) return;
    var cta = document.getElementById("hero-cta");
    if (cta) { e.preventDefault(); window.location.href = cta.href; }
  });
})();