/* Plink's Rain Song — PRS.Weather (headless particles; no DOM)
 *
 *   const wx = new PRS.Weather({ width: 960, height: 540, seed });
 *   wx.setLevel(zone, { instant })      // 0 gate, 1 pond, 2 patch, 3 night (smooth ≈1.5 s hand-over)
 *   wx.update(dt, scrollSpeed, wind)    // wind = world.wind (optional: uses lean / dir / k / phase)
 *   wx.gust(dir) / wx.calm()            // forward the world's gust / gustEnd events: 'fwd'|'back'|'up'|'down'
 *   wx.splash(x, y, n)                  // water droplets arcing up and falling back (puddle splash, pad landing)
 *   wx.burst(kind, x, y, n)             // 'sparkle' | 'drop' | 'petal' | 'leaf'
 *   wx.particles → [{ sprite, x, y, size, rot, flipX, alpha, layer }]   (+ private fields)
 *
 * Screen px like PRS.World. `size` = drawn WIDTH in px (keep the sprite aspect: raindrop 10×30 → h = 3·size,
 * wind 120×16). rot is radians, clockwise. Layers: 'back' (behind the far scenery edge), 'mid' (between the
 * mid scenery and the platforms), 'front' (over everything, sparse). Particles live in x ∈ [−pad, width+pad]
 * (pad 160) so letterboxed wide screens are covered. Hard cap 260 (transients are dropped first when full).
 * Ambient particles wrap around, so the count stays steady; its own RNG (not part of world determinism).
 */
(function (PRS) {
  'use strict';

  var TAU = Math.PI * 2;
  var CAP = 260;
  var PAD = 160;
  var PAR = { back: 0.3, mid: 0.6, front: 1.1 };   // scroll parallax per layer
  var DIRV = { up: [0, -1], down: [0, 1], back: [-1, 0], fwd: [1, 0] };

  // ambient emitters per zone: n = steady count, size = drawn width px, fall px/s, slant = vx/vy at rest
  var ZONES = [
    [ // 0 gate: light morning drizzle, back + a few front streaks
      { kind: 'rain', sprite: 'raindrop', layer: 'back', n: 55, size: [3, 4.5], alpha: [0.3, 0.5], fall: [480, 600], slant: -0.12 },
      { kind: 'rain', sprite: 'raindrop', layer: 'front', n: 14, size: [5, 7], alpha: [0.35, 0.55], fall: [700, 820], slant: -0.12 }
    ],
    [ // 1 pond: steady noon rain, more front drops
      { kind: 'rain', sprite: 'raindrop', layer: 'back', n: 70, size: [3.5, 5], alpha: [0.35, 0.55], fall: [560, 700], slant: -0.18 },
      { kind: 'rain', sprite: 'raindrop', layer: 'mid', n: 30, size: [4.5, 6], alpha: [0.4, 0.6], fall: [650, 780], slant: -0.18 },
      { kind: 'rain', sprite: 'raindrop', layer: 'front', n: 24, size: [6, 8], alpha: [0.45, 0.65], fall: [800, 950], slant: -0.18 }
    ],
    [ // 2 patch: the rain stops; blown leaves and petals tumble past
      { kind: 'leaf', sprite: 'leaf', layer: 'mid', n: 14, size: [16, 24], alpha: [0.85, 1], fall: [25, 55] },
      { kind: 'leaf', sprite: 'petal', layer: 'mid', n: 16, size: [10, 15], alpha: [0.8, 1], fall: [18, 40] },
      { kind: 'leaf', sprite: 'leaf', layer: 'front', n: 4, size: [24, 30], alpha: [0.9, 1], fall: [35, 60] }
    ],
    [ // 3 night: fireflies wandering, a little mist, a few drops
      { kind: 'firefly', sprite: 'firefly', layer: 'mid', n: 26, size: [10, 16], alpha: [0.6, 1], fall: [0, 0] },
      { kind: 'mist', sprite: 'mist', layer: 'mid', n: 7, size: [120, 200], alpha: [0.08, 0.16], fall: [0, 0] },
      { kind: 'rain', sprite: 'raindrop', layer: 'back', n: 16, size: [3, 4], alpha: [0.2, 0.35], fall: [450, 560], slant: -0.1 }
    ]
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(cur, target, rate, h) { return cur + (target - cur) * (1 - Math.exp(-rate * h)); }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new PRS.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = -1;
    this.windK = 0;          // 0..1 eased gust strength (internal, from gust()/calm())
    this.windX = 0; this.windY = 0;
    this.lean = 0;           // −1..1 how far rain/leaves lean (from world.wind.lean when given)
    this.dir = '';
    this._windTarget = 0;
    this._streakAcc = 0;
    this.t = 0;
    this.cap = CAP;
    this.setLevel(opts.zone || 0, { instant: true });
  }

  Weather.prototype.setLevel = function (zone, o) {
    zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(o && o.instant);
    if (zone === this.zone && !instant) return;
    this.zone = zone;
    var i, p;
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      if (!p.ambient) continue;
      if (instant) this.particles.splice(i, 1);
      else p.dying = true;
    }
    this.emitters = ZONES[zone].map(function (e) { return { def: e, live: 0, acc: 0 }; });
    if (instant) for (i = 0; i < this.emitters.length; i++) {
      var em = this.emitters[i];
      while (em.live < em.def.n && this._ambient(em, true)) { /* fill */ }
    }
  };

  Weather.prototype.gust = function (dir) {
    var v = DIRV[dir];
    if (!v) return;
    this._windTarget = 1; this.dir = dir;
    this.windX = v[0]; this.windY = v[1];
  };
  Weather.prototype.calm = function () { this._windTarget = 0; };

  Weather.prototype._add = function (p, transient) {
    if (this.particles.length >= this.cap) {
      if (!transient) return null;
      // full: a transient (splash/burst) replaces the oldest transient, never the ambient weather
      var j = -1;
      for (var i = 0; i < this.particles.length; i++) if (!this.particles[i].ambient) { j = i; break; }
      if (j < 0) return null;
      this.particles.splice(j, 1);
    }
    if (p.flipX === undefined) p.flipX = 1;
    if (p.rot === undefined) p.rot = 0;
    this.particles.push(p);
    return p;
  };

  /** One ambient particle. anywhere = random position on screen (instant fill). */
  Weather.prototype._ambient = function (em, anywhere) {
    var r = this.rng, d = em.def, W = this.width, H = this.height;
    var p = {
      sprite: d.sprite, layer: d.layer, kind: d.kind, ambient: true, em: em,
      size: r.range(d.size[0], d.size[1]), a0: r.range(d.alpha[0], d.alpha[1]), alpha: 0, fade: anywhere ? 1 : 0,
      x: r.range(-PAD, W + PAD), y: anywhere ? r.range(0, H) : r.range(-60, -10), vx: 0, vy: r.range(d.fall[0], d.fall[1]),
      rot: 0, flipX: 1, ph: r.range(0, TAU), spin: r.range(-1, 1), dying: false, slant: d.slant || 0
    };
    if (d.kind === 'rain') { p.vx = p.slant * p.vy; p.rot = Math.atan2(-p.vx, p.vy); }
    else if (d.kind === 'leaf') { p.vx = -r.range(40, 90); p.y = r.range(40, 440); if (!anywhere) p.x = W + PAD - 1; p.rot = r.range(0, TAU); }
    else if (d.kind === 'firefly') { p.y = r.range(150, 470); p.hx = p.x; p.hy = p.y; }
    else if (d.kind === 'mist') { p.y = r.range(380, 500); p.vx = -r.range(4, 12); }
    if (!this._add(p)) return null;
    em.live++;
    return p;
  };

  /** Water droplets arcing up from (x, y) and falling back (a splash). */
  Weather.prototype.splash = function (x, y, n) {
    var r = this.rng, out = 0;
    n = n || 12;
    for (var i = 0; i < n; i++) {
      var ang = -Math.PI / 2 + r.range(-1.05, 1.05), sp = r.range(160, 360);
      var p = { sprite: 'drop', layer: 'front', kind: 'droplet', x: x + r.range(-10, 10), y: y - 2,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 1100, drag: 0.6, size: r.range(6, 12), life: 0,
        maxLife: r.range(0.55, 0.9), a0: r.range(0.75, 1), alpha: 1, rot: 0, spin: 0, par: 1, floor: y + 6 };
      if (this._add(p, true)) out++;
    }
    return out;
  };

  Weather.prototype.burst = function (kind, x, y, n) {
    var r = this.rng, out = 0;
    n = n || 10;
    for (var i = 0; i < n; i++) {
      var ang = r.range(0, TAU), sp, p;
      if (kind === 'sparkle') {
        sp = r.range(80, 220);
        p = { sprite: 'sparkle', layer: 'front', kind: 'sparkle', size: r.range(12, 22), g: 0, drag: 3.5, maxLife: r.range(0.45, 0.75) };
      } else if (kind === 'drop') {
        sp = r.range(90, 220); ang = -Math.PI / 2 + r.range(-1.2, 1.2);
        p = { sprite: 'drop', layer: 'front', kind: 'bit', size: r.range(6, 10), g: 900, drag: 0.8, maxLife: r.range(0.5, 0.8) };
      } else if (kind === 'petal' || kind === 'leaf') {
        sp = r.range(60, 160);
        p = { sprite: kind, layer: 'front', kind: 'flutter', size: kind === 'leaf' ? r.range(14, 20) : r.range(9, 13), g: 120, drag: 2.2, maxLife: r.range(0.8, 1.2) };
      } else return out;
      p.x = x; p.y = y; p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
      p.life = 0; p.a0 = 1; p.alpha = 1; p.rot = r.range(0, TAU); p.spin = r.range(-6, 6); p.par = 1;
      if (this._add(p, true)) out++;
    }
    return out;
  };

  Weather.prototype.update = function (dt, scrollSpeed, wind) {
    dt = clamp(+dt || 0, 0, 0.1);
    scrollSpeed = scrollSpeed || 0;
    var r = this.rng, W = this.width, H = this.height, i, p, e;
    this.t += dt;
    // wind: prefer the world's state (exact sync), else the gust()/calm() easing
    if (wind) {
      var gusting = wind.phase === 'gust' && wind.dir;
      if (gusting && wind.dir !== this.dir) this.gust(wind.dir);
      this.windK = gusting ? wind.k : approach(this.windK, 0, 1.4, dt);
      this.lean = wind.lean || 0;
    } else {
      this.windK = approach(this.windK, this._windTarget, this._windTarget > this.windK ? 2.2 : 1.4, dt);
      this.lean = this.windX * this.windK;
    }
    var g = this.windK, lean = this.lean, gy = this.windY * g;

    // top up ambient emitters (gradual after a chapter change)
    for (i = 0; i < this.emitters.length; i++) {
      e = this.emitters[i];
      if (e.live < e.def.n) {
        e.acc += dt * e.def.n / 1.5;
        while (e.acc >= 1 && e.live < e.def.n) { e.acc -= 1; if (!this._ambient(e, e.def.kind === 'firefly' || e.def.kind === 'mist')) break; }
        if (e.acc > 4) e.acc = 4;
      }
    }
    // wind streaks over everything while gusting, flying along the gust (sideways from the upwind edge;
    // up/down rise/fall and drift left with the scroll). Sprite is horizontal: rot = motion direction,
    // leftward streaks use flipX −1 so the curl is never upside down.
    if (g > 0.3) {
      this._streakAcc += dt * 9 * g;
      while (this._streakAcc >= 1) {
        this._streakAcc -= 1;
        var sp = r.range(420, 560), sx, sy, vx, vy;
        if (this.windX < 0) { sx = W + PAD * 0.5; sy = r.range(60, 460); vx = -sp; vy = r.range(-25, 25); }
        else if (this.windX > 0) { sx = -PAD * 0.5; sy = r.range(60, 460); vx = sp * 0.9; vy = r.range(-25, 25); }
        else { sp *= 0.7; sx = r.range(-40, W + 80); vx = -r.range(40, 90); if (this.windY < 0) { sy = 500; vy = -sp; } else { sy = 30; vy = sp; } }
        this._add({ sprite: 'wind', layer: 'front', kind: 'streak', x: sx, y: sy, vx: vx, vy: vy, size: r.range(80, 130), life: 0,
          maxLife: r.range(1.3, 1.9), a0: r.range(0.45, 0.7), alpha: 0, rot: 0, par: 0, flipX: vx < 0 ? -1 : 1 }, true);
      }
    } else this._streakAcc = 0;

    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      var par = p.par !== undefined ? p.par : PAR[p.layer];
      var dead = false;
      if (p.ambient) {
        p.ph += dt;
        p.fade = clamp(p.fade + (p.dying ? -dt / 1.0 : dt / 0.8), 0, 1);
        if (p.kind === 'rain') {
          // slant leans with the wind (lean −1 headwind → rain blows left, +1 tailwind → right); up gusts slow the fall
          var rvy = p.vy * (1 + 0.25 * gy), rvx = (p.slant + 0.55 * lean) * rvy;
          p.x += (rvx - scrollSpeed * par) * dt; p.y += rvy * dt;
          p.rot = Math.atan2(-rvx, rvy);
          p.alpha = p.a0 * p.fade;
          if (p.y > H + 40) { if (p.dying) dead = true; else { p.y = r.range(-60, -10); p.x = r.range(-PAD, W + PAD); } }
        } else if (p.kind === 'leaf') {
          // tumbling leaf/petal on the breeze; gusts blow it along and make it tumble faster
          p.x += (p.vx * (1 + 0.5 * g) + lean * 260 - scrollSpeed * par * 0.5) * dt;
          p.y += (p.vy * 0.5 + Math.sin(p.ph * 2 + p.spin) * 35 + gy * 90) * dt;
          p.rot += (1.6 + 4 * g) * (p.spin >= 0 ? 1 : -1) * dt;
          p.flipX = Math.cos(p.ph * (2.2 + 2 * g) + p.spin * 3);
          p.alpha = p.a0 * p.fade;
          if (p.y > 470) p.y = 40; else if (p.y < 20) p.y = 440;
          if (p.x < -PAD) { if (p.dying) dead = true; else { p.x = W + PAD; p.y = r.range(40, 430); } }
          else if (p.x > W + PAD) { if (p.dying) dead = true; else { p.x = -PAD; p.y = r.range(40, 430); } }
        } else if (p.kind === 'firefly') {
          // slow wander around a drifting home point; soft blink
          p.hx -= scrollSpeed * par * dt * 0.5;
          p.hx += lean * 40 * dt; p.hy += gy * 25 * dt;
          var tx = p.hx + Math.sin(p.ph * 0.7 + p.spin * 4) * 40, ty = p.hy + Math.sin(p.ph * 1.1 + p.spin * 7) * 25;
          p.x = approach(p.x, tx, 1.5, dt); p.y = approach(p.y, ty, 1.5, dt);
          p.alpha = p.a0 * p.fade * (0.45 + 0.55 * Math.max(0, Math.sin(p.ph * 1.7 + p.spin * 9)));
          if (p.hy < 140) p.hy = 140; else if (p.hy > 475) p.hy = 475;
          if (p.hx < -PAD) { p.hx += W + 2 * PAD; p.x = p.hx; } else if (p.hx > W + PAD) { p.hx -= W + 2 * PAD; p.x = p.hx; }
          if (p.dying && p.fade <= 0) dead = true;
        } else if (p.kind === 'mist') {
          p.x += (p.vx + lean * 50 - scrollSpeed * par * 0.4) * dt;
          p.y += Math.sin(p.ph * 0.3 + p.spin) * 3 * dt;
          p.alpha = p.a0 * p.fade;
        }
        if (p.kind !== 'firefly') { if (p.x < -PAD - 100) p.x += W + 2 * PAD + 100; else if (p.x > W + PAD + 100) p.x -= W + 2 * PAD + 100; }
        if (p.dying && p.fade <= 0) dead = true;
        if (dead) p.em.live--;
      } else {
        p.life += dt;
        var k = p.life / p.maxLife;
        if (k >= 1) dead = true;
        else if (p.kind === 'streak') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.rot = p.vx < 0 ? Math.atan2(-p.vy, -p.vx) : Math.atan2(p.vy, p.vx);
          p.alpha = p.a0 * Math.min(1, k * 5, (1 - k) * 4) * Math.min(1, g * 1.5);
          if (p.x < -PAD || p.x > W + PAD || p.y < -60 || p.y > H + 60) dead = true;
        } else {
          var dr = Math.exp(-p.drag * dt);
          p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
          p.x += (p.vx - scrollSpeed * par) * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          if (p.kind === 'droplet') {
            p.rot = Math.atan2(p.vy, p.vx);
            if (p.vy > 0 && p.y > p.floor) dead = true;              // back in the puddle
            p.alpha = p.a0 * (1 - k * k);
          } else {
            p.alpha = (1 - k) * (k < 0.15 ? k / 0.15 : 1);
            if (p.kind === 'sparkle') p.size *= Math.exp(-0.8 * dt);
            if (p.kind === 'flutter') { p.flipX = Math.cos(p.life * 9 + p.spin); p.vx += lean * 120 * dt; }
          }
        }
      }
      if (dead) this.particles.splice(i, 1);
    }
  };

  Weather.CAP = CAP;
  Weather.ZONES = ZONES;
  PRS.Weather = Weather;
})(window.PRS = window.PRS || {});
