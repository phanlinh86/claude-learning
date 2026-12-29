/* Sudoku Studio — SDK.Ambient: the calm background canvas behind the board (DESIGN §3.3).
 *
 *   const amb = new SDK.Ambient(canvas, { base: 'assets/default/', seed });
 *   amb.setTheme('forest', { instant })   // paper | sea | forest | night, 0.8 s crossfade
 *   amb.resize(w, h, dpr)                 // CSS pixels + device pixel ratio (sets the canvas size)
 *   amb.update(dt); amb.draw();           // draw() returns false when it skipped a frame (≤ 30 fps idle)
 *   amb.burst('win', x, y)                // confetti + streamers + sparkles ('sparkle' = a small twinkle)
 *   amb.setCalm(on)                       // fewer, slower particles while the player is typing
 *   amb.setCustom(key, imageOrCanvas|null)// the player's own background picture for a theme
 *   amb.particles, amb.count()
 *
 * Motion model (all in CSS px and seconds; k = size scale from the viewport):
 *  - paper:  dust motes in Brownian drift (random acceleration + linear air drag, faint updraft), sun glints
 *            that swell and fade;
 *  - sea:    bubbles rising at a size-dependent terminal speed with a sinusoidal wobble (bigger = faster, wider),
 *            growing slightly as they rise; soft caustic light blobs drifting and breathing;
 *  - forest: falling leaves as a damped pendulum: phase φ advances at ω, sideways swing A·ω·cos φ plus a gusty
 *            wind, both reached through air drag; descent is fastest at the bottom of the swing (cos² φ) and
 *            almost stops at the ends; the leaf tilts with the swing (θmax·sin φ) and slowly flips (scaleX = cos);
 *  - night:  stars twinkling with two beating frequencies, slow sky drift; an occasional shooting star with a
 *            fading streak and a touch of gravity;
 *  - confetti: gravity, quadratic air drag that depends on the tumble (face-on pieces catch more air),
 *            a sideways flutter lift ∝ sin 2·tumble, in-plane spin, width squash = cos(tumble). Drag is applied
 *            semi-implicitly (v /= 1 + c·|v|·dt) so it is stable at any frame time.
 * Limits: ≤ 60 ambient particles, ≤ 160 including confetti.
 */
(function (SDK) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var MAX_AMBIENT = 60, MAX_TOTAL = 160, FADE_S = 0.8;

  var THEMES = {
    paper: { grad: ['#fbf5e6', '#f1e4c8', '#e8d6b2'], glow: 'rgba(255,236,190,0.55)', mote: '#c39a55', glint: '#f3c25e' },
    sea: { grad: ['#bfe8e6', '#6fbfcf', '#2f7ea6'], glow: 'rgba(230,255,250,0.35)', bubble: '#eafcff', caustic: '#f2fff9' },
    forest: { grad: ['#d9ecc4', '#8fbf7a', '#3f7a4c'], glow: 'rgba(255,250,200,0.35)', leaves: ['#7fae4f', '#c9a23c', '#a8c25a', '#d9822f'] },
    night: { grad: ['#2a2f6b', '#3b3184', '#5a3a8f'], glow: 'rgba(190,180,255,0.22)', star: '#fffbe8' }
  };
  var CONFETTI = ['#f26b6b', '#f6b84b', '#ffe066', '#6fd08c', '#4fb3e8', '#8a7cf0', '#f58ac7', '#ffffff'];
  var PART_NAMES = ['mote', 'glint', 'bubble', 'caustic', 'leaf', 'leaf2', 'star', 'shoot', 'confetti', 'streamer', 'sparkle'];
  var KEYS = ['paper', 'sea', 'forest', 'night'];

  function loadImg(src) {
    if (typeof Image === 'undefined') return null;
    try {
      var im = new Image();
      im.onerror = function () { im._bad = true; };
      im.decoding = 'async';
      im.src = src;
      return im;
    } catch (e) { return null; }
  }
  function ready(im) {
    if (!im || im._bad) return false;
    if (typeof im.naturalWidth === 'number') return !!(im.complete && im.naturalWidth > 0);
    return (im.width | 0) > 0 && (im.height | 0) > 0;                 // canvas / ImageBitmap
  }
  function imgSize(im) { return { w: im.naturalWidth || im.width, h: im.naturalHeight || im.height }; }

  function Ambient(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas || null;
    this.ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    this.base = opts.base || 'assets/default/';
    this.fxOnly = !!opts.fxOnly;
    this.rng = SDK.RNG ? SDK.RNG(opts.seed === undefined ? 20261229 : opts.seed) : { next: M.random };
    this.w = (canvas && canvas.clientWidth) || (canvas && canvas.width) || 1280;
    this.h = (canvas && canvas.clientHeight) || (canvas && canvas.height) || 800;
    this.dpr = 1; this.k = 1;
    this.t = 0; this.particles = [];
    this.theme = null; this.prev = null; this.fade = 1;
    this.calm = false; this.calmK = 0;                 // smoothed 0..1
    this.wind = 0; this._gust = 0; this._gustT = 0;
    this._shootIn = 6; this._acc = 1;
    this.bg = {}; this.custom = {}; this.img = {}; this._tint = {};
    this._updateScale();
    if (typeof Image !== 'undefined') {                       // preload every sprite + background
      for (var i = 0; i < PART_NAMES.length; i++) this._part(PART_NAMES[i]);
      for (i = 0; i < KEYS.length; i++) this._bgImg(KEYS[i]);
    }
    this.setTheme(opts.theme || 'paper', { instant: true });
  }
  Ambient.THEMES = KEYS;
  Ambient.MAX_AMBIENT = MAX_AMBIENT; Ambient.MAX_TOTAL = MAX_TOTAL;

  var A = Ambient.prototype;
  A._r = function (a, b) { return a + (b - a) * this.rng.next(); };
  A._updateScale = function () { this.k = M.max(0.6, M.min(1.6, M.min(this.w, this.h) / 800)); };

  A._bgImg = function (key) {
    if (!(key in this.bg)) this.bg[key] = loadImg(this.base + 'themes/' + key + '.svg');
    return this.bg[key];
  };
  A._part = function (name) {
    if (!(name in this.img)) this.img[name] = loadImg(this.base + 'particles/' + name + '.svg');
    var im = this.img[name];
    return ready(im) ? im : null;
  };

  // ---------- public API ----------
  A.setTheme = function (key, o) {
    if (!THEMES[key]) key = 'paper';
    o = o || {};
    this._bgImg(key);
    if (key === this.theme && !o.instant) return;
    var instant = !!o.instant || !this.theme;
    this.prev = instant ? null : this.theme;
    this.theme = key;
    this.fade = instant ? 1 : 0;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (!p.fx && p.theme !== key) { if (instant) p.dead = true; else p.dying = true; }
    }
    if (instant) this._sweep();
    this._shootIn = this._r(4, 10);
    this._fill(instant);
  };
  A.resize = function (w, h, dpr) {
    var ow = this.w, oh = this.h;
    this.w = M.max(1, w || this.w); this.h = M.max(1, h || this.h); this.dpr = dpr || 1;
    if (this.canvas) {
      this.canvas.width = M.round(this.w * this.dpr); this.canvas.height = M.round(this.h * this.dpr);
    }
    this._updateScale();
    // keep particles where they were, relative to the screen
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      p.x = p.x / ow * this.w; p.y = p.y / oh * this.h;
      if (p.x0 !== undefined) p.x0 = p.x0 / ow * this.w;
    }
    this._acc = 1;
  };
  A.setCalm = function (on) { this.calm = !!on; };
  A.setCustom = function (key, img) {
    if (!key) return;
    if (img) this.custom[key] = img; else delete this.custom[key];
    this._acc = 1;
  };
  A.count = function () { return this.particles.length; };
  A.ambientCount = function () { var c = 0; for (var i = 0; i < this.particles.length; i++) if (!this.particles[i].fx) c++; return c; };
  A.fxCount = function () { return this.particles.length - this.ambientCount(); };

  /* How many ambient particles the theme wants now (scaled by area, halved when calm). */
  A.target = function (key) {
    var area = M.max(0.5, M.min(1.25, (this.w * this.h) / (1280 * 800)));
    var base = { paper: 30, sea: 26, forest: 18, night: 42 }[key || this.theme] || 20;
    var n = M.round(base * area * (1 - 0.5 * this.calmK));
    return M.min(n, MAX_AMBIENT - 2);                         // headroom for a shooting star
  };

  // ---------- spawning ----------
  A._fill = function (instant) {
    if (this.fxOnly) return;                                           // the overlay canvas only carries confetti
    var want = this.target(), have = 0, i;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (!p.fx && !p.dying && p.theme === this.theme && p.kind !== 'shoot') have++; }
    var room = MAX_AMBIENT - this.ambientCount();
    var add = M.min(want - have, room);
    for (i = 0; i < add; i++) this.particles.push(this._spawn(this.theme, instant, true));
  };

  A._spawn = function (theme, instant, anywhere) {
    var w = this.w, h = this.h, k = this.k, r = this.rng, p;
    var fadeIn = instant ? 1 : 0;
    switch (theme) {
      case 'paper':
        if (r.next() < 0.22) {
          p = { kind: 'glint', x: this._r(0.08, 0.92) * w, y: this._r(0.06, 0.6) * h, size: this._r(5, 11) * k,
            life: this._r(2.5, 5), age: this._r(0, anywhere ? 4 : 0), vx: this._r(-2, 2), vy: this._r(-2, 1) };
        } else {
          p = { kind: 'mote', x: this._r(0, w), y: anywhere ? this._r(0, h) : h + 10, size: this._r(2.2, 5.5) * k,
            vx: this._r(-6, 6), vy: this._r(-6, 2), a0: this._r(0.45, 0.85), tw: this._r(0.6, 1.6), ph: this._r(0, TAU) };
        }
        break;
      case 'sea':
        if (r.next() < 0.25) {
          p = { kind: 'caustic', x: this._r(0, w), y: this._r(0, h), size: this._r(60, 170) * k,
            vx: this._r(-7, 7), vy: this._r(-3, 3), ph: this._r(0, TAU), br: this._r(0.25, 0.5), a0: this._r(0.10, 0.18) };
        } else {
          var rad = this._r(3.5, 10);
          p = { kind: 'bubble', x0: this._r(0, w), y: anywhere ? this._r(0, h) : h + 12 * k, size: rad * k,
            ph: this._r(0, TAU), om: 4.2 - rad * 0.3, amp: (2 + rad * 0.9) * k, vt: (14 + 6 * rad) * k };
          p.x = p.x0;
        }
        break;
      case 'forest': {
        p = { kind: 'leaf', sprite: r.next() < 0.5 ? 'leaf' : 'leaf2', x: this._r(-0.1, 1.1) * w,
          y: anywhere ? this._r(-0.05, 1) * h : -20 * k, size: this._r(20, 34) * k,
          ph: this._r(0, TAU), om: this._r(1.1, 1.8), amp: this._r(25, 60) * k, vt: this._r(26, 46) * k,
          thMax: this._r(0.45, 0.85), flip: this._r(0, TAU), flipW: this._r(0.4, 1.4) * (r.next() < 0.5 ? -1 : 1),
          color: THEMES.forest.leaves[(r.next() * 4) | 0], vx: 0, vy: 0, rot: 0 };
        break;
      }
      default: // night
        p = { kind: 'star', x: this._r(0, w), y: this._r(0, 0.85) * h * (r.next() < 0.7 ? 0.75 : 1), size: this._r(0.8, 2.6) * k,
          a0: this._r(0.45, 0.95), w1: this._r(0.6, 2.2), w2: this._r(2.5, 5.5), p1: this._r(0, TAU), p2: this._r(0, TAU) };
    }
    p.theme = theme; p.fade = fadeIn; p.fx = false;
    return p;
  };

  A._shoot = function () {
    var w = this.w, h = this.h, k = this.k, dir = this.rng.next() < 0.5 ? -1 : 1;
    var ang = this._r(0.3, 0.6), sp = this._r(520, 820) * k;
    return { kind: 'shoot', theme: 'night', fx: false, fade: 1, x: dir > 0 ? this._r(0.05, 0.55) * w : this._r(0.45, 0.95) * w,
      y: this._r(0.04, 0.3) * h, vx: dir * sp * M.cos(ang), vy: sp * M.sin(ang), age: 0, life: this._r(0.7, 1.1),
      len: this._r(90, 170) * k, size: 2 * k };
  };

  A.burst = function (kind, x, y) {
    var w = this.w, h = this.h, k = this.k;
    x = x === undefined ? w / 2 : x; y = y === undefined ? h * 0.6 : y;
    var room = MAX_TOTAL - this.particles.length;
    if (room <= 0) return 0;
    var made = 0, i, p;
    if (kind === 'sparkle') {
      for (i = 0; i < M.min(10, room); i++, made++) this.particles.push(this._sparkle(x, y, 0.6));
      return made;
    }
    var total = M.min(120, room), nStream = M.round(total * 0.15), nSpark = M.min(12, M.round(total * 0.1));
    var nConf = total - nStream - nSpark;
    for (i = 0; i < nConf + nStream; i++, made++) {
      var ang = -M.PI / 2 + this._r(-1.05, 1.05), sp = this._r(1100, 2500) * k * (1 - M.abs(ang + M.PI / 2) * 0.25);
      var streamer = i >= nConf;
      p = { kind: streamer ? 'streamer' : 'confetti', fx: true, fade: 1, x: x + this._r(-12, 12) * k, y: y + this._r(-6, 6) * k,
        vx: M.cos(ang) * sp, vy: M.sin(ang) * sp, rot: this._r(0, TAU), vr: this._r(-7, 7),
        tp: this._r(0, TAU), tr: this._r(6, 14) * (this.rng.next() < 0.5 ? -1 : 1),
        pw: (streamer ? 4 : this._r(10, 15)) * k, ph: (streamer ? this._r(22, 36) : this._r(6, 9)) * k,
        color: CONFETTI[(this.rng.next() * CONFETTI.length) | 0], age: 0, life: this._r(5.5, 7.5) };
      this.particles.push(p);
    }
    for (i = 0; i < nSpark; i++, made++) this.particles.push(this._sparkle(x, y, 1));
    this._acc = 1;
    return made;
  };
  A._sparkle = function (x, y, s) {
    var ang = this._r(0, TAU), sp = this._r(90, 320) * this.k * s;
    return { kind: 'sparkle', fx: true, fade: 1, x: x, y: y, vx: M.cos(ang) * sp, vy: M.sin(ang) * sp,
      size: this._r(6, 12) * this.k, age: 0, life: this._r(0.6, 1.1), rot: this._r(0, TAU) };
  };

  // ---------- simulation ----------
  A._sweep = function () {
    var out = [];
    for (var i = 0; i < this.particles.length; i++) if (!this.particles[i].dead) out.push(this.particles[i]);
    this.particles = out;
  };

  A.update = function (dt) {
    dt = M.max(0, M.min(0.1, dt || 0));
    this.t += dt; this._acc += dt;
    if (this.fade < 1) this.fade = M.min(1, this.fade + dt / FADE_S);
    if (this.fade >= 1) this.prev = null;
    this.calmK += ((this.calm ? 1 : 0) - this.calmK) * (1 - M.exp(-dt * 3));
    var speed = 1 - 0.55 * this.calmK, ds = dt * speed;
    // gusty wind for the leaves (smoothly changing target)
    this._gustT -= dt;
    if (this._gustT <= 0) { this._gust = this._r(-22, 30) * this.k; this._gustT = this._r(3, 7); }
    this.wind += (this._gust - this.wind) * (1 - M.exp(-dt * 0.6));
    var w = this.w, h = this.h, k = this.k, want = this.target(), have = 0, i, p;
    for (i = 0; i < this.particles.length; i++) {
      p = this.particles[i];
      if (p.fx) { this._stepFx(p, dt); continue; }
      if (p.dying) { p.fade -= dt / FADE_S; if (p.fade <= 0) p.dead = true; }
      else if (p.fade < 1) p.fade = M.min(1, p.fade + dt / FADE_S);
      if (!p.dying && p.theme === this.theme && p.kind !== 'shoot') {
        have++;
        if (have > want) p.dying = true;                         // calm mode thins the field
      }
      this._step(p, ds, dt, w, h, k);
    }
    // shooting stars
    if (this.theme === 'night') {
      this._shootIn -= dt;
      if (this._shootIn <= 0) {
        if (this.ambientCount() < MAX_AMBIENT) this.particles.push(this._shoot());
        this._shootIn = this._r(7, 18) * (1 + 1.5 * this.calmK);
      }
    }
    this._sweep();
    if (have < want) this._fill(false);
  };

  A._step = function (p, ds, dt, w, h, k) {
    var m = 24 * k, r = this.rng;
    switch (p.kind) {
      case 'mote':
        p.vx += (r.next() * 2 - 1) * 30 * ds; p.vy += ((r.next() * 2 - 1) * 30 - 3) * ds;   // Brownian kicks + updraft
        var dm = M.exp(-0.9 * ds); p.vx *= dm; p.vy *= dm;
        p.x += p.vx * ds; p.y += p.vy * ds; p.ph += p.tw * ds;
        if (p.x < -m) p.x += w + 2 * m; else if (p.x > w + m) p.x -= w + 2 * m;
        if (p.y < -m) p.y += h + 2 * m; else if (p.y > h + m) p.y -= h + 2 * m;
        break;
      case 'glint':
        p.age += ds; p.x += p.vx * ds; p.y += p.vy * ds;
        if (p.age >= p.life) {                                       // reappear somewhere else in the light
          if (p.theme === this.theme && !p.dying) { p.x = this._r(0.08, 0.92) * w; p.y = this._r(0.06, 0.6) * h; p.age = 0; }
          else p.dead = true;
        }
        break;
      case 'caustic':
        p.x += p.vx * ds; p.y += p.vy * ds; p.ph += p.br * ds;
        var cm = p.size;
        if (p.x < -cm) p.x += w + 2 * cm; else if (p.x > w + cm) p.x -= w + 2 * cm;
        if (p.y < -cm) p.y += h + 2 * cm; else if (p.y > h + cm) p.y -= h + 2 * cm;
        break;
      case 'bubble':
        p.ph += p.om * ds;
        p.x = p.x0 + p.amp * M.sin(p.ph);
        p.y -= p.vt * ds;
        p.size = M.min(p.size * (1 + 0.025 * ds), 13 * k);
        if (p.y < -m) {
          if (p.dying || p.theme !== this.theme) p.dead = true;
          else { p.x0 = this._r(0, w); p.x = p.x0; p.y = h + m * 0.5; p.size = this._r(3.5, 10) * k; }
        }
        break;
      case 'leaf': {
        p.ph += p.om * ds;
        var c = M.cos(p.ph), s = M.sin(p.ph);
        var tvx = this.wind + p.amp * p.om * c * (ds / M.max(dt, 1e-6));     // swing velocity (scaled by calm)
        var tvy = p.vt * (0.18 + 0.82 * c * c) * (ds / M.max(dt, 1e-6));      // fastest at the bottom of the swing
        var drag = 1 - M.exp(-3 * dt);
        p.vx += (tvx - p.vx) * drag; p.vy += (tvy - p.vy) * drag;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot = p.thMax * s + M.atan2(this.wind, p.vt * 3);              // tilt follows the swing
        p.flip += p.flipW * ds;
        if (p.y > h + m || p.x < -0.2 * w - m || p.x > 1.2 * w + m) {
          if (p.dying || p.theme !== this.theme) p.dead = true;
          else { p.y = -m; p.x = this._r(-0.1, 1.1) * w - this.wind * 3; p.vx = this.wind; p.vy = 0; }
        }
        break;
      }
      case 'star':
        p.x += 0.8 * k * ds;
        if (p.x > w + m) p.x -= w + 2 * m;
        break;
      case 'shoot':
        p.age += dt; p.vy += 60 * k * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.age >= p.life || p.x < -w * 0.3 || p.x > w * 1.3 || p.y > h + m) p.dead = true;
        break;
    }
  };

  var G = 1000;                                 // px/s² at k = 1 (screen ≈ 1.5 m tall)
  A._stepFx = function (p, dt) {
    var k = this.k;
    p.age += dt;
    if (p.kind === 'sparkle') {
      var d = M.exp(-4 * dt); p.vx *= d; p.vy *= d; p.vy += 120 * k * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += 2 * dt;
    } else {
      // tumble: face-on (|cos| = 1) catches the most air
      p.tp += p.tr * dt; p.rot += p.vr * dt;
      var face = M.abs(M.cos(p.tp)), area = 0.25 + 0.75 * face;
      var vt = (p.kind === 'streamer' ? 230 : 300) * k;              // terminal fall speed when face-on
      // the launched clump shields its pieces for a moment, so drag ramps in as it spreads (≈ 0.3 s)
      var cd = (G * k) / (vt * vt) * area * M.min(1, 0.12 + p.age / 0.3);
      p.vy += G * k * dt;
      p.vx += M.sin(2 * p.tp) * 0.35 * G * k * dt * (p.vy > 0 ? 1 : 0.2);   // flutter lift (zig-zag while falling)
      var sp = M.sqrt(p.vx * p.vx + p.vy * p.vy), f = 1 / (1 + cd * sp * dt);
      p.vx *= f; p.vy *= f;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (p.age > p.life - 0.8) p.fade = M.max(0, (p.life - p.age) / 0.8);
    if (p.age >= p.life || p.y > this.h + 60 * k || p.x < -0.5 * this.w || p.x > 1.5 * this.w) p.dead = true;
  };

  // ---------- drawing ----------
  A._drawBg = function (ctx, key, alpha) {
    var w = this.w, h = this.h, im = this.custom[key];
    if (!ready(im)) im = this._bgImg(key);
    ctx.globalAlpha = alpha;
    if (ready(im)) {
      var s = imgSize(im), sc = M.max(w / s.w, h / s.h), dw = s.w * sc, dh = s.h * sc;
      ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else {
      var T = THEMES[key], g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, T.grad[0]); g.addColorStop(0.55, T.grad[1]); g.addColorStop(1, T.grad[2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      var rg = ctx.createRadialGradient(w * 0.78, h * 0.12, 0, w * 0.78, h * 0.12, M.max(w, h) * 0.55);
      rg.addColorStop(0, T.glow); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
  };

  A._tinted = function (im, color) {
    var key = (im.src || '') + color;
    if (this._tint[key]) return this._tint[key];
    if (typeof document === 'undefined' || !document.createElement) return null;
    var c = document.createElement('canvas'); c.width = 32; c.height = 32;
    var x = c.getContext('2d');
    if (!x) return null;
    x.drawImage(im, 0, 0, 32, 32); x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, 32, 32);
    this._tint[key] = c;
    return c;
  };

  A.draw = function () {
    var ctx = this.ctx;
    if (this.fxOnly) {                                                 // overlay above the board: confetti only, transparent
      var n = this.fxCount();
      if (!n && this._clear) return false;
      this._clear = !n;
      if (!ctx) return true;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      for (var j = 0; j < this.particles.length; j++) if (this.particles[j].fx) this._drawP(ctx, this.particles[j]);
      ctx.globalAlpha = 1;
      return true;
    }
    var busy = this.fade < 1 || this.fxCount() > 0;
    if (!busy && this._acc < 1 / 30 - 1e-4) return false;          // idle: at most 30 fps
    this._acc = 0;
    if (!ctx) return true;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    if (this.prev && this.fade < 1) {
      this._drawBg(ctx, this.prev, 1);
      this._drawBg(ctx, this.theme, this.fade * this.fade * (3 - 2 * this.fade));   // smoothstep crossfade
    } else this._drawBg(ctx, this.theme, 1);
    for (var i = 0; i < this.particles.length; i++) this._drawP(ctx, this.particles[i]);
    ctx.globalAlpha = 1;
    return true;
  };

  A._drawP = function (ctx, p) {
    var t = this.t, a = p.fade, im, s;
    if (a <= 0.003) return;
    switch (p.kind) {
      case 'mote': {
        // warm dust on a light page: a soft golden dot (the light sprite would vanish on cream paper)
        ctx.globalAlpha = a * p.a0 * (0.7 + 0.3 * M.sin(p.ph));
        im = this._part('mote');
        var tm = im ? this._tinted(im, THEMES.paper.mote) : null;
        if (tm) ctx.drawImage(tm, p.x - p.size * 1.4, p.y - p.size * 1.4, p.size * 2.8, p.size * 2.8);
        else { ctx.fillStyle = THEMES.paper.mote; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.6, 0, TAU); ctx.fill(); }
        break;
      }
      case 'glint': {
        var q = M.sin(M.PI * M.min(1, p.age / p.life)); q *= q;
        ctx.globalAlpha = a * 0.75 * q; s = p.size * (0.6 + 0.4 * q);
        im = this._part('glint');
        var tg = im ? this._tinted(im, THEMES.paper.glint) : null;
        if (tg) ctx.drawImage(tg, p.x - s, p.y - s, 2 * s, 2 * s);
        else this._cross(ctx, p.x, p.y, s, THEMES.paper.glint, 0.6);
        break;
      }
      case 'caustic': {
        s = p.size * (1 + 0.12 * M.sin(p.ph));
        ctx.globalAlpha = a * p.a0 * (0.75 + 0.25 * M.sin(p.ph * 1.7 + 1));
        im = this._part('caustic');
        if (im) ctx.drawImage(im, p.x - s, p.y - s, 2 * s, 2 * s);
        else {
          var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s);
          g.addColorStop(0, THEMES.sea.caustic); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.fillRect(p.x - s, p.y - s, 2 * s, 2 * s);
        }
        break;
      }
      case 'bubble':
        ctx.globalAlpha = a * 0.75; s = p.size;
        im = this._part('bubble');
        if (im) ctx.drawImage(im, p.x - s, p.y - s, 2 * s, 2 * s);
        else {
          ctx.strokeStyle = THEMES.sea.bubble; ctx.lineWidth = M.max(0.8, s * 0.18);
          ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.stroke();
          ctx.fillStyle = THEMES.sea.bubble; ctx.beginPath(); ctx.arc(p.x - s * 0.35, p.y - s * 0.35, s * 0.22, 0, TAU); ctx.fill();
        }
        break;
      case 'leaf': {
        ctx.globalAlpha = a * 0.95; s = p.size;
        var fx = M.cos(p.flip), sx = (fx < 0 ? -1 : 1) * M.max(0.18, M.abs(fx));
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(sx, 1);
        im = this._part(p.sprite);
        if (im) ctx.drawImage(im, -s / 2, -s / 2, s, s);
        else {
          ctx.fillStyle = p.color; ctx.beginPath();
          ctx.moveTo(-s / 2, 0); ctx.quadraticCurveTo(0, -s * 0.38, s / 2, 0); ctx.quadraticCurveTo(0, s * 0.38, -s / 2, 0);
          ctx.fill();
        }
        ctx.restore();
        break;
      }
      case 'star': {
        var tw = 0.62 + 0.38 * M.sin(p.w1 * t + p.p1) * (0.6 + 0.4 * M.sin(p.w2 * t + p.p2));
        ctx.globalAlpha = a * p.a0 * tw; s = p.size;
        im = this._part('star');
        if (im) ctx.drawImage(im, p.x - s * 2, p.y - s * 2, s * 4, s * 4);
        else { ctx.fillStyle = THEMES.night.star; ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.7, 0, TAU); ctx.fill(); }
        break;
      }
      case 'shoot': {
        var f = M.sin(M.PI * M.min(1, p.age / p.life)), sp = M.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
        var tx = p.x - p.vx / sp * p.len, ty = p.y - p.vy / sp * p.len;
        var lg = ctx.createLinearGradient(tx, ty, p.x, p.y);
        lg.addColorStop(0, 'rgba(255,255,240,0)'); lg.addColorStop(1, 'rgba(255,255,240,0.95)');
        ctx.globalAlpha = a * f; ctx.strokeStyle = lg; ctx.lineWidth = p.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(p.x, p.y); ctx.stroke();
        im = this._part('shoot');
        if (im) ctx.drawImage(im, p.x - 8 * this.k, p.y - 8 * this.k, 16 * this.k, 16 * this.k);
        break;
      }
      case 'confetti':
      case 'streamer': {
        var sq = M.cos(p.tp), wq = M.max(0.08, M.abs(sq));
        ctx.globalAlpha = a;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(wq, 1);
        if (p.kind === 'streamer') {
          ctx.strokeStyle = p.color; ctx.lineWidth = p.pw; ctx.lineCap = 'round'; ctx.beginPath();
          for (var j = 0; j <= 6; j++) {
            var yy = -p.ph / 2 + p.ph * j / 6, xx = M.sin(j * 1.1 + p.tp) * p.pw * 1.4;
            if (j) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy);
          }
          ctx.stroke();
        } else {
          im = this._part('confetti');
          var tim = im ? this._tinted(im, p.color) : null;
          if (sq < 0) ctx.globalAlpha = a * 0.8;                     // back side a little darker
          if (tim) ctx.drawImage(tim, -p.pw * 16 / 12, -p.ph * 16 / 24, p.pw * 32 / 12, p.ph * 32 / 24);   // sprite rect is 12×24 of 32
          else { ctx.fillStyle = p.color; ctx.fillRect(-p.pw / 2, -p.ph / 2, p.pw, p.ph); }
        }
        ctx.restore();
        break;
      }
      case 'sparkle': {
        var life = M.min(1, p.age / p.life);
        ctx.globalAlpha = a * (1 - life); s = p.size * (0.5 + 0.5 * M.sin(M.PI * life));
        im = this._part('sparkle');
        if (im) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.drawImage(im, -s, -s, 2 * s, 2 * s); ctx.restore();
        } else this._cross(ctx, p.x, p.y, s, '#fff7c2', 0.5);
        break;
      }
    }
  };

  A._cross = function (ctx, x, y, s, color, thin) {
    ctx.fillStyle = color; ctx.beginPath();
    var t = s * 0.22 * thin;
    ctx.moveTo(x, y - s); ctx.lineTo(x + t, y - t); ctx.lineTo(x + s, y); ctx.lineTo(x + t, y + t);
    ctx.lineTo(x, y + s); ctx.lineTo(x - t, y + t); ctx.lineTo(x - s, y); ctx.lineTo(x - t, y - t);
    ctx.closePath(); ctx.fill();
  };

  SDK.Ambient = Ambient;
})(window.SDK = window.SDK || {});
