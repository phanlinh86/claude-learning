/* Suri's Candy Cards — SC.Weather (headless, deterministic daytime seasons in the Candy Village; DESIGN §1, §3,
 * docs/MECHANICS.md §8)
 *
 *   const wx = new SC.Weather({ width, height, seed });
 *   wx.resize(W, H);
 *   wx.setWeather(i, { instant });   // 0 spring (blossom candy-floss trees), 1 summer (ice-cream street), 2 autumn (caramel-apple
 *                                    // orchard), 3 winter (peppermint snow) — 2.5 s crossfade
 *   wx.update(dt, { groundY });      // fixed 1/60 s sub-steps (accumulator) → same result for any dt split
 *   wx.burst(x, y, { kind:'confetti'|'puff'|'dust'|'sparkle'|'petals', n, color, w })   // one-shot effects (same cap)
 *        'dust' = a card's ICING-SUGAR PUFF at its landing (kind 'puff', color '#FFF8EE' white-cream: low puffs spreading
 *        sideways along the shelf, lifting a little, fading)
 *   wx.particles[] { sprite, x, y, size, rot, flipX, alpha, layer:'sky'|'back'|'front', kind, color? }
 *   wx.clouds[]    { sprite:'cloud1..3', x, y, scale, alpha }   // soft daytime clouds (drawn width 300·scale, centre x,y)
 *   wx.birds[]     always [] in this game (kept for the renderer)
 *   wx.stars[]     { x, y, r, a } kept for old renderers; ambient.stars = 0 (a daytime sky: never draw them)
 *   wx.kites[]     always [] (kept for an old renderer)
 *   wx.ambient     { skyTop, skyBottom, horizon, tint, wind, gust, windBase, sway, sun, sunSize, sunX, sunY, moon, moonX, moonY,
 *                    stars, darkness, night, mist, rays, light, snow, cloudSpeed, mood, season, name, rain 0, rainbow 0, wet 0 }
 *
 * Draw a particle: translate(x,y) → rotate(rot) → scale(flipX, 1) → sprite of width `size` centred, globalAlpha = alpha.
 * Layers: 'sky' (behind the far scenery), 'back' (in front of the scenery, behind the shop window / Suri), 'front' (over everything).
 *
 * The sky is a calm pastel DAYTIME sky (never night, never dark), paler than every answer colour; soft white clouds; the sun at
 * normal size (sunSize 1).
 *  0 spring : sky blue → rose-cream, blossom petals drifting (petal_a / petal_b) + sugar sparkles (sprite 'pollen')
 *  1 summer : clear bright blue → mint-cream, a bright sun with rays, twinkling sun glints + a few sugar sparkles
 *  2 autumn : grey-blue → caramel cream, a warm lower sun, toffee leaves (leaf_a / leaf_b) blown sideways by strong gusts
 *  3 winter : pale grey-blue → snow white, a pale sun, peppermint snow (sprite 'snow', back + a few big front flakes), snow 1
 *  gusts    : every 4–7 s (0.6 s rise, 0.8 s hold, 1.5 s decay) push wind and sway, scaled by the season's gustiness.
 */
(function (SC) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 140, AMBIENT_CAP = 110, REF_AREA = 1280 * 720, FADE_TIME = 2.5, STAR_N = 70;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(r, g, b) { return '#' + (16777216 + (Math.round(r) << 16) + (Math.round(g) << 8) + Math.round(b)).toString(16).slice(1).toUpperCase(); }

  // ---- daytime Candy Village sky per season (DESIGN §3: pastel, low chroma, calmer and paler than every answer colour)
  var SKY = [
    { top: '#BFE3F2', bottom: '#F7E3EA', horizon: '#FBEDEF', tint: 'rgba(255,200,220,0.04)' },   // 0 spring: sky blue → rose-cream
    { top: '#A8D8F0', bottom: '#EAF5F2', horizon: '#F5F8EA', tint: 'rgba(255,240,200,0.03)' },   // 1 summer: clear blue → mint-cream
    { top: '#C9D9E6', bottom: '#F4E2C8', horizon: '#F8E6CC', tint: 'rgba(255,190,120,0.05)' },   // 2 autumn: grey-blue → caramel cream
    { top: '#CFDCE8', bottom: '#EEF2F6', horizon: '#F4F6F9', tint: 'rgba(210,225,255,0.05)' }    // 3 winter: pale grey-blue → snow
  ];
  var NUM_KEYS = ['windBase', 'gusty', 'sway', 'sun', 'sunSize', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'stars', 'darkness', 'night', 'mist', 'rays',
    'light', 'snow', 'cloudSpeed'];

  var MOODS = [
    { name: 'spring',
      amb: { windBase: 5, gusty: 5, sway: 0.15, sun: 1, sunSize: 1, sunX: 0.22, sunY: 0.16, moon: 0, moonX: 0.78, moonY: 0.16, stars: 0, darkness: 0, night: 0, mist: 0.3, rays: 0.4, light: 0.96, snow: 0, cloudSpeed: 0.8 },
      clouds: { n: 3, speed: [4, 8], alpha: 0.9, scale: [0.55, 0.85], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'petal', layer: 'back', count: 6, size: [14, 20], alpha: [0.85, 1], sprite: 'petal_a' },      // candy-floss blossom petals
        { kind: 'petal', layer: 'back', count: 6, size: [14, 20], alpha: [0.85, 1], sprite: 'petal_b' },
        { kind: 'pollen', layer: 'back', count: 8, size: [6, 10], alpha: [0.4, 0.7], sprite: 'pollen' }      // sugar sparkles
      ] },
    { name: 'summer',
      amb: { windBase: 4, gusty: 4, sway: 0.12, sun: 1, sunSize: 1, sunX: 0.8, sunY: 0.12, moon: 0, moonX: 0.78, moonY: 0.16, stars: 0, darkness: 0, night: 0, mist: 0.05, rays: 0.9, light: 1, snow: 0, cloudSpeed: 1 },
      clouds: { n: 2, speed: [5, 10], alpha: 0.95, scale: [0.5, 0.8], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'glint', layer: 'back', count: 12, size: [8, 16], alpha: [0.55, 0.9], sprite: 'sparkle' },     // sun glints
        { kind: 'pollen', layer: 'back', count: 4, size: [5, 8], alpha: [0.35, 0.6], sprite: 'pollen' }       // sugar sparkles
      ] },
    { name: 'autumn',
      amb: { windBase: 8, gusty: 16, sway: 0.25, sun: 0.85, sunSize: 1, sunX: 0.8, sunY: 0.24, moon: 0, moonX: 0.78, moonY: 0.16, stars: 0, darkness: 0, night: 0, mist: 0.2, rays: 0.4, light: 0.94, snow: 0, cloudSpeed: 1.2 },
      clouds: { n: 3, speed: [6, 12], alpha: 0.9, scale: [0.6, 0.95], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'leaf', layer: 'back', count: 7, size: [18, 26], alpha: [0.9, 1], sprite: 'leaf_a' },          // toffee leaves
        { kind: 'leaf', layer: 'back', count: 7, size: [18, 26], alpha: [0.9, 1], sprite: 'leaf_b' },
        { kind: 'pollen', layer: 'back', count: 3, size: [5, 8], alpha: [0.3, 0.5], sprite: 'pollen' }
      ] },
    { name: 'winter',
      amb: { windBase: 4, gusty: 6, sway: 0.12, sun: 0.5, sunSize: 1, sunX: 0.72, sunY: 0.18, moon: 0, moonX: 0.78, moonY: 0.16, stars: 0, darkness: 0, night: 0, mist: 0.4, rays: 0.15, light: 0.92, snow: 1, cloudSpeed: 0.6 },
      clouds: { n: 3, speed: [3, 6], alpha: 0.85, scale: [0.6, 0.95], sprites: ['cloud1', 'cloud2', 'cloud3'] },
      emitters: [
        { kind: 'snow', layer: 'back', count: 44, size: [7, 14], alpha: [0.75, 1], sprite: 'snow' },
        { kind: 'snow', layer: 'front', count: 8, size: [14, 20], alpha: [0.6, 0.9], sprite: 'snow' }
      ] }
  ];
  function parseTint(t) {
    if (!t) return null;
    var m = /rgba?\(([^)]+)\)/.exec(t)[1].split(',').map(parseFloat);
    return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1];
  }
  MOODS.forEach(function (m, i) {
    m.amb.skyTop = SKY[i].top; m.amb.skyBottom = SKY[i].bottom; m.amb.horizon = SKY[i].horizon; m.amb.tint = SKY[i].tint;
    m._top = hex(SKY[i].top); m._bot = hex(SKY[i].bottom); m._hor = hex(SKY[i].horizon); m._tint = parseTint(SKY[i].tint);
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
    this._fadeU = 1; this._from = null; this._flockT = 1.5; this._flockN = 0;
    this.rain = 0; this.rainbow = 0; this.wet = 0;
    this.ambient = {};
    this._makeStars();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS;
  Weather.SKY = SKY;
  Weather.CAP = HARD_CAP;
  Weather.AMBIENT_CAP = AMBIENT_CAP;
  Weather.FADE_TIME = FADE_TIME;
  Weather.SPRITES = ['leaf_a', 'leaf_b', 'petal_a', 'petal_b', 'pollen', 'snow', 'sparkle', 'star', 'puff', 'confetti_a', 'confetti_b'];
  Weather.NAMES = ['spring', 'summer', 'autumn', 'winter'];
  Weather.SEASONS = Weather.NAMES;
  Weather.CLOUD_SPRITES = ['cloud1', 'cloud2', 'cloud3'];

  var P = Weather.prototype;

  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.55, 1.5); };

  /** Old stars (kept for old renderers; ambient.stars is 0 in the daytime sky): fixed positions, each with its own twinkle. */
  P._makeStars = function () {
    var r = this.rng.fork('stars');
    this._starsF = [];
    for (var i = 0; i < STAR_N; i++) this._starsF.push({ fx: r.next(), fy: Math.pow(r.next(), 1.4) * 0.5, r: r.float(0.8, 2.2), ph: r.float(0, TAU), w: r.float(0.8, 2.4) });
    this._placeStars();
  };
  P._placeStars = function () {
    var W = this.width, H = this.height;
    this.stars = this._starsF.map(function (s) { return { x: s.fx * W, y: s.fy * H, r: s.r, a: 1, _s: s }; });
  };

  P.resize = function (W, H) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.hx !== undefined) { p.hx *= sx; p.hy *= sy; } }
    for (i = 0; i < this.clouds.length; i++) { this.clouds[i].x *= sx; this.clouds[i].y *= sy; }
    for (i = 0; i < this.birds.length; i++) { this.birds[i].x *= sx; this.birds[i].y *= sy; }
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
    this._flockT = MOODS[i].birds ? 1.0 : 5;
    this._ambient();
  };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a.skyTop) return null;
    var s = { top: hex(a.skyTop), bot: hex(a.skyBottom), hor: hex(a.horizon), tint: a._tint ? a._tint.slice() : null };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };

  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = u * u * (3 - 2 * u), a = this.ambient, k;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return toHex(L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])); }
    if (!f || u >= 1) {
      f = { top: m._top, bot: m._bot, hor: m._hor, tint: m._tint };
      for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]];
    }
    a.skyTop = C(f.top, m._top); a.skyBottom = C(f.bot, m._bot); a.horizon = C(f.hor, m._hor);
    var t0 = f.tint || (m._tint ? [m._tint[0], m._tint[1], m._tint[2], 0] : null), t1 = m._tint || (t0 ? [t0[0], t0[1], t0[2], 0] : null);
    if (t0 && t1) {
      var tt = [L(t0[0], t1[0]), L(t0[1], t1[1]), L(t0[2], t1[2]), L(t0[3], t1[3])];
      a._tint = tt;
      a.tint = tt[3] > 0.004 ? 'rgba(' + Math.round(tt[0]) + ',' + Math.round(tt[1]) + ',' + Math.round(tt[2]) + ',' + tt[3].toFixed(3) + ')' : null;
    } else { a._tint = null; a.tint = null; }
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); a[key] = a['_' + key]; }
    // wind (px/s): base + a slow breathing wander + gusts; always within ±40 (autumn gusts ≈ 25, the rest ≤ ≈ 12)
    var wander = 0.3 * Math.sin(this.time * 0.37) + 0.15 * Math.sin(this.time * 0.91 + 1.3);
    a.wind = clamp(a._windBase * (1 + wander) + a._gusty * this.gust, -40, 40);
    a.sway = clamp(a._sway + 0.3 * this.gust, 0, 1);
    a.darkness = clamp(a._darkness, 0, 0.45);
    a.gust = this.gust;
    a.mood = a.season = this.mood; a.name = Weather.NAMES[this.mood];
    a.rain = 0; a.rainbow = 0; a.wet = 0;
    delete a.gusty;
  };

  // ---------------------------------------------------------------- clouds
  P._fillClouds = function (spread) {
    var c = MOODS[this.mood].clouds, W = this.width, H = this.height, r = this.rng;
    var n = Math.max(1, Math.round(c.n * clamp(W / 1280, 0.7, 1.3)));
    for (var i = 0; i < n; i++) {
      var sc = r.float(c.scale[0], c.scale[1]);
      this.clouds.push({ sprite: r.pick(c.sprites), x: (i + r.float(0.15, 0.85)) / n * (W + 300 * sc) - 150 * sc,
        y: H * r.float(0.05, H > W ? 0.2 : 0.26), scale: sc, alpha: spread ? c.alpha : 0,
        _a: c.alpha, _v: r.float(c.speed[0], c.speed[1]), _fade: spread ? 1 : 0, _out: false });
    }
  };
  P._stepClouds = function (h) {
    var W = this.width, windK = 1 + 0.6 * this.gust;
    for (var i = this.clouds.length - 1; i >= 0; i--) {
      var c = this.clouds[i], half = 150 * c.scale;
      c._fade = clamp(c._fade + (c._out ? -h : h) / this.fadeTime, 0, 1);
      if (c._out && c._fade <= 0) { this.clouds.splice(i, 1); continue; }
      c.x += c._v * windK * h;
      if (c.x - half > W) c.x = -half;
      c.alpha = c._a * c._fade;
    }
  };

  // ---------------------------------------------------------------- birds (no season has them here) + (unused) stars
  P._stepBirds = function (h) {
    var W = this.width, H = this.height, r = this.rng, bm = this.mood;
    if (MOODS[bm].birds && this.ramp[bm] > 0.3) {
      this._flockT -= h;
      if (this._flockT <= 0) {
        this._flockT = r.float(5, 9);
        var n = r.int(3, 5), y0 = H * r.float(0.1, 0.3), s0 = r.float(18, 26), v = r.float(70, 100), id = this._flockN++;
        for (var i = 0; i < n; i++) {
          var row = Math.ceil(i / 2), side = i % 2 ? -1 : 1;          // a V: the leader first, then pairs behind it
          this.birds.push({ x: W + 40 + row * 1.6 * s0, y: y0 + side * row * 0.8 * s0, flap: r.next(), s: s0 * r.float(0.85, 1.1),
            alpha: 0, vx: -v, _fh: r.float(2.6, 3.4), _ph: r.float(0, TAU), flock: id });
        }
      }
    }
    for (var j = this.birds.length - 1; j >= 0; j--) {
      var b = this.birds[j];
      b.x += b.vx * h; b.y += 6 * Math.sin(this.time * 1.3 + b._ph) * h;
      b.flap = (b.flap + b._fh * h) % 1;
      b.alpha = clamp(this.ramp[bm], 0, 1) * 0.85;
      if (b.x < -60 || this.ramp[bm] <= 0) this.birds.splice(j, 1);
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
      case 'leaf':
        // fallers from the orchard: start anywhere (instant) or just above the top edge
        p.ph = r.float(0, TAU); p.w = r.float(0.6, 1.4); p.spin = r.float(-1.5, 1.5); p.fall = r.float(30, 48);
        p.x = r.float(-0.05, 1.05) * W;
        p.y = anywhere ? r.float(-0.05, 1) * (gY + 40) : -r.float(10, 60);
        p.fade = 1;
        break;
      case 'sparkle':
        p.x = r.float(0.04, 0.96) * W; p.y = r.float(0.3, 0.95) * gY;
        p.life = r.float(1, 2); p.age = anywhere ? r.float(0, p.life) : 0;
        p.vx = r.float(-4, 4); p.vy = r.float(-4, 2); p.fade = 1; p.rotV = r.float(-1, 1);
        break;
      case 'pollen':
        // sugar sparkles: slow glinting motes drifting up and sideways
        p.x = r.float(0, 1) * W; p.y = anywhere ? r.float(0.15, 1) * gY : gY + r.float(0, 30);
        p.ph = r.float(0, TAU); p.rise = r.float(6, 14); p.fade = anywhere ? 1 : 0;
        break;
      case 'dragonfly':
        // darts between hover points: hover 0.6–1.6 s, then a quick dash (0.25–0.4 s) to a new point
        p.x = p.hx = r.float(0.1, 0.9) * W; p.y = p.hy = r.float(0.3, 0.75) * gY;
        p.x0 = p.x; p.y0 = p.y; p.dashT = -1; p.hoverT = r.float(0.4, 1.4); p.ph = r.float(0, TAU); p.fade = 1;
        break;
      case 'petal':
        // blossom petals: slower fallers than leaves, a wide flutter
        p.ph = r.float(0, TAU); p.w = r.float(0.6, 1.2); p.spin = r.float(-1.2, 1.2); p.fall = r.float(20, 32);
        p.x = r.float(-0.05, 1.05) * W;
        p.y = anywhere ? r.float(-0.05, 1) * (gY + 40) : -r.float(10, 60);
        p.fade = 1;
        break;
      case 'snow':
        // flakes: terminal fall 26–48 px/s (front flakes faster: nearer), a gentle sway, drift with the wind
        p.ph = r.float(0, TAU); p.w = r.float(0.5, 1.1); p.spin = r.float(-0.5, 0.5);
        p.fall = em.layer === 'front' ? r.float(48, 64) : r.float(26, 46); p.sway = r.float(6, 14);
        p.x = r.float(-0.05, 1.05) * W;
        p.y = anywhere ? r.float(-0.05, 1) * (gY + 60) : -r.float(10, 40);
        p.fade = 1;
        break;
      case 'glint':
        // a sun glint twinkling in the bright air (upper 70 % of the scene)
        p.x = r.float(0.04, 0.96) * W; p.y = r.float(0.08, 0.7) * gY;
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-1, 1); p.fade = 1;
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
    var kind = o.kind || 'confetti', n = o.n || (kind === 'petals' ? 18 : kind === 'dust' ? 8 : 24), r = this.rng;
    for (var i = 0; i < n && this.particles.length < HARD_CAP; i++) {
      var p = { sprite: 'confetti_a', x: x, y: y, size: 14, rot: r.float(0, TAU), flipX: 1, alpha: 1, layer: 'front', kind: kind,
        mood: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, depth: 1, color: o.color || null };
      if (kind === 'confetti') {
        p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18);
        var ang = r.float(-Math.PI * 0.95, -Math.PI * 0.05), sp = r.float(220, 560);
        p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp; p.rotV = r.float(-10, 10); p.tumbleW = r.float(6, 14); p.life = r.float(1.4, 2.2);
      } else if (kind === 'petals') {
        // blossom petals let go: a gentle pop, then they flutter down (terminal speed + sideways sway)
        p.sprite = r.chance(0.5) ? 'petal_a' : 'petal_b'; p.size = r.float(14, 22);
        p.x = x + r.float(-0.5, 0.5) * (o.w || 300); p.vx = r.float(-40, 40); p.vy = r.float(-120, -30);
        p.ph = r.float(0, TAU); p.w = r.float(0.7, 1.3); p.spin = r.float(-2, 2); p.fall = r.float(40, 70); p.life = r.float(2.6, 3.6);
      } else if (kind === 'dust') {
        // a landing card's icing-sugar puff: white-cream puffs from under the card, spreading sideways along the shelf,
        // lifting a little, fading fast
        p.sprite = 'puff'; p.kind = 'puff'; p.size = r.float(14, 24); p.layer = 'front'; p.a0 = 0.85; p.color = o.color || '#FFF8EE';
        var side = i % 2 ? 1 : -1; p.x = x + side * r.float(0.05, 0.3) * (o.w || 60); p.y = y + r.float(-4, 2);
        p.vx = side * r.float(30, 90); p.vy = r.float(-28, -6); p.life = r.float(0.45, 0.75); p.rotV = r.float(-1.5, 1.5);
      } else if (kind === 'puff') {
        p.sprite = 'puff'; p.size = r.float(18, 28); p.layer = 'back';
        var a2 = r.float(-Math.PI, 0); p.vx = Math.cos(a2) * r.float(30, 80); p.vy = Math.sin(a2) * r.float(10, 40); p.life = r.float(0.45, 0.7); p.rotV = r.float(-2, 2);
      } else {
        p.sprite = 'sparkle'; p.size = r.float(12, 20); p.kind = 'sparkle'; p.life = r.float(0.5, 0.9);
        var a3 = r.float(0, TAU), s3 = r.float(60, 200); p.vx = Math.cos(a3) * s3; p.vy = Math.sin(a3) * s3; p.rotV = r.float(-3, 3); p.burst = true;
      }
      p.s0 = p.size;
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
    this._stepBirds(h);
    this._stepStars();
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };

  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };

  P._stepP = function (p, h) {
    var W = this.width, H = this.height, gY = this.groundY, a = this.ambient, r = this.rng, u;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'leaf': {
        // terminal-speed fall + sideways flutter + wind drift; tumbling (flipX = a 3-D turn)
        // toffee leaves: a gust blows them sideways (+90 px/s at full autumn gust) and lifts them a little
        p.vx = a.wind * 1.4 + 90 * this.gust * (a._gusty / 16) + 30 * Math.cos(p.ph + p.age * p.w * 2.2);
        p.vy = p.fall - 50 * this.gust + 16 * Math.sin(p.ph + p.age * 3.1);
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * 2.5 * h;
        p.flipX = Math.cos(p.ph + p.age * 3.4);
        p.alpha = p.a0 * p.fade;
        if (p.y > gY + 60 || p.x > W + 60 || p.x < -60) {
          if (p.dying || this.mood !== p.mood) { this._respawn(p); return; }
          // re-enter from the top (or from the upwind edge during a strong gust)
          if (this.gust > 0.5 && a.wind > 12 && r.chance(0.5)) { p.x = -r.float(10, 40); p.y = r.float(0, 0.6) * gY; }
          else { p.y = -r.float(10, 50); p.x = r.float(-0.05, 1.05) * W; }
          p.age = 0;
        }
        break;
      }
      case 'petal': {
        p.vx = a.wind * 1.1 + 34 * Math.cos(p.ph + p.age * p.w * 2.0);
        p.vy = p.fall - 25 * this.gust + 12 * Math.sin(p.ph + p.age * 2.7);
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot += p.spin * 2 * h;
        p.flipX = Math.cos(p.ph + p.age * 2.6);
        p.alpha = p.a0 * p.fade;
        if (p.y > gY + 60 || p.x > W + 60 || p.x < -60) {
          if (p.dying || this.mood !== p.mood) { this._respawn(p); return; }
          p.y = -r.float(10, 50); p.x = r.float(-0.05, 1.05) * W; p.age = 0;
        }
        break;
      }
      case 'snow': {
        p.vx = a.wind * 0.8 + p.sway * Math.cos(p.ph + p.age * p.w * 2);
        p.vy = p.fall;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h;
        p.alpha = p.a0 * p.fade;
        if (p.y > (p.layer === 'front' ? this.height + 20 : gY + 70) || p.x > W + 40 || p.x < -40) {
          if (p.dying || this.mood !== p.mood) { this._respawn(p); return; }
          p.y = -r.float(10, 40); p.x = r.float(-0.05, 1.05) * W; p.age = 0;
        }
        break;
      }
      case 'glint': {
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += p.rotV * h;
        p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u));
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'pollen': {
        p.vx = 0.5 * a.wind + 10 * Math.sin(p.ph + p.age * 0.7); p.vy = -p.rise + 5 * Math.cos(p.ph + p.age * 0.9);
        p.x += p.vx * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * (0.75 + 0.25 * Math.sin(p.ph + p.age * 2));
        if (p.y < 0.08 * gY || p.x < -30 || p.x > W + 30) { this._respawn(p); return; }
        break;
      }
      case 'dragonfly': {
        if (p.dashT >= 0) {
          p.dashT += h; u = clamp(p.dashT / p.dashD, 0, 1);
          var s = u * u * (3 - 2 * u);
          p.hx = p.x0 + (p.x1 - p.x0) * s; p.hy = p.y0 + (p.y1 - p.y0) * s;
          if (u >= 1) { p.dashT = -1; p.hoverT = r.float(0.6, 1.6); }
        } else {
          p.hoverT -= h;
          if (p.hoverT <= 0) {
            if (p.dying || this.mood !== p.mood) { this._respawn(p); return; }
            p.x0 = p.hx; p.y0 = p.hy; p.dashT = 0; p.dashD = r.float(0.25, 0.4);
            p.x1 = clamp(p.hx + r.float(-260, 260), 0.05 * W, 0.95 * W); p.y1 = clamp(p.hy + r.float(-90, 90), 0.25 * gY, 0.85 * gY);
          }
        }
        // hovering jitter (wings): a few px at 7 Hz
        p.x = p.hx + 3 * Math.sin(p.age * 44 + p.ph); p.y = p.hy + 2 * Math.cos(p.age * 37 + p.ph);
        p.rot = p.dashT >= 0 ? Math.atan2(p.y1 - p.y0, p.x1 - p.x0) : 0;
        p.alpha = p.a0 * p.fade;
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
      case 'petals': {
        u = p.age / p.life;
        if (u >= 1 || p.y > gY + 40) { this._kill(p); return; }
        // the pop decays (drag), then a flutter at terminal speed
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
        p.vx *= Math.pow(0.1, h); p.vy = p.vy * Math.pow(0.1, h) - 20 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.7 + 0.8 * u); p.alpha = 0.7 * p.a0 * (1 - u);
        break;
    }
  };

  SC.Weather = Weather;
})(window.SC = window.SC || {});
