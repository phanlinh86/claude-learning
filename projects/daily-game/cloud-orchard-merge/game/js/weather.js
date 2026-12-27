/* Drizzle's Deep Orchard — DDO.Weather: ambient particles in logical screen px (DESIGN §4.3)
 *
 *   var wx = new DDO.Weather({ width: 960, height: 540, seed: 5 });
 *   wx.setLevel(zone, { instant: true });  // 0 orchard, 1 burrow, 2 cellar, 3 grotto (crossfade unless instant)
 *   wx.resize(w, h); wx.setGround(px);     // px = screen y where falling things land (default 0.97·h)
 *   wx.update(dt);
 *   wx.burst(kind, x, y, n);               // juice: 'petal' | 'leaf' | 'sparkle' | 'crumb' | 'puff' | 'star' | 'drop' | 'spore' | 'glow'
 *   draw wx.particles[] { sprite, x, y, size, rot, flipX, alpha, layer: 'back'|'front', flap? }
 *     sprite = 'p_<name>' asset key; size = drawn width in px; rot = radians, canvas convention (clockwise);
 *     flap (optional 0…1): how face-on a flat thing is → render scaleX = 0.35 + 0.65·flap (petals turning, butterfly wings).
 *
 * Motion models (all in px and s, scaled by k = min(W, H)/540):
 *  petal / leaf — the falling-leaf pendulum: the swing angle θ = θmax·sin(φ), φ += ω·dt; the body swings sideways
 *                 (x = x0 + A·sin φ) and sinks fastest at the bottom of the swing (vy ∝ 0.55 + 0.75·|cos φ|), tilting
 *                 with the swing (rot follows θ) and turning edge-on at the turns (flap = |cos φ|). A burst gives an
 *                 extra velocity that air drag (exp(−DRAG·dt)) bleeds away, so a burst puff blooms out then settles.
 *  crumb        — gravity (G_CRUMB), one small bounce on the ground (restitution 0.3), then it rests and fades.
 *  mote         — slow noise drift: an Ornstein–Uhlenbeck velocity (random kicks, damping) and a gentle shimmer.
 *  spore        — rises at a buoyant speed with a sine wobble and a pulsing glow (alpha 0.55…1).
 *  star         — fixed twinkle (sharp sin⁴ flash).   glow — slow breathing blob (lantern / mushroom light).
 *  butterfly    — flies a sine path (two frequencies) at a cruising speed, wings flap via `flap`, faces its heading.
 *  drop         — cellar drips: a bead grows at the ceiling, lets go, falls with gravity, vanishes at the ground.
 * Bounded: never more than CAP = 70 particles. Ambient counts total ≤ 50, so bursts have room; a burst that would
 * overflow first takes the room of the oldest ambient particles.
 */
(function (DDO) {
  'use strict';
  var M = Math, TAU = M.PI * 2;
  var CAP = 70, FADE_IN = 0.8, FADE_OUT = 1.2;
  var G_CRUMB = 420;     // px/s² (×k) crumbs: real gravity at this screen scale (≈ 1 cell ≈ 76 px → ≈ 5.5 u/s²) — heavy enough to read as dirt
  var G_DROP = 520;      // px/s² (×k) cellar drips fall a bit faster (water beads, compact)
  var DRAG = 2.2;        // 1/s   air drag on burst velocity of light things (petals, leaves, sparkles)
  var ZONES = [
    { key: 'orchard', counts: { petal: 18, leaf: 4, butterfly: 3, mote: 6 } },
    { key: 'burrow', counts: { crumb: 20, mote: 14, glow: 2 } },
    { key: 'cellar', counts: { mote: 28, glow: 4, drop: 2 } },
    { key: 'grotto', counts: { spore: 24, star: 16, glow: 4 } }
  ];
  var KINDS = ['glow', 'star', 'mote', 'petal', 'leaf', 'butterfly', 'crumb', 'drop', 'spore'];
  var BURSTS = ['petal', 'leaf', 'sparkle', 'crumb', 'puff', 'star', 'drop', 'spore', 'glow'];
  var SPRITES = ['p_petal', 'p_leaf', 'p_sparkle', 'p_puff', 'p_crumb', 'p_mote', 'p_spore', 'p_glow', 'p_drop', 'p_star', 'p_butterfly'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new DDO.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0; this.ground = null;
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }
  Weather.CAP = CAP;
  Weather.ZONES = ZONES;
  Weather.SPRITES = SPRITES;

  Weather.prototype.resize = function (w, h, quiet) {
    var oldW = this.width || w, oldH = this.height || h;
    this.width = M.max(1, w); this.height = M.max(1, h);
    this.k = clamp(M.min(this.width, this.height) / 540, 0.6, 1.8);
    if (quiet) return;
    var kx = this.width / oldW, ky = this.height / oldH;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; p.x *= kx; p.y *= ky; p.x0 *= kx; p.y0 *= ky;
    }
  };
  Weather.prototype.setGround = function (g) { this.ground = +g || null; };
  Weather.prototype._ground = function () { return this.ground !== null ? this.ground : this.height * 0.97; };

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(opts && opts.instant);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (p.burst) continue;
      if (instant) this.particles.splice(i, 1); else p.dying = true;
    }
    if (instant) this._topUp(true, 1e9);
  };

  Weather.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying && !p.burst) n++; }
    return n;
  };
  Weather.prototype._topUp = function (anywhere, maxNew) {
    var made = 0, counts = ZONES[this.zone].counts;
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = (counts[kind] || 0) - this._count(kind);
      for (var i = 0; i < need && made < maxNew && this.particles.length < CAP; i++) { this._spawn(kind, anywhere); made++; }
    }
  };

  Weather.prototype._base = function (kind) {
    var r = this.rng;
    return { kind: kind, sprite: 'p_' + kind, x: 0, y: 0, x0: 0, y0: 0, size: 10 * this.k, rot: 0, flipX: r.next() < 0.5,
      alpha: 0, a: 1, layer: 'back', vx: 0, vy: 0, bx: 0, by: 0, age: 0, life: 0, fade: 0, dying: false, burst: false,
      ph: r.range(0, TAU), w: 1, amp: 0, bounced: 0, rest: 0 };
  };

  Weather.prototype._spawn = function (kind, anywhere) {
    var r = this.rng, W = this.width, H = this.height, G = this._ground(), k = this.k, p = this._base(kind);
    p.fade = anywhere ? FADE_IN * 0.99 : 0;
    switch (kind) {
      case 'petal':
        p.size = r.range(10, 15) * k; p.x0 = r.range(-10, W + 10); p.x = p.x0;
        p.y = anywhere ? r.range(-20, G - 40) : r.range(-40, -12);
        p.vy = r.range(26, 36) * k; p.amp = r.range(14, 28) * k; p.w = r.range(1.5, 2.3); p.tilt = r.range(0.5, 0.9);
        p.a = r.range(0.75, 1); p.layer = r.next() < 0.3 ? 'front' : 'back';
        break;
      case 'leaf':
        p.size = r.range(13, 18) * k; p.x0 = r.range(-10, W + 10); p.x = p.x0;
        p.y = anywhere ? r.range(-20, G - 40) : r.range(-50, -15);
        p.vy = r.range(40, 55) * k; p.amp = r.range(18, 32) * k; p.w = r.range(1.6, 2.6); p.tilt = r.range(0.7, 1.1);
        p.a = r.range(0.8, 1); p.layer = r.next() < 0.25 ? 'front' : 'back';
        break;
      case 'butterfly':
        p.size = r.range(14, 19) * k; p.vx = (r.next() < 0.5 ? -1 : 1) * r.range(26, 42) * k;
        p.x = anywhere ? r.range(0, W) : (p.vx > 0 ? -p.size : W + p.size);
        p.y0 = r.range(H * 0.12, H * 0.6); p.y = p.y0; p.amp = r.range(14, 26) * k; p.w = r.range(0.6, 1.0);
        p.flapW = r.range(9, 13); p.a = 1; p.layer = r.next() < 0.35 ? 'front' : 'back';
        break;
      case 'mote':
        p.size = r.range(5, 9) * k; p.x = r.range(10, W - 10); p.y = r.range(H * 0.05, G * 0.9);
        p.a = r.range(0.35, 0.75); p.w = r.range(0.4, 0.9);
        p.life = r.range(8, 14); p.age = anywhere ? r.range(0, p.life * 0.7) : 0;
        if (this.zone === 2) {                               // cellar: motes gather in the lantern shafts at the sides
          var side = r.next() < 0.5 ? r.range(0.04, 0.26) : r.range(0.74, 0.96);
          p.x = side * W; p.a *= 1.2;
        }
        break;
      case 'crumb':
        p.size = r.range(5, 9) * k; p.x = r.next() < 0.5 ? r.range(0.02, 0.26) * W : r.range(0.74, 0.98) * W;
        p.y = anywhere ? r.range(0, G * 0.8) : r.range(-12, -4) * k; p.vy = anywhere ? r.range(0, 160) * k : r.range(0, 30) * k;
        p.vx = r.range(-8, 8) * k; p.rot = r.range(0, TAU); p.spin = r.range(-6, 6); p.a = r.range(0.75, 1);
        p.age = anywhere ? 0 : -r.range(0, 2.5);            // a trickle: they leave the roof one by one
        break;
      case 'glow':
        p.size = r.range(90, 150) * k; p.a = r.range(0.18, 0.32); p.w = r.range(0.25, 0.5);
        if (this.zone === 2) { p.x = (r.next() < 0.5 ? r.range(0.06, 0.2) : r.range(0.8, 0.94)) * W; p.y = r.range(0.25, 0.55) * H; }
        else if (this.zone === 3) { p.x = (r.next() < 0.5 ? r.range(0.04, 0.24) : r.range(0.76, 0.96)) * W; p.y = r.range(0.6, 0.9) * H; }
        else { p.x = r.range(0.05, 0.95) * W; p.y = r.range(0.1, 0.4) * H; p.size *= 0.7; }
        break;
      case 'drop':
        p.size = r.range(7, 10) * k; p.x = r.range(0.06, 0.94) * W; p.y0 = r.range(2, 18) * k; p.y = p.y0;
        p.life = r.range(1.2, 2.0); p.age = -r.range(0, anywhere ? 4 : 6);   // wait, then the bead grows for `life` s
        p.a = 0.85;
        break;
      case 'spore':
        p.size = r.range(6, 11) * k; p.x0 = r.range(0, W); p.x = p.x0;
        p.y = anywhere ? r.range(H * 0.1, G) : G + r.range(0, 30) * k;
        p.vy = -r.range(12, 26) * k; p.amp = r.range(6, 16) * k; p.w = r.range(0.5, 1.1); p.pw = r.range(1.2, 2.4);
        p.a = r.range(0.6, 1); p.layer = r.next() < 0.3 ? 'front' : 'back';
        break;
      case 'star':
        p.size = r.range(7, 13) * k; p.x = r.range(10, W - 10); p.y = r.range(6, H * 0.45);
        p.w = r.range(0.3, 0.8); p.a = r.range(0.6, 1); p.rot = r.range(0, 0.6);
        break;
    }
    this.particles.push(p);
    return p;
  };

  /** a juice burst at (x, y): petals / leaves / sparkles fly out and settle; crumbs fall; puffs swell and fade */
  Weather.prototype.burst = function (kind, x, y, n) {
    var r = this.rng, k = this.k;
    n = M.max(0, M.min(24, n === undefined ? 8 : n | 0));
    var made = [];
    for (var i = 0; i < n; i++) {
      if (this.particles.length >= CAP && !this._evict()) break;
      var p = this._base(BURSTS.indexOf(kind) >= 0 ? kind : 'sparkle');
      p.burst = true; p.fade = FADE_IN; p.x = p.x0 = x; p.y = p.y0 = y; p.layer = 'front'; p.a = 1;
      var ang = r.range(0, TAU), sp = r.range(60, 180) * k;
      p.bx = M.cos(ang) * sp; p.by = M.sin(ang) * sp - 60 * k;
      switch (p.kind) {
        case 'petal': case 'leaf':
          p.size = r.range(10, 16) * k; p.vy = r.range(26, 40) * k; p.amp = r.range(8, 18) * k; p.w = r.range(1.6, 2.4);
          p.tilt = 0.8; p.life = r.range(2.2, 3.2); break;
        case 'crumb':
          p.size = r.range(5, 9) * k; p.vx = M.cos(ang) * sp * 0.6; p.vy = -r.range(80, 200) * k; p.bx = p.by = 0;
          p.spin = r.range(-8, 8); p.life = 3; break;
        case 'puff':
          p.size = r.range(14, 22) * k; p.s0 = p.size; p.bx *= 0.35; p.by = -r.range(10, 40) * k; p.life = r.range(0.5, 0.8);
          p.a = 0.7; break;
        case 'drop':
          p.size = r.range(5, 8) * k; p.vx = M.cos(ang) * sp * 0.5; p.vy = -r.range(90, 180) * k; p.bx = p.by = 0;
          p.life = 0.9; break;
        case 'spore':
          p.size = r.range(6, 10) * k; p.vy = -r.range(20, 40) * k; p.amp = r.range(4, 10) * k; p.w = 1; p.pw = 2;
          p.life = r.range(1.2, 2); break;
        default:                                            // sparkle, star, glow
          p.sprite = 'p_' + (p.kind === 'star' || p.kind === 'glow' ? p.kind : 'sparkle');
          p.size = (p.kind === 'glow' ? r.range(30, 50) : r.range(8, 15)) * k; p.life = r.range(0.5, 0.9);
          p.spin = r.range(-4, 4);
      }
      this.particles.push(p);
      made.push(p);
    }
    return made.length;
  };
  /** make room for a burst: drop the oldest dying, else the oldest ambient particle */
  Weather.prototype._evict = function () {
    var best = -1, bestAge = -1, i;
    for (i = 0; i < this.particles.length; i++) if (this.particles[i].dying && this.particles[i].age > bestAge) { best = i; bestAge = this.particles[i].age; }
    if (best < 0) for (i = 0; i < this.particles.length; i++) if (!this.particles[i].burst && this.particles[i].age > bestAge) { best = i; bestAge = this.particles[i].age; }
    if (best < 0) for (i = 0; i < this.particles.length; i++) if (this.particles[i].age > bestAge) { best = i; bestAge = this.particles[i].age; }
    if (best < 0) return false;
    this.particles.splice(best, 1);
    return true;
  };

  Weather.prototype.update = function (dt) {
    dt = clamp(+dt || 0, 0, 0.1);
    if (dt <= 0) return;
    this.time += dt;
    var r = this.rng, W = this.width, H = this.height, G = this._ground(), k = this.k;
    var drag = M.exp(-DRAG * dt);
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i], out = false, s;
      p.age += dt;
      if (p.dying) { p.fade -= dt * FADE_IN / FADE_OUT; if (p.fade <= 0) { this.particles.splice(i, 1); continue; } }
      else if (p.fade < FADE_IN) p.fade = M.min(FADE_IN, p.fade + dt);
      var fadeK = clamp(p.fade / FADE_IN, 0, 1), a = p.a;
      // burst velocity, bled away by air drag (only the light kinds use bx/by)
      p.x0 += p.bx * dt; p.y += p.by * dt; p.bx *= drag; p.by *= drag;
      var model = p.burst && (p.kind === 'star' || p.kind === 'glow') ? 'sparkle' : p.kind;
      switch (model) {
        case 'petal': case 'leaf':
          p.ph += p.w * dt * TAU * 0.5;
          var cs = M.cos(p.ph);
          p.y += p.vy * (0.55 + 0.75 * M.abs(cs)) * dt;
          p.x = p.x0 + p.amp * M.sin(p.ph);
          p.rot = p.tilt * cs * (p.kind === 'leaf' ? 1.2 : 1) + (p.kind === 'leaf' ? 0.4 : 0);
          p.flap = 0.25 + 0.75 * M.abs(cs);
          if (p.y > G + p.size) out = true;
          break;
        case 'butterfly':
          p.x += p.vx * dt;
          p.y = p.y0 + p.amp * M.sin(p.age * p.w * TAU + p.ph) + p.amp * 0.3 * M.sin(p.age * p.w * 3.1 * TAU);
          p.flap = 0.15 + 0.85 * M.abs(M.sin(p.age * p.flapW * M.PI));
          p.flipX = p.vx < 0; p.rot = 0.15 * M.cos(p.age * p.w * TAU + p.ph) * (p.vx < 0 ? -1 : 1);
          if (p.x < -2 * p.size || p.x > W + 2 * p.size) out = true;
          break;
        case 'mote':
          p.vx += (r.next() - 0.5) * 60 * k * dt - p.vx * 0.8 * dt;
          p.vy += (r.next() - 0.5) * 60 * k * dt - p.vy * 0.8 * dt - 1.5 * k * dt;   // tiny buoyancy
          p.x += p.vx * dt; p.y += p.vy * dt;
          a *= (0.65 + 0.35 * M.sin(p.age * p.w * TAU + p.ph)) * clamp(M.min(p.age, p.life - p.age), 0, 1);
          if (p.age >= p.life || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) out = true;
          break;
        case 'crumb':
          if (p.age < 0) { a = 0; break; }
          if (p.rest > 0) { p.rest += dt; a *= clamp(1 - (p.rest - 0.4) / 0.6, 0, 1); if (p.rest > 1) out = true; break; }
          p.vy += G_CRUMB * k * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          if (p.y >= G && p.vy > 0) {
            p.y = G;
            if (p.bounced === 0) { p.vy = -p.vy * 0.3; p.vx *= 0.5; p.spin *= 0.5; p.bounced = 1; }
            else { p.vy = 0; p.vx = 0; p.rest = 0.0001; }
          }
          if (p.burst && p.age > p.life) out = true;
          break;
        case 'drop':
          if (p.age < 0) { a = 0; break; }
          if (!p.burst && p.age < p.life) { s = p.age / p.life; p.size = (3 + 6 * s) * k; a *= s; p.y = p.y0 + 3 * k * s; break; }
          p.vy += G_DROP * k * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y >= G || (p.burst && p.age > p.life)) out = true;
          break;
        case 'spore':
          p.y += p.vy * dt; p.ph += p.w * dt * TAU;
          p.x = p.x0 + p.amp * M.sin(p.ph);
          a *= 0.55 + 0.45 * M.sin(p.age * p.pw * TAU);
          if (p.y < -p.size || (p.burst && p.age > p.life)) out = true;
          break;
        case 'star':
          s = M.sin(p.age * p.w * TAU + p.ph); a *= 0.25 + 0.75 * s * s * s * s;
          break;
        case 'glow':
          a *= 0.75 + 0.25 * M.sin(p.age * p.w * TAU + p.ph);
          break;
        case 'puff':
          s = clamp(p.age / p.life, 0, 1); p.size = p.s0 * (1 + 1.2 * s); a *= 1 - s; p.x = p.x0;
          if (s >= 1) out = true;
          break;
        default:                                            // burst sparkle
          s = clamp(p.age / p.life, 0, 1); p.x = p.x0; p.rot += (p.spin || 0) * dt; a *= 1 - s * s;
          if (s >= 1) out = true;
      }
      if (p.burst && p.life && (p.kind === 'petal' || p.kind === 'leaf')) {
        a *= clamp((p.life - p.age) / 0.6, 0, 1);
        if (p.age > p.life) out = true;
      }
      // kinds that integrate x themselves keep x0 in step (resize scales x0)
      if (p.kind === 'butterfly' || p.kind === 'mote' || p.kind === 'crumb' || p.kind === 'drop') p.x0 = p.x;
      if (out) { this.particles.splice(i, 1); continue; }
      p.alpha = clamp(a * fadeK, 0, 1);
    }
    this._topUp(false, 4);
  };

  DDO.Weather = Weather;
})(window.DDO = window.DDO || {});
