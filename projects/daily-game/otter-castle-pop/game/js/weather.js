/* Tilly's Firefly Tower — TFT.Weather (floor ambience particles + gameplay fx, headless, deterministic)
 *
 *   const wx = new TFT.Weather({ width:960, height:540, seed });
 *   wx.setZone(z, { instant:false });            // alias wx.setSeason(); smooth hand-over (~2 s)
 *   wx.update(dt, { otter: w.otter, world: w });     // both optional (otter defaults to world.otter)
 *   wx.burst(kind, x, y, n, opts?);              // 'pop'|'sparkle'|'twinkle'|'dust'|'star'|'spark'|'confetti'|'crumb'
 *   wx.wheels(x, y, speed);                      // a puff of floor dust from the tray (one call = one puff)
 *   wx.particles  // [{ sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', color?, kind, zone, depth, flap? }]
 *   wx.ambient    // { tint: 'rgba(..)'|null, glow: 0..1 (bubble glow: cellar 0.3, banquet 0.2, clock 0.4, belfry 1) }
 *
 * `size` = drawn width in px. 'back' = behind the bubbles (sky band), 'front' = over everything.
 * Draw with translate(x,y) → rotate(rot) → scale(flipX, 1). Sprites = assets/default/particles/<name>.svg
 * (DESIGN §4.3: sparkle twinkle dust droplet mote shoot spark star crumb flake leaf fluff bird drip), plus 'dot'
 * (filled circle of diameter `size` in `color`) and 'confetti' (small rect size × size·0.55 in `color`).
 * depth: 0.5 = far layer (small, slow, faint), 1 = near layer. Bats (sprite 'bird') carry `flap` (−1..1) for an optional
 * scale-y wing wobble (the renderer may ignore it).
 *
 * Floors (DESIGN §5.2; sprite NAMES are the sister game's, the art is new — §4.3):
 *   cellar  = drifting dust bunnies ('fluff') + drips from the vault ('drip') + warm candle motes; glow 0.3
 *   banquet = warm glints under the chandelier ('sparkle', y 60–200) + motes + a little bat ('bird') gliding across the
 *             top every ~8 s (y 70–200, sine bob); glow 0.2
 *   clock   = drifting feathers ('leaf', pendulum / tumble flutter, some reach the floor and fade) + dust motes in the
 *             light shafts; glow 0.4
 *   belfry  = snow ('flake') in two depth layers + twinkling stars + a shooting star every 4–6 s + glowing motes; glow 1
 * MAGNET: the red-white sparks along the pull lines while w.magnet.t > 0 are drawn by render.js (its own fx list), so
 * Weather emits none on its own; burst('spark', …) is the one-shot ring for the 'magnet' event.
 *
 * AUTOMATIC FX (when update() gets env.otter; disable with new TFT.Weather({ auto:false })):
 *  - tray dust spray ('dust') while Tilly slides fast on the floor (rate ∝ speed above 170 px/s) — main.js
 *    does NOT need to call wheels() per frame (call it for an extra puff, e.g. on 'land').
 * POP DROPLETS: burst('pop', x, y, n) flings droplets that inherit the bubble's velocity. Pass
 *  opts {vx, vy} (the 'pop' event carries vx, vy); without opts the velocity is looked up from the popped
 *  bubble in the last world seen by update().
 * MAGNET SPARKS: burst('spark', x, y, n, { r }) = an outward ring of red-white magnet sparks starting at radius r
 *  (default 36): e.g. on the 'magnet' event at Tilly. CRUMBS: burst('crumb', …) = cream pumpkin seeds that bounce on
 *  the floor (on 'pumpkinland').
 *
 * update() runs fixed 1/60 s sub-steps with an accumulator, so the result is identical for any dt
 * partition (same seed + same calls + same env). Hard bound: MAX_PARTICLES = 176 (< 180).
 *
 * Motion models (docs/MECHANICS.md §7):
 *  - mote    : motes: velocity eases to random wander targets, gentle pulse
 *  - glint   : chandelier glints / belfry stars: fixed spot, sin² life
 *  - drift   : dust bunnies: steady sideways drift + slow bob, slight rock, wraps around
 *  - fall    : flakes / feathers: terminal fall + sinusoidal sway. Feathers flutter like a pendulum: they glide fastest
 *              through the bottom of each swing and hang at the ends, and their rotation follows the sway velocity
 *              (+ some tumble over). They land at `end` y, rest and fade, then start again at the top.
 *  - drip    : waits (invisible), grows as a hanging drop under the vault, then falls with gravity and fades at `end`
 *  - shoot   : shooting star: straight fast streak (rot = heading), fades in/out over its life
 *  - glider  : bat: glides left → right at 55–85 px/s with a gentle sine bob, fades at the edges
 *  - fx      : bursts: velocity + gravity + air drag, optional floor, size growth, fade
 */
(function (TFT) {
  'use strict';

  var TAU = Math.PI * 2;
  var MAX_PARTICLES = 176;          // hard bound (DESIGN §5.2: < 180)
  var FX_MAX = 80;                  // gameplay fx share of the budget
  var FLOOR = 492;
  var CONFETTI = ['#ff8fb1', '#ffd34d', '#7fe3d0', '#9be89b', '#c9a3ff', '#ffb36b'];
  var CRUMBS = ['#fff3d6', '#f6e2b8', '#ecd39a', '#fffaf0', '#e9cf9f'];   // pumpkin seeds (cream)
  var FX_G = 400;                   // px/s², fx gravity: floaty arcs (matches the game's floaty feel)
  var DRIP_G = 700;                 // px/s², vault drips

  // count = steady-state particles per emitter; shoot = shooting stars, bird = gliding birds ({ every: [a, b] s, y: [a, b] })
  // emitter kinds: mote (wander), glint (fixed twinkle), drift (fluff: sideways drift + bob), fall (flakes / leaves),
  //                drip (hangs, then falls with gravity)
  var ZONES = [
    { // 0 cellar — drifting dust bunnies, drips from the vault, warm candle motes
      ambient: { tint: [255, 200, 130, 0.04], glow: 0.3 },
      emitters: [
        { kind: 'drift', layer: 'back', count: 10, size: [10, 15], alpha: [0.5, 0.8], sprite: 'fluff', band: [140, 450], speed: [8, 20], depth: 0.5 },
        { kind: 'drift', layer: 'front', count: 3, size: [16, 22], alpha: [0.65, 0.9], sprite: 'fluff', band: [300, 475], speed: [16, 28], depth: 1 },
        { kind: 'drip', layer: 'back', count: 3, size: [7, 10], alpha: [0.6, 0.85], sprite: 'drip', band: [70, 150], end: [470, 492], wait: [1.5, 6], depth: 0.5 },
        { kind: 'mote', layer: 'back', count: 10, size: [6, 10], alpha: [0.35, 0.6], sprite: 'mote', band: [150, 470], speed: 6, depth: 0.5 }
      ]
    },
    { // 1 banquet — warm glints under the chandelier (high), motes, a little bat gliding across the top every ~8 s
      ambient: { tint: [255, 210, 150, 0.03], glow: 0.2 },
      emitters: [
        { kind: 'glint', layer: 'back', count: 14, size: [8, 14], alpha: [0.6, 0.95], sprite: 'sparkle', band: [60, 200], life: [0.6, 1.4], depth: 0.5 },
        { kind: 'mote', layer: 'back', count: 12, size: [6, 11], alpha: [0.35, 0.6], sprite: 'mote', band: [120, 470], speed: 9, depth: 0.5 },
        { kind: 'mote', layer: 'front', count: 3, size: [11, 15], alpha: [0.2, 0.35], sprite: 'mote', band: [200, 470], speed: 10, depth: 1 }
      ],
      bird: { every: [7, 9], y: [70, 200] }
    },
    { // 2 clock — drifting feathers (pendulum / tumble flutter), dust motes in the light shafts
      ambient: { tint: [150, 230, 220, 0.04], glow: 0.4 },
      emitters: [
        { kind: 'fall', layer: 'back', count: 9, size: [10, 14], alpha: [0.6, 0.85], sprite: 'leaf', band: [-20, 300], end: [330, 488], vt: [18, 28], sway: [18, 32], omega: [1.3, 2.0], tumble: true, depth: 0.5 },
        { kind: 'fall', layer: 'front', count: 4, size: [16, 21], alpha: [0.85, 1], sprite: 'leaf', band: [-20, 300], end: [486, 492], vt: [26, 38], sway: [26, 44], omega: [1.1, 1.8], tumble: true, depth: 1 },
        { kind: 'mote', layer: 'back', count: 12, size: [5, 9], alpha: [0.3, 0.55], sprite: 'mote', band: [120, 470], speed: 5, depth: 0.5 }
      ]
    },
    { // 3 belfry — snow in two depths, twinkling stars, shooting stars every 4–6 s, glowing motes
      ambient: { tint: [60, 90, 170, 0.07], glow: 1 },
      emitters: [
        { kind: 'fall', layer: 'back', count: 40, size: [4, 7], alpha: [0.35, 0.6], sprite: 'flake', band: [-20, 480], end: [400, 490], vt: [22, 36], sway: [5, 10], omega: [0.7, 1.3], depth: 0.5 },
        { kind: 'fall', layer: 'front', count: 9, size: [10, 15], alpha: [0.75, 0.95], sprite: 'flake', band: [-20, 480], end: [486, 492], vt: [70, 95], sway: [8, 16], omega: [0.9, 1.6], depth: 1 },
        { kind: 'glint', layer: 'back', count: 22, size: [6, 12], alpha: [0.55, 1], sprite: 'twinkle', band: [10, 200], life: [1.2, 3.2], depth: 0.5 },
        { kind: 'mote', layer: 'back', count: 10, size: [7, 12], alpha: [0.45, 0.8], sprite: 'mote', band: [160, 470], speed: 7, depth: 0.5 },
        { kind: 'mote', layer: 'front', count: 2, size: [11, 16], alpha: [0.3, 0.5], sprite: 'mote', band: [260, 480], speed: 8, depth: 1 }
      ],
      shoot: { every: [4, 6], y: [10, 170] }
    }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new TFT.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.auto = opts.auto !== false;
    this.rampIn = opts.rampIn || 2;
    this.rampOut = opts.rampOut || 1;
    this.stepH = 1 / 60;
    this._acc = 0;
    this.particles = [];
    this.ramp = [0, 0, 0, 0];
    this.zone = 0; this.season = 0;
    this.time = 0;
    this.ambient = { tint: null, glow: 0 };
    this._wheelAcc = 0; this._nFx = 0; this._shootT = 2; this._birdT = 3; this._world = null;
    this.setZone(opts.zone || opts.season || 0, { instant: true });
    for (var k = 0; k < 60; k++) this._step(this.stepH, null);   // pre-warm 1 s
    this.time = 0;
  }
  Weather.ZONES = ZONES;
  Weather.MAX = MAX_PARTICLES;
  Weather.SPRITES = ['sparkle', 'twinkle', 'dust', 'droplet', 'mote', 'shoot', 'spark', 'star', 'crumb',
    'flake', 'leaf', 'fluff', 'bird', 'drip', 'dot', 'confetti'];

  Weather.prototype.setZone = function (i, opts) {
    i = (((i | 0) % 4) + 4) % 4;
    var instant = opts && opts.instant, p, k;
    this.zone = this.season = i;
    if (instant) {
      for (k = this.particles.length - 1; k >= 0; k--) if (this.particles[k].zone >= 0) this.particles.splice(k, 1);
      this.ramp = [0, 0, 0, 0]; this.ramp[i] = 1;
      var ems = ZONES[i].emitters;
      for (var e = 0; e < ems.length; e++) for (k = 0; k < ems[e].count; k++) this._spawn(i, e, 'inside', 1);
    } else {
      for (k = 0; k < this.particles.length; k++) {
        p = this.particles[k];
        if (p.zone < 0) continue;
        if (p.zone !== i && !p.leaving) { p.leaving = true; p.leaveDelay = this.rng.range(0, 0.8); }
        else if (p.zone === i) p.leaving = false;
      }
    }
    var sh = ZONES[i].shoot, bd = ZONES[i].bird;
    this._shootT = sh ? this.rng.range(1, sh.every[0]) : 1e9;
    this._birdT = bd ? this.rng.range(1.5, 4) : 1e9;
    this._updateAmbient();
  };
  Weather.prototype.setSeason = Weather.prototype.setZone;

  /* --- spawning --- */
  Weather.prototype._base = function (zone, kind, sprite, layer, depth) {
    return {
      sprite: sprite, x: 0, y: 0, size: 0, size0: 0, rot: 0, flipX: 1, alpha: 0, layer: layer,
      depth: depth, zone: zone, emitter: -1, kind: kind, baseAlpha: 1, fade: 1, leaving: false, leaveDelay: 0,
      phase: 0, omega: 0, spin: 0, vx: 0, vy: 0, age: 0, life: 0, drag: 0, grow: 0, g: 0, floorY: 0
    };
  };

  Weather.prototype._spawn = function (zone, ei, where, fade) {
    if (this.particles.length >= MAX_PARTICLES) return null;
    var em = ZONES[zone].emitters[ei], r = this.rng;
    var p = this._base(zone, em.kind, em.sprite, em.layer, em.depth || (em.layer === 'front' ? 1 : 0.5));
    p.emitter = ei; p.fade = fade;
    p.baseAlpha = r.range(em.alpha[0], em.alpha[1]);
    this._init(p, em, where);
    this.particles.push(p);
    return p;
  };

  Weather.prototype._init = function (p, em, where) {
    var r = this.rng, W = this.width, inside = where === 'inside', band = em.band;
    p.size0 = p.size = r.range(em.size[0], em.size[1]);
    p.phase = r.range(0, TAU); p.age = 0; p.rot = 0; p.flipX = 1;
    switch (p.kind) {
      case 'mote':
        p.x = r.range(0, W); p.y = r.range(band[0], band[1]); p.band = band; p.speed = em.speed || 8;
        p.tvx = r.range(-1, 1) * p.speed; p.tvy = r.range(-0.7, 0.55) * p.speed; p.vx = p.tvx; p.vy = p.tvy;
        p.retarget = r.range(1, 3); p.omega = r.range(1.2, 2.6); p.spin = r.range(-0.5, 0.5);
        break;
      case 'glint':
        p.x = r.range(14, W - 14); p.y = r.range(band[0], band[1]);
        p.life = r.range(em.life[0], em.life[1]); p.age = inside ? r.range(0, p.life) : 0;
        p.rot = r.range(-0.3, 0.3); p.dim = em.dim || 0;
        break;
      case 'drift':      // fluff: drifts sideways with the breeze, bobs slowly
        p.x = inside ? r.range(-10, W + 10) : (r.chance(0.5) ? -12 : W + 12);
        p.y = r.range(band[0], band[1]); p.band = band;
        p.vx = r.range(em.speed[0], em.speed[1]) * (r.chance(0.75) ? 1 : -1);
        p.bob = r.range(6, 14); p.omega = r.range(0.6, 1.2); p.y0 = p.y; p.rot0 = r.range(-0.3, 0.3);
        p.flipX = r.chance(0.5) ? 1 : -1;
        break;
      case 'fall':       // flakes / leaves
        p.x = r.range(-20, W + 20); p.y = inside ? r.range(band[0], band[1]) : r.range(-30, -10);
        p.bx = p.x; p.vt = r.range(em.vt[0], em.vt[1]); p.A = r.range(em.sway[0], em.sway[1]);
        p.omega = r.range(em.omega[0], em.omega[1]) * r.sign(); p.endY = r.range(em.end[0], em.end[1]);
        p.tumble = !!em.tumble; p.landed = 0; p.rest = 1;
        p.spin = em.tumble ? (r.chance(0.3) ? r.range(2.5, 4.5) * r.sign() : 0) : r.range(-0.8, 0.8);
        p.rot0 = r.range(0, TAU); p.rot = p.rot0; p.flipX = r.chance(0.5) ? 1 : -1;
        if (p.y >= p.endY) p.y = p.endY - r.range(10, 80);
        break;
      case 'drip':       // waits, hangs (grows), falls
        p.x = r.range(40, W - 40); p.y0 = p.y = r.range(band[0], band[1]);
        p.wait = inside ? r.range(0, em.wait[1]) : r.range(em.wait[0], em.wait[1]);
        p.hang = 0.4; p.vy = 0; p.endY = r.range(em.end[0], em.end[1]); p.size = 0;
        break;
    }
  };

  /* --- motion --- */
  Weather.prototype._move = function (p, h) {
    var r = this.rng, W = this.width, e, u;
    p.age += h;
    switch (p.kind) {
      case 'mote':
        p.retarget -= h;
        if (p.retarget <= 0) { p.tvx = r.range(-1, 1) * p.speed; p.tvy = r.range(-0.7, 0.55) * p.speed; p.retarget = r.range(1, 3); }
        e = 1 - Math.exp(-0.8 * h);
        p.vx += (p.tvx - p.vx) * e; p.vy += (p.tvy - p.vy) * e;
        p.x += p.vx * h; p.y += p.vy * h;
        p.phase += p.omega * h; p.rot += p.spin * h;
        p.size = p.size0 * (0.85 + 0.15 * Math.sin(p.phase));
        if (p.x < -14) p.x += W + 28; else if (p.x > W + 14) p.x -= W + 28;
        if (p.y < p.band[0]) p.tvy = Math.abs(p.tvy); else if (p.y > p.band[1]) p.tvy = -Math.abs(p.tvy);
        break;
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._init(p, ZONES[p.zone].emitters[p.emitter], 'edge'); u = 0; }
        p.size = p.size0 * (0.5 + 0.7 * Math.sin(Math.PI * u));
        p.rot += 0.6 * h;
        break;
      case 'drift':
        p.x += p.vx * h; p.phase += p.omega * h;
        p.y = p.y0 + p.bob * Math.sin(p.phase);
        p.rot = p.rot0 + 0.25 * Math.sin(p.phase * 0.7);
        if (p.vx > 0 && p.x > W + 14) p.x -= W + 28; else if (p.vx < 0 && p.x < -14) p.x += W + 28;
        break;
      case 'fall':
        if (p.landed > 0) {                           // resting on the floor (or fading in the far layer): fade, restart
          p.landed += h;
          if (p.landed >= p.rest) this._init(p, ZONES[p.zone].emitters[p.emitter], 'edge');
          break;
        }
        p.phase += p.omega * h;
        var c = Math.cos(p.phase);
        if (p.tumble) {
          // pendulum flutter: fastest through the bottom of the swing (|cos| = 1), hanging at the ends;
          // the leaf tilts with its sway velocity (∝ cos) and a few tumble over and over
          p.y += p.vt * (0.3 + 1.1 * c * c) * h;
          p.rot0 += p.spin * h;
          p.rot = p.rot0 + 0.75 * c * (p.omega > 0 ? 1 : -1);
        } else {
          p.y += p.vt * h;
          p.rot += p.spin * h;
        }
        p.x = p.bx + p.A * Math.sin(p.phase);
        if (p.x < -30) { p.bx += W + 60; p.x += W + 60; } else if (p.x > W + 30) { p.bx -= W + 60; p.x -= W + 60; }
        if (p.y >= p.endY) { p.y = p.endY; p.landed = h; p.rest = p.tumble ? r.range(1.0, 1.8) : r.range(0.3, 0.6); }
        break;
      case 'drip':
        if (p.wait > 0) { p.wait -= h; p.size = 0; break; }
        if (p.hang > 0) { p.hang -= h; p.size = p.size0 * (1 - p.hang / 0.4); break; }
        p.vy += DRIP_G * h; p.y += p.vy * h; p.size = p.size0;
        if (p.y >= p.endY) this._init(p, ZONES[p.zone].emitters[p.emitter], 'edge');
        break;
      case 'shoot':
        p.x += p.vx * h; p.y += p.vy * h;
        break;
      case 'glider':
        p.x += p.vx * h; p.phase += p.omega * h;
        p.y = p.y0 + p.bob * Math.sin(p.phase * 0.35);
        p.flap = Math.sin(p.phase);
        p.rot = -0.08 * Math.cos(p.phase * 0.35);
        break;
      // ---- fx (zone −1) ----
      case 'fx':
        p.vy += p.g * h;
        e = Math.exp(-p.drag * h); p.vx *= e; p.vy *= e;
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * Math.max(0.1, 1 + p.grow * u);
        if (p.flutter) { p.phase += p.omega * h; p.flipX = Math.cos(p.phase); }
        if (p.floorY && p.y > p.floorY) { p.y = p.floorY; p.vy = -p.vy * (p.bounce || 0); p.vx *= 0.7; if (Math.abs(p.vy) < 20) p.vy = 0; }
        break;
    }
  };

  Weather.prototype._alphaOf = function (p) {
    var a = p.baseAlpha * clamp(p.fade, 0, 1), u;
    switch (p.kind) {
      case 'glint':
        u = clamp(p.age / p.life, 0, 1); a *= Math.pow(Math.sin(Math.PI * u), 2);
        if (p.dim) a *= 1 - p.dim * clamp(this.time / 40, 0, 1);   // optional slow dimming (emitter `dim`, unused now)
        break;
      case 'mote': a *= 0.6 + 0.4 * Math.sin(p.phase); break;
      case 'fall':
        if (p.landed > 0) a *= 1 - clamp(p.landed / p.rest, 0, 1);
        else if (p.y < 0) a *= clamp(1 + p.y / 30, 0, 1);
        break;
      case 'drip': if (p.wait > 0) a = 0; else if (p.y > p.endY - 30) a *= clamp((p.endY - p.y) / 30, 0, 1); break;
      case 'glider': a *= clamp(Math.min(p.x + 40, this.width + 40 - p.x) / 80, 0, 1); break;
      case 'shoot': u = clamp(p.age / p.life, 0, 1); a *= Math.min(1, u * 5) * (1 - u); break;
      case 'fx': u = clamp(p.age / p.life, 0, 1); a *= p.fadeIn ? Math.min(1, u * 6) * (1 - u) : 1 - u * u; break;
    }
    return clamp(a, 0, 1);
  };

  /* --- shooting stars (ambient, zone-owned) --- */
  Weather.prototype._shoot = function (zone) {
    if (this.particles.length >= MAX_PARTICLES - 8) return;
    var r = this.rng, sh = ZONES[zone].shoot, dir = r.sign();
    var p = this._base(zone, 'shoot', 'shoot', 'back', 0.5);
    p.emitter = -1; p.fade = 1; p.baseAlpha = r.range(0.75, 1);
    var sp = r.range(420, 620), ang = r.range(0.25, 0.5);   // heading below horizontal
    p.vx = dir * Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
    p.x = dir > 0 ? r.range(-40, this.width * 0.55) : r.range(this.width * 0.45, this.width + 40);
    p.y = r.range(sh.y[0], sh.y[1]);
    p.rot = Math.atan2(p.vy, p.vx); p.size0 = p.size = r.range(46, 70);
    p.life = r.range(0.7, 1.1);
    this.particles.push(p);
  };

  /* --- gliding bat (banquet, zone-owned, sprite 'bird'): left → right across the top --- */
  Weather.prototype._bird = function (zone) {
    if (this.particles.length >= MAX_PARTICLES - 8) return;
    var r = this.rng, bd = ZONES[zone].bird;
    var p = this._base(zone, 'glider', 'bird', 'back', 0.5);
    p.emitter = -1; p.fade = 1; p.baseAlpha = r.range(0.8, 1);
    p.x = -36; p.y0 = p.y = r.range(bd.y[0], bd.y[1]);
    p.vx = r.range(55, 85); p.bob = r.range(5, 10); p.omega = r.range(5, 7);
    p.size0 = p.size = r.range(22, 30); p.life = (this.width + 80) / p.vx; p.flap = 0;
    this.particles.push(p);
  };

  /* --- gameplay fx (zone −1, never part of a hand-over) --- */
  Weather.prototype._fx = function (sprite, layer) {
    if (this._nFx >= FX_MAX || this.particles.length >= MAX_PARTICLES) return null;
    var p = this._base(-1, 'fx', sprite, layer || 'front', 1);
    this.particles.push(p); this._nFx++;
    return p;
  };

  // velocity of the bubble that just popped near (x, y), from the last world seen by update()
  Weather.prototype._popVel = function (x, y) {
    var w = this._world, best = null, bd = 50 * 50;
    if (!w || !w.items) return null;
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.state !== 'pop' && it.state !== 'rise') continue;
      var dx = it.x - x, dy = it.y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = it; }
    }
    if (!best) return null;
    // a popped bubble keeps 20 % of its velocity: scale back up
    var k = best.state === 'pop' ? 5 : 1;
    return { vx: best.vx * k, vy: best.vy * k };
  };

  /** One-shot burst of n particles at (x, y). opts: { vx, vy } inherited velocity (pop droplets / dust). */
  Weather.prototype.burst = function (kind, x, y, n, opts) {
    var r = this.rng, p, i, a, sp;
    n = Math.max(1, Math.min(40, n | 0 || 8));
    var ivx = 0, ivy = 0;
    if (opts && (opts.vx || opts.vy)) { ivx = +opts.vx || 0; ivy = +opts.vy || 0; }
    else if (kind === 'pop') { var pv = this._popVel(x, y); if (pv) { ivx = pv.vx; ivy = pv.vy; } }
    for (i = 0; i < n; i++) {
      switch (kind) {
        case 'pop':          // bubble droplets: flung outward from the film, inherit the bubble's motion, floaty arcs
          p = this._fx('droplet', 'front'); if (!p) return;
          a = (i + r.range(-0.3, 0.3)) / n * TAU; sp = r.range(110, 210);
          p.x = x + Math.cos(a) * 24; p.y = y + Math.sin(a) * 24;
          p.vx = Math.cos(a) * sp + ivx * 0.8; p.vy = Math.sin(a) * sp + ivy * 0.8 - 40;
          p.g = FX_G; p.drag = 1.2; p.size0 = r.range(6, 11); p.grow = -0.4; p.life = r.range(0.45, 0.7);
          p.rot = a; p.spin = r.range(-3, 3); p.floorY = FLOOR;
          break;
        case 'sparkle': case 'twinkle':
          p = this._fx(kind, 'front'); if (!p) return;
          a = r.range(0, TAU); sp = kind === 'sparkle' ? r.range(90, 210) : r.range(25, 70);
          p.vx = Math.cos(a) * sp + ivx * 0.5; p.vy = Math.sin(a) * sp + ivy * 0.5 - (kind === 'twinkle' ? 30 : 0);
          p.drag = kind === 'sparkle' ? 3.5 : 1.2; p.g = kind === 'sparkle' ? 120 : -10;
          p.size0 = r.range(kind === 'sparkle' ? 10 : 7, kind === 'sparkle' ? 18 : 12); p.grow = -0.5;
          p.life = r.range(0.45, 0.85); p.spin = r.range(-4, 4); p.rot = r.range(0, TAU);
          break;
        case 'dust':         // floor-dust puffs: low, sideways, slow-settling (landing / pumpkin landing)
          p = this._fx('dust', 'front'); if (!p) return;
          a = r.sign() * r.range(0.1, 0.9); sp = r.range(40, 120);
          p.vx = Math.sign(a) * Math.cos(Math.abs(a)) * sp + ivx * 0.3; p.vy = -Math.sin(Math.abs(a)) * sp * 0.6 + ivy * 0.2;
          p.g = 60; p.drag = 2.6; p.size0 = r.range(12, 20); p.grow = 1.3; p.life = r.range(0.5, 0.9);
          p.baseAlpha = r.range(0.55, 0.8); p.rot = r.range(0, TAU); p.spin = r.range(-1, 1); p.floorY = FLOOR + 2;
          break;
        case 'star':         // dizzy stars: pop up and drift (bonk)
          p = this._fx('star', 'front'); if (!p) return;
          a = -Math.PI / 2 + r.range(-1.1, 1.1); sp = r.range(70, 150);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 140; p.drag = 2;
          p.size0 = r.range(12, 18); p.grow = -0.2; p.life = r.range(0.6, 0.95); p.spin = r.range(-5, 5); p.rot = r.range(0, TAU);
          break;
        case 'spark':        // magnet sparks: red-white (sprite), an even outward ring from radius opts.r
          p = this._fx('spark', 'front'); if (!p) return;
          a = (i + r.range(-0.25, 0.25)) / n * TAU; sp = r.range(130, 210);
          var r0 = opts && opts.r !== undefined ? +opts.r : 36;
          p.x = x + Math.cos(a) * r0; p.y = y + Math.sin(a) * r0;
          p.vx = Math.cos(a) * sp + ivx * 0.5; p.vy = Math.sin(a) * sp + ivy * 0.5; p.drag = 4.5; p.g = 0;
          p.size0 = r.range(9, 15); p.grow = -0.5; p.life = r.range(0.3, 0.5); p.rot = a; p.spin = r.range(-4, 4);
          break;
        case 'confetti':
          p = this._fx('confetti', 'front'); if (!p) return;
          a = -Math.PI / 2 + r.range(-0.9, 0.9); sp = r.range(220, 420);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 300; p.drag = 1.6;
          p.size0 = r.range(7, 11); p.grow = 0; p.life = r.range(1.4, 2.2); p.spin = r.range(-7, 7); p.rot = r.range(0, TAU);
          p.flutter = true; p.omega = r.range(7, 12); p.color = CONFETTI[i % CONFETTI.length]; p.floorY = FLOOR;
          break;
        case 'crumb':        // pumpkin seeds that bounce on the floor (a pumpkin lands)
          p = this._fx('crumb', 'front'); if (!p) return;
          a = -Math.PI / 2 + r.range(-1.3, 1.3); sp = r.range(80, 200);
          p.vx = Math.cos(a) * sp + ivx * 0.4; p.vy = Math.sin(a) * sp + ivy * 0.4; p.g = FX_G; p.drag = 1;
          p.size0 = r.range(6, 9); p.grow = 0; p.life = r.range(0.6, 1.0); p.spin = r.range(-8, 8); p.rot = r.range(0, TAU);
          p.color = CRUMBS[i % CRUMBS.length]; p.floorY = FLOOR; p.bounce = 0.3;
          break;
        default: return;
      }
      if (kind !== 'pop' && kind !== 'spark') { p.x = x + r.range(-4, 4); p.y = y + r.range(-4, 4); }
      p.size = p.size0; p.alpha = p.baseAlpha;
    }
  };

  /** A puff of floor dust from the tray at (x, y) (tray contact), sliding at `speed` px/s (signed). */
  Weather.prototype.wheels = function (x, y, speed) {
    var r = this.rng, s = +speed || 0, k = clamp(Math.abs(s) / 380, 0, 1.2);
    var p = this._fx('dust', 'front'); if (!p) return;
    var dir = s >= 0 ? 1 : -1;
    p.x = x - dir * r.range(8, 16); p.y = y - r.range(1, 4);
    p.vx = -dir * r.range(20, 60) * k + s * 0.15;          // kicked back, carried a little with her
    p.vy = -r.range(25, 70) * k;                             // low spray arc
    p.g = 160; p.drag = 2.2; p.size0 = p.size = r.range(7, 12) * (0.6 + 0.5 * k); p.grow = 1.4;
    p.life = r.range(0.4, 0.7); p.baseAlpha = r.range(0.45, 0.7); p.alpha = 0;
    p.rot = r.range(0, TAU); p.spin = r.range(-1.5, 1.5); p.fadeIn = true; p.floorY = FLOOR + 1;
  };

  /* --- per-step --- */
  Weather.prototype._step = function (h, env) {
    var i, p, b, otter = env && env.otter, r = this.rng;
    this.time += h;
    for (b = 0; b < 4; b++) {
      if (b === this.zone) this.ramp[b] = Math.min(1, this.ramp[b] + h / this.rampIn);
      else this.ramp[b] = Math.max(0, this.ramp[b] - h / this.rampOut);
    }
    if (this.auto && otter) {
      // tray dust spray while sliding fast on the floor
      var sp = Math.abs(otter.vx || 0);
      if (!otter.air && sp > 170) {
        this._wheelAcc += h * 18 * (sp - 170) / 210;
        while (this._wheelAcc >= 1) {
          this._wheelAcc -= 1;
          var bx = otter.board ? otter.board.x : otter.x;
          this.wheels(bx, FLOOR - 1, otter.vx);
        }
      } else this._wheelAcc = 0;
    }
    // shooting stars
    var sh = ZONES[this.zone].shoot;
    if (sh && this.ramp[this.zone] > 0.5) {
      this._shootT -= h;
      if (this._shootT <= 0) { this._shoot(this.zone); this._shootT = r.range(sh.every[0], sh.every[1]); }
    }
    // gliding bats
    var bd = ZONES[this.zone].bird;
    if (bd && this.ramp[this.zone] > 0.5) {
      this._birdT -= h;
      if (this._birdT <= 0) { this._bird(this.zone); this._birdT = r.range(bd.every[0], bd.every[1]); }
    }

    var ems = ZONES[this.zone].emitters, have = [];
    for (i = 0; i < ems.length; i++) have.push(0);
    for (i = 0; i < this.particles.length; i++) {
      p = this.particles[i];
      if (p.zone === this.zone && !p.leaving && p.emitter >= 0) have[p.emitter]++;
    }
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      this._move(p, h);
      if (p.zone < 0) {                                    // fx particles: fixed lifetime
        p.alpha = this._alphaOf(p);
        if (p.age >= p.life) { this.particles.splice(i, 1); this._nFx--; }
        continue;
      }
      if (p.kind === 'shoot' || p.kind === 'glider') {
        if (p.leaving) p.fade -= h / 0.6;
        p.alpha = this._alphaOf(p);
        if (p.age >= p.life || (p.leaving && (p.kind === 'shoot' || p.fade <= 0))) this.particles.splice(i, 1);
        continue;
      }
      if (p.fade < 1 && !p.leaving) p.fade = Math.min(1, p.fade + h / 0.9);
      if (p.leaving) { if (p.leaveDelay > 0) p.leaveDelay -= h; else p.fade -= h / 1.0; }
      p.alpha = this._alphaOf(p);
      if (p.leaving && p.fade <= 0) { this.particles.splice(i, 1); continue; }
    }
    for (i = 0; i < ems.length; i++) {
      var want = Math.round(ems[i].count * this.ramp[this.zone]);
      while (have[i] < want && this.particles.length < MAX_PARTICLES - 4) { this._spawn(this.zone, i, 'inside', 0); have[i]++; }
    }
  };

  Weather.prototype._updateAmbient = function () {
    var tot = 0, t = [0, 0, 0, 0], glow = 0, b;
    for (b = 0; b < 4; b++) tot += this.ramp[b];
    if (tot <= 0) tot = 1;
    for (b = 0; b < 4; b++) {
      var k = this.ramp[b] / tot, a = ZONES[b].ambient;
      t[0] += a.tint[0] * k; t[1] += a.tint[1] * k; t[2] += a.tint[2] * k; t[3] += a.tint[3] * k;
      glow += a.glow * k;
    }
    this.ambient.tint = t[3] > 0.002 ?
      'rgba(' + Math.round(t[0]) + ',' + Math.round(t[1]) + ',' + Math.round(t[2]) + ',' + t[3].toFixed(3) + ')' : null;
    this.ambient.glow = glow;
  };

  /** update(dt, { otter, world }) — both optional; otter defaults to world.otter. */
  Weather.prototype.update = function (dt, env) {
    if (!(dt > 0)) return;
    var h = this.stepH;
    if (env) {
      var w = env.world || null, hg = env.otter || (w && w.otter) || null;
      env = { otter: hg, world: w };
      if (w) this._world = w;
    }
    this._acc += dt;
    while (this._acc >= h - 1e-12) { this._acc -= h; this._step(h, env || null); }
    if (this._acc < 0) this._acc = 0;
    this._updateAmbient();
  };

  /** Steady-state particle count of a zone's own emitters (tests / debug). */
  Weather.prototype.fullCount = function (z) {
    var ems = ZONES[z].emitters, n = 0;
    for (var i = 0; i < ems.length; i++) n += ems[i].count;
    return n;
  };

  Weather.prototype.stats = function () {
    var o = { total: this.particles.length, back: 0, front: 0, fx: this._nFx, bySprite: {}, byKind: {} };
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      o[p.layer]++;
      o.bySprite[p.sprite] = (o.bySprite[p.sprite] || 0) + 1;
      o.byKind[p.kind] = (o.byKind[p.kind] || 0) + 1;
    }
    return o;
  };

  TFT.Weather = Weather;
})(window.TFT = window.TFT || {});
