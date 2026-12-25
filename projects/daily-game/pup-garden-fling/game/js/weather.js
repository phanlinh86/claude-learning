/* Tinker's Puddle Fling — PGF.Weather: screen-space ambient particles per floor + bursts (DESIGN §5)
 *
 *   var wx = new PGF.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true });          // 0 shed, 1 fern, 2 pond, 3 roof (old ones fade out)
 *   wx.resize(w, h);  wx.setHorizon(groundPx);      // groundPx = screen y of the ground line (default 0.78·h)
 *   wx.setUnit(px);                                 // px per world u (default h/9) → bursts fall at 9 u/s² like the world
 *   wx.update(dt);
 *   wx.burst('plop' | 'fly' | 'land' | 'bump' | 'puff' | 'magnet' | 'zip', x, y, n, opts);   // logical screen px
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'sky'|'back'|'front'}
 *     — `sprite` = 'p_<particle file>' (assets/default/particles/<name>.svg), `size` = drawn width in px (square
 *       sprites), `rot` radians (canvas convention, clockwise). layer 'sky' = behind the far layer, 'back' = behind
 *       Tinker, 'front' = over him.
 *
 * Ambient (counts at 960×540, × areaK):
 *   shed → warm `mote`s drifting slowly (a wandering velocity) inside the lamp beam (x 45–90 %), twinkling; drips:
 *          a `drop` swells at a leak in the ceiling, lets go and FALLS WITH GRAVITY (9 u/s²), and leaves a small
 *          `ripple` where it hits the floor;
 *   fern → `mist` wisps sideways in three depth layers (far: small, slow, faint 'sky'; mid 'back'; near: big, low,
 *          'front', faint) + condensation `drop`s creeping down the glass (stick–slip: pause, then slide);
 *   pond → `streak` rain at terminal speed (back layer dense, front layer sparse and faint ≤ 0.35 alpha), a slight
 *          slant; `ripple` rings on the ground line that expand and fade; a few `petal`s tumbling down with sway;
 *   roof → heavier slanted `streak` rain (back + front) + `leaf`s blown sideways in gusts (flutter: spin + flip) +
 *          `ripple`s;
 *   everywhere → 2 tiny wandering pink `shell` twinkles (layer 'back').
 * Bursts:
 *   plop   = puddle splash: a `splash` crown that pops up and fades, n `drop`s on gravity arcs (die at the ground) and
 *            two `ripple`s that expand along the ground;
 *   fly    = `sparkle`s bursting out and slowing (drag) + one soft `glow` that swells and fades;
 *   land   = `petal` confetti across opts.width px popped UP, tumbling with air drag, falling back with gravity
 *            (opts.fall = px below y where they vanish, default 0.6 u);
 *   bump   = `drop`s shaken off outward (gravity) + little `star`s spinning outward;
 *   puff   = umbrella pop: n `drop`s flicked off the umbrella rim (above Tinker) outward and down + a `puff`;
 *            opts.vx / opts.vy (Tinker's screen velocity) tilt the spray backwards a little;
 *   magnet = a ring of electric-blue `spark`s flying out (drag) + a `glow`;
 *   zip    = n (default 3) small `spark`s around a pulled shell, short and quick.
 * Unknown kinds are ignored. Sizes scale with the screen (k = min(W, H)/540; ambient ≤ 0.5 u).
 * Bounded: ambient ≤ CAP − RESERVE, everything ≤ CAP (180).
 */
(function (PGF) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 180, RESERVE = 50, FRONT_RAIN_A = 0.32;

  // ambient counts at 960×540 (× areaK); rain = {vy px/s at k 1, slant vx/vy}
  var ZONES = [
    { key: 'shed', counts: { mote: 22, drip: 3, shell: 0 } },
    { key: 'fern', counts: { mistFar: 7, mistMid: 5, mistNear: 2, creep: 9, shell: 0 } },
    { key: 'pond', counts: { rainBack: 38, rainFront: 10, ripple: 6, petal: 4, shell: 0 }, rain: { vy: [520, 680], slant: 0.08 } },
    { key: 'roof', counts: { rainBack: 52, rainFront: 14, ripple: 7, leaf: 5, shell: 0 }, rain: { vy: [640, 820], slant: 0.3 } }
  ];
  var KINDS = ['mote', 'drip', 'mistFar', 'mistMid', 'mistNear', 'creep', 'rainBack', 'rainFront', 'ripple', 'petal', 'leaf', 'shell'];
  var SPRITE = { mote: 'p_mote', drip: 'p_drop', creep: 'p_drop', mistFar: 'p_mist', mistMid: 'p_mist', mistNear: 'p_mist',
    rainBack: 'p_streak', rainFront: 'p_streak', ripple: 'p_ripple', petal: 'p_petal', leaf: 'p_leaf', shell: 'p_shell',
    drop: 'p_drop', splash: 'p_splash', sparkle: 'p_sparkle', star: 'p_star', puff: 'p_puff', spark: 'p_spark', glow: 'p_glow' };
  // mist depth layers: size px (×k), sideways speed px/s (×k), alpha, y band (× ground), layer
  var MIST = {
    mistFar:  { size: [26, 38], vx: [5, 9],   a: [0.22, 0.34], y: [0.1, 0.6],  layer: 'sky' },
    mistMid:  { size: [36, 50], vx: [10, 16], a: [0.3, 0.42],  y: [0.3, 0.85], layer: 'back' },
    mistNear: { size: [56, 72], vx: [20, 28], a: [0.2, 0.3],   y: [0.86, 1.0], layer: 'front' }
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new PGF.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0; this.gust = 0;
    this.groundY = null; this.unitPx = null;
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }
  Weather.CAP = CAP;
  Weather.RESERVE = RESERVE;
  Weather.ZONES = ZONES;
  Weather.FRONT_RAIN_A = FRONT_RAIN_A;

  Weather.prototype.resize = function (w, h, quiet) {
    var oldW = this.width || w, oldH = this.height || h;
    this.width = M.max(1, w); this.height = M.max(1, h);
    this.k = clamp(M.min(this.width, this.height) / 540, 0.6, 1.8);
    this.areaK = clamp(M.sqrt((this.width * this.height) / (960 * 540)), 0.7, 1.4);
    if (quiet) return;
    var kx = this.width / oldW, ky = this.height / oldH;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; p.x *= kx; p.y *= ky; if (p.x0 !== undefined) p.x0 *= kx; if (p.y0 !== undefined) p.y0 *= ky;
      if (p.endY !== undefined) p.endY *= ky;
    }
    this._trim(); this._topUp(true);
  };
  Weather.prototype.setHorizon = function (px) { this.groundY = +px || null; };
  Weather.prototype.setUnit = function (px) { this.unitPx = +px > 0 ? +px : null; };
  Weather.prototype.setLight = function () {};                         // kept for old callers
  Weather.prototype._ground = function () { return this.groundY !== null ? this.groundY : this.height * 0.78; };
  Weather.prototype._u = function () { return this.unitPx || this.height / 9; };
  /** gravity in px/s² = the world's 9 u/s² */
  Weather.prototype._g = function () { return 9 * this._u(); };

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (p.burst || p.kind === 'shell') continue;                     // shell twinkles live on every floor
      if (instant) this.particles.splice(i, 1); else p.dying = true;    // crossfade: old ones fade out
    }
    this._trim(); this._topUp(true);
  };

  Weather.prototype._want = function (kind) { return M.round((ZONES[this.zone].counts[kind] || 0) * this.areaK); };
  Weather.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying && !p.burst) n++; }
    return n;
  };
  Weather.prototype._trim = function () {
    for (var k = 0; k < KINDS.length; k++) {
      var extra = this._count(KINDS[k]) - this._want(KINDS[k]);
      for (var i = this.particles.length - 1; i >= 0 && extra > 0; i--) {
        var p = this.particles[i];
        if (p.kind === KINDS[k] && !p.dying && !p.burst) { p.dying = true; extra--; }
      }
    }
  };
  Weather.prototype._ambientCount = function () {
    var n = 0; for (var i = 0; i < this.particles.length; i++) if (!this.particles[i].burst) n++; return n;
  };
  Weather.prototype._topUp = function (anywhere) {
    var amb = this._ambientCount();
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && amb < CAP - RESERVE && this.particles.length < CAP; i++) { this._spawn(kind, anywhere); amb++; }
    }
  };

  Weather.prototype._base = function (kind, x, y, size, layer) {
    return { kind: kind, sprite: SPRITE[kind], x: x, y: y, x0: x, y0: y, size: size, rot: 0, flipX: false, alpha: 0,
      a: 1, layer: layer, vx: 0, vy: 0, age: 0, life: 0, fade: 0, dying: false, burst: false, ph: this.rng.range(0, TAU) };
  };

  /** (re)initialise a rain streak at the top (or anywhere on first fill) */
  Weather.prototype._rain = function (p, anywhere) {
    var r = this.rng, Z = ZONES[this.zone], R = Z.rain || { vy: [560, 700], slant: 0.1 }, k = this.k, gr = this._ground();
    var front = p.kind === 'rainFront';
    p.vy = r.range(R.vy[0], R.vy[1]) * k * (front ? 1.15 : r.range(0.75, 1));         // terminal speed, far drops look slower
    p.vx = p.vy * R.slant * r.range(0.85, 1.15);
    p.size = (front ? r.range(20, 28) : r.range(11, 18)) * k;
    p.a = front ? r.range(0.18, FRONT_RAIN_A) : r.range(0.3, 0.5);
    var top = -p.size;
    p.y = anywhere ? r.range(top, gr) : top - r.range(0, 60) * k;
    p.x = r.range(-gr * R.slant - 20, this.width + 10);                            // slanted rain also comes in from the left
    p.endY = front ? r.range(gr + 4, this.height + 20) : gr + r.range(-6, 10) * k;  // back rain stops at the ground line
    p.rot = -M.atan2(p.vx, p.vy);                                                    // canvas: clockwise; streak points along travel
  };

  Weather.prototype._spawn = function (kind, anywhere) {
    var r = this.rng, W = this.width, k = this.k, gr = this._ground(), p;
    if (kind === 'mote') {                                               // warm dust in the lamp beam
      p = this._base(kind, r.range(0.45, 0.9) * W, r.range(0.08, 0.9) * gr, r.range(4, 8) * k, r.chance(0.2) ? 'front' : 'back');
      p.vx = r.range(-6, 6) * k; p.vy = r.range(-4, 4) * k; p.a = r.range(0.45, 0.85); p.tw = r.range(1.5, 3.5);
    } else if (kind === 'drip') {                                        // ceiling leak: swell, let go, fall with g
      p = this._base(kind, r.range(0.08, 0.92) * W, r.range(0.02, 0.07) * this.height, 6 * k, 'back');
      p.hang = r.range(0.6, 1.8) + (anywhere ? r.range(0, 2) : 0); p.a = 0.85; p.size0 = r.range(7, 10) * k; p.size = 2 * k;
    } else if (kind === 'creep') {                                       // condensation drop sliding down the glass
      p = this._base(kind, r.range(0, W), anywhere ? r.range(0.02, 0.8) * gr : r.range(0.02, 0.2) * gr, r.range(5, 8) * k, 'sky');
      p.slide = r.range(18, 40) * k; p.stick = r.range(0.4, 1.6); p.state = 0; p.a = r.range(0.5, 0.75);
    } else if (MIST[kind]) {
      var F = MIST[kind];
      p = this._base(kind, anywhere ? r.range(-30, W + 30) : -F.size[1] * k, r.range(F.y[0], F.y[1]) * gr, r.range(F.size[0], F.size[1]) * k, F.layer);
      p.vx = r.range(F.vx[0], F.vx[1]) * k; p.bob = r.range(3, 8) * k; p.w = r.range(0.12, 0.3); p.a = r.range(F.a[0], F.a[1]);
      p.flipX = r.chance(0.5); p.rot = r.range(-0.15, 0.15);
    } else if (kind === 'rainBack' || kind === 'rainFront') {
      p = this._base(kind, 0, 0, 10, kind === 'rainFront' ? 'front' : 'back');
      this._rain(p, anywhere);
    } else if (kind === 'ripple') {                                      // a ring on the ground line
      p = this._base(kind, r.range(0, W), gr + r.range(2, 0.9 * M.max(4, this.height - gr)), 4 * k, 'back');
      p.life = r.range(0.8, 1.3); p.age = anywhere ? r.range(0, p.life) : 0; p.wait = r.range(0, 0.8);
      p.size0 = 4 * k; p.grow = r.range(20, 34) * k; p.a = r.range(0.4, 0.65);
    } else if (kind === 'petal' || kind === 'leaf') {
      var leaf = kind === 'leaf';
      p = this._base(kind, leaf ? (anywhere ? r.range(0, W) : -20) : r.range(0, W), anywhere ? r.range(0, gr) : (leaf ? r.range(0, 0.7) * gr : -14),
        (leaf ? r.range(13, 18) : r.range(10, 14)) * k, r.chance(0.25) ? 'front' : 'back');
      p.vy = (leaf ? r.range(14, 30) : r.range(22, 36)) * k; p.vx = leaf ? r.range(60, 110) * k : r.range(-6, 10) * k;
      p.swing = (leaf ? r.range(10, 22) : r.range(16, 30)) * k; p.w = r.range(1.1, 2.0);
      p.spin = r.sign() * r.range(1.2, 3); p.rot = r.range(0, TAU); p.a = 0.9;
    } else if (kind === 'shell') {                                       // tiny, slow wander + glow pulse
      p = this._base(kind, r.range(0, W), r.range(0.3, 0.92) * gr, r.range(7, 10) * k, 'back');
      p.ax = r.range(25, 55) * k; p.ay = r.range(12, 28) * k; p.f1 = r.range(0.08, 0.18); p.f2 = r.range(0.12, 0.25); p.a = 0.75;
      p.pulse = r.range(1.4, 2.4);
    }
    p.fade = anywhere ? 0.6 : 0;
    p.alpha = 0;
    this.particles.push(p);
    return p;
  };

  /** burst at screen (x, y): n ≈ count of the main sprite; opts {width, fall, vx, vy} (see header) */
  Weather.prototype.burst = function (kind, x, y, n, opts) {
    var r = this.rng, k = this.k, G = this._g(), u = this._u(), i, p, a, s, self = this;
    opts = opts || {};
    var room = function () { return self.particles.length < CAP; };
    n = n === undefined || n === null ? (kind === 'zip' ? 3 : 8) : M.max(0, n | 0);
    if (kind === 'plop') {                                               // puddle splash
      if (room()) { p = this._mk('splash', x, y - 6 * k, 20 * k, 'front', 0.45); p.grow = 16 * k; p.vy = -40 * k; p.drag = 6; p.rot = 0; p.a = 0.95; p.kindFx = 'grow'; }
      for (i = 0; i < n && room(); i++) {
        a = -M.PI / 2 + r.range(-1.0, 1.0); s = M.sqrt(2 * G * r.range(0.25, 0.8) * u);   // apex 0.25–0.8 u (× sin²)
        p = this._mk('drop', x + r.range(-10, 10) * k, y - 4 * k, r.range(6, 10) * k, 'front', 1.6);
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.g = G; p.endY = y + 3 * k; p.alongV = true;
      }
      for (i = 0; i < 2 && room(); i++) {
        p = this._mk('ripple', x + (i ? 1 : -1) * r.range(0, 8) * k, y + r.range(2, 6) * k, 8 * k, 'back', 0.9 + 0.3 * i);
        p.grow = (46 + 20 * i) * k; p.rot = 0; p.a = 0.7; p.kindFx = 'grow'; p.delay = 0.12 * i;
      }
    } else if (kind === 'fly') {
      for (i = 0; i < n && room(); i++) {
        a = r.range(0, TAU); s = r.range(60, 150) * k;
        p = this._mk('sparkle', x, y, r.range(8, 14) * k, 'front', r.range(0.35, 0.6));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 5; p.spin = r.range(-6, 6); p.kindFx = 'shrink';
      }
      if (room()) { p = this._mk('glow', x, y, 18 * k, 'front', 0.45); p.grow = 34 * k; p.a = 0.8; p.rot = 0; p.kindFx = 'grow'; }
    } else if (kind === 'land') {                                        // petal confetti popping up off the pot
      var wd = opts.width || 80 * k, fall = opts.fall || 0.6 * u;
      for (i = 0; i < n && room(); i++) {
        var dx = (n > 1 ? i / (n - 1) - 0.5 : 0) * wd + r.range(-0.06, 0.06) * wd;
        a = -M.PI / 2 + (dx / M.max(1, wd)) * 1.2 + r.range(-0.25, 0.25); s = r.range(2.6, 4.2) * u;
        p = this._mk('petal', x + dx, y + r.range(-3, 3) * k, r.range(9, 13) * k, 'front', r.range(1.3, 1.8));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.g = G * 0.8; p.drag = 1.8; p.spin = r.sign() * r.range(4, 9);
        p.endY = y + fall; p.delay = r.range(0, 0.1); p.flutter = r.range(5, 9);
      }
    } else if (kind === 'bump') {
      for (i = 0; i < n && room(); i++) {
        a = TAU * i / M.max(1, n) + r.range(-0.3, 0.3); s = r.range(70, 130) * k;
        p = this._mk('star', x, y, r.range(10, 15) * k, 'front', r.range(0.5, 0.8));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 3.5; p.spin = r.sign() * r.range(6, 10);
      }
      for (i = 0; i < M.ceil(n / 2) && room(); i++) {
        a = r.range(-M.PI, 0); s = r.range(1.2, 2.2) * u;
        p = this._mk('drop', x, y, r.range(5, 8) * k, 'front', 0.7);
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.g = G; p.alongV = true;
      }
    } else if (kind === 'puff') {                                        // umbrella pop: drops flicked off the rim
      var tx = isFinite(opts.vx) ? opts.vx : 0, ty = isFinite(opts.vy) ? opts.vy : 0, tl = M.sqrt(tx * tx + ty * ty) || 1;
      var cx = x, cy = y - 0.55 * u, rim = 0.45 * u;
      for (i = 0; i < n && room(); i++) {
        a = M.PI + M.PI * (n > 1 ? i / (n - 1) : 0.5) + r.range(-0.12, 0.12);       // upper half circle (screen y down)
        var ox = M.cos(a), oy = M.sin(a); s = r.range(1.5, 2.6) * u;
        p = this._mk('drop', cx + ox * rim, cy + oy * rim * 0.6, r.range(6, 9) * k, 'front', 0.9);
        p.vx = ox * s - tx / tl * 0.6 * u; p.vy = oy * s * 0.5 - ty / tl * 0.3 * u; p.g = G; p.alongV = true;
      }
      if (room()) { p = this._mk('puff', cx, cy + 0.2 * u, 16 * k, 'back', 0.5); p.grow = 22 * k; p.a = 0.6; p.spin = r.range(-1, 1); p.kindFx = 'grow'; }
    } else if (kind === 'magnet') {                                      // electric-blue spark ring
      var cnt = M.max(6, n);
      for (i = 0; i < cnt && room(); i++) {
        a = TAU * i / cnt + r.range(-0.1, 0.1); s = r.range(170, 230) * k;
        p = this._mk('spark', x + M.cos(a) * 6 * k, y + M.sin(a) * 6 * k, r.range(12, 16) * k, 'front', r.range(0.45, 0.6));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 4.5; p.rot = a + M.PI / 2; p.kindFx = 'shrink';
      }
      if (room()) { p = this._mk('glow', x, y, 24 * k, 'front', 0.5); p.grow = 50 * k; p.a = 0.85; p.rot = 0; p.kindFx = 'grow'; }
    } else if (kind === 'zip') {                                         // little sparks at a pulled shell
      var cz = n;
      for (i = 0; i < cz && room(); i++) {
        a = r.range(0, TAU); s = r.range(40, 90) * k;
        p = this._mk('spark', x + r.range(-5, 5) * k, y + r.range(-5, 5) * k, r.range(7, 10) * k, 'front', r.range(0.2, 0.32));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 6; p.spin = r.range(-8, 8); p.kindFx = 'shrink';
      }
    }
  };
  Weather.prototype._mk = function (kind, x, y, size, layer, life) {
    var p = this._base(kind, x, y, size, layer);
    p.burst = true; p.life = life; p.alpha = 1; p.size0 = size;
    p.rot = this.rng.range(0, TAU);
    this.particles.push(p);
    return p;
  };

  Weather.prototype.update = function (dt) {
    dt = clamp(+dt || 0, 0, 0.1);
    this.time += dt;
    var W = this.width, H = this.height, gr = this._ground(), t = this.time, r = this.rng, G = this._g();
    // roof gusts: a slow, smooth wind factor 0.6 … 1.5
    this.gust = 1.05 + 0.3 * M.sin(t * 0.7) + 0.15 * M.sin(t * 1.9 + 1.3);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i], dead = false;
      p.age += dt;
      if (p.burst) dead = this._updBurst(p, dt);
      else {
        if (p.fade < 1 && !p.dying) p.fade = M.min(1, p.fade + dt / 0.6);
        if (p.dying) { p.fade -= dt / 0.7; if (p.fade <= 0) dead = true; }
        var vis = M.max(0, p.fade), kd = p.kind;
        if (kd === 'mote') {                                             // a slowly wandering velocity (soft Brownian)
          p.vx += r.range(-1, 1) * 14 * this.k * dt; p.vy += r.range(-1, 1) * 14 * this.k * dt;
          p.vx *= M.exp(-0.8 * dt); p.vy *= M.exp(-0.8 * dt);
          p.vy += 1.5 * this.k * dt;                                     // dust settles a tiny bit
          p.x += p.vx * dt; p.y += p.vy * dt;
          var inBeam = p.x > 0.42 * W && p.x < 0.93 * W && p.y > 0.04 * gr && p.y < 0.95 * gr;
          p.alpha = p.a * vis * (0.55 + 0.45 * M.sin(TAU * t / p.tw + p.ph));
          if (!inBeam) { if (p.dying) dead = true; else { p.x = r.range(0.5, 0.85) * W; p.y = r.range(0.1, 0.85) * gr; p.fade = 0; p.vx = p.vy = 0; } }
        } else if (kd === 'drip') {
          if (p.hang > 0) {                                              // swelling at the leak
            p.hang -= dt; p.size = M.min(p.size0, p.size + p.size0 * dt * 1.2); p.alpha = p.a * vis; p.rot = 0;
          } else {
            p.vy += G * dt; p.y += p.vy * dt; p.alpha = p.a * vis;
            if (p.y >= gr) {
              if (this.particles.length < CAP) { var q = this._mk('ripple', p.x, gr + 3 * this.k, 4 * this.k, 'back', 0.7); q.grow = 22 * this.k; q.rot = 0; q.a = 0.55; q.kindFx = 'grow'; }
              if (p.dying) dead = true;
              else { p.x = r.range(0.08, 0.92) * W; p.y = r.range(0.02, 0.07) * H; p.vy = 0; p.hang = r.range(1.2, 3.5); p.size = 2 * this.k; p.fade = 0; }
            }
          }
        } else if (kd === 'creep') {                                     // stick, then slide (and speed up a little)
          if (p.state === 0) { p.stick -= dt; if (p.stick <= 0) { p.state = 1; p.go = r.range(0.4, 1.2); } }
          else { p.y += p.slide * dt; p.go -= dt; if (p.go <= 0) { p.state = 0; p.stick = r.range(0.3, 1.4); } }
          p.alpha = p.a * vis;
          if (p.y > gr * 0.95) { if (p.dying) dead = true; else { p.y = r.range(0.02, 0.15) * gr; p.x = r.range(0, W); p.fade = 0; } }
        } else if (MIST[kd]) {
          p.x += p.vx * dt; p.y = p.y0 + p.bob * M.sin(p.w * TAU * t + p.ph); p.rot = 0.1 * M.sin(p.w * 2.1 * t + p.ph);
          p.alpha = p.a * vis;
          if (p.x > W + p.size) { if (p.dying) dead = true; else { p.x = -p.size; p.fade = 0; } }
        } else if (kd === 'rainBack' || kd === 'rainFront') {          // terminal speed: straight, constant velocity
          var gk = this.zone === 3 ? this.gust : 1;
          p.x += p.vx * gk * dt; p.y += p.vy * dt;
          p.rot = -M.atan2(p.vx * gk, p.vy);
          p.alpha = p.a * vis;
          if (p.y >= p.endY || p.x > W + 40) {
            if (p.dying) dead = true; else { this._rain(p, false); p.fade = 1; }
          }
        } else if (kd === 'ripple') {                                    // expand + fade, then wait and reappear elsewhere
          if (p.wait > 0) { p.wait -= dt; p.alpha = 0; p.age = 0; }
          else {
            var fr = M.min(1, p.age / p.life);
            p.size = p.size0 + p.grow * (1 - (1 - fr) * (1 - fr)); p.alpha = p.a * (1 - fr) * vis; p.rot = 0;
            if (fr >= 1) { if (p.dying) dead = true; else { p.age = 0; p.wait = r.range(0.1, 0.9); p.x = r.range(0, W); p.y = gr + r.range(2, 0.9 * M.max(4, H - gr)); p.size = p.size0; } }
          }
        } else if (kd === 'petal' || kd === 'leaf') {                   // tumbling: sway, spin, flip
          var wind = kd === 'leaf' ? this.gust : 1;
          p.y += p.vy * dt; p.x += (p.vx * wind + p.swing * p.w * M.cos(p.w * t + p.ph)) * dt; p.rot += p.spin * dt;
          p.flipX = M.cos(p.w * 1.7 * t + p.ph) < 0;
          p.alpha = p.a * vis;
          if (p.y > gr - 4) p.alpha *= clamp(1 - (p.y - gr + 4) / 14, 0, 1);
          if (p.y > gr + 12 || p.x > W + 30) {
            if (p.dying) dead = true;
            else if (kd === 'leaf') { p.x = -20; p.y = r.range(0, 0.7) * gr; p.fade = 0; }
            else { p.y = -14; p.x = r.range(-30, W * 0.95); p.fade = 0; }
          }
        } else if (kd === 'shell') {
          p.x = p.x0 + p.ax * M.sin(TAU * p.f1 * t + p.ph); p.y = p.y0 + p.ay * M.sin(TAU * p.f2 * t + p.ph * 1.3);
          p.alpha = p.a * vis * (0.35 + 0.65 * (0.5 + 0.5 * M.sin(TAU * t / p.pulse + p.ph)));
          p.flipX = M.cos(TAU * p.f1 * t + p.ph) < 0;
        }
      }
      if (dead) this.particles.splice(i, 1);
    }
    if (this.particles.length > CAP) this.particles.splice(0, this.particles.length - CAP);
    this._trim(); this._topUp(false);
  };

  Weather.prototype._updBurst = function (p, dt) {
    var f = p.age / p.life;
    if (p.delay) { if (p.age < p.delay) { p.alpha = 0; return false; } f = (p.age - p.delay) / p.life; }
    if (f >= 1) return true;
    if (p.drag) { var d = M.exp(-p.drag * dt); p.vx *= d; p.vy *= d; }
    if (p.g) p.vy += p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.vy > 0 && p.endY !== undefined && p.y >= p.endY) return true;  // came back down to the ground / pot
    if (p.kindFx === 'grow') {
      p.size = p.size0 + p.grow * (1 - (1 - f) * (1 - f)); p.alpha = p.a * (1 - f); if (p.spin) p.rot += p.spin * dt;
    } else {
      if (p.alongV) p.rot = M.atan2(p.vx, -p.vy);                          // a drop points along its travel
      else if (p.spin) p.rot += p.spin * dt;
      if (p.flutter) p.flipX = M.sin(p.flutter * p.age + p.ph) < 0;
      p.alpha = f < 0.6 ? 1 : 1 - (f - 0.6) / 0.4;
      if (p.kindFx === 'shrink') p.size = p.size0 * (1 - 0.5 * f);
    }
    return false;
  };

  PGF.Weather = Weather;
})(window.PGF = window.PGF || {});
