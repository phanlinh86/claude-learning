/* Bonbon's Candy Chime Tower — BCC.Weather: ambient particles per season + world-space bursts (DESIGN §6.2)
 *
 *   var wx = new BCC.Weather({ width: 960, height: 540, seed: 1 });
 *   wx.setLevel(zone, { instant: true });                 // zone 0 spring, 1 summer, 2 autumn, 3 winter
 *   wx.update(dt, camY);                                   // camY = world.cam.y (≤ 0 as the tower rises)
 *   wx.burst('land', x, y);                                // a named game burst (WORLD coords), see PRESETS below
 *   wx.burst('sparkle', x, y, 12, { speed, life, size, gravity, spread, up, spin, layer, drag, angle, glow, ring, tint })
 *                                                          // or a raw burst of one sprite
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', world, glow, tint}
 *     sprite  = particle file name without .svg (assets particles/<sprite>.svg → renderer key 'p_' + sprite), one of
 *               star sparkle puff heart spark crumb petal bubble leaf snow goldspark notep
 *     world === true → draw at (x, y − camY); otherwise x,y are SCREEN coords
 *     glow === true  → draw additively ('lighter'/'screen'): sparkles, stars, gold sparks
 *     tint    = null or a css colour: the renderer may colour the sprite (autumn leaves, note pops)
 *   wx.ambient {tint (css rgba or null)}
 *
 * Seasons (MECHANICS §5):
 *   0 spring — cotton-candy `petal`s fluttering down: linear air drag to a terminal speed, a pendulum side-sway
 *              (x = A sin φ) and a rotation that follows the sway velocity (banks like a falling petal) + a few sparkles
 *   1 summer — soda `bubble`s fizzing up: buoyancy against drag to a terminal rise, a fast small wobble, a gentle
 *              size "breathing"; each pops into a tiny sparkle (kind 'pop') near the top or after its lifetime
 *   2 autumn — candy `leaf`s falling like pendulums: x = A sin φ, y lifts at the ends of each swing (y += ½B cos 2φ),
 *              rotation tied to the swing (tangent of the arc); 1 in 4 tumble (spin); varied `tint`s; a gust every
 *              6–11 s pushes them sideways (smooth sin² envelope, stronger on near leaves)
 *   3 winter — `snow` in 3 depth layers (size / speed / alpha / sway by depth) + a few `star`s twinkling high up
 * Ambient particles drift with a little parallax when the camera moves. Front-layer ambient particles never
 * sit in the tower column (x within cx ± 1.6·unit): inside it they are drawn on the back layer. Total < 140.
 * Sprites face RIGHT; flipX = true means mirrored.
 */
(function (BCC) {
  'use strict';
  var M = Math, TAU = 2 * M.PI;

  var CAP = 139;              // hard cap on particles (DESIGN: < 140)
  var POPS = 10;              // reserve for bubble pops
  var COLUMN = 1.6;           // unit  half-width of the calm tower column for front particles
  var PARALLAX = 0.35;        // ×     ambient particles shift by this share of the camera motion (× depth)

  // per season: ambient counts at 960×540 (scaled gently with screen area), tint
  var ZONES = [
    { key: 'spring', petal: 30, twinkle: 8, tint: 'rgba(255,170,210,0.05)' },
    { key: 'summer', bubble: 26, twinkle: 10, tint: 'rgba(255,230,140,0.05)' },
    { key: 'autumn', leaf: 26, twinkle: 4, gust: true, tint: 'rgba(255,160,90,0.06)' },
    { key: 'winter', snow: 54, starsky: 7, tint: 'rgba(120,120,220,0.07)' }
  ];
  var KINDS = ['petal', 'bubble', 'leaf', 'snow', 'twinkle', 'starsky'];
  var TIMED = { burst: 1, pop: 1 };
  var LEAF_TINTS = ['#ff9a3c', '#ff7a45', '#f4c045', '#e0603a', '#c9772f', '#ffb35c'];
  var PETAL_TINTS = [null, null, '#ffd0e6', '#ffc0dc'];
  // snow depth layers: far → near (size unit-px, fall px/s, alpha, sway amplitude px, parallax depth)
  var SNOW = [
    { size: [4, 6],   vy: [16, 22], a: [0.35, 0.5], A: [5, 8],   depth: 0.25 },
    { size: [7, 10],  vy: [26, 34], a: [0.55, 0.72], A: [8, 13], depth: 0.55 },
    { size: [11, 15], vy: [40, 52], a: [0.78, 0.95], A: [12, 18], depth: 1.0 }
  ];

  /** Named game bursts (DESIGN §6.2). Each entry: one or more raw bursts [sprite, n, opts]. Sizes/speeds in unit-px. */
  var PRESETS = {
    land:     [['puff', 6, { speed: 120, life: 0.55, size: 18, gravity: 60, up: 1, spread: 2.6, drag: 3 }], ['crumb', 4, { speed: 140, life: 0.5, size: 9, gravity: 500, up: 1, spread: 2.2 }]],
    perfect:  [['sparkle', 10, { speed: 170, life: 0.7, size: 14, gravity: 50, glow: true }], ['star', 6, { speed: 230, life: 0.9, size: 15, gravity: 220, up: 1, glow: true }]],
    miss:     [['puff', 8, { speed: 150, life: 0.7, size: 20, gravity: 40, drag: 2.5 }], ['star', 4, { speed: 180, life: 0.6, size: 12, gravity: 300 }]],
    apple:    [['notep', 5, { speed: 140, life: 0.8, size: 13, gravity: -60, up: 1, spread: 2.2, drag: 2.2, spin: 1.5 }], ['sparkle', 4, { speed: 110, life: 0.5, size: 12, gravity: 0, glow: true }]],
    pie:      [['heart', 8, { speed: 150, life: 1.0, size: 16, gravity: -40, up: 1 }], ['star', 8, { speed: 220, life: 0.9, size: 14, gravity: 200, glow: true }], ['notep', 4, { speed: 120, life: 0.9, size: 13, gravity: -50, up: 1, spin: 1.5 }]],
    goal:     [['star', 16, { speed: 260, life: 1.1, size: 16, gravity: 220, up: 1, glow: true }], ['sparkle', 12, { speed: 200, life: 1.0, size: 13, gravity: -30, glow: true }], ['notep', 8, { speed: 170, life: 1.1, size: 14, gravity: -40, up: 1, spin: 1.5 }]],
    // the golden note: a shower of gold sparks that bursts up and out, then falls with gravity and spins; a sparkle ring
    gold:     [['goldspark', 18, { speed: 280, life: 1.1, size: 15, gravity: 520, up: 1, spread: 3.6, drag: 1.2, spin: 7, glow: true }],
               ['sparkle', 8, { speed: 150, life: 0.5, size: 13, gravity: 0, drag: 3, ring: true, glow: true }]],
    // it floats away uncaught: a soft twinkle
    goldGone: [['goldspark', 4, { speed: 50, life: 0.7, size: 11, gravity: -30, drag: 2, spin: 2, glow: true }], ['sparkle', 3, { speed: 40, life: 0.6, size: 10, gravity: -20, glow: true }]]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // one constructor → one hidden class → fast update loop
  function Particle(o) {
    this.kind = o.kind; this.sprite = o.sprite; this.pref = o.layer || 'back'; this.layer = this.pref;
    this.world = !!o.world; this.glow = !!o.glow; this.tint = o.tint || null;
    this.x = o.x; this.y = o.y; this.bx = o.x; this.by = o.y;           // bx,by: the drifting base point
    this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.size = o.size || 8; this.size0 = this.size; this.rot = o.rot || 0; this.rot0 = this.rot; this.spin = o.spin || 0; this.flipX = !!o.flipX;
    this.base = o.base === undefined ? 1 : o.base; this.alpha = 0;
    this.ph = o.ph || 0; this.w = o.w || 0; this.A = o.A || 0; this.B = o.B || 0; this.tilt = o.tilt || 0;
    this.ph2 = o.ph2 || 0; this.w2 = o.w2 || 0; this.tw = o.tw || 0;
    this.g = o.g || 0; this.drag = o.drag || 0; this.vt = o.vt || 0; this.depth = o.depth === undefined ? 1 : o.depth; this.band = o.band || 0;
    this.life = o.life || 0; this.age = 0; this.dying = false; this.fade = 1; this.tumble = !!o.tumble; this.top = o.top || 0;
    this.fadeIn = o.fadeIn === undefined ? 0.8 : o.fadeIn;
  }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new BCC.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0;
    this.time = 0;
    this.ambient = { tint: null };
    this.wind = 0;                       // autumn gust: current sideways push (unit-px/s at depth 1)
    this._camY = null;
    this._gustT = 4; this._gust = null;
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }
  Weather.PRESETS = PRESETS;
  Weather.SPRITES = ['star', 'sparkle', 'puff', 'heart', 'spark', 'crumb', 'petal', 'bubble', 'leaf', 'snow', 'goldspark', 'notep'];

  Weather.prototype.resize = function (w, h, quiet) {
    this.width = w; this.height = h;
    var L = BCC.World && BCC.World.computeLayout ? BCC.World.computeLayout(w, h) : { unit: M.min(w / 9.6, h / 5.4), cx: w / 2 };
    this.unit = L.unit; this.cx = L.cx;
    this.colHalf = COLUMN * L.unit;
    this.areaK = clamp(M.sqrt((w * h) / (960 * 540)), 0.85, 1.35);
    if (quiet) return;
    // re-scatter ambient particles into the new screen (bursts are world-space: keep them)
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (p.kind === 'pop') { this.particles.splice(i, 1); continue; }
      if (TIMED[p.kind]) continue;
      p.bx = p.x = this.rng.range(0, w); p.by = p.y = this.rng.range(0, h);
      if (p.kind === 'twinkle' || p.kind === 'starsky') this._skyPlace(p);
      this._pose(p);
      this._layer(p);
    }
    this._fill(false);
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
    this._gust = null; this.wind = 0;
    this._gustT = this.rng.range(3, 6);
    this._fill(!!instant);
  };

  Weather.prototype._want = function (kind) { return M.round((ZONES[this.zone][kind] || 0) * this.areaK); };
  Weather.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying) n++; }
    return n;
  };
  Weather.prototype._room = function () { return this.particles.length < CAP - POPS - 2; };
  Weather.prototype._fill = function (instant) {
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && this._room(); i++) this._spawn(kind, true, instant);
    }
  };

  /** A spawn x for a front particle: anywhere but the tower column (null when there is no room). */
  Weather.prototype._sideX = function () {
    var a = this.cx - this.colHalf, b = this.width - (this.cx + this.colHalf);
    if (a + b < 8) return null;
    var r = this.rng.range(0, a + b);
    return r < a ? r : this.cx + this.colHalf + (r - a);
  };
  /** Fixed sky sparkles / stars: upper sky, never in the column. */
  Weather.prototype._skyPlace = function (p) {
    var r = this.rng, W = this.width, H = this.height, x = r.range(0, W);
    if (M.abs(x - this.cx) < this.colHalf * 0.94) x = r.chance(0.5) ? r.range(0, M.max(1, this.cx - this.colHalf)) : r.range(M.min(W - 1, this.cx + this.colHalf), W);
    p.bx = p.x = x; p.by = p.y = r.range(0, H * (p.kind === 'starsky' ? 0.3 : 0.5));
  };
  Weather.prototype._layer = function (p) {
    p.layer = (p.pref === 'front' && M.abs(p.x - this.cx) >= this.colHalf) ? 'front' : 'back';
  };

  Weather.prototype._spawn = function (kind, anywhere, instant) {
    var r = this.rng, W = this.width, H = this.height, u = this.unit / 100, o, S, vt;
    var frontP = kind === 'twinkle' || kind === 'starsky' ? 0 : kind === 'bubble' ? 0.3 : kind === 'snow' ? 1 : 0.35;
    var band = kind === 'snow' ? r.int(0, 2) : 0;
    var front = kind === 'snow' ? band === 2 : r.chance(frontP);
    var x = r.range(0, W), y = anywhere ? r.range(0, H) : 0;
    if (front) { var sx = this._sideX(); if (sx === null) front = false; else x = sx; }
    switch (kind) {
      case 'petal':     // light petal: falls at its terminal speed g/drag, pendulum sway, banks with the sway velocity
        if (!anywhere) y = -14 * u;
        vt = r.range(30, 46) * u;
        o = { sprite: 'petal', size: r.range(10, 16) * u * (front ? 1.15 : 1), vt: vt, vy: vt, drag: 1.6, vx: r.range(-4, 8) * u,
          A: r.range(14, 26) * u, w: r.range(1.1, 1.8), ph: r.range(0, TAU), tilt: r.range(0.45, 0.7), rot: r.range(-0.6, 0.6),
          base: r.range(0.75, 0.95), depth: front ? 1 : 0.55, tint: r.pick(PETAL_TINTS), flipX: r.chance(0.5) };
        break;
      case 'bubble':    // soda bubble: rises (buoyancy vs drag → terminal speed), wobbles fast, pops
        if (!anywhere) y = H + 14 * u;
        vt = r.range(26, 44) * u;
        o = { sprite: 'bubble', size: r.range(8, 16) * u * (front ? 1.2 : 1), vt: vt, vy: -vt * (anywhere ? 1 : 0.3), drag: 1.4,
          vx: r.range(-3, 3) * u, A: r.range(3, 7) * u, w: r.range(4, 7), ph: r.range(0, TAU), w2: r.range(2.5, 4), ph2: r.range(0, TAU),
          base: r.range(0.6, 0.9), depth: front ? 1 : 0.5, life: r.range(6, 14), top: r.range(0.04, 0.35) * H, fadeIn: 0.35 };
        break;
      case 'leaf':      // candy maple leaf: pendulum fall, lifts at the swing ends, rotation along the arc; some tumble
        if (!anywhere) y = -18 * u;
        vt = r.range(34, 52) * u;
        var tumble = r.chance(0.25);
        o = { sprite: 'leaf', size: r.range(13, 20) * u * (front ? 1.15 : 1), vt: vt, vy: vt, drag: 1.2, vx: r.range(-3, 6) * u,
          A: r.range(18, 34) * u, B: r.range(8, 14) * u, w: r.range(1.2, 1.9), ph: r.range(0, TAU), rot: r.range(-0.3, 0.3),
          spin: tumble ? (r.chance(0.5) ? 1 : -1) * r.range(2, 3.5) : 0, tumble: tumble,
          base: r.range(0.8, 0.97), depth: front ? 1 : 0.6, tint: r.pick(LEAF_TINTS), flipX: r.chance(0.5) };
        break;
      case 'snow':      // soft snow in 3 depth bands
        S = SNOW[band];
        if (!anywhere) y = -12 * u;
        o = { sprite: 'snow', size: r.range(S.size[0], S.size[1]) * u * 1.4, vy: r.range(S.vy[0], S.vy[1]) * u, vx: r.range(-3, 5) * u,
          A: r.range(S.A[0], S.A[1]) * u, w: r.range(0.6, 1.2), ph: r.range(0, TAU), rot: r.range(0, TAU), spin: r.range(-0.6, 0.6),
          base: r.range(S.a[0], S.a[1]), depth: S.depth, band: band };
        break;
      case 'twinkle':   // fixed, softly twinkling sky sparkles
        o = { sprite: 'sparkle', size: r.range(5, 11) * u, tw: r.range(1.2, 3.2), ph: r.range(0, TAU), base: r.range(0.35, 0.8), glow: true, depth: 0.1 };
        break;
      case 'starsky':   // winter dusk stars high up: slow twinkle with a sharp little "glint" now and then
        o = { sprite: 'star', size: r.range(7, 12) * u, tw: r.range(0.7, 1.6), ph: r.range(0, TAU), w2: r.range(0.15, 0.3), ph2: r.range(0, TAU),
          base: r.range(0.55, 0.9), glow: true, depth: 0.05 };
        break;
    }
    o.kind = kind; o.x = x; o.y = y; o.layer = front ? 'front' : 'back';
    if (instant) o.fadeIn = 0.001;
    var p = new Particle(o);
    if (kind === 'twinkle' || kind === 'starsky') this._skyPlace(p);
    this._pose(p);
    this._layer(p);
    this.particles.push(p);
    return p;
  };

  /** World-space burst at (x, y).
   *  burst(kind, x, y)                 kind ∈ land, perfect, miss, apple, pie, goal, gold, goldGone (PRESETS)
   *  burst(kind, x, y, {scale, tint})  same, × count, tint applied to every piece (e.g. the block colour for a note pop)
   *  burst(sprite, x, y, n, opts)       raw: opts {speed, life, size, gravity, spread, up, spin, layer, drag, angle, glow, ring, tint}
   *  Returns the number of particles added (bursts never starve the ambient set). */
  Weather.prototype.burst = function (sprite, x, y, n, opts) {
    var P = PRESETS[sprite];
    if (P && (n === undefined || typeof n === 'object')) {
      var k = (n && n.scale) || 1, tint = n && n.tint, sum = 0;
      for (var i = 0; i < P.length; i++) {
        var o = P[i][2];
        if (tint) { o = Object.assign({}, o, { tint: tint }); }
        sum += this._raw(P[i][0], x, y, M.max(1, M.round(P[i][1] * k)), o);
      }
      return sum;
    }
    return this._raw(sprite, x, y, n, opts);
  };
  Weather.prototype._raw = function (sprite, x, y, n, opts) {
    opts = opts || {};
    var r = this.rng, u = this.unit / 100;
    var reserve = 0;
    for (var k = 0; k < KINDS.length; k++) reserve += M.max(0, this._want(KINDS[k]) - this._count(KINDS[k]));
    var room = M.max(0, CAP - POPS - 2 - reserve - this.particles.length);
    n = M.min(n | 0, room);
    var speed = (opts.speed === undefined ? 160 : opts.speed) * u, life = opts.life === undefined ? 0.8 : opts.life;
    var size = (opts.size === undefined ? 14 : opts.size) * u, gr = (opts.gravity === undefined ? 300 : opts.gravity) * u;
    var spread = opts.spread === undefined ? TAU : opts.spread, up = opts.up ? 1 : 0;
    var spin = opts.spin === undefined ? 3 : opts.spin;
    for (var i = 0; i < n; i++) {
      var a;
      if (opts.ring) a = (i / n) * TAU + r.range(-0.15, 0.15);
      else if (up) a = -M.PI / 2 + r.range(-spread / 2, spread / 2) * (opts.spread === undefined ? 0.5 : 1);
      else a = r.range(-spread / 2, spread / 2) + (opts.angle || 0);
      var v = speed * (opts.ring ? r.range(0.85, 1) : r.range(0.45, 1));
      this.particles.push(new Particle({ kind: 'burst', sprite: sprite, world: true, layer: opts.layer || 'front', glow: !!opts.glow, tint: opts.tint,
        x: x + r.range(-4, 4) * u, y: y + r.range(-4, 4) * u, vx: M.cos(a) * v, vy: M.sin(a) * v,
        size: size * r.range(0.7, 1.25), rot: opts.ring ? a : r.range(0, TAU), spin: r.range(-spin, spin), flipX: r.chance(0.5),
        g: gr, drag: opts.drag === undefined ? 1.6 : opts.drag, life: life * r.range(0.75, 1.15), base: 1, fadeIn: 0.001 }));
    }
    return n;
  };

  /** Drawn position/rotation from the base point and the particle's own oscillator (pure motion models). */
  Weather.prototype._pose = function (p) {
    var s, c;
    switch (p.kind) {
      case 'petal':
        // pendulum sway x = A sin φ; the petal banks with its sideways velocity (∝ cos φ)
        s = M.sin(p.ph); c = M.cos(p.ph);
        p.x = p.bx + p.A * s; p.y = p.by;
        p.rot = p.rot0 + p.tilt * c;
        break;
      case 'leaf':
        // pendulum arc: x = A sin φ, y = by + ½B cos 2φ (lowest mid-swing, lifted at the ends); the leaf lies along the
        // arc: rot = atan(dy/dx) = atan(−2B sin φ / A) (tumblers add their spin on top)
        s = M.sin(p.ph);
        p.x = p.bx + p.A * s; p.y = p.by + 0.5 * p.B * M.cos(2 * p.ph);
        p.rot = (p.tumble ? p.rot0 : 0) + M.atan2(-2 * p.B * s, p.A);
        break;
      case 'bubble':
        p.x = p.bx + p.A * M.sin(p.ph); p.y = p.by;
        p.size = p.size0 * (1 + 0.06 * M.sin(p.ph2));
        break;
      case 'snow':
        p.x = p.bx + p.A * M.sin(p.ph); p.y = p.by;
        break;
      default:
        p.x = p.bx; p.y = p.by;
    }
  };

  Weather.prototype.update = function (dt, camY) {
    if (!(dt > 0)) return;
    dt = M.min(dt, 0.1);
    this.time += dt;
    var H = this.height, Z = ZONES[this.zone], u = this.unit / 100;
    var cam = typeof camY === 'number' ? camY : 0;
    var dCam = this._camY === null ? 0 : cam - this._camY;     // camera moved up (dCam < 0) → particles shift down
    this._camY = cam;
    if (M.abs(dCam) > H) dCam = 0;                               // level change snap: no streak
    // autumn gusts: smooth sin² envelope over 1.4–2.4 s, peak 45–80 unit-px/s, alternating-ish direction
    if (Z.gust) {
      if (this._gust) {
        var gs = this._gust; gs.t += dt;
        var e = clamp(gs.t / gs.len, 0, 1);
        this.wind = gs.peak * M.pow(M.sin(M.PI * e), 2);
        if (e >= 1) { this._gust = null; this.wind = 0; this._gustT = this.rng.range(6, 11); }
      } else if ((this._gustT -= dt) <= 0) {
        this._gust = { t: 0, len: this.rng.range(1.4, 2.4), peak: this.rng.sign() * this.rng.range(45, 80) * u };
      }
    } else this.wind = 0;

    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.age += dt;
      var kill = false, lf;
      switch (p.kind) {
        case 'burst': {
          var k = M.exp(-p.drag * dt);
          p.vx *= k; p.vy = p.vy * k + p.g * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          lf = p.age / p.life;
          p.alpha = clamp(lf < 0.7 ? 1 : 1 - (lf - 0.7) / 0.3, 0, 1);
          p.layer = p.pref;
          if (lf >= 1) kill = true;
          break;
        }
        case 'pop': {
          // a bubble pop: a sparkle that grows fast and fades (0.28 s)
          lf = p.age / p.life;
          p.size = p.size0 * (0.6 + 0.9 * M.sqrt(clamp(lf, 0, 1)));
          p.alpha = clamp(p.base * (1 - lf), 0, 1);
          p.rot += 2 * dt;
          if (lf >= 1) kill = true;
          break;
        }
        default:
          kill = this._ambient(p, dt, dCam);
          break;
      }
      if (kill) this.particles.splice(i, 1);
    }
    if (this.particles.length > CAP) this.particles.splice(0, this.particles.length - CAP);
    // keep the ambient counts topped up (new ones enter from the edge)
    if (!this._fillT || (this._fillT -= dt) <= 0) { this._fillT = 0.25; this._topUp(); }
  };

  /** Bubble pop: a tiny sparkle where it was (screen space). */
  Weather.prototype._pop = function (p) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) if (this.particles[i].kind === 'pop') n++;
    if (n >= POPS || this.particles.length >= CAP) return;
    var q = new Particle({ kind: 'pop', sprite: 'sparkle', layer: p.layer, glow: true, x: p.x, y: p.y, size: p.size * 0.9,
      base: M.min(1, p.alpha + 0.2), life: 0.28, fadeIn: 0.001, rot: this.rng.range(0, TAU) });
    q.alpha = q.base;
    this.particles.push(q);
  };

  /** One ambient particle (screen space). Returns true when it should be removed. */
  Weather.prototype._ambient = function (p, dt, dCam) {
    var u = this.unit / 100, W = this.width, H = this.height, a = p.base;
    p.by -= dCam * PARALLAX * p.depth;
    switch (p.kind) {
      case 'petal':
        // linear drag toward the terminal speed vt (g = drag·vt), sway phase advances; drifts with a little breeze
        p.vy += (p.drag * (p.vt - p.vy)) * dt;
        p.ph += p.w * dt;
        p.bx += p.vx * dt; p.by += p.vy * (0.8 + 0.2 * M.cos(2 * p.ph)) * dt;   // a touch slower at the swing ends
        break;
      case 'leaf':
        p.vy += (p.drag * (p.vt - p.vy)) * dt;
        // the swing is quicker mid-arc and lingers at the ends (pendulum): phase speed ∝ (0.7 + 0.3 cos² φ)
        var cphi = M.cos(p.ph);
        p.ph += p.w * (0.7 + 0.3 * cphi * cphi) * dt;
        p.bx += (p.vx + this.wind * p.depth) * dt; p.by += p.vy * dt;
        if (p.tumble) p.rot0 += p.spin * (1 + M.abs(this.wind) / (60 * u)) * dt;
        break;
      case 'bubble':
        // buoyancy against drag → terminal rise; wobble; pops at its height or when its life is up
        p.vy += (p.drag * (-p.vt - p.vy)) * dt;
        p.ph += p.w * dt; p.ph2 += p.w2 * dt;
        p.bx += p.vx * dt; p.by += p.vy * dt;
        if (!p.dying && (p.by < p.top || p.age > p.life)) { this._pop(p); return true; }
        break;
      case 'snow':
        p.ph += p.w * dt;
        p.bx += p.vx * dt; p.by += p.vy * dt; p.rot += p.spin * dt;
        break;
      case 'twinkle':
        a = p.base * (0.45 + 0.55 * (0.5 + 0.5 * M.sin(this.time * p.tw + p.ph)));
        break;
      case 'starsky': {
        // soft twinkle + a slow glint (a narrow peak of a slow sine): bigger and brighter for a moment
        var gl = M.pow(M.max(0, M.sin(this.time * p.w2 * TAU + p.ph2)), 12);
        a = p.base * (0.55 + 0.3 * (0.5 + 0.5 * M.sin(this.time * p.tw * TAU + p.ph)) + 0.25 * gl);
        p.size = p.size0 * (1 + 0.35 * gl);
        p.rot = 0.3 * gl;
        break;
      }
    }
    // fade in / dying fade out
    var fin = clamp(p.age / p.fadeIn, 0, 1);
    if (p.dying) { p.fade -= dt / 0.9; if (p.fade <= 0) return true; }
    p.alpha = clamp(a * fin * clamp(p.fade, 0, 1), 0, 1);
    // wrap around the screen (re-enter on the far side)
    var m = 24 * u + p.size + p.A;
    if (p.bx > W + m) p.bx = -m; else if (p.bx < -m) p.bx = W + m;
    if (p.kind === 'twinkle' || p.kind === 'starsky') {
      if (p.by > H * 0.6 || p.by < -m) this._skyPlace(p);
    } else if (p.kind === 'bubble') {
      if (p.by > H + m) p.by = -m;
    } else {
      if (p.by > H + m) {
        p.by = -m;
        if (p.pref === 'front') { var sx = this._sideX(); if (sx !== null) p.bx = sx; }
      } else if (p.by < -m) p.by = H + m;
    }
    this._pose(p);
    this._layer(p);       // front layer stays out of the tower column
    return false;
  };

  Weather.prototype._topUp = function () {
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && this._room(); i++) this._spawn(kind, kind === 'twinkle' || kind === 'starsky', false);
    }
  };

  BCC.Weather = Weather;
})(window.BCC = window.BCC || {});
