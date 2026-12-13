/* Quill's Toy Tower — QTT.Weather: ambient floor particles in logical stage px (DESIGN §4b/§5, docs/MECHANICS.md §8)
 *
 *   var wx = new QTT.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true, gravity: 0.7 });  // 0 blocks, 1 plush, 2 trains, 3 attic (crossfades unless
 *                                                        // instant); gravity defaults to World.GRAVITY[zone]
 *   wx.update(dt);
 *   wx.burst('sparkle' | 'gold' | 'ripple', x, y);       // 'ripple' = a dust ring (Quill lands home: ≈ (480, 134))
 *   draw wx.particles[] { sprite, x, y, size, rot, flipX, alpha, layer: 'back'|'front' }
 *     sprite = particle file basename (assets/default/particles/<sprite>.svg); (x, y) = sprite centre;
 *     size = drawn width in px (height keeps the file's aspect); rot = radians, clockwise; layer 'back' = behind the
 *     toy boxes, 'front' = over the toys (under the HUD).
 *   draw wx.ripples[] { x, y, r, alpha }: soft dust rings, drawn as flat ellipses (rx = r, ry ≈ 0.3·r) by render.
 *   Weather.SPRITES[zone] = the sprites a floor uses; bursts add 'sparkle' and 'star_tw' anywhere.
 *
 * Motion models (γ = the floor's gravity factor; every particle keeps the γ it was born with, so a crossfade never
 * makes a swing jump)
 *  blocks  dust motes ('glow') drift in the window's sunbeam: Ornstein–Uhlenbeck (Brownian) velocity + a slow settle
 *          ∝ γ, brighter inside the beam. Now and then a paper plane ('plane') glides across in phugoid swoops:
 *          Lanchester's equations  V' = −g·sinθ − g·(V/V0)²/LD,  θ' = (g/V)·((V/V0)² − cosθ)  (lift ∝ V², trim speed
 *          V0 ∝ √γ); thrown a bit fast, it trades speed for height, swoops and slowly sinks; nose along the velocity.
 *  plush   feathers ('feather') fall like light pendulums: θ = A·sin(ωt + φ) with ω ∝ √γ, the feather slides along the
 *          arc (lifts at the ends of each swing) while its pivot sinks at a speed ∝ γ (linear drag). Soap bubbles
 *          ('bubble') rise (buoyant terminal speed ∝ √γ), wobble side to side, breathe, and pop near the top
 *          (a quick swell + fade and a few tiny sparkles), then a new one rises from the bottom.
 *  trains  confetti ('confetti_0/1') flutters down: vy relaxes to a terminal speed ∝ γ (τ = 0.35 s), sideways
 *          flutter, fast spin and a tumbling flip (flipX = cos(tumble) < 0). Steam puffs ('steam') from a toy
 *          train off-screen: "choo" bursts of 3 puffs from the left or right edge that slide in, rise, grow and fade.
 *  attic   twinkle stars ('star_tw') in the skylight band y < 200, glow dots ('glow') on lazy Lissajous loops that
 *          blink, and now and then one balloon ('balloon') floating up (buoyant terminal speed ∝ √γ) swaying like a
 *          pendulum hung under it (ω ∝ √γ).
 *  setLevel crossfades: old particles fade out over FADE_OUT s, new ones fade in. Bounded: ≤ CAP (60) particles,
 *  ≤ RIPPLE_CAP (12) ripples.
 */
(function (QTT) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 60, RIPPLE_CAP = 12, FADE_IN = 0.9, FADE_OUT = 1.0, SUB = 1 / 120;
  var G_SPARK = 160;                                   // px/s² on sparkles (× γ)
  var SHELF = { x: 480, y: 134 };                      // Quill's home shelf (where the landing dust ring goes)
  var BEAM = { x0: 150, x1: 430, y0: 70, y1: 470, slant: 0.55 };   // the window's sunbeam (blocks): band x0..x1 at y0, shifted +slant·(y−y0)
  var PLANE = { g: 240, v0: 120, LD: 7, every: [4, 9] };
  var BUBBLE = { rise: [26, 42], popY: [70, 230] };
  var STEAM = { every: [2.5, 5], puffs: 3, gap: 0.28, life: 2.4, max: 9 };
  var BALLOON = { every: [7, 14], rise: [38, 52] };

  var ZONES = [
    { key: 'blocks', counts: { mote: 16 }, plane: true },
    { key: 'plush', counts: { feather: 6, bubble: 6 } },
    { key: 'trains', counts: { confetti: 14 }, steam: true },
    { key: 'attic', counts: { glow: 10, star: 8 }, balloon: true }
  ];
  var KINDS = ['mote', 'feather', 'bubble', 'confetti', 'glow', 'star'];
  var SPRITES = [['glow', 'plane'], ['feather', 'bubble'], ['confetti_0', 'confetti_1', 'steam'], ['star_tw', 'glow', 'balloon']];
  var ALL_SPRITES = ['glow', 'plane', 'feather', 'bubble', 'confetti_0', 'confetti_1', 'steam', 'star_tw', 'balloon', 'sparkle'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function defaultGravity(zone) {
    var W = QTT.World;
    return W && W.gravityOf ? W.gravityOf(zone) : 1;
  }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new QTT.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.width = opts.width || 960; this.height = opts.height || 540;
    this.particles = []; this.ripples = [];
    this.zone = 0; this.gravity = 1; this.time = 0; this.wind = 0;
    this.planeT = 2; this.steamT = 1; this.puffsLeft = 0; this.puffT = 0; this.puffSide = 1; this.balloonT = 3;
    this.setLevel(0, { instant: true });
  }
  Weather.CAP = CAP;
  Weather.RIPPLE_CAP = RIPPLE_CAP;
  Weather.ZONES = ZONES;
  Weather.SPRITES = SPRITES;
  Weather.ALL_SPRITES = ALL_SPRITES;
  Weather.SHELF = SHELF;
  Weather.BEAM = BEAM;
  Weather.PLANE = PLANE;

  var P = Weather.prototype;

  P.setLevel = function (zone, opts) {
    opts = opts || {};
    this.zone = ((zone | 0) % 4 + 4) % 4;
    this.gravity = opts.gravity > 0 ? opts.gravity : defaultGravity(this.zone);
    var r = this.rng;
    this.planeT = r.range(1.5, 4); this.steamT = r.range(0.8, 2); this.puffsLeft = 0; this.balloonT = r.range(2, 5);
    if (opts.instant) {
      this.particles = []; this.ripples = [];
      this._fill(true);
    } else {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        if (!p.dying && p.kind !== 'sparkle') { p.dying = true; p.fadeT = FADE_OUT; p.fade0 = p.fade; }
      }
      this._fill(false);
    }
  };

  P._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying) n++; }
    return n;
  };

  /** top up the current floor's particles (new ones wait while the cap is full of dying ones) */
  P._fill = function (scatter) {
    var counts = ZONES[this.zone].counts;
    for (var ki = 0; ki < KINDS.length; ki++) {
      var kind = KINDS[ki], want = counts[kind] || 0, have = this._count(kind);
      while (have < want && this.particles.length < CAP) { this.particles.push(this._make(kind, scatter)); have++; }
    }
  };

  P._base = function (kind, sprite, layer, size) {
    return { kind: kind, sprite: sprite, x: 0, y: 0, size: size, rot: 0, flipX: false, alpha: 0, layer: layer,
      fade: 0, dying: false, t: 0, vx: 0, vy: 0, gv: this.gravity };
  };

  /** x of the sunbeam's centre line at height y, and its half width */
  function beamAt(y) { return { cx: (BEAM.x0 + BEAM.x1) / 2 + BEAM.slant * (y - BEAM.y0), hw: (BEAM.x1 - BEAM.x0) / 2 }; }

  P._make = function (kind, scatter) {
    var r = this.rng, W = this.width, H = this.height, p, g = this.gravity, sg = M.sqrt(g);
    switch (kind) {
      case 'mote': {
        p = this._base(kind, 'glow', r.chance(0.75) ? 'back' : 'front', r.range(6, 12));
        p.y = scatter ? r.range(BEAM.y0, BEAM.y1) : r.range(BEAM.y0, BEAM.y0 + 120);
        var b = beamAt(p.y); p.x = b.cx + r.range(-1, 1) * b.hw * 0.9;
        p.vx = r.range(-6, 6); p.vy = r.range(-4, 4); p.ph = r.range(0, TAU);
        break;
      }
      case 'plane': {
        p = this._base(kind, 'plane', 'front', r.range(40, 50));
        p.dir = r.chance(0.5) ? 1 : -1;
        p.x = p.dir > 0 ? -40 : W + 40; p.y = r.range(95, 190);
        p.V0 = PLANE.v0 * sg; p.V = p.V0 * r.range(1.3, 1.5); p.th = r.range(-0.05, 0.12);
        p.vx = p.dir * p.V * M.cos(p.th); p.vy = -p.V * M.sin(p.th); p.flipX = p.dir < 0;
        break;
      }
      case 'feather': {
        p = this._base(kind, 'feather', r.chance(0.3) ? 'back' : 'front', r.range(22, 30));
        p.cx = r.range(-10, W + 10); p.cy = scatter ? r.range(-40, H) : r.range(-80, -30);
        p.R = r.range(18, 34); p.A = r.range(0.55, 0.95); p.w = r.range(1.6, 2.4) * sg; p.ph = r.range(0, TAU);
        p.fall = r.range(16, 26) * g * (p.layer === 'back' ? 0.75 : 1); p.flipX = r.chance(0.5);
        break;
      }
      case 'bubble': {
        p = this._base(kind, 'bubble', r.chance(0.5) ? 'back' : 'front', r.range(20, 34));
        this._bubbleStart(p, scatter);
        break;
      }
      case 'confetti': {
        p = this._base(kind, r.chance(0.5) ? 'confetti_0' : 'confetti_1', r.chance(0.3) ? 'back' : 'front', r.range(10, 15));
        p.x = r.range(-10, W + 10); p.y = scatter ? r.range(-30, H) : r.range(-60, -15);
        p.vt = r.range(55, 85) * g * (p.layer === 'back' ? 0.8 : 1); p.vy = scatter ? p.vt : 0;
        p.fw = r.range(3, 5.5) * sg; p.fA = r.range(18, 34); p.ph = r.range(0, TAU);
        p.spin = r.range(4, 9) * (r.chance(0.5) ? 1 : -1); p.tumble = r.range(0, TAU); p.tw = r.range(6, 11);
        p.rot = r.range(0, TAU);
        break;
      }
      case 'steam': {
        p = this._base(kind, 'steam', 'back', 30);
        p.side = this.puffSide;
        p.x = p.side < 0 ? -20 : W + 20; p.y = r.range(395, 455);
        p.vx0 = -p.side * r.range(70, 100); p.vr = r.range(28, 42) * sg;
        p.s0 = r.range(28, 36); p.s1 = r.range(80, 105); p.life = STEAM.life * r.range(0.85, 1.15);
        p.flipX = p.side > 0; p.fade = 1;
        break;
      }
      case 'glow': {
        p = this._base(kind, 'glow', r.chance(0.6) ? 'front' : 'back', r.range(14, 22));
        p.cx = r.range(60, W - 60); p.cy = r.range(110, 470); p.ax = r.range(20, 60); p.ay = r.range(12, 40);
        p.wx = r.range(0.12, 0.3); p.wy = p.wx * r.range(1.3, 2.1); p.px = r.range(0, TAU); p.py = r.range(0, TAU);
        p.dcx = r.range(-5, 5); p.dcy = r.range(-2.5, 2.5);
        p.blinkT = r.range(0, 2.5); p.blinkEvery = r.range(2.0, 3.6); p.glow = 0;
        break;
      }
      case 'star': {
        p = this._base(kind, 'star_tw', 'back', r.range(12, 22));
        p.x = r.range(40, W - 40); p.y = r.range(22, 185);
        p.hz = r.range(0.25, 0.6); p.ph = r.range(0, TAU); p.spin = r.range(-0.4, 0.4); p.s0 = p.size;
        break;
      }
      case 'balloon': {
        p = this._base(kind, 'balloon', 'back', r.range(36, 44));
        p.x = r.range(150, W - 150); p.y = H + 50; p.vy = 0;
        p.vt = r.range(BALLOON.rise[0], BALLOON.rise[1]) * sg;
        p.A = r.range(0.10, 0.16); p.w = r.range(1.4, 1.9) * sg; p.ph = r.range(0, TAU); p.dw = r.range(0.35, 0.6);
        p.x0 = p.x;
        break;
      }
    }
    if (p.kind !== 'steam') p.fade = scatter ? 1 : 0;
    this._pose(p, 0);
    return p;
  };

  P._bubbleStart = function (p, scatter) {
    var r = this.rng, W = this.width, H = this.height;
    p.x0 = r.range(60, W - 60); p.y = scatter ? r.range(240, H + 20) : H + r.range(20, 60);
    p.vr = r.range(BUBBLE.rise[0], BUBBLE.rise[1]) * M.sqrt(p.gv);
    p.wA = r.range(8, 18); p.ww = r.range(1.6, 2.6); p.ph = r.range(0, TAU);
    p.popY = r.range(BUBBLE.popY[0], BUBBLE.popY[1]); p.popT = -1; p.s0 = p.size; p.t = 0;
    p.x = p.x0;
  };

  // ------------------------------------------------------------------ bursts / ripples
  P.burst = function (kind, x, y) {
    if (kind === 'ripple') { this._ripple(x, y, 0, 34, 0.8); this._ripple(x, y, -0.12, 22, 0.6); return; }
    var r = this.rng, gold = kind === 'gold', n = gold ? 12 : 8;
    for (var i = 0; i < n; i++) {
      var star = gold && i % 3 === 0;
      var a = (i / n) * TAU + r.range(-0.25, 0.25), sp = gold ? r.range(170, 300) : r.range(140, 240);
      if (!this._spark(star ? 'star_tw' : 'sparkle', x, y, M.cos(a) * sp, M.sin(a) * sp - 40,
        gold ? r.range(18, 30) : r.range(14, 24), gold ? r.range(0.7, 1.0) : r.range(0.5, 0.75))) return;
    }
  };

  /** one sparkle particle (bursts and bubble pops); false when there is no room */
  P._spark = function (sprite, x, y, vx, vy, size, life) {
    if (this.particles.length >= CAP) this._evictForBurst();
    if (this.particles.length >= CAP) return false;
    var p = this._base('sparkle', sprite, 'front', size);
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.spin = this.rng.range(-6, 6); p.fade = 1; p.alpha = 1;
    this.particles.push(p);
    return true;
  };

  /** a dust ring: r eases out to R (r = R·(1 − e^(−t/τ))), alpha fades; t0 < 0 delays it */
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

  /** make room for a burst: drop the oldest sparkle or a dying particle */
  P._evictForBurst = function () {
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        if ((pass === 0 && p.kind === 'sparkle') || (pass === 1 && p.dying)) { this.particles.splice(i, 1); return; }
      }
    }
  };

  // ------------------------------------------------------------------ update
  P.update = function (dt) {
    if (!(dt > 0)) return;
    dt = M.min(dt, 0.1);
    var r = this.rng, Z = ZONES[this.zone];
    this.time += dt;
    this.wind = 8 * M.sin(this.time * 0.23) + 4 * M.sin(this.time * 0.61 + 1.3);   // px/s gentle indoor draught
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
    // occasional visitors: a paper plane (blocks), steam "choo" puffs (trains), a balloon (attic)
    if (Z.plane && this._count('plane') === 0) {
      this.planeT -= dt;
      if (this.planeT <= 0 && this.particles.length < CAP) {
        this.particles.push(this._make('plane', false)); this.planeT = r.range(PLANE.every[0], PLANE.every[1]);
      }
    }
    if (Z.steam) {
      if (this.puffsLeft > 0) {
        this.puffT -= dt;
        if (this.puffT <= 0) {
          if (this._count('steam') < STEAM.max && this.particles.length < CAP) this.particles.push(this._make('steam', false));
          this.puffsLeft--; this.puffT = STEAM.gap * r.range(0.8, 1.2);
        }
      } else {
        this.steamT -= dt;
        if (this.steamT <= 0) {
          this.puffsLeft = STEAM.puffs; this.puffT = 0; this.puffSide = r.chance(0.5) ? -1 : 1;
          this.steamT = r.range(STEAM.every[0], STEAM.every[1]);
        }
      }
    }
    if (Z.balloon && this._count('balloon') === 0) {
      this.balloonT -= dt;
      if (this.balloonT <= 0 && this.particles.length < CAP) {
        this.particles.push(this._make('balloon', false)); this.balloonT = r.range(BALLOON.every[0], BALLOON.every[1]);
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

  /** advance one particle; return false to remove it (non-dying ones are replaced by _fill) */
  P._move = function (p, dt) {
    var W = this.width, H = this.height, r = this.rng, g = p.gv;
    switch (p.kind) {
      case 'mote': {
        // Ornstein–Uhlenbeck velocity (τ = 1.5 s, σ ≈ 7 px/s) + a slow settle ∝ γ + the draught, kept in the beam
        var tau = 1.5, sig = 7;
        p.vx += (-p.vx / tau) * dt + sig * M.sqrt(2 * dt / tau) * r.gauss() * 0.7;
        p.vy += (-p.vy / tau) * dt + sig * M.sqrt(2 * dt / tau) * r.gauss() * 0.7;
        var b = beamAt(p.y), off = (p.x - b.cx) / b.hw;
        if (M.abs(off) > 0.85) p.vx -= off * 12 * dt;          // a soft wall: the warm beam holds the motes
        p.x += (p.vx + this.wind * 0.15) * dt; p.y += (p.vy + 3 * g) * dt;
        if (p.y > BEAM.y1) { if (p.dying) return false; p.y = BEAM.y0 + r.range(0, 30); p.x = beamAt(p.y).cx + r.range(-0.8, 0.8) * b.hw; p.fade = 0; }
        if (p.y < BEAM.y0 - 20) p.vy = M.abs(p.vy);
        return true;
      }
      case 'plane': {
        var gp = PLANE.g * g, n = M.max(1, M.ceil(dt / SUB)), h = dt / n;
        for (var s = 0; s < n; s++) {
          var q = p.V / p.V0, q2 = q * q;
          var dV = -gp * M.sin(p.th) - gp * q2 / PLANE.LD;
          var dth = (gp / p.V) * (q2 - M.cos(p.th));
          p.V = M.max(20, p.V + dV * h); p.th = clamp(p.th + dth * h, -1.2, 1.2);
          p.vx = p.dir * p.V * M.cos(p.th); p.vy = -p.V * M.sin(p.th);
          p.x += (p.vx + this.wind * 0.3) * h; p.y += p.vy * h;
        }
        return p.x > -80 && p.x < W + 80 && p.y < 480 && p.y > -80;
      }
      case 'feather': {
        p.cy += p.fall * dt; p.cx += (this.wind + 4) * dt;
        return !(p.cy > H + 40 || p.cx > W + 80 || p.cx < -80) || this._recycle(p);
      }
      case 'bubble': {
        if (p.popT >= 0) {                                  // popping: swell + fade in 0.12 s, then a fresh bubble
          p.popT += dt;
          if (p.popT >= 0.12) { if (p.dying) return false; this._bubbleStart(p, false); p.fade = 0; }
          return true;
        }
        p.y -= p.vr * dt; p.x0 += this.wind * 0.5 * dt;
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
      case 'confetti': {
        p.vy += (p.vt - p.vy) / 0.35 * dt;                 // linear drag: relaxes to the terminal speed (∝ γ)
        p.vx = this.wind + p.fA * p.fw * 0.3 * M.cos(p.fw * p.t + p.ph);
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.tumble += p.tw * dt; p.rot += p.spin * dt;
        if (p.y > H + 20 || p.x < -60 || p.x > W + 60) {
          if (p.dying) return false;
          p.y = r.range(-50, -15); p.x = r.range(-10, W + 10); p.vy = 0;
        }
        return true;
      }
      case 'steam': {
        var u = p.t / p.life;
        if (u >= 1) return false;
        p.x += p.vx0 * M.exp(-p.t / 0.8) * dt + this.wind * 0.4 * dt;
        p.y -= p.vr * (1 - 0.5 * u) * dt;
        return true;
      }
      case 'glow': {
        p.cx += p.dcx * dt; p.cy += p.dcy * dt;
        if (p.cx < 60 || p.cx > W - 60) p.dcx = -p.dcx;
        if (p.cy < 110 || p.cy > 470) p.dcy = -p.dcy;
        p.x = p.cx + p.ax * M.sin(p.wx * TAU * p.t + p.px);
        p.y = p.cy + p.ay * M.sin(p.wy * TAU * p.t + p.py);
        p.blinkT += dt;
        if (p.blinkT >= p.blinkEvery) { p.blinkT = 0; p.blinkEvery = r.range(2.0, 3.6); }
        var bt = p.blinkT;                                  // sharp 0.15 s rise, soft exponential fade
        p.glow = bt < 0.15 ? bt / 0.15 : M.exp(-(bt - 0.15) / 0.5);
        return true;
      }
      case 'star':
        return true;
      case 'balloon': {
        p.vy += (-p.vt - p.vy) / 0.8 * dt;                // buoyancy vs drag → terminal rise speed
        p.y += p.vy * dt;
        p.x0 += (this.wind * 0.5) * dt;
        p.x = p.x0 + 14 * M.sin(p.dw * p.t + p.ph);
        return p.y > -70;
      }
      case 'sparkle': {
        var drag = M.exp(-4 * dt);
        p.vx *= drag; p.vy = p.vy * drag + G_SPARK * g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        return p.t < p.life;
      }
    }
    return true;
  };

  /** a feather that left the screen: dying ones go, live ones restart at the top */
  P._recycle = function (p) {
    if (p.dying) return false;
    var r = this.rng;
    p.cy = r.range(-70, -25); p.cx = r.range(-10, this.width + 10) - this.wind * 2;
    return true;
  };

  /** derived drawing fields: x/y (feathers), rot, flipX, alpha, size */
  P._pose = function (p, dt) {
    switch (p.kind) {
      case 'mote': {
        var b = beamAt(p.y), inB = clamp(1 - M.abs((p.x - b.cx) / b.hw), 0, 1);
        p.alpha = p.fade * (0.15 + 0.55 * inB * (0.75 + 0.25 * M.sin(p.t * 1.3 + p.ph)));
        break;
      }
      case 'plane': {
        p.rot = -p.th * p.dir;                              // nose along the velocity (clockwise positive, y down)
        p.alpha = p.fade * clamp((480 - p.y) / 40, 0, 1);
        break;
      }
      case 'feather': {
        var th = p.A * M.sin(p.w * p.t + p.ph);
        p.x = p.cx + p.R * M.sin(th);
        p.y = p.cy - p.R * (1 - M.cos(th)) * 0.9;          // lifts at the ends of each swing
        p.rot = th * 1.2;                                   // leading edge follows the swing
        p.alpha = p.fade * (p.layer === 'back' ? 0.75 : 0.95);
        break;
      }
      case 'bubble': {
        if (p.popT >= 0) {
          var u = p.popT / 0.12;
          p.size = p.s0 * (1 + 0.35 * u); p.alpha = p.fade * 0.85 * (1 - u);
        } else {
          p.size = p.s0 * (1 + 0.05 * M.sin(p.t * 5.1 + p.ph));
          p.alpha = p.fade * 0.85;
        }
        p.rot = 0.15 * M.sin(p.ww * p.t + p.ph);
        break;
      }
      case 'confetti':
        p.flipX = M.cos(p.tumble) < 0;
        p.alpha = p.fade * (0.7 + 0.3 * M.abs(M.cos(p.tumble)));   // edge-on looks dimmer
        break;
      case 'steam': {
        var v = clamp(p.t / p.life, 0, 1);
        p.size = p.s0 + (p.s1 - p.s0) * (1 - M.exp(-p.t / 0.7));
        p.alpha = p.fade * 0.55 * M.min(1, p.t / 0.15) * M.pow(1 - v, 1.3);
        p.rot = 0;
        break;
      }
      case 'glow':
        p.alpha = p.fade * (0.18 + 0.82 * p.glow);
        p.rot = 0;
        break;
      case 'star': {
        var s = 0.5 + 0.5 * M.sin(TAU * p.hz * p.t + p.ph), tw = s * s * s;   // mostly dim, brief bright peaks
        p.alpha = p.fade * (0.3 + 0.7 * tw);
        p.size = p.s0 * (0.8 + 0.3 * tw);
        p.rot += p.spin * (dt || 0);
        break;
      }
      case 'balloon':
        p.rot = p.A * M.sin(p.w * p.t + p.ph);             // pendulum sway (string hangs below)
        p.alpha = p.fade;
        break;
      case 'sparkle':
        p.rot += p.spin * (dt || 0);
        p.alpha = clamp(1 - p.t / p.life, 0, 1);
        break;
    }
  };

  QTT.Weather = Weather;
})(window.QTT = window.QTT || {});
