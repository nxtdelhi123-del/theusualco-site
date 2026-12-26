/*
 * Small HTML pieces used twice: by build.mjs to write the pages, and by the
 * page itself when the order or the chosen scent changes. Plain strings, no DOM.
 */
var R = (function () {
  "use strict";

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  // 1234567 -> 12,34,567 (the Indian way)
  function group(n) {
    var s = String(Math.round(n)), tail = s.slice(-3), head = s.slice(0, -3);
    return head ? head.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + tail : tail;
  }

  function money(n) { return "₹" + group(n); }

  function icon(id) { return '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-' + id + '"/></svg>'; }

  function wa(site, text) { return "https://wa.me/" + site.whatsapp + "?text=" + encodeURIComponent(text); }

  // "Rose Floor Cleaner", but plain "Glass Cleaner" for both sizes of that
  function fullName(p, v) {
    return p.variants.length > 1 && p.id !== "glass" ? v.label + " " + p.name : p.name;
  }

  // the page of a product, opened on this scent or size
  function href(root, p, v) {
    return root + "shop/" + p.slug + "/" + (p.variants.length > 1 ? "#" + v.id : "");
  }

  function tellLink(site, p, v) {
    return wa(site, "Hi The Usual Co, please tell me when " + fullName(p, v) + " (" + v.unit + ") is ready.");
  }

  // minus, a number you can also type into, plus
  function stepper(vid, qty, label) {
    return '<div class="step" role="group" aria-label="How many, ' + esc(label) + '">' +
      '<button type="button" data-sub="' + vid + '" aria-label="One less"' + (qty ? "" : " disabled") + ">" + icon("minus") + "</button>" +
      '<input class="qty" data-qty="' + vid + '" value="' + qty + '" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" aria-label="Quantity">' +
      '<button type="button" data-add="' + vid + '" aria-label="One more">' + icon("plus") + "</button></div>";
  }

  // On a shop tile: Add until there is one in the order, then the stepper.
  function ctl(p, v, qty) {
    var name = fullName(p, v) + ", " + v.unit;
    return qty
      ? stepper(v.id, qty, name)
      : '<button class="btn btn-ink" type="button" data-add="' + v.id + '" aria-label="Add ' + esc(name) + ' to your order">Add</button>';
  }

  // On a product page: the scent or size picker, the price and the way to add it.
  function buy(site, p, v, qty) {
    var h = "";
    if (p.variants.length > 1) {
      h += '<div class="pick"><p class="pick-label" id="pickLabel">' + esc(p.pick || "Choose") + ": <b>" + esc(v.label) + "</b></p>" +
        '<div class="chips" role="group" aria-labelledby="pickLabel">';
      p.variants.forEach(function (o) {
        h += '<button class="chip" type="button" data-variant="' + o.id + '" aria-pressed="' + (o.id === v.id) + '" style="--cc:' + o.c + '"><i></i>' +
          esc(o.label) + (o.status === "soon" ? " <small>Soon</small>" : "") + "</button>";
      });
      h += "</div></div>";
    }
    if (v.status === "ready") {
      h += '<p class="price"><span class="price-num">' + money(v.price) + '</span> <span class="price-unit">per ' + esc(v.unit) + ", before GST" +
        (v.note ? ". " + esc(v.note) + "." : "") + "</span></p>" +
        '<div class="buy-row">' +
        (qty
          ? stepper(v.id, qty, fullName(p, v) + ", " + v.unit) + '<button class="btn btn-ink btn-big" type="button" data-open-tray>Review order</button>'
          : '<button class="btn btn-ink btn-big btn-wide" type="button" data-add="' + v.id + '">Add to order</button>') +
        "</div>";
    } else {
      h += '<p class="price"><span class="price-num">Coming soon</span> <span class="price-unit">' + esc(v.unit) + ". Not made yet.</span></p>" +
        '<div class="buy-row"><a class="btn btn-ink btn-big btn-wide" target="_blank" rel="noopener" href="' + esc(tellLink(site, p, v)) + '">' +
        icon("wa") + "Tell me when it is ready</a></div>";
    }
    return h;
  }

  return { esc: esc, group: group, money: money, icon: icon, wa: wa, fullName: fullName, href: href, tellLink: tellLink, stepper: stepper, ctl: ctl, buy: buy };
})();

/*
 * The page script: your order (kept on this device), the tray it opens in,
 * and on a product page the scent picker and the bottle you can turn.
 *
 * Nothing here is needed to read the site or to reach us on WhatsApp. If the
 * 3D viewer cannot run, the flat picture stays and everything else works.
 */
(function () {
  "use strict";

  var win = window, doc = document, root = doc.documentElement;
  var DATA = JSON.parse(doc.getElementById("catalog").textContent);
  var SITE = DATA.site, ROOT = DATA.root, PAGE = DATA.page, TAU = Math.PI * 2;
  var MAX = 999;      // most of one thing in an order
  var BULK = 50;      // from here the message asks for the big-order rate
  var reduced = !!(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function $(s, box) { return (box || doc).querySelector(s); }
  function $$(s, box) { return Array.prototype.slice.call((box || doc).querySelectorAll(s)); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function now() { return performance.now(); }
  function wrapAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function is(node, sel) { return !!(node && node.matches && node.matches(sel)); }

  root.classList.add("js");
  (function () { var y = doc.getElementById("year"); if (y) y.textContent = new Date().getFullYear(); })();

  /* ------------------------------------------------------------------ */
  /* The catalog                                                         */
  /* ------------------------------------------------------------------ */
  var P = {}, V = {};
  DATA.products.forEach(function (p) {
    P[p.id] = p;
    p.variants.forEach(function (v) { v.p = p; v.name = R.fullName(p, v); V[v.id] = v; });
  });

  /* ------------------------------------------------------------------ */
  /* What this device remembers: the order in progress, the last order   */
  /* sent, and the name and address typed last time. Nothing leaves the   */
  /* device until WhatsApp opens.                                         */
  /* ------------------------------------------------------------------ */
  var KEY_CART = "tuc.cart.v2", KEY_LAST = "tuc.last.v2", KEY_WHO = "tuc.who.v1";
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: carry on */ } }
  };

  // keep only things that can still be ordered
  function clean(list) {
    var out = [], seen = {};
    if (!Array.isArray(list)) return out;
    list.forEach(function (it) {
      if (!Array.isArray(it)) return;
      var v = V[it[0]], q = Math.floor(Number(it[1]));
      if (!v || v.status !== "ready" || seen[v.id] || !(q >= 1)) return;
      seen[v.id] = 1;
      out.push([v.id, Math.min(q, MAX)]);
    });
    return out;
  }
  function text(s, n) { return typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : ""; }

  var cart, last, who;      // cart is [[id, how many], ...] in the order things were added
  function recall() {
    cart = clean(store.get(KEY_CART));
    var raw = store.get(KEY_LAST), items = raw && clean(raw.items);
    last = items && items.length ? { items: items, at: raw.at } : null;
    var w = store.get(KEY_WHO) || {};
    who = { name: text(w.name, 80), place: text(w.place, 160) };
  }
  recall();

  function qtyOf(id) { for (var i = 0; i < cart.length; i++) if (cart[i][0] === id) return cart[i][1]; return 0; }
  function setQty(id, q) {
    var v = V[id];
    if (!v || v.status !== "ready") return false;
    q = clamp(Math.floor(q) || 0, 0, MAX);
    for (var i = 0; i < cart.length; i++) {
      if (cart[i][0] === id) { if (q) cart[i][1] = q; else cart.splice(i, 1); return true; }
    }
    if (q) cart.push([id, q]);
    return true;
  }
  function total(items) { return items.reduce(function (s, it) { return s + it[1] * V[it[0]].price; }, 0); }
  function count(items) { return items.reduce(function (s, it) { return s + it[1]; }, 0); }
  function things(n) { return n + (n === 1 ? " item" : " items"); }
  function summary(items) { return things(count(items)) + ", ₹" + R.group(total(items)); }

  // the WhatsApp message, exactly as it will be typed out
  function message(items, w) {
    var out = ["Hi The Usual Co, here is my usual:"];
    items.forEach(function (it) {
      var v = V[it[0]];
      out.push(it[1] + " x " + v.name + " (" + v.unit + ") = ₹" + R.group(it[1] * v.price));
    });
    out.push("Total before GST: ₹" + R.group(total(items)));
    if (count(items) >= BULK) out.push("That is " + BULK + " or more. Please share your big-order rate.");
    if (w.name) out.push("Name: " + w.name);
    if (w.place) out.push("Deliver to: " + w.place);
    return out.join("\n");
  }

  /* ------------------------------------------------------------------ */
  /* Page pieces. The tray is on every page; the rest depends on the page */
  /* ------------------------------------------------------------------ */
  var el = {
    top: $("#top"), orderBtn: $("#orderBtn"), orderN: $("#orderN"), orderSr: $("#orderSr"),
    bar: $("#bar"), barTotal: $("#barTotal"), barNote: $("#barNote"),
    shade: $("#shade"), tray: $("#tray"), trayTitle: $("#trayH"), trayLines: $("#trayLines"), trayWho: $("#trayWho"),
    trayFoot: $("#trayFoot"), trayTotal: $("#trayTotal"), trayBulk: $("#trayBulk"), traySend: $("#traySend"),
    whoName: $("#whoName"), whoPlace: $("#whoPlace"),
    preview: $("#preview"), previewNote: $("#previewNote"), previewCta: $("#previewCta"),
    pdp: $("#pdp"), stage: $("#stage"), stageImg: $("#stageImg"), buy: $("#buy"), says: $("#says"), specUnit: $("#specUnit"),
    toast: $("#toast"), live: $("#live")
  };
  var behind = $$("body > header, body > main, body > footer, #bar");   // everything the tray covers
  var shopUrl = ROOT + "shop/";

  var KEYS = ["data-qty", "data-add", "data-sub", "data-variant", "data-remove", "data-same", "data-open-tray", "data-close-tray"];
  function keyOf(a) {
    for (var i = 0; i < KEYS.length; i++) {
      if (a.hasAttribute(KEYS[i])) return "[" + KEYS[i] + (a.getAttribute(KEYS[i]) ? '="' + a.getAttribute(KEYS[i]) + '"]' : "]");
    }
    return null;
  }
  // Replace what is inside a box without losing the keyboard's place in it.
  function swap(box, html) {
    var a = doc.activeElement, had = !!a && a !== box && box.contains(a), key = had ? keyOf(a) : null;
    box.innerHTML = html;
    if (!had) return;
    var t = key && box.querySelector(key + ":not([disabled])");
    if (!t) t = box.querySelector("button:not([disabled]), a[href], input");
    if (t) t.focus({ preventScroll: true });
  }

  var toastTimer = 0;
  function say(msg) { if (el.live) el.live.textContent = msg; }
  function toast(msg) {
    say(msg);
    if (trayOpen) return;                        // the open tray already shows what happened
    el.toast.textContent = msg;
    el.toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove("on"); }, 2800);
  }

  /* ------------------------------------------------------------------ */
  /* The order: the count in the top bar, the bar, the tray, the message  */
  /* ------------------------------------------------------------------ */
  var trayOpen = false, sentUrl = null, lastFocus = null, closeTimer = 0, taught = cart.length > 0;
  var traySig = null, previewSig = null, shownCount = -1;

  function lineHtml(it) {
    var v = V[it[0]];
    return '<div class="line" data-line="' + v.id + '">' +
      '<div class="line-pic" style="--c:' + v.c + '"><img src="' + ROOT + "assets/p/" + v.id + '-s.webp" alt="" width="' + Math.round(v.fw * 200 / v.fh) + '" height="200" decoding="async"></div>' +
      '<div class="line-name">' + R.esc(v.name) + "<small>" + R.esc(v.unit) + " · ₹" + R.group(v.price) + " each</small></div>" +
      '<div class="line-sum">' + R.money(it[1] * v.price) + "</div>" +
      R.stepper(v.id, it[1], v.name + ", " + v.unit) +
      '<button class="line-x" type="button" data-remove="' + v.id + '" aria-label="Remove ' + R.esc(v.name) + '">Remove</button></div>';
  }
  function emptyHtml() {
    return '<div class="tray-empty"><b>Nothing here yet.</b>' +
      (last
        ? "<p>Last time: " + R.esc(summary(last.items)) + '.</p><button class="btn btn-ink btn-big btn-wide" type="button" data-same>Same again</button>'
        : "<p>Add what you use in the shop and it lands here.</p>") +
      (PAGE === "shop"
        ? '<button class="btn btn-' + (last ? "line" : "ink") + ' btn-big btn-wide" type="button" data-close-tray>Back to the shop</button>'
        : '<a class="btn btn-' + (last ? "line" : "ink") + ' btn-big btn-wide" href="' + shopUrl + '">Open the shop</a>') +
      "</div>";
  }
  function sentHtml() {
    return '<div class="tray-done"><b tabindex="-1" id="sentH">Now press send in WhatsApp.</b>' +
      "<p>Your order is typed out there. Send it, and we will reply with your delivery day.</p>" +
      '<a class="btn btn-wa btn-big btn-wide" target="_blank" rel="noopener" href="' + R.esc(sentUrl) + '">' + R.icon("wa") + "Open WhatsApp again</a>" +
      '<button class="btn btn-ink btn-big btn-wide" type="button" data-close-tray>Done</button>' +
      '<p class="fine">Nothing reaches us until you press send there. Want to change something? ' +
      '<button class="link" type="button" data-same>Bring the order back</button></p></div>';
  }

  function renderTray() {
    var mode = sentUrl ? "sent" : cart.length ? "list" : "empty";
    var sig = mode + ":" + (mode === "list" ? cart.map(function (it) { return it[0]; }).join(",") : last ? "again" + count(last.items) + total(last.items) : "");
    if (sig !== traySig) {
      traySig = sig;
      swap(el.trayLines, mode === "sent" ? sentHtml() : mode === "empty" ? emptyHtml() : cart.map(lineHtml).join(""));
      el.trayWho.hidden = el.trayFoot.hidden = mode !== "list";
      el.trayTitle.textContent = mode === "sent" ? "Over to WhatsApp." : "Your order.";
    } else if (mode === "list") {
      cart.forEach(function (it) {
        var s = $('[data-line="' + it[0] + '"] .line-sum', el.trayLines);
        if (s) s.textContent = R.money(it[1] * V[it[0]].price);
      });
    }
    if (mode === "list") {
      el.trayTotal.textContent = R.money(total(cart));
      el.trayBulk.hidden = count(cart) < BULK;
      el.traySend.href = R.wa(SITE, message(cart, who));
    }
  }

  // the number on the Your order button, and the bar on the shop pages
  function renderCount() {
    var n = count(cart);
    el.orderN.hidden = !n;
    el.orderN.textContent = n;
    // read out as "Your order 3 items, ₹548": the words on the button, then the rest
    el.orderSr.textContent = n ? (n === 1 ? " item" : " items") + ", ₹" + R.group(total(cart)) : ", empty";
    if (shownCount >= 0 && n > shownCount && !reduced) {
      el.orderN.classList.remove("bump");
      void el.orderN.offsetWidth;
      el.orderN.classList.add("bump");
    }
    shownCount = n;
    if (!el.bar) return;
    root.classList.toggle("has-order", n > 0);
    el.bar.inert = !n;
    if (n) {
      el.barTotal.textContent = R.money(total(cart));
      el.barNote.textContent = things(n) + " · before GST";
    }
  }

  // each shop tile shows Add until it is in the order, then the stepper
  function renderCtls() {
    $$("[data-ctl]").forEach(function (box) {
      var v = V[box.getAttribute("data-ctl")], q = v ? qtyOf(v.id) : 0, sig = q ? "step" : "add";
      if (!v || (box._sig || "add") === sig) return;
      box._sig = sig;
      swap(box, R.ctl(v.p, v, q));
    });
  }

  // the home page shows the message your order will send
  function renderPreview() {
    if (!el.preview) return;
    var lines = cart.length ? message(cart, who).split("\n") : DATA.sample, sig = lines.join("\n");
    if (sig === previewSig) return;
    var first = previewSig === null;
    previewSig = sig;
    el.preview.innerHTML = lines.map(function (l, i) { return '<span class="ml" style="--i:' + i + '">' + R.esc(l) + "</span>"; }).join("") +
      '<span class="bubble-meta" style="--i:' + lines.length + '">ready to send ' + R.icon("ticks") + "</span>";
    el.previewNote.textContent = cart.length ? "This is your order so far." : "A sample order. Yours shows up here.";
    var want = cart.length ? "send" : "start";
    if (el.previewCta._sig !== want && !(first && want === "start")) {
      swap(el.previewCta, cart.length
        ? '<button class="btn btn-wa btn-big btn-wide" type="button" data-open-tray>' + R.icon("wa") + "Send this order</button>"
        : '<a class="btn btn-ink btn-big btn-wide" href="' + shopUrl + '">Start my order</a>');
    }
    el.previewCta._sig = want;
  }

  /* ------------------------------------------------------------------ */
  /* A product page: the scent or size you are looking at                */
  /* ------------------------------------------------------------------ */
  var sel = PAGE === "product" && P[DATA.product] ? P[DATA.product].variants[0] : null;
  var buySig = sel ? sel.id + "-" : "";    // what the server drew
  var stage3d = null;

  function renderBuy(force) {
    if (!sel) return;
    var q = qtyOf(sel.id), sig = sel.id + (q ? "+" : "-");
    if (!force && sig === buySig) return;
    buySig = sig;
    swap(el.buy, R.buy(SITE, sel.p, sel, q));
  }

  function select(id, fromLink) {
    var v = V[id];
    if (!sel || !v || v.p !== sel.p || v === sel) return;
    sel = v;
    el.pdp.style.setProperty("--c", v.c);
    el.pdp.style.setProperty("--on", v.on);
    el.stage.setAttribute("aria-label", v.unit + " of The Usual Co " + v.name.toLowerCase() + ". Drag, or use the left and right arrow keys, to turn it.");
    el.stageImg.width = v.fw;
    el.stageImg.height = v.fh;
    el.stageImg.src = ROOT + "assets/p/" + v.id + ".webp";
    el.says.textContent = v.line.join(" ");
    el.specUnit.textContent = v.unit;
    renderBuy(true);
    $$("input[data-qty]", el.buy).forEach(function (i) { i.value = qtyOf(i.getAttribute("data-qty")); });
    if (stage3d) stage3d.show(v);
    // the address follows the scent, so a copied link opens on it
    if (!fromLink && win.history && history.replaceState) { try { history.replaceState(null, "", "#" + v.id); } catch (e) { /* fine */ } }
  }

  // theusualco.in/shop/floor-cleaner/#rose opens the page on that scent
  function fromHash() {
    if (sel) {
      var id = "";
      try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* not ours */ }
      if (V[id]) select(id, true);
    }
    root.classList.remove("is-early");
  }

  // bring every part of the page in line with the order
  function sync() {
    renderBuy(false);
    renderTray();
    renderCtls();
    $$("input[data-qty]").forEach(function (i) {
      var q = String(qtyOf(i.getAttribute("data-qty")));
      if (i.value !== q && i !== doc.activeElement) i.value = q;
    });
    $$("button[data-sub]").forEach(function (b) { b.disabled = !qtyOf(b.getAttribute("data-sub")); });
    renderCount();
    renderPreview();
    store.set(KEY_CART, cart);
  }

  function change(id, q) {
    var v = V[id], before = qtyOf(id), had = cart.length;
    if (!v || !setQty(id, q)) return;
    var after = qtyOf(id);
    sentUrl = null;
    sync();
    if (after > before && !had && !trayOpen && !taught) {
      taught = true;
      toast(el.bar ? "Added. Your order is in the bar below." : "Added to your order.");
    } else {
      say(after ? v.name + ", " + after + ". Order total ₹" + R.group(total(cart)) + "." : v.name + " removed.");
    }
  }

  function openTray() {
    if (trayOpen) return;
    trayOpen = true;
    lastFocus = doc.activeElement;
    clearTimeout(closeTimer);
    clearTimeout(toastTimer);
    el.toast.classList.remove("on");             // nothing may sit on top of the send button
    el.tray.hidden = el.shade.hidden = false;
    void el.tray.offsetWidth;                    // so it slides in from the closed position
    root.classList.add("is-tray");
    var x = $(".tray-x", el.tray);
    if (x) x.focus({ preventScroll: true });
    behind.forEach(function (b) { b.inert = true; });
  }
  function closeTray(restore) {
    if (!trayOpen) return;
    trayOpen = false;
    root.classList.remove("is-tray");
    behind.forEach(function (b) { b.inert = b === el.bar ? !cart.length : false; });
    closeTimer = setTimeout(function () {
      el.tray.hidden = el.shade.hidden = true;
      if (sentUrl) { sentUrl = null; renderTray(); }
    }, 280);
    if (restore !== false && lastFocus && lastFocus.focus && doc.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }

  function sameAgain() {
    if (!last || !last.items.length) {
      closeTray(false);
      if (PAGE === "shop") { toast("No order saved on this device yet. Start one here."); win.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }); }
      else location.assign(shopUrl);
      return;
    }
    cart = last.items.map(function (it) { return it.slice(); });
    sentUrl = null;
    sync();
    openTray();
    toast("Your last order is back.");
  }

  // The Send button is a real link to WhatsApp. This only notes the order down.
  function send(e, link) {
    if (!cart.length) { e.preventDefault(); return; }
    var url = R.wa(SITE, message(cart, who));
    link.href = url;
    var items = cart.map(function (it) { return it.slice(); });
    setTimeout(function () {
      last = { items: items, at: Date.now() };
      store.set(KEY_LAST, last);
      store.set(KEY_WHO, who);
      cart = [];
      sentUrl = url;
      sync();
      var h = $("#sentH");
      if (h && trayOpen) h.focus({ preventScroll: true });
    }, 150);
  }

  function whoChanged() {
    who.name = text(el.whoName.value, 80);
    who.place = text(el.whoPlace.value, 160);
    if (cart.length) el.traySend.href = R.wa(SITE, message(cart, who));
    renderPreview();
    store.set(KEY_WHO, who);
  }

  /* ------------------------------------------------------------------ */
  /* Clicks, keys and typing                                             */
  /* ------------------------------------------------------------------ */
  doc.addEventListener("click", function (e) {
    var t = e.target, b;
    if (!t || !t.closest) return;
    if ((b = t.closest("[data-add]"))) { var id = b.getAttribute("data-add"); change(id, qtyOf(id) + 1); return; }
    if ((b = t.closest("[data-sub]"))) { var sid = b.getAttribute("data-sub"); change(sid, qtyOf(sid) - 1); return; }
    if ((b = t.closest("[data-remove]"))) { change(b.getAttribute("data-remove"), 0); return; }
    if ((b = t.closest("[data-variant]"))) { select(b.getAttribute("data-variant")); return; }
    if ((b = t.closest("[data-send]"))) { send(e, b); return; }
    if ((b = t.closest("[data-same]"))) { sameAgain(); return; }
    if (t.closest("[data-close-tray]")) { closeTray(); return; }
    if (t.closest("[data-open-tray]")) { openTray(); return; }
    // Going to a product: the picture you tapped is the one that travels to its page.
    var a = t.closest("a[href]"), box = a && a.closest(".stripe, .tile, .rate");
    if (box && !e.defaultPrevented) {
      $$("img[data-can]").forEach(function (i) { i.style.viewTransitionName = ""; });
      var img = $("img[data-can]", box);
      if (img) {
        if (el.stageImg) el.stageImg.style.viewTransitionName = "none";
        img.style.viewTransitionName = "can";
      }
    }
  });

  // type a number straight into a quantity box
  doc.addEventListener("input", function (e) {
    var i = e.target;
    if (!is(i, "input[data-qty]")) return;
    var s = i.value.replace(/\D/g, "").slice(0, 3);
    if (s !== i.value) i.value = s;
  });
  doc.addEventListener("change", function (e) {
    var i = e.target;
    if (!is(i, "input[data-qty]")) return;
    var id = i.getAttribute("data-qty"), q = parseInt(i.value, 10);
    change(id, isNaN(q) ? 0 : q);
    if (doc.contains(i)) i.value = qtyOf(id);
  });
  doc.addEventListener("focusin", function (e) {
    var i = e.target;
    if (is(i, "input[data-qty]")) setTimeout(function () { try { i.select(); } catch (err) { /* fine */ } }, 0);
  });

  doc.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && is(e.target, "input[data-qty]")) { e.target.blur(); e.preventDefault(); return; }
    if (!trayOpen) return;
    if (e.key === "Escape" || e.key === "Esc") { closeTray(); e.preventDefault(); return; }
    if (e.key !== "Tab") return;
    // keep Tab inside the open tray
    var f = $$('a[href], button:not([disabled]), input, [tabindex="0"]', el.tray).filter(function (x) { return x.offsetParent !== null; });
    if (!f.length) return;
    var a = doc.activeElement, inside = el.tray.contains(a);
    if (e.shiftKey && (a === f[0] || !inside)) { f[f.length - 1].focus(); e.preventDefault(); }
    else if (!e.shiftKey && (a === f[f.length - 1] || !inside)) { f[0].focus(); e.preventDefault(); }
  });

  el.shade.addEventListener("click", function () { closeTray(); });
  el.whoName.value = who.name;
  el.whoPlace.value = who.place;
  el.whoName.addEventListener("input", whoChanged);
  el.whoPlace.addEventListener("input", whoChanged);
  el.trayWho.addEventListener("submit", function (e) {
    e.preventDefault();
    if (cart.length) el.traySend.click();
  });
  win.addEventListener("hashchange", fromHash);

  // Coming back to this page with the back button, or after changing the order in another tab.
  function refresh() {
    recall();
    sentUrl = null;
    if (doc.activeElement !== el.whoName) el.whoName.value = who.name;
    if (doc.activeElement !== el.whoPlace) el.whoPlace.value = who.place;
    sync();
  }
  win.addEventListener("pageshow", function (e) { if (e.persisted) refresh(); });
  win.addEventListener("storage", function (e) { if (e.key === KEY_CART || e.key === KEY_LAST || e.key === KEY_WHO) refresh(); });

  // a hairline under the top bar once the page has moved
  function stuck() { el.top.classList.toggle("is-stuck", (win.pageYOffset || root.scrollTop) > 8); }
  win.addEventListener("scroll", stuck, { passive: true });
  stuck();

  sync();
  fromHash();

  /* ------------------------------------------------------------------ */
  /* Home: two things happen once, when they first come into view        */
  /* ------------------------------------------------------------------ */
  (function () {
    var chat = $(".chat"), fig = $("#batchFig");
    if (!chat && !fig) return;
    function show(node) {
      if (node === fig) {
        // uncover the photo only once it is there to be seen
        var img = $("img", fig);
        if (img && !img.complete) {
          img.loading = "eager";
          var go = function () { fig.classList.add("in"); };
          img.addEventListener("load", go, { once: true });
          img.addEventListener("error", go, { once: true });
          return;
        }
      }
      node.classList.add("in");
      if (node === chat) setTimeout(function () { chat.classList.add("done"); }, 2400);
    }
    if (reduced || !("IntersectionObserver" in win)) { [chat, fig].forEach(function (n) { if (n) show(n); }); return; }
    var io = new IntersectionObserver(function (seen) {
      seen.forEach(function (s) { if (s.isIntersecting) { show(s.target); io.unobserve(s.target); } });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.25 });
    [chat, fig].forEach(function (n) { if (n) io.observe(n); });
  })();

  /* ------------------------------------------------------------------ */
  /* The bottle you can turn. Loaded after the page is up, and only if    */
  /* the device can do it.                                                */
  /* ------------------------------------------------------------------ */
  function asset(path) { return ROOT + "assets/" + path + "?v=" + DATA.assetV; }
  function rimOf(v) { var c = hex(v.c); return [c[0] / 255, c[1] / 255, c[2] / 255]; }

  function watchSize(node, fn) {
    if ("ResizeObserver" in win) new ResizeObserver(fn).observe(node);
    else win.addEventListener("resize", fn);
  }

  /* It sways a little, and turns when you drag it. */
  function makeStage(Viewer) {
    var canvas = $("#stageGl"), stage = el.stage, view;
    try { view = new Viewer(canvas, { fit: 0.76, raise: 0.02, reflect: 0, shadow: 0.34 }); } catch (e) { return null; }

    var shown = null, order = 0, tr = null, raf = 0, lastT = 0, onScreen = true;
    var yaw = 0, vel = 0, base = 0, spin = 0, drag = null, touched = 0;
    var par = { x: 0, y: 0, tx: 0, ty: 0 };

    function baseOf(v) { return v.shape === "can" ? -0.44 : -0.22; }
    function load(v) {
      return Promise.all([
        Viewer.loadShape(asset("m/" + v.shape + ".json")),
        Viewer.loadImage(asset("t/" + v.id + "-f.webp")),
        Viewer.loadImage(asset("t/" + v.id + "-b.webp"))
      ]);
    }

    function frame(t) {
      var dt = clamp((t - lastT) / 1000, 0.001, 0.05);
      lastT = t;
      var busy = false;
      if (tr) {
        var k = clamp((t - tr.start) / tr.dur, 0, 1);
        tr.step(k);
        if (k >= 1) { tr.end(); tr = null; } else busy = true;
      }
      if (drag && drag.on) busy = true;
      else if (Math.abs(vel) > 0.02) { yaw += vel * dt; vel *= Math.pow(0.03, dt); busy = true; }
      else if (!reduced) {
        // back to the three-quarter view, then a slow sway
        if (t - touched > 2400) {
          var want = base + Math.sin(t * 0.00058) * 0.16 + par.x * 0.12;
          yaw += wrapAngle(want - yaw) * Math.min(1, dt * 2.2);
        }
        busy = true;
      }
      par.x += (par.tx - par.x) * Math.min(1, dt * 5);
      par.y += (par.ty - par.y) * Math.min(1, dt * 5);
      view.yaw = yaw + spin;
      view.tilt = par.y * 0.05;
      view.draw();
      return busy;
    }
    function loop(t) { raf = 0; if (onScreen && !doc.hidden && shown && frame(t)) raf = requestAnimationFrame(loop); }
    function kick() { if (!raf && shown && onScreen && !doc.hidden) { lastT = now() - 16; raf = requestAnimationFrame(loop); } }

    function begin(v, mesh, front, back) {
      if (tr) { tr.end(); tr = null; }
      if (!shown) {
        view.setShape(v.shape, mesh);
        view.setTexture(0, front);
        view.setTexture(1, back);
        view.alpha = 1; view.scale = 1; view.mix = 0; view.rim = rimOf(v);
        base = baseOf(v); yaw = 0; vel = 0; spin = 0;
        touched = now() - 1900;                 // face on for a moment, like the picture, then turn
        shown = v;
        view.resize();
        frame(now());
        stage.classList.add("is-3d");
        kick();
        return;
      }
      if (v === shown) return;
      var from = shown, rimA = view.rim.slice(), rimB = rimOf(v);
      shown = v;
      if (v.shape === from.shape) {
        // same bottle, new label: one turn, and the label changes while the back is showing
        view.setTexture(2, front);
        view.setTexture(3, back);
        tr = {
          start: now(), dur: reduced ? 220 : 960,
          step: function (k) {
            var e = reduced ? k : easeInOut(k);
            spin = reduced ? 0 : e * TAU;
            view.mix = reduced ? k : smooth(0.34, 0.66, e);
            view.rim = mixc(rimA, rimB, e);
          },
          end: function () { view.setTexture(0, front); view.setTexture(1, back); view.mix = 0; spin = 0; view.rim = rimB; }
        };
      } else {
        // another bottle: the old one turns away, the new one turns in
        var swapped = false;
        var put = function () {
          swapped = true;
          view.setShape(v.shape, mesh);
          view.setTexture(0, front);
          view.setTexture(1, back);
          view.mix = 0; view.rim = rimB;
          base = baseOf(v); yaw = base; vel = 0;
        };
        tr = {
          start: now(), dur: reduced ? 240 : 780,
          step: function (k) {
            if (k < 0.36) {
              var o = k / 0.36;
              view.alpha = 1 - o; view.scale = 1 - 0.12 * o; spin = reduced ? 0 : 0.9 * o * o;
            } else {
              if (!swapped) put();
              var i = easeOut((k - 0.36) / 0.64);
              view.alpha = i; view.scale = 0.88 + 0.12 * i; spin = reduced ? 0 : -1.05 * (1 - i);
            }
          },
          end: function () { if (!swapped) put(); view.alpha = 1; view.scale = 1; spin = 0; }
        };
      }
      kick();
    }

    function show(v) {
      var mine = ++order;
      load(v).then(function (a) {
        if (mine === order) begin(v, a[0], a[1], a[2]);
      }, function () {
        if (mine !== order) return;
        stage.classList.remove("is-3d");        // the flat picture already shows the right product
        shown = null; tr = null;
      });
    }

    stage.addEventListener("pointerdown", function (e) {
      if (!shown || (e.pointerType === "mouse" && e.button !== 0)) return;
      drag = { id: e.pointerId, x0: e.clientX, yaw0: yaw, x: e.clientX, t: now(), on: false };
      vel = 0;
    });
    stage.addEventListener("pointermove", function (e) {
      if (drag && e.pointerId === drag.id) {
        if (!drag.on) {
          if (Math.abs(e.clientX - drag.x0) < 5) return;
          drag.on = true; drag.x0 = e.clientX; drag.yaw0 = yaw;
          try { stage.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
          stage.classList.add("is-touched", "is-drag");
        }
        var t = now(), per = TAU / Math.max(520, stage.clientWidth * 1.1);
        yaw = drag.yaw0 + (e.clientX - drag.x0) * per;
        var v = (e.clientX - drag.x) * per / Math.max(1, t - drag.t) * 1000;
        vel = clamp(vel * 0.55 + v * 0.45, -14, 14);
        drag.x = e.clientX; drag.t = t; touched = t;
        kick();
      } else if (e.pointerType === "mouse" && !drag) {
        var r = stage.getBoundingClientRect();
        par.tx = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
        par.ty = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
        kick();
      }
    });
    function release(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on || e.type === "pointercancel" || now() - drag.t > 110) vel = 0;
      drag = null;
      touched = now();
      stage.classList.remove("is-drag");
      kick();
    }
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    stage.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { par.tx = 0; par.ty = 0; kick(); } });
    stage.addEventListener("keydown", function (e) {
      if (!shown || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      vel = (e.key === "ArrowLeft" ? -1 : 1) * 3.4;
      touched = now() + 1200;
      stage.classList.add("is-touched");
      kick();
      e.preventDefault();
    });

    canvas.addEventListener("webglcontextlost", function () { stage.classList.remove("is-3d"); });
    canvas.addEventListener("webglcontextrestored", function () { if (shown) { stage.classList.add("is-3d"); kick(); } });
    if ("IntersectionObserver" in win) {
      new IntersectionObserver(function (s) { onScreen = s[s.length - 1].isIntersecting; kick(); }).observe(stage);
    }
    doc.addEventListener("visibilitychange", kick);
    watchSize(canvas, function () { view.resize(); if (shown && !raf) frame(now()); });

    show(sel);
    return { show: show };
  }

  // Can this device do the 3D part at all? Decided once, before anything is fetched.
  var can3d = (function () {
    var c = navigator.connection;
    return !!el.stage && !/[?&]flat\b/.test(location.search) && !(c && c.saveData) && !!win.WebGLRenderingContext && !!win.Promise;
  })();

  function boot3d() {
    if (!can3d) return;
    var s = doc.createElement("script");
    s.src = DATA.viewer;
    s.async = true;
    s.onload = function () {
      var Viewer = win.UsualViewer;
      if (Viewer && Viewer.supported()) stage3d = makeStage(Viewer);
    };
    doc.head.appendChild(s);
  }
  function soon(fn) { if ("requestIdleCallback" in win) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 250); }
  if (doc.readyState === "complete") soon(boot3d); else win.addEventListener("load", function () { soon(boot3d); });
})();
