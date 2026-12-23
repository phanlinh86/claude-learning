/* Pebble's Dino Catch — PD.Weather (season ambient particles + gameplay fx, headless, deterministic)
 *
 *   const wx = new PD.Weather({ width:960, height:540, seed });
 *   wx.setZone(z, { instant:false });            // alias wx.setSeason(); smooth hand-over (~2 s)
 *   wx.update(dt, { wind: w.wind, snail: w.snail, world: w });   // all optional
 *   wx.burst(kind, x, y, n, { dir });            // 'sparkle'|'twinkle'|'dizzy'('zap')|'puff'|'cannon'|'splash'|'confetti'|'sand'
 *   wx.jet(x, y, strength, { vx, face });        // Frog Hop grass bits at Pebble's feet (opts optional)
 *   wx.particles  // [{ sprite, x, y, size, rot, flipX, sy?, alpha, layer:'back'|'front', color?, kind, zone, depth }]
 *   wx.ambient    // { tint: 'rgba(..)'|null, fog: 0..1 }
 *
 * `size` = drawn width in px. 'back' = behind Mama / the reeds / items (sky + stream band), 'front' = over everything.
 * Draw with translate(x,y) → rotate(rot) → scale(flipX, sy ?? 1). Sprites = assets/default/particles/<name>.svg
 * (DESIGN §4.3: sparkle twinkle puff rain splash snowflake streak leaf petal dizzy mote sand), plus 'dot' (filled
 * circle of diameter `size` in `color`) and 'confetti' (small rect size × size·0.55 in `color`).
 * `sy` (< 1) is only set on the flat rain rings on the stream (a 'splash' squashed into an ellipse).
 * flipX in −1..1 (|flipX| ≥ 0.3) is a fake 3-D tumble for petals / leaves (scale x), ±1 for streaks.
 *
 * GRASS BITS: with env.snail given, update() kicks grass/dirt bits ('sand' sprite) up at Pebble's feet
 * automatically while snail.flame > 0 (the Frog Hop push), so the renderer does NOT need to call jet() per frame.
 * Call jet() only for an extra burst (e.g. on 'jetland'). Disable with new PD.Weather({ autoJet:false }).
 *
 * update() runs fixed 1/60 s sub-steps with an accumulator, so the result is identical for any dt
 * partition (same seed + same calls + same env). Hard bound: MAX_PARTICLES = 176 (< 180).
 *
 * Motion models (docs/MECHANICS.md §8):
 *  - petal   : spring blossom petals: slow terminal fall, pendulum sway x = x0 + A·sin φ, rocking rot + a 3-D
 *              flip (flipX = cos of a tumble phase), faster through the bottom of the swing; follows the wind
 *  - mote    : spring pollen drifting over the meadow: velocity eases to wander targets, gentle pulse
 *  - glint   : sun glints on the stream (y 392–432): fixed spot, sin² life (twinkle)
 *  - rain    : straight fast streaks, slant = wind + a base lean, 2 depth layers; front drops
 *              splash on the grass (y 488–496), back drops end on the stream (y 400–430) and leave small rings
 *  - flake   : snow: terminal fall, pendulum drift x = x0 + A·sin φ, tumble, 3 depth layers,
 *              follows the wind by depth (parallax)
 *  - streak  : wind wisps, speed ∝ wind level, alpha life fade, count ∝ wind level (+ preview in the
 *              telegraph direction while wind.warn > 0)
 *  - leaf    : maple leaves: falling-leaf pendulum carried by the wind (velocity relaxes to wind.x), they spin
 *              faster the harder they are blown, plus the 3-D flip
 *  - fx      : bursts (radial, drag), confetti (ballistic + air drag + flutter), 'cannon' = Mama's *hup*: a
 *              small dust puff at the nest + straw bits (ballistic), dizzy stars (orbit above the head),
 *              sand = grass bits (ballistic grains + a dust puff at the feet)
 */
(function (PD) {
  'use strict';

  var TAU = Math.PI * 2;
  var MAX_PARTICLES = 176;          // hard bound (DESIGN §5.2: < 180)
  var FX_MAX = 64;                  // gameplay fx share of the budget
  var FLOOR = 492;
  var CONFETTI = ['#ff8fb1', '#ffd34d', '#7fd3ff', '#9be89b', '#c9a3ff', '#ffb36b'];

  // count = steady-state particles per emitter
  var ZONES = [
    { // 0 sunny = Spring Blossom: sparse petals (back + front), pollen motes, a few glints on the stream
      ambient: { tint: [255, 236, 240, 0.03], fog: 0 },
      emitters: [
        { kind: 'petal', layer: 'back', count: 7, size: [8, 11], alpha: [0.55, 0.8], sprite: 'petal', depth: 0.5, fall: [16, 26] },
        { kind: 'petal', layer: 'front', count: 3, size: [13, 17], alpha: [0.8, 0.95], sprite: 'petal', depth: 1, fall: [26, 36] },
        { kind: 'mote', layer: 'back', count: 7, size: [5, 9], alpha: [0.3, 0.55], sprite: 'mote', band: [140, 440], depth: 0.5 },
        { kind: 'mote', layer: 'front', count: 2, size: [9, 13], alpha: [0.25, 0.4], sprite: 'mote', band: [160, 440], depth: 1 },
        { kind: 'glint', layer: 'back', count: 4, size: [8, 13], alpha: [0.5, 0.8], sprite: 'sparkle', band: [392, 432], depth: 0.4 }
      ]
    },
    { // 1 rain = Summer Showers — 2 depth layers
      ambient: { tint: [110, 140, 150, 0.07], fog: 0.06 },
      emitters: [
        { kind: 'rain', layer: 'back', count: 32, size: [9, 13], alpha: [0.3, 0.45], sprite: 'rain', depth: 0.45, fall: [470, 560], ring: 0.4 },
        { kind: 'rain', layer: 'front', count: 16, size: [16, 22], alpha: [0.55, 0.75], sprite: 'rain', depth: 1, fall: [760, 880], splash: true }
      ]
    },
    { // 2 wind = Autumn Breeze: streaks + many maple leaves
      ambient: { tint: [255, 200, 150, 0.035], fog: 0.02 },
      emitters: [
        { kind: 'streak', layer: 'back', count: 6, size: [44, 70], alpha: [0.45, 0.7], sprite: 'streak', depth: 0.5, band: [130, 420] },
        { kind: 'streak', layer: 'front', count: 5, size: [60, 92], alpha: [0.55, 0.85], sprite: 'streak', depth: 1, band: [150, 470] },
        { kind: 'leaf', layer: 'back', count: 12, size: [10, 14], alpha: [0.6, 0.85], sprite: 'leaf', depth: 0.55, fall: [18, 30] },
        { kind: 'leaf', layer: 'front', count: 7, size: [15, 21], alpha: [0.8, 1], sprite: 'leaf', depth: 1, fall: [28, 40] }
      ]
    },
    { // 3 snow = Winter Snow — 3 depth layers (size / speed / alpha by depth)
      ambient: { tint: [120, 105, 200, 0.06], fog: 0.04 },
      emitters: [
        { kind: 'flake', layer: 'back', count: 28, size: [5, 8], alpha: [0.4, 0.6], sprite: 'snowflake', depth: 0.3, fall: [16, 24] },
        { kind: 'flake', layer: 'back', count: 20, size: [9, 13], alpha: [0.6, 0.8], sprite: 'snowflake', depth: 0.6, fall: [28, 38] },
        { kind: 'flake', layer: 'front', count: 8, size: [15, 20], alpha: [0.7, 0.9], sprite: 'snowflake', depth: 1, fall: [46, 58] }
      ]
    }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // a fake 3-D tumble for flat things (scale x): cos of the phase, never thinner than 30 % (always readable)
  function flip(ph) { var c = Math.cos(ph); return c >= 0 ? Math.max(0.3, c) : -Math.max(0.3, -c); }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new PD.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.autoJet = opts.autoJet !== false;
    this.rampIn = opts.rampIn || 2;
    this.rampOut = opts.rampOut || 1;
    this.stepH = 1 / 60;
    this._acc = 0;
    this.particles = [];
    this.ramp = [0, 0, 0, 0];
    this.zone = 0; this.season = 0;
    this.time = 0;
    this.windX = 0; this.windLevel = 0; this.windDir = 1; this.windWarn = 0;
    this.ambient = { tint: null, fog: 0 };
    this._jetAcc = 0; this._nFx = 0;
    this.setZone(opts.zone || opts.season || 0, { instant: true });
    for (var k = 0; k < 60; k++) this._step(this.stepH, null);   // pre-warm 1 s
    this.time = 0;
  }
  Weather.ZONES = ZONES;
  Weather.MAX = MAX_PARTICLES;
  Weather.SPRITES = ['sparkle', 'twinkle', 'puff', 'rain', 'splash', 'snowflake', 'streak', 'leaf', 'petal', 'dizzy', 'mote', 'sand', 'dot', 'confetti'];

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
    this._updateAmbient();
  };
  Weather.prototype.setSeason = Weather.prototype.setZone;

  /* --- spawning --- */
  Weather.prototype._base = function (zone, kind, sprite, layer, depth) {
    return {
      sprite: sprite, x: 0, y: 0, size: 0, size0: 0, rot: 0, flipX: 1, alpha: 0, layer: layer,
      depth: depth, zone: zone, emitter: -1, kind: kind, baseAlpha: 1, fade: 1, leaving: false, leaveDelay: 0,
      phase: 0, omega: 0, amp: 0, spin: 0, vx: 0, vy: 0, age: 0, life: 0, x0: 0, drag: 0, grow: 0, g: 0
    };
  };

  Weather.prototype._spawn = function (zone, ei, where, fade) {
    if (this.particles.length >= MAX_PARTICLES) return null;
    var em = ZONES[zone].emitters[ei], r = this.rng;
    var p = this._base(zone, em.kind, em.sprite, em.layer, em.depth);
    p.emitter = ei; p.fade = fade;
    p.baseAlpha = r.range(em.alpha[0], em.alpha[1]);
    if (em.color) p.color = em.color;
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
        p.x = r.range(0, W); p.y = r.range(band[0], band[1]); p.band = band;
        p.tvx = r.range(-9, 9); p.tvy = r.range(-6, 5); p.vx = p.tvx; p.vy = p.tvy;
        p.retarget = r.range(1, 3); p.omega = r.range(1.2, 2.6); p.spin = r.range(-0.5, 0.5);
        break;
      case 'glint':
        p.x = r.range(20, W - 20); p.y = r.range(band[0], band[1]);
        p.life = r.range(1.0, 2.4); p.age = inside ? r.range(0, p.life) : 0;
        p.rot = r.range(-0.3, 0.3);
        break;
      case 'rain':
        p.vy = r.range(em.fall[0], em.fall[1]);
        p.floor = p.depth >= 1 ? r.range(488, 496) : r.range(400, 430);   // back drops end on the stream
        p.x = r.range(-60, W + 60);
        p.y = inside ? r.range(40, p.floor) : r.range(-40, 30);
        p.splash = !!em.splash; p.ringP = em.ring || 0;
        p.rot = -Math.atan2(p.vy * 0.1 + this.windX * 0.6 * p.depth, p.vy);
        break;
      case 'flake':
        p.fall = r.range(em.fall[0], em.fall[1]);
        p.omega = r.range(0.8, 1.6);                         // pendulum rate (rad/s)
        p.amp = r.range(8, 22) * (0.5 + 0.5 * p.depth);      // drift half-width (px)
        p.x0 = r.range(-20, W + 20); p.x = p.x0 + p.amp * Math.sin(p.phase);
        p.y = inside ? r.range(40, 500) : r.range(-30, -10);
        p.spin = r.range(0.3, 1.2) * r.sign(); p.rot = r.range(0, TAU);
        break;
      case 'streak':
        p.y = r.range(band[0], band[1]);
        p.x = inside ? r.range(0, W) : (this.windDir > 0 ? r.range(-120, W * 0.6) : r.range(W * 0.4, W + 120));
        p.life = r.range(0.8, 1.6); p.age = inside ? r.range(0, p.life) : 0;
        p.speed = r.range(0.8, 1.2);
        break;
      case 'leaf':
        p.fall = r.range(em.fall[0], em.fall[1]);
        p.omega = r.range(1.6, 2.6); p.amp = r.range(10, 22) * (0.6 + 0.4 * p.depth);
        if (inside) { p.x0 = r.range(0, W); p.y = r.range(80, 470); }
        else if (r.chance(0.6)) { p.x0 = this.windDir > 0 ? r.range(-40, -10) : r.range(W + 10, W + 40); p.y = r.range(100, 420); }
        else { p.x0 = r.range(0, W); p.y = r.range(-30, -10); }
        p.vx = this.windX * 0.9 * p.depth; p.x = p.x0;
        p.tphase = r.range(0, TAU); p.tomega = r.range(2, 4) * r.sign();
        p.spin = r.range(0.6, 1.4) * r.sign(); p.rot0 = r.range(0, TAU);
        break;
      case 'petal':
        p.fall = r.range(em.fall[0], em.fall[1]);
        p.omega = r.range(1.0, 1.8); p.amp = r.range(12, 26) * (0.6 + 0.4 * p.depth);
        if (inside) { p.x0 = r.range(-10, W + 10); p.y = r.range(60, 470); }
        else { p.x0 = r.range(-10, W + 10); p.y = r.range(-30, -10); }
        p.vx = this.windX * 0.9 * p.depth; p.x = p.x0 + p.amp * Math.sin(p.phase);
        p.tphase = r.range(0, TAU); p.tomega = r.range(1.5, 3) * r.sign(); p.rot0 = r.range(-0.6, 0.6);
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
        if (p.retarget <= 0) { p.tvx = r.range(-9, 9); p.tvy = r.range(-6, 5); p.retarget = r.range(1, 3); }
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
      case 'rain':
        p.vx = p.vy * 0.1 + this.windX * 0.6 * p.depth;     // base lean + wind
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot = -Math.atan2(p.vx, p.vy);
        if (p.y >= p.floor) {
          if (p.splash && p.fade > 0.5 && !p.leaving) this._splash(p.x, p.floor, 0.8);
          else if (p.ringP && p.fade > 0.5 && !p.leaving && r.chance(p.ringP)) this._ring(p.x, p.floor);
          if (p.leaving) { p.dead = true; break; }
          this._init(p, ZONES[p.zone].emitters[p.emitter], 'edge');
        }
        if (p.x < -80) p.x += W + 140; else if (p.x > W + 80) p.x -= W + 140;
        break;
      case 'flake':
        p.phase += p.omega * h;
        p.x0 += this.windX * 0.5 * p.depth * h;              // parallax: near flakes follow the wind more
        p.x = p.x0 + p.amp * Math.sin(p.phase);
        p.y += p.fall * (0.8 + 0.3 * Math.abs(Math.cos(p.phase))) * h;   // a bit faster through the swing bottom
        p.rot += p.spin * h;
        if (p.x0 < -30) p.x0 += W + 60; else if (p.x0 > W + 30) p.x0 -= W + 60;
        break;
      case 'streak': {
        var dir = this.windDir, lv = Math.max(this.windLevel, this.windWarn > 0 ? 0.6 : 0);
        p.x += dir * (180 + 420 * lv) * (0.55 + 0.45 * p.depth) * p.speed * h;
        p.y += Math.sin(p.phase + p.age * 2) * 6 * h;
        p.flipX = dir;
        if (p.age >= p.life) this._init(p, ZONES[p.zone].emitters[p.emitter], 'edge');
        break;
      }
      case 'leaf':
        e = 1 - Math.exp(-1.2 * h);
        p.vx += (this.windX * 0.9 * (0.5 + 0.5 * p.depth) - p.vx) * e;
        p.phase += p.omega * h;
        p.x0 += p.vx * h;
        p.x = p.x0 + p.amp * Math.sin(p.phase);
        p.y += p.fall * (0.5 + 0.7 * Math.abs(Math.cos(p.phase))) * h;
        // maple leaves tumble: a spin that grows with the push of the wind, on top of the pendulum rocking
        p.rot0 += p.spin * (0.4 + Math.abs(p.vx) / 60) * h;
        p.rot = p.rot0 + 0.6 * Math.cos(p.phase) + clamp(p.vx / 300, -0.5, 0.5);
        p.tphase += p.tomega * (1 + Math.abs(p.vx) / 120) * h;
        p.flipX = flip(p.tphase);
        break;
      case 'petal':
        e = 1 - Math.exp(-1.0 * h);
        p.vx += (this.windX * 0.9 * (0.5 + 0.5 * p.depth) - p.vx) * e;
        p.phase += p.omega * h;
        p.x0 += p.vx * h;
        p.x = p.x0 + p.amp * Math.sin(p.phase);
        // like a pendulum: slowest at the ends of the swing, fastest (and dropping most) through the middle
        p.y += p.fall * (0.4 + 0.8 * Math.abs(Math.cos(p.phase))) * h;
        p.rot = p.rot0 + 0.7 * Math.cos(p.phase);                  // the petal tilts into each swing
        p.tphase += p.tomega * h;
        p.flipX = flip(p.tphase);
        if (p.x0 < -40) p.x0 += W + 80; else if (p.x0 > W + 40) p.x0 -= W + 80;
        break;
      // ---- fx (zone −1) ----
      case 'fx':
        if (p.orbit) {                                     // dizzy stars circle above the head (ellipse), rising a little
          p.phase += p.omega * h; p.cy += p.vy * h;
          p.x = p.cx + p.amp * Math.cos(p.phase); p.y = p.cy + p.amp * 0.35 * Math.sin(p.phase);
          p.rot += p.spin * h;
          break;
        }
        if (p.windK) p.vx += (this.windX * p.windK - p.vx) * (1 - Math.exp(-1.5 * h));   // smoke drifts with the wind
        p.vy += p.g * h;
        e = Math.exp(-p.drag * h); p.vx *= e; p.vy *= e;
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * h;
        u = clamp(p.age / p.life, 0, 1);
        p.size = p.size0 * (1 + p.grow * u);
        if (p.flutter) { p.phase += p.omega * h; p.flipX = Math.cos(p.phase); }
        if (p.floorY && p.y > p.floorY) { p.y = p.floorY; p.vy = 0; p.vx *= 0.8; }
        break;
    }
  };

  Weather.prototype._outside = function (p) {
    var W = this.width, H = this.height, m = p.size + 20;
    switch (p.kind) {
      case 'flake': return p.y > FLOOR + 10;
      case 'leaf': return p.y > FLOOR + 6 || p.x < -m - 40 || p.x > W + m + 40;
      case 'petal': return p.y > FLOOR + 6;
      case 'streak': return p.x < -m - 140 || p.x > W + m + 140;
      default: return p.y > H + m;
    }
  };

  Weather.prototype._alphaOf = function (p) {
    var a = p.baseAlpha * clamp(p.fade, 0, 1), u;
    switch (p.kind) {
      case 'glint': u = clamp(p.age / p.life, 0, 1); a *= Math.pow(Math.sin(Math.PI * u), 2); break;
      case 'mote': a *= 0.6 + 0.4 * Math.sin(p.phase); break;
      case 'streak': {
        u = clamp(p.age / p.life, 0, 1);
        var lv = Math.max(this.windLevel, this.windWarn > 0 ? 0.6 : 0);
        a *= Math.sin(Math.PI * u) * clamp(0.15 + lv, 0, 1);
        break;
      }
      case 'flake': if (p.y > FLOOR - 12) a *= clamp((FLOOR + 10 - p.y) / 22, 0, 1); break;
      case 'fx': u = clamp(p.age / p.life, 0, 1); a *= p.fadeIn ? Math.min(1, u * 6) * (1 - u) : 1 - u * u; break;
    }
    return clamp(a, 0, 1);
  };

  /* --- gameplay fx (zone −1, never part of a hand-over) --- */
  Weather.prototype._fx = function (sprite, layer) {
    if (this._nFx >= FX_MAX || this.particles.length >= MAX_PARTICLES) return null;
    var p = this._base(-1, 'fx', sprite, layer || 'front', 1);
    this.particles.push(p); this._nFx++;
    return p;
  };
  Weather.prototype._splash = function (x, y, s) {
    var p = this._fx('splash', 'front');
    if (!p) return;
    p.x = x; p.y = y - 3; p.size0 = p.size = 10 * s + this.rng.range(0, 4); p.grow = 0.7; p.life = 0.28; p.baseAlpha = 0.7;
  };
  // a small flat ring where a back raindrop meets the stream (perspective: sy squashes it; nearer = bigger)
  Weather.prototype._ring = function (x, y) {
    var p = this._fx('splash', 'back');
    if (!p) return;
    p.x = x; p.y = y; p.size0 = p.size = this.rng.range(7, 11) * (0.7 + 0.3 * clamp((y - 400) / 30, 0, 1)); p.grow = 1.4;
    p.life = this.rng.range(0.4, 0.6); p.baseAlpha = 0.5; p.sy = 0.35;
  };

  /** One-shot burst of n particles at (x, y). opts.dir (±1) = cannon facing (smoke blows out that way). */
  Weather.prototype.burst = function (kind, x, y, n, opts) {
    var r = this.rng, p, i, a, sp, dir = opts && opts.dir ? (opts.dir < 0 ? -1 : 1) : 0;
    n = Math.max(1, Math.min(24, n | 0 || 8));
    if (kind === 'zap') kind = 'dizzy';                 // old name
    for (i = 0; i < n; i++) {
      switch (kind) {
        case 'sparkle': case 'twinkle':
          p = this._fx(kind, 'front'); if (!p) return;
          a = r.range(0, TAU); sp = kind === 'sparkle' ? r.range(90, 210) : r.range(25, 70);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - (kind === 'twinkle' ? 30 : 0);
          p.drag = kind === 'sparkle' ? 3.5 : 1.2; p.g = kind === 'sparkle' ? 120 : -10;
          p.size0 = r.range(kind === 'sparkle' ? 10 : 7, kind === 'sparkle' ? 18 : 12); p.grow = -0.5;
          p.life = r.range(0.45, 0.85); p.spin = r.range(-4, 4); p.rot = r.range(0, TAU);
          break;
        case 'dizzy':                                   // little stars circling above Pebble's head (a bonk, never hurt)
          p = this._fx('dizzy', 'front'); if (!p) return;
          p.orbit = true; p.cx = x; p.cy = y; p.amp = r.range(18, 26); p.phase = TAU * i / n + r.range(-0.2, 0.2);
          p.omega = 6.5; p.vy = -8; p.size0 = r.range(11, 16); p.grow = -0.2; p.life = r.range(0.8, 1.0);
          p.rot = r.range(0, TAU); p.spin = r.range(-3, 3);
          p.x = p.cx + p.amp * Math.cos(p.phase); p.y = p.cy + p.amp * 0.35 * Math.sin(p.phase); p.size = p.size0; p.alpha = p.baseAlpha;
          continue;
        case 'cannon':                                  // Mama's *hup*: a little dust puff at the nest (rises, drifts with the wind)…
          p = this._fx('puff', 'front'); if (!p) return;
          a = -Math.PI / 2 + r.range(-1.1, 1.1); sp = r.range(25, 70) * (i === 0 ? 0.4 : 1);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.drag = 1.6; p.g = -18; p.windK = 0.6;   // light dust: carried well
          p.size0 = r.range(10, 17); p.grow = 1.1; p.life = r.range(0.55, 0.85); p.baseAlpha = r.range(0.55, 0.75);
          p.rot = r.range(0, TAU); p.spin = r.range(-0.8, 0.8); p.color = '#e9d9a8';
          if (i % 2 === 0) {                            // …and a straw bit flicked up out of the nest (ballistic, tumbling)
            var q = this._fx('sand', 'front');
            if (q) {
              var qa = -Math.PI / 2 + r.range(-0.8, 0.8);
              q.x = x + r.range(-8, 8); q.y = y + r.range(-3, 3); q.vx = Math.cos(qa) * r.range(50, 110); q.vy = Math.sin(qa) * r.range(80, 150);
              q.g = 380; q.drag = 1.2; q.size0 = q.size = r.range(6, 9); q.grow = -0.2; q.life = r.range(0.5, 0.75);
              q.baseAlpha = q.alpha = r.range(0.8, 0.95); q.rot = r.range(0, TAU); q.spin = r.range(-8, 8); q.color = '#d9b45a';
            }
          }
          break;
        case 'sand':
          this._sand(x, y, 0, 1, 1); continue;
        case 'puff':
          p = this._fx('puff', 'front'); if (!p) return;
          a = r.range(0, TAU); sp = r.range(20, 70);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6 - 15; p.drag = 2.5; p.g = 0;
          p.size0 = r.range(14, 22); p.grow = 1.2; p.life = r.range(0.45, 0.8); p.baseAlpha = 0.85; p.rot = r.range(0, TAU); p.spin = r.range(-1, 1);
          break;
        case 'splash':
          p = this._fx('splash', 'front'); if (!p) return;
          p.vx = r.range(-15, 15); p.vy = 0; p.size0 = r.range(12, 18); p.grow = 0.8; p.life = r.range(0.25, 0.4); p.baseAlpha = 0.8;
          p.drag = 2;
          break;
        case 'confetti':
          p = this._fx('confetti', 'front'); if (!p) return;
          a = -Math.PI / 2 + r.range(-0.9, 0.9); sp = r.range(220, 420);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 380; p.drag = 1.6;
          p.size0 = r.range(7, 11); p.grow = 0; p.life = r.range(1.4, 2.2); p.spin = r.range(-7, 7); p.rot = r.range(0, TAU);
          p.flutter = true; p.omega = r.range(7, 12); p.color = CONFETTI[i % CONFETTI.length]; p.floorY = FLOOR;
          break;
        default: return;
      }
      p.x = x + r.range(-4, 4); p.y = y + r.range(-4, 4); p.size = p.size0; p.alpha = p.baseAlpha;
    }
  };

  // one ballistic sand clump + (sometimes) a dust puff, kicked from the sand at (x, y)
  Weather.prototype._sand = function (x, y, vx0, s, side) {
    var r = this.rng, p = this._fx('sand', 'front');
    if (!p) return;
    var sd = side || r.sign();
    p.x = x + r.range(-6, 6); p.y = y + r.range(-2, 2);
    p.vx = sd * r.range(30, 95) * (0.6 + 0.4 * s) + vx0 * 0.3; p.vy = -r.range(50, 120) * (0.6 + 0.4 * s);
    p.g = 420; p.drag = 1.5; p.floorY = FLOOR + 2;
    p.size0 = p.size = r.range(6, 10); p.grow = -0.2; p.life = r.range(0.45, 0.75); p.baseAlpha = r.range(0.75, 0.95);
    p.rot = r.range(0, TAU); p.spin = r.range(-6, 6); p.alpha = p.baseAlpha;
    if (r.chance(0.5)) {
      var q = this._fx('puff', 'front'); if (!q) return;
      q.x = x + r.range(-8, 8); q.y = y - r.range(0, 4);
      q.vx = sd * r.range(10, 40) + vx0 * 0.2; q.vy = -r.range(10, 30); q.drag = 3; q.g = -10;
      q.size0 = q.size = r.range(10, 15) * (0.7 + 0.3 * s); q.grow = 1.2; q.life = r.range(0.4, 0.65);
      q.baseAlpha = r.range(0.45, 0.65); q.rot = r.range(0, TAU); q.spin = r.range(-1, 1); q.fadeIn = true; q.alpha = 0;
      q.color = '#e8d3a2';                            // sand-tinted dust (renderer may tint; sprite is 'puff')
    }
  };

  /** Frog Hop grass bits at Pebble's feet (x, y = the sand under the springs): grains kicked out to both sides. */
  Weather.prototype.jet = function (x, y, strength, o) {
    var s = clamp(strength === undefined ? 1 : strength, 0, 1), n = 1 + Math.round(2 * s);
    o = o || {};
    var vx0 = o.vx || 0, gy = FLOOR - 2;                 // the sand under the springs (y is accepted for API compatibility)
    for (var i = 0; i < n; i++) this._sand(x, gy, vx0, s, i % 2 ? 1 : -1);
  };

  /* --- per-step --- */
  Weather.prototype._step = function (h, env) {
    var i, p, b, wind = env && env.wind, sn = env && env.snail;
    this.time += h;
    for (b = 0; b < 4; b++) {
      if (b === this.zone) this.ramp[b] = Math.min(1, this.ramp[b] + h / this.rampIn);
      else this.ramp[b] = Math.max(0, this.ramp[b] - h / this.rampOut);
    }
    // wind follows the world (eased a little so particles never snap)
    var wx = wind ? (+wind.x || 0) : 0;
    this.windX += (wx - this.windX) * (1 - Math.exp(-3 * h));
    this.windLevel = wind && wind.level !== undefined ? clamp(+wind.level || 0, 0, 1) : clamp(Math.abs(this.windX) / 110, 0, 1);
    this.windWarn = wind ? (+wind.warn || 0) : 0;
    if (Math.abs(this.windX) > 6) this.windDir = this.windX > 0 ? 1 : -1;
    else if (this.windWarn > 0 && wind && wind.nextDir) this.windDir = wind.nextDir;
    // automatic sand kicked up at the feet while the springs push (only near the sand: the first ~40 px of the hop)
    if (this.autoJet && sn && sn.flame > 0.02 && (sn.y || 430) > 390) {
      this._jetAcc += h * 30 * sn.flame;
      while (this._jetAcc >= 1) {
        this._jetAcc -= 1;
        this.jet(sn.x, FLOOR - 2, sn.flame, { face: sn.face || 1, vx: sn.vx || 0 });
      }
    } else this._jetAcc = 0;

    var ems = ZONES[this.zone].emitters, have = [];
    for (i = 0; i < ems.length; i++) have.push(0);
    for (i = 0; i < this.particles.length; i++) {
      p = this.particles[i];
      if (p.zone === this.zone && !p.leaving) have[p.emitter]++;
    }
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      this._move(p, h);
      if (p.zone < 0) {                                    // fx particles: fixed lifetime
        p.alpha = this._alphaOf(p);
        if (p.age >= p.life) { this.particles.splice(i, 1); this._nFx--; }
        continue;
      }
      if (p.dead) { this.particles.splice(i, 1); continue; }
      if (p.fade < 1 && !p.leaving) p.fade = Math.min(1, p.fade + h / 0.9);
      if (p.leaving) { if (p.leaveDelay > 0) p.leaveDelay -= h; else p.fade -= h / 1.0; }
      p.alpha = this._alphaOf(p);
      if (p.leaving && p.fade <= 0) { this.particles.splice(i, 1); continue; }
      if (this._outside(p)) {
        var em = ZONES[p.zone].emitters[p.emitter];
        var target = Math.round(em.count * this.ramp[p.zone]);
        if (!p.leaving && p.zone === this.zone && have[p.emitter] <= target) { this._init(p, em, 'edge'); p.fade = 1; }
        else { this.particles.splice(i, 1); if (!p.leaving && p.zone === this.zone) have[p.emitter]--; }
      }
    }
    for (i = 0; i < ems.length; i++) {
      var want = Math.round(ems[i].count * this.ramp[this.zone]);
      while (have[i] < want && this.particles.length < MAX_PARTICLES) { this._spawn(this.zone, i, 'inside', 0); have[i]++; }
    }
  };

  Weather.prototype._updateAmbient = function () {
    var tot = 0, t = [0, 0, 0, 0], fog = 0, b;
    for (b = 0; b < 4; b++) tot += this.ramp[b];
    if (tot <= 0) tot = 1;
    for (b = 0; b < 4; b++) {
      var k = this.ramp[b] / tot, a = ZONES[b].ambient;
      t[0] += a.tint[0] * k; t[1] += a.tint[1] * k; t[2] += a.tint[2] * k; t[3] += a.tint[3] * k;
      fog += a.fog * k;
    }
    this.ambient.tint = t[3] > 0.002 ?
      'rgba(' + Math.round(t[0]) + ',' + Math.round(t[1]) + ',' + Math.round(t[2]) + ',' + t[3].toFixed(3) + ')' : null;
    this.ambient.fog = fog;
  };

  /** update(dt, { wind:{x,level,warn,nextDir}, snail:{x,y,vx,face,flame}, world }) — all optional. */
  Weather.prototype.update = function (dt, env) {
    if (!(dt > 0)) return;
    var h = this.stepH;
    if (env && !env.wind && env.world) env = { wind: env.world.wind, snail: env.snail || env.world.snail };
    if (env && !env.snail && env.world) env = { wind: env.wind, snail: env.world.snail };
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

  PD.Weather = Weather;
})(window.PD = window.PD || {});
