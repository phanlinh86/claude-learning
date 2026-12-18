/* Tutu's Mushroom Band — TB.Weather (headless, deterministic sky + weather moods over the OUTDOOR back garden: sunny →
 * breezy → rain → rainbow; DESIGN §T.4 / §0.4; rain + lawn splashes ported from ../penguin-ice-band). Node-safe. Everything is
 * outdoors: no window panes, no clip, no `pane` particles.
 *
 *   const wx = new TB.Weather({ width, height, seed, groundY });
 *   wx.resize(W, H, groundY);          // world.layout.groundY (Tutu's feet line on the lawn)
 *   wx.setShore(y) | setShore(y0, y1)  // the lawn line (top of the lawn the renderer reports): rain drops land on the lawn band
 *                                      //   [y … min(H − 2, groundY + 40)] (two args: exactly [y0, y1]); default [groundY − 120 …
 *                                      //   groundY + 40]. Aliases setLawn / setWater.
 *   wx.setSea(y0, y1)                  // kept for API compatibility (stored, unused)
 *   wx.setPanes(list)                  // kept for API compatibility: a no-op (no window panes outdoors)
 *   wx.setWeather(i, { instant });     // 0 sunny, 1 breezy, 2 rain, 3 rainbow (2.5 s crossfade)
 *   wx.fireAt(x, y)                    // kept for API compatibility (stored only)
 *   wx.setParty(on, { instant })       // session-done party: confetti + gold stars whatever the mood
 *   wx.update(dt);                     // fixed 1/60 s steps
 *   wx.addDust(x, y, n)                // a soft moss / pollen puff
 *   wx.burst(x, y, { kind: 'stars'|'sparkle'|'notes'|'confetti'|'dust'|'dots'|'splash', n, color })   // one-shot effects;
 *                                      //   dust = a pale green-cream moss / pollen puff, splash = a small ring + WATER DROPLETS
 *                                      //   thrown up in arcs (the landing patter / dew)
 *   wx.ambient { skyTop, skyMid, skyBottom (hex), tint (rgba overlay for the far / mid / ground layers only | null),
 *                light 0..1 (sunny 1, breezy 0.95, rain 0.78, rainbow 1), darkness 0..0.12 (rain),
 *                sunX, sunY (logical px, centre), sunA 0..1 (low in the rain),
 *                moonX, moonY, moonA = 0, starsA = 0 (no night), fire = 0.2 (constant, unused),
 *                wind 0..1 (always blowing RIGHT; ≈ sunny 0.15, breezy 0.9, rain 0.4, rainbow 0.15, + slow wander + gusts),
 *                  gust 0..1 → main passes it to the world every frame: world.setWind(ambient.wind) (vine + watering-can sway),
 *                rain 0..1 (rain mood → 1 over the crossfade), rainbowA 0..0.75 (rainbow mood: fades in over 3 s; `rainbow` alias),
 *                cloudGrey 0..1 (rain 1: tint the clouds grey), mood 'sunny'|'breezy'|'rain'|'rainbow', moodIndex,
 *                env (= mood: env/<layer>_<env>.svg), envFrom, envMix 0..1 (crossfade from envFrom to env), party 0..1 }
 *   wx.stars[]  always empty (no night)
 *   wx.clouds[] { type 'cloud_a'|'cloud_b', x, y (centre), s (scale of the 300×140 sprite; rain clouds grow up to × 1.25),
 *                 alpha, flipX, grey 0..1 (follows ambient.cloudGrey with a little lag) }   drift right with the wind
 *   wx.particles[] { type (= sprite: glint, mote, leaf, petal, drop, splash, sparkle, star, confetti_a, confetti_b, dot, dust,
 *                    note), sprite, x, y, size (drawn px: the sprite's LONGEST side), ar 1, r (= size / 2), rot (rad; a rain
 *                    `drop` streak / a splash droplet is rotated to its flight direction, a `leaf` / `petal` tumbles), alpha,
 *                    layer 'back'|'front', kind, color (hex tint | null), flipX? (bool, a tumbling leaf / confetti shows its back) }
 *                    SCREEN px. 'back' = drawn behind the cymbal (ambient life), 'front' = over everything.
 *                    kinds: mote, glint, twinkle (sprite sparkle), leaf (sprite leaf | petal), drop (rain streak), ring (sprite
 *                    splash: a growing ring on the lawn where a drop lands, ≤ SPLASH_MAX ambient), drip (sprite drop: a water
 *                    droplet from a splash burst), dust, note, dot, spark, confetti, fall. Sprite files: particles/<type>.svg.
 */
(function (TB) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 56, REF_AREA = 1280 * 720, FADE_TIME = 2.5, N_CLOUDS = 6, SPLASH_MAX = 14, RAINBOW_IN = 3, RAINBOW_MAX = 0.75;   // ≤ 14 ambient splash rings on the lawn
  var FIRE = 0.2;
  var NAMES = ['sunny', 'breezy', 'rain', 'rainbow'];
  var POLLEN = '#FFF1C2';   // soft gold-cream pollen
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }

  // DESIGN §0.4 skies per mood; sun positions as fractions of (W, H above the ground); clouds = how many of 6 show.
  // wind = the mood's wind level (crossfaded) · (1 + 0.1 wander) + gusts (always ≥ 0: blowing right).
  var MOODS = [
    { name: 'sunny', top: '#8FD3F5', mid: '#B9E5F9', bottom: '#E6F7FF', tint: null,
      amb: { light: 1, darkness: 0, sunX: 0.78, sunY: 0.14, sunA: 1, moonA: 0, starsA: 0, fire: FIRE, clouds: 3, cloudA: 0.9, cloudSpeed: 1, cloudGrey: 0, wind: 0.15 },
      // sunny: pollen motes drifting slowly in the warm air + a few sun glints
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 12, size: [6, 11], alpha: [0.35, 0.65], color: POLLEN },
        { kind: 'glint', sprite: 'glint', layer: 'back', count: 4, size: [10, 18], alpha: [0.6, 1], color: '#FFF8D8' }] },
    { name: 'breezy', top: '#A9C9E6', mid: '#C9DDF0', bottom: '#EAF2FA', tint: null,
      amb: { light: 0.95, darkness: 0, sunX: 0.7, sunY: 0.12, sunA: 0.9, moonA: 0, starsA: 0, fire: FIRE, clouds: 5, cloudA: 0.9, cloudSpeed: 3.2, cloudGrey: 0.12, wind: 0.9 },
      // breezy: green-gold leaves + a few pink petals blown across the garden (fast, horizontal, tumbling) + pollen motes
      emitters: [{ kind: 'leaf', sprite: 'leaf', layer: 'back', count: 8, size: [14, 24], alpha: [0.8, 1] },
        { kind: 'leaf', sprite: 'petal', layer: 'back', count: 4, size: [10, 16], alpha: [0.8, 1], color: '#F7B8CF', petal: true },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 6, size: [6, 10], alpha: [0.3, 0.55], color: POLLEN }] },
    { name: 'rain', top: '#8C9DB4', mid: '#AAB8CA', bottom: '#C9D4E2', tint: [70, 82, 104, 0.1],
      amb: { light: 0.78, darkness: 0.12, sunX: 0.8, sunY: 0.16, sunA: 0.12, moonA: 0, starsA: 0, fire: FIRE, clouds: 6, cloudA: 0.95, cloudSpeed: 0.8, cloudGrey: 1, wind: 0.4 },
      // rain: streaks over the WHOLE garden, slanted by the wind; each lands on the lawn band and leaves a splash ring
      emitters: [{ kind: 'drop', sprite: 'drop', layer: 'back', count: 80, size: [26, 40], alpha: [0.6, 0.9] }] },
    { name: 'rainbow', top: '#9FD8F2', mid: '#C8EAF8', bottom: '#F1FAFF', tint: [255, 240, 222, 0.03],
      amb: { light: 1, darkness: 0, sunX: 0.85, sunY: 0.18, sunA: 0.95, moonA: 0, starsA: 0, fire: FIRE, clouds: 3, cloudA: 0.85, cloudSpeed: 1, cloudGrey: 0.15, wind: 0.15 },
      // rainbow: soft sparkles in the fresh washed air + pollen motes
      emitters: [{ kind: 'twinkle', sprite: 'sparkle', layer: 'back', count: 8, size: [10, 18], alpha: [0.6, 1], color: '#FFF4E0' },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 8, size: [6, 11], alpha: [0.35, 0.6], color: POLLEN }] }
  ];
  MOODS.forEach(function (m) { m._top = hex(m.top); m._mid = hex(m.mid); m._bot = hex(m.bottom); m._tint = m.tint || [255, 255, 255, 0]; });
  var NUM_KEYS = ['light', 'darkness', 'sunX', 'sunY', 'sunA', 'moonA', 'starsA', 'fire', 'clouds', 'cloudA', 'cloudSpeed', 'cloudGrey', 'wind'];
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], color: '#FFD54A' },
    { kind: 'fall', sprite: 'confetti_a', alt: 'confetti_b', layer: 'front', count: 14, size: [12, 18], alpha: [0.85, 1], confetti: true }];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var DUST = ['#F4F7E2', '#E6F0C8', '#FBF6E0'];   // pale green-cream moss / pollen puffs
  var WATER = ['#E6F4FB', '#CFEAF7', '#FFFFFF'];   // splash droplets (pale blue-white)

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 14;
    this.rng = new TB.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0; this.moodTime = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = []; this.stars = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.rain = 0; this.rainbowA = 0;
    this.gust = 0; this._gustT = 0; this._gustNext = 3;
    this.shore = null; this.sea = null;
    this.fireX = this.width * 0.22; this.fireY = this.groundY - 30;
    this.ambient = {};
    this._makeClouds();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.SPLASH_MAX = SPLASH_MAX; Weather.RAINBOW_MAX = RAINBOW_MAX;
  Weather.SPRITES = ['glint', 'mote', 'leaf', 'petal', 'drop', 'splash', 'sparkle', 'star', 'confetti_a', 'confetti_b', 'dot', 'dust', 'note'];
  Weather.CLOUDS = ['cloud_a', 'cloud_b'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** The sky band (clouds): ≈ the top 40 % of the screen above the lawn. */
  P._skyBottom = function () { return Math.min(this.groundY * 0.45, this.height * 0.42); };
  /** setShore(y) = the lawn line (rain lands on [y … groundY + 40]); setShore(y0, y1) = exactly that band; anything else → default. */
  P.setShore = P.setLawn = P.setWater = function (y0, y1) {
    if (isFinite(y0) && isFinite(y1) && y1 > y0) this.shore = { y0: +y0, y1: +y1, two: true };
    else if (isFinite(y0) && (y1 === undefined || y1 === null)) this.shore = { y0: +y0, y1: null, two: false };
    else this.shore = null;
  };
  /** The lawn band {y0, y1} where rain drops land and splash (always on screen, ≥ 24 px tall). */
  P._shore = function () {
    var G = this.groundY, H = this.height, bot = Math.min(H - 2, G + 40), s = this.shore, y0, y1;
    if (s && s.two) { y0 = s.y0; y1 = s.y1; } else { y0 = s ? s.y0 : G - 120; y1 = bot; }
    y1 = Math.min(y1, H - 2); y0 = clamp(y0, 0, y1 - 24);
    return { y0: y0, y1: y1 };
  };
  /** No window panes outdoors: kept so old callers (main.js) still work. */
  P.setPanes = function () { this.panes = null; };
  P.setSea = function (y0, y1) { this.sea = isFinite(y0) && isFinite(y1) && y1 > y0 ? { y0: +y0, y1: +y1 } : null; };
  P.fireAt = function (x, y) { if (isFinite(x) && isFinite(y)) { this.fireX = x; this.fireY = y; } };

  P.resize = function (W, H, groundY) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.ly !== undefined) p.ly *= sy; if (p.y0 !== undefined) p.y0 *= sy; if (p.x0 !== undefined) p.x0 *= sx; }
    for (i = 0; i < this.clouds.length; i++) { var c = this.clouds[i]; c.x *= sx; c.y *= sy; c.y0 *= sy; }
    if (this.shore) { this.shore.y0 *= sy; if (this.shore.y1 !== null) this.shore.y1 *= sy; }
    if (this.sea) { this.sea.y0 *= sy; this.sea.y1 *= sy; }
    this.fireX *= sx; this.fireY *= sy;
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
      this.rain = i === 2 ? 1 : 0; this.rainbowA = 0;   // the rainbow always fades in over 3 s
      this.particles = this.particles.filter(function (p) { return p.group < 0; });
      this._ambient();
      this._populate(true);
      for (var c = 0; c < this.clouds.length; c++) { var cl = this.clouds[c]; cl.alpha = this._cloudTarget(cl); cl.grey = this.ambient._cloudGrey; }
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
    a.light = a._light; a.darkness = a._darkness; a.fire = a._fire; a.moonA = a._moonA; a.starsA = a._starsA;
    a.sunX = a._sunX * W; a.sunY = a._sunY * gy; a.sunA = a._sunA; a.moonX = 0.8 * W; a.moonY = 0.18 * gy;
    // wind 0..1 (blowing right): the mood level × a slow breathing wander + gusts that grow with the level
    var t = this.time, wander = Math.sin(t * 0.37) + 0.5 * Math.sin(t * 0.91 + 1.3);
    a.wind = clamp(a._wind * (1 + 0.1 * wander) + 0.12 * this.gust * (0.4 + a._wind), 0, 1);
    a.gust = this.gust;
    a.rain = this.rain; a.rainbowA = a.rainbow = this.rainbowA; a.cloudGrey = a._cloudGrey;
    a.party = this.party;
    a.moodIndex = this.mood; a.mood = a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
  };

  /** Gusts every 4–7 s (0.6 s rise, 0.8 s hold, 1.5 s decay, smooth): gust 0..1. */
  P._stepGust = function (h) {
    this._gustNext -= h;
    if (this._gustNext <= 0 && this._gustT <= 0) { this._gustT = 2.9; this._gustNext = this.rng.float(4, 7); }
    if (this._gustT > 0) {
      this._gustT = Math.max(0, this._gustT - h);
      var e = 2.9 - this._gustT;
      this.gust = e < 0.6 ? smooth(e / 0.6) : e < 1.4 ? 1 : 1 - smooth((e - 1.4) / 1.5);
    } else this.gust = 0;
  };
  /** rain / rainbow levels: rain follows the crossfade; the rainbow fades in over 3 s in the rainbow mood (up to 0.75). */
  P._stepLevels = function (h) {
    var m = this.mood;
    this.rain = m === 2 ? Math.min(1, this.rain + h / this.fadeTime) : Math.max(0, this.rain - h / this.fadeTime);
    this.rainbowA = m === 3 ? Math.max(this.rainbowA, RAINBOW_MAX * smooth(this.moodTime / RAINBOW_IN)) : Math.max(0, this.rainbowA - h / this.fadeTime);
  };

  // ---------------------------------------------------------------- clouds (a fixed set of 6; how many show + how grey follows the mood)
  P._makeClouds = function () {
    var r = this.rng;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      var s0 = r.float(0.55, 1.05);
      this.clouds.push({ type: i % 2 ? 'cloud_b' : 'cloud_a', x: r.float(0, 1) * this.width, y0: 0, y: 0, s: s0, s0: s0, alpha: 0, flipX: r.chance(0.5),
        grey: 0, v: r.float(7, 16), yf: r.float(0.06, 0.3), ph: r.float(0, TAU), rank: i });
    }
  };
  P._cloudTarget = function (c) { var a = this.ambient; return clamp(a._clouds - c.rank, 0, 1) * a._cloudA; };
  P._stepClouds = function (h) {
    var a = this.ambient, sb = this._skyBottom(), W = this.width;
    for (var i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i];
      c.grey += (a._cloudGrey - c.grey) * Math.min(1, h * 0.8);
      c.s = c.s0 * (1 + 0.25 * c.grey);   // rain clouds swell
      var wHalf = 150 * c.s;
      c.y0 = Math.max(30 + 70 * c.s, c.yf * sb * 1.6);   // in the sky band, never cut by the top edge
      c.x += (c.v * a._cloudSpeed + 30 * (a.wind || 0)) * h;   // drift + the wind
      if (c.x < -wHalf - 20) c.x = W + wHalf; else if (c.x > W + wHalf + 20) c.x = -wHalf;
      c.y = c.y0 + 4 * Math.sin(this.time * 0.2 + c.ph);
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
      for (i = 0; i < n && this.particles.length < HARD_CAP; i++) this._spawn(g, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) { var q = this.particles[i]; if (q.group === g && q.emitter === e && !q.dying) { q.dying = true; extra--; } }
      }
    }
  };
  P._live = function (p) { var tg = this._lastTargets; return tg && tg[p.group] && tg[p.group][p.emitter] > 0; };
  /** Where a rain drop lands: anywhere on the lawn band (perspective: nearer drops land lower). */
  P._landY = function () { var s = this._shore(); return this.rng.float(s.y0, s.y1); };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, H = this.height, G = this.groundY;
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.1, 0.9) * G, size: r.float(em.size[0], em.size[1]), rot: 0, ar: 1,
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU) };
    if (em.alt && r.chance(0.5)) p.sprite = p.type = em.alt;
    switch (em.kind) {
      case 'mote':   // pollen motes hanging in the warm air: a very slow rise with a lazy sway
        p.y = anywhere ? r.float(0.15, 0.95) * G : G - r.float(0, 60); p.vy = -r.float(4, 10); p.sway = r.float(6, 14); p.sw = r.float(0.3, 0.7);
        p.life = r.float(6, 11); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'glint':   // sun glints twinkling in the upper half of the garden air — party: stars anywhere in the air
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-1, 1); p.fade = 1;
        p.x = r.float(0.02, 0.98) * W; p.y = g < 4 ? r.float(0.05, 0.5) * G : r.float(0.05, 0.6) * H;
        break;
      case 'twinkle':   // rainbow: soft sparkles hanging in the fresh air, drifting slowly, twinkling
        p.x0 = r.float(0.02, 0.98) * W; p.y0 = r.float(0.08, 0.75) * G; p.x = p.x0; p.y = p.y0;
        p.life = r.float(2.2, 4); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-0.8, 0.8);
        break;
      case 'leaf':   // a leaf / petal blown across the garden: enters at the upwind (left) edge, fast and horizontal, tumbling
        p.y0 = r.float(0.1, 0.75) * G; p.y = p.y0;
        p.x = anywhere ? r.float(0, W) : -r.float(20, 60); p.depth = r.float(0.75, 1.25);
        p.spin = (r.chance(0.5) ? 1 : -1) * r.float(2.5, 6); p.rot = r.float(0, TAU); p.tumbleW = r.float(4, 9);
        p.fall = r.float(12, 30); p.flut = r.float(10, 22); p.sw = r.float(1.6, 2.8);
        if (em.petal) { p.depth *= 0.85; p.fall = r.float(8, 20); p.flut = r.float(16, 30); p.sw = r.float(2.2, 3.4); }   // lighter: flutters more, sinks slower
        break;
      case 'drop':   // fast slanted streaks over the whole garden; each lands on the lawn band (p.ly) and leaves a splash ring
        p.x = r.float(-0.15, 1.05) * W; p.depth = r.float(0.75, 1.25);
        p.vy = r.float(900, 1200) * p.depth; p.ly = this._landY();
        p.y = anywhere ? r.float(-0.05, 1) * p.ly : -r.float(10, 120);
        break;
      case 'fall':   // party confetti drifting down
        p.y = anywhere ? r.float(-0.05, 0.95) * this.height : -r.float(10, 40); p.vx = r.float(-20, 20); p.vy = r.float(50, 90); p.sway = r.float(20, 40); p.sw = r.float(1, 2.2);
        p.rotV = r.float(-4, 4); p.color = r.pick(CONFETTI); p.tumbleW = r.float(5, 11);
        break;
    }
    if (anywhere) p.fade = 1;
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  function tintOf(c) { return c && c.charAt(0) !== '#' && TB.PALETTE && TB.PALETTE[c] ? TB.PALETTE[c].base : c || null; }
  /** A splash ring on the lawn (grows × 2.6, fades); ambient (back) rings are capped at SPLASH_MAX. */
  P._ring = function (x, y, size, life, layer) {
    return { type: 'splash', sprite: 'splash', kind: 'ring', x: x, y: y, size: size, s0: size, grow: size * 1.6, rot: 0, ar: 1, alpha: 0.85, a0: 0.85, layer: layer || 'back',
      group: -1, emitter: -1, fade: 1, dying: false, age: 0, life: life, vx: 0, vy: 0, color: null, r: size / 2 };
  };
  P._rings = function () { var n = 0; for (var i = 0; i < this.particles.length; i++) if (this.particles[i].kind === 'ring' && this.particles[i].layer === 'back') n++; return n; };

  P.addDust = function (x, y, n) { this.burst(x, y, { kind: 'dust', n: n || 5 }); };

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'sparkle', n = o.n || (kind === 'splash' ? 8 : 12), r = this.rng, a, sp;
    if (kind === 'splash') {   // a small ring on the moss + water droplets thrown up in arcs
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      this.particles.push(this._ring(x, y, 22, 0.5, 'front'));
      n = Math.max(1, n - 1);
    }
    for (var i = 0; i < n; i++) {
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), ar: 1, alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: tintOf(o.color) || null, rotV: 0, g: 0, life: 1 };
      switch (kind) {
        case 'confetti':
          p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
          if (!o.color) p.color = r.pick(CONFETTI);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(260, 560);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
          break;
        case 'splash':   // water droplets (small pale blue-white `drop` streaks pointing along their flight), arcs + fall
          p.sprite = 'drop'; p.kind = 'drip'; p.size = r.float(9, 14); p.color = o.color ? tintOf(o.color) : r.pick(WATER);
          a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); sp = r.float(140, 300);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 1300; p.life = r.float(0.45, 0.7); p.ly = y + 4;
          p.rot = -Math.atan2(p.vx, p.vy);
          break;
        case 'dust':   // a pale green-cream moss / pollen puff: expands, rises a little, drifts with the breeze, fades
          p.sprite = 'dust'; p.kind = 'dust'; p.size = r.float(16, 30); p.color = o.color ? tintOf(o.color) : r.pick(DUST);
          a = r.float(-Math.PI, 0); sp = r.float(30, 110);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6; p.life = r.float(0.5, 0.9); p.rotV = r.float(-1, 1);
          break;
        case 'notes':   // little music notes float up from a ringing drum, swaying (tinted by the drum's colour)
          p.sprite = 'note'; p.kind = 'note'; p.size = r.float(16, 24); p.rot = r.float(-0.3, 0.3);
          a = r.float(-Math.PI * 0.8, -Math.PI * 0.2); sp = r.float(60, 140); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
          p.life = r.float(0.9, 1.5); p.sway = r.float(10, 24); if (!o.color) p.color = '#FFE08A';
          break;
        case 'dots':
          p.sprite = 'dot'; p.kind = 'dot'; p.size = r.float(8, 16);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(120, 320);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(0.45, 0.8); p.g = 700; p.rot = 0;
          break;
        default:   // 'sparkle' | 'stars' (any other kind → sparkle)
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
    this._stepLevels(h);
    this._ambient();
    this._stepClouds(h);
    this._lastTargets = this._targets();
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };
  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._respawn = function (p) { this._kill(p); if (this._live(p)) this._spawn(p.group, p.emitter, false); };
  P._stepP = function (p, h) {
    var W = this.width, H = this.height, G = this.groundY, a = this.ambient, wind = a.wind || 0, u;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'mote': {
        u = p.age / p.life;
        if (u >= 1 || p.y < -20) { this._respawn(p); return; }
        p.x += (p.sway * Math.cos(p.ph + p.age * p.sw) + 40 * wind) * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'twinkle':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.x = p.x0 + 14 * Math.sin(p.ph + p.age * 0.7) + 10 * wind * p.age; p.y = p.y0 + 8 * Math.sin(p.ph * 1.3 + p.age * 0.9);
        p.rot += p.rotV * h;
        p.size = p.s0 * (0.6 + 0.5 * Math.abs(Math.sin(p.ph + p.age * 2.4)));
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'leaf': {   // carried by the draught ≈ 60 + 320 px/s × wind (a breezy day ≈ 350 px/s); flutters, sinks slowly (a gust lifts
        //                it), tumbles: spins in the picture plane and flips over (flipX) as it turns edge-on
        p.vx = (60 + 320 * wind) * p.depth;
        p.y0 += (p.fall - 40 * this.gust) * h;
        p.x += p.vx * h; p.y = p.y0 + p.flut * Math.sin(p.ph + p.age * p.sw);
        p.rot += p.spin * (0.6 + 0.6 * wind) * h; p.flipX = Math.cos(p.ph + p.age * p.tumbleW) < 0;
        p.alpha = p.a0 * p.fade * clamp((p.x + 40) / 80, 0, 1);
        if (p.x > W + 40 || p.y > G + 10 || p.y < -40) { this._respawn(p); return; }
        break;
      }
      case 'drop': {   // straight fast streaks slanted by the wind; a splash ring on the lawn where each lands
        p.vx = (wind * 320 + 30) * p.depth;
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot = -Math.atan2(p.vx, p.vy);
        p.alpha = p.a0 * p.fade * this.rain;
        if (p.y >= p.ly) {
          if (this._rings() < SPLASH_MAX && this.particles.length < HARD_CAP && !p.dying && this.rain > 0.2 && p.x > -10 && p.x < W + 10) this.particles.push(this._ring(p.x, p.ly, 8, this.rng.float(0.25, 0.38)));
          if (p.dying) { this._kill(p); return; }
          p.y = -this.rng.float(10, 80); p.x = this.rng.float(-0.15, 1.05) * W; p.ly = this._landY();
        }
        break;
      }
      case 'ring':   // a splash ring: grows, fades
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.size = p.s0 + p.grow * u; p.alpha = p.a0 * (1 - u);
        break;
      case 'drip': {   // a water droplet thrown up: gravity, gone when it falls back down; points along its flight
        u = p.age / p.life;
        if (u >= 1 || (p.vy > 0 && p.y > p.ly)) { this._kill(p); return; }
        p.vy += p.g * h; p.x += p.vx * h; p.y += p.vy * h;
        p.rot = -Math.atan2(p.vx, p.vy);
        p.alpha = 1 - 0.4 * u;
        break;
      }
      case 'fall': {   // party confetti drifting down
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw) + wind * 40) * h; p.y += p.vy * h; p.rot += p.rotV * h; p.flipX = Math.cos(p.age * p.tumbleW) < 0;
        p.alpha = p.a0 * p.fade;
        if (p.y > H + 30) { this._respawn(p); return; }
        break;
      }
      case 'confetti': {   // air drag: a quick slow-down, then a gentle tumbling fall (the breeze carries it)
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var drag = Math.pow(0.15, h);
        p.vx *= drag; p.vy = p.vy * drag + 520 * h;
        p.vx += Math.sin(p.age * 5 + p.rotV) * 40 * h + wind * 60 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.tumbleW) < 0;
        p.alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        break;
      }
      case 'dust':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.1, h); p.vy = p.vy * Math.pow(0.1, h) - 20 * h;
        p.x += (p.vx + wind * 40) * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.7 + 0.8 * u); p.alpha = 0.75 * (1 - u) * Math.min(1, u * 8);
        break;
      case 'note':   // drag-limited rise with a sway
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
  };

  TB.Weather = Weather;
})(window.TB = window.TB || {});
