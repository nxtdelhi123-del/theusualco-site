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
if (typeof module !== "undefined") module.exports = R;
