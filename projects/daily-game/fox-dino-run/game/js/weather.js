/* Tansy's Dino Egg Dash — TD.Weather: screen-space ambient particles per time of day + bursts (DESIGN §5.2)
 *
 *   var wx = new TD.Weather({ width: 960, height: 540, seed: 1 });
 *   wx.setHorizon(horizonY);                 // screen y of the horizon (renderer)
 *   wx.setLevel(zone, { instant: true });    // 0 dawn, 1 noon, 2 sunset, 3 night (old ones fade out unless instant)
 *                                            //   aliases: setZone(zone, opts), setSeason(zone, opts)
 *   wx.setTime(world.tod);                   // EVERY FRAME: continuous time of day 0..4 (zone + level progress).
 *                                            //   Drives the sunset's first fireflies; if floor(tod) differs from the
 *                                            //   current zone it also switches the zone (like setLevel, faded).
 *   wx.resize(w, h);
 *   wx.update(dt, world.speed);              // speed in u/s: things over the floor stream toward the camera faster
 *   wx.burst('dust', x, y, 6, { speed, life, size, gravity, spread, up, spin, layer, drag, angle });
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', glow?} — SCREEN px, size = px.
 *     glow: true (fireflies) → draw ABOVE the darkness overlay (additive glow looks best). flap2 (0..1, dragonflies)
 *     may squash the wings.
 *   wx.ambient {tint (css rgba or null), shimmer (0..1, always 0 here)}
 *
 * Dawn:   `mist` wisps drifting sideways low over the far valley floor + slow `pollen` fluff.
 * Noon:   a few `dragonfly`s that hover and dart between spots at the sides + `pollen`.
 * Sunset: fern `leaf` leaflets falling like pendulums + the first `firefly`s in the last 40 % of the level.
 * Night:  twinkling `star`s above the horizon + many `firefly` glows (slow wander, blink on/off).
 * "Toward the camera": anything below the horizon drifts away from the vanishing point (W/2, horizonY) at a
 * rate ∝ speed, like the trail itself. Every ambient particle is faded out in the centre lane band near Tansy;
 * front-layer ones are also pale (alpha ≤ 0.55). Sizes scale with the screen (k = min(W, H)/540).
 * Total count is always < 160 (CAP 159).
 */
(function (TD) {
  'use strict';
  var M = Math;
  var CAP = 159, FRONT_ALPHA = 0.55;

  // counts at 960×540 (scaled gently with screen area); firefly in the sunset ramps up with the time of day
  var ZONES = [
    { key: 'dawn',   counts: { mist: 7, pollen: 14 },        tint: 'rgba(255,225,235,0.06)', shimmer: 0 },
    { key: 'noon',   counts: { dragonfly: 5, pollen: 10 },   tint: 'rgba(255,245,210,0.03)', shimmer: 0 },
    { key: 'sunset', counts: { leaf: 14, firefly: 8 },       tint: 'rgba(255,150,90,0.06)',  shimmer: 0 },
    { key: 'night',  counts: { star: 44, firefly: 26 },      tint: 'rgba(20,30,90,0.10)',    shimmer: 0 }
  ];
  var KINDS = ['mist', 'pollen', 'dragonfly', 'leaf', 'star', 'firefly'];
  var FRONT = { mist: 0, pollen: 0.25, dragonfly: 0.2, leaf: 0.3, star: 0, firefly: 0.25 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new TD.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0; this.speed = 0; this.tod = 0; this.progress = 0;
    this.ambient = { tint: null, shimmer: 0 };
    this._horizonSet = false;
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }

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
      if (instant) this.particles.splice(i, 1); else p.dying = true;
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
    if (this.zone === 2 && kind === 'firefly') n *= smooth((this.progress - 0.6) / 0.4);   // the first fireflies near the end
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
        if (p.kind === KINDS[k] && !p.dying) { p.dying = true; extra--; }
      }
    }
  };
  Weather.prototype._topUp = function (anywhere, instant) {
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && this.particles.length < CAP - 12; i++) this._spawn(kind, anywhere, instant);
    }
  };

  /** a point at the sides of the screen (outside the trail) */
  Weather.prototype._sideX = function () {
    var W = this.width, r = this.rng;
    return r.chance(0.5) ? r.range(0, 0.27 * W) : r.range(0.73 * W, W);
  };

  Weather.prototype._spawn = function (kind, anywhere, instant) {
    var r = this.rng, W = this.width, H = this.height, hz = this.horizonY, k = this.k;
    var front = r.chance(FRONT[kind]), o = { kind: kind, layer: front ? 'front' : 'back', rot: 0, flipX: false, glow: false,
      vx: 0, vy: 0, spin: 0, ph: r.range(0, 6.283), base: 1, tw: 0, age: 0, life: 0, fade: instant ? 1 : 0, dying: false, stream: 0 };
    switch (kind) {
      case 'mist': {                  // wide soft wisps drifting sideways low over the far valley floor (back layer)
        o.sprite = 'mist'; o.size = r.range(90, 170) * k; o.layer = 'back';
        var dir = r.sign();
        o.x = anywhere ? r.range(-0.1 * W, 1.1 * W) : (dir > 0 ? -o.size * 0.6 : W + o.size * 0.6);
        o.y0 = o.y = r.range(hz - 6 * k, hz + 0.22 * (H - hz));
        o.vx = dir * r.range(5, 12) * k; o.flipX = r.chance(0.5);
        o.base = r.range(0.25, 0.45); o.stream = 0.05;
        break;
      }
      case 'pollen': {                // soft fluff floating in the air at the sides, gently rising and sinking, swaying
        o.sprite = 'pollen'; o.size = (front ? r.range(8, 11) : r.range(5, 9)) * k;
        o.x0 = o.x = this._sideX(); o.y = anywhere ? r.range(0.08 * H, front ? 0.9 * H : hz + 0.25 * (H - hz)) : -10 * k;
        o.vy = r.range(-2, 5) * k; o.vx = r.range(3, 9) * k * r.sign(); o.amp = r.range(5, 12) * k; o.sw = r.range(0.4, 0.9);
        o.tw = r.range(0.5, 1.0); o.base = front ? r.range(0.3, FRONT_ALPHA) : r.range(0.45, 0.8); o.stream = front ? 0.5 : 0.1;
        if (!anywhere) o.vy = r.range(3, 6) * k;
        break;
      }
      case 'dragonfly': {             // hovers, then darts to a new spot at the side (top-view sprite, rot = heading)
        o.sprite = 'dragonfly'; o.size = (front ? r.range(20, 26) : r.range(14, 20)) * k;
        o.x = anywhere ? this._sideX() : (r.chance(0.5) ? -20 * k : W + 20 * k);
        o.y = r.range(0.12 * H, front ? 0.85 * H : hz + 0.2 * (H - hz));
        o.front = front; this._dragonTarget(o); o.wait = r.range(0.2, 1.2); o.heading = r.range(0, 6.28);
        o.base = front ? r.range(0.4, FRONT_ALPHA) : r.range(0.75, 0.95); o.stream = 0;
        break;
      }
      case 'leaf': {                  // fern leaflets: pendulum fall with a slow spin
        o.sprite = 'leaf'; o.size = (front ? r.range(13, 17) : r.range(10, 16)) * k;
        o.x0 = o.x = this._sideX(); o.y = anywhere ? r.range(0, H) : -20 * k;
        o.vy = r.range(18, 30) * k; o.amp = r.range(16, 30) * k; o.sw = r.range(1.0, 1.6);
        o.flipX = r.chance(0.5);
        o.base = front ? r.range(0.35, FRONT_ALPHA) : r.range(0.6, 0.9); o.stream = front ? 0.6 : 0.1;
        break;
      }
      case 'firefly': {               // slow wander + blinking warm glow (drawn above the darkness)
        o.sprite = 'firefly'; o.glow = true; o.size = (front ? r.range(10, 13) : r.range(7, 11)) * k;
        o.x0 = o.x = this._sideX();
        o.y0 = o.y = front ? r.range(hz + 0.3 * (H - hz), H * 0.92) : r.range(hz - 0.15 * H, hz + 0.3 * (H - hz));
        o.wx = r.range(0.2, 0.5); o.wy = r.range(0.3, 0.6); o.amp = r.range(14, 30) * k;
        o.blink = r.range(0.25, 0.55); o.base = front ? r.range(0.4, FRONT_ALPHA) : r.range(0.7, 1); o.stream = 0;
        break;
      }
      case 'star': {                  // twinkling stars, only above the horizon; a very slow sky drift
        o.sprite = 'star'; o.size = r.range(4, 9) * k;
        o.x = r.range(0, W); o.y = r.range(6, M.max(8, hz - 10));
        o.tw = r.range(1, 3); o.base = r.range(0.45, 0.95); o.rot = r.range(0, 1.2); o.layer = 'back';
        break;
      }
    }
    o.alpha = 0;
    this.particles.push(o);
    return o;
  };

  /** pick the next hover spot for a dragonfly (at the sides, not over the trail) */
  Weather.prototype._dragonTarget = function (o) {
    var r = this.rng, W = this.width, H = this.height, hz = this.horizonY;
    var left = o.x < W / 2;
    if (r.chance(0.15)) left = !left;                    // sometimes it crosses (high up, over the sky)
    o.tx = left ? r.range(0.02 * W, 0.25 * W) : r.range(0.75 * W, 0.98 * W);
    o.ty = r.range(0.12 * H, o.front ? 0.85 * H : hz + 0.2 * (H - hz));
    if ((o.tx < W / 2) !== (o.x < W / 2)) o.ty = M.min(o.ty, hz - 10);   // crossing: through the sky, never over Tansy
  };

  /** Screen-space burst at (x, y). opts: {speed px/s, life s, size px, gravity px/s², spread rad, up, spin, layer, drag, angle} */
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
  /** make room for bursts: drop the oldest ambient/burst particles */
  Weather.prototype._evict = function (n) {
    for (var i = 0; i < this.particles.length && n > 0; i++) {
      var p = this.particles[i];
      if (p.dying && p.kind !== 'burst') { this.particles.splice(i, 1); i--; n--; }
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
    if (this.zone === 2) this._trim();                    // sunset fireflies follow the time of day both ways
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
        this._move(p, dt, k);
        if (p.stream && p.y > hz) {                       // flow toward the camera like the trail does
          var f = str * p.stream * (0.4 + (p.y - hz) / M.max(1, H - hz));
          p.x += (p.x - cx) * f * dt; p.y += (p.y - hz) * f * dt;
          if (p.x0 !== undefined) p.x0 += (p.x0 - cx) * f * dt;
          if (p.y0 !== undefined) p.y0 += (p.y0 - hz) * f * dt;
        }
        var m = (p.kind === 'mist' ? p.size : 30 * k);
        if (p.x < -m * 2 || p.x > W + m * 2 || p.y > H + m || p.y < -m * 2) dead = true;
        if (p.life && p.age > p.life) dead = true;
        // fade in / out
        if (p.dying) { p.fade -= dt / 0.8; if (p.fade <= 0) dead = true; }
        else if (p.fade < 1) p.fade = M.min(1, p.fade + dt / 0.8);
        var a = p.base * this._flicker(p) * clamp(p.fade, 0, 1);
        if (p.layer === 'front') a = M.min(a, FRONT_ALPHA);
        p.alpha = a * this._bandMask(p.x, p.y);
      }
      if (!dead) ps[keep++] = p;
    }
    ps.length = keep;
    this._topUp(false, false);
  };

  /** brightness multiplier: stars/pollen twinkle softly, fireflies blink (mostly dim, bright pulses) */
  Weather.prototype._flicker = function (p) {
    var t = this.time;
    if (p.kind === 'firefly') {
      var s = 0.5 + 0.5 * M.sin(t * p.blink * 6.283 + p.ph);       // 0..1, one blink every 1.8–4 s
      return 0.12 + 0.88 * s * s * s;
    }
    return p.tw ? 0.6 + 0.4 * M.sin(t * p.tw * 2 + p.ph) : 1;
  };

  /** ambient particles fade out in the centre lane band near Tansy (lower part of the floor, middle 40–60 %) */
  Weather.prototype._bandMask = function (x, y) {
    var W = this.width, H = this.height, hz = this.horizonY;
    var dy = (y - hz) / M.max(1, H - hz);
    if (dy < 0.25) return 1;
    var dx = M.abs(x - W / 2) / (W * 0.5);           // 0 centre … 1 edge
    var inner = 0.4 + 0.2 * dy, outer = inner + 0.12;
    return clamp((dx - inner) / (outer - inner), 0, 1);
  };

  Weather.prototype._move = function (p, dt, k) {
    var t = this.time;
    switch (p.kind) {
      case 'mist':                    // slow sideways drift, a lazy vertical breathing; wraps around
        p.x += p.vx * dt; p.y = p.y0 + M.sin(t * 0.25 + p.ph) * 3 * k;
        if (p.vx > 0 && p.x > this.width + p.size * 0.6) p.x = -p.size * 0.6;
        if (p.vx < 0 && p.x < -p.size * 0.6) p.x = this.width + p.size * 0.6;
        break;
      case 'pollen':
        p.x0 += p.vx * dt; p.y += (p.vy + M.sin(t * 0.7 + p.ph * 2) * 3 * k) * dt;
        p.x = p.x0 + M.sin(t * p.sw + p.ph) * p.amp; p.rot += 0.2 * dt;
        break;
      case 'dragonfly': {             // hover (tiny jitter) → dart (critically damped spring toward the target)
        if (p.wait > 0) {
          p.wait -= dt;
          p.vx *= M.exp(-8 * dt); p.vy *= M.exp(-8 * dt);
          p.x += p.vx * dt + M.sin(t * 9 + p.ph) * 6 * k * dt; p.y += p.vy * dt + M.cos(t * 7 + p.ph) * 5 * k * dt;
          if (p.wait <= 0) this._dragonTarget(p);
        } else {
          var w0 = 7, ax = w0 * w0 * (p.tx - p.x) - 2 * w0 * p.vx, ay = w0 * w0 * (p.ty - p.y) - 2 * w0 * p.vy;
          p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          var sp = M.sqrt(p.vx * p.vx + p.vy * p.vy);
          if (sp > 20 * k) p.heading = M.atan2(p.vy, p.vx);
          if (M.abs(p.tx - p.x) + M.abs(p.ty - p.y) < 4 * k && sp < 30 * k) p.wait = this.rng.range(0.6, 2.2);
        }
        p.rot = p.heading + M.PI / 2;                     // the sprite faces up
        p.flap2 = 0.5 + 0.5 * M.abs(M.sin(t * 40 + p.ph)); // wing buzz
        break;
      }
      case 'leaf': {                  // pendulum: swings side to side, tilts with the swing, falls slower at the turns
        var ph = t * p.sw + p.ph, sw = M.sin(ph);
        p.y += p.vy * (0.55 + 0.45 * M.abs(M.cos(ph))) * dt;
        p.x = p.x0 + sw * p.amp; p.rot = 0.7 * M.cos(ph) + 0.3 * M.sin(t * 0.7 + p.ph);
        break;
      }
      case 'firefly':
        p.x = p.x0 + M.sin(t * p.wx + p.ph) * p.amp + M.sin(t * p.wx * 2.3 + p.ph * 2) * p.amp * 0.3;
        p.y = p.y0 + M.sin(t * p.wy + p.ph * 1.7) * p.amp * 0.6;
        p.x0 += M.sin(t * 0.1 + p.ph) * 3 * k * dt;
        break;
      case 'star':
        p.x -= 0.6 * k * dt; if (p.x < -10) p.x += this.width + 20;
        if (p.y > this.horizonY - 6) p.y = this.rng.range(6, M.max(8, this.horizonY - 8));
        break;
    }
  };

  TD.Weather = Weather;
})(window.TD = window.TD || {});
