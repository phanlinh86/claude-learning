/* Fen's Kite Kingdom — FK.Weather (ambient sky particles for the four planets, headless, deterministic)
 *
 *   const wx = new FK.Weather({ width:960, height:540, seed });
 *   wx.setBiome(b, { instant:false });        // alias wx.setSeason(); smooth hand-over (~2 s)
 *   wx.resize(w, h);                          // any canvas size (portrait up to 720×1600)
 *   wx.update(dt, { hero: w.hero, wind: w.wind });   // env optional (see below)
 *   wx.burst(sprite, x, y, n)                 // one-shot: 'puff' | 'ripple' | 'sparkle' | 'wisp'  (n ≤ 12)
 *   wx.particles  // [{ sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', kind, biome, depth, w?, h?, additive? }]
 *   wx.ambient    // { tint: 'rgba(..)'|null, fog: 0..1 }   (colour wash + haze for the renderer)
 *   wx.wind       // { x, y, strength } px/s, the smoothed wind every particle follows (alias wx.current)
 *
 * Sprites (DESIGN §5.2): glint wisp dust seed ringbit snow streak ripple sparkle puff.
 * SIZE / ASPECT CONVENTION: `size` = drawn WIDTH in px. Square sprites are size × size (w = h = 0). The one
 * non-square sprite, 'streak' (viewBox 96×16), carries w = size·(0.75…1.1), h = size / 6, rotated by `rot` = the
 * wind direction. Draw with translate(x,y) → rotate(rot) → scale(flipX, 1) → drawImage centred. `additive` = draw
 * with 'lighter' (star glints, twinkles). 'back' = under Fen and her tail; 'front' = over everything (sparse).
 *
 * update() runs fixed 1/60 s sub-steps with an accumulator, so the result is identical for any dt partition
 * (same seed + same setBiome/resize times + same env). Hard bound: < 160 particles at any canvas size.
 *
 * env (optional): env.wind = w.wind → EVERY planet's particles follow it (smoothed: air has inertia; when it is calm
 *   an internal gentle breeze is blended in). Streaks show in every level, count and alpha ∝ wind strength.
 *   env.hero = w.hero → a small `wisp` puff trail every 0.3 s while Fen flies at cruise height, and a `puff` burst +
 *   an air `ripple` ring when she hops and when she lands (detected from hero.jump; the renderer does NOT burst for
 *   'flip' / 'land').
 *
 * Motion models (docs/MECHANICS.md §7) — depth d ∈ (0, 1]: far = small, faint, slow; near = big, fast:
 *  - glint  : star dust / stars: fixed spots, a tiny wind drift, scale + alpha pulse (twinkle); a faded one may hop
 *  - drift  : little cloud wisps: velocity eases (air drag) toward the wind + a slow wander, breathing size, wrap
 *  - twinkle: an occasional sparkle pops (grow, spin, fade), waits, pops elsewhere
 *  - tumble : light bits blown by the wind (dust motes, icy ring bits): velocity eases toward a speed ∝ wind
 *             strength along it, a swing across the wind, spin (+ a flipX tumble for ring bits); enter upwind
 *  - sway   : dandelion fluff: carried by the wind (eased), a slow buoyant bob, and a pendulum swing (rot)
 *  - streak : wind lines sliding along the wind (speed ∝ strength), alpha fades in/out over their life
 *  - sink   : ice crystals in 3 depth layers: terminal fall ∝ depth, pendulum sway, drift with the wind ∝ depth
 *  - fx     : 'wispfx' (Fen's trail puffs and wisp bursts), 'puff' (soft cloud puffs pushed out, drag, grow, fade),
 *             'ripplefx' (air ring grows + fades), 'sparkle'
 */
(function (FK) {
  'use strict';

  var TAU = Math.PI * 2;
  var MAX_PARTICLES = 158;            // hard bound (DESIGN §5.2: < 160)
  var FX_MAX = 40;                    // bursts + Fen's wisp trail
  var REF_AREA = 960 * 540;

  // count = steady-state particles per emitter on a 960×540 canvas (scaled by area ×0.6..×1.6; `fixed` emitters
  // scale only a little). `windScaled`: live count × clamp(wind / 30, 0.2, 1) (streaks).
  var BIOMES = [
    { // 0 Moon Meadow — star dust twinkling, little cloud wisps drifting with the wind, an occasional sparkle
      ambient: { tint: [190, 170, 255, 0.05], fog: 0.02 },
      emitters: [
        { kind: 'glint', layer: 'back', count: 12, fixed: true, size: [10, 18], alpha: [0.6, 0.9], sprite: 'glint', depth: 0.6 },
        { kind: 'drift', layer: 'back', count: 6, size: [26, 40], alpha: [0.45, 0.7], sprite: 'wisp', depth: 0.6 },
        { kind: 'drift', layer: 'front', count: 2, size: [44, 56], alpha: [0.25, 0.35], sprite: 'wisp', depth: 1 },
        { kind: 'twinkle', layer: 'back', count: 3, fixed: true, size: [14, 20], alpha: [0.8, 1], sprite: 'sparkle', depth: 0.8 },
        { kind: 'streak', layer: 'back', count: 4, windScaled: true, size: [70, 110], alpha: [0.3, 0.5], sprite: 'streak', depth: 0.6 }
      ]
    },
    { // 1 Mars Sunset — pink dust motes tumbling with the wind (2 layers), dandelion fluff floating
      ambient: { tint: [255, 160, 150, 0.05], fog: 0.03 },
      emitters: [
        { kind: 'tumble', layer: 'back', count: 14, size: [6, 10], alpha: [0.55, 0.8], sprite: 'dust', depth: 0.5, base: 16, perW: 2.6, swing: [4, 10], flip: false },
        { kind: 'tumble', layer: 'front', count: 4, size: [12, 16], alpha: [0.6, 0.85], sprite: 'dust', depth: 1, base: 16, perW: 2.6, swing: [6, 12], flip: false },
        { kind: 'sway', layer: 'back', count: 7, size: [16, 22], alpha: [0.8, 1], sprite: 'seed', depth: 0.7 },
        { kind: 'streak', layer: 'back', count: 5, windScaled: true, size: [70, 120], alpha: [0.3, 0.55], sprite: 'streak', depth: 0.6 }
      ]
    },
    { // 2 Saturn Rings — icy ring bits tumbling across (spin), more wind streaks, a few glints
      ambient: { tint: [255, 210, 120, 0.04], fog: 0.02 },
      emitters: [
        { kind: 'tumble', layer: 'back', count: 8, size: [12, 18], alpha: [0.8, 1], sprite: 'ringbit', depth: 0.6, base: 28, perW: 3.2, swing: [8, 18], flip: true },
        { kind: 'tumble', layer: 'front', count: 3, size: [20, 26], alpha: [0.75, 0.9], sprite: 'ringbit', depth: 1, base: 28, perW: 3.2, swing: [10, 20], flip: true },
        { kind: 'streak', layer: 'back', count: 8, windScaled: true, size: [80, 130], alpha: [0.35, 0.6], sprite: 'streak', depth: 0.6 },
        { kind: 'glint', layer: 'back', count: 5, fixed: true, size: [10, 16], alpha: [0.5, 0.8], sprite: 'glint', depth: 0.6 }
      ]
    },
    { // 3 Neptune Night — ice crystals in 3 depth layers drifting with the wind, stars twinkling (additive)
      ambient: { tint: [20, 50, 110, 0.10], fog: 0.05 },
      emitters: [
        { kind: 'sink', layer: 'back', count: 20, size: [6, 8], alpha: [0.45, 0.7], sprite: 'snow', depth: 0.3, fall: [14, 22] },
        { kind: 'sink', layer: 'back', count: 12, size: [10, 14], alpha: [0.7, 0.9], sprite: 'snow', depth: 0.6, fall: [26, 36] },
        { kind: 'sink', layer: 'front', count: 5, size: [16, 22], alpha: [0.6, 0.8], sprite: 'snow', depth: 1, fall: [44, 58] },
        { kind: 'glint', layer: 'back', count: 10, fixed: true, size: [10, 18], alpha: [0.6, 0.95], sprite: 'glint', depth: 0.5 },
        { kind: 'streak', layer: 'back', count: 7, windScaled: true, size: [80, 130], alpha: [0.3, 0.55], sprite: 'streak', depth: 0.6 }
      ]
    }
  ];
  var AMBIENT_NAMES = ['moon', 'mars', 'saturn', 'neptune'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new FK.RNG(opts.seed !== undefined ? opts.seed : 7);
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
    this.current = this.wind;          // old name kept as an alias
    this.ambient = { tint: null, fog: 0 };
    this._trailAcc = 0; this._wasJump = false;
    this._scale = this._areaScale();
    this.setBiome(opts.biome || opts.season || 0, { instant: true });
  }
  Weather.BIOMES = BIOMES;
  Weather.NAMES = AMBIENT_NAMES;
  Weather.MAX = MAX_PARTICLES;
  Weather.FX_MAX = FX_MAX;
  Weather.SPRITES = ['glint', 'wisp', 'dust', 'seed', 'ringbit', 'snow', 'streak', 'ripple', 'sparkle', 'puff'];
  Weather.ASPECT = { streak: 1 / 6 };     // drawn height / width

  Weather.prototype._areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.6); };
  Weather.prototype._count = function (em) {
    if (em.fixed) return Math.max(1, Math.round(em.count * clamp(Math.sqrt(this.width * this.height / REF_AREA), 0.75, 1.3)));
    return Math.round(em.count * this._scale);
  };
  /* live target count: streaks follow the wind strength */
  Weather.prototype._want = function (em, ramp) {
    var n = this._count(em) * ramp;
    if (em.windScaled) n *= clamp(this.wind.strength / 30, 0.2, 1);
    return Math.round(n);
  };

  Weather.prototype.setBiome = function (i, opts) {
    i = (((i | 0) % 4) + 4) % 4;
    var instant = opts && opts.instant, p, k, n;
    this.biome = this.season = i;
    var B = BIOMES[i];
    if (instant) {
      for (k = this.particles.length - 1; k >= 0; k--) if (this.particles[k].biome >= 0) this.particles.splice(k, 1);
      this.ramp = [0, 0, 0, 0]; this.ramp[i] = 1;
      for (var e = 0; e < B.emitters.length; e++) for (k = 0, n = this._want(B.emitters[e], 1); k < n; k++) this._spawn(i, e, 'inside', 1);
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

  /* a point just outside the upwind edges (things blown in enter where the wind comes from) */
  Weather.prototype._upwind = function (p) {
    var r = this.rng, W = this.width, H = this.height, wx = this.wind.x, wy = this.wind.y, m = p.size + 10;
    var ax = Math.abs(wx), ay = Math.abs(wy);
    if (r.next() * (ax + ay + 1e-9) < ax) { p.x = wx >= 0 ? -m - r.range(0, 40) : W + m + r.range(0, 40); p.y = r.range(-20, H + 20); }
    else { p.y = wy >= 0 ? -m - r.range(0, 40) : H + m + r.range(0, 40); p.x = r.range(-20, W + 20); }
  };

  /* speed a wind-blown bit settles at: (base + perW · strength) · depth factor · its own gain */
  function blownSpeed(p, ws) { return (p.base + p.perW * ws) * (0.6 + 0.4 * p.depth) * p.gain; }

  Weather.prototype._init = function (p, em, where) {
    var r = this.rng, W = this.width, H = this.height, inside = where === 'inside', ws = this.wind.strength;
    var ux = ws > 1e-6 ? this.wind.x / ws : 1, uy = ws > 1e-6 ? this.wind.y / ws : 0, sp;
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
      case 'drift':
        if (inside) { p.x = r.range(0, W); p.y = r.range(0, H); } else this._upwind(p);
        p.wx = r.range(-6, 6); p.wy = r.range(-4, 4); p.retarget = r.range(2, 4);
        p.gain = r.range(0.8, 1.1);
        p.vx = ux * ws * p.gain + p.wx; p.vy = uy * ws * p.gain + p.wy;
        p.omega = r.range(0.5, 0.9); p.spin = r.range(-0.08, 0.08); p.rot = r.range(-0.2, 0.2); p.flipX = r.sign();
        break;
      case 'twinkle':
        p.x = r.range(W * 0.05, W * 0.95); p.y = r.range(H * 0.05, H * 0.95);
        p.life = r.range(0.6, 0.85); p.delay = inside ? r.range(0, 3) : r.range(1, 3.5);
        p.spin = r.range(1.5, 3) * r.sign(); p.rot = r.range(0, TAU);
        p.additive = true;
        break;
      case 'tumble':
        p.base = em.base; p.perW = em.perW; p.tumbles = !!em.flip;
        p.omega = r.range(1.4, 2.4); p.amp = r.range(em.swing[0], em.swing[1]) * (0.6 + 0.4 * p.depth);
        p.rot0 = r.range(0, TAU); p.spin = r.range(0.8, 2.0) * r.sign() * (em.flip ? 1.4 : 0.5);
        p.tphase = r.range(0, TAU); p.tomega = r.range(1.5, 3) * r.sign();
        p.gain = r.range(0.85, 1.15);
        if (inside) { p.x = r.range(-20, W + 20); p.y = r.range(-20, H + 20); } else this._upwind(p);
        sp = blownSpeed(p, ws);
        p.vx = ux * sp; p.vy = uy * sp;
        break;
      case 'sway':
        p.base = 10; p.perW = 1.6; p.gain = r.range(0.85, 1.15);
        p.omega = r.range(1.0, 1.6); p.amp = r.range(0.35, 0.6);   // pendulum swing amplitude (rad)
        p.bob = r.range(5, 9); p.rot = 0;
        if (inside) { p.x = r.range(-20, W + 20); p.y = r.range(-20, H + 20); } else this._upwind(p);
        sp = blownSpeed(p, ws);
        p.vx = ux * sp; p.vy = uy * sp;
        break;
      case 'streak':
        p.x = r.range(0, W); p.y = r.range(0, H);
        p.life = r.range(1.2, 2.2); p.age = inside ? r.range(0, p.life) : 0; p.gain = r.range(0.8, 1.2);
        p.w = p.size; p.h = p.size / 6; p.rot = Math.atan2(uy, ux);
        break;
      case 'sink':
        p.fall = r.range(em.fall[0], em.fall[1]);
        p.omega = r.range(0.5, 1.1); p.amp = r.range(4, 10) * (0.5 + p.depth);
        p.spin = r.range(-0.6, 0.6); p.rot = r.range(0, TAU);
        if (inside) { p.x = r.range(-10, W + 10); p.y = r.range(-10, H); }
        else if (Math.abs(this.wind.x) > 8 && r.chance(Math.abs(this.wind.x) / (Math.abs(this.wind.x) + p.fall))) {
          p.x = this.wind.x > 0 ? -p.size - r.range(0, 30) : W + p.size + r.range(0, 30); p.y = r.range(-10, H);   // blown in from the side
        } else { p.x = r.range(-10, W + 10); p.y = -p.size - r.range(0, 30); }
        break;
    }
  };

  /* --- motion --- */
  Weather.prototype._move = function (p, h) {
    var r = this.rng, W = this.width, H = this.height, wind = this.wind, d = p.depth, e, u, m, sp;
    var ws = wind.strength, ux = ws > 1e-6 ? wind.x / ws : 1, uy = ws > 1e-6 ? wind.y / ws : 0;
    p.age += h;
    switch (p.kind) {
      case 'glint': {
        p.x += (p.vx + wind.x * 0.08) * h; p.y += (p.vy + wind.y * 0.08) * h; p.phase += p.omega * h; p.rot += p.spin * h;
        var pulse = 0.5 + 0.5 * Math.sin(p.phase);
        p.size = p.size0 * (0.45 + 0.65 * pulse);
        // at the bottom of a pulse (invisible) it sometimes moves to a new spot
        var cyc = Math.floor((p.phase - 1.5 * Math.PI) / TAU);
        if (cyc !== p.cycle) { p.cycle = cyc; if (r.chance(0.35)) { p.x = r.range(0, W); p.y = r.range(0, H); } }
        if (p.x < -20) p.x += W + 40; else if (p.x > W + 20) p.x -= W + 40;
        if (p.y < -20) p.y += H + 40; else if (p.y > H + 20) p.y -= H + 40;
        break;
      }
      case 'drift': {
        // a little cloud: carried by the wind (air drag 0.8/s eases its velocity), a slow wander, breathing size
        p.retarget -= h;
        if (p.retarget <= 0) { p.wx = r.range(-6, 6); p.wy = r.range(-4, 4); p.retarget = r.range(2, 4); }
        var k0 = (0.6 + 0.4 * d) * p.gain;
        e = 1 - Math.exp(-0.8 * h);
        p.vx += (wind.x * k0 + p.wx - p.vx) * e; p.vy += (wind.y * k0 + p.wy - p.vy) * e;
        p.x += p.vx * h; p.y += p.vy * h;
        p.phase += p.omega * h;
        p.size = p.size0 * (1 + 0.07 * Math.sin(p.phase));
        p.rot += p.spin * h;
        m = p.size0 + 10;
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
      case 'tumble': {
        // a light bit blown by the wind: velocity eases toward the wind-driven speed (air drag 1.2/s), swings across
        // the wind, spins faster in a strong wind; ring bits also tumble (flipX)
        sp = blownSpeed(p, ws);
        e = 1 - Math.exp(-1.2 * h);
        p.vx += (ux * sp - p.vx) * e; p.vy += (uy * sp - p.vy) * e;
        p.phase += p.omega * (0.7 + ws / 40) * h;
        var lat = p.amp * p.omega * Math.cos(p.phase);
        p.x += (p.vx - uy * lat) * h; p.y += (p.vy + ux * lat) * h;
        var wsn = Math.min(1.8, ws / 20);
        p.rot0 += p.spin * (0.35 + wsn) * h;
        p.rot = p.rot0 + (p.tumbles ? 0.6 * Math.sin(p.phase) : 0);
        if (p.tumbles) {
          p.tphase += p.tomega * (0.4 + wsn) * h;
          var ct = Math.cos(p.tphase);
          p.flipX = (ct >= 0 ? 1 : -1) * Math.max(0.2, Math.abs(ct));
        }
        break;
      }
      case 'sway': {
        // dandelion fluff: carried by the wind (eased), bobs on the air, the seed swings below its fluff like a
        // pendulum (rot), leaning a bit downwind
        sp = blownSpeed(p, ws);
        e = 1 - Math.exp(-0.9 * h);
        p.vx += (ux * sp - p.vx) * e; p.vy += (uy * sp - p.vy) * e;
        p.phase += p.omega * h;
        p.x += p.vx * h; p.y += (p.vy + p.bob * Math.cos(p.phase * 0.5)) * h;
        p.rot = p.amp * Math.sin(p.phase) + 0.25 * clamp(wind.x / 30, -1, 1);
        break;
      }
      case 'streak': {
        var sp2 = (50 + 5 * ws) * p.gain;
        p.x += ux * sp2 * h; p.y += uy * sp2 * h;
        p.rot = Math.atan2(uy, ux);
        u = clamp(p.age / p.life, 0, 1);
        p.w = p.size * (0.75 + 0.35 * Math.sin(Math.PI * u)); p.h = p.size / 6;
        if (u >= 1 && !p.leaving) { p.x = r.range(0, W); p.y = r.range(0, H); p.age = 0; p.life = r.range(1.2, 2.2); }
        break;
      }
      case 'sink':
        p.phase += p.omega * h;
        p.x += (Math.cos(p.phase) * p.amp * p.omega + wind.x * (0.3 + 0.6 * d)) * h;
        p.y += (p.fall + wind.y * 0.4 * d) * h;
        p.rot += p.spin * h;
        break;
      // ---- fx ----
      case 'ripplefx':
        if (p.delay > 0) { p.delay -= h; p.age = 0; break; }
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
        break;
      case 'wispfx':
      case 'puff':
        // soft cloud: pushed out, slowed by air drag, carried by half the wind, grows, fades
        e = Math.exp(-(p.kind === 'puff' ? 3 : 2) * h);
        p.vx *= e; p.vy *= e;
        p.x += (p.vx + wind.x * 0.5) * h; p.y += (p.vy + wind.y * 0.5) * h;
        p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (1 + (p.grow || 0.8) * (1 - (1 - u) * (1 - u)));
        break;
      case 'sparkle':
        p.vx *= Math.exp(-3 * h); p.vy *= Math.exp(-3 * h);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (0.4 + 0.9 * Math.sin(Math.PI * u));
        break;
    }
  };

  Weather.prototype._outside = function (p) {
    var W = this.width, H = this.height, m = p.size + 20;
    switch (p.kind) {
      case 'sink': return p.y > H + m || p.y < -m - 80 || p.x < -m - 60 || p.x > W + m + 60;
      case 'tumble': case 'sway': return p.y > H + m + 60 || p.y < -m - 60 || p.x < -m - 60 || p.x > W + m + 60;
      case 'streak': return p.x < -p.size - 40 || p.x > W + p.size + 40 || p.y < -60 || p.y > H + 60;
      default: return false;
    }
  };

  Weather.prototype._alphaOf = function (p) {
    var a = p.baseAlpha * clamp(p.fade, 0, 1), u;
    switch (p.kind) {
      case 'glint': u = 0.5 + 0.5 * Math.sin(p.phase); a *= u * u; break;
      case 'twinkle': if (p.delay > 0) a = 0; else { u = clamp(p.age / p.life, 0, 1); a *= Math.sin(Math.PI * u); } break;
      case 'streak': u = clamp(p.age / p.life, 0, 1); a *= Math.sin(Math.PI * u) * clamp(0.2 + this.wind.strength / 30, 0.2, 1); break;
      case 'ripplefx': if (p.delay > 0) a = 0; else { u = clamp(p.age / p.life, 0, 1); a *= Math.pow(1 - u, 1.4); } break;
      case 'wispfx': case 'puff': u = clamp(p.age / p.life, 0, 1); a *= Math.min(1, u / 0.12) * Math.pow(1 - u, 1.3); break;
      case 'sparkle': u = clamp(p.age / p.life, 0, 1); a *= 1 - u * u; break;
    }
    return clamp(a, 0, 1);
  };

  /* --- fx: bursts and Fen's wisp trail --- */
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
    p.phase = r.range(0, TAU); p.omega = r.range(4, 7); p.spin = r.range(-3, 3); p.rot = r.range(0, TAU);
    p.baseAlpha = 1;
    this.particles.push(p);
    return p;
  };

  Weather.prototype._ripple = function (x, y, s0, s1, life, delay, alpha) {
    var p = this._fxSpawn('ripplefx', 'ripple', x, y, 0, 0, s0, life, 'back');
    if (p) { p.s0 = s0; p.s1 = s1; p.delay = delay || 0; p.baseAlpha = alpha || 0.8; }
    return p;
  };

  /** burst(sprite, x, y, n ≤ 12): 'puff' | 'ripple' | 'sparkle' | 'wisp' (anything else → sparkle). */
  Weather.prototype.burst = function (sprite, x, y, n) {
    var r = this.rng, i, a, p, sp;
    if (sprite !== 'puff' && sprite !== 'ripple' && sprite !== 'wisp') sprite = 'sparkle';
    n = Math.min(n || 6, 12);
    for (i = 0; i < n; i++) {
      a = r.range(0, TAU);
      if (sprite === 'puff') {
        // soft cloud puffs pushed out in a flattened ring (seen from above, a little squashed in y)
        sp = r.range(40, 90);
        p = this._fxSpawn('puff', 'puff', x + Math.cos(a) * 6, y + Math.sin(a) * 4, Math.cos(a) * sp, Math.sin(a) * sp * 0.7, r.range(16, 24), r.range(0.6, 0.9));
        if (p) { p.spin = r.range(-0.8, 0.8); p.grow = 0.8; p.baseAlpha = r.range(0.75, 0.95); }
      } else if (sprite === 'ripple') p = this._ripple(x + r.range(-3, 3), y + r.range(-3, 3), 8, r.range(40, 52), r.range(0.8, 1.0), i * 0.14, 0.8);
      else if (sprite === 'wisp') {
        sp = r.range(15, 40);
        p = this._fxSpawn('wispfx', 'wisp', x + r.range(-6, 6), y + r.range(-4, 4), Math.cos(a) * sp, Math.sin(a) * sp, r.range(14, 20), r.range(0.7, 1.0), 'back');
        if (p) { p.spin = r.range(-0.4, 0.4); p.grow = 0.9; p.baseAlpha = r.range(0.5, 0.7); }
      } else { sp = r.range(40, 110); p = this._fxSpawn('sparkle', 'sparkle', x, y, Math.cos(a) * sp, Math.sin(a) * sp, r.range(10, 16), r.range(0.45, 0.8)); }
      if (!p) break;
    }
  };

  Weather.prototype._fx = function (h, env) {
    var r = this.rng, hero = env && env.hero;
    if (!hero) { this._trailAcc = 0; return; }
    var up = (hero.z || 0) > 6, jump = (hero.jump || 0) > 0, hd = hero.heading || 0;
    var flying = hero.speed === undefined ? true : hero.speed > 25;
    // hop take-off / landing: a puff burst + an air ripple ring
    if (jump && !this._wasJump) { this.burst('puff', hero.x, hero.y, 6); this.burst('ripple', hero.x, hero.y, 1); }
    if (!jump && this._wasJump) { this.burst('puff', hero.x, hero.y, 5); this.burst('ripple', hero.x, hero.y, 2); }
    this._wasJump = jump;
    // a small wisp puff trail while she flies at cruise height (one every 0.3 s, a little behind her cloud)
    if (flying && !up) {
      this._trailAcc += h;
      if (this._trailAcc >= 0.3) {
        this._trailAcc -= 0.3;
        var p = this._fxSpawn('wispfx', 'wisp', hero.x - Math.cos(hd) * 16 + r.range(-2, 2), hero.y - Math.sin(hd) * 16 + 6 + r.range(-2, 2),
          -Math.cos(hd) * 12, -Math.sin(hd) * 12, r.range(10, 14), 0.8, 'back');
        if (p) { p.spin = r.range(-0.4, 0.4); p.grow = 0.7; p.baseAlpha = 0.55; }
      }
    } else this._trailAcc = 0;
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
        var target = this._want(em, this.ramp[p.biome]);
        if (!p.leaving && p.biome === this.biome && have[p.emitter] <= target) { this._init(p, em, 'edge'); p.fade = 1; p.alpha = this._alphaOf(p); }
        else { this.particles.splice(i, 1); if (!p.leaving && p.biome === this.biome) have[p.emitter]--; }
      }
    }
    for (i = 0; i < ems.length; i++) {
      var want = this._want(ems[i], this.ramp[this.biome]);
      while (have[i] < want && this._spawn(this.biome, i, 'inside', 0)) have[i]++;
      // shrink after a resize to a smaller canvas / when the wind drops (streaks fade out gently)
      if (have[i] > want + (ems[i].windScaled ? 0 : 2)) {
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

  /** Steady-state particle count of a planet's own emitters at the current size, full wind (tests / debug). */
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

  FK.Weather = Weather;
})(window.FK = window.FK || {});
