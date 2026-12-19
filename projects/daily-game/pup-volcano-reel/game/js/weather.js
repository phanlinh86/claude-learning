/* Gizmo's Apple Splash — PR.Weather: ambient particles per floor of the Ember Lighthouse (DESIGN §5.2)
 *
 *   var wx = new PR.Weather({ width: 960, height: 540, seed: 1 });
 *   wx.setLevel(zone, { instant: true });   // 0 Lagoon Dock, 1 Banana Loft, 2 Hot-Spring Terrace, 3 Starry Lookout
 *   wx.update(dt, { hookX, hookY, surfaceY, waterTop, wind, gravity });
 *        wind = world.current.value (−1..1), gravity = world.gravity.value (×, default 1)
 *   wx.burst('star', x, y, 12, { speed, gravity, drag, life, size, layer, up, spread, fixedG });
 *        a burst's gravity (px/s², + = down, − = buoyant up) is multiplied by the floor's gravity unless fixedG;
 *        'drop' bursts default to almost no drag (ballistic droplets)
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'sky'|'back'|'front', glow?, sx?}
 *   wx.ambient {tint, glow, dark}
 *
 * Sprites (assets/default/particles/): bubble_s, mote, plankton, kelp_bit, lamp, ray, ring, sparkle,
 * drop, star, puff, heart, leaf. Total particle count is always < CAP (160).
 *
 * Gravity: bubbles rise with buoyancy ∝ g against drag (rise speed ∝ g); leaflets flutter down at a speed
 * ∝ √g (drag-limited fall, like the claw) and swing with a pendulum rate ∝ √g (phase integrated: no jumps when
 * g blends); steam puffs rise ∝ g (warm air buoyancy); lanterns bob at a rate ∝ √g; burst droplets fall with g.
 *   upper band (layer 'sky', above surfaceY): Dock sea-spray motes + a few bubbles; Loft palm leaflets + pollen;
 *                                             Terrace steam puffs + tiki lanterns; Lookout fireflies + star twinkles
 *   water (below waterTop): rising bubbles everywhere; + Dock motes, Loft pollen specks, Terrace fast vent
 *                           bubbles, Lookout sparkle glints; bubble trail behind a moving claw.
 */
(function (PR) {
  'use strict';
  var M = Math;   // cached: one global lookup instead of one per call (matters in node vm tests)

  var CAP = 159;
  var SKY_H = 136;   // the upper band reaches this far above the balcony (the scene moves down under a notch)

  // target counts per floor. Kinds: s* = upper band ('sky' layer), w* = water.
  var ZONES = [
    // Lagoon Dock: sunny morning, sea-spray glints drifting, a few bubbles; motes in the turquoise water
    { smote: 16, sbub: 5, kelp: 0, splank: 0, lamp: 0, sray: 0, spuff: 0, stwink: 0,
      bubble: 16, vent: 0, wmote: 14, wplank: 0, glint: 0, wray: 0,
      tint: null, glow: 0.15, dark: 0.0 },
    // Banana Loft: palm / banana leaflets fluttering down slowly, pollen specks; pollen in the water
    { smote: 0, sbub: 0, kelp: 9, splank: 12, lamp: 0, sray: 0, spuff: 0, stwink: 0,
      bubble: 14, vent: 0, wmote: 0, wplank: 14, glint: 0, wray: 0,
      tint: 'rgba(150,190,60,0.06)', glow: 0.2, dark: 0.03 },
    // Hot-Spring Terrace: steam puffs rising, tiki lanterns bobbing; extra fast bubbles from the vents
    { smote: 0, sbub: 0, kelp: 0, splank: 0, lamp: 5, sray: 0, spuff: 9, stwink: 0,
      bubble: 12, vent: 14, wmote: 0, wplank: 0, glint: 0, wray: 0,
      tint: 'rgba(255,150,100,0.08)', glow: 0.45, dark: 0.08 },
    // Starry Lookout: fireflies wandering + star twinkles in the night sky; sparkle glints in the water
    { smote: 0, sbub: 0, kelp: 0, splank: 14, lamp: 0, sray: 0, spuff: 0, stwink: 10,
      bubble: 12, vent: 0, wmote: 0, wplank: 0, glint: 14, wray: 0,
      tint: 'rgba(20,30,90,0.16)', glow: 0.7, dark: 0.32 }
  ];
  var KINDS = ['smote', 'sbub', 'kelp', 'splank', 'lamp', 'sray', 'spuff', 'stwink', 'bubble', 'vent', 'wmote', 'wplank', 'glint', 'wray'];
  var VENTS = [0.18, 0.41, 0.63, 0.86];   // fractions of the width where the Terrace's bubble vents sit on the pool bed
  var MAX_TRAIL = 12, MAX_BURST = 48;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new PR.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.surfaceY = 150;
    this.waterTop = 190;
    this.wind = 0;
    this.gravity = 1;
    this.particles = [];
    this.zone = 0;
    this.time = 0;
    this.ambient = { tint: null, glow: 0, dark: 0 };
    this._trailT = 0;
    this._lastHookY = null;
    this.setLevel(0, { instant: true });
  }

  Weather.prototype.resize = function (w, h) {
    var sx = w / this.width, oldH = this.height;
    this.width = w; this.height = h;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      p.x *= sx;
      if (p.y > this.waterTop) {
        p.y = this.waterTop + (p.y - this.waterTop) * (h - this.waterTop) / M.max(1, oldH - this.waterTop);
        p.base0 = p.y;
      }
    }
  };

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var z = ZONES[this.zone];
    this.target = z;
    this.ambient.tint = z.tint;
    if (opts && opts.instant) {
      this.ambient.glow = z.glow;
      this.ambient.dark = z.dark;
      // drop ambient particles of other floors at once and pre-fill this floor's
      this.particles = this.particles.filter(function (p) { return p.kind === 'burst' || p.kind === 'trail'; });
      for (var k = 0; k < KINDS.length; k++) for (var n = 0; n < z[KINDS[k]]; n++) this._spawn(KINDS[k], true);
    }
  };

  // every particle gets the same field set from one constructor (one hidden class → fast update loop)
  function Particle(o) {
    this.kind = o.kind; this.sprite = o.sprite; this.layer = o.layer || 'back'; this.glow = !!o.glow;
    this.x = o.x; this.y = o.y; this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.size = o.size || 8; this.size0 = this.size; this.sx = o.sx || 1;
    this.rot = o.rot || 0; this.spin = o.spin || 0; this.flipX = !!o.flipX;
    this.base = o.base === undefined ? 1 : o.base; this.alpha = this.base;
    this.depth = o.depth || 0; this.sway = o.sway || 0; this.swayAmp = o.swayAmp || 0; this.ph = o.ph || 0;
    this.gk = o.gk === undefined ? 1 : o.gk; this.pp = o.pp || 0; this.wob = o.wob || 0; this.wobAmp = o.wobAmp || 0; this.push = o.push || 0; this.resp = o.resp || 1;
    this.tw = o.tw || 0; this.g = o.g || 0; this.drag = o.drag || 0;
    this.top = o.top || 0; this.bot = o.bot || 0; this.base0 = o.base0 || 0; this.rise = o.rise || 0;
    this.life = o.life || 0; this.age = 0; this.dying = false; this.fade = 1;
  }
  Weather.prototype._push = function (o) {
    if (this.particles.length >= CAP) return null;
    var p = new Particle(o);
    this.particles.push(p);
    return p;
  };

  /** Bounds of the upper band and of the water (y). */
  Weather.prototype._bands = function () {
    var sy = this.surfaceY, wt = this.waterTop, floor = this.height - 34;
    return { st: sy - SKY_H, sb: sy - 6, wt: wt, wb: M.max(wt + 40, floor) };
  };

  Weather.prototype._spawn = function (kind, anywhere) {
    var r = this.rng, W = this.width, B = this._bands(), cur = this.wind, depth, y;
    switch (kind) {
      case 'smote': case 'wmote': {
        // sea-spray motes: white-gold soft dots drifting slowly with the current, bobbing a little
        var sky = kind === 'smote';
        depth = r.next();
        y = sky ? r.range(B.st + 6, B.sb - 6) : r.range(B.wt + 12, B.wb - 8);
        return this._push({ kind: kind, sprite: 'mote', layer: sky ? 'sky' : 'back', depth: depth,
          x: r.range(-10, W + 10), y: y, base0: y, top: sky ? B.st : B.wt + 6, bot: sky ? B.sb : B.wb,
          size: 3 + depth * 5, vx: cur * 10, push: 10 + 14 * depth, resp: 0.5,
          sway: r.range(0.4, 0.9), swayAmp: 4 + 5 * depth, ph: r.range(0, 6.28), tw: r.range(0.5, 1.2),
          base: 0.4 + 0.4 * depth });
      }
      case 'splank': case 'wplank': {
        // plankton: tiny glowing specks wandering (random walk) and twinkling
        var sk = kind === 'splank';
        y = sk ? r.range(B.st + 6, B.sb - 6) : r.range(B.wt + 12, B.wb - 8);
        return this._push({ kind: kind, sprite: 'plankton', layer: sk ? 'sky' : 'back', glow: true,
          x: r.range(0, W), y: y, top: sk ? B.st : B.wt + 6, bot: sk ? B.sb : B.wb,
          size: r.range(3, 6), vx: r.range(-5, 5), vy: r.range(-4, 4), push: 12, resp: 0.6,
          ph: r.range(0, 6.28), tw: r.range(0.8, 1.8), base: 0.85 });
      }
      case 'kelp':
        // kelp bits: small leaves sinking slowly and swinging like a falling leaf
        depth = r.next();
        return this._push({ kind: kind, sprite: 'kelp_bit', layer: 'sky', depth: depth,
          x: r.range(-10, W + 10), y: anywhere ? r.range(B.st, B.sb - 10) : B.st - 12, top: B.st, bot: B.sb,
          size: 10 + depth * 8, vy: 9 + 8 * depth, vx: cur * 14, pp: r.range(0, 6.28), push: 14 + 12 * depth, resp: 0.7,
          sway: r.range(1.2, 1.9), swayAmp: r.range(0.55, 0.85), ph: r.range(0, 6.28), wobAmp: 16 + 10 * depth,
          flipX: r.chance(0.5), base: 0.8 + 0.2 * depth });
      case 'lamp':
        // bubble lamps: soft glowing balls bobbing slowly in place (a gentle tether wobble)
        y = r.range(B.st + 22, B.sb - 26);
        return this._push({ kind: kind, sprite: 'lamp', layer: 'sky', glow: true,
          x: r.range(30, W - 30), y: y, base0: y, size: r.range(14, 22), vx: 0, push: 3, resp: 0.3, pp: r.range(0, 6.28),
          sway: r.range(0.6, 1.0), swayAmp: r.range(4, 8), ph: r.range(0, 6.28), tw: r.range(0.4, 0.8), base: 0.9 });
      case 'sray': case 'wray': {
        // light glints: soft slanted rays shimmering (fade in / out), drifting slowly with the current
        var s2 = kind === 'sray';
        y = s2 ? r.range(B.st, B.st + 46) : r.range(B.wt + 20, B.wt + (B.wb - B.wt) * 0.6);
        return this._push({ kind: kind, sprite: 'ray', layer: s2 ? 'sky' : 'back', glow: true,
          x: r.range(0, W), y: y, size: s2 ? r.range(22, 36) : r.range(18, 30), rot: r.range(0.2, 0.45),
          vx: cur * 8, push: s2 ? 8 : 12, resp: 0.4, ph: r.range(0, 6.28), tw: r.range(0.5, 1.1),
          life: r.range(3, 6), age: 0, base: s2 ? 0.8 : 0.55 });
      }
      case 'sbub': {
        // bubbles in the upper band (behind the balcony), rising to the top
        var fast = false;
        return this._push({ kind: kind, sprite: 'bubble_s', layer: 'sky',
          x: r.range(8, W - 8), y: anywhere ? r.range(B.st + 10, B.sb) : B.sb + r.range(-4, 4), top: B.st + 4,
          size: r.range(4, 9), vy: -r.range(20, 36) * (fast ? 1.8 : 1), rise: fast ? 40 : 18,
          ph: r.range(0, 6.28), wob: r.range(2.5, 4.5), wobAmp: r.range(2, 5), push: 14, resp: 1, base: 0.7 });
      }
      case 'bubble':
        // rising bubbles from the sea bed, bent by the current, wobbling side to side
        return this._push({ kind: kind, sprite: 'bubble_s', layer: 'back',
          x: r.range(8, W - 8), y: anywhere ? r.range(B.wt + 10, B.wb) : B.wb + r.range(-6, 6), top: B.wt + 3,
          size: r.range(5, 12), vy: -r.range(26, 48), rise: 18,
          ph: r.range(0, 6.28), wob: r.range(2.5, 4.5), wobAmp: r.range(3, 7), push: 14, resp: 1, base: 0.75 });
      case 'spuff':
        // steam puffs from the warm spring: rise (buoyancy ∝ g), grow and fade, drift with the breeze
        return this._push({ kind: kind, sprite: 'puff', layer: 'sky',
          x: r.range(10, W - 10), y: anywhere ? r.range(B.st + 20, B.sb) : B.sb + r.range(-4, 6), top: B.st, bot: B.sb + 6,
          size: r.range(10, 18), vy: -r.range(8, 14), rise: r.range(14, 22), push: 12, resp: 0.6,
          ph: r.range(0, 6.28), wob: r.range(0.8, 1.4), wobAmp: r.range(3, 6), base: r.range(0.35, 0.55) });
      case 'stwink': {
        // star twinkles: fixed in the sky, twinkle in and out, then appear elsewhere
        y = r.range(B.st + 4, B.st + (B.sb - B.st) * 0.7);
        return this._push({ kind: kind, sprite: 'sparkle', layer: 'sky', glow: true,
          x: r.range(10, W - 10), y: y, size: r.range(5, 10), rot: r.range(0, 0.8), ph: r.range(0, 6.28),
          tw: r.range(1.2, 2.4), life: r.range(4, 9), base: 0.9 });
      }
      case 'vent': {
        // Terrace: quick little bubbles streaming up from the vents on the pool bed
        var vx0 = W * VENTS[r.int(0, VENTS.length - 1)] + r.range(-10, 10);
        return this._push({ kind: kind, sprite: 'bubble_s', layer: 'back',
          x: vx0, y: anywhere ? r.range(B.wt + 10, B.wb) : B.wb + r.range(-4, 4), top: B.wt + 3,
          size: r.range(3, 7), vy: -r.range(50, 80), rise: 40,
          ph: r.range(0, 6.28), wob: r.range(5, 8), wobAmp: r.range(1, 2.5), push: 10, resp: 1, base: 0.8 });
      }
      case 'glint':
        // Lookout: soft glowing sparkles drifting in the water
        return this._push({ kind: kind, sprite: 'sparkle', layer: 'back', glow: true,
          x: r.range(0, W), y: r.range(B.wt + 14, B.wb - 6), size: r.range(5, 10), top: B.wt + 10, bot: B.wb - 4,
          vx: r.range(-6, 6), vy: r.range(-4, 4), push: 10, resp: 0.5, ph: r.range(0, 6.28), tw: r.range(0.8, 1.8),
          base: 0.85, life: r.range(8, 16) });
    }
    return null;
  };

  /** One-off burst. opts: speed (px/s), gravity (px/s²), drag (1/s), life (s), size (px),
   *  layer, up (bias the burst upward 0..1), spread (rad, default 2π), spin, glow. */
  Weather.prototype.burst = function (sprite, x, y, n, opts) {
    opts = opts || {};
    var r = this.rng, nb = 0, i;
    for (i = 0; i < this.particles.length; i++) if (this.particles[i].kind === 'burst') nb++;
    n = M.min(n | 0, MAX_BURST - nb, CAP - this.particles.length);
    var speed = opts.speed || 160, spread = opts.spread === undefined ? M.PI * 2 : opts.spread;
    var up = opts.up || 0, glow = sprite === 'sparkle' || sprite === 'star' || sprite === 'lamp' || !!opts.glow;
    for (i = 0; i < n; i++) {
      var a = -M.PI / 2 + (r.next() - 0.5) * spread;
      var s = speed * r.range(0.45, 1);
      var vx = M.cos(a) * s, vy = M.sin(a) * s - up * speed * 0.5;
      this._push({ kind: 'burst', sprite: sprite, layer: opts.layer || 'front', glow: glow,
        x: x, y: y, vx: vx, vy: vy, g: opts.gravity === undefined ? 260 : opts.gravity,
        drag: opts.drag === undefined ? (sprite === 'drop' ? 0.15 : 1.6) : opts.drag, gk: opts.fixedG ? 0 : 1,
        life: (opts.life || 0.9) * r.range(0.75, 1.15), size: (opts.size || 12) * r.range(0.7, 1.2),
        rot: sprite === 'heart' ? 0 : r.range(0, 6.28), spin: (opts.spin === undefined ? (sprite === 'heart' ? 0.6 : 4) : opts.spin) * r.range(-1, 1), base: 1 });
    }
  };

  Weather.prototype.update = function (dt, ctx) {
    if (!(dt > 0)) return;
    dt = M.min(dt, 0.1);
    ctx = ctx || {};
    if (ctx.surfaceY !== undefined) this.surfaceY = ctx.surfaceY;
    if (ctx.waterTop !== undefined) this.waterTop = ctx.waterTop;
    if (typeof ctx.wind === 'number' && isFinite(ctx.wind)) this.wind = clamp(ctx.wind, -1, 1);
    if (typeof ctx.gravity === 'number' && isFinite(ctx.gravity) && ctx.gravity > 0) this.gravity = clamp(ctx.gravity, 0.2, 3);
    var G = this.gravity, sG = M.sqrt(G);
    this.time += dt;
    var z = this.target, r = this.rng, W = this.width, B = this._bands(), cur = this.wind, i, p, T = this.time;

    // ambient crossfade (≈2 s)
    var k = 1 - M.exp(-dt * 1.6);
    this.ambient.glow += (z.glow - this.ambient.glow) * k;
    this.ambient.dark += (z.dark - this.ambient.dark) * k;

    // keep counts on target: grow one per kind per frame; surplus fades out
    var cnt = { trail: 0 };
    for (i = 0; i < KINDS.length; i++) cnt[KINDS[i]] = 0;
    for (i = 0; i < this.particles.length; i++) { p = this.particles[i]; if (!p.dying && cnt[p.kind] !== undefined) cnt[p.kind]++; }
    for (var q = 0; q < KINDS.length; q++) {
      var kind = KINDS[q], have = cnt[kind], want = z[kind];
      if (have < want) this._spawn(kind, kind !== 'bubble' && kind !== 'sbub' && kind !== 'kelp' && kind !== 'vent' && kind !== 'spuff');
      else if (have > want) {
        for (i = 0; i < this.particles.length && have > want; i++) {
          p = this.particles[i];
          if (p.kind === kind && !p.dying) { p.dying = true; have--; }
        }
      }
    }

    // claw bubble trail while the claw moves under water
    if (ctx.hookY !== undefined && ctx.hookX !== undefined) {
      var vy = this._lastHookY === null ? 0 : (ctx.hookY - this._lastHookY) / dt;
      this._lastHookY = ctx.hookY;
      this._trailT -= dt;
      if (M.abs(vy) > 35 && ctx.hookY > B.wt + 4 && this._trailT <= 0) {
        this._trailT = 0.07;
        if (cnt.trail < MAX_TRAIL) this._push({ kind: 'trail', sprite: 'bubble_s', layer: 'front',
          x: ctx.hookX + r.range(-5, 5), y: ctx.hookY - 6, size: r.range(3, 7), vy: -r.range(30, 55) * G, rise: 18, top: B.wt + 3,
          ph: r.range(0, 6.28), wob: 5, wobAmp: 3, push: 14, resp: 1, life: r.range(0.8, 1.4), base: 0.8 });
      }
    }

    var arr = this.particles, nOut = 0, nIn = arr.length, ke;
    for (i = 0; i < nIn; i++) {
      p = arr[i];
      p.age += dt;
      var dead = false;
      switch (p.kind) {
        case 'smote': case 'wmote':
          // drift with the current (inertia), slow vertical bob around a resting depth
          ke = 1 - M.exp(-p.resp * dt);
          p.vx += (cur * p.push - p.vx) * ke;
          p.x += p.vx * dt;
          p.y = clamp(p.base0 + M.sin(T * p.sway + p.ph) * p.swayAmp, p.top, p.bot);
          p.alpha = p.base * (0.75 + 0.25 * M.sin(T * p.tw + p.ph));
          if (p.x > W + 14) { if (p.dying) dead = true; else p.x = -12; }
          else if (p.x < -14) { if (p.dying) dead = true; else p.x = W + 12; }
          break;
        case 'splank': case 'wplank':
          // random walk + current, twinkle
          p.vx += r.range(-10, 10) * dt; p.vy += r.range(-10, 10) * dt;
          ke = 1 - M.exp(-p.resp * dt);
          p.vx += (cur * p.push - p.vx) * ke * 0.5;
          p.vx = clamp(p.vx, -18, 18); p.vy = clamp(p.vy, -8, 8);
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y < p.top + 4) p.vy = M.abs(p.vy); else if (p.y > p.bot - 4) p.vy = -M.abs(p.vy);
          p.y = clamp(p.y, p.top, p.bot);
          p.alpha = p.base * (0.35 + 0.65 * (0.5 + 0.5 * M.sin(T * p.tw * 2 + p.ph)));
          if (p.x < -10) p.x = W + 8; else if (p.x > W + 10) p.x = -8;
          break;
        case 'kelp': {
          // falling-leaf pendulum: angle θ = A·sin(ωt + φ); the leaf glides sideways along its tilt
          // (dx ∝ cos θ · θ̇ like a swinging arc) and sinks slower at the bottom of the swing, faster at the ends
          // swing rate ∝ √g (pendulum), phase integrated; drag-limited fall speed ∝ √g (floaty floors: slower)
          p.pp += p.sway * sG * dt;
          var th = p.swayAmp * M.sin(p.pp);
          var thd = p.swayAmp * p.sway * sG * M.cos(p.pp);
          ke = 1 - M.exp(-p.resp * dt);
          p.vx += (cur * p.push - p.vx) * ke;
          p.x += (p.vx + p.wobAmp * thd * M.cos(th)) * dt;
          p.y += p.vy * sG * (0.55 + 0.9 * M.abs(M.sin(th))) * dt;
          p.rot = th;
          p.alpha = p.base;
          if (p.y > p.bot) { if (p.dying) dead = true; else { p.y = p.top - 10; p.x = r.range(-10, W + 10); } }
          if (p.x > W + 20) p.x = -18; else if (p.x < -20) p.x = W + 18;
          break;
        }
        case 'lamp':
          // slow bob on a sine, a small sideways tether sway, a soft glow pulse
          ke = 1 - M.exp(-p.resp * dt);
          p.vx += (cur * p.push - p.vx) * ke;
          p.pp += p.sway * sG * dt;                               // bob rate ∝ √g, phase integrated
          p.x += (p.vx + M.cos(p.pp * 0.7) * 3) * dt;
          p.y = p.base0 + M.sin(p.pp) * p.swayAmp;
          p.rot = 0.06 * M.sin(p.pp * 0.7);
          p.alpha = p.base * (0.8 + 0.2 * M.sin(T * p.tw * 2 + p.ph));
          if (p.x > W + 30) p.x = -28; else if (p.x < -30) p.x = W + 28;
          break;
        case 'sray': case 'wray': {
          // shimmer: fade in, flicker, fade out over its life; then reappear elsewhere
          ke = 1 - M.exp(-p.resp * dt);
          p.vx += (cur * p.push - p.vx) * ke;
          p.x += p.vx * dt;
          var u = p.age / p.life, env = M.sin(M.PI * clamp(u, 0, 1));
          p.alpha = p.base * env * (0.7 + 0.3 * M.sin(T * p.tw * 6 + p.ph));
          if (u >= 1) {
            if (p.dying) dead = true;
            else { p.age = 0; p.life = r.range(3, 6); p.x = r.range(0, W); }
          }
          if (p.x > W + 30) p.x = -28; else if (p.x < -30) p.x = W + 28;
          break;
        }
        case 'bubble': case 'trail': case 'sbub': case 'vent':
          p.vy -= p.rise * G * dt;                                 // buoyancy ∝ g…
          p.vy *= M.exp(-0.8 * dt);                                // …vs drag → steady rise
          ke = 1 - M.exp(-p.resp * dt);
          p.vx += (cur * p.push - p.vx) * ke;                      // bent by the current
          p.y += p.vy * dt;
          p.x += (M.cos(p.age * p.wob + p.ph) * p.wobAmp * p.wob + p.vx) * dt;   // wobble side to side
          p.alpha = p.base;
          if (p.kind === 'trail') p.size *= 1 + 0.15 * dt;
          if (p.x < -10) p.x = W + 8; else if (p.x > W + 10) p.x = -8;
          if (p.y <= p.top) {                                      // pop at the top of its band
            p.y = p.top;
            p.kind = 'pop'; p.life = 0.18; p.age = 0; p.vy = 0; p.base = p.alpha;
          } else if (p.kind === 'trail' && p.age > p.life) dead = true;
          break;
        case 'spuff': {
          // warm steam: buoyancy ∝ g against drag, grows, wobbles, fades near the top of the band
          p.vy -= p.rise * G * dt;
          p.vy *= M.exp(-1.2 * dt);
          ke = 1 - M.exp(-p.resp * dt);
          p.vx += (cur * p.push - p.vx) * ke;
          p.x += (p.vx + M.cos(p.age * p.wob + p.ph) * p.wobAmp) * dt;
          p.y += p.vy * dt;
          p.size = p.size0 * (1 + 0.25 * M.min(p.age, 4));
          var hgt = clamp((p.bot - p.y) / M.max(1, p.bot - p.top), 0, 1);
          p.alpha = p.base * clamp(M.min(p.age / 0.6, 1.15 - hgt), 0, 1);
          if (p.x < -20) p.x = W + 18; else if (p.x > W + 20) p.x = -18;
          if (p.y <= p.top) {
            if (p.dying) dead = true;
            else { p.y = p.bot - r.range(0, 6); p.x = r.range(10, W - 10); p.vy = -r.range(8, 14); p.age = 0; p.size = p.size0; }
          }
          break;
        }
        case 'stwink': {
          var uu = p.age / p.life, env2 = M.sin(M.PI * clamp(uu, 0, 1));
          p.alpha = p.base * env2 * (0.55 + 0.45 * M.sin(T * p.tw * 3 + p.ph));
          p.rot += 0.2 * dt;
          if (uu >= 1) {
            if (p.dying) dead = true;
            else { p.age = 0; p.life = r.range(4, 9); p.x = r.range(10, W - 10); p.y = r.range(B.st + 4, B.st + (B.sb - B.st) * 0.7); }
          }
          break;
        }
        case 'pop':
          p.size *= 1 + 5 * dt;
          p.alpha = p.base * clamp(1 - p.age / p.life, 0, 1);
          if (p.age >= p.life) dead = true;
          break;
        case 'glint':
          p.vx += r.range(-8, 8) * dt; p.vy += r.range(-8, 8) * dt;
          p.vx = clamp(p.vx + cur * p.push * 0.4 * dt, -14, 14); p.vy = clamp(p.vy, -8, 8);
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y < p.top) p.vy = M.abs(p.vy);
          if (p.y > p.bot) p.vy = -M.abs(p.vy);
          p.alpha = p.base * (0.4 + 0.6 * (0.5 + 0.5 * M.sin(T * p.tw * 2 + p.ph)));
          if (p.age > p.life) { if (p.dying) dead = true; else p.age = 0; }
          if (p.x < -10) p.x = W + 8; else if (p.x > W + 10) p.x = -8;
          break;
        case 'burst':
          p.vy += p.g * (p.gk ? G : 1) * dt;                      // falls (or floats up) with the floor's gravity
          var dr = M.exp(-p.drag * dt);
          p.vx *= dr; p.vy *= dr;
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.rot += p.spin * dt;
          p.alpha = p.base * clamp(1 - M.pow(p.age / p.life, 2), 0, 1);
          if (p.age >= p.life) dead = true;
          break;
      }
      if (p.dying && p.kind !== 'burst' && p.kind !== 'pop') {
        p.fade -= dt / 1.2;                                       // surplus particles fade out over 1.2 s
        if (p.fade <= 0) dead = true;
        p.alpha *= clamp(p.fade, 0, 1);
      }
      if (!dead) arr[nOut++] = p;
    }
    arr.length = nOut;
  };

  Weather.CAP = CAP;
  Weather.ZONES = ZONES;
  Weather.SPRITES = ['bubble_s', 'mote', 'plankton', 'kelp_bit', 'lamp', 'ray', 'ring', 'sparkle', 'drop', 'star', 'puff', 'heart', 'leaf'];
  PR.Weather = Weather;
})(window.PR = window.PR || {});
