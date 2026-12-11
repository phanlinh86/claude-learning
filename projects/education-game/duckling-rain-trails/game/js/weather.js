/* Bibi's Rain Trails — RT.Weather (headless, deterministic times of day over the rainy back garden; DESIGN §4.3, §5.4).
 * Port of Tobi's Chalk Dots' TC.Weather (same API) made rainy. Node-safe (no DOM), fixed 1/60 s steps, seeded RT.RNG.
 *
 *   const wx = new RT.Weather({ width, height, seed, groundY, keep });
 *   wx.resize(W, H, groundY, keep?)   // world.layout.groundY; keep = [{x,y,w,h}] (bed, HUD, bubble): stars avoid them and
 *                                     // rain is thinned to 30 % inside them (70 % of the streaks are hidden while inside)
 *   wx.setGround(y0, y1, puddles?)    // optional: the lawn band where rain lands (SCREEN px; default groundY−120 … groundY+8)
 *                                     // and the puddle ellipses [{x, y, rx, ry}] (env_scenes L.puddles(W)): ripples land there
 *   wx.setWeather(i, { instant })     // 0 morning (drizzle), 1 noon (rain shower), 2 sunset (rainbow), 3 night (fireflies)
 *   wx.setParty(on, { instant })      // session-done party: stars + sparkles drift whatever the time of day
 *   wx.update(dt)                     // fixed 1/60 s steps
 *   wx.addSplash(x, y, n?, color?)    // puddle jump: water droplets with gravity + a water crown + a ripple ring
 *                                     //   (chalk-dots order addSplash(x, y, color, n) is accepted too)
 *   wx.addSoil(x, y, n?)              // mole: soil crumbs thrown up with gravity + 2 soft brown puffs
 *   wx.addSparkles(x, y, n?, color?)  // sparkle pop (butterfly trail, finish); color = hex / palette name / null
 *   wx.addPetals(x, y, n?, color?)    // bloom burst: petals in the flower's colour pop out, then flutter down
 *   wx.addPuff(x, y, n?)              // soft grey puffs
 *   wx.burst(x, y, { kind: 'confetti'|'sparkle'|'stars'|'splash'|'soil'|'petals'|'puffs', n, color })
 *   wx.particles[] { type (= sprite), sprite, x, y, size (drawn px, square), r (= size/2), rot, alpha, layer 'back'|'front',
 *                    kind, color (hex | null), tint (bool: draw the sprite tinted with color, multiply), flipX? (−1..1: scale x),
 *                    sy (y stretch: rain streaks; 1 otherwise) }  SCREEN px.
 *       sprite ∈ Weather.SPRITES = particles/<sprite>.svg (32×32). 'back' = behind the bed / Bibi (rain, ripples, ambient
 *       life), 'front' = over everything (splashes, soil, petals, sparkles, confetti).
 *       Draw: translate(x, y) · rotate(rot) · scale(flipX ?? 1, sy ?? 1) · drawImage(sprite, −size/2, −size/2, size, size).
 *   wx.stars[] { x, y, r (px), tw 0..1 } fixed positions above max(0.45·H, groundY − 420), clear of `keep`; alpha = ambient.stars · tw.
 *   wx.ambient { skyTop, skyBottom (hex, DESIGN §3), skyLilac 0..1 (sunset lilac top blend), sun 0..1 (alpha of sun.svg),
 *                moon 0..1, stars 0..1, clouds 0..1 (alpha of the white clouds cloud_a / cloud_b), rainClouds 0..1 (alpha of
 *                cloud_rain.svg), rain 0..1 (rain strength: also drives the audio rain loop), rainbow 0..1 (alpha of
 *                rainbow.svg; rises over 3 s at sunset), lamps 0..1 (gate lanterns + lit far windows), light 0..1 (overall
 *                brightness), wind (px/s, + = right), tint (rgba | null: an overlay over the backdrop), sunX, sunY, moonX,
 *                moonY (px, informative — render places them with envLayout().sun(m)), mood 'morning'|'noon'|'sunset'|'night',
 *                moodIndex, env (= mood), envFrom, envMix 0..1 (crossfade from envFrom to env), party 0..1 }
 */
(function (RT) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 72, RIPPLE_MAX = 14, REF_AREA = 1280 * 720, FADE_TIME = 2.5, STAR_N = 42, RAINBOW_IN = 3;
  var KEEP_RAIN = 0.3;   // share of rain streaks that stay visible inside the keep boxes (bed, HUD, bubble)
  var NAMES = ['morning', 'noon', 'sunset', 'night'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  /* DESIGN §3 rainy-day skies per time of day. sunX / sunY / moonX / moonY are fractions of W / H (informative). */
  var MOODS = [
    { name: 'morning', top: '#C9DDE6', bottom: '#FFF1DA', tint: [255, 236, 205, 0.04], wind: 26,
      amb: { skyLilac: 0, sun: 0.78, sunX: 0.13, sunY: 0.28, moon: 0, moonX: 0.2, moonY: 0.08, stars: 0, lamps: 0, light: 0.95, clouds: 0.85, rainClouds: 0.3, rain: 0.35, rainbow: 0 },
      emitters: [{ kind: 'rain', sprite: 'rain', layer: 'front', count: 18, size: [15, 22], alpha: [0.16, 0.26], speed: [520, 680], sy: 1.25, ripple: 0.45 },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 8, size: [6, 11], alpha: [0.35, 0.65] }] },
    { name: 'noon', top: '#9DB9CC', bottom: '#DCE8EE', tint: [80, 100, 125, 0.05], wind: 70,
      amb: { skyLilac: 0, sun: 0.22, sunX: 0.66, sunY: 0.1, moon: 0, moonX: 0.2, moonY: 0.08, stars: 0, lamps: 0, light: 0.86, clouds: 0.45, rainClouds: 1, rain: 1, rainbow: 0 },
      emitters: [{ kind: 'rain', sprite: 'rain', layer: 'front', count: 50, size: [24, 34], alpha: [0.22, 0.35], speed: [820, 1080], sy: 1.7, ripple: 0.85 }] },
    { name: 'sunset', top: '#F6A982', bottom: '#FFE3B6', tint: [255, 150, 90, 0.07], wind: 34,
      amb: { skyLilac: 1, sun: 1, sunX: 0.89, sunY: 0.38, moon: 0, moonX: 0.2, moonY: 0.08, stars: 0.1, lamps: 0.3, light: 0.9, clouds: 0.6, rainClouds: 0.18, rain: 0.12, rainbow: 1 },
      emitters: [{ kind: 'drop', sprite: 'drop', layer: 'front', count: 5, size: [7, 11], alpha: [0.55, 0.85], speed: [260, 380], ripple: 1 },
        { kind: 'petal', sprite: 'petal', layer: 'back', count: 7, size: [12, 18], alpha: [0.8, 1] },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 6, size: [6, 11], alpha: [0.35, 0.7] }] },
    { name: 'night', top: '#1F2A52', bottom: '#46527E', tint: [40, 52, 120, 0.18], wind: 14,
      amb: { skyLilac: 0, sun: 0, sunX: 0.9, sunY: 0.62, moon: 1, moonX: 0.2, moonY: 0.08, stars: 1, lamps: 1, light: 0.62, clouds: 0, rainClouds: 0, rain: 0, rainbow: 0 },
      emitters: [{ kind: 'twinkle', sprite: 'star', layer: 'back', count: 8, size: [10, 18], alpha: [0.6, 1] },
        { kind: 'firefly', sprite: 'firefly', layer: 'back', count: 12, size: [12, 18], alpha: [0.55, 1] }] }
  ];
  MOODS.forEach(function (m) { m._top = hex(m.top); m._bot = hex(m.bottom); });
  var NUM_KEYS = ['skyLilac', 'sun', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'stars', 'lamps', 'light', 'clouds', 'rainClouds', 'rain', 'wind'];
  MOODS.forEach(function (m) { m.amb.wind = m.wind; });
  var PARTY_EMIT = [{ kind: 'glint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], gold: true },
    { kind: 'glint', sprite: 'sparkle', layer: 'front', count: 10, size: [10, 18], alpha: [0.6, 0.95] }];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var GLINT = ['#FFF6C8', '#FFFFFF', '#FFF0D6'];

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 18;
    this.keep = opts.keep || null;
    this.seed = opts.seed !== undefined ? opts.seed : 7;
    this.rng = new RT.RNG(this.seed);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.stars = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.rainbow = 0; this.moodTime = 0;
    this._ground = null; this._puddles = [];
    this.ambient = {};
    this._makeStars();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.RIPPLE_MAX = RIPPLE_MAX; Weather.KEEP_RAIN = KEEP_RAIN;
  Weather.SPRITES = ['rain', 'drop', 'ripple', 'splash', 'sparkle', 'star', 'firefly', 'petal', 'leaf_a', 'mote', 'confetti_a', 'confetti_b', 'soil', 'puff'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** Wind (px/s, + = right): the mood's breeze, gusting gently. */
  P._wind = function () { var a = this.ambient, base = a && a.wind != null ? a.wind : MOODS[this.mood].wind; return base * (1 + 0.35 * Math.sin(this.time * 0.37) + 0.2 * Math.sin(this.time * 1.13 + 1)); };
  /** The band where rain lands {y0, y1} (setGround, else the strip just above the feet line). */
  P._band = function () { var G = this.groundY; return this._ground || { y0: G - 120, y1: G + 8 }; };
  P._inKeep = function (x, y) {
    var keep = this.keep; if (!keep) return false;
    for (var i = 0; i < keep.length; i++) { var K = keep[i]; if (x > K.x && x < K.x + K.w && y > K.y && y < K.y + K.h) return true; }
    return false;
  };

  /** Fixed twinkle positions in the top 45 % (deterministic per seed + size), clear of the keep boxes (+ 16 px). */
  P._makeStars = function () {
    var r = new RT.RNG((RT.RNG.hash(this.seed) ^ 0x5a17) >>> 0), W = this.width, H = this.height, keep = this.keep || [], out = [];
    var yMax = Math.max(0.45 * H, this.groundY - 420);   // portrait: the sky between the bed and the garden wall too
    var n = Math.round(STAR_N * this.areaScale() * Math.min(1.8, yMax / (0.45 * H)));
    for (var tries = 0; out.length < n && tries < n * 30; tries++) {
      var x = r.float(10, W - 10), y = r.float(8, yMax), ok = true;
      for (var i = 0; i < keep.length && ok; i++) { var K = keep[i]; if (x > K.x - 16 && x < K.x + K.w + 16 && y > K.y - 16 && y < K.y + K.h + 16) ok = false; }
      for (i = 0; i < out.length && ok; i++) if (Math.abs(out[i].x - x) < 26 && Math.abs(out[i].y - y) < 26) ok = false;
      if (ok) out.push({ x: x, y: y, r: r.float(1.2, 2.8), ph: r.float(0, TAU), hz: r.float(0.8, 2.2), tw: 1 });
    }
    this.stars = out;
  };

  P.resize = function (W, H, groundY, keep) {
    var sx = W / this.width, sy = H / this.height;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.ly != null) p.ly *= sy; }
    this.width = W; this.height = H;
    this.groundY = groundY !== undefined && groundY !== null && isFinite(groundY) ? groundY : this.groundY * sy;
    if (keep !== undefined) this.keep = keep;
    this._ground = null; this._puddles = [];   // render calls setGround again after a resize
    this._makeStars();
    this._ambient();
  };
  P.setGround = function (y0, y1, puddles) {
    if (isFinite(y0) && isFinite(y1) && y1 > y0) this._ground = { y0: y0, y1: y1 }; else this._ground = null;
    this._puddles = (puddles || []).filter(function (p) { return p && isFinite(p.x) && isFinite(p.y) && p.rx > 0 && p.ry > 0; });
  };

  P.setWeather = function (i, opts) {
    i = ((i | 0) % 4 + 4) % 4;
    var instant = opts && opts.instant;
    if (!instant && i === this.mood && this._from) return;
    this._from = this._snapshot();
    this._fromMood = this.mood;
    this.mood = this.weather = i; this.moodTime = 0;
    if (instant) {
      this._fadeU = 1; this._fromMood = i;
      for (var k = 0; k < 4; k++) this.ramp[k] = k === i ? 1 : 0;
      this.rainbow = i === 2 ? 1 : 0;
      this.particles = this.particles.filter(function (p) { return p.group < 0; });
      this._ambient();
      this._populate(true);
    } else { this._fadeU = 0; this._ambient(); }
  };
  P.setParty = function (on, opts) { this._partyT = on ? 1 : 0; if (opts && opts.instant) this.party = this._partyT; this._ambient(); };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), bot: a._bot.slice(), tint: a._tint.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };
  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = smooth(u), a = this.ambient, k;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    if (!f || u >= 1) { f = { top: m._top, bot: m._bot, tint: m.tint }; for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]]; }
    a._top = C(f.top, m._top); a._bot = C(f.bot, m._bot);
    a._tint = [L(f.tint[0], m.tint[0]), L(f.tint[1], m.tint[1]), L(f.tint[2], m.tint[2]), L(f.tint[3], m.tint[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); a[key] = a['_' + key]; }
    a.sunX = a._sunX * this.width; a.sunY = a._sunY * this.height; a.moonX = a._moonX * this.width; a.moonY = a._moonY * this.height;
    a.skyTop = toHex(a._top); a.skyBottom = toHex(a._bot);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    a.rainbow = this.rainbow;
    a.party = this.party;
    a.moodIndex = this.mood; a.mood = a.env = NAMES[this.mood]; a.envFrom = NAMES[this._fromMood]; a.envMix = s;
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
      var have = counts[g][e], want = tg[g][e], n = anywhere ? want - have : Math.min(g < 4 && this._emitters(g)[e].kind === 'rain' ? 3 : 1, want - have);
      for (i = 0; i < n && this.particles.length < HARD_CAP; i++) this._spawn(g, e, anywhere);
      if (have > want) {
        var extra = have - want;
        for (i = 0; i < this.particles.length && extra > 0; i++) { var q = this.particles[i]; if (q.group === g && q.emitter === e && !q.dying) { q.dying = true; extra--; } }
      }
    }
  };
  P._live = function (p) { var tg = this._lastTargets; return tg && tg[p.group] && tg[p.group][p.emitter] > 0; };
  /** Where a falling drop lands: on a puddle (half of the time when puddles are known) or on the lawn band. */
  P._landing = function (p) {
    var r = this.rng, B = this._band(), pz = this._puddles;
    if (pz.length && r.chance(0.5)) {
      var q = r.pick(pz), a = r.float(0, TAU), d = Math.sqrt(r.next()) * 0.8;
      p.lx = q.x + Math.cos(a) * q.rx * d; p.ly = q.y + Math.sin(a) * q.ry * d; p.onPuddle = true;
    } else { p.lx = null; p.ly = r.float(B.y0, B.y1); p.onPuddle = false; }
  };
  P._startFall = function (p, anywhere) {
    var r = this.rng, W = this.width;
    this._landing(p);
    var em = this._emitters(p.group)[p.emitter];
    p.vy = r.float(em.speed[0], em.speed[1]) * (p.kind === 'rain' ? p.depth : 1);
    var fallT = 0.25 + r.next() * 0.9;
    if (p.lx != null) {   // aim at the puddle point: start up-wind of it
      var tFall = (p.ly + 40) / p.vy;
      p.x = p.lx - this._wind() * (p.kind === 'rain' ? p.depth : 0.3) * tFall;
      p.y = anywhere ? p.ly - r.float(0.05, 1) * (p.ly + 40) : -r.float(10, 60);
    } else {
      p.x = r.float(-0.12, 1.02) * W;
      p.y = anywhere ? r.float(-0.05, 0.95) * p.ly : -r.float(10, 60 + 120 * fallT);
    }
  };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, H = this.height, G = this.groundY;
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.08, 0.85) * G, size: r.float(em.size[0], em.size[1]), rot: r.float(0, TAU),
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, tint: false, sy: 1, ph: r.float(0, TAU) };
    switch (em.kind) {
      case 'rain':   // a thin slanted streak; 30 % of them (kp) stay visible over the keep boxes
        p.depth = r.float(0.8, 1.2); p.size *= p.depth; p.a0 = Math.min(0.35, p.a0 * (0.85 + 0.15 * p.depth)); p.sy = em.sy; p.kp = r.chance(KEEP_RAIN); p.fade = 1;
        this._startFall(p, anywhere);
        break;
      case 'drop':   // sunset: the last few round drops, falling slowly from the clearing sky
        p.depth = 1; p.rot = 0; p.kp = r.chance(KEEP_RAIN);
        this._startFall(p, anywhere);
        break;
      case 'mote':   // shimmer in the drizzle / pollen at sunset: Brownian drift, slow rise
        p.life = r.float(5, 9); p.age = anywhere ? r.float(0, p.life) : 0; p.vx = r.float(-8, 8); p.vy = r.float(-6, 2); p.sw = r.float(0.3, 0.8); p.rot = 0;
        p.color = this.mood === 2 ? '#FFD9A0' : null; p.tint = !!p.color;
        break;
      case 'petal':   // pale blossom petals shaken loose by the last drops, falling through the air
        p.y = anywhere ? r.float(0.1, 0.95) * G : G - r.float(180, 340);
        if (!anywhere) p.x = r.float(-0.1, 0.95) * W;
        p.vt = r.float(26, 44); p.vy = anywhere ? p.vt : r.float(0, 10); p.sway = r.float(14, 28); p.sw = r.float(1.4, 2.4);
        p.spin = r.float(-1.2, 1.2); p.windK = r.float(0.7, 1.2);
        break;
      case 'glint':   // party stars + sparkles high in the air
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.y = r.float(0.04, 0.42) * H; p.rotV = r.float(-1, 1);
        p.color = em.gold ? '#FFD54A' : r.pick(GLINT); p.tint = true; p.fade = 1;
        break;
      case 'twinkle': {   // a bigger star sparkle on one of the fixed star positions
        var stt = this.stars.length ? r.pick(this.stars) : { x: p.x, y: 0.2 * H };
        p.x = stt.x; p.y = stt.y; p.life = r.float(1.0, 2.2); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-0.6, 0.6); p.fade = 1;
        break;
      }
      case 'firefly':   // drifts low over the lawn, the hedge and the bean poles, glowing on and off
        p.y = G - r.float(60, 300); p.life = r.float(6, 12); p.age = anywhere ? r.float(0, p.life) : 0; p.vx = r.float(-14, 14); p.vy = r.float(-8, 8);
        p.hz = r.float(0.6, 1.2); p.rot = 0;
        break;
    }
    if (anywhere) p.fade = 1;
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  P._ripples = function () { var n = 0; for (var i = 0; i < this.particles.length; i++) if (this.particles[i].kind === 'ripple' && this.particles[i].group === -2) n++; return n; };
  /** An ambient ripple ring where a drop landed (group −2; at most RIPPLE_MAX at once; never over the cap). */
  P._ripple = function (x, y, size, life, alpha) {
    if (this._ripples() >= RIPPLE_MAX || this.particles.length >= HARD_CAP) return;
    this.particles.push({ type: 'ripple', sprite: 'ripple', kind: 'ripple', x: x, y: y, size: size, s0: size, grow: size * 1.4, r: size / 2, rot: 0,
      alpha: alpha, a0: alpha, layer: 'back', group: -2, emitter: -1, fade: 1, dying: false, age: 0, life: life, vx: 0, vy: 0, color: null, tint: false, sy: 1 });
  };
  function tintOf(c) { return c && c.charAt(0) !== '#' && RT.PALETTE && RT.PALETTE[c] ? RT.PALETTE[c].base : c || null; }

  /** Puddle jump / water splash: droplets thrown up and out (gravity 1400 px/s², light drag), a crown, a ripple ring. */
  P.addSplash = function (x, y, a, b) {
    var n = typeof a === 'number' ? a : b, color = typeof a === 'number' ? b : a;
    this.burst(x, y, { kind: 'splash', n: n || 10, color: tintOf(color) });
  };
  P.addSoil = function (x, y, n) { this.burst(x, y, { kind: 'soil', n: n || 8 }); };
  P.addSparkles = function (x, y, n, color) { this.burst(x, y, { kind: 'sparkle', n: n || 8, color: tintOf(color) }); };
  P.addPetals = function (x, y, n, color) { this.burst(x, y, { kind: 'petals', n: n || 8, color: tintOf(color) }); };
  P.addPuff = function (x, y, n) { this.burst(x, y, { kind: 'puffs', n: n || 3 }); };

  P._fx = function (o) {   // a one-shot effect particle (group −1)
    if (this.particles.length >= HARD_CAP) this._dropOldest();
    var p = { type: 'sparkle', sprite: 'sparkle', x: 0, y: 0, size: 14, rot: 0, alpha: 1, layer: 'front', kind: 'spark',
      group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: null, tint: false, sy: 1, rotV: 0, g: 0, life: 1 };
    for (var k in o) p[k] = o[k];
    p.type = p.sprite; p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti', n = o.n || 18, r = this.rng, col = tintOf(o.color), i, a, s;
    if (kind === 'splash') {
      this._fx({ sprite: 'splash', kind: 'crown', x: x, y: y - 10, size: 40, life: 0.42, grow: 1.5 });
      this._fx({ sprite: 'ripple', kind: 'ring', x: x, y: y + 2, size: 46, life: 0.8, grow: 60, a0: 0.9 });
      for (i = 0; i < n; i++) {
        a = r.float(-Math.PI * 0.9, -Math.PI * 0.1); s = r.float(180, 420);
        this._fx({ sprite: 'drop', kind: 'dot', x: x + r.float(-8, 8), y: y - 4, size: r.float(8, 14), vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: r.float(0.5, 0.85), g: 1400, color: col, tint: !!col });
      }
      return;
    }
    if (kind === 'soil') {
      for (i = 0; i < n; i++) {
        a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); s = r.float(140, 320);
        this._fx({ sprite: 'soil', kind: 'dot', x: x + r.float(-10, 10), y: y, size: r.float(8, 14), rot: r.float(0, TAU), rotV: r.float(-8, 8),
          vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: r.float(0.55, 0.9), g: 1300 });
      }
      for (i = 0; i < 2; i++) this._fx({ sprite: 'puff', kind: 'puff', x: x + r.float(-14, 14), y: y - 6, size: r.float(22, 30), rot: r.float(0, TAU), rotV: r.float(-1, 1),
        vx: r.float(-40, 40), vy: -r.float(20, 50), life: r.float(0.8, 1.1), grow: r.float(1.6, 2.2), color: '#B9A48C', tint: true });
      return;
    }
    for (i = 0; i < n; i++) {
      var p = this._fx({ x: x, y: y, rot: r.float(0, TAU), color: col, tint: !!col });
      if (kind === 'confetti') {
        p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
        if (!col) p.color = r.pick(CONFETTI); p.tint = true;
        a = r.float(-Math.PI * 0.95, -Math.PI * 0.05); s = r.float(320, 680);
        p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
      } else if (kind === 'petals') {   // pop outward (strong drag), then flutter down at ≈ 40 px/s, see-sawing
        p.sprite = 'petal'; p.kind = 'petalBurst'; p.size = r.float(12, 18);
        a = r.float(0, TAU); s = r.float(120, 260);
        p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 60; p.life = r.float(1.5, 2.1); p.sway = r.float(18, 30); p.sw = r.float(2, 3); p.ph = r.float(0, TAU);
      } else if (kind === 'puffs') {
        p.sprite = 'puff'; p.kind = 'puff'; p.size = r.float(16, 24); p.tint = !!col;
        p.x = x + r.float(-6, 6); p.y = y + r.float(-4, 4);
        p.vx = r.float(-60, 60); p.vy = -r.float(20, 55); p.life = r.float(0.9, 1.3); p.rotV = r.float(-1, 1); p.grow = r.float(1.8, 2.6);
      } else {   // 'sparkle' | 'stars'
        p.sprite = kind === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
        a = r.float(0, TAU); s = r.float(80, 240); p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - (kind === 'stars' ? 100 : 0);
        p.rotV = r.float(-3, 3); p.g = kind === 'stars' ? 300 : 0;
        if (!col && kind === 'stars') { p.color = '#FFD54A'; p.tint = true; }
      }
      p.type = p.sprite; p.s0 = p.size; p.r = p.size / 2;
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
    // the rainbow rises over 3 s once the sunset has begun; it fades with the crossfade otherwise
    this.rainbow = this.mood === 2 ? Math.max(this.rainbow, smooth(this.moodTime / RAINBOW_IN)) : Math.max(0, this.rainbow - h / ft);
    this._ambient();
    for (k = 0; k < this.stars.length; k++) { var s = this.stars[k]; s.tw = 0.6 + 0.4 * Math.sin(s.ph + s.hz * TAU * this.time); }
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
      case 'rain': case 'drop': {   // straight fast fall slanted by the wind; a ripple ring where it lands
        var wind = this._wind() * (p.kind === 'rain' ? p.depth : 0.3);
        if (p.kind === 'drop') p.vy += 500 * h;
        p.vx = wind; p.x += p.vx * h; p.y += p.vy * h;
        if (p.kind === 'rain') p.rot = -Math.atan2(p.vx, p.vy);
        var hide = !p.kp && this._inKeep(p.x, p.y);
        p.alpha = hide ? 0 : p.a0 * p.fade;
        if (p.y >= p.ly) {
          var em = this._emitters(p.group)[p.emitter] || {}, under = !p.kp && this._inKeep(p.x, p.ly);
          if (!p.dying && !under && this.rng.chance((em.ripple || 0) * (p.onPuddle ? 1 : 0.35)))
            this._ripple(p.x, p.ly, p.onPuddle ? this.rng.float(12, 18) : this.rng.float(8, 12), this.rng.float(0.35, 0.55), p.onPuddle ? 0.85 : 0.55);
          if (p.dying || !this._live(p)) { this._kill(p); return; }
          this._startFall(p, false);
        }
        break;
      }
      case 'ripple': case 'ring':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.size = p.s0 + p.grow * (1 - Math.pow(1 - u, 2));   // grow = px added over the life
        p.alpha = p.a0 * (1 - u);
        break;
      case 'crown':   // the water crown pops up and widens, then sinks back
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.size = p.s0 * (0.6 + (p.grow - 0.6) * Math.sin(Math.PI * 0.5 * Math.min(1, u * 1.6)));
        p.sy = 0.6 + 0.6 * Math.sin(Math.PI * u);
        p.alpha = u > 0.55 ? (1 - u) / 0.45 : 1;
        break;
      case 'mote': {
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.vx += Math.sin(p.ph + p.age * p.sw * 2.1) * 6 * h; p.vy += (Math.cos(p.ph * 1.3 + p.age * p.sw * 1.7) * 6 - 1.5) * h;
        p.vx *= Math.pow(0.6, h); p.vy *= Math.pow(0.6, h);
        p.x += p.vx * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'petal': {   // falls toward terminal speed, carried by the wind, see-sawing and spinning
        var wd = this._wind() * p.windK, osc = Math.sin(p.ph + p.age * p.sw);
        p.vy += (p.vt - p.vy) * Math.min(1, h * 2.5);
        p.x += (wd + p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.y += p.vy * (0.7 + 0.45 * Math.abs(osc)) * h;
        p.rot = 0.5 * osc + p.spin * p.age * 0.4;
        p.flipX = Math.cos(p.ph + p.age * p.sw * 0.5);
        p.alpha = p.a0 * p.fade * clamp((G - p.y) / 40, 0, 1);
        if (p.x > W + 40) p.x = -40; else if (p.x < -40) p.x = W + 40;
        if (p.y > G) { this._respawn(p); return; }
        break;
      }
      case 'glint': case 'twinkle':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      case 'firefly': {
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.vx += Math.sin(p.ph + p.age * 1.7) * 18 * h; p.vy += Math.cos(p.ph * 0.7 + p.age * 1.3) * 14 * h;
        p.vx *= Math.pow(0.5, h); p.vy *= Math.pow(0.5, h);
        p.x += p.vx * h; p.y += p.vy * h;
        p.y = clamp(p.y, G - 320, G - 30);
        if (p.x > W + 20) p.x = -20; else if (p.x < -20) p.x = W + 20;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u) * (0.35 + 0.65 * Math.max(0, Math.sin(p.ph + p.age * p.hz * TAU)));
        break;
      }
      case 'confetti': {   // air: light drag, gravity, tumbling flutter
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var drag = Math.pow(0.35, h);
        p.vx *= drag; p.vy = p.vy * drag + 700 * h;
        p.vx += Math.sin(p.age * 5 + p.rotV) * 40 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.flipX = Math.cos(p.age * p.tumbleW);
        p.alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        break;
      }
      case 'petalBurst': {   // pop out (drag kills the push fast), then a slow see-saw fall
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        p.vx *= Math.pow(0.05, h); p.vy += (40 - p.vy) * Math.min(1, h * 3.5);
        var sw2 = Math.sin(p.ph + p.age * p.sw);
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw) * Math.min(1, p.age * 2)) * h; p.y += p.vy * h;
        p.rot = 0.7 * sw2; p.flipX = Math.cos(p.ph + p.age * p.sw * 0.6);
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      }
      case 'dot':   // droplet / soil crumb: ballistic, a little air drag
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.4, h); p.vy = p.vy * Math.pow(0.4, h) + p.g * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += (p.rotV || 0) * h;
        if (p.sprite === 'drop') p.rot = 0;   // drops stay upright
        p.size = p.s0 * (1 - 0.35 * u); p.alpha = u > 0.6 ? (1 - u) / 0.4 : 1;
        break;
      case 'puff':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.15, h); p.vy = p.vy * Math.pow(0.3, h) - 10 * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (1 + (p.grow - 1) * (1 - Math.pow(1 - u, 2)));
        p.alpha = 0.75 * Math.min(1, u * 10) * (1 - u);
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

  RT.Weather = Weather;
})(window.RT = window.RT || {});
