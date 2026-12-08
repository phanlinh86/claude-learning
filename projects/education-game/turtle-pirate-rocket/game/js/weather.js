/* Coco's Coconut Rocket — CR.Weather (headless, deterministic lagoon weather: sunny → breezy → rain → rainbow; DESIGN §5.3; the moods
 * of Toto's Rainy Garden (monkey-rain-garden weather.js: rain streaks, wind, gusts, rainbow) on Bobo's particle schema). Node-safe.
 *
 *   const wx = new CR.Weather({ width, height, seed, layout });
 *   wx.windSource = world;              // recommended: follow the world's wind (world.wind px/s², world.gust 0..1: gusts in the breezy chapter)
 *   wx.resize(W, H, layout);           // world.layout (horizonY / canopyY = the sea band: glints, rain rings; canopyY = the shoreline)
 *   wx.setWeather(i, { instant });     // 0 sunny, 1 breezy, 2 rain, 3 rainbow (2.5 s crossfade; the rainbow fades in over 3 s)
 *   wx.setParty(on, { instant })       // session-done party: confetti + gold stars + bubbles whatever the mood
 *   wx.update(dt);                     // fixed 1/60 s steps
 *   wx.wind / wx.gust                  // px/s² horizontal / 0..1
 *   wx.burst(x, y, { kind: 'stars'|'sparkle'|'confetti'|'bubbles'|'shells'|'splash'|'leaves'|'petals'|'dots', n, color })   // one-shot
 *                                      //   ('fireflies' = the old name of the finale burst → bubbles + shell sparkles)
 *   wx.wipeParticles(dir)              // the wave wipe: ≈ 60 foam bubbles + the mood's sprite sweeping across along dir in ≈ 1.1 s
 *                                      // (layer 'front', kind 'sweep'; +60 over the cap)
 *   wx.ambient { skyTop, skyMid, skyBottom (hex), seaNear, seaFar (hex: the lagoon near the shore / at the horizon), tint (rgba for
 *                far / mid only | null), light 0..1, sunX, sunY (px), sunA 0..1, dark 0..0.2, rays 0..1, wind 0..1 (|windPx| / 60), windPx
 *                (signed px/s²), windSigned −1..1, gust 0..1, rain 0..1, rainbow 0..1, mood 'sunny'|'breezy'|'rain'|'rainbow', moodIndex,
 *                env (= mood: env/far_<env>.svg, env/mid_<env>.svg), envFrom, envMix 0..1, party 0..1,
 *                + Bobo's fields kept at 0 for render: moonX, moonY, moonA, stars, night, mist }
 *   wx.clouds[] { type 'cloud_a'|'cloud_b'|'cloud_rain', x, y (centre), s (scale of the 300×140 sprite), alpha, flipX }   slow drift
 *   wx.stars[]  []  (no night sky)
 *   wx.rainRipples[] { x, y, r, a }   rain rings on the sea (≤ 14; draw with IsleArt.drawRipple, after the sea, before the islands)
 *   wx.particles[] { type (= sprite: mote, sparkle, star, leaf, petal, drop, bubble, confetti_a, confetti_b, dot, shell), sprite, x, y,
 *                    size (px), r, rot, alpha, layer 'back'|'front', kind, color (hex | null), flipX?, sy? (rain streak stretch) }  SCREEN px.
 */
(function (CR) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, SWEEP_CAP = 60, AMBIENT_CAP = 70, REF_AREA = 1280 * 720, FADE_TIME = 2.5, N_CLOUDS = 6, RING_MAX = 14, RAINBOW_IN = 3;
  var NAMES = ['sunny', 'breezy', 'rain', 'rainbow'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }
  function mix(a, b, u) { var p = hex(a), q = hex(b); return toHex([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]); }

  // DESIGN §3 skies + seas per mood (calm and muted: the answer colours must pop). sun as fractions of (W, the sky above the shore);
  // clouds = how many of 6 show; cloudSpeed × the drift.
  var MOODS = [
    { name: 'sunny', top: '#A9D8F2', bottom: '#E6F4F7', seaNear: '#8FD3D1', seaFar: '#5FB0BC', tint: null,
      amb: { light: 1, sunX: 0.78, sunY: 0.12, sunA: 1, rays: 0.8, dark: 0, clouds: 2, cloudA: 0.9, cloudSpeed: 1 },
      emitters: [{ kind: 'glint', sprite: 'sparkle', layer: 'back', count: 10, size: [9, 16], alpha: [0.55, 0.95], color: '#FFFBEA', onSea: true },
        { kind: 'fall', sprite: 'petal', layer: 'back', count: 4, size: [11, 16], alpha: [0.75, 0.95] },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 5, size: [7, 11], alpha: [0.3, 0.5], color: '#FFFFFF' }] },
    { name: 'breezy', top: '#9CCBE4', bottom: '#DCEFF2', seaNear: '#88CCCB', seaFar: '#5AA8B6', tint: null,
      amb: { light: 0.98, sunX: 0.7, sunY: 0.12, sunA: 0.95, rays: 0.4, dark: 0, clouds: 5, cloudA: 0.92, cloudSpeed: 3.2 },
      emitters: [{ kind: 'leaf', sprite: 'leaf', layer: 'back', count: 9, size: [15, 22], alpha: [0.85, 1] },
        { kind: 'leaf', sprite: 'petal', layer: 'back', count: 5, size: [11, 16], alpha: [0.8, 1] },
        { kind: 'spray', sprite: 'dot', layer: 'back', count: 6, size: [5, 9], alpha: [0.6, 0.9], color: '#FFFFFF', onSea: true }] },
    { name: 'rain', top: '#8E9DAE', bottom: '#B9C4CE', seaNear: '#8FB5B6', seaFar: '#7FA9AE', tint: [70, 82, 104, 0.1],
      amb: { light: 0.86, sunX: 0.8, sunY: 0.14, sunA: 0, rays: 0, dark: 0.14, clouds: 6, cloudA: 0.95, cloudSpeed: 0.8 },
      emitters: [{ kind: 'rain', sprite: 'drop', layer: 'back', count: 34, size: [14, 22], alpha: [0.45, 0.8] },
        { kind: 'rain', sprite: 'drop', layer: 'front', count: 8, size: [18, 26], alpha: [0.4, 0.7] }] },
    { name: 'rainbow', top: '#A7D5EE', bottom: '#F1F0E2', seaNear: '#93D6D2', seaFar: '#62B3BE', tint: [255, 236, 214, 0.04],
      amb: { light: 0.99, sunX: 0.85, sunY: 0.16, sunA: 0.9, rays: 0.5, dark: 0, clouds: 3, cloudA: 0.9, cloudSpeed: 1 },
      emitters: [{ kind: 'glint', sprite: 'sparkle', layer: 'back', count: 10, size: [10, 17], alpha: [0.6, 1], color: '#FFF4E0', onSea: true },
        { kind: 'bubble', sprite: 'bubble', layer: 'back', count: 7, size: [9, 16], alpha: [0.5, 0.85] },
        { kind: 'droplet', sprite: 'drop', layer: 'back', count: 4, size: [8, 12], alpha: [0.5, 0.8] }] }
  ];
  MOODS.forEach(function (m) { m.mid = mix(m.top, m.bottom, 0.5); m._top = hex(m.top); m._mid = hex(m.mid); m._bot = hex(m.bottom); m._near = hex(m.seaNear); m._far = hex(m.seaFar); m._tint = m.tint || [255, 255, 255, 0]; });
  var NUM_KEYS = ['light', 'sunX', 'sunY', 'sunA', 'rays', 'dark', 'clouds', 'cloudA', 'cloudSpeed'];
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], color: '#FFD54A' },
    { kind: 'confetti', sprite: 'confetti_a', alt: 'confetti_b', layer: 'front', count: 14, size: [12, 18], alpha: [0.85, 1] },
    { kind: 'bubble', sprite: 'bubble', layer: 'front', count: 8, size: [12, 20], alpha: [0.6, 0.9] }];
  var SWEEP = [['bubble', 'sparkle'], ['bubble', 'leaf'], ['bubble', 'drop'], ['bubble', 'sparkle']];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var PETALS = ['#F7D6DF', '#FBEBC8', '#E8DDF3', '#FFFFFF'];       // pastel petals (never an answer colour)
  var LEAVES = ['#8FAE78', '#7FA06C', '#A7BE6E', '#C7B36A'];       // muted palm-leaf bits (calmer than answer green)
  var SHELLS = ['#F6E7D2', '#F3D9C4', '#EDE3F0', '#FFF4E6'];       // cream / blush shells

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 70; this.canopyY = this.groundY; this.horizonY = Math.round(this.groundY * 0.4);
    this.layout = null;
    this.rng = new CR.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0; this.moodTime = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = []; this.stars = []; this.rainRipples = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0; this.rain = 0; this.rainbow = 0;
    this.windSource = opts.windSource || null; this.wind = 0; this.gust = 0;
    this._wind = CR.WindModel ? new CR.WindModel(opts.seed !== undefined ? (opts.seed ^ 0x77) >>> 0 : 11) : null;
    this.ambient = {};
    this._makeClouds();
    if (opts.layout) this._setLayout(opts.layout);
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.SPRITES = ['mote', 'sparkle', 'star', 'leaf', 'petal', 'drop', 'bubble', 'confetti_a', 'confetti_b', 'dot', 'shell'];
  Weather.CLOUDS = ['cloud_a', 'cloud_b', 'cloud_rain'];
  Weather.SWEEP_CAP = SWEEP_CAP; Weather.RING_MAX = RING_MAX;
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });
  Weather.SEA = MOODS.map(function (m) { return [m.seaNear, m.seaFar]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  P._skyBottom = function () { return Math.max(60, Math.min(this.horizonY, this.height)); };
  /** The sea band {y0, y1}: the horizon → the shoreline. */
  P._sea = function () { var y0 = Math.min(this.horizonY, this.canopyY - 20); return { y0: y0, y1: this.canopyY }; };
  P._setLayout = function (L) {
    this.layout = L;
    if (L && isFinite(L.canopyY)) { this.canopyY = L.canopyY; this.groundY = L.canopyY; }
    else if (L && L.play) { this.groundY = L.play.y1; this.canopyY = this.groundY; }
    this.horizonY = L && isFinite(L.horizonY) ? L.horizonY : Math.round(this.canopyY * 0.4);
  };
  /** resize(W, H, layout) — layout = world.layout (a number is accepted as the shoreline y). */
  P.resize = function (W, H, layout) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.y0 !== undefined) p.y0 *= sy; if (p.x0 !== undefined) p.x0 *= sx; if (p.ly !== undefined) p.ly *= sy; }
    for (i = 0; i < this.clouds.length; i++) { var c = this.clouds[i]; c.x *= sx; c.y *= sy; c.y0 *= sy; }
    for (i = 0; i < this.rainRipples.length; i++) { var q = this.rainRipples[i]; q.x *= sx; q.y *= sy; }
    this.width = W; this.height = H;
    if (layout && typeof layout === 'object') this._setLayout(layout);
    else { this.groundY = layout !== undefined && isFinite(layout) ? layout : this.groundY * sy; this.canopyY = this.groundY; this.horizonY = Math.round(this.canopyY * 0.4); }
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
      this.rain = i === 2 ? 1 : 0; this.rainbow = 0;
      this.particles = this.particles.filter(function (p) { return p.group < 0; });
      for (var c = 0; c < this.clouds.length; c++) this.clouds[c].type = this._cloudType(this.clouds[c]);
      this._ambient();
      this._lastTargets = this._targets();
      this._populate(true);
      for (c = 0; c < this.clouds.length; c++) this.clouds[c].alpha = this._cloudTarget(this.clouds[c]);
    } else { this._fadeU = 0; this._ambient(); }
  };
  P.setParty = function (on, opts) { this._partyT = on ? 1 : 0; if (opts && opts.instant) this.party = this._partyT; this._ambient(); };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), mid: a._mid.slice(), bot: a._bot.slice(), near: a._near.slice(), far: a._far.slice(), tint: a._tint.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };
  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = smooth(u), a = this.ambient, k, W = this.width;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    if (!f || u >= 1) { f = { top: m._top, mid: m._mid, bot: m._bot, near: m._near, far: m._far, tint: m._tint }; for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]]; }
    a._top = C(f.top, m._top); a._mid = C(f.mid, m._mid); a._bot = C(f.bot, m._bot); a._near = C(f.near, m._near); a._far = C(f.far, m._far);
    var t0 = f.tint, t1 = m._tint;
    if (t0[3] === 0) t0 = [t1[0], t1[1], t1[2], 0];
    if (t1[3] === 0) t1 = [t0[0], t0[1], t0[2], 0];
    a._tint = [L(t0[0], t1[0]), L(t0[1], t1[1]), L(t0[2], t1[2]), L(t0[3], t1[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); }
    a.skyTop = toHex(a._top); a.skyMid = toHex(a._mid); a.skyBottom = toHex(a._bot);
    a.seaNear = toHex(a._near); a.seaFar = toHex(a._far);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    var gy = this._skyBottom();
    a.light = a._light; a.sunA = clamp(a._sunA * (1 - 0.9 * this.rain), 0, 1); a.rays = clamp(a._rays * (1 - this.rain), 0, 1);
    a.dark = clamp(a._dark, 0, 0.2); a.darkness = a.dark;
    a.sunX = a._sunX * W; a.sunY = a._sunY * gy + 20;
    a.moonX = 0; a.moonY = 0; a.moonA = 0; a.stars = 0; a.night = 0; a.mist = 0;
    a.windPx = this.wind; a.wind = clamp(Math.abs(this.wind) / 60, 0, 1); a.windSigned = clamp(this.wind / 60, -1, 1); a.gust = this.gust;
    a.rain = this.rain; a.rainbow = this.rainbow;
    a.party = this.party;
    a.moodIndex = this.mood; a.mood = a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
  };
  /** rain / rainbow levels: the rain follows the crossfade; the rainbow fades in over 3 s in the rainbow mood. */
  P._stepLevels = function (h) {
    var m = this.mood;
    this.rain = m === 2 ? Math.min(1, this.rain + h / this.fadeTime) : Math.max(0, this.rain - h / this.fadeTime);
    this.rainbow = m === 3 ? Math.max(this.rainbow, smooth(this.moodTime / RAINBOW_IN)) : Math.max(0, this.rainbow - h / this.fadeTime);
  };

  // ---------------------------------------------------------------- sky: clouds (a fixed set of 6; how many show follows the mood)
  P._makeClouds = function () {
    var r = this.rng;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      this.clouds.push({ type: i % 2 ? 'cloud_b' : 'cloud_a', x: r.float(0, 1) * this.width, y0: 0, y: 0, s: r.float(0.55, 1.0), alpha: 0, flipX: r.chance(0.5),
        v: r.float(6, 14), yf: r.float(0.15, 0.55), ph: r.float(0, TAU), rank: i });
    }
  };
  P._cloudType = function (c) { return this.mood === 2 ? 'cloud_rain' : c.rank % 2 ? 'cloud_b' : 'cloud_a'; };
  P._cloudTarget = function (c) {
    var a = this.ambient;
    return c.type !== this._cloudType(c) ? 0 : clamp(a._clouds - c.rank, 0, 1) * a._cloudA;
  };
  P._stepSky = function (h) {
    var a = this.ambient, sb = this._skyBottom(), W = this.width, i, top = this.layout && this.layout.play ? this.layout.play.y0 : 0;
    for (i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i], wHalf = 150 * c.s;
      c.y0 = Math.max(top + 20 + 40 * c.s, top + c.yf * Math.max(40, sb - top));   // in the sky strip above the horizon
      c.x += (c.v * a._cloudSpeed + 0.6 * this.wind) * h;
      if (c.x < -wHalf - 20) c.x = W + wHalf; else if (c.x > W + wHalf + 20) c.x = -wHalf;
      c.y = c.y0 + 4 * Math.sin(this.time * 0.2 + c.ph);
      if (c.type !== this._cloudType(c) && c.alpha < 0.03) c.type = this._cloudType(c);
      c.alpha += (this._cloudTarget(c) - c.alpha) * Math.min(1, h * 1.2);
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
      var have = counts[g][e], want = tg[g][e], n = anywhere ? want - have : Math.min(g === 2 ? 3 : 1, want - have);
      for (i = 0; i < n && this._count() < HARD_CAP; i++) this._spawn(g, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) { var q = this.particles[i]; if (q.group === g && q.emitter === e && !q.dying) { q.dying = true; extra--; } }
      }
    }
  };
  P._live = function (p) { var tg = this._lastTargets; return tg && tg[p.group] && tg[p.group][p.emitter] > 0; };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, G = this.groundY, H = this.height, sea = this._sea(), wnd = this.wind;
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.1, 0.9) * G, size: r.float(em.size[0], em.size[1]), rot: 0,
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU) };
    if (em.alt && r.chance(0.5)) p.sprite = p.type = em.alt;
    switch (em.kind) {
      case 'fall':   // petals drifting down slowly (terminal speed + flutter + breeze), tumbling
        p.x = r.float(-0.05, 1.05) * W; p.y = anywhere ? r.float(-0.05, 1) * G : -r.float(10, 60);
        p.w = r.float(0.6, 1.4); p.spin = r.float(-1.5, 1.5); p.fall = r.float(26, 40); p.rot = r.float(0, TAU); p.flipX = 1;
        p.color = em.sprite === 'petal' ? r.pick(PETALS) : r.pick(LEAVES);
        break;
      case 'leaf':   // breezy: leaf bits / petals blown across (they enter upwind), flutter, a gust lifts them
        p.y = anywhere ? r.float(0.02, 0.85) * G : r.float(-0.05, 0.6) * G;
        p.x = anywhere ? r.float(0, W) : (wnd >= 0 ? -30 : W + 30);
        p.fall = r.float(20, 38); p.w = r.float(0.8, 1.4); p.spin = r.float(-1.5, 1.5); p.depth = r.float(0.7, 1.2); p.rot = r.float(0, TAU);
        p.color = em.sprite === 'petal' ? r.pick(PETALS) : r.pick(LEAVES);
        break;
      case 'mote':   // light motes drifting up slowly, swaying
        p.y = anywhere ? r.float(0.2, 0.95) * G : G - r.float(0, 60); p.vy = -r.float(8, 18); p.sway = r.float(10, 24); p.sw = r.float(0.4, 0.9);
        p.life = r.float(6, 11); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'glint':   // sun glints twinkling on the sea (sunny / rainbow) — party: stars anywhere in the air
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-0.8, 0.8); p.fade = 1;
        if (em.onSea) { p.x0 = r.float(0.02, 0.98) * W; p.y0 = r.float(sea.y0 + 6, sea.y1 - 4); p.rot = 0; p.rotV = 0; }
        else { p.x0 = r.float(0.03, 0.97) * W; p.y0 = r.float(0.05, 0.7) * H; }
        p.x = p.x0; p.y = p.y0;
        break;
      case 'spray':   // breezy whitecaps: a little spray hop off the wave tops, blown downwind
        p.x0 = r.float(0.02, 0.98) * W; p.y0 = r.float(sea.y0 + 10, sea.y1 - 6); p.x = p.x0; p.y = p.y0;
        p.life = r.float(0.5, 0.9); p.age = anywhere ? r.float(0, p.life) : 0; p.hopH = r.float(8, 18); p.drift = r.float(20, 50);
        break;
      case 'rain':   // straight fast streaks slanted by the wind; each ends on the sea (a ring) or the beach
        p.x = r.float(-0.15, 1.05) * W; p.y = anywhere ? r.float(-0.1, 0.95) * G : -r.float(10, 120); p.depth = r.float(0.75, 1.25);
        p.vy = r.float(900, 1200) * p.depth; p.ly = r.float(sea.y0, H); p.rot = 0; p.sy = 1.6;
        break;
      case 'droplet':   // rainbow: a few last drops falling slowly into the sea
        p.x = r.float(0, W); p.y = anywhere ? r.float(0, 0.9) * sea.y1 : -r.float(10, 60); p.vy = r.float(160, 260); p.ly = r.float(sea.y0, sea.y1); p.rot = 0;
        break;
      case 'bubble':   // bubbles drifting up out of the sea, wobbling, popping
        p.x = r.float(0.03, 0.97) * W; p.y = anywhere ? r.float(sea.y0 - 120, sea.y1) : r.float(sea.y0 + 20, sea.y1); p.vy = -r.float(14, 30);
        p.sway = r.float(6, 16); p.sw = r.float(1.2, 2.4); p.life = r.float(3, 6); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'confetti':   // party confetti drifting down
        p.kind = 'pconf';
        p.y = anywhere ? r.float(-0.05, 0.95) * H : -r.float(10, 40); p.vx = r.float(-20, 20); p.vy = r.float(50, 90); p.sway = r.float(20, 40); p.sw = r.float(1, 2.2);
        p.rotV = r.float(-4, 4); p.color = r.pick(CONFETTI); p.tumbleW = r.float(5, 11);
        break;
    }
    if (anywhere) p.fade = 1;
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._count = function () { var n = 0; for (var i = 0; i < this.particles.length; i++) if (this.particles[i].kind !== 'sweep') n++; return n; };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  function tintOf(c) { return c && c.charAt(0) !== '#' && CR.PALETTE && CR.PALETTE[c] ? CR.PALETTE[c].base : c || null; }
  /** A rain ring on the sea (≤ RING_MAX at once). */
  P._ring = function (x, y, r0, life) {
    if (this.rainRipples.length >= RING_MAX) return;
    this.rainRipples.push({ x: x, y: y, r: r0, r0: r0, r1: r0 * 3, a: 0.7, a0: 0.7, t: 0, life: life });
  };

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'sparkle', r = this.rng, a, sp;
    if (kind === 'fireflies') kind = 'bubbles+shells';
    var n = o.n || (kind === 'bubbles+shells' ? 40 : kind === 'splash' ? 8 : 12);
    for (var i = 0; i < n; i++) {
      if (this._count() >= HARD_CAP) this._dropOldest();
      var k2 = kind === 'bubbles+shells' ? (i % 3 === 2 ? 'shells' : 'bubbles') : kind;
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: tintOf(o.color) || null, rotV: 0, g: 0, life: 1 };
      switch (k2) {
        case 'confetti':
          p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
          if (!o.color) p.color = r.pick(CONFETTI);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(260, 560);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
          break;
        case 'bubbles':   // shot up (drag), then float up wobbling and pop
          p.sprite = 'bubble'; p.kind = 'bburst'; p.size = r.float(12, 24); p.color = null;
          a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); sp = r.float(200, 480);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(1.4, 2.4); p.ph = r.float(0, TAU); p.rot = 0;
          break;
        case 'shells':   // little shells + sparkles thrown up in arcs, tumbling, falling back
          p.sprite = r.chance(0.6) ? 'shell' : 'sparkle'; p.kind = 'tumble'; p.size = r.float(12, 20); p.color = p.sprite === 'shell' ? r.pick(SHELLS) : '#FFF4D0';
          a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); sp = r.float(260, 520);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 700; p.life = r.float(1.2, 1.8); p.rotV = r.float(-6, 6);
          break;
        case 'splash':   // water droplets thrown up (gravity)
          p.sprite = 'drop'; p.kind = 'drip'; p.size = r.float(8, 13);
          a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); sp = r.float(140, 300);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 1300; p.life = r.float(0.45, 0.7); p.rot = 0; p.ly = y + 4;
          break;
        case 'petals': case 'leaves':   // a soft puff: pop out, then sway down slowly
          p.sprite = k2 === 'petals' ? 'petal' : 'leaf'; p.kind = 'puff'; p.size = r.float(12, 20);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(80, 230); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
          p.life = r.float(1.2, 2); p.sway = r.float(20, 40); p.sw = r.float(2, 3.5); p.color = o.color ? tintOf(o.color) : r.pick(k2 === 'petals' ? PETALS : LEAVES);
          p.ph = r.float(0, TAU);
          break;
        case 'dots':
          p.sprite = 'dot'; p.kind = 'dot'; p.size = r.float(8, 16);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(120, 320);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(0.45, 0.8); p.g = 700; p.rot = 0;
          break;
        default:   // 'sparkle' | 'stars'
          p.sprite = k2 === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
          a = r.float(0, TAU); sp = r.float(80, 240); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - (k2 === 'stars' ? 100 : 0);
          p.rotV = r.float(-3, 3); p.g = k2 === 'stars' ? 300 : 0;
          if (!o.color && k2 === 'stars') p.color = '#FFD54A';
      }
      p.type = p.sprite; p.s0 = p.size; p.r = p.size / 2;
      this.particles.push(p);
    }
  };

  /** The wave wipe: ≈ 60 particles (foam bubbles + the mood's sprite) in a band crossing the screen along dir in ≈ 1.1 s; extra (the
   *  ambient cap stays 120, the sweep adds ≤ 60), they die once off screen. */
  P.wipeParticles = function (dir) {
    dir = dir || { x: -1, y: 0 };
    var r = this.rng, W = this.width, H = this.height, d = Math.sqrt(dir.x * dir.x + dir.y * dir.y) || 1, ux = dir.x / d, uy = dir.y / d;
    var px = -uy, py = ux, sprites = SWEEP[this.mood] || SWEEP[0];
    var ext = Math.abs(ux) * W + Math.abs(uy) * H, wid = Math.abs(px) * W + Math.abs(py) * H, cx = W / 2, cy = H / 2;
    var have = 0; for (var i = 0; i < this.particles.length; i++) if (this.particles[i].kind === 'sweep') have++;
    var n = Math.min(SWEEP_CAP - have, 60);
    for (var k = 0; k < n; k++) {
      var along = -ext / 2 - r.float(30, 260), across = r.float(-0.55, 0.55) * wid, sp = (ext + 400) / r.float(0.95, 1.2), spr = k % 3 === 2 ? sprites[1] : sprites[0];
      var p = { type: spr, sprite: spr, x: cx + ux * along + px * across, y: cy + uy * along + py * across,
        size: r.float(16, 30), rot: r.float(0, TAU), alpha: 0, layer: 'front', kind: 'sweep', group: -2, emitter: -1, a0: r.float(0.8, 1), fade: 1,
        dying: false, age: 0, vx: ux * sp, vy: uy * sp, color: null, ph: r.float(0, TAU), sway: r.float(20, 60), sw: r.float(3, 6), spin: r.float(-6, 6), life: 2.2 };
      if (p.sprite === 'leaf') p.color = r.pick(LEAVES);
      if (p.sprite === 'sparkle') p.color = '#FFFBEA';
      p.s0 = p.size; p.r = p.size / 2;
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
    var k, ft = this.fadeTime, src = this.windSource;
    if (src && typeof src.wind === 'number' && isFinite(src.wind)) { this.wind = src.wind; this.gust = +src.gust || 0; }
    else if (this._wind) { this.wind = this._wind.step(h, this.mood); this.gust = this._wind.gust; this._wind.drain(); }
    else { this.wind = 5 * Math.sin(this.time * 0.6); this.gust = 0; }
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / ft, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / ft);
    if (this.party !== this._partyT) this.party = this._partyT > this.party ? Math.min(this._partyT, this.party + h / FADE_TIME) : Math.max(this._partyT, this.party - h / FADE_TIME);
    this._stepLevels(h);
    this._ambient();
    this._stepSky(h);
    this._lastTargets = this._targets();
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
    for (i = this.rainRipples.length - 1; i >= 0; i--) {
      var q = this.rainRipples[i]; q.t += h;
      var u = q.t / q.life;
      q.r = q.r0 + (q.r1 - q.r0) * (1 - (1 - u) * (1 - u)); q.a = q.a0 * (1 - u);
      if (u >= 1) this.rainRipples.splice(i, 1);
    }
  };
  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._respawn = function (p) { this._kill(p); if (this._live(p)) this._spawn(p.group, p.emitter, false); };
  P._stepP = function (p, h) {
    var W = this.width, H = this.height, G = this.groundY, u, wind = this.wind, sea = this._sea(), ws = clamp(wind / 60, -1, 1);
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'fall':
        p.vx = wind * 1.4 + 30 * Math.cos(p.ph + p.age * p.w * 2.2);
        p.vy = p.fall + 16 * Math.sin(p.ph + p.age * 3.1);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * 2.5 * h; p.flipX = Math.cos(p.ph + p.age * 3.4);
        p.alpha = p.a0 * p.fade;
        if (p.y > G + 60 || p.x > W + 60 || p.x < -60) { this._respawn(p); return; }
        break;
      case 'leaf':   // terminal-speed fall + flutter + wind drift (≈ 240 px/s at wind 1); a gust lifts them
        p.vx = ws * 240 * p.depth + (ws >= 0 ? 30 : -30) + 30 * Math.cos(p.ph + p.age * p.w * 2.2);
        p.vy = p.fall - 60 * this.gust + 16 * Math.sin(p.ph + p.age * 3.1);
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * 2.5 * h + ws * 2 * h; p.flipX = Math.cos(p.ph + p.age * 3.4);
        p.alpha = p.a0 * p.fade * clamp((G + 10 - p.y) / 40, 0, 1);
        if (p.y > G + 10 || p.x > W + 50 || p.x < -50 || p.y < -80) { this._respawn(p); return; }
        break;
      case 'mote':
        u = p.age / p.life;
        if (u >= 1 || p.y < -20) { this._respawn(p); return; }
        p.x += (p.sway * Math.cos(p.ph + p.age * p.sw) + 0.8 * wind) * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'spray':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.x = p.x0 + (p.drift + 40 * Math.abs(ws)) * (ws >= 0 ? 1 : -1) * p.age; p.y = p.y0 - p.hopH * (1 + this.gust) * 4 * u * (1 - u);
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.abs(ws) + 0.5 * this.gust);
        break;
      case 'rain':   // fast streaks slanted by the wind; a ring where each lands on the sea
        p.vx = (wind * 5 + 40) * p.depth;
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot = -Math.atan2(p.vx, p.vy); p.sy = 1.6;
        p.alpha = p.a0 * p.fade * this.rain;
        if (p.y >= p.ly) {
          if (!p.dying && p.ly >= sea.y0 && p.ly <= sea.y1 && p.x > 0 && p.x < W) this._ring(p.x, p.ly, 5 + 3 * (p.ly - sea.y0) / Math.max(1, sea.y1 - sea.y0), this.rng.float(0.35, 0.55));
          if (p.dying) { this._kill(p); return; }
          p.y = -this.rng.float(10, 80); p.x = this.rng.float(-0.15, 1.05) * W; p.ly = this.rng.float(sea.y0, H);
        }
        break;
      case 'droplet':
        p.x += 30 * ws * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade;
        if (p.y >= p.ly) { this._ring(p.x, p.ly, 6, 0.5); this._respawn(p); return; }
        break;
      case 'bubble':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.x += (p.sway * Math.cos(p.ph + p.age * p.sw) + 0.3 * wind) * h; p.y += p.vy * h;
        p.size = p.s0 * (0.8 + 0.2 * Math.sin(p.age * 5 + p.ph));
        p.alpha = p.a0 * p.fade * Math.min(1, Math.sin(Math.PI * u) * 3);
        break;
      case 'pconf':
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw)) * h; p.y += p.vy * h; p.rot += p.rotV * h; p.flipX = Math.cos(p.age * p.tumbleW);
        p.alpha = p.a0 * p.fade;
        if (p.y > H + 30) { this._respawn(p); return; }
        break;
      case 'sweep': {
        var nrm = Math.abs(p.vx) + Math.abs(p.vy) + 1e-6;
        p.x += (p.vx + (-p.vy / nrm) * p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.y += (p.vy + (p.vx / nrm) * p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.rot += p.spin * h; p.flipX = Math.cos(p.ph + p.age * 4);
        p.alpha = p.a0 * Math.min(1, p.age * 6);
        var off = (p.vx > 0 && p.x > W + 60) || (p.vx < 0 && p.x < -60) || (p.vy > 0 && p.y > H + 60) || (p.vy < 0 && p.y < -60);
        if (off || p.age > p.life) { this._kill(p); return; }
        break;
      }
      case 'confetti': {
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var drag = Math.pow(0.15, h);
        p.vx *= drag; p.vy = p.vy * drag + 520 * h;
        p.vx += (Math.sin(p.age * 5 + p.rotV) * 40 + 0.5 * wind) * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.tumbleW);
        p.alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        break;
      }
      case 'bburst': {   // drag slows the shot (≈ 0.4 s), then a slow float up with a wobble; pops (fades) at the end
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        var dr = Math.pow(0.04, h);
        p.vx = p.vx * dr + (1 - dr) * (0.4 * wind + 18 * Math.sin(p.ph + p.age * 3)); p.vy = p.vy * dr + (1 - dr) * (-30);
        p.x += p.vx * h; p.y += p.vy * h;
        p.size = p.s0 * (0.9 + 0.12 * Math.sin(p.ph + p.age * 6));
        p.alpha = u > 0.8 ? (1 - u) / 0.2 : 1;
        break;
      }
      case 'tumble': {
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        p.vx *= Math.pow(0.4, h); p.vy = p.vy * Math.pow(0.4, h) + p.g * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      }
      case 'drip': {
        u = p.age / p.life;
        if (u >= 1 || (p.vy > 0 && p.y > p.ly)) { this._kill(p); return; }
        p.vy += p.g * h; p.x += p.vx * h; p.y += p.vy * h;
        p.alpha = 1 - 0.4 * u;
        break;
      }
      case 'puff':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.05, h); p.vy = p.vy * Math.pow(0.05, h) + 60 * h;
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw)) * h; p.y += p.vy * h; p.rot = 0.6 * Math.sin(p.ph + p.age * p.sw);
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : Math.min(1, u * 10);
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
  };

  CR.Weather = Weather;
})(window.CR = window.CR || {});
