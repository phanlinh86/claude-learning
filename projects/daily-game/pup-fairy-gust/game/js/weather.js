/* Ziggy's Windy Wood — ZWW.Weather (headless, deterministic particles; no DOM)
 *
 *   const wx = new ZWW.Weather({ width: 960, height: 540, seed });
 *   wx.setLevel(zone, { instant })   // 0 sunny, 1 rainy, 2 windy, 3 snowy (smooth ≈1.5 s hand-over)
 *   wx.update(dt, scrollSpeed)       // px/s of the factory scroll
 *   wx.gust('up'|'down'|'back'|'fwd') / wx.calm()   // forward world gust / gustEnd events (ANY zone)
 *                                    // back = headwind, blows LEFT; fwd = tailwind, blows RIGHT
 *   wx.steam(x, y)                   // one soft air puff rising from a vent at (x, y)
 *   wx.burst(kind, x, y, n)          // 'sparkle' | 'bit' | 'dust'
 *   wx.particles → [{ sprite, x, y, size, rot, flipX, alpha, layer }]   (+ private fields)
 *
 * Zones: sunny = pollen motes ('dust') + twinkling fairy 'sparkle's; rainy = rain outside + lighter room rain with
 * floor splashes ('bit', y 470); windy = blown leaves ('outside_gem', outside + room) + dandelion 'seed's (room,
 * pendulum swing, pushed hardest by gusts); snowy = 'snowflake' in outside (far, mid), room and front layers.
 * Sprites used: dust, raindrop, snowflake, steam, wind, sparkle, bit, outside_gem, seed.
 *
 * Coordinates are SCREEN px like ZWW.World. `size` = drawn width in px (keep the sprite aspect).
 * Layers: 'outside' (behind the wall, seen through the windows), 'room' (in front of the wall,
 * behind obstacles), 'front' (over everything, sparse). Particles live in x ∈ [−pad, width+pad]
 * (pad = 160) so letterboxed wide screens are covered. Hard cap: 260 particles.
 */
(function (ZWW) {
  'use strict';

  var TAU = Math.PI * 2;
  var CAP = 260;
  var PAD = 160;
  var PAR = { outside: 0.08, room: 0.35, front: 1.1 };   // scroll parallax per layer (DESIGN.md §4)

  // ambient emitters per zone: n = steady count, size px, alpha range
  // gust direction → unit vector (screen, y down)
  var DIRV = { up: [0, -1], down: [0, 1], back: [-1, 0], fwd: [1, 0] };

  // Ambient emitters per zone: n = steady count, size px (drawn width), alpha range, fall = base vy px/s.
  // Light particles (motes, sparkles, room rain, leaves, seeds, snow) all lean/push with a gust.
  var ZONES = [
    [ // 0 sunny (Sunny Glade): golden pollen motes in the sunbeams + slow twinkling fairy sparkles
      { kind: 'mote', sprite: 'dust', layer: 'room', n: 36, size: [4, 9], alpha: [0.35, 0.8], fall: [-4, 6] },
      { kind: 'mote', sprite: 'dust', layer: 'front', n: 3, size: [14, 20], alpha: [0.15, 0.3], fall: [-3, 4] },
      { kind: 'twinkle', sprite: 'sparkle', layer: 'room', n: 10, size: [9, 15], alpha: [0.55, 0.9], fall: [-6, 4] }
    ],
    [ // 1 rainy (Rainy Hollow): slanted streaks outside + a lighter rain in the room that splashes on the floor
      { kind: 'rain', sprite: 'raindrop', layer: 'outside', n: 56, size: [6, 9], alpha: [0.45, 0.75], fall: [520, 680] },
      { kind: 'rain', sprite: 'raindrop', layer: 'outside', n: 22, size: [9, 12], alpha: [0.6, 0.85], fall: [700, 860] },
      { kind: 'rain', sprite: 'raindrop', layer: 'room', n: 34, size: [7, 10], alpha: [0.28, 0.5], fall: [640, 800], floor: 470 }
    ],
    [ // 2 windy (Windy Ridge): blown leaves outside and in the room, dandelion seeds floating on pendulum paths
      { kind: 'ogem', sprite: 'outside_gem', layer: 'outside', n: 16, size: [12, 20], alpha: [0.85, 1], fall: [30, 60] },
      { kind: 'ogem', sprite: 'outside_gem', layer: 'room', n: 7, size: [18, 26], alpha: [0.9, 1], fall: [30, 60] },
      { kind: 'seed', sprite: 'seed', layer: 'room', n: 14, size: [16, 24], alpha: [0.75, 0.95], fall: [-6, 10] }
    ],
    [ // 3 snowy (Snowy Moonwood): snow in 3 depths: far/mid/near outside, the room, and a few big front flakes
      { kind: 'snow', sprite: 'snowflake', layer: 'outside', n: 36, size: [5, 7], alpha: [0.45, 0.6], fall: [22, 32], depth: 0.2 },
      { kind: 'snow', sprite: 'snowflake', layer: 'outside', n: 22, size: [9, 12], alpha: [0.7, 0.85], fall: [40, 55], depth: 0.55 },
      { kind: 'snow', sprite: 'snowflake', layer: 'room', n: 22, size: [11, 15], alpha: [0.75, 0.9], fall: [55, 75], depth: 0.85 },
      { kind: 'snow', sprite: 'snowflake', layer: 'front', n: 5, size: [24, 32], alpha: [0.55, 0.75], fall: [80, 100], depth: 1.3 }
    ]
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(cur, target, rate, h) { return cur + (target - cur) * (1 - Math.exp(-rate * h)); }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new ZWW.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = -1;
    this.windK = 0;          // 0..1 eased gust strength
    this.windDir = 0;        // vertical component: −1 up, +1 down (kept for older callers)
    this.windX = 0;          // horizontal component: −1 blows left (headwind), +1 right (tailwind)
    this.windY = 0;          // = windDir
    this.dir = '';           // current/last gust direction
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
    // retire the old ambient particles (fade out), keep transients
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
    var v = DIRV[dir] || DIRV.down;
    this._windTarget = 1; this.dir = dir;
    this.windX = v[0]; this.windY = this.windDir = v[1];
  };
  Weather.prototype.calm = function () { this._windTarget = 0; };

  Weather.prototype._add = function (p) {
    if (this.particles.length >= this.cap) return null;
    if (p.flipX === undefined) p.flipX = 1;
    if (p.rot === undefined) p.rot = 0;
    this.particles.push(p);
    return p;
  };

  /** Spawn one ambient particle for an emitter. anywhere = random position on screen (instant fill). */
  Weather.prototype._ambient = function (em, anywhere) {
    var r = this.rng, d = em.def, W = this.width, H = this.height;
    var p = {
      sprite: d.sprite, layer: d.layer, kind: d.kind, ambient: true, em: em,
      size: r.range(d.size[0], d.size[1]), a0: r.range(d.alpha[0], d.alpha[1]), alpha: 0, fade: anywhere ? 1 : 0,
      x: r.range(-PAD, W + PAD), y: anywhere ? r.range(0, H) : -20, vx: 0, vy: r.range(d.fall[0], d.fall[1]),
      rot: 0, flipX: 1, ph: r.range(0, TAU), spin: r.range(-1, 1), depth: d.depth || 1, dying: false
    };
    if (d.kind === 'mote' || d.kind === 'twinkle') { p.y = r.range(60, 450); p.vx = 0; }
    if (d.kind === 'twinkle') { p.tw = r.range(1.2, 2.4); p.spin = r.range(-0.6, 0.6); p.rot = r.range(0, TAU); p.vx = r.range(-8, 8); }
    if (d.kind === 'rain') {
      p.vx = -(d.layer === 'room' ? 0.22 : 0.32) * p.vy; p.rot = Math.atan2(-p.vx, p.vy);
      if (d.floor) p.floor = d.floor;
      if (anywhere) p.y = r.range(-20, d.floor || H); else p.y = r.range(-60, -10);
    }
    if (d.kind === 'ogem') {
      p.vx = -r.range(90, 160) * (d.layer === 'room' ? 1.3 : 1);
      if (!anywhere) { p.x = W + PAD - 1; p.y = r.range(40, 400); }
    }
    if (d.kind === 'seed') {
      // base point (bx, by) drifts on the breeze; the seed hangs under its parachute and swings like a
      // pendulum of length L around it: x = bx + L·sinθ, y = by + L·(1 − cosθ), rot = θ (tilts with the swing)
      p.vx = -r.range(22, 48); p.wx = 0; p.wy = 0;
      p.L = r.range(18, 30); p.th0 = r.range(0.3, 0.55); p.om = r.range(1.4, 2.1); p.th = 0;
      p.bx = anywhere ? p.x : W + PAD - 1; p.by = r.range(70, 420);
      p.x = p.bx; p.y = p.by;
    }
    if (!this._add(p)) return null;
    em.live++;
    return p;
  };

  Weather.prototype.steam = function (x, y) {
    var r = this.rng;
    return this._add({ sprite: 'steam', layer: 'room', kind: 'steam', x: x + r.range(-6, 6), y: y, vx: r.range(-8, 8), vy: -r.range(60, 90),
      size: r.range(18, 26), grow: r.range(30, 42), life: 0, maxLife: r.range(1.1, 1.5), a0: r.range(0.55, 0.75), alpha: 0.6,
      rot: r.range(0, TAU), spin: r.range(-0.8, 0.8), par: 1.0 });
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

  /** Rain splash on the floor line: two small droplets ('bit') hop up and fall back, moving with the floor. */
  Weather.prototype._splash = function (x, y) {
    var r = this.rng;
    for (var i = 0; i < 2; i++) {
      var s = i ? 1 : -1;
      this._add({ sprite: 'bit', layer: 'room', kind: 'splash', x: x + s * r.range(1, 4), y: y - 1, vx: s * r.range(25, 70), vy: -r.range(70, 130),
        size: r.range(4, 7), g: 700, drag: 1.5, life: 0, maxLife: r.range(0.22, 0.34), a0: r.range(0.5, 0.75), alpha: 0,
        rot: r.range(0, TAU), spin: r.range(-4, 4), par: 1 });
    }
  };

  Weather.prototype.update = function (dt, scrollSpeed) {
    dt = clamp(+dt || 0, 0, 0.1);
    scrollSpeed = scrollSpeed || 0;
    var r = this.rng, W = this.width, H = this.height, i, p, e;
    this.t += dt;
    this.windK = approach(this.windK, this._windTarget, this._windTarget > this.windK ? 2.2 : 1.4, dt);

    // top up ambient emitters (gradual after a level change)
    for (i = 0; i < this.emitters.length; i++) {
      e = this.emitters[i];
      if (e.live < e.def.n) {
        e.acc += dt * e.def.n / 1.5;                    // refill over ≈1.5 s
        while (e.acc >= 1 && e.live < e.def.n) { e.acc -= 1; if (!this._ambient(e, e.def.kind === 'mote' || e.def.kind === 'twinkle' || e.def.kind === 'snow')) break; }
        if (e.acc > 4) e.acc = 4;
      }
    }
    // wind streaks in the room, ANY zone while gusting, flying along the gust direction.
    // Sideways gusts: streaks enter from the upwind edge. Up/down gusts: they rise/fall and drift a little
    // left with the scroll (relative air). The sprite is horizontal, so rot = direction of motion; leftward
    // streaks use flipX −1 so the curl is never upside down.
    if (this.windK > 0.3) {
      this._streakAcc += dt * 11 * this.windK;
      while (this._streakAcc >= 1) {
        this._streakAcc -= 1;
        var sp = r.range(420, 560), sx, sy, vx, vy;
        if (this.windX < 0) { sx = W + PAD * 0.5; sy = r.range(70, 440); vx = -sp; vy = r.range(-30, 30); }
        else if (this.windX > 0) { sx = -PAD * 0.5; sy = r.range(70, 440); vx = sp * 0.9; vy = r.range(-30, 30); }
        else {
          sp *= 0.75;
          sx = r.range(-40, W + 80); vx = -r.range(40, 90);
          if (this.windY < 0) { sy = 470; vy = -sp; } else { sy = 40; vy = sp; }
        }
        this._add({ sprite: 'wind', layer: 'room', kind: 'streak', x: sx, y: sy, vx: vx, vy: vy, size: r.range(80, 130), life: 0,
          maxLife: r.range(1.4, 2.0), a0: r.range(0.55, 0.8), alpha: 0, rot: 0, par: 0, flipX: vx < 0 ? -1 : 1 });
      }
    } else this._streakAcc = 0;
    var g = this.windK, gxw = this.windX * g, gyw = this.windY * g;   // signed lean for the outside particles

    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      var par = p.par !== undefined ? p.par : PAR[p.layer];
      var dead = false;
      if (p.ambient) {
        p.ph += dt;
        p.fade = clamp(p.fade + (p.dying ? -dt / 1.0 : dt / 0.8), 0, 1);
        if (p.kind === 'mote') {
          // brownian-ish wander in the sunbeam, slow twinkle
          p.vx = approach(p.vx, Math.sin(p.ph * 0.7 + p.spin * 3) * 10, 0.8, dt);
          p.x += (p.vx + gxw * 70 - scrollSpeed * par) * dt;
          p.y += (p.vy * 0.3 + Math.sin(p.ph * 0.9 + p.spin) * 6 + gyw * 45) * dt;
          if (p.y < 50) p.y = 450; else if (p.y > 460) p.y = 60;
          p.alpha = p.a0 * p.fade * (0.75 + 0.25 * Math.sin(p.ph * 2.1 + p.spin * 5));
        } else if (p.kind === 'twinkle') {
          // a fairy sparkle: drifts slowly, turns, and twinkles (bright flash, then almost gone)
          p.x += (p.vx + Math.sin(p.ph * 0.5 + p.spin * 4) * 6 + gxw * 60 - scrollSpeed * par) * dt;
          p.y += (p.vy * 0.4 + Math.cos(p.ph * 0.6 + p.spin) * 5 + gyw * 40) * dt;
          p.rot += p.spin * dt;
          if (p.y < 50) p.y = 450; else if (p.y > 460) p.y = 60;
          var tw = 0.5 + 0.5 * Math.sin(p.ph * p.tw + p.spin * 7);
          p.alpha = p.a0 * p.fade * (0.08 + 0.92 * tw * tw * tw);
        } else if (p.kind === 'rain') {
          // drizzle slants harder with a headwind, straightens/reverses with a tailwind, speeds up/slows up/down
          var rvx = p.vx + gxw * 0.45 * p.vy, rvy = p.vy * (1 + 0.25 * gyw);
          p.x += (rvx - scrollSpeed * par) * dt; p.y += rvy * dt;
          p.rot = Math.atan2(-rvx, rvy);
          p.alpha = p.a0 * p.fade;
          var bottom = p.floor || H + 30;
          if (p.y > bottom) {
            // room rain hits the mossy floor: a tiny splash (2 droplets) now and then
            if (p.floor && !p.dying && r.chance(0.35)) this._splash(p.x, p.floor);
            if (p.dying) dead = true; else { p.y = r.range(-60, -10); p.x = r.range(-PAD, W + PAD); }
          }
        } else if (p.kind === 'seed') {
          // dandelion seed: the base point drifts on the breeze (plus an eased gust push, the strongest of all
          // particles: a seed is almost all drag); the seed swings under its parachute like a pendulum
          p.wx = approach(p.wx, gxw * 260, 2.2, dt);
          p.wy = approach(p.wy, gyw * 170, 2.2, dt);
          p.bx += (p.vx * (1 + 0.5 * g) + p.wx - scrollSpeed * par) * dt;
          p.by += (p.vy + Math.sin(p.ph * 0.45 + p.spin * 3) * 12 + p.wy) * dt;
          var om = p.om * (1 + 0.8 * g), amp = p.th0 * (1 + 0.6 * g);
          p.th = amp * Math.sin(p.ph * om + p.spin * 5);
          p.x = p.bx + p.L * Math.sin(p.th);
          p.y = p.by + p.L * (1 - Math.cos(p.th));
          p.rot = p.th * 0.9;
          p.alpha = p.a0 * p.fade;
          if (p.by < 40 || p.by > 445) {
            // floated out of the play band: a new seed comes in from the upwind edge
            if (p.dying) dead = true;
            else { p.by = r.range(80, 400); p.bx = p.wx > 1 ? -PAD + 1 : W + PAD - 1; p.x = p.bx; p.y = p.by; }
          }
          if (p.bx < -PAD) p.bx += W + 2 * PAD; else if (p.bx > W + PAD) p.bx -= W + 2 * PAD;
          p.x = p.bx + p.L * Math.sin(p.th);
        } else if (p.kind === 'ogem') {
          // tumbling oak leaf drifting left on the breeze; any gust makes it tumble faster, a headwind blows
          // it left harder, a tailwind carries it right, up/down gusts lift or drop it
          p.x += (p.vx * (1 + 0.6 * g) + gxw * 300 - scrollSpeed * par) * dt;
          p.y += (p.vy * 0.4 + Math.sin(p.ph * 2.2 + p.spin) * 40 + gyw * 90) * dt;
          p.rot += (2 + 4 * g) * (p.spin >= 0 ? 1 : -1) * dt;
          p.flipX = Math.cos(p.ph * (2.5 + 2 * g) + p.spin * 3);
          p.alpha = p.a0 * p.fade;
          if (p.y > 470) p.y = 40; else if (p.y < 20) p.y = 450;
          if (p.x < -PAD) { if (p.dying) dead = true; else { p.x = W + PAD; p.y = r.range(40, 420); } }
          else if (p.x > W + PAD) { if (p.dying) dead = true; else { p.x = -PAD; p.y = r.range(40, 420); } }
        } else if (p.kind === 'snow') {
          // near flakes feel the gust most (depth 0.2 / 0.55 / 1); an up-gust makes them hang in the air
          var sway = Math.sin(p.ph * (0.8 + 0.6 * p.depth) + p.spin * 4) * 14 * p.depth, dk = Math.min(1, p.depth);
          p.x += (sway - 10 * p.depth + gxw * 120 * p.depth - scrollSpeed * par * (0.5 + 0.5 * dk)) * dt;
          p.y += p.vy * (1 + gyw * 0.9 * dk) * dt;
          p.rot += p.spin * 0.6 * dt;
          p.alpha = p.a0 * p.fade;
          if (p.y > H + 20) { if (p.dying) dead = true; else { p.y = -20; p.x = r.range(-PAD, W + PAD); } }
        }
        if (p.x < -PAD) p.x += W + 2 * PAD; else if (p.x > W + PAD) p.x -= W + 2 * PAD;
        if (p.dying && p.fade <= 0) dead = true;
        if (dead) p.em.live--;
      } else {
        p.life += dt;
        var k = p.life / p.maxLife;
        if (k >= 1) dead = true;
        else if (p.kind === 'steam') {
          p.vy = approach(p.vy, -35, 1.2, dt);
          p.x += (p.vx + gxw * 80 - scrollSpeed * par) * dt; p.y += (p.vy + gyw * 30) * dt;   // puffs lean in a gust
          p.size += p.grow * dt; p.rot += p.spin * dt;
          p.alpha = p.a0 * Math.min(1, k * 6) * (1 - k) * (1 - k);
        } else if (p.kind === 'streak') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          // along its motion (sprite is horizontal, flipX −1 when moving left)
          p.rot = p.vx < 0 ? Math.atan2(-p.vy, -p.vx) : Math.atan2(p.vy, p.vx);
          p.alpha = p.a0 * Math.min(1, k * 5, (1 - k) * 4) * Math.min(1, this.windK * 1.5);
          if (p.x < -PAD || p.x > W + PAD || p.y < -60 || p.y > H + 60) dead = true;
        } else {
          var dr = Math.exp(-p.drag * dt);
          p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
          p.x += (p.vx - scrollSpeed * (p.par || 0)) * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          p.alpha = p.a0 * (1 - k) * (k < 0.15 ? k / 0.15 : 1);
          if (p.kind === 'sparkle') p.size *= Math.exp(-0.8 * dt);
        }
      }
      if (dead) this.particles.splice(i, 1);
    }
  };

  Weather.CAP = CAP;
  ZWW.Weather = Weather;
})(window.ZWW = window.ZWW || {});
