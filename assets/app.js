/*
 * The Usual: everything the pages do.
 *
 *   1. The cart, kept in this browser, and the order it sends to WhatsApp.
 *   2. The menu on small screens.
 *   3. The product page: picking a scent, and a can you can turn.
 *   4. The home page scene, where the can turns as you scroll.
 *
 * Without this file the pages still read fine and the WhatsApp links still
 * work. Only filling a cart needs it.
 */
(function () {
  "use strict";

  var doc = document, root = doc.documentElement;
  var data = JSON.parse(doc.getElementById("catalog").textContent);
  var THINGS = data.variants;            // id -> { t: title, u: unit, p: price, pic, shape, job }
  var CART_KEY = "usual.cart.v1", LAST_KEY = "usual.last.v1";
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var TAU = Math.PI * 2;
  var REST = { can: -0.26, spray: -0.30 };   // the angle the still pictures were taken at

  function $(sel, el) { return (el || doc).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
  function rupee(n) { return "₹" + n.toLocaleString("en-IN"); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function plural(n) { return n === 1 ? "item" : "items"; }
  function watch(query, fn) { if (query.addEventListener) query.addEventListener("change", fn); else query.addListener(fn); }

  /* ------------------------------------------------------------------ */
  /* 1. The cart                                                          */
  /* ------------------------------------------------------------------ */

  function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private window: the cart lasts for this page only */ }
  }

  // keep only things we sell, in the order of the catalogue
  function tidy(items) {
    var out = {};
    Object.keys(THINGS).forEach(function (id) {
      var n = items ? Math.floor(Number(items[id])) : 0;
      if (n > 0) out[id] = Math.min(n, 999);
    });
    return out;
  }

  var cart, last;
  function recall() {
    cart = tidy(load(CART_KEY));
    last = tidy((load(LAST_KEY) || {}).items);
  }
  recall();

  var sent = false;                      // true right after "Send order on WhatsApp", until the order changes
  var drawer = doc.getElementById("cart");
  var modal = typeof drawer.showModal === "function";
  var live = $("[data-live]");
  var wide = window.matchMedia("(min-width: 641px)");
  var headerSeen = true;                 // is the Cart button at the top of the page on screen?

  function count(items) { var n = 0; for (var id in items) n += items[id]; return n; }
  function total(items) { var n = 0; for (var id in items) n += items[id] * THINGS[id].p; return n; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }   // both are in catalogue order
  function name(id) { return THINGS[id].t + ", " + THINGS[id].u; }
  function summary(items) {
    return Object.keys(items).map(function (id) { return items[id] + " x " + THINGS[id].t; }).join(", ");
  }
  // the message that opens in WhatsApp
  function message(items) {
    var lines = Object.keys(items).map(function (id) {
      return items[id] + " x " + name(id) + " = " + rupee(items[id] * THINGS[id].p);
    });
    return ["Hi The Usual, here is my order:"].concat(lines, "Total before GST: " + rupee(total(items))).join("\n");
  }
  function say(text) { live.textContent = text; }

  // one Add button with its plus and minus
  function drawBuy(el) {
    var id = el.getAttribute("data-buy"), n = cart[id] || 0;
    var add = $("[data-add]", el), qty = $(".qty", el);
    add.hidden = n > 0;
    qty.hidden = n === 0;
    add.setAttribute("aria-label", add.textContent.trim() + ": " + name(id));   // starts with the words on the button
    qty.setAttribute("aria-label", "How many: " + name(id));
    $("[data-n]", qty).textContent = n || 1;
    $("[data-dec]", qty).setAttribute("aria-label", n > 1 ? "One less" : "Remove " + THINGS[id].t);
  }

  // the lines inside the cart panel
  function drawLines() {
    var list = $("[data-cart-lines]");
    var focus = doc.activeElement, held = focus && focus.closest ? focus.closest("[data-line]") : null;
    var heldId = held && held.getAttribute("data-line"), heldBtn = held && (focus.hasAttribute("data-inc") ? "[data-inc]" : "[data-dec]");
    list.textContent = "";
    Object.keys(cart).forEach(function (id) {
      var thing = THINGS[id], n = cart[id], li = doc.createElement("li");
      li.setAttribute("data-line", id);
      if (!thing.pic) li.className = "no-pic";
      li.innerHTML =
        (thing.pic ? '<img src="/assets/shots/card-' + thing.pic + '.webp" width="54" height="69" alt="">' : "") +
        '<h3></h3><p class="line-sum"></p><p class="line-unit"></p>' +
        '<div class="qty" role="group"><button type="button" data-dec>−</button><output data-n></output>' +
        '<button type="button" data-inc aria-label="One more">+</button></div>';
      $("h3", li).textContent = thing.t;
      $(".line-sum", li).textContent = rupee(n * thing.p);
      $(".line-unit", li).textContent = thing.u + ", " + rupee(thing.p) + " each";
      $("[data-n]", li).textContent = n;
      $(".qty", li).setAttribute("aria-label", "How many: " + name(id));
      $("[data-dec]", li).setAttribute("aria-label", n > 1 ? "One less" : "Remove " + thing.t);
      list.appendChild(li);
    });
    if (!heldId) return;
    // the list was rebuilt: put the keyboard back where it was, or on Close if that line is gone
    var back = $('[data-line="' + heldId + '"] ' + heldBtn, list) || $("[data-cart-close]");
    back.focus();
  }

  function draw() {
    var n = count(cart), sum = rupee(total(cart)), hasLast = count(last) > 0;
    $$("[data-cart-count]").forEach(function (el) { el.textContent = n; });
    $$("[data-cart-total]").forEach(function (el) { el.textContent = sum; });
    $$("[data-cart-noun]").forEach(function (el) { el.textContent = plural(n); });
    $$(".cart").forEach(function (el) { el.setAttribute("aria-label", "Cart, " + n + " " + plural(n)); });
    $$("[data-buy]").forEach(drawBuy);
    drawLines();

    $("[data-cart-empty]").hidden = n > 0 || sent;
    $("[data-cart-sent]").hidden = !sent;
    $("[data-cart-foot]").hidden = n === 0;
    $("[data-cart-send]").href = "https://wa.me/" + data.wa + "?text=" + encodeURIComponent(message(cart));

    // "Last time": in the panel when it differs from the cart, and in the band above the footer
    $("[data-last]").hidden = !hasLast || same(cart, last);
    $$("[data-last-text]").forEach(function (el) { el.textContent = summary(last); });
    $$("[data-again-last]").forEach(function (el) { el.hidden = !hasLast; });
    $$("[data-again-none]").forEach(function (el) { el.hidden = hasLast; });

    drawBar();
    doc.body.classList.toggle("has-order", n > 0);
  }

  // The bar at the bottom of the screen that leads to the cart. On a wide screen it
  // only shows once the Cart button at the top has scrolled away.
  function drawBar() {
    $("[data-orderbar]").hidden = count(cart) === 0 || drawer.hasAttribute("open") || (wide.matches && headerSeen);
  }

  function bump() {
    $$(".cart b").forEach(function (b) {
      b.classList.add("is-bump");
      setTimeout(function () { b.classList.remove("is-bump"); }, 180);
    });
  }

  function change(id, n) {
    var before = cart[id] || 0;
    n = clamp(n, 0, 999);
    if (n === before) return;
    if (n) cart[id] = n; else delete cart[id];
    cart = tidy(cart);
    sent = false;
    save(CART_KEY, cart);
    draw();
    bump();
    var all = count(cart), tail = all + " " + plural(all) + " in your cart, " + rupee(total(cart)) + ".";
    say(n === 0 ? "Removed " + THINGS[id].t + ". " + tail
      : before === 0 ? "Added " + name(id) + ". " + tail
      : THINGS[id].t + ": " + n + ". " + tail);
  }

  function openDrawer() {
    if (drawer.hasAttribute("open")) return;
    // stop the page behind from scrolling, without it jumping sideways when its scrollbar goes
    root.style.paddingRight = (window.innerWidth - root.clientWidth) + "px";
    root.classList.add("is-locked");
    if (modal) drawer.showModal(); else { drawer.classList.add("is-plain"); drawer.setAttribute("open", ""); }
    draw();
  }
  function closed() {
    root.classList.remove("is-locked");
    root.style.paddingRight = "";
    sent = false;
    draw();
  }
  function shut() {
    drawer.classList.remove("is-closing");
    if (modal) drawer.close(); else { drawer.removeAttribute("open"); closed(); }
  }
  function closeDrawer() {
    if (!drawer.hasAttribute("open") || drawer.classList.contains("is-closing")) return;
    if (calm.matches || !modal) { shut(); return; }
    drawer.classList.add("is-closing");            // lets it slide out first
    setTimeout(shut, 170);
  }
  drawer.addEventListener("close", closed);
  drawer.addEventListener("cancel", function (e) { e.preventDefault(); closeDrawer(); });       // Escape
  drawer.addEventListener("click", function (e) { if (e.target === drawer) closeDrawer(); });   // the dimmed page behind

  doc.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("button, a") : null;
    if (!t) return;

    if (t.hasAttribute("data-add")) {
      var box = t.closest("[data-buy]");
      change(box.getAttribute("data-buy"), 1);
      $("[data-inc]", box).focus();
    } else if (t.hasAttribute("data-inc") || t.hasAttribute("data-dec")) {
      var host = t.closest("[data-buy], [data-line]");
      var id = host.getAttribute("data-buy") || host.getAttribute("data-line");
      var n = (cart[id] || 0) + (t.hasAttribute("data-inc") ? 1 : -1);
      change(id, n);
      if (n === 0 && host.hasAttribute("data-buy")) $("[data-add]", host).focus();
    } else if (t.hasAttribute("data-cart-open")) {
      openDrawer();
    } else if (t.hasAttribute("data-cart-close")) {
      closeDrawer();
    } else if (t.hasAttribute("data-last-fill")) {
      cart = tidy(last);
      sent = false;
      save(CART_KEY, cart);
      openDrawer();
      draw();
      bump();
      $("[data-cart-send]").focus();
      say("Your last order is back: " + summary(cart) + ".");
    } else if (t.hasAttribute("data-cart-send")) {
      // The link itself opens WhatsApp. Remember this order as the usual one, then
      // empty the cart once the link has been followed.
      last = tidy(cart);
      save(LAST_KEY, { items: last, at: Date.now() });
      setTimeout(function () {
        cart = {};
        save(CART_KEY, cart);
        sent = true;
        draw();
        $("[data-cart-close]").focus();
        say("Your order is open in WhatsApp. Press send there.");
      }, 600);
    }
  });

  // another tab changed the cart, or the page came back from the browser's back button
  window.addEventListener("storage", function (e) {
    if (e.key === null || e.key === CART_KEY || e.key === LAST_KEY) { recall(); draw(); }
  });
  window.addEventListener("pageshow", function (e) { if (e.persisted) { recall(); draw(); } });

  draw();

  /* ------------------------------------------------------------------ */
  /* 2. The menu on small screens                                         */
  /* ------------------------------------------------------------------ */

  var bar = $(".top"), menuBtn = $(".menu-btn");
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (seen) { headerSeen = seen[seen.length - 1].isIntersecting; drawBar(); }).observe(bar);
  } else {
    headerSeen = false;
  }
  watch(wide, drawBar);
  function setMenu(open) {
    bar.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.textContent = open ? "Close" : "Menu";
  }
  menuBtn.addEventListener("click", function () {
    var open = !bar.classList.contains("is-open");
    setMenu(open);
    // the links sit before this button in the page, so step into them: Tab then walks on through the menu
    if (open) { var first = $(".nav a"); if (first) first.focus(); }
  });
  $(".nav").addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  doc.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && bar.classList.contains("is-open")) { setMenu(false); menuBtn.focus(); }
  });

  /* ------------------------------------------------------------------ */
  /* The 3D can, shared by the product page and the scene                 */
  /* ------------------------------------------------------------------ */

  var viewerScript = null;
  function loadViewer() {
    if (!viewerScript) {
      viewerScript = new Promise(function (ok, fail) {
        var s = doc.createElement("script");
        s.src = data.viewer;
        s.async = true;
        s.onload = function () {
          if (window.UsualViewer && window.UsualViewer.supported()) ok(window.UsualViewer); else fail(new Error("no webgl"));
        };
        s.onerror = function () { fail(new Error("viewer did not load")); };
        doc.head.appendChild(s);
      });
    }
    return viewerScript;
  }

  // shapes and label pictures for a list of things: { shapes: {can: mesh}, art: {pic: {f, b}} }
  function loadKit(Viewer, pics, shapes) {
    var kit = { shapes: {}, art: {} };
    return Promise.all(
      shapes.map(function (s) {
        return Viewer.loadShape("/assets/m/" + s + ".json").then(function (mesh) { kit.shapes[s] = mesh; });
      }).concat(pics.map(function (p) {
        return Promise.all([Viewer.loadImage("/assets/t/" + p + "-f.webp"), Viewer.loadImage("/assets/t/" + p + "-b.webp")])
          .then(function (pair) { kit.art[p] = { f: pair[0], b: pair[1] }; });
      }))
    ).then(function () { return kit; });
  }

  // put one thing in the viewer, and optionally the thing it is turning into
  function dress(viewer, kit, shape, pic, nextPic) {
    var a = kit.art[pic], b = kit.art[nextPic || pic];
    viewer.setShape(shape, kit.shapes[shape]);
    viewer.setTexture(0, a.f); viewer.setTexture(1, a.b);
    viewer.setTexture(2, b.f); viewer.setTexture(3, b.b);
  }

  function unique(list) { return list.filter(function (x, i) { return x && list.indexOf(x) === i; }); }
  function whenIdle(fn) {
    function go() { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 200); }
    if (doc.readyState === "complete") go(); else window.addEventListener("load", go);
  }

  /* ------------------------------------------------------------------ */
  /* 3. The product page                                                  */
  /* ------------------------------------------------------------------ */

  function startProduct(el) {
    var stage = $(".pdp-stage", el), still = $("[data-pdp-still]", el), canvas = $("[data-pdp-canvas]", el), hint = $("[data-pdp-hint]", el);
    var radios = $$('input[name="variant"]', el), box = $("[data-pdp-buy] [data-buy]", el);
    var id = box.getAttribute("data-buy"), shape = THINGS[id].shape;
    var viewer = null, kit = null, yaw = REST[shape], speed = 0, frame = 0, move = null, dragX = null;

    function paint() { viewer.yaw = yaw; viewer.draw(); }

    // Once the pack can turn, the stage is a slider: it has a name, says how far it is turned,
    // and turns with the left and right arrow keys as well as by dragging.
    var dragHint = hint.textContent;
    function tell() {
      if (!viewer) return;
      var turns = (yaw - REST[shape]) / TAU;
      var deg = Math.round((turns - Math.floor(turns)) * 360) % 360;
      stage.setAttribute("aria-label", "Turn the picture: " + name(id));
      stage.setAttribute("aria-valuenow", deg);
      stage.setAttribute("aria-valuetext", deg === 0 ? "Front" : "Turned " + deg + " degrees");
    }

    // runs fn(0..1) over ms, then done()
    function run(ms, fn, done) {
      var t0 = performance.now();
      cancelAnimationFrame(frame);
      if (move) move();                       // finish whatever was running
      move = done;
      (function step(now) {
        var p = clamp((now - t0) / ms, 0, 1);
        fn(p);
        paint();
        if (p < 1) frame = requestAnimationFrame(step); else { move = null; done(); paint(); }
      })(t0);
    }

    function choose(next) {
      if (!THINGS[next] || next === id) return;
      var from = id, thing = THINGS[next];
      id = next;
      tell();
      $("[data-pdp-price]", el).textContent = rupee(thing.p);
      $("[data-pdp-unit]", el).textContent = thing.u + ", before GST";
      still.src = "/assets/shots/card-" + thing.pic + ".webp";
      still.alt = name(id);
      box.setAttribute("data-buy", id);
      drawBuy(box);
      radios.forEach(function (r) { r.checked = r.value === id; });
      if (history.replaceState) history.replaceState(null, "", "#" + id);
      if (!viewer) return;
      // the can turns once and comes round as the new scent
      var start = yaw;
      function settle() { dress(viewer, kit, shape, THINGS[id].pic); viewer.mix = 0; yaw = start; }
      if (calm.matches) { settle(); paint(); return; }
      dress(viewer, kit, shape, THINGS[from].pic, thing.pic);
      run(700, function (p) {
        var e = smooth(p);
        yaw = start + TAU * e;
        viewer.mix = smooth((e - 0.25) / 0.5);
      }, settle);
    }

    radios.forEach(function (r) { r.addEventListener("change", function () { if (r.checked) choose(r.value); }); });
    function fromAddress() {
      var want = location.hash.slice(1);
      if (data.was && data.was.hasOwnProperty(want)) want = data.was[want];   // an ending from the earlier site, such as #rose
      if (radios.some(function (r) { return r.value === want; })) choose(want);
    }
    window.addEventListener("hashchange", fromAddress);
    fromAddress();

    whenIdle(function () {
      var pics = unique(radios.map(function (r) { return THINGS[r.value].pic; }).concat(THINGS[id].pic));
      loadViewer().then(function (Viewer) {
        return loadKit(Viewer, pics, [shape]).then(function (got) {
          kit = got;
          viewer = new Viewer(canvas, { fit: 0.80, pitch: 0.10, shadow: 0.34, shadowColor: [0.294, 0.059, 0.137], maxDpr: 2 });
          dress(viewer, kit, shape, THINGS[id].pic);
          viewer.resize();
          paint();
          stage.classList.add("is-3d");
          hint.hidden = false;
          stage.tabIndex = 0;
          stage.setAttribute("role", "slider");
          stage.setAttribute("aria-orientation", "horizontal");
          stage.setAttribute("aria-valuemin", "0");
          stage.setAttribute("aria-valuemax", "359");
          tell();
          if (window.ResizeObserver) new ResizeObserver(function () { viewer.resize(); paint(); }).observe(canvas);
          if (!calm.matches) {
            // a small turn on arrival shows that it turns
            var rest = yaw;
            run(900, function (p) { yaw = rest - 0.9 * (1 - smooth(p)) * (1 - p); }, function () { yaw = rest; });
          }
        });
      }).catch(function () { /* no 3D here: the still picture stays */ });
    });

    function coast() {
      cancelAnimationFrame(frame);
      (function step() {
        yaw += speed;
        speed *= 0.93;
        paint();
        if (Math.abs(speed) > 0.0006) frame = requestAnimationFrame(step); else tell();
      })();
    }
    stage.addEventListener("pointerdown", function (e) {
      if (!viewer || e.button) return;
      cancelAnimationFrame(frame);
      if (move) { move(); move = null; }
      dragX = e.clientX;
      speed = 0;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add("is-drag");
    });
    stage.addEventListener("pointermove", function (e) {
      if (dragX === null) return;
      speed = (e.clientX - dragX) * 0.011;
      dragX = e.clientX;
      yaw += speed;
      hint.hidden = true;
      paint();
    });
    function drop() {
      if (dragX === null) return;
      dragX = null;
      stage.classList.remove("is-drag");
      if (calm.matches) { speed = 0; tell(); } else coast();
    }
    stage.addEventListener("pointerup", drop);
    stage.addEventListener("pointercancel", drop);
    stage.addEventListener("lostpointercapture", drop);

    stage.addEventListener("keydown", function (e) {
      var turn = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!viewer || (!turn && e.key !== "Home")) return;
      e.preventDefault();
      cancelAnimationFrame(frame);
      if (move) { move(); move = null; }
      speed = 0;
      yaw = turn ? yaw + turn * TAU / 24 : REST[shape];      // 15 degrees a press; Home shows the front again
      hint.hidden = true;
      paint();
      tell();
    });
    stage.addEventListener("focus", function () {
      if (!viewer || !stage.matches(":focus-visible")) return;
      hint.textContent = "Left and right arrow keys turn it";
      hint.hidden = false;
    });
    stage.addEventListener("blur", function () { hint.textContent = dragHint; });
  }

  /* ------------------------------------------------------------------ */
  /* 4. The scene: one can at a time, turning as you scroll               */
  /* ------------------------------------------------------------------ */

  function startScene(el) {
    var steps = $$("[data-step]", el), N = steps.length;
    var pin = $(".scene-pin", el), stage = $(".scene-stage", el), canvas = $("[data-scene-canvas]", el), floor = $("[data-scene-floor]", el);
    var marks = $$(".scene-tally rect, .scene-tally path", el);
    var HOLD = 0.45;             // the share of each step where the can nearly rests, so the words can be read
    var TAIL = 0.6;              // the last step has no turn after it, so it is shorter
    var SPAN = N - 1 + TAIL;     // the length of the whole scene, counted in steps
    var DRIFT = 0.3;             // how far the can creeps round while it rests
    var LIFT = 150;              // how far a can rises when a different bottle takes its place
    var SHADOW = { floor: [0.04, 0.10, 0.34], glass: [0.12, 0.32, 0.48] };
    var roomy = window.matchMedia("(min-height: 560px)");
    var units = !!(window.CSS && CSS.supports && CSS.supports("height", "1svh"));
    var info = steps.map(function (s) {
      return { pic: s.getAttribute("data-pic"), shape: s.getAttribute("data-shape"), job: s.getAttribute("data-job") };
    });
    var on = false, viewer = null, kit = null, want = 0, at = 0, frame = 0, then = 0, active = -1, wipe = -1;

    // where the scroll is, counted in steps
    function read() {
      var box = el.getBoundingClientRect(), travel = box.height - pin.offsetHeight;
      want = travel > 0 ? clamp(-box.top / travel, 0, 1) * SPAN : 0;
    }

    // the 3D can sits exactly where the still picture of the step is
    function place() {
      var best = null, home = pin.getBoundingClientRect();
      steps.forEach(function (s) {
        var r = $(".step-pic", s).getBoundingClientRect();
        if (!best || r.height < best.height) best = r;
      });
      stage.style.left = (best.left - home.left) + "px";
      stage.style.top = (best.top - home.top) + "px";
      stage.style.width = best.width + "px";
      stage.style.height = best.height + "px";
      if (viewer) viewer.resize();
    }

    function pose(i, u, turn) {
      var a = info[i], b = info[Math.min(N - 1, i + 1)];
      var rest = REST[a.shape] + (REST[b.shape] - REST[a.shape]) * turn;
      viewer.yaw = rest + TAU * turn + DRIFT * (u - turn);
      if (a.shape === b.shape) {
        // same bottle, next scent: the liquid changes while the back faces you
        dress(viewer, kit, a.shape, a.pic, b.pic);
        viewer.mix = smooth((turn - 0.25) / 0.5);
        viewer.alpha = 1;
        viewer.offsetY = 0;
        viewer.opts.shadowColor = SHADOW[a.job];
      } else {
        // a different bottle: this one lifts away, the next one is set down
        var first = turn < 0.5, gone = first ? smooth((turn - 0.2) / 0.3) : 1 - smooth((turn - 0.5) / 0.3);
        var now = first ? a : b;
        dress(viewer, kit, now.shape, now.pic);
        viewer.mix = 0;
        viewer.alpha = 1 - gone;
        viewer.offsetY = LIFT * gone;
        viewer.opts.shadowColor = SHADOW[now.job];
      }
      viewer.draw();
    }

    function apply(f) {
      var i = clamp(Math.floor(f), 0, N - 1), u = f - i, final = i === N - 1;
      var turn = final ? 0 : smooth((u - HOLD) / (1 - HOLD));
      var now = turn > 0.5 ? i + 1 : i;
      if (now !== active) {
        active = now;
        steps.forEach(function (s, k) { s.classList.toggle("is-on", k === now); });
        el.classList.toggle("is-glass", info[now].job === "glass");
      }
      // the tally fills one stroke per step; the slash crosses at the end
      marks.forEach(function (m, k) { m.classList.toggle("is-on", k < N ? k <= now : f > SPAN - 0.3); });
      // the floor changes colour with the job, in step with the scroll
      var next = info[Math.min(N - 1, i + 1)];
      var w = info[i].job === "glass" ? 1 : next.job === "glass" ? smooth((turn - 0.1) / 0.8) : 0;
      w = Math.round(w * 500) / 500;
      if (w !== wipe) { wipe = w; floor.style.setProperty("--wipe", w); }
      if (viewer) pose(i, u, turn);
    }

    // follow the scroll a little softly, so a mouse wheel does not make the can jump
    function tick(now) {
      // time since the last frame; the first frame after a pause counts as one ordinary frame
      var dt = then ? clamp(now - then, 0, 64) : 16;
      then = now;
      at += (want - at) * (1 - Math.exp(-dt / 110));
      if (Math.abs(want - at) < 0.0008) at = want;
      apply(at);
      frame = at === want ? 0 : requestAnimationFrame(tick);
    }
    function follow() {
      if (!on) return;
      read();
      if (!frame && want !== at) { then = 0; frame = requestAnimationFrame(tick); }
    }

    function refit() {
      if (!on) return;
      place();
      read();
      at = want;
      apply(at);
    }

    function check() {
      var should = units && roomy.matches && !calm.matches;
      if (should === on) return;
      on = should;
      el.classList.toggle("is-live", on);
      if (on) { el.style.setProperty("--span", SPAN); active = -1; refit(); }
      else { cancelAnimationFrame(frame); frame = 0; }
    }

    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", refit);
    if (window.ResizeObserver) new ResizeObserver(refit).observe(pin);
    watch(roomy, check);
    watch(calm, check);
    check();

    whenIdle(function () {
      if (!on) return;
      loadViewer().then(function (Viewer) {
        return loadKit(Viewer, unique(info.map(function (s) { return s.pic; })), unique(info.map(function (s) { return s.shape; })))
          .then(function (got) {
            kit = got;
            viewer = new Viewer(canvas, { fit: 0.80, pitch: 0.10, shadow: 0.38, shadowColor: SHADOW.floor, maxDpr: 2 });
            refit();
            el.classList.add("is-3d");
          });
      }).catch(function () { /* no 3D here: the still pictures change instead */ });
    });
  }

  var pdp = $("[data-pdp]"), scene = $("[data-scene]");
  if (pdp) startProduct(pdp);
  if (scene) startScene(scene);
})();
