/* Pudi's Peekaboo Bakery — PB.Weather (headless, deterministic sky through the bakery windows + indoor ambient life through
 * one day: morning → noon → sunset → starry night; DESIGN §0.7, §0.9; ported from ../puppy-cloud-drums weather into the
 * current PB.Weather API). Node-safe.
 *
 *   const wx = new PB.Weather({ width, height, seed, groundY });
 *   wx.resize(W, H, groundY);          // world.layout.groundY (= the front counter's top edge)
 *   wx.setWeather(i, { instant });     // 0 morning, 1 noon, 2 sunset, 3 night (2.5 s crossfade)
 *   wx.setParty(on, { instant })       // session-done party: confetti + gold stars whatever the mood
 *   wx.update(dt);                     // fixed 1/60 s steps
 *   wx.addDust(x, y, n)                // a flour puff
 *   wx.burst(x, y, { kind: 'stars'|'sparkle'|'notes'|'confetti'|'dust'|'dots', n, color })   // one-shot effects
 *                                      //   ('splash' and 'embers' are kept as aliases: a flour puff / golden sparkles)
 *   wx.fireAt(x, y), wx.setShore(y0, y1), wx.setSea(y0, y1) (+ setLawn / setWater) — kept for API compatibility, unused indoors
 *   wx.ambient { skyTop, skyMid, skyBottom (hex; the sky seen through the window panes), tint (rgba overlay for the far / mid /
 *                ground layers | null), light 0..1 (morning 0.97, noon 1, sunset 0.92, night 0.86 — the kitchen is lamp-lit),
 *                darkness 0, sunX, sunY (logical px, centre; morning low-left, noon high, sunset low-right), sunA 0..1,
 *                moonX, moonY, moonA 0..1 (night), starsA 0..1 (night), fire 0..1 (warm oven / pendant-lamp glow: morning 0.35,
 *                noon 0.3, sunset 0.7, night 1), wind ≈ 0.05 (indoors: a constant whisper, kept for the API), gust 0, rain 0,
 *                rainbowA 0 (= rainbow), cloudGrey 0, mood 'morning'|'noon'|'sunset'|'night', moodIndex, env (= mood:
 *                env/<layer>_<env>.svg), envFrom, envMix 0..1 (crossfade from envFrom to env), party 0..1 }
 *   wx.stars[]  { x, y, r, tw 0..1 }    the night sky's star field (draw inside the window panes with alpha starsA × (0.4 + 0.6·tw))
 *   wx.clouds[] { type 'cloud_a'|'cloud_b', x, y (centre), s (scale of the 300×140 sprite), alpha, flipX, grey 0 }   slow drift
 *   wx.particles[] { type (= sprite: mote, dust, mist, sparkle, star, confetti_a, confetti_b, dot, note, firefly), sprite, x, y,
 *                    size (drawn px: the sprite's LONGEST side), ar 1, r (= size / 2), rot, alpha, layer 'back'|'front', kind,
 *                    color (hex tint | null), flipX?, glow? }   SCREEN px. 'back' = ambient life (drawn behind the bell / pots),
 *                    'front' = over everything (bursts, party). Sprite files: particles/<type>.svg.
 *   Indoor life per mood (DESIGN §0.9): morning = warm motes in the sunbeams + drifting flour dust; noon = steam wisps rising
 *   slowly + motes; sunset = golden motes + sparkles; night = warm motes + a few star twinkles near the top.
 */
(function (PB) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 56, REF_AREA = 1280 * 720, FADE_TIME = 2.5, N_CLOUDS = 6, STAR_N = 70, WIND = 0.05;
  var NAMES = ['morning', 'noon', 'sunset', 'night'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }

  // Skies through the windows per mood (DESIGN §0.7); sun / moon positions as fractions of (W, H above the counter);
  // clouds = how many of 6 show.
  var MOODS = [
    { name: 'morning', top: '#F8D3DC', mid: '#FCE2DC', bottom: '#FFF0E0', tint: null,
      amb: { light: 0.97, sunX: 0.2, sunY: 0.34, sunA: 1, moonX: 0.8, moonY: 0.18, moonA: 0, starsA: 0, fire: 0.35, clouds: 3, cloudA: 0.85 },
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 9, size: [7, 12], alpha: [0.35, 0.65], color: '#FFF4DC' },
        { kind: 'flour', sprite: 'dust', layer: 'back', count: 6, size: [8, 14], alpha: [0.22, 0.42], color: '#FFFFFF' }] },
    { name: 'noon', top: '#8FD0F4', mid: '#B9E2F8', bottom: '#E2F5FD', tint: null,
      amb: { light: 1, sunX: 0.6, sunY: 0.1, sunA: 1, moonX: 0.8, moonY: 0.18, moonA: 0, starsA: 0, fire: 0.3, clouds: 5, cloudA: 0.92 },
      emitters: [{ kind: 'steam', sprite: 'mist', layer: 'back', count: 6, size: [38, 66], alpha: [0.18, 0.34], color: '#FFFFFF' },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 6, size: [7, 11], alpha: [0.3, 0.5], color: '#FFFFFF' }] },
    { name: 'sunset', top: '#E39AA8', mid: '#FFC59A', bottom: '#FFE6BE', tint: [255, 170, 100, 0.04],
      amb: { light: 0.92, sunX: 0.82, sunY: 0.5, sunA: 1, moonX: 0.2, moonY: 0.2, moonA: 0.12, starsA: 0.1, fire: 0.7, clouds: 3, cloudA: 0.8 },
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 10, size: [8, 13], alpha: [0.45, 0.8], color: '#FFE2A8' },
        { kind: 'twinkle', sprite: 'sparkle', layer: 'back', count: 6, size: [10, 16], alpha: [0.5, 0.9], color: '#FFE9B8' }] },
    { name: 'night', top: '#1F2550', mid: '#313A6D', bottom: '#44508A', tint: [36, 40, 96, 0.06],
      amb: { light: 0.86, sunX: 0.82, sunY: 0.7, sunA: 0, moonX: 0.78, moonY: 0.16, moonA: 1, starsA: 1, fire: 1, clouds: 2, cloudA: 0.35 },
      emitters: [{ kind: 'mote', sprite: 'mote', layer: 'back', count: 8, size: [7, 12], alpha: [0.4, 0.7], color: '#FFE9C0' },
        { kind: 'twinkle', sprite: 'star', layer: 'back', count: 5, size: [9, 15], alpha: [0.55, 0.95], color: '#FFF3B0', top: true }] }
  ];
  MOODS.forEach(function (m) { m._top = hex(m.top); m._mid = hex(m.mid); m._bot = hex(m.bottom); m._tint = m.tint || [255, 255, 255, 0]; });
  var NUM_KEYS = ['light', 'sunX', 'sunY', 'sunA', 'moonX', 'moonY', 'moonA', 'starsA', 'fire', 'clouds', 'cloudA'];
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], color: '#FFD54A' },
    { kind: 'fall', sprite: 'confetti_a', alt: 'confetti_b', layer: 'front', count: 14, size: [12, 18], alpha: [0.85, 1], confetti: true }];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var FLOUR = ['#FFFFFF', '#FBF6EC', '#F1E8D6'];   // flour puffs

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 14;
    this.rng = new PB.RNG(opts.seed !== undefined ? opts.seed : 7);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0; this.moodTime = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.clouds = []; this.stars = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.rain = 0; this.rainbowA = 0; this.gust = 0;
    this.shore = null; this.sea = null;
    this.fireX = this.width * 0.22; this.fireY = this.groundY - 30;
    this.ambient = {};
    this._makeClouds(); this._makeStars();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME; Weather.WIND = WIND;
  Weather.SPRITES = ['mote', 'dust', 'mist', 'sparkle', 'star', 'confetti_a', 'confetti_b', 'dot', 'note', 'firefly'];
  Weather.CLOUDS = ['cloud_a', 'cloud_b'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** The sky band (clouds, stars): the upper part of the screen (the windows) above the counter. */
  P._skyBottom = function () { return Math.min(this.groundY * 0.5, this.height * 0.46); };
  P.setShore = P.setLawn = P.setWater = function (y0, y1) { this.shore = isFinite(y0) && isFinite(y1) && y1 > y0 ? { y0: +y0, y1: +y1 } : null; };
  P.setSea = function (y0, y1) { this.sea = isFinite(y0) && isFinite(y1) && y1 > y0 ? { y0: +y0, y1: +y1 } : null; };
  P.fireAt = function (x, y) { if (isFinite(x) && isFinite(y)) { this.fireX = x; this.fireY = y; } };

  P.resize = function (W, H, groundY) {
    var sx = W / this.width, sy = H / this.height, i;
    for (i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.y0 !== undefined) p.y0 *= sy; if (p.x0 !== undefined) p.x0 *= sx; }
    for (i = 0; i < this.clouds.length; i++) { var c = this.clouds[i]; c.x *= sx; c.y *= sy; c.y0 *= sy; }
    this.fireX *= sx; this.fireY *= sy;
    this.width = W; this.height = H;
    this.groundY = groundY !== undefined && isFinite(groundY) ? groundY : this.groundY * sy;
    this._makeStars();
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
      for (var c = 0; c < this.clouds.length; c++) { var cl = this.clouds[c]; cl.alpha = clamp(this.ambient._clouds - cl.rank, 0, 1) * this.ambient._cloudA; }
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
    a.light = a._light; a.darkness = 0; a.fire = a._fire; a.moonA = a._moonA; a.starsA = a._starsA; a.sunA = a._sunA;
    a.sunX = a._sunX * W; a.sunY = a._sunY * gy; a.moonX = a._moonX * W; a.moonY = a._moonY * gy;
    a.wind = clamp(WIND * (1 + 0.1 * Math.sin(this.time * 0.37)), 0, 1); a.gust = 0;   // indoors: a constant whisper
    a.rain = 0; a.rainbowA = a.rainbow = 0; a.cloudGrey = 0;
    a.party = this.party;
    a.moodIndex = this.mood; a.mood = a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
  };

  // ---------------------------------------------------------------- sky: clouds (a fixed set of 6) + the star field
  P._makeClouds = function () {
    var r = this.rng;
    this.clouds = [];
    for (var i = 0; i < N_CLOUDS; i++) {
      this.clouds.push({ type: i % 2 ? 'cloud_b' : 'cloud_a', x: r.float(0, 1) * this.width, y0: 0, y: 0, s: r.float(0.55, 1.05), alpha: 0, flipX: r.chance(0.5), grey: 0,
        v: r.float(7, 16) * (r.chance(0.5) ? 1 : -1), yf: r.float(0.06, 0.3), ph: r.float(0, TAU), rank: i });
    }
  };
  /** A deterministic star field over the sky band (re-made on resize, independent of the particle rng). */
  P._makeStars = function () {
    var r = new PB.RNG(0x51a75 + Math.round(this.width) * 7 + Math.round(this.height)), n = Math.round(STAR_N * this.areaScale()), sb = this._skyBottom();
    this.stars = [];
    for (var i = 0; i < n; i++) {
      var y = sb * Math.pow(r.next(), 1.3);
      this.stars.push({ x: r.float(0, this.width), y: Math.max(4, y), r: r.chance(0.12) ? r.float(1.8, 2.6) : r.float(0.8, 1.7), tw: 1, ph: r.float(0, TAU), sp: r.float(0.8, 2.2) });
    }
  };
  P._stepSky = function (h) {
    var a = this.ambient, show = a._clouds, sb = this._skyBottom(), W = this.width, i;
    for (i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i], wHalf = 150 * c.s;
      c.y0 = Math.max(30 + 70 * c.s, c.yf * sb * 1.6);
      c.x += c.v * h;
      if (c.x < -wHalf - 20) c.x = W + wHalf; else if (c.x > W + wHalf + 20) c.x = -wHalf;
      c.y = c.y0 + 4 * Math.sin(this.time * 0.2 + c.ph);
      c.alpha += (clamp(show - c.rank, 0, 1) * a._cloudA - c.alpha) * Math.min(1, h * 1.2);
    }
    for (i = 0; i < this.stars.length; i++) { var s = this.stars[i]; s.tw = 0.5 + 0.5 * Math.sin(this.time * s.sp + s.ph); }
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
    var em = this._emitters(g)[e], r = this.rng, W = this.width, G = this.groundY, sb = this._skyBottom();
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.1, 0.9) * G, size: r.float(em.size[0], em.size[1]), rot: 0, ar: 1,
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU), glow: 0 };
    if (em.alt && r.chance(0.5)) p.sprite = p.type = em.alt;
    switch (em.kind) {
      case 'mote':   // warm dust motes drifting up slowly in the light, swaying
        p.y = anywhere ? r.float(0.15, 0.95) * G : G - r.float(0, 60); p.vy = -r.float(8, 18); p.sway = r.float(10, 24); p.sw = r.float(0.4, 0.9);
        p.life = r.float(6, 11); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'flour':   // fine flour dust drifting slowly DOWN through the morning sunbeams, turning
        p.x0 = r.float(0.03, 0.97) * W; p.x = p.x0; p.y = anywhere ? r.float(0.05, 0.9) * G : r.float(0.02, 0.3) * G; p.vy = r.float(6, 14);
        p.sway = r.float(8, 20); p.sw = r.float(0.3, 0.7); p.rotV = r.float(-0.6, 0.6); p.life = r.float(7, 12); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      case 'steam':   // steam wisps rising slowly from the oven / counter, widening, swaying, fading
        p.x0 = r.float(0.05, 0.95) * W; p.x = p.x0; p.y0 = G - r.float(20, 120); p.y = p.y0; p.vy = -r.float(12, 24); p.sway = r.float(10, 22); p.sw = r.float(0.4, 0.8);
        p.rotV = r.float(-0.25, 0.25); p.rot = r.float(-0.4, 0.4); p.life = r.float(5, 9); p.age = anywhere ? r.float(0, p.life) : 0;
        if (anywhere) p.y = p.y0 + p.vy * p.age;
        break;
      case 'twinkle':   // soft sparkles / star twinkles hanging in the air (night: near the top, by the windows)
        p.x0 = r.float(0.03, 0.97) * W; p.y0 = em.top ? r.float(0.04, 0.9) * sb : r.float(0.1, 0.8) * G; p.x = p.x0; p.y = p.y0;
        p.life = r.float(2.2, 4); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-0.8, 0.8);
        break;
      case 'glint':   // party stars
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.y = r.float(0.05, 0.6) * this.height; p.rotV = r.float(-1, 1); p.fade = 1;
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
  function tintOf(c) { return c && c.charAt(0) !== '#' && PB.PALETTE && PB.PALETTE[c] ? PB.PALETTE[c].base : c || null; }

  P.addDust = function (x, y, n) { this.burst(x, y, { kind: 'dust', n: n || 5 }); };

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'sparkle', n = o.n || 12, r = this.rng, a, sp;
    if (kind === 'splash') kind = 'dust';            // ice-band alias: a flour puff
    for (var i = 0; i < n; i++) {
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), ar: 1, alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: tintOf(o.color) || null, rotV: 0, g: 0, life: 1, glow: 0 };
      switch (kind) {
        case 'confetti':
          p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
          if (!o.color) p.color = r.pick(CONFETTI);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(260, 560);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
          break;
        case 'dust':   // a flour puff: expands, rises a little, fades
          p.sprite = 'dust'; p.kind = 'dust'; p.size = r.float(16, 30); p.color = o.color ? tintOf(o.color) : r.pick(FLOUR);
          a = r.float(-Math.PI, 0); sp = r.float(30, 110);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6; p.life = r.float(0.5, 0.9); p.rotV = r.float(-1, 1);
          break;
        case 'notes':   // little notes float up, swaying (tinted)
          p.sprite = 'note'; p.kind = 'note'; p.size = r.float(16, 24); p.rot = r.float(-0.3, 0.3);
          a = r.float(-Math.PI * 0.8, -Math.PI * 0.2); sp = r.float(60, 140); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
          p.life = r.float(0.9, 1.5); p.sway = r.float(10, 24); if (!o.color) p.color = '#FFE08A';
          break;
        case 'dots':
          p.sprite = 'dot'; p.kind = 'dot'; p.size = r.float(8, 16);
          a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); sp = r.float(120, 320);
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = r.float(0.45, 0.8); p.g = 700; p.rot = 0;
          break;
        default:   // 'sparkle' | 'stars' | 'embers' (golden sparkles)
          p.sprite = kind === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
          a = r.float(0, TAU); sp = r.float(80, 240); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - (kind === 'stars' ? 100 : 0);
          p.rotV = r.float(-3, 3); p.g = kind === 'stars' ? 300 : 0;
          if (!o.color && (kind === 'stars' || kind === 'embers')) p.color = '#FFD54A';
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
    this._ambient();
    this._stepSky(h);
    this._lastTargets = this._targets();
    this._populate(false);
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) if (i < ps.length) this._stepP(ps[i], h);
  };
  P._kill = function (p) { var i = this.particles.indexOf(p); if (i >= 0) this.particles.splice(i, 1); };
  P._respawn = function (p) { this._kill(p); if (this._live(p)) this._spawn(p.group, p.emitter, false); };
  P._stepP = function (p, h) {
    var W = this.width, H = this.height, G = this.groundY, u;
    p.age += h;
    if (p.dying) p.fade -= h / 0.8; else if (p.fade < 1) p.fade = Math.min(1, p.fade + h / 0.8);
    if (p.dying && p.fade <= 0) { this._kill(p); return; }
    switch (p.kind) {
      case 'mote': {
        u = p.age / p.life;
        if (u >= 1 || p.y < -20) { this._respawn(p); return; }
        p.x += p.sway * Math.cos(p.ph + p.age * p.sw) * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'flour': {
        u = p.age / p.life;
        if (u >= 1 || p.y > G) { this._respawn(p); return; }
        p.y += p.vy * h; p.x = p.x0 + p.sway * Math.sin(p.ph + p.age * p.sw); p.rot += p.rotV * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'steam': {   // rises, slows a little, widens, sways; fades in then out
        u = p.age / p.life;
        if (u >= 1 || p.y < -60) { this._respawn(p); return; }
        p.y += p.vy * (1 - 0.4 * u) * h; p.x = p.x0 + p.sway * Math.sin(p.ph + p.age * p.sw) * (0.4 + u); p.rot += p.rotV * h;
        p.size = p.s0 * (0.7 + 0.7 * u);
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'twinkle':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.x = p.x0 + 10 * Math.sin(p.ph + p.age * 0.7); p.y = p.y0 + 6 * Math.sin(p.ph * 1.3 + p.age * 0.9);
        p.rot += p.rotV * h;
        p.size = p.s0 * (0.6 + 0.5 * Math.abs(Math.sin(p.ph + p.age * 2.4)));
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u); p.glow = p.alpha;
        break;
      case 'glint':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'fall': {
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw)) * h; p.y += p.vy * h; p.rot += p.rotV * h; p.flipX = Math.cos(p.age * p.tumbleW) < 0;
        p.alpha = p.a0 * p.fade;
        if (p.y > H + 30) { this._respawn(p); return; }
        break;
      }
      case 'confetti': {   // air drag: a quick slow-down, then a gentle tumbling fall
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var drag = Math.pow(0.15, h);
        p.vx *= drag; p.vy = p.vy * drag + 520 * h;
        p.vx += Math.sin(p.age * 5 + p.rotV) * 40 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.tumbleW) < 0;
        p.alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        break;
      }
      case 'dust':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.1, h); p.vy = p.vy * Math.pow(0.1, h) - 20 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (0.7 + 0.8 * u); p.alpha = 0.75 * (1 - u) * Math.min(1, u * 8);
        break;
      case 'note':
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
    void W;
  };

  PB.Weather = Weather;
})(window.PB = window.PB || {});
