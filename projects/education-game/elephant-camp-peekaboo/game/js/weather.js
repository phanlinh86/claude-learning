/* Nunu's Camp Peekaboo — CP.Weather (headless, deterministic mountain-camp seasons, all daylight: spring → summer → autumn →
 * winter; DESIGN §0.7, §0.9; the season weather of ../fox-camp-hide-seek ported into the current CP.Weather API). Node-safe.
 *
 *   const wx = new CP.Weather({ width, height, seed, groundY });
 *   wx.resize(W, H, groundY);          // world.layout.groundY
 *   wx.setWeather(i, { instant });     // 0 spring, 1 summer, 2 autumn, 3 winter (2.5 s crossfade)
 *   wx.setParty(on, { instant })       // session-done party: confetti + gold stars whatever the season
 *   wx.update(dt);                     // fixed 1/60 s steps
 *   wx.addDust(x, y, n)                // a puff of soil and grass bits
 *   wx.burst(x, y, { kind, n, color }) // one-shot effects, SCREEN px:
 *       'dust' (soil + grass puff) | 'snow' (a puff of snow) | 'leaf' (autumn leaves flutter off and fall) | 'petal' |
 *       'rustle' (the season's bits: spring petals, summer grass bits, autumn leaves, winter snow — for the leap) |
 *       'stars' | 'sparkle' | 'notes' | 'confetti' | 'dots'   ('splash' = 'dust', 'embers' = golden sparkles: kept aliases)
 *   wx.fireAt(x, y), wx.setShore(y0, y1), wx.setSea(y0, y1) (+ setLawn / setWater) — kept for API compatibility, unused
 *   wx.ambient { skyTop, skyMid, skyBottom (hex, the full-width sky gradient), tint (rgba overlay for the far / mid / ground
 *                layers | null), light 0..1 (spring 1, summer 1, autumn 0.97, winter 0.98), darkness 0, night 0,
 *                sunX, sunY (logical px, centre), sunA 0..1 (spring 1, summer 1, autumn 0.85, winter 0.45 pale), moonX, moonY,
 *                moonA 0, starsA 0, fire 0..1 (the campfire's glow: 0.3 / 0.2 / 0.45 / 0.6), wind 0..1 (spring ≈ 0.12, summer
 *                ≈ 0.08, autumn ≈ 0.5 with gusts up to ≈ 0.85, winter ≈ 0.1; + = blowing to the right), gust 0..1, snow 0..1
 *                (winter), rain 0, rainbowA 0 (= rainbow), cloudGrey 0, season 0..3 (= moodIndex), mood 'spring'|'summer'|
 *                'autumn'|'winter', moodIndex, env (= mood: env/<layer>_<env>.svg), envFrom, envMix 0..1, party 0..1 }
 *   wx.stars[]  { x, y, r, tw }        kept for the API (starsA is always 0: every season is daylight)
 *   wx.clouds[] { type 'cloud_a'|'cloud_b', x, y (centre), s (scale of the 300×140 sprite), alpha, flipX, grey 0 }  drift with the wind
 *   wx.particles[] { type (= sprite: petal, leaf, flake, butterfly, mote, dust, sparkle, star, confetti_a, confetti_b, dot, note),
 *                    sprite, x, y, size (drawn px: the sprite's LONGEST side), ar 1, r (= size / 2), rot, alpha, layer 'back'|'front',
 *                    kind, color (hex tint | null), flipX (bool: mirrored — butterflies face their heading, leaves / petals
 *                    tumble), glow }   SCREEN px. 'back' = behind the holes, 'front' = over everything.
 *   Life per season (DESIGN §0.9): spring = pink petals drifting + butterflies; summer = warm sun motes rising + butterflies
 *   (the world adds the fireflies surprise); autumn = leaves on a gusty wind (the bunting flutters more); winter = gentle snow.
 */
(function (CP) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 56, REF_AREA = 1280 * 720, FADE_TIME = 2.5, N_CLOUDS = 6, STAR_N = 70, WIND_PX = 60;
  var NAMES = ['spring', 'summer', 'autumn', 'winter'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }

  // Skies per season (DESIGN §0.7, full width); sun position as fractions of (W, ground y); clouds = how many of 6 show;
  // wind = base (0..1) + gusty × gust.
  var MOODS = [
    { name: 'spring', top: '#9FD3F2', mid: '#C4E5F1', bottom: '#E8F6F0', tint: [255, 236, 240, 0.03],
      amb: { light: 1, sunX: 0.2, sunY: 0.18, sunA: 1, fire: 0.3, clouds: 4, cloudA: 0.9, wind: 0.12, gusty: 0.15, snow: 0 },
      emitters: [{ kind: 'drift', sprite: 'petal', layer: 'front', count: 14, size: [10, 16], alpha: [0.7, 0.95], fall: [18, 34], sway: 26, spin: 1.6 },
        { kind: 'butterfly', sprite: 'butterfly', layer: 'back', count: 3, size: [22, 30], alpha: [0.95, 1] }] },
    { name: 'summer', top: '#6EC1F0', mid: '#A3D9F5', bottom: '#D8F1FA', tint: [255, 244, 210, 0.03],
      amb: { light: 1, sunX: 0.72, sunY: 0.12, sunA: 1, fire: 0.2, clouds: 3, cloudA: 0.95, wind: 0.08, gusty: 0.1, snow: 0 },
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 10, size: [7, 12], alpha: [0.35, 0.65], color: '#FFF4C8' },
        { kind: 'butterfly', sprite: 'butterfly', layer: 'back', count: 3, size: [22, 30], alpha: [0.95, 1] }] },
    { name: 'autumn', top: '#F3C98F', mid: '#F7DAAF', bottom: '#FBE9CF', tint: [255, 196, 140, 0.07],
      amb: { light: 0.97, sunX: 0.76, sunY: 0.24, sunA: 0.85, fire: 0.45, clouds: 4, cloudA: 0.85, wind: 0.5, gusty: 0.35, snow: 0 },
      emitters: [{ kind: 'drift', sprite: 'leaf', layer: 'front', count: 16, size: [14, 22], alpha: [0.85, 1], fall: [40, 70], sway: 40, spin: 3 }] },
    { name: 'winter', top: '#B9CDE3', mid: '#D4E0ED', bottom: '#EEF3F8', tint: [214, 228, 255, 0.08],
      amb: { light: 0.98, sunX: 0.8, sunY: 0.2, sunA: 0.45, fire: 0.6, clouds: 5, cloudA: 0.9, wind: 0.1, gusty: 0.1, snow: 1 },
      emitters: [{ kind: 'drift', sprite: 'flake', layer: 'back', count: 24, size: [6, 11], alpha: [0.6, 0.9], fall: [30, 50], sway: 14, spin: 0.6 },
        { kind: 'drift', sprite: 'flake', layer: 'front', count: 14, size: [10, 16], alpha: [0.8, 1], fall: [55, 85], sway: 20, spin: 0.8 }] }
  ];
  MOODS.forEach(function (m) { m._top = hex(m.top); m._mid = hex(m.mid); m._bot = hex(m.bottom); m._tint = m.tint || [255, 255, 255, 0]; });
  var NUM_KEYS = ['light', 'sunX', 'sunY', 'sunA', 'fire', 'clouds', 'cloudA', 'wind', 'gusty', 'snow'];
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], color: '#FFD54A' },
    { kind: 'fall', sprite: 'confetti_a', alt: 'confetti_b', layer: 'front', count: 14, size: [12, 18], alpha: [0.85, 1], confetti: true }];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var SOIL = ['#9C7A55', '#B8946A', '#7E6143', '#8DB36B', '#A7C77F'];   // a puff of soil + grass bits
  var GRASS = ['#8DB36B', '#A7C77F', '#7FA35E'];
  var SNOW = ['#FFFFFF', '#F4F8FF', '#E6EEF8'];

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 14;
    this.rng = new CP.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0; this.moodTime = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = []; this.stars = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.rain = 0; this.rainbowA = 0; this.night = 0;
    this.gust = 0; this._gustT = this.rng.float(3, 6); this._gustAge = -1; this._gustAmp = 1;
    this.shore = null; this.sea = null;
    this.fireX = this.width * 0.22; this.fireY = this.groundY - 30;
    this.ambient = {};
    this._makeClouds(); this._makeStars();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.SPRITES = ['petal', 'leaf', 'flake', 'butterfly', 'mote', 'dust', 'sparkle', 'star', 'confetti_a', 'confetti_b', 'dot', 'note'];
  Weather.CLOUDS = ['cloud_a', 'cloud_b'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** The sky band (clouds): the upper part of the screen. */
  P._skyBottom = function () { return Math.min(this.groundY * 0.5, this.height * 0.46); };
  P.setShore = P.setLawn = P.setWater = function (y0, y1) { this.shore = isFinite(y0) && isFinite(y1) && y1 > y0 ? { y0: +y0, y1: +y1 } : null; };
  P.setSea = function (y0, y1) { this.sea = isFinite(y0) && isFinite(y1) && y1 > y0 ? { y0: +y0, y1: +y1 } : null; };
  P.fireAt = function (x, y) { if (isFinite(x) && isFinite(y)) { this.fireX = x; this.fireY = y; } };

  P.resize = function (W, H, groundY) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; p.x *= sx; p.y *= sy;
      if (p.y0 !== undefined) p.y0 *= sy; if (p.x0 !== undefined) p.x0 *= sx; if (p.tx !== undefined) { p.tx *= sx; p.ty *= sy; }
    }
    for (i = 0; i < this.clouds.length; i++) { var c = this.clouds[i]; c.x *= sx; c.y *= sy; c.y0 *= sy; }
    this.fireX *= sx; this.fireY *= sy;
    this.width = W; this.height = H;
    this.groundY = groundY !== undefined && isFinite(groundY) ? groundY : this.groundY * sy;
    this._makeStars();
    this._ambient();
  };

  P.setWeather = function (i, opts) {
    i = ((i | 0) % 4 + 4) % 4;
    var instant = opts && opts.instant;
    if (!instant && i === this.mood && this._from) return;
    this._from = this._snapshot();
    this._fromMood = this.mood;
    this.mood = this.weather = i;
    this.moodTime = 0;
    if (instant) {
      this._fadeU = 1; this._fromMood = i;
      for (var k = 0; k < 4; k++) this.ramp[k] = k === i ? 1 : 0;
      this.particles = this.particles.filter(function (p) { return p.group < 0; });
      this._ambient();
      this._populate(true);
      for (var c = 0; c < this.clouds.length; c++) { var cl = this.clouds[c]; cl.alpha = clamp(this.ambient._clouds - cl.rank, 0, 1) * this.ambient._cloudA; }
    } else { this._fadeU = 0; this._ambient(); }
  };
  P.setParty = function (on, opts) { this._partyT = on ? 1 : 0; if (opts && opts.instant) this.party = this._partyT; this._ambient(); };
  /** Kept for the API: every season is daylight (night stays 0). */
  P.setNight = function () { this.night = 0; this._ambient(); };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), mid: a._mid.slice(), bot: a._bot.slice(), tint: a._tint.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };
  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = smooth(u), a = this.ambient, k, W = this.width, H = this.height;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    if (!f || u >= 1) { f = { top: m._top, mid: m._mid, bot: m._bot, tint: m._tint }; for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]]; }
    a._top = C(f.top, m._top); a._mid = C(f.mid, m._mid); a._bot = C(f.bot, m._bot);
    var t0 = f.tint, t1 = m._tint;   // fade a tint in / out without passing through white
    if (t0[3] === 0) t0 = [t1[0], t1[1], t1[2], 0];
    if (t1[3] === 0) t1 = [t0[0], t0[1], t0[2], 0];
    a._tint = [L(t0[0], t1[0]), L(t0[1], t1[1]), L(t0[2], t1[2]), L(t0[3], t1[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); }
    a.skyTop = toHex(a._top); a.skyMid = toHex(a._mid); a.skyBottom = toHex(a._bot);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    var gy = Math.min(H, this.groundY);
    a.light = a._light; a.darkness = 0; a.night = 0; a.fire = a._fire; a.moonA = 0; a.starsA = 0; a.sunA = a._sunA;
    a.sunX = a._sunX * W; a.sunY = a._sunY * gy; a.moonX = 0.8 * W; a.moonY = 0.18 * gy;
    // wind: the season's base, a slow wander (± 25 %) and the gusts (autumn: strong, the bunting flutters more)
    var wander = 0.18 * Math.sin(this.time * 0.37) + 0.07 * Math.sin(this.time * 0.91 + 1.3);
    a.wind = clamp(a._wind * (1 + wander) + a._gusty * this.gust, 0, 1); a.gust = this.gust;
    a.snow = a._snow;
    a.rain = 0; a.rainbowA = a.rainbow = 0; a.cloudGrey = 0;
    a.party = this.party;
    a.moodIndex = a.season = this.mood; a.mood = a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
  };

  // ---------------------------------------------------------------- sky: clouds (a fixed set of 6) + a (never shown) star field
  P._makeClouds = function () {
    var r = this.rng;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      this.clouds.push({ type: i % 2 ? 'cloud_b' : 'cloud_a', x: r.float(0, 1) * this.width, y0: 0, y: 0, s: r.float(0.55, 1.05), alpha: 0, flipX: r.chance(0.5), grey: 0,
        v: r.float(5, 12), yf: r.float(0.06, 0.3), ph: r.float(0, TAU), rank: i });
    }
  };
  P._makeStars = function () {
    var r = new CP.RNG(0x51a75 + Math.round(this.width) * 7 + Math.round(this.height)), n = Math.round(STAR_N * this.areaScale()), sb = this._skyBottom();
    this.stars = [];
    for (var i = 0; i < n; i++) {
      var y = sb * Math.pow(r.next(), 1.3);
      this.stars.push({ x: r.float(0, this.width), y: Math.max(4, y), r: r.chance(0.12) ? r.float(1.8, 2.6) : r.float(0.8, 1.7), tw: 1, ph: r.float(0, TAU), sp: r.float(0.8, 2.2) });
    }
  };
  P._stepSky = function (h) {
    var a = this.ambient, show = a._clouds, sb = this._skyBottom(), W = this.width, i, drift = a.wind * WIND_PX * 0.25;
    for (i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i], wHalf = 150 * c.s;
      c.y0 = Math.max(30 + 70 * c.s, c.yf * sb * 1.6);
      c.x += (c.v + drift) * h;
      if (c.x < -wHalf - 20) c.x = W + wHalf; else if (c.x > W + wHalf + 20) c.x = -wHalf;
      c.y = c.y0 + 4 * Math.sin(this.time * 0.2 + c.ph);
      c.alpha += (clamp(show - c.rank, 0, 1) * a._cloudA - c.alpha) * Math.min(1, h * 1.2);
    }
    for (i = 0; i < this.stars.length; i++) { var s = this.stars[i]; s.tw = 0.5 + 0.5 * Math.sin(this.time * s.sp + s.ph); }
  };
  /** Gusts: every 3–6 s (autumn: every 2–4.5 s) a 0.6 s rise, ≈ 0.8 s hold, 1.5 s fall. */
  P._stepGust = function (h) {
    this._gustT -= h;
    if (this._gustT <= 0) { this._gustT = this.mood === 2 ? this.rng.float(2, 4.5) : this.rng.float(3, 6); this._gustAge = 0; this._gustAmp = this.rng.float(0.6, 1); }
    if (this._gustAge >= 0) {
      var g = this._gustAge, e = g < 0.6 ? g / 0.6 : g < 1.4 ? 1 : g < 2.9 ? 1 - (g - 1.4) / 1.5 : -1;
      if (e < 0) { this._gustAge = -1; this.gust = 0; } else { this.gust = smooth(e) * this._gustAmp; this._gustAge += h; }
    }
  };

  // ---------------------------------------------------------------- particles
  P._emitters = function (g) { return g < 4 ? MOODS[g].emitters : PARTY_EMIT; };
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, g, e;
    for (g = 0; g < 5; g++) {
      out[g] = [];
      var ramp = g < 4 ? this.ramp[g] * (1 - 0.5 * this.party) : this.party, em = this._emitters(g);
      for (e = 0; e < em.length; e++) { var t = em[e].count * k * ramp; out[g][e] = t; sum += t; }
    }
    var f = sum > AMBIENT_CAP ? AMBIENT_CAP / sum : 1;
    for (g = 0; g < 5; g++) for (e = 0; e < out[g].length; e++) out[g][e] = Math.floor(out[g][e] * f + 1e-9);
    return out;
  };
  P._populate = function (anywhere) {
    var tg = this._targets(), counts = [], i, g, e;
    for (g = 0; g < 5; g++) { counts[g] = []; for (e = 0; e < tg[g].length; e++) counts[g][e] = 0; }
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.group >= 0 && !p.dying) counts[p.group][p.emitter]++; }
    for (g = 0; g < 5; g++) for (e = 0; e < tg[g].length; e++) {
      var have = counts[g][e], want = tg[g][e], n = anywhere ? want - have : Math.min(1, want - have);
      for (i = 0; i < n && this.particles.length < HARD_CAP; i++) this._spawn(g, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) { var q = this.particles[i]; if (q.group === g && q.emitter === e && !q.dying) { q.dying = true; extra--; } }
      }
    }
  };
  P._live = function (p) { var tg = this._lastTargets; return tg && tg[p.group] && tg[p.group][p.emitter] > 0; };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, G = this.groundY, H = this.height;
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.1, 0.9) * G, size: r.float(em.size[0], em.size[1]), rot: 0, ar: 1,
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU), glow: 0, flipX: false };
    if (em.alt && r.chance(0.5)) p.sprite = p.type = em.alt;
    switch (em.kind) {
      case 'drift':   // petals / leaves / snowflakes: a terminal fall speed, sway, the wind pushes them sideways, they tumble
        p.x = r.float(-0.05, 1.05) * W; p.y = anywhere ? r.float(-0.02, 1) * H : -r.float(10, 40);
        p.vy = r.float(em.fall[0], em.fall[1]); p.sway = em.sway * r.float(0.6, 1.2); p.sw = r.float(0.8, 1.6); p.spin = em.spin * r.float(-1, 1);
        p.rot = r.float(0, TAU); p.flipW = r.float(2, 5);
        break;
      case 'mote':   // warm sun motes drifting up slowly, swaying
        p.y = anywhere ? r.float(0.15, 0.95) * G : G - r.float(0, 60); p.vy = -r.float(8, 18); p.sway = r.float(10, 24); p.sw = r.float(0.4, 0.9);
        p.life = r.float(6, 11); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'butterfly':   // flutter toward a wandering point over the meadow / sky, bobbing with each wing beat
        p.y = r.float(0.3, 0.75) * G; p.tx = r.float(0.1, 0.9) * W; p.ty = r.float(0.3, 0.75) * G; p.retarget = r.float(2, 4); p.t = r.float(0, 10);
        if (!anywhere) p.x = r.chance(0.5) ? -20 : W + 20;
        break;
      case 'glint':   // party stars
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.y = r.float(0.05, 0.6) * H; p.rotV = r.float(-1, 1); p.fade = 1;
        break;
      case 'fall':   // party confetti drifting down
        p.y = anywhere ? r.float(-0.05, 0.95) * H : -r.float(10, 40); p.vx = r.float(-20, 20); p.vy = r.float(50, 90); p.sway = r.float(20, 40); p.sw = r.float(1, 2.2);
        p.rotV = r.float(-4, 4); p.color = r.pick(CONFETTI); p.tumbleW = r.float(5, 11);
        break;
    }
    if (anywhere) p.fade = 1;
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  function tintOf(c) { return c && c.charAt(0) !== '#' && CP.PALETTE && CP.PALETTE[c] ? CP.PALETTE[c].base : c || null; }

  P.addDust = function (x, y, n) { this.burst(x, y, { kind: 'dust', n: n || 5 }); };

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'sparkle', n = o.n || 12, r = this.rng, a, sp;
    if (kind === 'splash') kind = 'dust';
    if (kind === 'rustle') kind = ['petal', 'grass', 'leaf', 'snow'][this.mood];
    for (var i = 0; i < n; i++) {
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), ar: 1, alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: tintOf(o.color) || null, rotV: 0, g: 0, life: 1, glow: 0, flipX: false };
      switch (kind) {
        case 'confetti':
          p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
          if (!o.color) p.color = r.pick(CONFETTI);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(260, 560);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
          break;
        case 'dust': case 'grass': case 'snow':   // a puff (soil + grass bits / grass bits / snow): expands, rises a little, fades
          p.sprite = kind === 'snow' ? 'flake' : 'dust'; p.kind = 'dust'; p.size = kind === 'snow' ? r.float(10, 18) : r.float(14, 26);
          p.color = kind === 'snow' ? null : o.color ? tintOf(o.color) : r.pick(kind === 'grass' ? GRASS : SOIL);
          a = r.float(-Math.PI, 0); sp = r.float(40, 130);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.7; p.life = r.float(0.5, 0.9); p.rotV = r.float(-2, 2);
          break;
        case 'leaf': case 'petal':   // flutter off the rim, then drift down swaying (with the wind)
          p.sprite = kind; p.kind = 'flutter'; p.size = kind === 'leaf' ? r.float(14, 20) : r.float(10, 15);
          a = r.float(-Math.PI * 0.8, -Math.PI * 0.2); sp = r.float(70, 160);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-4, 4); p.life = r.float(1.4, 2.0); p.sway = r.float(20, 40); p.flipW = r.float(3, 6);
          break;
        case 'notes':   // little notes float up, swaying (tinted)
          p.sprite = 'note'; p.kind = 'note'; p.size = r.float(16, 24); p.rot = r.float(-0.3, 0.3);
          a = r.float(-Math.PI * 0.8, -Math.PI * 0.2); sp = r.float(60, 140); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
          p.life = r.float(0.9, 1.5); p.sway = r.float(10, 24); if (!o.color) p.color = '#FFE08A';
          break;
        case 'dots':
          p.sprite = 'dot'; p.kind = 'dot'; p.size = r.float(8, 16);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(120, 320);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(0.45, 0.8); p.g = 700; p.rot = 0;
          break;
        default:   // 'sparkle' | 'stars' | 'embers' (golden sparkles)
          p.sprite = kind === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
          a = r.float(0, TAU); sp = r.float(80, 240); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - (kind === 'stars' ? 100 : 0);
          p.rotV = r.float(-3, 3); p.g = kind === 'stars' ? 300 : 0;
          if (!o.color && (kind === 'stars' || kind === 'embers')) p.color = '#FFD54A';
      }
      p.type = p.sprite; p.s0 = p.size; p.r = p.size / 2;
      this.particles.push(p);
    }
  };

  P.update = function (dt) {
    if (!(dt > 0)) return;
    this._acc += Math.min(dt, 1);
    while (this._acc >= this.stepH - 1e-12) { this._acc -= this.stepH; this._step(this.stepH); }
  };
  P._step = function (h) {
    this.time += h; this.moodTime += h;
    var k, ft = this.fadeTime;
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / ft, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / ft);
    if (this.party !== this._partyT) this.party = this._partyT > this.party ? Math.min(this._partyT, this.party + h / FADE_TIME) : Math.max(this._partyT, this.party - h / FADE_TIME);
    this._stepGust(h);
    this._ambient();
    this._stepSky(h);
    this._lastTargets = this._targets();
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };
  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._respawn = function (p) { this._kill(p); if (this._live(p)) this._spawn(p.group, p.emitter, false); };
  P._stepP = function (p, h) {
    var W = this.width, H = this.height, G = this.groundY, a = this.ambient, wpx = a.wind * WIND_PX, u;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'drift': {   // terminal fall, sway, the wind (snow feels it half), tumbling (flipX as the flat side turns)
        var wk = p.sprite === 'flake' ? 0.5 : 1;
        p.x += (wpx * wk + p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.y += p.vy * (1 + 0.25 * Math.sin(p.ph * 1.7 + p.age * p.sw * 1.3)) * h;
        p.rot += (p.spin + a.gust * 1.5 * wk) * h;
        p.flipX = Math.cos(p.age * p.flipW + p.ph) < 0;
        p.alpha = p.a0 * p.fade;
        if (p.y > H + 24) { if (this._live(p) && !p.dying) { p.y = -20; p.x = this.rng.float(-0.05, 1.05) * W; } else { this._kill(p); return; } }
        if (p.x < -30) p.x = W + 30; else if (p.x > W + 30) p.x = -30;
        break;
      }
      case 'mote': {
        u = p.age / p.life;
        if (u >= 1 || p.y < -20) { this._respawn(p); return; }
        p.x += (p.sway * Math.cos(p.ph + p.age * p.sw) + wpx * 0.3) * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'butterfly': {
        p.t += h; p.retarget -= h;
        if (p.retarget <= 0) { p.retarget = this.rng.float(2, 4); p.tx = this.rng.float(0.1, 0.9) * W; p.ty = this.rng.float(0.3, 0.75) * G; }
        var dx = p.tx - p.x, dy = p.ty - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        p.vx += (dx / d * 60 - p.vx) * Math.min(1, 1.5 * h); p.vy += (dy / d * 40 - p.vy) * Math.min(1, 1.5 * h);
        p.x += (p.vx + wpx * 0.3) * h; p.y += (p.vy + 18 * Math.sin(p.t * 9)) * h;
        p.flipX = p.vx < 0; p.rot = 0.12 * Math.sin(p.t * 9); p.alpha = p.a0 * p.fade;
        p.size = p.s0 * (0.85 + 0.15 * Math.abs(Math.sin(p.t * 9)));   // the wing beat
        break;
      }
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'fall': {
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw)) * h; p.y += p.vy * h; p.rot += p.rotV * h; p.flipX = Math.cos(p.age * p.tumbleW) < 0;
        p.alpha = p.a0 * p.fade;
        if (p.y > H + 30) { this._respawn(p); return; }
        break;
      }
      case 'confetti': {   // air drag: a quick slow-down, then a gentle tumbling fall
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var drag = Math.pow(0.15, h);
        p.vx *= drag; p.vy = p.vy * drag + 520 * h;
        p.vx += Math.sin(p.age * 5 + p.rotV) * 40 * h + wpx * 0.5 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.tumbleW) < 0;
        p.alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        break;
      }
      case 'dust':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.1, h); p.vy = p.vy * Math.pow(0.1, h) - 20 * h;
        p.x += (p.vx + wpx * 0.3) * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.7 + 0.8 * u); p.alpha = 0.75 * (1 - u) * Math.min(1, u * 8);
        break;
      case 'flutter': {   // pops up, air drag, then falls slowly swaying (a leaf / petal off the rim)
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 20) { this._kill(p); return; }
        var dr = Math.pow(0.08, h);
        p.vx = p.vx * dr; p.vy = p.vy * dr + 160 * h;
        if (p.vy > 55) p.vy = 55;
        p.x += (p.vx + wpx * 0.5 + p.sway * Math.cos(p.age * 3 + p.rotV)) * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.flipW) < 0;
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      }
      case 'note':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.2, h); p.vy = p.vy * Math.pow(0.4, h) - 30 * h;
        p.x += (p.vx + p.sway * Math.cos(p.age * 5)) * h; p.y += p.vy * h; p.rot = 0.3 * Math.sin(p.age * 4);
        p.alpha = u > 0.6 ? (1 - u) / 0.4 : Math.min(1, u * 10);
        break;
      case 'dot':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.1, h); p.vy = p.vy * Math.pow(0.1, h) + p.g * h;
        p.x += p.vx * h; p.y += p.vy * h;
        p.size = p.s0 * (1 - 0.4 * u); p.alpha = u > 0.6 ? (1 - u) / 0.4 : 1;
        break;
      case 'spark':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.08, h); p.vy = p.vy * Math.pow(0.08, h) + (p.g || 0) * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.6 + 0.6 * Math.sin(Math.PI * u)); p.alpha = Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.1));
        break;
    }
    p.r = p.size / 2;
    void G;
  };

  CP.Weather = Weather;
})(window.CP = window.CP || {});
