/* Juni's Rooftop Serenade — FRN.Weather (season ambience, Grammo's horn puffs, soot dust, fading notes, bursts).
 * No DOM, deterministic from the seed. Contract: docs/DESIGN.md §5.
 *
 *   const wx = new FRN.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant });   // 0 spring, 1 summer, 2 autumn, 3 winter; the old ambience fades out
 *   wx.update(dt);
 *   wx.burst('sparkle' | 'spark' | 'confetti' | 'stars' | 'notes' | 'feathers', x, y, n);
 *   wx.smoke(x, y);      // one soft cream puff from the horn (also emitted on its own from SPOUT while autoSmoke)
 *   wx.splash(x, y);     // tiny sparks thrown out of the horn that fall back onto Grammo
 *   wx.dust(x, y);       // a soft lavender soot-dust puff on the ground layer
 *   wx.sink(x, y);       // a note fades away: a few small sparkles rise from its spot
 *   wx.particles         // [{ sprite, x, y, size, rot, flipX, alpha, layer, color? }]
 *
 * Drawing: translate(x, y) → rotate(rot) → scale(flipX, 1) → draw `particles/<sprite>.svg` centred, `size`
 * px wide (height by the sprite's aspect), globalAlpha = alpha. Sprites are only: petal firefly glint leaf snow
 * wisp smoke dust sparkle spark feather. A particle with `color` should be tinted with it (confetti and note
 * flecks are `spark` bits, stars are `sparkle`s). |flipX| ∈ [0.2, 1]. Layers: 'ground' (under entities: dust),
 * 'air' (over entities: petals, fireflies, glints, leaves, snow, wisps, horn puffs, sparks), 'front' (bursts).
 * Hard cap CAP = 260; a burst may evict the oldest ambient particle, ambience never evicts.
 *
 * Motion (docs/MECHANICS.md §7):
 *  - petals (spring): fall slowly while swinging side to side like a pendulum (x = A·sin(ωt)), tilted along the
 *    swing (rot ∝ cos(ωt), i.e. into the sideways motion), braking a little at each end of the swing; they also
 *    tumble (flipX = cos of a slower phase). A few glints twinkle.
 *  - fireflies (summer): slow random wander (velocity relaxes towards a drifting target), soft on/off blink; glints.
 *  - leaves (autumn): 3 depth layers blowing left → right; farther = smaller, slower, dimmer; gusts speed every
 *    layer up together and make them tumble faster; flipX = cos(flip·t) (a leaf turning over).
 *  - snow (winter): 3 depth layers (far small slow dim, near big fast bright), gentle sway; now and then a
 *    chimney wisp rises near the top edge with decaying buoyancy, spreads and fades.
 *  - horn puff (smoke): leaves the horn upwards, drag slows it, it grows and fades.
 *  - splash sparks: ballistic with gravity, gone at their floor line.
 *  - sparkle/spark/stars/notes: radial bursts with air drag v·e^(−kt); sparks, stars and note flecks also fall.
 *  - confetti: launched up, quadratic air drag + flutter damping → flutters down at ≈ 130 px/s, tumbling.
 *  - feathers: puffed out, then they float down swinging like the petals.
 */
(function (FRN) {
  'use strict';

  var CAP = 260;
  var TAU = Math.PI * 2;
  var CONFETTI = ['#ff6b6b', '#ffd23f', '#4ecdc4', '#a06cd5', '#ff8fb1', '#7ed957', '#4ea8ff'];
  var STAR_COLORS = ['#ffe066', '#fff3b0', '#ffd23f'];
  var NOTE_COLORS = ['#ffc93c', '#5ec8ff', '#ff7f8f', '#5fe0a8'];   // gold, sky-blue, coral-pink, mint (the 4 notes)

  /* Emitters per season. Sparse on purpose: the play area must stay readable (≈ 15–40 ambient particles). */
  var ZONES = [
    [ // spring: blossom petals fluttering down + a few glints
      { kind: 'petal', sprite: 'petal', count: 14, size: [9, 14], alpha: [0.6, 0.9], vy: [16, 28] },
      { kind: 'glint', sprite: 'glint', count: 4, size: [12, 18], alpha: [0.55, 0.85] }
    ],
    [ // summer: fireflies + glints
      { kind: 'firefly', sprite: 'firefly', count: 12, size: [12, 18], alpha: [0.7, 1] },
      { kind: 'glint', sprite: 'glint', count: 5, size: [12, 18], alpha: [0.6, 0.9], top: true }
    ],
    [ // autumn: leaves in 3 depth layers (far → near)
      { kind: 'leaf', sprite: 'leaf', count: 12, size: [9, 12], alpha: [0.35, 0.5], vx: [45, 65], fall: [6, 12] },
      { kind: 'leaf', sprite: 'leaf', count: 8, size: [14, 18], alpha: [0.6, 0.75], vx: [85, 115], fall: [10, 18] },
      { kind: 'leaf', sprite: 'leaf', count: 5, size: [21, 26], alpha: [0.8, 0.95], vx: [145, 185], fall: [14, 24] }
    ],
    [ // winter: snow in 3 depth layers (far → near) + an occasional chimney wisp near the top
      { kind: 'snow', sprite: 'snow', count: 16, size: [5, 7], alpha: [0.35, 0.5], vy: [16, 24], sway: [4, 8] },
      { kind: 'snow', sprite: 'snow', count: 10, size: [8, 11], alpha: [0.55, 0.7], vy: [30, 40], sway: [6, 11] },
      { kind: 'snow', sprite: 'snow', count: 6, size: [13, 17], alpha: [0.75, 0.9], vy: [52, 68], sway: [8, 14] },
      { kind: 'wisp', sprite: 'wisp', count: 2, size: [26, 34], alpha: [0.2, 0.32] }
    ]
  ];

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = FRN.RNG(opts.seed !== undefined ? opts.seed : 5);
    this.cap = CAP;
    this.particles = [];
    this.zone = -1;
    this.t = 0;
    this.autoSmoke = opts.autoSmoke !== false;
    this.spout = opts.spout || FRN.SPOUT || { x: 480, y: 196 };
    this._smokeT = 0.5;
    this._budget = [];
    // wind gusts (autumn leaves): gust = extra speed factor, a smooth bump every 3–7 s
    this.gust = 0;
    this._gustT = 2; this._gustDur = 0; this._gustAmp = 0; this._gustAge = 0;
    this.setLevel(opts.zone || 0, { instant: true });
  }

  Weather.ZONES = ZONES;
  Weather.SEASONS = ZONES;      // old name
  Weather.CAP = CAP;
  Weather.SPRITES = ['petal', 'firefly', 'glint', 'leaf', 'snow', 'wisp', 'smoke', 'dust', 'sparkle', 'spark', 'feather'];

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

  function flip(c) { return Math.abs(c) < 0.2 ? (c < 0 ? -0.2 : 0.2) : c; }

  /* ---------------- seasons ---------------- */
  Weather.prototype.setLevel = function (zone, opts) {
    zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    if (zone === this.zone && !instant) return;
    this.zone = zone;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (!p.ambient) continue;
      if (instant) this.particles.splice(i, 1); else p.fading = true;   // old season fades out over 1.5 s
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
    if (e.kind === 'petal' || e.kind === 'feather') {
      // pendulum flutter: swing A·sin(ω t + φ) sideways while sinking; tumble with a slower phase
      p.x0 = r.range(-10, W + 10); p.y0 = anywhere ? r.range(-20, H) : r.range(-40, -15);
      p.vy0 = r.range(e.vy[0], e.vy[1]); p.wind = r.range(4, 12);
      p.A = r.range(14, 26); p.w = r.range(1.4, 2.2); p.tilt = r.range(0.5, 0.8); p.tum = r.range(1.2, 2.6) * r.sign();
      p.age = 0; p.lifeA = 1;
      this._stepFlutter(p, 0);
    } else if (e.kind === 'leaf') {
      p.vx0 = r.range(e.vx[0], e.vx[1]); p.vy = r.range(e.fall[0], e.fall[1]);
      p.bob = r.range(3, 7); p.w = r.range(1.5, 3); p.spin = r.range(1.5, 3.5) * r.sign(); p.fl = r.range(2, 4.5);
      p.x = anywhere ? r.range(-20, W + 20) : -p.size - r.range(0, 60);
      p.yb = anywhere ? r.range(70, H - 20) : r.range(40, H - 120); p.y = p.yb; p.lifeA = 1;
    } else if (e.kind === 'snow') {
      p.x0 = r.range(-10, W + 10); p.y = anywhere ? r.range(-10, H) : r.range(-30, -8);
      p.vy = r.range(e.vy[0], e.vy[1]); p.wind = r.range(3, 9); p.A = r.range(e.sway[0], e.sway[1]); p.w = r.range(0.8, 1.6);
      p.spin = r.range(-0.6, 0.6); p.lifeA = 1; p.age = 0;
      p.x = p.x0 + p.A * Math.sin(p.ph);
    } else if (e.kind === 'wisp') {
      // a chimney wisp rising just above the roof line near the top edge; waits (age < 0, invisible) in between
      p.life = r.range(4, 6); p.age = anywhere ? r.range(-3, p.life * 0.5) : -r.range(2, 6);
      p.x = p.x0 = r.range(90, W - 90);
      p.y0 = r.range(150, 185); p.v0 = r.range(22, 30); p.k = r.range(0.3, 0.4);
      p.amp = r.range(5, 10); p.w = r.range(0.8, 1.3); p.wind = r.range(3, 8);
      p.spin = r.range(-0.1, 0.1); p.rot = r.range(-0.2, 0.2); p.flipX = r.sign();
      p.grow = r.range(1.6, 2.1); p.lifeA = 0;
      this._stepWispPos(p);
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

  /* Falling-leaf flutter (petals, feathers): s = sin(ωt + φ). Sideways x = A·s; the tilt follows the sideways
   * velocity (rot = tilt·cos), and the sink speed drops near the ends of the swing (where it "catches the air"). */
  Weather.prototype._stepFlutter = function (p, dt) {
    var a = p.w * p.age + p.ph, s = Math.sin(a), co = Math.cos(a);
    p.y0 += p.vy0 * (0.55 + 0.45 * co * co) * dt;
    p.x0 += p.wind * dt;
    p.x = p.x0 + p.A * s; p.y = p.y0;
    p.rot = p.tilt * co;
    p.flipX = flip(Math.cos(p.tum * p.age + p.ph));
  };

  Weather.prototype._stepWispPos = function (p) {
    // y(t) = y0 − v0·(1 − e^(−kt))/k : decaying buoyancy (rises ≈ 50–80 px in its life)
    var t = Math.max(0, p.age);
    p.y = p.y0 - p.v0 * (1 - Math.exp(-p.k * t)) / p.k;
    p.x = p.x0 + p.wind * t + p.amp * Math.sin(p.w * t + p.ph) * Math.min(1, t / 1.5);
    var k = Math.min(1, t / p.life);
    p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
  };

  Weather.prototype._stepAmbient = function (p, dt) {
    var W = this.width, H = this.height, r = this.rng;
    p.age += dt;
    if (p.kind === 'petal') {
      this._stepFlutter(p, dt);
      if (p.y > H + 20 || p.x > W + 40) return false;
    } else if (p.kind === 'leaf') {
      var g = this.gust, vx = p.vx0 * (1 + g);
      p.x += vx * dt;
      p.yb += (p.vy - 12 * g) * dt;                                // a gust lifts them a touch
      p.y = p.yb + p.bob * Math.sin(p.w * p.age + p.ph);
      p.vx = vx;
      p.rot += p.spin * (1 + g) * dt;                               // tumbling, faster in a gust
      p.flipX = flip(Math.cos(p.fl * p.age + p.ph));
      if (p.x > W + p.size + 10 || p.yb > H + 20) return false;     // left the stage → respawn on the left
    } else if (p.kind === 'snow') {
      p.y += p.vy * dt;
      p.x0 += p.wind * dt;
      p.x = p.x0 + p.A * Math.sin(p.w * p.age + p.ph);
      p.rot += p.spin * dt;
      if (p.y > H + 12) return false;
    } else if (p.kind === 'wisp') {
      if (p.age < 0) { p.lifeA = 0; }
      else {
        this._stepWispPos(p);
        p.rot += p.spin * dt;
        var ks = p.age / p.life;
        p.lifeA = Math.max(0, Math.min(1, ks / 0.2) * (1 - ks));    // fade in quickly, thin out as it spreads
        if (p.age >= p.life) return false;
      }
    } else if (p.kind === 'firefly') {
      p.retarget -= dt;
      if (p.retarget <= 0) { p.retarget = r.range(0.8, 2); p.tx = r.range(-14, 14); p.ty = r.range(-14, 14); }
      var kf = Math.min(1, 1.2 * dt);
      p.vx += (p.tx - p.vx) * kf; p.vy += (p.ty - p.vy) * kf;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 40 || p.x > W - 40) p.tx = (p.x < 40 ? 1 : -1) * Math.abs(p.tx);
      if (p.y < 110 || p.y > H - 30) p.ty = (p.y < 110 ? 1 : -1) * Math.abs(p.ty);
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
    var tw = p.kind === 'firefly' ? p.twinkle : 1;
    p.alpha = Math.max(0, Math.min(1, p.a0 * tw * p.lifeA * p.fade));
    if (p.fading && p.fade <= 0) return false;
    return true;
  };

  /* ---------------- horn puffs, splash, dust, sink ---------------- */
  Weather.prototype.smoke = function (x, y) {
    var r = this.rng;
    this._add({
      sprite: 'smoke', x: x + r.range(-6, 6), y: y, size: r.range(22, 30), rot: r.range(-1, 1), flipX: r.sign(),
      alpha: 0, layer: 'air', fx: 'smoke',
      vx: r.range(-8, 8), vy: r.range(-48, -34), wind: r.range(-6, 6), sink: r.range(6, 10), age: 0, life: r.range(2.0, 2.8),
      grow: r.range(2.2, 2.8), spin: r.range(-0.3, 0.3), a0: r.range(0.4, 0.55)
    });
  };

  /* Tiny sparks thrown out of the horn; they fall back onto Grammo (floor 55–80 px below the horn mouth). */
  Weather.prototype.splash = function (x, y) {
    var r = this.rng, n = r.int(6, 8);
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + r.range(-0.75, 0.75), sp = r.range(120, 210);
      this._drop(x + r.range(-5, 5), y + r.range(-2, 3), Math.cos(a) * sp, Math.sin(a) * sp,
        { sprite: 'spark', size: [5, 8], layer: 'air', g: 600, floor: y + r.range(55, 80), life: 1.3, color: r.pick(STAR_COLORS) });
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

  Weather.prototype._drop = function (x, y, vx, vy, opts) {
    var r = this.rng, p = {
      sprite: opts.sprite || 'spark', x: x, y: y, size: r.range(opts.size[0], opts.size[1]), rot: r.range(0, TAU), flipX: 1, alpha: 1,
      layer: opts.layer, fx: 'drop', vx: vx, vy: vy, g: opts.g || 600, floor: opts.floor, age: 0,
      life: opts.life || r.range(0.6, 0.9), a0: opts.a0 || 1, spin: r.range(-6, 6)
    };
    if (opts.color) p.color = opts.color;
    p.s0 = p.size;
    return this._add(p);
  };

  /* A resting note fades away: 3–4 small sparkles rise from its spot, drift and fade. */
  Weather.prototype.sink = function (x, y) {
    var r = this.rng, n = r.int(3, 4);
    for (var i = 0; i < n; i++) {
      var p = { sprite: 'sparkle', x: x + r.range(-10, 10), y: y - r.range(4, 14), size: r.range(8, 12), rot: r.range(0, TAU),
        flipX: 1, alpha: 0, layer: 'air', fx: 'rise', vx: r.range(-10, 10), vy: -r.range(30, 55), age: -i * 0.08,
        life: r.range(0.7, 1.0), spin: r.range(-2, 2), a0: r.range(0.7, 0.95) };
      p.s0 = p.size;
      this._add(p);
    }
  };

  /* ---------------- bursts ---------------- */
  Weather.prototype.burst = function (kind, x, y, n) {
    var r = this.rng, i, a, sp, p;
    if (kind === 'confetti') {
      n = n || 70;
      for (i = 0; i < n; i++) {
        a = -Math.PI / 2 + r.range(-1.1, 1.1); sp = r.range(260, 560);
        this._add({ sprite: 'spark', x: x + r.range(-10, 10), y: y, size: r.range(8, 12), rot: r.range(0, TAU), flipX: 1,
          alpha: 1, layer: 'front', color: r.pick(CONFETTI), fx: 'confetti',
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: r.range(2.4, 3.2),
          spin: r.range(-6, 6), fl: r.range(5, 10), ph: r.range(0, TAU) });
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
    if (kind === 'feathers') {
      // owl feathers: puffed out, then they float down swinging (same flutter as the petals)
      n = n || 6;
      for (i = 0; i < n; i++) {
        a = (i / n) * TAU + r.range(-0.3, 0.3); sp = r.range(60, 120);
        p = { sprite: 'feather', x: x, y: y, size: r.range(14, 20), rot: 0, flipX: 1, alpha: 1, layer: 'front', fx: 'feather',
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 40, age: 0, life: r.range(1.6, 2.2),
          A: r.range(8, 14), w: r.range(3, 4.5), tilt: r.range(0.5, 0.8), tum: r.range(1.5, 3) * r.sign(), ph: r.range(0, TAU), ox: 0 };
        p.s0 = p.size;
        this._add(p);
      }
      return;
    }
    if (kind === 'notes') {
      // a shower of coloured flecks (the 4 note colours): a ring flung out and up, then falling, flipping; + glints
      n = n || 10;
      for (i = 0; i < n; i++) {
        a = (i / n) * TAU + r.range(-0.2, 0.2); sp = r.range(130, 230);
        p = { sprite: 'spark', x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 10, size: r.range(8, 12), rot: r.range(0, TAU), flipX: 1,
          alpha: 1, layer: 'front', color: r.pick(NOTE_COLORS), fx: 'fleck', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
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
    if (p.age < 0) { p.alpha = 0; return true; }                    // staggered start (sink sparkles)
    var k = p.age / p.life;
    if (k >= 1) return false;
    if (!p.s0) p.s0 = p.size;
    if (p.fx === 'smoke') {
      // horn puff: momentum out of the horn decays (drag), then it drifts and rises a little slower
      var drag = Math.exp(-1.1 * dt);
      p.vx = p.vx * drag + p.wind * (1 - drag); p.vy = p.vy * drag + p.sink * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
      p.rot += p.spin * dt;
      p.alpha = p.a0 * Math.min(1, k / 0.15) * (1 - k);
    } else if (p.fx === 'dust') {
      var dd = Math.exp(-6 * dt);
      p.vx *= dd; p.vy *= dd;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
      p.alpha = p.a0 * Math.min(1, k / 0.12) * (1 - k);
    } else if (p.fx === 'rise') {
      var dr0 = Math.exp(-1.5 * dt);
      p.vx *= dr0; p.vy *= dr0;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.size = p.s0 * (1 - 0.5 * k);
      p.alpha = p.a0 * Math.min(1, k / 0.2) * (1 - k);
    } else if (p.fx === 'drop') {
      p.vy += p.g * dt;
      p.vx *= Math.exp(-0.8 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.floor !== undefined && p.vy > 0 && p.y >= p.floor) return false;   // back on Grammo
      p.alpha = (p.a0 || 1) * (k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
      p.size = p.s0 * (1 - 0.3 * k);
    } else if (p.fx === 'confetti') {
      var g = 520, cd = 0.0045, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);   // gravity + quadratic drag
      p.vx += (-cd * v * p.vx) * dt;
      p.vy += (g - cd * v * p.vy) * dt;
      if (p.vy > 60) p.vy += (60 - p.vy) * Math.min(1, 6 * dt);             // flutter damping (terminal ≈ 130 px/s)
      p.x += (p.vx + 30 * Math.sin(p.fl * 0.5 * p.age + p.ph)) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flipX = flip(Math.cos(p.fl * p.age + p.ph));
      p.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      if (p.y > this.height + 20) return false;
    } else if (p.fx === 'feather') {
      // the puff out decays quickly (drag), then a slow sink with the pendulum flutter
      var df0 = Math.exp(-3 * dt);
      p.vx *= df0; p.vy = p.vy * df0 + 70 * dt;
      if (p.vy > 34) p.vy += (34 - p.vy) * Math.min(1, 4 * dt);
      var a = p.w * p.age + p.ph, osc = p.A * Math.sin(a) * Math.min(1, p.age / 0.4);
      p.x += p.vx * dt + (osc - p.ox); p.ox = osc;
      p.y += p.vy * dt;
      p.rot = p.tilt * Math.cos(a) * Math.min(1, p.age / 0.4);
      p.flipX = flip(Math.cos(p.tum * p.age + p.ph));
      p.alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    } else if (p.fx === 'fleck') {
      // a coloured fleck: drag + gravity, flipping like a tiny note
      var df = Math.exp(-1.4 * dt);
      p.vx *= df; p.vy = p.vy * df + 520 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flipX = flip(Math.cos(p.flip * p.age + p.ph));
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
        var anywhere = em[i].kind === 'glint' || em[i].kind === 'firefly';
        if (!this._spawnAmbient(i, anywhere, false)) { this._budget[i] = 0; break; }
      }
    }
    // steady gentle puffs from Grammo's horn
    if (this.autoSmoke) {
      this._smokeT -= dt;
      if (this._smokeT <= 0) { this.smoke(this.spout.x, this.spout.y); this._smokeT = this.rng.range(1.4, 2.4); }
    }
  };

  FRN.Weather = Weather;
})(window.FRN = window.FRN || {});
