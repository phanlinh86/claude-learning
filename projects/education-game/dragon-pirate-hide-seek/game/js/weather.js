/* Kai's Pirate Island Hide & Seek — PK.Weather (headless, deterministic island weathers; DESIGN §0.2 / §0.4). Node-safe (no DOM).
 *
 *   const wx = new PK.Weather({ width, height, seed, groundY? });
 *   wx.resize(W, H);                 // keeps an explicit ground line only if setGround was called after it
 *   wx.setGround(y)                  // screen y of the front sand line (world.layout.groundY); default H − 28
 *   wx.setWeather(i, { instant });   // weather: 0 sunny, 1 breezy, 2 rain, 3 rainbow (2.5 s crossfade of every field)
 *   wx.setNight(on, { instant })     // name kept: the RAINBOW BEACH PARTY boost (done scene): rainbow → 1, extra sparkles,
 *                                    //   rain → 0, lanterns 0.5, darkness → 0, rainbow sky (2.5 s)
 *   wx.update(dt);                   // fixed 1/120 s steps (a 2nd argument is accepted and ignored)
 *   wx.burst(x, y, { kind, n, color })   // one-shot effects (same cap), SCREEN px:
 *       'confetti' | 'puff' | 'sparkle' | 'stars' |
 *       'rustle'   (sand grains hop out of an opened hiding place and fall, + a soft sand puff) |
 *       'treasure' (gold coins — spinning, p.sx = cos(spin) is the scaleX flip — and a few gems tinted from the answer
 *                   palette shoot 180–320 px up out of the chest, fall with gravity, fade; color = optional bias: about
 *                   60 % of the gems take that colour) — 'sprinkles' and 'embers' are aliases
 *   wx.particles[] { sprite, x, y, size, rot, alpha, layer:'back'|'front', kind, color?, sx?, sy?, t? }   SCREEN px (centre)
 *       sprite ∈ Weather.SPRITES (game/assets/default/particles/<sprite>.svg, 32×32), drawn size px, rotated rot;
 *       sx / sy (optional, default 1): extra scale of the sprite about its centre, applied AFTER the rotation:
 *         coin: sx = cos(spin) ∈ −1..1 (the flip; draw |sx| or mirror), drop: sy = 1.6–2.4 (a tall streak; rot = slant)
 *       kind 'butterfly': draw PK.CampArt.drawButterfly(ctx, size, p.t, p.color) instead of a sprite (flipX = heading);
 *       kind 'drop' (rain streak, front layer), 'splash' (a crown ring at its landing point, grows + fades), 'drip';
 *       color: CSS colour to tint (confetti, gems, glints) or null (coins, drops, splashes, sand: the sprite's own colours).
 *   wx.clouds[]    { sprite:'cloud_a'|'cloud_b'|'cloud_c'|'cloud_rain', x, y, scale, alpha, layer 0|1, tint (CSS hex | null), tintA }
 *                  SCREEN px (centre, 320·scale wide); the grey 'cloud_rain' set only shows in rain
 *   wx.ambient     { skyTop, skyBottom, skyMid, skyBand (hex), skyBandA 0..1, tint (rgba | null),
 *                    sun 0..1, sunX, sunY (0..1 of the screen; sunny high left, breezy mid, rain 0, rainbow low right),
 *                    rain 0..1 (drop density: 1 in rain), rainbow 0..1 (the rainbow arc: 1 in rainbow / the party),
 *                    breeze 0..1 (palm / pennant / sail sway: 0 sunny, 1 breezy, 0.35 rain, 0.15 rainbow),
 *                    lamps 0..1 (ship portholes + jetty lanterns lit: 0.6 in rain), wet 0..1 (sand sheen: 1 rain, 0.4 rainbow),
 *                    darkness 0..0.18 (BACKDROP only: sky, far, island, beach; 0.14 in rain), cloudTint (hex), cloudTintA 0..1,
 *                    wind (px/s, + = to the right; breezy 60–110 with gusts), gust 0..1, season 0..3 (= weather index),
 *                    time / weather ('sunny'…'rainbow'), mountains / mountainsFrom (weather NAME), mountainsMix 0..1, mood,
 *                    moon = stars = night = 0 (kept for old readers; render ignores them) }
 */
(function (PK) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 140, AMBIENT_CAP = 96, SPLASH_ROOM = 24, REF_AREA = 1280 * 720, FADE_TIME = 2.5, STEP = 1 / 120;
  var NAMES = (PK.WEATHERS && PK.WEATHERS.slice()) || (PK.TIMES && PK.TIMES.slice()) || ['sunny', 'breezy', 'rain', 'rainbow'];
  var MAX_DARK = 0.18, PARTY_LAMPS = 0.5, PARTY = 4;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (clamp(Math.round(c[0]), 0, 255) << 16) + (clamp(Math.round(c[1]), 0, 255) << 8) + clamp(Math.round(c[2]), 0, 255)).toString(16).slice(1).toUpperCase(); }

  // ---- sky per weather (DESIGN §0.2); band = a faint upper band, cloud = cloud tint colour
  var SKY = [
    { top: '#7CC8F2', bottom: '#E4F6FF', band: '#BFE6F7', cloud: '#FFFFFF', tint: [255, 250, 220, 0.0] },    // sunny
    { top: '#9ACFEA', bottom: '#EAF4F2', band: '#CBE7F0', cloud: '#FFFFFF', tint: [235, 250, 245, 0.02] },   // breezy
    { top: '#8E9DAE', bottom: '#C9D2DA', band: '#7F8C9B', cloud: '#9AA4B2', tint: [140, 155, 175, 0.06] },   // rain
    { top: '#86CDEB', bottom: '#F3F1E2', band: '#F3E3C6', cloud: '#FFF1D6', tint: [255, 240, 220, 0.04] }    // rainbow
  ];
  var NUM_KEYS = ['sun', 'sunX', 'sunY', 'rain', 'rainbow', 'breeze', 'lamps', 'darkness', 'wet', 'bandA', 'cloudA',
    'windBase', 'gusty', 'wander', 'cloudK'];
  var BUTTERFLY = ['#FFC2D4', '#FFE7A3', '#BFE3FF', '#DCCBFF'];
  var GLINT = ['#FFF6C8', '#FFE7A0', '#FFFFFF'];
  var GEMS = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0'];   // the answer palette
  var PUFF_SAND = '#F6E3B4';

  var MOODS = [
    { name: 'sunny', clouds: { white: [2, 0], rain: [0, 0] },
      amb: { sun: 1, sunX: 0.18, sunY: 0.12, rain: 0, rainbow: 0, breeze: 0, lamps: 0, darkness: 0, wet: 0,
        bandA: 0, cloudA: 0, windBase: 6, gusty: 8, wander: 0.3, cloudK: 0.25 },
      emitters: [
        { kind: 'glint', sprite: 'sparkle', layer: 'back', count: 8, size: [10, 18], alpha: [0.5, 0.85] },
        { kind: 'butterfly', sprite: 'butterfly', layer: 'front', count: 2, size: [20, 28], alpha: [0.95, 1] },
        { kind: 'bubble', sprite: 'bubble', layer: 'back', count: 5, size: [12, 20], alpha: [0.5, 0.8], rise: [12, 22], from: [0.6, 0.78], top: [0.42, 0.55] }
      ] },
    { name: 'breezy', clouds: { white: [3, 2], rain: [0, 0] },
      amb: { sun: 0.85, sunX: 0.5, sunY: 0.16, rain: 0, rainbow: 0, breeze: 1, lamps: 0, darkness: 0, wet: 0,
        bandA: 0, cloudA: 0, windBase: 78, gusty: 14, wander: 0.15, cloudK: 0.6 },
      emitters: [
        { kind: 'tumble', sprite: 'leaf', layer: 'front', count: 10, size: [12, 18], alpha: [0.8, 1] },
        { kind: 'wisp', sprite: 'sand', layer: 'front', count: 14, size: [8, 13], alpha: [0.6, 0.9] }
      ] },
    { name: 'rain', clouds: { white: [0, 0], rain: [3, 3] },
      amb: { sun: 0, sunX: 0.5, sunY: 0.2, rain: 1, rainbow: 0, breeze: 0.35, lamps: 0.6, darkness: 0.14, wet: 1,
        bandA: 0.3, cloudA: 0.45, windBase: 22, gusty: 14, wander: 0.3, cloudK: 0.25 },
      emitters: [
        { kind: 'drop', sprite: 'drop', layer: 'front', count: 70, fixed: true, size: [16, 24], alpha: [0.45, 0.7] },
        { kind: 'drip', sprite: 'drop', layer: 'front', count: 3, fixed: true, size: [10, 14], alpha: [0.6, 0.85] }
      ] },
    { name: 'rainbow', clouds: { white: [2, 1], rain: [0, 0] },
      amb: { sun: 0.9, sunX: 0.84, sunY: 0.3, rain: 0, rainbow: 1, breeze: 0.15, lamps: 0, darkness: 0, wet: 0.4,
        bandA: 0.2, cloudA: 0.15, windBase: 10, gusty: 8, wander: 0.3, cloudK: 0.45 },
      emitters: [
        { kind: 'glint', sprite: 'sparkle', layer: 'back', count: 10, size: [10, 18], alpha: [0.5, 0.9] },
        { kind: 'bubble', sprite: 'bubble', layer: 'back', count: 6, size: [12, 22], alpha: [0.5, 0.8], rise: [8, 16], from: [0.55, 0.85], top: [0.3, 0.5] },
        { kind: 'butterfly', sprite: 'butterfly', layer: 'front', count: 2, size: [20, 28], alpha: [0.95, 1] }
      ] }
  ];
  // extra emitters while the party boost (setNight) is on — index PARTY in ramp / targets
  var PARTY_EMITTERS = [
    { kind: 'glint', sprite: 'sparkle', layer: 'front', count: 16, size: [12, 22], alpha: [0.6, 1] }
  ];
  function emittersOf(m) { return m === PARTY ? PARTY_EMITTERS : MOODS[m].emitters; }
  MOODS.forEach(function (m, i) {
    m._top = hex(SKY[i].top); m._bot = hex(SKY[i].bottom); m._band = hex(SKY[i].band); m._cloud = hex(SKY[i].cloud); m._tint = SKY[i].tint;
  });

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this._ground = opts.groundY !== undefined ? opts.groundY : null;
    this.rng = new PK.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = STEP; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0, 0]; this._moodAge = 0;
    this.gust = 0; this._gustT = this.rng.float(4, 7); this._gustAge = -1; this._gustAmp = 1;
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.nightParty = 0; this._nightT = 0;
    this.splashes = 0;   // splashes spawned (stats / tests)
    this.ambient = {};
    this._makeClouds();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.SKY = SKY; Weather.CAP = HARD_CAP; Weather.FADE_TIME = FADE_TIME; Weather.NAMES = NAMES;
  Weather.STEP = STEP; Weather.MAX_DARK = MAX_DARK; Weather.PARTY_EMITTERS = PARTY_EMITTERS;
  Weather.SPRITES = ['mote', 'sparkle', 'bubble', 'leaf', 'sand', 'drop', 'splash', 'star', 'puff', 'coin', 'gem', 'confetti_a', 'confetti_b', 'firefly'];
  Weather.CLOUD_SPRITES = ['cloud_a', 'cloud_b', 'cloud_c'];
  Weather.RAIN_CLOUD = 'cloud_rain';
  Weather.BURSTS = ['confetti', 'puff', 'sparkle', 'stars', 'rustle', 'treasure', 'sprinkles', 'embers'];

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.5); };
  P.groundY = function () { return this._ground !== null ? this._ground : this.height - (this.height > this.width ? 40 : 28); };
  P.setGround = function (y) { this._ground = isFinite(y) ? +y : null; };

  P._makeClouds = function () {    // white clouds (2 layers) + a grey rain set; they drift with the wind and wrap
    var r = new PK.RNG((this.rng.seed ^ 0x2545f491) >>> 0), W = this.width, H = this.height, k = clamp(W / 1280, 0.7, 1.3);
    this.clouds = [];
    var sets = [['white', [4, 3], [0.5, 0.75], [0.75, 0.9]], ['rain', [4, 3], [0.72, 0.95], [0.9, 0.95]]];
    for (var s = 0; s < sets.length; s++) {
      for (var l = 0; l < 2; l++) {
        var n = Math.max(2, Math.round(sets[s][1][l] * k));
        for (var i = 0; i < n; i++) {
          var rainy = sets[s][0] === 'rain';
          this.clouds.push({ sprite: rainy ? Weather.RAIN_CLOUD : r.pick(Weather.CLOUD_SPRITES), set: sets[s][0],
            x: (i + r.float(0, 1)) / n * W * 1.2 - 0.1 * W, y: r.float(rainy ? 0.03 : 0.06, l ? 0.28 : 0.2) * H,
            scale: sets[s][2][l] * r.float(0.8, 1.2), alpha: 0, layer: l, _a: sets[s][3][l], _v: r.float(4, 9) * (l + 1),
            _on: 0, idx: i, tint: null, tintA: 0 });
        }
      }
    }
  };

  P.resize = function (W, H) {
    var sx = W / this.width, sy = H / this.height, i, a = [this.particles, this.clouds];
    for (var k = 0; k < a.length; k++) for (i = 0; i < a[k].length; i++) {
      var q = a[k][i];
      q.x *= sx; q.y *= sy;
      if (q.landY !== undefined) q.landY *= sy;
    }
    if (this._ground !== null) this._ground *= sy;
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
      this.ramp[PARTY] = this.nightParty;
      this.particles.length = 0;
      this._populate(true);
      this._cloudsNow();
    } else this._fadeU = 0;
    this._ambient();
  };
  /** Name kept from the candy game: the rainbow beach party boost (done scene). */
  P.setNight = function (on, opts) {
    this._nightT = on ? 1 : 0;
    if (opts && opts.instant) { this.nightParty = this._nightT; this.ramp[PARTY] = this.nightParty; }
    this._ambient();
  };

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
    // the party boost pulls everything towards the rainbow look (+ rainbow 1, rain 0, darkness 0, a few lanterns)
    var nt = this.nightParty, R = MOODS[3], top = a._top, bot = a._bot, band = a._band, cloud = a._cloud, v = {};
    for (k = 0; k < NUM_KEYS.length; k++) v[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    if (nt > 0) {
      top = C(top, R._top, nt); bot = C(bot, R._bot, nt); band = C(band, R._band, nt); cloud = C(cloud, R._cloud, nt);
      for (k = 0; k < NUM_KEYS.length; k++) {
        var q = NUM_KEYS[k];
        if (q === 'windBase' || q === 'gusty' || q === 'wander') continue;
        v[q] = L(v[q], q === 'rainbow' ? 1 : q === 'darkness' ? 0 : q === 'lamps' ? Math.max(v.lamps, PARTY_LAMPS) : R.amb[q], nt);
      }
    }
    a.skyTop = toHex(top); a.skyBottom = toHex(bot); a.skyMid = toHex([(top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, (top[2] + bot[2]) / 2]);
    a.skyBand = toHex(band); a.skyBandA = clamp(v.bandA, 0, 1);
    a.cloudTint = toHex(cloud); a.cloudTintA = clamp(v.cloudA, 0, 1);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    var wander = v.wander * Math.sin(this.time * 0.37) + 0.5 * v.wander * Math.sin(this.time * 0.91 + 1.3);
    a.wind = clamp(v.windBase * (1 + wander) + v.gusty * this.gust, -130, 130);
    a.cloudK = v.cloudK;
    a.sun = clamp(v.sun, 0, 1); a.sunX = v.sunX; a.sunY = v.sunY;
    a.rain = clamp(v.rain, 0, 1); a.rainbow = clamp(v.rainbow, 0, 1); a.breeze = clamp(v.breeze, 0, 1);
    a.lamps = clamp(v.lamps, 0, 1); a.wet = clamp(v.wet, 0, 1);
    a.darkness = clamp(v.darkness, 0, MAX_DARK);
    a.moon = 0; a.moonX = 0.8; a.moonY = 0.16; a.stars = 0; a.night = 0;   // the island has no night (render ignores them)
    a.party = nt;
    a.gust = this.gust; a.mood = this.mood; a.season = this.mood; a.time = a.weather = NAMES[this.mood];
    a.mountains = NAMES[this.mood]; a.mountainsFrom = NAMES[this._fromMood]; a.mountainsMix = s;
  };

  // ---------------------------------------------------------------- particles
  P._targets = function () {
    var k = this.areaScale(), out = [], sum = 0, m, e;
    for (m = 0; m <= PARTY; m++) {
      out[m] = [];
      var ems = emittersOf(m);
      for (e = 0; e < ems.length; e++) {
        var em = ems[e], t = em.count * (em.fixed ? Math.min(1, k) : k) * this.ramp[m]; out[m][e] = t; sum += t;
      }
    }
    var f = sum > AMBIENT_CAP ? AMBIENT_CAP / sum : 1;
    for (m = 0; m <= PARTY; m++) for (e = 0; e < out[m].length; e++) out[m][e] = Math.floor(out[m][e] * f + 1e-9);
    return out;
  };

  P._populate = function (anywhere) {
    var tg = this._targets(), counts = [], i, m, e;
    for (m = 0; m <= PARTY; m++) { counts[m] = []; for (e = 0; e < tg[m].length; e++) counts[m][e] = 0; }
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; if (p.emitter >= 0 && !p.dying) counts[p.mood][p.emitter]++; }
    for (m = 0; m <= PARTY; m++) for (e = 0; e < tg[m].length; e++) {
      var have = counts[m][e], want = tg[m][e];
      // rain fills quickly (a few drops per step) so it does not trickle in over seconds; others one per step
      var spawnN = anywhere ? want - have : Math.min(emittersOf(m)[e].kind === 'drop' ? 3 : 1, want - have);
      for (i = 0; i < spawnN && this.particles.length < HARD_CAP - SPLASH_ROOM; i++) this._spawn(m, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) {
          var q = this.particles[i];
          if (q.mood === m && q.emitter === e && !q.dying) { q.dying = true; extra--; }
        }
      }
    }
  };

  P._landY = function () { var g = this.groundY(); return this.rng.float(g - 260, g); };

  P._spawn = function (m, e, anywhere) {
    var em = emittersOf(m)[e], r = this.rng, W = this.width, H = this.height;
    var p = { sprite: em.sprite, x: r.float(0.02, 0.98) * W, y: anywhere ? r.float(0.02, 0.98) * H : -20, size: r.float(em.size[0], em.size[1]),
      rot: r.float(0, TAU), alpha: 0, layer: em.layer, kind: em.kind, mood: m, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]),
      fade: anywhere ? 1 : 0, dying: false, age: 0, vx: 0, vy: 0, color: null, ph: r.float(0, TAU), t: r.float(0, 10) };
    switch (em.kind) {
      case 'bubble':        // floating bubbles near the waterline: rise slowly, wobble sideways, pop at their top line
        p.vy = -r.float(em.rise[0], em.rise[1]); p.sw = r.float(1.2, 2.2); p.wob = r.float(8, 18); p.spin = 0; p.rot = 0;
        p.topY = r.float(em.top[0], em.top[1]) * H; p.from = em.from; p.top = em.top;
        p.y = r.float(em.from[0], em.from[1]) * H;
        break;
      case 'glint':
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.fade = 1;
        p.y = r.float(0.05, 0.6) * H; p.rotV = r.float(-1, 1); p.s0 = p.size; p.color = r.pick(GLINT);
        if (m === PARTY) p.y = r.float(0.08, 0.75) * H;
        break;
      case 'butterfly':
        p.color = r.pick(BUTTERFLY); p.y = r.float(0.45, 0.85) * H; p.tx = r.float(0.1, 0.9) * W; p.ty = r.float(0.45, 0.85) * H;
        p.retarget = r.float(2, 4); p.flipX = 1;
        if (!anywhere) p.x = r.chance(0.5) ? -20 : W + 20;
        break;
      case 'tumble':        // palm leaflets carried by the wind: sway, spin, lifted by gusts
        p.y = r.float(0.25, 0.85) * H; p.fall = r.float(10, 26); p.sway = r.float(14, 30); p.sw = r.float(0.8, 1.6);
        p.spin = r.float(1.5, 3.5) * (r.chance(0.5) ? 1 : -1); p.flipW = r.float(2, 5); p.k = r.float(0.75, 1.05);
        if (!anywhere) p.x = -24;
        break;
      case 'wisp':          // sand wisps skimming the beach, only really visible on gusts
        p.y0 = r.float(-120, -10); p.y = this.groundY() + p.y0; p.k = r.float(1.1, 1.5); p.hop = r.float(4, 12); p.hw = r.float(5, 9);
        p.spin = r.float(-4, 4);
        if (!anywhere) p.x = -20;
        break;
      case 'drop':          // rain streak: fast, slanted with the wind; lands somewhere in the ground band → splash
        p.vy = r.float(820, 1000); p.dvx = r.float(-6, 6); p.sy = r.float(1.6, 2.4); p.landY = this._landY();
        p.x = r.float(-0.12, 1.02) * W; p.y = anywhere ? r.float(-20, p.landY) : -r.float(20, 120); p.fade = 1;
        p.rot = 0;
        break;
      case 'drip':          // a slow drip: hangs and swells (from a frond / the rigging), then falls and splashes
        p.y = r.float(0.32, 0.62) * H; p.hang = r.float(0.6, 1.6); p.vy = 0; p.sy = 1.2; p.landY = Math.max(p.y + 80, this._landY());
        p.s0 = p.size; p.rot = 0;
        break;
    }
    this.particles.push(p);
    return p;
  };

  P._splash = function (x, y, size) {
    if (this.particles.length >= HARD_CAP - SPLASH_ROOM) return null;   // keep room for bursts
    var r = this.rng;
    var a0 = r.float(0.6, 0.85);
    var p = { sprite: 'splash', x: x, y: y, size: size, s0: size, rot: 0, sy: 1, alpha: a0, a0: a0, layer: 'front',
      kind: 'splash', mood: this.mood, emitter: -1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: null, life: r.float(0.24, 0.34) };
    this.particles.push(p); this.splashes++;
    return p;
  };

  /** One-shot effect particles in SCREEN px (count toward the hard cap). color = CSS colour (tint / bias). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti', n = o.n || 24, r = this.rng, i;
    if (kind === 'embers' || kind === 'sprinkles') kind = 'treasure';
    if (kind === 'rustle') {      // + a soft sand puff around the opening
      for (i = 0; i < 2 && this.particles.length < HARD_CAP; i++) this._burstOne(x + r.float(-14, 14), y + r.float(-6, 6), 'puff', o, r);
    }
    for (i = 0; i < n && this.particles.length < HARD_CAP; i++) this._burstOne(x, y, kind, o, r, i);
  };

  P._burstOne = function (x, y, kind, o, r, i) {
    var p = { sprite: 'confetti_a', x: x, y: y, size: 14, rot: r.float(0, TAU), alpha: 1, layer: 'front', kind: kind,
      mood: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: o.color || null };
    if (kind === 'confetti') {
      p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18);
      if (!o.color) p.color = r.pick(['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0']);
      var ang = r.float(-Math.PI * 0.95, -Math.PI * 0.05), sp = r.float(220, 560);
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp; p.rotV = r.float(-10, 10); p.tumbleW = r.float(6, 14); p.life = r.float(1.4, 2.2);
    } else if (kind === 'puff') {
      p.sprite = 'puff'; p.size = r.float(18, 30); p.layer = 'back'; p.color = o.kind === 'rustle' ? PUFF_SAND : p.color;
      var a2 = r.float(Math.PI, TAU); p.vx = Math.cos(a2) * r.float(30, 90); p.vy = Math.sin(a2) * r.float(10, 50); p.life = r.float(0.45, 0.8); p.rotV = r.float(-2, 2);
      p.kind = 'puff';
    } else if (kind === 'rustle') {   // sand grains hop out of the opened place (ballistic, light air drag) and fall
      p.sprite = 'sand'; p.size = r.float(7, 13); p.color = o.color || null;
      var a4 = r.float(-Math.PI * 0.85, -Math.PI * 0.15), s4 = r.float(140, 300);
      p.vx = Math.cos(a4) * s4; p.vy = Math.sin(a4) * s4; p.rotV = r.float(-8, 8); p.life = r.float(0.8, 1.2); p.g = 1100; p.drag = 0.5; p.kind = 'bit';
    } else if (kind === 'treasure') {   // coins + gems: v0 = √(2 g h), h = 180–320 px; coins spin (sx flip); fall; fade
      var gem = (i % 4) === 3;          // every 4th piece is a gem (≈ 25 %)
      var g = 900, hgt = r.float(180, 320), v0 = Math.sqrt(2 * g * hgt);   // no vertical drag → apex = hgt
      var tilt = r.float(-0.32, 0.32);  // cone ±18°
      p.vx = Math.tan(tilt) * v0; p.vy = -v0; p.g = g; p.drag = 1; p.dragX = 0.6; p.life = r.float(1.5, 2.1); p.layer = 'front';
      if (gem) {
        p.sprite = 'gem'; p.kind = 'gem'; p.size = r.float(14, 20);
        p.color = o.color && r.chance(0.6) ? o.color : r.pick(GEMS);
        p.rotV = r.float(4, 9) * (r.chance(0.5) ? 1 : -1);
      } else {
        p.sprite = 'coin'; p.kind = 'coin'; p.size = r.float(16, 24); p.color = null;
        p.rot = r.float(-0.3, 0.3); p.rotV = r.float(-1.5, 1.5);
        p.spin = r.float(0, TAU); p.spinV = r.float(8, 16) * (r.chance(0.5) ? 1 : -1); p.sx = Math.cos(p.spin);
      }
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

  P._cloudWant = function (c) { var cl = MOODS[this.mood].clouds[c.set]; return c.idx < cl[c.layer] ? 1 : 0; };
  P._cloudsNow = function () {
    for (var k = 0; k < this.clouds.length; k++) { var c = this.clouds[k]; c._on = this._cloudWant(c); c.alpha = c._a * c._on; }
  };

  P._step = function (h) {
    this.time += h; this._moodAge += h;
    var k, W = this.width;
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / this.fadeTime, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / this.fadeTime);
    if (this.nightParty !== this._nightT) this.nightParty = this._nightT > this.nightParty ? Math.min(this._nightT, this.nightParty + h / FADE_TIME) : Math.max(this._nightT, this.nightParty - h / FADE_TIME);
    this.ramp[PARTY] = this.nightParty;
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
      c.x += (c._v * (0.6 + a.cloudK) + a.wind * a.cloudK) * h;
      if (c.x - half > W) c.x = -half; else if (c.x + half < 0) c.x = W + half;
      c._on = clamp(c._on + (this._cloudWant(c) ? h : -h) / this.fadeTime, 0, 1);
      c.alpha = c._a * c._on;
      c.tint = a.cloudTintA > 0.01 && c.set === 'white' ? a.cloudTint : null; c.tintA = c.tint ? a.cloudTintA : 0;
    }
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };

  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._recycle = function (p) { return !p.dying && (p.mood === PARTY ? this._nightT > 0 : p.mood === this.mood); };

  P._stepP = function (p, h) {
    var W = this.width, H = this.height, a = this.ambient, u;
    p.age += h; p.t += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'bubble': {
        // buoyancy pulls to a terminal rise speed; sideways wobble; it pops (grows + fades fast) at its top line
        p.x += (a.wind * 0.3 + p.wob * Math.cos(p.ph + p.age * p.sw)) * h; p.y += p.vy * h;
        if (p.popT === undefined && p.y < p.topY) p.popT = 0;
        if (p.popT !== undefined) {
          p.popT += h; var pu = p.popT / 0.12;
          if (pu >= 1) {
            if (this._recycle(p)) {
              p.popT = undefined; p.size = p.s0 || p.size; p.fade = 0;
              p.y = this.rng.float(p.from[0], p.from[1]) * H; p.x = this.rng.float(0.05, 0.95) * W; p.topY = this.rng.float(p.top[0], p.top[1]) * H;
            } else { this._kill(p); return; }
          } else { p.s0 = p.s0 || p.size; p.size = p.s0 * (1 + 0.4 * pu); p.alpha = p.a0 * p.fade * (1 - pu); break; }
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
      case 'butterfly': {   // flutter towards a wandering target point, bobbing with each wing beat
        p.retarget -= h;
        if (p.retarget <= 0) { p.retarget = this.rng.float(2, 4); p.tx = this.rng.float(0.1, 0.9) * W; p.ty = this.rng.float(0.45, 0.85) * H; }
        var dx = p.tx - p.x, dy = p.ty - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        p.vx += (dx / d * 60 - p.vx) * Math.min(1, 1.5 * h); p.vy += (dy / d * 40 - p.vy) * Math.min(1, 1.5 * h);
        p.x += (p.vx + a.wind * 0.3) * h; p.y += (p.vy + 18 * Math.sin(p.t * 9)) * h;
        p.flipX = p.vx >= 0 ? 1 : -1; p.rot = 0; p.alpha = p.a0 * p.fade;
        break;
      }
      case 'tumble': {      // leaf: carried at ≈ the wind speed, sways, falls slowly, gusts lift it and spin it faster
        p.x += (a.wind * p.k + p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.y += (p.fall * (1 + 0.3 * Math.sin(p.ph * 1.7 + p.age * p.sw * 1.3)) - 55 * a.gust) * h;
        p.rot += p.spin * (1 + 1.5 * a.gust) * h;
        p.flipX = Math.cos(p.age * p.flipW + p.ph);
        p.alpha = p.a0 * p.fade;
        if (p.x > W + 30 || p.y > H + 24 || p.y < -40) {
          if (this._recycle(p)) { p.x = -24; p.y = this.rng.float(0.25, 0.85) * H; } else { this._kill(p); return; }
        }
        if (p.x < -40) p.x = W + 30;
        break;
      }
      case 'wisp': {        // sand: skims and skips along the beach with the wind; shows mostly on gusts
        p.x += (a.wind * p.k * (0.5 + 0.8 * a.gust)) * h;
        p.y = this.groundY() + p.y0 - p.hop * Math.abs(Math.sin(p.ph + p.age * p.hw));
        p.rot += p.spin * h;
        p.alpha = p.a0 * p.fade * (0.12 + 0.88 * a.gust);
        if (p.x > W + 24) { if (this._recycle(p)) { p.x = -20; p.y0 = this.rng.float(-120, -10); } else { this._kill(p); return; } }
        if (p.x < -30) p.x = W + 20;
        break;
      }
      case 'drop': {        // rain streak: straight, fast, slanted by the wind; splash where it lands
        p.vx = a.wind * 2.2 + p.dvx;
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot = -Math.atan2(p.vx, p.vy);
        p.alpha = p.a0 * p.fade;
        if (p.y >= p.landY) {
          if (p.x > -10 && p.x < W + 10) this._splash(p.x, p.landY, p.size * 0.55);
          if (this._recycle(p)) {
            p.y = -this.rng.float(20, 80); p.x = this.rng.float(-0.12, 1.02) * W - (a.wind < 0 ? -0.1 * W : 0);
            p.landY = this._landY();
          } else { this._kill(p); return; }
        }
        break;
      }
      case 'drip': {        // swells while it hangs, then falls with gravity, splashes
        if (p.hang > 0) {
          p.hang -= h; p.size = p.s0 * (0.5 + 0.5 * clamp(1 - p.hang / 1.6, 0, 1)); p.sy = 1 + 0.25 * clamp(1 - p.hang, 0, 1);
        } else {
          p.vy += 1400 * h; p.y += p.vy * h; p.sy = 1.2 + Math.min(0.8, p.vy / 1000);
        }
        p.alpha = p.a0 * p.fade;
        if (p.y >= p.landY) {
          this._splash(p.x, p.landY, p.s0 * 0.8);
          if (this._recycle(p)) {
            p.x = this.rng.float(0.05, 0.95) * W; p.y = this.rng.float(0.32, 0.62) * H; p.vy = 0; p.hang = this.rng.float(0.6, 1.6);
            p.landY = Math.max(p.y + 80, this._landY()); p.size = p.s0 * 0.5; p.fade = 0;
          } else { this._kill(p); return; }
        }
        break;
      }
      case 'splash':        // a crown ring that expands and fades where a drop landed
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.size = p.s0 * (1 + 1.6 * u); p.alpha = p.a0 * Math.pow(1 - u, 1.5);
        break;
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
      case 'coin':
      case 'gem': {
        // semi-implicit Euler: v += g·h, x += v·h, with a light linear air drag (factor per second)
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 40) { this._kill(p); return; }
        var dr = Math.pow(p.drag || 0.25, h);
        p.vx *= p.dragX ? Math.pow(p.dragX, h) : dr; p.vy = p.vy * dr + (p.g || 0) * h;
        p.x += (p.vx + a.wind * (p.kind === 'bit' ? 0.3 : 0.1)) * h; p.y += p.vy * h;
        p.rot += p.rotV * h;
        if (p.kind === 'gem') p.rotV *= Math.pow(0.7, h);   // the tumble slows a little in the air
        if (p.kind === 'coin') { p.spin += p.spinV * h; p.sx = Math.cos(p.spin); }   // flipping coin (scaleX)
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

  PK.Weather = Weather;
})(window.PK = window.PK || {});
