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
if (typeof module !== "undefined") module.exports = R;
