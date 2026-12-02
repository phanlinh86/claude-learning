/* Kiko's Volcano Lagoon — VL.Weather (ambient particles for the four weather levels, headless, deterministic)
 *
 *   const wx = new VL.Weather({ width:960, height:540, seed });
 *   wx.setBiome(b, { instant:false });        // alias wx.setSeason(); smooth hand-over (~2 s)
 *   wx.resize(w, h);                          // any canvas size (portrait up to 720×1600)
 *   wx.update(dt, { hero: w.hero, wind: w.wind });   // env optional (see below)
 *   wx.burst(sprite, x, y, n)                 // one-shot: 'splash' | 'ripple' | 'bubble' | 'sparkle' | 'smoke'  (n ≤ 12)
 *   wx.particles  // [{ sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', kind, biome, depth, w?, h?, additive? }]
 *   wx.ambient    // { tint: 'rgba(..)'|null, fog: 0..1 }   (colour wash + haze for the renderer)
 *   wx.wind       // { x, y, strength } px/s, the smoothed wind the leaves / streaks follow (alias wx.current)
 *
 * SIZE / ASPECT CONVENTION: `size` = drawn WIDTH in px. Square sprites are size × size. The two non-square
 * sprites also carry explicit `w` and `h` (px, what to draw, already including the aspect):
 *   'drop'   (viewBox 16×48): w = size, h = 3 · size        (rotated by `rot` so it points along its fall)
 *   'streak' (viewBox 96×16): w = size, h = size / 6        (rotated by `rot` = wind direction)
 * Every other particle has w = h = 0 (→ draw size × size). render.js already prefers p.w/p.h when both are set.
 * Draw with translate(x,y) → rotate(rot) → scale(flipX, 1) → drawImage centred. `additive` = draw with 'lighter'
 * (sun glints and twinkles). 'back' = on the water under Kiko and the parade; 'front' = over everything (sparse).
 *
 * update() runs fixed 1/60 s sub-steps with an accumulator, so the result is identical for any dt partition
 * (same seed + same setBiome/resize times + same env). Hard bound: < 160 particles at any canvas size.
 *
 * env (optional): env.hero = w.hero → trail ripples every 0.25 s while she swims, bubbles while she is under
 *   (z > 6), and a splash + 2 ripples when she dives and when she surfaces (detected from hero.jump; the
 *   renderer does NOT need to burst for 'flip' / 'land'). env.wind = w.wind → the windy level's leaves and
 *   streaks follow it (without it, or when it is calm, an internal gentle breeze keeps them moving).
 *
 * Motion models (docs/MECHANICS.md §7) — depth d ∈ (0, 1]: far = small, faint, slow; near = big, fast:
 *  - glint  : sun glints on the water: fixed spots drifting very slowly, scale + alpha pulse (twinkle), a glint
 *             that has faded out sometimes reappears somewhere else
 *  - float  : hibiscus petals floating ON the water: slow eased random drift + the wind, gentle spin and rocking,
 *             a bob (tiny y offset + size pulse), wrap around the screen
 *  - twinkle: an occasional sparkle pops on the water (grow, spin, fade), waits, pops elsewhere
 *  - rain   : a drop falls fast (600–900 px/s, slant ≈ 8°, 2 depth layers) to its landing point, then becomes a
 *             ripple ring there that grows 6 → 34 px (ease-out) and fades over 0.7 s, then a new drop starts at
 *             the top (so drops + rings are one bounded pool)
 *  - tumble : palm-leaf bits blown by the wind: velocity eases (drag) toward a speed ∝ wind strength along it,
 *             a pendulum swing across the wind, spin and tumble (flipX) faster in a strong wind; they enter
 *             from the upwind side
 *  - streak : wind lines sliding along the wind (speed ∝ strength), alpha fades in and out over their life
 *  - sink   : snow in 3 depth layers: terminal fall ∝ depth, pendulum sway, a little wind drift
 *  - steam  : wisps from the warm water: the first puff (18–28 px/s) slows by drag to a steady buoyant rise
 *             (10–14 px/s), grows ×2.2, curls (growing sideways sine
 *             + spin), fades in then out
 *  - fx     : 'ripplefx' (ring grows + fades, optional start delay), 'bubblefx' (pops up around a diving Kiko,
 *             drifts, wobbles, pops), 'splash' (droplet crown: ballistic outward/up, gravity, fades), 'sparkle'
 *             (pops out, twinkles, fades), 'smoke' (soft puffs rise, slow down, grow, fade)
 */
(function (VL) {
  'use strict';

  var TAU = Math.PI * 2;
  var MAX_PARTICLES = 158;            // hard bound (DESIGN §5.2: < 160)
  var FX_MAX = 40;                    // bursts + Kiko's ripples / bubbles
  var REF_AREA = 960 * 540;

  // count = steady-state particles per emitter on a 960×540 canvas (scaled by area ×0.6..×1.6;
  // `fixed` emitters scale only a little with the width)
  var BIOMES = [
    { // 0 Sunny Beach — glints twinkling on the water, petals floating, an occasional sparkle
      ambient: { tint: [255, 214, 120, 0.04], fog: 0.0 },
      emitters: [
        { kind: 'glint', layer: 'back', count: 12, fixed: true, size: [12, 20], alpha: [0.6, 0.9], sprite: 'glint', depth: 0.6 },
        { kind: 'float', layer: 'back', count: 6, size: [12, 17], alpha: [0.85, 1], sprite: 'petal', depth: 0.7 },
        { kind: 'twinkle', layer: 'back', count: 3, fixed: true, size: [14, 20], alpha: [0.8, 1], sprite: 'sparkle', depth: 0.8 }
      ]
    },
    { // 1 Rainy Lagoon — drops in 2 depth layers; each one that lands spreads a ripple ring
      ambient: { tint: [150, 170, 200, 0.08], fog: 0.05 },
      emitters: [
        { kind: 'rain', layer: 'back', count: 30, size: [4.5, 6], alpha: [0.35, 0.55], sprite: 'drop', depth: 0.6, fall: [600, 750] },
        { kind: 'rain', layer: 'front', count: 9, size: [7, 8.5], alpha: [0.45, 0.65], sprite: 'drop', depth: 1, fall: [780, 900] }
      ]
    },
    { // 2 Windy Cove — leaves tumbling and wind streaks, both following the wind
      ambient: { tint: [120, 220, 200, 0.04], fog: 0.02 },
      emitters: [
        { kind: 'tumble', layer: 'back', count: 8, size: [16, 22], alpha: [0.85, 1], sprite: 'leaf', depth: 0.6 },
        { kind: 'tumble', layer: 'front', count: 3, size: [24, 30], alpha: [0.75, 0.9], sprite: 'leaf', depth: 1 },
        { kind: 'streak', layer: 'back', count: 7, size: [70, 120], alpha: [0.35, 0.6], sprite: 'streak', depth: 0.6 }
      ]
    },
    { // 3 Snowy Hot Spring — snow in 3 depth layers, steam wisps curling up from the warm water
      ambient: { tint: [170, 200, 255, 0.07], fog: 0.06 },
      emitters: [
        { kind: 'sink', layer: 'back', count: 24, size: [4, 6], alpha: [0.45, 0.7], sprite: 'snow', depth: 0.3, fall: [14, 22] },
        { kind: 'sink', layer: 'back', count: 15, size: [8, 11], alpha: [0.7, 0.9], sprite: 'snow', depth: 0.6, fall: [26, 36] },
        { kind: 'sink', layer: 'front', count: 6, size: [13, 18], alpha: [0.6, 0.8], sprite: 'snow', depth: 1, fall: [44, 58] },
        { kind: 'steam', layer: 'back', count: 6, size: [26, 36], alpha: [0.3, 0.5], sprite: 'steam', depth: 0.6 },
        { kind: 'steam', layer: 'front', count: 2, size: [34, 44], alpha: [0.18, 0.28], sprite: 'steam', depth: 1 }
      ]
    }
  ];
  var AMBIENT_NAMES = ['sunny', 'rain', 'wind', 'snow'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new VL.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.rampIn = opts.rampIn || 2;
    this.rampOut = opts.rampOut || 1;
    this.stepH = 1 / 60;
    this._acc = 0;
    this.particles = [];
    this.ramp = [0, 0, 0, 0];
    this.biome = 0;
    this.season = 0;
    this.time = 0;
    this.wind = { x: 0, y: 0, strength: 0 };
    this.current = this.wind;          // old name (reef game) kept as an alias
    this.ambient = { tint: null, fog: 0 };
    this._ripAcc = 0; this._bubAcc = 0; this._wasUnder = false; this._wasJump = false;
    this._scale = this._areaScale();
    this.setBiome(opts.biome || opts.season || 0, { instant: true });
  }
  Weather.BIOMES = BIOMES;
  Weather.NAMES = AMBIENT_NAMES;
  Weather.MAX = MAX_PARTICLES;
  Weather.FX_MAX = FX_MAX;
  Weather.SPRITES = ['glint', 'petal', 'drop', 'ripple', 'leaf', 'streak', 'snow', 'steam', 'bubble', 'splash', 'sparkle', 'smoke'];
  Weather.ASPECT = { drop: 3, streak: 1 / 6 };     // drawn height / width

  Weather.prototype._areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.6); };
  Weather.prototype._count = function (em) {
    if (em.fixed) return Math.max(1, Math.round(em.count * clamp(Math.sqrt(this.width * this.height / REF_AREA), 0.75, 1.3)));
    return Math.round(em.count * this._scale);
  };

  Weather.prototype.setBiome = function (i, opts) {
    i = (((i | 0) % 4) + 4) % 4;
    var instant = opts && opts.instant, p, k, n;
    this.biome = this.season = i;
    var B = BIOMES[i];
    if (instant) {
      for (k = this.particles.length - 1; k >= 0; k--) if (this.particles[k].biome >= 0) this.particles.splice(k, 1);
      this.ramp = [0, 0, 0, 0]; this.ramp[i] = 1;
      for (var e = 0; e < B.emitters.length; e++) for (k = 0, n = this._count(B.emitters[e]); k < n; k++) this._spawn(i, e, 'inside', 1);
    } else {
      for (k = 0; k < this.particles.length; k++) {
        p = this.particles[k];
        if (p.biome < 0) continue;
        if (p.biome !== i && !p.leaving) { p.leaving = true; p.leaveDelay = this.rng.range(0, 1); }
        else if (p.biome === i) p.leaving = false;
      }
    }
    this._updateAmbient();
  };
  Weather.prototype.setSeason = Weather.prototype.setBiome;

  /** resize(w, h): positions are scaled proportionally; counts follow the area on the next steps. */
  Weather.prototype.resize = function (w, h) {
    w = +w || this.width; h = +h || this.height;
    if (w === this.width && h === this.height) return;
    var sx = w / this.width, sy = h / this.height, i;
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      p.x *= sx; p.y *= sy;
      if (p.x0 !== undefined) p.x0 *= sx;
      if (p.y0 !== undefined) p.y0 *= sy;
      if (p.landY !== undefined) p.landY *= sy;
    }
    this.width = w; this.height = h;
    this._scale = this._areaScale();
  };

  /* --- wind: the env wind (world) or an internal gentle breeze, smoothed (air has inertia) --- */
  Weather.prototype._windTarget = function (env, out) {
    var t = this.time, ew = env && env.wind;
    // internal breeze: 10–16 px/s, direction wandering slowly around "to the right"
    var ba = 0.5 * Math.sin(t * 0.07 + 0.3) + 0.3 * Math.sin(t * 0.19), bs = 13 + 3 * Math.sin(t * 0.11 + 1);
    var bx = Math.cos(ba) * bs, by = Math.sin(ba) * bs;
    if (ew && isFinite(ew.x) && isFinite(ew.y)) {
      var s = Math.sqrt(ew.x * ew.x + ew.y * ew.y), k = clamp(1 - s / 10, 0, 1);    // calm world wind → blend in the breeze
      out.x = ew.x + bx * k; out.y = ew.y + by * k;
    } else { out.x = bx; out.y = by; }
    return out;
  };

  /* --- spawning --- */
  Weather.prototype._base = function (biome, kind, sprite, layer, depth) {
    return {
      sprite: sprite, x: 0, y: 0, size: 0, size0: 0, rot: 0, flipX: 1, alpha: 0, layer: layer, w: 0, h: 0,
      depth: depth, biome: biome, emitter: -1, kind: kind, baseAlpha: 1, fade: 1, leaving: false, leaveDelay: 0,
      phase: 0, omega: 0, amp: 0, spin: 0, vx: 0, vy: 0, age: 0, life: 0, delay: 0
    };
  };

  Weather.prototype._spawn = function (biome, ei, where, fade) {
    if (this.particles.length >= MAX_PARTICLES - FX_MAX) return null;
    var em = BIOMES[biome].emitters[ei], r = this.rng;
    var p = this._base(biome, em.kind, em.sprite, em.layer, em.depth !== undefined ? em.depth : (em.layer === 'front' ? 1 : 0.5));
    p.emitter = ei; p.fade = fade;
    p.baseAlpha = r.range(em.alpha[0], em.alpha[1]);
    this._init(p, em, where);
    this.particles.push(p);
    return p;
  };

  /* a point on the upwind edges (leaves enter where the wind comes from) */
  Weather.prototype._upwind = function (p) {
    var r = this.rng, W = this.width, H = this.height, wx = this.wind.x, wy = this.wind.y, m = p.size + 10;
    var ax = Math.abs(wx), ay = Math.abs(wy);
    if (r.next() * (ax + ay + 1e-9) < ax) { p.x = wx >= 0 ? -m - r.range(0, 40) : W + m + r.range(0, 40); p.y = r.range(-20, H + 20); }
    else { p.y = wy >= 0 ? -m - r.range(0, 40) : H + m + r.range(0, 40); p.x = r.range(-20, W + 20); }
  };

  /* rain: a new drop that will land at a random point on the screen */
  Weather.prototype._newDrop = function (p, em, mid) {
    var r = this.rng, W = this.width, H = this.height;
    p.sprite = 'drop'; p.layer = em.layer; p.stage = 'fall'; p.age = 0;
    p.size = p.size0; p.w = p.size; p.h = p.size * 3;
    p.vy = r.range(em.fall[0], em.fall[1]);
    p.vx = p.vy * p.slant + this.wind.x * 2;
    p.landY = r.range(H * 0.04, H * 0.98);
    var landX = r.range(0, W);
    var y0 = mid ? r.range(-p.h, p.landY) : -p.h - r.range(0, 80);
    var T = (p.landY - y0) / p.vy;
    p.x = landX - p.vx * T; p.y = y0;
    p.rot = Math.atan2(-p.vx, p.vy);
  };
  Weather.prototype._ring = function (p) {
    p.sprite = 'ripple'; p.layer = 'back'; p.stage = 'ring'; p.age = 0; p.life = 0.7;
    p.w = 0; p.h = 0; p.rot = this.rng.range(0, TAU); p.size = 6; p.y = p.landY;
  };

  Weather.prototype._init = function (p, em, where) {
    var r = this.rng, W = this.width, H = this.height, inside = where === 'inside';
    p.size0 = p.size = r.range(em.size[0], em.size[1]);
    p.phase = r.range(0, TAU);
    p.age = 0; p.rot = 0; p.flipX = 1; p.vx = 0; p.vy = 0; p.w = 0; p.h = 0;
    switch (p.kind) {
      case 'glint':
        p.x = r.range(0, W); p.y = r.range(0, H);
        p.vx = r.range(-3, 3); p.vy = r.range(-2, 2);
        p.omega = r.range(1.6, 3.2); p.spin = r.range(-0.4, 0.4); p.rot = r.range(0, TAU);
        p.cycle = Math.floor((p.phase - 1.5 * Math.PI) / TAU);
        p.additive = true;
        break;
      case 'float':
        if (inside) { p.x = r.range(0, W); p.y = r.range(0, H); }
        else { p.x = r.chance(0.5) ? -p.size - 8 : W + p.size + 8; p.y = r.range(0, H); }
        p.tvx = r.range(-8, 8); p.tvy = r.range(-6, 6); p.vx = p.tvx; p.vy = p.tvy; p.retarget = r.range(2, 4);
        p.omega = r.range(1.0, 1.8); p.spin = r.range(-0.3, 0.3); p.rot0 = r.range(0, TAU); p.rot = p.rot0;
        break;
      case 'twinkle':
        p.x = r.range(W * 0.05, W * 0.95); p.y = r.range(H * 0.05, H * 0.95);
        p.life = r.range(0.6, 0.85); p.delay = inside ? r.range(0, 3) : r.range(1, 3.5);
        p.spin = r.range(1.5, 3) * r.sign(); p.rot = r.range(0, TAU);
        p.additive = true;
        break;
      case 'rain':
        p.slant = r.range(0.1, 0.18);
        p.size0 = p.size;
        if (inside && r.chance(0.35)) { this._newDrop(p, em, false); p.landY = r.range(H * 0.04, H * 0.98); p.x = r.range(0, W); this._ring(p); p.age = r.range(0, 0.7); }
        else this._newDrop(p, em, inside);
        break;
      case 'tumble': {
        p.omega = r.range(1.4, 2.4); p.amp = r.range(12, 24) * (0.6 + 0.4 * p.depth);
        p.rot0 = r.range(0, TAU); p.spin = r.range(1.2, 2.4) * r.sign();
        p.tphase = r.range(0, TAU); p.tomega = r.range(1.5, 3) * r.sign();
        p.gain = r.range(0.85, 1.15);
        if (inside) { p.x = r.range(-20, W + 20); p.y = r.range(-20, H + 20); }
        else this._upwind(p);
        var ws = this.wind.strength;
        var sp = (28 + 3.2 * ws) * (0.6 + 0.4 * p.depth) * p.gain;
        p.vx = ws > 0 ? this.wind.x / ws * sp : sp; p.vy = ws > 0 ? this.wind.y / ws * sp : 0;
        break;
      }
      case 'streak':
        p.x = r.range(0, W); p.y = r.range(0, H);
        p.life = r.range(1.2, 2.2); p.age = inside ? r.range(0, p.life) : 0; p.gain = r.range(0.8, 1.2);
        p.w = p.size; p.h = p.size / 6;
        break;
      case 'sink':
        p.fall = r.range(em.fall[0], em.fall[1]);
        p.omega = r.range(0.5, 1.1); p.amp = r.range(4, 10) * (0.5 + p.depth);
        p.spin = r.range(-0.6, 0.6); p.rot = r.range(0, TAU);
        if (inside) { p.x = r.range(-10, W + 10); p.y = r.range(-10, H); }
        else { p.x = r.range(-10, W + 10); p.y = -p.size - r.range(0, 30); }
        break;
      case 'steam':
        p.x0 = r.range(W * 0.06, W * 0.94); p.y0 = r.range(H * 0.15, H * 0.98); p.x = p.x0; p.y = p.y0;
        p.life = r.range(3, 5); p.age = inside ? r.range(0, p.life) : 0;
        p.vy = -r.range(18, 28); p.rise = r.range(10, 14);
        p.omega = r.range(1.0, 1.8); p.amp = r.range(10, 20); p.spin = r.range(-0.35, 0.35);
        p.rot = r.range(0, TAU); p.flipX = r.sign();
        if (inside) { // fast-forward the rise to its age (closed form of the buoyancy + drag model below)
          var k = 0.6, a = p.age, ex = Math.exp(-k * a), dv = p.vy + p.rise;
          p.y = p.y0 - p.rise * a + dv / k * (1 - ex); p.vy = -p.rise + dv * ex;
        }
        break;
    }
  };

  /* --- motion --- */
  Weather.prototype._move = function (p, h) {
    var r = this.rng, W = this.width, H = this.height, wind = this.wind, d = p.depth, e, u;
    p.age += h;
    switch (p.kind) {
      case 'glint': {
        p.x += p.vx * h; p.y += p.vy * h; p.phase += p.omega * h; p.rot += p.spin * h;
        var pulse = 0.5 + 0.5 * Math.sin(p.phase);
        p.size = p.size0 * (0.45 + 0.65 * pulse);
        // at the bottom of a pulse (invisible) it sometimes moves to a new spot
        var cyc = Math.floor((p.phase - 1.5 * Math.PI) / TAU);
        if (cyc !== p.cycle) { p.cycle = cyc; if (r.chance(0.35)) { p.x = r.range(0, W); p.y = r.range(0, H); } }
        if (p.x < -20) p.x += W + 40; else if (p.x > W + 20) p.x -= W + 40;
        if (p.y < -20) p.y += H + 40; else if (p.y > H + 20) p.y -= H + 40;
        break;
      }
      case 'float': {
        // floating on the surface: eased random drift (water drag) + a third of the wind, rock + spin, bob
        p.retarget -= h;
        if (p.retarget <= 0) { p.tvx = r.range(-8, 8); p.tvy = r.range(-6, 6); p.retarget = r.range(2, 4); }
        e = 1 - Math.exp(-0.6 * h);
        p.vx += (p.tvx + wind.x * 0.3 - p.vx) * e; p.vy += (p.tvy + wind.y * 0.3 - p.vy) * e;
        p.phase += p.omega * h;
        p.x += p.vx * h; p.y += (p.vy + 1.6 * p.omega * Math.cos(p.phase)) * h;
        p.rot0 += p.spin * h; p.rot = p.rot0 + 0.18 * Math.sin(p.phase * 0.7);
        p.size = p.size0 * (1 + 0.06 * Math.sin(p.phase));
        var m = p.size0 + 10;
        if (p.x < -m) p.x += W + 2 * m; else if (p.x > W + m) p.x -= W + 2 * m;
        if (p.y < -m) p.y += H + 2 * m; else if (p.y > H + m) p.y -= H + 2 * m;
        break;
      }
      case 'twinkle':
        if (p.delay > 0) { p.delay -= h; p.age = 0; p.size = p.size0 * 0.2; break; }
        p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (0.25 + 0.95 * Math.sin(Math.PI * u));
        if (u >= 1) { p.x = r.range(W * 0.05, W * 0.95); p.y = r.range(H * 0.05, H * 0.95); p.delay = r.range(1, 3.5); p.age = 0; p.life = r.range(0.6, 0.85); }
        break;
      case 'rain':
        if (p.stage === 'fall') {
          p.x += p.vx * h; p.y += p.vy * h;
          if (p.y >= p.landY) { p.x -= p.vx * (p.y - p.landY) / p.vy; this._ring(p); }
        } else {
          u = clamp(p.age / p.life, 0, 1);
          p.size = 6 + 28 * (1 - (1 - u) * (1 - u));          // grows fast, then slows (ease-out)
          if (u >= 1 && !p.leaving) this._newDrop(p, BIOMES[1].emitters[p.emitter], false);
        }
        break;
      case 'tumble': {
        // blown leaf: velocity eases toward the wind-driven speed (air drag), swings across the wind, spins
        var ws = wind.strength, ux = ws > 1e-6 ? wind.x / ws : 1, uy = ws > 1e-6 ? wind.y / ws : 0;
        var sp = (28 + 3.2 * ws) * (0.6 + 0.4 * d) * p.gain;
        e = 1 - Math.exp(-1.2 * h);
        p.vx += (ux * sp - p.vx) * e; p.vy += (uy * sp - p.vy) * e;
        p.phase += p.omega * (0.7 + ws / 40) * h;
        var lat = p.amp * p.omega * Math.cos(p.phase);
        p.x += (p.vx - uy * lat) * h; p.y += (p.vy + ux * lat) * h;
        var wsn = Math.min(1.8, ws / 20);
        p.rot0 += p.spin * (0.35 + wsn) * h;
        p.rot = p.rot0 + 0.6 * Math.sin(p.phase);
        p.tphase += p.tomega * (0.4 + wsn) * h;
        var ct = Math.cos(p.tphase);
        p.flipX = (ct >= 0 ? 1 : -1) * Math.max(0.2, Math.abs(ct));
        break;
      }
      case 'streak': {
        var s2 = wind.strength, sp2 = (50 + 5 * s2) * p.gain;
        var ax = s2 > 1e-6 ? wind.x / s2 : 1, ay = s2 > 1e-6 ? wind.y / s2 : 0;
        p.x += ax * sp2 * h; p.y += ay * sp2 * h;
        p.rot = Math.atan2(ay, ax);
        u = clamp(p.age / p.life, 0, 1);
        p.w = p.size * (0.75 + 0.35 * Math.sin(Math.PI * u)); p.h = p.size / 6;
        if (u >= 1 && !p.leaving) { p.x = r.range(0, W); p.y = r.range(0, H); p.age = 0; p.life = r.range(1.2, 2.2); }
        break;
      }
      case 'sink':
        p.phase += p.omega * h;
        p.x += (Math.cos(p.phase) * p.amp * p.omega + wind.x * 0.3 * d) * h;
        p.y += p.fall * h;
        p.rot += p.spin * h;
        break;
      case 'steam': {
        // warm air: the first puff slows (drag) to a steady buoyant rise, grows, curls sideways (sine with
        // growing amplitude) and spins
        p.vy += (-p.rise - p.vy) * (1 - Math.exp(-0.6 * h));
        p.y += p.vy * h;
        u = clamp(p.age / p.life, 0, 1);
        p.phase += p.omega * h;
        p.x0 += wind.x * 0.2 * h;
        p.x = p.x0 + p.amp * u * Math.sin(p.phase);
        p.rot += p.spin * h;
        p.size = p.size0 * (1 + 1.2 * u);
        if (u >= 1 && !p.leaving) this._init(p, BIOMES[3].emitters[p.emitter], 'edge');
        break;
      }
      // ---- fx ----
      case 'ripplefx':
        if (p.delay > 0) { p.delay -= h; p.age = 0; break; }
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
        break;
      case 'bubblefx':
        p.vx *= Math.exp(-2.5 * h); p.vy *= Math.exp(-2.5 * h);
        p.phase += p.omega * h;
        p.x += (p.vx + Math.cos(p.phase) * 6) * h; p.y += (p.vy - 6) * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (0.6 + 0.5 * u + (u > 0.85 ? 0.6 * (u - 0.85) / 0.15 : 0));   // swells, then pops
        p.flipX = 1 + 0.1 * Math.sin(p.phase * 2);
        break;
      case 'splash':
        p.vy += 520 * h; p.vx *= Math.exp(-1.5 * h);
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot = Math.atan2(p.vx, -p.vy);
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (0.8 + 0.4 * u);
        break;
      case 'sparkle':
        p.vx *= Math.exp(-3 * h); p.vy *= Math.exp(-3 * h);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (0.4 + 0.9 * Math.sin(Math.PI * u));
        break;
      case 'smoke':
        p.vx *= Math.exp(-1.2 * h); p.vy *= Math.exp(-0.9 * h);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (1 + 1.4 * (1 - (1 - u) * (1 - u)));
        break;
    }
  };

  Weather.prototype._outside = function (p) {
    var W = this.width, H = this.height, m = p.size + 20;
    switch (p.kind) {
      case 'sink': return p.y > H + m || p.x < -m - 60 || p.x > W + m + 60;
      case 'tumble': return p.y > H + m + 60 || p.y < -m - 60 || p.x < -m - 60 || p.x > W + m + 60;
      case 'streak': return p.x < -p.size - 40 || p.x > W + p.size + 40 || p.y < -60 || p.y > H + 60;
      default: return false;
    }
  };

  Weather.prototype._alphaOf = function (p) {
    var a = p.baseAlpha * clamp(p.fade, 0, 1), u;
    switch (p.kind) {
      case 'glint': u = 0.5 + 0.5 * Math.sin(p.phase); a *= u * u; break;
      case 'twinkle': if (p.delay > 0) a = 0; else { u = clamp(p.age / p.life, 0, 1); a *= Math.sin(Math.PI * u); } break;
      case 'rain': if (p.stage === 'ring') { u = clamp(p.age / p.life, 0, 1); a *= 1.4 * Math.pow(1 - u, 1.5); } break;
      case 'streak': u = clamp(p.age / p.life, 0, 1); a *= Math.sin(Math.PI * u) * clamp(0.3 + this.wind.strength / 30, 0.3, 1); break;
      case 'steam': u = clamp(p.age / p.life, 0, 1); a *= Math.min(1, u / 0.15) * Math.pow(1 - u, 0.8); break;
      case 'ripplefx': if (p.delay > 0) a = 0; else { u = clamp(p.age / p.life, 0, 1); a *= Math.pow(1 - u, 1.4); } break;
      case 'bubblefx': u = clamp(p.age / p.life, 0, 1); a *= Math.min(1, u * 8) * (u > 0.85 ? (1 - u) / 0.15 : 1); break;
      case 'splash': u = clamp(p.age / p.life, 0, 1); a *= 1 - u * u; break;
      case 'sparkle': u = clamp(p.age / p.life, 0, 1); a *= 1 - u * u; break;
      case 'smoke': u = clamp(p.age / p.life, 0, 1); a *= Math.min(1, u / 0.1) * Math.pow(1 - u, 1.3); break;
    }
    return clamp(a, 0, 1);
  };

  /* --- fx: bursts and Kiko's ripples / bubbles --- */
  Weather.prototype._fxCount = function () {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) if (this.particles[i].biome < 0) n++;
    return n;
  };

  Weather.prototype._fxSpawn = function (kind, sprite, x, y, vx, vy, size, life, layer) {
    if (this.particles.length >= MAX_PARTICLES || this._fxCount() >= FX_MAX) return null;
    var r = this.rng;
    var p = this._base(-1, kind, sprite, layer || 'front', 1);
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.size0 = p.size = size; p.life = life;
    p.phase = r.range(0, TAU); p.omega = r.range(4, 7); p.spin = r.range(-3, 3); p.rot = kind === 'bubblefx' ? 0 : r.range(0, TAU);
    p.baseAlpha = 1;
    this.particles.push(p);
    return p;
  };

  Weather.prototype._ripple = function (x, y, s0, s1, life, delay, alpha) {
    var p = this._fxSpawn('ripplefx', 'ripple', x, y, 0, 0, s0, life, 'back');
    if (p) { p.s0 = s0; p.s1 = s1; p.delay = delay || 0; p.baseAlpha = alpha || 0.8; p.rot = this.rng.range(0, TAU); }
    return p;
  };

  /** burst(sprite, x, y, n ≤ 12): 'splash' | 'ripple' | 'bubble' | 'sparkle' | 'smoke' (anything else → sparkle;
   *  the reef game's 'sand' → splash). */
  Weather.prototype.burst = function (sprite, x, y, n) {
    var r = this.rng, i, a, p, sp;
    if (sprite === 'sand') sprite = 'splash';
    if (sprite !== 'splash' && sprite !== 'ripple' && sprite !== 'bubble' && sprite !== 'smoke') sprite = 'sparkle';
    n = Math.min(n || 6, 12);
    for (i = 0; i < n; i++) {
      a = r.range(0, TAU);
      if (sprite === 'splash') {
        // droplet crown: outward + up, gravity pulls them back down
        sp = r.range(50, 120);
        p = this._fxSpawn('splash', 'splash', x + Math.cos(a) * 4, y + Math.sin(a) * 3, Math.cos(a) * sp, Math.sin(a) * sp * 0.45 - r.range(110, 170), r.range(11, 17), r.range(0.45, 0.6));
      } else if (sprite === 'ripple') p = this._ripple(x + r.range(-3, 3), y + r.range(-3, 3), 8, r.range(38, 52), r.range(0.8, 1.0), i * 0.14, 0.85);
      else if (sprite === 'bubble') p = this._fxSpawn('bubblefx', 'bubble', x + r.range(-10, 10), y + r.range(-8, 8), Math.cos(a) * r.range(10, 40), Math.sin(a) * r.range(10, 30), r.range(6, 11), r.range(0.5, 0.9));
      else if (sprite === 'smoke') {
        p = this._fxSpawn('smoke', 'smoke', x + r.range(-10, 10), y + r.range(-6, 6), r.range(-25, 25), -r.range(45, 75), r.range(22, 34), r.range(1.3, 1.9));
        if (p) { p.spin = r.range(-0.6, 0.6); p.baseAlpha = r.range(0.75, 0.95); }
      } else { sp = r.range(40, 110); p = this._fxSpawn('sparkle', 'sparkle', x, y, Math.cos(a) * sp, Math.sin(a) * sp, r.range(10, 16), r.range(0.45, 0.8)); }
      if (!p) break;
    }
  };

  Weather.prototype._fx = function (h, env) {
    var r = this.rng, hero = env && env.hero;
    if (!hero) { this._ripAcc = 0; this._bubAcc = 0; return; }
    var under = (hero.z || 0) > 6, jump = (hero.jump || 0) > 0, hd = hero.heading || 0;
    var swimming = hero.speed === undefined ? true : hero.speed > 25;
    // dive / surface: a splash + 2 ripple rings
    if (jump && !this._wasJump) { this.burst('splash', hero.x, hero.y, 6); this.burst('ripple', hero.x, hero.y, 2); }
    if (!jump && this._wasJump) { this.burst('splash', hero.x, hero.y, 5); this.burst('ripple', hero.x, hero.y, 2); }
    this._wasJump = jump; this._wasUnder = under;
    // trail ripples while she swims on the surface (one every 0.25 s, a little behind her)
    if (swimming && !under) {
      this._ripAcc += h;
      if (this._ripAcc >= 0.25) {
        this._ripAcc -= 0.25;
        this._ripple(hero.x - Math.cos(hd) * 12 + r.range(-2, 2), hero.y - Math.sin(hd) * 12 + r.range(-2, 2), 10, r.range(28, 34), 0.8, 0, 0.55);
      }
    } else this._ripAcc = 0;
    // bubbles rising to the surface while she is under
    if (under) {
      this._bubAcc += h * 12;
      while (this._bubAcc >= 1) {
        this._bubAcc -= 1;
        this._fxSpawn('bubblefx', 'bubble', hero.x - Math.cos(hd) * 8 + r.range(-8, 8), hero.y - Math.sin(hd) * 8 + r.range(-8, 8),
          -Math.cos(hd) * 20 + r.range(-12, 12), -Math.sin(hd) * 20 + r.range(-12, 12), r.range(5, 9), r.range(0.4, 0.75));
      }
    } else this._bubAcc = 0;
  };

  /* --- per-step --- */
  Weather.prototype._step = function (h, env) {
    var i, p, b;
    this.time += h;
    for (b = 0; b < 4; b++) {
      if (b === this.biome) this.ramp[b] = Math.min(1, this.ramp[b] + h / this.rampIn);
      else this.ramp[b] = Math.max(0, this.ramp[b] - h / this.rampOut);
    }
    // wind eases toward its target: air has inertia (even if the caller's wind jumps)
    var wt = this._wt || (this._wt = { x: 0, y: 0 });
    this._windTarget(env, wt);
    var we = 1 - Math.exp(-1.5 * h);
    this.wind.x += (wt.x - this.wind.x) * we; this.wind.y += (wt.y - this.wind.y) * we;
    this.wind.strength = Math.sqrt(this.wind.x * this.wind.x + this.wind.y * this.wind.y);
    this._fx(h, env);

    var ems = BIOMES[this.biome].emitters, have = this._have || (this._have = []);
    have.length = ems.length;
    for (i = 0; i < ems.length; i++) have[i] = 0;
    for (i = 0; i < this.particles.length; i++) {
      p = this.particles[i];
      if (p.biome === this.biome && !p.leaving && p.emitter >= 0) have[p.emitter]++;
    }
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      this._move(p, h);
      if (p.biome < 0) {
        p.alpha = this._alphaOf(p);
        if (p.age >= p.life && !(p.delay > 0)) this.particles.splice(i, 1);
        else if (p.y < -80 || p.y > this.height + 80) this.particles.splice(i, 1);
        continue;
      }
      if (p.fade < 1 && !p.leaving) p.fade = Math.min(1, p.fade + h / 0.9);
      if (p.leaving) { if (p.leaveDelay > 0) p.leaveDelay -= h; else p.fade -= h / 1.0; }
      p.alpha = this._alphaOf(p);
      if (p.leaving && p.fade <= 0) { this.particles.splice(i, 1); continue; }
      if (this._outside(p)) {
        var em = BIOMES[p.biome].emitters[p.emitter];
        var target = Math.round(this._count(em) * this.ramp[p.biome]);
        if (!p.leaving && p.biome === this.biome && have[p.emitter] <= target) { this._init(p, em, 'edge'); p.fade = 1; p.alpha = this._alphaOf(p); }
        else { this.particles.splice(i, 1); if (!p.leaving && p.biome === this.biome) have[p.emitter]--; }
      }
    }
    for (i = 0; i < ems.length; i++) {
      var want = Math.round(this._count(ems[i]) * this.ramp[this.biome]);
      while (have[i] < want && this._spawn(this.biome, i, 'inside', 0)) have[i]++;
      // shrink after a resize to a smaller canvas
      if (have[i] > want + 2) {
        for (var k = this.particles.length - 1; k >= 0 && have[i] > want; k--) {
          p = this.particles[k];
          if (p.biome === this.biome && p.emitter === i && !p.leaving) { p.leaving = true; p.leaveDelay = 0; have[i]--; }
        }
      }
    }
  };

  Weather.prototype._updateAmbient = function () {
    var tot = 0, t = [0, 0, 0, 0], fog = 0, b;
    for (b = 0; b < 4; b++) tot += this.ramp[b];
    if (tot <= 0) tot = 1;
    for (b = 0; b < 4; b++) {
      var k = this.ramp[b] / tot, a = BIOMES[b].ambient;
      t[0] += a.tint[0] * k; t[1] += a.tint[1] * k; t[2] += a.tint[2] * k; t[3] += a.tint[3] * k;
      fog += a.fog * k;
    }
    this.ambient.tint = t[3] > 0.002 ?
      'rgba(' + Math.round(t[0]) + ',' + Math.round(t[1]) + ',' + Math.round(t[2]) + ',' + t[3].toFixed(3) + ')' : null;
    this.ambient.fog = fog;
  };

  /** update(dt, { hero, wind }) — env optional. */
  Weather.prototype.update = function (dt, env) {
    if (!(dt > 0)) return;
    var h = this.stepH;
    this._acc += dt;
    // a huge dt (tab switch × speed) would just churn: cap the catch-up at 5 s of weather
    if (this._acc > 5) this._acc = 5;
    while (this._acc >= h - 1e-12) { this._acc -= h; this._step(h, env || null); }
    if (this._acc < 0) this._acc = 0;
    this._updateAmbient();
  };

  /** Steady-state particle count of a weather's own emitters at the current size (tests / debug). */
  Weather.prototype.fullCount = function (b) {
    var ems = BIOMES[b].emitters, n = 0;
    for (var i = 0; i < ems.length; i++) n += this._count(ems[i]);
    return n;
  };

  Weather.prototype.stats = function () {
    var o = { total: this.particles.length, back: 0, front: 0, fx: 0, bySprite: {}, byKind: {} };
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      o[p.layer]++;
      if (p.biome < 0) o.fx++;
      o.bySprite[p.sprite] = (o.bySprite[p.sprite] || 0) + 1;
      o.byKind[p.kind] = (o.byKind[p.kind] || 0) + 1;
    }
    return o;
  };

  VL.Weather = Weather;
})(window.VL = window.VL || {});
