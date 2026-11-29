/* Bizzy's Frosty Kitchen — BKF.Weather (zone ambience, Frostie's frosty puffs, wing-beat dust, melts, bursts).
 * No DOM, deterministic from the seed. Contract: docs/DESIGN.md §5.
 *
 *   const wx = new BKF.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant });   // 0 counter, 1 fridge, 2 freezer, 3 icebox; the old ambience fades out
 *   wx.update(dt);
 *   wx.burst('sparkle' | 'spark' | 'confetti' | 'stars' | 'drops' | 'bubble', x, y, n);
 *   wx.smoke(x, y);      // one frosty puff (also emitted on its own from SPOUT while autoSmoke)
 *   wx.dust(x, y);       // a soft puff on the ground layer (under Bizzy's shadow on a wing-beat)
 *   wx.melt(x, y);       // a flake melts: 2–3 droplets hop and fall + a ripple on the ground
 *   wx.ripple(x, y);     // a soft ground ring (e.g. where a flake lands)
 *   wx.particles         // [{ sprite, x, y, size, rot, flipX, alpha, layer, color? }]
 *
 * Drawing: translate(x, y) → rotate(rot) → scale(flipX, 1) → draw `particles/<sprite>.svg` centred, `size`
 * px wide (height by the sprite's aspect), globalAlpha = alpha. sprite 'confetti' = a rect size × size·0.6 in
 * `color`. |flipX| ∈ [0.2, 1]. Layers: 'ground' (under entities: dust, ripples, mist, melt drops), 'air' (over
 * entities: motes, steam, snow, glints, smoke), 'front' (over everything: bursts). Hard cap CAP = 260; a burst
 * may evict the oldest ambient particle, ambience never evicts.
 *
 * Motion (docs/MECHANICS.md §7):
 *  - motes: slow Brownian-ish drift + twinkle (warm flour dust in the sunlight).
 *  - steam: rises from the bottom edge with buoyancy that decays (mixing), spreads (grows ×2.5), sways a little,
 *    fades in then out.
 *  - mist: cold air is heavy: low (bottom third), slow sideways drift, big and faint, breathes in size, long fade.
 *  - snow: 3 depth layers; farther = smaller, slower, dimmer (parallax), pendulum sway and slow spin.
 *  - glints: sit still and twinkle (sharp sin⁴ pulse), slow spin, then move to a new spot.
 *  - frosty puff (smoke): leaves the spout upwards, drag slows it, cold air sinks a touch, grows and fades.
 *  - droplets: ballistic with gravity; melt drops stop at their ground line; rot points the tail back along v.
 *  - sparkle/spark/stars: radial bursts with air drag v·e^(−kt); sparks and stars also fall (gravity).
 *  - confetti: launched up, quadratic air drag → flutters down at ~60 px/s, tumbling.
 */
(function (BKF) {
  'use strict';

  var CAP = 260;
  var TAU = Math.PI * 2;
  var CONFETTI = ['#ff6b6b', '#ffd23f', '#4ecdc4', '#a06cd5', '#ff8fb1', '#7ed957', '#4ea8ff'];
  var STAR_COLORS = ['#ffe066', '#fff3b0', '#ffd23f'];

  /* Emitters per zone. Sparse on purpose: the play area must stay readable (≈ 15–45 ambient particles). */
  var ZONES = [
    [ // counter: warm flour motes + an occasional steam wisp from the bottom edge
      { kind: 'mote', sprite: 'mote', count: 14, size: [7, 14], alpha: [0.3, 0.65] },
      { kind: 'steam', sprite: 'steam', count: 3, size: [26, 36], alpha: [0.22, 0.34] }
    ],
    [ // fridge: low cold mist drifting sideways near the floor + a few glints
      { kind: 'mist', sprite: 'mist', count: 7, size: [90, 150], alpha: [0.14, 0.26] },
      { kind: 'glint', sprite: 'glint', count: 4, size: [12, 18], alpha: [0.6, 0.9] }
    ],
    [ // freezer: snow in 3 depth layers (far → near)
      { kind: 'snow', sprite: 'snowflake', count: 13, size: [5, 7], alpha: [0.35, 0.5], fall: [12, 18], sway: [3, 6], wind: 5 },
      { kind: 'snow', sprite: 'snowflake', count: 8, size: [9, 12], alpha: [0.6, 0.75], fall: [22, 32], sway: [5, 9], wind: 8 },
      { kind: 'snow', sprite: 'snowflake', count: 5, size: [14, 18], alpha: [0.8, 0.95], fall: [38, 50], sway: [7, 12], wind: 11 }
    ],
    [ // icebox: denser snow in 3 depth layers + twinkling glints
      { kind: 'snow', sprite: 'snowflake', count: 18, size: [5, 7], alpha: [0.35, 0.5], fall: [14, 20], sway: [3, 6], wind: 7 },
      { kind: 'snow', sprite: 'snowflake', count: 12, size: [9, 12], alpha: [0.6, 0.75], fall: [26, 36], sway: [5, 9], wind: 10 },
      { kind: 'snow', sprite: 'snowflake', count: 7, size: [14, 18], alpha: [0.8, 0.95], fall: [42, 56], sway: [7, 12], wind: 14 },
      { kind: 'glint', sprite: 'glint', count: 6, size: [12, 20], alpha: [0.7, 1] }
    ]
  ];

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = BKF.RNG(opts.seed !== undefined ? opts.seed : 5);
    this.cap = CAP;
    this.particles = [];
    this.zone = -1;
    this.t = 0;
    this.autoSmoke = opts.autoSmoke !== false;
    this.spout = opts.spout || BKF.SPOUT || { x: 480, y: 196 };
    this._smokeT = 0.5;
    this._budget = [];
    this.setLevel(opts.zone || 0, { instant: true });
  }

  Weather.ZONES = ZONES;
  Weather.SEASONS = ZONES;      // old name
  Weather.CAP = CAP;

  Weather.prototype._add = function (p) {
    if (this.particles.length >= this.cap) {
      if (p.ambient) return null;                                 // ambience waits for room
      var idx = -1;
      for (var i = 0; i < this.particles.length; i++) if (this.particles[i].ambient) { idx = i; break; }
      if (idx < 0) return null;
      this.particles.splice(idx, 1);
    }
    if (p.flipX === undefined) p.flipX = 1;
    if (p.rot === undefined) p.rot = 0;
    this.particles.push(p);
    return p;
  };

  /* ---------------- zones ---------------- */
  Weather.prototype.setLevel = function (zone, opts) {
    zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    if (zone === this.zone && !instant) return;
    this.zone = zone;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (!p.ambient) continue;
      if (instant) this.particles.splice(i, 1); else p.fading = true;   // old zone fades out over 1.5 s
    }
    var em = ZONES[zone];
    this._budget = em.map(function () { return 0; });
    if (instant) for (var e = 0; e < em.length; e++) for (var n = 0; n < em[e].count; n++) this._spawnAmbient(e, true, true);
  };

  Weather.prototype._count = function (ei) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (p.ambient && !p.fading && p.zone === this.zone && p.ei === ei) n++;
    }
    return n;
  };

  Weather.prototype._spawnAmbient = function (ei, anywhere, instant) {
    var r = this.rng, e = ZONES[this.zone][ei], W = this.width, H = this.height;
    var p = {
      sprite: e.sprite, x: r.range(-20, W + 20), y: 0, size: r.range(e.size[0], e.size[1]), rot: r.range(-Math.PI, Math.PI),
      flipX: 1, alpha: 0, layer: 'air',
      ambient: true, zone: this.zone, ei: ei, kind: e.kind, fading: false, fade: instant ? 1 : 0,
      a0: r.range(e.alpha[0], e.alpha[1]), age: r.range(0, 10), ph: r.range(0, TAU), x0: 0, lifeA: 1
    };
    p.s0 = p.size;
    if (e.kind === 'snow') {
      p.vy = r.range(e.fall[0], e.fall[1]);
      p.amp = r.range(e.sway[0], e.sway[1]);
      p.w = r.range(0.6, 1.2);                              // rad/s sway frequency
      p.wind = e.wind * r.range(0.7, 1.3);
      p.spin = r.range(-0.6, 0.6);
      p.y = anywhere ? r.range(-10, H) : -p.size - r.range(0, 30);
      p.x0 = p.x;
    } else if (e.kind === 'mote') {
      p.y = r.range(70, H - 30);
      p.vx = r.range(-6, 6); p.vy = r.range(-8, -2);
      p.tw = r.range(0.5, 1.2);
      p.life = r.range(5, 10); p.age = anywhere ? r.range(0, p.life * 0.8) : 0;
      p.twinkle = 1; p.lifeA = 0;
    } else if (e.kind === 'steam') {
      // a wisp rising from the bottom edge (a warm cup or oven just off-stage)
      p.life = r.range(4.5, 6.5); p.age = anywhere ? r.range(0, p.life * 0.7) : 0;
      p.x = p.x0 = r.range(60, W - 60);
      p.y0 = H + 10; p.v0 = r.range(34, 46); p.k = r.range(0.25, 0.35);       // buoyant rise, slowing as it mixes
      p.amp = r.range(6, 12); p.w = r.range(0.9, 1.4); p.wind = r.range(-4, 4);
      p.spin = r.range(-0.15, 0.15); p.rot = r.range(-0.3, 0.3); p.flipX = r.sign();
      p.grow = r.range(2.2, 2.8); p.lifeA = 0;
      this._stepSteamPos(p);
    } else if (e.kind === 'mist') {
      // cold, heavy air: low, slow, big, faint; ground layer (under the characters, over the floor)
      p.layer = 'ground';
      p.life = r.range(9, 14); p.age = anywhere ? r.range(0, p.life * 0.8) : 0;
      p.y = r.range(H * 0.62, H - 18); p.y0 = p.y;
      p.vx = r.range(8, 16) * (r.chance(0.7) ? 1 : -1);
      p.x = anywhere ? r.range(-40, W + 40) : (p.vx > 0 ? -p.size * 0.5 : W + p.size * 0.5);
      p.rot = r.range(-0.08, 0.08); p.flipX = r.sign(); p.breath = r.range(0.15, 0.25); p.lifeA = 0;
    } else if (e.kind === 'glint') {
      p.x = r.range(70, W - 70); p.y = r.range(110, H - 30);
      p.life = r.range(3, 6); p.age = anywhere ? r.range(0, p.life) : 0;
      p.tw = r.range(0.6, 1.1); p.spin = r.range(0.4, 0.9) * r.sign(); p.lifeA = 0;
    }
    return this._add(p);
  };

  Weather.prototype._stepSteamPos = function (p) {
    // y(t) = y0 − v0·(1 − e^(−kt))/k : decaying buoyancy (rises ≈ 120–170 px in its life)
    var t = p.age;
    p.y = p.y0 - p.v0 * (1 - Math.exp(-p.k * t)) / p.k;
    p.x = p.x0 + p.wind * t + p.amp * Math.sin(p.w * t + p.ph) * Math.min(1, t / 1.5);
    var k = Math.min(1, t / p.life);
    p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
  };

  Weather.prototype._stepAmbient = function (p, dt) {
    var W = this.width, H = this.height;
    p.age += dt;
    if (p.kind === 'snow') {
      p.y += p.vy * dt;
      p.x0 += p.wind * dt;
      p.x = p.x0 + p.amp * Math.sin(p.w * p.age + p.ph);
      p.rot += p.spin * dt;
      if (p.x0 < -60) p.x0 += W + 120;
      if (p.x0 > W + 60) p.x0 -= W + 120;
      if (p.y > H + p.size) return false;                         // left the stage → respawn at the top
    } else if (p.kind === 'mote') {
      p.x += (p.vx + 4 * Math.sin(p.age * 0.7 + p.ph)) * dt;
      p.y += p.vy * dt;
      p.twinkle = 0.65 + 0.35 * Math.sin(TAU * p.tw * p.age + p.ph);
      p.lifeA = Math.max(0, Math.min(1, p.age / 1.2, (p.life - p.age) / 1.2));
      if (p.age >= p.life) return false;
    } else if (p.kind === 'steam') {
      this._stepSteamPos(p);
      p.rot += p.spin * dt;
      var ks = p.age / p.life;
      p.lifeA = Math.max(0, Math.min(1, ks / 0.2) * (1 - ks));    // fade in quickly, thin out as it spreads
      if (p.age >= p.life) return false;
    } else if (p.kind === 'mist') {
      p.x += p.vx * dt;
      p.y = p.y0 + 4 * Math.sin(0.4 * p.age + p.ph);
      p.size = p.s0 * (1 + p.breath * Math.sin(0.3 * p.age + p.ph));
      p.lifeA = Math.max(0, Math.min(1, p.age / 2.5, (p.life - p.age) / 2.5));
      if (p.age >= p.life || p.x < -p.s0 || p.x > W + p.s0) return false;
    } else if (p.kind === 'glint') {
      var s = Math.max(0, Math.sin(TAU * p.tw * p.age + p.ph));
      p.lifeA = Math.max(0, Math.min(1, p.age / 0.5, (p.life - p.age) / 0.5)) * s * s * s * s;   // sharp twinkle
      p.size = p.s0 * (0.6 + 0.4 * s);
      p.rot += p.spin * dt;
      if (p.age >= p.life) return false;
    }
    if (p.fading) p.fade -= dt / 1.5; else if (p.fade < 1) p.fade = Math.min(1, p.fade + dt);
    var tw = p.kind === 'mote' ? p.twinkle : 1;
    p.alpha = Math.max(0, Math.min(1, p.a0 * tw * p.lifeA * p.fade));
    if (p.fading && p.fade <= 0) return false;
    return true;
  };

  /* ---------------- smoke, dust, ripples, melt ---------------- */
  Weather.prototype.smoke = function (x, y) {
    var r = this.rng;
    this._add({
      sprite: 'smoke', x: x + r.range(-6, 6), y: y, size: r.range(22, 30), rot: r.range(-1, 1), flipX: r.sign(),
      alpha: 0, layer: 'air', fx: 'smoke',
      vx: r.range(-8, 8), vy: r.range(-48, -34), wind: r.range(-6, 6), sink: r.range(6, 10), age: 0, life: r.range(2.2, 3.0),
      grow: r.range(2.3, 2.9), spin: r.range(-0.3, 0.3), a0: r.range(0.45, 0.6)
    });
  };

  Weather.prototype.dust = function (x, y) {
    var r = this.rng, n = r.int(1, 2);
    for (var i = 0; i < n; i++) {
      var a = r.range(0, TAU), sp = r.range(14, 30);
      this._add({
        sprite: 'dust', x: x + r.range(-4, 4), y: y + r.range(-2, 2), size: r.range(10, 14), rot: r.range(0, TAU), flipX: 1,
        alpha: 0, layer: 'ground', fx: 'dust', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5,
        age: 0, life: r.range(0.4, 0.55), grow: 1.8, spin: 0, a0: r.range(0.4, 0.55)
      });
    }
  };

  Weather.prototype.ripple = function (x, y) {
    this._add({ sprite: 'ripple', x: x, y: y, size: 30, rot: 0, flipX: 1, alpha: 0, layer: 'ground', fx: 'ripple',
      vx: 0, vy: 0, age: 0, life: 0.6, grow: 2.2, spin: 0, a0: 0.7 });
  };

  Weather.prototype._drop = function (x, y, vx, vy, opts) {
    var r = this.rng, p = {
      sprite: 'droplet', x: x, y: y, size: r.range(opts.size[0], opts.size[1]), rot: 0, flipX: 1, alpha: 1,
      layer: opts.layer, fx: 'drop', vx: vx, vy: vy, g: opts.g || 700, floor: opts.floor, age: 0,
      life: opts.life || r.range(0.6, 0.9)
    };
    p.s0 = p.size;
    p.rot = Math.atan2(-vx, vy);
    return this._add(p);
  };

  Weather.prototype.melt = function (x, y) {
    var r = this.rng, n = r.int(2, 3);
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + r.range(-0.9, 0.9), sp = r.range(50, 90);
      this._drop(x + r.range(-5, 5), y - r.range(2, 6), Math.cos(a) * sp, Math.sin(a) * sp,
        { size: [5, 8], layer: 'ground', g: 520, floor: y + r.range(2, 8), life: 0.9 });
    }
    this._add({ sprite: 'ripple', x: x, y: y, size: 18, rot: 0, flipX: 1, alpha: 0, layer: 'ground', fx: 'ripple',
      vx: 0, vy: 0, age: 0, life: 0.8, grow: 2.0, spin: 0, a0: 0.55 });
  };

  /* ---------------- bursts ---------------- */
  Weather.prototype.burst = function (kind, x, y, n) {
    var r = this.rng, i, a, sp, p;
    if (kind === 'confetti') {
      n = n || 70;
      for (i = 0; i < n; i++) {
        a = -Math.PI / 2 + r.range(-1.1, 1.1); sp = r.range(260, 560);
        this._add({ sprite: 'confetti', x: x + r.range(-10, 10), y: y, size: r.range(8, 12), rot: r.range(0, TAU), flipX: 1,
          alpha: 1, layer: 'front', color: r.pick(CONFETTI), fx: 'confetti',
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: r.range(2.4, 3.2),
          spin: r.range(-6, 6), tumble: r.range(5, 10), ph: r.range(0, TAU) });
      }
      return;
    }
    if (kind === 'stars') {
      // a little fountain of stars: up and out, then they fall back, spinning
      n = n || 8;
      for (i = 0; i < n; i++) {
        a = -Math.PI / 2 + r.range(-1.0, 1.0); sp = r.range(140, 260);
        p = { sprite: 'sparkle', x: x, y: y, size: r.range(12, 18), rot: r.range(0, TAU), flipX: 1, alpha: 1, layer: 'front',
          color: r.pick(STAR_COLORS), fx: 'stars', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: r.range(0.8, 1.1),
          spin: r.range(-6, 6) };
        p.s0 = p.size;
        this._add(p);
      }
      return;
    }
    if (kind === 'drops') {
      // a splash: droplets flung up and out, falling back under gravity
      n = n || 8;
      for (i = 0; i < n; i++) {
        a = -Math.PI / 2 + r.range(-1.2, 1.2); sp = r.range(110, 220);
        this._drop(x + r.range(-4, 4), y, Math.cos(a) * sp, Math.sin(a) * sp, { size: [6, 10], layer: 'front', g: 700 });
      }
      return;
    }
    if (kind === 'bubble') {
      // the shield pops: a ring of droplets flung outward (they fall), plus a few sparkles
      n = n || 14;
      for (i = 0; i < n; i++) {
        a = (i / n) * TAU + r.range(-0.15, 0.15); sp = r.range(140, 230);
        var ox = Math.cos(a) * 30, oy = Math.sin(a) * 30;                     // start on the bubble's rim
        this._drop(x + ox, y + oy, Math.cos(a) * sp, Math.sin(a) * sp - 60, { size: [5, 9], layer: 'front', g: 650, life: r.range(0.6, 0.85) });
      }
      for (i = 0; i < 5; i++) {
        a = r.range(0, TAU); sp = r.range(60, 140);
        p = { sprite: 'sparkle', x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 26, size: r.range(10, 16), rot: r.range(0, TAU), flipX: 1,
          alpha: 1, layer: 'front', fx: 'sparkle', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: r.range(0.45, 0.7), spin: r.range(-5, 5) };
        p.s0 = p.size;
        this._add(p);
      }
      return;
    }
    var spark = kind === 'spark';
    n = n || (spark ? 14 : 10);
    for (i = 0; i < n; i++) {
      a = (i / n) * TAU + r.range(-0.3, 0.3);
      sp = spark ? r.range(150, 380) : r.range(80, 220);
      p = { sprite: spark ? 'spark' : 'sparkle', x: x, y: y, size: spark ? r.range(6, 10) : r.range(14, 26),
        rot: r.range(0, TAU), flipX: 1, alpha: 1, layer: 'front', fx: spark ? 'spark' : 'sparkle',
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: spark ? r.range(0.45, 0.75) : r.range(0.55, 0.9),
        spin: r.range(-5, 5) };
      p.s0 = p.size;
      this._add(p);
    }
  };

  Weather.prototype._stepFx = function (p, dt) {
    p.age += dt;
    var k = p.age / p.life;
    if (k >= 1) return false;
    if (!p.s0) p.s0 = p.size;
    if (p.fx === 'smoke') {
      // frosty puff: momentum out of the spout decays (drag), then the cold air sinks very slightly
      var drag = Math.exp(-1.1 * dt);
      p.vx = p.vx * drag + p.wind * (1 - drag); p.vy = p.vy * drag + p.sink * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
      p.rot += p.spin * dt;
      p.alpha = p.a0 * Math.min(1, k / 0.15) * (1 - k);
    } else if (p.fx === 'dust' || p.fx === 'ripple') {
      var dd = Math.exp(-6 * dt);
      p.vx *= dd; p.vy *= dd;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
      p.alpha = p.a0 * Math.min(1, k / 0.12) * (1 - k);
    } else if (p.fx === 'drop') {
      p.vy += p.g * dt;
      p.vx *= Math.exp(-0.8 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot = Math.atan2(-p.vx, p.vy);                         // tail points back along the motion
      if (p.floor !== undefined && p.vy > 0 && p.y >= p.floor) return false;   // soaked into the floor
      p.alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      p.size = p.s0 * (1 - 0.3 * k);
    } else if (p.fx === 'confetti') {
      var g = 520, cd = 0.0045, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);   // gravity + quadratic drag
      p.vx += (-cd * v * p.vx) * dt;
      p.vy += (g - cd * v * p.vy) * dt;
      if (p.vy > 60) p.vy += (60 - p.vy) * Math.min(1, 6 * dt);             // terminal flutter speed
      p.x += (p.vx + 30 * Math.sin(p.tumble * 0.5 * p.age + p.ph)) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      var fx = Math.cos(p.tumble * p.age + p.ph);
      p.flipX = Math.abs(fx) < 0.2 ? (fx < 0 ? -0.2 : 0.2) : fx;
      p.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      if (p.y > this.height + 20) return false;
    } else {
      var dr = Math.exp(-(p.fx === 'spark' ? 3.2 : p.fx === 'stars' ? 1.6 : 4.5) * dt);
      p.vx *= dr; p.vy *= dr;
      if (p.fx === 'spark') p.vy += 600 * dt;
      if (p.fx === 'stars') p.vy += 420 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.fx === 'sparkle' || p.fx === 'stars') p.size = p.s0 * (k < 0.2 ? 0.6 + 2 * k : 1 - 0.6 * (k - 0.2) / 0.8);
      p.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    }
    return true;
  };

  /* ---------------- update ---------------- */
  Weather.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;                                       // tab-out: no huge jumps
    this.t += dt;
    var i, ps = this.particles;
    for (i = ps.length - 1; i >= 0; i--) {
      var p = ps[i], keep = p.ambient ? this._stepAmbient(p, dt) : this._stepFx(p, dt);
      if (!keep) ps.splice(i, 1);
    }
    // keep each emitter at its count, trickling in (at most count/2 per second)
    var em = ZONES[this.zone];
    for (i = 0; i < em.length; i++) {
      var missing = em[i].count - this._count(i);
      if (missing <= 0) { this._budget[i] = 0; continue; }
      this._budget[i] += dt * Math.max(0.5, em[i].count / 2);
      while (this._budget[i] >= 1 && missing > 0) {
        this._budget[i] -= 1; missing--;
        var anywhere = em[i].kind === 'mote' || em[i].kind === 'glint';
        if (!this._spawnAmbient(i, anywhere, false)) { this._budget[i] = 0; break; }
      }
    }
    // steady gentle frosty puffs from the spout
    if (this.autoSmoke) {
      this._smokeT -= dt;
      if (this._smokeT <= 0) { this.smoke(this.spout.x, this.spout.y); this._smokeT = this.rng.range(1.4, 2.4); }
    }
  };

  BKF.Weather = Weather;
})(window.BKF = window.BKF || {});
