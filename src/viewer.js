/*
 * The Usual can viewer.
 *
 * Draws a real 3D can from two things: a depth grid for the shape
 * (assets/m/<shape>.json) and two pictures per product made by
 * tools/make_art.py (front with the label, back without).
 *
 * No libraries. WebGL 1. If anything here fails, the page keeps showing the
 * still picture, so this file is an upgrade and never a requirement.
 */
(function (global) {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Mesh: depth grid -> closed shell                                    */
  /* ------------------------------------------------------------------ */

  function undelta(list, q, Type) {
    var out = new Type(list.length), acc = 0;
    for (var i = 0; i < list.length; i++) { acc += list[i]; out[i] = acc / q; }
    return out;
  }

  function buildMesh(g) {
    var gw = g.gw, gh = g.gh, c = g.cell, W = g.w, H = g.h;
    var Z = undelta(g.z, g.zq, Float32Array);
    var L = undelta(g.lift, 1, Float32Array);
    var S = undelta(g.sd, g.sq, Float32Array);
    var Uo = g.wrap ? undelta(g.wrap, 2, Float32Array) : null;   // label wrap on round bottles
    var hx = W / 2, hy = H / 2;

    // shell vertices, shared by the front and the back
    var px = [], py = [], pz = [], nx = [], ny = [], nz = [], lift = [], edge = [], uo = [];
    var nodeV = new Int32Array(gw * gh);
    var edgeV = {};

    function sAt(i, j) { return (i < 0 || j < 0 || i >= gw || j >= gh) ? -31 : S[j * gw + i]; }

    function slope(i, j, di, dj) {
      var a = j * gw + i, s0 = S[a], s1 = sAt(i + di, j + dj);
      if (s1 > 0) return (Z[(j + dj) * gw + i + di] - Z[a]) / c;
      var t = s0 / (s0 - s1); if (t < 0.08) t = 0.08;
      return (L[a] - Z[a]) / (t * c);
    }

    var i, j, a;
    for (j = 0; j < gh; j++) {
      for (i = 0; i < gw; i++) {
        a = j * gw + i;
        if (S[a] <= 0) { nodeV[a] = -1; continue; }
        var fx = 0.5 * (slope(i, j, 1, 0) - slope(i, j, -1, 0));
        var fy = 0.5 * (slope(i, j, 0, 1) - slope(i, j, 0, -1));
        var inv = 1 / Math.sqrt(fx * fx + fy * fy + 1);
        nodeV[a] = px.length;
        px.push(i * c - hx); py.push(hy - j * c); pz.push(Z[a]);
        nx.push(-fx * inv); ny.push(fy * inv); nz.push(inv);
        lift.push(L[a]); edge.push(0); uo.push(Uo ? Uo[a] : 0);
      }
    }

    function gradS(i, j) {
      return [(sAt(i + 1, j) - sAt(i - 1, j)) / (2 * c), (sAt(i, j + 1) - sAt(i, j - 1)) / (2 * c)];
    }

    // vertex where the outline crosses the grid edge that starts at (i,j)
    function crossing(i, j, dir) {
      var key = (j * gw + i) * 2 + dir, v = edgeV[key];
      if (v !== undefined) return v;
      var i2 = i + (dir ? 0 : 1), j2 = j + (dir ? 1 : 0);
      var sa = S[j * gw + i], sb = S[j2 * gw + i2];
      var t = sa / (sa - sb);
      var x = (i + (i2 - i) * t) * c, y = (j + (j2 - j) * t) * c;
      var ga = gradS(i, j), gb = gradS(i2, j2);
      var gx = ga[0] + (gb[0] - ga[0]) * t, gy = ga[1] + (gb[1] - ga[1]) * t;
      var gl = Math.sqrt(gx * gx + gy * gy) || 1;
      var l = L[j * gw + i] + (L[j2 * gw + i2] - L[j * gw + i]) * t;
      v = px.length;
      px.push(x - hx); py.push(hy - y); pz.push(l);
      nx.push(-gx / gl); ny.push(gy / gl); nz.push(0);
      lift.push(l); edge.push(1);
      uo.push(Uo ? Uo[j * gw + i] + (Uo[j2 * gw + i2] - Uo[j * gw + i]) * t : 0);
      edgeV[key] = v;
      return v;
    }

    var tris = [];       // shell triangles, wound for the front
    var segs = [];       // outline segments (pairs of crossing vertices)
    var poly = [], isE = [];

    function emit(n) {
      for (var k = 1; k + 1 < n; k++) tris.push(poly[0], poly[k + 1], poly[k]);
      for (k = 0; k < n; k++) {
        var k2 = (k + 1) % n;
        if (isE[k] && isE[k2]) segs.push(poly[k], poly[k2]);
      }
    }

    for (j = 0; j + 1 < gh; j++) {
      for (i = 0; i + 1 < gw; i++) {
        var a0 = j * gw + i, a1 = a0 + 1, a2 = a0 + gw + 1, a3 = a0 + gw;
        var in0 = S[a0] > 0, in1 = S[a1] > 0, in2 = S[a2] > 0, in3 = S[a3] > 0;
        var count = (in0 ? 1 : 0) + (in1 ? 1 : 0) + (in2 ? 1 : 0) + (in3 ? 1 : 0);
        if (!count) continue;
        if (count === 4) {
          var v0 = nodeV[a0], v1 = nodeV[a1], v2 = nodeV[a2], v3 = nodeV[a3];
          if (Math.abs(Z[a0] - Z[a2]) <= Math.abs(Z[a1] - Z[a3])) {
            tris.push(v0, v2, v1, v0, v3, v2);
          } else {
            tris.push(v0, v3, v1, v1, v3, v2);
          }
          continue;
        }
        // saddle: two opposite corners inside
        if (count === 2 && in0 === in2) {
          var mid = (S[a0] + S[a1] + S[a2] + S[a3]) / 4;
          if (mid <= 0) {
            if (in0) {
              poly = [nodeV[a0], crossing(i, j, 0), crossing(i, j, 1)]; isE = [0, 1, 1]; emit(3);
              poly = [nodeV[a2], crossing(i, j + 1, 0), crossing(i + 1, j, 1)]; isE = [0, 1, 1]; emit(3);
            } else {
              poly = [nodeV[a1], crossing(i + 1, j, 1), crossing(i, j, 0)]; isE = [0, 1, 1]; emit(3);
              poly = [nodeV[a3], crossing(i, j, 1), crossing(i, j + 1, 0)]; isE = [0, 1, 1]; emit(3);
            }
            continue;
          }
        }
        poly = []; isE = [];
        if (in0) { poly.push(nodeV[a0]); isE.push(0); }
        if (in0 !== in1) { poly.push(crossing(i, j, 0)); isE.push(1); }
        if (in1) { poly.push(nodeV[a1]); isE.push(0); }
        if (in1 !== in2) { poly.push(crossing(i + 1, j, 1)); isE.push(1); }
        if (in2) { poly.push(nodeV[a2]); isE.push(0); }
        if (in2 !== in3) { poly.push(crossing(i, j + 1, 0)); isE.push(1); }
        if (in3) { poly.push(nodeV[a3]); isE.push(0); }
        if (in3 !== in0) { poly.push(crossing(i, j, 1)); isE.push(1); }
        emit(poly.length);
      }
    }

    var nv = px.length, k, v;
    var nSeg = segs.length / 2, wallQuads = 0;
    for (k = 0; k < nSeg; k++) if (lift[segs[2 * k]] > 0.5 || lift[segs[2 * k + 1]] > 0.5) wallQuads++;

    // front buffer: shell + side wall. back buffer: mirrored shell.
    var STRIDE = 8;
    var fv = new Float32Array((nv + wallQuads * 4) * STRIDE);
    var bv = new Float32Array(nv * STRIDE);
    for (v = 0; v < nv; v++) {
      var o = v * STRIDE, u = (px[v] + hx + uo[v]) / W, w = (hy - py[v]) / H;
      fv[o] = px[v]; fv[o + 1] = py[v]; fv[o + 2] = pz[v];
      fv[o + 3] = nx[v]; fv[o + 4] = ny[v]; fv[o + 5] = nz[v];
      fv[o + 6] = u; fv[o + 7] = w;
      bv[o] = px[v]; bv[o + 1] = py[v]; bv[o + 2] = -pz[v];
      bv[o + 3] = nx[v]; bv[o + 4] = ny[v]; bv[o + 5] = -nz[v];
      bv[o + 6] = u; bv[o + 7] = w;
    }
    var nt = tris.length;
    var fi = new Uint16Array(nt + wallQuads * 6);
    var bi = new Uint16Array(nt);
    for (k = 0; k < nt; k += 3) {
      var t0 = tris[k], t1 = tris[k + 1], t2 = tris[k + 2];
      // make sure the front shell faces +z
      var ax = px[t1] - px[t0], ay = py[t1] - py[t0], bx = px[t2] - px[t0], by = py[t2] - py[t0];
      if (ax * by - ay * bx < 0) { var tmp = t1; t1 = t2; t2 = tmp; }
      fi[k] = t0; fi[k + 1] = t1; fi[k + 2] = t2;
      bi[k] = t0; bi[k + 1] = t2; bi[k + 2] = t1;
    }
    var vo = nv, io = nt, INSET = 11;
    for (k = 0; k < nSeg; k++) {
      var A = segs[2 * k], B = segs[2 * k + 1];
      if (!(lift[A] > 0.5 || lift[B] > 0.5)) continue;
      var pts = [[A, 1], [B, 1], [B, -1], [A, -1]];
      for (var q = 0; q < 4; q++) {
        var s = pts[q][0], sg = pts[q][1], oo = (vo + q) * STRIDE;
        fv[oo] = px[s]; fv[oo + 1] = py[s]; fv[oo + 2] = sg * lift[s];
        fv[oo + 3] = nx[s]; fv[oo + 4] = ny[s]; fv[oo + 5] = 0;
        // read the colour a little inside the outline
        fv[oo + 6] = (px[s] - nx[s] * INSET + hx) / W;
        fv[oo + 7] = (hy - (py[s] - ny[s] * INSET)) / H;
      }
      // winding: face normal must agree with the outward normal
      var ex = px[B] - px[A], ey = py[B] - py[A];
      // (B-A) x (0,0,-1) = (-ey, ex, 0)
      var out = (-ey) * (nx[A] + nx[B]) + ex * (ny[A] + ny[B]);
      if (out >= 0) {
        fi[io] = vo; fi[io + 1] = vo + 1; fi[io + 2] = vo + 2; fi[io + 3] = vo; fi[io + 4] = vo + 2; fi[io + 5] = vo + 3;
      } else {
        fi[io] = vo; fi[io + 1] = vo + 2; fi[io + 2] = vo + 1; fi[io + 3] = vo; fi[io + 4] = vo + 3; fi[io + 5] = vo + 2;
      }
      vo += 4; io += 6;
    }

    // bounds
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, maxZ = 0;
    for (v = 0; v < nv; v++) {
      if (px[v] < minX) minX = px[v]; if (px[v] > maxX) maxX = px[v];
      if (py[v] < minY) minY = py[v]; if (py[v] > maxY) maxY = py[v];
      if (pz[v] > maxZ) maxZ = pz[v];
    }
    return {
      front: fv, frontIdx: fi, back: bv, backIdx: bi,
      cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
      halfW: (maxX - minX) / 2, halfH: (maxY - minY) / 2, halfD: maxZ,
      bottom: minY
    };
  }

  /* ------------------------------------------------------------------ */
  /* Small matrix helpers (column major, like WebGL)                     */
  /* ------------------------------------------------------------------ */

  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function mul3(a, b) { // 3x3, column major
    var o = new Array(9);
    for (var c = 0; c < 3; c++) for (var r = 0; r < 3; r++) {
      o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
    }
    return o;
  }
  function rotY(t) { var c = Math.cos(t), s = Math.sin(t); return [c, 0, -s, 0, 1, 0, s, 0, c]; }
  function rotX(t) { var c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, s, 0, -s, c]; }
  function rotZ(t) { var c = Math.cos(t), s = Math.sin(t); return [c, s, 0, -s, c, 0, 0, 0, 1]; }
  function apply3(m, v) {
    return [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  }
  function mat4From(r, t) { // rotation/scale 3x3 + translation
    return [r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, t[0], t[1], t[2], 1];
  }

  /* ------------------------------------------------------------------ */
  /* Shaders                                                             */
  /* ------------------------------------------------------------------ */

  var VS = [
    "attribute vec3 aPos; attribute vec3 aNrm; attribute vec2 aUv;",
    "uniform mat4 uProj; uniform mat4 uMV; uniform mat3 uNM;",
    "varying vec3 vN; varying vec3 vP; varying vec2 vUv; varying float vH;",
    "void main(){",
    "  vec4 p = uMV * vec4(aPos, 1.0);",
    "  vP = p.xyz; vN = uNM * aNrm; vUv = aUv; vH = aPos.y;",
    "  gl_Position = uProj * p;",
    "}"
  ].join("\n");

  var FS = [
    "precision mediump float;",
    "uniform sampler2D uTexA; uniform sampler2D uTexB; uniform float uMix;",
    "uniform vec3 uRim; uniform float uAlpha; uniform vec3 uFade; uniform float uGloss;",
    "varying vec3 vN; varying vec3 vP; varying vec2 vUv; varying float vH;",
    "void main(){",
    "  vec3 ta = texture2D(uTexA, vUv).rgb; vec3 tb = texture2D(uTexB, vUv).rgb;",
    "  vec3 base = mix(ta * ta, tb * tb, uMix);",
    "  vec3 N = normalize(vN); vec3 V = normalize(-vP);",
    "  float ndv = max(dot(N, V), 0.0);",
    "  vec3 Lk = normalize(vec3(-0.52, 0.62, 0.59));",
    "  float kd = clamp(dot(N, Lk) * 0.70 + 0.30, 0.0, 1.0); kd *= kd;",
    "  float fd = clamp(dot(N, normalize(vec3(0.80, 0.10, 0.42))) * 0.5 + 0.5, 0.0, 1.0);",
    "  vec3 amb = mix(vec3(0.33, 0.32, 0.35), vec3(0.47, 0.47, 0.49), N.y * 0.5 + 0.5);",
    "  vec3 col = base * (amb + kd * vec3(0.86, 0.84, 0.81) + fd * 0.16);",
    "  vec3 R = reflect(-V, N);",
    "  float lum = dot(base, vec3(0.3, 0.6, 0.1));",
    "  float box = smoothstep(0.80, 0.97, dot(R, Lk));",
    "  float strip = smoothstep(0.90, 0.985, dot(R, normalize(vec3(0.92, 0.22, 0.30))));",
    "  float fres = pow(1.0 - ndv, 4.0);",
    "  float spec = (box * 0.20 + strip * 0.12) * uGloss;",
    "  col += vec3(spec) * mix(1.5, 0.9, lum);",
    "  col += mix(vec3(0.40, 0.42, 0.48), uRim, 0.55) * fres * 0.55 * uGloss;",
    "  col += uRim * pow(1.0 - ndv, 2.0) * 0.10 * clamp(-N.x * 0.6 + N.y * 0.5 + 0.5, 0.0, 1.0);",
    "  float fade = 1.0;",
    "  if (uFade.z > 0.5) fade = uFade.x * clamp(1.0 - (vH - uFade.y) / 620.0, 0.0, 1.0);",
    "  fade *= fade * step(0.5, uFade.z) + (1.0 - step(0.5, uFade.z));",
    "  gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0) * (uAlpha * fade);",
    "}"
  ].join("\n");

  var SVS = [
    "attribute vec2 aQ; uniform mat4 uProj; uniform mat4 uMV; uniform vec2 uSize;",
    "varying vec2 vQ;",
    "void main(){ vQ = aQ * uSize; gl_Position = uProj * (uMV * vec4(vQ.x, 0.0, vQ.y, 1.0)); }"
  ].join("\n");

  var SFS = [
    "precision mediump float;",
    "uniform vec4 uBox; uniform float uYaw; uniform vec4 uCol; varying vec2 vQ;",
    "void main(){",
    "  float c = cos(uYaw), s = sin(uYaw);",
    "  vec2 p = vec2(c * vQ.x + s * vQ.y, -s * vQ.x + c * vQ.y);",
    "  vec2 d = abs(p) - (uBox.xy - uBox.z);",
    "  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uBox.z;",
    "  float a = 1.0 - smoothstep(-uBox.w * 0.25, uBox.w, sd);",
    "  gl_FragColor = vec4(uCol.rgb, 1.0) * (uCol.a * a * a);",
    "}"
  ].join("\n");

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
    return sh;
  }
  function program(gl, vs, fs, names) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
    var u = {};
    names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    return { p: p, u: u };
  }

  /* ------------------------------------------------------------------ */
  /* Viewer                                                              */
  /* ------------------------------------------------------------------ */

  function Viewer(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.opts = {
      fov: (opts.fov || 27) * Math.PI / 180,
      pitch: opts.pitch === undefined ? 0.10 : opts.pitch,
      fit: opts.fit || 0.80,
      raise: opts.raise || 0,     // lift the bottle in the frame, as a share of its half height
      floor: opts.floor !== false,
      reflect: opts.reflect === undefined ? 0 : opts.reflect,
      shadow: opts.shadow === undefined ? 0.5 : opts.shadow,
      shadowColor: opts.shadowColor || [0, 0, 0],
      maxDpr: opts.maxDpr || 2
    };
    this.mesh = null;            // current shape (GL buffers)
    this.tex = [null, null, null, null]; // frontA, backA, frontB, backB
    this.yaw = 0; this.tilt = 0; this.roll = 0; this.scale = 1; this.alpha = 1; this.mix = 0;
    this.offsetY = 0; this.rim = [1, 1, 1]; this.gloss = 1;
    this._meshes = {}; this._textures = {}; this._cpu = {}; this._imgs = {};
    this.lost = false;
    var self = this;
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); self.lost = true; });
    canvas.addEventListener("webglcontextrestored", function () { self.lost = false; self._init(); self._restore(); self.draw(); });
    this._init();
  }

  Viewer.supported = function () {
    try {
      var c = document.createElement("canvas");
      return !!(global.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch (e) { return false; }
  };

  Viewer.prototype._init = function () {
    var attrs = { alpha: true, antialias: true, premultipliedAlpha: true, depth: true, stencil: false };
    var gl = this.canvas.getContext("webgl", attrs) || this.canvas.getContext("experimental-webgl", attrs);
    if (!gl) throw new Error("no webgl");
    this.gl = gl;
    this.prog = program(gl, VS, FS, ["uProj", "uMV", "uNM", "uTexA", "uTexB", "uMix", "uRim", "uAlpha", "uFade", "uGloss"]);
    this.sprog = program(gl, SVS, SFS, ["uProj", "uMV", "uSize", "uBox", "uYaw", "uCol"]);
    this.aPos = gl.getAttribLocation(this.prog.p, "aPos");
    this.aNrm = gl.getAttribLocation(this.prog.p, "aNrm");
    this.aUv = gl.getAttribLocation(this.prog.p, "aUv");
    this.aQ = gl.getAttribLocation(this.sprog.p, "aQ");
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.aniso = gl.getExtension("EXT_texture_filter_anisotropic") || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
    gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    this._meshes = {}; this._textures = {};
  };

  Viewer.prototype._restore = function () {
    var id;
    if (this._meshId) { id = this._meshId; this._meshId = null; this.setShape(id, this._cpu[id]); }
    for (var s = 0; s < 4; s++) if (this._texSrc && this._texSrc[s]) this.setTexture(s, this._imgs[this._texSrc[s]]);
  };

  // cpu: result of buildMesh
  Viewer.prototype.setShape = function (id, cpu) {
    var gl = this.gl;
    this._cpu[id] = cpu;
    var m = this._meshes[id];
    if (!m) {
      m = { cpu: cpu };
      m.fv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.fv); gl.bufferData(gl.ARRAY_BUFFER, cpu.front, gl.STATIC_DRAW);
      m.fi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.fi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cpu.frontIdx, gl.STATIC_DRAW);
      m.bv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.bv); gl.bufferData(gl.ARRAY_BUFFER, cpu.back, gl.STATIC_DRAW);
      m.bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cpu.backIdx, gl.STATIC_DRAW);
      this._meshes[id] = m;
    }
    this.mesh = m; this._meshId = id;
  };

  // slot: 0 front A, 1 back A, 2 front B, 3 back B
  Viewer.prototype.setTexture = function (slot, img) {
    var gl = this.gl, key = img.currentSrc || img.src;
    this._imgs[key] = img;
    this._texSrc = this._texSrc || [];
    this._texSrc[slot] = key;
    var t = this._textures[key];
    if (!t) {
      t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      var pot = (img.naturalWidth & (img.naturalWidth - 1)) === 0 && (img.naturalHeight & (img.naturalHeight - 1)) === 0;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (pot) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (this.aniso) {
          var max = gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
          gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max));
        }
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      this._textures[key] = t;
    }
    this.tex[slot] = t;
  };

  Viewer.prototype.resize = function () {
    var c = this.canvas, dpr = Math.min(global.devicePixelRatio || 1, this.opts.maxDpr);
    var w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this._sized = true;
    return w > 1 && h > 1;
  };

  Viewer.prototype.draw = function () {
    var gl = this.gl, m = this.mesh;
    if (this.lost || !gl) return false;
    if (!this._sized) this.resize();          // after that the page calls resize() when the box changes
    var w = this.canvas.width, h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!m || !this.tex[0] || !this.tex[1] || this.alpha <= 0.001) return true;

    var o = this.opts, cpu = m.cpu, aspect = w / h;
    var tanH = Math.tan(o.fov / 2);
    var reach = Math.sqrt(cpu.halfW * cpu.halfW + cpu.halfD * cpu.halfD);
    var dist = Math.max(cpu.halfH / (o.fit * tanH), reach / (0.90 * tanH * aspect));
    var proj = perspective(o.fov, aspect, dist * 0.3, dist * 2.2);
    var view = rotX(o.pitch);
    var s = this.scale;
    var model = mul3(rotY(this.yaw), mul3(rotX(this.tilt), rotZ(this.roll)));
    var centre = [-cpu.cx * s, -cpu.cy * s, 0];
    var floorY = -cpu.halfH - 6;                 // world y of the floor
    var lift = this.offsetY;
    var up = o.raise * cpu.halfH;

    function mv(flip) {
      // world = R * S * (p - centre) (+ lift), optionally mirrored in the floor
      var r = model.map(function (x) { return x * s; });
      var t = apply3(model, centre);
      t[1] += lift;
      if (flip) {
        r = [r[0], -r[1], r[2], r[3], -r[4], r[5], r[6], -r[7], r[8]];
        t[1] = 2 * floorY - t[1];
      }
      var vr = mul3(view, r), vt = apply3(view, t);
      vt[1] += up; vt[2] -= dist;
      var nrm = model;
      if (flip) nrm = [nrm[0], -nrm[1], nrm[2], nrm[3], -nrm[4], nrm[5], nrm[6], -nrm[7], nrm[8]];
      return { mv: mat4From(vr, vt), nm: mul3(view, nrm) };
    }

    var P = this.prog, self = this;
    function drawModel(mats, alpha, fade) {
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uProj, false, proj);
      gl.uniformMatrix4fv(P.u.uMV, false, mats.mv);
      gl.uniformMatrix3fv(P.u.uNM, false, mats.nm);
      gl.uniform1i(P.u.uTexA, 0); gl.uniform1i(P.u.uTexB, 1);
      gl.uniform1f(P.u.uMix, self.tex[2] && self.tex[3] ? self.mix : 0);
      gl.uniform3fv(P.u.uRim, self.rim);
      gl.uniform1f(P.u.uAlpha, alpha);
      gl.uniform1f(P.u.uGloss, self.gloss);
      gl.uniform3fv(P.u.uFade, fade);
      var parts = [[m.bv, m.bi, cpu.backIdx.length, 1, 3], [m.fv, m.fi, cpu.frontIdx.length, 0, 2]];
      for (var k = 0; k < 2; k++) {
        var part = parts[k];
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, self.tex[part[3]]);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, self.tex[part[4]] || self.tex[part[3]]);
        gl.bindBuffer(gl.ARRAY_BUFFER, part[0]);
        gl.enableVertexAttribArray(self.aPos); gl.vertexAttribPointer(self.aPos, 3, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(self.aNrm); gl.vertexAttribPointer(self.aNrm, 3, gl.FLOAT, false, 32, 12);
        gl.enableVertexAttribArray(self.aUv); gl.vertexAttribPointer(self.aUv, 2, gl.FLOAT, false, 32, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part[1]);
        gl.drawElements(gl.TRIANGLES, part[2], gl.UNSIGNED_SHORT, 0);
      }
    }

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);

    if (o.floor) {
      // reflection first, then the floor shadow, then the bottle
      if (o.reflect > 0) {
        gl.frontFace(gl.CW);
        drawModel(mv(true), this.alpha, [o.reflect, cpu.bottom, 1]);
        gl.frontFace(gl.CCW);
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      if (o.shadow > 0) {
        var S = this.sprog;
        gl.useProgram(S.p);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        var vt = apply3(view, [0, floorY, 0]); vt[1] += up; vt[2] -= dist;
        gl.uniformMatrix4fv(S.u.uProj, false, proj);
        gl.uniformMatrix4fv(S.u.uMV, false, mat4From(view, vt));
        var hw = cpu.halfW * s, hd = cpu.halfD * s, blur = 150 * s + lift * 0.8;
        gl.uniform2f(S.u.uSize, (reach + 300) * s, (reach + 300) * s);
        gl.uniform4f(S.u.uBox, hw * 0.96, hd * 0.96, Math.min(hw, hd) * 0.5, blur);
        gl.uniform1f(S.u.uYaw, this.yaw);
        var sc = o.shadowColor;
        gl.uniform4f(S.u.uCol, sc[0], sc[1], sc[2], o.shadow * this.alpha / (1 + lift / 160));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
        gl.enableVertexAttribArray(this.aQ); gl.vertexAttribPointer(this.aQ, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
      }
    }
    drawModel(mv(false), this.alpha, [1, 0, 0]);
    return true;
  };

  /* ------------------------------------------------------------------ */
  /* Loading                                                             */
  /* ------------------------------------------------------------------ */

  var shapeCache = {}, imageCache = {};

  Viewer.loadShape = function (url) {
    if (!shapeCache[url]) {
      shapeCache[url] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error("shape " + r.status);
        return r.json();
      }).then(buildMesh);
    }
    return shapeCache[url];
  };

  Viewer.loadImage = function (url) {
    if (!imageCache[url]) {
      imageCache[url] = new Promise(function (ok, fail) {
        var im = new Image();
        im.decoding = "async";
        im.onload = function () { ok(im); };
        im.onerror = function () { delete imageCache[url]; fail(new Error("image " + url)); };
        im.src = url;
      });
    }
    return imageCache[url];
  };

  Viewer.buildMesh = buildMesh;
  global.UsualViewer = Viewer;
})(window);
