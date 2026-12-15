/* Bon's Treasure Trails — DT.Weather (headless, deterministic weather over the Dragon Rock cove; DESIGN §0.5, §4.3, §5.4).
 * Port of Bibi's Rain Trails' weather (same API) with the moods sunny | breezy | rain | rainbow (all daytime: no stars, no moon,
 * no fireflies). Node-safe (no DOM), fixed 1/60 s steps, seeded DT.RNG.
 *
 *   const wx = new DT.Weather({ width, height, seed, groundY, keep });
 *   wx.resize(W, H, groundY, keep?)   // world.layout.groundY; keep = [{x,y,w,h}] (map, HUD, bubble): rain is thinned to 30 %
 *                                     // inside them (70 % of the streaks are hidden while inside)
 *   wx.setGround(y0, y1, pools?, sea?) // the beach band where rain lands (SCREEN px; default groundY−120 … groundY+8), the tide
 *                                     // pool ellipses [{x, y, rx, ry}] (env_scenes L.puddles(W)) and the sea band {y0, y1}
 *                                     // (env_scenes L.seaBand): rain rings land on pools / sea, sun glints twinkle on the sea
 *   wx.setWeather(i, { instant })     // 0 sunny, 1 breezy, 2 rain, 3 rainbow (2.5 s crossfade; the rainbow rises over 3 s)
 *   wx.setParty(on, { instant })      // session-done party: gold stars + sparkles drift whatever the weather
 *   wx.update(dt)                     // fixed 1/60 s steps
 *   wx.addSplash(x, y, n?, color?)    // sea-water droplets with gravity + a water crown + a ripple ring
 *                                     //   (order addSplash(x, y, color, n) is accepted too)
 *   wx.addSoil(x, y, n?)              // crab: damp sand crumbs thrown up with gravity + 2 soft sand puffs (name kept)
 *   wx.addSparkles(x, y, n?, color?)  // sparkle pop; color = hex / palette name / null
 *   wx.addPetals(x, y, n?, color?)    // flag pop: confetti petals in that colour pop out, then flutter down
 *   wx.addPuff(x, y, n?)              // soft puffs
 *   wx.addFirework(x, y, colors?)     // Bon's loop-the-loop: a flash + 2 rings (24 + 16) of sparks, gravity + fade, colours cycle
 *                                     //   through `colors` (hex or palette names; default gold + cream + the answer colours)
 *   wx.addFeathers(x, y, n?)          // seagull tap: white feathers see-sawing down
 *   wx.addCoins(x, y, n?)             // little gold coin glints popping up, spinning, falling (+ a few sparkles)
 *   wx.burst(x, y, { kind: 'confetti'|'sparkle'|'stars'|'splash'|'soil'|'sand'|'petals'|'puffs'|'firework'|'feathers'|'coins',
 *                    n, color, colors })
 *   wx.particles[] { type (= sprite), sprite, x, y, size (drawn px, square), r (= size/2), rot, alpha, layer 'back'|'front',
 *                    kind, color (hex | null), tint (bool: draw the sprite tinted with color, multiply), flipX? (−1..1: scale x),
 *                    sy (y stretch: rain streaks; 1 otherwise) }  SCREEN px.
 *       sprite ∈ Weather.SPRITES = particles/<sprite>.svg (32×32). 'back' = behind the map / Bon (rings, glints, leaves, sand,
 *       motes), 'front' = over everything (rain, drops and every burst).
 *       Draw: translate(x, y) · rotate(rot) · scale(flipX ?? 1, sy ?? 1) · drawImage(sprite, −size/2, −size/2, size, size).
 *   wx.stars[]  []  (always empty: daytime only; kept for the API)
 *   wx.ambient { skyTop, skyBottom (hex, DESIGN §0.3), skyLilac 0 (kept), sun 0..1 (alpha of sun.svg), moon 0, stars 0,
 *                clouds 0..1 (alpha of the white clouds cloud_a / cloud_b at L.clouds), extraClouds 0..1 (alpha of the extra
 *                white clouds at L.moreClouds: breezy), rainClouds 0..1 (alpha of cloud_rain.svg), cloudX (px: the clouds'
 *                drift offset; 6 px/s × cloudSpeed, faster when breezy), cloudSpeed, rain 0..1 (rain strength: also the audio
 *                rain loop), rainbow 0..1 (alpha of rainbow.svg; rises over 3 s), lamps 0..1 (bridge lanterns + the cave glow:
 *                rain), glint 0..1 (sun glints on the sea), wind 0..1 (render sways palms / lanterns / flags; |windPx| / 100),
 *                windPx (px/s, + = right, gusting), light 0..1 (overall brightness), tint (rgba | null: an overlay over the
 *                backdrop), sunX, sunY (px, informative — render places the sun with envLayout().sun(m)), moonX, moonY (0),
 *                mood 'sunny'|'breezy'|'rain'|'rainbow', moodIndex, env (= mood), envFrom, envMix 0..1, party 0..1 }
 */
(function (DT) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 72, RIPPLE_MAX = 14, REF_AREA = 1280 * 720, FADE_TIME = 2.5, RAINBOW_IN = 3;
  var KEEP_RAIN = 0.3;   // share of rain streaks that stay visible inside the keep boxes (map, HUD, bubble)
  var NAMES = ['sunny', 'breezy', 'rain', 'rainbow'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  /* DESIGN §0.3 skies per weather. sunX / sunY are fractions of W / H (informative). windPx = the mean breeze (px/s). */
  var MOODS = [
    { name: 'sunny', top: '#7EC8F0', bottom: '#E9F7FF', tint: [255, 240, 210, 0.03],
      amb: { sun: 1, sunX: 0.72, sunY: 0.1, lamps: 0, light: 1, clouds: 0.95, extraClouds: 0, rainClouds: 0, rain: 0, glint: 1, windPx: 18, cloudSpeed: 1 },
      emitters: [{ kind: 'glint', sprite: 'sparkle', layer: 'back', count: 12, size: [8, 15], alpha: [0.6, 1], color: '#FFFBEA' },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 6, size: [6, 11], alpha: [0.3, 0.55] }] },
    { name: 'breezy', top: '#9CD3EE', bottom: '#F2F8F2', tint: null,
      amb: { sun: 0.9, sunX: 0.66, sunY: 0.1, lamps: 0, light: 0.98, clouds: 1, extraClouds: 1, rainClouds: 0, rain: 0, glint: 0.45, windPx: 90, cloudSpeed: 3.4 },
      emitters: [{ kind: 'leaf', sprite: 'leaf_a', layer: 'back', count: 10, size: [18, 27], alpha: [0.85, 1] },
        { kind: 'grain', sprite: 'sand', layer: 'back', count: 16, size: [12, 18], alpha: [0.6, 0.95] },
        { kind: 'glint', sprite: 'sparkle', layer: 'back', count: 5, size: [7, 12], alpha: [0.5, 0.85], color: '#FFFFFF' }] },
    { name: 'rain', top: '#8FA6B8', bottom: '#D5DEE4', tint: [70, 90, 115, 0.07],
      amb: { sun: 0, sunX: 0.6, sunY: 0.1, lamps: 1, light: 0.86, clouds: 0.4, extraClouds: 0, rainClouds: 1, rain: 1, glint: 0, windPx: 46, cloudSpeed: 0.8 },
      emitters: [{ kind: 'rain', sprite: 'rain', layer: 'front', count: 55, size: [24, 34], alpha: [0.22, 0.35], speed: [820, 1080], sy: 1.7, ripple: 0.85 }] },
    { name: 'rainbow', top: '#8ACFEF', bottom: '#FFF0D8', tint: [255, 236, 214, 0.04],
      amb: { sun: 0.95, sunX: 0.78, sunY: 0.12, lamps: 0.15, light: 0.97, clouds: 0.8, extraClouds: 0.35, rainClouds: 0.22, rain: 0.08, glint: 0.8, windPx: 26, cloudSpeed: 1.2 },
      emitters: [{ kind: 'drop', sprite: 'drop', layer: 'front', count: 4, size: [7, 11], alpha: [0.55, 0.85], speed: [260, 380], ripple: 1 },
        { kind: 'glint', sprite: 'sparkle', layer: 'back', count: 10, size: [9, 16], alpha: [0.6, 1], color: '#FFF4E0' },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 7, size: [6, 11], alpha: [0.35, 0.7], color: '#FFF2D6' }] }
  ];
  MOODS.forEach(function (m) { m._top = hex(m.top); m._bot = hex(m.bottom); m.tint = m.tint || [255, 255, 255, 0]; m.wind = m.amb.windPx; });
  var NUM_KEYS = ['sun', 'sunX', 'sunY', 'lamps', 'light', 'clouds', 'extraClouds', 'rainClouds', 'rain', 'glint', 'windPx', 'cloudSpeed'];
  var PARTY_EMIT = [{ kind: 'pglint', sprite: 'star', layer: 'front', count: 10, size: [12, 20], alpha: [0.6, 0.95], gold: true },
    { kind: 'pglint', sprite: 'sparkle', layer: 'front', count: 10, size: [10, 18], alpha: [0.6, 0.95] }];
  var CONFETTI = ['#E84A4A', '#FF9A2E', '#FFD23F', '#4CC26B', '#3C8DE8', '#8E44AD', '#FF8FC0'];
  var FIREWORK = ['#F7B733', '#FFE59A', '#E84A4A', '#3C8DE8', '#4CC26B', '#FF8FC0', '#FFFFFF'];
  var GLINT = ['#FFF6C8', '#FFFFFF', '#FFF0D6'];

  function Weather(opts) {
    opts = opts || {};
    this.width = opts.width || 1280; this.height = opts.height || 720;
    this.groundY = opts.groundY || this.height - 18;
    this.keep = opts.keep || null;
    this.seed = opts.seed !== undefined ? opts.seed : 7;
    this.rng = new DT.RNG(this.seed);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.stars = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.rainbow = 0; this.moodTime = 0; this.cloudX = 0;
    this._ground = null; this._puddles = []; this._seaBand = null;
    this.ambient = {};
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.RIPPLE_MAX = RIPPLE_MAX; Weather.KEEP_RAIN = KEEP_RAIN;
  Weather.SPRITES = ['rain', 'drop', 'ripple', 'splash', 'sparkle', 'star', 'firefly', 'petal', 'leaf_a', 'mote', 'confetti_a', 'confetti_b',
    'soil', 'puff', 'feather', 'coin', 'sand', 'spark'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** Wind (px/s, + = right): the weather's breeze, gusting (breezy gusts harder). */
  P._wind = function () {
    var a = this.ambient, base = a && a._windPx != null ? a._windPx : MOODS[this.mood].wind, t = this.time;
    return base * (1 + 0.3 * Math.sin(t * 0.37) + 0.18 * Math.sin(t * 1.13 + 1) + 0.12 * Math.sin(t * 2.7 + 2));
  };
  /** The band where rain lands {y0, y1} (setGround, else the strip just above the feet line). */
  P._band = function () { var G = this.groundY; return this._ground || { y0: G - 120, y1: G + 8 }; };
  /** The sea band {y0, y1} (setGround's 4th argument, else a guess above the beach). */
  P._sea = function () { var G = this.groundY, B = this._band(); return this._seaBand || { y0: Math.max(0, B.y0 - 200), y1: B.y0 }; };
  P._inKeep = function (x, y) {
    var keep = this.keep; if (!keep) return false;
    for (var i = 0; i < keep.length; i++) { var K = keep[i]; if (x > K.x && x < K.x + K.w && y > K.y && y < K.y + K.h) return true; }
    return false;
  };

  P.resize = function (W, H, groundY, keep) {
    var sx = W / this.width, sy = H / this.height;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; if (p.ly != null) p.ly *= sy; }
    this.width = W; this.height = H;
    this.groundY = groundY !== undefined && groundY !== null && isFinite(groundY) ? groundY : this.groundY * sy;
    if (keep !== undefined) this.keep = keep;
    this._ground = null; this._puddles = []; this._seaBand = null;   // render calls setGround again after a resize
    this.stars = [];
    this._ambient();
  };
  P.setGround = function (y0, y1, puddles, sea) {
    if (isFinite(y0) && isFinite(y1) && y1 > y0) this._ground = { y0: y0, y1: y1 }; else this._ground = null;
    this._puddles = (puddles || []).filter(function (p) { return p && isFinite(p.x) && isFinite(p.y) && p.rx > 0 && p.ry > 0; });
    this._seaBand = sea && isFinite(sea.y0) && isFinite(sea.y1) && sea.y1 > sea.y0 ? { y0: sea.y0, y1: sea.y1 } : null;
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
      this.rainbow = i === 3 ? 1 : 0;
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
    var wp = this._wind();
    a.windPx = wp; a.wind = clamp(Math.abs(wp) / 100, 0, 1);
    a.sunX = a._sunX * this.width; a.sunY = a._sunY * this.height; a.moonX = 0; a.moonY = 0;
    a.skyLilac = 0; a.moon = 0; a.stars = 0;
    a.skyTop = toHex(a._top); a.skyBottom = toHex(a._bot);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
    a.cloudX = this.cloudX;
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
  /** Where a falling drop lands: a tide pool (40 % when pools are known), the sea (35 %), else the beach band. */
  P._landing = function (p) {
    var r = this.rng, B = this._band(), pz = this._puddles, u = r.next();
    if (pz.length && u < 0.4) {
      var q = r.pick(pz), a = r.float(0, TAU), d = Math.sqrt(r.next()) * 0.8;
      p.lx = q.x + Math.cos(a) * q.rx * d; p.ly = q.y + Math.sin(a) * q.ry * d; p.onPuddle = true; p.onSea = false;
    } else if (u < 0.75) {
      var S = this._sea(); p.lx = null; p.ly = r.float(S.y0 + 0.15 * (S.y1 - S.y0), S.y1); p.onPuddle = false; p.onSea = true;
    } else { p.lx = null; p.ly = r.float(B.y0, B.y1); p.onPuddle = false; p.onSea = false; }
  };
  P._startFall = function (p, anywhere) {
    var r = this.rng, W = this.width;
    p.kp = r.chance(KEEP_RAIN);   // re-rolled per fall, so ≈ 30 % of the rain shows over the keep boxes at any time
    this._landing(p);
    var em = this._emitters(p.group)[p.emitter];
    p.vy = r.float(em.speed[0], em.speed[1]) * (p.kind === 'rain' ? p.depth : 1);
    var fallT = 0.25 + r.next() * 0.9;
    if (p.lx != null) {   // aim at the pool point: start up-wind of it
      var tFall = (p.ly + 40) / p.vy;
      p.x = p.lx - this._wind() * (p.kind === 'rain' ? p.depth : 0.3) * tFall;
      p.y = anywhere ? p.ly - r.float(0.05, 1) * (p.ly + 40) : -r.float(10, 60);
    } else {
      p.x = r.float(-0.12, 1.02) * W;
      p.y = anywhere ? r.float(-0.05, 0.95) * p.ly : -r.float(10, 60 + 120 * fallT);
    }
  };
  P._spawn = function (g, e, anywhere) {
    var em = this._emitters(g)[e], r = this.rng, W = this.width, H = this.height, G = this.groundY, wnd = this._wind();
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.08, 0.85) * G, size: r.float(em.size[0], em.size[1]), rot: r.float(0, TAU),
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, tint: !!em.color, sy: 1, ph: r.float(0, TAU) };
    switch (em.kind) {
      case 'rain':   // a thin slanted streak; 30 % of them (kp) stay visible over the keep boxes
        p.depth = r.float(0.8, 1.2); p.size *= p.depth; p.a0 = Math.min(0.35, p.a0 * (0.85 + 0.15 * p.depth)); p.sy = em.sy; p.fade = 1;
        p.color = null; p.tint = false;
        this._startFall(p, anywhere);
        break;
      case 'drop':   // rainbow: the last few round drops, falling slowly from the clearing sky
        p.depth = 1; p.rot = 0; p.tint = false;
        this._startFall(p, anywhere);
        break;
      case 'glint': {   // a sun glint twinkling on the sea (bigger nearer the shore)
        var S = this._sea(), v = r.next();
        p.y = S.y0 + (S.y1 - S.y0) * (0.04 + 0.92 * v * v); p.size *= 0.7 + 0.5 * (p.y - S.y0) / Math.max(1, S.y1 - S.y0);
        p.life = r.float(0.7, 1.6); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-0.5, 0.5); p.rot = 0; p.fade = 1;
        break;
      }
      case 'mote':   // sun dust / after-rain shimmer: Brownian drift, slow rise
        p.life = r.float(5, 9); p.age = anywhere ? r.float(0, p.life) : 0; p.vx = r.float(-8, 8); p.vy = r.float(-6, 2); p.sw = r.float(0.3, 0.8); p.rot = 0;
        break;
      case 'leaf':   // breezy: palm leaflets blown across — they enter up-wind, flutter, a gust lifts them
        p.y = anywhere ? r.float(0.08, 0.8) * G : r.float(0.05, 0.6) * G;
        if (!anywhere) p.x = wnd >= 0 ? -r.float(20, 80) : W + r.float(20, 80);
        p.vt = r.float(22, 40); p.vy = r.float(-10, 10); p.sway = r.float(14, 28); p.sw = r.float(1.6, 2.8);
        p.spin = r.float(-2, 2); p.windK = r.float(1.1, 1.7);
        break;
      case 'grain': {   // breezy: sand grains skimming low over the beach, hopping
        var B = this._band();
        p.y0 = r.float(B.y0 + 4, B.y1 - 4); p.y = p.y0; p.rot = r.float(0, TAU);
        if (!anywhere) p.x = wnd >= 0 ? -r.float(10, 120) : W + r.float(10, 120);
        p.k = r.float(2.2, 3.4); p.hop = r.float(6, 16); p.hz = r.float(2, 4); p.life = r.float(1.4, 3); p.age = anywhere ? r.float(0, p.life) : 0;
        break;
      }
      case 'pglint':   // party stars + sparkles high in the air
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.y = r.float(0.04, 0.42) * H; p.rotV = r.float(-1, 1);
        p.color = em.gold ? '#FFD54A' : r.pick(GLINT); p.tint = true; p.fade = 1;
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
  function tintOf(c) { return c && c.charAt(0) !== '#' && DT.PALETTE && DT.PALETTE[c] ? DT.PALETTE[c].base : c || null; }

  P.addSplash = function (x, y, a, b) {
    var n = typeof a === 'number' ? a : b, color = typeof a === 'number' ? b : a;
    this.burst(x, y, { kind: 'splash', n: n || 10, color: tintOf(color) });
  };
  P.addSoil = function (x, y, n) { this.burst(x, y, { kind: 'soil', n: n || 8 }); };
  P.addSparkles = function (x, y, n, color) { this.burst(x, y, { kind: 'sparkle', n: n || 8, color: tintOf(color) }); };
  P.addPetals = function (x, y, n, color) { this.burst(x, y, { kind: 'petals', n: n || 8, color: tintOf(color) }); };
  P.addPuff = function (x, y, n) { this.burst(x, y, { kind: 'puffs', n: n || 3 }); };
  P.addFirework = function (x, y, colors) { this.burst(x, y, { kind: 'firework', colors: colors }); };
  P.addFeathers = function (x, y, n) { this.burst(x, y, { kind: 'feathers', n: n || 5 }); };
  P.addCoins = function (x, y, n) { this.burst(x, y, { kind: 'coins', n: n || 6 }); };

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
    if (kind === 'soil' || kind === 'sand') {
      for (i = 0; i < n; i++) {
        a = r.float(-Math.PI * 0.85, -Math.PI * 0.15); s = r.float(140, 320);
        this._fx({ sprite: 'soil', kind: 'dot', x: x + r.float(-10, 10), y: y, size: r.float(8, 14), rot: r.float(0, TAU), rotV: r.float(-8, 8),
          vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: r.float(0.55, 0.9), g: 1300 });
      }
      for (i = 0; i < 2; i++) this._fx({ sprite: 'puff', kind: 'puff', x: x + r.float(-14, 14), y: y - 6, size: r.float(22, 30), rot: r.float(0, TAU), rotV: r.float(-1, 1),
        vx: r.float(-40, 40), vy: -r.float(20, 50), life: r.float(0.8, 1.1), grow: r.float(1.6, 2.2), color: '#E6CFA2', tint: true });
      return;
    }
    if (kind === 'firework') {   // a flash, then two rings of sparks (the inner one a beat later), gravity + fade
      var cols = (o.colors && o.colors.length ? o.colors : FIREWORK).map(tintOf);
      this._fx({ sprite: 'sparkle', kind: 'flash', x: x, y: y, size: 64, life: 0.35, color: '#FFF6DC', tint: true });
      var rings = [[24, 290, 0], [16, 160, 0.16]];
      for (var ri = 0; ri < 2; ri++) {
        var cnt = rings[ri][0], sp = rings[ri][1], a0 = r.float(0, TAU);
        for (i = 0; i < cnt; i++) {
          a = a0 + i / cnt * TAU + r.float(-0.06, 0.06); s = sp * r.float(0.9, 1.1);
          this._fx({ sprite: 'spark', kind: 'fw', x: x, y: y, size: r.float(14, 20) * (ri ? 0.85 : 1), vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: r.float(1.05, 1.4), delay: rings[ri][2], g: 170, rot: r.float(0, TAU), rotV: r.float(-3, 3), color: cols[(i + ri) % cols.length], tint: true,
            ph: r.float(0, TAU), alpha: 0 });
        }
      }
      return;
    }
    if (kind === 'feathers') {
      for (i = 0; i < n; i++) {
        a = r.float(0, TAU); s = r.float(60, 150);
        this._fx({ sprite: 'feather', kind: 'feather', x: x + r.float(-6, 6), y: y + r.float(-6, 6), size: r.float(20, 28), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
          life: r.float(2.2, 3), sway: r.float(16, 28), sw: r.float(1.8, 2.6), ph: r.float(0, TAU), rot: r.float(-0.6, 0.6) });
      }
      return;
    }
    if (kind === 'coins') {
      for (i = 0; i < n; i++) {
        a = r.float(-Math.PI * 0.8, -Math.PI * 0.2); s = r.float(200, 340);
        this._fx({ sprite: 'coin', kind: 'coin', x: x + r.float(-6, 6), y: y, size: r.float(18, 26), vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: r.float(0.9, 1.3), g: 900, spinW: r.float(10, 16), ph: r.float(0, TAU) });
        if (i % 2 === 0) this._fx({ sprite: 'sparkle', kind: 'spark', x: x + r.float(-14, 14), y: y - r.float(4, 20), size: r.float(10, 16), life: r.float(0.5, 0.8),
          vx: r.float(-60, 60), vy: -r.float(40, 120), rotV: r.float(-3, 3), color: '#FFE59A', tint: true });
      }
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
    // the rainbow rises over 3 s once the rainbow weather has begun; it fades with the crossfade otherwise
    this.rainbow = this.mood === 3 ? Math.max(this.rainbow, smooth(this.moodTime / RAINBOW_IN)) : Math.max(0, this.rainbow - h / ft);
    var cs = this.ambient && this.ambient._cloudSpeed != null ? this.ambient._cloudSpeed : 1;
    this.cloudX = (this.cloudX + 6 * cs * h) % 100000;
    this._ambient();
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
      case 'rain': case 'drop': {   // straight fast fall slanted by the wind; a ripple ring where it lands on a pool / the sea
        var wind = this._wind() * (p.kind === 'rain' ? p.depth : 0.3);
        if (p.kind === 'drop') p.vy += 500 * h;
        p.vx = wind; p.x += p.vx * h; p.y += p.vy * h;
        if (p.kind === 'rain') p.rot = -Math.atan2(p.vx, p.vy);
        var hide = !p.kp && this._inKeep(p.x, p.y);
        p.alpha = hide ? 0 : p.a0 * p.fade;
        if (p.y >= p.ly) {
          var em = this._emitters(p.group)[p.emitter] || {}, under = !p.kp && this._inKeep(p.x, p.ly);
          var wet = p.onPuddle ? 1 : p.onSea ? 0.7 : 0.3;
          if (!p.dying && !under && this.rng.chance((em.ripple || 0) * wet)) {
            var sz = p.onPuddle ? this.rng.float(12, 18) : p.onSea ? this.rng.float(8, 14) : this.rng.float(7, 10);
            this._ripple(p.x, p.ly, sz, this.rng.float(0.35, 0.55), p.onPuddle ? 0.85 : p.onSea ? 0.7 : 0.45);
          }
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
        p.x += (p.vx + 0.2 * this._wind()) * h; p.y += p.vy * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'leaf': {   // terminal-speed fall carried by the gusting wind, see-sawing and spinning; a gust lifts it
        var wd = this._wind(), osc = Math.sin(p.ph + p.age * p.sw), lift = Math.max(0, wd / Math.max(1, MOODS[this.mood].wind) - 1.15) * 60;
        p.vy += (p.vt - lift - p.vy) * Math.min(1, h * 2.5);
        p.x += (wd * p.windK + p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.y += p.vy * (0.7 + 0.45 * Math.abs(osc)) * h;
        p.rot = 0.6 * osc + p.spin * p.age * 0.5;
        p.flipX = Math.cos(p.ph + p.age * p.sw * 0.7);
        p.alpha = p.a0 * p.fade * clamp((G - p.y) / 40, 0, 1);
        if (p.x > W + 90 || p.x < -90 || p.y > G) { this._respawn(p); return; }
        break;
      }
      case 'grain': {   // skims low and fast down-wind with little hops; fades in and out
        u = p.age / p.life;
        if (u >= 1 || p.x > W + 130 || p.x < -130) { this._respawn(p); return; }
        p.x += this._wind() * p.k * h;
        p.y = p.y0 - Math.abs(Math.sin(p.ph + p.age * p.hz * Math.PI)) * p.hop;
        p.rot += 6 * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'glint': case 'pglint':
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.rot += (p.rotV || 0) * h; p.size = p.s0 * (0.5 + 0.7 * Math.sin(Math.PI * u)); p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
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
      case 'petalBurst': case 'feather': {   // pop out (drag kills the push fast), then a slow see-saw fall
        u = p.age / p.life;
        if (u >= 1 || p.y > H + 30) { this._kill(p); return; }
        var vt = p.kind === 'feather' ? 26 : 40;
        p.vx *= Math.pow(0.05, h); p.vy += (vt - p.vy) * Math.min(1, h * 3.5);
        var sw2 = Math.sin(p.ph + p.age * p.sw);
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw) * Math.min(1, p.age * 2)) * h; p.y += p.vy * h;
        p.rot = (p.kind === 'feather' ? 0.9 : 0.7) * sw2; p.flipX = Math.cos(p.ph + p.age * p.sw * 0.6);
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      }
      case 'dot':   // droplet / sand crumb: ballistic, a little air drag
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.4, h); p.vy = p.vy * Math.pow(0.4, h) + p.g * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += (p.rotV || 0) * h;
        if (p.sprite === 'drop') p.rot = 0;   // drops stay upright
        p.size = p.s0 * (1 - 0.35 * u); p.alpha = u > 0.6 ? (1 - u) / 0.4 : 1;
        break;
      case 'coin':   // ballistic, spinning (flipX), fades at the end
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.5, h); p.vy += p.g * h;
        p.x += p.vx * h; p.y += p.vy * h;
        p.flipX = Math.cos(p.ph + p.age * p.spinW); p.rot = 0;
        p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        break;
      case 'fw': {   // firework spark: invisible until its ring fires, strong air drag, light gravity, twinkling fade
        if (p.age < p.delay) { p.alpha = 0; break; }
        var ta = p.age - p.delay; u = ta / p.life;
        if (u >= 1) { this._kill(p); return; }
        var dr = Math.pow(0.22, h);
        p.vx *= dr; p.vy = p.vy * dr + p.g * h;
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (1 - 0.5 * u);
        p.alpha = Math.pow(1 - u, 1.2) * (0.72 + 0.28 * Math.sin(p.ph + ta * 28)) * Math.min(1, ta * 20);
        break;
      }
      case 'flash':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.size = p.s0 * (0.6 + 0.8 * u); p.alpha = 1 - u;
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

  DT.Weather = Weather;
})(window.DT = window.DT || {});
