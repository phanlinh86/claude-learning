/* Nutmeg's Oasis Orbit — NOO.Weather: planet ambience (headless, deterministic particles; no DOM)
 *
 *   const wx = new NOO.Weather({ width: 960, height: 540, seed });
 *   wx.setLevel(zone, { instant })   // 0 dune, 1 mesa, 2 ring, 3 night (smooth ≈1.5 s hand-over)
 *   wx.update(dt, scrollSpeed)       // px/s of the oasis scroll
 *   wx.warp(on)                      // starry warp streaks between planets (≈1.2 s burst; warp(false) stops early)
 *   wx.steam(x, y)                   // one fountain spray puff (+ sometimes a water droplet) rising from (x, y)
 *   wx.burst(kind, x, y, n)          // 'sparkle' | 'bit' | 'dust'
 *   wx.gust() / wx.calm()            // no-ops (the fork's wind is gone; kept so old callers don't break)
 *   wx.particles → [{ sprite, x, y, size, rot, flipX, alpha, layer }]   (+ private fields)
 *
 * Planets (DESIGN.md §5):
 *   dune  — golden sand sparkles ('dust') drifting and glinting in the sunbeams (room) + a few faint big front motes,
 *           and a few small palm leaves ('outside_leaf') tumbling far away (outside).
 *   mesa  — soft sand-dust motes ('dust') drifting on a lazy breeze (outside, two depths) + a few glints ('sparkle', room).
 *   ring  — slow floating sand-glow motes ('seed', room, pulsing) + tiny shooting stars far away ('seed', outside).
 *   night — twinkle stars ('snowflake' = the star sprite) in 3 depth layers (outside, twinkling alpha) + firefly-like
 *           sand-glow motes ('seed', room).
 * Sprites used: dust, raindrop (fountain droplet), snowflake (star), steam (spray puff), wind (warp streak), sparkle,
 * bit, outside_leaf, seed.
 *
 * Coordinates are SCREEN px like NOO.World. `size` = drawn width in px (keep the sprite aspect).
 * Layers: 'outside' (far, seen through the arches), 'room' (in front of the arches, behind obstacles),
 * 'front' (over everything, sparse). Particles live in x ∈ [−pad, width+pad] (pad = 160) so letterboxed wide
 * screens are covered. Hard cap: 260 particles (enforced at insertion).
 */
(function (NOO) {
  'use strict';

  var TAU = Math.PI * 2;
  var CAP = 260;
  var PAD = 160;
  var PAR = { outside: 0.08, room: 0.35, front: 1.1 };   // scroll parallax per layer (DESIGN.md §4)

  // Ambient emitters per planet: n = steady count, size px (drawn width), alpha range, fall = base vy px/s,
  // depth (stars, dust) scales speed / parallax: far things move less.
  var ZONES = [
    [ // 0 dune (Honey Dune Planet): sand sparkles in the sunbeams + tiny far palm leaves tumbling on the breeze
      { kind: 'mote', sprite: 'dust', layer: 'room', n: 34, size: [4, 9], alpha: [0.35, 0.8], fall: [-4, 6] },
      { kind: 'mote', sprite: 'dust', layer: 'front', n: 3, size: [14, 20], alpha: [0.12, 0.25], fall: [-3, 4] },
      { kind: 'twinkle', sprite: 'sparkle', layer: 'room', n: 7, size: [8, 13], alpha: [0.5, 0.85], fall: [-5, 4] },
      { kind: 'oleaf', sprite: 'outside_leaf', layer: 'outside', n: 7, size: [8, 13], alpha: [0.8, 1], fall: [10, 25] }
    ],
    [ // 1 mesa (Rosy Rock Planet): dust motes on a lazy breeze in two depths far away + a few glints in the room
      { kind: 'dmote', sprite: 'dust', layer: 'outside', n: 30, size: [5, 8], alpha: [0.3, 0.55], fall: [-3, 3], depth: 0.5 },
      { kind: 'dmote', sprite: 'dust', layer: 'outside', n: 16, size: [9, 13], alpha: [0.4, 0.65], fall: [-4, 4], depth: 1 },
      { kind: 'mote', sprite: 'dust', layer: 'room', n: 14, size: [4, 7], alpha: [0.25, 0.55], fall: [-3, 5] },
      { kind: 'twinkle', sprite: 'sparkle', layer: 'room', n: 6, size: [8, 12], alpha: [0.45, 0.8], fall: [-4, 3] }
    ],
    [ // 2 ring (Ringed Sand Planet): slow floating sand-glow motes; shooting stars are spawned in update()
      { kind: 'glow', sprite: 'seed', layer: 'room', n: 16, size: [12, 20], alpha: [0.55, 0.85], fall: [-8, 4] },
      { kind: 'mote', sprite: 'dust', layer: 'outside', n: 18, size: [4, 7], alpha: [0.3, 0.5], fall: [-2, 2] }
    ],
    [ // 3 night (Twin-Moon Planet): stars in 3 depths (far / mid / near) twinkling in the sky + firefly-like glow motes
      { kind: 'star', sprite: 'snowflake', layer: 'outside', n: 34, size: [4, 6], alpha: [0.45, 0.7], fall: [0, 0], depth: 0.35 },
      { kind: 'star', sprite: 'snowflake', layer: 'outside', n: 18, size: [7, 10], alpha: [0.6, 0.85], fall: [0, 0], depth: 0.7 },
      { kind: 'star', sprite: 'snowflake', layer: 'outside', n: 9, size: [11, 15], alpha: [0.75, 0.95], fall: [0, 0], depth: 1 },
      { kind: 'glow', sprite: 'seed', layer: 'room', n: 12, size: [10, 16], alpha: [0.6, 0.9], fall: [-6, 6] }
    ]
  ];
  var SHOOT_EVERY = [1.6, 3.4];    // s between tiny shooting stars on the ring planet
  var WARP_T = 1.2;                // s of warp streaks after warp(true)
  var WARP_RATE = 34;              // streaks per second while warping (≈ 40 alive at once)

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(cur, target, rate, h) { return cur + (target - cur) * (1 - Math.exp(-rate * h)); }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new NOO.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = -1;
    this.t = 0;
    this.cap = CAP;
    this.warpT = 0;          // s of warp left
    this._warpAcc = 0;
    this._shootT = 1;        // s until the next shooting star (ring)
    this.setLevel(opts.zone || 0, { instant: true });
  }

  Weather.prototype.setLevel = function (zone, o) {
    zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(o && o.instant);
    if (zone === this.zone && !instant) return;
    this.zone = zone;
    var i, p;
    // retire the old ambient particles (fade out), keep transients
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      if (!p.ambient) continue;
      if (instant) this.particles.splice(i, 1);
      else p.dying = true;
    }
    this.emitters = ZONES[zone].map(function (e) { return { def: e, live: 0, acc: 0 }; });
    this._shootT = this.rng.range(0.5, 1.5);
    if (instant) for (i = 0; i < this.emitters.length; i++) {
      var em = this.emitters[i];
      while (em.live < em.def.n && this._ambient(em, true)) { /* fill */ }
    }
  };

  Weather.prototype.gust = function () {};
  Weather.prototype.calm = function () {};

  /** Starry warp between planets: streaks fly right → left fast for WARP_T s. */
  Weather.prototype.warp = function (on) {
    if (on) { this.warpT = WARP_T; } else { this.warpT = 0; this._warpAcc = 0; }
  };

  Weather.prototype._add = function (p) {
    if (this.particles.length >= this.cap) return null;
    if (p.flipX === undefined) p.flipX = 1;
    if (p.rot === undefined) p.rot = 0;
    this.particles.push(p);
    return p;
  };

  /** Spawn one ambient particle for an emitter. anywhere = random position on screen (else at the right edge);
   * fadeIn = start invisible and fade in over 0.8 s (refills), else fully visible (instant fill). */
  Weather.prototype._ambient = function (em, anywhere, fadeIn) {
    var r = this.rng, d = em.def, W = this.width, H = this.height;
    var p = {
      sprite: d.sprite, layer: d.layer, kind: d.kind, ambient: true, em: em,
      size: r.range(d.size[0], d.size[1]), a0: r.range(d.alpha[0], d.alpha[1]), alpha: 0, fade: anywhere && !fadeIn ? 1 : 0,
      x: r.range(-PAD, W + PAD), y: r.range(60, 450), vx: 0, vy: r.range(d.fall[0], d.fall[1]),
      rot: 0, flipX: 1, ph: r.range(0, TAU), spin: r.range(-1, 1), depth: d.depth || 1, dying: false
    };
    if (d.kind === 'twinkle') { p.tw = r.range(1.2, 2.4); p.spin = r.range(-0.6, 0.6); p.rot = r.range(0, TAU); p.vx = r.range(-8, 8); }
    if (d.kind === 'dmote') { p.y = r.range(150, 430); p.vx = -r.range(8, 16) * p.depth; }      // lazy breeze to the left
    if (d.kind === 'oleaf') {
      // small far palm leaf, carried left by the breeze, tumbling (flipX = cos of a phase)
      p.vx = -r.range(30, 55); p.y = r.range(120, 360);
      if (!anywhere) p.x = W + PAD - 1;
    }
    if (d.kind === 'glow') {
      // a sand-glow mote: drifts slowly on a Lissajous wander around a base point, pulses softly
      p.bx = p.x; p.by = r.range(90, 420); p.vx = -r.range(4, 12);
      p.ax = r.range(10, 22); p.ay = r.range(8, 16); p.wx = r.range(0.25, 0.45); p.wy = r.range(0.35, 0.6);
      p.pulse = r.range(0.8, 1.6);
    }
    if (d.kind === 'star') {
      // fixed in the night sky; nearer stars a little bigger, brighter and moving a bit more with the scroll
      p.y = r.range(10, 330 - 120 * (1 - p.depth)); p.tw = r.range(0.6, 1.8) / (0.6 + 0.4 * p.depth);
      p.rot = r.range(0, TAU); p.spin = r.range(-0.15, 0.15);
    }
    if (!this._add(p)) return null;
    em.live++;
    return p;
  };

  /** Fountain spray: a soft puff rising from (x, y), and now and then a water droplet that arcs up and falls back. */
  Weather.prototype.steam = function (x, y) {
    var r = this.rng;
    var puff = this._add({ sprite: 'steam', layer: 'room', kind: 'steam', x: x + r.range(-6, 6), y: y, vx: r.range(-8, 8), vy: -r.range(60, 90),
      size: r.range(18, 26), grow: r.range(30, 42), life: 0, maxLife: r.range(1.1, 1.5), a0: r.range(0.55, 0.75), alpha: 0.6,
      rot: r.range(0, TAU), spin: r.range(-0.8, 0.8), par: 1.0 });
    if (r.chance(0.5)) {
      // ballistic droplet: up 140–220 px/s, gravity 600 → apex 16–40 px, lands back near the basin; rot follows velocity
      var vx = r.range(-40, 40), vy = -r.range(140, 220);
      this._add({ sprite: 'raindrop', layer: 'room', kind: 'drop', x: x + r.range(-10, 10), y: y + 4, vx: vx, vy: vy, g: 600, drag: 0.4,
        size: r.range(5, 8), life: 0, maxLife: r.range(0.55, 0.8), a0: r.range(0.6, 0.85), alpha: 0, rot: Math.atan2(-vx, vy), spin: 0, par: 1 });
    }
    return puff;
  };

  Weather.prototype.burst = function (kind, x, y, n) {
    var r = this.rng, out = 0;
    n = n || 10;
    for (var i = 0; i < n; i++) {
      var ang = r.range(0, TAU), sp;
      var p;
      if (kind === 'sparkle') {
        sp = r.range(80, 220);
        p = { sprite: 'sparkle', layer: 'front', kind: 'sparkle', size: r.range(12, 22), g: 0, drag: 3.5, maxLife: r.range(0.45, 0.75) };
      } else if (kind === 'bit') {
        sp = r.range(60, 180);
        p = { sprite: 'bit', layer: 'front', kind: 'bit', size: r.range(8, 13), g: 380, drag: 1.2, maxLife: r.range(0.6, 0.95) };
      } else {
        sp = r.range(30, 90);
        p = { sprite: 'dust', layer: 'front', kind: 'puff', size: r.range(8, 16), g: -20, drag: 2.5, maxLife: r.range(0.5, 0.8) };
      }
      p.x = x; p.y = y; p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp - (kind === 'bit' ? 80 : 0);
      p.life = 0; p.a0 = 1; p.alpha = 1; p.rot = r.range(0, TAU); p.spin = r.range(-6, 6); p.par = 0;
      if (this._add(p)) out++;
    }
    return out;
  };

  /** A tiny shooting star far away (ring planet): a fast 'seed' glint sliding down-left across the upper sky. */
  Weather.prototype._shootingStar = function () {
    var r = this.rng, sp = r.range(320, 460), ang = Math.PI - r.range(0.25, 0.5);   // moving left and a little down
    var vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp;
    return this._add({ sprite: 'seed', layer: 'outside', kind: 'shoot', x: r.range(200, this.width + PAD), y: r.range(20, 170), vx: vx, vy: vy,
      size: r.range(9, 13), life: 0, maxLife: r.range(0.6, 0.9), a0: r.range(0.75, 1), alpha: 0, rot: Math.atan2(vy, vx), spin: 0, par: 0 });
  };

  Weather.prototype.update = function (dt, scrollSpeed) {
    dt = clamp(+dt || 0, 0, 0.1);
    scrollSpeed = scrollSpeed || 0;
    var r = this.rng, W = this.width, H = this.height, i, p, e;
    this.t += dt;

    // top up ambient emitters (gradual after a level change; sky things fade in where they are)
    for (i = 0; i < this.emitters.length; i++) {
      e = this.emitters[i];
      if (e.live < e.def.n) {
        e.acc += dt * e.def.n / 1.5;                    // refill over ≈1.5 s
        while (e.acc >= 1 && e.live < e.def.n) { e.acc -= 1; if (!this._ambient(e, e.def.kind !== 'oleaf', true)) break; }
        if (e.acc > 4) e.acc = 4;
      }
    }
    // ring planet: now and then a tiny shooting star far away
    if (this.zone === 2) {
      this._shootT -= dt;
      if (this._shootT <= 0) { this._shootT = r.range(SHOOT_EVERY[0], SHOOT_EVERY[1]); this._shootingStar(); }
    }
    // warp between planets: long pale streaks rushing right → left (the sprite is horizontal; flipX −1 so the curl is upright)
    if (this.warpT > 0) {
      this.warpT = Math.max(0, this.warpT - dt);
      this._warpAcc += dt * WARP_RATE;
      while (this._warpAcc >= 1) {
        this._warpAcc -= 1;
        var sp = r.range(900, 1300);
        this._add({ sprite: 'wind', layer: 'front', kind: 'warp', x: W + PAD * 0.5 + r.range(0, 120), y: r.range(50, 450), vx: -sp, vy: 0,
          size: r.range(220, 380), life: 0, maxLife: 1.4, a0: r.range(0.55, 0.9), alpha: 0, rot: 0, par: 0, flipX: -1 });   // visual QA: wide + on the front layer so it reads on pale skies
      }
    } else this._warpAcc = 0;

    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      var par = p.par !== undefined ? p.par : PAR[p.layer];
      var dead = false;
      if (p.ambient) {
        p.ph += dt;
        p.fade = clamp(p.fade + (p.dying ? -dt / 1.0 : dt / 0.8), 0, 1);
        if (p.kind === 'mote') {
          // a sand sparkle in a sunbeam: brownian-ish wander, slow glint
          p.vx = approach(p.vx, Math.sin(p.ph * 0.7 + p.spin * 3) * 10, 0.8, dt);
          p.x += (p.vx - scrollSpeed * par) * dt;
          p.y += (p.vy * 0.3 + Math.sin(p.ph * 0.9 + p.spin) * 6) * dt;
          if (p.y < 50) p.y = 450; else if (p.y > 460) p.y = 60;
          p.alpha = p.a0 * p.fade * (0.7 + 0.3 * Math.sin(p.ph * 2.1 + p.spin * 5));
        } else if (p.kind === 'dmote') {
          // dust on a lazy breeze: steady leftward drift whose strength breathes slowly (a 9–14 s cycle), a soft bob
          var breeze = 0.6 + 0.4 * Math.sin(this.t * 0.55 + p.spin);
          p.x += (p.vx * breeze - scrollSpeed * par * p.depth) * dt;
          p.y += (p.vy * 0.3 + Math.sin(p.ph * 0.6 + p.spin * 2) * 5 * p.depth) * dt;
          if (p.y < 130) p.y = 430; else if (p.y > 440) p.y = 140;
          p.alpha = p.a0 * p.fade;
        } else if (p.kind === 'twinkle') {
          // a glint: drifts slowly, turns, flashes bright then almost gone
          p.x += (p.vx + Math.sin(p.ph * 0.5 + p.spin * 4) * 6 - scrollSpeed * par) * dt;
          p.y += (p.vy * 0.4 + Math.cos(p.ph * 0.6 + p.spin) * 5) * dt;
          p.rot += p.spin * dt;
          if (p.y < 50) p.y = 450; else if (p.y > 460) p.y = 60;
          var tw = 0.5 + 0.5 * Math.sin(p.ph * p.tw + p.spin * 7);
          p.alpha = p.a0 * p.fade * (0.08 + 0.92 * tw * tw * tw);
        } else if (p.kind === 'oleaf') {
          // a tiny far palm leaf on the breeze: flutters down and up (sine), tumbles (rot + flipX), drifts left
          p.x += (p.vx - scrollSpeed * par) * dt;
          p.y += (p.vy * 0.3 + Math.sin(p.ph * 1.8 + p.spin) * 22) * dt;
          p.rot += 1.6 * (p.spin >= 0 ? 1 : -1) * dt;
          p.flipX = Math.cos(p.ph * 2.2 + p.spin * 3);
          p.alpha = p.a0 * p.fade;
          if (p.y > 380) p.y = 120; else if (p.y < 100) p.y = 360;
          if (p.x < -PAD) { if (p.dying) dead = true; else { p.x = W + PAD; p.y = r.range(120, 360); } }
        } else if (p.kind === 'glow') {
          // sand-glow mote / firefly: base point drifts slowly left with the parallax; Lissajous wander; soft pulse
          p.bx += (p.vx - scrollSpeed * par) * dt;
          p.by += p.vy * 0.2 * dt;
          if (p.by < 80) p.by = 420; else if (p.by > 430) p.by = 90;
          if (p.bx < -PAD) p.bx += W + 2 * PAD; else if (p.bx > W + PAD) p.bx -= W + 2 * PAD;
          p.x = p.bx + Math.sin(p.ph * p.wx * TAU / 2 + p.spin * 3) * p.ax;
          p.y = p.by + Math.sin(p.ph * p.wy * TAU / 2 + p.spin * 5) * p.ay;
          var pl = 0.5 + 0.5 * Math.sin(p.ph * p.pulse * TAU / 2 + p.spin * 4);
          p.alpha = p.a0 * p.fade * (0.35 + 0.65 * pl * pl);
        } else if (p.kind === 'star') {
          // fixed star: parallax by depth (far stars hardly move), twinkle = sharp brightening on a slow sine
          p.x -= scrollSpeed * par * 0.5 * p.depth * dt;
          p.rot += p.spin * dt;
          var st = 0.5 + 0.5 * Math.sin(p.ph * p.tw * TAU / 2 + p.spin * 20);
          p.alpha = p.a0 * p.fade * (0.3 + 0.7 * st * st);
        }
        if (p.kind !== 'glow') { if (p.x < -PAD) p.x += W + 2 * PAD; else if (p.x > W + PAD) p.x -= W + 2 * PAD; }
        if (p.dying && p.fade <= 0) dead = true;
        if (dead) p.em.live--;
      } else {
        p.life += dt;
        var k = p.life / p.maxLife;
        if (k >= 1) dead = true;
        else if (p.kind === 'steam') {
          p.vy = approach(p.vy, -35, 1.2, dt);
          p.x += (p.vx - scrollSpeed * par) * dt; p.y += p.vy * dt;
          p.size += p.grow * dt; p.rot += p.spin * dt;
          p.alpha = p.a0 * Math.min(1, k * 6) * (1 - k) * (1 - k);
        } else if (p.kind === 'drop') {
          var dd = Math.exp(-p.drag * dt);
          p.vx *= dd; p.vy = p.vy * dd + p.g * dt;
          p.x += (p.vx - scrollSpeed * par) * dt; p.y += p.vy * dt;
          p.rot = Math.atan2(-p.vx, p.vy);            // the droplet sprite points down: align it with the velocity
          p.alpha = p.a0 * Math.min(1, k * 8, (1 - k) * 4);
        } else if (p.kind === 'warp' || p.kind === 'shoot') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.alpha = p.a0 * Math.min(1, k * 6, (1 - k) * 3);
          if (p.x < -PAD || p.y > H + 60) dead = true;
        } else {
          var dr = Math.exp(-p.drag * dt);
          p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
          p.x += (p.vx - scrollSpeed * (p.par || 0)) * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          p.alpha = p.a0 * (1 - k) * (k < 0.15 ? k / 0.15 : 1);
          if (p.kind === 'sparkle') p.size *= Math.exp(-0.8 * dt);
        }
        p.alpha = clamp(p.alpha, 0, 1);
      }
      if (dead) this.particles.splice(i, 1);
    }
  };

  Weather.CAP = CAP;
  Weather.WARP_T = WARP_T;
  NOO.Weather = Weather;
})(window.NOO = window.NOO || {});
