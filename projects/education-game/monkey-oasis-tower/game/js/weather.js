/* Mimo's Oasis Tower — OT.Weather (headless, deterministic TIME OF DAY at the desert oasis; DESIGN §3, §5.3). Node-safe (no DOM).
 * Moods: 0 morning, 1 noon, 2 sunset, 3 night (time-of-day logic from ../giraffe-jungle-tower, API + particle fields kept
 * from Pip's Reef Tower so render / main keep working).
 *
 *   const wx = new OT.Weather({ width, height, seed, groundY });
 *   wx.resize(W, H);  wx.groundY = layout.groundY;       // fireflies / dew stay above the ground line (default 0.92·H)
 *   wx.mimo = { x, y } | null                            // (optional, unused — kept for main)
 *   wx.surfaceY                                          // (unused — kept for main; harmless)
 *   wx.setWeather(i, { instant })  ≡  wx.setMood(i, { instant })   // 0 morning, 1 noon, 2 sunset, 3 night (2.5 s crossfade)
 *   wx.setWind(v)                    // the desert-breeze surprise: main passes world.wind (−1 … 1, signed) every frame; the
 *                                    // ambient wind is calm (≤ 0.05) otherwise. Sand wisps stream along the ground and palm
 *                                    // leaflets + petals blow sideways with it.
 *   wx.setNight(on, { instant })     // optional starry finale whatever the time of day (stars + fireflies, darker sky)
 *   wx.update(dt);                   // fixed 1/60 s steps
 *   wx.party(on = true)              // session-end party: a stream of petal confetti + sparkles (until party(false))
 *   wx.burst(x, y, { kind, n, tint })   // one-shot effects (same cap), SCREEN px. kind:
 *       'confetti' | 'sprinkles' (petal confetti swirling out + falling: confetti_a / confetti_b / petal, tinted)
 *       | 'puff' (pale sand puff) | 'dust' (sand grains) | 'sand' (= puff + dust: a block landing; 'hay' = old alias) | 'sparkle' | 'stars'
 *       | 'petals' | 'leaves' | 'butterflies' (a few butterflies flutter up and away)
 *   wx.night                         // 0..1 how much night is showing (the night mood's ramp, or the starry finale)
 *   wx.particles[] { kind, x, y, rot, s, a, tint?, layer, flipX?, flap?, glow? }  SCREEN px (centre)
 *       kind = asset name: game/assets/default/particles/<kind>.svg (32×32) — sparkle, dew (morning glint), pollen (= a sand
 *       glint; gold-tinted at sunset = golden motes), petal (cactus-flower petal), leaf (palm leaflet), fluff (= a sand wisp),
 *       firefly (glowing dot), puff (sand puff), dust (sand grain), confetti_a, confetti_b (white: tint them), pstar
 *       (= particles/star.svg), butterfly (pastel). Draw s px wide, rotated rot, globalAlpha a; tint = CSS
 *       colour or null; flipX true → mirror. flap 0..1 (butterflies): squash the width by 0.35 + 0.65·flap (wing beat).
 *       glow 0..1 (fireflies, golden motes): an extra soft additive halo of ≈ 3·s.
 *       layer 'sky' = the night stars (draw right after the sky gradient, BEFORE the far hills), 'back' = behind the tower and
 *       Mimo, 'front' = over everything but the UI.
 *   wx.clouds[]    { kind: 'a'|'b'|'c', x, y, s, alpha }  SCREEN px (centre); env/cloud_<kind>.svg drawn 320·s wide, tinted
 *                  ambient.cloudTint (multiply / source-atop) when not null.
 *   wx.ambient     { skyTop, skyBottom, skyMid (hex), tint (rgba string | null: a light scenery tint), dark 0..0.30 (= darkness:
 *                    the scenery veil at night — never over the crates, Mimo or the bubble), sun 0..1, sunX, sunY (0..1 of the
 *                    screen: morning low-left, noon high, sunset low-right), sunTint (hex: noon white-gold … sunset orange),
 *                    moon 0..1, moonX, moonY, stars 0..1, windowGlow 0..1 (clay-house windows + the lantern: sunset + night),
 *                    cloudTint (hex | null), wind 0..1 (|breeze| + a tiny calm wander ≤ 0.05; main → world.setBreeze), windDir ±1,
 *                    gust 0..1, rain 0, rainbow 0, cloudSpeed px/s, mood 'morning'|'noon'|'sunset'|'night', moodIndex 0..3,
 *                    env (= mood: env/<far|mid|ground>_<env>.svg), envFrom, envMix 0..1 (crossfade from envFrom to env) }
 */
(function (OT) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 80, REF_AREA = 1280 * 720, FADE_TIME = 2.5;
  var NAMES = ['morning', 'noon', 'sunset', 'night'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }

  // ---- sky per time of day (DESIGN §3)
  var SKY = [
    { top: '#AEDCF2', bottom: '#FCE9D2', tint: [255, 236, 214, 0.05], sun: '#FFE7B0', cloud: '#FFF1E6' },   // morning: soft peach dawn
    { top: '#8CCBF0', bottom: '#E9F6FA', tint: [255, 250, 230, 0.0], sun: '#FFF4C8', cloud: null },         // noon
    { top: '#F5A47C', bottom: '#FCE0A8', tint: [255, 190, 140, 0.10], sun: '#FFB27A', cloud: '#FFD8C2' },   // sunset (paler than answer orange)
    { top: '#1E2A52', bottom: '#4A5A8C', tint: [40, 52, 110, 0.08], sun: '#FFF4C8', cloud: '#7E8AB8' }      // night (+ dark 0.26)
  ];
  var NUM_KEYS = ['sun', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'dark', 'stars', 'windowGlow', 'cloudSpeed'];
  var GLINT = ['#FFFBE6', '#FFFFFF', '#EAF8FF'];
  var PETAL = ['#F6C2B0', '#FBE3B8', '#F7D3C6', '#FFFFFF'];          // pale peach-pink cactus-flower petals / cream (never an answer colour)
  var LEAF = ['#9DB77E', '#7F9A64', '#B3C792', '#C9C98E'];            // palm leaflets: muted sage-olive (DESIGN §3)
  var SANDG = ['#FFF6DE', '#FFFFFF', '#FBE9C0'];                        // sand glints (warm white)
  var WISP = ['#F0DFBA', '#E3CB98', '#F6E8CB'];                         // sand wisps / puffs (DESIGN §3 dune colours)
  var BUTTERFLY = ['#F7C6D0', '#FFE3A3', '#CFE3F7', '#E3D4F5', '#FFFFFF'];
  var GOLD = ['#FFE29A', '#FFD27A', '#FFEFC2'];
  var FIREFLY = ['#F2FF9E', '#FFF3A0', '#D8FFA8'];
  var CONFETTI = ['#F7A8B8', '#FFD98A', '#A8D8F0', '#B8E3B0', '#FFC2A0', '#D9C2F0', '#FFFFFF'];   // soft pastel petals

  var MOODS = [
    { name: 'morning', amb: { sun: 0.85, sunX: 0.18, sunY: 0.26, moon: 0, moonX: 0.8, moonY: 0.12, dark: 0, stars: 0, windowGlow: 0, cloudSpeed: 7 },
      clouds: 3, emitters: [
        { mode: 'glint', kind: 'dew', layer: 'back', count: 12, s: [8, 14], a: [0.55, 0.9], low: true },
        { mode: 'flutter', kind: 'butterfly', layer: 'front', count: 3, s: [16, 22], a: [0.85, 1] }
      ] },
    { name: 'noon', amb: { sun: 1, sunX: 0.55, sunY: 0.07, moon: 0, moonX: 0.8, moonY: 0.12, dark: 0, stars: 0, windowGlow: 0, cloudSpeed: 9 },
      clouds: 4, emitters: [
        { mode: 'glint', kind: 'pollen', layer: 'back', count: 14, s: [7, 12], a: [0.6, 0.95], low: true, sand: true },
        { mode: 'flutter', kind: 'butterfly', layer: 'front', count: 4, s: [16, 22], a: [0.85, 1] },
        { mode: 'fall', kind: 'leaf', layer: 'front', count: 4, s: [14, 20], a: [0.8, 1], fall: [26, 42] }
      ] },
    { name: 'sunset', amb: { sun: 0.8, sunX: 0.84, sunY: 0.3, moon: 0.1, moonX: 0.16, moonY: 0.14, dark: 0.06, stars: 0, windowGlow: 0.7, cloudSpeed: 6 },
      clouds: 3, emitters: [
        { mode: 'wisp', kind: 'fluff', layer: 'front', count: 8, s: [18, 28], a: [0.45, 0.75] },
        { mode: 'drift', kind: 'pollen', layer: 'back', count: 10, s: [6, 10], a: [0.45, 0.8], vy: [-6, 6], sway: 10, gold: true }
      ] },
    { name: 'night', amb: { sun: 0, sunX: 0.84, sunY: 0.34, moon: 1, moonX: 0.78, moonY: 0.12, dark: 0.26, stars: 1, windowGlow: 1, cloudSpeed: 4 },
      clouds: 2, emitters: [
        { mode: 'twinkle', kind: 'pstar', layer: 'sky', count: 26, s: [6, 13], a: [0.6, 1] },
        { mode: 'firefly', kind: 'firefly', layer: 'front', count: 12, s: [10, 15], a: [0.7, 1] },
        { mode: 'firefly', kind: 'firefly', layer: 'back', count: 8, s: [7, 11], a: [0.5, 0.8] }
      ] }
  ];
  MOODS.forEach(function (m, i) { m._top = hex(SKY[i].top); m._bot = hex(SKY[i].bottom); m._tint = SKY[i].tint; m._sun = hex(SKY[i].sun); });
  var NIGHT_EMIT = MOODS[3].emitters;   // the starry finale (setNight)
  var N_CLOUDS = 6;

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || 0.92 * this.height;
    this.surfaceY = opts.surfaceY || 40; this.mimo = null;
    this.rng = new OT.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this.gust = 0; this._windIn = 0; this._wind = 0;
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.night = 0; this._nightT = 0; this._nightOn = 0;
    this.partyOn = false; this._partyAcc = 0;
    this.ambient = {};
    this._makeClouds();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.SKY = SKY; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME; Weather.NAMES = NAMES;
  Weather.KINDS = ['sparkle', 'dew', 'pollen', 'petal', 'leaf', 'fluff', 'firefly', 'puff', 'dust', 'confetti_a', 'confetti_b', 'pstar', 'butterfly'];
  Weather.CLOUD_KINDS = ['a', 'b', 'c'];

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.5); };

  P._makeClouds = function () {   // fixed cloud slots in the upper sky; they drift slowly and wrap
    var r = new OT.RNG((this.rng.seed ^ 0x2545f491) >>> 0), W = this.width, H = this.height;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      var far = i % 2;
      this.clouds.push({ kind: ['a', 'b', 'c'][i % 3], x: (i + r.float(0, 1)) / N_CLOUDS * W * 1.2 - 0.1 * W, y: r.float(0.05, far ? 0.16 : 0.26) * H,
        s: (far ? 0.5 : 0.72) * r.float(0.85, 1.2), alpha: 0, _a: far ? 0.75 : 0.92, _v: r.float(0.7, 1.3) * (far ? 0.6 : 1), _on: 0, idx: i });
    }
  };

  P.resize = function (W, H) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) { var q = this.particles[i]; q.x *= sx; q.y *= sy; if (q._tx !== undefined) { q._tx *= sx; q._ty *= sy; } }
    for (i = 0; i < this.clouds.length; i++) { this.clouds[i].x *= sx; this.clouds[i].y *= sy; }
    this.groundY *= sy; if (this.mimo) { this.mimo.x *= sx; this.mimo.y *= sy; }
    this.width = W; this.height = H;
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
      this.particles.length = 0;
      for (var q = 0; q < this.clouds.length; q++) this.clouds[q]._on = q < MOODS[i].clouds ? 1 : 0;
      this._populate(true);
    } else this._fadeU = 0;
    this._ambient();
  };
  P.setMood = P.setWeather;
  /** The farm-breeze surprise (main: weather.setWind(world.wind) each frame; −1 … 1, sign = direction). */
  P.setWind = function (v) { this._windIn = clamp(+v || 0, -1, 1); };
  P.setNight = function (on, opts) { this._nightT = on ? 1 : 0; if (opts && opts.instant) this._nightOn = this._nightT; this._ambient(); };
  /** The session-end party: petal confetti drifting across + sparkles while on. */
  P.party = function (on) {
    this.partyOn = on !== false;
    if (this.partyOn) for (var i = 0; i < 4; i++) this.burst(this.width * (0.2 + 0.2 * i), this.height * 0.35, { kind: 'sparkle', n: 6 });
  };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), bot: a._bot.slice(), tint: a._tint.slice(), sunC: a._sunC.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };

  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = u * u * (3 - 2 * u), a = this.ambient, k;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    if (!f || u >= 1) {
      f = { top: m._top, bot: m._bot, tint: m._tint, sunC: m._sun };
      for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]];
    }
    a._top = C(f.top, m._top); a._bot = C(f.bot, m._bot); a._sunC = C(f.sunC, m._sun);
    a._tint = [L(f.tint[0], m._tint[0]), L(f.tint[1], m._tint[1]), L(f.tint[2], m._tint[2]), L(f.tint[3], m._tint[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); }
    // the starry finale pulls any sky towards the night sky
    var nt = this._nightOn, top = a._top, bot = a._bot, NT = MOODS[3]._top, NB = MOODS[3]._bot;
    if (nt > 0) { top = top.map(function (c, j) { return c + (NT[j] - c) * nt; }); bot = bot.map(function (c, j) { return c + (NB[j] - c) * nt; }); }
    a.skyTop = toHex(top); a.skyBottom = toHex(bot); a.skyMid = toHex([(top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, (top[2] + bot[2]) / 2]);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    a.sun = a._sun * (1 - nt); a.sunX = a._sunX; a.sunY = a._sunY; a.sunTint = toHex(a._sunC);
    a.moon = Math.max(a._moon, nt); a.moonX = a._moonX; a.moonY = a._moonY;
    a.stars = clamp(Math.max(a._stars, nt), 0, 1);
    a.dark = a.darkness = clamp(Math.max(a._dark, 0.26 * nt), 0, 0.3);
    a.windowGlow = clamp(Math.max(a._windowGlow, nt), 0, 1);
    a.cloudTint = this.mood === 1 && s >= 1 && !nt ? null : toHex(C(hex(SKY[this._fromMood].cloud || '#FFFFFF'), hex(SKY[this.mood].cloud || '#FFFFFF')));
    var wander = 0.025 + 0.015 * Math.sin(this.time * 0.37) + 0.01 * Math.sin(this.time * 0.91 + 1.3);
    a.wind = clamp(Math.abs(this._wind) + wander, 0, 1); a.windDir = this._wind < 0 ? -1 : 1;
    a.gust = this.gust = clamp(Math.abs(this._wind), 0, 1);
    a.rain = 0; a.rainbow = 0; a.cloudSpeed = a._cloudSpeed;
    a.moodIndex = this.mood; a.mood = NAMES[this.mood];
    a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
    this.night = clamp(Math.max(this.ramp[3], nt), 0, 1);
  };

  // ---------------------------------------------------------------- particles
  P._emitters = function (m) { return m === 4 ? NIGHT_EMIT : MOODS[m].emitters; };
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, m, e;
    for (m = 0; m < 5; m++) {
      out[m] = [];
      var ramp = m < 4 ? this.ramp[m] * (m === 3 ? 1 : 1 - 0.7 * this._nightOn) : this._nightOn * (1 - this.ramp[3]);
      var em = this._emitters(m);
      for (e = 0; e < em.length; e++) { var t = em[e].count * k * ramp; out[m][e] = t; sum += t; }
    }
    var f = sum > AMBIENT_CAP ? AMBIENT_CAP / sum : 1;
    for (m = 0; m < 5; m++) for (e = 0; e < out[m].length; e++) out[m][e] = Math.floor(out[m][e] * f + 1e-9);
    return out;
  };

  P._populate = function (anywhere) {
    var tg = this._targets(), counts = [], i, m, e;
    for (m = 0; m < 5; m++) { counts[m] = []; for (e = 0; e < tg[m].length; e++) counts[m][e] = 0; }
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p._em >= 0 && !p._dying) counts[p._mood][p._em]++; }
    for (m = 0; m < 5; m++) for (e = 0; e < tg[m].length; e++) {
      var have = counts[m][e], want = tg[m][e];
      var spawnN = anywhere ? want - have : Math.min(2, want - have);
      for (i = 0; i < spawnN && this.particles.length < HARD_CAP; i++) this._spawn(m, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) {
          var q = this.particles[i];
          if (q._mood === m && q._em === e && !q._dying) { q._dying = true; extra--; }
        }
      }
    }
  };
  P._live = function (m) { return m === 4 ? this._nightOn > 0 : m === this.mood; };

  P._spawn = function (m, e, anywhere) {
    var em = this._emitters(m)[e], r = this.rng, W = this.width, H = this.height, gy = this.groundY;
    var p = { kind: em.kind, x: r.float(0.02, 0.98) * W, y: anywhere ? r.float(0.08, 0.9) * H : -20, rot: r.float(0, TAU), s: r.float(em.s[0], em.s[1]),
      a: 0, tint: null, layer: em.layer, _mode: em.mode, _mood: m, _em: e, _a0: r.float(em.a[0], em.a[1]), _fade: anywhere ? 1 : 0, _dying: false,
      _age: 0, vx: 0, vy: 0, _ph: r.float(0, TAU), _s0: 0 };
    p._s0 = p.s;
    switch (em.mode) {
      case 'glint':     // morning dew sparkling low over the grass (or sparkles), then respawns elsewhere
        p._life = r.float(1.0, 2.2); p._age = anywhere ? r.float(0, p._life) : 0; p._fade = 1;
        p.y = em.low ? r.float(gy - 0.3 * H, gy) : r.float(0.08, 0.55) * H; p._rv = r.float(-1, 1); p.tint = r.pick(em.sand ? SANDG : GLINT);
        break;
      case 'drift':     // pollen / golden motes / dandelion fluff: slow wander (fluff rises), carried by the breeze
        p.vy = r.float(em.vy[0], em.vy[1]); p._sway = em.sway * r.float(0.6, 1.3); p._sw = r.float(0.4, 1.0); p._spin = r.float(-0.6, 0.6);
        if (em.kind === 'pollen') { p.tint = em.gold ? r.pick(GOLD) : null; p.glow = em.gold ? 0.5 : 0.2; }
        p._fade = 1;
        if (!anywhere) { p.y = p.vy < 0 ? r.float(0.6, 0.9) * H : r.float(0.1, 0.8) * H; p._fade = 0; }
        break;
      case 'flutter':   // butterflies: a wandering path with a quick wing beat
        p.y = r.float(0.3, 0.8) * H; p._tx = r.float(0.08, 0.92) * W; p._ty = r.float(0.3, 0.82) * H; p._re = r.float(1.2, 2.6);
        p.tint = r.pick(BUTTERFLY); p.rot = 0; p._fw = r.float(9, 13); p.flap = 1; p.flipX = false;
        if (!anywhere) { p.x = r.chance(0.5) ? -20 : W + 20; }
        break;
      case 'wisp':      // sand wisps: drift slowly along the sand, low over the ground, stretching and fading (sunset)
        p.y = r.float(gy - 0.16 * H, gy - 6); p.vx = r.float(14, 30); p._sw = r.float(0.5, 1.1); p._life = r.float(3, 6);
        p._age = anywhere ? r.float(0, p._life) : 0; p._fade = 1; p.tint = r.pick(WISP); p.rot = r.float(-0.2, 0.2);
        break;
      case 'fall':      // palm leaflets twirling down (noon), pushed sideways by the breeze
        p.vy = r.float(em.fall[0], em.fall[1]); p._sway = 30 * r.float(0.6, 1.2); p._sw = r.float(0.8, 1.6); p._spin = 2 * r.float(-1, 1);
        p._flipW = r.float(2, 5); p.tint = r.pick(LEAF);
        break;
      case 'twinkle':   // stars, fixed in the upper sky
        p.y = r.float(0.03, 0.42) * H; p._tw = r.float(1.2, 3.2); p.rot = 0;
        break;
      case 'firefly':   // rise slowly from the grass, wander, blink with a glow
        p.y = anywhere ? r.float(0.35, 0.95) * gy : r.float(gy - 40, gy); p._tx = r.float(0.05, 0.95) * W; p._ty = r.float(0.3, 0.9) * gy;
        p._re = r.float(1.5, 3.5); p.tint = r.pick(FIREFLY); p._bw = r.float(1.2, 2.4); p.rot = 0; p.glow = 1;
        break;
    }
    this.particles.push(p);
    return p;
  };

  function oneShot(kind, x, y, tint) {
    return { kind: kind, x: x, y: y, rot: 0, s: 14, a: 1, tint: tint || null, layer: 'front', _mode: 'shot', _mood: -1, _em: -1, _a0: 1, _fade: 1,
      _dying: false, _age: 0, vx: 0, vy: 0, _ph: 0, _s0: 14, _life: 1, _g: 0, _drag: 0.3, _rv: 0, _grow: 0 };
  }
  /** One-shot effect particles in SCREEN px (count toward the hard cap). tint = CSS colour or null. */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti', n = o.n || 20, r = this.rng, i;
    if (kind === 'sand' || kind === 'hay') { this.burst(x, y, { kind: 'puff', n: Math.ceil(n / 2), tint: o.tint }); this.burst(x, y, { kind: 'dust', n: Math.ceil(n / 2), tint: o.tint }); return; }
    if (kind === 'rustle') kind = 'leaves';
    for (i = 0; i < n && this.particles.length < HARD_CAP; i++) {
      var p, a, sp;
      switch (kind) {
        case 'confetti': case 'sprinkles': {   // pastel petal confetti bursting up and fluttering down
          var u = r.next(), pk = u < 0.4 ? 'petal' : u < 0.7 ? 'confetti_a' : 'confetti_b';
          p = oneShot(pk, x, y, o.tint || r.pick(pk === 'petal' ? PETAL : CONFETTI));
          p.s = r.float(10, 17);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(kind === 'sprinkles' ? 200 : 160, kind === 'sprinkles' ? 480 : 420);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p._rv = r.float(-8, 8); p._tumble = r.float(5, 12);
          p._life = r.float(1.4, 2.2); p._g = 520; p._drag = 0.3; p._mode = 'confetti';
          break;
        }
        case 'puff': case 'dust':   // sand: a pale sand puff spreading along the ground / sand grains flicked up, settling
          p = oneShot(kind, x + r.float(-10, 10), y, o.tint || r.pick(WISP)); p.layer = 'back'; p.rot = r.float(0, TAU);
          if (kind === 'puff') {
            p.s = r.float(18, 30); a = r.float(Math.PI * 1.05, Math.PI * 1.95); sp = r.float(40, 120);
            p.vx = Math.cos(a) * sp * 1.5; p.vy = Math.sin(a) * sp * 0.45; p._life = r.float(0.5, 0.9); p._g = -12; p._drag = 0.08; p._grow = 1.0; p._a0 = 0.7;
          } else {
            p.s = r.float(7, 11); a = r.float(-Math.PI * 0.9, -Math.PI * 0.1); sp = r.float(120, 300);
            p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p._life = r.float(0.5, 0.9); p._g = 1400; p._drag = 0.4; p._rv = r.float(-9, 9); p._a0 = 0.95;
          }
          break;
        case 'petals': case 'leaves':
          p = oneShot(kind === 'petals' ? 'petal' : 'leaf', x, y, o.tint || r.pick(kind === 'petals' ? PETAL : LEAF)); p.s = r.float(10, 18);
          a = r.float(-Math.PI * 0.9, -Math.PI * 0.1); sp = r.float(90, 240);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p._rv = r.float(-6, 6); p._life = r.float(0.9, 1.4); p._g = 380; p._drag = 0.25; p._tumble = r.float(3, 6); p._mode = 'confetti';
          break;
        case 'butterflies':
          p = oneShot('butterfly', x + r.float(-20, 20), y + r.float(-10, 10), o.tint || r.pick(BUTTERFLY)); p.s = r.float(16, 22);
          p.vx = r.float(-60, 60); p.vy = -r.float(50, 110); p._life = r.float(1.4, 2.0); p._mode = 'bfly'; p._fw = r.float(9, 13); p.flap = 1;
          break;
        default: {   // 'sparkle' | 'stars'
          p = oneShot(kind === 'stars' ? 'pstar' : 'sparkle', x, y, o.tint || (kind === 'stars' ? '#FFD54A' : null));
          p.s = r.float(12, 22); p._life = r.float(0.6, 1.1);
          a = r.float(0, TAU); sp = r.float(80, 240); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - (kind === 'stars' ? 120 : 0);
          p._rv = r.float(-3, 3); p._g = kind === 'stars' ? 420 : 0; p._drag = 0.08; p._mode = 'spark';
        }
      }
      p._s0 = p.s;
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
    var k, W = this.width, ft = this.fadeTime;
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / ft, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / ft);
    if (this._nightOn !== this._nightT) this._nightOn = this._nightT > this._nightOn ? Math.min(this._nightT, this._nightOn + h / ft) : Math.max(this._nightT, this._nightOn - h / ft);
    this._wind += (this._windIn - this._wind) * Math.min(1, h / 0.4);   // the breeze rises / dies down smoothly
    this._ambient();
    var a = this.ambient, wv = a.wind * a.windDir;
    for (k = 0; k < this.clouds.length; k++) {
      var c = this.clouds[k], half = 160 * c.s, on = c.idx < MOODS[this.mood].clouds;
      c.x += (a.cloudSpeed * c._v + wv * 30) * h;
      if (c.x - half > W) c.x = -half; else if (c.x + half < 0) c.x = W + half;
      c._on = clamp(c._on + (on ? h : -h) / (ft / 2), 0, 1);
      c.alpha = c._a * c._on * (1 - 0.5 * a.dark);
    }
    if (this.partyOn) {   // petal confetti drifting down across the screen + sparkles
      this._partyAcc += h * 30;
      while (this._partyAcc >= 1) {
        this._partyAcc -= 1;
        if (this.particles.length >= HARD_CAP) break;
        var r = this.rng, pk = r.chance(0.5) ? 'petal' : r.chance(0.5) ? 'confetti_a' : 'confetti_b';
        var p = oneShot(pk, r.float(-0.05, 1.05) * W, -16, r.pick(pk === 'petal' ? PETAL : CONFETTI));
        p.s = r.float(10, 17); p.vx = r.float(-40, 40); p.vy = r.float(40, 120); p._rv = r.float(-5, 5); p._tumble = r.float(4, 10);
        p._life = 5; p._g = 30; p._drag = 0.9; p._mode = 'confetti'; p._s0 = p.s;
        this.particles.push(p);
      }
      if (this.rng.chance(h * 3) && this.particles.length < HARD_CAP) this.burst(this.rng.float(0.1, 0.9) * W, this.rng.float(0.2, 0.7) * this.height, { kind: 'sparkle', n: 3 });
    }
    // the desert breeze (setWind): sand wisps stream along the ground (+ a few palm leaflets), in every mood
    if (a.gust > 0.15) {
      this._wispAcc = (this._wispAcc || 0) + h * 14 * a.gust;
      while (this._wispAcc >= 1 && this.particles.length < HARD_CAP) {
        this._wispAcc -= 1;
        var rr = this.rng, leaf = rr.chance(0.25), dir = a.windDir;
        var q = oneShot(leaf ? 'leaf' : 'fluff', dir < 0 ? W + 30 : -30, leaf ? rr.float(0.35, 0.75) * this.height : rr.float(this.groundY - 0.18 * this.height, this.groundY - 4),
          rr.pick(leaf ? LEAF : WISP));
        q.s = q._s0 = leaf ? rr.float(14, 20) : rr.float(20, 32); q.vx = dir * rr.float(220, 340); q.vy = rr.float(-10, 10);
        q._life = rr.float(1.8, 2.8); q._drag = 1; q._rv = leaf ? rr.float(-5, 5) : 0; q._a0 = leaf ? 0.95 : 0.6; q.flipX = dir < 0; q.layer = 'front';
        this.particles.push(q);
      }
    } else this._wispAcc = 0;
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };

  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };

  P._stepP = function (p, h) {
    var W = this.width, H = this.height, a = this.ambient, u, live = p._em >= 0 && this._live(p._mood) && !p._dying, gy = this.groundY;
    var wv = a.wind * a.windDir;
    p._age += h;
    if (p._dying) p._fade -= h / 0.8; else if (p._fade < 1) p._fade = Math.min(1, p._fade + h / 0.8);
    if (p._dying && p._fade <= 0) { this._kill(p); return; }
    switch (p._mode) {
      case 'glint':
        u = p._age / p._life;
        if (u >= 1) { this._kill(p); if (live) this._spawn(p._mood, p._em, false); return; }
        p.rot += p._rv * h; p.s = p._s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.a = p._a0 * p._fade * Math.sin(Math.PI * u);
        break;
      case 'drift':
        p.x += (wv * 120 + 4 + p._sway * Math.cos(p._ph + p._age * p._sw)) * h;
        p.y += (p.vy + 6 * Math.sin(p._ph * 1.7 + p._age * p._sw * 1.3)) * h;
        p.rot += p._spin * h; p.a = p._a0 * p._fade * (p.glow ? 0.8 + 0.2 * Math.sin(p._age * 2 + p._ph) : 1);
        if (p.y > H + 20 || p.y < -20) { if (live) { p.y = p.vy < 0 ? H * 0.9 : -10; p.x = this.rng.float(0, W); } else { this._kill(p); return; } }
        if (p.x < -30) p.x = W + 30; else if (p.x > W + 30) p.x = -30;
        break;
      case 'flutter': {   // steer to a wandering target, bob with the wing beat
        p._re -= h;
        if (p._re <= 0) { p._re = this.rng.float(1.2, 2.6); p._tx = this.rng.float(0.08, 0.92) * W; p._ty = this.rng.float(0.3, 0.82) * H; }
        var dx = p._tx - p.x, dy = p._ty - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        p.vx += (dx / d * 60 - p.vx) * Math.min(1, 1.2 * h); p.vy += (dy / d * 40 - p.vy) * Math.min(1, 1.2 * h);
        p.x += (p.vx + wv * 80) * h; p.y += (p.vy + 18 * Math.sin(p._age * p._fw * 0.5 + p._ph)) * h;
        p.flap = 0.5 + 0.5 * Math.cos(p._age * p._fw + p._ph); p.flipX = p.vx < 0; p.rot = 0.15 * Math.sin(p._age * 2 + p._ph);
        p.a = p._a0 * p._fade;
        if (p.x < -40) p.x = W + 30; else if (p.x > W + 40) p.x = -30;
        break;
      }
      case 'wisp':      // the wind (breeze surprise) makes them stream sideways
        u = p._age / p._life;
        if (u >= 1) { this._kill(p); if (live) this._spawn(p._mood, p._em, false); return; }
        p.x += (p.vx + wv * 260) * h; p.y += 3 * Math.sin(p._age * p._sw * 2 + p._ph) * h;
        p.s = p._s0 * (0.8 + 0.5 * u); p.a = p._a0 * p._fade * Math.sin(Math.PI * u); p.flipX = wv < 0;
        if (p.x < -40) p.x = W + 30; else if (p.x > W + 40) p.x = -30;
        break;
      case 'fall':
        p.x += (wv * 160 + p._sway * Math.cos(p._ph + p._age * p._sw)) * h;
        p.y += p.vy * (1 + 0.25 * Math.sin(p._ph * 1.7 + p._age * p._sw * 1.3)) * h;
        p.rot += (p._spin + a.gust * 2) * h; p.flipX = Math.cos(p._age * p._flipW + p._ph) < 0; p.a = p._a0 * p._fade;
        if (p.y > H + 24) { if (live) { p.y = -20; p.x = this.rng.float(0, W); } else { this._kill(p); return; } }
        if (p.x < -30) p.x = W + 30; else if (p.x > W + 30) p.x = -30;
        break;
      case 'twinkle':
        p.a = p._a0 * p._fade * (0.55 + 0.45 * Math.sin(p._age * p._tw + p._ph)); p.s = p._s0 * (0.85 + 0.15 * Math.sin(p._age * p._tw * 1.3 + p._ph));
        break;
      case 'firefly': {   // rise from the grass, wander, blink slowly
        p._re -= h;
        if (p._re <= 0) { p._re = this.rng.float(1.5, 3.5); p._tx = this.rng.float(0.05, 0.95) * W; p._ty = this.rng.float(0.3, 0.9) * gy; }
        var fx = p._tx - p.x, fy = p._ty - p.y, fd = Math.sqrt(fx * fx + fy * fy) || 1;
        p.vx += (fx / fd * 30 - p.vx) * Math.min(1, 0.9 * h); p.vy += (fy / fd * 20 - 6 - p.vy) * Math.min(1, 0.9 * h);
        p.x += (p.vx + wv * 40) * h; p.y += (p.vy + 6 * Math.sin(p._age * 3 + p._ph)) * h;
        var bl = 0.5 + 0.5 * Math.sin(p._age * p._bw + p._ph);
        p.a = p._a0 * p._fade * (0.25 + 0.75 * bl * bl); p.glow = 0.4 + 0.6 * bl;
        if (p.x < -30) p.x = W + 20; else if (p.x > W + 30) p.x = -20;
        if (p.y < 0.05 * H) p.y = 0.05 * H;
        break;
      }
      case 'confetti': {   // petals: drag + gravity, tumbling (flipX), drifting with the breeze
        u = p._age / p._life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var dr = Math.pow(p._drag, h);
        p.vx = p.vx * dr + (wv * 60 + Math.sin(p._age * 4 + p._ph) * 40) * h; p.vy = p.vy * dr + p._g * h;
        if (p.vy > 140) p.vy = 140;   // petals flutter, they never plummet
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p._rv * h; p.flipX = Math.cos(p._age * (p._tumble || 6)) < 0;
        p.a = u > 0.75 ? (1 - u) / 0.25 : Math.min(1, u * 8);
        break;
      }
      case 'bfly':
        u = p._age / p._life;
        if (u >= 1) { this._kill(p); return; }
        p.x += (p.vx + 30 * Math.sin(p._age * 3 + p.s)) * h; p.y += p.vy * h;
        p.flap = 0.5 + 0.5 * Math.cos(p._age * p._fw); p.flipX = p.vx < 0; p.a = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      case 'spark':
        u = p._age / p._life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(p._drag, h); p.vy = p.vy * Math.pow(p._drag, h) + p._g * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p._rv * h;
        p.s = p._s0 * (0.6 + 0.6 * Math.sin(Math.PI * u)); p.a = Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.1));
        break;
      default:   // 'shot': sand puff / sand grains / breeze wisps
        u = p._age / p._life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(p._drag, h); p.vy = p.vy * Math.pow(p._drag, h) + p._g * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p._rv * h;
        if (p.kind === 'dust' && p.y > gy + 10 && p.vy > 0) { p.vy = 0; p.vx *= 0.5; }
        p.s = p._s0 * (0.7 + p._grow * u); p.a = p._a0 * (1 - u);
    }
  };

  OT.Weather = Weather;
})(window.OT = window.OT || {});
