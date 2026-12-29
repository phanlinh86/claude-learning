/* Hum's Cupcake Moons — HCM.Weather: ambient space particles in logical stage px (DESIGN §5, docs/MECHANICS.md §8)
 *
 *   var wx = new HCM.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true });   // 0 meadow, 1 crystal, 2 comet, 3 jelly (crossfades unless instant)
 *   wx.update(dt);
 *   wx.burst('sparkle' | 'gold' | 'ripple' | 'crumbs', x, y);   // 'ripple' = a glow ring (Hum home: ≈ (480, 150))
 *   draw wx.particles[] { sprite, x, y, size, rot, flipX, alpha, layer: 'back'|'front' }
 *     sprite = particle file basename (assets/default/particles/<sprite>.svg); (x, y) = sprite centre;
 *     size = drawn width in px (height keeps the file's aspect); rot = radians, clockwise; layer 'back' = behind the
 *     craters, 'front' = over the critters (under the HUD).
 *   draw wx.ripples[] { x, y, r, alpha }: soft rings, drawn as flat ellipses (rx = r, ry ≈ 0.3·r) by render.
 *   Weather.SPRITES[zone] = the sprites a biome uses; bursts add 'sparkle', 'star_tw' and 'crumb' anywhere.
 *
 * Motion models — low-gravity space: slow, floaty, damped (numbers in docs/MECHANICS.md §8)
 *  meadow   'stardust' drifts by Ornstein–Uhlenbeck (Brownian) velocity, twinkling (|sin|³ alpha). 'star_tw' twinkle in
 *           the sky band. Every 3–7 s a 'shooting' star crosses the sky band (y < 220) on a straight line, rotated to its
 *           velocity, fading in and out.
 *  crystal  'pebble' / 'crystal_bit' float and tumble: constant spin, a very slow fall that relaxes to a tiny terminal
 *           speed (drag, τ 2 s) plus an OU sideways drift; 'sparkle' glints flash on the crystal edges (left/right bands
 *           and the spire band y 150–300): sharp rise, soft fade, a quarter turn.
 *  comet    'snowflake's fall with pendulum flutter (θ = A·sin(ωt + φ); the flake slides along its arc, lifting at the
 *           ends), three depth layers (small = far = slow + dim + back), 'ice_glint' four-point twinkles.
 *  jelly    'bubble's rise at a buoyant terminal speed with a sideways wobble and a breathing size, pop near the top
 *           (swell + fade 0.12 s, tiny sparkles) and start again from below; 'spore's float up on gentle sine paths;
 *           soft 'glow' dots blink on lazy Lissajous loops.
 *  bursts   'sparkle'/'gold': radial sparks with drag and a weak pull (g 120 px/s²); 'crumbs': 6–8 'crumb's on little
 *           ballistic arcs (g 600 px/s²) with spin, fading out by ≈ 0.7 s; 'ripple': two easing glow rings.
 *  setLevel crossfades: old particles fade out over FADE_OUT s, new ones fade in. Bounded: ≤ CAP (60) particles,
 *  ≤ RIPPLE_CAP (12) ripples (bursts evict the oldest spark / a dying particle first, never grow past the cap).
 */
(function (HCM) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 60, RIPPLE_CAP = 12, FADE_IN = 0.9, FADE_OUT = 1.0;
  var G_SPARK = 120;                                   // px/s², weak pull on sparks (space)
  var G_CRUMB = 600;                                   // px/s², crumbs arc and fall
  var HOME = { x: 480, y: 150 };                       // Hum's hive pod (where the landing ring goes)
  var SHOOT = { every: [3, 7], speed: [380, 560], y: [40, 200], life: 1.6 };
  var BUBBLE = { rise: [22, 38], popY: [70, 230] };

  var ZONES = [
    { key: 'meadow', counts: { dust: 18, star: 6 }, shooting: true },
    { key: 'crystal', counts: { pebble: 6, bit: 4, glint: 6 } },
    { key: 'comet', counts: { flake: 22, ice: 6 } },
    { key: 'jelly', counts: { bubble: 7, spore: 8, glow: 6 } }
  ];
  var KINDS = ['dust', 'star', 'pebble', 'bit', 'glint', 'flake', 'ice', 'bubble', 'spore', 'glow'];
  var SPRITES = [['stardust', 'star_tw', 'shooting'], ['pebble', 'crystal_bit', 'sparkle'], ['snowflake', 'ice_glint'], ['bubble', 'spore', 'glow']];
  var BURST_SPRITES = ['sparkle', 'star_tw', 'crumb'];
  var ALL_SPRITES = ['stardust', 'shooting', 'pebble', 'crystal_bit', 'snowflake', 'ice_glint', 'bubble', 'spore', 'glow', 'sparkle', 'crumb', 'star_tw'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new HCM.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.width = opts.width || 960; this.height = opts.height || 540;
    this.particles = []; this.ripples = [];
    this.zone = 0; this.time = 0; this.shootT = 2;
    this.setLevel(0, { instant: true });
  }
  Weather.CAP = CAP;
  Weather.RIPPLE_CAP = RIPPLE_CAP;
  Weather.ZONES = ZONES;
  Weather.SPRITES = SPRITES;
  Weather.BURST_SPRITES = BURST_SPRITES;
  Weather.ALL_SPRITES = ALL_SPRITES;
  Weather.HOME = HOME;
  Weather.G_CRUMB = G_CRUMB;

  var P = Weather.prototype;

  P.setLevel = function (zone, opts) {
    opts = opts || {};
    this.zone = ((zone | 0) % 4 + 4) % 4;
    this.shootT = this.rng.range(1.0, 3.0);
    if (opts.instant) {
      this.particles = []; this.ripples = [];
      this._fill(true);
    } else {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        if (!p.dying && !p.burst) { p.dying = true; p.fadeT = FADE_OUT; p.fade0 = p.fade; }
      }
      this._fill(false);
    }
  };

  P._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying) n++; }
    return n;
  };

  /** top up the current biome's particles (new ones wait while the cap is full of dying ones) */
  P._fill = function (scatter) {
    var counts = ZONES[this.zone].counts;
    for (var ki = 0; ki < KINDS.length; ki++) {
      var kind = KINDS[ki], want = counts[kind] || 0, have = this._count(kind);
      while (have < want && this.particles.length < CAP) { this.particles.push(this._make(kind, scatter)); have++; }
    }
  };

  P._base = function (kind, sprite, layer, size) {
    return { kind: kind, sprite: sprite, x: 0, y: 0, size: size, rot: 0, flipX: false, alpha: 0, layer: layer,
      fade: 0, dying: false, burst: false, t: 0, vx: 0, vy: 0 };
  };

  P._make = function (kind, scatter) {
    var r = this.rng, W = this.width, H = this.height, p;
    switch (kind) {
      case 'dust': {
        p = this._base(kind, 'stardust', r.chance(0.7) ? 'back' : 'front', r.range(7, 13));
        p.x = r.range(20, W - 20); p.y = scatter ? r.range(30, H - 20) : r.range(30, H - 20);
        p.vx = r.range(-5, 5); p.vy = r.range(-4, 4); p.hz = r.range(0.2, 0.55); p.ph = r.range(0, TAU);
        break;
      }
      case 'star': {
        p = this._base(kind, 'star_tw', 'back', r.range(12, 20));
        p.x = r.range(40, W - 40); p.y = r.range(22, 200);
        p.hz = r.range(0.25, 0.6); p.ph = r.range(0, TAU); p.spin = r.range(-0.4, 0.4); p.s0 = p.size;
        break;
      }
      case 'shooting': {
        p = this._base(kind, 'shooting', 'back', r.range(80, 104));
        p.dir = r.chance(0.5) ? 1 : -1;
        var sp = r.range(SHOOT.speed[0], SHOOT.speed[1]), ang = r.range(0.12, 0.32);   // a shallow downward slant
        p.vx = p.dir * sp * M.cos(ang); p.vy = sp * M.sin(ang);
        p.x = p.dir > 0 ? r.range(-40, W * 0.45) : r.range(W * 0.55, W + 40); p.y = r.range(SHOOT.y[0], SHOOT.y[1] - 90);
        p.life = SHOOT.life * r.range(0.8, 1.1);
        p.rot = M.atan2(p.vy, p.vx); p.fade = 1;                    // the sprite's head points right (+x)
        break;
      }
      case 'pebble': case 'bit': {
        var bit = kind === 'bit';
        p = this._base(kind, bit ? 'crystal_bit' : 'pebble', r.chance(0.5) ? 'back' : 'front', bit ? r.range(12, 18) : r.range(14, 22));
        p.x = r.range(30, W - 30); p.y = scatter ? r.range(60, H - 30) : r.range(-30, -10);
        p.vt = r.range(4, 9);                         // px/s terminal fall in near-zero gravity
        p.vy = scatter ? p.vt : r.range(0, 3); p.vx = r.range(-6, 6);
        p.spin = r.range(0.4, 1.2) * (r.chance(0.5) ? 1 : -1); p.rot = r.range(0, TAU); p.flipX = r.chance(0.5);
        break;
      }
      case 'glint': {
        p = this._base(kind, 'sparkle', 'front', r.range(14, 24));
        this._glintPlace(p);
        p.every = r.range(1.4, 3.2); p.bt = r.range(0, p.every); p.s0 = p.size;
        break;
      }
      case 'flake': {
        var depth = r.int(0, 2);                       // 0 far … 2 near
        p = this._base(kind, 'snowflake', depth === 2 ? 'front' : 'back', [9, 13, 18][depth] * r.range(0.9, 1.1));
        p.depth = depth;
        p.cx = r.range(-10, W + 10); p.cy = scatter ? r.range(-40, H) : r.range(-70, -20);
        p.fall = [10, 16, 24][depth] * r.range(0.85, 1.15);      // px/s (near = faster: parallax + bigger flakes)
        p.R = r.range(12, 26); p.A = r.range(0.4, 0.8); p.w = r.range(1.2, 2.0); p.ph = r.range(0, TAU);
        p.spin = r.range(-0.8, 0.8); p.rot = r.range(0, TAU);
        break;
      }
      case 'ice': {
        p = this._base(kind, 'ice_glint', 'back', r.range(16, 26));
        p.x = r.range(40, W - 40); p.y = r.range(150, 330);
        p.hz = r.range(0.2, 0.45); p.ph = r.range(0, TAU); p.s0 = p.size;
        break;
      }
      case 'bubble': {
        p = this._base(kind, 'bubble', r.chance(0.5) ? 'back' : 'front', r.range(18, 32));
        this._bubbleStart(p, scatter);
        break;
      }
      case 'spore': {
        p = this._base(kind, 'spore', r.chance(0.6) ? 'back' : 'front', r.range(9, 15));
        p.x0 = r.range(40, W - 40); p.y = scatter ? r.range(80, H + 10) : H + r.range(10, 40);
        p.vr = r.range(10, 18); p.wA = r.range(10, 26); p.ww = r.range(0.5, 0.9); p.ph = r.range(0, TAU);
        p.x = p.x0;
        break;
      }
      case 'glow': {
        p = this._base(kind, 'glow', r.chance(0.6) ? 'back' : 'front', r.range(14, 22));
        p.cx = r.range(60, W - 60); p.cy = r.range(110, 470); p.ax = r.range(20, 60); p.ay = r.range(12, 40);
        p.wx = r.range(0.12, 0.3); p.wy = p.wx * r.range(1.3, 2.1); p.px = r.range(0, TAU); p.py = r.range(0, TAU);
        p.blinkT = r.range(0, 2.5); p.blinkEvery = r.range(2.0, 3.6); p.glow = 0;
        break;
      }
    }
    if (kind !== 'shooting') p.fade = scatter ? 1 : 0;
    this._pose(p, 0);
    return p;
  };

  /** glints sit on the crystals: the left/right frame (near.svg) or the spire band of far.svg */
  P._glintPlace = function (p) {
    var r = this.rng, W = this.width;
    var band = r.int(0, 2);
    if (band === 0) { p.x = r.range(20, 120); p.y = r.range(200, 520); }
    else if (band === 1) { p.x = r.range(W - 120, W - 20); p.y = r.range(200, 520); }
    else { p.x = r.range(80, W - 80); p.y = r.range(150, 290); }
    p.rot = r.range(0, M.PI / 2);
  };

  P._bubbleStart = function (p, scatter) {
    var r = this.rng, W = this.width, H = this.height;
    p.x0 = r.range(60, W - 60); p.y = scatter ? r.range(240, H + 20) : H + r.range(20, 60);
    p.vr = r.range(BUBBLE.rise[0], BUBBLE.rise[1]);
    p.wA = r.range(8, 18); p.ww = r.range(1.4, 2.4); p.ph = r.range(0, TAU);
    p.popY = r.range(BUBBLE.popY[0], BUBBLE.popY[1]); p.popT = -1; p.s0 = p.size; p.t = 0;
    p.x = p.x0;
  };

  // ------------------------------------------------------------------ bursts / ripples
  P.burst = function (kind, x, y) {
    var r = this.rng, i;
    if (kind === 'ripple') { this._ripple(x, y, 0, 36, 0.8); this._ripple(x, y, -0.12, 22, 0.6); return; }
    if (kind === 'crumbs') {
      var n = r.int(6, 8);
      for (i = 0; i < n; i++) {
        var a = -M.PI / 2 + r.range(-1.05, 1.05), sp = r.range(150, 260);
        var p = this._spark('crumb', x + r.range(-6, 6), y + r.range(-4, 4), M.cos(a) * sp, M.sin(a) * sp, r.range(9, 14), r.range(0.6, 0.8));
        if (!p) return;
        p.g = G_CRUMB; p.drag = 0.6; p.spin = r.range(5, 11) * (r.chance(0.5) ? 1 : -1); p.rot = r.range(0, TAU);
      }
      return;
    }
    var gold = kind === 'gold', m = gold ? 12 : 8;
    for (i = 0; i < m; i++) {
      var star = gold && i % 3 === 0;
      var b = (i / m) * TAU + r.range(-0.25, 0.25), s = gold ? r.range(170, 300) : r.range(140, 240);
      if (!this._spark(star ? 'star_tw' : 'sparkle', x, y, M.cos(b) * s, M.sin(b) * s - 40,
        gold ? r.range(18, 30) : r.range(14, 24), gold ? r.range(0.7, 1.0) : r.range(0.5, 0.75))) return;
    }
  };

  /** one burst particle; null when there is no room */
  P._spark = function (sprite, x, y, vx, vy, size, life) {
    if (this.particles.length >= CAP) this._evictForBurst();
    if (this.particles.length >= CAP) return null;
    var p = this._base('spark', sprite, 'front', size);
    p.burst = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.spin = this.rng.range(-6, 6);
    p.fade = 1; p.alpha = 1; p.g = G_SPARK; p.drag = 4;
    this.particles.push(p);
    return p;
  };

  /** a glow ring: r eases out to R (r = R·(1 − e^(−t/τ))), alpha fades; t0 < 0 delays it */
  P._ripple = function (x, y, t0, R, a0) {
    if (this.ripples.length >= RIPPLE_CAP) this.ripples.shift();
    var q = { x: x, y: y, r: 0, alpha: 0, t: t0 || 0, R: R, a0: a0, life: 1.0 };
    this._poseRipple(q);
    this.ripples.push(q);
  };
  P._poseRipple = function (q) {
    var t = M.max(0, q.t), tau = q.life / 3;
    q.r = 2 + q.R * (1 - M.exp(-t / tau));
    q.alpha = q.t < 0 ? 0 : q.a0 * M.pow(clamp(1 - t / q.life, 0, 1), 1.5);
  };

  /** make room for a burst: drop the oldest burst particle or a dying one, else the oldest ambient one */
  P._evictForBurst = function () {
    for (var pass = 0; pass < 3; pass++) {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        if ((pass === 0 && p.burst) || (pass === 1 && p.dying) || (pass === 2 && p.kind !== 'shooting')) { this.particles.splice(i, 1); return; }
      }
    }
  };

  // ------------------------------------------------------------------ update
  P.update = function (dt) {
    if (!(dt > 0)) return;
    dt = M.min(dt, 0.1);
    var r = this.rng, Z = ZONES[this.zone];
    this.time += dt;
    var out = [];
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      p.t += dt;
      if (p.dying) { p.fadeT -= dt; p.fade = p.fade0 * M.max(0, p.fadeT / FADE_OUT); if (p.fadeT <= 0) continue; }
      else if (p.fade < 1) p.fade = M.min(1, p.fade + dt / FADE_IN);
      if (!this._move(p, dt)) continue;
      this._pose(p, dt);
      out.push(p);
    }
    this.particles = out;
    this._fill(false);
    // a shooting star now and then (meadow)
    if (Z.shooting && this._count('shooting') === 0) {
      this.shootT -= dt;
      if (this.shootT <= 0 && this.particles.length < CAP) {
        this.particles.push(this._make('shooting', false)); this.shootT = r.range(SHOOT.every[0], SHOOT.every[1]);
      }
    }
    var rs = [];
    for (var k = 0; k < this.ripples.length; k++) {
      var q = this.ripples[k]; q.t += dt;
      if (q.t >= q.life) continue;
      this._poseRipple(q); rs.push(q);
    }
    this.ripples = rs;
  };

  /** advance one particle; return false to remove it (non-dying ambient ones are replaced by _fill) */
  P._move = function (p, dt) {
    var W = this.width, H = this.height, r = this.rng;
    switch (p.kind) {
      case 'dust': {
        // Ornstein–Uhlenbeck velocity (τ = 2 s, σ ≈ 6 px/s): random, smooth, bounded drift
        var tau = 2, sig = 6;
        p.vx += (-p.vx / tau) * dt + sig * M.sqrt(2 * dt / tau) * r.gauss();
        p.vy += (-p.vy / tau) * dt + sig * M.sqrt(2 * dt / tau) * r.gauss();
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < 10) p.vx = M.abs(p.vx); if (p.x > W - 10) p.vx = -M.abs(p.vx);
        if (p.y < 20) p.vy = M.abs(p.vy); if (p.y > H - 10) p.vy = -M.abs(p.vy);
        return true;
      }
      case 'star': case 'ice':
        return true;
      case 'shooting': {
        p.x += p.vx * dt; p.y += p.vy * dt;
        return p.t < p.life && p.x > -140 && p.x < W + 140 && p.y < 260;
      }
      case 'pebble': case 'bit': {
        p.vy += (p.vt - p.vy) / 2 * dt;                    // drag relaxes the fall to a tiny terminal speed
        p.vx += (-p.vx / 3) * dt + 3 * M.sqrt(2 * dt / 3) * r.gauss();   // sideways OU drift
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
        if (p.y > H + 30 || p.x < -40 || p.x > W + 40) {
          if (p.dying) return false;
          p.y = r.range(-30, -12); p.x = r.range(30, W - 30); p.vy = r.range(0, 3); p.fade = 0;
        }
        return true;
      }
      case 'glint': {
        p.bt += dt;
        if (p.bt >= p.every) { p.bt = 0; p.every = r.range(1.4, 3.2); this._glintPlace(p); }
        return true;
      }
      case 'flake': {
        p.cy += p.fall * dt; p.rot += p.spin * dt;
        if (p.cy > H + 30) {
          if (p.dying) return false;
          p.cy = r.range(-60, -20); p.cx = r.range(-10, W + 10);
        }
        return true;
      }
      case 'bubble': {
        if (p.popT >= 0) {                                  // popping: swell + fade in 0.12 s, then a fresh bubble
          p.popT += dt;
          if (p.popT >= 0.12) { if (p.dying) return false; this._bubbleStart(p, false); p.fade = 0; }
          return true;
        }
        p.y -= p.vr * dt;
        p.x = p.x0 + p.wA * M.sin(p.ww * p.t + p.ph);
        if (p.y < p.popY) {
          p.popT = 0;
          for (var k = 0; k < 4; k++) {
            var a = k / 4 * TAU + r.range(-0.4, 0.4), sp = r.range(50, 90);
            if (!this._spark('sparkle', p.x, p.y, M.cos(a) * sp, M.sin(a) * sp, r.range(7, 11), r.range(0.25, 0.4))) break;
          }
        }
        return true;
      }
      case 'spore': {
        p.y -= p.vr * dt;
        p.x = p.x0 + p.wA * M.sin(p.ww * p.t + p.ph);
        if (p.y < 60) {
          if (p.dying) return false;
          p.y = H + r.range(10, 40); p.x0 = r.range(40, W - 40); p.fade = 0;
        }
        return true;
      }
      case 'glow': {
        p.x = p.cx + p.ax * M.sin(p.wx * TAU * p.t + p.px);
        p.y = p.cy + p.ay * M.sin(p.wy * TAU * p.t + p.py);
        p.blinkT += dt;
        if (p.blinkT >= p.blinkEvery) { p.blinkT = 0; p.blinkEvery = r.range(2.0, 3.6); }
        var bt = p.blinkT;                                  // sharp 0.15 s rise, soft exponential fade
        p.glow = bt < 0.15 ? bt / 0.15 : M.exp(-(bt - 0.15) / 0.5);
        return true;
      }
      case 'spark': {
        var drag = M.exp(-p.drag * dt);
        p.vx *= drag; p.vy = p.vy * drag + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        return p.t < p.life;
      }
    }
    return true;
  };

  /** derived drawing fields: x/y (flakes), rot, flipX, alpha, size */
  P._pose = function (p, dt) {
    var s, tw;
    switch (p.kind) {
      case 'dust':
        s = M.abs(M.sin(TAU * p.hz * p.t + p.ph));
        p.alpha = p.fade * (0.25 + 0.65 * s * s * s);
        break;
      case 'star':
        s = 0.5 + 0.5 * M.sin(TAU * p.hz * p.t + p.ph); tw = s * s * s;   // mostly dim, brief bright peaks
        p.alpha = p.fade * (0.3 + 0.7 * tw);
        p.size = p.s0 * (0.8 + 0.3 * tw);
        p.rot += p.spin * (dt || 0);
        break;
      case 'shooting': {
        var u = p.t / p.life;
        p.alpha = clamp(M.min(u / 0.12, (1 - u) / 0.45), 0, 1) * 0.95;
        break;
      }
      case 'pebble': case 'bit':
        p.alpha = p.fade * (p.layer === 'back' ? 0.75 : 0.95);
        break;
      case 'glint': {
        var g = p.bt < 0.12 ? p.bt / 0.12 : M.exp(-(p.bt - 0.12) / 0.25);
        p.alpha = p.fade * g * 0.95;
        p.size = p.s0 * (0.5 + 0.6 * g);
        p.rot += 1.2 * (dt || 0);
        break;
      }
      case 'flake': {
        var th = p.A * M.sin(p.w * p.t + p.ph);
        p.x = p.cx + p.R * M.sin(th);
        p.y = p.cy - p.R * (1 - M.cos(th));               // lifts at the ends of each swing (a pendulum)
        p.alpha = p.fade * [0.55, 0.75, 0.95][p.depth];
        break;
      }
      case 'ice':
        s = 0.5 + 0.5 * M.sin(TAU * p.hz * p.t + p.ph); tw = M.pow(s, 4);
        p.alpha = p.fade * (0.15 + 0.85 * tw);
        p.size = p.s0 * (0.6 + 0.5 * tw);
        p.rot = 0.3 * tw;
        break;
      case 'bubble':
        if (p.popT >= 0) {
          var v = p.popT / 0.12;
          p.size = p.s0 * (1 + 0.35 * v); p.alpha = p.fade * 0.85 * (1 - v);
        } else {
          p.size = p.s0 * (1 + 0.05 * M.sin(p.t * 5.1 + p.ph));
          p.alpha = p.fade * 0.85;
        }
        p.rot = 0.15 * M.sin(p.ww * p.t + p.ph);
        break;
      case 'spore':
        p.alpha = p.fade * (0.55 + 0.35 * M.sin(p.t * 1.7 + p.ph));
        p.rot = 0;
        break;
      case 'glow':
        p.alpha = p.fade * (0.18 + 0.82 * p.glow);
        p.rot = 0;
        break;
      case 'spark':
        p.rot += p.spin * (dt || 0);
        p.alpha = clamp(1 - p.t / p.life, 0, 1);
        if (p.sprite === 'crumb') p.alpha = clamp((p.life - p.t) / 0.25, 0, 1);   // crumbs stay solid, fade at the end
        break;
    }
    p.alpha = clamp(p.alpha, 0, 1);
  };

  HCM.Weather = Weather;
})(window.HCM = window.HCM || {});
