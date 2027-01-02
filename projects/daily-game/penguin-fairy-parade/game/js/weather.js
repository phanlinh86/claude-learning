/* Tuck's Egg Parade — TE.Weather (ambient forest particles for the four chapters, headless, deterministic)
 *
 *   const wx = new TE.Weather({ width:960, height:540, seed });
 *   wx.setBiome(b, { instant:false });        // smooth hand-over (~2 s)
 *   wx.resize(w, h);                          // any canvas size (portrait up to 720×1600)
 *   wx.update(dt, { hero: w.hero });          // env optional (see below)
 *   wx.burst(sprite, x, y, n, tint)           // one-shot: 'puff' | 'ripple' | 'sparkle' | 'shell' | 'feather' | 'glint'
 *                                             //   (n ≤ 12; tint = optional CSS colour copied onto every particle)
 *   wx.particles  // [{ sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', additive?, tint?, kind, biome, depth }]
 *   wx.ambient    // { tint: 'rgba(..)'|null, fog: 0..1 }   (colour wash + haze for the renderer)
 *   wx.breeze     // { x, y } px/s, the chapter's own gentle cosmetic breeze (a slow sine drift; no gameplay effect)
 *
 * Sprites (DESIGN §5.2): petal pollen dew bluepetal leaf firefly glint sparkle ripple shell feather puff.
 * All sprites are square: `size` = drawn width = height in px. Draw with translate(x,y) → rotate(rot) →
 * scale(flipX, 1) → drawImage centred, globalAlpha = alpha; `additive` = 'lighter' (fireflies, glints);
 * `tint` = colour the white sprite (shell bits, moss puffs). 'back' = under Tuck and her parade; 'front' = over all.
 * (x, y) is already the DRAWN position: particles with a height (shell bits, feathers) have it folded in.
 *
 * update() runs fixed 1/60 s sub-steps with an accumulator, so the result is identical for any dt partition
 * (same seed + same setBiome/resize times + same env). Hard bound: < 160 particles at any canvas size.
 *
 * env (optional): env.hero = w.hero → a tiny moss-dust `puff` every other step while Tuck waddles (from hero.waddle:
 *   one per 2π), and a `puff` burst + a `ripple` ring when she hops and when she lands (from hero.jump; the renderer
 *   does NOT burst for 'flip' / 'land').
 *
 * Motion models (docs/MECHANICS.md §7) — depth d ∈ (0, 1]: far = small, faint, slow; near = big, fast:
 *  - flutter : blossom petals falling at a terminal speed ∝ depth, a pendulum sway across (rot follows the swing,
 *              flipX flips as the petal turns over), spin, carried by the breeze; 2 depth layers
 *  - float   : pollen motes: buoyant, a slow wander (velocity eases to a drifting target), bob, soft alpha pulse
 *  - curl    : bluebell petals floating in slow loops (the velocity direction turns at a slowly varying rate) + breeze
 *  - glint   : dew glints / stars / twinkles: fixed spots, scale + alpha pulse; a faded one may hop to a new spot
 *  - leaf    : autumn leaves: a falling-leaf pendulum — angle φ advances, the leaf glides sideways ∝ cos φ, sinks
 *              fastest at the bottom of the swing and almost stops at the ends (slow zig-zag sink), tilts with the
 *              swing (rot) and flips over (flipX sign change) at the end of every swing
 *  - firefly : 3 depth layers wandering on smooth noise paths (heading = sum of incommensurate sines), speed ∝ depth,
 *              blinking (a slow glow with dark pauses), additive
 *  - fx      : 'dustfx' (moss dust puffs at Tuck's feet), 'puff' (soft puffs pushed out, drag, grow, fade),
 *              'ripplefx' (ring grows + fades), 'sparkle', 'shellfx' (ballistic arc: gravity, spin, one small
 *              bounce, fade), 'featherfx' (pops up, then falls slowly with drag and a pendulum sway), 'glintfx'
 */
(function (TE) {
  'use strict';

  var TAU = Math.PI * 2;
  var MAX_PARTICLES = 158;            // hard bound (DESIGN: < 160)
  var FX_MAX = 48;                    // bursts + Tuck's dust puffs (a 12-egg hatch = 12 bursts of shell bits over 1.4 s)
  var REF_AREA = 960 * 540;
  var SHELL_G = 900;                  // px/s², gravity of the shell bits (apex ≈ 20–45 px, ≈ 0.6 s airtime)

  // count = steady-state particles per emitter on a 960×540 canvas (scaled by area ×0.6..×1.6; `fixed` emitters
  // scale only a little).
  var BIOMES = [
    { // 0 The Mushroom Ring — blossom petals fluttering down (2 depth layers), pollen motes floating
      ambient: { tint: [255, 226, 170, 0.03], fog: 0.02 }, puff: '#e6f3d2',
      breeze: { x: 9, y: 3 },
      emitters: [
        { kind: 'flutter', layer: 'back', count: 10, size: [12, 16], alpha: [0.7, 0.9], sprite: 'petal', depth: 0.55, fall: [16, 24] },
        { kind: 'flutter', layer: 'front', count: 4, size: [20, 26], alpha: [0.75, 0.95], sprite: 'petal', depth: 1, fall: [30, 40] },
        { kind: 'float', layer: 'back', count: 12, size: [7, 11], alpha: [0.5, 0.8], sprite: 'pollen', depth: 0.6 }
      ]
    },
    { // 1 The Bluebell Brook — bluebell petals in slow curls, dew glints twinkling on the moss, a few glints
      ambient: { tint: [150, 200, 255, 0.04], fog: 0.03 }, puff: '#e0f2ec',
      breeze: { x: 7, y: -2 },
      emitters: [
        { kind: 'curl', layer: 'back', count: 8, size: [13, 18], alpha: [0.75, 0.95], sprite: 'bluepetal', depth: 0.6 },
        { kind: 'curl', layer: 'front', count: 3, size: [20, 26], alpha: [0.7, 0.9], sprite: 'bluepetal', depth: 1 },
        { kind: 'glint', layer: 'back', count: 14, fixed: true, size: [8, 13], alpha: [0.6, 0.9], sprite: 'dew', depth: 0.5, additive: false },
        { kind: 'glint', layer: 'back', count: 4, fixed: true, size: [12, 18], alpha: [0.7, 1], sprite: 'glint', depth: 0.7, additive: true }
      ]
    },
    { // 2 The Honey Hollow — autumn leaves tumbling with a pendulum sway (2 layers), pollen in the warm light
      ambient: { tint: [255, 180, 80, 0.06], fog: 0.03 }, puff: '#f3e3bd',
      breeze: { x: 6, y: 2 },
      emitters: [
        { kind: 'leaf', layer: 'back', count: 8, size: [16, 22], alpha: [0.8, 0.95], sprite: 'leaf', depth: 0.6, fall: [22, 30] },
        { kind: 'leaf', layer: 'front', count: 3, size: [26, 32], alpha: [0.85, 1], sprite: 'leaf', depth: 1, fall: [34, 44] },
        { kind: 'float', layer: 'back', count: 9, size: [7, 11], alpha: [0.5, 0.75], sprite: 'pollen', depth: 0.6 }
      ]
    },
    { // 3 The Moonlit Glade — fireflies in 3 depth layers (additive, blinking), glint stars
      ambient: { tint: [20, 40, 110, 0.12], fog: 0.05 }, puff: '#aab8e6',
      breeze: { x: 4, y: -1 },
      emitters: [
        { kind: 'firefly', layer: 'back', count: 10, size: [11, 15], alpha: [0.45, 0.7], sprite: 'firefly', depth: 0.35 },
        { kind: 'firefly', layer: 'back', count: 8, size: [17, 23], alpha: [0.7, 0.9], sprite: 'firefly', depth: 0.65 },
        { kind: 'firefly', layer: 'front', count: 4, size: [20, 26], alpha: [0.75, 0.95], sprite: 'firefly', depth: 1 },
        { kind: 'glint', layer: 'back', count: 10, fixed: true, size: [9, 15], alpha: [0.55, 0.9], sprite: 'glint', depth: 0.5, additive: true }
      ]
    }
  ];
  var AMBIENT_NAMES = ['ring', 'brook', 'hollow', 'glade'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new TE.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.rampIn = opts.rampIn || 2;
    this.rampOut = opts.rampOut || 1;
    this.stepH = 1 / 60;
    this._acc = 0;
    this.particles = [];
    this.ramp = [0, 0, 0, 0];
    this.biome = 0;
    this.time = 0;
    this.breeze = { x: 0, y: 0 };
    this.ambient = { tint: null, fog: 0 };
    this._stepIdx = null; this._wasJump = false;
    this._scale = this._areaScale();
    this.setBiome(opts.biome || 0, { instant: true });
  }
  Weather.BIOMES = BIOMES;
  Weather.NAMES = AMBIENT_NAMES;
  Weather.MAX = MAX_PARTICLES;
  Weather.FX_MAX = FX_MAX;
  Weather.SPRITES = ['petal', 'pollen', 'dew', 'bluepetal', 'leaf', 'firefly', 'glint', 'sparkle', 'ripple', 'shell', 'feather', 'puff'];
  Weather.BURSTS = ['puff', 'ripple', 'sparkle', 'shell', 'feather', 'glint'];

  Weather.prototype._areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.6); };
  Weather.prototype._count = function (em) {
    if (em.fixed) return Math.max(1, Math.round(em.count * clamp(Math.sqrt(this.width * this.height / REF_AREA), 0.75, 1.3)));
    return Math.round(em.count * this._scale);
  };
  Weather.prototype._want = function (em, ramp) { return Math.round(this._count(em) * ramp); };

  Weather.prototype.setBiome = function (i, opts) {
    i = (((i | 0) % 4) + 4) % 4;
    var instant = opts && opts.instant, p, k, n;
    this.biome = i;
    var B = BIOMES[i];
    if (instant) {
      for (k = this.particles.length - 1; k >= 0; k--) if (this.particles[k].biome >= 0) this.particles.splice(k, 1);
      this.ramp = [0, 0, 0, 0]; this.ramp[i] = 1;
      this._breeze(this.breeze);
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

  /** resize(w, h): positions are scaled proportionally; counts follow the area on the next steps. */
  Weather.prototype.resize = function (w, h) {
    w = +w || this.width; h = +h || this.height;
    if (w === this.width && h === this.height) return;
    var sx = w / this.width, sy = h / this.height, i;
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      p.x *= sx; p.y *= sy;
      if (p.gx !== undefined) { p.gx *= sx; p.gy *= sy; }
    }
    this.width = w; this.height = h;
    this._scale = this._areaScale();
  };

  /* --- the chapter's breeze: a slow sine drift around its own direction (cosmetic only), blended by ramp --- */
  Weather.prototype._breeze = function (out) {
    var t = this.time, x = 0, y = 0, tot = 0;
    for (var b = 0; b < 4; b++) { var k = this.ramp[b]; if (k <= 0) continue; x += BIOMES[b].breeze.x * k; y += BIOMES[b].breeze.y * k; tot += k; }
    if (tot > 0) { x /= tot; y /= tot; }
    var s = 1 + 0.35 * Math.sin(t * 0.21 + 0.7), a = 0.35 * Math.sin(t * 0.13);
    out.x = (x * Math.cos(a) - y * Math.sin(a)) * s; out.y = (x * Math.sin(a) + y * Math.cos(a)) * s;
    return out;
  };

  /* --- spawning --- */
  Weather.prototype._base = function (biome, kind, sprite, layer, depth) {
    return {
      sprite: sprite, x: 0, y: 0, size: 0, size0: 0, rot: 0, flipX: 1, alpha: 0, layer: layer,
      depth: depth, biome: biome, emitter: -1, kind: kind, baseAlpha: 1, fade: 1, leaving: false, leaveDelay: 0,
      phase: 0, omega: 0, amp: 0, spin: 0, vx: 0, vy: 0, age: 0, life: 0, delay: 0
    };
  };

  Weather.prototype._spawn = function (biome, ei, where, fade) {
    if (this.particles.length >= MAX_PARTICLES - FX_MAX) return null;
    var em = BIOMES[biome].emitters[ei], r = this.rng;
    var p = this._base(biome, em.kind, em.sprite, em.layer, em.depth);
    p.emitter = ei; p.fade = fade;
    p.baseAlpha = r.range(em.alpha[0], em.alpha[1]);
    if (em.kind === 'firefly' || (em.kind === 'glint' && em.additive)) p.additive = true;
    this._init(p, em, where);
    this.particles.push(p);
    return p;
  };

  Weather.prototype._init = function (p, em, where) {
    var r = this.rng, W = this.width, H = this.height, inside = where === 'inside';
    p.size0 = p.size = r.range(em.size[0], em.size[1]);
    p.phase = r.range(0, TAU);
    p.age = 0; p.rot = 0; p.flipX = 1; p.vx = 0; p.vy = 0;
    var top = function () { p.x = r.range(-20, W + 20); p.y = inside ? r.range(-20, H) : -p.size - r.range(0, 40); };
    switch (p.kind) {
      case 'flutter':
        top();
        p.fall = r.range(em.fall[0], em.fall[1]);
        p.omega = r.range(2.2, 3.2); p.amp = r.range(16, 26) * (0.6 + 0.4 * p.depth);   // px/s of sideways swing
        p.swing = r.range(0.5, 0.8);                                                     // rad of rot swing
        p.spin = r.range(0.4, 1.2) * r.sign(); p.rot0 = r.range(0, TAU);
        p.tomega = r.range(1.2, 2.2) * r.sign(); p.tphase = r.range(0, TAU);
        break;
      case 'float':
        p.x = r.range(0, W); p.y = r.range(0, H);
        p.tx = r.range(-6, 6); p.ty = r.range(-5, 3); p.vx = p.tx; p.vy = p.ty; p.retarget = r.range(1.5, 3.5);
        p.omega = r.range(0.8, 1.4); p.bob = r.range(3, 6);
        break;
      case 'curl':
        if (inside) { p.x = r.range(0, W); p.y = r.range(0, H); }
        else { p.x = r.range(0, W); p.y = r.next() < 0.5 ? -p.size - 10 : H + p.size + 10; }
        p.dir = r.range(0, TAU); p.speed = r.range(12, 20) * (0.6 + 0.4 * p.depth);
        p.omega = r.range(0.25, 0.45); p.amp = r.range(0.9, 1.6);                  // turn rate = amp · sin(omega t)
        p.spin = r.range(0.5, 1.1) * r.sign(); p.rot = r.range(0, TAU);
        p.life = r.range(14, 22);
        break;
      case 'glint':
        p.x = r.range(0, W); p.y = r.range(0, H);
        p.omega = r.range(1.6, 3.2); p.spin = r.range(-0.4, 0.4); p.rot = r.range(0, TAU);
        p.cycle = Math.floor((p.phase - 1.5 * Math.PI) / TAU);
        break;
      case 'leaf':
        top();
        p.fall = r.range(em.fall[0], em.fall[1]);
        p.omega = r.range(1.6, 2.2);                           // pendulum rate (rad/s of φ): one swing ≈ 1.6 s
        p.amp = r.range(28, 44) * (0.6 + 0.4 * p.depth);       // px/s peak sideways glide
        p.tilt = r.range(0.5, 0.75);                           // rad tilt at the end of a swing
        p.rot0 = r.range(-0.3, 0.3);
        break;
      case 'firefly':
        p.x = r.range(0, W); p.y = r.range(0, H);
        p.speed = r.range(10, 16) * (0.5 + 0.7 * p.depth);
        p.f1 = r.range(0.21, 0.33); p.f2 = r.range(0.47, 0.71); p.f3 = r.range(0.9, 1.3);
        p.p1 = r.range(0, TAU); p.p2 = r.range(0, TAU); p.p3 = r.range(0, TAU);
        p.omega = r.range(0.9, 1.6);                            // blink rate
        p.rot = r.range(0, TAU);
        break;
    }
  };

  /* --- motion --- */
  Weather.prototype._move = function (p, h) {
    var r = this.rng, W = this.width, H = this.height, B = this.breeze, d = p.depth, e, u, m, c;
    p.age += h;
    switch (p.kind) {
      case 'flutter': {
        // terminal fall ∝ depth + a pendulum sway across + the breeze ∝ depth; rot follows the swing, the petal
        // slowly turns over (flipX = cos of its own tumble phase)
        p.phase += p.omega * h;
        p.x += (p.amp * Math.cos(p.phase) + B.x * (0.5 + 0.5 * d)) * h;
        p.y += (p.fall * (0.75 + 0.25 * Math.abs(Math.sin(p.phase))) + B.y * 0.5 * d) * h;
        p.rot0 += p.spin * h;
        p.rot = p.rot0 + p.swing * Math.sin(p.phase);
        p.tphase += p.tomega * h;
        c = Math.cos(p.tphase);
        p.flipX = (c >= 0 ? 1 : -1) * Math.max(0.25, Math.abs(c));
        break;
      }
      case 'float': {
        p.retarget -= h;
        if (p.retarget <= 0) { p.tx = r.range(-6, 6); p.ty = r.range(-5, 3); p.retarget = r.range(1.5, 3.5); }
        e = 1 - Math.exp(-0.7 * h);
        p.vx += (p.tx + B.x * 0.6 - p.vx) * e; p.vy += (p.ty + B.y * 0.6 - p.vy) * e;
        p.phase += p.omega * h;
        p.x += p.vx * h; p.y += (p.vy + p.bob * Math.cos(p.phase)) * h;
        m = p.size0 + 10;
        if (p.x < -m) p.x += W + 2 * m; else if (p.x > W + m) p.x -= W + 2 * m;
        if (p.y < -m) p.y += H + 2 * m; else if (p.y > H + m) p.y -= H + 2 * m;
        break;
      }
      case 'curl': {
        p.phase += p.omega * h;
        p.dir += p.amp * Math.sin(p.phase) * h;                  // the heading turns slowly one way, then the other
        p.x += (Math.cos(p.dir) * p.speed + B.x * (0.4 + 0.6 * d)) * h;
        p.y += (Math.sin(p.dir) * p.speed + B.y * (0.4 + 0.6 * d)) * h;
        p.rot += p.spin * h;
        break;
      }
      case 'glint': {
        p.phase += p.omega * h; p.rot += p.spin * h;
        var pulse = 0.5 + 0.5 * Math.sin(p.phase);
        p.size = p.size0 * (0.45 + 0.65 * pulse);
        var cyc = Math.floor((p.phase - 1.5 * Math.PI) / TAU);   // at the bottom of a pulse (invisible) it may move
        if (cyc !== p.cycle) { p.cycle = cyc; if (r.chance(0.35)) { p.x = r.range(0, W); p.y = r.range(0, H); } }
        break;
      }
      case 'leaf': {
        // falling-leaf pendulum: φ advances; glide ∝ cos φ; sink ∝ (0.15 + 0.85 cos² φ) (fast through the bottom,
        // nearly still at the ends); tilt = tilt · sin φ; flips over as the swing reverses
        p.phase += p.omega * h;
        c = Math.cos(p.phase);
        p.x += (p.amp * c + B.x * (0.5 + 0.5 * d)) * h;
        p.y += (p.fall * (0.15 + 1.2 * c * c) + B.y * 0.5 * d) * h;
        p.rot = p.rot0 + p.tilt * Math.sin(p.phase);
        p.flipX = c >= 0 ? 1 : -1;
        break;
      }
      case 'firefly': {
        var T = this.time;
        var hd = 1.6 * Math.sin(T * p.f1 + p.p1) + 1.1 * Math.sin(T * p.f2 + p.p2) + 0.6 * Math.sin(T * p.f3 + p.p3) + p.p1;
        var sp = p.speed * (0.8 + 0.3 * Math.sin(T * p.f2 * 1.7 + p.p3));
        p.x += (Math.cos(hd) * sp + B.x * 0.3 * d) * h; p.y += (Math.sin(hd) * sp + B.y * 0.3 * d) * h;
        p.phase += p.omega * h;
        m = p.size0 + 20;
        if (p.x < -m) p.x += W + 2 * m; else if (p.x > W + m) p.x -= W + 2 * m;
        if (p.y < -m) p.y += H + 2 * m; else if (p.y > H + m) p.y -= H + 2 * m;
        break;
      }
      // ---- fx ----
      case 'ripplefx':
        if (p.delay > 0) { p.delay -= h; p.age = 0; break; }
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
        break;
      case 'dustfx':
      case 'puff':
        e = Math.exp(-(p.kind === 'puff' ? 3 : 4) * h);
        p.vx *= e; p.vy *= e;
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (1 + (p.grow || 0.8) * (1 - (1 - u) * (1 - u)));
        break;
      case 'sparkle':
      case 'glintfx':
        if (p.delay > 0) { p.delay -= h; p.age = 0; break; }
        p.vx *= Math.exp(-3 * h); p.vy *= Math.exp(-3 * h);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (0.4 + 0.9 * Math.sin(Math.PI * u));
        break;
      case 'shellfx':
        // ballistic: ground position (gx, gy) + height z under gravity; one small bounce, then slides to rest
        if (p.z > 0 || p.vz > 0) {
          p.vz -= SHELL_G * h; p.z += p.vz * h;
          if (p.z <= 0) { p.z = 0; if (p.vz < -80) { p.vz = -p.vz * 0.3; p.vx *= 0.5; p.vy *= 0.5; p.spin *= 0.5; } else { p.vz = 0; } }
        } else { e = Math.exp(-6 * h); p.vx *= e; p.vy *= e; p.spin *= e; }
        p.gx += p.vx * h; p.gy += p.vy * h; p.rot += p.spin * h;
        p.x = p.gx; p.y = p.gy - p.z;
        break;
      case 'featherfx':
        // pops up, then air drag wins: it falls slowly with a pendulum sway (rot follows the swing)
        if (p.vz > -p.fall) p.vz -= 260 * h; else p.vz += (-p.fall - p.vz) * (1 - Math.exp(-4 * h));
        e = Math.exp(-2.5 * h); p.vx *= e; p.vy *= e;
        p.phase += p.omega * h;
        p.z = Math.max(0, p.z + p.vz * h);
        p.gx += (p.vx + 14 * Math.cos(p.phase)) * h; p.gy += p.vy * h;
        p.rot = 0.6 * Math.sin(p.phase);
        p.x = p.gx; p.y = p.gy - p.z;
        break;
    }
  };

  Weather.prototype._outside = function (p) {
    var W = this.width, H = this.height, m = p.size + 20;
    switch (p.kind) {
      case 'flutter': case 'leaf': return p.y > H + m || p.x < -m - 80 || p.x > W + m + 80;
      case 'curl': return p.age > p.life || p.y > H + m + 20 || p.y < -m - 20 || p.x < -m - 20 || p.x > W + m + 20;
      default: return false;
    }
  };

  Weather.prototype._alphaOf = function (p) {
    var a = p.baseAlpha * clamp(p.fade, 0, 1), u;
    switch (p.kind) {
      case 'glint': u = 0.5 + 0.5 * Math.sin(p.phase); a *= u * u; break;
      case 'float': a *= 0.75 + 0.25 * Math.sin(p.phase * 0.7); break;
      case 'curl': u = clamp(p.age / p.life, 0, 1); a *= Math.min(1, u * 8, (1 - u) * 8); break;
      case 'firefly': {
        // a slow glow with dark pauses: glow = max(0, sin φ)^1.5, a faint 0.08 floor so it never pops from nothing
        var s = Math.sin(p.phase);
        a *= 0.3 + 0.7 * (s > 0 ? Math.pow(s, 1.2) : 0);
        break;
      }
      case 'ripplefx': if (p.delay > 0) a = 0; else { u = clamp(p.age / p.life, 0, 1); a *= Math.pow(1 - u, 1.4); } break;
      case 'dustfx': case 'puff': u = clamp(p.age / p.life, 0, 1); a *= Math.min(1, u / 0.12) * Math.pow(1 - u, 1.3); break;
      case 'sparkle': case 'glintfx': if (p.delay > 0) a = 0; else { u = clamp(p.age / p.life, 0, 1); a *= 1 - u * u; } break;
      case 'shellfx': case 'featherfx': u = clamp(p.age / p.life, 0, 1); a *= u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3; break;
    }
    return clamp(a, 0, 1);
  };

  /* --- fx: bursts and Tuck's dust puffs --- */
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

  /** burst(sprite, x, y, n ≤ 12, tint?): 'puff' | 'ripple' | 'sparkle' | 'shell' | 'feather' | 'glint'
   *  (anything else → sparkle). `tint` (CSS colour) is copied onto each particle (shell bits: the egg's colour). */
  Weather.prototype.burst = function (sprite, x, y, n, tint) {
    var r = this.rng, i, a, p, sp;
    if (Weather.BURSTS.indexOf(sprite) < 0) sprite = 'sparkle';
    n = Math.min(n || 6, 12);
    for (i = 0; i < n; i++) {
      a = r.range(0, TAU);
      if (sprite === 'puff') {
        // soft puffs pushed out in a flattened ring (seen from slightly above: squashed in y)
        sp = r.range(40, 90);
        p = this._fxSpawn('puff', 'puff', x + Math.cos(a) * 6, y + Math.sin(a) * 4, Math.cos(a) * sp, Math.sin(a) * sp * 0.6, r.range(16, 24), r.range(0.6, 0.9));
        if (p) { p.spin = r.range(-0.8, 0.8); p.grow = 0.8; p.baseAlpha = r.range(0.7, 0.9); p.tint = BIOMES[this.biome].puff; }
      } else if (sprite === 'ripple') p = this._ripple(x + r.range(-3, 3), y + r.range(-3, 3), 8, r.range(40, 52), r.range(0.8, 1.0), i * 0.14, 0.8);
      else if (sprite === 'shell') {
        // eggshell bits: out in a ring, up in an arc (gravity), spinning; they land, bounce once and fade
        sp = r.range(50, 120);
        p = this._fxSpawn('shellfx', 'shell', x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.7, r.range(9, 14), r.range(0.9, 1.3));
        if (p) { p.gx = x; p.gy = y; p.z = 4; p.vz = r.range(200, 300); p.spin = r.range(6, 12) * r.sign(); }
      } else if (sprite === 'feather') {
        sp = r.range(20, 60);
        p = this._fxSpawn('featherfx', 'feather', x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.6, r.range(10, 15), r.range(2.2, 3.0));
        if (p) { p.gx = x; p.gy = y; p.z = 6; p.vz = r.range(120, 180); p.fall = r.range(10, 16); p.omega = r.range(3, 4.5); }
      } else if (sprite === 'glint') {
        sp = r.range(10, 30);
        p = this._fxSpawn('glintfx', 'glint', x + Math.cos(a) * r.range(4, 20), y + Math.sin(a) * r.range(4, 14), Math.cos(a) * sp, Math.sin(a) * sp, r.range(12, 18), r.range(0.5, 0.8));
        if (p) { p.delay = i * 0.06; p.additive = true; p.spin = r.range(-2, 2); }
      } else {
        sp = r.range(40, 110);
        p = this._fxSpawn('sparkle', 'sparkle', x, y, Math.cos(a) * sp, Math.sin(a) * sp, r.range(10, 16), r.range(0.45, 0.8));
        if (p) p.additive = true;
      }
      if (!p) break;
      if (tint) p.tint = tint;
    }
  };

  Weather.prototype._fx = function (h, env) {
    var r = this.rng, hero = env && env.hero;
    if (!hero) { this._stepIdx = null; return; }
    var jump = (hero.jump || 0) > 0, hd = hero.heading || 0;
    // hop take-off / landing: a puff burst + a ripple ring on the moss
    if (jump && !this._wasJump) { this.burst('puff', hero.x, hero.y + 8, 6); this.burst('ripple', hero.x, hero.y + 8, 1); }
    if (!jump && this._wasJump) { this.burst('puff', hero.x, hero.y + 8, 5); this.burst('ripple', hero.x, hero.y + 8, 2); }
    this._wasJump = jump;
    // a tiny moss-dust puff every other step (once per waddle cycle 2π), at the foot that just stepped down
    var moving = hero.speed === undefined ? true : hero.speed > 25;
    var idx = Math.floor((hero.waddle || 0) / TAU);
    if (this._stepIdx !== null && idx !== this._stepIdx && moving && !jump && !((hero.z || 0) > 0)) {
      var side = (idx & 1) ? 1 : -1, px = -Math.sin(hd) * side * 5, py = Math.cos(hd) * side * 5;
      var p = this._fxSpawn('dustfx', 'puff', hero.x - Math.cos(hd) * 8 + px + r.range(-1.5, 1.5), hero.y - Math.sin(hd) * 8 + 10 + py * 0.6,
        -Math.cos(hd) * 10 + r.range(-4, 4), -Math.sin(hd) * 10 * 0.6 + r.range(-3, 1), r.range(8, 11), 0.55, 'back');
      if (p) { p.spin = r.range(-0.6, 0.6); p.grow = 0.9; p.baseAlpha = 0.5; p.tint = BIOMES[this.biome].puff; }
    }
    this._stepIdx = idx;
  };

  /* --- per-step --- */
  Weather.prototype._step = function (h, env) {
    var i, p, b;
    this.time += h;
    for (b = 0; b < 4; b++) {
      if (b === this.biome) this.ramp[b] = Math.min(1, this.ramp[b] + h / this.rampIn);
      else this.ramp[b] = Math.max(0, this.ramp[b] - h / this.rampOut);
    }
    this._breeze(this.breeze);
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

  /** update(dt, { hero }) — env optional. */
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

  /** Steady-state particle count of a chapter's own emitters at the current size (tests / debug). */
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

  TE.Weather = Weather;
})(window.TE = window.TE || {});
