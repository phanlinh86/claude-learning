/* Ember's Aurora Hop — EAH.Weather (headless particles; no DOM)
 *
 *   const wx = new EAH.Weather({ width: 960, height: 540, seed });
 *   wx.setLevel(zone, { instant })      // 0 moon, 1 glacier, 2 aurora, 3 star (smooth ≈1.5 s hand-over)
 *   wx.update(dt, scrollSpeed, day)     // day = world.day (optional: uses day.light; night motes fade in as light drops)
 *   wx.splash(x, y, n)                  // icy droplets arcing up and falling back + a few ice crystals
 *   wx.burst(kind, x, y, n)             // 'sparkle' | 'drop' | 'crystal' | 'snow' | 'glow'
 *   wx.flap(x, y)                       // wing flap (double hop): two little snow puffs under the wings
 *   wx.particles → [{ sprite, x, y, size, rot, flipX, alpha, layer }]   (+ private fields)
 *
 * Screen px like EAH.World. `size` = drawn WIDTH in px (every sprite is square: snow 16, drop 16, crystal 24,
 * sparkle 32, glow 16, mist 64, star 12). rot is radians, clockwise. Layers: 'back' (behind the far scenery),
 * 'mid' (between the mid scenery and the platforms), 'front' (over everything, sparse). Ambient particles live in
 * x ∈ [−pad, width+pad] (pad 160) so letterboxed wide screens are covered. Hard cap 260 (transients replace the
 * oldest transient when full, never the ambient weather). Ambient particles wrap around, so the count stays steady;
 * own RNG (not part of world determinism).
 *
 * Snow: falls at a steady speed with a sinusoidal sideways sway (amplitude and period per flake) and depth layers:
 * far = small, slow, faint, moves with the far parallax; near = big, faster, brighter.
 */
(function (EAH) {
  'use strict';

  var TAU = Math.PI * 2;
  var CAP = 260;
  var PAD = 160;
  var PAR = { back: 0.3, mid: 0.6, front: 1.1 };   // scroll parallax per layer
  var SPRITES = ['snow', 'drop', 'crystal', 'sparkle', 'glow', 'mist', 'star'];

  // ambient emitters per zone: n = steady count, size = drawn width px, fall px/s, sway = [amp px, Hz],
  // night: 0 always, 1 only at night (alpha × night amount), day: 1 fades out at night (rare)
  var ZONES = [
    [ // 0 Snowball Moon: light snowfall, big slow flakes in depth layers
      { kind: 'snow', sprite: 'snow', layer: 'back', n: 50, size: [4, 7], alpha: [0.35, 0.55], fall: [22, 38], sway: [10, 0.25] },
      { kind: 'snow', sprite: 'snow', layer: 'mid', n: 26, size: [8, 12], alpha: [0.6, 0.85], fall: [38, 58], sway: [16, 0.3] },
      { kind: 'snow', sprite: 'snow', layer: 'front', n: 8, size: [14, 20], alpha: [0.75, 0.95], fall: [60, 85], sway: [22, 0.35] }
    ],
    [ // 1 Glacier: sparkling ice crystals drifting + light snow
      { kind: 'snow', sprite: 'snow', layer: 'back', n: 36, size: [4, 6], alpha: [0.3, 0.5], fall: [26, 40], sway: [10, 0.3] },
      { kind: 'snow', sprite: 'snow', layer: 'mid', n: 14, size: [7, 10], alpha: [0.55, 0.8], fall: [40, 60], sway: [14, 0.35] },
      { kind: 'crystal', sprite: 'crystal', layer: 'mid', n: 16, size: [9, 15], alpha: [0.55, 0.9], fall: [8, 18], sway: [26, 0.18] },
      { kind: 'crystal', sprite: 'crystal', layer: 'front', n: 4, size: [16, 22], alpha: [0.6, 0.9], fall: [14, 24], sway: [30, 0.2] }
    ],
    [ // 2 Aurora: snow + slow swirls of glow motes at night
      { kind: 'snow', sprite: 'snow', layer: 'back', n: 44, size: [4, 6.5], alpha: [0.35, 0.55], fall: [24, 40], sway: [12, 0.28] },
      { kind: 'snow', sprite: 'snow', layer: 'mid', n: 22, size: [8, 12], alpha: [0.6, 0.85], fall: [40, 62], sway: [16, 0.32] },
      { kind: 'snow', sprite: 'snow', layer: 'front', n: 6, size: [14, 19], alpha: [0.7, 0.9], fall: [62, 85], sway: [20, 0.35] },
      { kind: 'mote', sprite: 'glow', layer: 'mid', n: 24, size: [9, 15], alpha: [0.6, 1], fall: [0, 0], night: 1, swirl: 1 }
    ],
    [ // 3 Starlight: very light snow; at night a few floating warm glow motes, a little ground mist
      { kind: 'snow', sprite: 'snow', layer: 'back', n: 22, size: [3.5, 5.5], alpha: [0.3, 0.5], fall: [20, 32], sway: [9, 0.25] },
      { kind: 'snow', sprite: 'snow', layer: 'mid', n: 8, size: [7, 10], alpha: [0.5, 0.75], fall: [34, 50], sway: [14, 0.3] },
      { kind: 'mote', sprite: 'glow', layer: 'mid', n: 14, size: [10, 16], alpha: [0.6, 1], fall: [0, 0], night: 1 },
      { kind: 'mist', sprite: 'mist', layer: 'mid', n: 6, size: [120, 190], alpha: [0.07, 0.14], fall: [0, 0] }
    ]
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(cur, target, rate, h) { return cur + (target - cur) * (1 - Math.exp(-rate * h)); }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 960;
    this.height = opts.height || 540;
    this.rng = new EAH.RNG(opts.seed === undefined ? 7 : opts.seed);
    this.particles = [];
    this.zone = -1;
    this.night = 0;          // 0 day … 1 deepest night (1 − day.light, eased)
    this.t = 0;
    this.cap = CAP;
    this.setLevel(opts.zone || 0, { instant: true });
  }

  Weather.prototype.setLevel = function (zone, o) {
    zone = ((zone | 0) % 4 + 4) % 4;
    var instant = !!(o && o.instant);
    if (zone === this.zone && !instant) return;
    this.zone = zone;
    var i, p;
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      if (!p.ambient) continue;
      if (instant) this.particles.splice(i, 1);
      else p.dying = true;
    }
    this.emitters = ZONES[zone].map(function (e) { return { def: e, live: 0, acc: 0 }; });
    if (instant) for (i = 0; i < this.emitters.length; i++) {
      var em = this.emitters[i];
      while (em.live < em.def.n && this._ambient(em, true)) { /* fill */ }
    }
  };

  Weather.prototype._add = function (p, transient) {
    if (this.particles.length >= this.cap) {
      if (!transient) return null;
      var j = -1;
      for (var i = 0; i < this.particles.length; i++) if (!this.particles[i].ambient) { j = i; break; }
      if (j < 0) return null;
      this.particles.splice(j, 1);
    }
    if (p.flipX === undefined) p.flipX = 1;
    if (p.rot === undefined) p.rot = 0;
    this.particles.push(p);
    return p;
  };

  /** One ambient particle. anywhere = random position on screen (instant fill). */
  Weather.prototype._ambient = function (em, anywhere) {
    var r = this.rng, d = em.def, W = this.width, H = this.height;
    var p = {
      sprite: d.sprite, layer: d.layer, kind: d.kind, ambient: true, em: em,
      size: r.range(d.size[0], d.size[1]), a0: r.range(d.alpha[0], d.alpha[1]), alpha: 0, fade: anywhere ? 1 : 0,
      x: r.range(-PAD, W + PAD), y: anywhere ? r.range(0, H) : r.range(-40, -10), vx: 0, vy: r.range(d.fall[0], d.fall[1]),
      rot: r.range(0, TAU), flipX: 1, ph: r.range(0, TAU), spin: r.range(-1, 1), dying: false,
      amp: d.sway ? d.sway[0] * r.range(0.7, 1.3) : 0, hz: d.sway ? d.sway[1] * r.range(0.8, 1.25) : 0, bx: 0
    };
    p.bx = p.x;
    if (d.kind === 'mote') { p.y = r.range(140, 470); p.hx = p.x; p.hy = p.y; }
    else if (d.kind === 'mist') { p.y = r.range(390, 500); p.vx = -r.range(4, 12); }
    if (!this._add(p)) return null;
    em.live++;
    return p;
  };

  /** Icy droplets arcing up from (x, y) and falling back + a few ice crystals (a splash). */
  Weather.prototype.splash = function (x, y, n) {
    var r = this.rng, out = 0;
    n = n || 12;
    for (var i = 0; i < n; i++) {
      var crys = i % 4 === 3;
      var ang = -Math.PI / 2 + r.range(-1.05, 1.05), sp = r.range(160, 360) * (crys ? 0.8 : 1);
      var p = { sprite: crys ? 'crystal' : 'drop', layer: 'front', kind: 'droplet', crystal: crys, x: x + r.range(-10, 10), y: y - 2,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 1100, drag: 0.6, size: crys ? r.range(8, 13) : r.range(6, 12), life: 0,
        maxLife: r.range(0.55, 0.9), a0: r.range(0.75, 1), alpha: 1, rot: r.range(0, TAU), spin: crys ? r.range(-9, 9) : 0, par: 1, floor: y + 6 };
      if (this._add(p, true)) out++;
    }
    return out;
  };

  /** Wing flap: two little snow puffs pushed down and out from under the wings, plus a few flakes. */
  Weather.prototype.flap = function (x, y) {
    var r = this.rng, out = 0;
    for (var s = -1; s <= 1; s += 2) {
      var p = { sprite: 'mist', layer: 'front', kind: 'puff', x: x + s * 26, y: y + 4, vx: s * r.range(70, 110), vy: r.range(70, 110),
        g: 0, drag: 4, size: r.range(26, 34), grow: 1.6, life: 0, maxLife: r.range(0.4, 0.55), a0: 0.75, alpha: 0.75, rot: r.range(0, TAU), spin: s * 1.5, par: 0.5 };
      if (this._add(p, true)) out++;
      for (var k = 0; k < 3; k++) {
        var f = { sprite: 'snow', layer: 'front', kind: 'bit', x: x + s * r.range(18, 34), y: y + r.range(-4, 8), vx: s * r.range(40, 120), vy: r.range(40, 140),
          g: 160, drag: 2.5, size: r.range(5, 8), life: 0, maxLife: r.range(0.5, 0.8), a0: 1, alpha: 1, rot: r.range(0, TAU), spin: r.range(-5, 5), par: 0.5 };
        if (this._add(f, true)) out++;
      }
    }
    return out;
  };

  Weather.prototype.burst = function (kind, x, y, n) {
    var r = this.rng, out = 0;
    n = n || 10;
    for (var i = 0; i < n; i++) {
      var ang = r.range(0, TAU), sp, p;
      if (kind === 'sparkle') {
        sp = r.range(80, 220);
        p = { sprite: 'sparkle', kind: 'sparkle', size: r.range(12, 22), g: 0, drag: 3.5, maxLife: r.range(0.45, 0.75) };
      } else if (kind === 'drop') {
        sp = r.range(90, 220); ang = -Math.PI / 2 + r.range(-1.2, 1.2);
        p = { sprite: 'drop', kind: 'bit', size: r.range(6, 10), g: 900, drag: 0.8, maxLife: r.range(0.5, 0.8) };
      } else if (kind === 'crystal') {
        sp = r.range(90, 230); ang = -Math.PI / 2 + r.range(-1.4, 1.4);
        p = { sprite: 'crystal', kind: 'bit', size: r.range(8, 14), g: 700, drag: 1.2, maxLife: r.range(0.5, 0.85) };
      } else if (kind === 'snow') {
        sp = r.range(50, 150);
        p = { sprite: 'snow', kind: 'flutter', size: r.range(6, 11), g: 90, drag: 2.4, maxLife: r.range(0.7, 1.1) };
      } else if (kind === 'glow') {
        sp = r.range(40, 140);
        var star = i % 3 === 2;
        p = { sprite: star ? 'star' : 'glow', kind: 'sparkle', size: star ? r.range(8, 12) : r.range(10, 18), g: -40, drag: 2.2, maxLife: r.range(0.6, 1.0) };
      } else return out;
      p.layer = 'front';
      p.x = x; p.y = y; p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
      p.life = 0; p.a0 = 1; p.alpha = 1; p.rot = r.range(0, TAU); p.spin = r.range(-6, 6); p.par = 1;
      if (this._add(p, true)) out++;
    }
    return out;
  };

  /** dt s, scrollSpeed px/s, day = world.day ({light}) or a number light 0..1 (optional, default full day). */
  Weather.prototype.update = function (dt, scrollSpeed, day) {
    dt = clamp(+dt || 0, 0, 0.1);
    scrollSpeed = scrollSpeed || 0;
    var r = this.rng, W = this.width, H = this.height, i, p, e;
    this.t += dt;
    var light = typeof day === 'number' ? day : day && typeof day.light === 'number' ? day.light : 1;
    this.night = approach(this.night, clamp(1 - light, 0, 1), 3, dt);
    // night motes appear as the light goes (alpha × nightK); 0 in daylight
    var nightK = clamp((this.night - 0.35) / 0.4, 0, 1);

    for (i = 0; i < this.emitters.length; i++) {
      e = this.emitters[i];
      if (e.live < e.def.n) {
        e.acc += dt * e.def.n / 1.5;
        while (e.acc >= 1 && e.live < e.def.n) { e.acc -= 1; if (!this._ambient(e, e.def.kind === 'mote' || e.def.kind === 'mist')) break; }
        if (e.acc > 4) e.acc = 4;
      }
    }

    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      var par = p.par !== undefined ? p.par : PAR[p.layer];
      var dead = false;
      if (p.ambient) {
        p.ph += dt;
        p.fade = clamp(p.fade + (p.dying ? -dt / 1.0 : dt / 0.8), 0, 1);
        if (p.kind === 'snow' || p.kind === 'crystal') {
          // steady fall + a sinusoidal sideways sway around a base x that drifts with the layer's parallax
          p.bx -= scrollSpeed * par * dt;
          p.y += p.vy * dt;
          var sw = Math.sin(TAU * p.hz * p.ph + p.spin * 3);
          p.x = p.bx + p.amp * sw;
          if (p.kind === 'snow') p.rot += (0.4 + 0.6 * Math.abs(p.spin)) * (p.spin >= 0 ? 1 : -1) * dt;
          else { p.rot = 0.5 * Math.sin(TAU * p.hz * 0.7 * p.ph + p.spin); p.flipX = Math.cos(TAU * p.hz * 1.3 * p.ph + p.spin * 5); }
          var tw = p.kind === 'crystal' ? 0.55 + 0.45 * Math.max(0, Math.sin(p.ph * 2.3 + p.spin * 7)) : 1;
          p.alpha = p.a0 * p.fade * tw;
          if (p.y > H + 30) { if (p.dying) dead = true; else { p.y = r.range(-40, -10); p.bx = r.range(-PAD, W + PAD); } }
          if (p.bx < -PAD - 40) p.bx += W + 2 * PAD + 40; else if (p.bx > W + PAD + 40) p.bx -= W + 2 * PAD + 40;
        } else if (p.kind === 'mote') {
          // slow wander (or swirl) around a drifting home point; soft pulse; only visible at night
          p.hx -= scrollSpeed * par * dt * 0.5;
          var tx, ty;
          if (p.em.def.swirl) { var ang = p.ph * (0.6 + 0.3 * p.spin) + p.spin * 6; tx = p.hx + Math.cos(ang) * 46; ty = p.hy + Math.sin(ang) * 26; }
          else { tx = p.hx + Math.sin(p.ph * 0.7 + p.spin * 4) * 40; ty = p.hy + Math.sin(p.ph * 1.1 + p.spin * 7) * 25; }
          p.x = approach(p.x, tx, 1.5, dt); p.y = approach(p.y, ty, 1.5, dt);
          p.alpha = p.a0 * p.fade * nightK * (0.5 + 0.5 * Math.max(0, Math.sin(p.ph * 1.7 + p.spin * 9)));
          if (p.hy < 140) p.hy = 140; else if (p.hy > 475) p.hy = 475;
          if (p.hx < -PAD) { p.hx += W + 2 * PAD; p.x = p.hx; } else if (p.hx > W + PAD) { p.hx -= W + 2 * PAD; p.x = p.hx; }
        } else if (p.kind === 'mist') {
          p.x += (p.vx - scrollSpeed * par * 0.4) * dt;
          p.y += Math.sin(p.ph * 0.3 + p.spin) * 3 * dt;
          p.alpha = p.a0 * p.fade;
          if (p.x < -PAD - 100) p.x += W + 2 * PAD + 100; else if (p.x > W + PAD + 100) p.x -= W + 2 * PAD + 100;
        }
        if (p.dying && p.fade <= 0) dead = true;
        if (dead) p.em.live--;
      } else {
        p.life += dt;
        var k = p.life / p.maxLife;
        if (k >= 1) dead = true;
        else {
          var dr = Math.exp(-p.drag * dt);
          p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
          p.x += (p.vx - scrollSpeed * par) * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
          if (p.kind === 'droplet') {
            if (!p.crystal) p.rot = Math.atan2(p.vy, p.vx) - Math.PI / 2;   // the drop's tip points along its flight
            if (p.vy > 0 && p.y > p.floor) dead = true;                      // back in the water
            p.alpha = p.a0 * (1 - k * k);
          } else if (p.kind === 'puff') {
            p.size *= Math.exp(p.grow * dt);
            p.alpha = p.a0 * (1 - k);
          } else {
            p.alpha = (1 - k) * (k < 0.15 ? k / 0.15 : 1);
            if (p.kind === 'sparkle') p.size *= Math.exp(-0.8 * dt);
            if (p.kind === 'flutter') { p.flipX = Math.cos(p.life * 7 + p.spin); p.vx += Math.sin(p.life * 6 + p.spin) * 60 * dt; }
          }
        }
      }
      if (dead) this.particles.splice(i, 1);
    }
  };

  Weather.CAP = CAP;
  Weather.ZONES = ZONES;
  Weather.SPRITES = SPRITES;
  EAH.Weather = Weather;
})(window.EAH = window.EAH || {});
