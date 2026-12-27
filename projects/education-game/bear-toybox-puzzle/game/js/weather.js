/* Lulu's Toy Box Puzzle — TB.Weather (headless, deterministic "time of day" moods for the toy room; DESIGN §D.4, §D.1). Node-safe.
 *
 *   const wx = new TB.Weather({ width, height, seed, groundY });
 *   wx.resize(W, H, groundY);          // world.layout.groundY
 *   wx.setWeather(i, { instant });     // 0 morning, 1 noon, 2 sunset, 3 night (2.5 s crossfade of every numeric field + the colours)
 *   wx.setParty(on, { instant })       // session-done party: confetti + gold stars + sparkles whatever the mood
 *   wx.setNightLight(x, y)             // optional: the star night-light's position (screen px) — the night's glowing dots float
 *                                      //   around it (default: 0.86 W, 0.55 groundY)
 *   wx.setLawn(y0, y1) / setWater      // kept for the old API (the rug band: nothing uses it any more; harmless)
 *   wx.update(dt);                     // fixed 1/60 s steps
 *   wx.addDust(x, y, n)                // a soft dust puff
 *   wx.burst(x, y, { kind: 'stars'|'sparkle'|'petals'|'splash'|'confetti'|'dust'|'dots'|'leaves'|'hay', n, color })   // one-shot effects
 *                                      //   'hay' = a soft RUG FUZZ puff (a piece lifted off / landing on the rug); 'petals' = tiny confetti
 *                                      //   stars (sprite 'petal', the parade / finale); 'leaves' = alias of 'petals' (no leaf sprites)
 *   wx.ambient { skyTop, skyMid, skyBottom (what the WINDOW shows), tint (room light overlay rgba string | null), light 0..1,
 *                darkness 0..0.45 (= 1 − light, for old code),
 *                sunX, sunY (NORMALISED 0..1 inside the window pane(s): x left → right, y top → bottom), sunA 0..1,
 *                moonX, moonY (normalised like the sun), moonA 0..1 (night), starsA 0..1 (window stars + the projector's star dots),
 *                lampA 0..1 (table lamp / night-light glow: sunset 0.6, night 1), beamA 0..1 (morning light beams falling in),
 *                wind −1..1 (the open-window breeze: morning ≈ 0.1, noon gusts ≤ ±0.35, sunset ≈ 0.07, night 0; > 0 blows right),
 *                  gust 0..1 → main passes wind to the world every frame: world.setWind(ambient.wind),
 *                tree (rad: the potted plant's lean about its pot = wind × 0.05 + a tiny idle sway),
 *                rain 0, rainbow 0, puddles 0 (always 0: kept so old render code never breaks), window (= lampA; `lantern` alias),
 *                mood 'morning'|'noon'|'sunset'|'night', moodIndex, env (= mood: env/<layer>_<env>.svg), envFrom, envMix 0..1, party 0..1 }
 *   wx.clouds[] { type 'cloud_a'|'cloud_b', x, y (centre, screen px across the whole width — render shows them only through the
 *                 window), s (scale of the 300×140 sprite), alpha, flipX }
 *   wx.particles[] { type (= sprite: sparkle, mote, hay, splash, droplet, star, confetti_a, confetti_b, dot, dust, petal), sprite,
 *                    x, y, size (drawn px, square), r (= size / 2), rot, alpha, layer 'back'|'front', kind, color (hex tint | null),
 *                    flipX? (−1..1 = a 3-D turn: scale x by it), glow? (dot near the night-light: draw additive / soft) }
 *                    SCREEN px. 'back' = behind the board (ambient life), 'front' = over everything (bursts, confetti). ≤ 120.
 */
(function (TB) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 56, REF_AREA = 1280 * 720, FADE_TIME = 2.5, N_CLOUDS = 6;
  var NAMES = ['morning', 'noon', 'sunset', 'night'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }

  // DESIGN §D.1 window skies per mood (top → mid → bottom of the pane) = tools/art_env.js SKYC (2-stop moods: mid = the exact midpoint,
  // so a 3-stop gradient looks identical); tint = the room light overlay over the whole scene = art_env.js TINT.
  // windBase / gusty: wind = windBase·(1 + wander) + gusty·gust·sign, so |wind| ≤ windBase·1.45 + gusty (noon ≤ 0.35, night 0).
  var MOODS = [
    { name: 'morning', top: '#9FD3F0', mid: '#CEDEE1', bottom: '#FCE9D2', tint: [255, 226, 170, 0.05],
      amb: { light: 1, sunX: 0.22, sunY: 0.68, sunA: 1, moonX: 0.75, moonY: 0.3, moonA: 0, starsA: 0, lampA: 0, beamA: 1,
        clouds: 2, cloudSpeed: 0.7, windBase: 0.08, gusty: 0.02 },
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 14, size: [6, 11], alpha: [0.35, 0.7], color: '#FFF4D6', beam: true }] },
    { name: 'noon', top: '#79C3EE', mid: '#ABDAF4', bottom: '#DDF1FB', tint: null,
      amb: { light: 1, sunX: 0.62, sunY: 0.14, sunA: 1, moonX: 0.75, moonY: 0.3, moonA: 0, starsA: 0, lampA: 0, beamA: 0.2,
        clouds: 4, cloudSpeed: 1, windBase: 0.1, gusty: 0.2 },
      emitters: [{ kind: 'glint', sprite: 'sparkle', layer: 'back', count: 6, size: [9, 16], alpha: [0.5, 0.9], color: '#FFF8E0' },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 5, size: [6, 10], alpha: [0.3, 0.55], color: '#FFFFFF' }] },
    { name: 'sunset', top: '#B7A3D6', mid: '#F6B98A', bottom: '#F9DDB6', tint: [240, 150, 80, 0.13],
      amb: { light: 0.88, sunX: 0.7, sunY: 0.78, sunA: 1, moonX: 0.75, moonY: 0.3, moonA: 0, starsA: 0, lampA: 0.6, beamA: 0,
        clouds: 3, cloudSpeed: 0.6, windBase: 0.07, gusty: 0.02 },
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 12, size: [6, 11], alpha: [0.35, 0.65], color: '#FFD9A8' }] },
    { name: 'night', top: '#26305E', mid: '#383F72', bottom: '#4B4E86', tint: [40, 44, 96, 0.35],
      amb: { light: 0.6, sunX: 0.5, sunY: 1.1, sunA: 0, moonX: 0.72, moonY: 0.26, moonA: 1, starsA: 1, lampA: 1, beamA: 0,
        clouds: 1, cloudSpeed: 0.4, windBase: 0, gusty: 0 },
      emitters: [{ kind: 'glint', sprite: 'star', layer: 'back', count: 6, size: [6, 11], alpha: [0.45, 0.85], color: '#FFF6D0', slow: true },
        { kind: 'glow', sprite: 'dot', layer: 'back', count: 6, size: [5, 10], alpha: [0.5, 0.9], color: '#FFF1C9' }] }
  ];
  MOODS.forEach(function (m) { m._top = hex(m.top); m._mid = hex(m.mid); m._bot = hex(m.bottom); m._tint = m.tint || [255, 255, 255, 0]; });
  var NUM_KEYS = ['light', 'sunX', 'sunY', 'sunA', 'moonX', 'moonY', 'moonA', 'starsA', 'lampA', 'beamA', 'clouds', 'cloudSpeed', 'windBase', 'gusty'];
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], color: '#FFD54A' },
    { kind: 'glint', sprite: 'sparkle', layer: 'front', count: 10, size: [10, 18], alpha: [0.6, 0.95], color: '#FFF6C8' }];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var DUST = ['#E8DCC6', '#D9C8AA', '#F2EADB'];                                   // soft room dust
  var PETALS = ['#F6C9D4', '#F1E1B0', '#C9D8E6', '#C6D6BC', '#E3C2C0', '#FFE9A8'];  // tiny confetti stars in muted toy-room pastels
  var FUZZ = ['#F4EADB', '#EADBC4', '#FFFFFF'];                                   // rug fuzz (cream rug)

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 14;
    this.rng = new TB.RNG(opts.seed !== undefined ? opts.seed : 7);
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
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.SPRITES = ['sparkle', 'mote', 'hay', 'splash', 'droplet', 'star', 'confetti_a', 'confetti_b', 'dot', 'dust', 'petal'];
  Weather.CLOUDS = ['cloud_a', 'cloud_b'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** The band the clouds drift in (render clips them to the window panes). */
  P._skyBottom = function () { return Math.min(this.groundY * 0.45, this.height * 0.42); };
  P._water = function () { return this.water || { y0: this.groundY - Math.min(70, 0.1 * this.height), y1: this.groundY - 2 }; };
  P.setLawn = P.setWater = function (y0, y1) { this.water = isFinite(y0) && isFinite(y1) && y1 > y0 ? { y0: +y0, y1: +y1 } : null; };
  /** The star night-light (screen px): the night's glowing dots float around it. */
  P.setNightLight = function (x, y) { this.night = isFinite(x) && isFinite(y) ? { x: +x, y: +y } : null; };
  P._nightAt = function () { return this.night || { x: 0.86 * this.width, y: 0.55 * this.groundY }; };

  P.resize = function (W, H, groundY) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.cx !== undefined) { p.cx *= sx; p.cy *= sy; } }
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
      for (var c = 0; c < this.clouds.length; c++) this.clouds[c].alpha = this._cloudTarget(this.clouds[c]);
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
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = smooth(u), a = this.ambient, k;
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
    a.light = a._light; a.darkness = clamp(1 - a._light, 0, 0.45);
    a.sunX = a._sunX; a.sunY = a._sunY; a.sunA = clamp(a._sunA, 0, 1);
    a.moonX = a._moonX; a.moonY = a._moonY; a.moonA = clamp(a._moonA, 0, 1);
    a.starsA = clamp(a._starsA, 0, 1); a.lampA = clamp(a._lampA, 0, 1); a.beamA = clamp(a._beamA, 0, 1);
    // the window breeze: a slow breathing wander + gusts (smooth noise), always within ±1 (night: exactly 0)
    var t = this.time, wander = 0.3 * Math.sin(t * 0.37) + 0.15 * Math.sin(t * 0.91 + 1.3);
    a.wind = clamp(a._windBase * (1 + wander) + a._gusty * this.gust * this._gustSign, -1, 1);
    a.gust = this.gust;
    a.tree = a.wind * 0.05 + 0.01 * Math.sin(t * 0.8);
    a.rain = 0; a.rainbow = 0; a.puddles = 0; a.window = a.lantern = a.lampA;
    a.party = this.party;
    a.moodIndex = this.mood; a.mood = a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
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

  // ---------------------------------------------------------------- clouds (a fixed set of 6; how many show follows the mood)
  P._makeClouds = function () {
    var r = this.rng;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      var c = { type: i % 2 ? 'cloud_b' : 'cloud_a', x: r.float(0, 1) * this.width, y0: 0, y: 0, s: r.float(0.5, 0.95), alpha: 0, flipX: r.chance(0.5),
        v: r.float(5, 11), yf: r.float(0.06, 0.3), ph: r.float(0, TAU), rank: i };
      this.clouds.push(c);
    }
  };
  P._cloudTarget = function (c) {
    var a = this.ambient;
    return clamp(a._clouds - c.rank, 0, 1) * (0.9 - 0.45 * a._moonA);   // night: a few faint clouds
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
      var have = counts[g][e], want = tg[g][e], n = anywhere ? want - have : Math.min(1, want - have);
      for (i = 0; i < n && this.particles.length < HARD_CAP; i++) this._spawn(g, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) { var q = this.particles[i]; if (q.group === g && q.emitter === e && !q.dying) { q.dying = true; extra--; } }
      }
    }
  };
  P._live = function (p) { var tg = this._lastTargets; return tg && tg[p.group] && tg[p.group][p.emitter] > 0; };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, G = this.groundY;
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.1, 0.9) * G, size: r.float(em.size[0], em.size[1]), rot: r.float(0, TAU),
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU) };
    switch (em.kind) {
      case 'mote':   // dust motes drifting slowly up and sideways in the light (morning: inside the slanting sun beams, upper left)
        if (em.beam) { p.x = r.float(0.08, 0.62) * W; p.y = anywhere ? r.float(0.2, 0.85) * G : r.float(0.55, 0.9) * G; }
        else p.y = anywhere ? r.float(0.2, 0.9) * G : G - r.float(10, 80);
        p.vy = -r.float(5, 12); p.sway = r.float(8, 18); p.sw = r.float(0.3, 0.7); p.rot = 0;
        p.life = r.float(7, 12); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'glint':   // sparkles in the air (noon), slow little star twinkles (night), party stars + sparkles
        p.life = em.slow ? r.float(2.0, 3.5) : r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = em.slow ? 0 : r.float(-1, 1); p.fade = 1;
        p.y = r.float(0.06, 0.6) * this.height;
        if (em.slow) p.rot = 0;
        break;
      case 'glow': {  // night: soft glowing dots floating slowly around the star night-light
        var N = this._nightAt();
        p.cx = N.x; p.cy = N.y; p.rad = r.float(30, 120); p.ang = r.float(0, TAU); p.angV = r.float(0.08, 0.22) * (r.chance(0.5) ? 1 : -1);
        p.life = r.float(4, 7); p.age = anywhere ? r.float(0, p.life) : 0; p.rot = 0; p.glow = true;
        p.x = p.cx + p.rad * Math.cos(p.ang); p.y = p.cy - 0.6 * p.rad * Math.abs(Math.sin(p.ang)) - 10;
        break;
      }
    }
    if (anywhere) p.fade = 1;
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  function tintOf(c) { return c && c.charAt(0) !== '#' && TB.PALETTE && TB.PALETTE[c] ? TB.PALETTE[c].base : c || null; }
  P._ring = function (x, y, size, life, layer) {   // a little splash ring (grows, fades) — only for the harmless 'splash' burst
    return { type: 'splash', sprite: 'splash', kind: 'ring', x: x, y: y, size: size, s0: size, grow: size * 1.6, rot: 0, alpha: 0.85, a0: 0.85, layer: layer || 'back',
      group: -1, emitter: -1, fade: 1, dying: false, age: 0, life: life, vx: 0, vy: 0, color: null };
  };

  P.addDust = function (x, y, n) { this.burst(x, y, { kind: 'dust', n: n || 5 }); };

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti', n = o.n || (kind === 'splash' ? 7 : 18), r = this.rng, a, sp;
    if (kind === 'leaves') kind = 'petals';
    if (kind === 'splash') {
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      this.particles.push(this._ring(x, y, 20, 0.45, 'front'));
      n = Math.max(1, n - 1);
    }
    for (var i = 0; i < n; i++) {
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: tintOf(o.color) || null, rotV: 0, g: 0, life: 1 };
      switch (kind) {
        case 'confetti':
          p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
          if (!o.color) p.color = r.pick(CONFETTI);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(260, 560);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
          break;
        case 'petals':   // tiny confetti stars thrown up (the parade, the finale): a quick pop, then air drag + a fluttering fall
          p.sprite = 'petal'; p.kind = 'petal'; p.size = r.float(12, 20); p.color = o.color ? tintOf(o.color) : r.pick(PETALS);
          a = r.float(-Math.PI * 0.9, -Math.PI * 0.1); sp = r.float(160, 420);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.spinW = r.float(4, 9); p.life = r.float(1.6, 2.4); p.rot = r.float(0, TAU); p.rotV = r.float(-3, 3);
          break;
        case 'splash':   // droplets (harmless; nothing in the toy room uses it)
          p.sprite = 'droplet'; p.kind = 'drip'; p.size = r.float(8, 13);
          a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); sp = r.float(140, 300);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.g = 1300; p.life = r.float(0.45, 0.7); p.rot = 0; p.ly = y + 4;
          break;
        case 'dust':   // a soft dust puff: expands, rises a little, fades
          p.sprite = 'dust'; p.kind = 'dust'; p.size = r.float(16, 30); p.color = o.color ? tintOf(o.color) : r.pick(DUST);
          a = r.float(-Math.PI, 0); sp = r.float(30, 110);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6; p.life = r.float(0.5, 0.9); p.rotV = r.float(-1, 1);
          break;
        case 'hay':   // a rug fuzz puff: little soft bits kicked up low and sideways off the rug, strong drag, then they settle back down slowly
          p.sprite = 'hay'; p.kind = 'straw'; p.size = r.float(8, 14); p.color = o.color ? tintOf(o.color) : r.pick(FUZZ);
          a = r.float(-Math.PI * 0.92, -Math.PI * 0.08); sp = r.float(70, 170);
          p.vx = Math.cos(a) * sp * 1.3; p.vy = Math.sin(a) * sp * 0.7; p.life = r.float(0.55, 0.9); p.rot = r.float(0, TAU); p.rotV = r.float(-6, 6); p.spinW = r.float(5, 10);
          p.ly = y + 2;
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
  P._respawn = function (p) { this._kill(p); if (this._live(p)) this._spawn(p.group, p.emitter, false); };
  P._stepP = function (p, h) {
    var H = this.height, a = this.ambient, wind = a.wind || 0, u;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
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
      case 'glow': {   // a slow orbit around the night-light, rising and sinking a little, twinkling
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.ang += p.angV * h;
        p.x = p.cx + p.rad * Math.cos(p.ang); p.y = p.cy - 0.6 * p.rad * Math.abs(Math.sin(p.ang)) - 10 - 6 * Math.sin(p.age * 0.9 + p.ph);
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u) * (0.75 + 0.25 * Math.sin(p.age * 2.3 + p.ph));
        break;
      }
      case 'ring':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.size = p.s0 + p.grow * u; p.alpha = p.a0 * (1 - u);
        break;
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
      case 'petal': {   // air drag (a quick slow-down), then a slow fluttering fall; spins (flipX)
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var dg = Math.pow(0.08, h);
        p.vx = p.vx * dg + (wind * 80 + 30 * Math.sin(p.age * 3 + p.rotV)) * h * 4; p.vy = p.vy * dg + 260 * h;
        p.vy = Math.min(p.vy, 70);
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.spinW);
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      }
      case 'straw': {   // rug fuzz: strong air drag, then it settles back down (≤ 40 px/s) onto the rug line and fades
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var dr = Math.pow(0.02, h);
        p.vx = p.vx * dr + wind * 40 * h; p.vy = Math.min(40, p.vy * dr + 300 * h);
        p.x += p.vx * h; p.y = Math.min(p.ly, p.y + p.vy * h); p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.spinW);
        p.alpha = u > 0.55 ? (1 - u) / 0.45 : 1;
        break;
      }
      case 'drip': {
        u = p.age / p.life;
        if (u >= 1 || (p.vy > 0 && p.y > p.ly)) { this._kill(p); return; }
        p.vy += p.g * h; p.x += p.vx * h; p.y += p.vy * h;
        p.alpha = 1 - 0.4 * u;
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

  TB.Weather = Weather;
})(window.TB = window.TB || {});
