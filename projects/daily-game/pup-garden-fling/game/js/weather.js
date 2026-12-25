/* Tinker's Puddle Fling — PGF.Weather: screen-space ambient particles per planet + bursts (DESIGN §5)
 *
 *   var wx = new PGF.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true, g: 0.6 });  // 0 sprinkle, 1 gumdrop, 2 cocoa, 3 nebula; g = gravity factor
 *                                                   // (optional, default = the planet's table value); old ones fade out
 *   wx.resize(w, h);  wx.setHorizon(groundPx);      // groundPx = screen y of the planet surface (default 0.78·h)
 *   wx.update(dt);
 *   wx.burst('plop' | 'fly' | 'land' | 'bump' | 'puff', x, y, n, opts);   // logical screen px
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'sky'|'back'|'front'}
 *     — `sprite` = 'p_<particle file>' (assets/default/particles/<name>.svg), `size` = drawn width in px (square
 *       sprites), `rot` radians (canvas convention, clockwise). layer 'sky' = behind the far hills, 'back' = behind
 *       Tinker, 'front' = over him.
 *
 * Gravity: every ambient fall/rise speed is × √gK and every burst's gravity is × gK, so Gumdrop Planet's dust and
 * confetti hang in the air and Cocoa Planet's crumbs drop briskly (wx.gK = the current factor).
 * Ambient:
 *   sprinkle → twinkle stars (sky) + rod sprinkles tumbling slowly down (sway + steady spin);
 *   gumdrop  → sugar dust + sparkles drifting UP slowly with a lazy sway (floaty);
 *   cocoa    → cocoa crumbs falling a bit faster with a spin + twinkle stars;
 *   nebula   → cotton-candy fluff wisps drifting sideways in three depth layers (far: small, slow, faint, 'sky';
 *              mid 'back'; near: big, faster, low on the screen, 'front') + a shooting comet every 3–7 s + stars;
 *   everywhere → 2–3 tiny wandering ambient shells (layer 'back') with a soft glow pulse.
 * Bursts:
 *   plop = sugar dust thrown up on gravity arcs + soft puffs spreading sideways along the ground;
 *   fly  = sparkles bursting out and slowing down (drag) + one soft glow that swells and fades;
 *   land = sprinkles confetti: n sprinkles across opts.width px popped UP, tumbling, falling back with gravity
 *          (opts.fall = px below y where they vanish, default 0.6·unit);
 *   bump = little stars spinning outward;
 *   puff = rocket zoom: 2–3 flame blobs (short, fast) + n smoke puffs (slower, growing) blown OPPOSITE to travel.
 *          opts.vx / opts.vy = Tinker's screen velocity (any scale, only the direction is used; screen y down);
 *          default = travelling up-right, so the exhaust goes down-left.
 * Unknown kinds are ignored. Sizes scale with the screen (k = min(W, H)/540; ambient ≤ 0.5 u).
 * Bounded: ambient ≤ CAP − RESERVE, all ≤ CAP (160).
 */
(function (PGF) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 160, RESERVE = 40;

  // ambient counts at 960×540 (× areaK); g = default gravity factor (same as World.LEVELS)
  var ZONES = [
    { key: 'sprinkle', g: 0.85, counts: { star: 14, sprinkle: 12, shell: 3 } },
    { key: 'gumdrop',  g: 0.6,  counts: { dust: 18, sparkle: 10, shell: 3 } },
    { key: 'cocoa',    g: 1.3,  counts: { crumb: 16, star: 10, shell: 3 } },
    { key: 'nebula',   g: 1.0,  counts: { fluffFar: 10, fluffMid: 7, fluffNear: 3, star: 8, shell: 2 }, comets: [3, 7] }
  ];
  var KINDS = ['star', 'sprinkle', 'dust', 'sparkle', 'crumb', 'fluffFar', 'fluffMid', 'fluffNear', 'shell'];
  var SPRITE = { star: 'p_star', sprinkle: 'p_sprinkle', dust: 'p_dust', sparkle: 'p_sparkle', crumb: 'p_crumb',
    fluffFar: 'p_fluff', fluffMid: 'p_fluff', fluffNear: 'p_fluff', shell: 'p_gem', comet: 'p_comet',
    puff: 'p_puff', flame: 'p_flame', glow: 'p_glow' };
  // fluff depth layers: size px (×k), sideways speed px/s (×k), alpha, y band (× ground), layer
  var FLUFF = {
    fluffFar:  { size: [16, 24], vx: [5, 9],   a: [0.3, 0.45],  y: [0.08, 0.55], layer: 'sky' },
    fluffMid:  { size: [26, 36], vx: [11, 17], a: [0.45, 0.6],  y: [0.15, 0.8],  layer: 'back' },
    fluffNear: { size: [40, 52], vx: [22, 30], a: [0.4, 0.55],  y: [0.82, 1.0],  layer: 'front' }
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new PGF.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0; this.gK = 1; this.fallK = 1; this.cometT = 0;
    this.groundY = null;
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }
  Weather.CAP = CAP;
  Weather.RESERVE = RESERVE;
  Weather.ZONES = ZONES;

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
  Weather.prototype.setLight = function () {};                         // kept for old callers
  Weather.prototype._ground = function () { return this.groundY !== null ? this.groundY : this.height * 0.78; };

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant), g = opts && +opts.g > 0 ? +opts.g : ZONES[this.zone].g;
    this.gK = g; this.fallK = M.sqrt(g);
    this.cometT = this.rng.range(1, 3);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (p.burst || p.kind === 'shell') continue;                     // shells live on every planet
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

  Weather.prototype._spawn = function (kind, anywhere) {
    var r = this.rng, W = this.width, H = this.height, k = this.k, gr = this._ground(), fk = this.fallK, p;
    if (kind === 'star' || kind === 'sparkle') {                         // twinkles (sparkles also drift up slowly)
      var spark = kind === 'sparkle';
      p = this._base(kind, r.range(0, W), r.range(spark ? 0.15 : 0.03, spark ? 0.95 : 0.7) * gr, (spark ? r.range(7, 12) : r.range(6, 11)) * k, spark ? 'back' : 'sky');
      p.life = r.range(1.6, 3.2); p.age = anywhere ? r.range(0, p.life) : 0; p.a = r.range(0.5, 0.9);
      if (spark) { p.vy = -r.range(8, 16) * k * fk; p.swing = r.range(6, 12) * k; p.w = r.range(0.6, 1.1); }
    } else if (kind === 'sprinkle' || kind === 'crumb') {                // falling, tumbling
      var crumb = kind === 'crumb';
      p = this._base(kind, r.range(-20, W), anywhere ? r.range(0, gr) : -14, (crumb ? r.range(8, 13) : r.range(10, 15)) * k, r.chance(0.3) ? 'front' : 'back');
      p.vy = (crumb ? r.range(38, 58) : r.range(14, 24)) * k * fk; p.vx = r.range(3, 9) * k;
      p.swing = (crumb ? r.range(3, 7) : r.range(8, 16)) * k; p.w = r.range(0.9, 1.6);
      p.spin = r.sign() * (crumb ? r.range(2, 4.5) : r.range(1, 2.6)); p.rot = r.range(0, TAU); p.a = crumb ? 0.9 : 0.85;
      p.flipX = r.chance(0.5);
    } else if (kind === 'dust') {                                        // floaty sugar dust rising lazily
      p = this._base(kind, r.range(0, W), anywhere ? r.range(0.05, 1) * gr : gr + 8, r.range(5, 9) * k, r.chance(0.25) ? 'front' : 'back');
      p.vy = -r.range(7, 14) * k * fk; p.vx = r.range(-3, 3) * k; p.swing = r.range(8, 16) * k; p.w = r.range(0.4, 0.8);
      p.spin = r.range(-0.6, 0.6); p.a = r.range(0.5, 0.8);
    } else if (FLUFF[kind]) {                                            // nebula wisps in depth layers
      var F = FLUFF[kind], dir = 1;
      p = this._base(kind, anywhere ? r.range(-30, W + 30) : -F.size[1] * k, r.range(F.y[0], F.y[1]) * gr, r.range(F.size[0], F.size[1]) * k, F.layer);
      p.vx = dir * r.range(F.vx[0], F.vx[1]) * k; p.bob = r.range(3, 8) * k; p.w = r.range(0.15, 0.35); p.a = r.range(F.a[0], F.a[1]);
      p.flipX = r.chance(0.5); p.rot = r.range(-0.2, 0.2);
    } else if (kind === 'shell') {                                         // tiny, slow wander + glow pulse
      p = this._base(kind, r.range(0, W), r.range(0.3, 0.92) * gr, r.range(7, 10) * k, 'back');
      p.ax = r.range(25, 55) * k; p.ay = r.range(12, 28) * k; p.f1 = r.range(0.08, 0.18); p.f2 = r.range(0.12, 0.25); p.a = 0.8;
      p.pulse = r.range(1.4, 2.4);
    } else if (kind === 'comet') {                                       // a shooting comet across the upper sky
      var right = r.chance(0.5), ang = r.range(12, 28) * M.PI / 180, sp = r.range(260, 380) * k;
      p = this._base(kind, right ? r.range(-0.1, 0.45) * W : r.range(0.55, 1.1) * W, r.range(0.02, 0.25) * gr, r.range(18, 26) * k, 'sky');
      p.vx = (right ? 1 : -1) * M.cos(ang) * sp; p.vy = M.sin(ang) * sp; p.life = r.range(1.0, 1.6); p.a = 0.95;
      p.rot = M.atan2(p.vy, p.vx); p.fade = 1;
    }
    if (kind !== 'comet') p.fade = anywhere ? 0.6 : 0;
    p.alpha = 0;
    this.particles.push(p);
    return p;
  };

  /** burst at screen (x, y): n ≈ count of the main sprite; opts {width, fall, vx, vy} (see header) */
  Weather.prototype.burst = function (kind, x, y, n, opts) {
    var r = this.rng, k = this.k, gk = this.gK, i, p, a, s, self = this;
    opts = opts || {};
    var room = function () { return self.particles.length < CAP; };
    n = n === undefined ? 8 : M.max(0, n | 0);
    if (kind === 'plop') {                                               // soft "poof" in the sugar sand
      for (i = 0; i < n && room(); i++) {
        a = -M.PI / 2 + r.range(-1.1, 1.1); s = r.range(80, 190) * k;
        p = this._mk('dust', x + r.range(-8, 8) * k, y - 3 * k, r.range(6, 10) * k, 'front', r.range(0.6, 1.0));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.g = 600 * k * gk; p.endY = y + 4 * k; p.spin = r.range(-3, 3);
      }
      for (i = 0; i < M.ceil(n / 2) && room(); i++) {
        var dir = i % 2 ? 1 : -1;
        p = this._mk('puff', x + dir * r.range(2, 14) * k, y - r.range(0, 6) * k, r.range(12, 18) * k, 'front', r.range(0.55, 0.9));
        p.vx = dir * r.range(60, 140) * k; p.vy = -r.range(5, 30) * k; p.drag = 4; p.grow = r.range(14, 22) * k; p.spin = r.range(-1.5, 1.5); p.a = 0.85;
      }
    } else if (kind === 'fly') {
      for (i = 0; i < n && room(); i++) {
        a = r.range(0, TAU); s = r.range(60, 150) * k;
        p = this._mk('sparkle', x, y, r.range(8, 14) * k, 'front', r.range(0.35, 0.6));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 5; p.spin = r.range(-6, 6);
      }
      if (room()) { p = this._mk('glow', x, y, 18 * k, 'front', 0.45); p.grow = 34 * k; p.a = 0.8; p.rot = 0; }
    } else if (kind === 'land') {                                        // sprinkles confetti popping up off the pad
      var wd = opts.width || 80 * k, fall = opts.fall || 0.6 * this.height / 9;
      for (i = 0; i < n && room(); i++) {
        var dx = (n > 1 ? i / (n - 1) - 0.5 : 0) * wd + r.range(-0.06, 0.06) * wd;
        a = -M.PI / 2 + (dx / M.max(1, wd)) * 1.2 + r.range(-0.25, 0.25); s = r.range(160, 260) * k;
        p = this._mk('sprinkle', x + dx, y + r.range(-3, 3) * k, r.range(9, 13) * k, 'front', r.range(1.1, 1.6));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.g = 700 * k * gk; p.drag = 1.2; p.spin = r.sign() * r.range(5, 11);
        p.endY = y + fall; p.delay = r.range(0, 0.12);
      }
    } else if (kind === 'bump') {
      for (i = 0; i < n && room(); i++) {
        a = TAU * i / M.max(1, n) + r.range(-0.3, 0.3); s = r.range(70, 130) * k;
        p = this._mk('star', x, y, r.range(10, 15) * k, 'front', r.range(0.5, 0.8));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 3.5; p.spin = r.sign() * r.range(6, 10); p.g = 80 * k * gk;
      }
    } else if (kind === 'puff') {                                        // rocket zoom: flame + smoke, opposite to travel
      var tx = opts.vx, ty = opts.vy;
      if (!(isFinite(tx) && isFinite(ty)) || tx * tx + ty * ty < 1e-9) { tx = 1; ty = -0.6; }
      var L = M.sqrt(tx * tx + ty * ty), ex = -tx / L, ey = -ty / L, base = M.atan2(ey, ex);
      for (i = 0; i < 5 && room(); i++) {                                  // visual QA: bigger, longer flames
        a = base + r.range(-0.25, 0.25); s = r.range(90, 150) * k;
        p = this._mk('flame', x + ex * 4 * k, y + ey * 4 * k, r.range(22, 30) * k, 'back', r.range(0.32, 0.45));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 4; p.shrink = true; p.rot = a - M.PI / 2;
      }
      for (i = 0; i < n && room(); i++) {
        a = base + r.range(-0.6, 0.6); s = r.range(40, 95) * k;
        p = this._mk('puff', x + ex * 8 * k + r.range(-4, 4) * k, y + ey * 8 * k + r.range(-4, 4) * k, r.range(8, 12) * k, 'back', r.range(0.5, 0.8));
        p.vx = M.cos(a) * s; p.vy = M.sin(a) * s; p.drag = 3.5; p.grow = 12 * k; p.spin = r.range(-2, 2); p.a = 0.8; p.delay = i * 0.03;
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
    var W = this.width, H = this.height, gr = this._ground(), t = this.time, r = this.rng, Z = ZONES[this.zone];
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i], dead = false;
      p.age += dt;
      if (p.burst) dead = this._updBurst(p, dt);
      else {
        if (p.fade < 1 && !p.dying) p.fade = M.min(1, p.fade + dt / 0.6);
        if (p.dying) { p.fade -= dt / 0.7; if (p.fade <= 0) dead = true; }
        var vis = M.max(0, p.fade), kd = p.kind;
        if (kd === 'star' || kd === 'sparkle') {
          var f = p.age / p.life;
          p.alpha = p.a * M.sin(M.PI * clamp(f, 0, 1)) * vis; p.rot += dt * 0.6;
          if (kd === 'sparkle') { p.y += p.vy * dt; p.x += p.swing * p.w * M.cos(p.w * t + p.ph) * dt; }
          if (f >= 1 || p.y < -10) {
            if (p.dying) dead = true;
            else { p.age = 0; p.x = r.range(0, W); p.y = r.range(kd === 'sparkle' ? 0.3 : 0.03, kd === 'sparkle' ? 1 : 0.7) * gr; p.life = r.range(1.6, 3.2); }
          }
        } else if (kd === 'sprinkle' || kd === 'crumb') {
          p.y += p.vy * dt; p.x += (p.vx + p.swing * p.w * M.cos(p.w * t + p.ph)) * dt; p.rot += p.spin * dt;
          p.alpha = p.a * vis;
          if (p.y > gr - 4) p.alpha *= clamp(1 - (p.y - gr + 4) / 14, 0, 1);
          if (p.y > gr + 12 || p.x > W + 30) { if (p.dying) dead = true; else { p.y = -14; p.x = r.range(-30, W * 0.95); p.age = 0; p.fade = 0; } }
        } else if (kd === 'dust') {
          p.y += p.vy * dt; p.x += (p.vx + p.swing * p.w * M.cos(p.w * t + p.ph)) * dt; p.rot += p.spin * dt;
          p.alpha = p.a * vis;
          if (p.y < 30) p.alpha *= clamp((p.y + 10) / 40, 0, 1);
          if (p.y < -10 || p.x < -20 || p.x > W + 20) { if (p.dying) dead = true; else { p.y = gr + 8; p.x = r.range(0, W); p.fade = 0; } }
        } else if (FLUFF[kd]) {
          p.x += p.vx * dt; p.y = p.y0 + p.bob * M.sin(p.w * TAU * t + p.ph); p.rot = 0.12 * M.sin(p.w * 2.1 * t + p.ph);
          p.alpha = p.a * vis;
          if (p.x > W + p.size) { if (p.dying) dead = true; else { p.x = -p.size; p.fade = 0; } }
        } else if (kd === 'shell') {
          p.x = p.x0 + p.ax * M.sin(TAU * p.f1 * t + p.ph); p.y = p.y0 + p.ay * M.sin(TAU * p.f2 * t + p.ph * 1.3);
          p.alpha = p.a * vis * (0.35 + 0.65 * (0.5 + 0.5 * M.sin(TAU * t / p.pulse + p.ph)));
          p.flipX = M.cos(TAU * p.f1 * t + p.ph) < 0;
        } else if (kd === 'comet') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          var fc = p.age / p.life;
          p.alpha = p.a * M.min(1, fc / 0.15, (1 - fc) / 0.35) * (p.dying ? vis : 1);
          if (fc >= 1) dead = true;
        }
      }
      if (dead) this.particles.splice(i, 1);
    }
    if (Z.comets) {                                                      // a shooting comet now and then
      this.cometT -= dt;
      if (this.cometT <= 0) { this.cometT = r.range(Z.comets[0], Z.comets[1]); if (this.particles.length < CAP - RESERVE / 2) this._spawn('comet', false); }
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
    var kd = p.kind;
    if (p.vy > 0 && p.endY !== undefined && p.y >= p.endY) return true;  // came back down to the ground / pad
    if (kd === 'glow') {
      p.size = p.size0 + p.grow * (1 - (1 - f) * (1 - f)); p.alpha = p.a * (1 - f); p.rot = 0;
    } else if (kd === 'puff') {
      p.size = p.size0 + p.grow * (1 - (1 - f) * (1 - f)); p.alpha = p.a * (1 - f); p.rot += p.spin * dt;
    } else if (kd === 'flame') {
      p.size = p.size0 * (1 - 0.6 * f); p.alpha = 1 - f * f;
    } else {
      if (p.spin) p.rot += p.spin * dt;
      p.alpha = f < 0.6 ? 1 : 1 - (f - 0.6) / 0.4;
      if (kd === 'sparkle') p.size = p.size0 * (1 - 0.5 * f);
    }
    return false;
  };

  PGF.Weather = Weather;
})(window.PGF = window.PGF || {});
