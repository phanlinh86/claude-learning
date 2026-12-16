/* Mango's Firefly Match — MFM.Weather (seasonal ambience, night fireflies, mist puffs, bursts).
 * Deterministic from the seed, no DOM. Contract: docs/DESIGN.md §5.
 *
 *   const wx = new MFM.Weather({ width: 960, height: 540, seed: 7 });
 *   wx.setLevel(season, { instant: true });   // 0 spring, 1 summer, 2 autumn, 3 winter
 *   wx.setDark(d);                            // 0 … 0.62 (world.dark): ambient fireflies (none in daylight)
 *   wx.update(dt);
 *   wx.burst('sparkle' | 'spark' | 'confetti' | 'splash' | 'leafpuff', x, y, n);
 *   wx.steam(x, y);                           // a soft mist puff (2–3 blobs)
 *   wx.particles  // [{ sprite, x, y, size, rot, flipX, alpha, layer, color? }]
 *
 * Drawing: translate(x, y) → rotate(rot) → scale(flipX, 1) → draw `particles/<sprite>.svg` centred at
 * `size` px wide (height by the sprite's aspect), globalAlpha = alpha. sprite 'confetti' = a rect
 * size × size·0.6 in `color`. |flipX| ∈ [0.2, 1] (never 0, so nothing vanishes edge-on).
 * Sprites: petal, butterfly, raindrop, splash, leaf, mist, firefly, sparkle, spark (+ 'confetti').
 * layer: 'outside' (behind the canopy, seen through the openings), 'room' (in front of the canopy, behind the
 * board), 'front' (over everything). Hard cap: CAP particles. Fireflies are additive-looking glows: the
 * renderer may draw them with 'lighter' compositing.
 *
 * Motion (docs/MECHANICS.md §8):
 *  - petals / leaves: a damped pendulum under a pivot that falls at terminal speed and drifts with the wind:
 *      φ = φmax·sin(ωt + ph), ω = √(gp / L);  x = px + L·sin φ,  y = py + L·cos φ  (swoops up at each end)
 *    rot = −φ (the blade lies along the arc's tangent), flipX = cos(tumble·t) gives the 3-D flutter.
 *  - rain: 2 depth layers at terminal speed (far: small, slow, faint; near: big, fast); a slow gusting wind
 *    tilts them; rot = atan2(−vx, vy) so each streak lies along its velocity; near drops splash on y ≈ 478.
 *  - mist: big soft puffs drifting slowly sideways with a slow bob and breathing alpha.
 *  - butterflies: Lissajous wander, flipX = facing × wing-beat (|cos|) → flapping, a small lift per beat.
 *  - fireflies: slow wandering flight (smoothly turning heading), slow blink (sin²), count/alpha ∝ darkness.
 *  - bursts: sparkle (radial + air drag), spark (drag + gravity), confetti (gravity + quadratic drag, tumbling),
 *    splash (droplets thrown up under gravity + a crown), leafpuff (leaves puffed out, drag → slow flutter down).
 */
(function (MFM) {
  'use strict';

  var CAP = 260;              // hard particle cap (bursts may evict ambience)
  var TAU = Math.PI * 2;
  var OUT_Y1 = 320;           // px, outside particles live above this (canopy openings are y ≈ 90–300)
  var FLOOR = 478;            // px, stream line (FLOOR_Y): near rain splashes here
  var CONFETTI = ['#ff7a59', '#ffd23f', '#4ecdc4', '#a06cd5', '#ff5d8f', '#7ed957', '#4ea8ff'];
  var PEND_G = 140;           // px/s², pendulum "gravity" for petals/leaves → ω = √(140/L): L 30 px ≈ 2.9 s per swing pair
  var NIGHT0 = 0.12, NIGHT1 = 0.52;   // setDark band where ambient fireflies go 0 → full

  /* Emitters per season. size [a,b] px, alpha [a,b], fall [a,b] px/s (terminal), L [a,b] px pendulum length,
   * phi [a,b] rad swing amplitude, wind px/s (petal/leaf) or × the gust (rain), drift [a,b] px/s (mist). */
  var SEASONS = [
    [ // spring (Blossom Season): orchid petals + butterflies
      { kind: 'petal', sprite: 'petal', layer: 'outside', count: 28, size: [7, 11], alpha: [0.75, 1], fall: [16, 28], L: [9, 16], phi: [0.5, 0.9], wind: -14 },
      { kind: 'petal', sprite: 'petal', layer: 'room', count: 6, size: [11, 15], alpha: [0.85, 1], fall: [22, 34], L: [12, 22], phi: [0.5, 0.9], wind: -8 },
      { kind: 'butterfly', sprite: 'butterfly', layer: 'outside', count: 1, size: [17, 21], alpha: [0.95, 1] },
      { kind: 'butterfly', sprite: 'butterfly', layer: 'room', count: 1, size: [22, 26], alpha: [0.95, 1] }
    ],
    [ // summer (Monsoon Rains): rain in 2 depth layers
      { kind: 'rain', sprite: 'raindrop', layer: 'outside', count: 60, size: [4, 6], alpha: [0.3, 0.45], fall: [380, 470], wind: 1.0 },
      { kind: 'rain', sprite: 'raindrop', layer: 'room', count: 26, size: [7, 10], alpha: [0.5, 0.7], fall: [640, 780], wind: 1.6, splash: 0.55 }
    ],
    [ // autumn (Falling Leaves)
      { kind: 'leaf', sprite: 'leaf', layer: 'outside', count: 24, size: [10, 15], alpha: [0.85, 1], fall: [24, 40], L: [18, 32], phi: [0.6, 1.0], wind: -22 },
      { kind: 'leaf', sprite: 'leaf', layer: 'room', count: 5, size: [15, 20], alpha: [0.9, 1], fall: [30, 44], L: [24, 40], phi: [0.6, 1.0], wind: -12 }
    ],
    [ // winter (Misty Season): mist drifting + dew sparkles
      { kind: 'mist', sprite: 'mist', layer: 'outside', count: 9, size: [110, 190], alpha: [0.22, 0.38], drift: [5, 12] },
      { kind: 'mist', sprite: 'mist', layer: 'room', count: 6, size: [150, 240], alpha: [0.12, 0.22], drift: [8, 16] },
      { kind: 'dew', sprite: 'sparkle', layer: 'room', count: 6, size: [7, 11], alpha: [0.55, 0.9] }
    ]
  ];

  /* Ambient (decorative) fireflies at full darkness: per layer count, size, region. */
  var FIREFLIES = [
    { layer: 'outside', max: 14, size: [6, 9], x: [0, 960], y: [100, 310], speed: [10, 20] },
    { layer: 'room', max: 8, size: [9, 13], x: [0, 960], y: [300, 465], speed: [14, 26] }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function minFlip(f) { return Math.abs(f) < 0.2 ? (f < 0 ? -0.2 : 0.2) : f; }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = MFM.RNG(opts.seed !== undefined ? opts.seed : 5);
    this.cap = CAP;
    this.particles = [];
    this.season = -1;
    this.t = 0;
    this.dark = 0;
    this.vents = [];
    this._spawnBudget = [];
    this._ffBudget = [0, 0];
    this.setLevel(opts.season || 0, { instant: true });
  }

  Weather.SEASONS = SEASONS;
  Weather.FIREFLIES = FIREFLIES;
  Weather.CAP = CAP;

  /** setVents(list) — optional: mist puffs rising from points every 2.6–4.6 s (kept from the fork; none by default). */
  Weather.prototype.setVents = function (list) {
    var r = this.rng;
    this.vents = (list || []).map(function (v) { return { x: v.x, y: v.y, t: r.range(0.5, 2.5) }; });
  };

  /** setDark(d) — world.dark (0..0.62). Ambient fireflies: none below 0.12, all of them from 0.52. */
  Weather.prototype.setDark = function (d) { this.dark = clamp(+d || 0, 0, 1); };
  Weather.prototype._night01 = function () { return clamp((this.dark - NIGHT0) / (NIGHT1 - NIGHT0), 0, 1); };

  Weather.prototype._add = function (p) {
    if (this.particles.length >= this.cap) {
      if (p.layer !== 'front') return null;                      // ambience just waits for room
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

  /* ---------------- seasons ---------------- */
  Weather.prototype.setLevel = function (season, opts) {
    season = ((season | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    if (season === this.season && !instant) return;
    this.season = season;
    var i, p;
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      if (!p.ambient || p.kind === 'firefly') continue;         // fireflies follow the dark, not the season
      if (instant) this.particles.splice(i, 1); else p.fading = true;   // old season fades out over ~1.5 s
    }
    var em = SEASONS[season];
    this._spawnBudget = em.map(function () { return 0; });
    if (instant) for (i = 0; i < em.length; i++) for (var n = 0; n < em[i].count; n++) this._spawnAmbient(i, true, true);
  };

  Weather.prototype._count = function (ei) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (p.ambient && !p.fading && p.season === this.season && p.ei === ei && p.kind !== 'firefly') n++;
    }
    return n;
  };

  Weather.prototype._yMax = function (layer, kind) {
    if (layer === 'outside') return OUT_Y1;
    return kind === 'rain' ? FLOOR - 4 : FLOOR;
  };

  Weather.prototype._gust = function () {
    // a slow gusting wind (px/s): two incommensurate sines → never visibly periodic
    var t = this.t;
    return -40 + 28 * Math.sin(TAU * t / 23) + 14 * Math.sin(TAU * t / 9.3 + 1.1);
  };

  Weather.prototype._spawnAmbient = function (ei, anywhere, instant) {
    var r = this.rng, e = SEASONS[this.season][ei], W = this.width;
    var yMax = this._yMax(e.layer, e.kind);
    var p = {
      sprite: e.sprite, x: 0, y: 0, size: r.range(e.size[0], e.size[1]), rot: 0, flipX: 1,
      alpha: 0, layer: e.layer,
      ambient: true, season: this.season, ei: ei, kind: e.kind, fading: false, fade: instant ? 1 : 0,
      a0: r.range(e.alpha[0], e.alpha[1]), age: r.range(0, 10), ph: r.range(0, TAU), yMax: yMax
    };
    this._place(p, e, anywhere);
    return this._add(p);
  };

  /* (Re)place an ambient particle: at a random spot (anywhere) or at the top of its band. */
  Weather.prototype._place = function (p, e, anywhere) {
    var r = this.rng, W = this.width, yMax = p.yMax;
    if (e.kind === 'petal' || e.kind === 'leaf') {
      p.vt = r.range(e.fall[0], e.fall[1]);                  // terminal fall speed of the pivot
      p.vy = p.vt;
      p.L = r.range(e.L[0], e.L[1]);
      p.phi = r.range(e.phi[0], e.phi[1]);
      p.w = Math.sqrt(PEND_G / p.L);                         // rad/s, pendulum frequency
      p.wind = e.wind * r.range(0.7, 1.3);
      p.tumble = r.range(e.kind === 'petal' ? 2.0 : 1.0, e.kind === 'petal' ? 3.6 : 2.2) * r.sign();
      p.px = r.range(-30, W + 30);
      p.py = anywhere ? r.range(-20, yMax) : -p.size - p.L - r.range(0, 30);
    } else if (e.kind === 'rain') {
      p.vy = r.range(e.fall[0], e.fall[1]);
      p.jit = r.range(-12, 12);                              // px/s, each drop's own bit of wind
      p.windK = e.wind;
      p.splash = e.splash || 0;
      // spawn upwind so the slanted rain still covers the whole width
      p.x = r.range(-60, W + 160);
      p.y = anywhere ? r.range(-30, yMax) : -r.range(10, 80);
    } else if (e.kind === 'mist') {
      p.vx = r.range(e.drift[0], e.drift[1]);
      p.x = anywhere ? r.range(-p.size / 2, W + p.size / 2) : -p.size * 0.6;
      p.cy = e.layer === 'outside' ? r.range(130, 300) : r.range(310, 450);
      p.y = p.cy;
      p.bob = r.range(4, 10); p.bobW = TAU * r.range(0.04, 0.09);
      p.breathW = TAU * r.range(0.05, 0.12);
      p.flipX = r.sign();
      p.rot = r.range(-0.2, 0.2);
    } else if (e.kind === 'dew') {
      p.x = r.range(10, W - 10); p.y = r.range(300, 465);
      p.life = r.range(1.6, 3.2); p.age = anywhere ? r.range(0, p.life) : 0;
      p.rot = r.range(0, TAU);
    } else if (e.kind === 'butterfly') {
      p.cx = r.range(0, W);
      p.cy = e.layer === 'outside' ? r.range(140, 260) : r.range(330, 430);
      p.speed = r.range(16, 26) * r.sign();
      p.ax = r.range(30, 50); p.ay = r.range(16, 26);
      p.fx = r.range(0.25, 0.4); p.fy = r.range(0.5, 0.8);
      p.flapHz = r.range(3.5, 4.5);                          // Hz, wing beats
      p.x = p.cx; p.y = p.cy;
    }
  };

  Weather.prototype._stepAmbient = function (p, dt) {
    var W = this.width, e;
    p.age += dt;
    if (p.kind === 'petal' || p.kind === 'leaf') {
      // pivot: relaxes to terminal speed (drag) and drifts with the wind
      p.vy += (p.vt - p.vy) * (1 - Math.exp(-3 * dt));
      p.py += p.vy * dt;
      p.px += p.wind * dt;
      var ph = p.w * p.age + p.ph, phi = p.phi * Math.sin(ph);
      p.x = p.px + p.L * Math.sin(phi);
      p.y = p.py + p.L * Math.cos(phi);
      p.rot = -phi + (p.kind === 'leaf' ? 0.3 : 0);
      p.flipX = minFlip(Math.cos(p.tumble * p.age + p.ph));
      if (p.px < -60) p.px += W + 120;
      if (p.px > W + 60) p.px -= W + 120;
      if (p.y > p.yMax + p.size) { if (p.fading) return false; e = SEASONS[p.season][p.ei]; this._place(p, e, false); }
    } else if (p.kind === 'rain') {
      var vx = this._gust() * p.windK + p.jit;
      p.x += vx * dt; p.y += p.vy * dt;
      p.rot = Math.atan2(-vx, p.vy);                         // the streak lies along its velocity
      if (p.y > p.yMax) {
        if (p.splash && p.layer === 'room' && this.rng.chance(p.splash) && p.x > 0 && p.x < W) this._splashCrown(p.x, FLOOR - 1 + this.rng.range(0, 5), p.size * 2);
        if (p.fading) return false;
        e = SEASONS[p.season][p.ei]; this._place(p, e, false);
      }
    } else if (p.kind === 'mist') {
      p.x += p.vx * dt;
      p.y = p.cy + p.bob * Math.sin(p.bobW * p.age + p.ph);
      if (p.x > W + p.size * 0.6) { if (p.fading) return false; e = SEASONS[p.season][p.ei]; this._place(p, e, false); }
    } else if (p.kind === 'dew') {
      if (p.age >= p.life) return false;
      p.rot += 0.6 * dt;
    } else if (p.kind === 'butterfly') {
      p.cx += p.speed * dt;
      if (p.cx < -60) p.cx += W + 120;
      if (p.cx > W + 60) p.cx -= W + 120;
      var nx = p.cx + p.ax * Math.sin(TAU * p.fx * p.age + p.ph);
      var beat = Math.cos(Math.PI * p.flapHz * p.age);       // |beat|: 1 = wings open, 0 = closed (edge-on)
      var ny = p.cy + p.ay * Math.sin(TAU * p.fy * p.age) - 2 * Math.abs(beat);   // each downstroke lifts a little
      var dir = nx - p.x < 0 ? -1 : 1;
      p.x = nx; p.y = ny;
      p.flipX = dir * (0.25 + 0.75 * Math.abs(beat));
      p.rot = 0.15 * Math.sin(TAU * p.fy * p.age);
    } else if (p.kind === 'firefly') {
      return this._stepFirefly(p, dt);
    }
    // alpha: fade in on spawn, fade out on season change
    if (p.fading) p.fade -= dt / 1.5; else if (p.fade < 1) p.fade = Math.min(1, p.fade + dt / 1.0);
    var base = p.a0;
    if (p.kind === 'mist') base *= 0.75 + 0.25 * Math.sin(p.breathW * p.age + p.ph);
    if (p.kind === 'dew') { var s = Math.sin(Math.PI * p.age / p.life); base *= s * s; }
    p.alpha = clamp(base * p.fade, 0, 1);
    if (p.fading && p.fade <= 0) return false;
    return true;
  };

  /* ---------------- ambient fireflies (follow setDark) ---------------- */
  Weather.prototype._spawnFirefly = function (li) {
    var r = this.rng, F = FIREFLIES[li];
    var p = { sprite: 'firefly', x: r.range(F.x[0], F.x[1]), y: r.range(F.y[0], F.y[1]), size: r.range(F.size[0], F.size[1]),
      rot: 0, flipX: r.sign(), alpha: 0, layer: F.layer, ambient: true, kind: 'firefly', li: li, fading: false, fade: 0,
      a0: r.range(0.75, 1), age: 0, ph: r.range(0, TAU), head: r.range(0, TAU), sp: r.range(F.speed[0], F.speed[1]),
      turnA: r.range(0.6, 1.2), turnW: TAU * r.range(0.08, 0.2), blinkHz: r.range(0.2, 0.45) };
    return this._add(p);
  };

  Weather.prototype._stepFirefly = function (p, dt) {
    var F = FIREFLIES[p.li];
    // heading turns smoothly (a sine of turn rate) → lazy loops; steer back if it wanders out of its band
    p.head += p.turnA * Math.sin(p.turnW * p.age + p.ph) * dt;
    var cx = (F.x[0] + F.x[1]) / 2, cy = (F.y[0] + F.y[1]) / 2;
    if (p.x < F.x[0] || p.x > F.x[1] || p.y < F.y[0] || p.y > F.y[1]) {
      var want = Math.atan2(cy - p.y, cx - p.x), dh = Math.atan2(Math.sin(want - p.head), Math.cos(want - p.head));
      p.head += dh * (1 - Math.exp(-1.5 * dt));
    }
    var vx = Math.cos(p.head) * p.sp, vy = Math.sin(p.head) * p.sp;
    p.x += vx * dt; p.y += vy * dt;
    if (Math.abs(vx) > 2) p.flipX = vx < 0 ? -1 : 1;
    p.rot = 0.25 * Math.sin(p.head) * (p.flipX < 0 ? -1 : 1);
    if (p.fading) p.fade -= dt / 1.5; else if (p.fade < 1) p.fade = Math.min(1, p.fade + dt / 1.2);
    var b = Math.max(0, Math.sin(TAU * p.blinkHz * p.age + p.ph));
    var blink = 0.15 + 0.85 * b * b;                          // slow blink: mostly a soft glow, then a bright pulse
    p.alpha = clamp(p.a0 * p.fade * blink * (0.35 + 0.65 * this._night01()), 0, 1);
    if (p.fading && p.fade <= 0) return false;
    return true;
  };

  Weather.prototype._updateFireflies = function (dt) {
    var n01 = this._night01(), li, i, p;
    for (li = 0; li < FIREFLIES.length; li++) {
      var want = Math.round(FIREFLIES[li].max * n01), live = [];
      for (i = 0; i < this.particles.length; i++) { p = this.particles[i]; if (p.kind === 'firefly' && p.li === li && !p.fading) live.push(p); }
      if (live.length > want) { for (i = 0; i < live.length - want; i++) live[i].fading = true; this._ffBudget[li] = 0; }
      else if (live.length < want) {
        this._ffBudget[li] += dt * 3;                         // trickle in: 3 per second
        while (this._ffBudget[li] >= 1 && live.length < want) { this._ffBudget[li] -= 1; if (!this._spawnFirefly(li)) break; live.length++; }
      } else this._ffBudget[li] = 0;
    }
  };

  /* ---------------- steam = a soft mist puff ---------------- */
  // 2–3 soft blobs that rise slowly (≈ 15–28 px/s, light drag) while the breeze carries them right,
  // grow ×1.6–2.0 and fade in/out over 2.5–3.5 s.
  Weather.prototype.steam = function (x, y) {
    var r = this.rng, n = r.int(2, 3);
    for (var i = 0; i < n; i++) {
      this._add({
        sprite: 'mist', x: x + r.range(-10, 10), y: y + r.range(-4, 4), size: r.range(26, 40), rot: r.range(-0.25, 0.25), flipX: r.sign(),
        alpha: 0, layer: 'room', fx: 'steam',
        vx: r.range(10, 18), vy: r.range(-28, -15), age: -i * 0.2, life: r.range(2.5, 3.5), s0: 0, grow: r.range(1.6, 2.0),
        spin: r.range(-0.08, 0.08), a0: r.range(0.35, 0.5), ph: r.range(0, TAU)
      });
    }
  };

  /* a single crown splash (the 'splash' sprite): pops up, widens and fades in ≈ 0.3 s */
  Weather.prototype._splashCrown = function (x, y, size) {
    var r = this.rng;
    return this._add({ sprite: 'splash', x: x, y: y, size: size, rot: 0, flipX: r.sign(), alpha: 0.8, layer: 'front',
      fx: 'crown', age: 0, life: r.range(0.25, 0.35), s0: size, a0: 0.8 });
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
    if (kind === 'splash') {
      // water droplets thrown up in a fan (140–300 px/s), gravity 900 px/s² + light drag, each drop rotated along
      // its velocity; plus one crown at the impact point.
      n = n || 10;
      this._splashCrown(x, y, r.range(24, 30));
      for (i = 0; i < n; i++) {
        a = -Math.PI / 2 + r.range(-0.95, 0.95); sp = r.range(140, 300);
        this._add({ sprite: 'raindrop', x: x + r.range(-6, 6), y: y, size: r.range(4, 6), rot: 0, flipX: 1, alpha: 0.9,
          layer: 'front', fx: 'drop', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: r.range(0.5, 0.8) });
      }
      return;
    }
    if (kind === 'leafpuff') {
      // leaves puffed outward (80–200 px/s, biased up); air drag 3.5 s⁻¹ vs gravity 160 px/s² → they settle into a
      // slow ≈ 46 px/s flutter down with a sideways sway and tumble.
      n = n || 8;
      for (i = 0; i < n; i++) {
        a = (i / n) * TAU + r.range(-0.4, 0.4); sp = r.range(80, 200);
        this._add({ sprite: 'leaf', x: x, y: y, size: r.range(12, 18), rot: r.range(0, TAU), flipX: 1, alpha: 1,
          layer: 'front', fx: 'leafpuff', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70, age: 0, life: r.range(1.0, 1.6),
          spin: r.range(-5, 5), tumble: r.range(4, 8), sway: r.range(18, 30), sw: TAU * r.range(0.8, 1.3), ph: r.range(0, TAU) });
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
    p.age += dt;
    if (p.age < 0) { p.alpha = 0; return true; }
    var k = p.age / p.life;
    if (k >= 1) return false;
    if (p.fx === 'steam') {
      var drag = Math.exp(-0.35 * dt);                      // gentle: the puff keeps drifting with the breeze
      p.vx *= drag; p.vy *= drag;
      p.x += (p.vx + 4 * Math.sin(0.9 * p.age + p.ph)) * dt; p.y += p.vy * dt;
      if (!p.s0) p.s0 = p.size;
      p.size = p.s0 * (1 + (p.grow - 1) * Math.sqrt(k));
      p.rot += p.spin * dt;
      p.alpha = p.a0 * Math.min(1, k / 0.2) * Math.min(1, (1 - k) / 0.4);
    } else if (p.fx === 'crown') {
      p.size = p.s0 * (0.6 + 0.6 * Math.sqrt(k));          // widens fast, then slower
      p.alpha = p.a0 * (1 - k * k);
    } else if (p.fx === 'drop') {
      var dd = Math.exp(-1.2 * dt);
      p.vx *= dd; p.vy *= dd; p.vy += 900 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot = Math.atan2(-p.vx, p.vy);
      p.alpha = 0.9 * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
    } else if (p.fx === 'leafpuff') {
      var ld = Math.exp(-3.5 * dt);
      p.vx *= ld; p.vy *= ld; p.vy += 160 * dt;            // terminal ≈ 160/3.5 ≈ 46 px/s
      p.x += (p.vx + p.sway * Math.cos(p.sw * p.age + p.ph) * Math.min(1, p.age * 2)) * dt;
      p.y += p.vy * dt;
      p.spin *= Math.exp(-1.5 * dt);
      p.rot += p.spin * dt;
      p.flipX = minFlip(Math.cos(p.tumble * p.age + p.ph));
      p.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    } else if (p.fx === 'confetti') {
      // gravity + quadratic drag (terminal speed ≈ 60 px/s) + sideways flutter
      var g = 520, cd = 0.0045;
      var v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      p.vx += (-cd * v * p.vx) * dt;
      p.vy += (g - cd * v * p.vy) * dt;
      if (p.vy > 60) p.vy += (60 - p.vy) * Math.min(1, 6 * dt);
      p.x += (p.vx + 30 * Math.sin(p.tumble * 0.5 * p.age + p.ph)) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flipX = minFlip(Math.cos(p.tumble * p.age + p.ph));
      p.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      if (p.y > this.height + 20) return false;
    } else {
      var dr = Math.exp(-(p.fx === 'spark' ? 3.2 : 4.5) * dt);
      p.vx *= dr; p.vy *= dr;
      if (p.fx === 'spark') p.vy += 600 * dt;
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
      if (!p) continue;                                      // (a splash may have evicted something this frame)
      var keep = p.ambient ? this._stepAmbient(p, dt) : this._stepFx(p, dt);
      if (!keep) { var j = ps.indexOf(p); if (j >= 0) ps.splice(j, 1); }
    }
    // keep each season emitter at its count (trickle in: at most count/2 per second)
    var em = SEASONS[this.season];
    for (i = 0; i < em.length; i++) {
      var missing = em[i].count - this._count(i);
      if (missing <= 0) { this._spawnBudget[i] = 0; continue; }
      this._spawnBudget[i] += dt * Math.max(1, em[i].count / 2);
      var anywhere = em[i].kind === 'butterfly' || em[i].kind === 'dew' || em[i].kind === 'mist';   // these fade in where they are
      while (this._spawnBudget[i] >= 1 && missing > 0) {
        this._spawnBudget[i] -= 1; missing--;
        if (!this._spawnAmbient(i, anywhere)) { this._spawnBudget[i] = 0; break; }
      }
    }
    this._updateFireflies(dt);
    // vents (optional)
    for (i = 0; i < this.vents.length; i++) {
      var v = this.vents[i];
      v.t -= dt;
      if (v.t <= 0) { this.steam(v.x, v.y); v.t = this.rng.range(2.6, 4.6); }
    }
  };

  MFM.Weather = Weather;
})(window.MFM = window.MFM || {});
