/* Pip's Windy Treasure — PWT.Weather: ambient island particles in logical screen px, blown by the wind (DESIGN §5)
 *
 *   var wx = new PWT.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true });   // 0 beach, 1 jungle, 2 cliffs, 3 frost (crossfades unless instant)
 *   wx.setWind(ax);                         // world wind in u/s² (+ = to the right): call every frame (or on changes)
 *   wx.resize(w, h);  wx.setGround(groundPx); // groundPx = screen y of world y 0 (default 0.93·h)
 *   wx.update(dt);
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', flap?}
 *     sprite = 'p_<file>' (assets/default/particles/<file>.svg), all square; size = drawn width in px; rot = radians,
 *     canvas convention (clockwise); layer 'back' = behind the blocks, 'front' = over everything (except the HUD).
 *     flap (optional, 0…1) = how "face-on" a flat thing is right now: render squashes it horizontally
 *     (scaleX = 0.35 + 0.65·flap) so petals and leaves turn edge-on as they swing and tumble.
 *
 * THE WIND: setWind(ax) sets a target drift D = DRIFT_K · ax px/s (DRIFT_K = 400 → 40 px/s per 0.1 u/s², × the
 * screen scale k). The field's drift eases toward it (τ 0.6 s), and every particle's own wind speed `wv` eases toward
 * D · depth with its own lag τ (light things fast, heavy spray slow): near particles (depth 1) move at the full
 * drift, far ones (snow far layer 0.35, mist 0.15) less — parallax. In calm they just float naturally.
 * Everything that moves wraps horizontally (margin = its size), so a strong wind never empties the screen.
 *  beach:  hibiscus petals — falling-leaf pendulum (sideways sine swing, fastest at the bottom of the swing, edge-on
 *          at the turn) that also leans with the wind; sun motes (near-neutral buoyancy random walk, shimmer); a few
 *          sun glints; and in gusts (|D| ≳ 60 px/s) low sand streaks skim over the boardwalk downwind.
 *  jungle: leaves tumbling down (wide rock + spin, flap follows the tumble) and low mist banks that breathe.
 *  cliffs: sea-spray puffs thrown up from below (a short ballistic hop, growing and fading) and leaves streaming
 *          almost level in the wind (light, lifted: they fall slowly).
 *  frost:  snowflakes in three depth layers (near = bigger, faster, in front; far = small, slow, faint) and twinkling stars.
 * setLevel crossfades: the old biome's particles fade out (≈ 1.2 s) while the new ones fade in.
 * Bounded: never more than CAP = 90 particles (the dying ones count, new ones wait for room).
 * Sizes and speeds scale with the screen (k = min(W, H)/540).
 */
(function (PWT) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 90, FADE_IN = 0.8, FADE_OUT = 1.2;
  var DRIFT_K = 400;       // px/s per u/s² of wind (≈ 40 px/s per 0.1 u/s²) for near particles, × k
  var DRIFT_TAU = 0.6;     // s — the field's drift eases toward the target this fast
  var SAND_FROM = 60;      // px/s (×k) — sand streaks appear once the drift is past this …
  var SAND_FULL = 200;     // px/s (×k) — … and are all there by this

  var ZONES = [
    { key: 'beach', counts: { petal: 14, mote: 12, glint: 3, sand: 12 } },
    { key: 'jungle', counts: { leaf: 18, mist: 6, mote: 5 } },
    { key: 'cliffs', counts: { spray: 16, stream: 12 } },
    { key: 'frost', counts: { snow: 42, twinkle: 20 } }
  ];
  var KINDS = ['twinkle', 'mist', 'glint', 'mote', 'snow', 'petal', 'leaf', 'stream', 'spray', 'sand'];
  var SPRITE = { twinkle: 'p_twinkle', mist: 'p_mist', glint: 'p_sparkle', mote: 'p_mote', snow: 'p_snow',
    petal: 'p_petal', leaf: 'p_leaf', stream: 'p_leaf', spray: 'p_spray', sand: 'p_sand' };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new PWT.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0; this.ground = null;
    this.windAx = 0;          // u/s² — what setWind() was given
    this.drift = 0;           // px/s — the eased field drift at depth 1 (+ = to the right)
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }
  Weather.CAP = CAP;
  Weather.ZONES = ZONES;
  Weather.DRIFT_K = DRIFT_K;
  Weather.SPRITES = ['p_petal', 'p_leaf', 'p_spray', 'p_sand', 'p_snow', 'p_twinkle', 'p_mist', 'p_mote', 'p_sparkle'];

  Weather.prototype.resize = function (w, h, quiet) {
    var oldW = this.width || w, oldH = this.height || h;
    this.width = M.max(1, w); this.height = M.max(1, h);
    this.k = clamp(M.min(this.width, this.height) / 540, 0.6, 1.8);
    this.areaK = clamp(M.sqrt((this.width * this.height) / (960 * 540)), 0.7, 1.3);
    if (quiet) return;
    var kx = this.width / oldW, ky = this.height / oldH;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; p.x *= kx; p.y *= ky; p.x0 *= kx; p.y0 *= ky;
    }
  };
  Weather.prototype.setGround = function (g) { this.ground = +g || null; };
  Weather.prototype._ground = function () { return this.ground !== null ? this.ground : this.height * 0.93; };
  /** the world's wind (u/s², + = right); the drift eases toward DRIFT_K·ax·k */
  Weather.prototype.setWind = function (ax) { this.windAx = +ax || 0; };
  Weather.prototype._target = function () { return DRIFT_K * this.windAx * this.k; };

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      if (instant) this.particles.splice(i, 1); else this.particles[i].dying = true;
    }
    if (instant) { this.drift = this._target(); this._topUp(true, 1e9); }
  };

  /** how strong the gust is for the sand (0…1) */
  Weather.prototype._gust = function () {
    return clamp((M.abs(this.drift) / this.k - SAND_FROM) / (SAND_FULL - SAND_FROM), 0, 1);
  };
  Weather.prototype._want = function (kind) {
    var n = (ZONES[this.zone].counts[kind] || 0) * this.areaK;
    if (kind === 'sand') n *= this._gust();
    return M.round(n);
  };
  Weather.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying) n++; }
    return n;
  };
  Weather.prototype._topUp = function (anywhere, maxNew) {
    var made = 0;
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && made < maxNew && this.particles.length < CAP; i++) { this._spawn(kind, anywhere); made++; }
    }
  };

  Weather.prototype._spawn = function (kind, anywhere) {
    var r = this.rng, W = this.width, G = this._ground(), k = this.k, D = this.drift;
    var p = { kind: kind, sprite: SPRITE[kind], x: 0, y: 0, x0: 0, y0: 0, size: 10 * k, rot: 0, flipX: r.chance(0.5),
      alpha: 0, a: 1, layer: 'back', vx: 0, vy: 0, age: 0, fade: anywhere ? FADE_IN * 0.99 : 0, dying: false,
      ph: r.range(0, TAU), w: 1, life: 0, depth: 1, tau: 0.6, wv: 0 };
    /** a fresh x for something entering: anywhere, or (in a wind) more often from the upwind side */
    var enterX = function (margin) { return r.range(-margin, W + margin); };
    if (kind === 'twinkle') {             // fixed stars in the upper sky (no wind)
      p.x = r.range(10, W - 10); p.y = r.range(8, G * 0.55); p.size = r.range(7, 14) * k;
      p.w = r.range(0.4, 1.2); p.a = r.range(0.5, 1); p.rot = r.range(0, 0.6); p.depth = 0;
    } else if (kind === 'mist') {         // low banks, wide, slow, faint: far away (depth 0.15)
      p.size = r.range(150, 280) * k; p.x = r.range(-p.size / 2, W + p.size / 2); p.y0 = r.range(G * 0.72, G - 8 * k);
      p.y = p.y0; p.vx = (r.chance(0.5) ? 1 : -1) * r.range(4, 10) * k; p.a = r.range(0.14, 0.3); p.w = r.range(0.15, 0.3);
      p.amp = r.range(2, 5) * k; p.depth = 0.15; p.tau = 2.5;
    } else if (kind === 'glint') {        // a short sun glint in the upper air (no wind)
      p.x = r.range(20, W - 20); p.y = r.range(G * 0.1, G * 0.6); p.size = r.range(10, 16) * k; p.depth = 0;
      p.life = r.range(0.5, 0.9); p.age = anywhere ? -r.range(0, 3) : -r.range(0.5, 3);   // a wait, then the flash
    } else if (kind === 'mote') {         // sun motes: tiny, near-neutral buoyancy, mid depth
      p.x = r.range(10, W - 10); p.y = r.range(G * 0.1, G * 0.85); p.size = r.range(5, 9) * k;
      p.w = r.range(0.3, 0.8); p.a = r.range(0.35, 0.75); p.tx = 0; p.ty = 0; p.depth = 0.6; p.tau = 0.8;
      p.life = r.range(8, 14); p.age = anywhere ? r.range(0, p.life * 0.7) : 0;
    } else if (kind === 'petal') {        // hibiscus petals: pendulum flutter
      p.size = r.range(11, 16) * k; p.x0 = enterX(p.size); p.y = anywhere ? r.range(-20, G - 30) : r.range(-40, -10);
      p.vy = r.range(24, 34) * k; p.vx = r.range(-6, 6) * k; p.amp = r.range(16, 30) * k; p.w = r.range(1.6, 2.4);
      p.a = r.range(0.75, 1); p.layer = r.chance(0.3) ? 'front' : 'back'; p.x = p.x0;
      p.depth = p.layer === 'front' ? 1 : 0.75; p.tau = 0.5;
    } else if (kind === 'leaf') {         // jungle leaves: heavier, tumbling
      p.size = r.range(13, 19) * k; p.x0 = enterX(p.size); p.y = anywhere ? r.range(-20, G - 30) : r.range(-50, -15);
      p.vy = r.range(45, 65) * k; p.vx = r.range(-8, 8) * k; p.amp = r.range(18, 36) * k; p.w = r.range(1.8, 3.0);
      p.spin = (r.chance(0.5) ? 1 : -1) * r.range(2.5, 5.5); p.rot = r.range(0, TAU);
      p.a = r.range(0.8, 1); p.layer = r.chance(0.3) ? 'front' : 'back'; p.x = p.x0;
      p.depth = p.layer === 'front' ? 1 : 0.7; p.tau = 0.7;
    } else if (kind === 'stream') {       // cliff leaves streaming in the wind: light, lifted, fall slowly
      p.size = r.range(11, 16) * k; p.x = enterX(p.size); p.y = r.range(G * 0.05, G * 0.8);
      p.vy = r.range(6, 14) * k; p.amp = r.range(6, 14) * k; p.w = r.range(2, 3.5);
      p.spin = (r.chance(0.5) ? 1 : -1) * r.range(3, 7); p.rot = r.range(0, TAU);
      p.a = r.range(0.75, 1); p.layer = r.chance(0.35) ? 'front' : 'back';
      p.depth = p.layer === 'front' ? 1.15 : 0.8; p.tau = 0.4; p.wv = D * p.depth; p.y0 = p.y;
      p.life = r.range(5, 9); p.age = anywhere ? r.range(0, p.life * 0.6) : 0;
    } else if (kind === 'spray') {        // sea-spray puffs thrown up from the surf below, then falling back and fading
      p.size = r.range(14, 22) * k; p.x = r.range(0, W); p.y = r.range(G * 0.82, G + 4 * k); p.y0 = p.y;
      p.vy = -r.range(40, 75) * k; p.vx = r.range(-10, 10) * k; p.g = 55 * k; p.s0 = p.size;
      p.a = r.range(0.45, 0.8); p.layer = r.chance(0.3) ? 'front' : 'back'; p.rot = r.range(0, TAU);
      p.depth = 0.9; p.tau = 1.0; p.wv = D * p.depth;
      p.life = r.range(1.4, 2.6); p.age = anywhere ? r.range(0, p.life * 0.8) : -r.range(0, 1.2);
    } else if (kind === 'sand') {         // low sand streaks skimming the boardwalk in a gust
      p.size = r.range(26, 44) * k; p.y = r.range(G - 40 * k, G - 6 * k); p.y0 = p.y;
      p.x = anywhere || !D ? r.range(0, W) : (D > 0 ? r.range(-p.size, W * 0.4) : r.range(W * 0.6, W + p.size));
      p.a = r.range(0.35, 0.65); p.layer = r.chance(0.5) ? 'front' : 'back'; p.depth = 1.3; p.tau = 0.3; p.wv = D * p.depth;
      p.life = r.range(0.9, 1.8); p.age = 0; p.amp = r.range(2, 5) * k; p.w = r.range(3, 6);
    } else if (kind === 'snow') {         // snowflakes in three depth layers
      var L = r.int(0, 2);                // 0 far, 1 mid, 2 near
      p.depth = [0.35, 0.65, 1][L]; p.size = [r.range(5, 7), r.range(8, 11), r.range(12, 17)][L] * k;
      p.vy = [r.range(14, 20), r.range(24, 34), r.range(40, 56)][L] * k; p.a = [0.5, 0.75, 0.95][L] * r.range(0.8, 1);
      p.layer = L === 2 ? 'front' : 'back'; p.amp = r.range(5, 14) * k * p.depth; p.w = r.range(0.8, 1.6);
      p.spin = r.range(-1, 1); p.rot = r.range(0, TAU); p.tau = 0.5 + 0.5 * (1 - p.depth);
      p.x0 = enterX(p.size); p.x = p.x0; p.y = anywhere ? r.range(-10, G - 10) : r.range(-30, -8); p.wv = D * p.depth;
    }
    if (p.kind !== 'stream' && p.kind !== 'spray' && p.kind !== 'sand' && p.kind !== 'snow') p.wv = D * p.depth;
    this.particles.push(p);
  };

  /** keep a moving particle on screen horizontally: wrap with margin m (on x0 for the pendulum kinds) */
  function wrap(p, W, m, useX0) {
    var key = useX0 ? 'x0' : 'x', span = W + 2 * m;
    if (p[key] < -m) { p[key] += span; if (useX0) p.x += span; }
    else if (p[key] > W + m) { p[key] -= span; if (useX0) p.x -= span; }
  }

  Weather.prototype.update = function (dt) {
    dt = clamp(+dt || 0, 0, 0.1);
    this.time += dt;
    var r = this.rng, W = this.width, G = this._ground(), k = this.k;
    this.drift += (this._target() - this.drift) * M.min(1, dt / DRIFT_TAU);
    var D = this.drift;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i], t, lk, c;
      p.age += dt;
      if (p.dying) { p.fade -= dt * FADE_IN / FADE_OUT; if (p.fade <= 0) { this.particles.splice(i, 1); continue; } }
      else if (p.fade < FADE_IN) p.fade = M.min(FADE_IN, p.fade + dt);
      var fadeK = clamp(p.fade / FADE_IN, 0, 1), out = false;
      if (p.depth > 0) p.wv += (D * p.depth - p.wv) * M.min(1, dt / p.tau);   // each eases to its share of the drift
      var lean = clamp(p.wv / (150 * k), -1, 1);                               // −1…1: how hard it is being blown
      switch (p.kind) {
        case 'twinkle':
          var s = M.sin(p.age * p.w * TAU + p.ph);
          p.alpha = p.a * fadeK * (0.25 + 0.75 * s * s);
          break;
        case 'mist':
          p.x += (p.vx + p.wv) * dt;
          p.y = p.y0 + p.amp * M.sin(p.age * p.w + p.ph);
          p.alpha = p.a * fadeK * (0.7 + 0.3 * M.sin(p.age * p.w * 1.7 + p.ph));   // breathes
          wrap(p, W, p.size / 2, false);
          break;
        case 'glint':
          if (p.age < 0) { p.alpha = 0; break; }
          lk = p.age / p.life;
          p.alpha = fadeK * M.sin(M.PI * clamp(lk, 0, 1));
          p.rot += dt * 1.5;
          out = lk >= 1;
          break;
        case 'mote':                      // smoothed random walk, a slight sink, a slow shimmer; fades in and out
          if (r.chance(dt * 0.8)) { p.tx = r.range(-1, 1) * 9 * k; p.ty = r.range(-1, 1) * 6 * k + 2 * k; }
          p.vx += (p.tx - p.vx) * M.min(1, dt * 0.8); p.vy += (p.ty - p.vy) * M.min(1, dt * 0.8);
          p.x += (p.vx + p.wv) * dt; p.y += p.vy * dt;
          lk = p.age / p.life;
          c = M.sin(p.age * p.w * TAU + p.ph);
          p.alpha = p.a * fadeK * (0.45 + 0.55 * c * c) * clamp(M.min(lk / 0.15, (1 - lk) / 0.25), 0, 1);
          wrap(p, W, 20, false);
          out = lk >= 1 || p.y < -20 || p.y > G;
          break;
        case 'petal':                     // falling-leaf pendulum, carried and tilted by the wind
          t = p.age * p.w + p.ph;
          c = M.cos(t);
          p.x0 += (p.vx + p.wv) * dt;
          p.x = p.x0 + p.amp * (1 - 0.5 * M.abs(lean)) * M.sin(t);   // a hard wind flattens the swing
          p.y += p.vy * (0.3 + 0.95 * c * c) * dt;
          p.rot = 0.6 * c * (1 - 0.4 * M.abs(lean)) + 0.7 * lean;      // tilts along the swing, leans downwind
          p.flap = 0.25 + 0.75 * M.abs(c);
          p.alpha = p.a * fadeK;
          wrap(p, W, p.size + p.amp, true);
          out = p.y > G + 10;
          break;
        case 'leaf':                      // tumbling: wide rock + spin, falls fast; the wind carries it and spins it up
          t = p.age * p.w + p.ph;
          p.x0 += (p.vx + p.wv) * dt;
          p.x = p.x0 + p.amp * M.sin(t);
          p.y += p.vy * (0.7 + 0.4 * M.abs(M.cos(t))) * dt;
          p.rot += p.spin * (1 + 0.8 * M.abs(lean)) * dt;
          p.flap = 0.2 + 0.8 * M.abs(M.cos(p.rot * 0.8 + p.ph));
          p.alpha = p.a * fadeK;
          wrap(p, W, p.size + p.amp, true);
          out = p.y > G + 10;
          break;
        case 'stream':                    // nearly level in a wind, flutters, sinks slowly; in calm it drifts down
          t = p.age * p.w + p.ph;
          p.x += p.wv * dt;
          p.y0 += p.vy * (1.6 - M.abs(lean)) * dt;   // lifted by the wind, sinks faster in calm
          p.y = p.y0 + p.amp * M.sin(t);
          p.rot += p.spin * dt;
          p.flap = 0.25 + 0.75 * M.abs(M.sin(t * 1.3));
          lk = p.age / p.life;
          p.alpha = p.a * fadeK * clamp(M.min(lk / 0.1, (1 - lk) / 0.2), 0, 1);
          wrap(p, W, p.size, false);
          out = lk >= 1 || p.y > G + 10;
          break;
        case 'spray':                     // thrown up, falls back (its own little gravity), grows and fades, blown along
          if (p.age < 0) { p.alpha = 0; break; }
          p.vy += p.g * dt;
          p.x += (p.vx + p.wv) * dt; p.y += p.vy * dt;
          lk = p.age / p.life;
          p.size = p.s0 * (0.7 + 0.8 * lk);
          p.rot += 0.6 * dt;
          p.alpha = p.a * fadeK * M.sin(M.PI * clamp(lk, 0, 1));
          wrap(p, W, p.size, false);
          out = lk >= 1;
          break;
        case 'sand':                      // a low streak along the wind, flickering; fades as the gust dies
          p.x += p.wv * dt;
          p.y = p.y0 + p.amp * M.sin(p.age * p.w + p.ph);
          p.flipX = p.wv < 0; p.rot = 0;
          lk = p.age / p.life;
          p.alpha = p.a * fadeK * clamp(M.min(lk / 0.2, (1 - lk) / 0.3), 0, 1) * (0.4 + 0.6 * this._gust());
          wrap(p, W, p.size, false);
          out = lk >= 1;
          break;
        case 'snow':                      // fall + a gentle sway; the wind carries each layer at its depth
          t = p.age * p.w + p.ph;
          p.x0 += p.wv * dt;
          p.x = p.x0 + p.amp * M.sin(t);
          p.y += p.vy * dt;
          p.rot += p.spin * dt;
          p.alpha = p.a * fadeK;
          wrap(p, W, p.size + p.amp, true);
          out = p.y > G + 10;
          break;
      }
      p.alpha = clamp(p.alpha, 0, 1);
      if (out) this.particles.splice(i, 1);
    }
    this._topUp(false, 3);
  };

  PWT.Weather = Weather;
})(window.PWT = window.PWT || {});
