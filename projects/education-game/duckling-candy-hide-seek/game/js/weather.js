/* Kem's Candy Hide & Seek — KH.Weather (headless, deterministic times of day; DESIGN §0.4 / §5.3). Node-safe (no DOM).
 *
 *   const wx = new KH.Weather({ width, height, seed });
 *   wx.resize(W, H);
 *   wx.setWeather(i, { instant });   // time of day: 0 morning, 1 noon, 2 sunset, 3 night (2.5 s crossfade)
 *   wx.setNight(on, { instant })     // the starry-night candy party: pushes any time towards the night look (2.5 s);
 *                                    //   darkness → 0.32 (never > 0.35)
 *   wx.update(dt);                   // fixed 1/120 s steps (a 2nd argument is accepted and ignored)
 *   wx.burst(x, y, { kind, n, color })   // one-shot effects (same cap), SCREEN px:
 *       'confetti' | 'puff' | 'sparkle' | 'stars' |
 *       'rustle'    (sugar crumbs hop out of an opened hiding place and fall, + a soft puff) |
 *       'sprinkles' (rainbow sprinkle rods shoot 180–320 px up out of the fountain, spin, fall with gravity, fade;
 *                    color = optional bias: about half the rods take that colour) — 'embers' is an old alias
 *   wx.particles[] { sprite, x, y, size, rot, alpha, layer:'back'|'front', kind, color?, flipX?, t? }   SCREEN px (centre)
 *       sprite ∈ Weather.SPRITES (game/assets/default/particles/<sprite>.svg, 32×32), drawn size px, rotated rot;
 *       kind 'butterfly': draw KH.CampArt.drawButterfly(ctx, size, p.t, p.color) instead of a sprite (flipX = heading);
 *       kind 'firefly' / 'twinkle': a glow — draw the sprite with 'lighter' compositing if you like (alpha pulses);
 *       color: CSS colour to tint (confetti, sprinkles, glints, fireflies) or null.
 *   wx.clouds[]    { sprite:'cloud_a'|'cloud_b'|'cloud_c', x, y, scale, alpha, layer 0|1, tint (CSS hex | null), tintA 0..1 }
 *                  SCREEN px (centre, 320·scale wide); tint = multiply/source-atop colour (cotton-candy pink at sunset)
 *   wx.ambient     { skyTop, skyBottom, skyMid, skyBand (hex), skyBandA 0..1 (lilac upper band, sunset), tint (rgba | null),
 *                    sun 0..1, sunX, sunY (0..1 of the screen; morning low left, noon high, sunset low right, night 0),
 *                    moon 0..1, moonX, moonY, stars 0..1, lamps 0..1 (lamps + shop windows lit), night 0..1,
 *                    darkness 0..0.35 (BACKDROP only: sky, far, village, street), cloudTint (hex), cloudTintA 0..1,
 *                    wind (px/s, + = to the right), gust 0..1, season 0..3 (= time index), time ('morning'…'night'),
 *                    mountains / mountainsFrom ('morning'|'noon'|'sunset'|'night'), mountainsMix 0..1, mood }
 */
(function (KH) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 70, REF_AREA = 1280 * 720, FADE_TIME = 2.5, STEP = 1 / 120;
  var NAMES = (KH.TIMES && KH.TIMES.slice()) || ['morning', 'noon', 'sunset', 'night'];
  var PARTY_DARK = 0.32, MAX_DARK = 0.35;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (clamp(Math.round(c[0]), 0, 255) << 16) + (clamp(Math.round(c[1]), 0, 255) << 8) + clamp(Math.round(c[2]), 0, 255)).toString(16).slice(1).toUpperCase(); }

  // ---- sky per time of day (DESIGN §0.2); band = the lilac upper band (sunset), cloud = cloud tint colour
  var SKY = [
    { top: '#FAD9E2', bottom: '#FFF1DA', band: '#F6CDB8', cloud: '#FFD6E0', tint: [255, 228, 230, 0.06] },   // morning (misty pink)
    { top: '#8FD3F7', bottom: '#E6F6FF', band: '#BFE6F7', cloud: '#FFFFFF', tint: [255, 250, 220, 0.0] },    // noon
    { top: '#F59E7A', bottom: '#F9D3A8', band: '#B9A2D8', cloud: '#FFB49A', tint: [255, 196, 160, 0.10] },   // sunset
    { top: '#1F2550', bottom: '#3B3F7A', band: '#2C3166', cloud: '#7E7FB8', tint: [150, 160, 230, 0.08] }    // night
  ];
  var NUM_KEYS = ['sun', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'stars', 'lamps', 'night', 'darkness', 'bandA', 'cloudA',
    'windBase', 'gusty'];
  var BUTTERFLY = ['#FFC2D4', '#FFE7A3', '#BFE3FF', '#DCCBFF'];
  var GLINT = ['#FFF6C8', '#FFE7A0', '#FFFFFF'];
  var FIREFLY = ['#FFE9A0', '#FFF3C4', '#FFDB7A'];
  var SPRINKLE = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0', '#FFFFFF'];
  var PUFF_SUGAR = '#FFF4DC';

  var MOODS = [
    { name: 'morning', clouds: [3, 2],
      amb: { sun: 0.85, sunX: 0.16, sunY: 0.30, moon: 0, moonX: 0.80, moonY: 0.16, stars: 0, lamps: 0, night: 0, darkness: 0,
        bandA: 0.35, cloudA: 0.25, windBase: 6, gusty: 8 },
      emitters: [
        { kind: 'mote', sprite: 'mote', layer: 'front', count: 18, size: [6, 11], alpha: [0.45, 0.8] },
        { kind: 'butterfly', sprite: 'butterfly', layer: 'front', count: 3, size: [20, 28], alpha: [0.95, 1] }
      ] },
    { name: 'noon', clouds: [3, 2],
      amb: { sun: 1, sunX: 0.62, sunY: 0.09, moon: 0, moonX: 0.80, moonY: 0.16, stars: 0, lamps: 0, night: 0, darkness: 0,
        bandA: 0, cloudA: 0, windBase: 7, gusty: 10 },
      emitters: [
        { kind: 'glint', sprite: 'sparkle', layer: 'back', count: 9, size: [10, 18], alpha: [0.5, 0.85] },
        { kind: 'bubble', sprite: 'bubble', layer: 'front', count: 6, size: [14, 26], alpha: [0.55, 0.85] }
      ] },
    { name: 'sunset', clouds: [3, 3],
      amb: { sun: 0.8, sunX: 0.84, sunY: 0.33, moon: 0.2, moonX: 0.22, moonY: 0.30, stars: 0.12, lamps: 0.4, night: 0.25,
        darkness: 0.06, bandA: 1, cloudA: 0.55, windBase: 5, gusty: 9 },
      emitters: [
        { kind: 'drift', sprite: 'petal', layer: 'front', count: 12, size: [10, 15], alpha: [0.7, 0.95], fall: [14, 26], sway: 22, spin: 1.2 },
        { kind: 'firefly', sprite: 'firefly', layer: 'front', count: 4, size: [8, 12], alpha: [0.7, 1], after: 5 }   // the first glows, late
      ] },
    { name: 'night', clouds: [2, 2],
      amb: { sun: 0, sunX: 0.84, sunY: 0.40, moon: 1, moonX: 0.80, moonY: 0.16, stars: 1, lamps: 1, night: 1, darkness: 0.30,
        bandA: 0.4, cloudA: 0.6, windBase: 4, gusty: 6 },
      emitters: [
        { kind: 'twinkle', sprite: 'star', layer: 'back', count: 30, size: [6, 13], alpha: [0.6, 1] },
        { kind: 'firefly', sprite: 'firefly', layer: 'front', count: 12, size: [8, 14], alpha: [0.7, 1] }
      ] }
  ];
  MOODS.forEach(function (m, i) {
    m._top = hex(SKY[i].top); m._bot = hex(SKY[i].bottom); m._band = hex(SKY[i].band); m._cloud = hex(SKY[i].cloud); m._tint = SKY[i].tint;
  });

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.rng = new KH.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = STEP; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0]; this._moodAge = 0;
    this.gust = 0; this._gustT = this.rng.float(4, 7); this._gustAge = -1; this._gustAmp = 1;
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.nightParty = 0; this._nightT = 0;
    this.ambient = {};
    this._makeClouds();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.SKY = SKY; Weather.CAP = HARD_CAP; Weather.FADE_TIME = FADE_TIME; Weather.NAMES = NAMES;
  Weather.STEP = STEP; Weather.MAX_DARK = MAX_DARK;
  Weather.SPRITES = ['mote', 'sparkle', 'bubble', 'petal', 'firefly', 'star', 'puff', 'crumb', 'sprinkle', 'confetti_a', 'confetti_b', 'snow'];
  Weather.CLOUD_SPRITES = ['cloud_a', 'cloud_b', 'cloud_c'];
  Weather.BURSTS = ['confetti', 'puff', 'sparkle', 'stars', 'rustle', 'sprinkles', 'embers'];

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.5); };

  P._makeClouds = function () {    // 2 layers in the upper sky; they drift with the wind and wrap
    var r = new KH.RNG((this.rng.seed ^ 0x2545f491) >>> 0), W = this.width, H = this.height, k = clamp(W / 1280, 0.7, 1.3);
    this.clouds = [];
    for (var l = 0; l < 2; l++) {
      var n = Math.max(2, Math.round([4, 3][l] * k));
      for (var i = 0; i < n; i++) {
        this.clouds.push({ sprite: r.pick(Weather.CLOUD_SPRITES), x: (i + r.float(0, 1)) / n * W * 1.2 - 0.1 * W,
          y: r.float(0.06, l ? 0.3 : 0.22) * H, scale: [0.5, 0.75][l] * r.float(0.8, 1.2), alpha: [0.7, 0.9][l], layer: l,
          _a: [0.7, 0.9][l], _v: r.float(4, 9) * (l + 1), _on: 1, idx: i, tint: null, tintA: 0 });
      }
    }
  };

  P.resize = function (W, H) {
    var sx = W / this.width, sy = H / this.height, i, a = [this.particles, this.clouds];
    for (var k = 0; k < a.length; k++) for (i = 0; i < a[k].length; i++) {
      a[k][i].x *= sx; a[k][i].y *= sy;
      if (a[k][i].hx !== undefined) { a[k][i].hx *= sx; a[k][i].hy *= sy; }
    }
    this.width = W; this.height = H;
  };

  P.setWeather = function (i, opts) {
    i = ((i | 0) % 4 + 4) % 4;
    var instant = opts && opts.instant;
    if (!instant && i === this.mood && this._from) return;
    this._from = this._snapshot();
    this._fromMood = this.mood;
    this.mood = this.weather = i; this._moodAge = 0;
    if (instant) {
      this._fadeU = 1; this._fromMood = i;
      for (var k = 0; k < 4; k++) this.ramp[k] = k === i ? 1 : 0;
      this.particles.length = 0;
      this._populate(true);
      this._cloudsNow();
    } else this._fadeU = 0;
    this._ambient();
  };
  /** The starry-night party (done scene): blends the current time towards night (stars, moon, lamps), darkness 0.32. */
  P.setNight = function (on, opts) { this._nightT = on ? 1 : 0; if (opts && opts.instant) this.nightParty = this._nightT; this._ambient(); };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), bot: a._bot.slice(), band: a._band.slice(), cloud: a._cloud.slice(), tint: a._tint.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };

  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = u * u * (3 - 2 * u), a = this.ambient, k;
    function L(x, y, t) { return x + (y - x) * (t === undefined ? s : t); }
    function C(p, q, t) { return [L(p[0], q[0], t), L(p[1], q[1], t), L(p[2], q[2], t)]; }
    if (!f || u >= 1) {
      f = { top: m._top, bot: m._bot, band: m._band, cloud: m._cloud, tint: m._tint };
      for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]];
    }
    a._top = C(f.top, m._top); a._bot = C(f.bot, m._bot); a._band = C(f.band, m._band); a._cloud = C(f.cloud, m._cloud);
    a._tint = [L(f.tint[0], m._tint[0]), L(f.tint[1], m._tint[1]), L(f.tint[2], m._tint[2]), L(f.tint[3], m._tint[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); }
    // the starry-night party pulls everything towards the night look
    var nt = this.nightParty, N = MOODS[3], top = a._top, bot = a._bot, band = a._band, cloud = a._cloud, v = {};
    for (k = 0; k < NUM_KEYS.length; k++) v[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    if (nt > 0) {
      top = C(top, N._top, nt); bot = C(bot, N._bot, nt); band = C(band, N._band, nt); cloud = C(cloud, N._cloud, nt);
      for (k = 0; k < NUM_KEYS.length; k++) { var q = NUM_KEYS[k]; if (q !== 'windBase' && q !== 'gusty') v[q] = L(v[q], q === 'darkness' ? PARTY_DARK : N.amb[q], nt); }
    }
    a.skyTop = toHex(top); a.skyBottom = toHex(bot); a.skyMid = toHex([(top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, (top[2] + bot[2]) / 2]);
    a.skyBand = toHex(band); a.skyBandA = clamp(v.bandA, 0, 1);
    a.cloudTint = toHex(cloud); a.cloudTintA = clamp(v.cloudA, 0, 1);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    var wander = 0.3 * Math.sin(this.time * 0.37) + 0.15 * Math.sin(this.time * 0.91 + 1.3);
    a.wind = clamp(v.windBase * (1 + wander) + v.gusty * this.gust, -60, 60);
    a.sun = clamp(v.sun, 0, 1); a.sunX = v.sunX; a.sunY = v.sunY;
    a.moon = clamp(v.moon, 0, 1); a.moonX = v.moonX; a.moonY = v.moonY;
    a.stars = clamp(v.stars, 0, 1); a.lamps = clamp(v.lamps, 0, 1); a.night = clamp(v.night, 0, 1);
    a.darkness = clamp(v.darkness, 0, MAX_DARK);
    a.gust = this.gust; a.mood = this.mood; a.season = this.mood; a.time = NAMES[this.mood];
    a.mountains = NAMES[this.mood]; a.mountainsFrom = NAMES[this._fromMood]; a.mountainsMix = s;
  };

  // ---------------------------------------------------------------- particles
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, m, e;
    for (m = 0; m < 4; m++) {
      out[m] = [];
      for (e = 0; e < MOODS[m].emitters.length; e++) {
        var em = MOODS[m].emitters[e], on = !em.after || m !== this.mood || this._moodAge >= em.after ? 1 : 0;
        var t = em.count * k * this.ramp[m] * on; out[m][e] = t; sum += t;
      }
    }
    var cap = AMBIENT_CAP, f = sum > cap ? cap / sum : 1;
    for (m = 0; m < 4; m++) for (e = 0; e < out[m].length; e++) out[m][e] = Math.floor(out[m][e] * f + 1e-9);
    return out;
  };

  P._populate = function (anywhere) {
    var tg = this._targets(), counts = [[], [], [], []], i, m, e;
    for (m = 0; m < 4; m++) for (e = 0; e < tg[m].length; e++) counts[m][e] = 0;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.emitter >= 0 && !p.dying) counts[p.mood][p.emitter]++; }
    for (m = 0; m < 4; m++) for (e = 0; e < tg[m].length; e++) {
      var have = counts[m][e], want = tg[m][e];
      var spawnN = anywhere ? want - have : Math.min(1, want - have);
      for (i = 0; i < spawnN && this.particles.length < HARD_CAP; i++) this._spawn(m, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) {
          var q = this.particles[i];
          if (q.mood === m && q.emitter === e && !q.dying) { q.dying = true; extra--; }
        }
      }
    }
  };

  P._spawn = function (m, e, anywhere) {
    var em = MOODS[m].emitters[e], r = this.rng, W = this.width, H = this.height;
    var p = { sprite: em.sprite, x: r.float(0.02, 0.98) * W, y: anywhere ? r.float(0.02, 0.98) * H : -20, size: r.float(em.size[0], em.size[1]),
      rot: r.float(0, TAU), alpha: 0, layer: em.layer, kind: em.kind, mood: m, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]),
      fade: anywhere ? 1 : 0, dying: false, age: 0, vx: 0, vy: 0, color: null, ph: r.float(0, TAU), t: r.float(0, 10) };
    switch (em.kind) {
      case 'drift':         // candy-blossom petals: slow terminal fall, sway, flip as they spin
        p.vy = r.float(em.fall[0], em.fall[1]); p.sway = em.sway * r.float(0.6, 1.2); p.sw = r.float(0.8, 1.6); p.spin = em.spin * r.float(-1, 1);
        p.flipW = r.float(2, 5);
        break;
      case 'mote':          // sugar motes: tiny, hang in the morning light, drift with the wind, slow bob
        p.vy = r.float(-5, 5); p.sw = r.float(0.4, 0.9); p.spin = r.float(-0.5, 0.5); p.y = r.float(0.08, 0.85) * H;
        if (!anywhere) p.x = r.chance(0.5) ? -16 : W + 16;
        break;
      case 'bubble':        // floating bubbles: rise slowly (buoyancy vs drag), wobble sideways, pop near the top
        p.vy = -r.float(14, 28); p.sw = r.float(1.2, 2.2); p.wob = r.float(10, 22); p.spin = 0; p.rot = 0;
        p.topY = r.float(0.08, 0.35) * H;
        if (!anywhere) p.y = H + 20; else p.y = r.float(0.4, 1.0) * H;
        break;
      case 'glint':
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.fade = 1;
        p.y = r.float(0.05, 0.6) * H; p.rotV = r.float(-1, 1); p.s0 = p.size; p.color = r.pick(GLINT);
        break;
      case 'twinkle':       // sky stars: fixed position (upper sky), slow twinkle
        p.y = r.float(0.03, 0.42) * H; p.x = r.float(0.02, 0.98) * W; p.rot = r.float(0, TAU);
        p.tw = r.float(1.2, 2.6); p.s0 = p.size; p.color = null;
        break;
      case 'firefly':       // warm glow dots: wander on a smooth curve, glow pulses
        p.y = r.float(0.45, 0.9) * H; p.hx = p.x; p.hy = p.y; p.s0 = p.size;
        p.f1 = r.float(0.2, 0.45); p.f2 = r.float(0.3, 0.6); p.ax = r.float(40, 90); p.ay = r.float(20, 45);
        p.pw = r.float(1.4, 2.6); p.color = r.pick(FIREFLY); p.rot = 0;
        break;
      case 'butterfly':
        p.color = r.pick(BUTTERFLY); p.y = r.float(0.45, 0.85) * H; p.tx = r.float(0.1, 0.9) * W; p.ty = r.float(0.45, 0.85) * H;
        p.retarget = r.float(2, 4); p.flipX = 1;
        if (!anywhere) p.x = r.chance(0.5) ? -20 : W + 20;
        break;
    }
    this.particles.push(p);
    return p;
  };

  /** One-shot effect particles in SCREEN px (count toward the hard cap). color = CSS colour (tint / bias). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti', n = o.n || 24, r = this.rng, i;
    if (kind === 'embers') kind = 'sprinkles';
    if (kind === 'rustle') {      // + a soft sugar puff around the opening
      for (i = 0; i < 2 && this.particles.length < HARD_CAP; i++) this._burstOne(x + r.float(-14, 14), y + r.float(-6, 6), 'puff', o, r);
    }
    for (i = 0; i < n && this.particles.length < HARD_CAP; i++) this._burstOne(x, y, kind, o, r);
  };

  P._burstOne = function (x, y, kind, o, r) {
    var p = { sprite: 'confetti_a', x: x, y: y, size: 14, rot: r.float(0, TAU), alpha: 1, layer: 'front', kind: kind,
      mood: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: o.color || null };
    if (kind === 'confetti') {
      p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18);
      if (!o.color) p.color = r.pick(['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0']);
      var ang = r.float(-Math.PI * 0.95, -Math.PI * 0.05), sp = r.float(220, 560);
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp; p.rotV = r.float(-10, 10); p.tumbleW = r.float(6, 14); p.life = r.float(1.4, 2.2);
    } else if (kind === 'puff') {
      p.sprite = 'puff'; p.size = r.float(18, 30); p.layer = 'back'; p.color = o.kind === 'rustle' ? PUFF_SUGAR : p.color;
      var a2 = r.float(Math.PI, TAU); p.vx = Math.cos(a2) * r.float(30, 90); p.vy = Math.sin(a2) * r.float(10, 50); p.life = r.float(0.45, 0.8); p.rotV = r.float(-2, 2);
      p.kind = 'puff';
    } else if (kind === 'rustle') {   // sugar crumbs hop out of the opened place (ballistic, light air drag) and fall
      p.sprite = 'crumb'; p.size = r.float(7, 13); p.color = o.color || null;
      var a4 = r.float(-Math.PI * 0.85, -Math.PI * 0.15), s4 = r.float(140, 300);
      p.vx = Math.cos(a4) * s4; p.vy = Math.sin(a4) * s4; p.rotV = r.float(-8, 8); p.life = r.float(0.8, 1.2); p.g = 1100; p.drag = 0.5; p.kind = 'bit';
    } else if (kind === 'sprinkles') {   // rainbow rods: v0 = √(2 g h), h = 180–320 px; spin; fall; fade
      p.sprite = 'sprinkle'; p.size = r.float(12, 18); p.layer = 'front';
      p.color = o.color && r.chance(0.5) ? o.color : r.pick(SPRINKLE);
      var g = 900, hgt = r.float(180, 320), v0 = Math.sqrt(2 * g * hgt);   // dense rods: no vertical drag → apex = hgt
      var tilt = r.float(-0.32, 0.32);            // spray cone ±18°
      p.vx = Math.tan(tilt) * v0; p.vy = -v0; p.g = g; p.drag = 1; p.dragX = 0.6;
      p.rotV = r.float(6, 14) * (r.chance(0.5) ? 1 : -1); p.life = r.float(1.5, 2.1); p.kind = 'sprinkle';
    } else {   // 'sparkle' | 'stars'
      p.sprite = kind === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
      var a3 = r.float(0, TAU), s3 = r.float(80, 260); p.vx = Math.cos(a3) * s3; p.vy = Math.sin(a3) * s3 - (kind === 'stars' ? 120 : 0);
      p.rotV = r.float(-3, 3); p.g = kind === 'stars' ? 420 : 0;
      if (!o.color && kind === 'stars') p.color = '#FFD54A';
      p.kind = 'spark';
    }
    p.s0 = p.size;
    this.particles.push(p);
  };

  P.update = function (dt) {
    if (!(dt > 0)) return;
    this._acc += Math.min(dt, 1);
    while (this._acc >= this.stepH - 1e-12) { this._acc -= this.stepH; this._step(this.stepH); }
  };

  P._cloudsNow = function () {
    for (var k = 0; k < this.clouds.length; k++) { var c = this.clouds[k]; c._on = c.idx < MOODS[this.mood].clouds[c.layer] ? 1 : 0; }
  };

  P._step = function (h) {
    this.time += h; this._moodAge += h;
    var k, W = this.width;
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / this.fadeTime, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / this.fadeTime);
    if (this.nightParty !== this._nightT) this.nightParty = this._nightT > this.nightParty ? Math.min(this._nightT, this.nightParty + h / FADE_TIME) : Math.max(this._nightT, this.nightParty - h / FADE_TIME);
    this._gustT -= h;
    if (this._gustT <= 0) { this._gustT = this.rng.float(4, 7); this._gustAge = 0; this._gustAmp = this.rng.float(0.6, 1); }
    if (this._gustAge >= 0) {
      var g = this._gustAge, e = g < 0.6 ? g / 0.6 : g < 1.4 ? 1 : g < 2.9 ? 1 - (g - 1.4) / 1.5 : -1;
      if (e < 0) { this._gustAge = -1; this.gust = 0; } else { this.gust = e * e * (3 - 2 * e) * this._gustAmp; this._gustAge += h; }
    }
    this._ambient();
    var a = this.ambient;
    for (k = 0; k < this.clouds.length; k++) {
      var c = this.clouds[k], half = 160 * c.scale;
      c.x += (c._v + a.wind * 0.25) * h;
      if (c.x - half > W) c.x = -half; else if (c.x + half < 0) c.x = W + half;
      c._on = clamp(c._on + (c.idx < MOODS[this.mood].clouds[c.layer] ? h : -h) / this.fadeTime, 0, 1);
      c.alpha = c._a * c._on * (1 - 0.35 * a.night);
      c.tint = a.cloudTintA > 0.01 ? a.cloudTint : null; c.tintA = a.cloudTintA;
    }
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };

  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._recycle = function (p) { return p.mood === this.mood && !p.dying; };

  P._stepP = function (p, h) {
    var W = this.width, H = this.height, a = this.ambient, u;
    p.age += h; p.t += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'drift': {
        p.x += (a.wind + p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.y += p.vy * (1 + 0.25 * Math.sin(p.ph * 1.7 + p.age * p.sw * 1.3)) * h;
        p.rot += (p.spin + a.gust * 1.5) * h;
        p.flipX = Math.cos(p.age * p.flipW + p.ph);
        p.alpha = p.a0 * p.fade;
        if (p.y > H + 24) { if (this._recycle(p)) { p.y = -20; p.x = this.rng.float(0, W); } else { this._kill(p); return; } }
        if (p.x < -30) p.x = W + 30; else if (p.x > W + 30) p.x = -30;
        break;
      }
      case 'mote':
        p.x += (a.wind * 1.2 + 4) * h; p.y += (p.vy * Math.sin(p.ph + p.age * p.sw)) * h;
        p.rot += p.spin * h; p.alpha = p.a0 * p.fade * (0.75 + 0.25 * Math.sin(p.ph + p.age * 2.1));
        if (p.x > W + 20) { if (this._recycle(p)) { p.x = -16; p.y = this.rng.float(0.08, 0.85) * H; } else { this._kill(p); return; } }
        if (p.x < -24) p.x = W + 16;
        break;
      case 'bubble': {
        // buoyancy pulls to a terminal rise speed; sideways wobble; it pops (shrinks fast) at its top line
        p.x += (a.wind * 0.6 + p.wob * Math.cos(p.ph + p.age * p.sw)) * h; p.y += p.vy * h;
        if (p.popT === undefined && p.y < p.topY) p.popT = 0;
        if (p.popT !== undefined) {
          p.popT += h; var pu = p.popT / 0.12;
          if (pu >= 1) { if (this._recycle(p)) { p.popT = undefined; p.size = p.s0 || p.size; p.y = H + 20; p.x = this.rng.float(0.05, 0.95) * W; p.topY = this.rng.float(0.08, 0.35) * H; } else { this._kill(p); return; } }
          else { p.s0 = p.s0 || p.size; p.size = p.s0 * (1 + 0.4 * pu); p.alpha = p.a0 * p.fade * (1 - pu); break; }
        }
        p.s0 = p.s0 || p.size; p.size = p.s0 * (1 + 0.05 * Math.sin(p.age * 6 + p.ph));   // wobbling skin
        p.alpha = p.a0 * p.fade;
        if (p.x < -30) p.x = W + 30; else if (p.x > W + 30) p.x = -30;
        break;
      }
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); if (this._recycle(p)) this._spawn(p.mood, p.emitter, false); return; }
        p.rot += p.rotV * h;
        p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u));
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'twinkle': {
        var tw = 0.5 + 0.5 * Math.sin(p.ph + p.age * p.tw);
        p.alpha = p.a0 * p.fade * (0.35 + 0.65 * tw * tw) * clamp(a.stars * 1.2, 0, 1);
        p.size = p.s0 * (0.8 + 0.3 * tw);
        break;
      }
      case 'firefly': {
        p.x = p.hx + p.ax * Math.sin(p.ph + p.age * p.f1) + 0.3 * p.ax * Math.sin(p.age * p.f2 * 2.3 + 1.7);
        p.y = p.hy + p.ay * Math.sin(p.ph * 1.3 + p.age * p.f2) + 6 * Math.sin(p.age * 3.1 + p.ph);
        p.hx += a.wind * 0.2 * h; if (p.hx > W + 40) p.hx = -40; else if (p.hx < -40) p.hx = W + 40;
        var gl = 0.5 + 0.5 * Math.sin(p.ph + p.age * p.pw);
        p.alpha = p.a0 * p.fade * (0.25 + 0.75 * gl * gl); p.size = p.s0 * (0.85 + 0.35 * gl);
        break;
      }
      case 'butterfly': {   // flutter towards a wandering target point, bobbing with each wing beat
        p.retarget -= h;
        if (p.retarget <= 0) { p.retarget = this.rng.float(2, 4); p.tx = this.rng.float(0.1, 0.9) * W; p.ty = this.rng.float(0.45, 0.85) * H; }
        var dx = p.tx - p.x, dy = p.ty - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        p.vx += (dx / d * 60 - p.vx) * Math.min(1, 1.5 * h); p.vy += (dy / d * 40 - p.vy) * Math.min(1, 1.5 * h);
        p.x += (p.vx + a.wind * 0.3) * h; p.y += (p.vy + 18 * Math.sin(p.t * 9)) * h;
        p.flipX = p.vx >= 0 ? 1 : -1; p.rot = 0; p.alpha = p.a0 * p.fade;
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
        p.size = p.s0 * (0.7 + 0.8 * u); p.alpha = 0.7 * (1 - u);
        break;
      case 'bit':
      case 'sprinkle': {
        // semi-implicit Euler: v += g·h, x += v·h, with a light linear air drag (factor per second)
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 40) { this._kill(p); return; }
        var dr = Math.pow(p.drag || 0.25, h);
        p.vx *= p.dragX ? Math.pow(p.dragX, h) : dr; p.vy = p.vy * dr + (p.g || 0) * h;
        p.x += (p.vx + a.wind * 0.3) * h; p.y += p.vy * h;
        p.rot += p.rotV * h;
        if (p.kind === 'sprinkle') p.rotV *= Math.pow(0.7, h);   // the spin slows a little in the air
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      }
      case 'spark':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.08, h); p.vy = p.vy * Math.pow(0.08, h) + (p.g || 0) * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.6 + 0.6 * Math.sin(Math.PI * u)); p.alpha = Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.1));
        break;
    }
  };

  KH.Weather = Weather;
})(window.KH = window.KH || {});
