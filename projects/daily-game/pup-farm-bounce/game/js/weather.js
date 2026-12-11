/* Cogsy's Firefly Farm — CFF.Weather: ambient biome particles in logical screen px (DESIGN §5)
 *
 *   var wx = new CFF.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true });   // 0 orchard, 1 meadow, 2 patch, 3 pond (crossfades unless instant)
 *   wx.resize(w, h);  wx.setGround(groundPx); // groundPx = screen y of world y 0 (default 0.93·h)
 *   wx.update(dt);
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', flap?}
 *     sprite = 'p_<file>' (assets/default/particles/<file>.svg), all square; size = drawn width in px; rot = radians,
 *     canvas convention (clockwise); layer 'back' = behind the blocks, 'front' = over everything (except the HUD).
 *     flap (optional, 0…1) = how "face-on" a flat thing is right now: render squashes it horizontally
 *     (scaleX = 0.35 + 0.65·flap) so petals/leaves/seeds turn edge-on as they swing and tumble.
 *
 * Motion echoes each biome's gravity (fall speeds scale with sqrt(ZONE_G), like a terminal velocity would):
 *  orchard (1 g):    blossom petals — a falling-leaf pendulum: sideways sine swing, falling fastest at the bottom of
 *                    the swing and almost hanging at its ends, tilted along the swing, edge-on at the turn; plus sun
 *                    motes (near-neutral buoyancy: a slow smoothed random walk, gentle sin² shimmer) and a few glints.
 *  meadow (0.6 g):   dandelion seeds — a slow terminal fall under a gusty breeze; the breeze's updrafts beat the
 *                    fall, so seeds rise and sink and drift sideways (light: velocity relaxes to the wind in ≈ 0.6 s);
 *                    plus a few motes.
 *  patch (1.3 g):    autumn leaves — heavier: a faster fall with a wide sideways rock and a tumbling spin (flap follows
 *                    the tumble); plus the first stars twinkling at dusk.
 *  pond (0.45 g):    fireflies wander (smoothed random walk) and blink (short bright flashes), stars twinkle, and low
 *                    mist banks drift and breathe over the water.
 * setLevel crossfades: the old biome's particles fade out (≈ 1.2 s) while the new ones fade in.
 * Bounded: never more than CAP = 90 particles (the dying ones count, new ones wait for room).
 * Sizes scale with the screen (k = min(W, H)/540).
 */
(function (CFF) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 90, FADE_IN = 0.8, FADE_OUT = 1.2;
  var ZONE_G = [1, 0.6, 1.3, 0.45];

  var ZONES = [
    { key: 'orchard', counts: { petal: 16, mote: 14, glint: 3 } },
    { key: 'meadow', counts: { seed: 24, mote: 8 } },
    { key: 'patch', counts: { leaf: 16, twinkle: 16 } },
    { key: 'pond', counts: { firefly: 16, twinkle: 24, mist: 7 } }
  ];
  var KINDS = ['twinkle', 'mist', 'glint', 'mote', 'firefly', 'petal', 'seed', 'leaf'];
  var SPRITE = { twinkle: 'p_twinkle', mist: 'p_mist', glint: 'p_sparkle', mote: 'p_mote', firefly: 'p_firefly',
    petal: 'p_petal', seed: 'p_seed', leaf: 'p_leaf' };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new CFF.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0; this.ground = null;
    this.wind = 0; this.windPh = this.rng.range(0, TAU);
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }
  Weather.CAP = CAP;
  Weather.ZONES = ZONES;
  Weather.SPRITES = ['p_petal', 'p_seed', 'p_leaf', 'p_firefly', 'p_twinkle', 'p_mist', 'p_mote', 'p_sparkle'];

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

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      if (instant) this.particles.splice(i, 1); else this.particles[i].dying = true;
    }
    if (instant) this._topUp(true, 1e9);
  };

  Weather.prototype._want = function (kind) { return M.round((ZONES[this.zone].counts[kind] || 0) * this.areaK); };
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

  /** the meadow/orchard breeze (px/s, + = to the right): a slow sum of sines = gusts that come and go */
  Weather.prototype._breeze = function (t) {
    var k = this.k;
    return k * (16 + 10 * M.sin(t * 0.21 + this.windPh) + 6 * M.sin(t * 0.67 + 1.3 * this.windPh));
  };
  /** updraft (px/s, + = up) at x: rolling thermals travelling with the breeze */
  Weather.prototype._updraft = function (x, t) {
    var k = this.k;
    return k * (16 * M.sin(t * 0.55 - x * 0.006 / k + this.windPh) + 7 * M.sin(t * 1.3 + x * 0.013 / k));
  };

  Weather.prototype._spawn = function (kind, anywhere) {
    var r = this.rng, W = this.width, G = this._ground(), k = this.k, gk = M.sqrt(ZONE_G[this.zone]);
    var p = { kind: kind, sprite: SPRITE[kind], x: 0, y: 0, x0: 0, y0: 0, size: 10 * k, rot: 0, flipX: r.chance(0.5),
      alpha: 0, a: 1, layer: 'back', vx: 0, vy: 0, age: 0, fade: anywhere ? FADE_IN * 0.99 : 0, dying: false,
      ph: r.range(0, TAU), w: 1, life: 0 };
    if (kind === 'twinkle') {             // fixed stars in the upper sky
      p.x = r.range(10, W - 10); p.y = r.range(8, G * 0.55); p.size = r.range(7, 14) * k;
      p.w = r.range(0.4, 1.2); p.a = r.range(0.5, 1); p.rot = r.range(0, 0.6);
    } else if (kind === 'mist') {         // low banks over the pond, wide, slow, faint
      p.size = r.range(150, 280) * k; p.x = r.range(-p.size / 2, W + p.size / 2); p.y0 = r.range(G * 0.8, G - 8 * k);
      p.y = p.y0; p.vx = (r.chance(0.5) ? 1 : -1) * r.range(5, 12) * k; p.a = r.range(0.14, 0.3); p.w = r.range(0.15, 0.3);
      p.amp = r.range(2, 5) * k;
    } else if (kind === 'glint') {        // a short sun glint in the orchard's upper air
      p.x = r.range(20, W - 20); p.y = r.range(G * 0.1, G * 0.6); p.size = r.range(10, 16) * k;
      p.life = r.range(0.5, 0.9); p.age = anywhere ? -r.range(0, 3) : -r.range(0.5, 3);   // a wait, then the flash
    } else if (kind === 'mote') {         // sun motes: tiny, near-neutral buoyancy
      p.x = r.range(10, W - 10); p.y = r.range(G * 0.1, G * 0.85); p.size = r.range(5, 9) * k;
      p.w = r.range(0.3, 0.8); p.a = r.range(0.35, 0.75); p.tx = 0; p.ty = 0;
      p.life = r.range(8, 14); p.age = anywhere ? r.range(0, p.life * 0.7) : 0;
    } else if (kind === 'firefly') {      // over the reeds and the water
      p.x = r.range(20, W - 20); p.y = r.range(G * 0.4, G - 15 * k); p.size = r.range(9, 14) * k;
      p.w = r.range(0.5, 0.9); p.layer = r.chance(0.35) ? 'front' : 'back'; p.tx = 0; p.ty = 0;
    } else if (kind === 'petal') {        // pendulum flutter
      p.x0 = r.range(-20, W + 20); p.y = anywhere ? r.range(-20, G - 30) : r.range(-40, -10); p.size = r.range(11, 16) * k;
      p.vy = r.range(24, 34) * k * gk; p.vx = r.range(5, 14) * k; p.amp = r.range(16, 30) * k; p.w = r.range(1.6, 2.4);
      p.a = r.range(0.75, 1); p.layer = r.chance(0.3) ? 'front' : 'back'; p.x = p.x0;
    } else if (kind === 'seed') {         // dandelion parachutes in the breeze
      var wb = this._breeze(this.time);
      if (anywhere) { p.x = r.range(0, W); p.y = r.range(G * 0.05, G * 0.9); }
      else if (r.chance(0.7)) { p.x = wb >= 0 ? -15 * k : W + 15 * k; p.y = r.range(G * 0.1, G * 0.85); }
      else { p.x = r.range(0, W); p.y = r.chance(0.5) ? -15 * k : G + 5 * k; }
      p.size = r.range(12, 18) * k; p.fall = r.range(10, 16) * k * gk; p.vx = wb; p.vy = p.fall;
      p.a = r.range(0.7, 0.95); p.layer = r.chance(0.25) ? 'front' : 'back'; p.wk = r.range(0.75, 1.15);
    } else if (kind === 'leaf') {         // heavy tumbling leaves
      p.x0 = r.range(-30, W + 10); p.y = anywhere ? r.range(-20, G - 30) : r.range(-50, -15); p.size = r.range(13, 19) * k;
      p.vy = r.range(50, 70) * k * gk; p.vx = r.range(10, 28) * k; p.amp = r.range(18, 36) * k; p.w = r.range(1.8, 3.0);
      p.spin = (r.chance(0.5) ? 1 : -1) * r.range(2.5, 5.5); p.rot = r.range(0, TAU);
      p.a = r.range(0.8, 1); p.layer = r.chance(0.3) ? 'front' : 'back'; p.x = p.x0;
    }
    this.particles.push(p);
  };

  Weather.prototype.update = function (dt) {
    dt = clamp(+dt || 0, 0, 0.1);
    this.time += dt;
    var r = this.rng, W = this.width, G = this._ground(), k = this.k;
    this.wind = this._breeze(this.time);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i], t, lk, c;
      p.age += dt;
      if (p.dying) { p.fade -= dt * FADE_IN / FADE_OUT; if (p.fade <= 0) { this.particles.splice(i, 1); continue; } }
      else if (p.fade < FADE_IN) p.fade = M.min(FADE_IN, p.fade + dt);
      var fadeK = clamp(p.fade / FADE_IN, 0, 1), out = false;
      switch (p.kind) {
        case 'twinkle':
          var s = M.sin(p.age * p.w * TAU + p.ph);
          p.alpha = p.a * fadeK * (0.25 + 0.75 * s * s);
          break;
        case 'mist':
          p.x += p.vx * dt;
          p.y = p.y0 + p.amp * M.sin(p.age * p.w + p.ph);
          p.alpha = p.a * fadeK * (0.7 + 0.3 * M.sin(p.age * p.w * 1.7 + p.ph));   // breathes
          if (p.vx > 0 && p.x - p.size / 2 > W) p.x = -p.size / 2;
          if (p.vx < 0 && p.x + p.size / 2 < 0) p.x = W + p.size / 2;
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
          p.vx += (p.tx + 0.3 * this.wind - p.vx) * M.min(1, dt * 0.8); p.vy += (p.ty - p.vy) * M.min(1, dt * 0.8);
          p.x += p.vx * dt; p.y += p.vy * dt;
          lk = p.age / p.life;
          c = M.sin(p.age * p.w * TAU + p.ph);
          p.alpha = p.a * fadeK * (0.45 + 0.55 * c * c) * clamp(M.min(lk / 0.15, (1 - lk) / 0.25), 0, 1);
          out = lk >= 1 || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > G;
          break;
        case 'firefly':
          if (r.chance(dt * 1.2)) { p.tx = r.range(-1, 1) * 28 * k; p.ty = r.range(-1, 1) * 16 * k; }
          p.vx += (p.tx - p.vx) * M.min(1, dt * 1.5); p.vy += (p.ty - p.vy) * M.min(1, dt * 1.5);  // smoothed random walk
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.x < 10) p.tx = M.abs(p.tx) + 5; if (p.x > W - 10) p.tx = -M.abs(p.tx) - 5;
          if (p.y < G * 0.35) p.ty = M.abs(p.ty) + 5; if (p.y > G - 12 * k) p.ty = -M.abs(p.ty) - 5;
          p.flipX = p.vx < 0;
          var bl = M.max(0, M.sin(p.age * p.w * TAU + p.ph)), fl = bl * bl * bl * bl;   // short bright flashes
          p.alpha = fadeK * (0.12 + 0.88 * fl);
          break;
        case 'petal':                     // falling-leaf pendulum
          t = p.age * p.w + p.ph;
          c = M.cos(t);
          p.x0 += p.vx * dt;
          p.x = p.x0 + p.amp * M.sin(t);
          p.y += p.vy * (0.3 + 0.95 * c * c) * dt;   // fastest at the bottom of the swing, hangs at the ends
          p.rot = 0.6 * c;                             // tilts along the swing
          p.flap = 0.25 + 0.75 * M.abs(c);             // edge-on at the turn
          p.alpha = p.a * fadeK;
          out = p.y > G + 10 || p.x > W + 50;
          break;
        case 'seed':                      // light: velocity relaxes to (wind, fall − updraft) in ≈ 0.6 s
          var ux = this.wind * p.wk, uy = p.fall - this._updraft(p.x, this.time);
          p.vx += (ux - p.vx) * M.min(1, dt / 0.6); p.vy += (uy - p.vy) * M.min(1, dt / 0.6);
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.rot = clamp(p.vx / (60 * k), -0.5, 0.5) + 0.08 * M.sin(p.age * 2.2 + p.ph);   // leans into the wind
          p.flap = 0.8 + 0.2 * M.sin(p.age * 1.7 + p.ph);
          p.alpha = p.a * fadeK;
          out = p.x < -40 * k || p.x > W + 40 * k || p.y > G + 10 || p.y < -40 * k;
          break;
        case 'leaf':                      // tumbling: wide rock + spin, falls fast
          t = p.age * p.w + p.ph;
          p.x0 += p.vx * dt;
          p.x = p.x0 + p.amp * M.sin(t);
          p.y += p.vy * (0.7 + 0.4 * M.abs(M.cos(t))) * dt;
          p.rot += p.spin * dt;
          p.flap = 0.2 + 0.8 * M.abs(M.cos(p.rot * 0.8 + p.ph));   // foreshortened as it tumbles
          p.alpha = p.a * fadeK;
          out = p.y > G + 10 || p.x > W + 50;
          break;
      }
      p.alpha = clamp(p.alpha, 0, 1);
      if (out) this.particles.splice(i, 1);
    }
    this._topUp(false, 3);
  };

  CFF.Weather = Weather;
})(window.CFF = window.CFF || {});
