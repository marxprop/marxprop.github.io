// Site motion layer (loaded from _includes/header.liquid, styled in _sass/_mo-theme.scss).
//
// The background is one soft-edged strip in the right margin. The left margin and the
// area behind the text are left empty, and on wide screens the strip stays narrow.
//
//   right strip   a survey plan of field parcels. Every several seconds one parcel
//                 is quietly hatched in, then clears.
//   pointer       followed with a little lag: lines near it pick up the accent colour.
//   scroll        the strip glides after the page and settles, rather than snapping.
//   UI            nav outline glides to the hovered tab, rows and cards get a light
//                 that tracks the cursor, sections ease in.
//
// On narrow screens there are no margins, so nothing is drawn and nothing runs.
// With "reduce motion" on, the drawing is static.
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  root.classList.add("mo-js");

  // ── tuning ────────────────────────────────────────────────────────────────
  var GUTTER = 18; // clear space kept between the text column and the drawing, px
  var STRIP = 300; // widest each strip may get, however wide the screen is
  var RAMP_IN = 90; // fade toward the text, px
  var RAMP_OUT = 130; // fade toward the page edge (only when the margin is wider than the strip)
  var MIN_SIDE = 64; // below this margin width the background is switched off
  var PARALLAX = 0.3; // movement per scrolled pixel
  var GLIDE = 0.2; // seconds for the strips to catch up with a scroll
  var FOLLOW = 0.13; // seconds of lag behind the real cursor
  var REACH = 190; // radius of the accent light around the cursor, px
  var TILT = (-7 * Math.PI) / 180; // rotation of the field plan
  var BLOCK = 185; // parcels are subdivided until their long side is under this, px
  var LANE = 2; // half the gap left between neighbouring parcels, px
  var HATCH_GAP = 6; // spacing of the hatch lines, px

  var canvas = document.createElement("canvas");
  canvas.className = "mo-field";
  canvas.setAttribute("aria-hidden", "true");
  var ctx = canvas.getContext("2d");
  if (!ctx) return;
  document.body.prepend(canvas);

  var width = 0;
  var height = 0;
  var column = 930;
  var side = 0; // usable margin beside the text column
  var strip = 0; // width actually drawn
  var rightX = 0; // the strip spans rightX … rightX + strip
  var tileH = 0; // the field plan repeats vertically every tileH px
  var ink = "170 192 220";
  var accent = "124 192 245";
  var signal = "236 184 104";
  var strength = 0.15;

  // seeded generator: the plan is identical on every page and every visit
  function seeded(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── right: field parcels ──────────────────────────────────────────────────
  var parcels = [];
  var outlines = new Path2D();
  var overscan = 0; // extra plan drawn around the strip so the tilt leaves no gaps

  function buildPlan() {
    var rnd = seeded(20261220);
    parcels = [];
    outlines = new Path2D();

    function add(x, y, w, h) {
      x = Math.round(x) + LANE;
      y = Math.round(y) + LANE;
      w = Math.round(w) - LANE * 2;
      h = Math.round(h) - LANE * 2;
      if (w < 8 || h < 8) return;
      parcels.push({ x: x, y: y, w: w, h: h, kind: Math.floor(rnd() * 3), pass: 0 });
      outlines.rect(x + 0.5, y + 0.5, w - 1, h - 1);
    }

    function leaf(x, y, w, h) {
      // about a quarter of the blocks are ploughed as long parallel strips
      if (rnd() < 0.24 && Math.max(w, h) > 120 && Math.min(w, h) > 80) {
        var n = 2 + Math.floor(rnd() * 2);
        for (var i = 0; i < n; i++) {
          if (w >= h) add(x, y + (h / n) * i, w, h / n);
          else add(x + (w / n) * i, y, w / n, h);
        }
      } else {
        add(x, y, w, h);
      }
    }

    function split(x, y, w, h, depth) {
      if (Math.max(w, h) < BLOCK || (depth > 3 && Math.min(w, h) < 140 && rnd() < 0.4)) return leaf(x, y, w, h);
      var r = 0.36 + rnd() * 0.28;
      if (w >= h) {
        split(x, y, w * r, h, depth + 1);
        split(x + w * r, y, w * (1 - r), h, depth + 1);
      } else {
        split(x, y, w, h * r, depth + 1);
        split(x, y + h * r, w, h * (1 - r), depth + 1);
      }
    }

    split(0, 0, strip + overscan * 2, tileH, 0);
  }

  // screen point → plan coordinates (undo the tilt and the scroll offset)
  function toPlan(px, py, off) {
    var dx = px - (rightX + strip / 2);
    var dy = py - height / 2;
    var cos = Math.cos(TILT);
    var sin = Math.sin(TILT);
    return {
      x: dx * cos + dy * sin + strip / 2 + overscan,
      y: -dx * sin + dy * cos + height / 2 + overscan + off,
    };
  }

  function parcelAt(px, py, off) {
    var p = toPlan(px, py, off);
    var y = ((p.y % tileH) + tileH) % tileH;
    for (var i = 0; i < parcels.length; i++) {
      var q = parcels[i];
      if (p.x >= q.x && p.x <= q.x + q.w && y >= q.y && y <= q.y + q.h) return q;
    }
    return null;
  }

  function hatch(q, alpha) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(q.x, q.y, q.w, q.h);
    ctx.clip();
    ctx.beginPath();
    var span = q.w + q.h;
    for (var d = HATCH_GAP; d < span; d += HATCH_GAP) {
      if (q.kind === 0) {
        ctx.moveTo(q.x + d, q.y);
        ctx.lineTo(q.x + d - q.h, q.y + q.h);
      } else if (q.kind === 1) {
        ctx.moveTo(q.x + d - q.h, q.y);
        ctx.lineTo(q.x + d, q.y + q.h);
      } else if (d < q.h) {
        ctx.moveTo(q.x, q.y + d + 0.5);
        ctx.lineTo(q.x + q.w, q.y + d + 0.5);
      }
    }
    ctx.strokeStyle = "rgb(" + signal + " / " + alpha.toFixed(3) + ")";
    ctx.stroke();
    ctx.restore();
  }

  // ── state ─────────────────────────────────────────────────────────────────
  var pointer = { x: 0, y: 0, sx: 0, sy: 0, on: false, glow: 0 };
  var glide = 0; // eased scroll offset
  var passes = []; // { parcel, start }
  var nextPass = 0;
  var lastInput = 0;
  var lastTime = 0;

  function startPass(now, off) {
    if (passes.length >= 2) return;
    for (var tries = 0; tries < 16; tries++) {
      var q = parcelAt(rightX + RAMP_IN * 0.5 + Math.random() * (strip - RAMP_IN * 0.5), Math.random() * height, off);
      if (q && !q.pass && q.w > 36 && q.h > 26) {
        passes.push({ parcel: q, start: now });
        return;
      }
    }
  }

  // fade in, hold, fade out — slow enough to read as a dissolve, never a blink
  function passLevel(age) {
    if (age < 1.8) return age / 1.8;
    if (age < 4.4) return 1;
    if (age < 6.8) return 1 - (age - 4.4) / 2.4;
    return -1;
  }

  // a radial "light" used as a stroke colour: lines near the cursor take the accent
  function light(x, y, level) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, REACH);
    g.addColorStop(0, "rgb(" + accent + " / " + (0.75 * level).toFixed(3) + ")");
    g.addColorStop(0.5, "rgb(" + accent + " / " + (0.26 * level).toFixed(3) + ")");
    g.addColorStop(1, "rgb(" + accent + " / 0)");
    return g;
  }

  function draw(now) {
    var dt = Math.min(0.1, lastTime ? (now - lastTime) / 1000 : 0.016);
    lastTime = now;
    ctx.clearRect(0, 0, width, height);
    if (side < MIN_SIDE) return;

    var animate = !reduceMotion.matches;
    var target = window.scrollY * PARALLAX;
    glide = animate ? glide + (target - glide) * (1 - Math.exp(-dt / GLIDE)) : target;
    if (Math.abs(target - glide) < 0.05) glide = target;
    var off = glide;
    var k;

    var follow = 1 - Math.exp(-dt / FOLLOW);
    pointer.sx += (pointer.x - pointer.sx) * follow;
    pointer.sy += (pointer.y - pointer.sy) * follow;
    pointer.glow += ((animate && pointer.on ? 1 : 0) - pointer.glow) * (1 - Math.exp(-dt / 0.35));
    var lit = pointer.glow > 0.01;
    ctx.lineWidth = 1;

    if (animate) {
      for (var a = passes.length - 1; a >= 0; a--) {
        var level = passLevel((now - passes[a].start) / 1000);
        passes[a].parcel.pass = Math.max(0, level);
        if (level < 0) passes.splice(a, 1);
      }
    }

    var wrapped = ((off % tileH) + tileH) % tileH;

    if (animate && now > nextPass) {
      startPass(now, off);
      nextPass = now + 5200 + Math.random() * 4200;
    }

    // ── right strip
    var copies = Math.ceil((height + overscan * 2 + wrapped) / tileH) + 1;
    var spot = toPlan(pointer.sx, pointer.sy, wrapped);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rightX, 0, strip, height);
    ctx.clip();
    ctx.translate(rightX + strip / 2, height / 2);
    ctx.rotate(TILT);
    ctx.translate(-strip / 2 - overscan, -height / 2 - overscan - wrapped);
    for (k = 0; k < copies; k++) {
      ctx.save();
      ctx.translate(0, k * tileH);
      ctx.strokeStyle = "rgb(" + ink + " / " + strength + ")";
      ctx.stroke(outlines);
      if (lit) {
        ctx.strokeStyle = light(spot.x, spot.y - k * tileH, pointer.glow);
        ctx.stroke(outlines);
      }
      ctx.restore();
    }
    for (var p = 0; p < parcels.length; p++) {
      var q = parcels[p];
      if (q.pass < 0.01) continue;
      for (k = 0; k < copies; k++) {
        ctx.save();
        ctx.translate(0, k * tileH);
        hatch(q, 0.34 * q.pass);
        ctx.strokeStyle = "rgb(" + signal + " / " + (0.5 * q.pass).toFixed(3) + ")";
        ctx.strokeRect(q.x + 0.5, q.y + 0.5, q.w - 1, q.h - 1);
        ctx.restore();
      }
    }
    ctx.restore();

    // soft edges: fade the strip toward the text, and toward the page edge when
    // the margin is wider than the strip
    var inner = Math.min(RAMP_IN, strip * 0.45);
    var outer = side > strip + 4 ? Math.min(RAMP_OUT, strip * 0.45) : 0;
    var stops = [
      [0, 1],
      [rightX, 1],
      [rightX + inner, 0],
    ];
    if (outer) stops.push([rightX + strip - outer, 0], [rightX + strip, 1]);
    stops.push([width, outer ? 1 : 0]);
    var fade = ctx.createLinearGradient(0, 0, width, 0);
    stops.forEach(function (stop) {
      fade.addColorStop(Math.max(0, Math.min(1, stop[0] / width)), "rgba(0,0,0," + stop[1] + ")");
    });
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  // ── lifecycle ─────────────────────────────────────────────────────────────
  function readTheme() {
    var style = getComputedStyle(root);
    ink = style.getPropertyValue("--mo-field-rgb").trim() || ink;
    accent = style.getPropertyValue("--mo-accent-rgb").trim() || accent;
    signal = style.getPropertyValue("--mo-signal-rgb").trim() || signal;
    strength = parseFloat(style.getPropertyValue("--mo-field-strength")) || strength;
    column = parseFloat(style.getPropertyValue("--max-content-width")) || column;
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    side = Math.floor((width - column) / 2) - GUTTER;
    strip = Math.max(0, Math.min(side, STRIP));
    rightX = width - side;
    overscan = Math.round(Math.max(strip, height) * 0.14) + 40;
    tileH = Math.max(1320, height + overscan * 2 + 120);
    glide = window.scrollY * PARALLAX;
    passes = [];
    if (side >= MIN_SIDE) buildPlan();
  }

  // Full rate while the visitor is moving or scrolling, 30fps otherwise.
  var frame = 0;
  var running = false;

  function loop(now) {
    if (!running) return;
    frame++;
    if (now - lastInput < 1600 || frame % 2 === 0) draw(now);
    requestAnimationFrame(loop);
  }

  function start() {
    if (running || reduceMotion.matches || document.hidden || side < MIN_SIDE) return;
    running = true;
    lastTime = 0;
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
  }

  function refresh() {
    stop();
    readTheme();
    resize();
    draw(performance.now());
    start();
  }

  refresh();

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(refresh, 120);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop();
    else start();
  });

  reduceMotion.addEventListener("change", refresh);

  // the light/dark toggle flips data-theme on <html>
  new MutationObserver(function () {
    readTheme();
    if (!running) draw(performance.now());
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  // rows and cards: a light that tracks the cursor inside them (see --mx / --my in the stylesheet)
  var SPOT = ".publications ol.bibliography > li, .repo-card";
  var spotFrame = 0;

  window.addEventListener(
    "pointermove",
    function (e) {
      if (e.pointerType === "touch") return;
      if (!pointer.on) {
        pointer.sx = e.clientX;
        pointer.sy = e.clientY;
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.on = true;
      lastInput = performance.now();
      if (spotFrame) return;
      spotFrame = requestAnimationFrame(function () {
        spotFrame = 0;
        var el = e.target instanceof Element ? e.target.closest(SPOT) : null;
        if (!el) return;
        var box = el.getBoundingClientRect();
        el.style.setProperty("--mx", e.clientX - box.left + "px");
        el.style.setProperty("--my", e.clientY - box.top + "px");
      });
    },
    { passive: true }
  );

  root.addEventListener("pointerleave", function () {
    pointer.on = false;
  });

  function onScroll() {
    lastInput = performance.now();
    root.classList.toggle("mo-scrolled", window.scrollY > 8);
    if (!running) draw(performance.now());
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // ── nav: one outline that glides to whichever tab is hovered ──────────────
  function initNav() {
    var list = document.querySelector(".navbar-nav");
    var pill = list && list.querySelector(".mo-nav-pill");
    if (!pill) return;
    var home = pill.parentElement;
    var links = list.querySelectorAll(".nav-item > a.nav-link");

    // On phones the tabs are a stacked list (and hidden until the menu opens),
    // so the outline just fills its own row via CSS.
    function rest() {
      if (window.innerWidth < 576) {
        pill.style.width = pill.style.right = pill.style.transform = "";
        return;
      }
      pill.style.right = "auto";
      pill.style.width = home.offsetWidth + "px";
      pill.style.transform = "translateX(0)";
    }

    function moveTo(link) {
      if (!finePointer.matches || window.innerWidth < 576) return;
      pill.style.width = link.offsetWidth + "px";
      pill.style.transform = "translateX(" + (link.getBoundingClientRect().left - home.getBoundingClientRect().left) + "px)";
    }

    rest();
    links.forEach(function (link) {
      link.addEventListener("pointerenter", function () {
        moveTo(link);
      });
      link.addEventListener("focus", function () {
        moveTo(link);
      });
      link.addEventListener("blur", rest);
    });
    list.addEventListener("pointerleave", rest);
    window.addEventListener("resize", rest);
  }

  // ── sections below the fold ease in as they arrive ────────────────────────
  function initReveal() {
    if (reduceMotion.matches || !("IntersectionObserver" in window)) return;
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    document.querySelectorAll(".post > article > *").forEach(function (el) {
      if (el.matches("script, link, style") || el.getBoundingClientRect().top < window.innerHeight) return;
      el.classList.add("mo-reveal");
      observer.observe(el);
    });
  }

  function initUi() {
    initNav();
    initReveal();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initUi);
  else initUi();
})();
