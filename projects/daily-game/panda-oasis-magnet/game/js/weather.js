/* Dango's Lucky Oasis — POM.Weather (chapter ambience, Burble's spray, carpet dust, sinking coins, bursts).
 * No DOM, deterministic from the seed. Contract: docs/DESIGN.md §5.
 *
 *   const wx = new POM.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant });   // 0 palms, 1 bazaar, 2 dunes, 3 stars; the old ambience fades out
 *   wx.update(dt);
 *   wx.burst('sparkle' | 'spark' | 'confetti' | 'stars' | 'drops' | 'coins', x, y, n);
 *   wx.smoke(x, y);      // one water-spray puff from the jet (also emitted on its own from SPOUT while autoSmoke)
 *   wx.splash(x, y);     // droplets thrown out of the jet that fall back into the basin
 *   wx.dust(x, y);       // a soft sand puff on the ground layer
 *   wx.sink(x, y);       // a coin sinks into the sand: a small puff + 2–3 sand bits hopping on the ground layer
 *   wx.ripple(x, y);     // a soft ground ring
 *   wx.particles         // [{ sprite, x, y, size, rot, flipX, alpha, layer, color? }]
 *
 * Drawing: translate(x, y) → rotate(rot) → scale(flipX, 1) → draw `particles/<sprite>.svg` centred, `size`
 * px wide (height by the sprite's aspect), globalAlpha = alpha. sprite 'confetti' = a rect size × size·0.6 in
 * `color`. |flipX| ∈ [0.2, 1]. Layers: 'ground' (under entities: dust, ripples, sand bits), 'air' (over
 * entities: motes, wisps, sand streaks, fireflies, glints, spray), 'front' (over everything: bursts).
 * Hard cap CAP = 260; a burst may evict the oldest ambient particle, ambience never evicts.
 *
 * Motion (docs/MECHANICS.md §7):
 *  - motes (palms): golden pollen, slow drift with a gentle wander and a twinkle.
 *  - pool ripples (palms): rings that grow and fade along the pool edge (Weather.POOL band), now and then.
 *  - wisps (bazaar): incense rising from the bottom edge with buoyancy that decays (mixing), spreading, swaying.
 *  - sand streaks (dunes): 3 depth layers blowing left → right; farther = smaller, slower, dimmer; gusts speed
 *    every layer up together (and lift them a touch), streaks follow their velocity direction.
 *  - fireflies (stars): slow random wander (velocity relaxes towards a drifting target), soft on/off blink.
 *  - glints: sit still and twinkle (sharp sin⁴ pulse), slow spin, then move to a new spot.
 *  - spray puff (smoke): leaves the jet upwards, drag slows it, the mist then settles a touch, grows and fades.
 *  - droplets / sand bits: ballistic with gravity; they stop at their floor line; droplet rot points the tail
 *    back along v.
 *  - sparkle/spark/stars/coins: radial bursts with air drag v·e^(−kt); sparks, stars and coin flecks also fall.
 *  - confetti: launched up, quadratic air drag → flutters down at ~60 px/s, tumbling.
 */
(function (POM) {
  'use strict';

  var CAP = 260;
  var TAU = Math.PI * 2;
  var CONFETTI = ['#ff6b6b', '#ffd23f', '#4ecdc4', '#a06cd5', '#ff8fb1', '#7ed957', '#4ea8ff'];
  var STAR_COLORS = ['#ffe066', '#fff3b0', '#ffd23f'];
  var COIN_COLORS = ['#ffd23f', '#ffe680', '#f2b631', '#fff3b0'];

  /* Where the palms chapter's pool edge is (screen px): ripple rings appear in this band. */
  var POOL = { x0: 230, x1: 730, y0: 62, y1: 86 };   // the pool runs along the top rim of the Palm Spring ground art (between the HUD pills)

  /* Emitters per chapter. Sparse on purpose: the play area must stay readable (≈ 10–45 ambient particles). */
  var ZONES = [
    [ // palms: golden pollen motes + now and then a ripple ring near the pool edge
      { kind: 'mote', sprite: 'mote', count: 14, size: [7, 13], alpha: [0.35, 0.7] },
      { kind: 'pripple', sprite: 'ripple', count: 3, size: [22, 32], alpha: [0.35, 0.55] }
    ],
    [ // bazaar: incense wisps rising from the bottom edge + a few glints
      { kind: 'wisp', sprite: 'wisp', count: 5, size: [26, 36], alpha: [0.18, 0.3] },
      { kind: 'glint', sprite: 'glint', count: 5, size: [12, 18], alpha: [0.6, 0.9] }
    ],
    [ // dunes: blown sand streaks in 3 depth layers (far → near)
      { kind: 'sand', sprite: 'sandgrain', count: 12, size: [8, 11], alpha: [0.3, 0.42], vx: [60, 80], bob: [2, 4] },
      { kind: 'sand', sprite: 'sandgrain', count: 8, size: [13, 17], alpha: [0.5, 0.65], vx: [105, 135], bob: [3, 6] },
      { kind: 'sand', sprite: 'sandgrain', count: 5, size: [20, 26], alpha: [0.7, 0.85], vx: [170, 210], bob: [4, 8] }
    ],
    [ // stars: fireflies + twinkling glints near the top
      { kind: 'firefly', sprite: 'firefly', count: 12, size: [12, 18], alpha: [0.7, 1] },
      { kind: 'glint', sprite: 'glint', count: 6, size: [12, 20], alpha: [0.7, 1], top: true }
    ]
  ];

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = POM.RNG(opts.seed !== undefined ? opts.seed : 5);
    this.cap = CAP;
    this.particles = [];
    this.zone = -1;
    this.t = 0;
    this.autoSmoke = opts.autoSmoke !== false;
    this.spout = opts.spout || POM.SPOUT || { x: 480, y: 196 };
    this._smokeT = 0.5;
    this._budget = [];
    // wind gusts (dunes): gust = extra speed factor, a smooth bump every 3–7 s
    this.gust = 0;
    this._gustT = 2; this._gustDur = 0; this._gustAmp = 0; this._gustAge = 0;
    this.setLevel(opts.zone || 0, { instant: true });
  }

  Weather.ZONES = ZONES;
  Weather.SEASONS = ZONES;      // old name
  Weather.CAP = CAP;
  Weather.POOL = POOL;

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

  /* ---------------- chapters ---------------- */
  Weather.prototype.setLevel = function (zone, opts) {
    zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    if (zone === this.zone && !instant) return;
    this.zone = zone;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (!p.ambient) continue;
      if (instant) this.particles.splice(i, 1); else p.fading = true;   // old chapter fades out over 1.5 s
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
    if (e.kind === 'mote') {
      p.y = r.range(70, H - 30);
      p.vx = r.range(-6, 6); p.vy = r.range(-7, -2);
      p.tw = r.range(0.5, 1.2);
      p.life = r.range(6, 11); p.age = anywhere ? r.range(0, p.life * 0.8) : 0;
      p.twinkle = 1; p.lifeA = 0;
    } else if (e.kind === 'pripple') {
      // a ring on the pool surface; waits a moment (age < 0, invisible) between rings
      p.layer = 'ground'; p.rot = 0; p.flipX = 1;
      p.x = r.range(POOL.x0, POOL.x1); p.y = r.range(POOL.y0, POOL.y1);
      p.life = r.range(1.6, 2.2); p.age = anywhere ? r.range(-2, p.life * 0.6) : -r.range(0.3, 2.5);
      p.grow = r.range(1.8, 2.4); p.lifeA = 0;
    } else if (e.kind === 'wisp') {
      // incense rising from the bottom edge (a burner just off-stage)
      p.life = r.range(5, 7); p.age = anywhere ? r.range(0, p.life * 0.7) : 0;
      p.x = p.x0 = r.range(60, W - 60);
      p.y0 = H + 10; p.v0 = r.range(32, 44); p.k = r.range(0.25, 0.35);       // buoyant rise, slowing as it mixes
      p.amp = r.range(8, 14); p.w = r.range(0.8, 1.3); p.wind = r.range(-4, 4);
      p.spin = r.range(-0.12, 0.12); p.rot = r.range(-0.25, 0.25); p.flipX = r.sign();
      p.grow = r.range(1.8, 2.3); p.lifeA = 0;
      this._stepWispPos(p);
    } else if (e.kind === 'sand') {
      p.vx0 = r.range(e.vx[0], e.vx[1]);
      p.vy = r.range(-4, 6);
      p.bob = r.range(e.bob[0], e.bob[1]); p.w = r.range(1.5, 3);
      p.x = anywhere ? r.range(-20, W + 20) : -p.size - r.range(0, 60);
      p.yb = r.range(80, H - 20); p.y = p.yb;
      p.rot = 0; p.flipX = 1; p.lifeA = 1;
    } else if (e.kind === 'firefly') {
      p.x = r.range(80, W - 80); p.y = r.range(120, H - 40);
      p.vx = r.range(-12, 12); p.vy = r.range(-12, 12); p.tx = r.range(-14, 14); p.ty = r.range(-14, 14);
      p.retarget = r.range(0.8, 2); p.blink = r.range(2.2, 4); p.bph = r.range(0, 1);
      p.life = r.range(9, 15); p.age = anywhere ? r.range(0, p.life * 0.8) : 0; p.lifeA = 0; p.rot = 0;
    } else if (e.kind === 'glint') {
      p.x = r.range(70, W - 70); p.y = e.top ? r.range(100, 220) : r.range(110, H - 30);
      p.life = r.range(3, 6); p.age = anywhere ? r.range(0, p.life) : 0;
      p.tw = r.range(0.6, 1.1); p.spin = r.range(0.4, 0.9) * r.sign(); p.lifeA = 0;
    }
    return this._add(p);
  };

  Weather.prototype._stepWispPos = function (p) {
    // y(t) = y0 − v0·(1 − e^(−kt))/k : decaying buoyancy (rises ≈ 110–160 px in its life)
    var t = p.age;
    p.y = p.y0 - p.v0 * (1 - Math.exp(-p.k * t)) / p.k;
    p.x = p.x0 + p.wind * t + p.amp * Math.sin(p.w * t + p.ph) * Math.min(1, t / 1.5);
    var k = Math.min(1, t / p.life);
    p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
  };

  Weather.prototype._stepAmbient = function (p, dt) {
    var W = this.width, r = this.rng;
    p.age += dt;
    if (p.kind === 'mote') {
      p.x += (p.vx + 4 * Math.sin(p.age * 0.7 + p.ph)) * dt;
      p.y += (p.vy + 3 * Math.cos(p.age * 0.5 + p.ph)) * dt;
      p.twinkle = 0.65 + 0.35 * Math.sin(TAU * p.tw * p.age + p.ph);
      p.lifeA = Math.max(0, Math.min(1, p.age / 1.2, (p.life - p.age) / 1.2));
      if (p.age >= p.life) return false;
    } else if (p.kind === 'pripple') {
      if (p.age < 0) { p.lifeA = 0; p.size = p.s0; }
      else {
        var kr = p.age / p.life;
        p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(kr));
        p.lifeA = Math.min(1, kr / 0.12) * (1 - kr);
        if (p.age >= p.life) return false;
      }
    } else if (p.kind === 'wisp') {
      this._stepWispPos(p);
      p.rot += p.spin * dt;
      var ks = p.age / p.life;
      p.lifeA = Math.max(0, Math.min(1, ks / 0.2) * (1 - ks));    // fade in quickly, thin out as it spreads
      if (p.age >= p.life) return false;
    } else if (p.kind === 'sand') {
      // drift = base speed × (1 + gust); a gust also lifts the grains a little; plus a small saltation bob
      var vdrift = p.vy - 10 * this.gust, vx = p.vx0 * (1 + this.gust);
      p.x += vx * dt;
      p.yb += vdrift * dt;
      p.y = p.yb + p.bob * Math.sin(p.w * p.age + p.ph);
      p.vx = vx;
      p.rot = Math.atan2(vdrift + p.bob * p.w * Math.cos(p.w * p.age + p.ph), vx);   // the streak follows its motion
      p.flipX = 1;
      if (p.x > W + p.size + 10 || p.yb < 60 || p.yb > this.height + 20) return false;   // left the stage → respawn on the left
    } else if (p.kind === 'firefly') {
      p.retarget -= dt;
      if (p.retarget <= 0) { p.retarget = r.range(0.8, 2); p.tx = r.range(-14, 14); p.ty = r.range(-14, 14); }
      var kf = Math.min(1, 1.2 * dt);
      p.vx += (p.tx - p.vx) * kf; p.vy += (p.ty - p.vy) * kf;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 40 || p.x > W - 40) p.tx = (p.x < 40 ? 1 : -1) * Math.abs(p.tx);
      if (p.y < 110 || p.y > this.height - 30) p.ty = (p.y < 110 ? 1 : -1) * Math.abs(p.ty);
      var bphase = (p.age / p.blink + p.bph) % 1, on = bphase < 0.55 ? Math.sin(Math.PI * bphase / 0.55) : 0;
      p.twinkle = 0.12 + 0.88 * on * on;                            // soft glow on, then nearly dark
      p.lifeA = Math.max(0, Math.min(1, p.age / 1.5, (p.life - p.age) / 1.5));
      if (p.age >= p.life) return false;
    } else if (p.kind === 'glint') {
      var s = Math.max(0, Math.sin(TAU * p.tw * p.age + p.ph));
      p.lifeA = Math.max(0, Math.min(1, p.age / 0.5, (p.life - p.age) / 0.5)) * s * s * s * s;   // sharp twinkle
      p.size = p.s0 * (0.6 + 0.4 * s);
      p.rot += p.spin * dt;
      if (p.age >= p.life) return false;
    }
    if (p.fading) p.fade -= dt / 1.5; else if (p.fade < 1) p.fade = Math.min(1, p.fade + dt);
    var tw = p.kind === 'mote' || p.kind === 'firefly' ? p.twinkle : 1;
    p.alpha = Math.max(0, Math.min(1, p.a0 * tw * p.lifeA * p.fade));
    if (p.fading && p.fade <= 0) return false;
    return true;
  };

  /* ---------------- spray, splash, dust, ripples, sink ---------------- */
  Weather.prototype.smoke = function (x, y) {
    var r = this.rng;
    this._add({
      sprite: 'smoke', x: x + r.range(-6, 6), y: y, size: r.range(22, 30), rot: r.range(-1, 1), flipX: r.sign(),
      alpha: 0, layer: 'air', fx: 'smoke',
      vx: r.range(-8, 8), vy: r.range(-48, -34), wind: r.range(-6, 6), sink: r.range(8, 14), age: 0, life: r.range(2.0, 2.8),
      grow: r.range(2.2, 2.8), spin: r.range(-0.3, 0.3), a0: r.range(0.4, 0.55)
    });
  };

  /* Droplets thrown out of the top of the jet; they fall back into the basin (floor 55–80 px below). */
  Weather.prototype.splash = function (x, y) {
    var r = this.rng, n = r.int(6, 8);
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + r.range(-0.75, 0.75), sp = r.range(120, 210);
      this._drop(x + r.range(-5, 5), y + r.range(-2, 3), Math.cos(a) * sp, Math.sin(a) * sp,
        { size: [5, 9], layer: 'air', g: 700, floor: y + r.range(55, 80), life: 1.3 });
    }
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
      sprite: opts.sprite || 'droplet', x: x, y: y, size: r.range(opts.size[0], opts.size[1]), rot: 0, flipX: 1, alpha: 1,
      layer: opts.layer, fx: opts.sprite === 'dust' ? 'bit' : 'drop', vx: vx, vy: vy, g: opts.g || 700, floor: opts.floor, age: 0,
      life: opts.life || r.range(0.6, 0.9), a0: opts.a0 || 1
    };
    p.s0 = p.size;
    p.rot = p.fx === 'drop' ? Math.atan2(-vx, vy) : r.range(0, TAU);
    return this._add(p);
  };

  /* A coin sinks into the sand: a small sand puff + 2–3 sand bits that hop and fall back (ground layer). */
  Weather.prototype.sink = function (x, y) {
    var r = this.rng, n = r.int(2, 3);
    this._add({ sprite: 'dust', x: x, y: y, size: r.range(14, 18), rot: r.range(0, TAU), flipX: 1, alpha: 0, layer: 'ground',
      fx: 'dust', vx: 0, vy: -4, age: 0, life: 0.7, grow: 1.9, spin: 0, a0: 0.55 });
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + r.range(-1.0, 1.0), sp = r.range(40, 75);
      this._drop(x + r.range(-5, 5), y - r.range(1, 4), Math.cos(a) * sp, Math.sin(a) * sp,
        { sprite: 'dust', size: [4, 7], layer: 'ground', g: 420, floor: y + r.range(2, 7), life: 0.9, a0: 0.7 });
    }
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
    if (kind === 'coins') {
      // a shower of golden flecks: a ring flung out and up, then falling (they flip: flipX swings), + glints
      n = n || 10;
      for (i = 0; i < n; i++) {
        a = (i / n) * TAU + r.range(-0.2, 0.2); sp = r.range(130, 230);
        p = { sprite: 'spark', x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 10, size: r.range(8, 12), rot: r.range(0, TAU), flipX: 1,
          alpha: 1, layer: 'front', color: r.pick(COIN_COLORS), fx: 'fleck', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
          age: 0, life: r.range(0.75, 1.0), spin: r.range(-4, 4), flip: r.range(10, 16) * r.sign(), ph: r.range(0, TAU) };
        p.s0 = p.size;
        this._add(p);
      }
      for (i = 0; i < 4; i++) {
        a = r.range(0, TAU); sp = r.range(50, 110);
        p = { sprite: 'glint', x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 16, size: r.range(12, 18), rot: r.range(0, TAU), flipX: 1,
          alpha: 1, layer: 'front', fx: 'sparkle', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: r.range(0.45, 0.7), spin: r.range(-4, 4) };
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
      // spray puff: momentum out of the jet decays (drag), then the fine mist settles very slightly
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
    } else if (p.fx === 'drop' || p.fx === 'bit') {
      p.vy += p.g * dt;
      p.vx *= Math.exp(-0.8 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.fx === 'drop') p.rot = Math.atan2(-p.vx, p.vy);     // tail points back along the motion
      else p.rot += 6 * dt;
      if (p.floor !== undefined && p.vy > 0 && p.y >= p.floor) return false;   // back in the basin / on the sand
      p.alpha = (p.a0 || 1) * (k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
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
    } else if (p.fx === 'fleck') {
      // a golden fleck: drag + gravity, flipping like a tiny coin
      var df = Math.exp(-1.4 * dt);
      p.vx *= df; p.vy = p.vy * df + 520 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      var ff = Math.cos(p.flip * p.age + p.ph);
      p.flipX = Math.abs(ff) < 0.2 ? (ff < 0 ? -0.2 : 0.2) : ff;
      p.alpha = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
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

  /* Gusts: a smooth sin² bump of amplitude 0.6–1.2 (× base speed), 1.5–2.8 s long, every 3–7 s. */
  Weather.prototype._stepGust = function (dt) {
    var r = this.rng;
    if (this._gustDur > 0) {
      this._gustAge += dt;
      var u = this._gustAge / this._gustDur;
      if (u >= 1) { this._gustDur = 0; this.gust = 0; this._gustT = r.range(3, 7); }
      else { var s = Math.sin(Math.PI * u); this.gust = this._gustAmp * s * s; }
      return;
    }
    this._gustT -= dt;
    if (this._gustT <= 0) { this._gustDur = r.range(1.5, 2.8); this._gustAmp = r.range(0.6, 1.2); this._gustAge = 0; }
  };

  /* ---------------- update ---------------- */
  Weather.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;                                       // tab-out: no huge jumps
    this.t += dt;
    this._stepGust(dt);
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
        var anywhere = em[i].kind === 'mote' || em[i].kind === 'glint' || em[i].kind === 'firefly';
        if (!this._spawnAmbient(i, anywhere, false)) { this._budget[i] = 0; break; }
      }
    }
    // steady gentle spray puffs from the jet
    if (this.autoSmoke) {
      this._smokeT -= dt;
      if (this._smokeT <= 0) { this.smoke(this.spout.x, this.spout.y); this._smokeT = this.rng.range(1.4, 2.4); }
    }
  };

  POM.Weather = Weather;
})(window.POM = window.POM || {});
