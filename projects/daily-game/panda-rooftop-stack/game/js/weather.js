/* Tofu's Cupcake Skyline — TCS.Weather: ambient particles per planet + world-space bursts (DESIGN §6.2)
 *
 *   var wx = new TCS.Weather({ width: 960, height: 540, seed: 1 });
 *   wx.setLevel(zone, { instant: true });                 // zone 0 moon, 1 mars, 2 saturn, 3 neptune
 *   wx.update(dt, camY);                                   // camY = world.cam.y (≤ 0 as the tower rises)
 *   wx.burst('land', x, y);                                // a named game burst (WORLD coords), see PRESETS below
 *   wx.burst('sparkle', x, y, 12, { speed, life, size, gravity, spread, up, spin, layer, drag, angle, glow, ring, tint })
 *                                                          // or a raw burst of one sprite (the scaffold's call form)
 *   draw wx.particles[] {sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', world, glow, tint}
 *     sprite  = particle file name without .svg (assets particles/<sprite>.svg → renderer key 'p_' + sprite)
 *     world === true → draw at (x, y − camY); otherwise x,y are SCREEN coords
 *     glow === true  → draw additively ('lighter'/'screen'): fireflies, sky lanterns, twinkles, shooting star, sparks
 *     tint    = null or a css colour: the renderer may colour the sprite (sprinkles; warm sparkles on Mars)
 *   wx.ambient {tint (css rgba or null)}
 *
 * Planets (MECHANICS §5):
 *   0 moon    — fireflies wandering on smooth noise and blinking, twinkling sparkles, a `shoot` shooting star every 6–10 s
 *   1 mars    — glowing `skylantern`s rising slowly with a gentle pendulum sway (mostly back layer), warm sparkles
 *   2 saturn  — candy `sprinkle`s tumbling down (spin + pendulum side flutter, pastel `tint`s) + sparkles
 *   3 neptune — `snow` in 3 depth layers (size / speed / alpha / sway by depth), an occasional sparkle
 * Ambient particles drift with a little parallax when the camera moves. Front-layer ambient particles never
 * sit in the tower column (x within cx ± 1.6·unit): inside it they are drawn on the back layer. Total < 140.
 * Sprites face RIGHT; flipX = true means mirrored.
 */
(function (TCS) {
  'use strict';
  var M = Math, TAU = 2 * M.PI;

  var CAP = 139;              // hard cap on particles (DESIGN: < 140)
  var MAX_TRAIL = 16;         // shooting-star trail pieces
  var COLUMN = 1.6;           // unit  half-width of the calm tower column for front particles
  var PARALLAX = 0.35;        // ×     ambient particles shift by this share of the camera motion (× depth)

  // per planet: ambient counts at 960×540 (scaled gently with screen area), tint, timed effects
  var ZONES = [
    { key: 'moon',    firefly: 22, twinkle: 18, shoot: true, tint: 'rgba(90,110,210,0.06)' },
    { key: 'mars',    skylantern: 14, twinkle: 12, warm: true, tint: 'rgba(255,130,120,0.06)' },
    { key: 'saturn',  sprinkle: 36, twinkle: 12, tint: 'rgba(170,130,255,0.06)' },
    { key: 'neptune', snow: 54, twinkle: 6, tint: 'rgba(110,200,230,0.06)' }
  ];
  var KINDS = ['firefly', 'twinkle', 'skylantern', 'sprinkle', 'snow'];
  var TIMED = { burst: 1, trail: 1, shoot: 1 };
  var SPRINKLE_TINTS = ['#ff8fc8', '#7fe0c2', '#ffe07a', '#b9a3ff', '#8fd3ff', '#ffb38a', '#fff4fb'];
  var WARM = '#ffd59a';
  // snow depth layers: far → near (size unit-px, fall px/s, alpha, sway amplitude px, parallax depth)
  var SNOW = [
    { size: [4, 6],   vy: [16, 22], a: [0.35, 0.5], A: [5, 8],   depth: 0.25 },
    { size: [7, 10],  vy: [26, 34], a: [0.55, 0.72], A: [8, 13], depth: 0.55 },
    { size: [11, 15], vy: [40, 52], a: [0.78, 0.95], A: [12, 18], depth: 1.0 }
  ];

  /** Named game bursts (DESIGN §6.2). Each entry: one or more raw bursts [sprite, n, opts]. Sizes/speeds in unit-px. */
  var PRESETS = {
    land:       [['puff', 7, { speed: 120, life: 0.6, size: 18, gravity: 60, up: 1, spread: 2.6, drag: 3 }]],
    perfect:    [['sparkle', 10, { speed: 170, life: 0.7, size: 14, gravity: 50, glow: true }], ['star', 6, { speed: 230, life: 0.9, size: 15, gravity: 220, up: 1, glow: true }]],
    miss:       [['puff', 8, { speed: 150, life: 0.7, size: 20, gravity: 40, drag: 2.5 }], ['star', 4, { speed: 180, life: 0.6, size: 12, gravity: 300 }]],
    apple:      [['crumb', 8, { speed: 170, life: 0.65, size: 10, gravity: 420 }], ['sparkle', 5, { speed: 110, life: 0.55, size: 12, gravity: 0, glow: true }]],
    pie:        [['heart', 8, { speed: 150, life: 1.0, size: 16, gravity: -40, up: 1 }], ['star', 8, { speed: 220, life: 0.9, size: 14, gravity: 200, glow: true }]],
    goal:       [['star', 18, { speed: 260, life: 1.1, size: 16, gravity: 220, up: 1, glow: true }], ['sparkle', 16, { speed: 200, life: 1.0, size: 13, gravity: -30, glow: true }]],
    magnet:     [['magspark', 14, { speed: 190, life: 0.6, size: 14, gravity: 0, drag: 3.2, ring: true, glow: true }], ['sparkle', 6, { speed: 90, life: 0.5, size: 12, gravity: 0, glow: true }]],
    magnetDrop: [['magspark', 8, { speed: 150, life: 0.45, size: 12, gravity: 0, drag: 2.5, angle: M.PI / 2, spread: 1.3, glow: true }]]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // one constructor → one hidden class → fast update loop
  function Particle(o) {
    this.kind = o.kind; this.sprite = o.sprite; this.pref = o.layer || 'back'; this.layer = this.pref;
    this.world = !!o.world; this.glow = !!o.glow; this.tint = o.tint || null;
    this.x = o.x; this.y = o.y; this.bx = o.x; this.by = o.y;           // bx,by: the drifting base point
    this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.size = o.size || 8; this.rot = o.rot || 0; this.spin = o.spin || 0; this.flipX = !!o.flipX;
    this.base = o.base === undefined ? 1 : o.base; this.alpha = 0;
    this.ph = o.ph || 0; this.w = o.w || 0; this.A = o.A || 0; this.B = o.B || 0; this.tilt = o.tilt || 0;
    this.ph2 = o.ph2 || 0; this.w2 = o.w2 || 0; this.tw = o.tw || 0; this.hx = 0; this.hy = 0;
    this.g = o.g || 0; this.drag = o.drag || 0; this.depth = o.depth === undefined ? 1 : o.depth; this.band = o.band || 0;
    this.life = o.life || 0; this.age = 0; this.dying = false; this.fade = 1;
    this.fadeIn = o.fadeIn === undefined ? 0.8 : o.fadeIn;
  }

  function Weather(opts) {
    opts = opts || {};
    this.rng = new TCS.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = 0;
    this.time = 0;
    this.ambient = { tint: null };
    this._camY = null;
    this._shootT = 3; this._shot = null;
    this.resize(opts.width || 960, opts.height || 540, true);
    this.setLevel(0, { instant: true });
  }
  Weather.PRESETS = PRESETS;

  Weather.prototype.resize = function (w, h, quiet) {
    this.width = w; this.height = h;
    var L = TCS.World && TCS.World.computeLayout ? TCS.World.computeLayout(w, h) : { unit: M.min(w / 9.6, h / 5.4), cx: w / 2 };
    this.unit = L.unit; this.cx = L.cx;
    this.colHalf = COLUMN * L.unit;
    this.areaK = clamp(M.sqrt((w * h) / (960 * 540)), 0.85, 1.35);
    if (quiet) return;
    // re-scatter ambient particles into the new screen (bursts are world-space: keep them)
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (TIMED[p.kind]) continue;
      p.bx = p.x = this.rng.range(0, w); p.by = p.y = this.rng.range(0, h);
      if (p.kind === 'firefly') this._home(p);
      this._pose(p);
      p.layer = (p.pref === 'front' && M.abs(p.x - this.cx) >= this.colHalf) ? 'front' : 'back';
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
    this._shot = null;
    this._shootT = this.rng.range(2.5, 5);
    this._fill(!!instant);
  };

  Weather.prototype._want = function (kind) { return M.round((ZONES[this.zone][kind] || 0) * this.areaK); };
  Weather.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === kind && !p.dying) n++; }
    return n;
  };
  Weather.prototype._room = function () { return this.particles.length < CAP - MAX_TRAIL - 2; };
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
  /** fireflies keep a home point they wander around */
  Weather.prototype._home = function (p) {
    p.hx = p.bx; p.hy = this.rng.range(0.25, 0.88) * this.height; p.by = p.hy;
  };

  Weather.prototype._spawn = function (kind, anywhere, instant) {
    var r = this.rng, W = this.width, H = this.height, u = this.unit / 100, o, S;
    var frontP = kind === 'twinkle' ? 0 : kind === 'skylantern' ? 0.2 : kind === 'snow' ? 1 : 0.35;
    var band = kind === 'snow' ? r.int(0, 2) : 0;
    var front = kind === 'snow' ? band === 2 : r.chance(frontP);
    var x = r.range(0, W), y = anywhere ? r.range(0, H) : 0;
    if (front) { var sx = this._sideX(); if (sx === null) front = false; else x = sx; }
    switch (kind) {
      case 'firefly':   // wanders on smooth noise (two incommensurate sines per axis) around a home point, blinks
        o = { sprite: 'firefly', size: r.range(10, 17) * u, A: r.range(18, 34) * u, w: r.range(0.35, 0.7), ph: r.range(0, TAU),
          w2: r.range(0.9, 1.5), ph2: r.range(0, TAU), tw: r.range(0.3, 0.65), B: r.range(0, 1),
          base: r.range(0.7, 1), glow: true, depth: front ? 0.9 : 0.5 };
        break;
      case 'twinkle':   // fixed, softly twinkling sky sparkles (upper sky; never in the column)
        y = r.range(0, H * 0.5);
        if (M.abs(x - this.cx) < this.colHalf * 0.94) x = r.chance(0.5) ? r.range(0, this.cx - this.colHalf) : r.range(this.cx + this.colHalf, W);
        o = { sprite: 'sparkle', size: r.range(5, 11) * u, tw: r.range(1.2, 3.2), ph: r.range(0, TAU), base: r.range(0.35, 0.85),
          glow: true, depth: 0.1, tint: ZONES[this.zone].warm ? WARM : null };
        break;
      case 'skylantern': // rises slowly; a pendulum sway (x = A sin φ) with the lantern tilting with its sideways speed
        if (!anywhere) y = H + 30 * u;
        o = { sprite: 'skylantern', size: r.range(16, 28) * u * (front ? 1.15 : 1), vy: -r.range(14, 26) * u, vx: r.range(-4, 6) * u,
          A: r.range(10, 22) * u, w: r.range(0.5, 0.9), ph: r.range(0, TAU), tilt: r.range(0.08, 0.16),
          base: r.range(0.65, 0.95), glow: true, depth: front ? 0.9 : 0.45, tw: r.range(1.5, 2.6) };
        break;
      case 'sprinkle':  // candy sprinkle: tumbles (spin), pendulum side flutter, sinks slower when broadside
        if (!anywhere) y = -14 * u;
        o = { sprite: 'sprinkle', size: r.range(9, 15) * u, vx: r.range(-6, 10) * u, vy: r.range(38, 58) * u,
          A: r.range(10, 20) * u, w: r.range(1.6, 2.6), ph: r.range(0, TAU), rot: r.range(0, TAU),
          spin: (r.chance(0.5) ? 1 : -1) * r.range(2.2, 4.5), base: r.range(0.7, 0.95), depth: front ? 1 : 0.6,
          tint: r.pick(SPRINKLE_TINTS), flipX: r.chance(0.5) };
        break;
      case 'snow':      // soft snow in 3 depth bands
        S = SNOW[band];
        if (!anywhere) y = -12 * u;
        o = { sprite: 'snow', size: r.range(S.size[0], S.size[1]) * u * 1.4, vy: r.range(S.vy[0], S.vy[1]) * u, vx: r.range(-3, 5) * u,
          A: r.range(S.A[0], S.A[1]) * u, w: r.range(0.6, 1.2), ph: r.range(0, TAU), rot: r.range(0, TAU), spin: r.range(-0.6, 0.6),
          base: r.range(S.a[0], S.a[1]), depth: S.depth, band: band };
        break;
    }
    o.kind = kind; o.x = x; o.y = y; o.layer = front ? 'front' : 'back';
    if (instant) o.fadeIn = 0.001;
    var p = new Particle(o);
    if (kind === 'firefly') this._home(p);
    this._pose(p);
    p.layer = (p.pref === 'front' && M.abs(p.x - this.cx) >= this.colHalf) ? 'front' : 'back';
    this.particles.push(p);
    return p;
  };

  /** World-space burst at (x, y).
   *  burst(kind, x, y)                 kind ∈ land, perfect, miss, apple, pie, goal, magnet, magnetDrop (PRESETS)
   *  burst(sprite, x, y, n, opts)       raw: opts {speed, life, size, gravity, spread, up, spin, layer, drag, angle, glow, ring, tint}
   *  Returns the number of particles added (bursts never starve the ambient set). */
  Weather.prototype.burst = function (sprite, x, y, n, opts) {
    var P = PRESETS[sprite];
    if (P && (n === undefined || typeof n === 'object')) {
      var k = (n && n.scale) || 1, sum = 0;
      for (var i = 0; i < P.length; i++) sum += this._raw(P[i][0], x, y, M.max(1, M.round(P[i][1] * k)), P[i][2]);
      return sum;
    }
    return this._raw(sprite, x, y, n, opts);
  };
  Weather.prototype._raw = function (sprite, x, y, n, opts) {
    opts = opts || {};
    var r = this.rng, u = this.unit / 100;
    var reserve = 0;
    for (var k = 0; k < KINDS.length; k++) reserve += M.max(0, this._want(KINDS[k]) - this._count(KINDS[k]));
    var room = M.max(0, CAP - MAX_TRAIL - 2 - reserve - this.particles.length);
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

  /** moon: a shooting star streak crossing the upper sky (sprite `shoot`, tail behind it) leaving a sparkle trail. */
  Weather.prototype._shoot = function () {
    var r = this.rng, W = this.width, H = this.height, u = this.unit / 100;
    var fromLeft = r.chance(0.5), sp = r.range(620, 820) * u;
    var a = r.range(0.25, 0.45);                     // descent angle below horizontal
    var p = new Particle({ kind: 'shoot', sprite: 'shoot', layer: 'back', glow: true, x: fromLeft ? -30 * u : W + 30 * u, y: r.range(0.04, 0.28) * H,
      vx: (fromLeft ? 1 : -1) * M.cos(a) * sp, vy: M.sin(a) * sp, size: 44 * u, base: 1, fadeIn: 0.05, life: 2.2, depth: 0 });
    // the sprite faces right (tail to the left): moving left → mirrored; the streak is turned along its path
    p.flipX = !fromLeft; p.rot = fromLeft ? a : -a;
    this.particles.push(p);
    this._shot = p;
  };

  /** Drawn position/rotation from the base point and the particle's own oscillator (pure motion models). */
  Weather.prototype._pose = function (p) {
    switch (p.kind) {
      case 'skylantern':
        // pendulum sway: x = A sin φ; tilt follows the sideways speed (∝ cos φ), a lantern on an invisible string
        p.x = p.bx + p.A * M.sin(p.ph); p.y = p.by;
        p.rot = p.tilt * M.cos(p.ph);
        break;
      case 'sprinkle':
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
    var W = this.width, H = this.height, Z = ZONES[this.zone];
    var cam = typeof camY === 'number' ? camY : 0;
    var dCam = this._camY === null ? 0 : cam - this._camY;     // camera moved up (dCam < 0) → particles shift down
    this._camY = cam;
    if (M.abs(dCam) > H) dCam = 0;                               // level change snap: no streak
    var i, p, trails = 0;
    for (i = 0; i < this.particles.length; i++) if (this.particles[i].kind === 'trail') trails++;
    if (Z.shoot) {
      this._shootT -= dt;
      if (this._shootT <= 0 && !this._shot) { this._shoot(); this._shootT = this.rng.range(6, 10); }
    }

    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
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
        case 'trail':
          p.alpha = clamp(p.base * (1 - p.age / p.life), 0, 1);
          p.size *= M.exp(-1.5 * dt);
          if (p.age >= p.life) kill = true;
          break;
        case 'shoot':
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.alpha = clamp(p.age / 0.05, 0, 1) * (p.age > p.life - 0.3 ? clamp((p.life - p.age) / 0.3, 0, 1) : 1);
          if (p.dying) p.alpha *= clamp(p.fade -= dt / 0.4, 0, 1);
          if (trails < MAX_TRAIL && this.particles.length < CAP) {
            var back = 0.45 * p.size / M.max(1, M.hypot(p.vx, p.vy));        // behind the head, along the path
            var t = new Particle({ kind: 'trail', sprite: 'sparkle', layer: 'back', glow: true, x: p.x - p.vx * back, y: p.y - p.vy * back,
              size: p.size * 0.22, base: 0.8 * p.alpha, life: 0.35, fadeIn: 0.001, rot: this.rng.range(0, TAU) });
            t.alpha = t.base; this.particles.push(t); trails++;
          }
          if (p.age >= p.life || p.fade <= 0 || p.x < -80 || p.x > W + 80 || p.y > H + 60) { kill = true; if (this._shot === p) this._shot = null; }
          break;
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

  /** One ambient particle (screen space). Returns true when it should be removed. */
  Weather.prototype._ambient = function (p, dt, dCam) {
    var u = this.unit / 100, W = this.width, H = this.height, a = p.base, s;
    p.by -= dCam * PARALLAX * p.depth;
    switch (p.kind) {
      case 'firefly': {
        // smooth wander: velocity = sum of two sines per axis + a weak spring to home (stays in its patch of sky)
        p.ph += p.w * dt; p.ph2 += p.w2 * dt;
        var vxw = p.A * (M.sin(p.ph) + 0.6 * M.sin(p.ph2 * 1.31 + 1.7));
        var vyw = p.A * 0.7 * (M.cos(p.ph * 0.83 + 0.4) + 0.6 * M.sin(p.ph2));
        p.bx += (vxw + (p.hx - p.bx) * 0.15) * dt;
        p.by += (vyw + (p.hy - p.by) * 0.15) * dt;
        p.hy -= dCam * PARALLAX * p.depth;
        // blink: a smooth pulse each cycle (on ≈45 % of the time), never fully dark
        p.B = (p.B + p.tw * dt) % 1;
        var on = p.B < 0.45 ? M.sin(M.PI * p.B / 0.45) : 0;
        a = p.base * (0.12 + 0.88 * on * on);
        p.flipX = vxw < 0;
        break;
      }
      case 'twinkle':
        a = p.base * (0.45 + 0.55 * (0.5 + 0.5 * M.sin(this.time * p.tw + p.ph)));
        break;
      case 'skylantern':
        // buoyant: rises at vy, the sway phase advances at ω; the flame flickers a little
        p.ph += p.w * dt;
        p.bx += p.vx * dt; p.by += p.vy * dt;
        a = p.base * (0.88 + 0.12 * M.sin(this.time * p.tw * TAU + p.ph * 3));
        break;
      case 'sprinkle': {
        // tumbling bar: spin rate wobbles; sinks slower when broadside to the air (|cos rot| = flat), and the side
        // flutter is a pendulum (x = A sin φ) that also lifts it a little at the ends of each swing
        p.rot += p.spin * (0.85 + 0.3 * M.sin(p.ph * 0.5)) * dt;
        var flat = M.abs(M.cos(p.rot));
        p.ph += p.w * dt; s = M.cos(p.ph);
        p.bx += p.vx * dt;
        p.by += p.vy * (0.65 + 0.35 * s * s) * (1.15 - 0.35 * flat) * dt;
        break;
      }
      case 'snow':
        p.ph += p.w * dt;
        p.bx += p.vx * dt; p.by += p.vy * dt; p.rot += p.spin * dt;
        break;
    }
    // fade in / dying fade out
    var fin = clamp(p.age / p.fadeIn, 0, 1);
    if (p.dying) { p.fade -= dt / 0.9; if (p.fade <= 0) return true; }
    p.alpha = clamp(a * fin * clamp(p.fade, 0, 1), 0, 1);
    // wrap around the screen (re-enter on the far side)
    var m = 24 * u + p.size + p.A;
    if (p.kind === 'firefly') {
      if (p.bx < -m) { p.bx = W + m; p.hx = W - m; } else if (p.bx > W + m) { p.bx = -m; p.hx = m; }
      if (p.by > H + m || p.by < -m) { p.by = p.hy = this.rng.range(0.3, 0.85) * H; }
    } else if (p.kind === 'skylantern') {
      if (p.by < -m) { p.by = H + m; p.bx = p.pref === 'front' ? (this._sideX() || p.bx) : this.rng.range(0, W); }
      else if (p.by > H + m) p.by = -m;
      if (p.bx > W + m) p.bx = -m; else if (p.bx < -m) p.bx = W + m;
    } else {
      if (p.bx > W + m) p.bx = -m; else if (p.bx < -m) p.bx = W + m;
      if (p.by > H + m) {
        p.by = -m; if (p.kind === 'twinkle') p.by = this.rng.range(0, H * 0.4);
        else if (p.pref === 'front') { var sx = this._sideX(); if (sx !== null) p.bx = sx; }
      } else if (p.by < -m) p.by = H + m;
    }
    this._pose(p);
    // front layer stays out of the tower column
    p.layer = (p.pref === 'front' && M.abs(p.x - this.cx) >= this.colHalf) ? 'front' : 'back';
    return false;
  };

  Weather.prototype._topUp = function () {
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], need = this._want(kind) - this._count(kind);
      for (var i = 0; i < need && this._room(); i++) this._spawn(kind, kind === 'twinkle' || kind === 'firefly', false);
    }
  };

  TCS.Weather = Weather;
})(window.TCS = window.TCS || {});
