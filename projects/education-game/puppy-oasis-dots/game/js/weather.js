/* Coco's Oasis Dots — OD.Weather (headless, deterministic seasons over the desert oasis; DESIGN §00, §5.3). Node-safe.
 *
 *   const wx = new OD.Weather({ width, height, seed, groundY, keep });
 *   wx.resize(W, H, groundY, keep?)   // world.layout.groundY; keep = [{x,y,w,h}] boxes the stars avoid (HUD / bubble)
 *   wx.setWeather(i, { instant })     // 0 spring, 1 summer, 2 autumn, 3 winter (2.5 s crossfade)
 *   wx.setParty(on, { instant })      // session-done party: stars + sparkles drift whatever the time of day
 *   wx.update(dt)                     // fixed 1/60 s steps
 *   wx.addSplash(x, y, color, n)      // paint droplets with gravity (world 'splat'); color = hex or palette name
 *   wx.addPuffs(x, y, n)              // exhaust puffs (world 'puff'): drift back + up, grow, fade
 *   wx.addFeather(x, y)               // one hoopoe feather (world 'pigeonTap'): pops up, then see-saws down
 *   wx.addDust(x, y, n)               // droplet sparkles (world 'dust'): a soft pop outward, then the aqua-white droplets
 *                                     // float up a little, twinkle and fade over ≈ 0.8 s (sprites 'dust' + 'sparkle', layer
 *                                     // 'front'; p.color = an aqua-white tint hint for render — the sprites already are)
 *   wx.setCampfire(x, y)              // kept for API compatibility (the oasis has no campfire and no embers): stored only
 *   wx.burst(x, y, { kind: 'confetti'|'sparkle'|'stars'|'dots'|'puffs'|'feather'|'dust', n, color })   // one-shot effects
 *   wx.particles[] { type (= sprite), sprite, x, y, size (drawn px, square), r (= size/2), rot, alpha, layer 'back'|'front',
 *                    kind, color (hex tint | null), flipX?, sy? }  SCREEN px.
 *       sprite ∈ Weather.SPRITES = particles/<sprite>.svg (32×32). 'back' = behind the tile wall (ambient oasis life),
 *       'front' = over everything (splashes, puffs, feathers, confetti, sparkles).
 *   wx.stars[] { x, y, r (px), tw 0..1 (twinkle now) } fixed positions in the top 45 % of the screen, clear of `keep`;
 *       render alpha = ambient.stars · tw.
 *   wx.ambient { skyTop, skyBottom (hex, DESIGN §00), skyLilac 0..1 (autumn lilac top blend), sun 0..1, sunX, sunY (logical
 *                px), moon 0..1, moonX, moonY, stars 0..1, lamps 0..1 (winter: lit tent + lanterns + the wall's lantern), light 0..1 (overall
 *                brightness), clouds 0..1, tint (rgba | null), mood 'spring'|'summer'|'autumn'|'winter', moodIndex, env (= mood),
 *                envFrom, envMix 0..1 (crossfade from envFrom to env), party 0..1 }
 */
(function (OD) {
  'use strict';

  var TAU = Math.PI * 2;
  var HARD_CAP = 120, AMBIENT_CAP = 64, REF_AREA = 1280 * 720, FADE_TIME = 2.5, STAR_N = 42;
  var NAMES = ['spring', 'summer', 'autumn', 'winter'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + (16777216 + (Math.round(c[0]) << 16) + (Math.round(c[1]) << 8) + Math.round(c[2])).toString(16).slice(1).toUpperCase(); }

  /* DESIGN §00 oasis skies per season. sunX / sunY / moonX / moonY are fractions of W / H.
   *  spring: desert-flower petals + little pale butterflies · summer: sun glints + heat-shimmer motes rising off the sand ·
   *  autumn: dry palm-leaf bits + sand wisps that show on the gusts · winter: star twinkles + a few slow snowflakes. */
  var MOODS = [
    { name: 'spring', top: '#CDEBF0', bottom: '#FFF2D8', tint: [255, 245, 235, 0.03],
      amb: { skyLilac: 0, sun: 1, sunX: 0.16, sunY: 0.3, moon: 0, moonX: 0.53, moonY: 0.12, stars: 0, lamps: 0, light: 0.96, clouds: 0.6 },
      emitters: [{ kind: 'petal', sprite: 'petal', layer: 'back', count: 8, size: [12, 18], alpha: [0.8, 1] },
        { kind: 'flutter', sprite: 'butterfly', layer: 'back', count: 4, size: [13, 18], alpha: [0.85, 1] },
        { kind: 'mote', sprite: 'mote', layer: 'back', count: 5, size: [6, 11], alpha: [0.35, 0.6] }] },
    { name: 'summer', top: '#7CC6EE', bottom: '#E3F4FB', tint: [255, 250, 225, 0.02],
      amb: { skyLilac: 0, sun: 1, sunX: 0.53, sunY: 0.1, moon: 0, moonX: 0.53, moonY: 0.12, stars: 0, lamps: 0, light: 1, clouds: 1 },
      emitters: [{ kind: 'glint', sprite: 'sparkle', layer: 'back', count: 8, size: [10, 18], alpha: [0.55, 0.9] },
        { kind: 'shimmer', sprite: 'mote', layer: 'back', count: 10, size: [14, 24], alpha: [0.22, 0.45] }] },
    { name: 'autumn', top: '#F2B27E', bottom: '#FFE6B8', tint: [255, 170, 100, 0.07],
      amb: { skyLilac: 1, sun: 1, sunX: 0.86, sunY: 0.38, moon: 0, moonX: 0.53, moonY: 0.12, stars: 0, lamps: 0, light: 0.92, clouds: 0.6 },
      emitters: [{ kind: 'leaf', sprite: 'leaf_a', alt: 'leaf_b', layer: 'back', count: 9, size: [16, 26], alpha: [0.85, 1] },
        { kind: 'wisp', sprite: 'wisp', layer: 'back', count: 6, size: [30, 50], alpha: [0.5, 0.8] }] },
    { name: 'winter', top: '#24305E', bottom: '#5A6894', tint: [40, 52, 120, 0.18],
      amb: { skyLilac: 0, sun: 0, sunX: 0.9, sunY: 0.62, moon: 1, moonX: 0.53, moonY: 0.12, stars: 1, lamps: 1, light: 0.64, clouds: 0 },
      emitters: [{ kind: 'twinkle', sprite: 'star', layer: 'back', count: 8, size: [10, 18], alpha: [0.6, 1] },
        { kind: 'snow', sprite: 'snowflake', layer: 'back', count: 6, size: [8, 14], alpha: [0.6, 0.9] }] }
  ];
  var DUST_TINT = ['#E6FBFF', '#CFF4F8', '#F0FCFF'];   // aqua-white droplet sparkles
  MOODS.forEach(function (m) { m._top = hex(m.top); m._bot = hex(m.bottom); });
  var NUM_KEYS = ['skyLilac', 'sun', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'stars', 'lamps', 'light', 'clouds'];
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
    this.rng = new OD.RNG(this.seed);
    this.stepH = 1 / 60; this._acc = 0; this.time = 0;
    this.fadeTime = FADE_TIME;
    this.particles = []; this.stars = [];
    this.mood = 0; this.weather = 0; this.ramp = [0, 0, 0, 0];
    this._fadeU = 1; this._from = null; this._fromMood = 0;
    this.party = 0; this._partyT = 0;
    this.fire = null;   // {x, y} screen px of the campfire (setCampfire), else the default spot
    this.ambient = {};
    this._makeStars();
    this.setWeather(opts.weather || 0, { instant: true });
  }
  Weather.MOODS = MOODS; Weather.NAMES = NAMES; Weather.CAP = HARD_CAP; Weather.AMBIENT_CAP = AMBIENT_CAP; Weather.FADE_TIME = FADE_TIME;
  Weather.SPRITES = ['mote', 'sparkle', 'petal', 'leaf_a', 'leaf_b', 'star', 'butterfly', 'snowflake', 'wisp', 'feather', 'dot', 'splash', 'puff', 'confetti_a', 'confetti_b', 'dust'];
  Weather.SKY = MOODS.map(function (m) { return [m.top, m.bottom]; });

  var P = Weather.prototype;
  P.areaScale = function () { return clamp(this.width * this.height / REF_AREA, 0.6, 1.4); };
  /** Desert breeze (px/s, + = right): slow and gusty; strongest in autumn. */
  P._wind = function () { var base = this.mood === 2 ? 40 : 20; return base * (1 + 0.45 * Math.sin(this.time * 0.37) + 0.25 * Math.sin(this.time * 1.13 + 1)); };

  /** Fixed twinkle positions in the top 45 % (deterministic per seed + size), clear of the keep boxes (+ 16 px). */
  P._makeStars = function () {
    var r = new OD.RNG((OD.RNG.hash(this.seed) ^ 0x5a17) >>> 0), W = this.width, H = this.height, keep = this.keep || [], out = [];
    var n = Math.round(STAR_N * this.areaScale());
    for (var tries = 0; out.length < n && tries < n * 30; tries++) {
      var x = r.float(10, W - 10), y = r.float(8, 0.45 * H), ok = true;
      for (var i = 0; i < keep.length && ok; i++) { var K = keep[i]; if (x > K.x - 16 && x < K.x + K.w + 16 && y > K.y - 16 && y < K.y + K.h + 16) ok = false; }
      for (i = 0; i < out.length && ok; i++) if (Math.abs(out[i].x - x) < 26 && Math.abs(out[i].y - y) < 26) ok = false;
      if (ok) out.push({ x: x, y: y, r: r.float(1.2, 2.8), ph: r.float(0, TAU), hz: r.float(0.8, 2.2), tw: 1 });
    }
    this.stars = out;
  };

  P.resize = function (W, H, groundY, keep) {
    var sx = W / this.width, sy = H / this.height;
    for (var i = 0; i < this.particles.length; i++) { var p = this.particles[i]; p.x *= sx; p.y *= sy; }
    if (this.fire) { this.fire.x *= sx; this.fire.y *= sy; }
    this.width = W; this.height = H;
    this.groundY = groundY !== undefined && groundY !== null && isFinite(groundY) ? groundY : this.groundY * sy;
    if (keep !== undefined) this.keep = keep;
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
    if (instant) {
      this._fadeU = 1; this._fromMood = i;
      for (var k = 0; k < 4; k++) this.ramp[k] = k === i ? 1 : 0;
      this.particles = this.particles.filter(function (p) { return p.group < 0; });
      this._ambient();
      this._populate(true);
    } else { this._fadeU = 0; this._ambient(); }
  };
  /** Kept for API compatibility (no campfire / embers at the oasis): the point is only stored. */
  P.setCampfire = function (x, y) { this.fire = x != null && y != null && isFinite(x) && isFinite(y) ? { x: +x, y: +y } : null; };
  P._fire = function () { return this.fire || { x: 0.82 * this.width, y: this.groundY - 40 }; };
  P.setParty = function (on, opts) { this._partyT = on ? 1 : 0; if (opts && opts.instant) this.party = this._partyT; this._ambient(); };

  P._snapshot = function () {
    var a = this.ambient;
    if (!a || !a._top) return null;
    var s = { top: a._top.slice(), bot: a._bot.slice(), tint: a._tint.slice() };
    for (var k = 0; k < NUM_KEYS.length; k++) s[NUM_KEYS[k]] = a['_' + NUM_KEYS[k]];
    return s;
  };
  P._ambient = function () {
    var m = MOODS[this.mood], f = this._from, u = this._fadeU, s = u * u * (3 - 2 * u), a = this.ambient, k;
    function L(x, y) { return x + (y - x) * s; }
    function C(p, q) { return [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    if (!f || u >= 1) { f = { top: m._top, bot: m._bot, tint: m.tint }; for (k = 0; k < NUM_KEYS.length; k++) f[NUM_KEYS[k]] = m.amb[NUM_KEYS[k]]; }
    a._top = C(f.top, m._top); a._bot = C(f.bot, m._bot);
    a._tint = [L(f.tint[0], m.tint[0]), L(f.tint[1], m.tint[1]), L(f.tint[2], m.tint[2]), L(f.tint[3], m.tint[3])];
    for (k = 0; k < NUM_KEYS.length; k++) { var key = NUM_KEYS[k]; a['_' + key] = L(f[key], m.amb[key]); a[key] = a['_' + key]; }
    a.sunX = a._sunX * this.width; a.sunY = a._sunY * this.height; a.moonX = a._moonX * this.width; a.moonY = a._moonY * this.height;
    a.skyTop = toHex(a._top); a.skyBottom = toHex(a._bot);
    a.tint = a._tint[3] > 0.004 ? 'rgba(' + Math.round(a._tint[0]) + ',' + Math.round(a._tint[1]) + ',' + Math.round(a._tint[2]) + ',' + a._tint[3].toFixed(3) + ')' : null;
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
    var em = this._emitters(g)[e], r = this.rng, W = this.width, H = this.height, G = this.groundY;
    var p = { type: em.sprite, sprite: em.sprite, x: r.float(0, W), y: r.float(0.08, 0.85) * G, size: r.float(em.size[0], em.size[1]), rot: r.float(0, TAU),
      alpha: 0, layer: em.layer, kind: em.kind, group: g, emitter: e, a0: r.float(em.alpha[0], em.alpha[1]), fade: 0, dying: false, age: 0,
      vx: 0, vy: 0, color: em.color || null, ph: r.float(0, TAU) };
    if (em.alt && r.chance(0.5)) p.sprite = p.type = em.alt;
    switch (em.kind) {
      case 'mote':   // morning mist motes: Brownian drift along a slow valley breeze, barely rising
        p.life = r.float(5, 9); p.age = anywhere ? r.float(0, p.life) : 0; p.vx = r.float(-8, 8); p.vy = r.float(-6, 2); p.sw = r.float(0.3, 0.8); p.rot = 0;
        p.drift = em.mist ? r.float(6, 14) : 0;
        break;
      case 'fluff':   // seed fluff: almost weightless — rides the breeze, bobs on slow thermals, spins slowly
        p.life = r.float(9, 15); p.age = anywhere ? r.float(0, p.life) : 0;
        p.y = r.float(0.15, 0.75) * G; if (!anywhere) p.x = r.float(-0.05, 0.6) * W;
        p.vx = 0; p.vy = 0; p.sw = r.float(0.12, 0.25); p.bob = r.float(8, 16); p.windK = r.float(0.6, 1.0); p.spin = r.float(-0.6, 0.6);
        break;
      case 'shimmer':   // heat shimmer: soft warm-white blobs rising slowly off the hot sand, wobbling, swelling, fading
        p.life = r.float(3, 5); p.age = anywhere ? r.float(0, p.life) : 0;
        p.y = G - r.float(6, 120); p.vy = -r.float(8, 16); p.sw = r.float(1.5, 3); p.rot = 0;
        if (anywhere) p.y += p.vy * p.age;
        break;
      case 'flutter':   // a little butterfly: wanders over the oasis in a bobbing, zig-zag flight
        p.life = r.float(9, 15); p.age = anywhere ? r.float(0, p.life) : 0;
        p.y = G - r.float(70, 280); p.base = p.y; p.dir = r.chance(0.5) ? 1 : -1; p.sp = r.float(22, 38);
        p.hz = r.float(5, 8); p.turnT = r.float(1.5, 6); p.rot = 0; p.flipX = 0;
        break;
      case 'wisp':   // a streak of blown sand skimming the ground; shows on the gusts
        p.life = r.float(1.6, 3); p.age = anywhere ? r.float(0, p.life) : 0;
        p.y = G - r.float(2, 60); if (!anywhere) p.x = r.float(-0.1, 0.8) * W; p.rot = 0; p.windK = r.float(1.8, 2.6);
        break;
      case 'snow':   // a few slow snowflakes: fall at a gentle terminal speed, sway, turn slowly
        p.y = anywhere ? r.float(0.02, 0.95) * G : -r.float(8, 40);
        p.vt = r.float(16, 28); p.vy = p.vt; p.sway = r.float(10, 22); p.sw = r.float(0.6, 1.2); p.spin = r.float(-0.5, 0.5);
        break;
      case 'petal': case 'leaf':   // shaken loose from the palms / desert flowers (crowns 180–330 px above the sand), falling in air
        p.y = anywhere ? r.float(0.1, 0.95) * G : G - r.float(180, 330);
        if (!anywhere) p.x = r.float(-0.1, 0.95) * W;
        p.vt = em.kind === 'leaf' ? r.float(42, 68) : r.float(26, 44);   // terminal fall speed (air drag)
        p.vy = anywhere ? p.vt : r.float(0, 10); p.sway = em.kind === 'leaf' ? r.float(26, 46) : r.float(14, 28); p.sw = r.float(1.4, 2.4);
        p.spin = r.float(-1.2, 1.2); p.windK = r.float(0.7, 1.2);
        break;
      case 'glint':   // twinkles high in the sunny sky / party stars
        p.life = r.float(0.9, 1.8); p.age = anywhere ? r.float(0, p.life) : 0; p.y = r.float(0.04, 0.42) * H; p.rotV = r.float(-1, 1);
        p.color = em.gold ? '#FFD54A' : r.pick(GLINT); p.fade = 1;
        break;
      case 'twinkle': {   // a bigger star sparkle on one of the fixed star positions
        var st = this.stars.length ? r.pick(this.stars) : { x: p.x, y: 0.2 * H };
        p.x = st.x; p.y = st.y; p.life = r.float(1.0, 2.2); p.age = anywhere ? r.float(0, p.life) : 0; p.rotV = r.float(-0.6, 0.6); p.color = '#FFF6C8'; p.fade = 1;
        break;
      }
    }
    if (anywhere) p.fade = 1;
    p.s0 = p.size; p.r = p.size / 2;
    this.particles.push(p);
    return p;
  };
  P._dropOldest = function () { for (var i = 0; i < this.particles.length; i++) if (this.particles[i].group >= 0) { this.particles.splice(i, 1); return; } this.particles.shift(); };
  function tintOf(c) { return c && c.charAt(0) !== '#' && OD.PALETTE && OD.PALETTE[c] ? OD.PALETTE[c].base : c || null; }

  /** Paint droplets out of a splat (tinted; thrown up and out, gravity 1400 px/s², light air drag; 0.45–0.8 s). */
  P.addSplash = function (x, y, color, n) { this.burst(x, y, { kind: 'dots', n: n || 7, color: tintOf(color) }); };
  P.addPuffs = function (x, y, n) { this.burst(x, y, { kind: 'puffs', n: n || 3 }); };
  P.addFeather = function (x, y) { this.burst(x, y, { kind: 'feather', n: 1 }); };
  P.addDust = function (x, y, n) { this.burst(x, y, { kind: 'dust', n: n || 6 }); };
  P.addBubbles = function (x, y, n) { this.burst(x, y, { kind: 'sparkle', n: n || 6 }); };   // compatibility (the sea game's call)

  /** One-shot effect particles in SCREEN px (count toward the cap; the oldest ambient ones make room). */
  P.burst = function (x, y, o) {
    o = o || {};
    var kind = o.kind || 'confetti', n = o.n || 18, r = this.rng;
    for (var i = 0; i < n; i++) {
      if (this.particles.length >= HARD_CAP) this._dropOldest();
      var p = { type: 'sparkle', sprite: 'sparkle', x: x, y: y, size: 14, rot: r.float(0, TAU), alpha: 1, layer: 'front', kind: 'spark',
        group: -1, emitter: -1, a0: 1, fade: 1, dying: false, age: 0, vx: 0, vy: 0, color: o.color || null, rotV: 0, g: 0, life: 1 };
      if (kind === 'confetti') {
        p.sprite = r.chance(0.5) ? 'confetti_a' : 'confetti_b'; p.size = r.float(12, 18); p.kind = 'confetti';
        if (!o.color) p.color = r.pick(CONFETTI);
        var ang = r.float(-Math.PI * 0.95, -Math.PI * 0.05), sp = r.float(320, 680);
        p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp; p.rotV = r.float(-8, 8); p.tumbleW = r.float(6, 14); p.life = r.float(1.8, 2.6);
      } else if (kind === 'dots') {
        p.sprite = 'dot'; p.kind = 'dot'; p.size = r.float(7, 15);
        var a2 = r.float(-Math.PI * 0.92, -Math.PI * 0.08), s2 = r.float(160, 380);
        p.vx = Math.cos(a2) * s2; p.vy = Math.sin(a2) * s2; p.life = r.float(0.45, 0.8); p.g = 1400; p.rot = 0;
      } else if (kind === 'puffs') {   // exhaust: pushed back (left) and up, slowed by the air, grows and thins out
        p.sprite = 'puff'; p.kind = 'puff'; p.size = r.float(14, 22); p.color = null; p.rot = r.float(0, TAU);
        p.x = x + r.float(-6, 6); p.y = y + r.float(-4, 4);
        p.vx = -r.float(50, 110); p.vy = -r.float(20, 55); p.life = r.float(0.9, 1.3); p.rotV = r.float(-1, 1); p.grow = r.float(1.8, 2.6);
      } else if (kind === 'feather') {   // pops up off the hoopoe, then see-saws down (pendulum + air drag)
        p.sprite = 'feather'; p.kind = 'feather'; p.size = r.float(20, 26); p.color = null;
        p.vx = r.float(-40, 40); p.vy = -r.float(90, 140); p.life = 3.2; p.sway = r.float(34, 50); p.sw = r.float(2.2, 3); p.ph = r.float(0, TAU);
      } else if (kind === 'dust') {   // droplet sparkles: a soft pop outward (strong air drag), then they float up, twinkle, fade
        p.sprite = i % 3 === 2 ? 'sparkle' : 'dust'; p.kind = 'dust'; p.size = r.float(9, 16); p.color = DUST_TINT[i % 3]; p.rot = r.float(0, TAU);
        var a4 = r.float(0, TAU), s4 = r.float(50, 120);
        p.x = x + r.float(-5, 5); p.y = y + r.float(-5, 5);
        p.vx = Math.cos(a4) * s4; p.vy = Math.sin(a4) * s4 * 0.8 - 20; p.life = r.float(0.7, 0.9); p.rotV = r.float(-2.5, 2.5); p.grow = r.float(1.2, 1.5);
        p.hz = r.float(7, 11); p.ph = r.float(0, TAU);
      } else {   // 'sparkle' | 'stars'
        p.sprite = kind === 'stars' ? 'star' : 'sparkle'; p.size = r.float(12, 22); p.life = r.float(0.6, 1.1);
        var a3 = r.float(0, TAU), s3 = r.float(80, 240); p.vx = Math.cos(a3) * s3; p.vy = Math.sin(a3) * s3 - (kind === 'stars' ? 100 : 0);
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
    this.time += h;
    var k, ft = this.fadeTime;
    for (k = 0; k < 4; k++) this.ramp[k] = clamp(this.ramp[k] + (k === this.mood ? h : -h) / ft, 0, 1);
    if (this._fadeU < 1) this._fadeU = Math.min(1, this._fadeU + h / ft);
    if (this.party !== this._partyT) this.party = this._partyT > this.party ? Math.min(this._partyT, this.party + h / FADE_TIME) : Math.max(this._partyT, this.party - h / FADE_TIME);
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
      case 'mote': {
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.vx += Math.sin(p.ph + p.age * p.sw * 2.1) * 6 * h; p.vy += (Math.cos(p.ph * 1.3 + p.age * p.sw * 1.7) * 6 - 1.5) * h;
        p.vx *= Math.pow(0.6, h); p.vy *= Math.pow(0.6, h);
        p.x += (p.vx + (p.drift || 0)) * h; p.y += p.vy * h;
        if (p.x > W + 20) p.x = -20;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        break;
      }
      case 'fluff': {
        u = p.age / p.life;
        if (u >= 1 || p.x > W + 40) { this._respawn(p); return; }
        var wf = this._wind() * p.windK;
        p.vx += (wf - p.vx) * Math.min(1, h * 0.8);                                     // carried by the breeze (lags the gusts)
        p.vy = p.bob * TAU * p.sw * Math.cos(p.ph + p.age * p.sw * TAU) + 3;              // slow thermal bob, a tiny net sink
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.spin * h;
        p.y = clamp(p.y, 0.06 * G, G - 60);
        p.alpha = p.a0 * p.fade * Math.min(1, Math.sin(Math.PI * u) * 3);
        break;
      }
      case 'shimmer': {
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.x += (Math.sin(p.ph + p.age * p.sw) * 10 + this._wind() * 0.15) * h; p.y += p.vy * h;   // rises in the hot air
        p.size = p.s0 * (0.8 + 0.5 * u);
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u);
        if (p.x > W + 20) p.x = -20;
        break;
      }
      case 'flutter': {
        u = p.age / p.life;
        if (u >= 1) { this._respawn(p); return; }
        p.turnT -= h; if (p.turnT <= 0) { p.dir = -p.dir; p.turnT = this.rng.float(2.5, 6); }   // now and then it turns round
        var flap = Math.sin(p.ph + p.age * p.hz * TAU);
        p.x += (p.dir * p.sp + this._wind() * 0.3) * h;
        p.y = p.base + Math.sin(p.ph * 1.7 + p.age * 1.3) * 26 - Math.abs(flap) * 6;          // lazy dips + a hop per flap
        p.rot = 0.18 * p.dir + 0.08 * flap; p.flipX = 0;
        p.size = p.s0 * (0.9 + 0.1 * Math.abs(flap));
        p.alpha = p.a0 * p.fade * Math.min(1, Math.sin(Math.PI * u) * 4);
        if (p.x > W + 30) p.x = -30; else if (p.x < -30) p.x = W + 30;
        break;
      }
      case 'wisp': {
        u = p.age / p.life;
        if (u >= 1 || p.x > W + 60) { this._respawn(p); return; }
        var wnd = this._wind(), base0 = this.mood === 2 ? 40 : 20, gust = clamp(0.2 + (wnd / base0 - 1) * 1.8, 0, 1);
        p.x += wnd * p.windK * h; p.y += Math.sin(p.ph + p.age * 2) * 4 * h;
        p.alpha = p.a0 * p.fade * Math.sin(Math.PI * u) * gust;
        break;
      }
      case 'snow': {
        var osc2 = Math.sin(p.ph + p.age * p.sw);
        p.vy += (p.vt - p.vy) * Math.min(1, h * 2);
        p.x += (p.sway * Math.cos(p.ph + p.age * p.sw) + this._wind() * 0.2) * h; p.y += p.vy * h;
        p.rot = p.spin * p.age + 0.2 * osc2;
        p.alpha = p.a0 * p.fade * clamp((G - p.y) / 60, 0, 1);
        if (p.x > W + 20) p.x = -20; else if (p.x < -20) p.x = W + 20;
        if (p.y > G) { this._respawn(p); return; }
        break;
      }
      case 'petal': case 'leaf': {   // falls toward terminal speed, carried by the wind, see-sawing and spinning
        var wind = this._wind() * p.windK, osc = Math.sin(p.ph + p.age * p.sw);
        p.vy += (p.vt - p.vy) * Math.min(1, h * 2.5);
        p.x += (wind + p.sway * Math.cos(p.ph + p.age * p.sw)) * h;
        p.y += p.vy * (0.7 + 0.45 * Math.abs(osc)) * h;   // drops faster when edge-on
        p.rot = (p.kind === 'leaf' ? 0.8 : 0.5) * osc + p.spin * p.age * 0.4;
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
      case 'dot':   // paint droplet: ballistic, a little air drag
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.4, h); p.vy = p.vy * Math.pow(0.4, h) + p.g * h;
        p.x += p.vx * h; p.y += p.vy * h;
        p.size = p.s0 * (1 - 0.4 * u); p.alpha = u > 0.6 ? (1 - u) / 0.4 : 1;
        break;
      case 'puff':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.15, h); p.vy = p.vy * Math.pow(0.3, h) - 12 * h;   // slows fast, warm air keeps it rising
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (1 + (p.grow - 1) * (1 - Math.pow(1 - u, 2)));
        p.alpha = 0.75 * Math.min(1, u * 10) * (1 - u);
        break;
      case 'dust':
        u = p.age / p.life;
        if (u >= 1) { this._kill(p); return; }
        p.vx *= Math.pow(0.04, h); p.vy += (-14 - p.vy) * Math.min(1, h * 6);   // air drag: the pop dies fast, then it floats up ≈ 14 px/s
        p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rotV * h;
        p.size = p.s0 * (1 + (p.grow - 1) * (1 - Math.pow(1 - u, 2))) * (0.8 + 0.2 * Math.sin(p.ph + p.age * p.hz * TAU));   // twinkle
        p.alpha = 0.9 * Math.min(1, u * 12) * (1 - u);
        break;
      case 'feather': {
        u = p.age / p.life;
        if (u >= 1 || p.y > G) { this._kill(p); return; }
        p.vy += (42 - p.vy) * Math.min(1, h * 3) + (p.vy < 0 ? 300 * h : 0);   // pop up, then drag holds the fall at ≈ 42 px/s
        p.vx *= Math.pow(0.3, h);
        var sw2 = Math.sin(p.ph + p.age * p.sw);
        p.x += (p.vx + p.sway * Math.cos(p.ph + p.age * p.sw)) * h; p.y += p.vy * h;
        p.rot = 0.9 * sw2;
        p.alpha = u > 0.8 ? (1 - u) / 0.2 : 1;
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
    p.r = p.size / 2;
  };

  OD.Weather = Weather;
})(window.OD = window.OD || {});
