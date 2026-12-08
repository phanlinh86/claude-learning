/* CR.Renderer (Coco's Coconut Rocket) — draws the pirate lagoon and Coco's slingshot flights on one canvas (DESIGN §7,
 * MECHANICS §8). Order: sky → sun → rainbow → clouds → far (horizon strip) → mid (sea texture) — the env RECIPE from
 * tools/env_scenes.js, pasted verbatim below, mood crossfade — → corner palm fronds (CanopyArt.drawLianas) → CanopyArt.drawSea →
 * ripples (world + rain rings) → back particles → trail (+ the finale spark) → sandbars + islands back-to-front by y (each island
 * emerges through the FIXED waterline: island.sub) → splashes → the beach (CanopyArt.drawCanopy) → the treasure map on its post +
 * stamps → home badges → slingshot back (posts, back strands, pouch) → parrot / dolphin / fish → the flying thing → aim arc →
 * puffs → rocket (flame → rocket_back → Coco's ride frame → rocket_front) → slingshot front strands (while the rocket sits in
 * the pouch) → hint hand → front particles → fx (sparkles, numerals, stars flying to the HUD, confetti) → wave wipe → banner.
 * Title: Coco waving from her coconut rocket in the slingshot on the beach, little islands in the lagoon (the golden aim arc
 * shows the way to the first), the treasure map with two stamps. Session done: the finished map (route lit to the X), sandbars
 * with Coco's flags, Coco dancing on the beach, bubble bursts + confetti.
 * Every moving world value is interpolated with its `_p` twin and world.alpha. Logical coordinates (short side 720) × render
 * scale rs = device pixels. */
(function (CR) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const INK = '#4A3626', INK2 = '#7A6544';

  /* ---------- RECIPE: pasted verbatim from tools/env_scenes.js (docs/reports/art_env.md) ---------- */
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const SKY = {                 // = tools/art_env.js SKY (asserted below), DESIGN §3
    sunny: [[0, '#A9D8F2'], [1, '#E6F4F7']],
    breezy: [[0, '#9CCBE4'], [1, '#DCEFF2']],
    rain: [[0, '#8E9DAE'], [1, '#B9C4CE']],
    rainbow: [[0, '#A7D5EE'], [1, '#F1F0E2']],
  };
  const SEA = {                 // = tools/art_env.js SEA = CanopyArt SEA; far = at the horizon, near = at the shoreline
    sunny: { far: '#5FB0BC', near: '#8FD3D1' },
    breezy: { far: '#5AA7B6', near: '#88CBCB' },
    rain: { far: '#6A8F97', near: '#7FA9AE' },
    rainbow: { far: '#63B4C0', near: '#94D6D3' },
  };
  const K = { far: 1.3, mid: 0.7 };
  // sun per mood: fx shifts it inside its slot (0 left … 1 right)
  const SUN = {
    sunny: { a: 1, size: 100, glow: '255,248,222', fx: 0.65 },
    breezy: { a: 0.95, size: 92, glow: '255,250,230', fx: 0.4 },
    rain: { a: 0, size: 92, glow: '235,238,240', fx: 0.5 },
    rainbow: { a: 0.95, size: 96, glow: '255,244,226', fx: 0.85 },
  };
  const CLOUDS = {
    sunny: { n: 3, alpha: 0.95, kinds: ['a', 'b'], tint: null },
    breezy: { n: 5, alpha: 0.95, kinds: ['b', 'a', 'b'], tint: 'rgba(236,244,248,0.2)' },
    rain: { n: 5, alpha: 1, kinds: ['rain', 'rain', 'b'], tint: 'rgba(122,136,154,0.32)' },
    rainbow: { n: 3, alpha: 0.9, kinds: ['b', 'a'], tint: 'rgba(255,240,224,0.22)' },
  };
  const RAINBOW = { sunny: { a: 0 }, breezy: { a: 0 }, rain: { a: 0 }, rainbow: { a: 0.85 } };
  // weather particles per mood (names in particles/): back = behind the islands, front = in front (few, small)
  const PARTICLES = {
    sunny: { back: ['sparkle', 'mote'], front: ['petal'], n: 12 },
    breezy: { back: ['leaf', 'petal'], front: ['leaf'], n: 18 },
    rain: { back: ['drop'], front: ['drop'], n: 40 },
    rainbow: { back: ['sparkle', 'bubble'], front: ['bubble'], n: 16 },
    burst: ['star', 'sparkle', 'confetti_a', 'confetti_b', 'dot', 'bubble', 'shell'],
  };
  const TILES = { far: [1200, 240], mid: [1200, 120], cloud: [300, 140], sun: [200, 200], rainbow: [1000, 500] };
  const ROWS = { farBase: 240, midFade: 90, farFocus: 625 };
  
  /** Pure layout of the background for a W × H screen. ins = safe-area insets; layout = world.layout. */
  function envLayout(W, H, ins, layout) {
    ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const lay = layout || {};
    const portrait = H > W, tall = H / W > 1.6;
    const play = lay.play || { y0: ins.top + (portrait ? 244 : 162) };
    const hm = lay.home ? (lay.home.x0 != null ? lay.home : { x0: lay.home.x, x1: lay.home.x + lay.home.w, y0: lay.home.y, y1: lay.home.y + lay.home.h }) : null;
    const canopyY = Math.round(lay.canopyY != null ? lay.canopyY : (portrait ? H - ins.bottom - Math.round(280 * (tall ? 1.15 : 1)) + 30 : H - ins.bottom - 70));
    const skyY0 = lay.sky && lay.sky.y0 != null ? lay.sky.y0 : play.y0;
    const horizonY = Math.round(lay.horizonY != null ? lay.horizonY : skyY0 + 0.26 * (canopyY - skyY0));
    const sx0 = lay.sea && lay.sea.x0 != null ? lay.sea.x0 : (portrait ? ins.left : (hm ? hm.x1 : ins.left + 272));
    const sx1 = lay.sea && lay.sea.x1 != null ? lay.sea.x1 : W - ins.right;
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;            // skill rule: background layers ×1.36 on tall portrait
    const kf = K.far * kp, km = K.mid * kp;
    // the far strip: the lighthouse (tile x 470) … ship (780) group lands in the middle of the sea (FAR_FOCUS 625)
    const far = { k: kf, w: 1200 * kf, h: 240 * kf, x0: Math.round((sx0 + sx1) / 2 - ROWS.farFocus * kf), y: horizonY - 240 * kf };
    const mid = { k: km, w: 1200 * km, h: 120 * km, x0: Math.round(W * 0.5 - 600 * km), y: horizonY };
    const sky = { y0: 0, y1: horizonY };
    const sea = { x0: sx0, x1: sx1, y0: horizonY, y1: canopyY };
    // HUD: the logical keep box together with the MEASURED DOM HUD (world.hudKeep)
    const hud0 = lay.hud || { x: W - ins.right - 160, y: 0, w: 160 + ins.right, h: ins.top + 96 };
    const hk = lay.hudKeep && lay.hudKeep[0];
    const hud = hk ? { x: Math.min(hud0.x, hk.x), y: 0, w: Math.max(hud0.x + hud0.w, hk.x + hk.w) - Math.min(hud0.x, hk.x), h: Math.max(hud0.y + hud0.h, hk.y + hk.h) } : hud0;
    const bub = lay.bubble || (portrait ? { x: ins.left + 24, y: ins.top + 110, w: W - ins.left - ins.right - 48, h: 124 } : { x: ins.left + 24, y: ins.top + 18, w: Math.min(700, W - ins.left - 224), h: 134 });
    // sun per mood ('high', always above the horizon with a margin)
    const suns = {};
    for (const m of Object.keys(SUN)) {
      const S = SUN[m], size = Math.round(S.size * (portrait ? 1.05 : 1));
      let x, y;
      if (portrait) {
        x = sx0 + (0.55 + 0.35 * S.fx) * (sx1 - sx0);
        y = Math.max(bub.y + bub.h, hud.y + hud.h) + 0.7 * size;
      } else {
        const gx0 = bub.x + bub.w + 12, gx1 = hud.x - 12;
        if (gx1 - gx0 >= size + 20) { x = gx0 + size / 2 + 10 + S.fx * (gx1 - gx0 - size - 20); y = ins.top + Math.max(size * 0.62, (play.y0 - ins.top) * 0.45); }
        else {   // no gap: just under the HUD at the right edge (right of the bubble when possible, else under the bubble)
          x = sx1 - size * 0.75 - (1 - S.fx) * 30;
          y = (x - size * 0.6 > bub.x + bub.w ? hud.y + hud.h : Math.max(hud.y + hud.h, bub.y + bub.h)) + size * 0.62;
        }
      }
      y = Math.min(y, horizonY - size * 0.62);
      suns[m] = { x: Math.round(x), y: Math.round(y), size };
    }
    // rainbow: a wide arc over the sea, feet on the horizon, top below the screen top
    const rw = Math.round(Math.min((portrait ? 0.96 : 0.72) * (sx1 - sx0), 2 * (horizonY - ins.top - 14)));
    const rcx = portrait ? (sx0 + sx1) / 2 - 0.04 * W : sx0 + 0.42 * (sx1 - sx0);
    const rainbow = { x: Math.round(rcx - rw / 2), y: horizonY - rw / 2, w: rw, h: rw / 2 };
    const clouds = { y0: ins.top + 26, y1: Math.max(ins.top + 44, horizonY - (portrait ? 70 : 54)), s: (portrait ? 0.46 : 0.42) * Math.sqrt(kp) };
    return { W, H, portrait, tall, kp, horizonY, canopyY, far, mid, sky, sea, sun: suns.sunny, suns, sunX: suns.sunny.x, rainbow, clouds, _g: null };
  }
  /** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
  /** Draw the background for mood m. img(name) → a drawable for 'env/far_sunny' etc. (Image or CR.Assets.exact canvas).
   *  opt = { clouds: [{kind:'a'|'b'|'rain', x, y, s, a?}] (centres), cloudImg(kind, m) → tinted drawable (optional), alpha,
   *  sunA (0..1 multiplier, weather.ambient.sunA), rainbowA (0..1, weather.ambient.rainbow; default RAINBOW[m].a) }.
   *  Pure canvas; gradients cached on L per context. */
  function drawEnv(g, L, m, img, opt) {
    opt = opt || {};
    const W = L.W, R = RECIPE_TABLES, hz = L.horizonY;
    g.save(); if (opt.alpha != null) g.globalAlpha = opt.alpha;
    const a0 = g.globalAlpha;
    const tile = (name, Ly) => { const im = img(name); if (!im) return; for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im, Math.floor(x), Math.round(Ly.y), Math.ceil(Ly.w) + 1, Math.round(Ly.h)); };
    if (!L._g || L._g.ctx !== g) L._g = { ctx: g, sky: {}, sea: {}, glow: {} };
    // 0 sky, 1 sea
    let gr = L._g.sky[m];
    if (!gr) { gr = g.createLinearGradient(0, 0, 0, hz); for (const [o, c] of R.SKY[m]) gr.addColorStop(o, c); L._g.sky[m] = gr; }
    g.fillStyle = gr; g.fillRect(0, 0, W, hz + 1);
    let gs = L._g.sea[m];
    if (!gs) { gs = g.createLinearGradient(0, hz, 0, L.canopyY); gs.addColorStop(0, R.SEA[m].far); gs.addColorStop(1, R.SEA[m].near); L._g.sea[m] = gs; }
    g.fillStyle = gs; g.fillRect(0, hz, W, L.H - hz);
    g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip();
    // 2 sun + glow
    const sm = R.SUN[m], sn = L.suns[m], ba = sm.a * (opt.sunA == null ? 1 : opt.sunA);
    if (ba > 0.01) {
      let gl = L._g.glow[m];
      if (!gl) { gl = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.3); gl.addColorStop(0, `rgba(${sm.glow},0.45)`); gl.addColorStop(1, `rgba(${sm.glow},0)`); L._g.glow[m] = gl; }
      g.globalAlpha = a0 * ba; g.fillStyle = gl; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.3, 0, 7); g.fill();
      const si = img('env/sun'); if (si) g.drawImage(si, sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
      g.globalAlpha = a0;
    }
    // 3 rainbow (feet on the horizon)
    const ra = opt.rainbowA != null ? opt.rainbowA : R.RAINBOW[m].a;
    if (ra > 0.01) { const im = img('env/rainbow'), rb = L.rainbow; if (im) { g.globalAlpha = a0 * ra; g.drawImage(im, rb.x, rb.y, rb.w, rb.h); g.globalAlpha = a0; } }
    g.restore();
    // 4 clouds
    const cc = R.CLOUDS[m];
    for (const c of opt.clouds || []) {
      const im = opt.cloudImg ? opt.cloudImg(c.kind, m) : img('env/cloud_' + c.kind), w = 300 * c.s, h = 140 * c.s;
      if (!im) continue;
      g.globalAlpha = a0 * cc.alpha * (c.a == null ? 1 : c.a); g.drawImage(im, c.x - w / 2, c.y - h / 2, w, h);
    }
    g.globalAlpha = a0;
    // 5 far (bottom on the horizon), 6 mid (top on the horizon)
    tile('env/far_' + m, L.far); tile('env/mid_' + m, L.mid);
    g.restore();
  }
  // the tables drawEnv reads (render.js: `const RECIPE_TABLES = { SKY, SEA, SUN, CLOUDS, RAINBOW };`)
  const RECIPE_TABLES = { SKY, SEA, SUN, CLOUDS, RAINBOW };

  /* ---------- character art (docs/reports/art_coco.md, MECHANICS §8) ---------- */
  const RIDE_FRAMES = { idle: 1, blink: 1, talk: 1, happy: 1, cheer: 1, think: 1, oops: 1, wave: 1, giggle: 1, look: 1 };
  const RP = () => (CR.World && CR.World.rocketPoints ? CR.World.rocketPoints() : (CR.ROCKET_POINTS || { nozzle: [80, 276], seat: [80, 163], nose: [80, 8], boboScale: 0.868 }));
  const BP = () => (CR.World && CR.World.boboPoints ? CR.World.boboPoints() : (CR.COCO_POINTS || CR.BOBO_POINTS || { waist: [100, 188] }));
  const STAND = () => ((CR.COCO_POINTS || CR.BOBO_POINTS || {}).stand) || { feet: [150, 290], box: [72, 16, 236, 292] };
  const PARROT = { w: 160, h: 140, ax: 80, ay: 136, k: 0.5 };       // faces LEFT, perch feet anchor
  const DOLPHIN = { w: 220, h: 140, ax: 110, ay: 70, k: 0.62 };     // faces RIGHT, centre anchor
  const FISH = { w: 60, h: 40 };                                     // faces RIGHT, centre anchor
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const IA = () => CR.IsleArt;
  const CA = () => CR.CanopyArt;
  const TINTABLE = { dot: 1, confetti_a: 1, confetti_b: 1, mote: 1, sparkle: 1, pstar: 1 };
  // the things on the title islands (answer colours, a friend, starfish) and the map's two title stamps
  const TITLE_THINGS = [{ kind: 'obj', obj: 'kite', color: 'red' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'animal', animal: 'crab' },
    { kind: 'dots', n: 3 }, { kind: 'obj', obj: 'pail', color: 'blue' }];
  const TITLE_STAMPS = [{ kind: 'obj', obj: 'shell', color: 'purple' }, { kind: 'shape', shape: 'heart', color: 'red' }];
  const byY = (p, q) => p._ry - q._ry;

  function roundRect(g, x, y, w, h, r) {
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  }
  function fitText(g, text, maxW, px, weight) {
    let f = px;
    g.font = `${weight || 900} ${f}px ${FONT}`;
    const w = g.measureText(text).width;
    if (w > maxW) { f = Math.max(8, f * maxW / w); g.font = `${weight || 900} ${f}px ${FONT}`; }
    return f;
  }
  function outlinedText(g, text, x, y, px, fill, stroke, maxW) {
    const f = fitText(g, text, maxW || 9999, px);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (stroke) { g.lineWidth = Math.max(3, f * 0.16); g.strokeStyle = stroke; g.strokeText(text, x, y); }
    g.fillStyle = fill; g.fillText(text, x, y);
  }
  /** a small chunky starfish (the banner corners) */
  function starfish(g, r, fill, line) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = fill; g.fill(); g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = line; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; g.beginPath(); g.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.09, 0, TAU); g.fill(); }
  }
  const boxHit = (a, b, pad) => a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
  const asBox = k => (k && k.x0 != null ? { x: k.x0, y: k.y0, w: k.x1 - k.x0, h: k.y1 - k.y0 } : k);

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this._off = {};
      this.gallery = [];                 // the things stamped this session (the finished map)
      this._list = [];                   // reused: the islands to draw this frame, sorted by y
      this._title = null; this._done = null;
      this.donePanel = null; this.titleKeep = null;
      this._amb = {};
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      CR.Assets.dropExact();
      this._envKey = ''; this._off = {};
      this._title = null; this._done = null;
    }
    /** pre-rasterize a mood's tiles and beach bitmap (so the crossfade and the first round never stutter) */
    prewarm(layout, mood) {
      if (!layout) return;
      this._envFor(layout);
      const m = MOODS[clamp(mood | 0, 0, 3)];
      for (const l of ['far', 'mid']) this._tile(l, m);
      const A = CR.Assets, C = CA();
      if (C && A && A.total && A.loaded >= A.total && layout.canopyY != null) {
        const c = this._scratch || (this._scratch = A.makeCanvas(4, 4)), x = c.getContext('2d');
        try { C.drawCanopy(x, layout, m, { t: 0, dpr: this.rs, quality: this.quality }); } catch (e) { /* cache only */ }
      }
    }
    /** build the bitmap caches of this round's islands + things before the first touch */
    prewarmRound(world) {
      const P = IA(); if (!P || !world || !world.isles || !world.layout) return;
      const c = this._scratch || (this._scratch = CR.Assets.makeCanvas(4, 4)), x = c.getContext('2d');
      x.setTransform(this.rs, 0, 0, this.rs, 0, 0);
      const L = world.layout;
      try {
        for (const m of world.isles) {
          if (m.state === 'gone') continue;
          P.drawIsle(x, L.S, { seed: m.seed, rise: 1 });
          if (m.thing) P.drawThing(x, m.thing, L.itemH, {});
        }
      } catch (e) { /* cache only */ }
    }
    /** the things stamped this session (the finished map on the celebration screen) */
    setGallery(list) { this.gallery = (list || []).slice(-12); this._done = null; }
    clearGallery() { this.gallery = []; this._done = null; }

    /* ---------- env ---------- */
    _envFor(L) {
      const ins = (L && L.ins) || { top: 0, left: 0, right: 0, bottom: 0 };
      const b = (L && L.bubble) || {}, hm = (L && L.home) || {};
      const key = [this.W, this.H, Math.round(ins.top), Math.round(ins.left), Math.round(ins.right), Math.round(ins.bottom), L && L.play ? Math.round(L.play.y0) : 0,
        L ? Math.round(L.canopyY) : 0, L ? Math.round(L.horizonY) : 0, Math.round(hm.x1 || 0), Math.round(hm.y0 || 0), Math.round(b.x || 0), Math.round(b.w || 0), Math.round(b.h || 0),
        JSON.stringify((L && L.hudKeep) || null)].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, ins, L);
      this._envKey = key;
      return this._env;
    }
    _tile(layer, m) {
      const Ly = this._env[layer];
      return CR.Assets.exact('env/' + layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
    }
    /** a cloud through its mood's 'source-atop' tint, cached */
    _cloudImg(kind, m) {
      const key = 'cloud' + kind + m;
      if (this._off[key]) return this._off[key];
      const base = CR.Assets.sprite('env/cloud_' + kind, 300 * 0.5 * this.rs * 1.2);
      if (!base) return null;
      const tint = CLOUDS[m] && CLOUDS[m].tint;
      const c = CR.Assets.makeCanvas(base.width, base.height), x = c.getContext('2d');
      x.drawImage(base, 0, 0);
      if (tint) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = tint; x.fillRect(0, 0, c.width, c.height); }
      this._off[key] = c;
      return c;
    }
    _img4env(name) {
      const m = /^env\/(far|mid)_(\w+)$/.exec(name);
      if (m) return this._tile(m[1], m[2]);
      if (name === 'env/rainbow') return CR.Assets.sprite(name, Math.max(200, (this._env && this._env.rainbow ? this._env.rainbow.w : 600)) * this.rs);
      return CR.Assets.sprite(name, 200 * this.rs);   // env/sun, env/cloud_*
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, dt = o.dt || 0;
      this.lang = o.lang || 'en';
      this.time += dt; this._dt = dt; this._speaking = !!o.speaking; this._weather = weather;
      const a = world.alpha == null ? 1 : clamp(world.alpha, 0, 1);
      const L = this._L = world.layout;
      const amb = weather.ambient || {};
      this._amb = amb;
      this._to = MOODS.includes(amb.env) ? amb.env : (MOODS[amb.moodIndex] || 'sunny');
      this._from = MOODS.includes(amb.envFrom) ? amb.envFrom : this._to;
      this._mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1);
      this._wind = clamp(amb.wind || 0, 0, 1); this._rain = clamp(amb.rain || 0, 0, 1);
      const E = this._envFor(L);
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const clouds = this._clouds(weather.clouds || []);
      const rbA = amb.rainbow == null ? null : clamp(amb.rainbow, 0, 1);
      this._moods((m, al) => drawEnv(g, E, m, n => this._img4env(n), { clouds, cloudImg: (k, mm) => this._cloudImg(k, mm),
        alpha: al, sunA: amb.sunA == null ? 1 : amb.sunA, rainbowA: m === 'rainbow' ? RAINBOW.rainbow.a * (rbA == null ? 1 : rbA) : 0 }));
      if (!L || L.canopyY == null) { this._particles(weather.particles, 'back'); this._particles(weather.particles, 'front'); return; }
      const C = CA(), t = this.time;
      if (C) this._moods((m, al) => {
        try { C.drawLianas(g, L, m, { t, wind: this._wind, alpha: al }); } catch (e) { /* skip */ }
        try { C.drawSea(g, L, m, { t, wind: this._wind, rain: this._rain, sunX: E.suns[m] ? E.suns[m].x : E.sunX, quality: this.quality, alpha: al, dpr: rs }); } catch (e) { /* skip */ }
      });
      this._ripples(o.title || o.done ? null : world.ripples, weather.rainRipples, a);
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, weather, o);
      else if (o.done) this._doneScene(world, weather, o);
      else this._game(world, weather, o, a);
      this._particles(weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._wipe(world.wipe, a);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }
    _fading() { return this._from !== this._to && this._mix < 1; }
    /** draw fn(mood, alpha) for the current mood, crossfading from the previous one */
    _moods(fn) { if (this._fading()) { fn(this._from, 1); fn(this._to, this._mix); } else fn(this._to, 1); }
    /** the beach foreground (CanopyArt, crossfaded) */
    _beach(L) {
      const g = this.g, C = CA();
      if (C) this._moods((m, al) => { try { C.drawCanopy(g, L, m, { t: this.time, wind: this._wind, rain: this._rain, quality: this.quality, dpr: this.rs, alpha: al }); } catch (e) { /* skip */ } });
    }
    /** the weather's drifting clouds placed in the RECIPE cloud band (kind a | b | rain) */
    _clouds(list) {
      const Cb = this._env.clouds, out = this._cloudList || (this._cloudList = []);
      out.length = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!(c.alpha > 0.01)) continue;
        const yf = clamp(((c.yf != null ? c.yf : (c.y != null ? c.y / Math.max(1, this.H) : 0.18)) - 0.04) / 0.3, 0, 1);
        const y = lerp(Cb.y0, Cb.y1, yf) + 4 * Math.sin(this.time * 0.2 + (c.ph || i));
        out.push({ kind: c.type === 'cloud_rain' ? 'rain' : c.type === 'cloud_b' ? 'b' : 'a', x: c.x, y, s: Cb.s * (c.s || 0.8) / 0.8, a: clamp(c.alpha, 0, 1) });
      }
      return out;
    }
    /** water ripple rings: the world's (rise, dock, sink, plop, dolphin, fish) + the weather's rain rings */
    _ripples(list, rain, a) {
      const P = IA(); if (!P) return;
      if (list) for (const q of list) { const al = ip(q, 'a', a); if (al > 0.01) P.drawRipple(this.g, q.x, q.y, ip(q, 'r', a), al); }
      if (rain) for (const q of rain) if (q.a > 0.01) P.drawRipple(this.g, q.x, q.y, q.r, q.a);
    }

    /* ---------- the round ---------- */
    _game(w, weather, o, a) {
      const L = this._L, P = IA(), g = this.g;
      if (!P) return;
      const t = this.time;
      // the trail (the flight's dots grow while it flies) + the finale spark running along it
      for (const tr of w.trail || []) if (tr.pts && tr.pts.length > 1) P.drawTrail(g, tr.pts, { alpha: 1, lit: clamp(ip(tr, 'lit', a) || 0, 0, 1), t });
      const F = w.finale;
      if (F && F.phase === 'spark' && isFinite(F.sparkX)) P.drawFirefly(g, ip(F, 'sparkX', a), ip(F, 'sparkY', a), 9, 1);
      // sandbars + islands back-to-front by y (rising / sinking ones too: they pass through the fixed waterline)
      const list = this._list; list.length = 0;
      for (const m of w.isles || []) {
        if (m.state === 'hidden' || m.state === 'gone') continue;
        m._ry = ip(m, 'y', a); list.push(m);
      }
      list.sort(byY);
      // while the thing hops on the island the rocket just landed on (collect), it is drawn AFTER the rocket — never hidden by it
      const onId = w.phase === 'collect' && w.rocket ? w.rocket.on : null;
      let front = null;
      for (let i = 0; i < list.length; i++) { const m = list[i]; if (onId != null && m.id === onId) { front = m; this._isle(w, m, a, L, 'body'); } else this._isle(w, m, a, L); }
      for (const s of w.splashes || []) { const k = ip(s, 'k', a); if (k > 0 && k < 1) P.drawSplash(g, s.x, s.y, s.s || 1, k); }
      this._beach(L);
      this._map(L, w.garland, F, a, null);
      // home badges (animal homes) over the islands
      for (let i = 0; i < list.length; i++) {
        const b = list[i].badge;
        if (b && b.a > 0.01) { g.save(); g.translate(b.x, b.y); P.drawHomeBadge(g, b.home, b.r, { a: b.a, pop: easeOutBack(clamp(b.a, 0, 1)) }); g.restore(); }
      }
      const sl = this._slingBack(L, w.sling, a);
      this._parrot(w.toucan, a);
      this._dolphin(w.gibbon, a);
      this._fish(w.fireflies, a);
      // the thing flying to its stamp on the map
      const f = w.flyer;
      if (f && f.thing) {
        const s = ip(f, 's', a) || 1, x = ip(f, 'x', a), y = ip(f, 'y', a), ih = L.itemH * s;
        g.save(); g.translate(x, y + 0.5 * ih); g.rotate(ip(f, 'rot', a) || 0);
        P.drawThing(g, f.thing, ih, { shadow: false });
        g.restore();
      }
      if (w.aimPts && w.aimAlpha > 0.01) P.drawAim(g, w.aimPts, { t, alpha: clamp(w.aimAlpha, 0, 1), snapped: clamp(w.aimSnap || 0, 0, 1) });
      for (const p of w.puffs || []) {
        const x = ip(p, 'x', a), y = ip(p, 'y', a);
        if (p.a > 0.01) P.drawPuff(g, x, y, p.r, p.a, p.kind || 'puff');
      }
      this._rocketW(w, a, L);
      if (front) this._isle(w, front, a, L, 'thing');
      if (sl && sl.attached) P.drawSlingFront(g, L, sl);
      const hh = w.hintHand;
      if (hh && hh.alpha > 0.01) P.drawHintHand(g, ip(hh, 'x', a), ip(hh, 'y', a), hh.press || 0, clamp(hh.alpha, 0, 1), clamp(L.S * 0.6, 84, 110));
    }
    /** the slingshot's back: posts, back strands and the leather pouch (at the rocket's centre while it sits in it, else the free
     *  twanging pouch — then the front strands go here too, the rocket has left). → the options for the front strands */
    _slingBack(L, s, a) {
      const P = IA(); if (!P || !L.sling) return null;
      let o;
      if (s) {
        const px = s._ppouchX == null ? s.pouch.x : lerp(s._ppouchX, s.pouch.x, a), py = s._ppouchY == null ? s.pouch.y : lerp(s._ppouchY, s.pouch.y, a);
        o = { pouch: { x: px, y: py }, stretch: clamp(ip(s, 'stretch', a) || 0, 0, 1), wob: clamp(ip(s, 'wob', a) || 0, -1, 1), t: this.time, attached: s.attached !== false };
        if (!isFinite(px) || !isFinite(py) || (px === 0 && py === 0)) o.pouch = { x: L.pouch.x, y: L.pouch.y };
      } else o = { pouch: { x: L.pouch.x, y: L.pouch.y }, stretch: 0, wob: 0, t: this.time, attached: true };
      P.drawPlatform(this.g, L, o);
      if (!o.attached) P.drawSlingFront(this.g, L, o);
      return o;
    }
    /** the treasure map on its driftwood post + its stamps; things = the stamps' things when there is no world garland */
    _map(L, garland, F, a, things, lit, xs) {
      const P = IA(), C = CA(), g = this.g;
      if (!L.map) return;
      const mp = L.map, mx = (mp.x0 + mp.x1) / 2;
      let postY = mp.y1 + 14;
      try { if (C && C.shoreY) postY = Math.max(postY, C.shoreY(L, mx) + 18); } catch (e) { /* default */ }
      if (L.portrait) postY = mp.y1 + 14;   // the map stands on the beach: a short stub
      const li = lit != null ? lit : F ? (F.phase === 'spark' ? clamp(ip(F, 'lit', a) || 0, 0, 1) : 1) : 0;
      const xx = xs != null ? xs : F ? clamp(ip(F, 'x', a) || 0, 0, 1) : 0;
      P.drawVine(g, mp, { slots: L.slots, mapX: L.mapX, lit: li, x: xx, postY, t: this.time, wind: this._wind, rain: this._rain });
      const sd = L.stampD || L.lanternW || 44;
      if (garland) for (const q of garland) {
        const pop = Math.max(0, q.pop == null ? 1 : ip(q, 'pop', a));
        if (pop < 0.02 || !q.thing) continue;
        g.save(); g.translate(q.x, q.y);
        P.drawLantern(g, q.thing, sd * clamp(pop, 0, 1.25), { glow: clamp(ip(q, 'glow', a) || 0, 0, 1), t: (q.t || 0) + this.time });
        g.restore();
      }
      if (things) things.forEach((th, j) => {
        const s = L.slots && L.slots[j]; if (!s || !th) return;
        g.save(); g.translate(s.x, s.y);
        P.drawLantern(g, th, sd, { glow: 0.3 + 0.25 * Math.sin(this.time * 2 + j), t: this.time + j });
        g.restore();
      });
    }
    /** an island (sand top centre x, y with every motion in it) + its thing; part 'body' | 'thing' draws only that half */
    _isle(w, m, a, L, part) {
      const P = IA(), g = this.g;
      const al = clamp(ip(m, 'alpha', a), 0, 1);
      if (!(al > 0.01)) return;
      const x = ip(m, 'x', a), y = m._ry, sc = ip(m, 'scale', a) || 1;
      const wob = ip(m, 'wob', a) || 0, wr = (w.cfg && w.cfg.wobRot) || 0.12;
      const roll = (ip(m, 'rot', a) || 0) - wr * wob;   // the world's rot = roll + wobRot·wob; the art tilts by wob about the waterline itself
      const sub = Math.max(0, ip(m, 'sub', a) || 0) / sc, dip = (ip(m, 'dip', a) || 0) / sc;
      g.save(); g.translate(x, y);
      if (roll) g.rotate(roll);
      if (sc !== 1) g.scale(sc, sc);
      const sign = m.thing && (m.thing.kind === 'dots' || m.thing.kind === 'tile');
      if (part !== 'thing') P.drawIsle(g, L.S, { seed: m.seed, sub, palm: sign ? false : undefined, rise: clamp(ip(m, 'rise', a) == null ? 1 : ip(m, 'rise', a), 0, 1), dip, wob,
        gold: clamp(ip(m, 'gold', a) || 0, 0, 1), glow: Math.max(m.glow || 0, m.flash || 0), active: clamp(ip(m, 'active', a) || 0, 0, 1),
        aim: clamp(ip(m, 'aim', a) || 0, 0, 1), stone: clamp(ip(m, 'stone', a) || 0, 0, 1), flag: clamp(ip(m, 'flag', a) || 0, 0, 1.3),
        alpha: al, rain: this._rain, wind: this._wind, t: this.time });
      let tA = clamp(ip(m, 'thingA', a) || 0, 0, 1);
      // sinking: the thing goes down WITH its island — gone once the sand top is ~0.6·itemH under the surface
      if (m.state === 'sink') tA *= clamp(1 - sub / (0.6 * L.itemH), 0, 1);
      if (tA > 0.01 && m.thing && part !== 'body' && !(m.stone > 0.5)) {
        // counting signs / sums read bigger on phones (visual QA P2-3)
        const tk = sign && L.phone ? 1.15 : 1;
        const drawT = alpha => {
          g.save(); g.translate(0, -(ip(m, 'thingHop', a) || 0));
          const wig = ip(m, 'wig', a) || 0; if (wig) g.rotate(wig);
          P.drawThing(g, m.thing, L.itemH * tk * (ip(m, 'thingS', a) || 1), { glow: m.glow || 0, alpha, count: m.count == null ? -1 : m.count });
          g.restore();
        };
        if (sub > 1) {   // still rising / sinking: above the waterline as usual, under it a faint teal-blurred ghost
          const wl = (P.waterY ? P.waterY(L.S) : 0.1 * L.S) - sub - dip, big = 4 * L.S;
          g.save(); g.beginPath(); g.rect(-big, -big, 2 * big, big + wl); g.clip(); drawT(al * tA); g.restore();
          g.save(); g.beginPath(); g.rect(-big, wl, 2 * big, big); g.clip(); drawT(al * tA * 0.22); g.restore();
        } else drawT(al * tA);
      }
      g.restore();
    }
    _rideFrame(b) {
      let nm = RIDE_FRAMES[b.frame] ? b.frame : 'idle';
      // speaking: the mouth flaps between talk and idle (only in the calm poses)
      if (nm === 'idle' || nm === 'talk' || nm === 'blink') {
        if (this._speaking) nm = Math.sin(this.time * 17) > -0.2 ? 'talk' : 'idle';
        else if (nm === 'talk') nm = Math.sin(this.time * 17) > 0.3 ? 'talk' : 'idle';
      }
      const key = 'characters/coco_ride_' + nm;
      return CR.Assets.has(key) ? key : 'characters/coco_ride_idle';
    }
    /** the world's rocket with Coco in the cockpit (MECHANICS §8 draw sequence) */
    _rocketW(w, a, L) {
      const r = w.rocket, b = w.bobo || {};
      this._rocket(L, ip(r, 'x', a), ip(r, 'y', a) - (ip(r, 'hop', a) || 0), ip(r, 'rot', a) || 0, ip(r, 'sx', a) || 1, ip(r, 'sy', a) || 1,
        clamp(ip(r, 'thrust', a) || 0, 0, 1.5), this._rideFrame(b), ip(b, 'lean', a) || 0);
    }
    /** rocket at its nozzle bottom (x, y), rot about the nozzle (0 = nose up), squash (sx, sy), exhaust puff, Coco's frame (null = empty) */
    _rocket(L, x, y, rot, sx, sy, thrust, frame, lean) {
      if (!(isFinite(x) && isFinite(y))) return;
      const g = this.g, R = RP(), B = BP(), s = L.rocketS || 0.5;
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s * (sx || 1), s * (sy || 1)); g.translate(-R.nozzle[0], -R.nozzle[1]);
      if (thrust > 0.02) {
        const k = (0.45 + 0.75 * thrust) * (1 + 0.1 * Math.sin(this.time * 41) * Math.sin(this.time * 23 + 1));
        g.save(); g.translate(R.nozzle[0], R.nozzle[1] - 4); g.scale(k, k);
        this._img('characters/flame', -30, 0, 60, 100);
        g.restore();
      }
      this._img('characters/rocket_back', 0, 0, 160, 280);
      if (frame === 'cone') this._noseCone(g);   // parked without Coco: the cockpit is closed by a coconut nose cone
      else if (frame) {
        g.save(); g.translate(R.seat[0], R.seat[1]); if (lean) g.rotate(lean); g.scale(R.boboScale || 0.868, R.boboScale || 0.868); g.translate(-B.waist[0], -B.waist[1]);
        this._img(frame, 0, 0, 200, 200);
        g.restore();
      }
      this._img('characters/rocket_front', 0, 0, 160, 280);
      g.restore();
    }
    /** a coconut-shell nose cone with a porthole and a cream band, seated in the cockpit bowl (rocket units, 160 × 280, rim ≈ y 146) */
    _noseCone(g) {
      const cx = 80, yb = 156, yt = 30, hw = 47, ln = '#5A3C28';
      const cone = () => { g.beginPath(); g.moveTo(cx - hw, yb); g.bezierCurveTo(cx - hw, yb - 62, cx - 24, yt + 34, cx, yt); g.bezierCurveTo(cx + 24, yt + 34, cx + hw, yb - 62, cx + hw, yb); g.closePath(); };
      g.save();
      const gr = g.createLinearGradient(cx - hw, 0, cx + hw, 0);
      gr.addColorStop(0, '#B48562'); gr.addColorStop(0.45, '#9A6A48'); gr.addColorStop(1, '#7E5538');
      cone(); g.fillStyle = gr; g.fill();
      g.save(); cone(); g.clip();
      g.fillStyle = '#EFE2C6'; g.fillRect(cx - hw - 2, 112, 2 * hw + 4, 12);
      g.strokeStyle = 'rgba(90,60,40,0.35)'; g.lineWidth = 2;
      for (const dx of [-26, -9, 9, 26]) { g.beginPath(); g.moveTo(cx + dx * 0.25, yt + 20); g.quadraticCurveTo(cx + dx * 0.9, 90, cx + dx * 1.3, yb); g.stroke(); }
      g.fillStyle = 'rgba(255,240,220,0.35)'; g.beginPath(); g.ellipse(cx - 20, 84, 7, 26, 0.25, 0, TAU); g.fill();
      g.restore();
      cone(); g.strokeStyle = ln; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = '#EFE2C6'; g.beginPath(); g.arc(cx, 80, 16, 0, TAU); g.fill(); g.strokeStyle = ln; g.lineWidth = 3.2; g.stroke();
      g.fillStyle = '#DDEFF2'; g.beginPath(); g.arc(cx, 80, 10, 0, TAU); g.fill(); g.lineWidth = 2; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(cx - 4, 76, 4, 2.4, -0.6, 0, TAU); g.fill();
      g.restore();
    }
    /** the parrot perched on a slingshot post / a palm (the art faces LEFT: mirrored when face = +1) */
    _parrot(q, a) {
      if (!q) return;
      const al = clamp(q.a == null ? 1 : q.a, 0, 1);
      if (al < 0.01) return;
      const g = this.g, x = ip(q, 'x', a), y = ip(q, 'y', a) - (ip(q, 'hop', a) || 0), k = PARROT.k;
      g.save(); g.globalAlpha *= al; g.translate(x, y);
      if ((q.face || -1) > 0) g.scale(-1, 1);
      if (q.state !== 'perch') g.rotate(0.1 * Math.sin(this.time * 18) * (q.flap == null ? 1 : q.flap));
      this._img(q.frame === 'parrot_call' || q.frame === 'toucan_call' ? 'characters/parrot_call' : 'characters/parrot', -PARROT.ax * k, -PARROT.ay * k, PARROT.w * k, PARROT.h * k);
      g.restore();
    }
    /** the dolphin (body centre x, y; rot along its hop; flip = a tap's somersault); under the waterline it shows faintly */
    _dolphin(q, a) {
      if (!q) return;
      const al = clamp(q.a == null ? 1 : q.a, 0, 1);
      if (al < 0.01) return;
      const g = this.g, k = DOLPHIN.k, x = ip(q, 'x', a), y = ip(q, 'y', a);
      const body = alpha => {
        g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate((ip(q, 'rot', a) || 0) + (ip(q, 'flip', a) || 0) * ((q.face || 1) < 0 ? -1 : 1));
        if ((q.face || 1) < 0) g.scale(-1, 1);
        this._img(q.frame === 'dolphin_flip' ? 'characters/dolphin_flip' : 'characters/dolphin', -DOLPHIN.ax * k, -DOLPHIN.ay * k, DOLPHIN.w * k, DOLPHIN.h * k);
        g.restore();
      };
      const wl = q.wl;
      if (wl == null || !isFinite(wl)) { body(al); return; }
      const big = 4000;
      g.save(); g.beginPath(); g.rect(-big, -big, 2 * big, big + wl); g.clip(); body(al); g.restore();
      g.save(); g.beginPath(); g.rect(-big, wl, 2 * big, big); g.clip(); body(al * 0.28); g.restore();
    }
    /** the little fish school: opaque warm peach fish with a dark outline (visual QA P2-1: they must read on the sea), a touch
     *  lighter under the surface, full in the air. Radius 10–14 logical px (the world's f.r, read defensively). */
    _fish(q, a) {
      if (!q || !q.flies) return;
      const A = clamp(q.a == null ? 1 : q.a, 0, 1);
      if (A < 0.01) return;
      const g = this.g, t = this.time;
      for (let i = 0; i < q.flies.length; i++) {
        const f = q.flies[i];
        const al = A * clamp(f.a == null ? 1 : f.a, 0, 1) * (f.air ? 1 : 0.9);
        if (al < 0.02) continue;
        const r0 = +f.r || 7, r = clamp(r0 < 9 ? 10 + (r0 - 5) * 4 / 3 : r0, 10, 14);
        g.save(); g.globalAlpha *= al; g.translate(ip(f, 'x', a), ip(f, 'y', a) + (ip(f, 'dy', a) || 0)); if (f.rot) g.rotate(f.rot);
        if ((f.face || 1) < 0) g.scale(-1, 1);
        this._fishBody(g, r, t * 9 + i * 1.7);
        g.restore();
      }
    }
    /** one fish facing RIGHT, centre (0, 0), body half-length 1.3·r: peach body, cream belly, coral tail + fin, an eye */
    _fishBody(g, r, ph) {
      const L = 1.3 * r, H = 0.78 * r, wag = Math.sin(ph) * 0.25, LN = '#3F5A6A';
      g.lineJoin = 'round'; g.lineWidth = Math.max(1.6, r * 0.2); g.strokeStyle = LN;
      // tail (wags)
      g.save(); g.translate(-L * 0.82, 0); g.rotate(wag);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-r * 0.5, -H * 1.05, -r * 0.85, -H * 0.95); g.quadraticCurveTo(-r * 0.62, 0, -r * 0.85, H * 0.95); g.quadraticCurveTo(-r * 0.5, H * 1.05, 0, 0); g.closePath();
      g.fillStyle = '#EE9A72'; g.fill(); g.stroke(); g.restore();
      // body
      g.beginPath(); g.ellipse(0, 0, L, H, 0, 0, TAU); g.fillStyle = '#F6BE8E'; g.fill();
      g.save(); g.clip(); g.fillStyle = '#FCE6C8'; g.beginPath(); g.ellipse(L * 0.1, H * 0.75, L * 0.95, H * 0.55, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(-L * 0.1, -H * 0.5, L * 0.45, H * 0.18, -0.15, 0, TAU); g.fill(); g.restore();
      g.beginPath(); g.ellipse(0, 0, L, H, 0, 0, TAU); g.stroke();
      // top fin
      g.beginPath(); g.moveTo(-L * 0.35, -H * 0.9); g.quadraticCurveTo(-L * 0.05, -H * 1.65, L * 0.3, -H * 0.92); g.fillStyle = '#EE9A72'; g.fill(); g.stroke();
      // eye
      g.fillStyle = '#2A1E1A'; g.beginPath(); g.arc(L * 0.52, -H * 0.18, r * 0.17, 0, TAU); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(L * 0.56, -H * 0.24, r * 0.06, 0, TAU); g.fill();
    }

    /* ---------- the wave wipe: a big friendly foamy wave sweeps across (covering the screen at t ≈ 0.5) ---------- */
    _wipe(wp, a) {
      if (!wp) return;
      const t = clamp(ip(wp, 't', a), 0, 1);
      if (t <= 0 || t >= 1) return;
      const P = IA(); if (!P) return;
      P.drawWave(this.g, { W: this.W, H: this.H }, t, wp.dir || { x: 1, y: 0 });
    }

    /* ---------- title / celebration props ---------- */
    /** island spots in the lagoon clear of the DOM boxes (keep, logical px), the map, slingshot, parrot perch; farthest-point */
    _propIsles(L, keep, n) {
      const S = L.S, ih = L.itemH, sea = L.sky;
      const avoid = (keep || []).concat([L.mapBox, L.slingBox, L.perchBox, L.bubble].filter(Boolean)).map(asBox);
      const cand = [];
      const y0 = Math.max(L.horizonY + 50, (L.play ? L.play.y0 : 0) + ih + 10), y1 = L.canopyY - 0.3 * S - 10;
      // the island art reaches ±0.68·S: keep it whole on screen (visual QA P3-7)
      for (let y = y0; y <= y1; y += 16) for (let x = sea.x0 + 0.72 * S; x <= sea.x1 - 0.72 * S; x += 16) {
        const f = { x: x - 0.5 * S, y: y - ih - 10, w: S, h: ih + 0.35 * S + 10 };
        if (avoid.some(k => k && boxHit(f, k, 10))) continue;
        cand.push({ x, y });
      }
      const out = [];
      if (!cand.length) return out;
      let best = cand[0], bs = -1e9;
      for (const c of cand) { const s = -Math.hypot(c.x - lerp(sea.x0, sea.x1, 0.6), c.y - lerp(y0, y1, 0.7)); if (s > bs) { bs = s; best = c; } }
      out.push(best);
      while (out.length < n) {
        let b2 = null, d2 = -1;
        for (const c of cand) {
          const d = Math.min(...out.map(o => Math.hypot(c.x - o.x, (c.y - o.y) * 1.6)));
          if (d > d2) { d2 = d; b2 = c; }
        }
        if (!b2 || d2 < S * 1.15) break;
        out.push(b2);
      }
      return out;
    }
    _layoutKey(L) { return [L.W, L.H, Math.round(L.canopyY), Math.round(L.horizonY), Math.round(L.pad.x), Math.round(L.pad.y), Math.round(L.map ? L.map.x0 : 0), Math.round(L.S)].join('|'); }
    _bobIsle(L, m, t, opt) {
      const P = IA(), g = this.g, bob = 3 * Math.sin(t * 2.5 + m.ph);
      g.save(); g.translate(m.x, m.y + bob); g.rotate(0.025 * Math.sin(t * 2.5 + m.ph - 1.57));
      if (opt.scale) g.scale(opt.scale, opt.scale);
      P.drawIsle(g, L.S, Object.assign({ seed: m.seed, rise: 1, dip: bob / (opt.scale || 1), rain: this._rain, wind: this._wind, t }, opt));
      if (m.thing) { g.translate(0, -2 * Math.max(0, Math.sin(t * 2.6 + m.ph))); P.drawThing(g, m.thing, L.itemH, {}); }
      g.restore();
    }

    /* ---------- title: Coco waves from her coconut rocket in the slingshot; islands in the lagoon, the golden arc to one ---------- */
    _titleScene(w, weather, o) {
      const L = this._L, P = IA(), g = this.g, t = this.time;
      if (!P) { this._beach(L); return; }
      const key = this._layoutKey(L) + JSON.stringify(this.titleKeep || []);
      if (!this._title || this._title.key !== key) {
        const spots = this._propIsles(L, this.titleKeep, 3).sort((p, q) => p.x - q.x);
        const isles = spots.map((s, i) => ({ x: s.x, y: s.y, seed: 3 + i * 5, thing: TITLE_THINGS[i], ph: i * 1.7 }));
        let aim = null;
        if (isles.length && CR.World && CR.World.planBallistic) {
          // the arc to an island (nearest first) whose dots never pass behind the DOM title (▶, logo, …): what a pull does
          const keep = (this.titleKeep || []).map(asBox);
          const order = isles.slice().sort((p, q) => Math.hypot(p.x - L.pad.x, p.y - L.pad.y) - Math.hypot(q.x - L.pad.x, q.y - L.pad.y));
          for (const m of order) {
            const side = m.x < L.pad.x ? 1 : -1;
            let pts = null;
            try { pts = CR.World.planBallistic({ x: L.pad.x, y: L.pad.y - 20 }, { x: m.x + side * 0.42 * L.S, y: m.y }, L, {}).aim; } catch (e) { pts = null; }
            if (!pts || pts.some(p => keep.some(k => boxHit({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 }, k, 4)))) continue;
            aim = pts; m.aimed = true; break;
          }
        }
        this._title = { key, isles, aim };
      }
      const T = this._title;
      for (const m of T.isles) this._bobIsle(L, m, t, { aim: m.aimed ? 0.6 + 0.3 * Math.sin(t * 2.2) : 0 });
      this._beach(L);
      this._map(L, null, null, 1, TITLE_STAMPS, 0, 0);
      const sl = this._slingBack(L, null, 1);
      if (T.aim) P.drawAim(g, T.aim, { t, alpha: 0.85, snapped: 1 });
      const fr = Math.floor(t / 2.6) % 3 === 2 ? 'characters/coco_ride_happy' : 'characters/coco_ride_wave';
      this._rocket(L, L.pad.x, L.pad.y, 0.02 * Math.sin(t * 1.3), 1, 1 + 0.01 * Math.sin(t * 3), 0, CR.Assets.has(fr) ? fr : 'characters/coco_ride_idle', 0);
      P.drawSlingFront(g, L, sl);
    }

    /* ---------- session done: the finished treasure map, sandbars with Coco's flags, Coco dancing on the beach ---------- */
    _doneScene(w, weather, o) {
      const L = this._L, P = IA(), g = this.g, t = this.time, dt = this._dt || 0;
      if (!P) { this._beach(L); return; }
      const dk = this.donePanel ? [this.donePanel] : [];
      const key = this._layoutKey(L) + JSON.stringify(dk) + this.gallery.length;
      if (!this._done || this._done.key !== key) {
        const spots = this._propIsles(L, dk.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h + 30 })), 3);
        this._done = { key, isles: spots.map((s, i) => ({ x: s.x, y: s.y, seed: 4 + i * 3, ph: i * 1.3 })), popT: 0.6, flyT: 0.3 };
      }
      const D = this._done;
      for (const m of D.isles) this._bobIsle(L, m, t, { scale: 0.62, stone: 1, flag: 1, gold: 1, glow: 0.3 + 0.25 * Math.sin(t * 2.4 + m.ph) });
      this._beach(L);
      const things = (this.gallery.length ? this.gallery : TITLE_STAMPS.concat([{ kind: 'obj', obj: 'ball', color: 'blue' }])).slice(-4);
      this._map(L, null, null, 1, things, 1, 0.5 + 0.5 * Math.min(1, (t % 4) / 1.2));
      D.popT -= dt; D.flyT -= dt;
      if (D.popT <= 0 && D.isles.length) { D.popT = 1.6 + Math.random(); const m = D.isles[(Math.random() * D.isles.length) | 0]; this.burst('confetti', m.x, m.y - 30, { n: 14, life: 1.8, at: true }); }
      if (D.flyT <= 0 && this._weather && this._weather.burst && L.mapX) { D.flyT = 2.4; this._weather.burst(L.mapX.x, L.mapX.y, { kind: 'bubbles', n: 10 }); }
      // the empty rocket parked in the slingshot + Coco dancing on the sand beside it
      const sl = this._slingBack(L, null, 1);
      this._rocket(L, L.pad.x, L.pad.y, 0, 1, 1, 0, 'cone', 0);
      P.drawSlingFront(g, L, sl);
      const beat = Math.floor(t * 2.6) % 2, hop = Math.max(0, Math.sin(t * 2.6 * Math.PI));
      const st = STAND(), h = (L.rocketH || 150) * 1.0, k = h / 300;
      const sy = 1 + 0.06 * hop - (1 - hop) * 0.03, sx = 1 / Math.sqrt(sy);
      const ins = L.ins || { left: 0, right: 0, bottom: 0 };
      // landscape: on the sand strip at the front of the lagoon, right of the home column; portrait: on the beach right of the slingshot
      const cy = L.portrait ? L.pad.y + 10 : L.H - ins.bottom - 10;
      let cx = L.portrait ? Math.min(L.sling.rx + 0.42 * h + 24, (L.map ? L.map.x0 : L.W) - 0.3 * h) : Math.min(L.sling.rx + 0.5 * h + 30, L.W - ins.right - 0.5 * h);
      if (!D.cx) {   // never on the rowboat / sandcastle / hut (visual QA P3-6): slide right until her box is clear of them
        let props = [];
        try { props = (CA() && CA().homeProps ? CA().homeProps(L) : []).filter(q => q.kind === 'boat' || q.kind === 'castle' || q.kind === 'hut'); } catch (e) { props = []; }
        const xMax = L.portrait ? (L.map ? L.map.x0 : L.W) - 0.25 * h : L.W - ins.right - 0.4 * h;
        for (let x = cx; x <= xMax; x += 12) { const bx = { x: x - 0.32 * h, y: cy - h, w: 0.64 * h, h }; if (!props.some(q => boxHit(bx, q, 6))) { cx = x; break; } }
        D.cx = cx;
      }
      cx = D.cx;
      g.save(); g.translate(cx, cy - hop * 16); g.rotate(Math.sin(t * 2.6 * Math.PI / 2) * 0.06); g.scale(sx, sy);
      this._img(beat || !CR.Assets.has('characters/coco_stand') ? 'characters/coco_dance' : 'characters/coco_stand', -st.feet[0] * k, -st.feet[1] * k, 300 * k, 300 * k);
      g.restore();
    }

    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, L = this._L;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((CR.CONFIG && CR.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const sky = L.sky || { x0: 0, x1: W, y0: 0, y1: this.H }, ins = L.ins || { left: 0, right: 0 };
      const bw = Math.min(600, W - ins.left - ins.right - 60, (sky.x1 - sky.x0) - 40), bh = 160;
      const cx = L.portrait ? W / 2 : clamp((sky.x0 + sky.x1) / 2, bw / 2 + 30, W - bw / 2 - 30);
      const cy = clamp((Math.max(sky.y0, L.play ? L.play.y0 : 0) + L.canopyY) / 2, (L.play ? L.play.y0 : 0) + bh / 2 + 20, L.canopyY - bh / 2 - 30);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      // a driftwood board with a parchment face and two starfish on its corners
      g.fillStyle = 'rgba(40,60,70,.22)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 9, bw, bh, 34); g.fill();
      g.fillStyle = '#B89470'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#6E5236'; g.stroke();
      g.strokeStyle = 'rgba(110,82,54,.45)'; g.lineWidth = 1.6;
      for (const yy of [-bh / 2 - 3, bh / 2 + 3]) { g.beginPath(); g.moveTo(-bw / 2 + 30, yy); g.quadraticCurveTo(0, yy + 2, bw / 2 - 30, yy); g.stroke(); }
      g.fillStyle = '#FBF3DD'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 2.5; g.strokeStyle = '#E6D3A8'; g.stroke();
      for (const sx of [-1, 1]) { g.save(); g.translate(sx * (bw / 2 + 2), -bh / 2 - 2); g.rotate(sx * 0.3 + Math.sin(this.time * 2 + sx) * 0.05); starfish(g, 22, '#E9B99A', '#B97F5E'); g.restore(); }
      const I = CR.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, INK2, null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 54, INK, '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, INK2, null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, INK, '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random, q = Math.max(0.5, this.quality);
      const colOf = c => (c && CR.PALETTE && CR.PALETTE[c]) ? CR.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
      if (type === 'sparkles') {
        const n = Math.round((opt.n || 20) * q);
        for (let i = 0; i < n; i++) {
          const a = R() * TAU, sp = 100 + R() * 240;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'sparkle' : 'pstar', tint: opt.color ? colOf(opt.color) : CONF[i % CONF.length], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 160, drag: 1.2, t: 0, life: 0.8 + R() * 0.5, size: 16 + R() * 14, rot: R() * TAU, vr: 3 });
        }
      } else if (type === 'ring') {
        fx.push({ k: 'ring', x, y, t: 0, life: opt.life || 0.4, size: opt.size || 90, color: opt.rgb || '255,255,255' });
      } else if (type === 'star') {
        fx.push({ k: 'star', x0: x, y0: y, x1: this.hudStar.x, y1: this.hudStar.y, t: -(opt.delay || 0), life: 0.8, size: 70, onDone: opt.onDone });
      } else if (type === 'confetti') {
        const n = Math.round((opt.n || 110) * q), lf = opt.life || 5;
        for (let i = 0; i < n; i++) {
          const at = !!opt.at, a = R() * TAU, sp = 120 + R() * 200;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'confetti_a' : 'confetti_b', tint: CONF[(i + (R() * 7 | 0)) % CONF.length],
            x: at ? x : R() * this.W, y: at ? y : -20 - R() * this.H * (opt.n ? 0.25 : 0.5), vx: at ? Math.cos(a) * sp : (R() - 0.5) * 60, vy: at ? Math.sin(a) * sp - 80 : 60 + R() * 120,
            g: at ? 220 : 30, drag: at ? 1.4 : 0.6, t: 0, life: lf + R() * lf * 0.4, size: (at ? 16 : 22) + R() * 10, rot: R() * TAU, vr: (R() - 0.5) * 10, sway: R() * TAU });
        }
      } else if (type === 'count') {   // a big numeral pops up over the counted starfish / the counted stamp
        for (const f of fx) if (f.k === 'num') f.t = Math.max(f.t, f.life * 0.85);
        fx.push({ k: 'num', x, y, t: 0, life: 0.6, text: String(opt.n || ''), size: opt.size || 84, disc: !!opt.disc });
      }
    }
    _fx(dt) {
      const g = this.g, fx = this.fx;
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        f.t += dt;
        if (f.t < 0) continue;
        const u = f.t / f.life;
        if (u >= 1) { if (f.onDone) f.onDone(); fx.splice(i, 1); continue; }
        if (f.k === 'p') {
          f.vy += (f.g || 0) * dt;
          if (f.drag) { f.vx *= 1 - Math.min(0.9, f.drag * dt); f.vy = Math.min(f.vy, 200); if (f.sway != null) { f.sway += dt * 3; f.x += Math.sin(f.sway) * 30 * dt; } }
          f.x += f.vx * dt; f.y += f.vy * dt; f.rot += (f.vr || 0) * dt;
          const al = u > 0.7 ? (1 - u) / 0.3 : 1;
          if (f.tint) this._tinted(f.sprite, f.tint, f.x, f.y, f.size, f.rot, al);
          else this._sprite(f.sprite, f.x, f.y, f.size, f.rot, al);
        } else if (f.k === 'ring') {
          g.strokeStyle = `rgba(${f.color},${0.8 * (1 - u)})`; g.lineWidth = 6 * (1 - u) + 1;
          g.beginPath(); g.ellipse(f.x, f.y, f.size * (0.3 + u * 0.5), 0.4 * f.size * (0.3 + u * 0.5), 0, 0, TAU); g.stroke();
        } else if (f.k === 'num') {
          const s = easeOutBack(clamp(u * 3, 0, 1)), al = u > 0.6 ? (1 - u) / 0.4 : 1;
          g.save(); g.globalAlpha *= al; g.translate(f.x, f.y - u * 50); g.scale(s, s);
          if (f.disc) {   // the numeral on a cream disc, so it reads over any prop
            const rr = (f.size || 84) * 0.63;
            g.fillStyle = 'rgba(70,52,30,0.18)'; g.beginPath(); g.arc(2, 4, rr, 0, TAU); g.fill();
            g.fillStyle = '#FBF3DD'; g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.fill();
            g.lineWidth = 4; g.strokeStyle = '#D9C48A'; g.stroke();
          }
          outlinedText(g, f.text, 0, 0, f.size || 84, '#FFFFFF', INK, 200); g.restore();
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha) {
      const spr = CR.Assets.tinted ? CR.Assets.tinted(name, color, size * this.rs) : CR.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    /** weather particles: 'back' = behind the islands, 'front' = over everything (a few drops, petals, bubbles) */
    _particles(list, layer) {
      if (!list) return;
      const g = this.g;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if ((p.layer || 'back') !== layer || !(p.alpha > 0.01)) continue;
        const nm = (p.sprite || p.type) === 'star' ? 'pstar' : (p.sprite || p.type);
        const tint = p.color && TINTABLE[nm] ? p.color : null;
        if (p.sy && p.sy !== 1) {   // rain streaks: stretched along their (wind-slanted) fall
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot || 0); g.scale(1, p.sy);
          this._sprite(nm, 0, 0, p.size, 0, Math.min(1, p.alpha));
          g.restore();
          continue;
        }
        if (tint) this._tinted(nm, tint, p.x, p.y, p.size, p.rot || 0, Math.min(1, p.alpha));
        else this._sprite(nm, p.x, p.y, p.size, p.rot || 0, Math.min(1, p.alpha), null, p.flipX);
      }
    }
    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = CR.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
      if (!spr) return;
      const k = size / Math.max(spr.width, spr.height);
      const w = spr.width * k, h = spr.height * k;
      const a0 = g.globalAlpha;
      if (alpha != null && alpha < 1) g.globalAlpha = a0 * alpha;
      if (rot || flipX) {
        g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (flipX) g.scale(-1, 1);
        g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
      } else g.drawImage(spr, x - w / 2, y - h / 2, w, h);
      g.globalAlpha = a0;
    }
    _img(name, x, y, w, h) {
      const tr = this.g.getTransform ? this.g.getTransform() : null;
      const sc = tr ? Math.max(Math.hypot(tr.a, tr.b), Math.hypot(tr.c, tr.d)) : this.rs;   // the real device scale (the rocket is scaled)
      const spr = CR.Assets.sprite(name, Math.max(Math.abs(w), Math.abs(h)) * sc * 1.05);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.rocketHit && w.rocketHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.beginPath(); g.arc(n.x, n.y, n.r, 0, TAU); g.stroke(); }
      g.strokeStyle = 'rgba(0,140,0,.5)'; g.beginPath(); g.moveTo(0, L.canopyY); g.lineTo(L.W, L.canopyY); g.moveTo(0, L.horizonY); g.lineTo(L.W, L.horizonY); g.stroke();
      for (const b of [L.mapBox, L.slingBox]) if (b) { g.strokeStyle = 'rgba(200,120,0,.6)'; g.strokeRect(b.x, b.y, b.w, b.h); }
      for (const m of w.isles || []) {
        const h = w.isleHit && w.isleHit(m.id); if (!h) continue;
        g.strokeStyle = m.target ? 'rgba(0,160,0,.7)' : 'rgba(220,0,0,.6)'; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke();
      }
      for (const h of [w.toucanHit && w.toucanHit(), w.gibbonHit && w.gibbonHit(), w.firefliesHit && w.firefliesHit()]) {
        if (h) { g.strokeStyle = 'rgba(0,200,255,.8)'; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke(); }
      }
    }
  }
  /** A Talk-time picture (question or answer button) drawn into a small canvas: answers with IsleArt.drawIcon; opt.isle — the
   *  shown thing stands on a little sandy island in a patch of lagoon, like in the game. */
  Renderer.preview = function (canvas, thing, opt) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    const P = IA();
    if (!thing || !P) return;
    try {
      g.save();
      if (opt && opt.isle) {
        const S = Math.min(cw * 0.5, ch * 0.62), ih = 0.55 * S, top = ch * 0.5 + ih * 0.42;
        const gr = g.createRadialGradient(cw / 2, top + 0.1 * S, S * 0.1, cw / 2, top + 0.1 * S, S * 1.05);
        gr.addColorStop(0, 'rgba(143,211,209,0.95)'); gr.addColorStop(0.7, 'rgba(95,176,188,0.5)'); gr.addColorStop(1, 'rgba(95,176,188,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(cw / 2, top + 0.1 * S, S * 1.05, S * 0.36, 0, 0, TAU); g.fill();
        g.translate(cw / 2, top);
        P.drawIsle(g, S, { seed: 5, rise: 1, palm: false });
        P.drawThing(g, thing, ih, {});
      } else { g.translate(cw / 2, ch / 2); P.drawIcon(g, thing, Math.min(ch, cw) * 0.94); }
      g.restore();
    } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.tileXs = tileXs;
  Renderer.drawEnv = drawEnv;
  Renderer.RECIPE = { MOODS, SKY, SEA, K, SUN, CLOUDS, RAINBOW, PARTICLES, TILES, ROWS };
  CR.Renderer = Renderer;
})(window.CR = window.CR || {});
