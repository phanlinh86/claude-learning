/* Suki's Cupcake Reef — SR.Weather: screen-space ambient "water life" per time of day + bursts (DESIGN §5.2)
 *
 *   var wx = new SR.Weather({ width: 960, height: 540, seed: 1 });
 *   wx.setHorizon(horizonY);                 // screen y of the horizon (renderer)
 *   wx.setLevel(zone, { instant: true });    // 0 dawn, 1 noon, 2 sunset, 3 night (old ones fade out unless instant)
 *                                            //   aliases: setZone(zone, opts), setSeason(zone, opts)
 *   wx.setTime(world.tod);                   // EVERY FRAME: continuous time of day 0..4 (zone + level progress).
 *                                            //   Drives the sunset's first glows; if floor(tod) differs from the
 *                                            //   current zone it also switches the zone (like setLevel, faded).
 *   wx.resize(w, h);
 *   wx.update(dt, world.speed);              // speed in u/s: things below the horizon stream toward the camera faster
 *   wx.burst('puff', x, y, 6, { speed, life, size, gravity, spread, up, spin, layer, drag, angle, glow });
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', glow?} — SCREEN px, size = px.
 *     glow: true (bioluminescent `glow` dots) → draw ABOVE the darkness overlay (additive glow looks best).
 *   wx.ambient {tint (css rgba or null), shimmer (0..1: how much the renderer may ripple the light shafts)}
 *
 * Sprites (DESIGN §4.3): dust, sparkle, fish, plankton, bubble, kelp, star, glow, puff, ring.
 * Dawn:   `bubble`s rising in small wobbly columns from the reef at the sides + slow drifting `plankton`.
 * Noon:   little `fish` schools (a leader + 3–5 followers) gliding at the sides, turning smoothly + `bubble`s.
 * Sunset: `kelp` bits drifting down (pendulum swing + water drag) + the first `glow`s in the last 40 % of the level.
 * Night:  many `glow` plankton (slow wander, blink on/off) + `star` twinkles high in the water (above the horizon).
 * Motion models:
 *   bubble   buoyancy B against linear drag c: vy' = −B − c·vy (terminal −B/c ≈ 40–70 px/s), x = x0 + A·sin(ωt + φ),
 *            size grows up to +35 % as it rises (lower pressure), pops (dies) at the top
 *   fish     leader: constant cruise speed, heading turns toward its target at ≤ 1.6 rad/s (smooth arcs), new target at the
 *            sides (crossings only through the water above the horizon); followers: critically damped spring (ω 3.2) toward
 *            leader + its formation offset rotated by the leader heading → the school bends and lags like a real one;
 *            sprite faces right: rot = heading, flipX + mirrored rot when swimming left (never upside-down)
 *   kelp     falls with a drag-limited speed that slows at the turns of a pendulum swing, tilts with the swing
 *   glow     two-sine wander + a slow drift; blink = 0.12 + 0.88·s³ (mostly dim, a bright pulse every 1.8–4 s)
 *   plankton slow drift + a lazy sway; star: twinkle, very slow drift
 * "Toward the camera": anything below the horizon drifts away from the vanishing point (W/2, horizonY) at a
 * rate ∝ speed, like the path itself. Every ambient particle is faded out in the centre lane band near Suki;
 * front-layer ones are also pale (alpha ≤ 0.55). Sizes scale with the screen (k = min(W, H)/540).
 * Total count is always < 160 (CAP 159).
 */
(function (SR) {
  'use strict';
  var M = Math;
  var CAP = 159, FRONT_ALPHA = 0.55;

  // counts at 960×540 (scaled gently with screen area); `glow` in the sunset ramps up with the time of day
  var ZONES = [
    { key: 'dawn',   counts: { bubble: 18, plankton: 14 }, tint: 'rgba(255,200,225,0.06)', shimmer: 0.6 },
    { key: 'noon',   counts: { fish: 15, bubble: 10 },     tint: 'rgba(200,250,255,0.04)', shimmer: 1.0 },
    { key: 'sunset', counts: { kelp: 14, glow: 8 },        tint: 'rgba(255,150,100,0.07)', shimmer: 0.5 },
    { key: 'night',  counts: { star: 36, glow: 30 },       tint: 'rgba(20,40,110,0.10)',   shimmer: 0.15 }
  ];
  var KINDS = ['bubble', 'plankton', 'fish', 'kelp', 'star', 'glow'];
  var FRONT = { bubble: 0.25, plankton: 0.25, fish: 0.15, kelp: 0.3, star: 0, glow: 0.25 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }
  function wrapA(a) { while (a > M.PI) a -= 2 * M.PI; while (a < -M.PI) a += 2 * M.PI; return a; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new SR.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0; this.speed = 0; this.tod = 0; this.progress = 0;
    this.ambient = { tint: null, shimmer: 0 };
    this._horizonSet = false;
    this.resize(opts.width || 960, opts.height || 540, true);
    this._columns();
    this.setLevel(0, { instant: true });
  }

  /** 4 bubble column sources at the sides (re-rolled on resize) */
  Weather.prototype._columns = function () {
    var W = this.width, r = this.rng;
    this.cols = [r.range(0.03, 0.12) * W, r.range(0.15, 0.24) * W, r.range(0.76, 0.85) * W, r.range(0.88, 0.97) * W];
  };

  Weather.prototype.setHorizon = function (y) {
    this.horizonY = clamp(+y || 0, 20, this.height - 40); this._horizonSet = true;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (p.kind === 'star' && p.y > this.horizonY - 6) p.y = this.rng.range(6, M.max(8, this.horizonY - 8));
    }
  };

  Weather.prototype.resize = function (w, h, quiet) {
    var oldW = this.width, oldH = this.height;
    this.width = M.max(1, w); this.height = M.max(1, h);
    if (!this._horizonSet || quiet) this.horizonY = M.round(this.height * (this.height > this.width ? 0.36 : 0.40));
    else this.horizonY = clamp(this.horizonY * (this.height / oldH), 20, this.height - 40);
    this.k = M.min(this.width, this.height) / 540;                 // size scale (px per "design px")
    this.k = clamp(this.k, 0.8, 1.6);
    this.areaK = clamp(M.sqrt((this.width * this.height) / (960 * 540)), 0.8, 1.35);
    if (quiet) return;
    var kx = this.width / oldW, ky = this.height / oldH;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; p.x *= kx; p.y *= ky;
      if (p.x0 !== undefined) p.x0 *= kx;
      if (p.y0 !== undefined) p.y0 *= ky;
      if (p.tx !== undefined) { p.tx *= kx; p.ty *= ky; }
    }
    this._columns();
    this._trim(); this._topUp(true, true);
  };

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var Z = ZONES[this.zone], instant = opts && opts.instant;
    this.ambient.tint = Z.tint; this.ambient.shimmer = Z.shimmer;
    if (M.floor(this.tod) % 4 !== this.zone) { this.tod = this.zone; this.progress = 0; }
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (p.kind === 'burst') continue;
      if (instant) { p._dead = true; this.particles.splice(i, 1); } else p.dying = true;
    }
    this._topUp(true, !!instant);
  };
  Weather.prototype.setZone = function (zone, opts) { this.setLevel(zone, opts); };
  Weather.prototype.setSeason = function (zone, opts) { this.setLevel(zone, opts); };

  /** tod = world.tod (zone + progress, 0..4). Call every frame. */
  Weather.prototype.setTime = function (tod) {
    tod = +tod; if (!isFinite(tod)) return;
    tod = ((tod % 4) + 4) % 4;
    var z = M.min(3, M.floor(tod));
    this.tod = tod; this.progress = clamp(tod - z, 0, 1);
    if (z !== this.zone) this.setLevel(z);
    this.tod = tod; this.progress = clamp(tod - z, 0, 1);
  };

  Weather.prototype._want = function (kind) {
    var n = ZONES[this.zone].counts[kind] || 0;
    if (this.zone === 2 && kind === 'glow') n *= smooth((this.progress - 0.6) / 0.4);   // the first glows near the end
    return M.round(n * this.areaK);
  };
  Weather.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying) n++; }
    return n;
  };
  Weather.prototype._trim = function () {
    for (var k = 0; k < KINDS.length; k++) {
      var extra = this._count(KINDS[k]) - this._want(KINDS[k]);
      for (var i = this.particles.length - 1; i >= 0 && extra > 0; i--) {
        var p = this.particles[i];
        if (p.kind === KINDS[k] && !p.dying && !(p.kind === 'fish' && p.leader)) { p.dying = true; extra--; }
      }
    }
  };
  Weather.prototype._topUp = function (anywhere, instant) {
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && this.particles.length < CAP - 12; ) {
        if (kind === 'fish') { var n = this._school(anywhere, instant, M.min(need - i, 6)); if (!n) break; i += n; }
        else { this._spawn(kind, anywhere, instant); i++; }
      }
    }
  };

  /** a point at the sides of the screen (outside the path) */
  Weather.prototype._sideX = function () {
    var W = this.width, r = this.rng;
    return r.chance(0.5) ? r.range(0, 0.27 * W) : r.range(0.73 * W, W);
  };

  Weather.prototype._base = function (kind, front, instant) {
    return { kind: kind, sprite: kind, layer: front ? 'front' : 'back', rot: 0, flipX: false, glow: false,
      vx: 0, vy: 0, spin: 0, ph: this.rng.range(0, 6.283), base: 1, tw: 0, age: 0, life: 0, fade: instant ? 1 : 0, dying: false,
      stream: 0, alpha: 0 };
  };

  Weather.prototype._spawn = function (kind, anywhere, instant) {
    var r = this.rng, W = this.width, H = this.height, hz = this.horizonY, k = this.k;
    var front = r.chance(FRONT[kind]), o = this._base(kind, front, instant);
    switch (kind) {
      case 'bubble': {                // buoyant rise from a column at the sides, sine wobble, slight growth
        o.size0 = o.size = (front ? r.range(9, 14) : r.range(5, 10)) * k;
        o.x0 = o.x = r.pick(this.cols) + r.range(-10, 10) * k;
        o.y0 = H + 12 * k;
        o.y = anywhere ? r.range(0.05 * H, H) : o.y0 + r.range(0, 30) * k;
        o.B = r.range(55, 90) * k; o.c = r.range(1.1, 1.6);     // buoyancy (px/s²) and drag (1/s)
        o.vy = anywhere ? -o.B / o.c : -r.range(5, 15) * k;
        o.amp = r.range(3, 8) * k; o.sw = r.range(2.2, 3.6);
        o.base = front ? r.range(0.35, FRONT_ALPHA) : r.range(0.5, 0.85); o.stream = 0.05;
        break;
      }
      case 'plankton': {              // soft pale dots drifting at the sides, a lazy sway
        o.size = (front ? r.range(7, 10) : r.range(4, 8)) * k;
        o.x0 = o.x = this._sideX(); o.y = anywhere ? r.range(0.06 * H, front ? 0.9 * H : hz + 0.3 * (H - hz)) : -10 * k;
        o.vy = anywhere ? r.range(-2, 4) * k : r.range(3, 6) * k; o.vx = r.range(2, 7) * k * r.sign();
        o.amp = r.range(5, 12) * k; o.sw = r.range(0.3, 0.7);
        o.tw = r.range(0.4, 0.9); o.base = front ? r.range(0.3, FRONT_ALPHA) : r.range(0.4, 0.75); o.stream = front ? 0.5 : 0.1;
        break;
      }
      case 'kelp': {                  // kelp leaf bits: pendulum swing + drag-limited sinking, tilt with the swing
        o.size = (front ? r.range(13, 18) : r.range(10, 15)) * k;
        o.x0 = o.x = this._sideX(); o.y = anywhere ? r.range(0, H) : -20 * k;
        o.vT = r.range(14, 24) * k; o.vy = anywhere ? o.vT : 0; o.drag = r.range(1.5, 2.5);
        o.amp = r.range(14, 26) * k; o.sw = r.range(0.8, 1.3);
        o.flipX = r.chance(0.5);
        o.base = front ? r.range(0.35, FRONT_ALPHA) : r.range(0.6, 0.9); o.stream = front ? 0.6 : 0.1;
        break;
      }
      case 'glow': {                  // bioluminescent plankton: slow wander + blinking warm glow (drawn above the darkness)
        o.glow = true; o.size = (front ? r.range(10, 13) : r.range(6, 11)) * k;
        o.x0 = o.x = this._sideX();
        o.y0 = o.y = front ? r.range(hz + 0.3 * (H - hz), H * 0.92) : r.range(hz - 0.2 * H, hz + 0.3 * (H - hz));
        o.wx = r.range(0.2, 0.5); o.wy = r.range(0.3, 0.6); o.amp = r.range(14, 30) * k;
        o.blink = r.range(0.25, 0.55); o.base = front ? r.range(0.4, FRONT_ALPHA) : r.range(0.7, 1); o.stream = 0;
        break;
      }
      case 'star': {                  // tiny twinkles high in the water (above the horizon); a very slow drift
        o.size = r.range(4, 8) * k;
        o.x = r.range(0, W); o.y = r.range(6, M.max(8, hz - 10));
        o.tw = r.range(1, 3); o.base = r.range(0.4, 0.9); o.rot = r.range(0, 1.2); o.layer = 'back';
        break;
      }
    }
    this.particles.push(o);
    return o;
  };

  /** a fish school: leader + followers in a loose formation; returns how many were added */
  Weather.prototype._school = function (anywhere, instant, n) {
    var r = this.rng, W = this.width, H = this.height, hz = this.horizonY, k = this.k;
    n = M.max(2, M.min(n, 6, CAP - 12 - this.particles.length)); if (n < 2) return 0;
    var front = r.chance(FRONT.fish);
    var left = r.chance(0.5);
    var x = anywhere ? (left ? r.range(0.03, 0.24) : r.range(0.76, 0.97)) * W : (left ? -30 * k : W + 30 * k);
    var y = r.range(0.1 * H, front ? 0.8 * H : hz + 0.2 * (H - hz));
    var size = (front ? r.range(16, 20) : r.range(10, 15)) * k;
    var lead = null;
    for (var i = 0; i < n; i++) {
      var o = this._base('fish', front, instant);
      o.size = size * (i ? r.range(0.8, 1.0) : 1);
      o.base = front ? r.range(0.4, FRONT_ALPHA) : r.range(0.7, 0.95);
      if (!i) {
        lead = o; o.leader = true; o.x = x; o.y = y; o.front = front;
        o.cruise = r.range(45, 70) * k; o.heading = left ? 0 : M.PI;
        if (!anywhere) o.heading = left ? 0 : M.PI;
        this._fishTarget(o);
      } else {
        o.lead = lead;
        o.ox = -r.range(0.9, 2.2) * size * (1 + 0.3 * M.floor((i - 1) / 2)); o.oy = (i % 2 ? 1 : -1) * r.range(0.4, 1.1) * size;
        o.x = x + (left ? 1 : -1) * o.ox; o.y = y + o.oy; o.heading = lead.heading;
      }
      o.vx = M.cos(o.heading) * (lead.cruise || 50); o.vy = M.sin(o.heading) * (lead.cruise || 50);
      this._fishPose(o);
      this.particles.push(o);
    }
    return n;
  };
  /** next cruise spot for a school leader (at the sides; crossing only through the water above the horizon) */
  Weather.prototype._fishTarget = function (o) {
    var r = this.rng, W = this.width, H = this.height, hz = this.horizonY;
    var left = o.x < W / 2;
    if (r.chance(0.25)) left = !left;
    o.tx = left ? r.range(0.02 * W, 0.24 * W) : r.range(0.76 * W, 0.98 * W);
    o.ty = r.range(0.1 * H, o.front ? 0.8 * H : hz + 0.2 * (H - hz));
    if ((o.tx < W / 2) !== (o.x < W / 2)) o.ty = M.min(o.ty, hz - 14);       // crossing: high up, never over Suki
  };
  /** sprite faces right: rot = heading; swimming left → flipX with the mirrored angle (never upside-down) */
  Weather.prototype._fishPose = function (o) {
    var hd = M.atan2(o.vy, o.vx);
    if (M.cos(hd) >= 0) { o.flipX = false; o.rot = clamp(hd, -0.7, 0.7); }
    else { o.flipX = true; o.rot = clamp(wrapA(hd - M.PI), -0.7, 0.7); }
  };

  /** Screen-space burst at (x, y). opts: {speed px/s, life s, size px, gravity px/s², spread rad, up, spin, layer, drag, angle, glow} */
  Weather.prototype.burst = function (sprite, x, y, n, opts) {
    opts = opts || {};
    var r = this.rng;
    var room = M.max(0, CAP - this.particles.length);
    if (room < n) this._evict(n - room);
    n = M.min(n | 0, CAP - this.particles.length);
    var speed = opts.speed === undefined ? 160 : opts.speed, life = opts.life === undefined ? 0.7 : opts.life;
    var size = opts.size === undefined ? 12 : opts.size, gr = opts.gravity === undefined ? 300 : opts.gravity;
    var spread = opts.spread === undefined ? (opts.up ? M.PI * 0.9 : M.PI * 2) : opts.spread;
    var spin = opts.spin === undefined ? 3 : opts.spin, dir = opts.up ? -M.PI / 2 : (opts.angle || 0);
    for (var i = 0; i < n; i++) {
      var a = dir + r.range(-spread / 2, spread / 2), v = speed * r.range(0.45, 1);
      this.particles.push({ kind: 'burst', sprite: sprite, layer: opts.layer || 'front', x: x + r.range(-3, 3), y: y + r.range(-3, 3),
        vx: M.cos(a) * v, vy: M.sin(a) * v, size: size * r.range(0.7, 1.25), rot: r.range(0, 6.28), spin: r.range(-spin, spin),
        flipX: r.chance(0.5), g: gr, drag: opts.drag === undefined ? 1.6 : opts.drag, life: life * r.range(0.75, 1.15), age: 0,
        base: 1, alpha: 1, fade: 1, dying: false, glow: !!opts.glow });
    }
    return n;
  };
  /** make room for bursts: drop the oldest dying ambient particles, then old bursts */
  Weather.prototype._evict = function (n) {
    for (var i = 0; i < this.particles.length && n > 0; i++) {
      var p = this.particles[i];
      if (p.dying && p.kind !== 'burst') { p._dead = true; this.particles.splice(i, 1); i--; n--; }
    }
    for (var j = 0; j < this.particles.length && n > 0; j++) {
      if (this.particles[j].kind === 'burst') { this.particles.splice(j, 1); j--; n--; }
    }
  };

  Weather.prototype.update = function (dt, speed) {
    dt = M.min(M.max(dt || 0, 0), 0.1);
    this.time += dt; this.speed = speed || 0;
    var W = this.width, H = this.height, hz = this.horizonY, cx = W / 2, k = this.k;
    var str = 0.035 * this.speed;                         // outward stream rate (1/s) below the horizon
    var keep = 0, ps = this.particles;
    if (this.zone === 2) this._trim();                    // sunset glows follow the time of day both ways
    // leaders first, so followers chase this frame's leader position
    for (var a = 0; a < ps.length; a++) if (ps[a].kind === 'fish' && ps[a].leader) this._move(ps[a], dt, k);
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i], dead = false;
      p.age += dt;
      if (p.kind === 'burst') {
        var dr = M.exp(-p.drag * dt);
        p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
        var q = p.age / p.life;
        p.alpha = q < 0.6 ? 1 : M.max(0, 1 - (q - 0.6) / 0.4);
        if (p.age >= p.life) dead = true;
      } else {
        if (!(p.kind === 'fish' && p.leader)) this._move(p, dt, k);
        if (p.stream && p.y > hz) {                       // flow toward the camera like the path does
          var f = str * p.stream * (0.4 + (p.y - hz) / M.max(1, H - hz));
          p.x += (p.x - cx) * f * dt; p.y += (p.y - hz) * f * dt;
          if (p.x0 !== undefined) p.x0 += (p.x0 - cx) * f * dt;
          if (p.y0 !== undefined && p.kind !== 'bubble') p.y0 += (p.y0 - hz) * f * dt;
        }
        var m = 30 * k;
        if (p.kind === 'fish') { if (p.x < -m * 4 || p.x > W + m * 4 || p.y > H + m * 2 || p.y < -m * 3) dead = true; }
        else if (p.x < -m * 2 || p.x > W + m * 2 || p.y > H + m * 2 || p.y < -m * 2) dead = true;
        if (p.life && p.age > p.life) dead = true;
        // fade in / out
        if (p.dying) { p.fade -= dt / 0.8; if (p.fade <= 0) dead = true; }
        else if (p.fade < 1) p.fade = M.min(1, p.fade + dt / 0.8);
        var al = p.base * this._flicker(p) * clamp(p.fade, 0, 1);
        if (p.kind === 'bubble' && p.y < 0.04 * H) al *= clamp(p.y / (0.04 * H), 0, 1);   // pop at the surface
        if (p.layer === 'front') al = M.min(al, FRONT_ALPHA);
        p.alpha = al * this._bandMask(p.x, p.y);
      }
      if (dead) p._dead = true; else ps[keep++] = p;
    }
    ps.length = keep;
    this._topUp(false, false);
  };

  /** brightness multiplier: stars/plankton twinkle softly, glows blink (mostly dim, bright pulses) */
  Weather.prototype._flicker = function (p) {
    var t = this.time;
    if (p.kind === 'glow') {
      var s = 0.5 + 0.5 * M.sin(t * p.blink * 6.283 + p.ph);       // 0..1, one blink every 1.8–4 s
      return 0.12 + 0.88 * s * s * s;
    }
    return p.tw ? 0.6 + 0.4 * M.sin(t * p.tw * 2 + p.ph) : 1;
  };

  /** ambient particles fade out in the centre lane band near Suki (lower part of the floor, middle 40–60 %) */
  Weather.prototype._bandMask = function (x, y) {
    var W = this.width, H = this.height, hz = this.horizonY;
    var dy = (y - hz) / M.max(1, H - hz);
    if (dy < 0.25) return 1;
    var dx = M.abs(x - W / 2) / (W * 0.5);           // 0 centre … 1 edge
    var inner = 0.4 + 0.2 * dy, outer = inner + 0.12;
    return clamp((dx - inner) / (outer - inner), 0, 1);
  };

  Weather.prototype._move = function (p, dt, k) {
    var t = this.time, H = this.height;
    switch (p.kind) {
      case 'bubble': {                // buoyancy vs drag, sine wobble, grows as it rises
        p.vy += (-p.B - p.c * p.vy) * dt;
        p.y += p.vy * dt;
        p.x = p.x0 + M.sin(t * p.sw + p.ph) * p.amp;
        var risen = clamp((p.y0 - p.y) / M.max(1, p.y0), 0, 1);
        p.size = p.size0 * (1 + 0.35 * risen);
        p.rot = 0.15 * M.sin(t * p.sw + p.ph);
        if (p.y < -p.size) { p.y = -p.size * 2; }     // gone off the top (dies by the bounds check)
        break;
      }
      case 'plankton':
        p.x0 += p.vx * dt; p.y += (p.vy + M.sin(t * 0.6 + p.ph * 2) * 3 * k) * dt;
        p.x = p.x0 + M.sin(t * p.sw + p.ph) * p.amp; p.rot += 0.2 * dt;
        break;
      case 'fish': {
        if (p.leader) {               // cruise with a turn-rate limit toward the target spot
          var want = M.atan2(p.ty - p.y, p.tx - p.x), dh = wrapA(want - p.heading), maxT = 1.6 * dt;
          p.heading = wrapA(p.heading + clamp(dh, -maxT, maxT));
          var sp = p.cruise * (0.85 + 0.15 * M.sin(t * 1.3 + p.ph));
          p.vx = M.cos(p.heading) * sp; p.vy = M.sin(p.heading) * sp;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (M.abs(p.tx - p.x) + M.abs(p.ty - p.y) < 30 * k) this._fishTarget(p);
        } else {                      // follower: spring toward the leader's formation slot
          var L = p.lead;
          if (!L || L._dead) { p.leader = true; p.lead = null; p.cruise = 55 * k; p.heading = M.atan2(p.vy, p.vx); p.front = p.layer === 'front'; this._fishTarget(p); break; }
          var c = M.cos(L.heading), s = M.sin(L.heading);
          var gx = L.x + p.ox * c - p.oy * s, gy = L.y + p.ox * s + p.oy * c, w0 = 3.2;
          var ax = w0 * w0 * (gx - p.x) - 2 * w0 * (p.vx - L.vx), ay = w0 * w0 * (gy - p.y) - 2 * w0 * (p.vy - L.vy);
          p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.dying !== L.dying && L.dying) p.dying = true;
        }
        this._fishPose(p);
        break;
      }
      case 'kelp': {                  // pendulum: swings side to side, tilts with the swing, sinks slower at the turns
        var ph = t * p.sw + p.ph, sw = M.sin(ph);
        var vT = p.vT * (0.5 + 0.5 * M.abs(M.cos(ph)));
        p.vy += (vT - p.vy) * (1 - M.exp(-p.drag * dt));
        p.y += p.vy * dt;
        p.x = p.x0 + sw * p.amp; p.rot = 0.7 * M.cos(ph) + 0.25 * M.sin(t * 0.7 + p.ph);
        break;
      }
      case 'glow':
        p.x = p.x0 + M.sin(t * p.wx + p.ph) * p.amp + M.sin(t * p.wx * 2.3 + p.ph * 2) * p.amp * 0.3;
        p.y = p.y0 + M.sin(t * p.wy + p.ph * 1.7) * p.amp * 0.6;
        p.x0 += M.sin(t * 0.1 + p.ph) * 3 * k * dt;
        break;
      case 'star':
        p.x -= 0.6 * k * dt; if (p.x < -10) p.x += this.width + 20;
        if (p.y > this.horizonY - 6) p.y = this.rng.range(6, M.max(8, this.horizonY - 8));
        break;
    }
    void H;
  };

  SR.Weather = Weather;
})(window.SR = window.SR || {});
