/* The Usual: the can on its shelf.
   The can is 96 photos of one turn. Scrolling turns it and wipes the scent
   across it; dragging turns it by hand. */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement, win = window;
  var stage = doc.getElementById('stage');
  var canvas = doc.getElementById('turn');
  if (!stage || !canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d');
  var box = doc.getElementById('canbox');
  var shelf = doc.getElementById('top');
  var fieldBase = stage.querySelector('.field-base');
  var fieldNext = stage.querySelector('.field-next');
  var sweep = doc.getElementById('sweep');
  var useBeat = doc.getElementById('the-can');
  var moveBeat = doc.getElementById('scents');
  var callouts = doc.getElementById('callouts');
  var chips = Array.prototype.slice.call(doc.querySelectorAll('[data-scent-chip]'));
  var readout = doc.querySelector('.readout');
  var readName = doc.getElementById('scent-name');
  var readPrice = doc.getElementById('scent-price');
  var pick = doc.getElementById('scent-order');
  var WA = pick ? pick.getAttribute('href').split('?')[0] + '?text=' : '';
  var bar = doc.getElementById('bar');
  var order = doc.getElementById('order');
  var theme = doc.getElementById('theme');
  var say = doc.querySelector('[data-words]');

  var reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
  var narrow = win.matchMedia('(max-width: 760px), (orientation: portrait) and (max-width: 1100px)');
  var phone = win.matchMedia('(max-width: 760px)');
  var conn = navigator.connection || {};

  var N = 96, STEP = 360 / N;
  var HERO = 5 * STEP;   // 18.75 degrees: the label turned a little toward the words
  var SHOW = 88 * STEP;  // 330 degrees: handle, cap and label all in view
  var FIRST = 89;        // the still picture the page opens on, 45 degrees before HERO
  var ENTER_FROM = HERO - 45;
  var SCENTS = [
    { id: 'rose', tone: '#F6C9CD', name: 'Rose', hi: 'गुलाब', price: '₹199 for a 5 L can' },
    { id: 'passion', tone: '#F7EBA9', name: 'Passionfruit', hi: 'पैशनफ्रूट', price: '₹199 for a 5 L can' },
    { id: 'white', tone: '#ECEAE3', name: 'White', hi: 'सफ़ेद', price: '₹150 for a 5 L can' }
  ];
  var LAST = SCENTS.length - 1;
  /* twice-size pictures of the angles the can rests on, for big sharp screens */
  var SHARP = { '0-5': 1, '0-88': 1, '1-0': 1, '2-5': 1 };
  /* the two colour crossings, in screen heights after the scent words stick */
  var X1 = 0.05, X2 = 0.85, XLEN = 0.5;

  function mod(a, n) { return ((a % n) + n) % n; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function now() { return win.performance.now(); }

  /* ---------- the photos ---------- */
  var size = (phone.matches || conn.saveData) ? 's' : 'l';
  var store = {};
  var queue = [], loading = 0, LIMIT = 6;

  function slots(si, sz) { var k = si + sz; return store[k] || (store[k] = new Array(N)); }
  /* sizes: 'l' large, 's' small, 'x' twice-size stills; 'lh' and 'sh' are the pictures
     made halfway between frame i and the next one */
  function src(si, sz, i) {
    return 'assets/can/' + SCENTS[si].id + '/' + sz.charAt(0) + '/' + ('00' + i).slice(-3) +
      (sz.length > 1 ? 'h' : '') + '.webp';
  }
  function want(si, sz, i, first) {
    var s = slots(si, sz);
    if (s[i]) return;
    s[i] = { img: null, ok: false };
    var job = { si: si, sz: sz, i: i };
    if (first) queue.unshift(job); else queue.push(job);
  }
  function pump() {
    while (loading < LIMIT && queue.length) load(queue.shift());
  }
  function load(job) {
    loading++;
    var img = new Image();
    var done = function (ok) {
      loading--;
      if (ok) {
        var e = slots(job.si, job.sz)[job.i];
        e.img = img; e.ok = true;
        frameReady(job);
      }
      pump();
    };
    img.decoding = 'async';
    img.onload = function () {
      if (img.decode) img.decode().then(function () { done(true); }, function () { done(true); });
      else done(true);
    };
    img.onerror = function () { done(false); };
    img.src = src(job.si, job.sz, job.i);
  }
  function get(si, i) {
    var x = store[si + 'x'];
    if (x && x[i] && x[i].ok) return x[i].img;
    var a = slots(si, 'l')[i];
    if (a && a.ok) return a.img;
    var b = slots(si, 's')[i];
    return b && b.ok ? b.img : null;
  }
  function near(si, i) {
    for (var d = 0; d <= N / 2; d++) {
      var a = get(si, mod(i + d, N));
      if (a) return a;
      if (d) { a = get(si, mod(i - d, N)); if (a) return a; }
    }
    return null;
  }
  /* the arrival turns slowly at its end, so those angles have a picture every half step */
  var HALF = [89, 90, 91, 92, 93, 94, 95, 0, 1, 2, 3, 4];
  function half(si, i) {
    var s = store[si + size + 'h'];
    return s && s[i] && s[i].ok ? s[i].img : null;
  }
  var asked = false;
  function ask(si, i) {
    if (!slots(si, size)[i]) { want(si, size, i, true); asked = true; }
  }

  var ENTER = [89, 90, 91, 92, 93, 94, 95, 0, 1, 2, 3, 4];
  var MOVE = [88, 89, 90, 91, 92, 93, 94, 95, 0, 1, 2, 3, 4, 5];
  /* the can also turns slowly while a scent crosses it: half-step pictures for those angles */
  var CROSS = [[88], [88, 89, 90, 91, 92, 93, 94, 95, 0, 1, 2, 3, 4], [0, 1, 2, 3, 4]];
  function every(m) { var out = []; for (var i = 0; i < N; i += m) out.push(i); return out; }
  function plan() {
    var add = function (si, list) { list.forEach(function (i) { want(si, size, i); }); };
    want(0, size, FIRST);
    add(0, ENTER);
    want(0, size, 5);
    if (!conn.saveData) HALF.forEach(function (i) { want(0, size + 'h', i); });
    add(0, every(8));
    add(0, every(4));
    add(1, MOVE);
    add(2, MOVE);
    if (!conn.saveData) CROSS.forEach(function (list, si) {
      list.forEach(function (i) { want(si, size + 'h', i); });
    });
    if (!conn.saveData) { add(0, every(2)); add(0, every(1)); }
    pump();
  }

  /* ---------- where things are ---------- */
  var G = { W: 0, H: 0, left: 0, top: 0, w: 0, h: 0, v: 0, vertical: false };
  var A = { a1: 0, holdEnd: 0, coEnd: 0, mv: 0, unpin: 0, orderTop: Infinity };
  var degPerPx = 0.6;

  var probe = doc.createElement('div');
  probe.style.cssText = 'position:fixed;inset:0 auto auto 0;inline-size:0;block-size:100svh;visibility:hidden;pointer-events:none';
  doc.body.appendChild(probe);

  function topOf(el) { return el.getBoundingClientRect().top + win.scrollY; }

  function measure() {
    var sr = stage.getBoundingClientRect(), br = box.getBoundingClientRect();
    G.W = sr.width; G.H = sr.height;
    G.left = br.left - sr.left; G.top = br.top - sr.top;
    G.w = br.width; G.h = br.height;
    G.vertical = narrow.matches;
    G.v = probe.offsetHeight || win.innerHeight;
    degPerPx = 360 / Math.max(240, G.w * 0.95);

    var dpr = Math.min(win.devicePixelRatio || 1, 3);
    var cw = Math.round(G.w * dpr), ch = Math.round(G.h * dpr);
    if (ch > 1800) { cw = Math.round(cw * 1800 / ch); ch = 1800; }
    if (cw > 0 && (canvas.width !== cw || canvas.height !== ch)) {
      canvas.width = cw; canvas.height = ch;
      ctx.imageSmoothingQuality = 'high';
    }

    var v = G.v;
    var stick = parseFloat(win.getComputedStyle(useBeat.querySelector('.beat-copy')).top) || 0;
    var stuckAt = function (beat) {
      return topOf(beat) + (parseFloat(win.getComputedStyle(beat).paddingTop) || 0) - stick;
    };
    var use = stuckAt(useBeat);
    A.mv = stuckAt(moveBeat);
    A.a1 = Math.max(0.45 * v, use + 0.1 * v);
    A.holdEnd = Math.max(A.a1 + 0.2 * v, A.mv - 0.3 * v);
    /* the part names leave before the next words rise past the lowest of them */
    A.coEnd = G.vertical ? A.holdEnd
      : Math.min(A.holdEnd, A.mv + stick - (G.top + 0.754 * G.h) - 12 - 0.04 * v);
    A.unpin = topOf(shelf) + shelf.offsetHeight -
      (parseFloat(win.getComputedStyle(shelf).paddingBottom) || 0) - stage.offsetHeight;
    A.orderTop = order ? topOf(order) : Infinity;
    lastClip = '';
  }

  /* what the scroll position asks for */
  function angleAt(y) {
    var m = (y - A.mv) / G.v;
    if (reduce.matches) {
      return y < A.a1 ? ENTER_FROM + 360 : m < X1 + XLEN / 2 ? SHOW : m < X2 + XLEN / 2 ? 360 : 360 + HERO;
    }
    if (y <= A.a1) return HERO + (SHOW - HERO) * smooth(y / A.a1);
    /* each scent rests at its own angle, and the can turns to it while the colour crosses */
    if (m <= X1) return SHOW;
    if (m < X1 + XLEN) return SHOW + (360 - SHOW) * smooth((m - X1) / XLEN);
    if (m <= X2) return 360;
    if (m < X2 + XLEN) return 360 + HERO * smooth((m - X2) / XLEN);
    return 360 + HERO;
  }
  function scentAt(y) {
    var m = (y - A.mv) / G.v, s;
    if (m <= X1) s = 0;
    else if (m < X1 + XLEN) s = (m - X1) / XLEN;
    else if (m <= X2) s = 1;
    else if (m < X2 + XLEN) s = 1 + (m - X2) / XLEN;
    else s = 2;
    return reduce.matches ? Math.round(s) : s;
  }
  function scentStop(i) { return A.mv + [0, 0.7, 1.42][i] * G.v; }

  /* ---------- state ---------- */
  var started = false, entering = false, enterT0 = 0;
  var ENTER_MS = 800;
  var sy = win.scrollY, prog = HERO, scentPos = 0;
  var user = 0, vel = 0, shown = HERO;
  var dragging = false, lastInput = 0, lastT = 0, raf = 0;
  var cur = 0, swapT = 0;

  function request() { if (!raf) raf = win.requestAnimationFrame(tick); }

  /* a hand turn comes to rest on a photo, in the direction it was going,
     so no half-way picture is left showing and none shows on the way back */
  function settle(dir) {
    var f = (prog + user) / STEP;
    var k = dir > 0 ? Math.ceil(f - 0.02) : dir < 0 ? Math.floor(f + 0.02) : Math.round(f);
    user = k * STEP - prog;
    if (Math.abs(user) < 0.01) user = 0;
  }

  /* ---------- drawing ---------- */
  function drawCan(si, moving, w, h) {
    var f = mod(shown, 360) / STEP, i0 = Math.floor(f), t = f - i0;
    i0 = i0 % N;
    var i1 = (i0 + 1) % N;
    ask(si, i0);
    if (t > 0.001) ask(si, i1);
    var a = get(si, i0), b = get(si, i1);
    /* where a picture was made halfway between the two, the step is half as big */
    var m = t > 0.001 ? half(si, i0) : null;
    if (m) {
      if (t < 0.5) { b = m; t *= 2; } else { a = m; t = t * 2 - 1; }
    }
    /* between two photos each one holds, with a short dissolve at the change:
       the label stays crisp and a slow turn has no hard steps */
    var u = smooth((t - 0.3) / 0.4);
    if (moving && a && b && u > 0.02 && u < 0.98) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - u; ctx.drawImage(a, 0, 0, w, h);
      ctx.globalAlpha = u; ctx.drawImage(b, 0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    } else {
      var im = u < 0.5 ? (a || near(si, i0)) : (b || near(si, i1));
      if (im) ctx.drawImage(im, 0, 0, w, h);
    }
  }

  function sweepLine(p) {
    return G.vertical ? p * (G.top + G.h * 0.92) : p * (G.left + G.w * 0.9);
  }

  var lastBase = -1, lastClip = '';
  function fields(a, p) {
    if (a !== lastBase) {
      fieldBase.style.setProperty('--tone', SCENTS[a].tone);
      if (SCENTS[a + 1]) fieldNext.style.setProperty('--tone', SCENTS[a + 1].tone);
      lastBase = a;
    }
    var clip;
    if (p <= 0.001) clip = G.vertical ? 'inset(0 0 100% 0)' : 'inset(0 100% 0 0)';
    else {
      var x = sweepLine(p);
      clip = G.vertical
        ? 'inset(0 0 ' + Math.max(0, G.H - x).toFixed(1) + 'px 0)'
        : 'inset(0 ' + Math.max(0, G.W - x).toFixed(1) + 'px 0 0)';
    }
    if (clip !== lastClip) {
      fieldNext.style.clipPath = clip;
      lastClip = clip;
      if (sweep) {
        sweep.classList.toggle('on', p > 0.015 && p < 0.985);
        if (p > 0.001) sweep.style.transform = (G.vertical ? 'translateY(' : 'translateX(') + sweepLine(p).toFixed(1) + 'px)';
      }
    }
  }

  function paint(moving) {
    var w = canvas.width, h = canvas.height;
    var a = Math.floor(scentPos + 1e-6), p = scentPos - a;
    if (a >= LAST) { a = LAST; p = 0; }
    if (p < 0.001) p = 0;

    ctx.clearRect(0, 0, w, h);
    drawCan(a, moving, w, h);
    if (p) {
      /* the next scent, up to the line that is crossing the can */
      var line = sweepLine(p), cut;
      ctx.save();
      ctx.beginPath();
      if (G.vertical) { cut = (line - G.top) * h / G.h; ctx.rect(0, 0, w, Math.max(0, cut)); }
      else { cut = (line - G.left) * w / G.w; ctx.rect(0, 0, Math.max(0, cut), h); }
      ctx.clip();
      if (cut > 0) { ctx.clearRect(0, 0, w, h); drawCan(a + 1, moving, w, h); }
      ctx.restore();
    }
    fields(a, p);
    setCurrent(Math.round(scentPos));
    if (asked) { asked = false; pump(); }
  }

  function setCurrent(i) {
    if (i === cur) return;
    cur = i;
    chips.forEach(function (c, k) { c.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    if (theme) theme.setAttribute('content', SCENTS[i].tone);
    if (!readout) return;
    win.clearTimeout(swapT);
    readout.classList.add('swap');
    swapT = win.setTimeout(function () {
      var s = SCENTS[i];
      readName.textContent = s.name + ' · ';
      var h = doc.createElement('span');
      h.lang = 'hi'; h.textContent = s.hi;
      readName.appendChild(h);
      readPrice.textContent = s.price;
      if (pick) {
        pick.textContent = 'Order ' + s.name + ' on WhatsApp';
        pick.href = WA + encodeURIComponent('Hello The Usual. I would like to order ' + s.name + ' floor cleaner, 5 L can.');
      }
      readout.classList.remove('swap');
    }, reduce.matches ? 0 : 150);
  }

  function marks() {
    if (!callouts) return;
    var on = sy >= A.a1 - 0.03 * G.v && sy <= A.coEnd && !dragging &&
      Math.abs(user) < 1.5 && Math.abs(mod(shown, 360) - SHOW) < 2;
    callouts.classList.toggle('show', on);
  }

  /* at rest: tell assistive tech the angle, and bring in a sharper picture */
  function rest() {
    var i = mod(Math.round(shown / STEP), N);
    canvas.setAttribute('aria-valuenow', String(Math.round(i * STEP)));
    var a = Math.min(Math.floor(scentPos + 1e-6), LAST), before = queue.length;
    if (size === 's') want(a, 'l', i, true);
    else if (SHARP[a + '-' + i] && canvas.height > 1300 && !conn.saveData) want(a, 'x', i, true);
    if (queue.length !== before) pump();
  }

  function tick(t) {
    raf = 0;
    var dt = clamp(t - lastT, 1, 50);
    lastT = t;
    if (!started) return;

    if (entering) {
      if (!enterT0) enterT0 = t;
      var k = clamp((t - enterT0) / ENTER_MS, 0, 1);
      shown = ENTER_FROM + (HERO - ENTER_FROM) * easeOut(k);
      if (k >= 1) { entering = false; shown = HERO; lastInput = t - 1000; }
      paint(k < 1);
      request();
      return;
    }

    if (!dragging && vel) {
      user += vel * dt;
      vel *= Math.exp(-dt / 320);
      /* the slow tail of a flick would creep between two photos: end it and land on the next one */
      if (Math.abs(vel) < 0.02) { settle(vel); vel = 0; }
      lastInput = t;
    }
    var target = prog + user;
    var idle = !dragging && !vel && t - lastInput > 140;
    var goal = idle ? Math.round(target / STEP) * STEP : target;
    if (dragging || reduce.matches) shown = goal;
    else {
      shown += (goal - shown) * (1 - Math.exp(-dt / 85));
      if (Math.abs(goal - shown) < 0.03) shown = goal;
    }
    var still = idle && shown === goal;
    paint(!still);
    marks();
    if (still) rest(); else request();
  }

  /* ---------- arriving ---------- */
  var t0 = now(), coarseAt = 0, waitT = 0;
  /* how: 'turn' plays the turn-in; 'still' stays on the opening picture until the
     page moves; 'placed' goes straight to where the scroll position puts the can */
  function begin(how) {
    if (started) return;
    started = true;
    measure();
    sy = win.scrollY; prog = angleAt(sy); scentPos = scentAt(sy);
    if (how === 'turn') { entering = true; shown = ENTER_FROM; }
    else {
      if (how === 'still' && !reduce.matches) user = ENTER_FROM - HERO;
      shown = Math.round((prog + user) / STEP) * STEP;
      lastInput = now() - 1000;
    }
    lastT = now();
    paint(false);
    stage.classList.add('live');
    box.classList.add('in');
    barState(sy); words();
    request();
  }
  function tryBegin() {
    if (started) return;
    if (win.scrollY > 4) { if (near(0, 5)) begin('placed'); return; }
    if (!get(0, FIRST)) return;
    if (reduce.matches) { begin('still'); return; }
    var all = !!get(0, 5) && ENTER.every(function (i) { return !!get(0, i); });
    if (all) {
      /* the half-step pictures make the turn smoother: give them a moment to arrive too */
      var fine = !!conn.saveData || HALF.every(function (i) { return !!half(0, i); });
      if (!coarseAt) coarseAt = now();
      if (fine || now() - coarseAt > 400) begin('turn');
      else if (!waitT) waitT = win.setTimeout(function () { waitT = 0; tryBegin(); }, 420);
    }
    else if (now() - t0 > 2200) begin('still');
  }
  function frameReady(job) {
    if (!started) tryBegin();
    else if (job.si === Math.floor(scentPos) || job.si === Math.ceil(scentPos)) request();
  }
  function endEntrance() {
    if (!entering) return;
    entering = false;
    lastInput = now();
  }

  /* ---------- scrolling ---------- */
  function barState(y) {
    if (bar) bar.classList.toggle('on', y > A.unpin + 0.5 * G.v && y + 0.75 * G.v < A.orderTop);
  }

  var wordEls = [], wordsOn = -1;
  if (say) {
    var list = say.textContent.trim().split(/\s+/);
    say.textContent = '';
    list.forEach(function (w, i) {
      var s = doc.createElement('span');
      s.className = 'w'; s.textContent = w;
      say.appendChild(s);
      if (i < list.length - 1) say.appendChild(doc.createTextNode(' '));
      wordEls.push(s);
    });
  }
  function words() {
    if (!say) return;
    var r = say.getBoundingClientRect(), v = win.innerHeight;
    /* the words come on as the sentence rises through the lowest third of the screen,
       and it is whole well before it reaches the middle */
    var p = clamp((v - r.top) / (v * 0.3 + r.height * 0.5), 0, 1);
    var n = reduce.matches ? wordEls.length : Math.round(p * wordEls.length);
    if (n === wordsOn) return;
    wordsOn = n;
    for (var i = 0; i < wordEls.length; i++) wordEls[i].classList.toggle('on', i < n);
  }

  function onScroll() {
    var y = win.scrollY, d = Math.abs(y - sy);
    sy = y;
    if (!started) return;
    if (entering && d > 2) endEntrance();
    prog = angleAt(y);
    scentPos = scentAt(y);
    if (!dragging && user) {
      /* a hand-turned can eases back to its place as the page moves on, and never slower
         than 30 degrees a screen, so it does not hang between two photos on the way */
      var left = Math.abs(user);
      left = Math.min(left * Math.exp(-d / (0.4 * G.v)), left - 30 * d / G.v);
      user = left < 0.05 ? 0 : (user < 0 ? -left : left);
    }
    lastInput = now();
    barState(y);
    words();
    request();
  }

  /* ---------- turning by hand ---------- */
  var lastX = 0, lastMove = 0, speed = 0;
  canvas.addEventListener('pointerdown', function (e) {
    if (!started || (e.pointerType === 'mouse' && e.button !== 0)) return;
    endEntrance();
    dragging = true; vel = 0; speed = 0;
    lastX = e.clientX; lastMove = e.timeStamp;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    root.classList.add('is-turning');
    request();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - lastX, dt = e.timeStamp - lastMove;
    lastX = e.clientX; lastMove = e.timeStamp;
    user += dx * degPerPx;
    if (dt > 0) speed = 0.6 * speed + 0.4 * (dx * degPerPx / dt);
    lastInput = now();
    request();
  });
  function release(e) {
    if (!dragging) return;
    dragging = false;
    root.classList.remove('is-turning');
    var stale = e.type !== 'pointerup' || e.timeStamp - lastMove > 50;
    vel = stale || reduce.matches ? 0 : clamp(speed, -1.1, 1.1);
    /* keep the hand-turn within half a turn of the scroll's angle */
    var wrapped = mod(user + 180, 360) - 180;
    shown += wrapped - user;
    user = wrapped;
    if (!vel) settle(0);
    lastInput = now();
    request();
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('dragstart', function (e) { e.preventDefault(); });
  canvas.addEventListener('keydown', function (e) {
    var step = e.key === 'ArrowRight' ? 15 : e.key === 'ArrowLeft' ? -15 : 0;
    if (e.key === 'Home') { user = 0; step = 0; }
    else if (!step) return;
    e.preventDefault();
    endEntrance();
    user += step;
    lastInput = now();
    request();
  });

  /* ---------- the scent chips move the page to that scent ---------- */
  chips.forEach(function (chip, i) {
    chip.addEventListener('click', function () {
      win.scrollTo({ top: Math.round(scentStop(i)), behavior: reduce.matches ? 'auto' : 'smooth' });
    });
  });

  /* ---------- wiring ---------- */
  var again = 0;
  function relayout() {
    if (again) return;
    again = win.requestAnimationFrame(function () {
      again = 0;
      if (!started) return;
      measure();
      onScroll();
    });
  }
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', relayout);
  win.addEventListener('pageshow', relayout);
  if (win.ResizeObserver) new win.ResizeObserver(relayout).observe(doc.body);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(relayout);
  if (reduce.addEventListener) reduce.addEventListener('change', relayout);

  plan();
  win.setTimeout(tryBegin, 2250);
})();
