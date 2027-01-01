/* Toto's Barn Doors — FD.Weather (headless, deterministic sky / light / particles of the farm in four weathers;
 * DESIGN §6, docs/MECHANICS.md §8)
 *
 *   const wx = new FD.Weather({ width, height, seed });
 *   wx.resize(W, H);
 *   wx.setWeather(i, { instant });   // 0 sunny, 1 breezy, 2 rain (a soft summer shower), 3 rainbow — 2.5 s crossfade
 *   wx.update(dt, { groundY });      // fixed 1/60 s sub-steps (accumulator) → same result for any dt split
 *   wx.burst(x, y, { kind:'confetti'|'puff'|'dust'|'bubbles'|'pollen'|'glitter'|'straw'|'splash'|'sparkle'|'petals', n, color, w })
 *        'dust'    = a HAY-DUST PUFF at a landing / pop-up (kind 'puff', sprite 'puff', colour '#F3E2B8' + 2–3 tiny
 *                    'straw' bits (kind 'strawbit') popping up and falling back; fading in 0.5–0.8 s)
 *        'bubbles' = STRAW BITS + SPARKLES out of opening barn doors (kind 'bubbles', sprites 'straw' / 'sparkle' / 'glint',
 *                    4–12 px, spraying outward, then falling with light gravity and spin; fade 0.6–0.9 s).
 *                    Aliases 'pollen', 'glitter', 'straw'.
 *        'splash'  = a small rain splash: one expanding ring (kind 'ring', sprite 'ring': draw an ellipse stroke of radius
 *                    p.r (x) × 0.35·p.r (y), line ≈ 1.5 px, white, alpha p.alpha) + 2–3 tiny droplets (kind 'droplet', sprite 'dot')
 *        'petals'  = daisy petals + little leaves tossed up (sprites 'petal' / 'leaf'), fluttering down
 *   wx.particles[] { sprite, x, y, size, rot, flipX, alpha, layer:'sky'|'back'|'front', kind, color?, r? }
 *   wx.clouds[]    { sprite:'cloud1..3', x, y, scale, alpha, grey }   // soft clouds; grey-white rain clouds (rain); upper sky only
 *   wx.birds[]     always [] in this game (kept for the renderer)
 *   wx.stars[]     { x, y, r, a } — kept for the renderer; ambient.stars is 0 in every weather
 *   wx.kites[]     always [] (kept for an old renderer)
 *   wx.ambient     { skyTop, skyBottom, horizon, tint, raysColor, wind (px/s, + = to the right), current (= wind), gust, windBase,
 *                    sway, sun, sunSize, sunX, sunY, moon 0, moonX, moonY, stars 0, darkness, night 0, mist 0, rays (sunbeams
 *                    0..1), caustics 0, surface 0, light, straw (how much straw is blowing 0..1, informational), snow 0 (kept),
 *                    cloudSpeed, rain (0..1 shower), rainSlant (rad, 8° + the wind), drips (0..1 drops from the eaves / sills),
 *                    wet (0..1 wet sheen / puddles), rainbow (0..1: the arc behind the far layer), mood, season (= mood), name }
 *
 * Draw a particle: translate(x,y) → rotate(rot) → scale(flipX, 1) → sprite of width `size` centred, globalAlpha = alpha.
 * Layers: 'sky' (behind the far scenery), 'back' (in front of the scenery, behind the barn wall / Toto), 'front' (over all).
 *
 *  0 sunny  : bright, warm, sun top-left with soft rays; glint motes floating in the air, a few daisy petals drifting slowly
 *  1 breezy : sun higher right, wind ≈ 60 px/s with gusts, fast clouds; straw strands + little leaves tumbling on the wind
 *             (spin, faster in a gust), a few petals
 *  2 rain   : greyer-green, a summer shower slanting ≈ 8° (rain streaks, sprite 'rain'), drops from the eaves / sills
 *             (sprite 'drip'), splash rings on the ground, wet sheen
 *  3 rainbow: fresh and bright, rainbow 1, glints, the last drops, sparkles in the air, a few petals
 */
(function (FD) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 140, AMBIENT_CAP = 110, REF_AREA = 1280 * 720, FADE_TIME = 2.5, STAR_N = 70;
  var RAIN_SLANT = 8 * Math.PI / 180;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(r, g, b) { return '#' + (16777216 + (Math.round(r) << 16) + (Math.round(g) << 8) + Math.round(b)).toString(16).slice(1).toUpperCase(); }

  // ---- the sky per weather (DESIGN §6; calmer than the answer colours: pictures sit inside clear glass anyway)
  var SKY = [
    { top: '#8FD0F0', bottom: '#E8F6E8', horizon: '#E8F6E8', tint: 'rgba(255,236,190,0.04)', rays: '#FFF4D6' },   // 0 sunny (warm)
    { top: '#A6D8EE', bottom: '#EEF5E4', horizon: '#EEF5E4', tint: 'rgba(220,235,220,0.03)', rays: '#FBF8EA' },   // 1 breezy (a bit cooler)
    { top: '#A3B8C2', bottom: '#D9E2DA', horizon: '#D9E2DA', tint: 'rgba(150,175,170,0.04)', rays: '#E8EEEA' },   // 2 rain (greyer-green)
    { top: '#A2D8F2', bottom: '#F4F6E2', horizon: '#F4F6E2', tint: null, rays: '#FFF8E0' }                        // 3 rainbow
  ];
  var NUM_KEYS = ['windBase', 'gusty', 'sway', 'sun', 'sunSize', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'stars', 'darkness', 'night', 'mist', 'rays',
    'caustics', 'surface', 'light', 'snow', 'straw', 'cloudSpeed', 'rain', 'drips', 'wet', 'rainbow'];

  // amb: every number crossfades over 2.5 s. Particle counts at the 1280×720 reference area (scaled by area, cap 110 ambient).
  var MOODS = [
    { name: 'sunny',
      amb: { windBase: 6, gusty: 6, sway: 0.15, sun: 1, sunSize: 1, sunX: 0.24, sunY: 0.10, moon: 0, moonX: 0.7, moonY: 0.14, stars: 0, darkness: 0, night: 0, mist: 0, rays: 0.5, caustics: 0, surface: 0, light: 1, snow: 0, straw: 0, cloudSpeed: 0.8, rain: 0, drips: 0, wet: 0, rainbow: 0 },
      clouds: { n: 1, speed: [5, 9], alpha: 0.85, scale: [0.6, 0.9], y: [0.04, 0.14], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'glint', layer: 'back', count: 10, size: [8, 14], alpha: [0.6, 0.95], sprite: 'glint', band: 'air', float: true },   // sunny motes floating
        { kind: 'petal', layer: 'back', count: 6, size: [7, 11], alpha: [0.75, 0.95], sprite: 'petal', fall: [8, 16] }            // petals drifting slowly
      ] },
    { name: 'breezy',
      amb: { windBase: 60, gusty: 25, sway: 0.5, sun: 0.7, sunSize: 1, sunX: 0.6, sunY: 0.12, moon: 0, moonX: 0.7, moonY: 0.14, stars: 0, darkness: 0, night: 0, mist: 0, rays: 0.2, caustics: 0, surface: 0, light: 0.97, snow: 0, straw: 1, cloudSpeed: 2.5, rain: 0, drips: 0, wet: 0, rainbow: 0 },
      clouds: { n: 3, speed: [28, 44], alpha: 0.85, scale: [0.6, 1.0], y: [0.02, 0.16], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'straw', layer: 'back', count: 12, size: [14, 24], alpha: [0.7, 0.95], sprite: 'straw' },   // straw strands on the wind
        { kind: 'straw', layer: 'front', count: 7, size: [14, 22], alpha: [0.6, 0.85], sprite: 'straw' },  // a few in front of the barn (visual QA P2)
        { kind: 'leaf', layer: 'back', count: 10, size: [10, 16], alpha: [0.8, 1], sprite: 'leaf' },        // little leaves tumbling
        { kind: 'petal', layer: 'back', count: 6, size: [7, 11], alpha: [0.75, 0.95], sprite: 'petal', fall: [14, 24] }
      ] },
    { name: 'rain',
      amb: { windBase: 10, gusty: 8, sway: 0.3, sun: 0.25, sunSize: 0.9, sunX: 0.8, sunY: 0.12, moon: 0, moonX: 0.7, moonY: 0.14, stars: 0, darkness: 0.06, night: 0, mist: 0, rays: 0, caustics: 0, surface: 0, light: 0.9, snow: 0, straw: 0, cloudSpeed: 1.3, rain: 1, drips: 1, wet: 1, rainbow: 0 },
      clouds: { n: 3, speed: [8, 14], alpha: 0.9, scale: [0.8, 1.1], y: [0.0, 0.12], sprites: ['cloud1', 'cloud2', 'cloud3'], grey: true },
      emitters: [
        { kind: 'rain', layer: 'back', count: 50, size: [22, 34], alpha: [0.5, 0.75], sprite: 'rain' },    // behind the barn wall
        { kind: 'rain', layer: 'front', count: 28, size: [20, 30], alpha: [0.40, 0.50], sprite: 'rain' },  // in front too, so the rain reads over a portrait barn (visual QA P2)
        { kind: 'drip', layer: 'back', count: 8, size: [8, 12], alpha: [0.7, 0.9], sprite: 'drip' }        // drops from the eaves / sills
      ] },
    { name: 'rainbow',
      amb: { windBase: 5, gusty: 4, sway: 0.12, sun: 0.9, sunSize: 1, sunX: 0.8, sunY: 0.10, moon: 0, moonX: 0.7, moonY: 0.14, stars: 0, darkness: 0, night: 0, mist: 0, rays: 0.3, caustics: 0, surface: 0, light: 1, snow: 0, straw: 0, cloudSpeed: 0.7, rain: 0, drips: 0.5, wet: 0.4, rainbow: 1 },
      clouds: { n: 2, speed: [4, 8], alpha: 0.8, scale: [0.6, 0.9], y: [0.04, 0.16], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'glint', layer: 'back', count: 12, size: [8, 14], alpha: [0.7, 1], sprite: 'glint', band: 'ground' },   // wet glints on the grass
        { kind: 'drip', layer: 'back', count: 6, size: [8, 11], alpha: [0.7, 0.9], sprite: 'drip' },                    // the last drops
        { kind: 'glint', layer: 'back', count: 8, size: [10, 16], alpha: [0.5, 0.85], sprite: 'sparkle', band: 'air' },  // sparkles in the fresh air
        { kind: 'petal', layer: 'back', count: 4, size: [7, 11], alpha: [0.75, 0.95], sprite: 'petal', fall: [8, 16] }
      ] }
  ];
  function parseTint(t) {
    if (!t) return null;
    var m = /rgba?\(([^)]+)\)/.exec(t)[1].split(',').map(parseFloat);
    return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1];
  }
  MOODS.forEach(function (m, i) {
    m.amb.skyTop = SKY[i].top; m.amb.skyBottom = SKY[i].bottom; m.amb.horizon = SKY[i].horizon; m.amb.tint = SKY[i].tint; m.amb.raysColor = SKY[i].rays;
    m._top = hex(SKY[i].top); m._bot = hex(SKY[i].bottom); m._hor = hex(SKY[i].horizon); m._tint = parseTint(SKY[i].tint); m._rays = hex(SKY[i].rays);
  });

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.rng = new FD.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = []; this.stars = []; this.kites = []; this.birds = [];
    this.mood = 0; this.weather = 0; this.moodTime = 0;
    this.ramp = [0, 0, 0, 0];
    this.groundY = this.height - 90;
    this.gust = 0; this._gustT = this.rng.float(4, 7); this._gustAge = -1; this._gustAmp = 1;
    this._fadeU = 1; this._from = null;
    this.rainbow = 0;
    this.ambient = {};
    this._makeStars();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS;
  Weather.SKY = SKY;
  Weather.CAP = HARD_CAP;
  Weather.AMBIENT_CAP = AMBIENT_CAP;
  Weather.FADE_TIME = FADE_TIME;
  Weather.RAIN_SLANT = RAIN_SLANT;
  /** Every sprite name a weather particle can carry (the renderer / assets must provide them; 'dot' and 'ring' are drawn in code). */
  // (the arctic 'snow' / 'drift' / 'flake' are dropped: their files may stay in particles/, unused)
  Weather.SPRITES = ['glint', 'straw', 'leaf', 'petal', 'rain', 'drip', 'sparkle', 'star', 'puff', 'confetti_a', 'confetti_b', 'dot', 'ring'];
  Weather.NAMES = ['sunny', 'breezy', 'rain', 'rainbow'];
  Weather.SEASONS = Weather.NAMES;
  Weather.CLOUD_SPRITES = ['cloud1', 'cloud2', 'cloud3'];
  Weather.PUFF = '#F3E2B8';            // the hay-dust puff colour (warm straw cream)
  Weather.WIND_MAX = 90;               // |wind| px/s (breezy ≈ 60 + gusts)
  Weather.SAND = Weather.PUFF;          // old name

  var P = Weather.prototype;

  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.55, 1.5); };

  /** Stars: kept for the renderer (ambient.stars is 0 in every weather). */
  P._makeStars = function () {
    var r = this.rng.fork('stars');
    this._starsF = [];
    for (var i = 0; i < STAR_N; i++) this._starsF.push({ fx: r.next(), fy: Math.pow(r.next(), 1.4) * 0.12, r: r.float(0.8, 2.2), ph: r.float(0, TAU), w: r.float(0.8, 2.4) });
    this._placeStars();
  };
  P._placeStars = function () {
    var W = this.width, H = this.height;
    this.stars = this._starsF.map(function (s) { return { x: s.fx * W, y: s.fy * H, r: s.r, a: 1, _s: s }; });
  };

  P.resize = function (W, H) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; p.x *= sx; p.y *= sy;
      if (p.hx !== undefined) { p.hx *= sx; p.hy *= sy; } if (p.x0 !== undefined) p.x0 *= sx; if (p.yEnd !== undefined) p.yEnd *= sy;
    }
    for (i = 0; i < this.clouds.length; i++) { this.clouds[i].x *= sx; this.clouds[i].y *= sy; }
    this.groundY *= sy;
    this.width = W; this.height = H;
    this._placeStars();
  };

  P.setWeather = function (i, opts) {
    i = ((i | 0) % 4 + 4) % 4;
    var instant = opts && opts.instant;
    if (!instant && i === this.mood && this._from) return;
    this._from = this._snapshot();
    this.mood = this.weather = i; this.moodTime = 0;
    if (instant) {
      this._fadeU = 1;
      for (var k = 0; k < 4; k++) this.ramp[k] = k === i ? 1 : 0;
      this.particles.length = 0; this.clouds.length = 0; this.birds.length = 0;
      this._fillClouds(true);
      this._populate(true);
    } else {
      this._fadeU = 0;
      for (var c = 0; c < this.clouds.length; c++) this.clouds[c]._out = true;
      this._fillClouds(false);
    }
    this._ambient();
  };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a.skyTop) return null;
    var s = { top: hex(a.skyTop), bot: hex(a.skyBottom), hor: hex(a.horizon), raysC: hex(a.raysColor), tint: a._tint ? a._tint.slice() : null };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };

  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = u * u * (3 - 2 * u), a = this.ambient, k;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return toHex(L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])); }
    if (!f || u >= 1) {
      f = { top: m._top, bot: m._bot, hor: m._hor, raysC: m._rays, tint: m._tint };
      for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]];
    }
    a.skyTop = C(f.top, m._top); a.skyBottom = C(f.bot, m._bot); a.horizon = C(f.hor, m._hor); a.raysColor = C(f.raysC, m._rays);
    var t0 = f.tint || (m._tint ? [m._tint[0], m._tint[1], m._tint[2], 0] : null), t1 = m._tint || (t0 ? [t0[0], t0[1], t0[2], 0] : null);
    if (t0 && t1) {
      var tt = [L(t0[0], t1[0]), L(t0[1], t1[1]), L(t0[2], t1[2]), L(t0[3], t1[3])];
      a._tint = tt;
      a.tint = tt[3] > 0.004 ? 'rgba(' + Math.round(tt[0]) + ',' + Math.round(tt[1]) + ',' + Math.round(tt[2]) + ',' + tt[3].toFixed(3) + ')' : null;
    } else { a._tint = null; a.tint = null; }
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key] === undefined ? 0 : f[key], m.amb[key]); a[key] = a['_' + key]; }
    // the wind (px/s): base + a slow breathing wander + gusts; always within ±WIND_MAX (breezy ≈ 60, gusts to ≈ 85)
    var wander = 0.2 * Math.sin(this.time * 0.37) + 0.1 * Math.sin(this.time * 0.91 + 1.3);
    a.wind = clamp(a._windBase * (1 + wander) + a._gusty * this.gust, -Weather.WIND_MAX, Weather.WIND_MAX);
    a.current = a.wind;
    a.sway = clamp(a._sway + 0.3 * this.gust, 0, 1);
    a.darkness = clamp(a._darkness, 0, 0.45);
    a.mist = clamp(a._mist, 0, 1); a.rain = clamp(a._rain, 0, 1); a.drips = clamp(a._drips, 0, 1); a.wet = clamp(a._wet, 0, 1);
    a.snow = clamp(a._snow, 0, 1); a.straw = clamp(a._straw, 0, 1); a.rainbow = clamp(a._rainbow, 0, 1);
    a.rainSlant = rainAngle(a.wind);
    a.gust = this.gust;
    a.mood = a.season = this.mood; a.name = Weather.NAMES[this.mood];
    delete a.gusty;
  };
  /** The rain's lean from vertical (rad, > 0 = falling to the right): 8° + a little from the breeze. */
  function rainAngle(wind) { return clamp(RAIN_SLANT + 0.002 * (wind - 12), 0.08, 0.2); }

  // ---------------------------------------------------------------- clouds (upper sky)
  P._fillClouds = function (spread) {
    var c = MOODS[this.mood].clouds, W = this.width, H = this.height, r = this.rng;
    var n = Math.max(1, Math.round(c.n * clamp(W / 1280, 0.7, 1.3)));
    for (var i = 0; i < n; i++) {
      var sc = r.float(c.scale[0], c.scale[1]);
      this.clouds.push({ sprite: r.pick(c.sprites), x: (i + r.float(0.15, 0.85)) / n * (W + 300 * sc) - 150 * sc,
        y: H * r.float(c.y[0], c.y[1]), scale: sc, alpha: spread ? c.alpha : 0, grey: !!c.grey,
        _a: c.alpha, _v: r.float(c.speed[0], c.speed[1]), _fade: spread ? 1 : 0, _out: false });
    }
  };
  P._stepClouds = function (h) {
    var W = this.width, k = 1 + 0.6 * this.gust;
    for (var i = this.clouds.length - 1; i >= 0; i--) {
      var c = this.clouds[i], half = 150 * c.scale;
      c._fade = clamp(c._fade + (c._out ? -h : h) / this.fadeTime, 0, 1);
      if (c._out && c._fade <= 0) { this.clouds.splice(i, 1); continue; }
      c.x += c._v * k * h;
      if (c.x - half > W) c.x = -half;
      c.alpha = c._a * c._fade;
    }
  };
  P._stepStars = function () {
    var t = this.time;
    for (var i = 0; i < this.stars.length; i++) { var s = this.stars[i], q = s._s; s.a = 0.55 + 0.45 * Math.sin(t * q.w + q.ph); if (s.a < 0.1) s.a = 0.1; }
  };

  // ---------------------------------------------------------------- particles
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, m, e;
    for (m = 0; m < 4; m++) {
      out[m] = [];
      for (e = 0; e < MOODS[m].emitters.length; e++) {
        var em = MOODS[m].emitters[e], t = em.count * k * this.ramp[m];
        out[m][e] = t; sum += t;
      }
    }
    var cap = AMBIENT_CAP, f = sum > cap ? cap / sum : 1;
    for (m = 0; m < 4; m++) for (e = 0; e < out[m].length; e++) out[m][e] = Math.floor(out[m][e] * f + 1e-9);
    return out;
  };
  P._populate = function (anywhere) {
    var tg = this._targets(), counts = [[], [], [], []], i, m, e;
    for (m = 0; m < 4; m++) for (e = 0; e < tg[m].length; e++) counts[m][e] = 0;
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (!p.dying && p.emitter >= 0) counts[p.mood][p.emitter]++;
    }
    for (m = 0; m < 4; m++) for (e = 0; e < tg[m].length; e++) {
      var have = counts[m][e], want = tg[m][e];
      var spawnN = anywhere ? want - have : Math.min(m === this.mood && MOODS[m].emitters[e].kind === 'rain' ? 3 : 1, want - have);
      for (i = 0; i < spawnN && this.particles.length < HARD_CAP; i++) this._spawn(m, e, anywhere);
      if (have > want) this._retire(function (q) { return q.mood === m && q.emitter === e; }, have - want);
    }
  };
  P._retire = function (sel, extra) {
    for (var i = 0; i < this.particles.length && extra > 0; i++) {
      var q = this.particles[i];
      if (!q.dying && sel(q)) { q.dying = true; extra--; }
    }
  };

  P._spawn = function (m, e, anywhere) {
    var em = MOODS[m].emitters[e], r = this.rng, W = this.width, H = this.height, gY = this.groundY;
    var p = { sprite: em.sprite, x: 0, y: 0, size: r.float(em.size[0], em.size[1]), rot: 0, flipX: 1, alpha: 0,
      layer: em.layer, kind: em.kind, mood: m, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: anywhere ? 1 : 0,
      dying: false, age: 0, vx: 0, vy: 0, depth: em.depth || 1 };
    p.s0 = p.size;
    switch (em.kind) {
      case 'petal': {
        // a daisy petal: drifts down slowly (em.fall px/s) swaying and fluttering (flipX), carried by the wind; in a strong wind
        // new petals come in from the windward edge
        var windy = Math.abs(this.ambient.wind || 0) > 30;
        p.ph = r.float(0, TAU); p.w = r.float(0.7, 1.3); p.fall = r.float(em.fall[0], em.fall[1]); p.spin = r.float(-1.5, 1.5); p.rot = r.float(0, TAU);
        if (anywhere) { p.x = r.float(-0.05, 1.05) * W; p.y = r.float(0, 1) * gY; }
        else if (windy && r.chance(0.6)) { p.x = (this.ambient.wind > 0 ? -20 : W + 20); p.y = r.float(0.02, 0.85) * gY; }
        else { p.x = r.float(-0.1, 1.05) * W; p.y = -r.float(6, 40); }
        break;
      }
      case 'straw':
      case 'leaf': {
        // blown along by the wind (vx = k × wind, faster in a gust), low over the fields, tumbling (spin; a leaf also flips);
        // a straw strand skims nearly level, a leaf flutters up and down more. New ones blow in from the windward edge.
        var st = em.kind === 'straw';
        p.k = st ? r.float(1.6, 2.6) : r.float(1.1, 1.8);
        p.y = p.hy = gY - r.float(st ? 6 : 20, (st ? 0.5 : 0.75) * gY);
        p.x = anywhere ? r.float(-0.05, 1.05) * W : (this.ambient.wind >= 0 ? -r.float(20, 80) : W + r.float(20, 80));
        p.ph = r.float(0, TAU); p.w = r.float(0.7, 1.3); p.bob = st ? r.float(6, 14) : r.float(18, 34);
        p.spin = (r.chance(0.5) ? 1 : -1) * (st ? r.float(2, 5) : r.float(3, 7)); p.rot = r.float(0, TAU);
        p.life = r.float(3, 6); p.age = anywhere ? r.float(0, p.life) : 0; p.fade = anywhere ? 1 : 0;
        break;
      }
      case 'rain':
        // a rain streak: falls fast (720–900 px/s) slanting rainSlant; ends on the ground band (ripple splash now and then)
        p.vy = r.float(720, 900); p.y = anywhere ? r.float(-0.05, 1) * gY : -r.float(20, 0.6 * H);
        p.yEnd = gY + r.float(-24, Math.min(70, Math.max(0, H - gY - 6)));
        p.x = r.float(-0.15, 1.02) * W; p.fade = 1;
        break;
      case 'drip':
        // a drop forming at an icicle tip (upper band; grows 0.8–2.2 s, wobbling), then it falls (g 980) and splashes
        p.hx = p.x = r.float(0.04, 0.96) * W; p.hy = p.y = r.float(0.04, 0.28) * gY; p.grow = anywhere ? r.float(0, 2) : 0;
        p.growT = r.float(0.8, 2.2); p.falling = false; p.yEnd = gY + r.float(-10, 40); p.size = 0.3 * p.s0; p.fade = 1;
        break;
      case 'glint':
        // a twinkle: on the wet grass near the ground ('ground', fixed spot) or in the air above it ('air'); 5–10 s each.
        // em.float: a sunny mote floating — a slow drift (4–10 px/s, up or sideways with the breeze) + a gentle bob
        p.x = p.hx = r.float(0.02, 0.98) * W;
        p.y = p.hy = em.band === 'air' ? r.float(0.12, 0.6) * gY : gY - r.float(4, 0.28 * gY) + r.float(0, Math.max(0, Math.min(60, H - gY - 10)));
        p.ph = r.float(0, TAU); p.tw = r.float(1.0, 2.4); p.spin = r.float(-0.6, 0.6);
        p.life = r.float(5, 10); p.age = anywhere ? r.float(0, p.life) : 0;
        if (em.float) { p.float = true; p.fvx = r.float(-4, 4); p.fvy = -r.float(3, 8); p.bob = r.float(3, 7); }
        break;
    }
    this.particles.push(p);
    return p;
  };
  P._respawn = function (p) {
    var i = this.particles.indexOf(p);
    if (i >= 0) this.particles.splice(i, 1);
    if (!p.dying && this.mood === p.mood) return this._spawn(p.mood, p.emitter, false);
    return null;
  };

  /** One-shot effect particles (count toward the hard cap). color = palette key or hex (renderer tints confetti). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti';
    if (kind === 'pollen' || kind === 'glitter' || kind === 'straw') kind = 'bubbles';
    if (kind === 'splash') return this._splash(x, y, o);
    var n = o.n || (kind === 'petals' ? 18 : kind === 'dust' ? 8 : kind === 'bubbles' ? 8 : 24), r = this.rng;
    for (var i = 0; i < n && this.particles.length < HARD_CAP; i++) {
      var p = { sprite: 'confetti_a', x: x, y: y, size: 14, rot: r.float(0, TAU), flipX: 1, alpha: 1, layer: 'front', kind: kind,
        mood: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, depth: 1, color: o.color || null };
      if (kind === 'confetti') {
        p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18);
        var ang = r.float(-Math.PI * 0.95, -Math.PI * 0.05), sp = r.float(220, 560);
        p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp; p.rotV = r.float(-10, 10); p.tumbleW = r.float(6, 14); p.life = r.float(1.4, 2.2);
      } else if (kind === 'petals') {
        // daisy petals + little leaves tossed up: a gentle pop, then they flutter down (air drag + sway)
        p.sprite = r.chance(0.6) ? 'petal' : 'leaf'; p.size = p.sprite === 'petal' ? r.float(8, 12) : r.float(10, 15);
        p.x = x + r.float(-0.5, 0.5) * (o.w || 300); p.vx = r.float(-40, 40); p.vy = r.float(-160, -50);
        p.ph = r.float(0, TAU); p.w = r.float(0.7, 1.3); p.spin = r.float(-2, 2); p.fall = r.float(40, 60); p.life = r.float(2.6, 3.6);
      } else if (kind === 'dust') {
        // a HAY-DUST PUFF: warm cream puffs spreading sideways along the sill, lifting slowly, fading in 0.5–0.8 s; every
        // third one is a short straw bit that pops up, spins and falls back (gravity + air drag)
        var side = i % 2 ? 1 : -1;
        if (i % 3 === 2) {
          p.sprite = 'straw'; p.kind = 'strawbit'; p.size = r.float(8, 12); p.a0 = 1;
          p.x = x + side * r.float(0.05, 0.25) * (o.w || 60); p.y = y - r.float(2, 8);
          p.vx = side * r.float(30, 80); p.vy = r.float(-160, -90); p.rotV = r.float(-8, 8); p.life = r.float(0.6, 0.8);
        } else {
          p.sprite = 'puff'; p.kind = 'puff'; p.size = r.float(14, 24); p.a0 = 0.85; p.color = o.color || Weather.PUFF;
          p.x = x + side * r.float(0.05, 0.3) * (o.w || 60); p.y = y + r.float(-4, 2);
          p.vx = side * r.float(30, 90); p.vy = r.float(-24, -6); p.life = r.float(0.5, 0.8); p.rotV = r.float(-1.5, 1.5);
        }
      } else if (kind === 'bubbles') {
        // STRAW BITS + SPARKLES out of opening barn doors: spray outward (mostly up and sideways, like the doors fling them),
        // air drag, then fall with light gravity (straw heavier: 240 px/s², sparkles 90 px/s²) and spin; twinkle, fade
        p.sprite = i % 3 === 0 ? 'straw' : i % 3 === 1 ? 'sparkle' : 'glint'; p.size = p.sprite === 'straw' ? r.float(8, 12) : r.float(4, 10);
        p.layer = 'front'; p.color = o.color || null;
        var a4 = -Math.PI / 2 + r.float(-1.35, 1.35), s4 = r.float(70, 160);
        p.x = x + r.float(-0.25, 0.25) * (o.w || 30); p.y = y + r.float(-4, 4);
        p.vx = Math.cos(a4) * s4; p.vy = Math.sin(a4) * s4; p.g = p.sprite === 'straw' ? 240 : 90;
        p.rotV = (r.chance(0.5) ? 1 : -1) * (p.sprite === 'straw' ? r.float(5, 11) : r.float(1, 4)); p.rot = r.float(0, TAU);
        p.ph = r.float(0, TAU); p.life = r.float(0.6, 0.9); p.pollen = true; p.glitter = true; p.straw = p.sprite === 'straw';
      } else if (kind === 'puff') {
        p.sprite = 'puff'; p.size = r.float(18, 28); p.layer = 'back'; p.color = o.color || null;
        var a2 = r.float(-Math.PI, 0); p.vx = Math.cos(a2) * r.float(30, 80); p.vy = Math.sin(a2) * r.float(10, 40); p.life = r.float(0.45, 0.7); p.rotV = r.float(-2, 2);
      } else {
        p.sprite = 'sparkle'; p.size = r.float(12, 20); p.kind = 'sparkle'; p.life = r.float(0.5, 0.9);
        var a3 = r.float(0, TAU), s3 = r.float(60, 200); p.vx = Math.cos(a3) * s3; p.vy = Math.sin(a3) * s3; p.rotV = r.float(-3, 3); p.burst = true;
      }
      p.s0 = p.size;
      this.particles.push(p);
    }
  };
  /** A rain splash: one ring growing 2 → 14 px (0.35 s, fading) + 2–3 tiny droplets hopping out (g 980). */
  P._splash = function (x, y, o) {
    var r = this.rng, layer = (o && o.layer) || 'front';
    if (this.particles.length >= HARD_CAP) return;
    this.particles.push({ sprite: 'ring', kind: 'ring', x: x, y: y, size: 4, s0: 4, r: 2, rot: 0, flipX: 1, alpha: 0.6, a0: 0.6, layer: layer,
      mood: -1, emitter: -1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, life: r.float(0.3, 0.4), rMax: r.float(10, 16), depth: 1 });
    var n = r.int(2, 3);
    for (var i = 0; i < n && this.particles.length < HARD_CAP; i++) {
      var side = i % 2 ? 1 : -1;
      this.particles.push({ sprite: 'dot', kind: 'droplet', x: x, y: y - 1, size: r.float(2.5, 4), rot: 0, flipX: 1, alpha: 0.7, a0: 0.7, layer: layer,
        mood: -1, emitter: -1, fade: 1, dying: false, age: 0, vx: side * r.float(20, 60), vy: -r.float(70, 120), y0: y, life: 0.4, depth: 1 });
    }
  };

  P.update = function (dt, env) {
    if (env && env.groundY !== undefined && env.groundY !== this.groundY) this.groundY = env.groundY;
    if (!(dt > 0)) return;
    this._acc += Math.min(dt, 1);
    while (this._acc >= this.stepH - 1e-12) { this._acc -= this.stepH; this._step(this.stepH); }
  };

  P._step = function (h) {
    this.time += h; this.moodTime += h;
    var k;
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / this.fadeTime, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / this.fadeTime);
    this._gustT -= h;
    if (this._gustT <= 0) { this._gustT = this.rng.float(4, 7); this._gustAge = 0; this._gustAmp = this.rng.float(0.6, 1); }
    if (this._gustAge >= 0) {
      var g = this._gustAge, e = g < 0.6 ? g / 0.6 : g < 1.4 ? 1 : g < 2.9 ? 1 - (g - 1.4) / 1.5 : -1;
      if (e < 0) { this._gustAge = -1; this.gust = 0; } else { this.gust = e * e * (3 - 2 * e) * this._gustAmp; this._gustAge += h; }
    }
    this._ambient();
    this._stepClouds(h);
    this._stepStars();
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };

  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };

  P._stepP = function (p, h) {
    var W = this.width, H = this.height, gY = this.groundY, a = this.ambient, u, s;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'petal': {
        // a light petal: the sideways speed follows the wind + a sway; falls slowly, spinning and fluttering (flipX)
        p.vx = 0.9 * a.wind + 12 * Math.cos(p.ph + p.age * p.w * 2.0);
        p.vy = p.fall + 8 * Math.sin(p.ph + p.age * p.w * 2.9);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h; p.flipX = Math.cos(p.ph + p.age * p.w * 3.4);
        p.alpha = p.a0 * p.fade;
        if (p.y > gY + 30 || p.x > W + 40 || p.x < -60) { this._respawn(p); return; }
        break;
      }
      case 'straw':
      case 'leaf': {
        // carried by the wind (k × wind, + 60 % in a gust), bobbing (a leaf more), tumbling; fades in / out over its life and
        // when the wind drops (< 15 px/s)
        u = p.age / p.life;
        p.vx = p.k * Math.max(18, Math.abs(a.wind)) * (a.wind < 0 ? -1 : 1) * (1 + 0.6 * (a.gust || 0));
        p.vy = p.bob * p.w * 2.2 * Math.cos(p.ph + p.age * p.w * 2.2) + (p.kind === 'leaf' ? 6 : 2);
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * (1 + 0.8 * (a.gust || 0)) * h;
        p.flipX = p.kind === 'leaf' ? Math.cos(p.ph + p.age * 4.2) : 1;
        p.alpha = p.a0 * p.fade * clamp(Math.min(p.age, p.life - p.age) / 0.4, 0, 1) * clamp((Math.abs(a.wind) - 15) / 30, 0, 1);
        if (u >= 1 || p.x - p.size > W + 60 || p.x + p.size < -100 || p.y > gY + 40) { this._respawn(p); return; }
        break;
      }
      case 'rain': {
        // falls straight along the slant; when it reaches its ground spot it splashes now and then and starts again at the top
        var sl = a.rainSlant || RAIN_SLANT;
        p.vx = p.vy * Math.tan(sl);
        p.x += p.vx * h; p.y += p.vy * h; p.rot = -sl;      // the streak leans with its motion (sprite drawn vertical)
        p.alpha = p.a0 * p.fade * clamp(a.rain, 0, 1);
        if (p.y >= p.yEnd) {
          if (!p.dying && this.mood === p.mood && this.rng.chance(0.22) && p.x > 0 && p.x < W) this._splash(p.x, p.yEnd, { layer: p.layer });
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
            if (!p.dying && this.mood === p.mood) this._splash(p.x, p.yEnd, { layer: 'back' });
            this._respawn(p); return;
          }
        }
        p.rot = 0; p.alpha = p.a0 * p.fade * clamp(a.drips, 0, 1);
        break;
      }
      case 'glint': {
        // twinkle: a slow glint with a short bright flash at its peak; a new spot now and then
        var tw = 0.5 + 0.5 * Math.sin(p.ph + p.age * p.tw);
        p.size = p.s0 * (0.6 + 0.6 * tw * tw * tw);
        if (p.float) {   // a floating mote: slow drift (+ a little of the breeze) and a gentle bob around it
          p.hx += (p.fvx + 0.2 * a.wind) * h; p.hy += p.fvy * h;
          p.x = p.hx; p.y = p.hy + p.bob * Math.sin(p.ph + p.age * 1.3);
        }
        p.alpha = p.a0 * p.fade * (0.2 + 0.8 * tw * tw * tw) * clamp(Math.min(p.age, p.life - p.age) / 0.6, 0, 1);
        p.rot = p.spin * p.age;
        if (p.age >= p.life) { this._respawn(p); return; }
        break;
      }
      case 'sparkle': {
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        if (p.burst) { p.vx *= Math.pow(0.05, h); p.vy *= Math.pow(0.05, h); }
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.6 + 0.6 * Math.sin(Math.PI * u));
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'bubbles': {
        // straw + sparkles: air drag slows the spray (≈ e^{−4t}, sideways toward 0.4 × the wind), light gravity pulls them down
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        var dr = Math.exp(-4 * h);
        p.vx = p.vx * dr + (1 - dr) * (0.4 * a.wind + 8 * Math.sin(p.ph + p.age * 5));
        p.vy = p.vy * dr + p.g * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.8 + 0.3 * Math.sin(p.ph + p.age * 18));
        p.alpha = Math.min(1, p.age / 0.05) * (u > 0.6 ? (1 - u) / 0.4 : 1);
        break;
      }
      case 'ring': {
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.r = 2 + (p.rMax - 2) * (1 - (1 - u) * (1 - u)); p.size = 2 * p.r;
        p.alpha = p.a0 * (1 - u);
        break;
      }
      case 'droplet': {
        p.vy += 980 * h; p.x += p.vx * h; p.y += p.vy * h;
        if (p.y > p.y0 + 2 || p.age > p.life) { this._kill(p); return; }
        p.alpha = p.a0 * (1 - p.age / p.life);
        break;
      }
      case 'strawbit': {
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        var d2 = Math.exp(-3 * h);
        p.vx *= d2; p.vy = p.vy * d2 + 700 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.alpha = u > 0.6 ? (1 - u) / 0.4 : 1;
        break;
      }
      case 'petals': {
        u = p.age / p.life;
        if (u >= 1 || p.y > gY + 40) { this._kill(p); return; }
        var d3 = Math.pow(0.08, h);
        p.vx = p.vx * d3 + (1 - d3) * (a.wind * 1.2 + 36 * Math.cos(p.ph + p.age * p.w * 2.6));
        p.vy = p.vy * d3 + (1 - d3) * (p.fall + 14 * Math.sin(p.ph + p.age * 3.3));
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * h; p.flipX = Math.cos(p.ph + p.age * 3.0);
        p.alpha = u > 0.8 ? (1 - u) / 0.2 : 1;
        break;
      }
      case 'confetti': {
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var drag = Math.pow(0.35, h);
        p.vx *= drag; p.vy = p.vy * drag + 900 * h;
        p.vx += Math.sin(p.age * 5 + p.rotV) * 40 * h + a.wind * 0.5 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.tumbleW);
        p.alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        break;
      }
      case 'puff':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.1, h); p.vy = p.vy * Math.pow(0.1, h) - 14 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.7 + 0.8 * u); p.alpha = 0.7 * p.a0 * (1 - u);
        break;
    }
  };

  FD.Weather = Weather;
})(window.FD = window.FD || {});
