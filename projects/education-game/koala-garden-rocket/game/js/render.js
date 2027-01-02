/* KG.Renderer (Mika's Garden Rocket) — draws the jungle treetops and Mika's rocket flights on one canvas (DESIGN §7,
 * MECHANICS §5). Order: sky → stars → sun / moon → clouds → far → mid (the env RECIPE from tools/env_scenes.js, pasted verbatim
 * below; mood crossfade) → lianas (KG.GardenArt) → back particles → trail (+ the finale spark) → isles + stones back-to-front by y
 * (isle → thing; rising ones emerge from behind the canopy) → canopy + treehouse (GardenArt) → launch platform → vine + lanterns
 * → home badges → robin / possum / snowflakes → the flying thing → aim curve → puffs → rocket (flame → rocket_back → Mika's ride
 * frame → rocket_front) → hint hand → front particles → fx (sparkles, numerals, stars flying to the HUD, confetti) → leaf wipe
 * → chapter banner.
 * Title: Mika standing beside his bamboo rocket on the treehouse platform (mika_stand beside the whole rocket), a few isles hovering in the sky linked by
 * a sparkly trail, two lit lanterns on the vine. Session done: Mika dances on the platform under a garland of every lantern lit
 * this session, the rocket parked beside him, firefly bursts and confetti.
 * Every moving world value is interpolated with its `_p` twin and world.alpha. Logical coordinates (short side 720) × render
 * scale rs = device pixels. */
(function (KG) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const INK = '#4A3626', INK2 = '#7A6544';

  /* ---------- RECIPE: pasted verbatim from tools/env_scenes.js (docs/reports/art_env.md §3) ---------- */
  const MOODS = ['spring', 'summer', 'autumn', 'winter'];
  const SKY = {                 // = tools/art_env.js SKY (asserted below); winter = DESIGN §0 exact (pale grey-blue, NOT night)
    spring: [[0, '#A9D3EA'], [0.62, '#E4EADF'], [1, '#F8E6CC']],
    summer: [[0, '#80C2E6'], [1, '#DCEFF3']],
    autumn: [[0, '#C9C3C8'], [0.55, '#DFD0CA'], [1, '#EFD9C2']],
    winter: [[0, '#AFC3D6'], [1, '#E4ECF2']],
  };
  const K = { far: 0.6, mid: 0.62 };
  // sun per season (winter: a pale, hazy sun; env/moon.svg stays only for an optional dusk moon). place: 'low' = over the far
  // skyline at fx of the sky width, fy·size above the far roof line (autumn: sinking behind it); 'high' = the gap beside the
  // bubble (landscape) / above the bubble (portrait), fx shifts it within the gap
  const SUN = {
    spring: { body: 'sun', a: 0.95, size: 104, glow: '255,240,214', place: 'low', fx: 0.2, fy: 0.55 },
    summer: { body: 'sun', a: 1, size: 96, glow: '255,250,226', place: 'high', fx: 0.6, fy: 0 },
    autumn: { body: 'sun', a: 0.7, size: 118, glow: '255,226,196', place: 'low', fx: 0.78, fy: -0.02 },
    winter: { body: 'sun', a: 0.6, size: 92, glow: '255,255,250', place: 'high', fx: 0.4, fy: 0 },
  };
  const CLOUDS = {
    spring: { n: 3, alpha: 0.92, kinds: ['a', 'b'], tint: 'rgba(255,232,214,0.25)' },
    summer: { n: 3, alpha: 0.96, kinds: ['b', 'a'], tint: null },
    autumn: { n: 3, alpha: 0.9, kinds: ['b', 'a'], tint: 'rgba(200,194,204,0.35)' },
    winter: { n: 4, alpha: 0.9, kinds: ['b', 'a'], tint: 'rgba(196,208,222,0.4)' },
  };
  const STARS = { night: 0, color: '255,250,232', density: 1 / 9000, max: 90 };   // no stars in the city seasons (winter is day)
  // weather particles per season (names in particles/): back = behind the isles, front = in front (few, small)
  const PARTICLES = {
    spring: { back: ['petal', 'mote'], front: ['butterfly', 'petal'], n: 14 },
    summer: { back: ['mote', 'sparkle'], front: ['butterfly'], n: 14 },
    autumn: { back: ['leaf', 'mote'], front: ['leaf'], n: 18 },
    winter: { back: ['snow', 'mote'], front: ['snow'], n: 30 },
  };
  const TILES = { far: [1200, 720], mid: [1200, 300], cloud: [300, 140], sun: [200, 200], moon: [200, 200] };
  // far row farBase (640) sits on mid row midFar (150); mid row midBase (300) is midDrop px below canopyY; farTop = highest far art
  const ROWS = { midBase: 300, midSolid: 126, midFar: 150, farBase: 640, farSolid: 540, farTop: 290, midDrop: 40 };

  /** Pure layout of the background for a W × H screen. ins = safe-area insets; layout = world.layout. */
  function envLayout(W, H, ins, layout) {
    ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const portrait = H > W, tall = H / W > 1.6;
    const lay = layout || {};
    const play = lay.play || { y0: ins.top + (portrait ? 244 : 162) };
    const hm = lay.home ? (lay.home.x0 != null ? lay.home : { x0: lay.home.x, x1: lay.home.x + lay.home.w, y0: lay.home.y, y1: lay.home.y + lay.home.h }) : null;
    const canopyY = Math.round(lay.canopyY != null ? lay.canopyY : (portrait ? H - ins.bottom - Math.round(280 * (tall ? 1.15 : 1)) + 30 : H - ins.bottom - 70));
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;            // skill rule: background layers ×1.36 on tall portrait
    const kf = K.far * kp, km = K.mid * kp;
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(W * 0.5 - 600 * km), y: canopyY + ROWS.midDrop * kp - 300 * km };
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W * (portrait ? 0.55 : 0.6) - 690 * kf), y: mid.y + ROWS.midFar * km - ROWS.farBase * kf };
    const sky = { y0: 0, y1: canopyY };
    // fix round 2 (visual P2-1): the MEASURED DOM HUD (world.hudKeep — 485 logical px wide on a phone) together with the logical
    // keep box, so the moon / the noon sun never sit behind the star + dots pills
    const hud0 = lay.hud || { x: W - ins.right - 160, y: 0, w: 160 + ins.right, h: ins.top + 96 };
    const hk = lay.hudKeep && lay.hudKeep[0];
    const hud = hk ? { x: Math.min(hud0.x, hk.x), y: 0, w: Math.max(hud0.x + hud0.w, hk.x + hk.w) - Math.min(hud0.x, hk.x), h: Math.max(hud0.y + hud0.h, hk.y + hk.h) } : hud0;
    const bub = lay.bubble || (portrait ? { x: ins.left + 24, y: ins.top + 110, w: W - ins.left - ins.right - 48, h: 124 } : { x: ins.left + 24, y: ins.top + 18, w: Math.min(700, W - ins.left - 224), h: 134 });
    const sx0 = portrait ? ins.left : (hm ? hm.x1 : ins.left + 272), sx1 = W - ins.right;
    const hill = far.y + (ROWS.farTop + 40) * kf;                 // ≈ the far dome line on screen
    // sun / moon per mood
    const suns = {};
    for (const m of Object.keys(SUN)) {
      const S = SUN[m], size = Math.round(S.size * (portrait ? 1.05 : 1));
      let x, y;
      if (S.place === 'low') { x = sx0 + S.fx * (sx1 - sx0); y = hill - S.fy * size; y = Math.max(y, play.y0 + size * 0.6); }
      else if (portrait) {
        x = ins.left + Math.max(size * 0.7, S.fx * (hud.x - ins.left)); y = ins.top + Math.max(size * 0.55, (bub.y - ins.top) * 0.5);
        // no room left of the HUD (or the body would touch it): the sky band under the bubble, on the left (the vine is on the right)
        if (x + size * 0.5 + 12 > hud.x && y - size * 0.5 < hud.y + hud.h) { x = ins.left + 0.7 * size; y = bub.y + bub.h + 0.75 * size; }
      } else {
        const gx0 = bub.x + bub.w + 12, gx1 = hud.x - 12;
        if (gx1 - gx0 >= size + 20) { x = gx0 + size / 2 + 10 + S.fx * (gx1 - gx0 - size - 20); y = ins.top + Math.max(size * 0.6, (play.y0 - ins.top) * 0.42); }
        else { x = hud.x - size * 0.55 - (1 - S.fx) * 40; y = Math.max(hud.y + hud.h, bub.y + bub.h) + size * 0.65; }
      }
      suns[m] = { x, y, size };
    }
    const clouds = { y0: ins.top + 26, y1: Math.max(ins.top + 44, (portrait ? bub.y + bub.h + 140 : play.y0 + 60)), s: portrait ? 0.46 : 0.42 };
    // a seeded star field in the sky above the hills (weather may pass its own)
    const stars = [];
    let s = (W * 73856093 ^ H * 19349663) >>> 0; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const n = Math.min(STARS.max, Math.round(W * hill * STARS.density));
    for (let i = 0; i < n; i++) stars.push({ x: rnd() * W, y: ins.top + 6 + Math.pow(rnd(), 1.3) * (hill - ins.top - 30), r: 0.8 + rnd() * rnd() * 1.8, ph: rnd() * 6.283, sp: 0.6 + rnd() * 1.6 });
    return { W, H, portrait, tall, kp, canopyY, far, mid, sky, sun: suns.summer, suns, clouds, stars, _g: null };
  }
  /** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
  /** Draw the background for mood m. img(name) → a drawable for 'env/far_summer' etc. (Image or KG.Assets.exact canvas).
   *  opt = { clouds: [{kind:'a'|'b', x, y, s, a?}] (centres, from weather.clouds), cloudImg(kind, m) → tinted drawable (optional),
   *  alpha, sunA (0..1 multiplier, weather.ambient.sunA), moonA (night body multiplier, weather.ambient.moonA), stars ([{x, y, r, a}]
   *  from the weather; default L.stars), starsA (0..1; default 1 at night, else 0; weather.ambient.stars), t (s, twinkle) }.
   *  Pure canvas; gradients cached on L per context. */
  function drawEnv(g, L, m, img, opt) {
    opt = opt || {};
    const W = L.W, R = RECIPE_TABLES;
    g.save(); if (opt.alpha != null) g.globalAlpha = opt.alpha;
    const a0 = g.globalAlpha;
    const tile = (name, Ly) => { const im = img(name); if (!im) return; for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im, Math.floor(x), Math.round(Ly.y), Math.ceil(Ly.w) + 1, Math.round(Ly.h)); };
    if (!L._g || L._g.ctx !== g) L._g = { ctx: g, sky: {}, glow: {} };
    // 0 sky (the bottom stop continues below canopyY; the near canopy covers it)
    let gr = L._g.sky[m];
    if (!gr) { gr = g.createLinearGradient(0, L.sky.y0, 0, L.sky.y1); for (const [o, c] of R.SKY[m]) gr.addColorStop(o, c); L._g.sky[m] = gr; }
    g.fillStyle = gr; g.fillRect(0, 0, W, L.H);
    // 1 stars
    const sa = opt.starsA != null ? opt.starsA : (m === 'winter' ? R.STARS.night : 0);
    if (sa > 0.01) {
      const t = opt.t || 0, list = opt.stars || L.stars;
      g.fillStyle = 'rgb(' + R.STARS.color + ')';
      for (const s of list) {
        const tw = s.a != null ? s.a : 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
        g.globalAlpha = a0 * sa * Math.max(0, tw);
        g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.283); g.fill();
        if (s.r > 1.9) { g.fillRect(s.x - s.r * 2.6, s.y - 0.5, s.r * 5.2, 1); g.fillRect(s.x - 0.5, s.y - s.r * 2.6, 1, s.r * 5.2); }
      }
      g.globalAlpha = a0;
    }
    // 2 sun / moon + glow
    const sm = R.SUN[m], sn = (L.suns && L.suns[m]) || L.sun, ba = sm.a * (sm.body === 'moon' ? (opt.moonA == null ? 1 : opt.moonA) : (opt.sunA == null ? 1 : opt.sunA));
    if (ba > 0.01) {
      let gl = L._g.glow[m];
      if (!gl) { gl = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.3); gl.addColorStop(0, `rgba(${sm.glow},0.45)`); gl.addColorStop(1, `rgba(${sm.glow},0)`); L._g.glow[m] = gl; }
      g.globalAlpha = a0 * ba; g.fillStyle = gl; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.3, 0, 7); g.fill();
      const si = img('env/' + sm.body); if (si) g.drawImage(si, sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
      g.globalAlpha = a0;
    }
    // 3 clouds
    const cc = R.CLOUDS[m];
    for (const c of opt.clouds || []) {
      const im = opt.cloudImg ? opt.cloudImg(c.kind, m) : img('env/cloud_' + c.kind), w = 300 * c.s, h = 140 * c.s;
      if (!im) continue;
      g.globalAlpha = a0 * cc.alpha * (c.a == null ? 1 : c.a); g.drawImage(im, c.x - w / 2, c.y - h / 2, w, h);
    }
    g.globalAlpha = a0;
    // 4 far, 5 mid
    tile('env/far_' + m, L.far); tile('env/mid_' + m, L.mid);
    g.restore();
  }
  // the tables drawEnv reads (render.js: `const RECIPE_TABLES = { SKY, SUN, CLOUDS, STARS };`)
  const RECIPE_TABLES = { SKY, SUN, CLOUDS, STARS };

  /* ---------- character art (docs/reports/art_mika.md, MECHANICS §5) ---------- */
  const RIDE_FRAMES = { idle: 1, blink: 1, talk: 1, happy: 1, cheer: 1, think: 1, oops: 1, wave: 1, giggle: 1, look: 1 };
  const RP = () => (KG.World && KG.World.rocketPoints ? KG.World.rocketPoints() : (KG.ROCKET_POINTS || { nozzle: [80, 276], seat: [80, 163], nose: [80, 2], mikaScale: 0.868 }));
  const BP = () => (KG.World && KG.World.mikaPoints ? KG.World.mikaPoints() : (KG.MIKA_POINTS || { waist: [100, 188] }));
  const STAND = () => (KG.MIKA_POINTS && KG.MIKA_POINTS.stand) || { feet: [150, 290], box: [84, 28, 230, 292] };
  const ROBIN = { w: 160, h: 140, ax: 80, ay: 136, k: 0.5 };
  const POSSUM = { w: 180, h: 200, ax: 90, ay: 6, k: 0.67 };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const IA = () => KG.IsleArt;
  const CA = () => KG.GardenArt;
  const TINTABLE = { dot: 1, confetti_a: 1, confetti_b: 1, mote: 1, dust: 1, sparkle: 1, pstar: 1, mist: 1 };
  // the things on the title isles (answer colours, a friend, strawberries) and its two lit lanterns
  const TITLE_THINGS = [{ kind: 'obj', obj: 'can', color: 'red' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'animal', animal: 'duck' },
    { kind: 'dots', n: 3 }, { kind: 'obj', obj: 'boot', color: 'blue' }];
  const TITLE_LANTERNS = [{ kind: 'obj', obj: 'flower', color: 'purple' }, { kind: 'shape', shape: 'heart', color: 'red' }];
  // the leaf wipe per mood: a soft green haze band + big jungle leaves riding it ([haze, haze light, leaf colours…])
  // the season wipe: a soft haze band + big seasonal bits riding it ([haze, haze light], [fill, outline] pairs)
  const WIPE = {
    spring: { haze: ['#EBD9D9', '#F7EEEA'], leaves: [['#F1D3D3', '#C9A3A3'], ['#F6E1DC', '#CFAFA8'], ['#E9C8CC', '#B9969B'], ['#F8E8E2', '#D2B6AE']] },
    summer: { haze: ['#D8ECEF', '#F1F8F6'], leaves: [['#A9C79A', '#7A9A6E'], ['#BCD5A8', '#8AA87A'], ['#9FBE8E', '#6F8F62'], ['#C8DDB6', '#93AE84']] },
    autumn: { haze: ['#EBD6B8', '#F6EADA'], leaves: [['#C9A060', '#8E6C3A'], ['#B8875A', '#7E5A38'], ['#D3B27A', '#987A46'], ['#BF9A6A', '#856640']] },
    winter: { haze: ['#DCE6EF', '#F2F6FA'], leaves: [['#F7FBFF', '#B8C8D8'], ['#EEF4FA', '#AEC0D2'], ['#F4F8FC', '#B4C6D6'], ['#FFFFFF', '#C0CEDC']] }
  };
  const WIPE_SPR = { spring: ['petal', 'sparkle', 'butterfly'], summer: ['mote', 'sparkle', 'butterfly'], autumn: ['leaf', 'sparkle', 'leaf'], winter: ['snow', 'sparkle', 'snow'] };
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
  /** a five-petal blossom (spring wipe) centred at (x, 0), radius r */
  function blossomShape(g, x, r, fill, line) {
    g.save(); g.translate(x, 0);
    for (let k = 0; k < 5; k++) { g.save(); g.rotate(k * TAU / 5); g.beginPath(); g.ellipse(0, -r * 0.55, r * 0.42, r * 0.55, 0, 0, TAU); g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = 2; g.stroke(); g.restore(); }
    g.fillStyle = '#F4D27A'; g.beginPath(); g.arc(0, 0, r * 0.22, 0, TAU); g.fill();
    g.restore();
  }
  /** a big soft sun sparkle (summer wipe): a warm glow + a 4-point star */
  function sunSparkle(g, x, r, i) {
    g.save(); g.translate(x, 0); g.rotate((i % 3) * 0.3);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.4); gr.addColorStop(0, 'rgba(255,246,214,0.9)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 1.4, 0, TAU); g.fill();
    g.beginPath(); for (let k = 0; k < 8; k++) { const rr = k % 2 ? r * 0.28 : r; const an = k * Math.PI / 4; g.lineTo(Math.sin(an) * rr, -Math.cos(an) * rr); } g.closePath();
    g.fillStyle = '#FFF4CF'; g.fill(); g.strokeStyle = 'rgba(214,176,96,0.8)'; g.lineWidth = 2; g.stroke();
    g.restore();
  }
  /** a big jungle leaf (tip along +x from its stem at the origin), length len: two-tone halves + a midrib */
  function leafShape(g, len, c1, c2) {
    const w = len * 0.3;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.25, -w * 1.1, len * 0.7, -w, len, 0); g.bezierCurveTo(len * 0.7, w * 0.2, len * 0.3, w * 0.1, 0, 0);
    g.fillStyle = c1; g.fill();
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.3, w * 0.1, len * 0.7, w * 0.2, len, 0); g.bezierCurveTo(len * 0.7, w, len * 0.25, w * 1.1, 0, 0);
    g.fillStyle = c2; g.fill();
    g.strokeStyle = 'rgba(40,60,36,0.35)'; g.lineWidth = Math.max(1.5, len * 0.015);
    g.beginPath(); g.moveTo(-len * 0.08, 0); g.quadraticCurveTo(len * 0.5, -w * 0.05, len * 0.96, 0); g.stroke();
  }
  const boxHit = (a, b, pad) => a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this._off = {};
      this.gallery = [];                 // the lanterns lit this session (the celebration garland)
      this._list = [];                   // reused: the isles to draw this frame, sorted by y
      this._title = null; this._done = null;
      this.donePanel = null; this.titleKeep = null;
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      KG.Assets.dropExact();
      this._envKey = ''; this._off = {};
      this._title = null; this._done = null;
    }
    /** pre-rasterize a mood's tiles and canopy bitmap (so the crossfade and the first round never stutter) */
    prewarm(layout, mood) {
      if (!layout) return;
      this._envFor(layout);
      const m = MOODS[clamp(mood | 0, 0, 3)];
      for (const l of ['far', 'mid']) this._tile(l, m);
      const A = KG.Assets, C = CA();
      if (C && A && A.total && A.loaded >= A.total && layout.canopyY != null) {
        const c = this._scratch || (this._scratch = A.makeCanvas(4, 4)), x = c.getContext('2d');
        try { C.drawCanopy(x, layout, m, { t: 0, dpr: this.rs, quality: this.quality, noPlatform: true }); } catch (e) { /* cache only */ }
      }
    }
    /** build the bitmap caches of this round's isles + things before the first tap */
    prewarmRound(world) {
      const P = IA(); if (!P || !world || !world.isles || !world.layout) return;
      const c = this._scratch || (this._scratch = KG.Assets.makeCanvas(4, 4)), x = c.getContext('2d');
      x.setTransform(this.rs, 0, 0, this.rs, 0, 0);
      const L = world.layout, am = this._amb || {}, night = am.snow ? Math.max(am.night || 0, 0.95) : (am.night || 0);
      try {
        for (const m of world.isles) {
          if (m.state === 'gone') continue;
          P.drawIsle(x, L.S, { seed: m.seed, rise: 1, night });
          if (m.thing) P.drawThing(x, m.thing, L.itemH, {});
        }
      } catch (e) { /* cache only */ }
    }
    /** the lanterns lit this session (the celebration garland) */
    setGallery(list) { this.gallery = (list || []).slice(-12); this._done = null; }
    clearGallery() { this.gallery = []; this._done = null; }

    /* ---------- env ---------- */
    _envFor(L) {
      const ins = (L && L.ins) || { top: 0, left: 0, right: 0, bottom: 0 };
      const b = (L && L.bubble) || {}, hm = (L && L.home) || {};
      const key = [this.W, this.H, Math.round(ins.top), Math.round(ins.left), Math.round(ins.right), Math.round(ins.bottom), L && L.play ? Math.round(L.play.y0) : 0,
        L ? Math.round(L.canopyY) : 0, Math.round(hm.x1 || 0), Math.round(hm.y0 || 0), Math.round(b.x || 0), Math.round(b.w || 0), Math.round(b.h || 0),
        JSON.stringify((L && L.hudKeep) || null)].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, ins, L);
      this._envKey = key;
      return this._env;
    }
    _tile(layer, m) {
      const Ly = this._env[layer];
      return KG.Assets.exact('env/' + layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
    }
    /** a cloud through its mood's 'source-atop' tint, cached */
    _cloudImg(kind, m) {
      const key = 'cloud' + kind + m;
      if (this._off[key]) return this._off[key];
      const base = KG.Assets.sprite('env/cloud_' + kind, 300 * 0.5 * this.rs * 1.2);
      if (!base) return null;
      const tint = CLOUDS[m] && CLOUDS[m].tint;
      const c = KG.Assets.makeCanvas(base.width, base.height), x = c.getContext('2d');
      x.drawImage(base, 0, 0);
      if (tint) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = tint; x.fillRect(0, 0, c.width, c.height); }
      this._off[key] = c;
      return c;
    }
    _img4env(name) {
      const m = /^env\/(far|mid)_(\w+)$/.exec(name);
      if (m) return this._tile(m[1], m[2]);
      return KG.Assets.sprite(name, 200 * this.rs);   // env/sun, env/moon, env/cloud_*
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
      this._to = MOODS.includes(amb.env) ? amb.env : (MOODS[amb.moodIndex] || 'spring');
      this._from = MOODS.includes(amb.envFrom) ? amb.envFrom : this._to;
      this._mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1);
      this._night = clamp(amb.night || 0, 0, 1); this._isleNight = amb.snow ? Math.max(this._night, 0.95) : this._night;   // winter: snow caps + warm windows on the isles (visual QA P2-6)
      this._envFor(L);
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const clouds = this._clouds(weather.clouds || []);
      const stars = weather.stars && weather.stars.length ? weather.stars : null;
      this._moods((m, al) => drawEnv(g, this._env, m, n => this._img4env(n), { clouds, cloudImg: (k, mm) => this._cloudImg(k, mm),
        alpha: al, sunA: amb.sunA == null ? 1 : amb.sunA, moonA: amb.moonA == null ? 1 : amb.moonA,
        starsA: amb.stars == null ? (m === 'winter' ? 1 : 0) : amb.stars, stars: stars || undefined, t: this.time }));
      if (amb.rain > 0.01 && L && L.canopyY != null) { g.fillStyle = 'rgba(110,122,142,' + (0.08 * clamp(amb.rain, 0, 1)).toFixed(3) + ')'; g.fillRect(0, 0, L.W, L.canopyY + 40); }   // a shower dims the sky a little (DESIGN §00)
      if (!L || L.canopyY == null) { this._particles(weather.particles, 'back'); this._particles(weather.particles, 'front'); return; }
      const C = CA();
      if (C && !o.title) this._moods((m, al) => { try { C.drawLianas(g, L, m, { t: this.time, alpha: al }); } catch (e) { /* skip */ } });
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
    /** the canopy foreground + treehouse (GardenArt, crossfaded) and the launch platform (IsleArt) */
    _canopy(L, glow) {
      const g = this.g, C = CA(), P = IA(), rs = this.rs;
      if (C) this._moods((m, al) => { try { C.drawCanopy(g, L, m, { t: this.time, night: this._night, quality: this.quality, dpr: rs, alpha: al, noPlatform: true, rain: (this._amb && this._amb.rain) || 0 }); } catch (e) { /* skip */ } });
      if (P && L.platform) P.drawPlatform(g, L.platform.x0, L.platform.x1, L.platform.y, { padX: L.pad.x, glow: glow || 0, t: this.time });
    }
    /** the weather's drifting clouds placed in the RECIPE cloud band */
    _clouds(list) {
      const Cb = this._env.clouds, out = this._cloudList || (this._cloudList = []);
      out.length = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!(c.alpha > 0.01)) continue;
        const yf = clamp(((c.yf != null ? c.yf : (c.y != null ? c.y / Math.max(1, this.H) : 0.18)) - 0.04) / 0.3, 0, 1);
        const y = lerp(Cb.y0, Cb.y1, yf) + 4 * Math.sin(this.time * 0.2 + (c.ph || i));
        out.push({ kind: c.type === 'cloud_b' ? 'b' : 'a', x: c.x, y, s: Cb.s * (c.s || 0.8) / 0.8, a: clamp(c.alpha, 0, 1) });
      }
      return out;
    }

    /* ---------- the round ---------- */
    _game(w, weather, o, a) {
      const L = this._L, P = IA(), g = this.g;
      if (!P) return;
      const t = this.time, night = this._night;
      // the trail (the current flight's trail grows while it flies) + the finale spark
      for (const tr of w.trail || []) if (tr.pts && tr.pts.length > 1) P.drawTrail(g, tr.pts, { alpha: 1, lit: clamp(ip(tr, 'lit', a) || 0, 0, 1), t, night });
      const F = w.finale;
      if (F && F.phase === 'spark' && isFinite(F.sparkX)) P.drawFirefly(g, ip(F, 'sparkX', a), ip(F, 'sparkY', a), 9, 1);
      // isles + stones back-to-front by y (rising / sinking ones too: all before the canopy, they emerge from it)
      const list = this._list; list.length = 0;
      for (const m of w.isles || []) {
        if (m.state === 'hidden' || m.state === 'gone') continue;
        m._ry = ip(m, 'y', a); list.push(m);
      }
      list.sort(byY);
      // fix round 2 (visual P1-1): while the thing hops on the isle the rocket just docked on (collect: the hop, the strawberry count,
      // the home badge), it is drawn AFTER the rocket — never hidden behind Mika
      const onId = w.phase === 'collect' && w.rocket ? w.rocket.on : null;
      let front = null;
      for (let i = 0; i < list.length; i++) { const m = list[i]; if (onId != null && m.id === onId) { front = m; this._isle(m, a, L, 'body'); } else this._isle(m, a, L); }
      this._canopy(L, 0);
      // the garland vine + its lanterns
      P.drawVine(g, L.vine.x, L.vine.y0, L.vine.y1, { t, sway: this._amb.wind || 0 });
      for (const q of w.garland || []) {
        const pop = Math.max(0, q.pop == null ? 1 : ip(q, 'pop', a));
        if (pop < 0.02 || !q.thing) continue;
        g.save(); g.translate(q.x, q.y);
        P.drawLantern(g, q.thing, (L.lanternW || 48) * pop, { swing: ip(q, 'swing', a) || 0, glow: clamp(ip(q, 'glow', a) || 0, 0, 1), night, t: (q.t || 0) + t });
        g.restore();
      }
      // home badges (animal homes) over the isles
      for (let i = 0; i < list.length; i++) {
        const b = list[i].badge;
        if (b && b.a > 0.01) { g.save(); g.translate(b.x, b.y); P.drawHomeBadge(g, b.home, b.r, { a: b.a, pop: easeOutBack(clamp(b.a, 0, 1)) }); g.restore(); }
      }
      this._robin(w.robin, a);
      this._possum(w.possum, a);
      this._snowflakes(w.snowflakes, a);
      // the thing flying to its lantern
      const f = w.flyer;
      if (f && f.thing) {
        const s = ip(f, 's', a) || 1, x = ip(f, 'x', a), y = ip(f, 'y', a), ih = L.itemH * s;
        g.save(); g.translate(x, y + 0.5 * ih); g.rotate(ip(f, 'rot', a) || 0);
        P.drawThing(g, f.thing, ih, { shadow: false, night: this._night });
        g.restore();
      }
      if (w.aimPts && w.aimAlpha > 0.01) P.drawAim(g, w.aimPts, { t, alpha: w.aimAlpha });
      for (const p of w.puffs || []) {
        const x = ip(p, 'x', a), y = ip(p, 'y', a);
        if (p.kind === 'leaf') this._sprite('leaf', x, y, 2.4 * p.r, p.rot || 0, p.a == null ? 1 : p.a);
        else P.drawPuff(g, x, y, p.r, p.a, p.kind);
      }
      this._rocketW(w, a, L);
      if (front) this._isle(front, a, L, 'thing');
      const hh = w.hintHand;
      if (hh && hh.alpha > 0.01) P.drawHintHand(g, ip(hh, 'x', a), ip(hh, 'y', a), hh.press || 0, hh.alpha, clamp(L.S * 0.6, 84, 110));
    }
    /** an isle (top centre x, y with every motion in it) + its thing; part 'body' | 'thing' draws only that half */
    _isle(m, a, L, part) {
      const P = IA(), g = this.g;
      const al = clamp(ip(m, 'alpha', a), 0, 1);
      if (!(al > 0.01)) return;
      const x = ip(m, 'x', a), y = m._ry, sc = ip(m, 'scale', a) || 1;
      g.save(); g.translate(x, y);
      const rot = ip(m, 'rot', a) || 0; if (rot) g.rotate(rot);
      if (sc !== 1) g.scale(sc, sc);
      if (part !== 'thing') P.drawIsle(g, L.S, { seed: m.seed, rise: clamp(ip(m, 'rise', a) == null ? 1 : ip(m, 'rise', a), 0, 1), dip: ip(m, 'dip', a) || 0, wob: ip(m, 'wob', a) || 0,
        sway: m.sway || 0, gold: clamp(ip(m, 'gold', a) || 0, 0, 1), glow: Math.max(m.glow || 0, m.flash || 0), active: clamp(ip(m, 'active', a) || 0, 0, 1),
        night: this._isleNight || this._night, stone: clamp(ip(m, 'stone', a) || 0, 0, 1), alpha: al, t: this.time,
        fold: clamp(ip(m, 'fold', a) || 0, 0, 1), stem: L.canopyY != null ? Math.max(0, (L.canopyY + 40 - y) / sc) : 0, wet: (this._amb && this._amb.rain) || 0, snow: this._amb && this._amb.snow });
      const tA = clamp(ip(m, 'thingA', a) || 0, 0, 1);
      if (tA > 0.01 && m.thing && part !== 'body') {
        g.translate(0, -(ip(m, 'thingHop', a) || 0));
        const wig = ip(m, 'wig', a) || 0; if (wig) g.rotate(wig);
        P.drawThing(g, m.thing, L.itemH * (ip(m, 'thingS', a) || 1), { glow: m.glow || 0, alpha: al * tA, count: m.count == null ? -1 : m.count, night: this._night });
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
      const key = 'characters/mika_ride_' + nm;
      return KG.Assets.has(key) ? key : 'characters/mika_ride_idle';
    }
    /** the world's rocket with Mika in the cockpit (MECHANICS §5 draw sequence) */
    _rocketW(w, a, L) {
      const r = w.rocket, b = w.mika || {};
      this._rocket(L, ip(r, 'x', a), ip(r, 'y', a) - (ip(r, 'hop', a) || 0), ip(r, 'rot', a) || 0, ip(r, 'sx', a) || 1, ip(r, 'sy', a) || 1,
        clamp(ip(r, 'thrust', a) || 0, 0, 1.5), this._rideFrame(b), ip(b, 'lean', a) || 0);
    }
    /** rocket at its nozzle bottom (x, y), rot about the nozzle (0 = nose up), squash (sx, sy), flame thrust, Mika's frame (null = empty) */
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
      if (frame && frame !== 'cone') {
        g.save(); g.translate(R.seat[0], R.seat[1]); if (lean) g.rotate(lean); g.scale(R.mikaScale || 0.868, R.mikaScale || 0.868); g.translate(-B.waist[0], -B.waist[1]);
        this._img(frame, 0, 0, 200, 200);
        g.restore();
      }
      this._img('characters/rocket_front', 0, 0, 160, 280);
      if (frame === 'cone') this._noseCone(g);   // parked without Mika (title / done): the cockpit is closed by a tin nose cone, over the windshield
      g.restore();
    }
    /** a zinc nose cone (zinc grey-green, sage band, rivets, porthole, brass sprinkler-rose tip), seated in the cockpit bowl (rocket units, 160 × 280, rim ≈ y 146):
     *  the parked title rocket gets a pointed top so it reads as a ROCKET (visual P2-6 / P3-8). Tin palette, no answer colour. */
    _noseCone(g) {
      const cx = 80, yb = 160, yt = 14, hw = 52, ln = '#687571';
      const cone = () => { g.beginPath(); g.moveTo(cx - hw, yb); g.bezierCurveTo(cx - hw, yb - 62, cx - 24, yt + 34, cx, yt); g.bezierCurveTo(cx + 24, yt + 34, cx + hw, yb - 62, cx + hw, yb); g.closePath(); };
      g.save();
      const gr = g.createLinearGradient(cx - hw, 0, cx + hw, 0);
      gr.addColorStop(0, '#DCE3E0'); gr.addColorStop(0.45, '#C6CFCB'); gr.addColorStop(1, '#A7B2AE');
      cone(); g.fillStyle = gr; g.fill();
      g.save(); cone(); g.clip();
      g.fillStyle = '#9DB78A'; g.fillRect(cx - hw - 2, 108, 2 * hw + 4, 12);                     // a sage band
      g.fillStyle = '#B3BDB9'; for (const dx of [-36, -18, 0, 18, 36]) { g.beginPath(); g.arc(cx + dx, 132, 2.6, 0, TAU); g.fill(); }   // rivets
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(cx - 20, 70, 7, 30, 0.25, 0, TAU); g.fill();   // highlight
      g.restore();
      cone(); g.strokeStyle = ln; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
      // the porthole
      g.fillStyle = '#B3BDB9'; g.beginPath(); g.arc(cx, 66, 17, 0, TAU); g.fill(); g.strokeStyle = ln; g.lineWidth = 3.2; g.stroke();
      g.fillStyle = '#DDEFF2'; g.beginPath(); g.arc(cx, 66, 11, 0, TAU); g.fill(); g.lineWidth = 2; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(cx - 4, 62, 4, 2.4, -0.6, 0, TAU); g.fill();
      // the tip: a round brass sprinkler rose with a ring of tiny holes (the watering-can rocket, DESIGN §00)
      g.fillStyle = '#D8C29A'; g.beginPath(); g.ellipse(cx, yt + 2, 20, 11, 0, 0, TAU); g.fill(); g.strokeStyle = '#9A8256'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#9A8256'; for (let i = 0; i < 7; i++) { const an = i / 7 * TAU; g.beginPath(); g.arc(cx + Math.cos(an) * 11, yt + 2 + Math.sin(an) * 5, 1.6, 0, TAU); g.fill(); }
      g.beginPath(); g.arc(cx, yt + 2, 1.8, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(cx - 8, yt - 2, 5, 2.2, -0.3, 0, TAU); g.fill();
      g.restore();
    }
    /** the robin perched on the treehouse (the art faces LEFT: mirrored when face = +1) */
    _robin(q, a) {
      if (!q) return;
      const al = clamp(q.a == null ? 1 : q.a, 0, 1);
      if (al < 0.01) return;
      const g = this.g, x = ip(q, 'x', a), y = ip(q, 'y', a) - (ip(q, 'hop', a) || 0), k = ROBIN.k;
      g.save(); g.globalAlpha *= al; g.translate(x, y);
      if ((q.face || -1) > 0) g.scale(-1, 1);
      if (q.state !== 'perch') g.rotate(0.1 * Math.sin(this.time * 18) * (q.flap == null ? 1 : q.flap));
      this._img(q.frame === 'robin_call' ? 'characters/robin_call' : 'characters/robin', -ROBIN.ax * k, -ROBIN.ay * k, ROBIN.w * k, ROBIN.h * k);
      g.restore();
    }
    /** the possum hanging from the liana by its raised hand (x, y); rot about the hand; flip = a somersault about the body */
    _possum(q, a) {
      if (!q) return;
      const al = clamp(q.a == null ? 1 : q.a, 0, 1);
      if (al < 0.01) return;
      const g = this.g, k = POSSUM.k;
      g.save(); g.globalAlpha *= al;
      const fl = ip(q, 'flip', a) || 0;
      if (fl) { const bx = ip(q, 'bx', a), by = ip(q, 'by', a); g.translate(bx, by); g.rotate(fl); g.translate(-bx, -by); }
      g.translate(ip(q, 'x', a), ip(q, 'y', a)); g.rotate(ip(q, 'rot', a) || 0);
      if ((q.face || 1) < 0) g.scale(-1, 1);
      this._img(q.frame === 'possum_swing' ? 'characters/possum_swing' : 'characters/possum', -POSSUM.ax * k, -POSSUM.ay * k, POSSUM.w * k, POSSUM.h * k);
      g.restore();
    }
    _snowflakes(q, a) {
      if (!q || !q.flies) return;
      const P = IA(), A = clamp(q.a == null ? 1 : q.a, 0, 1);
      if (A < 0.01) return;
      for (const f of q.flies) { const fa = A * (f.a == null ? 1 : f.a); if (P.drawSnowflake) P.drawSnowflake(this.g, ip(f, 'x', a), ip(f, 'y', a), Math.max(11, (f.r || 4) * 3.6), fa, f.rot || 0); else P.drawFirefly(this.g, ip(f, 'x', a), ip(f, 'y', a), f.r || 4, fa); }
    }

    /* ---------- the season wipe: big petals / leaves / snowflakes sweep across (covering the screen at t = 0.5) ---------- */
    _wipe(wp, a) {
      if (!wp) return;
      const g = this.g, W = this.W, H = this.H;
      const t = clamp(ip(wp, 't', a), 0, 1);
      if (t <= 0 || t >= 1) return;
      const dir = wp.dir || { x: 1, y: 0 }, horiz = Math.abs(dir.x) >= Math.abs(dir.y), sgn = horiz ? Math.sign(dir.x || 1) : Math.sign(dir.y || 1);
      const Lx = horiz ? W : H, f = Lx * 0.28;
      const c = -(Lx / 2 + 2 * f) + t * (2 * Lx + 4 * f);
      const half = Lx / 2 + f * 0.15;
      const mood = typeof wp.mood === 'string' && WIPE[wp.mood] ? wp.mood : MOODS[clamp((wp.weather != null ? wp.weather : wp.mood) | 0, 0, 3)];
      const col = WIPE[mood] || WIPE.spring;
      const pos = u => sgn > 0 ? u : Lx - u;
      const p0 = pos(c - half - f), p1 = pos(c - half), p2 = pos(c + half), p3 = pos(c + half + f);
      const gr = horiz ? g.createLinearGradient(p0, 0, p3, 0) : g.createLinearGradient(0, p0, 0, p3);
      const span = p3 - p0, st = v => clamp((v - p0) / span, 0, 1);
      gr.addColorStop(0, this._rgba(col.haze[0], 0)); gr.addColorStop(st(p1), this._rgba(col.haze[0], 0.97));
      gr.addColorStop(clamp((st(p1) + st(p2)) / 2, 0, 1), this._rgba(col.haze[1], 0.99)); gr.addColorStop(st(p2), this._rgba(col.haze[0], 0.97)); gr.addColorStop(1, this._rgba(col.haze[0], 0));
      g.save(); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // big leaves riding the band (deterministic per index), drawn on both edges and through the middle
      const acr = horiz ? H : W, n = Math.round(lerp(22, 34, clamp(acr / 1200, 0, 1)));
      const ang0 = horiz ? (sgn > 0 ? 0 : Math.PI) : (sgn > 0 ? Math.PI / 2 : -Math.PI / 2);
      for (let i = 0; i < n; i++) {
        const h1 = (i * 0.6180339) % 1, h2 = (i * 0.7548776 + 0.31) % 1, h3 = (i * 0.5698403 + 0.17) % 1;
        const u = c + (h1 - 0.5) * (2 * half + 1.4 * f), v = h2 * acr + Math.cos(t * 4 + i * 1.3) * 18;
        const pu = pos(u), len = 120 + 140 * h3, cc = col.leaves[i % col.leaves.length];
        g.save(); g.translate(horiz ? pu : v, horiz ? v : pu);
        g.rotate(ang0 + (h3 - 0.5) * 1.6 + Math.sin(t * 6 + i) * 0.15);
        g.translate(-len * 0.5, 0);
        if (mood === 'winter' && IA() && IA().drawSnowflake) IA().drawSnowflake(g, len * 0.5, 0, len * 0.3, 0.95, i * 0.7);
        else if (mood === 'spring') blossomShape(g, len * 0.5, len * 0.22, cc[0], cc[1]);
        else if (mood === 'summer') sunSparkle(g, len * 0.5, len * 0.26, i);
        else leafShape(g, len, cc[0], cc[1]);
        g.restore();
      }
      const spr = WIPE_SPR[mood] || WIPE_SPR.spring;
      for (let i = 0; i < 18; i++) {
        const h1 = (i * 0.414213) % 1, h2 = (i * 0.732050 + 0.11) % 1;
        const u = c + (h1 - 0.5) * (2 * half + 1.2 * f) + Math.sin(t * 7 + i) * 18, v = h2 * acr;
        const pu = pos(u);
        this._sprite(spr[i % spr.length], horiz ? pu : v, horiz ? v : pu, 18 + 10 * h2, t * 4 + i, 0.9);
      }
      g.restore();
    }
    _rgba(hex, al) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${al.toFixed(3)})`; }

    /* ---------- title / celebration props ---------- */
    /** isle spots in the sky clear of the DOM title boxes (keep, logical px), the bubble / HUD keep boxes and the vine; farthest-point */
    _propIsles(L, keep, n) {
      const S = L.S, ih = L.itemH, sky = L.sky, avoid = (keep || []).concat(L.vineBox ? [L.vineBox] : [], L.perchBox ? [L.perchBox] : []);
      const cand = [];
      const y0 = Math.max(sky.y0, L.play ? L.play.y0 : sky.y0) + ih + 14, y1 = L.canopyY - 0.5 * S - 30;
      for (let y = y0; y <= y1; y += 20) for (let x = sky.x0 + 0.55 * S; x <= sky.x1 - 0.55 * S; x += 20) {
        const f = { x: x - 0.5 * S, y: y - ih - 10, w: S, h: ih + 0.5 * S + 10 };
        if (avoid.some(k => k && boxHit(f, k.x0 != null ? { x: k.x0, y: k.y0, w: k.x1 - k.x0, h: k.y1 - k.y0 } : k, 12))) continue;
        cand.push({ x, y });
      }
      const out = [];
      if (!cand.length) return out;
      // start: the candidate nearest the sky's centre-right, then farthest-point
      let best = cand[0], bs = -1e9;
      for (const c of cand) { const s = -Math.hypot(c.x - lerp(sky.x0, sky.x1, 0.66), c.y - lerp(y0, y1, 0.6)); if (s > bs) { bs = s; best = c; } }
      out.push(best);
      while (out.length < n) {
        let b2 = null, d2 = -1;
        for (const c of cand) {
          const d = Math.min(...out.map(o => Math.hypot(c.x - o.x, (c.y - o.y) * 1.4)));
          if (d > d2) { d2 = d; b2 = c; }
        }
        if (!b2 || d2 < S * 1.2) break;
        out.push(b2);
      }
      return out;
    }
    _layoutKey(L) { return [L.W, L.H, Math.round(L.canopyY), Math.round(L.pad.x), Math.round(L.pad.y), Math.round(L.vine.x), Math.round(L.S)].join('|'); }
    /** a sparkly trail through the points (smooth quadratic hops arcing upwards) */
    _hopTrail(pts) {
      const out = [];
      for (let i = 1; i < pts.length; i++) {
        const A = pts[i - 1], B = pts[i], mx = (A.x + B.x) / 2, my = Math.min(A.y, B.y) - 90;
        for (let k = 0; k <= 24; k++) { const u = k / 24, v = 1 - u; out.push({ x: v * v * A.x + 2 * u * v * mx + u * u * B.x, y: v * v * A.y + 2 * u * v * my + u * u * B.y }); }
      }
      return out;
    }

    /* ---------- title: Mika beside his bamboo rocket on the treehouse; isles hover, linked by a sparkly trail ---------- */
    _titleScene(w, weather, o) {
      const L = this._L, P = IA(), g = this.g, t = this.time;
      if (!P) { this._canopy(L, 0); return; }
      const key = this._layoutKey(L) + JSON.stringify(this.titleKeep || []);
      if (!this._title || this._title.key !== key) {
        const spots = this._propIsles(L, this.titleKeep, 3).sort((p, q) => p.x - q.x);
        const isles = spots.map((s, i) => ({ x: s.x, y: s.y, seed: 3 + i * 5, thing: TITLE_THINGS[i], ph: i * 1.7 }));
        const path = [{ x: L.pad.x, y: L.pad.y - (L.rocketH || 150) * 0.6 }].concat(isles.map(m => ({ x: m.x, y: m.y - 8 })));
        this._title = { key, isles, trail: isles.length ? this._hopTrail(path) : null };
      }
      const T = this._title;
      if (T.trail) P.drawTrail(g, T.trail, { alpha: 0.9, lit: (t * 0.18) % 1.3, t, night: this._night });
      for (const m of T.isles) {
        const bob = 4 * Math.sin(t * 2.4 + m.ph);
        g.save(); g.translate(m.x, m.y + bob); g.rotate(0.03 * Math.sin(t * 1.6 + m.ph));
        P.drawIsle(g, L.S, { seed: m.seed, rise: 1, stem: Math.max(0, L.canopyY + 40 - (m.y + bob)), sway: t * 1.4 + m.ph, night: this._isleNight || this._night, gold: m === T.isles[0] ? 0.35 + 0.25 * Math.sin(t * 2) : 0, t });
        g.translate(0, -2 * Math.max(0, Math.sin(t * 2.6 + m.ph)));
        P.drawThing(g, m.thing, L.itemH, {});
        g.restore();
      }
      this._canopy(L, 0.3 + 0.2 * Math.sin(t * 2));
      P.drawVine(g, L.vine.x, L.vine.y0, L.vine.y1, { t, sway: this._amb.wind || 0 });
      TITLE_LANTERNS.forEach((th, j) => { const s = L.slots && L.slots[j]; if (!s) return; g.save(); g.translate(s.x, s.y); P.drawLantern(g, th, L.lanternW || 48, { swing: 0.06 * Math.sin(t * 1.4 + j), glow: 0.3 + 0.2 * Math.sin(t * 2 + j), night: this._night, t }); g.restore(); });
      // fix round 2 (visual P2-6): the WHOLE bamboo rocket (rocket_back + an empty cockpit + rocket_front, nose up)
      // parked on the pad, Mika standing beside it (mika_stand) — it reads as a rocket, not a pot on a post
      const st = STAND(), rH = L.rocketH || 150, k = rH * 1.0 / 300, br = 0.012 * Math.sin(t * 2.4), fy = L.platform ? L.platform.y : L.pad.y;
      const rk = 1.2, rx = L.pad.x - 0.17 * rH;
      this._rocket(L, rx, fy + 2, 0.015 * Math.sin(t * 1.3), rk, rk * (1 + 0.006 * Math.sin(t * 3)), 0, 'cone', 0);
      const fx = L.pad.x + 0.35 * rH;
      g.save(); g.translate(fx, fy + 2); g.rotate(Math.sin(t * 2) * 0.02); g.scale(1 / Math.sqrt(1 + br), 1 + br);
      this._img('characters/mika_stand', -st.feet[0] * k, -st.feet[1] * k, 300 * k, 300 * k);
      g.restore();
    }

    /* ---------- session done: Mika dances on the platform under a garland of every lantern lit this session ---------- */
    _doneScene(w, weather, o) {
      const L = this._L, P = IA(), g = this.g, t = this.time, dt = this._dt || 0;
      if (!P) { this._canopy(L, 0); return; }
      const dk = this.donePanel ? [this.donePanel] : [];
      const key = this._layoutKey(L) + JSON.stringify(dk) + this.gallery.length;
      if (!this._done || this._done.key !== key) {
        const spots = this._propIsles(L, dk.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h + 210 })), 2);
        this._done = { key, isles: spots.map((s, i) => ({ x: s.x, y: s.y, seed: 4 + i * 3, ph: i * 1.3 })), popT: 0.6, flyT: 0.3 };
      }
      const D = this._done;
      // golden stepping stones glowing in the sky (the session's path)
      for (const m of D.isles) {
        g.save(); g.translate(m.x, m.y + 3 * Math.sin(t * 2 + m.ph)); g.scale(0.62, 0.62);
        P.drawIsle(g, L.S, { seed: m.seed, rise: 1, stem: Math.max(0, (L.canopyY + 40 - m.y) / 0.62), sway: t + m.ph, gold: 1, stone: 1, glow: 0.4 + 0.3 * Math.sin(t * 2.4 + m.ph), night: this._isleNight || this._night, t });
        g.restore();
      }
      this._canopy(L, 0.5 + 0.3 * Math.sin(t * 3));
      D.popT -= dt; D.flyT -= dt;
      if (D.popT <= 0 && D.isles.length) { D.popT = 1.6 + Math.random(); const m = D.isles[(Math.random() * D.isles.length) | 0]; this.burst('confetti', m.x, m.y - 30, { n: 14, life: 1.8, at: true }); }
      if (D.flyT <= 0 && this._weather && this._weather.burst) { D.flyT = 2.4; this._weather.burst(L.pad.x + 40, L.pad.y - (L.rocketH || 150), { kind: 'snowflakes', n: 14 }); }
      // the lantern garland: a liana strung across under the panel, a lantern per thing (≤ 8, the last lit)
      const things = (this.gallery.length ? this.gallery : TITLE_LANTERNS.concat([{ kind: 'obj', obj: 'ball', color: 'blue' }])).slice(-8);
      const ins = L.ins || { left: 0, right: 0, top: 0 };
      const pnl = dk[0];
      const gy = pnl ? pnl.y + pnl.h + 26 : (L.play ? L.play.y0 + 30 : 120);
      let ax = L.portrait ? ins.left + 30 : L.vine.x, bx = L.W - ins.right - 30, ay = L.portrait ? gy : Math.max(L.vine.y0, Math.min(gy, L.canopyY - 260)), by = ay - 20;
      if (L.portrait && pnl) { ax = Math.max(ins.left + 24, pnl.x + 10); bx = Math.min(L.W - ins.right - 24, pnl.x + pnl.w - 10); }
      const sag = Math.min(70, 0.12 * Math.abs(bx - ax)), N = things.length;
      const pt = u => ({ x: lerp(ax, bx, u), y: lerp(ay, by, u) + sag * 4 * u * (1 - u) });
      g.save(); g.strokeStyle = '#6E5238'; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath();
      for (let i = 0; i <= 28; i++) { const p = pt(i / 28); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }
      g.stroke();
      for (let i = 1; i < 18; i++) { const p = pt(i / 18); g.fillStyle = 'rgba(255,232,176,0.45)'; g.beginPath(); g.arc(p.x, p.y + 6, 7, 0, TAU); g.fill(); g.fillStyle = '#FFE8B0'; g.beginPath(); g.arc(p.x, p.y + 6, 3.6, 0, TAU); g.fill(); }
      g.restore();
      const lw = clamp(Math.abs(bx - ax) / (N + 1) * 0.8, 40, 62);
      for (let i = 0; i < N; i++) {
        const u = (i + 0.7) / (N + 0.4), p = pt(u);
        g.save(); g.translate(p.x, p.y);
        P.drawLantern(g, things[i], lw, { swing: 0.12 * Math.sin(t * 2.2 + i * 0.9), glow: 0.4 + 0.4 * Math.max(0, Math.sin(t * 3 - i * 0.6)), night: this._night, t: t + i });
        g.restore();
      }
      // the rocket parked on the pad (empty cockpit) + Mika dancing on the platform beside it
      const R = L.platform || { x0: L.pad.x - 90, x1: L.pad.x + 90, y: L.pad.y };
      this._rocket(L, L.pad.x - 34, L.pad.y, 0, 1, 1, 0, 'cone', 0);
      const beat = Math.floor(t * 2.6) % 2, hop = Math.max(0, Math.sin(t * 2.6 * Math.PI));
      const st = STAND(), h = (L.rocketH || 150) * 1.05, k = h / 300;
      const sy = 1 + 0.06 * hop - (1 - hop) * 0.03, sx = 1 / Math.sqrt(sy);
      g.save(); g.translate(Math.min(R.x1 - 18, L.pad.x + 52), R.y - hop * 16); g.rotate(Math.sin(t * 2.6 * Math.PI / 2) * 0.06); g.scale(sx, sy);
      this._img(beat || !KG.Assets.has('characters/mika_stand') ? 'characters/mika_dance' : 'characters/mika_stand', -st.feet[0] * k, -st.feet[1] * k, 300 * k, 300 * k);
      g.restore();
    }

    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, L = this._L;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((KG.CONFIG && KG.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const sky = L.sky || { x0: 0, x1: W, y0: 0, y1: this.H }, ins = L.ins || { left: 0, right: 0 };
      const bw = Math.min(600, W - ins.left - ins.right - 60, (sky.x1 - sky.x0) - 40), bh = 160;
      const cx = L.portrait ? W / 2 : clamp((sky.x0 + sky.x1) / 2, bw / 2 + 30, W - bw / 2 - 30);
      const cy = clamp((Math.max(sky.y0, L.play ? L.play.y0 : 0) + L.canopyY) / 2, (L.play ? L.play.y0 : 0) + bh / 2 + 20, L.canopyY - bh / 2 - 30);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      // a shop sign hanging from two thin cords: a caramel rim, a cream board, two little bunting flags
      g.strokeStyle = '#6E5238'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(-bw * 0.32, -bh / 2 - 8); g.lineTo(-bw * 0.36, -bh / 2 - 90); g.moveTo(bw * 0.32, -bh / 2 - 8); g.lineTo(bw * 0.36, -bh / 2 - 90); g.stroke();
      g.fillStyle = 'rgba(70,50,30,.2)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 9, bw, bh, 34); g.fill();
      g.fillStyle = '#C79A6B'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#8C6844'; g.stroke();
      g.fillStyle = '#FFFBF0'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 2.5; g.strokeStyle = '#EADFC4'; g.stroke();
      // two little leaves on the top corners
      for (const sx of [-1, 1]) { g.save(); g.translate(sx * bw * 0.32, -bh / 2 - 10); g.beginPath(); g.moveTo(-13, 0); g.lineTo(13, 0); g.lineTo(0, 22); g.closePath(); g.fillStyle = sx < 0 ? '#7FA8A2' : '#F3E6CC'; g.fill(); g.strokeStyle = sx < 0 ? '#4F7470' : '#9C7A5A'; g.lineWidth = 2; g.stroke(); g.restore(); }
      const I = KG.I18N, lang = this.lang;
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
      const colOf = c => (c && KG.PALETTE && KG.PALETTE[c]) ? KG.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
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
      } else if (type === 'count') {   // a big numeral pops up over the counted strawberries / the counted lantern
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
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.3 + u * 0.5), 0, TAU); g.stroke();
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
      const spr = KG.Assets.tinted ? KG.Assets.tinted(name, color, size * this.rs) : KG.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    /** weather particles: 'back' = behind the isles, 'front' = over everything (a few leaves, petals, snowflakes) */
    _particles(list, layer) {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if ((p.layer || 'back') !== layer || !(p.alpha > 0.01)) continue;
        if (p.type === 'rain' || p.type === 'splash') { this._rainP(p); continue; }
        const nm = (p.sprite || p.type) === 'star' ? 'pstar' : (p.sprite || p.type);
        const tint = p.color && TINTABLE[nm] ? p.color : null;
        // morning mist: a flat, horizontally stretched wisp (× 0.55 high) — never a round "soap bubble" (visual P3-3)
        const flat = nm === 'mist';
        if (flat) { this.g.save(); this.g.translate(p.x, p.y); this.g.scale(1, 0.55); this.g.translate(-p.x, -p.y); }
        if (tint) this._tinted(nm, tint, p.x, p.y, p.size, flat ? 0 : p.rot || 0, Math.min(p.alpha, flat ? 0.25 : 1));
        else this._sprite(nm, p.x, p.y, p.size, flat ? 0 : p.rot || 0, Math.min(p.alpha, flat ? 0.25 : 1), null, p.flipX);
        if (flat) this.g.restore();
      }
    }
    /** garden rain (DESIGN §00): a thin pale streak, or a flat splash ring on the lawn */
    _rainP(p) {
      const g = this.g, al = Math.min(0.35, p.alpha);
      g.save(); g.globalAlpha = al; g.lineCap = 'round';
      if (p.type === 'rain') {
        const L = p.size || 18, r = p.rot || 0, dx = Math.sin(r) * L, dy = Math.cos(r) * L;
        g.strokeStyle = p.layer === 'front' ? 'rgba(236,246,252,1)' : '#9DB4C8'; g.lineWidth = p.layer === 'front' ? 2.2 : 2.6;   // visual QA P2-1: back streaks a soft blue-grey so they read on pale skies
        g.beginPath(); g.moveTo(p.x - dx, p.y - dy); g.lineTo(p.x, p.y); g.stroke();
      } else {
        g.strokeStyle = 'rgba(240,248,252,1)'; g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(p.x, p.y, p.size || 6, (p.size || 6) * 0.32, 0, 0, Math.PI * 2); g.stroke();
      }
      g.restore();
    }
    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = KG.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
      const spr = KG.Assets.sprite(name, Math.max(Math.abs(w), Math.abs(h)) * sc * 1.05);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.mikaHit && w.mikaHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x, n.y, n.w, n.h); }
      g.strokeStyle = 'rgba(0,140,0,.5)'; g.beginPath(); g.moveTo(0, L.canopyY); g.lineTo(L.W, L.canopyY); g.stroke();
      if (L.vineBox) { const v = L.vineBox; g.strokeStyle = 'rgba(200,120,0,.6)'; if (v.x0 != null) g.strokeRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); else g.strokeRect(v.x, v.y, v.w, v.h); }
      for (const m of w.isles || []) {
        const h = w.isleHit && w.isleHit(m.id); if (!h) continue;
        g.strokeStyle = m.target ? 'rgba(0,160,0,.7)' : 'rgba(220,0,0,.6)'; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke();
      }
      for (const h of [w.robinHit && w.robinHit(), w.possumHit && w.possumHit(), w.snowflakesHit && w.snowflakesHit()]) {
        if (h) { g.strokeStyle = 'rgba(0,200,255,.8)'; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke(); }
      }
    }
  }
  /** A Talk-time picture (question or answer button) drawn into a small canvas: answers with IsleArt.drawIcon; opt.isle — the
   *  shown thing stands on a little sky-isle on a patch of sky, like in the game. */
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
        const S = Math.min(cw * 0.5, ch * 0.62), ih = 0.62 * S, top = ch * 0.5 + ih * 0.32;
        const gr = g.createRadialGradient(cw / 2, ch * 0.5, S * 0.1, cw / 2, ch * 0.5, S * 1.05);
        gr.addColorStop(0, 'rgba(221,239,242,0.9)'); gr.addColorStop(0.7, 'rgba(169,207,228,0.45)'); gr.addColorStop(1, 'rgba(169,207,228,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(cw / 2, ch * 0.5, S * 1.05, ch * 0.5, 0, 0, TAU); g.fill();
        g.translate(cw / 2, top);
        P.drawIsle(g, S, { seed: 5, rise: 1 });
        P.drawThing(g, thing, ih, {});
      } else { g.translate(cw / 2, ch / 2); P.drawIcon(g, thing, Math.min(ch, cw) * 0.94); }
      g.restore();
    } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.tileXs = tileXs;
  Renderer.drawEnv = drawEnv;
  Renderer.RECIPE = { MOODS, SKY, K, SUN, CLOUDS, STARS, PARTICLES, TILES, ROWS };
  KG.Renderer = Renderer;
})(window.KG = window.KG || {});
