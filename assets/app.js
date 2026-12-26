/*
 * Small HTML pieces used twice: by build.mjs to write index.html, and by the
 * page itself when you pick another product. Plain strings, no DOM.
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

  function money(n) { return '<span class="rupee">₹</span>' + group(n); }

  function icon(id) { return '<svg aria-hidden="true" focusable="false"><use href="#i-' + id + '"/></svg>'; }

  function wa(site, text) { return "https://wa.me/" + site.whatsapp + "?text=" + encodeURIComponent(text); }

  function fullName(p, v) {
    return p.variants.length > 1 && p.id !== "glass" ? v.label + " " + p.name : p.name;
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

  // the buy box next to the bottle
  function buy(site, p, v, qty) {
    var h = '<span class="mono buy-kind">No.' + p.no + " · " + esc(p.kind) + "</span>" +
      '<h2 class="display buy-name">' + esc(p.name) + "</h2>" +
      '<p class="buy-desc">' + esc(p.desc) + "</p>";
    if (p.variants.length > 1) {
      h += '<div class="pick"><span class="mono pick-label" id="pickLabel">' + esc(p.pick || "Choose") + '</span><div class="chips" role="group" aria-labelledby="pickLabel">';
      p.variants.forEach(function (o) {
        h += '<button class="chip" type="button" data-variant="' + o.id + '" aria-pressed="' + (o.id === v.id) + '" style="--cc:' + o.color + '"><i></i>' +
          esc(o.label) + (o.status === "soon" ? " <small>Soon</small>" : "") + "</button>";
      });
      h += "</div></div>";
    }
    if (v.status === "ready") {
      h += '<div class="price"><span class="price-num">' + money(v.price) + '</span><span class="mono price-unit">per ' + esc(v.unit) + "<br>before GST</span>" +
        (v.note ? '<span class="mono price-note">' + esc(v.note) + "</span>" : "") + "</div>" +
        '<div class="buy-row">' + stepper(v.id, qty, fullName(p, v) + ", " + v.unit) +
        (qty
          ? '<button class="btn btn-c btn-big" type="button" data-open-tray>Review order' + icon("arrow") + "</button>"
          : '<button class="btn btn-c btn-big" type="button" data-add="' + v.id + '">Add to my usual</button>') +
        "</div>";
    } else {
      h += '<div class="price"><span class="price-soon">Coming soon</span><span class="mono price-unit">' + esc(v.unit) + "<br>not made yet</span></div>" +
        '<div class="buy-row"><a class="btn btn-c btn-big btn-full" target="_blank" rel="noopener" href="' + esc(tellLink(site, p, v)) + '">' + icon("wa") + "Tell me when it is ready</a></div>";
    }
    h += '<ul class="facts">' +
      "<li>" + icon("check") + "<span>Free delivery in Dwarka</span></li>" +
      "<li>" + icon("check") + "<span>GST bill with every order</span></li>" +
      "<li>" + icon("check") + "<span>50 cans or more? Ask for the big-order rate</span></li></ul>";
    return h;
  }

  return { esc: esc, group: group, money: money, icon: icon, wa: wa, fullName: fullName, tellLink: tellLink, stepper: stepper, buy: buy };
})();

/*
 * The page itself: your order, the product picker and the two 3D scenes.
 *
 * Nothing here is needed to read the page or to reach us on WhatsApp. If the
 * 3D viewer cannot run, the flat pictures stay and everything else works.
 */
(function () {
  "use strict";

  var win = window, doc = document, root = doc.documentElement;
  var DATA = JSON.parse(doc.getElementById("catalog").textContent);
  var SITE = DATA.site, TAU = Math.PI * 2;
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
  function rgb(c) { return "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")"; }
  function now() { return performance.now(); }
  function wrapAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function is(node, sel) { return !!(node && node.matches && node.matches(sel)); }

  root.classList.add("js");
  (function () { var y = doc.getElementById("year"); if (y) y.textContent = new Date().getFullYear(); })();

  /* ------------------------------------------------------------------ */
  /* Sections fade up as they come into view                             */
  /* ------------------------------------------------------------------ */
  (function () {
    var list = $$(".rv");
    if (reduced || !("IntersectionObserver" in win)) { list.forEach(function (x) { x.classList.add("in"); }); return; }
    var io = new IntersectionObserver(function (seen) {
      seen.forEach(function (s) { if (s.isIntersecting) { s.target.classList.add("in"); io.unobserve(s.target); } });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
    list.forEach(function (x) { io.observe(x); });
  })();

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

  var cart = clean(store.get(KEY_CART));          // [[id, how many], ...] in the order they were added
  var last = (function () {
    var raw = store.get(KEY_LAST), items = raw && clean(raw.items);
    return items && items.length ? { items: items, at: raw.at } : null;
  })();
  var who = (function () { var raw = store.get(KEY_WHO) || {}; return { name: text(raw.name, 80), place: text(raw.place, 160) }; })();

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
  /* Page pieces                                                         */
  /* ------------------------------------------------------------------ */
  var el = {
    stage: $("#stage"), stageImg: $("#stageImg"), stageNo: $("#stageNo"), stageTag: $("#stageTag"), buy: $("#buy"),
    bar: $("#bar"), barSum: $(".bar-sum"), barTotal: $("#barTotal"), barNote: $("#barNote"), barCta: $("#barCta"), fill: $(".fill"),
    shade: $("#shade"), tray: $("#tray"), trayTitle: $("#trayH"), trayLines: $("#trayLines"), trayWho: $("#trayWho"),
    trayFoot: $("#trayFoot"), trayTotal: $("#trayTotal"), trayBulk: $("#trayBulk"), traySend: $("#traySend"),
    whoName: $("#whoName"), whoPlace: $("#whoPlace"),
    preview: $("#preview"), previewNote: $("#previewNote"), toast: $("#toast"), live: $("#live")
  };
  var thumbs = $$(".thumb");
  var behind = $$("body > header, body > main, body > footer, #bar");   // everything the tray covers
  var sampleMessage = el.preview ? el.preview.innerHTML : "", sampleNote = el.previewNote ? el.previewNote.textContent : "";

  var KEYS = ["data-qty", "data-add", "data-sub", "data-variant", "data-remove", "data-same", "data-open-tray", "data-close-tray"];
  function keyOf(a) {
    for (var i = 0; i < KEYS.length; i++) {
      if (a.hasAttribute(KEYS[i])) return "[" + KEYS[i] + '="' + a.getAttribute(KEYS[i]) + '"]';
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
    el.toast.textContent = msg;
    el.toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove("on"); }, 2800);
    say(msg);
  }

  function goTo(sel) {
    var t = $(sel);
    if (t) t.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  // a dot of the product's colour flies from the button into the order bar
  function fly(from, color) {
    if (reduced || !from || !from.getBoundingClientRect || !el.fill.animate) return;
    var a = from.getBoundingClientRect(), b = el.fill.getBoundingClientRect();
    if (!a.width || !b.width) return;
    var x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
    var dx = b.left + b.width / 2 - x0, dy = b.top + b.height / 2 - y0;
    var dot = doc.createElement("i");
    dot.className = "fly";
    dot.style.cssText = "left:" + (x0 - 9) + "px;top:" + (y0 - 9) + "px;background:" + color;
    doc.body.appendChild(dot);
    var lift = Math.min(-36, dy * 0.12 - 60);
    var an = dot.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: "translate(" + dx * 0.42 + "px," + lift + "px) scale(1.15)", opacity: 1, offset: 0.36 },
      { transform: "translate(" + dx + "px," + dy + "px) scale(.35)", opacity: 0.9 }
    ], { duration: clamp(320 + Math.abs(dy) * 0.45, 380, 760), easing: "cubic-bezier(.4,0,.6,1)" });
    an.onfinish = an.oncancel = function () {
      if (dot.parentNode) dot.parentNode.removeChild(dot);
      el.bar.classList.remove("bump");
      void el.bar.offsetWidth;
      el.bar.classList.add("bump");
    };
  }

  /* ------------------------------------------------------------------ */
  /* Picking a product                                                   */
  /* ------------------------------------------------------------------ */
  var sel = DATA.products[0].variants[0];
  var remember = {};            // product id -> the variant you looked at last
  var buySig = sel.id + "-";    // what the server drew
  var hero3d = null, scene3d = null;

  // the page accent follows the product you are looking at
  function paint(v) {
    var s = root.style;
    s.setProperty("--c", v.ui);
    s.setProperty("--on", v.uiOn);
    s.setProperty("--ct", v.text);
    s.setProperty("--cr", hex(v.ui).join(","));
  }

  function renderBuy(force) {
    var q = qtyOf(sel.id), sig = sel.id + (q ? "+" : "-");
    if (!force && sig === buySig) return;
    buySig = sig;
    swap(el.buy, R.buy(SITE, sel.p, sel, q));
  }

  function select(id) {
    var v = V[id];
    if (!v || v === sel) return;
    var p = v.p;
    sel = v;
    remember[p.id] = v.id;
    paint(v);
    thumbs.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-product") === p.id)); });
    el.stageNo.textContent = p.no;
    el.stageTag.textContent = "No." + p.no + " · " + p.kind;
    el.stage.setAttribute("aria-label", v.unit + " of The Usual Co " + v.name.toLowerCase() + ". Drag, or use the left and right arrow keys, to turn it.");
    el.stage.classList.add("is-swap");
    el.stageImg.width = v.fw;
    el.stageImg.height = v.fh;
    el.stageImg.src = "assets/p/" + v.id + ".webp";
    renderBuy(true);
    $$("input[data-qty]", el.buy).forEach(function (i) { i.value = qtyOf(i.getAttribute("data-qty")); });
    if (hero3d) hero3d.show(v);
  }
  if (el.stageImg) {
    el.stageImg.addEventListener("load", function () { el.stage.classList.remove("is-swap"); });
    el.stageImg.addEventListener("error", function () { el.stage.classList.remove("is-swap"); });
  }

  // theusualco.in/#rose opens the page on that product
  function fromHash() {
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    var v = V[id] || (P[id] && P[id].variants[0]);
    if (!v) return;
    select(v.id);
    var r = el.stage.getBoundingClientRect();
    if (r.bottom < 80 || r.top > win.innerHeight - 80) goTo("#shop");
  }

  /* ------------------------------------------------------------------ */
  /* The order: bar, tray, message                                       */
  /* ------------------------------------------------------------------ */
  var trayOpen = false, sentUrl = null, lastFocus = null, closeTimer = 0, taught = cart.length > 0;
  var barMode = "", traySig = null;

  function lineHtml(it) {
    var v = V[it[0]];
    return '<div class="line" data-line="' + v.id + '">' +
      '<div class="line-pic"><img src="assets/p/' + v.id + '-s.webp" alt="" width="' + Math.round(v.fw * 200 / v.fh) + '" height="200" decoding="async"></div>' +
      '<div class="line-name">' + R.esc(v.name) + "<small>" + R.esc(v.unit) + " · ₹" + R.group(v.price) + " each</small></div>" +
      '<div class="line-sum">' + R.money(it[1] * v.price) + "</div>" +
      R.stepper(v.id, it[1], v.name + ", " + v.unit) +
      '<button class="line-x" type="button" data-remove="' + v.id + '">Remove</button></div>';
  }
  function emptyHtml() {
    return '<div class="tray-empty"><b>Nothing here yet.</b><p>Tap plus on a can and it lands here.</p>' +
      (last
        ? '<button class="btn btn-ink btn-big btn-full" type="button" data-same>Same again</button><p class="mono">Last time: ' + R.esc(summary(last.items)) + "</p>"
        : '<button class="btn btn-ink btn-big btn-full" type="button" data-close-tray data-goto="#range">See the price list</button>') +
      "</div>";
  }
  function sentHtml() {
    return '<div class="tray-done"><b tabindex="-1" id="sentH">Now press send in WhatsApp.</b>' +
      "<p>Your order is typed out there. Send it, and we will reply with your delivery day.</p>" +
      '<a class="btn btn-wa btn-big btn-full" target="_blank" rel="noopener" href="' + R.esc(sentUrl) + '">' + R.icon("wa") + "Open WhatsApp again</a>" +
      '<button class="btn btn-ink btn-big btn-full" type="button" data-close-tray>Done</button>' +
      '<p class="tray-fine">Nothing reaches us until you press send there. Want to change something? ' +
      '<button class="link" type="button" data-same>Bring the order back</button></p></div>';
  }

  function renderTray() {
    var mode = sentUrl ? "sent" : cart.length ? "list" : "empty";
    var sig = mode + ":" + (mode === "list" ? cart.map(function (it) { return it[0]; }).join(",") : last ? "again" : "");
    if (sig !== traySig) {
      traySig = sig;
      swap(el.trayLines, mode === "sent" ? sentHtml() : mode === "empty" ? emptyHtml() : cart.map(lineHtml).join(""));
      el.trayWho.hidden = el.trayFoot.hidden = mode !== "list";
      el.trayTitle.textContent = mode === "sent" ? "Over to WhatsApp." : "Your usual.";
    } else if (mode === "list") {
      cart.forEach(function (it) {
        var s = $('[data-line="' + it[0] + '"] .line-sum', el.trayLines);
        if (s) s.innerHTML = R.money(it[1] * V[it[0]].price);
      });
    }
    if (mode === "list") {
      el.trayTotal.innerHTML = R.money(total(cart));
      el.trayBulk.hidden = count(cart) < BULK;
      el.traySend.href = R.wa(SITE, message(cart, who));
    }
  }

  function renderBar() {
    var n = count(cart), mode = n ? "order" : last ? "again" : "empty";
    el.bar.style.setProperty("--lvl", n ? (0.16 + 0.84 * (1 - Math.exp(-n / 8))).toFixed(3) : "0");
    if (n) {
      el.barTotal.innerHTML = R.money(total(cart));
      el.barNote.innerHTML = things(n) + " · before GST<i> · tap to review</i>";
    } else if (last) {
      el.barTotal.textContent = "Same again?";
      el.barNote.textContent = "Last time: " + summary(last.items);
    } else {
      el.barTotal.textContent = "Your usual";
      el.barNote.textContent = "Tap plus to start";
    }
    if (mode === barMode) return;
    barMode = mode;
    swap(el.barCta, mode === "order"
      ? '<button class="btn btn-wa" type="button" data-open-tray>' + R.icon("wa") + "<span>Send order</span></button>"
      : mode === "again"
        ? '<button class="btn btn-paper" type="button" data-same>Same again</button>'
        : '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + R.esc(R.wa(SITE, "Hi The Usual Co, I would like to place an order.")) + '">' + R.icon("wa") + "<span>Chat with us</span></a>");
  }

  function renderPreview() {
    if (!el.preview) return;
    if (!cart.length) { el.preview.innerHTML = sampleMessage; el.previewNote.textContent = sampleNote; return; }
    el.preview.textContent = message(cart, who);
    var meta = doc.createElement("span");
    meta.className = "bubble-meta";
    meta.textContent = "ready to send ✓";
    el.preview.appendChild(meta);
    el.previewNote.textContent = "This is your order. Press Send order below.";
  }

  // bring every part of the page in line with the order
  function sync() {
    renderBuy(false);
    renderTray();
    $$("input[data-qty]").forEach(function (i) {
      var q = String(qtyOf(i.getAttribute("data-qty")));
      if (i.value !== q) i.value = q;
    });
    $$("button[data-sub]").forEach(function (b) { b.disabled = !qtyOf(b.getAttribute("data-sub")); });
    $$(".row[data-row]").forEach(function (r) { r.classList.toggle("has", qtyOf(r.getAttribute("data-row")) > 0); });
    renderBar();
    renderPreview();
    if (scene3d) scene3d.refresh();
    store.set(KEY_CART, cart);
  }

  function change(id, q, from) {
    var v = V[id], before = qtyOf(id), had = cart.length;
    if (!v || !setQty(id, q)) return;
    var after = qtyOf(id);
    sentUrl = null;
    if (after > before) {
      el.bar.style.setProperty("--lc", v.ui);
      if (!trayOpen) fly(from, v.ui);
    }
    sync();
    if (after > before && !had && !trayOpen && !taught) {
      taught = true;
      toast("Added. Your order is in the bar below.");
    } else {
      say(after ? v.name + ", " + after + ". Order total ₹" + R.group(total(cart)) + "." : v.name + " removed.");
    }
  }

  function openTray() {
    if (trayOpen) return;
    trayOpen = true;
    lastFocus = doc.activeElement;
    clearTimeout(closeTimer);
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
    behind.forEach(function (b) { b.inert = false; });
    closeTimer = setTimeout(function () {
      el.tray.hidden = el.shade.hidden = true;
      if (sentUrl) { sentUrl = null; renderTray(); }
    }, 420);
    if (restore !== false && lastFocus && lastFocus.focus && doc.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }

  function sameAgain() {
    if (!last || !last.items.length) {
      closeTray(false);
      toast("No order saved on this device yet. Start one here.");
      goTo("#range");
      return;
    }
    cart = last.items.map(function (it) { return it.slice(); });
    sentUrl = null;
    el.bar.style.setProperty("--lc", V[cart[cart.length - 1][0]].ui);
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
    if ((b = t.closest("[data-add]"))) { var id = b.getAttribute("data-add"); change(id, qtyOf(id) + 1, b); return; }
    if ((b = t.closest("[data-sub]"))) { var sid = b.getAttribute("data-sub"); change(sid, qtyOf(sid) - 1, null); return; }
    if ((b = t.closest("[data-remove]"))) { change(b.getAttribute("data-remove"), 0, null); return; }
    if ((b = t.closest("[data-variant]"))) { select(b.getAttribute("data-variant")); return; }
    if ((b = t.closest("[data-product]"))) {
      var p = P[b.getAttribute("data-product")];
      if (p) select(remember[p.id] || p.variants[0].id);
      return;
    }
    if ((b = t.closest("[data-step]"))) { if (scene3d) scene3d.go(+b.getAttribute("data-step")); return; }
    if ((b = t.closest("[data-send]"))) { send(e, b); return; }
    if ((b = t.closest("[data-same]"))) { sameAgain(); return; }
    if ((b = t.closest("[data-close-tray]"))) {
      var to = b.getAttribute("data-goto");
      closeTray(!to);
      if (to) goTo(to);
      return;
    }
    if (t.closest("[data-open-tray]")) openTray();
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
    var q = parseInt(i.value, 10);
    change(i.getAttribute("data-qty"), isNaN(q) ? 0 : q, null);
    if (doc.contains(i)) i.value = qtyOf(i.getAttribute("data-qty"));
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

  if (cart.length) el.bar.style.setProperty("--lc", V[cart[cart.length - 1][0]].ui);
  sync();
  fromHash();

  /* ------------------------------------------------------------------ */
  /* 3D. Loaded after the page is up, and only if the device can do it.  */
  /* ------------------------------------------------------------------ */
  function asset(path) { return "assets/" + path + "?v=" + DATA.assetV; }
  function rimOf(v) { var c = hex(v.ui); return [c[0] / 255, c[1] / 255, c[2] / 255]; }

  function watchSize(node, fn) {
    if ("ResizeObserver" in win) new ResizeObserver(fn).observe(node);
    else win.addEventListener("resize", fn);
  }

  /* The bottle next to the buy box: sways, turns when you drag it. */
  function makeHero(Viewer) {
    var canvas = $("#stageGl"), stage = el.stage, view;
    try { view = new Viewer(canvas, { fit: 0.74, raise: 0.10, reflect: 0.20, shadow: 0.55 }); } catch (e) { return null; }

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

  /* "Pick your usual": one can stays on screen and turns as you scroll,
     and it comes round wearing the next label. The words, colours, name and
     price run from the start. The can joins when the viewer has loaded. */
  function makeScene() {
    var sec = $("#scents"), scene = $("#scene"), pin = $(".scene-pin", scene), canvas = $("#sceneGl");
    var lines = $$(".scene-line", scene), dots = $$("#sceneDots button");
    var elNo = $("#sceneNo"), elName = $("#sceneName"), elPrice = $("#scenePrice"), elCta = $("#sceneCta");
    var list = DATA.scene.map(function (id) { return V[id]; }), n = list.length;
    if (n < 2 || !list.every(function (v) { return v.shape === list[0].shape; })) return null;

    var room = win.matchMedia("(min-height: 520px) and (min-width: 320px)");
    // the same rule as the stylesheet: phones, and tablets held upright
    var narrow = win.matchMedia("(max-width: 760px), (max-width: 1100px) and (max-aspect-ratio: 1/1)");
    var Viewer = null, view = null, broken = false;
    var live = false, near = !("IntersectionObserver" in win), raf = 0, lastT = 0, f = 0, cardAt = -1, pair = "";
    var tex = [], styles = {}, lineState = [];
    var base = -0.44;
    var themes = list.map(function (v) {
      return v.invert
        ? { disc: hex(v.disc || "#FFD23F"), bg: hex("#F4F3EF"), fg: hex("#111111"), mu: hex("#5d5c57") }
        : { disc: hex(v.disc || v.color), bg: hex("#111111"), fg: hex("#F4F3EF"), mu: hex("#A9A8A2") };
    });

    function loadTex(i) {
      if (tex[i]) return tex[i].p;
      var o = tex[i] = { ok: false }, v = list[i];
      o.p = Promise.all([Viewer.loadImage(asset("t/" + v.id + "-f.webp")), Viewer.loadImage(asset("t/" + v.id + "-b.webp"))])
        .then(function (a) { o.f = a[0]; o.b = a[1]; o.ok = true; });
      return o.p;
    }
    function setVar(name, value) { if (styles[name] !== value) { styles[name] = value; scene.style.setProperty(name, value); } }

    function card(i) {
      cardAt = i;
      var v = list[i], q = qtyOf(v.id);
      elNo.textContent = "No." + v.p.no + " · " + v.unit;
      elName.textContent = v.name;
      elPrice.className = "scene-price" + (v.status === "ready" ? "" : " is-soon");
      if (v.status === "ready") elPrice.innerHTML = R.money(v.price); else elPrice.textContent = "Coming soon";
      swap(elCta, v.status === "ready"
        ? '<button class="btn" type="button" data-add="' + v.id + '">' + (q ? "Add another · " + q + " in" : "Add to my usual") + "</button>"
        : '<a class="btn" target="_blank" rel="noopener" href="' + R.esc(R.tellLink(SITE, v.p, v)) + '">Tell me when ready</a>');
      dots.forEach(function (d, j) { if (j === i) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
    }

    // The joke is set as big as it can be without running behind the can.
    function fit() {
      if (!live) return;
      var small = narrow.matches;
      var cr = canvas.getBoundingClientRect(), box = lines[0].parentNode.getBoundingClientRect();
      // where the can stands inside its canvas: 72% of the height, a bit wider than tall in the three-quarter view
      var roomW = small ? box.width : cr.left + cr.width / 2 - cr.height * 0.28 - box.left - 20;
      // wide screens: stay clear of the small print on top (56) and the name and price below (170)
      var pinH = pin.offsetHeight, roomH = small ? cr.top + cr.height * 0.14 - box.top - 8 : pinH - 226;
      lines.forEach(function (ln) {
        var spans = $$("span", ln).filter(function (x) { return x.offsetWidth > 0; });
        if (!spans.length) return;
        var size = parseFloat(getComputedStyle(ln).fontSize) || 100, widest = 1;
        spans.forEach(function (x) { widest = Math.max(widest, x.offsetWidth); });
        var cap = small ? clamp(pin.offsetWidth * 0.27, 72, 176) : 216;
        var best = Math.max(28, Math.floor(Math.min(cap, roomW / (widest / size), roomH / (spans.length * 0.92))));
        var tall = spans.length * 0.92 * best;
        ln.style.fontSize = best + "px";
        ln.style.top = small ? "" : Math.round(clamp(pinH / 2, 56 + tall / 2, pinH - 170 - tall / 2) - pinH / 2) + "px";
      });
    }

    function geometry() {
      var r = scene.getBoundingClientRect();
      var len = Math.max(1, (r.height - pin.offsetHeight) * 0.95 / (n - 1));   // the last bit holds the final can
      return { top: r.top, len: len };
    }

    function draw(t) {
      var k = Math.min(n - 2, Math.floor(f)), u = smooth(0.16, 0.84, f - k), s = Math.sin(Math.PI * u);
      var A = themes[k], B = themes[k + 1];
      var m = smooth(0.18, 0.5, u);      // colours have settled by the time the name and price change

      if (view) {
        var a = tex[k], b = tex[k + 1];
        if (a && a.ok) {
          var both = !!(b && b.ok), key = k + (both ? "+" : "");
          if (key !== pair) {
            pair = key;
            view.setTexture(0, a.f); view.setTexture(1, a.b);
            if (both) { view.setTexture(2, b.f); view.setTexture(3, b.b); }
          }
          view.mix = both ? smooth(0.38, 0.62, u) : 0;
        }
        view.yaw = base + u * TAU + Math.sin(t * 0.0007) * 0.05;
        view.tilt = s * 0.09;
        view.roll = s * -0.035;
        view.scale = 1 - s * 0.05;
        view.rim = mixc(rimOf(list[k]), rimOf(list[k + 1]), m);
        view.draw();
      }

      setVar("--sc", rgb(mixc(A.disc, B.disc, m)));
      setVar("--sb", rgb(mixc(A.bg, B.bg, m)));
      setVar("--sf", rgb(mixc(A.fg, B.fg, m)));
      setVar("--sm", rgb(mixc(A.mu, B.mu, m)));
      setVar("--ds", (1 - s * 0.07).toFixed(3));

      for (var i = 0; i < n; i++) {
        // 0 = in place, towards -1 = leaving, towards 1 = arriving
        var p = i === k ? -smooth(0, 0.46, u) : i === k + 1 ? 1 - smooth(0.54, 1, u) : 1;
        var val = Math.abs(p) >= 0.999 ? "x" : p.toFixed(3);
        if (lineState[i] === val) continue;
        lineState[i] = val;
        var ln = lines[i].style;
        if (val === "x") { ln.visibility = "hidden"; ln.opacity = "0"; }
        else { ln.visibility = "visible"; ln.opacity = (1 - Math.abs(p)).toFixed(3); ln.setProperty("--p", val); }
      }
      var at = u < 0.5 ? k : k + 1;
      if (at !== cardAt) card(at);
    }

    function loop(t) {
      raf = 0;
      if (!live || !near || doc.hidden) return;
      var dt = clamp((t - lastT) / 1000, 0.001, 0.05);
      lastT = t;
      var g = geometry(), want = clamp(-g.top / g.len, 0, n - 1), d = want - f;
      f += Math.abs(d) < 0.0005 ? d : d * (1 - Math.pow(0.0006, dt));
      draw(t);
      raf = requestAnimationFrame(loop);
    }
    function kick() { if (!raf && live && near && !doc.hidden) { lastT = now() - 16; raf = requestAnimationFrame(loop); } }

    // the page changes height when the scene swaps in: keep the reader where they were
    function setLive(on) {
      if (on === live) return;
      var r = sec.getBoundingClientRect(), before = sec.offsetHeight;
      live = on;
      sec.classList.toggle("is-live", on);
      var after = sec.offsetHeight;
      if (r.bottom <= 0 && after !== before) {
        var keep = root.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        win.scrollBy(0, after - before);
        root.style.scrollBehavior = keep;
      }
      if (!on) return;
      if (view) view.resize();
      fit();
      var g = geometry();
      f = clamp(-g.top / g.len, 0, n - 1);
      pair = ""; cardAt = -1; lineState = [];
      draw(now());
      kick();
    }
    function arm() { setLive(!broken && room.matches); }
    function fail() { broken = true; setLive(false); }

    // the viewer has loaded: put the can in
    function attach(Vw) {
      Viewer = Vw;
      Promise.all([Viewer.loadShape(asset("m/" + list[0].shape + ".json")), loadTex(0), loadTex(1)]).then(function (a) {
        try { view = new Viewer(canvas, { fit: 0.72, floor: false, pitch: 0.05 }); } catch (e) { fail(); return; }
        view.setShape(list[0].shape, a[0]);
        for (var i = 2; i < n; i++) loadTex(i).catch(function () { /* that label stays on the one before */ });
        canvas.addEventListener("webglcontextlost", fail);
        if (live) { view.resize(); pair = ""; draw(now()); }
        scene.classList.add("is-3d");
        kick();
      }).catch(fail);
    }

    if ("IntersectionObserver" in win) {
      new IntersectionObserver(function (s) { near = s[s.length - 1].isIntersecting; kick(); }, { rootMargin: "25% 0px" }).observe(sec);
    }
    doc.addEventListener("visibilitychange", kick);
    watchSize(pin, function () { if (live) { if (view) view.resize(); fit(); kick(); } });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
    if (room.addEventListener) room.addEventListener("change", arm); else if (room.addListener) room.addListener(arm);
    arm();

    return {
      attach: attach,
      fail: fail,
      refresh: function () { if (live && cardAt >= 0) card(cardAt); },
      go: function (i) {
        if (!live) return;
        var g = geometry();
        win.scrollTo({ top: (win.pageYOffset || root.scrollTop) + g.top + clamp(i, 0, n - 1) * g.len + 1, behavior: "smooth" });
      }
    };
  }

  // Can this device do the 3D parts at all? Decided once, before anything is fetched.
  var can3d = (function () {
    var c = navigator.connection;
    return !/[?&]flat\b/.test(location.search) && !(c && c.saveData) && !!win.WebGLRenderingContext && !!win.Promise;
  })();
  if (can3d && !reduced) scene3d = makeScene();

  function boot3d() {
    if (!can3d) return;
    var s = doc.createElement("script");
    s.src = DATA.viewer;
    s.async = true;
    s.onload = function () {
      var Viewer = win.UsualViewer;
      if (!Viewer || !Viewer.supported()) { if (scene3d) scene3d.fail(); return; }
      hero3d = makeHero(Viewer);
      if (scene3d) { if (hero3d) scene3d.attach(Viewer); else scene3d.fail(); }
    };
    s.onerror = function () { if (scene3d) scene3d.fail(); };
    doc.head.appendChild(s);
  }
  function soon(fn) { if ("requestIdleCallback" in win) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 250); }
  if (doc.readyState === "complete") soon(boot3d); else win.addEventListener("load", function () { soon(boot3d); });
})();
