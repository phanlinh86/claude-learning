/* Bao's Comet Nursery — PSM.Weather: screen-space ambient particles per space-weather zone + bursts (DESIGN §4b, §5)
 *
 *   var wx = new PSM.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true });   // 0 sunny, 1 meteor, 2 breeze, 3 comet (PSM.World.LEVELS[z].key);
 *                                           // the old ambient fades out over 1.2 s unless instant
 *   wx.resize(w, h);
 *   wx.update(dt);
 *   wx.burst('merge' | 'hatch' | 'land' | 'rescue' | 'level' | 'gravity', x, y, n, opts);   // logical screen px
 *   draw wx.particles[] { sprite, name, x, y, size, rot, flipX, alpha, layer: 'sky'|'back'|'front', tint }
 *     — `name` = particle file (assets/default/particles/<name>.svg): sparkle star glow puff shellbit heart
 *       meteor stardust ribbon streak twinkle; `sprite` = 'p_' + name (the PSM.Assets key); `size` = drawn width in px
 *       (square sprites); `rot` radians, canvas convention (clockwise); `tint` = optional CSS colour (merge sparkles
 *       carry opts.color) the renderer may use for a glow/tint.
 *
 * Ambient (decor only — nothing here pushes an egg):
 *   sunny  → `twinkle`s twinkling in place high in the sky + slow `sparkle` motes drifting down-right in the sunbeams;
 *   meteor → a soft rain of small `meteor`s falling diagonally (down-right, layers 'sky'/'back' = behind the pod);
 *            each leaves a tiny sparkle as it fades; a few twinkles;
 *   breeze → `ribbon` aurora bits waving in the upper sky + white `streak` solar-wind lines sweeping left → right;
 *   comet  → `stardust` falling in three depth layers with a pendulum sway (far 'sky' small/slow/faint, mid 'back',
 *            near 'front' — few and small so the pod stays calm).
 *   The `meteor` sprite is drawn heading down-right at 45° (tail to the upper-left): rot = heading − 45°.
 * Bursts: merge = sparkles flying out and slowing (drag) + one puff that swells and fades;
 *   hatch = shell bits on gravity arcs + spinning stars + hearts floating up; land = 2–3 tiny bits (puff / stardust
 *   by zone); rescue = a ring of sparkles spinning outward + a glow; level = a shower of the new zone's particles
 *   from the top; gravity = a ring of twinkles expanding from (x, y) + dust drifting UP (opts.to < opts.from: the
 *   pull got lighter) or DOWN (heavier).
 * Sizes scale with the screen (k = min(W, H)/540). Bounded: ambient ≤ CAP − RESERVE, everything ≤ CAP (160).
 */
(function (PSM) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 160, RESERVE = 40;
  var MET_HEAD = M.PI / 4;   // the meteor sprite's own heading (down-right)

  // ambient counts at 960×540 (× area factor)
  var ZONES = [
    { key: 'sunny',  counts: { twinkle: 16, mote: 14, moteFront: 3 } },
    { key: 'meteor', counts: { meteorFar: 9, meteor: 7, twinkle: 8 } },
    { key: 'breeze', counts: { ribbon: 12, streak: 7, twinkle: 6 } },
    { key: 'comet',  counts: { dustFar: 28, dustMid: 18, dustNear: 6 } }
  ];
  var NAME = { twinkle: 'twinkle', mote: 'sparkle', moteFront: 'sparkle', meteorFar: 'meteor', meteor: 'meteor',
    ribbon: 'ribbon', streak: 'streak', dustFar: 'stardust', dustMid: 'stardust', dustNear: 'stardust' };
  var DUST = {
    dustFar:  { size: [5, 7],   vy: [12, 20], sway: [4, 8],   a: [0.4, 0.55], layer: 'sky' },
    dustMid:  { size: [8, 11],  vy: [22, 32], sway: [8, 14],  a: [0.65, 0.8], layer: 'back' },
    dustNear: { size: [10, 13], vy: [34, 46], sway: [12, 18], a: [0.6, 0.75], layer: 'front' }
  };
  var LAND_BIT = ['puff', 'stardust', 'puff', 'stardust'];
  var SHOWER = [['sparkle', 'twinkle'], ['meteor', 'sparkle'], ['ribbon', 'twinkle'], ['stardust']];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new PSM.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0;
    this.resize(opts.width || 960, opts.height || 540);
    this.setLevel(opts.zone || 0, { instant: true });
  }
  var P = Weather.prototype;
  Weather.CAP = CAP; Weather.RESERVE = RESERVE; Weather.ZONES = ZONES;

  P.resize = function (w, h) {
    this.W = M.max(1, w); this.H = M.max(1, h);
    this.k = M.min(this.W, this.H) / 540;
    this.areaK = clamp(this.W * this.H / (960 * 540), 0.6, 1.6);
  };
  P.setHorizon = function () {};   // kept for renderer compatibility (no horizon in this game)

  P.ambientCount = function () { var n = 0; for (var i = 0; i < this.particles.length; i++) if (this.particles[i].amb && !this.particles[i].fade) n++; return n; };

  P.setLevel = function (zone, opts) {
    zone = clamp(zone | 0, 0, 3);
    var instant = opts && opts.instant, i;
    if (instant) this.particles = this.particles.filter(function (p) { return !p.amb; });
    else for (i = 0; i < this.particles.length; i++) if (this.particles[i].amb) this.particles[i].fade = true;
    this.zone = zone;
    var c = ZONES[zone].counts, room = CAP - RESERVE, want = [], kind;
    for (kind in c) want.push([kind, M.max(1, M.round(c[kind] * this.areaK))]);
    var tot = want.reduce(function (s, a) { return s + a[1]; }, 0);
    if (tot > room) want.forEach(function (a) { a[1] = M.floor(a[1] * room / tot); });
    for (i = 0; i < want.length; i++) for (var j = 0; j < want[i][1]; j++) this._spawnAmbient(want[i][0], true, !instant);
  };

  // ---------- ambient ----------
  P._spawnAmbient = function (kind, anywhere, fadeIn) {
    var r = this.rng, k = this.k, W = this.W, H = this.H;
    if (this.particles.length >= CAP) {             // a zone change: make room by dropping a fading old one
      var j = -1;
      for (var q = 0; q < this.particles.length; q++) if (this.particles[q].fade) { j = q; break; }
      if (j < 0) return null;
      this.particles.splice(j, 1);
    }
    var p = { amb: true, kind: kind, name: NAME[kind], sprite: 'p_' + NAME[kind], x: r.range(-20, W + 20), y: anywhere ? r.range(-20, H) : r.range(-40, -10),
      size: 10 * k, rot: 0, flipX: false, alpha: 1, a0: 1, layer: 'back', tint: null,
      ph: r.range(0, TAU), life: 0, fadeIn: fadeIn ? 0 : 1 };
    this._initAmbient(p, anywhere);
    p.alpha = p.a0 * p.fadeIn;
    this.particles.push(p);
    return p;
  };
  /** (re)start an ambient particle of its kind; `anywhere` = scatter over the screen (first fill) */
  P._initAmbient = function (p, anywhere) {
    var r = this.rng, k = this.k, W = this.W, H = this.H, kind = p.kind;
    if (kind === 'twinkle') {
      // twinkles in place (a slow pulse), upper part of the sky, behind everything
      p.size = r.range(7, 12) * k; p.period = r.range(1.8, 3.4); p.life = anywhere ? r.range(0, p.period) : 0;
      p.x = r.range(0, W); p.y = r.range(0.04, 0.55) * H; p.a0 = r.range(0.6, 0.9); p.layer = 'sky'; p.rot = r.range(0, TAU);
    } else if (kind === 'mote' || kind === 'moteFront') {
      // a sunbeam mote: drifts slowly down-right with a gentle wobble, twinkling
      var front = kind === 'moteFront';
      p.size = (front ? r.range(6, 9) : r.range(8, 13)) * k; p.vx = r.range(6, 14) * k; p.vy = r.range(5, 12) * k;
      p.amp = r.range(6, 14) * k; p.swing = r.range(0.4, 0.8); p.x0 = anywhere ? r.range(-20, W) : r.range(-40, 0.7 * W);
      p.y = anywhere ? r.range(0, H) : r.range(-30, -5); p.a0 = front ? r.range(0.35, 0.5) : r.range(0.55, 0.8);
      p.layer = front ? 'front' : 'back'; p.pulse = r.range(0.5, 1); p.spin = r.range(-0.5, 0.5);
    } else if (kind === 'meteor' || kind === 'meteorFar') {
      // a small friendly shooting star falling diagonally (down-right), fades out at the end of its run
      var far = kind === 'meteorFar', ang = r.range(0.95, 1.2);           // heading below +x (canvas, clockwise)
      var sp = (far ? r.range(150, 230) : r.range(240, 340)) * k;
      p.vx = M.cos(ang) * sp; p.vy = M.sin(ang) * sp; p.rot = ang - MET_HEAD;
      p.size = (far ? r.range(10, 14) : r.range(15, 21)) * k; p.a0 = far ? r.range(0.45, 0.65) : r.range(0.7, 0.9);
      p.layer = far ? 'sky' : 'back'; p.dur = r.range(1.1, 2.2); p.life = anywhere ? r.range(0, p.dur) : 0;
      p.wait = anywhere ? 0 : r.range(0, 1.6);                           // staggered: a drizzle, not a wall
      p.x = r.range(-0.25, 0.85) * W; p.y = r.range(-0.1, 0.5) * H;
    } else if (kind === 'ribbon') {
      // an aurora bit: waving slowly in the upper sky, drifting right, breathing alpha
      p.size = r.range(26, 42) * k; p.x0 = r.range(-40, W + 40); p.y0 = r.range(0.06, 0.42) * H; p.x = p.x0; p.y = p.y0;
      p.vx = r.range(6, 14) * k; p.amp = r.range(6, 14) * k; p.swing = r.range(0.5, 0.9); p.rock = r.range(0.12, 0.25);
      p.a0 = r.range(0.45, 0.75); p.layer = r.chance(0.35) ? 'sky' : 'back'; p.breath = r.range(0.25, 0.5); p.flipX = r.chance(0.5);
    } else if (kind === 'streak') {
      // a solar-wind line sweeping left → right (no force on anything)
      p.size = r.range(60, 110) * k; p.vx = r.range(300, 480) * k; p.vy = r.range(-6, 6) * k;
      p.x = anywhere ? r.range(-0.2, 1) * W : -r.range(0.1, 0.4) * W; p.y = r.range(0.06, 0.8) * H;
      p.a0 = r.range(0.25, 0.45); p.layer = 'back'; p.wait = anywhere ? r.range(0, 1.5) : r.range(0.2, 2.2);
      p.rot = M.atan2(p.vy, p.vx);
    } else {
      var L = DUST[kind];
      p.size = r.range(L.size[0], L.size[1]) * k; p.vy = r.range(L.vy[0], L.vy[1]) * k; p.amp = r.range(L.sway[0], L.sway[1]) * k;
      p.swing = r.range(0.5, 1.1); p.a0 = r.range(L.a[0], L.a[1]); p.layer = L.layer; p.x0 = r.range(-20, W + 20); p.x = p.x0;
      p.spin = r.range(-0.6, 0.6); if (!anywhere) p.y = r.range(-30, -8);
    }
  };

  P._stepAmbient = function (p, dt) {
    var W = this.W, H = this.H, k = this.k, r = this.rng, kind = p.kind;
    if (p.fadeIn < 1) p.fadeIn = M.min(1, p.fadeIn + dt / 1.2);
    var vis = p.fadeIn;
    if (kind === 'twinkle') {
      p.life += dt;
      var u = p.life / p.period;
      if (u >= 1) { p.life = 0; u = 0; p.x = r.range(0, W); p.y = r.range(0.04, 0.55) * H; }
      var tw = M.sin(u * M.PI);
      vis *= 0.15 + 0.85 * tw * tw; p.rot += 0.4 * dt;
    } else if (kind === 'mote' || kind === 'moteFront') {
      p.ph += p.swing * dt;
      p.x0 += p.vx * dt; p.x = p.x0 + p.amp * M.sin(p.ph); p.y += p.vy * dt; p.rot += p.spin * dt;
      vis *= 0.55 + 0.45 * M.sin(p.ph * 2 * p.pulse + 1);
      if (p.y > H + 20 || p.x > W + 40) this._initAmbient(p, false);
    } else if (kind === 'meteor' || kind === 'meteorFar') {
      if (p.wait > 0) { p.wait -= dt; p.alpha = 0; return; }
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      var f = p.life / p.dur;
      vis *= f < 0.15 ? f / 0.15 : f > 0.7 ? M.max(0, 1 - (f - 0.7) / 0.3) : 1;
      if (f >= 1 || p.y > H + 30) {
        // a tiny sparkle where it faded (only if there is room: bursts keep their reserve)
        if (!p.fade && p.y < H && this.particles.length < CAP - RESERVE / 2 && r.chance(0.6))
          this._add({ name: 'sparkle', x: p.x, y: p.y, size: p.size * 0.55, life: 0.45, alpha: 0.7 * p.a0, grow: 0.4, layer: p.layer, spin: 2 });
        this._initAmbient(p, false); p.alpha = 0; return;
      }
    } else if (kind === 'ribbon') {
      p.ph += p.swing * dt;
      p.x0 += p.vx * dt; p.x = p.x0; p.y = p.y0 + p.amp * M.sin(p.ph);
      p.rot = p.rock * M.sin(p.ph + 0.8);
      vis *= 0.6 + 0.4 * M.sin(p.ph * p.breath * 2 + 2);
      if (p.x0 > W + 60) { p.x0 = -60; p.y0 = r.range(0.06, 0.42) * H; }
    } else if (kind === 'streak') {
      if (p.wait > 0) { p.wait -= dt; p.alpha = 0; return; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      var e = clamp((p.x + p.size) / (W + 2 * p.size), 0, 1);            // fade in at the left, out at the right
      vis *= M.sin(e * M.PI);
      if (p.x > W + p.size) { this._initAmbient(p, false); p.alpha = 0; return; }
    } else {
      // stardust: pendulum sway, falls a little faster through the middle of each swing
      p.ph += p.swing * dt;
      var c = M.cos(p.ph);
      p.x = p.x0 + p.amp * M.sin(p.ph);
      p.y += p.vy * (0.7 + 0.45 * M.abs(c)) * dt; p.rot += p.spin * dt;
      if (p.y > H + 20) { p.y = r.range(-30, -8); p.x0 = r.range(-20, W + 20); }
    }
    // wrap sideways
    var m = 40 * k + p.size;
    if (p.x < -m) { if (p.x0 !== undefined) p.x0 += W + 2 * m; else p.x += W + 2 * m; }
    else if (p.x > W + m && kind !== 'meteor' && kind !== 'meteorFar' && kind !== 'streak') { if (p.x0 !== undefined) p.x0 -= W + 2 * m; else p.x -= W + 2 * m; }
    if (p.fade) { p.fadeOut = (p.fadeOut === undefined ? 1 : p.fadeOut) - dt / 1.2; if (p.fadeOut <= 0) p.dead = true; vis *= M.max(0, p.fadeOut); }
    p.alpha = clamp(p.a0 * vis, 0, 1);
  };

  // ---------- bursts ----------
  P._add = function (o) {
    if (this.particles.length >= CAP) return null;
    var p = { amb: false, name: o.name, sprite: 'p_' + o.name, x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, drag: o.drag || 0,
      size: o.size, s0: o.size, grow: o.grow || 0, rot: o.rot || 0, spin: o.spin || 0, flipX: !!o.flipX, alpha: o.alpha === undefined ? 1 : o.alpha,
      a0: o.alpha === undefined ? 1 : o.alpha, layer: o.layer || 'front', tint: o.tint || null, life: o.life, t: 0, delay: o.delay || 0,
      fadeIn: o.fadeIn || 0 };
    this.particles.push(p);
    return p;
  };
  P.burst = function (kind, x, y, n, opts) {
    opts = opts || {};
    var r = this.rng, k = this.k, i, a, s;
    if (kind === 'merge') {
      n = n || 8;
      for (i = 0; i < n; i++) {
        a = TAU * i / n + r.range(-0.3, 0.3); s = r.range(120, 220) * k * (opts.scale || 1);
        this._add({ name: r.chance(0.7) ? 'sparkle' : 'star', x: x, y: y, vx: M.cos(a) * s, vy: M.sin(a) * s, drag: 3.2,
          size: r.range(10, 16) * k, spin: r.range(-4, 4), life: r.range(0.45, 0.75), tint: opts.color });
      }
      this._add({ name: 'puff', x: x, y: y, size: 26 * k * (opts.scale || 1), grow: 2.2, life: 0.4, alpha: 0.7, rot: r.range(0, TAU), layer: 'back', tint: opts.color });
    } else if (kind === 'hatch') {
      n = n || 8;
      for (i = 0; i < n; i++) {
        a = -M.PI / 2 + r.range(-1.1, 1.1); s = r.range(200, 340) * k;
        this._add({ name: 'shellbit', x: x + r.range(-10, 10) * k, y: y, vx: M.cos(a) * s, vy: M.sin(a) * s, g: 700 * k, size: r.range(10, 15) * k,
          spin: r.range(-8, 8), life: r.range(0.9, 1.3) });
      }
      for (i = 0; i < 6; i++) {
        a = TAU * i / 6 + r.range(-0.4, 0.4); s = r.range(140, 240) * k;
        this._add({ name: 'star', x: x, y: y, vx: M.cos(a) * s, vy: M.sin(a) * s, drag: 2.5, size: r.range(14, 20) * k, spin: r.range(-5, 5), life: r.range(0.7, 1) });
      }
      for (i = 0; i < 4; i++)
        this._add({ name: 'heart', x: x + r.range(-30, 30) * k, y: y, vx: r.range(-15, 15) * k, vy: -r.range(50, 80) * k, drag: 0.6,
          size: r.range(14, 20) * k, life: r.range(1.2, 1.6), delay: i * 0.12, fadeIn: 0.15 });
      this._add({ name: 'glow', x: x, y: y, size: 60 * k, grow: 1.6, life: 0.5, alpha: 0.8, layer: 'back' });
    } else if (kind === 'land') {
      n = clamp(n || 3, 2, 3);
      var nm = opts.name || LAND_BIT[this.zone];
      for (i = 0; i < n; i++) {
        var side = i % 2 ? 1 : -1;
        this._add({ name: nm, x: x + side * r.range(4, 10) * k, y: y, vx: side * r.range(30, 70) * k, vy: -r.range(40, 80) * k, g: 400 * k,
          size: r.range(6, 9) * k, spin: r.range(-6, 6), life: r.range(0.3, 0.45), alpha: 0.85 });
      }
    } else if (kind === 'rescue') {
      n = n || 12; var R = opts.r || 50 * k;
      for (i = 0; i < n; i++) {
        a = TAU * i / n;
        this._add({ name: i % 3 ? 'sparkle' : 'star', x: x + M.cos(a) * R, y: y + M.sin(a) * R,
          vx: M.cos(a + 0.6) * 90 * k, vy: M.sin(a + 0.6) * 90 * k, drag: 1.4, size: r.range(11, 16) * k, spin: 3, life: r.range(0.8, 1.1) });
      }
      this._add({ name: 'glow', x: x, y: y, size: R * 2, grow: 0.8, life: 0.7, alpha: 0.6, layer: 'back' });
    } else if (kind === 'level') {
      n = n || 24; var zn = opts.zone === undefined ? this.zone : clamp(opts.zone | 0, 0, 3), names = SHOWER[zn];
      for (i = 0; i < n; i++) {
        var name = names[i % names.length], o = { name: name, x: r.range(0, this.W), y: -r.range(10, 80) * k, vx: r.range(-30, 30) * k, vy: r.range(90, 160) * k,
          size: r.range(12, 18) * k, spin: r.range(-3, 3), life: r.range(2.2, 3.2), delay: r.range(0, 0.8), fadeIn: 0.2 };
        if (name === 'meteor') { a = r.range(0.95, 1.2); s = r.range(260, 360) * k; o.vx = M.cos(a) * s; o.vy = M.sin(a) * s; o.rot = a - MET_HEAD; o.spin = 0; o.life = r.range(1.2, 1.8); o.x = r.range(-0.3, 0.8) * this.W; }
        else if (name === 'ribbon') { o.vx = r.range(30, 60) * k; o.vy = r.range(50, 90) * k; o.spin = r.range(-0.6, 0.6); o.size *= 1.6; }
        this._add(o);
      }
    } else if (kind === 'gravity') {
      // the pull changed: a ring of twinkles + dust drifting the way the eggs now "want" to go
      n = n || 12; var R0 = opts.r || 40 * k, up = opts.to !== undefined && opts.from !== undefined ? opts.to < opts.from : !!opts.up;
      for (i = 0; i < n; i++) {
        a = TAU * i / n;
        this._add({ name: 'twinkle', x: x + M.cos(a) * R0, y: y + M.sin(a) * R0, vx: M.cos(a) * 150 * k, vy: M.sin(a) * 150 * k, drag: 1.8,
          size: r.range(12, 17) * k, spin: 2.5, life: r.range(0.8, 1.1) });
      }
      for (i = 0; i < 10; i++)
        this._add({ name: r.chance(0.5) ? 'stardust' : 'puff', x: x + r.range(-110, 110) * k, y: y + r.range(-40, 40) * k,
          vx: r.range(-12, 12) * k, vy: (up ? -1 : 1) * r.range(40, 90) * k, drag: 0.5, size: r.range(8, 13) * k, spin: r.range(-1, 1),
          life: r.range(1, 1.5), delay: r.range(0, 0.3), fadeIn: 0.2, alpha: 0.75, layer: 'back' });
      this._add({ name: 'glow', x: x, y: y, size: R0 * 2.4, grow: 1.2, life: 0.6, alpha: 0.5, layer: 'back' });
    }
  };

  P.update = function (dt) {
    dt = clamp(dt || 0, 0, 0.1);
    this.time += dt;
    var ps = this.particles, i, p;
    for (i = 0; i < ps.length; i++) {
      p = ps[i];
      if (p.amb) { this._stepAmbient(p, dt); continue; }
      if (p.delay > 0) { p.delay -= dt; p.alpha = 0; continue; }
      p.t += dt;
      if (p.t >= p.life) { p.dead = true; continue; }
      if (p.drag) { var d = M.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.grow) p.size = p.s0 * (1 + p.grow * p.t / p.life);
      var u = p.t / p.life, fi = p.fadeIn ? M.min(1, p.t / p.fadeIn) : 1;
      p.alpha = p.a0 * fi * (u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4);
    }
    if (this.particles.some(function (q) { return q.dead; })) this.particles = this.particles.filter(function (q) { return !q.dead; });
    if (this.particles.length > CAP) this.particles.length = CAP;
  };

  PSM.Weather = Weather;
})(window.PSM = window.PSM || {});
