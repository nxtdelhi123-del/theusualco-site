/*
 * The Usual Co: everything the shop pages do.
 *
 *   1. The cart, kept in this browser, and the order it sends to WhatsApp.
 *   2. The menu on small screens.
 *   3. The product page: picking a scent, and a can you can turn.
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

  function $(sel, el) { return (el || doc).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
  function rupee(n) { return "₹" + n.toLocaleString("en-IN"); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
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
    return ["Hello The Usual Co. Here is my order:"].concat(lines, "Total before GST: " + rupee(total(items))).join("\n");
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
        (thing.pic ? '<img src="/assets/shots/' + thing.pic + '.webp" width="60" height="72" alt="">' : "") +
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
  /* 3. The product page: a can photographed from 96 sides, turned by hand */
  /* ------------------------------------------------------------------ */

  function startProduct(el) {
    var stage = $(".pdp-stage", el), still = $("[data-pdp-still]", el), canvas = $("[data-pdp-canvas]", el);
    var none = $("[data-pdp-none]", el), hint = $("[data-pdp-hint]", el);
    var radios = $$('input[name="variant"]', el), box = $("[data-pdp-buy] [data-buy]", el);
    if (!canvas || !radios.length) return;               // one pack and nothing to turn: the picture is enough
    var N = 96, REST = 88, DEG = 0.42;                   // sides, the side it stands on, degrees a pixel of drag turns it
    var id = box.getAttribute("data-buy"), ctx = canvas.getContext("2d");
    var frames = {}, at = REST, dragX = null, speed = 0, raf = 0, then = 0, dragHint = hint.textContent;

    function mod(x) { return ((x % N) + N) % N; }
    function url(scent, i, size) { return "/landing/can/" + scent + "/" + size + "/" + ("00" + i).slice(-3) + ".webp"; }
    function get(scent, i, size) {
      var key = scent + size + i, img = frames[key];
      if (img) return img;
      img = frames[key] = new Image();
      img.onload = function () { img.ok = true; paint(); };
      img.src = url(scent, i, size);
      return img;
    }
    // the picture nearest to side i that has arrived, the sharp one when the can stands still
    function nearest(scent, i) {
      for (var d = 0; d <= 12; d++) {
        for (var k = 0; k < 2; k++) {
          var j = mod(k ? i - d : i + d);
          var img = frames[scent + "l" + j]; if (img && img.ok) return img;
          img = frames[scent + "s" + j]; if (img && img.ok) return img;
        }
      }
      return null;
    }
    function paint() {
      var scent = THINGS[id].turn, i = mod(Math.round(at)), img = scent && nearest(scent, i);
      if (!img) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      stage.classList.add("is-drawn");
    }
    function rest() {                                    // it has stopped: fetch the sharp picture of this side
      if (THINGS[id].turn) get(THINGS[id].turn, mod(Math.round(at)), "l");
      paint();
      tell();
    }
    function fetchRound(step) {
      var scent = THINGS[id].turn;
      if (scent) for (var i = 0; i < N; i += step) get(scent, mod(REST + i), "s");
    }
    function tell() {
      var deg = Math.round(mod(at - REST) * 360 / N) % 360;
      stage.setAttribute("aria-label", "Turn the can: " + name(id));
      stage.setAttribute("aria-valuenow", deg);
      stage.setAttribute("aria-valuetext", deg === 0 ? "Front" : "Turned " + deg + " degrees");
    }

    function show() {
      var thing = THINGS[id], turns = !!thing.turn;
      stage.setAttribute("data-pic", id);
      still.hidden = canvas.hidden = !turns;
      none.hidden = turns;
      none.textContent = turns ? "" : name(id).replace(/^[^,]*, /, "") + ". Picture to come.";
      stage.tabIndex = turns ? 0 : -1;
      hint.hidden = !turns;
      if (turns) {
        still.src = url(thing.turn, REST, "l");
        still.alt = name(id);
        if (!nearest(thing.turn, mod(Math.round(at)))) stage.classList.remove("is-drawn");
        rest();
        whenIdle(function () { fetchRound(4); });
      }
    }
    function choose(next) {
      if (!THINGS[next] || next === id) return;
      id = next;
      $("[data-pdp-price]", el).textContent = rupee(THINGS[id].p);
      $("[data-pdp-unit]", el).textContent = THINGS[id].u + ", before GST";
      box.setAttribute("data-buy", id);
      drawBuy(box);
      radios.forEach(function (r) { r.checked = r.value === id; });
      if (history.replaceState) history.replaceState(null, "", "#" + id);
      show();
    }
    radios.forEach(function (r) { r.addEventListener("change", function () { if (r.checked) choose(r.value); }); });
    function fromAddress() {
      var want = location.hash.slice(1);
      if (data.was && data.was.hasOwnProperty(want)) want = data.was[want];   // an ending from the earlier site, such as #rose
      if (radios.some(function (r) { return r.value === want; })) choose(want);
    }
    window.addEventListener("hashchange", fromAddress);

    stage.setAttribute("role", "slider");
    stage.setAttribute("aria-orientation", "horizontal");
    stage.setAttribute("aria-valuemin", "0");
    stage.setAttribute("aria-valuemax", "359");
    show();
    fromAddress();

    function coast(now) {
      var dt = then ? Math.min(now - then, 50) : 16;
      then = now;
      at += speed * dt;
      speed *= Math.exp(-dt / 220);
      if (Math.abs(speed) > 0.002) { raf = requestAnimationFrame(coast); paint(); } else { raf = 0; rest(); }
    }
    function halt() { cancelAnimationFrame(raf); raf = 0; then = 0; speed = 0; }
    stage.addEventListener("pointerdown", function (e) {
      if (!THINGS[id].turn || e.button) return;
      halt();
      fetchRound(1);
      dragX = e.clientX; then = e.timeStamp;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add("is-drag");
    });
    stage.addEventListener("pointermove", function (e) {
      if (dragX === null) return;
      var step = (e.clientX - dragX) * DEG * N / 360, dt = e.timeStamp - then;
      if (dt > 0) speed = 0.6 * speed + 0.4 * step / dt;
      dragX = e.clientX; then = e.timeStamp;
      at += step;
      hint.hidden = true;
      paint();
    });
    function drop(e) {
      if (dragX === null) return;
      if (calm.matches || e.type !== "pointerup" || e.timeStamp - then > 60) speed = 0;
      speed = clamp(speed, -0.2, 0.2);
      dragX = null; then = 0;
      stage.classList.remove("is-drag");
      if (speed) raf = requestAnimationFrame(coast); else rest();
    }
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (t) { stage.addEventListener(t, drop); });
    stage.addEventListener("dragstart", function (e) { e.preventDefault(); });
    stage.addEventListener("keydown", function (e) {
      var turn = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!THINGS[id].turn || (!turn && e.key !== "Home")) return;
      e.preventDefault();
      halt();
      at = turn ? Math.round(at) + turn * 4 : REST;      // 15 degrees a press; Home shows the front again
      hint.hidden = true;
      rest();
    });
    stage.addEventListener("focus", function () {
      if (!stage.matches(":focus-visible")) return;
      hint.textContent = "Left and right arrow keys turn it";
      hint.hidden = false;
    });
    stage.addEventListener("blur", function () { hint.textContent = dragHint; });
  }

  function whenIdle(fn) {
    function go() { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 200); }
    if (doc.readyState === "complete") go(); else window.addEventListener("load", go);
  }

  var pdp = $("[data-pdp]");
  if (pdp) startProduct(pdp);
})();
