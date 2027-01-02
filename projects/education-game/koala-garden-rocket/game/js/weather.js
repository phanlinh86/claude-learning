/* Mika's Garden Rocket — KG.Weather (headless, deterministic garden seasons over the hedge, all daylight: spring → summer → autumn →
 * winter; DESIGN §0 GARDEN DELTA + §5.3; the season looks of ../elephant-camp-peekaboo on the jungle weather's particle schema). Node-safe.
 *
 *   const wx = new KG.Weather({ width, height, seed, layout });
 *   wx.windSource = world;              // recommended: follow the world's breeze (world.wind px/s²; autumn has gentle gusts)
 *   wx.resize(W, H, layout);           // world.layout (canopyY = the shop roofline: where petals / leaves / snow fall to)
 *   wx.setWeather(i, { instant });     // 0 spring, 1 summer, 2 autumn, 3 winter (2.5 s crossfade)
 *   wx.setParty(on, { instant })       // session-done party: confetti + gold stars + warm sparkles whatever the season
 *   wx.update(dt);                     // fixed 1/60 s steps
 *   wx.wind / wx.gust                  // px/s² horizontal / 0..1 (gusts only in autumn, gentle)
 *   wx.burst(x, y, { kind: 'stars'|'sparkle'|'confetti'|'snowflakes'|'leaves'|'petals'|'snow'|'season'|'dots', n, color })   // one-shot
 *       ('snowflakes' = the finale burst of warm glowing sparkles, sprite 'firefly'; alias 'fireflies'; 'snow' = a puff of snow;
 *        'season' = the season's bits: petals / sparkle / leaves / snow)
 *   wx.wipeParticles(dir)              // the season wipe: ≈ 60 particles sweeping across along dir {x, y} in ≈ 1.1 s — spring blossom
 *                                      // petals (+ leaves), summer sun sparkles (+ motes), autumn leaves (+ petals), winter snow (+ sparkles)
 *                                      // (layer 'front', kind 'sweep'; +60 over the cap)
 *   wx.ambient { skyTop, skyMid, skyBottom (hex), tint (rgba for far / mid only | null), light 0..1, sunX, sunY (px), sunA 0..1
 *                (winter 0.4: a pale sun), moonX, moonY (px), moonA 0 (kept), stars 0 (kept; every season is daylight), night 0..1 (=
 *                warm lit windows: spring 0, summer 0, autumn 0.1, winter 0.6), mist 0..1 (winter haze 0.4), rays 0..1, dark 0..0.45,
 *                snow 0..1 (winter 1: snow caps), wind 0..1 (windPx = signed px/s²), gust 0..1, rain 0..1 (the current shower strength:
 *                spring showers ≈ 0.35 that come and go, summer short sun showers ≈ 0.2, autumn steady drizzle ≈ 0.5, winter 0), rainbow 0,
 *                mood 'spring'|'summer'|'autumn'|'winter', moodIndex (= season), env (= mood: env/far_<env>.svg, env/mid_<env>.svg),
 *                envFrom, envMix 0..1, party 0..1 }
 *   wx.clouds[] { type 'cloud_a'|'cloud_b', x, y (centre), s (scale of the 300×140 sprite), alpha, flipX }   slow drift
 *   wx.stars[]  { x, y, r, a }   kept for the API (ambient.stars is 0 in every season)
 *   wx.particles[] { type (= sprite: mote, sparkle, star, leaf, petal, butterfly, confetti_a, confetti_b, dot, firefly, snow), sprite, x, y,
 *                    size (px), r, rot, alpha, layer 'back'|'front', kind, color (hex | null), flipX?, flap? }  SCREEN px.
 *                  + rain (garden §00): { type 'rain', x, y (the streak's LOWER end), size (streak length 14–26 px), rot (fall angle rad,
 *                    0 = straight down, + = leaning right with the wind), alpha ≤ 0.35, layer 'back' (≥ 75 %) | 'front', color }
 *                    ≤ 60 streaks; { type 'splash', x, y, size (ring radius px, growing), alpha ≤ 0.35, layer 'back' } ≤ 16, only
 *                    below layout.canopyY (on the lawn). Both inside the 120 cap.
 */
(function (KG) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, SWEEP_CAP = 60, AMBIENT_CAP = 70, REF_AREA = 1280 * 720, FADE_TIME = 2.5, N_CLOUDS = 6, STAR_N = 60;
  var NAMES = ['spring', 'summer', 'autumn', 'winter'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }
  function mix(a, b, u) { var p = hex(a), q = hex(b); return toHex([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]); }

  // DESIGN §0 (GARDEN DELTA) skies per season — all daylight (winter is a pale grey-blue snow day, NOT a night sky); calmer than every
  // answer colour. sun / moon as fractions of (W, the sky height above the shop roofline); clouds = how many of 6 show.
  // `night` (0..1) = how warm-lit the windows are (isles' arched windows, the townhouses); `snow` (0..1) = snow caps / snowfall.
  var MOODS = [
    { name: 'spring', top: '#A9D3EA', bottom: '#FBE3CF', tint: [255, 222, 200, 0.05],
      amb: { light: 1, sunX: 0.22, sunY: 0.3, sunA: 1, moonX: 0.78, moonY: 0.16, moonA: 0, stars: 0, night: 0, mist: 0.2, rays: 0.3, dark: 0, clouds: 4, cloudA: 0.9, snow: 0 },
      emitters: [{ kind: 'fall', sprite: 'petal', layer: 'back', count: 9, size: [10, 15], alpha: [0.75, 0.95], fall: [16, 30], sway: 34 },   // blossom petals drifting
        { kind: 'fall', sprite: 'petal', layer: 'front', count: 4, size: [13, 18], alpha: [0.8, 1], fall: [22, 36], sway: 40 },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 4, size: [7, 11], alpha: [0.3, 0.55], color: '#FFF4E4' },
        { kind: 'butterfly', sprite: 'butterfly', layer: 'back', count: 3, size: [18, 24], alpha: [0.85, 1] }] },
    { name: 'summer', top: '#6FBDE8', bottom: '#D2EDF7', tint: [255, 244, 214, 0.03],
      amb: { light: 1, sunX: 0.74, sunY: 0.13, sunA: 1, moonX: 0.78, moonY: 0.16, moonA: 0, stars: 0, night: 0, mist: 0, rays: 1, dark: 0, clouds: 3, cloudA: 0.95, snow: 0 },
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 10, size: [7, 12], alpha: [0.3, 0.6], color: '#FFF8E0' },   // warm sun motes
        { kind: 'glint', sprite: 'sparkle', layer: 'front', count: 4, size: [10, 16], alpha: [0.5, 0.85], color: '#FFF4D0' },   // sunshine glints
        { kind: 'glint', sprite: 'sparkle', layer: 'back', count: 3, size: [8, 13], alpha: [0.45, 0.75], color: '#FFF8E6' },
        { kind: 'butterfly', sprite: 'butterfly', layer: 'back', count: 2, size: [18, 24], alpha: [0.85, 1] }] },
    { name: 'autumn', top: '#B9A8D8', bottom: '#F8CFA8', tint: [255, 170, 110, 0.07],
      amb: { light: 0.97, sunX: 0.8, sunY: 0.42, sunA: 0.9, moonX: 0.78, moonY: 0.16, moonA: 0, stars: 0, night: 0.1, mist: 0.1, rays: 0.5, dark: 0.04, clouds: 4, cloudA: 0.88, snow: 0 },
      emitters: [{ kind: 'fall', sprite: 'leaf', layer: 'back', count: 10, size: [14, 22], alpha: [0.85, 1], fall: [32, 54], sway: 30, autumn: true },   // leaves tumbling on the breeze
        { kind: 'fall', sprite: 'leaf', layer: 'front', count: 5, size: [18, 26], alpha: [0.85, 1], fall: [40, 62], sway: 36, autumn: true }] },
    { name: 'winter', top: '#AFC3D6', bottom: '#E4ECF2', tint: [210, 226, 246, 0.08],
      amb: { light: 0.92, sunX: 0.78, sunY: 0.22, sunA: 0.4, moonX: 0.78, moonY: 0.16, moonA: 0, stars: 0, night: 0.6, mist: 0.4, rays: 0, dark: 0.06, clouds: 5, cloudA: 0.9, snow: 1 },
      emitters: [{ kind: 'snow', sprite: 'snow', layer: 'back', count: 26, size: [6, 11], alpha: [0.6, 0.9], fall: [26, 42], sway: 14 },   // gentle snowfall
        { kind: 'snow', sprite: 'snow', layer: 'front', count: 12, size: [11, 17], alpha: [0.8, 1], fall: [42, 64], sway: 20 }] }
  ];
  MOODS.forEach(function (m) { m.mid = mix(m.top, m.bottom, 0.5); m._top = hex(m.top); m._mid = hex(m.mid); m._bot = hex(m.bottom); m._tint = m.tint || [255, 255, 255, 0]; });
  var NUM_KEYS = ['light', 'sunX', 'sunY', 'sunA', 'moonX', 'moonY', 'moonA', 'stars', 'night', 'mist', 'rays', 'dark', 'clouds', 'cloudA', 'snow'];
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], color: '#FFD54A' },
    { kind: 'confetti', sprite: 'confetti_a', alt: 'confetti_b', layer: 'front', count: 14, size: [12, 18], alpha: [0.85, 1] },
    { kind: 'firefly', sprite: 'firefly', layer: 'front', count: 6, size: [16, 22], alpha: [0.7, 1] }];   // warm sparkle dots
  // the season wipe: [main sprite (2 of 3), second sprite] — blossom petals / sun sparkles / autumn leaves / snowflakes
  var SWEEP = [['petal', 'leaf'], ['sparkle', 'mote'], ['leaf', 'petal'], ['snow', 'sparkle']];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var PETALS = ['#F1D3D3', '#F6E1DC', '#FBEFE6', '#FFFFFF'];       // muted blossom petals (calmer than answer pink)
  var LEAVES = ['#8FAE78', '#7FA06C', '#A7BE6E', '#B9C98A'];       // muted street-tree greens (calmer than answer green)
  var AUTUMN = ['#C9A060', '#B8875A', '#D4B47C', '#A9805A'];       // ochre / amber (never answer orange #FF9A2E)
  var SNOW = ['#FFFFFF', '#F7FBFF', '#EAF2FA'];
  // garden §00 rain: per season {kind, strength, period (s), dur [min, max] s of rain per period} — deterministic from seed + time
  var RAIN = [{ kind: 'shower', k: 0.35, period: 20, dur: [5, 7] },        // spring: light showers that come and go
    { kind: 'shower', k: 0.2, period: 40, dur: [3.5, 5] },                  // summer: a short sun shower now and then
    { kind: 'steady', k: 0.5 },                                             // autumn: a gentle steady drizzle
    null];                                                                  // winter: snow, no rain
  var RAIN_CAP = 60, SPLASH_CAP = 16, RAIN_PER = 130, RAIN_EDGE = 1.2, RAIN_GROUP = 5, RAIN_ALPHA = [0.24, 0.35], SPLASH_LIFE = 0.38;
  function hash01(a, b, c) {   // a small integer hash → [0, 1) (deterministic shower schedule)
    var h = (a | 0) ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77);
    h = Math.imul(h ^ (h >>> 16), 0x7FEB352D); h = Math.imul(h ^ (h >>> 15), 0x846CA68B); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function smooth01(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 70; this.canopyY = this.groundY;
    this.layout = null;
    this.rng = new KG.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = []; this.stars = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.windSource = opts.windSource || null; this.wind = 0; this.gust = 0;
    this.rain = 0; this._rainSeed = ((opts.seed !== undefined ? opts.seed : 7) * 2654435761) >>> 0;
    this._wind = KG.WindModel ? new KG.WindModel(opts.seed !== undefined ? (opts.seed ^ 0x77) >>> 0 : 11) : null;
    this.ambient = {};
    this._makeClouds();
    this._makeStars();
    if (opts.layout) this._setLayout(opts.layout);
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.SPRITES = ['mote', 'sparkle', 'star', 'leaf', 'petal', 'butterfly', 'confetti_a', 'confetti_b', 'dot', 'firefly', 'mist', 'snow'];
  Weather.CLOUDS = ['cloud_a', 'cloud_b'];
  Weather.SWEEP_CAP = SWEEP_CAP; Weather.SWEEP = SWEEP;
  Weather.RAIN = RAIN; Weather.RAIN_CAP = RAIN_CAP; Weather.SPLASH_CAP = SPLASH_CAP;
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  P._skyBottom = function () { return Math.max(60, Math.min(this.canopyY, this.height)); };
  P._setLayout = function (L) {
    this.layout = L;
    if (L && isFinite(L.canopyY)) { this.canopyY = L.canopyY; this.groundY = L.canopyY; }
    else if (L && L.play) { this.groundY = L.play.y1; this.canopyY = this.groundY; }
  };
  /** Night stars: fixed fractions of the upper sky (→ px on resize), each with its own twinkle. */
  P._makeStars = function () {
    var r = this.rng.fork('stars');
    this._starsF = [];
    for (var i = 0; i < STAR_N; i++) this._starsF.push({ fx: r.next(), fy: Math.pow(r.next(), 1.3) * 0.75, r: r.float(0.8, 2.2), ph: r.float(0, TAU), w: r.float(0.8, 2.4) });
    this._placeStars();
  };
  P._placeStars = function () {
    var W = this.width, sb = this._skyBottom();
    this.stars = this._starsF.map(function (s) { return { x: s.fx * W, y: s.fy * sb, r: s.r, a: 1, _s: s }; });
  };
  /** resize(W, H, layout) — layout = world.layout (a number is accepted as the canopy y). */
  P.resize = function (W, H, layout) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.y0 !== undefined) p.y0 *= sy; if (p.x0 !== undefined) p.x0 *= sx; if (p.hx !== undefined) { p.hx *= sx; p.hy *= sy; } }
    for (i = 0; i < this.clouds.length; i++) { var c = this.clouds[i]; c.x *= sx; c.y *= sy; c.y0 *= sy; }
    this.width = W; this.height = H;
    if (layout && typeof layout === 'object') this._setLayout(layout);
    else { this.groundY = layout !== undefined && isFinite(layout) ? layout : this.groundY * sy; this.canopyY = this.groundY; }
    for (i = 0; i < this.particles.length; i++) if (this.particles[i].landY !== undefined) this.particles[i].landY *= sy;
    var cy = this.canopyY;
    this.particles = this.particles.filter(function (q) { return q.kind !== 'splash' || q.y > cy; });
    this._placeStars();
    this._ambient();
  };

  P.setWeather = function (i, opts) {
    i = ((i | 0) % 4 + 4) % 4;
    var instant = opts && opts.instant;
    if (!instant && i === this.mood && this._from) return;
    this._from = this._snapshot();
    this._fromMood = this.mood;
    this.mood = this.weather = i;
    if (instant) {
      this._fadeU = 1; this._fromMood = i;
      for (var k = 0; k < 4; k++) this.ramp[k] = k === i ? 1 : 0;
      this.particles = this.particles.filter(function (p) { return p.group < 0; });
      this._ambient();
      this._lastTargets = this._targets();
      this._populate(true);
      this.rain = this._rainTarget(); this.ambient.rain = clamp(this.rain, 0, 1);
      this._populateRain(true);
    } else { this._fadeU = 0; this._ambient(); }
  };
  P.setParty = function (on, opts) { this._partyT = on ? 1 : 0; if (opts && opts.instant) this.party = this._partyT; this._ambient(); };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), mid: a._mid.slice(), bot: a._bot.slice(), tint: a._tint.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };
  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = u * u * (3 - 2 * u), a = this.ambient, k, W = this.width;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    if (!f || u >= 1) { f = { top: m._top, mid: m._mid, bot: m._bot, tint: m._tint }; for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]]; }
    a._top = C(f.top, m._top); a._mid = C(f.mid, m._mid); a._bot = C(f.bot, m._bot);
    var t0 = f.tint, t1 = m._tint;
    if (t0[3] === 0) t0 = [t1[0], t1[1], t1[2], 0];
    if (t1[3] === 0) t1 = [t0[0], t0[1], t0[2], 0];
    a._tint = [L(t0[0], t1[0]), L(t0[1], t1[1]), L(t0[2], t1[2]), L(t0[3], t1[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); }
    a.skyTop = toHex(a._top); a.skyMid = toHex(a._mid); a.skyBottom = toHex(a._bot);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    var gy = this._skyBottom();
    a.light = a._light; a.sunA = clamp(a._sunA, 0, 1); a.moonA = clamp(a._moonA, 0, 1);
    a.stars = clamp(a._stars, 0, 1); a.night = clamp(a._night, 0, 1); a.mist = clamp(a._mist, 0, 1); a.rays = clamp(a._rays, 0, 1);
    a.dark = clamp(a._dark, 0, 0.45); a.darkness = a.dark;
    a.rain = clamp(this.rain || 0, 0, 1); a.rainbow = 0; a.snow = clamp(a._snow, 0, 1);
    a.sunX = a._sunX * W; a.sunY = a._sunY * gy; a.moonX = a._moonX * W; a.moonY = a._moonY * gy;
    a.windPx = this.wind; a.wind = clamp(Math.abs(this.wind) / 60, 0, 1); a.gust = this.gust;
    a.party = this.party;
    a.moodIndex = a.season = this.mood; a.mood = a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
  };

  // ---------------------------------------------------------------- sky: clouds (a fixed set of 6) + stars
  P._makeClouds = function () {
    var r = this.rng;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      this.clouds.push({ type: i % 2 ? 'cloud_b' : 'cloud_a', x: r.float(0, 1) * this.width, y0: 0, y: 0, s: r.float(0.55, 1.0), alpha: 0, flipX: r.chance(0.5),
        v: r.float(6, 14) * (r.chance(0.5) ? 1 : -1), yf: r.float(0.06, 0.3), ph: r.float(0, TAU), rank: i });
    }
  };
  P._stepSky = function (h) {
    var a = this.ambient, show = a._clouds, sb = this._skyBottom(), W = this.width, i;
    for (i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i], wHalf = 150 * c.s;
      c.y0 = Math.max(30 + 70 * c.s, c.yf * sb * 1.2);
      c.x += (c.v + 0.6 * this.wind) * h;
      if (c.x < -wHalf - 20) c.x = W + wHalf; else if (c.x > W + wHalf + 20) c.x = -wHalf;
      c.y = c.y0 + 4 * Math.sin(this.time * 0.2 + c.ph);
      var vis = clamp(show - c.rank, 0, 1);
      c.alpha += (vis * a._cloudA - c.alpha) * Math.min(1, h * 1.2);
    }
    var t = this.time;
    for (i = 0; i < this.stars.length; i++) { var s = this.stars[i], q = s._s; s.a = 0.55 + 0.45 * Math.sin(t * q.w + q.ph); }
  };

  // ---------------------------------------------------------------- particles
  P._emitters = function (g) { return g < 4 ? MOODS[g].emitters : PARTY_EMIT; };
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, g, e;
    for (g = 0; g < 5; g++) {
      out[g] = [];
      var ramp = g < 4 ? this.ramp[g] * (1 - 0.5 * this.party) : this.party, em = this._emitters(g);
      for (e = 0; e < em.length; e++) { var t = em[e].count * (em[e].kind === 'firefly' ? Math.min(1, k) : k) * ramp; out[g][e] = t; sum += t; }
    }
    var f = sum > AMBIENT_CAP ? AMBIENT_CAP / sum : 1;
    for (g = 0; g < 5; g++) for (e = 0; e < out[g].length; e++) out[g][e] = Math.floor(out[g][e] * f + 1e-9);
    return out;
  };
  P._populate = function (anywhere) {
    var tg = this._targets(), counts = [], i, g, e;
    for (g = 0; g < 5; g++) { counts[g] = []; for (e = 0; e < tg[g].length; e++) counts[g][e] = 0; }
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.group >= 0 && p.group < 5 && !p.dying) counts[p.group][p.emitter]++; }
    for (g = 0; g < 5; g++) for (e = 0; e < tg[g].length; e++) {
      var have = counts[g][e], want = tg[g][e], n = anywhere ? want - have : Math.min(1, want - have);
      for (i = 0; i < n && this._count() < HARD_CAP; i++) this._spawn(g, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) { var q = this.particles[i]; if (q.group === g && q.emitter === e && !q.dying) { q.dying = true; extra--; } }
      }
    }
  };
  P._live = function (p) { var tg = this._lastTargets; return tg && tg[p.group] && tg[p.group][p.emitter] > 0; };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, G = this.groundY, H = this.height;
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.1, 0.9) * G, size: r.float(em.size[0], em.size[1]), rot: 0,
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU) };
    if (em.alt && r.chance(0.5)) p.sprite = p.type = em.alt;
    switch (em.kind) {
      case 'fall':   // spring blossom petals / autumn leaves drifting down (terminal speed + flutter + the breeze), tumbling
        p.x = r.float(-0.05, 1.05) * W; p.y = anywhere ? r.float(-0.05, 1) * G : -r.float(10, 60);
        p.w = r.float(0.6, 1.4); p.spin = r.float(-1.5, 1.5); p.fall = em.fall ? r.float(em.fall[0], em.fall[1]) : r.float(30, 48); p.rot = r.float(0, TAU); p.flipX = 1;
        p.swayA = em.sway || 30;
        p.color = em.sprite === 'petal' ? r.pick(PETALS) : r.pick(em.autumn ? AUTUMN : LEAVES);
        break;
      case 'snow':   // winter: gentle snowfall — a slow terminal fall, a soft side-to-side sway, the breeze (half), a slow turn
        p.x = r.float(-0.05, 1.05) * W; p.y = anywhere ? r.float(-0.05, 1) * G : -r.float(10, 60);
        p.fall = r.float(em.fall[0], em.fall[1]); p.swayA = em.sway; p.w = r.float(0.4, 0.9); p.spin = r.float(-0.6, 0.6); p.rot = r.float(0, TAU);
        p.color = null;
        break;
      case 'mote':   // motes drifting up slowly in the light, swaying
        p.y = anywhere ? r.float(0.2, 0.95) * G : G - r.float(0, 60); p.vy = -r.float(8, 18); p.sway = r.float(10, 24); p.sw = r.float(0.4, 0.9);
        p.life = r.float(6, 11); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'mist':   // big pale wisps drifting slowly over the treetops (morning)
        p.x0 = r.float(-0.1, 1.1) * W; p.y0 = G - r.float(10, 90); p.x = p.x0; p.y = p.y0; p.vx = r.float(5, 12) * (r.chance(0.5) ? 1 : -1);
        p.life = r.float(14, 24); p.age = anywhere ? r.float(0, p.life) : 0; p.flipX = r.chance(0.5) ? -1 : 1;
        break;
      case 'glint':   // dew / sunbeam sparkles, party stars: twinkle in place, then respawn elsewhere
        p.x0 = r.float(0.03, 0.97) * W; p.y0 = r.float(0.05, 0.8) * G; p.x = p.x0; p.y = p.y0;
        p.life = r.float(1.2, 2.6); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-0.8, 0.8); p.fade = 1;
        break;
      case 'butterfly':   // a few pale butterflies flutter over the treetops
        p.x0 = r.float(0.1, 0.9) * W; p.y0 = r.float(0.45, 0.95) * G; p.x = p.x0; p.y = p.y0; p.vx = r.float(18, 34) * (r.chance(0.5) ? 1 : -1);
        p.life = r.float(12, 22); p.age = anywhere ? r.float(0, p.life) : 0; p.flapW = r.float(9, 13);
        break;
      case 'firefly':   // night: drifting on a slow Lissajous loop around a home point; the glow pulses
        p.hx = r.float(0.03, 0.97) * W; p.hy = r.float(0.2, 1.02) * G;
        p.ax = r.float(20, 50); p.ay = r.float(12, 30); p.wx = r.float(0.15, 0.35); p.wy = r.float(0.2, 0.45);
        p.blinkW = r.float(1.2, 2.6); p.blinkPh = r.float(0, TAU); p.x = p.hx; p.y = p.hy; p.color = '#FFE8A0';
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
  /** Particles that count toward the cap (the wipe sweep has its own +60). */
  P._count = function () { var n = 0; for (var i = 0; i < this.particles.length; i++) if (this.particles[i].kind !== 'sweep') n++; return n; };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  function tintOf(c) { return c && c.charAt(0) !== '#' && KG.PALETTE && KG.PALETTE[c] ? KG.PALETTE[c].base : c || null; }

  // ---------------------------------------------------------------- rain (garden §00)
  /** Season k's shower strength at time t (deterministic: seed + time; smooth 1.2 s edges). */
  P._rainOf = function (k, t) {
    var R0 = RAIN[k];
    if (!R0) return 0;
    if (R0.kind === 'steady') return R0.k * (1 + 0.08 * Math.sin(t * 0.31 + (this._rainSeed % 97)));
    var P0 = R0.period, c = Math.floor(t / P0), v = 0;
    for (var cc = c - 1; cc <= c; cc++) {   // a shower may not spill into the next period, but look back one to be safe
      var d = R0.dur[0] + (R0.dur[1] - R0.dur[0]) * hash01(this._rainSeed, cc, k * 7 + 1);
      var t0 = cc * P0 + (P0 - d - 1) * hash01(this._rainSeed, cc, k * 7 + 2), u = t - t0;
      if (u > 0 && u < d) v = Math.max(v, smooth01(u / RAIN_EDGE) * smooth01((d - u) / RAIN_EDGE));
    }
    return R0.k * v;
  };
  /** The strength the rain heads to now: the seasons' showers weighted by their crossfade ramps (the party halves it). */
  P._rainTarget = function () {
    var v = 0;
    for (var k = 0; k < 4; k++) if (this.ramp[k] > 0) v += this.ramp[k] * this.ramp[k] * this._rainOf(k, this.time);   // squared: a departing season's rain clears quickly (playtest: drizzle lingered into winter)
    return clamp(v * (1 - 0.5 * this.party), 0, 1);
  };
  /** How many streaks for the current strength (≤ 60, area-scaled; always leaving room under the 120 cap). */
  P._rainWant = function () { return this.rain < 0.01 ? 0 : Math.min(RAIN_CAP, Math.round(RAIN_PER * this.rain * this.areaScale())); };
  P._rainCounts = function () {
    var n = 0, f = 0, sp = 0;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.kind === 'rain') { n++; if (p.layer === 'front') f++; } else if (p.kind === 'splash') sp++; }
    return { n: n, front: f, splash: sp };
  };
  P._populateRain = function (anywhere) {
    var want = this._rainWant(), c = this._rainCounts(), add = anywhere ? want - c.n : Math.min(2, want - c.n);
    // while a shower thins out, keep the front share ≤ 25 %: excess front streaks step behind the flowers
    for (var j = 0, lim = Math.floor(0.25 * c.n); c.front > lim && j < this.particles.length; j++) { var q = this.particles[j]; if (q.kind === 'rain' && q.layer === 'front') { q.layer = 'back'; c.front--; } }
    for (var i = 0; i < add && this._count() < HARD_CAP; i++) { this._spawnRain(anywhere, c.front < Math.floor(0.25 * want)); if (this.particles[this.particles.length - 1].layer === 'front') c.front++; }
  };
  P._spawnRain = function (anywhere, frontOk) {
    var r = this.rng, W = this.width, H = this.height, G = this.groundY, front = frontOk && r.chance(0.2);
    var size = front ? r.float(20, 26) : r.float(14, 22);
    var p = { type: 'rain', sprite: 'rain', x: 0, y: 0, size: size, rot: 0, alpha: 0, layer: front ? 'front' : 'back', kind: 'rain',
      group: RAIN_GROUP, emitter: 0, a0: r.float(RAIN_ALPHA[0], RAIN_ALPHA[1]) * (front ? 0.85 : 1), fade: anywhere ? 1 : 0, dying: false, age: 0,
      vx: 0, vy: 380 + 16 * size, color: this.mood === 1 ? '#F4FAFF' : '#D8E8F4', ph: r.float(0, TAU) };
    // where it lands: on the lawn (below the hedge top) when there is one, else just below the screen
    p.landY = H - G > 16 ? r.float(G + 8, H - 4) : H + 30;
    var lean = this.wind * 8;   // the streaks slant with the breeze
    p.y = anywhere ? r.float(-0.05, 1) * p.landY : -r.float(0, 90);
    p.x = r.float(-0.05, 1.05) * W - lean * (p.y + 60) / p.vy;   // start upwind so the slant covers the screen evenly
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._splash = function (x, y) {
    if (!(y > this.canopyY) || this._count() >= HARD_CAP || this._rainCounts().splash >= SPLASH_CAP) return null;
    var r = this.rng, p = { type: 'splash', sprite: 'splash', x: x, y: y, size: 2, rot: 0, alpha: 0, layer: 'back', kind: 'splash',
      group: RAIN_GROUP, emitter: 1, a0: r.float(0.22, 0.35), fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: '#E4F0F8',
      rMax: r.float(8, 14), life: SPLASH_LIFE };
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'sparkle';
    if (kind === 'fireflies') kind = 'snowflakes';   // the jungle name of the finale burst (kept alias)
    if (kind === 'season') kind = ['petals', 'sparkle', 'leaves', 'snow'][this.mood];   // the season's bits
    var n = o.n || (kind === 'snowflakes' ? 40 : 12), r = this.rng, a, sp;
    for (var i = 0; i < n; i++) {
      if (this._count() >= HARD_CAP) this._dropOldest();
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: tintOf(o.color) || null, rotV: 0, g: 0, life: 1 };
      switch (kind) {
        case 'confetti':
          p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
          if (!o.color) p.color = r.pick(CONFETTI);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(260, 560);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
          break;
        case 'snowflakes':   // the finale burst: glowing sparkles shoot up from the treehouse, slow down (drag), then drift and blink out
          p.sprite = 'firefly'; p.kind = 'fburst'; p.size = r.float(14, 22); p.color = o.color ? tintOf(o.color) : '#FFE8A0';
          a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); sp = r.float(220, 520);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(1.6, 2.6); p.ph = r.float(0, TAU); p.blinkW = r.float(4, 8); p.rot = 0;
          break;
        case 'petals': case 'leaves': case 'snow':   // a soft puff: pop out, then sway down slowly (leaves: the season's colours)
          p.sprite = kind === 'petals' ? 'petal' : kind === 'snow' ? 'snow' : 'leaf'; p.kind = 'puff'; p.size = r.float(12, 20);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(80, 230); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
          p.life = r.float(1.2, 2); p.sway = r.float(20, 40); p.sw = r.float(2, 3.5);
          p.color = o.color ? tintOf(o.color) : kind === 'snow' ? null : r.pick(kind === 'petals' ? PETALS : this.mood === 2 ? AUTUMN : LEAVES);
          p.ph = r.float(0, TAU);
          break;
        case 'dots':
          p.sprite = 'dot'; p.kind = 'dot'; p.size = r.float(8, 16);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(120, 320);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(0.45, 0.8); p.g = 700; p.rot = 0;
          break;
        default:   // 'sparkle' | 'stars'
          p.sprite = kind === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
          a = r.float(0, TAU); sp = r.float(80, 240); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - (kind === 'stars' ? 100 : 0);
          p.rotV = r.float(-3, 3); p.g = kind === 'stars' ? 300 : 0;
          if (!o.color && kind === 'stars') p.color = '#FFD54A';
      }
      p.type = p.sprite; p.s0 = p.size; p.r = p.size / 2;
      this.particles.push(p);
    }
  };

  /** The leaf wipe (DESIGN §5.2): ≈ 60 particles (leaves + the mood's sprite) in a band that crosses the screen along dir in ≈ 1.1 s;
   *  they are extra (the ambient cap stays 120, the sweep adds ≤ 60) and die once off screen. */
  P.wipeParticles = function (dir) {
    dir = dir || { x: 1, y: 0 };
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
      if (p.sprite === 'mote') p.color = '#FFF2C4';
      if (p.sprite === 'leaf') p.color = r.pick(this.mood === 2 ? AUTUMN : LEAVES);
      if (p.sprite === 'sparkle') p.color = '#FFF4D0';
      if (p.sprite === 'snow') p.color = null;
      if (p.sprite === 'petal') p.color = r.pick(PETALS);
      if (p.sprite === 'firefly') p.color = '#FFE8A0';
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
    this.time += h;
    var k, ft = this.fadeTime, src = this.windSource;
    if (src && typeof src.wind === 'number' && isFinite(src.wind)) { this.wind = src.wind; this.gust = +src.gust || 0; }
    else if (this._wind) { this.wind = this._wind.step(h, this.mood); this.gust = this._wind.gust; this._wind.drain(); }
    else { this.wind = 5 * Math.sin(this.time * 0.6); this.gust = 0; }
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / ft, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / ft);
    if (this.party !== this._partyT) this.party = this._partyT > this.party ? Math.min(this._partyT, this.party + h / FADE_TIME) : Math.max(this._partyT, this.party - h / FADE_TIME);
    this._ambient();
    this._stepSky(h);
    this._lastTargets = this._targets();
    this._populate(false);
    var rt = this._rainTarget();
    this.rain += (rt - this.rain) * Math.min(1, h * 2.5);   // smooth fade in / out on top of the 1.2 s shower edges
    if (this.rain < 1e-4 && rt === 0) this.rain = 0;
    this.ambient.rain = clamp(this.rain, 0, 1);
    this._populateRain(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };
  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._respawn = function (p) { this._kill(p); if (this._live(p)) this._spawn(p.group, p.emitter, false); };
  P._stepP = function (p, h) {
    var W = this.width, H = this.height, G = this.groundY, u, wind = this.wind;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'fall':
        p.vx = wind * 1.4 + (p.swayA || 30) * Math.cos(p.ph + p.age * p.w * 2.2);
        p.vy = p.fall + 16 * Math.sin(p.ph + p.age * 3.1);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * 2.5 * h; p.flipX = Math.cos(p.ph + p.age * 3.4);
        p.alpha = p.a0 * p.fade;
        if (p.y > G + 60 || p.x > W + 60 || p.x < -60) { this._respawn(p); return; }
        break;
      case 'snow':
        p.vx = wind * 0.7 + p.swayA * Math.sin(p.ph + p.age * p.w * 1.6);
        p.vy = p.fall * (0.9 + 0.1 * Math.sin(p.ph + p.age * 1.3));
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h;
        p.alpha = p.a0 * p.fade;
        if (p.y > (p.layer === 'front' ? H + 30 : G + 40) || p.x > W + 60 || p.x < -60) { this._respawn(p); return; }
        break;
      case 'mote':
        u = p.age / p.life;
        if (u >= 1 || p.y < -20) { this._respawn(p); return; }
        p.x += (p.sway * Math.cos(p.ph + p.age * p.sw) + 0.8 * wind) * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'mist':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.x = p.x0 + p.vx * p.age; p.y = p.y0 + 6 * Math.sin(p.age * 0.3 + p.ph);
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'butterfly':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.x += (p.vx + 30 * Math.sin(p.age * 1.3 + p.ph) + 0.6 * wind) * h; p.y = p.y0 + 26 * Math.sin(p.age * 1.7 + p.ph) + 10 * Math.sin(p.age * 4.1);
        if (p.x < -30) { p.x = -30; p.vx = Math.abs(p.vx); } else if (p.x > W + 30) { p.x = W + 30; p.vx = -Math.abs(p.vx); }
        p.flipX = p.vx < 0 ? -1 : 1; p.flap = 0.5 + 0.5 * Math.sin(p.age * p.flapW); p.rot = 0.15 * Math.sin(p.age * 2);
        p.alpha = p.a0 * p.fade * Math.min(1, Math.sin(Math.PI * u) * 4);
        break;
      case 'firefly': {
        p.x = p.hx + p.ax * Math.sin(p.wx * TAU * p.age + p.ph) + 0.3 * wind * Math.sin(0.1 * p.age);
        p.y = p.hy + p.ay * Math.sin(p.wy * TAU * p.age + 1.7 * p.ph);
        var bl = 0.5 + 0.5 * Math.sin(p.blinkW * p.age + p.blinkPh);
        p.alpha = p.a0 * p.fade * (0.15 + 0.85 * bl * bl); p.size = p.s0 * (0.85 + 0.25 * bl);
        if (!this._live(p) && !p.dying) p.dying = true;
        break;
      }
      case 'rain': {   // a fast, slanted streak; lands on the lawn (a splash ring) or falls off the screen
        var vis = clamp(this.rain / 0.12, 0, 1);
        p.vx = this.wind * 8;
        p.x += p.vx * h; p.y += p.vy * h; p.rot = clamp(Math.atan2(p.vx, p.vy), -0.35, 0.35);
        p.alpha = Math.min(RAIN_ALPHA[1], p.a0 * p.fade * (0.5 + 0.5 * vis));
        if (p.y >= p.landY || p.x > W + 80 || p.x < -80) {
          if (p.y >= p.landY && this.rng.chance(0.55)) this._splash(p.x, p.landY);
          this._kill(p);
          var rc = this._rainCounts();
          if (rc.n < this._rainWant()) this._spawnRain(false, rc.front < Math.floor(0.25 * this._rainWant()));
          return;
        }
        break;
      }
      case 'splash':   // a flat ring widening on the lawn, fading out
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.size = 2 + (p.rMax - 2) * (1 - (1 - u) * (1 - u)); p.alpha = p.a0 * (1 - u);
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
      case 'confetti': {   // air drag: a quick slow-down, then a gentle tumbling fall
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
      case 'fburst': {   // drag slows the shot (≈ 0.4 s), then a slow float up with a wobble; blinks; fades at the end
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        var dr = Math.pow(0.04, h);
        p.vx = p.vx * dr + (1 - dr) * (0.4 * wind + 18 * Math.sin(p.ph + p.age * 3)); p.vy = p.vy * dr + (1 - dr) * (-22);
        p.x += p.vx * h; p.y += p.vy * h;
        var b2 = 0.5 + 0.5 * Math.sin(p.ph + p.age * p.blinkW);
        p.alpha = (u > 0.7 ? (1 - u) / 0.3 : 1) * (0.35 + 0.65 * b2); p.size = p.s0 * (0.8 + 0.3 * b2);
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

  KG.Weather = Weather;
})(window.KG = window.KG || {});
