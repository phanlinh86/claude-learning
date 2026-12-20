/* Mochi's Snowy Kitchen — MK.Weather: ambient particles per time of day + bursts (DESIGN §5.2)
 *
 *   var wx = new MK.Weather({ width: 960, height: 540, seed: 1 });
 *   wx.setLevel(zone, { instant: true });             // 0 dawn·Breakfast, 1 noon·Baking, 2 sunset·Teatime, 3 night·Midnight
 *   wx.resize(w, h);
 *   wx.update(dt, world.speed);                        // scrollSpeed px/s: ambient particles drift left with it
 *   wx.burst('bit_0', x, y, 10, { speed, life, size, gravity, spread, up, spin, layer, angle, drag, scroll });
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front'} — x, y are SCREEN coords;
 *   rotate(rot) then scale(flipX ? −1 : 1, 1). `wisp` is 64×32: draw it size × size/2 (all others size × size).
 *   wx.ambient {tint (css rgba or null)}
 *
 * Layers: 'back' particles are OUTSIDE the kitchen — the renderer draws them behind the back wall (mid.svg), so they
 * only show through the windows. They are FALLING SNOW in three depth layers (far = small, faint, slow, less parallax;
 * near = bigger, brighter, faster), with a gentle sideways sway and a slight per-zone wind: dawn light snow, noon
 * steady snow, sunset big lazy flakes, night gentle snow + twinkling `star`s high up. Sprites: `petal` (a small
 * soft snowflake, it spins slowly) and `drop` (a soft snow dot).
 * 'front' particles float inside the kitchen in front of everything, sparse, small, alpha ≤ 0.4, never
 * snowflake-tinted: dawn/noon warm flour `mote`s drifting, sunset rising steam `wisp`s (rise, expand, fade), night a
 * few tiny `sparkle`s. Ambient sprites: petal, drop, star, mote, wisp, sparkle. Bursts use whatever they are given
 * (render.js: bit_0..2, puff, sparkle, star, glow, ember).
 * Depth: each ambient particle also drifts left by depth × scrollSpeed (stars 0.02, snow 0.06/0.10/0.15 by layer,
 * inside motes / steam / sparkles 1.0 — they hang in the kitchen air). Bursts are screen-space and by default stay
 * where they were made (opts.scroll = share of the scroll they follow). Total count is always < 140.
 */
(function (MK) {
  'use strict';
  var M = Math;

  var CAP = 139;              // hard cap (DESIGN: < 140)
  var FRONT_ALPHA = 0.4;      // front-layer alpha ceiling (DESIGN §5.2)
  var DEPTH = { star: 0.02, front: 1.0 };

  // snow depth layers: far / mid / near
  var SNOW = {
    depth: [0.06, 0.10, 0.15],    // share of the scroll (parallax): far snow barely moves with the kitchen
    k:     [0.6, 0.8, 1.0],       // × fall speed, wind and sway
    alpha: [0.38, 0.58, 0.85],    // × base alpha
    dot:   [4, 6, 8],             // px (×u) `drop` sizes
    flake: [7, 10, 13]            // px (×u) `petal` sizes
  };

  // counts at 960×540 (scaled gently with screen area, ×0.85…×1.35). Snow: `petal` = flakes, `drop` = dots.
  // wind (px/s, −: leftward), fall (× fall speed), flakeK (× flake size), sway (× sway amplitude) per zone.
  var ZONES = [
    { key: 'dawn',   petal: 10, drop: 20, star: 0,  mote: 8, steam: 0, sparkle: 0, wind: -8,  fall: 0.9,  flakeK: 1.0, sway: 1.0,
      tint: 'rgba(255,170,175,0.05)' },   // light snow in the pink morning; warm pink cast
    { key: 'noon',   petal: 14, drop: 38, star: 0,  mote: 7, steam: 0, sparkle: 0, wind: -16, fall: 1.15, flakeK: 1.0, sway: 0.8,
      tint: 'rgba(236,242,255,0.03)' },   // steady snow under a bright sky; near-neutral
    { key: 'sunset', petal: 16, drop: 8,  star: 0,  mote: 0, steam: 5, sparkle: 0, wind: -5,  fall: 0.55, flakeK: 1.5, sway: 1.4,
      tint: 'rgba(255,140,60,0.07)' },    // big lazy flakes in the orange light; teatime steam inside
    { key: 'night',  petal: 6,  drop: 16, star: 20, mote: 0, steam: 0, sparkle: 6, wind: -4,  fall: 0.7,  flakeK: 1.0, sway: 1.0,
      tint: 'rgba(40,60,165,0.08)' }      // gentle snow + stars; cool blue night
  ];
  var KINDS = ['petal', 'drop', 'star', 'mote', 'steam', 'sparkle'];
  var LAYER = { petal: 'back', drop: 'back', star: 'back', mote: 'front', steam: 'front', sparkle: 'front' };
  var SPRITE = { petal: 'petal', drop: 'drop', star: 'star', mote: 'mote', steam: 'wisp', sparkle: 'sparkle' };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Particle(o) {
    this.kind = o.kind; this.sprite = o.sprite; this.layer = o.layer || 'back';
    this.x = o.x; this.y = o.y; this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.size = o.size || 8; this.rot = o.rot || 0; this.spin = o.spin || 0; this.flipX = !!o.flipX;
    this.base = o.base === undefined ? 1 : o.base; this.alpha = 0;
    this.ph = o.ph || 0; this.sw = o.sw || 0; this.swAmp = o.swAmp || 0; this.tw = o.tw || 0;
    this.g = o.g || 0; this.drag = o.drag || 0; this.depth = o.depth === undefined ? SNOW.depth[1] : o.depth;
    this.life = o.life || 0; this.age = 0; this.dying = false; this.fade = 1;
    this.fadeIn = o.fadeIn === undefined ? 0.8 : o.fadeIn;
    this.scroll = o.scroll || 0;
    this.y0 = o.y0 === undefined ? 0 : o.y0; this.y1 = o.y1 === undefined ? 0 : o.y1;   // band for stars / motes / steam
    this.mode = o.mode || null;                    // 'snow' | 'steam' | null (generic drift + sway)
    this.L = o.L === undefined ? 1 : o.L;          // snow depth layer 0 far … 2 near
    this.size0 = this.size; this.cyc = o.cyc || 0; // steam: start size, age within its current puff
  }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new MK.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0; this.time = 0;
    this.ambient = { tint: null };
    this._fillT = 0;
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }

  Weather.prototype.resize = function (w, h, quiet) {
    var oldW = this.width, oldH = this.height;
    this.width = w; this.height = h;
    var L = MK.World && MK.World.computeLayout ? MK.World.computeLayout(w, h)
      : { unit: M.min(w / 9.6, h / 5.4), ceilY: 0.53 * h - 1.45 * M.min(w / 9.6, h / 5.4), floorY: 0.53 * h + 1.45 * M.min(w / 9.6, h / 5.4) };
    this.unit = L.unit; this.ceilY = L.ceilY; this.floorY = L.floorY;
    // the window band of mid.svg (y 170–330 of 540, drawn at scale H/540), widened a little
    this.winY0 = 0.24 * h; this.winY1 = 0.66 * h;
    this.areaK = clamp(M.sqrt((w * h) / (960 * 540)), 0.85, 1.35);
    if (quiet) return;
    var kx = oldW ? w / oldW : 1, ky = oldH ? h / oldH : 1;   // keep everything at the same relative screen place
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      p.x *= kx; p.y *= ky; p.y0 *= ky; p.y1 *= ky; if (p.yb !== undefined) p.yb *= ky;
      if (p.kind !== 'burst') this._band(p);
    }
    this._trim(); this._topUp(true);
  };

  Weather.prototype.setLevel = function (zone, opts) {
    this.zone = ((zone | 0) % 4 + 4) % 4;
    var Z = ZONES[this.zone], instant = opts && opts.instant;
    this.ambient.tint = Z.tint;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (p.kind === 'burst') continue;
      if (instant) this.particles.splice(i, 1); else p.dying = true;
    }
    this._topUp(true, !!instant);
  };

  Weather.prototype._want = function (kind) { return M.round((ZONES[this.zone][kind] || 0) * this.areaK); };
  Weather.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying) n++; }
    return n;
  };
  /** Drop extra ambient particles (e.g. after a resize to a smaller screen). */
  Weather.prototype._trim = function () {
    for (var k = 0; k < KINDS.length; k++) {
      var extra = this._count(KINDS[k]) - this._want(KINDS[k]);
      for (var i = this.particles.length - 1; i >= 0 && extra > 0; i--) {
        var p = this.particles[i];
        if (p.kind === KINDS[k] && !p.dying) { p.dying = true; extra--; }
      }
    }
  };
  Weather.prototype._topUp = function (anywhere, instant) {
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && this.particles.length < CAP - 2; i++) this._spawn(kind, anywhere, instant);
    }
  };
  /** Bands: stars high in the windows; motes, steam and inside sparkles in the kitchen air between shelf and counter.
   *  Snow falls through the whole height (only the window holes show it). */
  Weather.prototype._bandFor = function (kind) {
    var H = this.height, u = this.unit, a = this.winY0, b = this.winY1, h = b - a;
    if (kind === 'star') return [a - 0.1 * H, a + 0.45 * h];
    if (kind === 'mote' || kind === 'sparkle' || kind === 'steam') return [this.ceilY + 0.25 * u, this.floorY - 0.25 * u];
    return null;
  };
  Weather.prototype._band = function (p) {
    var b = this._bandFor(p.kind);
    if (!b) return;
    p.y0 = b[0]; p.y1 = b[1];
    if (p.y < b[0] || p.y > b[1]) p.y = this.rng.range(b[0], b[1]);
    if (p.mode === 'steam') { p.yb = clamp(p.yb, b[0], b[1]); this._steamPose(p); }
  };

  Weather.prototype._spawn = function (kind, anywhere, instant) {
    var r = this.rng, W = this.width, H = this.height, u = this.unit / 100, Z = ZONES[this.zone], o;
    var x = anywhere ? r.range(0, W) : W + r.range(10, 60) * u, y = r.range(0, H);
    var band = this._bandFor(kind);
    if (band) y = r.range(band[0], band[1]);
    switch (kind) {
      case 'petal':    // outside: a soft snowflake — falls, sways side to side, spins slowly
      case 'drop': {   // outside: a soft snow dot — same motion, no spin
        var L = r.int(3), k = SNOW.k[L], flake = kind === 'petal';
        if (!anywhere && r.chance(0.7)) { y = -r.range(5, 30) * u; x = r.range(0, W * 1.2); }
        o = { mode: 'snow', L: L, depth: SNOW.depth[L],
          size: (flake ? SNOW.flake[L] * Z.flakeK : SNOW.dot[L]) * r.range(0.85, 1.15) * u,
          vx: (Z.wind + r.range(-3, 3)) * k * u,
          vy: (flake ? r.range(26, 38) : r.range(34, 50)) * Z.fall * k * u,
          sw: r.range(0.9, 1.8) * (flake ? 0.8 : 1), swAmp: r.range(6, 14) * Z.sway * k * u, ph: r.range(0, 6.28),
          base: SNOW.alpha[L] * r.range(0.85, 1.1), fadeIn: 0.6,
          rot: flake ? r.range(0, 6.28) : 0, spin: flake ? r.range(0.3, 0.9) * (r.chance(0.5) ? 1 : -1) : 0, flipX: r.chance(0.5) };
        break;
      }
      case 'star':     // night outside: twinkling stars high in the windows
        o = { size: r.range(4, 9) * u, tw: r.range(1.0, 3.0), ph: r.range(0, 6.28), base: r.range(0.45, 0.95), rot: r.range(0, 1.2),
          depth: DEPTH.star };
        break;
      case 'mote':     // dawn/noon inside: warm flour motes hanging in the window light (front, faint, tiny)
        o = { size: r.range(4, 8) * u, vx: -r.range(1, 5) * u, vy: r.range(-3, 3) * u, sw: r.range(0.3, 0.7), swAmp: r.range(5, 12) * u,
          ph: r.range(0, 6.28), base: r.range(0.16, FRONT_ALPHA), tw: r.range(0.5, 1.2), depth: DEPTH.front };
        break;
      case 'steam':    // sunset inside: a teatime steam wisp — rises from the counter, expands, fades, then a new puff
        o = { mode: 'steam', size: r.range(22, 30) * u, vx: -r.range(1, 4) * u, vy: -r.range(18, 30) * u, sw: r.range(0.6, 1.1),
          swAmp: r.range(4, 9) * u, ph: r.range(0, 6.28), base: r.range(0.22, 0.36), life: r.range(3.2, 4.8), depth: DEPTH.front,
          flipX: r.chance(0.5), fadeIn: 0.001 };
        o.cyc = anywhere ? r.range(0, o.life) : 0;
        break;
      case 'sparkle':  // night inside: a few tiny icy sparkles (front, faint)
        o = { size: r.range(3, 5) * u, vx: -r.range(1, 4) * u, vy: -r.range(1, 3) * u, tw: r.range(1.2, 2.4), ph: r.range(0, 6.28),
          base: r.range(0.15, 0.35), rot: r.range(0, 1.5), depth: DEPTH.front };
        break;
    }
    o.kind = kind; o.sprite = SPRITE[kind]; o.x = x; o.y = y; o.layer = LAYER[kind];
    if (band) { o.y0 = band[0]; o.y1 = band[1]; }
    if (instant) o.fadeIn = 0.001;
    var p = new Particle(o);
    if (p.mode === 'steam') this._steamStart(p, p.cyc);
    this.particles.push(p);
    return p;
  };
  /** A new steam puff starts low in the kitchen air (above the counter) and is `cyc` s into its rise. */
  Weather.prototype._steamStart = function (p, cyc) {
    var span = p.y1 - p.y0;
    p.cyc = cyc || 0;
    p.yb = p.y1 - this.rng.range(0, 0.25) * span;          // where this puff starts rising
    this._steamPose(p);
  };
  /** Steam pose from its age in the puff: rises at vy, sways, grows to 2.2× and fades in then out (sin). The size is
   *  quantized to 4 px steps so the renderer's sprite cache stays small. */
  Weather.prototype._steamPose = function (p) {
    var k = clamp(p.cyc / p.life, 0, 1);
    p.y = M.max(p.y0, p.yb + p.vy * p.cyc);
    p.size = M.max(4, M.round(p.size0 * (1 + 1.2 * k) / 4) * 4);
    p.puff = M.sin(M.PI * k);                              // 0 → 1 → 0 over the puff
  };

  /** Screen-space burst at (x, y). opts: {speed, life, size, gravity, spread, up, spin, layer, angle, drag, scroll}. */
  Weather.prototype.burst = function (sprite, x, y, n, opts) {
    opts = opts || {};
    var r = this.rng, u = this.unit / 100;
    var reserve = 0;                                    // bursts never starve the ambient set
    for (var k = 0; k < KINDS.length; k++) reserve += M.max(0, this._want(KINDS[k]) - this._count(KINDS[k]));
    var room = M.max(0, CAP - 2 - reserve - this.particles.length);
    n = M.min(n | 0, room);
    var speed = (opts.speed === undefined ? 160 : opts.speed) * u, life = opts.life === undefined ? 0.7 : opts.life;
    var size = (opts.size === undefined ? 12 : opts.size) * u, gr = (opts.gravity === undefined ? 300 : opts.gravity) * u;
    var spread = opts.spread === undefined ? M.PI * 2 : opts.spread;
    var spin = opts.spin === undefined ? 3 : opts.spin;
    var dir = opts.up ? -M.PI / 2 : (opts.angle || 0);
    if (opts.up && opts.spread === undefined) spread = M.PI * 0.9;
    for (var i = 0; i < n; i++) {
      var a = dir + r.range(-spread / 2, spread / 2), v = speed * r.range(0.45, 1);
      this.particles.push(new Particle({ kind: 'burst', sprite: sprite, layer: opts.layer || 'front',
        x: x + r.range(-3, 3) * u, y: y + r.range(-3, 3) * u, vx: M.cos(a) * v, vy: M.sin(a) * v,
        size: size * r.range(0.7, 1.25), rot: r.range(0, 6.28), spin: r.range(-spin, spin), flipX: r.chance(0.5),
        g: gr, drag: opts.drag === undefined ? 1.6 : opts.drag, life: life * r.range(0.75, 1.15), base: 1, fadeIn: 0.001,
        scroll: opts.scroll || 0 }));
    }
    return n;
  };

  Weather.prototype.update = function (dt, scrollSpeed) {
    if (!(dt > 0)) return;
    dt = M.min(dt, 0.1);
    this.time += dt;
    var W = this.width, H = this.height, u = this.unit / 100;
    var scroll = typeof scrollSpeed === 'number' && isFinite(scrollSpeed) ? scrollSpeed : 0;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.age += dt;
      var kill = false;
      if (p.kind === 'burst') {
        var k = M.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.g * dt;
        p.x += (p.vx - p.scroll * scroll) * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
        var lf = p.age / p.life;
        p.alpha = clamp(lf < 0.65 ? 1 : 1 - (lf - 0.65) / 0.35, 0, 1);
        if (lf >= 1) kill = true;
      } else {
        // ambient: own drift + sway + depth share of the scroll
        p.ph += p.sw * dt;
        var a = p.base;
        if (p.mode === 'snow') {
          // falling snow: steady fall, wind drift + a gentle side-to-side sway (velocity swAmp·sw·cos ph), slow spin
          p.x += (p.vx + M.cos(p.ph) * p.swAmp * p.sw - p.depth * scroll) * dt;
          p.y += p.vy * dt;
          p.rot += p.spin * dt;
        } else if (p.mode === 'steam') {
          // a steam wisp: rises, sways a little, grows and fades; when the puff is over a new one starts elsewhere
          p.cyc += dt;
          if (p.cyc >= p.life) { this._steamStart(p, 0); p.x = this.rng.range(0, W); }
          p.x += (p.vx + M.cos(p.ph) * p.swAmp * p.sw - p.depth * scroll) * dt;
          this._steamPose(p);
          a = p.base * p.puff;
        } else {
          p.x += (p.vx + M.cos(p.ph) * p.swAmp * p.sw - p.depth * scroll) * dt;
          p.y += p.vy * dt;
          p.rot += p.spin * dt;
        }
        if (p.tw) a = p.base * (0.4 + 0.6 * (0.5 + 0.5 * M.sin(this.time * p.tw * 2 + p.ph)));
        var fin = clamp(p.age / p.fadeIn, 0, 1);
        if (p.dying) { p.fade -= dt / 0.9; if (p.fade <= 0) kill = true; }
        p.alpha = clamp(a * fin * clamp(p.fade, 0, 1), 0, 1);
        if (p.layer === 'front' && p.alpha > FRONT_ALPHA) p.alpha = FRONT_ALPHA;
        // wrap: leave on the left → come back on the right; out of the screen / band → re-enter
        var m = 20 * u + p.size * 0.5;
        if (p.x < -m) { p.x = W + m * 0.5; if (p.mode !== 'steam') p.y = p.y1 > p.y0 ? this.rng.range(p.y0, p.y1) : this.rng.range(0, H); }
        else if (p.x > W + 2 * m) p.x = -m;
        if (p.mode === 'steam') { /* its puff keeps it inside the band */ }
        else if (p.y1 > p.y0) {
          if (p.y < p.y0 - 4 * u) p.y = p.y1; else if (p.y > p.y1 + 4 * u) p.y = p.y0;
        } else if (p.y > H + m) { p.y = -m; p.x = this.rng.range(0, W * 1.2); }
        else if (p.y < -m) p.y = H + m;
      }
      if (kill) this.particles.splice(i, 1);
    }
    if (this.particles.length > CAP) this.particles.splice(0, this.particles.length - CAP);
    if ((this._fillT -= dt) <= 0) { this._fillT = 0.25; this._topUp(false); }
  };

  MK.Weather = Weather;
})(window.MK = window.MK || {});
