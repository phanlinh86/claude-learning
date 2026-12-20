/* Suri's Clam Pairs — SC.Weather (headless, deterministic water / light / particles of one coral reef at four times of day;
 * DESIGN §6, docs/MECHANICS.md §8)
 *
 *   const wx = new SC.Weather({ width, height, seed });
 *   wx.resize(W, H);
 *   wx.setWeather(i, { instant });   // 0 morning, 1 noon, 2 sunset, 3 night — 2.5 s crossfade
 *   wx.update(dt, { groundY });      // fixed 1/60 s sub-steps (accumulator) → same result for any dt split
 *   wx.burst(x, y, { kind:'confetti'|'puff'|'dust'|'bubbles'|'sparkle'|'petals', n, color, w })   // one-shot effects (same cap)
 *        'dust'    = a clam's SAND PUFF at a landing (kind 'puff', colour '#EADBB8': low puffs spreading sideways along the
 *                    ledge, lifting slowly, fading in 0.5–0.8 s)
 *        'bubbles' = bubbles out of a clam's mouth (kind 'bubbles', sprite 'bubble', 6–16 px, rising 60–120 px/s with a
 *                    side-wobble, fading out near the end of their 1.4–2.2 s life or near the surface)
 *   wx.particles[] { sprite, x, y, size, rot, flipX, alpha, layer:'sky'|'back'|'front', kind, color? }
 *   wx.clouds[]    { sprite:'cloud1..3', x, y, scale, alpha }   // faint surface light-glimmers at the very top (alpha ≤ 0.35)
 *   wx.birds[]     always [] in this game (kept for the renderer)
 *   wx.stars[]     { x, y, r, a } — drawn only at night (ambient.stars), only in the top band above the water line (render)
 *   wx.kites[]     always [] (kept for an old renderer)
 *   wx.ambient     { skyTop, skyBottom, horizon (the WATER gradient: top = near the surface, lighter), tint, raysColor,
 *                    wind (gentle current px/s), gust, windBase, sway, sun, sunSize, sunX, sunY, moon, moonX, moonY, stars,
 *                    darkness, night, mist, rays, caustics, surface, light, snow 0, cloudSpeed, mood, season, name,
 *                    rain 0, rainbow 0, wet 0 }
 *
 * Draw a particle: translate(x,y) → rotate(rot) → scale(flipX, 1) → sprite of width `size` centred, globalAlpha = alpha.
 * Layers: 'sky' (behind the far scenery), 'back' (in front of the scenery, behind the reef wall / Suri), 'front' (over all).
 *
 *  0 morning : fresh green-aqua water, sun through the surface top-left, light shafts slanting right, a little caustic shimmer;
 *              rising bubbles, light motes, a school of 6 tiny fish drifting by (sprites leaf_a / leaf_b)
 *  1 noon    : the brightest, sun high, strong shafts + caustics; bubbles, motes, 2 drifting seaweed bits (petal_a / petal_b)
 *  2 sunset  : warm peach water, low sun to the right, warm shafts; bubbles, motes, 3 tiny jellyfish (dragonfly_s)
 *  3 night   : deep blue (never black), the moon through the surface, a few stars above the water line, silver shafts;
 *              30 glowing plankton dots, 6 bioluminescent lights (firefly), 3 tiny jellyfish, 6 bubbles
 *  current   : a gentle current (+ slow surges every 4–7 s) moves drifting things sideways; always within ±40 px/s.
 */
(function (SC) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 140, AMBIENT_CAP = 110, REF_AREA = 1280 * 720, FADE_TIME = 2.5, STAR_N = 70;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(r, g, b) { return '#' + (16777216 + (Math.round(r) << 16) + (Math.round(g) << 8) + Math.round(b)).toString(16).slice(1).toUpperCase(); }

  // ---- the water per time of day (DESIGN §6; calmer than the answer colours: pictures sit on pearly panels anyway)
  var SKY = [
    { top: '#9ED7D3', bottom: '#5FA9B4', horizon: '#7DBDBF', tint: 'rgba(200,255,220,0.03)', rays: '#FFFFF0' },   // 0 morning
    { top: '#A8E6E6', bottom: '#4FB2C4', horizon: '#79CCD3', tint: null, rays: '#FFFFFF' },                       // 1 noon
    { top: '#F2C4A6', bottom: '#6F9FB0', horizon: '#D9B9A6', tint: 'rgba(255,170,120,0.06)', rays: '#FFD7A8' },   // 2 sunset
    { top: '#2E5677', bottom: '#16324A', horizon: '#24486A', tint: 'rgba(120,150,220,0.04)', rays: '#D8E4F0' }    // 3 night
  ];
  var NUM_KEYS = ['windBase', 'gusty', 'sway', 'sun', 'sunSize', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'stars', 'darkness', 'night', 'mist', 'rays',
    'caustics', 'surface', 'light', 'snow', 'cloudSpeed'];

  var GLIMMER = { n: 2, speed: [6, 12], alpha: 0.3, scale: [0.5, 0.8], sprites: ['cloud1', 'cloud2', 'cloud3'] };
  var MOODS = [
    { name: 'morning',
      amb: { windBase: 4, gusty: 4, sway: 0.15, sun: 0.8, sunSize: 1, sunX: 0.25, sunY: 0.04, moon: 0, moonX: 0.78, moonY: 0.05, stars: 0, darkness: 0, night: 0, mist: 0.2, rays: 0.6, caustics: 0.4, surface: 1, light: 0.96, snow: 0, cloudSpeed: 0.8 },
      clouds: GLIMMER,
      emitters: [
        { kind: 'bubble', layer: 'back', count: 10, size: [6, 14], alpha: [0.55, 0.85], sprite: 'bubble' },
        { kind: 'pollen', layer: 'back', count: 8, size: [5, 9], alpha: [0.35, 0.6], sprite: 'pollen' },        // light motes
        { kind: 'fish', layer: 'back', count: 3, size: [16, 22], alpha: [0.7, 0.9], sprite: 'leaf_a' },        // a school of 6
        { kind: 'fish', layer: 'back', count: 3, size: [16, 22], alpha: [0.7, 0.9], sprite: 'leaf_b' }
      ] },
    { name: 'noon',
      amb: { windBase: 4, gusty: 4, sway: 0.12, sun: 1, sunSize: 1, sunX: 0.55, sunY: 0.02, moon: 0, moonX: 0.78, moonY: 0.05, stars: 0, darkness: 0, night: 0, mist: 0.05, rays: 1, caustics: 1, surface: 1, light: 1, snow: 0, cloudSpeed: 1 },
      clouds: GLIMMER,
      emitters: [
        { kind: 'bubble', layer: 'back', count: 12, size: [6, 14], alpha: [0.6, 0.9], sprite: 'bubble' },
        { kind: 'pollen', layer: 'back', count: 6, size: [5, 9], alpha: [0.35, 0.6], sprite: 'pollen' },
        { kind: 'seaweed', layer: 'back', count: 1, size: [18, 26], alpha: [0.8, 0.95], sprite: 'petal_a' },  // drifting seaweed bits
        { kind: 'seaweed', layer: 'back', count: 1, size: [18, 26], alpha: [0.8, 0.95], sprite: 'petal_b' }
      ] },
    { name: 'sunset',
      amb: { windBase: 4, gusty: 5, sway: 0.15, sun: 0.9, sunSize: 1, sunX: 0.82, sunY: 0.05, moon: 0, moonX: 0.78, moonY: 0.05, stars: 0, darkness: 0, night: 0, mist: 0.2, rays: 0.7, caustics: 0.35, surface: 1, light: 0.94, snow: 0, cloudSpeed: 0.9 },
      clouds: GLIMMER,
      emitters: [
        { kind: 'bubble', layer: 'back', count: 10, size: [6, 14], alpha: [0.55, 0.85], sprite: 'bubble' },
        { kind: 'pollen', layer: 'back', count: 6, size: [5, 9], alpha: [0.35, 0.6], sprite: 'pollen' },
        { kind: 'jelly', layer: 'back', count: 3, size: [22, 32], alpha: [0.6, 0.85], sprite: 'dragonfly_s' }   // tiny jellyfish
      ] },
    { name: 'night',
      amb: { windBase: 3, gusty: 3, sway: 0.1, sun: 0, sunSize: 1, sunX: 0.25, sunY: 0.04, moon: 1, moonX: 0.78, moonY: 0.05, stars: 0.5, darkness: 0.12, night: 1, mist: 0.15, rays: 0.25, caustics: 0, surface: 1, light: 0.85, snow: 0, cloudSpeed: 0.6 },
      clouds: { n: 2, speed: [4, 8], alpha: 0.18, scale: [0.5, 0.8], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'plankton', layer: 'back', count: 30, size: [4, 8], alpha: [0.5, 0.9], sprite: 'plankton' },
        { kind: 'glow', layer: 'back', count: 6, size: [8, 13], alpha: [0.6, 0.95], sprite: 'firefly' },     // bio-lights
        { kind: 'jelly', layer: 'back', count: 3, size: [22, 32], alpha: [0.55, 0.8], sprite: 'dragonfly_s' },
        { kind: 'bubble', layer: 'back', count: 6, size: [6, 12], alpha: [0.4, 0.7], sprite: 'bubble' }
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
    this.rng = new SC.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = []; this.stars = []; this.kites = []; this.birds = [];
    this.mood = 0; this.weather = 0; this.moodTime = 0;
    this.ramp = [0, 0, 0, 0];
    this.groundY = this.height - 90;
    this.gust = 0; this._gustT = this.rng.float(4, 7); this._gustAge = -1; this._gustAmp = 1;
    this._fadeU = 1; this._from = null;
    this.school = null;                        // the morning school of fish: { x, y, dir, v, wait, ph }
    this.rain = 0; this.rainbow = 0; this.wet = 0;
    this.ambient = {};
    this._makeStars();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS;
  Weather.SKY = SKY;
  Weather.WATER = SKY;
  Weather.CAP = HARD_CAP;
  Weather.AMBIENT_CAP = AMBIENT_CAP;
  Weather.FADE_TIME = FADE_TIME;
  Weather.SPRITES = ['bubble', 'plankton', 'firefly', 'dragonfly_s', 'leaf_a', 'leaf_b', 'petal_a', 'petal_b', 'pollen', 'snow', 'sparkle', 'star',
    'puff', 'confetti_a', 'confetti_b'];
  Weather.NAMES = ['morning', 'noon', 'sunset', 'night'];
  Weather.SEASONS = Weather.NAMES;
  Weather.CLOUD_SPRITES = ['cloud1', 'cloud2', 'cloud3'];
  Weather.SAND = '#EADBB8';

  var P = Weather.prototype;

  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.55, 1.5); };

  /** Stars (night only, ambient.stars): fixed positions in the top band, each with its own twinkle; render clips them to above
   * the water line. */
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
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.hx !== undefined) { p.hx *= sx; p.hy *= sy; } if (p.x0 !== undefined) p.x0 *= sx; }
    for (i = 0; i < this.clouds.length; i++) { this.clouds[i].x *= sx; this.clouds[i].y *= sy; }
    if (this.school) { this.school.x *= sx; this.school.y *= sy; }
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
      this.school = null;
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
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); a[key] = a['_' + key]; }
    // the current (px/s): base + a slow breathing wander + surges; always within ±40
    var wander = 0.3 * Math.sin(this.time * 0.37) + 0.15 * Math.sin(this.time * 0.91 + 1.3);
    a.wind = clamp(a._windBase * (1 + wander) + a._gusty * this.gust, -40, 40);
    a.current = a.wind;
    a.sway = clamp(a._sway + 0.3 * this.gust, 0, 1);
    a.darkness = clamp(a._darkness, 0, 0.45);
    a.gust = this.gust;
    a.mood = a.season = this.mood; a.name = Weather.NAMES[this.mood];
    a.rain = 0; a.rainbow = 0; a.wet = 0;
    delete a.gusty;
  };

  // ---------------------------------------------------------------- surface glimmers (the old clouds)
  P._fillClouds = function (spread) {
    var c = MOODS[this.mood].clouds, W = this.width, H = this.height, r = this.rng;
    var n = Math.max(1, Math.round(c.n * clamp(W / 1280, 0.7, 1.3)));
    for (var i = 0; i < n; i++) {
      var sc = r.float(c.scale[0], c.scale[1]);
      this.clouds.push({ sprite: r.pick(c.sprites), x: (i + r.float(0.15, 0.85)) / n * (W + 300 * sc) - 150 * sc,
        y: H * r.float(0.0, 0.05), scale: sc, alpha: spread ? c.alpha : 0,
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

  // ---------------------------------------------------------------- the school of fish (morning)
  /** One school: crosses the screen at 40–60 px/s in the band 0.25–0.6 of the water, waits 3–7 s off screen, comes back from a
   * random side. The fish particles are placed in formation around it. */
  P._stepSchool = function (h) {
    var W = this.width, r = this.rng, S = this.school;
    if (!S) { S = this.school = { x: 0, y: 0, dir: 1, v: 0, wait: 0, ph: 0 }; this._newPass(true); }
    if (S.wait > 0) { S.wait -= h; if (S.wait <= 0) this._newPass(false); return; }
    S.x += S.dir * S.v * h; S.ph += h;
    S.y = S.y0 + 10 * Math.sin(S.ph * 0.8);
    if ((S.dir > 0 && S.x > W + 160) || (S.dir < 0 && S.x < -160)) { S.wait = r.float(3, 7); }
  };
  P._newPass = function (anywhere) {
    var S = this.school, r = this.rng, W = this.width;
    S.dir = r.chance(0.5) ? 1 : -1; S.v = r.float(40, 60); S.y0 = S.y = r.float(0.25, 0.6) * this.groundY; S.ph = r.float(0, TAU); S.wait = 0;
    S.x = anywhere ? r.float(0.1, 0.9) * W : (S.dir > 0 ? -150 : W + 150);
  };

  // ---------------------------------------------------------------- particles
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, m, e;
    for (m = 0; m < 4; m++) {
      out[m] = [];
      for (e = 0; e < MOODS[m].emitters.length; e++) {
        var em = MOODS[m].emitters[e], t = em.count * (em.kind === 'fish' ? 1 : k) * this.ramp[m];   // a school is always 6 fish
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
      var spawnN = anywhere ? want - have : Math.min(1, want - have);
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
    var em = MOODS[m].emitters[e], r = this.rng, W = this.width, gY = this.groundY;
    var p = { sprite: em.sprite, x: 0, y: 0, size: r.float(em.size[0], em.size[1]), rot: 0, flipX: 1, alpha: 0,
      layer: em.layer, kind: em.kind, mood: m, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: anywhere ? 1 : 0,
      dying: false, age: 0, vx: 0, vy: 0, depth: em.depth || 1 };
    p.s0 = p.size;
    switch (em.kind) {
      case 'bubble':
        // rising from the sand: small bubbles rise slower (≈ 25 + 3·size px/s), wobble sideways, grow a little near the top
        p.x0 = p.x = r.float(0.02, 0.98) * W; p.y = anywhere ? r.float(0.06, 1) * gY : gY + r.float(0, 40);
        p.ph = r.float(0, TAU); p.w = r.float(2, 3.5); p.amp = r.float(3, 7); p.rise = 25 + 3 * p.s0 * r.float(0.85, 1.15);
        p.fade = anywhere ? 1 : 0;
        break;
      case 'pollen':
        // light motes: slow glinting specks drifting up and sideways
        p.x = r.float(0, 1) * W; p.y = anywhere ? r.float(0.15, 1) * gY : gY + r.float(0, 30);
        p.ph = r.float(0, TAU); p.rise = r.float(6, 14); p.fade = anywhere ? 1 : 0;
        break;
      case 'fish': {
        // a place in the school's formation (a loose oval, 6 fish)
        var idx = this.particles.filter(function (q) { return q.kind === 'fish' && !q.dying; }).length;
        var ang = idx * 2.39996 + r.float(-0.3, 0.3), rad = 18 + 14 * Math.sqrt(idx + 0.5);
        p.ox = Math.cos(ang) * rad * 1.5; p.oy = Math.sin(ang) * rad * 0.7; p.ph = r.float(0, TAU); p.fade = 1;
        break;
      }
      case 'seaweed':
        // a torn seaweed bit drifting with the current, slowly sinking and rising, turning
        p.ph = r.float(0, TAU); p.w = r.float(0.4, 0.8); p.spin = r.float(-0.6, 0.6); p.sink = r.float(4, 9);
        p.x = anywhere ? r.float(0.05, 0.95) * W : -r.float(20, 60); p.y = r.float(0.2, 0.75) * gY;
        p.fade = anywhere ? 1 : 0;
        break;
      case 'jelly':
        // a tiny jellyfish: pulses up (a push every 1.4–2 s), sinks gently in between, drifts with the current
        p.x = r.float(0.08, 0.92) * W; p.y = anywhere ? r.float(0.2, 0.85) * gY : gY + r.float(10, 40);
        p.period = r.float(1.4, 2.0); p.ph = r.float(0, 1); p.fade = anywhere ? 1 : 0;
        break;
      case 'plankton':
        // glowing dots drifting on slow, smooth wandering paths, twinkling
        p.x = p.hx = r.float(0, 1) * W; p.y = p.hy = r.float(0.08, 1) * gY;
        p.ph = r.float(0, TAU); p.w1 = r.float(0.15, 0.35); p.w2 = r.float(0.2, 0.45); p.tw = r.float(1.2, 2.8); p.fade = anywhere ? 1 : 0;
        break;
      case 'glow':
        // a bioluminescent light: drifts slowly, pulses on and off (2–4 s)
        p.x = p.hx = r.float(0.05, 0.95) * W; p.y = p.hy = r.float(0.3, 1) * gY;
        p.ph = r.float(0, TAU); p.period = r.float(2, 4); p.age = anywhere ? r.float(0, p.period) : 0; p.fade = 1;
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
    var kind = o.kind || 'confetti', n = o.n || (kind === 'petals' ? 18 : kind === 'dust' ? 8 : kind === 'bubbles' ? 7 : 24), r = this.rng;
    for (var i = 0; i < n && this.particles.length < HARD_CAP; i++) {
      var p = { sprite: 'confetti_a', x: x, y: y, size: 14, rot: r.float(0, TAU), flipX: 1, alpha: 1, layer: 'front', kind: kind,
        mood: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, depth: 1, color: o.color || null };
      if (kind === 'confetti') {
        p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18);
        var ang = r.float(-Math.PI * 0.95, -Math.PI * 0.05), sp = r.float(220, 560);
        p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp; p.rotV = r.float(-10, 10); p.tumbleW = r.float(6, 14); p.life = r.float(1.4, 2.2);
      } else if (kind === 'petals') {
        // seaweed bits let go: a gentle pop, then they drift down slowly (water: low terminal speed + sideways sway)
        p.sprite = r.chance(0.5) ? 'petal_a' : 'petal_b'; p.size = r.float(14, 22);
        p.x = x + r.float(-0.5, 0.5) * (o.w || 300); p.vx = r.float(-40, 40); p.vy = r.float(-120, -30);
        p.ph = r.float(0, TAU); p.w = r.float(0.7, 1.3); p.spin = r.float(-2, 2); p.fall = r.float(30, 50); p.life = r.float(2.6, 3.6);
      } else if (kind === 'dust') {
        // a landing clam's SAND PUFF: sand-coloured puffs from under the shell, spreading sideways along the ledge, lifting
        // slowly, fading in 0.5–0.8 s
        p.sprite = 'puff'; p.kind = 'puff'; p.size = r.float(14, 24); p.layer = 'front'; p.a0 = 0.85; p.color = o.color || Weather.SAND;
        var side = i % 2 ? 1 : -1; p.x = x + side * r.float(0.05, 0.3) * (o.w || 60); p.y = y + r.float(-4, 2);
        p.vx = side * r.float(30, 90); p.vy = r.float(-24, -6); p.life = r.float(0.5, 0.8); p.rotV = r.float(-1.5, 1.5);
      } else if (kind === 'bubbles') {
        // bubbles out of a clam's mouth: a little spread, then rising 60–120 px/s (bigger = faster) with a side-wobble
        p.sprite = 'bubble'; p.size = r.float(6, 16); p.layer = 'front'; p.rot = 0;
        p.x = p.x0 = x + r.float(-0.5, 0.5) * (o.w || 40); p.y = y + r.float(-6, 6);
        p.rise = 60 + 60 * (p.size - 6) / 10 * r.float(0.8, 1); p.vy = -p.rise * r.float(0.3, 0.6);
        p.ph = r.float(0, TAU); p.w = r.float(5, 8); p.amp = r.float(3, 7); p.life = r.float(1.4, 2.2); p.age = -i * 0.04;   // a little stream
      } else if (kind === 'puff') {
        p.sprite = 'puff'; p.size = r.float(18, 28); p.layer = 'back';
        var a2 = r.float(-Math.PI, 0); p.vx = Math.cos(a2) * r.float(30, 80); p.vy = Math.sin(a2) * r.float(10, 40); p.life = r.float(0.45, 0.7); p.rotV = r.float(-2, 2);
      } else {
        p.sprite = 'sparkle'; p.size = r.float(12, 20); p.kind = 'sparkle'; p.life = r.float(0.5, 0.9);
        var a3 = r.float(0, TAU), s3 = r.float(60, 200); p.vx = Math.cos(a3) * s3; p.vy = Math.sin(a3) * s3; p.rotV = r.float(-3, 3); p.burst = true;
      }
      p.s0 = p.size;
      if (kind === 'bubbles') p.alpha = 0;
      this.particles.push(p);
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
    var anyFish = false;
    for (k = 0; k < this.particles.length; k++) if (this.particles[k].kind === 'fish') { anyFish = true; break; }
    if (anyFish || this.mood === 0) this._stepSchool(h);
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };

  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };

  P._stepP = function (p, h) {
    var W = this.width, H = this.height, gY = this.groundY, a = this.ambient, u;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'bubble': {
        p.y -= p.rise * h;
        p.x0 += 0.3 * a.wind * h;
        p.x = p.x0 + p.amp * Math.sin(p.ph + p.age * p.w);
        var up = clamp(1 - p.y / Math.max(1, gY), 0, 1);
        p.size = p.s0 * (1 + 0.15 * up);
        var top = 0.04 * gY;
        p.alpha = p.a0 * p.fade * clamp((p.y - top) / (0.08 * gY), 0, 1);
        if (p.y < top || p.x < -30 || p.x > W + 30) { this._respawn(p); return; }
        break;
      }
      case 'pollen': {
        p.vx = 0.5 * a.wind + 10 * Math.sin(p.ph + p.age * 0.7); p.vy = -p.rise + 5 * Math.cos(p.ph + p.age * 0.9);
        p.x += p.vx * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * (0.75 + 0.25 * Math.sin(p.ph + p.age * 2));
        if (p.y < 0.08 * gY || p.x < -30 || p.x > W + 30) { this._respawn(p); return; }
        break;
      }
      case 'fish': {
        var S = this.school;
        if (!S) { p.alpha = 0; break; }
        var nx = S.x + S.dir * p.ox + 4 * Math.sin(p.ph + p.age * 1.7), ny = S.y + p.oy + 3 * Math.sin(p.ph + p.age * 2.3);
        p.vx = (nx - p.x) / h; p.vy = (ny - p.y) / h;
        p.x = nx; p.y = ny;
        p.flipX = S.dir;                         // the sprite faces right; flipped when the school swims left
        p.rot = 0.08 * Math.sin(p.ph + p.age * 6);   // a little tail wag
        p.alpha = p.a0 * p.fade * (S.wait > 0 ? 0 : 1);
        if (p.dying && this.mood !== p.mood && S.wait > 0) { this._kill(p); return; }
        break;
      }
      case 'seaweed': {
        p.vx = 0.9 * a.wind + 8 + 10 * Math.cos(p.ph + p.age * p.w * 2);
        p.vy = p.sink * Math.sin(p.ph + p.age * 0.5) + 2;
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * h; p.flipX = Math.cos(p.ph + p.age * 0.9);
        p.alpha = p.a0 * p.fade;
        if (p.x > W + 60 || p.y > gY + 40) { this._respawn(p); return; }
        break;
      }
      case 'jelly': {
        // pulse: a quick push up in the first 25 % of the period (bell squeezes: size −12 %), then a slow sink
        var q = ((p.age / p.period) + p.ph) % 1, push = q < 0.25 ? Math.sin(Math.PI * q / 0.25) : 0;
        p.vy = -70 * push + 9 * (1 - push);
        p.vx = 0.4 * a.wind + 6 * Math.sin(p.ph * 7 + p.age * 0.6);
        p.x += p.vx * h; p.y += p.vy * h;
        p.size = p.s0 * (1 - 0.12 * push);
        p.rot = 0.12 * Math.sin(p.ph * 5 + p.age * 0.8);
        p.alpha = p.a0 * p.fade * clamp((p.y - 0.06 * gY) / (0.1 * gY), 0, 1);
        if (p.y < 0.06 * gY || p.x < -40 || p.x > W + 40) { this._respawn(p); return; }
        break;
      }
      case 'plankton': {
        p.x = p.hx + 30 * Math.sin(p.ph + p.age * p.w1) + 0.2 * a.wind * p.age;
        p.y = p.hy + 18 * Math.sin(p.ph * 1.7 + p.age * p.w2);
        p.alpha = p.a0 * p.fade * (0.55 + 0.45 * Math.sin(p.ph + p.age * p.tw));
        if (p.x > W + 20 || p.x < -20) { this._respawn(p); return; }
        break;
      }
      case 'glow': {
        u = (p.age % p.period) / p.period;
        p.x = p.hx + 20 * Math.sin(p.ph + p.age * 0.25); p.y = p.hy + 12 * Math.sin(p.ph * 1.3 + p.age * 0.3);
        p.alpha = p.a0 * p.fade * Math.pow(Math.sin(Math.PI * u), 2);
        p.size = p.s0 * (0.8 + 0.3 * Math.sin(Math.PI * u));
        if (p.age >= 3 * p.period) { this._respawn(p); return; }   // a new spot now and then
        break;
      }
      case 'sparkle': {
        u = p.age / p.life;
        if (u >= 1) {
          if (p.burst) { this._kill(p); return; }
          this._respawn(p); return;
        }
        if (p.burst) { p.vx *= Math.pow(0.05, h); p.vy *= Math.pow(0.05, h); }
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.6 + 0.6 * Math.sin(Math.PI * u));
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'bubbles': {
        if (p.age < 0) { p.alpha = 0; break; }
        u = p.age / p.life;
        var topY = 0.04 * H;
        if (u >= 1 || p.y < topY) { this._kill(p); return; }
        // buoyancy with water drag: the speed approaches its rise speed quickly
        p.vy += (-p.rise - p.vy) * Math.min(1, 6 * h);
        p.y += p.vy * h; p.x0 += 0.3 * a.wind * h;
        p.x = p.x0 + p.amp * Math.sin(p.ph + p.age * p.w) * Math.min(1, p.age / 0.2);
        p.size = p.s0 * (1 + 0.1 * u);
        p.alpha = Math.min(1, p.age / 0.08) * (u > 0.7 ? (1 - u) / 0.3 : 1) * clamp((p.y - topY) / 40, 0, 1);
        break;
      }
      case 'petals': {
        u = p.age / p.life;
        if (u >= 1 || p.y > gY + 40) { this._kill(p); return; }
        var dr = Math.pow(0.08, h);
        p.vx = p.vx * dr + (1 - dr) * (a.wind * 1.2 + 36 * Math.cos(p.ph + p.age * p.w * 2.6));
        p.vy = p.vy * dr + (1 - dr) * (p.fall + 14 * Math.sin(p.ph + p.age * 3.3));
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

  SC.Weather = Weather;
})(window.SC = window.SC || {});
