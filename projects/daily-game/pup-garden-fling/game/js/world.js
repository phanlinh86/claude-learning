/* Tinker's Puddle Fling — PGF.World: the headless, deterministic game simulation (DESIGN §5)
 *
 *   var w = new PGF.World({ seed: 1, difficulty: 'easy', level: 0 });
 *   w.aim(dx, dy);        // pull offset from the sling anchor (world u); Tinker sits at sling + pull
 *   w.release();          // fling (or cancel if the pull is tiny)
 *   w.puff();             // rocket zoom: once per flight, only once Tinker has stopped shooting up (alias: flutter)
 *   w.update(dt);         // fixed 1/120 s sub-steps inside; w.alpha = leftover fraction for render lerp
 *   w.drainEvents();      // [{type:'launch', power}, …]
 *
 * Units: u (≈ 1 m) and seconds; x grows right, y grows UP; the planet surface top is y = 0. No pixels in here.
 * Rotations (tinker.rot) are radians in WORLD convention (y up, counter-clockwise positive): draw with ctx.rotate(-rot).
 * Everything that moves keeps p* values (saved at the start of each sub-step) so the renderer can lerp with alpha.
 *
 * ONE step function. stepBody() (pure gravity parabola) inside stepFlight() (tilt, shell pickups, cloudlet bounces,
 * landing tests) is used by the live flight, preview(), predictShot() (bot, tests), solveSpeed()/bodyLand() and the
 * shell-arc generator. The dock, cloudlets and shells move as pure functions of their own clocks, so a copy of the world
 * replays the future exactly.
 *
 * Gravity twist (per planet):
 *   gK = LEVELS[zone].g, pushed a little further from 1 on every loop (LOOP_G, clamped to [G_MIN, G_MAX])
 *   g  = CONFIG.G · gK                                   (u/s²; world.gravity(), world.gravityK() = gK)
 *   launch speed  v = pull / PULL_MAX · VMAX · gK^VEXP  (VEXP = 0.2: see docs/MECHANICS.md)
 *   zoom          vy = PUFF_VY · √gK                     (the same +0.57 u lift on every planet, longer hang when floaty)
 * Flight is a pure parabola (no drag): x += v·h + ½·a·h², v += a·h is EXACT for constant gravity.
 * Tinker's size is always 1 (size/psize kept for the renderer; setSize() is a no-op test hook).
 *
 * Extra fields beyond DESIGN §5 (optional for the renderer): tinker.squash (a damped jelly spring, + = squashed flat,
 * set on touchdown ∝ impact speed), dock.wobble (the pad's own spring after a landing), world.g / world.gK / world.gravName.
 *
 * CONFIG (units → why) — the full table with rationale is in docs/MECHANICS.md.
 */
(function (PGF) {
  'use strict';
  var M = Math, TAU = M.PI * 2, DEG = M.PI / 180;

  var CONFIG = {
    STEP: 1 / 120, GROUND_Y: 0, FIELD_W: 16, FIELD_H: 9,
    SLING: { x: 2.3, y: 2.9 },
    // slingshot + gravity
    G: 9, VMAX: 14, VEXP: 0.2, PULL_MAX: 1.8, PULL_MIN: 0.3, PULL_DOWN: 1.4, PULL_FWD: 0,
    PUFF_VY: 3.2, G_MIN: 0.5, G_MAX: 1.45,
    // Tinker
    R_TINKER: 0.45, R_GEM: 0.35, FOOT: 0.45, LAND_PAD: 0.15, SIZE_MAX: 1,
    // world bits
    BUMP_E: 0.7, CLOUDLET_R: 0.42, HILL_X: 4.6, HILL_TOP: 1.2, OUT_L: -1, OUT_R: 17.5,
    DOCK_TOP: 0.55, DOCK_GLIDE: 0.9,
    LAND_T: 1.2, PLOP_T: 1.2, FLOP_T: 0.8, LAND_KEEP: 0.3, FRICTION: 5, DECK_EDGE: 0.25,
    ROT_RATE: 7, TILT: 0.7, BONK_T: 0.5, BONK_SPIN: 11, BONK_DRAG: 4, PUFF_T: 0.45,
    PLOP_SQUASH: 0.75, PLOP_RATE: 6, MAX_FLIGHT: 8,
    SQUASH_W: 17, SQUASH_Z: 0.32, SQUASH_V: 12, WOBBLE_W: 11, WOBBLE_Z: 0.18,
    SHELL_BOB: 0.06, SHELL_BOB_T: 2.2, GOLD_P: 0.125,
    CLOUDLET_SPEED: [0.5, 0.9], CLOUDLET_Y: [2.5, 5.5], CLOUDLET_BOB: 0.18, CLOUDLET_BOB_T: 3.0,
    CLOUDLET_CLEAR_X: 5.4, CLOUDLET_CLEAR_Y: 5.2, CLOUDLET_FLAP: 2.5,
    MIN_DOCK_DX: 5, SHELL_Y: [1.0, 6.8], SHELL_MIN_X: 4.4, SHELL_GAP: 0.9,
    ARC_ANG: [34, 64], ARC_APEX: 6.5, ARC_WAIT: 1.0,
    LANDINGS_PER_LEVEL: 6, HEART_EVERY: 20, PREVIEW_DT: 0.06,
    POINTS: { fly: 1, gold: 3, land: 2, bull: 3, streakMax: 4 },
    LOOP_CAP: 3, LOOP_HW: 0.06, LOOP_AMP: 0.15, LOOP_PREVIEW: 0.08, LOOP_PERIOD: 0.06, LOOP_G: 0.12
  };
  CONFIG.R_NUBI = CONFIG.R_TINKER;        // legacy alias (render.js debug overlay)

  var DIFF = {
    easy:   { landings: 6, hearts: 6, heartEvery: 8, hwK: 1.4,  bullK: 1.2,  ampK: 0.5,  previewK: 1.6,  cloudletK: -1, cloudletSpeedK: 0.8 },
    normal: { landings: 9, hearts: 3, heartEvery: 20, hwK: 1.0,  bullK: 1.0,  ampK: 1.0,  previewK: 1.0,  cloudletK: 0, cloudletSpeedK: 1.0 },
    hard:   { landings: 9, hearts: 3, heartEvery: 25, hwK: 0.85, bullK: 0.85, ampK: 1.25, previewK: 0.75, cloudletK: 1, cloudletSpeedK: 1.2 }
  };

  var LEVELS = [
    { key: 'sprinkle', name: 'Sprinkle Moon',       g: 0.85, gravName: 'normal', x: [7.3, 13.8], hw: 1.8,  bull: 0.45, amp: 0,    period: 7.0, cloudlets: 0, PREVIEW: 34 },
    { key: 'gumdrop',  name: 'Gumdrop Planet',      g: 0.6,  gravName: 'floaty', x: [7.4, 14.0], hw: 1.45, bull: 0.4,  amp: 0.6,  period: 7.5, cloudlets: 0, PREVIEW: 28 },
    { key: 'cocoa',    name: 'Cocoa Planet',        g: 1.3,  gravName: 'heavy',  x: [7.8, 14.3], hw: 1.3,  bull: 0.35, amp: 0.85, period: 5.5, cloudlets: 1, PREVIEW: 18 },
    { key: 'nebula',   name: 'Cotton-Candy Nebula', g: 1.0,  gravName: 'normal', x: [8.3, 14.5], hw: 1.2,  bull: 0.32, amp: 0.95, period: 5.2, cloudlets: 2, PREVIEW: 13 }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function wrapAng(a) { while (a > M.PI) a -= TAU; while (a < -M.PI) a += TAU; return a; }
  function copy(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }

  // ---------- pull ↔ velocity (gravity aware) ----------
  /** full-pull launch speed on a planet with gravity factor gK */
  function vmaxFor(gK) { return CONFIG.VMAX * M.pow(gK || 1, CONFIG.VEXP); }
  function puffVy(gK) { return CONFIG.PUFF_VY * M.sqrt(gK || 1); }
  function clampPull(dx, dy) {
    var C = CONFIG;
    dx = M.min(+dx || 0, C.PULL_FWD); dy = M.max(+dy || 0, -C.PULL_DOWN);
    var L = M.sqrt(dx * dx + dy * dy);
    if (L > C.PULL_MAX) { dx *= C.PULL_MAX / L; dy *= C.PULL_MAX / L; }
    return { x: dx, y: dy };
  }
  /** the velocity a pull gives: v = −pull / PULL_MAX · VMAX·gK^VEXP (pull clamped like aim()) */
  function launchVelocity(dx, dy, gK) {
    var C = CONFIG, p = clampPull(dx, dy), k = vmaxFor(gK) / C.PULL_MAX;
    return { vx: -p.x * k, vy: -p.y * k };
  }
  /** pull that gives speed v in direction ang (radians) on gravity gK; null if the pull limits can't produce it */
  function pullFor(ang, v, gK) {
    var C = CONFIG, vm = vmaxFor(gK), k = C.PULL_MAX / vm;
    if (v > vm + 1e-9 || v <= 0) return null;
    var p = { x: -M.cos(ang) * v * k, y: -M.sin(ang) * v * k };
    if (p.x > C.PULL_FWD + 1e-9 || p.y < -C.PULL_DOWN - 1e-9) return null;
    return p;
  }

  // ---------- the physics (shared by everything) ----------
  /** body sub-step: constant gravity g, exact parabola */
  function stepBody(f, h, g) {
    f.x += f.vx * h; f.y += f.vy * h - 0.5 * g * h * h;
    f.vy -= g * h;
    f.flightT += h;
  }
  /** damped spring x'' = −w²x − 2zw·x' (semi-implicit Euler: stable for any h·w < 2) on o[k], o[k + 'V'] */
  function stepSpring(o, k, h, w, z) {
    var x = o[k], v = o[k + 'V'];
    if (x === 0 && v === 0) return;
    v += (-w * w * x - 2 * z * w * v) * h; x += v * h;
    if (M.abs(x) < 1e-4 && M.abs(v) < 1e-3) { x = 0; v = 0; }
    o[k] = x; o[k + 'V'] = v;
  }

  // ---------- moving things: pure functions of their own clock ----------
  function dockX(r, t) {
    var base = r.fromX + (r.baseX - r.fromX) * smooth(t / CONFIG.DOCK_GLIDE);
    return base + (r.amp > 0 ? r.amp * M.sin(TAU * t / r.period + r.phase) : 0);
  }
  function cloudletPos(g, t, out) {
    var C = CONFIG, span = C.OUT_R - C.OUT_L + 1, x = g.x0 + g.vx * t;
    x = C.OUT_L - 0.5 + (((x - (C.OUT_L - 0.5)) % span) + span) % span;       // wrap off-screen on both sides
    var y = g.baseY + C.CLOUDLET_BOB * M.sin(TAU * t / C.CLOUDLET_BOB_T + g.ph);
    var lift = 1 - smooth((x - C.CLOUDLET_CLEAR_X) / 1.6);                         // climb over the slingshot
    if (lift > 0) y = M.max(y, y + (C.CLOUDLET_CLEAR_Y - y) * lift);
    out.x = x; out.y = y;
    return out;
  }
  function gemY(l, t) { return l.y0 + CONFIG.SHELL_BOB * M.sin(TAU * t / CONFIG.SHELL_BOB_T + l.ph); }

  /** advance dock / cloudlets / shells by h (shared by the world and the predictor) */
  function stepMovers(ctx, h) {
    var r = ctx.dock, i;
    r.px = r.x; r.t += h; r.x = dockX(r, r.t);
    for (i = 0; i < ctx.cloudlets.length; i++) {
      var g = ctx.cloudlets[i]; g.px = g.x; g.py = g.y; g.t += h; cloudletPos(g, g.t, g);
      g.flap = (g.flap + h * CONFIG.CLOUDLET_FLAP) % 1;
    }
    for (i = 0; i < ctx.shells.length; i++) {
      var l = ctx.shells[i]; l.px = l.x; l.py = l.y; l.t += h; l.y = gemY(l, l.t);
    }
  }

  /** one flight sub-step for ctx {tinker, dock, cloudlets, shells, g}; returns null or an outcome {type, …};
   *  calls hit(kind, obj) for shells and cloudlets */
  function stepFlight(ctx, h, hit) {
    var C = CONFIG, f = ctx.tinker, i;
    var bot0 = f.y - C.FOOT;
    stepBody(f, h, ctx.g);
    // rotation: tumble after a bump, else an eased tilt along the velocity (superman pose, nose follows the arc)
    if (f.bonkT > 0) {
      f.rot = wrapAng(f.rot + f.spin * h); f.spin *= M.exp(-C.BONK_DRAG * h); f.bonkT -= h;
      if (f.bonkT <= 0) f.state = f.puffT > 0 ? 'puff' : 'fly';
    } else {
      var target = M.atan2(f.vy, M.abs(f.vx) + 1e-9) * C.TILT;
      f.rot = wrapAng(f.rot + wrapAng(target - f.rot) * (1 - M.exp(-C.ROT_RATE * h)));
    }
    if (f.puffT > 0) { f.puffT -= h; if (f.puffT <= 0 && f.bonkT <= 0) f.state = 'fly'; }
    // shells
    var rr = C.R_TINKER + C.R_GEM;
    for (i = ctx.shells.length - 1; i >= 0; i--) {
      var l = ctx.shells[i], dx = l.x - f.x, dy = l.y - f.y;
      if (dx * dx + dy * dy < rr * rr) { ctx.shells.splice(i, 1); hit('fly', l); }
    }
    // cloudlets: circle bounce off a moving circle (restitution BUMP_E along the normal)
    for (i = 0; i < ctx.cloudlets.length; i++) {
      var g = ctx.cloudlets[i], nx = f.x - g.x, ny = f.y - g.y, d = M.sqrt(nx * nx + ny * ny), R = C.R_TINKER + g.r;
      if (d < R && d > 1e-6) {
        nx /= d; ny /= d;
        var gvx = (g.x - g.px) / h, gvy = (g.y - g.py) / h;
        if (M.abs(gvx) > 5) gvx = 0;                                           // wrap jump: not a real speed
        var rvx = f.vx - gvx, rvy = f.vy - gvy, vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          f.vx -= (1 + C.BUMP_E) * vn * nx; f.vy -= (1 + C.BUMP_E) * vn * ny;
          f.x = g.x + nx * (R + 0.01); f.y = g.y + ny * (R + 0.01);
          f.spin = (nx * f.vy - ny * f.vx >= 0 ? 1 : -1) * C.BONK_SPIN; f.bonkT = C.BONK_T; f.state = 'bonk';
          hit('cloudlet', g);
        }
      }
    }
    var bot = f.y - C.FOOT, r = ctx.dock;
    if (f.vy < 0 && bot0 >= r.top && bot < r.top && M.abs(f.x - r.x) <= r.hw + C.LAND_PAD) {
      var k = (bot0 - r.top) / M.max(1e-9, bot0 - bot);                       // exact touchdown inside the step
      f.x -= f.vx * h * (1 - k); f.y = r.top + C.FOOT;
      return { type: 'land', x: f.x, y: f.y, off: f.x - r.x };
    }
    if (f.vy < 0 && f.x < C.HILL_X && bot0 >= C.HILL_TOP && bot < C.HILL_TOP) {
      f.y = C.HILL_TOP + C.FOOT;
      return { type: 'flop', x: f.x, y: f.y };
    }
    if (bot < C.GROUND_Y || f.x < C.OUT_L || f.x > C.OUT_R || f.flightT > C.MAX_FLIGHT) return { type: 'plop', x: f.x, y: f.y };
    return null;
  }

  /** body-only flight (no pickups, no cloudlets) under gravity g; where the bottom comes DOWN through height top.
   *  Returns {x, T, apex, vy} (x = −1e9 if it never comes down there within MAX_FLIGHT). */
  function bodyLand(x0, y0, vx, vy, top, g) {
    var C = CONFIG, h = C.STEP, f = { x: x0, y: y0, vx: vx, vy: vy, flightT: 0 };
    var apex = y0, n = M.ceil(C.MAX_FLIGHT / h);
    g = g || C.G;
    for (var i = 0; i < n; i++) {
      var b0 = f.y - C.FOOT, px = f.x;
      stepBody(f, h, g);
      if (f.y > apex) apex = f.y;
      var b = f.y - C.FOOT;
      if (f.vy < 0 && b0 >= top && b < top) {
        var k = (b0 - top) / M.max(1e-9, b0 - b);
        return { x: px + (f.x - px) * k, T: f.flightT - h * (1 - k), apex: apex, vy: f.vy };
      }
      if (b < top - 3 || f.x > 40) break;
    }
    return { x: -1e9, T: C.MAX_FLIGHT, apex: apex, vy: f.vy };
  }
  /** launch speed at angle ang (launch point = sling + pull) that lands Tinker's bottom on height top at x = X,
   *  on gravity factor gK. Illinois false position on v, using the real step. Returns {v, T, pull, x0, y0, vx, vy, apex}
   *  or null (pull is null when the pull limits can't make that speed). */
  function solveSpeed(ang, X, top, gK) {
    var C = CONFIG, S = C.SLING, vm = vmaxFor(gK), k = C.PULL_MAX / vm, c = M.cos(ang), sn = M.sin(ang), g = C.G * (gK || 1);
    top = top === undefined ? C.DOCK_TOP : top;
    function run(v) { return bodyLand(S.x - c * v * k, S.y - sn * v * k, v * c, v * sn, top, g); }
    var vmax = vm;
    if (sn > 0) vmax = M.min(vmax, C.PULL_DOWN / (sn * k));
    var vmin = C.PULL_MIN / k, v = clamp(0.7 * vm, vmin, vmax), r = run(v), fv = r.x - X, lo, hi, flo, fhi, i;
    // bracket: walk from a typical speed (×1.2 steps) until the landing point changes side of X
    if (fv < 0) { lo = v; flo = fv; for (i = 0; ; i++) { if (v >= vmax) return null; v = M.min(vmax, v * 1.2); r = run(v); fv = r.x - X; if (fv >= 0) break; lo = v; flo = fv; } hi = v; fhi = fv; }
    else { hi = v; fhi = fv; for (i = 0; ; i++) { if (v <= vmin) return null; v = M.max(vmin, v / 1.2); r = run(v); fv = r.x - X; if (fv <= 0) break; hi = v; fhi = fv; } lo = v; flo = fv; }
    var side = 0;
    for (i = 0; i < 40 && M.abs(fv) >= 1e-3 && hi - lo > 1e-7; i++) {   // Illinois false position
      v = flo < -1e8 ? 0.5 * (lo + hi) : (lo * fhi - hi * flo) / (fhi - flo);
      r = run(v); fv = r.x - X;
      if (fv < 0) { lo = v; flo = fv; if (side === -1) fhi *= 0.5; side = -1; }
      else { hi = v; fhi = fv; if (side === 1) flo *= 0.5; side = 1; }
    }
    return { v: v, T: r.T, pull: pullFor(ang, v, gK), x0: S.x - c * v * k, y0: S.y - sn * v * k, vx: v * c, vy: v * sn, apex: r.apex };
  }

  /** effective gravity factor of a level index (loops push it a little further from 1) */
  function levelGK(level) {
    var C = CONFIG, L = LEVELS[level % 4], lp = M.min(M.floor(level / 4), C.LOOP_CAP);
    return clamp(1 + (L.g - 1) * (1 + C.LOOP_G * lp), C.G_MIN, C.G_MAX);
  }

  function World(opts) { this.reset(opts); }
  World.CONFIG = CONFIG;
  World.DIFF = DIFF;
  World.LEVELS = LEVELS;
  World.solveSpeed = solveSpeed;
  World.bodyLand = bodyLand;
  World.pullFor = pullFor;
  World.launchVelocity = launchVelocity;
  World.vmaxFor = vmaxFor;
  World.puffVy = puffVy;
  World.levelGK = levelGK;
  World.dockX = dockX;
  World.padAt = function () { return CONFIG.LAND_PAD; };    // legacy (size is always 1)
  World.prototype.launchVelocity = function (dx, dy) { return launchVelocity(dx, dy, this.gK); };
  World.prototype.gravity = function () { return this.g; };
  World.prototype.gravityK = function () { return this.gK; };
  World.prototype.setLayout = function () {};       // the world has no pixels

  World.prototype.reset = function (opts) {
    opts = opts || {};
    var C = CONFIG;
    this.seed = opts.seed === undefined || opts.seed === null ? 1 : opts.seed;
    this.difficulty = DIFF[opts.difficulty] ? opts.difficulty : 'easy';
    this.D = DIFF[this.difficulty];
    this.rng = new PGF.RNG(this.seed);
    this.rDock = this.rng.fork('dock'); this.rGem = this.rng.fork('fly'); this.rCloudlet = this.rng.fork('cloudlet');
    this.time = 0; this.acc = 0; this.alpha = 0;
    this.events = [];
    this._id = 1;
    this.level = M.max(0, opts.level | 0);
    this.zone = this.level % 4; this.loop = M.floor(this.level / 4);
    this.score = 0; this.shellCount = 0; this.landings = 0; this.levelLandings = 0; this.shots = 0;
    this.streak = 0; this.bestStreak = 0;
    this.hearts = this.maxHearts = this.D.hearts;
    this.stats = { shells: 0, goldShells: 0, landings: 0, bulls: 0, plops: 0, puffs: 0, bumps: 0, hearts: 0,
      shots: 0, maxStreak: 0, flops: 0 };
    this.sling = { x: C.SLING.x, y: C.SLING.y };
    this.pull = null; this.puffed = false; this.fluttered = false;
    this.tinker = { x: C.SLING.x, y: C.SLING.y, vx: 0, vy: 0, px: C.SLING.x, py: C.SLING.y, rot: 0, prot: 0, state: 'sit',
      size: 1, psize: 1, spin: 0, bonkT: 0, puffT: 0, flightT: 0, squash: 0, squashV: 0 };
    this.dock = null;
    this.shells = []; this.cloudlets = [];
    this._pulled = false;
    this._setLevel(this.level, true);
    this._newShot(true);
  };

  /** effective level parameters for a level index (zone table × difficulty × loop) */
  World.prototype.levelParams = function (level) {
    if (level === undefined) level = this.level;
    var C = CONFIG, D = this.D, L = LEVELS[level % 4], lp = M.min(M.floor(level / 4), C.LOOP_CAP);
    var hw = L.hw * D.hwK * (1 - C.LOOP_HW * lp);
    var amp = L.amp * D.ampK * (1 + C.LOOP_AMP * lp);
    if (L.amp === 0 && lp > 0) amp = 0.3 * lp * D.ampK;                     // later loops: even Sprinkle Moon's pad drifts
    var xmin = M.max(L.x[0], C.SLING.x + C.MIN_DOCK_DX), xmax = M.min(L.x[1], C.FIELD_W - hw - 0.2);
    amp = M.min(amp, M.max(0, (xmax - xmin) / 2 - 0.3));
    var gK = levelGK(level);
    return {
      key: L.key, name: L.name, xmin: xmin, xmax: xmax, hw: hw, bull: L.bull * D.bullK,
      amp: amp, period: L.period * (1 - C.LOOP_PERIOD * lp),
      cloudlets: M.max(0, L.cloudlets + (L.cloudlets > 0 || lp > 0 ? D.cloudletK : 0) + (lp >= 2 && L.cloudlets === 0 ? 1 : 0)),   // playtest: Easy has one cloudlet fewer
      preview: L.PREVIEW * D.previewK * (1 - C.LOOP_PREVIEW * lp),
      gK: gK, g: C.G * gK, gravName: L.gravName
    };
  };

  World.prototype._setLevel = function (level, quiet) {
    this.level = level; this.zone = level % 4; this.loop = M.floor(level / 4);
    this.P = this.levelParams(level);
    this.levelName = this.P.name;
    this.gK = this.P.gK; this.g = this.P.g; this.gravName = this.P.gravName;
    this.levelLandings = 0;
    this._spawnCloudlets();
    if (!quiet) this._emit({ type: 'levelUp', zone: this.zone, level: this.level, loop: this.loop, g: this.gK, gravity: this.g, gravName: this.gravName });
  };

  World.prototype._spawnCloudlets = function () {
    var C = CONFIG, r = this.rCloudlet, n = this.P.cloudlets;
    this.cloudlets = [];
    for (var i = 0; i < n; i++) {
      var dir = r.sign(), sp = r.range(C.CLOUDLET_SPEED[0], C.CLOUDLET_SPEED[1]) * this.D.cloudletSpeedK;
      var band = (C.CLOUDLET_Y[1] - C.CLOUDLET_Y[0]) / n;
      var g = { id: this._id++, x0: r.range(6.5, 15) + i * 3.7, vx: dir * sp, baseY: C.CLOUDLET_Y[0] + band * (i + r.range(0.2, 0.8)),
        ph: r.range(0, TAU), t: 0, r: C.CLOUDLET_R, flap: 0, x: 0, y: 0, px: 0, py: 0 };
      cloudletPos(g, 0, g); g.px = g.x; g.py = g.y;
      this.cloudlets.push(g);
    }
  };

  World.prototype._emit = function (e) { this.events.push(e); };
  World.prototype.drainEvents = function () { var e = this.events; this.events = []; return e; };

  function resetTinker(n, sling) {
    n.x = n.px = sling.x; n.y = n.py = sling.y;
    n.vx = n.vy = 0; n.rot = n.prot = 0; n.spin = 0; n.bonkT = 0; n.puffT = 0; n.flightT = 0; n.state = 'sit';
    n.size = n.psize = 1;
  }

  // ---------- new shot: dock spot + shells on a solution arc for the current gravity ----------
  World.prototype._newShot = function (first) {
    var P = this.P, r = this.rDock;
    this.phase = 'aim'; this.phaseT = 0;
    this.pull = null; this.puffed = this.fluttered = false; this._pulled = false;
    resetTinker(this.tinker, this.sling);
    var lo = P.xmin + P.amp, hi = P.xmax - P.amp, base = lo < hi ? r.range(lo, hi) : 0.5 * (P.xmin + P.xmax);
    var old = this.dock, fromX = first || !old ? base : old.x;
    this.dock = { x: fromX, px: fromX, top: CONFIG.DOCK_TOP, hw: P.hw, bull: P.bull, baseX: base, fromX: fromX,
      amp: P.amp, period: P.period, phase: r.chance(0.5) ? 0 : M.PI, t: 0,           // sin(phase) = 0: x(0) = fromX, no jump
      wobble: old ? old.wobble : 0, wobbleV: old ? old.wobbleV : 0 };
    this.dock.x = this.dock.px = dockX(this.dock, 0);
    this._makeShells();
    if (!first) this._emit({ type: 'newShot', retry: false });
  };

  /** after a flop: Tinker hops back into the sling; dock (still drifting) and the remaining shells stay */
  World.prototype._retryShot = function () {
    this.phase = 'aim'; this.phaseT = 0; this.pull = null; this.puffed = this.fluttered = false; this._pulled = false;
    resetTinker(this.tinker, this.sling);
    this._emit({ type: 'newShot', retry: true });
  };

  /** a copy of the scene for the predictor (dock optionally parked at its spot, current cloudlets, given shells) */
  World.prototype._ctxCopy = function (shells, still) {
    var i, ctx = { dock: copy(this.dock), cloudlets: [], shells: [], g: this.g };
    if (still) { ctx.dock.amp = 0; ctx.dock.fromX = ctx.dock.baseX; ctx.dock.x = ctx.dock.baseX; }
    for (i = 0; i < this.cloudlets.length; i++) ctx.cloudlets.push(copy(this.cloudlets[i]));
    shells = shells || this.shells;
    for (i = 0; i < shells.length; i++) ctx.shells.push(copy(shells[i]));
    return ctx;
  };

  World.prototype._makeShells = function () {
    var C = CONFIG, r = this.rGem, dk = this.dock, self = this, gK = this.gK, wait = C.ARC_WAIT;
    this.shells = []; this.solution = null;
    function ok(x, y, list) {
      if (y < C.SHELL_Y[0] || y > C.SHELL_Y[1] || x < C.SHELL_MIN_X || x > C.FIELD_W - 0.4) return false;
      for (var j = 0; j < list.length; j++) {
        var dx = list[j].x - x, dy = list[j].y - y;
        if (dx * dx + dy * dy < C.SHELL_GAP * C.SHELL_GAP) return false;
      }
      return true;
    }
    function mkGem(x, y, bonus) {
      var gold = r.chance(C.GOLD_P);
      var l = { id: self._id++, x: x, y: y, y0: y, px: x, py: y, kind: gold ? 'gold' : 'fly',
        value: gold ? C.POINTS.gold : C.POINTS.fly, taken: false, t: 0, ph: r.range(0, TAU), bonus: !!bonus };
      l.y = l.py = gemY(l, 0);
      return l;
    }
    /** the path of a perfect shot released after `wait` s (parked dock, no cloudlets), sampled every step */
    function trace(pull, shells) {
      var ctx = self._ctxCopy(shells, true), path = []; ctx.cloudlets = [];
      var res = self._simulate(ctx, pull, wait, null, path);
      return { res: res, path: path };
    }
    var best = null;
    for (var tries = 0; tries < 56 && !best; tries++) {
      var wide = tries >= 32 && this.cloudlets.length > 0;                    // a cloudlet parked over the pad: try flatter arcs / the pad's ends
      var ang = r.range(wide ? 25 : C.ARC_ANG[0], C.ARC_ANG[1]) * DEG, X = dk.baseX + r.range(-1, 1) * (wide ? 0.75 : 0.35) * dk.hw;
      var sol = solveSpeed(ang, X, dk.top, gK);
      if (!sol || !sol.pull || sol.apex > C.ARC_APEX || sol.v > vmaxFor(gK) * 0.97) continue;
      if (tries < 52 && (tries < 32 ? this._arcHitsCloudlet(sol.pull, 0.5, 1.5) : this._arcHitsCloudlet(sol.pull, C.ARC_WAIT, C.ARC_WAIT))) continue;   // wide release window first, then just the expected one
      var tr = trace(sol.pull, []), path = tr.path, want = r.int(3, 5), pts = [], k;
      if (tr.res.type !== 'land' || path.length < 20) continue;
      for (k = 0; k < 60 && pts.length < want; k++) {
        var f = r.range(0.12, 0.9), p = path[M.floor(f * (path.length - 1))];
        var vl = M.sqrt(p.vx * p.vx + p.vy * p.vy) || 1, j = r.range(-0.12, 0.12);
        var x = p.x - p.vy / vl * j, y = p.y + p.vx / vl * j;                   // a tiny jitter across the arc
        if (y < dk.top + 1.0 + C.FOOT && f > 0.8) continue;                     // not sitting on the pad
        if (ok(x, y, pts)) pts.push({ x: x, y: y, f: f });
      }
      if (pts.length < 3) continue;
      pts.sort(function (a, b) { return a.f - b.f; });
      var arc = []; for (k = 0; k < pts.length; k++) arc.push(mkGem(pts[k].x, pts[k].y, false));
      var t2 = trace(sol.pull, arc);                                           // verify: the perfect shot takes them all
      if (t2.res.type !== 'land' || t2.res.shells !== arc.length) continue;
      best = { pull: sol.pull, ang: ang, arc: arc, T: t2.res.flightT };
    }
    if (!best) {                                                               // fallback: a plain 45° arc, no shells
      var fb = solveSpeed(45 * DEG, dk.baseX, dk.top, gK);
      this.solution = fb && fb.pull ? { pull: fb.pull, angle: 45 * DEG, T: fb.T, landX: dk.baseX, wait: wait, size: 1 } : null;
      return;
    }
    this.solution = { pull: best.pull, angle: best.ang, T: best.T, landX: dk.baseX, wait: wait, size: 1 };
    var all = best.arc.slice(), bonus = r.int(1, 2);
    for (var b = 0; b < 30 && bonus > 0; b++) {                                // off-arc bonus shells (a zoom / other angle)
      var a = best.arc[r.int(0, best.arc.length - 1)];
      var d = r.range(0.95, 1.5), side = r.chance(0.7) ? 1 : -1;
      var bx = a.x + r.range(-0.4, 0.4), by = a.y0 + side * d;
      if (ok(bx, by, all.map(function (q) { return { x: q.x, y: q.y0 }; }))) { all.push(mkGem(bx, by, true)); bonus--; }
    }
    this.shells = all;
  };

  /** does the shot with this pull pass close to a cloudlet for a release wA…wB s from now (0.5 s steps)? */
  World.prototype._arcHitsCloudlet = function (pull, wA, wB) {
    if (!this.cloudlets.length) return false;
    var C = CONFIG, h = C.STEP, v = launchVelocity(pull.x, pull.y, this.gK), i, w, p = { x: 0, y: 0 };
    var path = [], f = { x: this.sling.x + pull.x, y: this.sling.y + pull.y, vx: v.vx, vy: v.vy, flightT: 0 };
    for (i = 0; i < 1200 && (f.vy > 0 || f.y - C.FOOT > C.DOCK_TOP); i++) { stepBody(f, h, this.g); if (i % 5 === 0) path.push({ x: f.x, y: f.y, t: f.flightT }); }
    for (var c = 0; c < this.cloudlets.length; c++) {
      var g = this.cloudlets[c];
      for (w = wA; w <= wB + 1e-9; w += 0.5) for (i = 0; i < path.length; i++) {
        cloudletPos(g, g.t + w + path[i].t, p);
        var R = C.R_TINKER + g.r + 0.15, dx = path[i].x - p.x, dy = path[i].y - p.y;
        if (dx * dx + dy * dy < R * R) return true;
      }
    }
    return false;
  };

  // ---------- input ----------
  World.prototype.aim = function (dx, dy) {
    if (this.phase !== 'aim') return;
    this.pull = clampPull(dx, dy);
    if (!this._pulled) { this._pulled = true; this._emit({ type: 'pull' }); }
  };
  World.prototype.cancelAim = function () {
    if (this.phase !== 'aim') return;
    this.pull = null; this._pulled = false;
  };
  World.prototype.release = function () {
    if (this.phase !== 'aim' || !this.pull) return false;
    var C = CONFIG, p = this.pull, L = M.sqrt(p.x * p.x + p.y * p.y);
    if (L < C.PULL_MIN) { this.pull = null; this._pulled = false; return false; }
    var v = launchVelocity(p.x, p.y, this.gK), n = this.tinker;
    n.x = this.sling.x + p.x; n.y = this.sling.y + p.y;
    n.vx = v.vx; n.vy = v.vy; n.rot = M.atan2(v.vy, v.vx) * C.TILT * 0.5; n.state = 'fly'; n.flightT = 0;
    n.squash = -0.35; n.squashV = 0;                                         // the band's twang stretches him long
    this.pull = null; this._pulled = false; this.puffed = this.fluttered = false;
    this.phase = 'fly'; this.phaseT = 0;
    this.shots++; this.stats.shots++;
    this._emit({ type: 'launch', power: L / C.PULL_MAX });
    return true;
  };
  World.prototype.puff = function () {
    if (this.phase !== 'fly' || this.puffed) return false;
    var n = this.tinker, vy = puffVy(this.gK);
    if (n.vy > vy) return false;                                            // still shooting up: tap ignored, not used up
    n.vy = vy;
    n.puffT = CONFIG.PUFF_T; if (n.bonkT <= 0) n.state = 'puff';
    this.puffed = this.fluttered = true; this.stats.puffs++;
    this._emit({ type: 'puff' });
    return true;
  };
  World.prototype.flutter = World.prototype.puff;

  // ---------- preview ----------
  World.prototype.previewCount = function () {
    if (this.phase !== 'aim' || !this.pull) return 0;
    return M.max(3, M.round(this.P.preview));
  };
  /** predicted flight from the current pull, released now: the very same step code (current planet's gravity, shell
   *  pickups and cloudlet bumps included), sampled every dt (rounded to whole sub-steps); stops at the outcome */
  World.prototype.preview = function (n, dt) {
    var C = CONFIG, out = [];
    if (!this.pull || this.phase !== 'aim') return out;
    n = n === undefined ? this.previewCount() : n;
    var every = M.max(1, M.round((dt || C.PREVIEW_DT) / C.STEP)), steps = 0;
    var ctx = this._ctxCopy(null, false);
    this._simulate(ctx, this.pull, 0, null, null, function (f, o) {
      if (o) return true;
      if (++steps % every === 0) { out.push({ x: f.x, y: f.y, size: 1 }); if (out.length >= n) return true; }
      return false;
    });
    return out;
  };

  /** core predictor on ctx: release `pull` after `wait` s (movers continue), optional zoom at flight time puffAt;
   *  path (array) gets {x,y,vx,vy} per step; onStep(f, outcome) → true stops. Without pull it continues the current
   *  flight. Returns the outcome summary. */
  World.prototype._simulate = function (ctx, pull, wait, puffAt, path, onStep) {
    var C = CONFIG, h = C.STEP, i, f, t = 0, N = this.tinker, puffed = this.puffed, pv = puffVy(this.gK);
    if (pull) {
      f = { x: 0, y: 0, vx: 0, vy: 0, rot: 0, spin: 0, bonkT: 0, puffT: 0, flightT: 0, state: 'fly', size: 1, psize: 1 };
      var n = M.round((wait || 0) / h);
      for (i = 0; i < n; i++) { stepMovers(ctx, h); t += h; }
      var p = clampPull(pull.x, pull.y), v = launchVelocity(p.x, p.y, this.gK);
      f.x = this.sling.x + p.x; f.y = this.sling.y + p.y; f.vx = v.vx; f.vy = v.vy;
      puffed = false;
    } else {
      f = copy(N);
    }
    ctx.tinker = f;
    var res = { shells: 0, bumps: 0, value: 0 }, ft = 0;
    var hit = function (kind, o) { if (kind === 'fly') { res.shells++; res.value += o.value; } else res.bumps++; };
    for (var s = 0; s < 1200; s++) {
      if (puffAt !== undefined && puffAt !== null && !puffed && ft >= puffAt && f.vy <= pv) { f.vy = pv; puffed = true; }
      stepMovers(ctx, h); t += h; ft += h;
      var o = stepFlight(ctx, h, hit);
      if (path) path.push({ x: f.x, y: f.y, vx: f.vx, vy: f.vy, s: 1 });
      if (onStep && onStep(f, o)) { if (!o) return res; }
      if (o) {
        var dk = ctx.dock;
        res.type = o.type; res.x = o.x; res.y = o.y; res.t = t; res.flightT = f.flightT; res.dockX = dk.x; res.size = 1;
        res.off = o.type === 'land' ? o.off : f.x - dk.x; res.bull = o.type === 'land' && M.abs(o.off) <= dk.bull;
        return res;
      }
    }
    res.type = 'plop'; res.x = f.x; res.y = f.y; res.t = t; res.off = f.x - ctx.dock.x; res.dockX = ctx.dock.x; res.size = 1;
    return res;
  };

  /** legacy hook (size never changes): {size: 1, goal: 1} */
  World.prototype.sizeAfter = function () { return { size: 1, goal: 1 }; };

  /** Replay the future without touching the world: release `pull` after `wait` s (dock/cloudlets/shells keep moving),
   *  optional zoom at flight time `puffAt`. When pull is null and Tinker is flying, continue the current flight
   *  (puffAt then counts from now). Returns {type: 'land'|'plop'|'flop', x, y, t, off, bull, shells, value, bumps,
   *  dockX, flightT}. */
  World.prototype.predictShot = function (pull, wait, puffAt) {
    return this._simulate(this._ctxCopy(null, false), pull, wait, puffAt);
  };

  // ---------- simulation ----------
  World.prototype.update = function (dt) {
    var C = CONFIG;
    this.acc += M.min(M.max(+dt || 0, 0), 0.5);
    while (this.acc >= C.STEP) { this.acc -= C.STEP; this._step(C.STEP); }
    this.alpha = this.acc / C.STEP;
  };

  World.prototype._step = function (h) {
    var C = CONFIG, n = this.tinker;
    if (this.phase === 'over') { n.px = n.x; n.py = n.y; n.prot = n.rot; return; }
    this.time += h; this.phaseT += h;
    n.px = n.x; n.py = n.y; n.prot = n.rot;
    stepMovers(this, h);
    stepSpring(n, 'squash', h, C.SQUASH_W, C.SQUASH_Z);
    stepSpring(this.dock, 'wobble', h, C.WOBBLE_W, C.WOBBLE_Z);

    if (this.phase === 'aim') {
      n.x = this.sling.x + (this.pull ? this.pull.x : 0); n.y = this.sling.y + (this.pull ? this.pull.y : 0);
      n.state = this.pull ? 'pull' : 'sit';
      n.rot = this.pull ? M.atan2(-this.pull.y, -this.pull.x) * 0.25 : 0;   // a slight lean along the band
    } else if (this.phase === 'fly') {
      var self = this;
      var out = stepFlight(this, h, function (kind, o) { self._hit(kind, o); });
      if (out) this._outcome(out);
    } else if (this.phase === 'land') {
      var dk = this.dock, rel = n.x - dk.px;                                  // ride the pad
      if (n.vx !== 0) {
        var sg = n.vx > 0 ? 1 : -1, nv = n.vx - sg * C.FRICTION * h;
        n.vx = nv * sg > 0 ? nv : 0;
      }
      rel += n.vx * h;
      var edge = dk.hw - C.DECK_EDGE;
      if (rel > edge) { rel = edge; n.vx = 0; } else if (rel < -edge) { rel = -edge; n.vx = 0; }
      n.x = dk.x + rel; n.y = dk.top + C.FOOT;
      n.rot *= M.exp(-10 * h);
      if (this.phaseT >= C.LAND_T) {
        if (this.levelLandings >= (this.D.landings || C.LANDINGS_PER_LEVEL)) this._setLevel(this.level + 1, false);
        this._newShot(false);
      }
    } else if (this.phase === 'plop') {
      n.y += (C.GROUND_Y + C.FOOT * C.PLOP_SQUASH - n.y) * (1 - M.exp(-C.PLOP_RATE * h));
      n.vx *= M.exp(-6 * h); n.x += n.vx * h;
      n.rot *= M.exp(-8 * h);
      if (this.phaseT >= C.PLOP_T) {
        if (this.hearts <= 0) {
          this.phase = 'over'; this.phaseT = 0;
          this._emit({ type: 'gameOver', score: this.score });
        } else this._newShot(false);
      }
    } else if (this.phase === 'flop') {
      n.vx *= M.exp(-8 * h); n.x += n.vx * h; n.rot *= M.exp(-8 * h);
      n.y = C.HILL_TOP + C.FOOT;
      if (this.phaseT >= C.FLOP_T) this._retryShot();
    }
  };

  World.prototype._hit = function (kind, o) {
    var C = CONFIG;
    if (kind === 'fly') {
      o.taken = true;
      this.shellCount++; this.score += o.value;
      this.stats.shells++; if (o.kind === 'gold') this.stats.goldShells++;
      this._emit({ type: 'fly', x: o.x, y: o.y, value: o.value, kind: o.kind, count: this.shellCount, id: o.id });
      if (this.shellCount % (this.D.heartEvery || C.HEART_EVERY) === 0 && this.hearts < this.maxHearts) {
        this.hearts++; this.stats.hearts++;
        this._emit({ type: 'heartGain', hearts: this.hearts });
      }
    } else if (kind === 'cloudlet') {
      this.stats.bumps++;
      this._emit({ type: 'bump', x: this.tinker.x, y: this.tinker.y, id: o.id });
    }
  };

  /** squash on touchdown: ∝ impact speed (heavy planets land harder), 0.25 … 1 */
  function impact(n) { return clamp(M.abs(n.vy) / CONFIG.SQUASH_V, 0.25, 1); }

  World.prototype._outcome = function (o) {
    var C = CONFIG, n = this.tinker, dk = this.dock;
    this.phaseT = 0;
    if (o.type === 'land') {
      var bull = M.abs(o.off) <= dk.bull, hit = impact(n);
      this.streak++; this.bestStreak = M.max(this.bestStreak, this.streak); this.stats.maxStreak = this.bestStreak;
      var pts = C.POINTS.land + (bull ? C.POINTS.bull : 0) + M.min(C.POINTS.streakMax, this.streak - 1);
      this.score += pts; this.landings++; this.levelLandings++;
      this.stats.landings++; if (bull) this.stats.bulls++;
      n.vx = (n.vx - (dk.x - dk.px) / C.STEP) * C.LAND_KEEP;                 // relative to the pad
      n.squash = hit; n.squashV = 0; dk.wobble = 0.6 * hit; dk.wobbleV = 0;
      n.vy = 0; n.state = 'rain'; n.bonkT = 0; n.puffT = 0;
      this.phase = 'land';
      this._emit({ type: 'land', x: o.x, y: o.y, points: pts, bull: bull, streak: this.streak, impact: hit });
    } else if (o.type === 'flop') {
      this.streak = 0; this.stats.flops++;
      n.squash = 0.6 * impact(n); n.squashV = 0;
      n.vy = 0; n.vx *= 0.3; n.state = 'bonk'; n.bonkT = 0;
      this.phase = 'flop';
      this._emit({ type: 'flop', x: o.x, y: o.y });
    } else {
      this.streak = 0; this.stats.plops++;
      this.hearts = M.max(0, this.hearts - 1);
      n.squash = 0.5 * impact(n); n.squashV = 0;
      n.vy = 0; n.state = 'plop'; n.bonkT = 0; n.puffT = 0;
      n.x = clamp(n.x, -0.6, 16.6);
      this.phase = 'plop';
      this._emit({ type: 'plop', x: n.x, y: C.GROUND_Y });
      this._emit({ type: 'heartLost', hearts: this.hearts });
    }
  };

  World.prototype.gotoLevel = function (i) {
    i = M.max(0, i | 0);
    if (this.phase === 'over') return;
    this._setLevel(i, false);
    this._newShot(false);
  };

  /** test hook kept for old callers: Tinker's size is always 1 now */
  World.prototype.setSize = function () {};

  World.prototype.getState = function () {
    var f = this.tinker, r = this.dock, i, st = {};
    for (var s in this.stats) st[s] = this.stats[s];
    var shells = [], cloudlets = [];
    for (i = 0; i < this.shells.length; i++) { var l = this.shells[i]; shells.push({ id: l.id, x: l.x, y: l.y, kind: l.kind, value: l.value }); }
    for (i = 0; i < this.cloudlets.length; i++) { var g = this.cloudlets[i]; cloudlets.push({ id: g.id, x: g.x, y: g.y, vx: g.vx, r: g.r }); }
    return {
      time: this.time, phase: this.phase, phaseT: this.phaseT, difficulty: this.difficulty,
      level: this.level, zone: this.zone, loop: this.loop, levelName: this.P.name,
      g: this.gK, gravity: this.g, gravName: this.gravName,
      score: this.score, hearts: this.hearts, maxHearts: this.maxHearts, shellCount: this.shellCount,
      landings: this.landings, levelLandings: this.levelLandings, shots: this.shots, streak: this.streak, bestStreak: this.bestStreak,
      puffed: this.puffed, pull: this.pull ? { x: this.pull.x, y: this.pull.y } : null, previewCount: this.previewCount(),
      tinker: { x: f.x, y: f.y, vx: f.vx, vy: f.vy, rot: f.rot, state: f.state, size: 1, squash: f.squash },
      dock: { x: r.x, top: r.top, hw: r.hw, bull: r.bull, baseX: r.baseX, amp: r.amp, period: r.period },
      shells: shells, cloudlets: cloudlets, stats: st
    };
  };

  PGF.World = World;
})(window.PGF = window.PGF || {});
