/* Tibu's Lotus Pond Puzzle — LP.Weather (headless, deterministic sky / light / particles of ONE jungle lotus pond in four seasons;
 * DESIGN §E.1 / §E.4 — ported from Bin's Jungle Blooms (../turtle-jungle-blooms/game/js/weather.js) onto the §D.4 API). Node-safe.
 *
 *   const wx = new LP.Weather({ width, height, seed, groundY });
 *   wx.resize(W, H, groundY);          // world.layout.groundY
 *   wx.setWeather(i, { instant });     // 0 spring, 1 summer, 2 autumn (rainy season), 3 winter (misty) — 2.5 s crossfade of every
 *                                      //   numeric field + the colours
 *   wx.setParty(on, { instant })       // session-done party: gold stars + sparkles whatever the season
 *   wx.setWater(y0, y1) / setLawn      // the POND band in screen px (render passes it: the water surface top → the screen bottom):
 *                                      //   rain streaks end on it with ripple rings, summer sun glints twinkle on it (default: the
 *                                      //   lowest 34 % above groundY)
 *   wx.setNightLight(x, y)             // kept for the old API (no night-light in the jungle; harmless)
 *   wx.update(dt);                     // fixed 1/60 s steps (accumulator) → the same result for any dt split
 *   wx.addDust(x, y, n)                // a soft leaf-dust puff
 *   wx.burst(x, y, { kind: 'stars'|'sparkle'|'petals'|'splash'|'confetti'|'dust'|'dots'|'leaves'|'hay', n, color })   // one-shot
 *        'hay'    = WATER DROPLETS (a leaf lifted off / landing on the water): little drops hop up in short arcs and fall back to
 *                   the surface (never below y + 2), gone in ≤ 1 s
 *        'splash' = one ripple ring (kind 'ring') + droplets;  'petals' = blossom petals tossed up (the lotus bank / the finale);
 *        'leaves' = alias of 'petals'
 *   wx.ambient { skyTop, skyMid, skyBottom, horizon (sky gradient top → bottom), tint (light overlay over the backdrop only, rgba |
 *                null), light 0..1, darkness 0..0.45,
 *                sunX, sunY (normalised screen 0..1, a hint — render picks the exact spot clear of the board), sunA 0..1 (the warm
 *                sun; autumn 0.3 behind clouds, winter 0), moonX, moonY, moonA 0..1 (= the PALE WINTER SUN DISC behind the mist),
 *                starsA 0, lampA 0, beamA 0 (kept for old render code), rays 0..1 (soft sunbeams), raysColor,
 *                wind −1..1 (the breeze: spring ≈ 0.1, summer gusts ≤ ±0.35, autumn ≈ 0.08, winter 0; > 0 blows right), gust 0..1,
 *                tree (rad: a plant's lean), rain 0..1 (autumn shower), rainSlant (rad, 8° + a little of the wind), drips 0..1,
 *                mist 0..1 (winter fog bands; autumn 0.25), wet 0..1 (wet sheen), winterA 0..1 (= the winter ramp: Tibu's scarf),
 *                rainbow 0, puddles 0, window 0 (= lampA; `lantern` alias), party 0..1,
 *                mood / env / name 'spring'|'summer'|'autumn'|'winter', moodIndex = season, envFrom, envMix 0..1 }
 *   wx.clouds[] { type 'cloud_a'|'cloud_b'|'cloud_grey', x, y (centre, screen px, upper sky), s (scale of the 300×140 sprite),
 *                 alpha, flipX }
 *   wx.particles[] { type (= sprite, Weather.SPRITES), sprite, x, y, size (drawn px), r (= size / 2), rot, alpha, layer 'back'|'front',
 *                    kind, color (hex tint | null), flipX? (number −1..1: scale x by it — wing beat / 3-D turn) }
 *                    SCREEN px. 'back' = behind the board / pieces / Tibu (all ambient weather: rain, mist, petals …), 'front' =
 *                    over everything (bursts, confetti). ≤ 120. kind 'ring' = a ripple ring on the water: render strokes an
 *                    ellipse of radius r (x) × 0.32·r (y), alpha p.alpha.
 *
 *  0 spring : fresh soft light, pink blossom petals drifting on the breeze, 3 little butterflies, pollen motes
 *  1 summer : the brightest, sun high, soft sunbeams; sun glints twinkling on the pond, 3 darting dragonflies, pollen motes
 *  2 autumn : the rainy season — grey-green, a warm light shower slanting 8° (rain streaks ending in ripple rings on the pond),
 *             fat drops falling from the canopy, grey clouds
 *  3 winter : misty — pale and cool, a pale sun disc (moonA) behind the mist, fog bands (mist 1), fog puffs drifting, dew sparkles
 */
(function (LP) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 92, REF_AREA = 1280 * 720, FADE_TIME = 2.5, N_CLOUDS = 6;
  var RAIN_SLANT = 8 * Math.PI / 180;
  var NAMES = ['spring', 'summer', 'autumn', 'winter'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }

  // the sky per season (Bin's Jungle Blooms; calmer and lighter than every answer colour) = tools/art_env.js SKY;
  // mid = the exact midpoint (a 3-stop gradient looks identical); tint = the light over the backdrop only (never the answers).
  // windBase / gusty: wind = windBase·(1 + wander) + gusty·gust·sign (|wind| ≤ windBase·1.45 + gusty) = world CONFIG windEcho / windGusty.
  var MOODS = [
    { name: 'spring', top: '#BFE3EE', mid: '#D4EBE4', bottom: '#E8F3DA', tint: [255, 225, 235, 0.03], rays: '#FFF6D8',
      amb: { light: 0.97, sunX: 0.8, sunY: 0.2, sunA: 0.85, moonX: 0.8, moonY: 0.2, moonA: 0, starsA: 0, lampA: 0, beamA: 0, rays: 0.45,
        rain: 0, drips: 0, mist: 0.08, wet: 0, winterA: 0, clouds: 2, cloudSpeed: 0.8, windBase: 0.08, gusty: 0.02 },
      clouds: 'white',
      emitters: [
        { kind: 'petal', sprite: 'petal', layer: 'back', count: 10, size: [12, 18], alpha: [0.8, 0.95] },        // blossom petals
        { kind: 'flutter', sprite: 'butterfly', layer: 'back', count: 3, size: [22, 28], alpha: [0.85, 1], fixed: true },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 6, size: [6, 10], alpha: [0.35, 0.65], color: '#FFF1C4' }   // pollen
      ] },
    { name: 'summer', top: '#A9DDF0', mid: '#CFE7DC', bottom: '#F4F0C8', tint: null, rays: '#FFF4C8',
      amb: { light: 1, sunX: 0.8, sunY: 0.14, sunA: 1, moonX: 0.8, moonY: 0.2, moonA: 0, starsA: 0, lampA: 0, beamA: 0, rays: 0.8,
        rain: 0, drips: 0, mist: 0, wet: 0, winterA: 0, clouds: 2, cloudSpeed: 0.6, windBase: 0.1, gusty: 0.2 },
      clouds: 'white',
      emitters: [
        { kind: 'glint', sprite: 'sparkle', layer: 'back', count: 9, size: [9, 16], alpha: [0.55, 0.9], color: '#FFF8E0', water: true },   // sun glints on the pond
        { kind: 'darter', sprite: 'dragonfly', layer: 'back', count: 3, size: [26, 32], alpha: [0.85, 1], fixed: true },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 6, size: [6, 10], alpha: [0.35, 0.65], color: '#FFEFC0' }
      ] },
    { name: 'autumn', top: '#A8BCC4', mid: '#C1CDC6', bottom: '#D9DEC8', tint: [140, 160, 170, 0.07], rays: '#E8EEF0',
      amb: { light: 0.9, sunX: 0.8, sunY: 0.16, sunA: 0.3, moonX: 0.8, moonY: 0.2, moonA: 0, starsA: 0, lampA: 0, beamA: 0, rays: 0,
        rain: 1, drips: 1, mist: 0.25, wet: 1, winterA: 0, clouds: 4, cloudSpeed: 1.2, windBase: 0.07, gusty: 0.02 },
      clouds: 'grey',
      emitters: [
        { kind: 'rain', sprite: 'rain', layer: 'back', count: 54, size: [22, 32], alpha: [0.45, 0.7] },   // behind the board / pieces
        { kind: 'drip', sprite: 'drip', layer: 'back', count: 6, size: [8, 12], alpha: [0.7, 0.9] }
      ] },
    { name: 'winter', top: '#D5E2E2', mid: '#E2EAE5', bottom: '#EEF2E8', tint: [190, 215, 225, 0.08], rays: '#F4F8F8',
      amb: { light: 0.95, sunX: 0.8, sunY: 0.2, sunA: 0, moonX: 0.8, moonY: 0.2, moonA: 1, starsA: 0, lampA: 0, beamA: 0, rays: 0.1,
        rain: 0, drips: 0, mist: 1, wet: 0.3, winterA: 1, clouds: 2, cloudSpeed: 0.4, windBase: 0, gusty: 0 },
      clouds: 'white',
      emitters: [
        { kind: 'dew', sprite: 'dew', layer: 'back', count: 14, size: [7, 12], alpha: [0.6, 0.95] },
        { kind: 'mist', sprite: 'mist', layer: 'back', count: 5, size: [150, 240], alpha: [0.18, 0.3], fixed: true },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 5, size: [6, 10], alpha: [0.3, 0.55], color: '#FFFFFF' }
      ] }
  ];
  MOODS.forEach(function (m) { m._top = hex(m.top); m._mid = hex(m.mid); m._bot = hex(m.bottom); m._raysC = hex(m.rays); m._tint = m.tint || [255, 255, 255, 0]; });
  var NUM_KEYS = ['light', 'sunX', 'sunY', 'sunA', 'moonX', 'moonY', 'moonA', 'starsA', 'lampA', 'beamA', 'rays', 'rain', 'drips', 'mist', 'wet', 'winterA',
    'clouds', 'cloudSpeed', 'windBase', 'gusty'];
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], color: '#FFD54A' },
    { kind: 'glint', sprite: 'sparkle', layer: 'front', count: 10, size: [10, 18], alpha: [0.6, 0.95], color: '#FFF6C8' }];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var DUST = ['#DCE6CF', '#CBD9BC', '#EEF2E4'];                                   // soft leaf dust (sage)
  var PETALS = ['#F6CAD3', '#F9DDE2', '#F3E4C8', '#EFD2DA', '#FBEAEC'];             // blossom / lotus petals (muted pinks + cream)
  var DROPS = ['#E4F3F0', '#CFE8E3', '#FFFFFF'];                                  // pond water droplets

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 14;
    this.rng = new LP.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0; this.moodTime = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.rain = 0; this.rainbow = 0; this.puddles = 0;
    this.gust = 0; this._gustT = 0; this._gustNext = 3; this._gustSign = 1;
    this.water = null; this.night = null;
    this.ambient = {};
    this._makeClouds();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.SEASONS = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP;
  Weather.FADE_TIME = FADE_TIME; Weather.RAIN_SLANT = RAIN_SLANT;
  /** Every sprite a particle can carry (particles/<name>.svg; the renderer stores 'star' as 'pstar'). kind 'ring' is drawn in code. */
  Weather.SPRITES = ['sparkle', 'mote', 'hay', 'splash', 'droplet', 'star', 'confetti_a', 'confetti_b', 'dot', 'dust', 'petal',
    'rain', 'drip', 'butterfly', 'dragonfly', 'mist', 'dew'];
  Weather.CLOUDS = ['cloud_a', 'cloud_b', 'cloud_grey'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** The band the clouds drift in (upper sky). */
  P._skyBottom = function () { return Math.min(this.groundY * 0.45, this.height * 0.42); };
  /** The pond band (screen px): rain ends here with rings, summer glints twinkle here. */
  P._water = function () { return this.water || { y0: this.groundY - 0.34 * this.groundY, y1: this.groundY }; };
  P.setLawn = P.setWater = function (y0, y1) { this.water = isFinite(y0) && isFinite(y1) && y1 > y0 ? { y0: +y0, y1: +y1 } : null; };
  P.setNightLight = function (x, y) { this.night = isFinite(x) && isFinite(y) ? { x: +x, y: +y } : null; };

  P.resize = function (W, H, groundY) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; p.x *= sx; p.y *= sy;
      if (p.hx !== undefined) { p.hx *= sx; p.hy *= sy; } if (p.x0 !== undefined) p.x0 *= sx; if (p.yEnd !== undefined) p.yEnd *= sy; if (p.ly !== undefined) p.ly *= sy;
    }
    for (i = 0; i < this.clouds.length; i++) { var c = this.clouds[i]; c.x *= sx; c.y *= sy; c.y0 *= sy; }
    if (this.water) { this.water.y0 *= sy; this.water.y1 *= sy; }
    this.width = W; this.height = H;
    this.groundY = groundY !== undefined && isFinite(groundY) ? groundY : this.groundY * sy;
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
      for (var c = 0; c < this.clouds.length; c++) { this._cloudType(this.clouds[c]); this.clouds[c].alpha = this._cloudTarget(this.clouds[c]); }
    } else { this._fadeU = 0; this._ambient(); }
  };
  P.setParty = function (on, opts) { this._partyT = on ? 1 : 0; if (opts && opts.instant) this.party = this._partyT; this._ambient(); };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), mid: a._mid.slice(), bot: a._bot.slice(), raysC: a._raysC.slice(), tint: a._tint.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };
  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = smooth(u), a = this.ambient, k;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    if (!f || u >= 1) { f = { top: m._top, mid: m._mid, bot: m._bot, raysC: m._raysC, tint: m._tint }; for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]]; }
    a._top = C(f.top, m._top); a._mid = C(f.mid, m._mid); a._bot = C(f.bot, m._bot); a._raysC = C(f.raysC, m._raysC);
    var t0 = f.tint, t1 = m._tint;
    if (t0[3] === 0) t0 = [t1[0], t1[1], t1[2], 0];
    if (t1[3] === 0) t1 = [t0[0], t0[1], t0[2], 0];
    a._tint = [L(t0[0], t1[0]), L(t0[1], t1[1]), L(t0[2], t1[2]), L(t0[3], t1[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); }
    a.skyTop = toHex(a._top); a.skyMid = toHex(a._mid); a.skyBottom = a.horizon = toHex(a._bot); a.raysColor = toHex(a._raysC);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    a.light = a._light; a.darkness = clamp(1 - a._light, 0, 0.45);
    a.sunX = a._sunX; a.sunY = a._sunY; a.sunA = clamp(a._sunA, 0, 1);
    a.moonX = a._moonX; a.moonY = a._moonY; a.moonA = clamp(a._moonA, 0, 1);
    a.starsA = clamp(a._starsA, 0, 1); a.lampA = clamp(a._lampA, 0, 1); a.beamA = clamp(a._beamA, 0, 1); a.rays = clamp(a._rays, 0, 1);
    a.rain = clamp(a._rain, 0, 1); a.drips = clamp(a._drips, 0, 1); a.mist = clamp(a._mist, 0, 1); a.wet = clamp(a._wet, 0, 1); a.winterA = clamp(a._winterA, 0, 1);
    // the breeze: a slow breathing wander + gusts (smooth), always within ±1 (winter: exactly 0)
    var t = this.time, wander = 0.3 * Math.sin(t * 0.37) + 0.15 * Math.sin(t * 0.91 + 1.3);
    a.wind = clamp(a._windBase * (1 + wander) + a._gusty * this.gust * this._gustSign, -1, 1);
    a.gust = this.gust;
    a.rainSlant = clamp(RAIN_SLANT + 0.05 * a.wind, 0.08, 0.2);
    a.tree = a.wind * 0.05 + 0.01 * Math.sin(t * 0.8);
    a.rainbow = 0; a.puddles = 0; a.window = a.lantern = a.lampA;
    a.party = this.party;
    a.moodIndex = a.season = this.mood; a.mood = a.env = a.name = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
  };

  /** Gusts every 4–7 s (0.6 s rise, 0.8 s hold, 1.5 s decay, smooth): gust 0..1. Mostly blowing right (85 %). */
  P._stepGust = function (h) {
    this._gustNext -= h;
    if (this._gustNext <= 0 && this._gustT <= 0) { this._gustT = 2.9; this._gustNext = this.rng.float(4, 7); this._gustSign = this.rng.chance(0.85) ? 1 : -1; }
    if (this._gustT > 0) {
      this._gustT = Math.max(0, this._gustT - h);
      var e = 2.9 - this._gustT;
      this.gust = e < 0.6 ? smooth(e / 0.6) : e < 1.4 ? 1 : 1 - smooth((e - 1.4) / 1.5);
    } else this.gust = 0;
  };

  // ---------------------------------------------------------------- clouds (a fixed set of 6; how many show follows the season)
  P._makeClouds = function () {
    var r = this.rng;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      this.clouds.push({ type: i % 2 ? 'cloud_b' : 'cloud_a', x: r.float(0, 1) * this.width, y0: 0, y: 0, s: r.float(0.5, 0.95), alpha: 0, flipX: r.chance(0.5),
        v: r.float(5, 11), yf: r.float(0.06, 0.3), ph: r.float(0, TAU), rank: i });
    }
  };
  /** autumn: grey rain clouds; otherwise soft white ones (the type switches while the cloud is invisible, or instantly). */
  P._cloudType = function (c) { c.type = MOODS[this.mood].clouds === 'grey' ? 'cloud_grey' : (c.rank % 2 ? 'cloud_b' : 'cloud_a'); };
  P._cloudTarget = function (c) {
    var a = this.ambient, want = MOODS[this.mood].clouds === 'grey' ? 'cloud_grey' : 'white', isGrey = c.type === 'cloud_grey';
    if ((want === 'cloud_grey') !== isGrey) return 0;   // fade out, then swap the sprite
    return clamp(a._clouds - c.rank, 0, 1) * (0.9 - 0.4 * a._mist);
  };
  P._stepClouds = function (h) {
    var a = this.ambient, sb = this._skyBottom(), W = this.width;
    for (var i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i], wHalf = 150 * c.s;
      c.y0 = Math.max(30 + 70 * c.s, c.yf * sb * 1.6);
      c.x += (c.v * a._cloudSpeed + 20 * a.wind) * h;   // drift slowly + the breeze
      if (c.x < -wHalf - 20) c.x = W + wHalf; else if (c.x > W + wHalf + 20) c.x = -wHalf;
      c.y = c.y0 + 4 * Math.sin(this.time * 0.2 + c.ph);
      c.alpha += (this._cloudTarget(c) - c.alpha) * Math.min(1, h * 1.2);
      if (c.alpha < 0.01 && this._cloudTarget(c) === 0) this._cloudType(c);
    }
  };

  // ---------------------------------------------------------------- particles
  P._emitters = function (g) { return g < 4 ? MOODS[g].emitters : PARTY_EMIT; };
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, g, e;
    for (g = 0; g < 5; g++) {
      out[g] = [];
      var ramp = g < 4 ? this.ramp[g] * (1 - 0.5 * this.party) : this.party, em = this._emitters(g);
      for (e = 0; e < em.length; e++) { var t = em[e].count * (em[e].fixed ? 1 : k) * ramp; out[g][e] = t; sum += t; }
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
      var have = counts[g][e], want = tg[g][e];
      var n = anywhere ? want - have : Math.min(this._emitters(g)[e].kind === 'rain' ? 3 : 1, want - have);
      for (i = 0; i < n && this.particles.length < HARD_CAP; i++) this._spawn(g, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) { var q = this.particles[i]; if (q.group === g && q.emitter === e && !q.dying) { q.dying = true; extra--; } }
      }
    }
  };
  P._live = function (p) { var tg = this._lastTargets; return tg && tg[p.group] && tg[p.group][p.emitter] > 0; };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, G = this.groundY, wt = this._water();
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.1, 0.9) * G, size: r.float(em.size[0], em.size[1]), rot: r.float(0, TAU),
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU), flipX: 1 };
    switch (em.kind) {
      case 'petal':   // a blossom petal let go by the breeze: falls slowly (28–48 px/s) swaying and turning over
        p.x = anywhere ? r.float(-0.05, 1) * W : r.float(-0.25, 0.9) * W; p.y = anywhere ? r.float(0, 1) * G : -r.float(10, 60);
        p.w = r.float(0.7, 1.3); p.spin = r.float(-1.6, 1.6); p.fall = r.float(28, 48); p.color = r.pick(PETALS);
        break;
      case 'mote':    // pollen / light motes drifting slowly up and sideways
        p.y = anywhere ? r.float(0.2, 0.95) * G : G - r.float(10, 120);
        p.vy = -r.float(5, 12); p.sway = r.float(8, 18); p.sw = r.float(0.3, 0.7); p.rot = 0;
        p.life = r.float(7, 12); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'glint':   // sun glints twinkling on the pond (summer) / party stars + sparkles in the air
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-1, 1); p.fade = 1;
        if (em.water) { p.y = r.float(wt.y0 + 6, Math.max(wt.y0 + 8, wt.y1 - 4)); p.rot = 0; p.rotV = 0; }
        else p.y = r.float(0.06, 0.6) * this.height;
        break;
      case 'flutter': // a little butterfly wandering a smooth loop in the middle band, wings beating (flipX = wing width)
        p.x = p.hx = r.float(0.1, 0.9) * W; p.y = p.hy = r.float(0.25, 0.62) * G;
        p.w1 = r.float(0.25, 0.4); p.w2 = r.float(0.4, 0.7); p.ax = r.float(110, 200); p.ay = r.float(30, 70); p.flapHz = r.float(4.5, 6.5); p.rot = 0;
        break;
      case 'darter':  // a dragonfly: hovers still, then darts quickly to a new spot (0.25 s), hovers again 1–3 s (over the pond and bank)
        p.x = p.hx = r.float(0.1, 0.9) * W; p.y = p.hy = r.float(0.35, 0.75) * G;
        p.wait = r.float(0.5, 2.5); p.dart = -1; p.rot = 0;
        break;
      case 'rain':    // a rain streak: falls fast (720–900 px/s) slanting; ends on the pond band (a ripple ring now and then)
        p.vy = r.float(720, 900); p.y = anywhere ? r.float(-0.05, 1) * wt.y1 : -r.float(20, 0.6 * this.height);
        p.yEnd = r.float(wt.y0 + 4, Math.max(wt.y0 + 6, wt.y1));
        p.x = r.float(-0.15, 1.02) * W; p.fade = 1;
        break;
      case 'drip':    // a fat drop forming on a canopy leaf tip (grows 0.8–2.2 s, wobbling), then it falls (g 980) into the pond
        p.hx = p.x = r.float(0.04, 0.96) * W; p.hy = p.y = r.float(0.04, 0.3) * G; p.grow = anywhere ? r.float(0, 2) : 0;
        p.growT = r.float(0.8, 2.2); p.falling = false; p.yEnd = r.float(wt.y0 + 4, Math.max(wt.y0 + 6, wt.y1)); p.s0 = p.size; p.size = 0.3 * p.size; p.fade = 1; p.rot = 0;
        break;
      case 'dew':     // a dew drop sparkling on a leaf: a fixed spot in the jungle band, slow twinkle
        p.x = r.float(0.02, 0.98) * W; p.y = r.float(0.3, Math.max(0.32, wt.y0 / Math.max(1, G))) * G; p.tw = r.float(0.8, 2.0); p.rot = 0;
        p.life = r.float(6, 12); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'mist':    // a soft fog puff drifting slowly sideways low over the far bank, breathing in and out
        p.x = anywhere ? r.float(-0.1, 1.1) * W : -0.5 * p.size; p.y = r.float(Math.max(0.3 * G, wt.y0 - 0.25 * G), wt.y0 + 20); p.v = r.float(6, 14); p.rot = 0;
        break;
    }
    if (anywhere) p.fade = 1;
    if (p.s0 === undefined) p.s0 = p.size;
    p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  function tintOf(c) { return c && c.charAt(0) !== '#' && LP.PALETTE && LP.PALETTE[c] ? LP.PALETTE[c].base : c || null; }
  /** a ripple ring on the water: grows 2 → rMax px (ease-out), fades */
  P._ring = function (x, y, rMax, life, layer, a0) {
    var p = { type: 'splash', sprite: 'splash', kind: 'ring', x: x, y: y, size: 4, s0: 4, r: 2, rMax: rMax, rot: 0, alpha: a0 || 0.7, a0: a0 || 0.7, layer: layer || 'back',
      group: -1, emitter: -1, fade: 1, dying: false, age: 0, life: life, vx: 0, vy: 0, color: null, flipX: 1 };
    return p;
  };
  P._pushRing = function (x, y, rMax, life, layer, a0) {
    if (this.particles.length >= HARD_CAP) this._dropOldest();
    this.particles.push(this._ring(x, y, rMax, life, layer, a0));
  };

  P.addDust = function (x, y, n) { this.burst(x, y, { kind: 'dust', n: n || 5 }); };

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti', n = o.n || (kind === 'splash' ? 7 : 18), r = this.rng, a, sp;
    if (kind === 'leaves') kind = 'petals';
    if (kind === 'splash') { this._pushRing(x, y, 22, 0.5, 'front', 0.85); n = Math.max(1, n - 1); }
    for (var i = 0; i < n; i++) {
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: tintOf(o.color) || null, rotV: 0, g: 0, life: 1, flipX: 1 };
      switch (kind) {
        case 'confetti':
          p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
          if (!o.color) p.color = r.pick(CONFETTI);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(260, 560);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
          break;
        case 'petals':   // blossom / lotus petals tossed up: a quick pop, then air drag + a fluttering fall (flipX = the petal turning)
          p.sprite = 'petal'; p.kind = 'petal'; p.size = r.float(12, 20); p.color = o.color ? tintOf(o.color) : r.pick(PETALS);
          a = r.float(-Math.PI * 0.9, -Math.PI * 0.1); sp = r.float(160, 420);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.spinW = r.float(4, 9); p.life = r.float(1.6, 2.4); p.rot = r.float(0, TAU); p.rotV = r.float(-3, 3);
          break;
        case 'splash':   // droplets flung out of a splash, falling back to the water
          p.sprite = 'droplet'; p.kind = 'drip'; p.size = r.float(8, 13);
          a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); sp = r.float(140, 300);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 1300; p.life = r.float(0.45, 0.7); p.rot = 0; p.ly = y + 4;
          break;
        case 'dust':     // a soft leaf-dust puff: expands, rises a little, fades
          p.sprite = 'dust'; p.kind = 'dust'; p.size = r.float(16, 30); p.color = o.color ? tintOf(o.color) : r.pick(DUST);
          a = r.float(-Math.PI, 0); sp = r.float(30, 110);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6; p.life = r.float(0.5, 0.9); p.rotV = r.float(-1, 1);
          break;
        case 'hay':      // WATER DROPLETS: little drops hop up in short ballistic arcs (g 900) and fall back onto the surface (ly)
          p.sprite = 'hay'; p.kind = 'straw'; p.size = r.float(7, 12); p.color = o.color ? tintOf(o.color) : r.pick(DROPS);
          a = r.float(-Math.PI * 0.8, -Math.PI * 0.2); sp = r.float(110, 200);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(0.55, 0.9); p.rot = 0; p.rotV = 0;
          p.ly = y + 2; p.g = 900;
          break;
        case 'dots':
          p.sprite = 'dot'; p.kind = 'dot'; p.size = r.float(8, 16);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(120, 320);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(0.45, 0.8); p.g = 700; p.rot = 0;
          break;
        default:         // 'sparkle' | 'stars'
          p.sprite = kind === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
          a = r.float(0, TAU); sp = r.float(80, 240); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - (kind === 'stars' ? 100 : 0);
          p.rotV = r.float(-3, 3); p.g = kind === 'stars' ? 300 : 0;
          if (!o.color && kind === 'stars') p.color = '#FFD54A';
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
    this._stepClouds(h);
    this._lastTargets = this._targets();
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };
  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._respawn = function (p) { this._kill(p); if (!p.dying && this._live(p)) this._spawn(p.group, p.emitter, false); };
  P._stepP = function (p, h) {
    var W = this.width, H = this.height, G = this.groundY, a = this.ambient, wind = a.wind || 0, u, s;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'petal': {
        if (p.group >= 0) {   // ambient blossom petal: the sideways speed follows the breeze + a sway; it turns over (flipX)
          p.vx = wind * 60 + 22 * Math.cos(p.ph + p.age * p.w * 2.2);
          p.vy = p.fall + 12 * Math.sin(p.ph + p.age * p.w * 3.1);
          p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h; p.flipX = Math.cos(p.ph + p.age * 2.4);
          p.alpha = p.a0 * p.fade;
          if (p.y > G + 30 || p.x > W + 40 || p.x < -60) { this._respawn(p); return; }
          break;
        }
        // a burst petal: air drag (a quick slow-down), then a slow fluttering fall
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var dg = Math.pow(0.08, h);
        p.vx = p.vx * dg + (wind * 80 + 30 * Math.sin(p.age * 3 + p.rotV)) * h * 4; p.vy = Math.min(p.vy * dg + 260 * h, 70);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.spinW);
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      }
      case 'mote': {
        u = p.age / p.life;
        if (u >= 1 || p.y < -20) { this._respawn(p); return; }
        p.x += (p.sway * Math.cos(p.ph + p.age * p.sw) + 25 * wind) * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'flutter': {   // a looping wander (Lissajous) + the bob of each wing beat; flipX = ± wing width (faces its way)
        var nx = p.hx + p.ax * Math.sin(p.ph + p.age * p.w1) + 12 * wind * p.age;
        var ny = p.hy + p.ay * Math.sin(p.ph * 1.7 + p.age * p.w2) + 4 * Math.sin(TAU * p.flapHz * p.age);
        p.vx = (nx - p.x) / h; p.vy = (ny - p.y) / h; p.x = nx; p.y = ny;
        var beat = Math.abs(Math.cos(Math.PI * p.flapHz * p.age));
        p.flipX = (p.vx < 0 ? -1 : 1) * (0.25 + 0.75 * beat); p.flap = (p.age * p.flapHz) % 1; p.rot = clamp(p.vx * 0.002, -0.3, 0.3);
        p.alpha = p.a0 * p.fade;
        if (p.x > W + 60 || p.x < -60) { this._respawn(p); return; }
        break;
      }
      case 'darter': {
        if (p.dart >= 0) {
          p.dart += h; u = clamp(p.dart / 0.25, 0, 1); s = u * u * (3 - 2 * u);
          var ox = p.x; p.x = p.dx0 + (p.dx1 - p.dx0) * s; p.y = p.dy0 + (p.dy1 - p.dy0) * s; p.vx = (p.x - ox) / h;
          if (u >= 1) { p.dart = -1; p.hx = p.x; p.hy = p.y; p.wait = this.rng.float(1, 3); }
        } else {
          p.wait -= h;
          p.x = p.hx + 2.5 * Math.sin(p.ph + p.age * 9); p.y = p.hy + 2 * Math.sin(p.ph * 1.3 + p.age * 11); p.vx = 0;
          if (p.wait <= 0) {
            var r = this.rng, dx = r.float(80, 220) * (r.chance(0.5) ? 1 : -1);
            if (p.hx + dx < 0.06 * W || p.hx + dx > 0.94 * W) dx = -dx;
            p.dart = 0; p.dx0 = p.x; p.dy0 = p.y; p.dx1 = clamp(p.hx + dx, 0.04 * W, 0.96 * W); p.dy1 = clamp(p.hy + r.float(-50, 50), 0.3 * G, 0.8 * G);
            p.flipX = p.dx1 < p.dx0 ? -1 : 1;
          }
        }
        p.rot = 0; p.alpha = p.a0 * p.fade;
        break;
      }
      case 'rain': {   // falls along the slant; at its pond spot: a ripple ring now and then, and it starts again at the top
        var sl = a.rainSlant || RAIN_SLANT;
        p.vx = p.vy * Math.tan(sl);
        p.x += p.vx * h; p.y += p.vy * h; p.rot = -sl;      // the streak leans with its motion (sprite drawn vertical)
        p.alpha = p.a0 * p.fade * clamp(a.rain, 0, 1);
        if (p.y >= p.yEnd) {
          if (!p.dying && this.mood === p.group && this.rng.chance(0.3) && p.x > 0 && p.x < W) this._pushRing(p.x, p.yEnd, this.rng.float(9, 16), this.rng.float(0.5, 0.7), 'back', 0.55 * clamp(a.rain, 0, 1));
          this._respawn(p); return;
        }
        if (p.x > W + 40) { this._respawn(p); return; }
        break;
      }
      case 'drip': {
        if (!p.falling) {
          p.grow += h; u = clamp(p.grow / p.growT, 0, 1);
          p.size = p.s0 * (0.3 + 0.7 * u) * (1 + 0.06 * Math.sin(p.age * 14) * u);   // swelling, wobbling
          p.x = p.hx; p.y = p.hy + 0.3 * p.size * u;
          if (u >= 1) { p.falling = true; p.vy = 0; }
        } else {
          p.vy += 980 * h; p.y += p.vy * h; p.size = p.s0;
          if (p.y >= p.yEnd) {
            if (!p.dying && this.mood === p.group) this._pushRing(p.x, p.yEnd, this.rng.float(14, 20), 0.7, 'back', 0.6);
            this._respawn(p); return;
          }
        }
        p.rot = 0; p.alpha = p.a0 * p.fade * clamp(a.drips, 0, 1);
        break;
      }
      case 'dew': {    // twinkle: a slow glint with a short bright flash at its peak; a new leaf now and then
        var tw = 0.5 + 0.5 * Math.sin(p.ph + p.age * p.tw);
        p.size = p.s0 * (0.7 + 0.5 * tw * tw);
        p.alpha = p.a0 * p.fade * (0.25 + 0.75 * tw * tw) * clamp(Math.min(p.age, p.life - p.age) / 0.6, 0, 1);
        if (p.age >= p.life) { this._respawn(p); return; }
        break;
      }
      case 'mist': {
        p.x += (p.v + 20 * wind) * h;
        p.y += 3 * Math.sin(p.ph + p.age * 0.3) * h;
        p.size = p.s0 * (1 + 0.06 * Math.sin(p.ph + p.age * 0.4));
        p.alpha = p.a0 * p.fade * clamp(a.mist, 0, 1) * (0.8 + 0.2 * Math.sin(p.ph * 2 + p.age * 0.5));
        if (p.x - p.size > W) { this._respawn(p); return; }
        break;
      }
      case 'ring':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.r = 2 + (p.rMax - 2) * (1 - (1 - u) * (1 - u)); p.size = 2 * p.r; p.alpha = p.a0 * (1 - u);
        return;
      case 'confetti': {   // air drag: a quick slow-down, then a gentle tumbling fall
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var drag = Math.pow(0.15, h);
        p.vx *= drag; p.vy = p.vy * drag + 520 * h;
        p.vx += Math.sin(p.age * 5 + p.rotV) * 40 * h + wind * 60 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.tumbleW);
        p.alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        break;
      }
      case 'straw': {   // water droplets: ballistic hop with light air drag, gone when they fall back onto the surface (ly)
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var dr = Math.pow(0.5, h);
        p.vx = p.vx * dr + wind * 30 * h; p.vy += p.g * h;
        p.x += p.vx * h; p.y += p.vy * h;
        if (p.vy > 0 && p.y >= p.ly) { p.y = p.ly; this._kill(p); return; }
        p.size = p.s0 * (1 + clamp(p.vy / 1600, -0.15, 0.25));   // a little stretch while it falls
        p.alpha = u > 0.6 ? (1 - u) / 0.4 : 1;
        break;
      }
      case 'dust':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.1, h); p.vy = p.vy * Math.pow(0.1, h) - 20 * h;
        p.x += (p.vx + wind * 40) * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.7 + 0.8 * u); p.alpha = 0.75 * (1 - u) * Math.min(1, u * 8);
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
  // the splash burst's flung droplets (kind 'drip' with group −1): ballistic, gone when back on the water
  var stepAmbient = P._stepP;
  P._stepP = function (p, h) {
    if (p.kind === 'drip' && p.group < 0) {
      p.age += h;
      var u = p.age / p.life;
      if (u >= 1 || (p.vy > 0 && p.y > p.ly)) { this._kill(p); return; }
      p.vy += p.g * h; p.x += p.vx * h; p.y += p.vy * h;
      p.alpha = 1 - 0.4 * u; p.r = p.size / 2;
      return;
    }
    stepAmbient.call(this, p, h);
  };

  LP.Weather = Weather;
})(window.LP = window.LP || {});
