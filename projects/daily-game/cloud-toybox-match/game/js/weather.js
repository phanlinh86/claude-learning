/* Nimbi's Toybox Tunes — NTT.Weather (zone ambience inside the toy chest, bursts, card-landing puffs).
 * Deterministic from the seed, no DOM. Contract: docs/DESIGN.md §5.
 *
 *   const wx = new NTT.Weather({ width: 960, height: 540, seed: 7 });
 *   wx.setLevel(zone, { instant: true });   // 0 shelf, 1 blocks, 2 plush, 3 treasure (or the key string)
 *   wx.setGravity(mul);                     // world.grav: everything that falls scales with it
 *   wx.update(dt);
 *   wx.burst('sparkle' | 'spark' | 'confetti' | 'dust' | 'notes', x, y, n);
 *   wx.puff(x, y);                          // a soft fluff puff (a card landing on the board)
 *   wx.particles  // [{ sprite, x, y, size, rot, flipX, alpha, layer, color? }]
 *
 * Drawing: translate(x, y) → rotate(rot) → scale(flipX, 1) → draw `particles/<sprite>.svg` centred at
 * `size` px wide (height by the sprite's aspect), globalAlpha = alpha. sprite 'confetti' is also a file
 * (a paper strip); `color` is a tint suggestion the renderer may use (or draw a size × 0.6·size rect).
 * |flipX| ∈ [0.2, 1] (never 0, so nothing vanishes edge-on).
 * Sprites: mote, block, feather, fluff, star, note, sparkle, spark, confetti.
 * layer: 'outside' (seen through the chest openings), 'room' (in front of the wall, behind the board),
 * 'front' (over everything). Hard cap: CAP particles.
 *
 * Motion (docs/MECHANICS.md §8). G = this.grav (zone gravity multiplier):
 *  - motes (shelf): near-weightless dust in the sunbeam: a slow random drift (two incommensurate sines per
 *    mote) plus a tiny settling speed ∝ G; twinkle = alpha × (0.35 + 0.65 sin²).
 *  - blocks (blocks): a little wooden block now and then: free fall (g = 700·G, light linear drag),
 *    tumbling (spin), ONE bounce on the floor line y = 478 with restitution 0.35 (spin and sideways speed
 *    lose energy to friction), then it lies still and fades. Far ones (outside) fall through the openings.
 *  - feathers (plush): a pendulum under a pivot that falls at terminal speed (∝ √G, quadratic drag):
 *      φ = φmax·sin(ωt + ph), ω = √(gp·G / L);  x = px + L·sin φ,  y = py + L·cos φ  (swoops up at each end),
 *    rot = −φ (the quill lies along the arc's tangent); fluff puffs drift and settle very slowly.
 *  - stars (treasure): glow-stars twinkling in place in the outside layer (sin², per-star rate) and tiny
 *    stars drifting slowly down (moon gravity) with a side-to-side sway, in the room layer.
 *  - bursts: sparkle (radial + air drag), spark (drag + gravity), confetti (gravity + quadratic drag, flutter,
 *    tumbling), dust (low sideways puff, drag), notes (rise with buoyancy, sway, fade); puff = fluff ring.
 */
(function (NTT) {
  'use strict';

  var CAP = 260;              // hard particle cap (bursts may evict ambience)
  var TAU = Math.PI * 2;
  var OUT_Y0 = 90, OUT_Y1 = 310;   // px, the chest openings (outside particles live here)
  var FLOOR = 478;            // px, floor line (FLOOR_Y): blocks bounce here
  var CONFETTI = ['#ff7a59', '#ffd23f', '#4ecdc4', '#a06cd5', '#ff5d8f', '#7ed957', '#4ea8ff'];
  var NOTE_COL = ['#ff6b6b', '#4ea8ff', '#ffd23f', '#a06cd5', '#4ecdc4', '#ff9f43'];
  var PEND_G = 140;           // px/s², pendulum "gravity" for feathers at G = 1 → ω = √(140/L)
  var KEYS = ['shelf', 'blocks', 'plush', 'treasure'];

  /* Emitters per zone. size [a,b] px, alpha [a,b]. kind-specific fields documented in _place. */
  var ZONES = [
    [ // shelf: sunbeam dust motes
      { kind: 'mote', sprite: 'mote', layer: 'outside', count: 26, size: [3, 6], alpha: [0.45, 0.85], x: [0, 960], y: [OUT_Y0, OUT_Y1], drift: [4, 9], settle: 2.5 },
      { kind: 'mote', sprite: 'mote', layer: 'room', count: 14, size: [5, 8], alpha: [0.5, 0.9], x: [0, 960], y: [80, 460], drift: [5, 11], settle: 3.5 }
    ],
    [ // blocks: tumbling toy blocks + a few motes
      { kind: 'block', sprite: 'block', layer: 'outside', count: 3, every: [1.2, 2.6], size: [9, 13], alpha: [0.7, 0.9] },
      { kind: 'block', sprite: 'block', layer: 'room', count: 2, every: [2.2, 4.2], size: [14, 20], alpha: [0.95, 1] },
      { kind: 'mote', sprite: 'mote', layer: 'outside', count: 10, size: [3, 5], alpha: [0.35, 0.65], x: [0, 960], y: [OUT_Y0, OUT_Y1], drift: [3, 7], settle: 2 }
    ],
    [ // plush: feathers swinging down + drifting fluff
      { kind: 'feather', sprite: 'feather', layer: 'outside', count: 14, size: [12, 17], alpha: [0.75, 0.95], fall: [14, 24], L: [14, 26], phi: [0.5, 0.9], wind: -8 },
      { kind: 'feather', sprite: 'feather', layer: 'room', count: 5, size: [18, 24], alpha: [0.85, 1], fall: [18, 30], L: [20, 34], phi: [0.5, 0.9], wind: -5 },
      { kind: 'fluff', sprite: 'fluff', layer: 'outside', count: 8, size: [10, 16], alpha: [0.45, 0.75], x: [0, 960], y: [OUT_Y0, OUT_Y1], drift: [4, 8], settle: 3 },
      { kind: 'fluff', sprite: 'fluff', layer: 'room', count: 4, size: [14, 20], alpha: [0.4, 0.65], x: [0, 960], y: [100, 450], drift: [5, 9], settle: 4 }
    ],
    [ // treasure: twinkling glow-stars + tiny stars drifting down in moon gravity
      { kind: 'twinkle', sprite: 'star', layer: 'outside', count: 22, size: [6, 12], alpha: [0.6, 1] },
      { kind: 'drift', sprite: 'star', layer: 'room', count: 10, size: [5, 9], alpha: [0.55, 0.9], fall: [8, 16] },
      { kind: 'drift', sprite: 'star', layer: 'outside', count: 8, size: [3, 6], alpha: [0.4, 0.7], fall: [5, 10] }
    ]
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function minFlip(f) { return Math.abs(f) < 0.2 ? (f < 0 ? -0.2 : 0.2) : f; }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = NTT.RNG(opts.seed !== undefined ? opts.seed : 5);
    this.cap = CAP;
    this.particles = [];
    this.zone = -1;
    this.season = -1;         // alias of zone (fork name)
    this.grav = 1;
    this.t = 0;
    this._spawnBudget = [];
    this._blockT = [];
    this.setLevel(opts.zone !== undefined ? opts.zone : (opts.season || 0), { instant: true });
  }

  Weather.ZONES = ZONES;
  Weather.CAP = CAP;

  /** setGravity(mul) — world.grav (0.5 … 1.3). Falling ambience and bursts use it at once. */
  Weather.prototype.setGravity = function (mul) { this.grav = clamp(+mul || 1, 0.1, 3); };

  Weather.prototype._add = function (p) {
    if (this.particles.length >= this.cap) {
      if (p.ambient) return null;                                // ambience just waits for room
      // a burst evicts the oldest ambient particle (bursts are what the player is looking at)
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
    if (typeof zone === 'string') zone = Math.max(0, KEYS.indexOf(zone));
    zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    if (zone === this.zone && !instant) return;
    this.zone = this.season = zone;
    var i, p;
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      if (!p.ambient) continue;
      if (instant) this.particles.splice(i, 1); else p.fading = true;   // old zone fades out over ~1.5 s
    }
    var em = ZONES[zone], r = this.rng;
    this._spawnBudget = em.map(function () { return 0; });
    this._blockT = em.map(function (e) { return e.every ? r.range(0.2, e.every[0]) : 0; });
    if (instant) for (i = 0; i < em.length; i++) if (em[i].kind !== 'block') for (var n = 0; n < em[i].count; n++) this._spawnAmbient(i, true, true);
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
    var r = this.rng, e = ZONES[this.zone][ei];
    var p = {
      sprite: e.sprite, x: 0, y: 0, size: r.range(e.size[0], e.size[1]), rot: 0, flipX: 1,
      alpha: 0, layer: e.layer,
      ambient: true, zone: this.zone, ei: ei, kind: e.kind, fading: false, fade: instant ? 1 : 0,
      a0: r.range(e.alpha[0], e.alpha[1]), age: r.range(0, 10), ph: r.range(0, TAU),
      yMax: e.layer === 'outside' ? OUT_Y1 : FLOOR
    };
    this._place(p, e, anywhere);
    return this._add(p);
  };

  /* (Re)place an ambient particle: at a random spot (anywhere) or at the top of its band. */
  Weather.prototype._place = function (p, e, anywhere) {
    var r = this.rng, W = this.width;
    if (e.kind === 'mote' || e.kind === 'fluff') {
      // home band; a slow wander: velocity = two sines per axis (incommensurate) + a tiny settle ∝ G
      p.x0 = e.x[0]; p.x1 = e.x[1]; p.y0 = e.y[0]; p.y1 = e.y[1];
      p.x = r.range(e.x[0], e.x[1]);
      p.y = anywhere ? r.range(e.y[0], e.y[1]) : e.y[0] + r.range(0, 20);
      p.amp = r.range(e.drift[0], e.drift[1]);                 // px/s
      p.wx = [TAU * r.range(0.03, 0.08), TAU * r.range(0.09, 0.17)];
      p.wy = [TAU * r.range(0.04, 0.09), TAU * r.range(0.11, 0.2)];
      p.settle = e.settle * r.range(0.6, 1.4);                  // px/s at G = 1
      p.twHz = r.range(0.15, 0.45);
      p.spin = r.range(-0.4, 0.4);
    } else if (e.kind === 'feather') {
      p.vt0 = r.range(e.fall[0], e.fall[1]);                    // terminal fall speed of the pivot at G = 1
      p.vy = p.vt0;
      p.L = r.range(e.L[0], e.L[1]);
      p.phi = r.range(e.phi[0], e.phi[1]);
      p.wind = e.wind * r.range(0.6, 1.4);
      p.tumble = r.range(0.7, 1.6) * r.sign();
      p.px = r.range(-30, W + 30);
      p.py = anywhere ? r.range(-20, p.yMax) : -p.size - p.L - r.range(0, 30);
      p.th = p.ph;                                              // pendulum phase (integrated: ω may change with G)
    } else if (e.kind === 'twinkle') {
      p.x = r.range(10, W - 10); p.y = r.range(OUT_Y0 + 6, OUT_Y1 - 6);
      p.twHz = r.range(0.2, 0.6);
      p.rot = r.range(-0.3, 0.3);
      p.age = anywhere ? r.range(0, 10) : 0;
    } else if (e.kind === 'drift') {
      p.vt0 = r.range(e.fall[0], e.fall[1]);                    // px/s at G = 1 (× G: moon gravity = slow)
      p.x0 = r.range(0, W);
      p.y = anywhere ? r.range(e.layer === 'outside' ? OUT_Y0 : 80, p.yMax) : (e.layer === 'outside' ? OUT_Y0 - 10 : -10);
      p.sway = r.range(6, 14); p.sw = TAU * r.range(0.08, 0.16);
      p.twHz = r.range(0.3, 0.7);
      p.spin = r.range(-0.6, 0.6);
      p.x = p.x0;
    }
  };

  /* A small wooden block tumbling down (DESIGN: "now and then"). */
  Weather.prototype._spawnBlock = function (ei) {
    var r = this.rng, e = ZONES[this.zone][ei], W = this.width;
    var far = e.layer === 'outside';
    var p = { sprite: 'block', x: r.range(40, W - 40), y: far ? OUT_Y0 - 14 : -20, size: r.range(e.size[0], e.size[1]),
      rot: r.range(0, TAU), flipX: 1, alpha: 0, layer: e.layer, ambient: true, zone: this.zone, ei: ei, kind: 'block',
      fading: false, fade: 1, a0: r.range(e.alpha[0], e.alpha[1]), age: 0, ph: 0,
      vx: r.range(-30, 30), vy: r.range(0, 40), spin: r.range(2, 5) * r.sign(), hits: 0, restT: 0,
      gk: far ? 0.6 : 1,                                        // far blocks look slower (perspective)
      yMax: far ? OUT_Y1 : FLOOR };
    return this._add(p);
  };

  Weather.prototype._stepAmbient = function (p, dt) {
    var W = this.width, G = this.grav, e;
    p.age += dt;
    var base = p.a0;
    if (p.kind === 'mote' || p.kind === 'fluff') {
      var vx = p.amp * (0.6 * Math.sin(p.wx[0] * p.age + p.ph) + 0.4 * Math.sin(p.wx[1] * p.age + 2 * p.ph));
      var vy = p.amp * (0.6 * Math.sin(p.wy[0] * p.age + 3 * p.ph) + 0.4 * Math.sin(p.wy[1] * p.age + p.ph)) + p.settle * G;
      p.x += vx * dt; p.y += vy * dt;
      p.rot += p.spin * dt;
      // soft walls: wrap sideways, settle out of the bottom of the band → re-enter at the top
      if (p.x < p.x0 - 10) p.x += (p.x1 - p.x0) + 20;
      if (p.x > p.x1 + 10) p.x -= (p.x1 - p.x0) + 20;
      if (p.y < p.y0 - 10) p.y = p.y0 - 10;
      if (p.y > p.y1) { if (p.fading) return false; e = ZONES[p.zone][p.ei]; this._place(p, e, false); p.fade = 0; }
      if (p.kind === 'mote') { var s = Math.sin(TAU * p.twHz * p.age + p.ph); base *= 0.35 + 0.65 * s * s; }
    } else if (p.kind === 'feather') {
      // pivot: relaxes to its terminal speed (quadratic drag → v_t ∝ √G) and drifts with the draught
      var vt = p.vt0 * Math.sqrt(G);
      p.vy += (vt - p.vy) * (1 - Math.exp(-3 * dt));
      p.py += p.vy * dt;
      p.px += p.wind * dt;
      p.th += Math.sqrt(PEND_G * G / p.L) * dt;               // ω = √(g/L), integrated (smooth if G changes)
      var phi = p.phi * Math.sin(p.th);
      p.x = p.px + p.L * Math.sin(phi);
      p.y = p.py + p.L * Math.cos(phi);
      p.rot = -phi;
      p.flipX = minFlip(Math.cos(p.tumble * p.age + p.ph));
      if (p.px < -60) p.px += W + 120;
      if (p.px > W + 60) p.px -= W + 120;
      if (p.y > p.yMax + p.size) { if (p.fading) return false; e = ZONES[p.zone][p.ei]; this._place(p, e, false); }
    } else if (p.kind === 'twinkle') {
      var tw = Math.sin(TAU * p.twHz * p.age + p.ph);
      base *= 0.2 + 0.8 * tw * tw;
      p.size = p.size;                                         // size fixed; the renderer may pulse it by alpha
    } else if (p.kind === 'drift') {
      p.y += p.vt0 * G * dt;                                    // a tiny star settling at its (drag-limited) speed ∝ G
      p.x = p.x0 + p.sway * Math.sin(p.sw * p.age + p.ph);
      p.rot += p.spin * dt;
      var tw2 = Math.sin(TAU * p.twHz * p.age + p.ph);
      base *= 0.45 + 0.55 * tw2 * tw2;
      if (p.y > p.yMax + p.size) { if (p.fading) return false; e = ZONES[p.zone][p.ei]; this._place(p, e, false); p.fade = 0; }
    } else if (p.kind === 'block') {
      if (p.hits < 2) {
        var g = 700 * G * p.gk, dr = Math.exp(-0.25 * dt);    // light linear drag
        p.vx *= dr; p.vy = p.vy * dr + g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.spin * dt;
        var floorY = p.yMax - p.size / 2;
        if (p.layer === 'outside') {
          if (p.y > p.yMax + p.size) return false;             // fell past the opening: gone
        } else if (p.y >= floorY && p.vy > 0) {
          p.y = floorY;
          p.hits++;
          if (p.hits === 1) { p.vy = -0.35 * p.vy; p.vx *= 0.7; p.spin *= -0.5; }   // restitution + friction
          else { p.vy = 0; p.vx = 0; p.spin = 0; p.restT = 0; }
          if (p.hits === 1 && Math.abs(p.vy) < 25) { p.vy = 0; p.vx = 0; p.spin = 0; p.hits = 2; }
        }
      } else {
        p.restT += dt;
        // settle onto the nearest flat face (a block lies flat), then fade
        var q = Math.PI / 2, target = Math.round(p.rot / q) * q;
        p.rot += (target - p.rot) * (1 - Math.exp(-10 * dt));
        if (p.restT > 0.6) p.fade -= dt / 0.6;
      }
      if (p.x < -40 || p.x > W + 40) return false;
      p.alpha = clamp(base * p.fade * Math.min(1, p.age / 0.15), 0, 1);
      if (p.fade <= 0) return false;
      if (p.fading) { p.fade -= dt / 1.5; if (p.fade <= 0) return false; }
      return true;
    }
    // alpha: fade in on spawn, fade out on zone change
    if (p.fading) p.fade -= dt / 1.5; else if (p.fade < 1) p.fade = Math.min(1, p.fade + dt / 1.0);
    p.alpha = clamp(base * p.fade, 0, 1);
    if (p.fading && p.fade <= 0) return false;
    return true;
  };

  /* ---------------- puff = a soft fluff ring (card landing) ---------------- */
  // 3 fluff blobs pushed out sideways along the board (70–130 px/s, drag 6 s⁻¹ → they travel ≈ 15–20 px),
  // rising a little (warm air), growing ×1.5 and fading over 0.5–0.7 s.
  Weather.prototype.puff = function (x, y) {
    var r = this.rng;
    for (var i = 0; i < 3; i++) {
      var dir = i === 0 ? -1 : i === 1 ? 1 : r.sign();
      this._add({
        sprite: 'fluff', x: x + dir * r.range(4, 14), y: y + r.range(-3, 2), size: r.range(12, 18), rot: r.range(0, TAU), flipX: 1,
        alpha: 0, layer: 'front', fx: 'puff',
        vx: dir * r.range(70, 130), vy: r.range(-25, -8), age: 0, life: r.range(0.5, 0.7), s0: 0, grow: 1.5,
        spin: r.range(-1, 1), a0: r.range(0.5, 0.7)
      });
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
    if (kind === 'dust') {
      // a low puff of dust motes along a surface: thrown sideways (60–160 px/s, slightly up), drag 5 s⁻¹, a weak
      // gravity 60·G lets them sink back; 0.5–0.9 s.
      n = n || 8;
      for (i = 0; i < n; i++) {
        var side = i % 2 ? 1 : -1;
        a = r.range(0.05, 0.5); sp = r.range(60, 160);
        this._add({ sprite: 'mote', x: x + side * r.range(0, 8), y: y + r.range(-2, 2), size: r.range(4, 8), rot: r.range(0, TAU), flipX: 1,
          alpha: 0.9, layer: 'front', fx: 'dust', vx: side * Math.cos(a) * sp, vy: -Math.sin(a) * sp, age: 0, life: r.range(0.5, 0.9), a0: r.range(0.6, 0.9) });
      }
      return;
    }
    if (kind === 'notes') {
      // little notes float up (buoyant: 40–80 px/s up, slowed by drag to a gentle rise), sway, spin a little, fade
      n = n || 5;
      for (i = 0; i < n; i++) {
        this._add({ sprite: 'note', x: x + r.range(-16, 16), y: y + r.range(-6, 6), size: r.range(12, 18), rot: r.range(-0.3, 0.3),
          flipX: r.chance(0.3) ? -1 : 1, alpha: 0, layer: 'front', color: r.pick(NOTE_COL), fx: 'notes',
          vx: r.range(-20, 20), vy: -r.range(40, 80), age: -i * 0.08, life: r.range(1.2, 1.8),
          sway: r.range(10, 20), sw: TAU * r.range(0.8, 1.4), ph: r.range(0, TAU) });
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
        spin: r.range(-5, 5), s0: 0 };
      p.s0 = p.size;
      this._add(p);
    }
  };

  Weather.prototype._stepFx = function (p, dt) {
    var G = this.grav;
    p.age += dt;
    if (p.age < 0) { p.alpha = 0; return true; }
    var k = p.age / p.life;
    if (k >= 1) return false;
    if (p.fx === 'puff') {
      var d = Math.exp(-6 * dt);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (!p.s0) p.s0 = p.size;
      p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
      p.rot += p.spin * dt;
      p.alpha = p.a0 * Math.min(1, k / 0.15) * (1 - k);
    } else if (p.fx === 'dust') {
      var dd = Math.exp(-5 * dt);
      p.vx *= dd; p.vy = p.vy * dd + 60 * G * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.alpha = p.a0 * (1 - k);
    } else if (p.fx === 'notes') {
      var nd = Math.exp(-1.2 * dt);
      p.vx *= nd; p.vy = p.vy * nd - 12 * dt;                  // buoyancy keeps a slow rise (terminal ≈ −10 px/s)
      p.x += (p.vx + p.sway * Math.cos(p.sw * p.age + p.ph)) * dt; p.y += p.vy * dt;
      p.rot = 0.25 * Math.sin(p.sw * p.age + p.ph);
      p.alpha = Math.min(1, k / 0.12) * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
    } else if (p.fx === 'confetti') {
      // gravity + quadratic drag + sideways flutter; terminal fall ≈ 60·√G px/s
      var g = 520 * G, cd = 0.0045, vtc = 60 * Math.sqrt(G);
      var v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      p.vx += (-cd * v * p.vx) * dt;
      p.vy += (g - cd * v * p.vy) * dt;
      if (p.vy > vtc) p.vy += (vtc - p.vy) * Math.min(1, 6 * dt);
      p.x += (p.vx + 30 * Math.sin(p.tumble * 0.5 * p.age + p.ph)) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flipX = minFlip(Math.cos(p.tumble * p.age + p.ph));
      p.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      if (p.y > this.height + 20) return false;
    } else {
      var dr = Math.exp(-(p.fx === 'spark' ? 3.2 : 4.5) * dt);
      p.vx *= dr; p.vy *= dr;
      if (p.fx === 'spark') p.vy += 600 * G * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.fx === 'sparkle') p.size = p.s0 * (k < 0.2 ? 0.6 + 2 * k : 1 - 0.6 * (k - 0.2) / 0.8);
      p.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    }
    p.alpha = clamp(p.alpha, 0, 1);
    return true;
  };

  /* ---------------- update ---------------- */
  Weather.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;                                  // tab-out: no huge jumps
    this.t += dt;
    var i, ps = this.particles;
    for (i = ps.length - 1; i >= 0; i--) {
      var p = ps[i];
      if (!p) continue;
      var keep = p.ambient ? this._stepAmbient(p, dt) : this._stepFx(p, dt);
      if (!keep) { var j = ps.indexOf(p); if (j >= 0) ps.splice(j, 1); }
    }
    // keep each zone emitter at its count (trickle in: at most count/2 per second); blocks come on a timer
    var em = ZONES[this.zone];
    for (i = 0; i < em.length; i++) {
      if (em[i].kind === 'block') {
        this._blockT[i] -= dt;
        if (this._blockT[i] <= 0) {
          if (this._count(i) < em[i].count) this._spawnBlock(i);
          this._blockT[i] = this.rng.range(em[i].every[0], em[i].every[1]);
        }
        continue;
      }
      var missing = em[i].count - this._count(i);
      if (missing <= 0) { this._spawnBudget[i] = 0; continue; }
      this._spawnBudget[i] += dt * Math.max(1, em[i].count / 2);
      var anywhere = em[i].kind !== 'feather';                // feathers enter from the top; the rest fade in where they are
      while (this._spawnBudget[i] >= 1 && missing > 0) {
        this._spawnBudget[i] -= 1; missing--;
        if (!this._spawnAmbient(i, anywhere)) { this._spawnBudget[i] = 0; break; }
      }
    }
  };

  NTT.Weather = Weather;
})(window.NTT = window.NTT || {});
