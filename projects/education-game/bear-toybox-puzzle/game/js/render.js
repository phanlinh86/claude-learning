/* TB.Renderer (Lulu's Toy Box Puzzle) — draws the cosy toy room and the jigsaw on one canvas:
 * the window sky (ambient colours crossfading morning → noon → sunset → night), sun / moon + stars, clouds through the window,
 * the back wall with its window, furniture (toy shelf, dollhouse, rocking horse), the paper pinwheel and the star night-light,
 * the wooden floor + play rug, potted plants, the room tint, morning beams, the lamp pool and projected night stars
 * (tools/env_scenes.js RECIPE), weather particles, Lulu the teddy bear (mood frames, blink, talk flaps, hop, lean; her nightcap
 * at night), the toy parade, the easel with the wooden puzzle tray (paper wipe-in, jiggle, page turn — MECHANICS §3) with its
 * holes and placed pieces, the rug rows with their toy chests (lid, squash, hop) and the stand-up pieces, the flying star
 * token, surprises (the wind-up mouse, the toy hippo blowing bubbles), the hint hand and the held piece LAST, then fx and the
 * chapter banner. Title: Lulu waving with a wooden piece beside a small puzzle tray. Session done: the parade hops, the giant
 * music box rises and opens, the finished pictures pop in. Logical coordinates (short side 720) × render scale rs. */
(function (TB) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['morning', 'noon', 'sunset', 'night'];
  // tools/art_env.js / env_scenes.js RECIPE tables — the cosy toy room (DESIGN §D.1): SKY (window gradient), WALL (fill above the
  // far layer), MEADOW (= the wainscot fill between far and mid on portrait), SAND_BOTTOM (= rug cream below the ground tile),
  // TINT (room light overlay over the backdrop only), LAMP_ON (lamp pool strength)
  const SKY = {"morning":[[0,"#9FD3F0"],[1,"#FCE9D2"]],"noon":[[0,"#79C3EE"],[1,"#DDF1FB"]],"sunset":[[0,"#B7A3D6"],[0.5,"#F6B98A"],[1,"#F9DDB6"]],"night":[[0,"#26305E"],[1,"#4B4E86"]]};
  const WALL = {"morning":"#F7EBDC","noon":"#F6ECDE","sunset":"#F5DFC8","night":"#ABA7B7"};
  const MEADOW = {"morning":{"mid":"#DEE4D3","near":"#DEE4D3"},"noon":{"mid":"#DEE4D5","near":"#DEE4D5"},"sunset":{"mid":"#DFD8C0","near":"#DFD8C0"},"night":{"mid":"#9CA2B2","near":"#9CA2B2"}};
  const SAND_BOTTOM = {"morning":"#F5EADB","noon":"#F5EBDD","sunset":"#F3DEC7","night":"#AAA6B6"};
  const TINT = {"morning":"rgba(255,226,170,0.05)","noon":"rgba(255,255,255,0)","sunset":"rgba(240,150,80,0.13)","night":"rgba(40,44,96,0.35)"};
  const LAMP_ON = {"morning":0,"noon":0,"sunset":0.6,"night":1};
  const PALM = {"w":260,"h":420,"ax":130,"ay":416};
  const WINDMILL_SPIN = { base: 0.6, perWind: 3 };
  // Lulu: 300×300 frames, feet anchor (150, 292); the visible body is ≈ 262 tall (docs/art/lulu_bbox.json y ≈ 35…297)
  const POM = { w: 300, h: 300, ax: 150, ay: 292, body: 287 };
  const SNAIL = { w: 160, h: 140, ax: 80, ay: 136 };
  // docs/art/lulu_hand.json `nightcap` per frame: [x, y, rot°] in frame space = where nightcap.svg's band centre (100, 150) sits,
  // drawn 150 px wide (scale 0.75), in FRONT of Lulu (night mood)
  const CAP = { w: 200, h: 180, ax: 100, ay: 150, s: 0.75 };
  const CAP_AT = { idle: [160, 72, 0], blink: [160, 72, 0], talk: [160, 72, 0], happy: [157.8, 68.8, -3], cheer: [157.8, 68.8, -3],
    think: [148.6, 73.9, -10], oops: [161.8, 74, 8], wave: [158.5, 71.9, -2], full_wave: [158.5, 71.9, -2], point: [172.4, 68.6, 6], ooh: [157.1, 68.8, -4] };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const PA = () => TB.PuzzleArt;
  const TINTABLE = { dot: 1, confetti_a: 1, confetti_b: 1, mote: 1, sparkle: 1, pstar: 1 };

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
    fitText(g, text, maxW || 9999, px);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (stroke) { g.lineWidth = Math.max(3, px * 0.16); g.strokeStyle = stroke; g.strokeText(text, x, y); }
    g.fillStyle = fill; g.fillText(text, x, y);
  }

  /* ---------- env recipe: copied verbatim from tools/env_scenes.js (pure) ---------- */
  const PANE_BOX = { x: 392, y: 146, w: 416, h: 344 };     // far px, symmetric about x 600
  const MID_WALL = 238, MID_BASE = 298, GROUND_LINE = 40;
  const WINDMILL_PX = { x: 50, y: 84, size: 72 };          // mid px (art_env WINDMILL)
  const LAMP_PX = { x: 132, y: 100, r: 150 };              // mid px (art_env LAMP)
  const NIGHTLIGHT_PX = { x: 214, y: 148, w: 46, h: 57.5 }; // mid px base point + sprite size (art_env NIGHTLIGHT)

  /** Pure layout of the environment layers for a W × H screen. ins = safe-area insets; ui = world.layout (optional). */
  function envLayout(W, H, ins, ui) {
    ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const portrait = H > W, tall = H / W > 1.6;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    let shoreY = Math.round(H * (portrait ? 0.74 : 0.60));
    const row0 = ui && ui.tray && ui.tray.rows && ui.tray.rows[0];
    if (portrait && row0 && row0.line) shoreY = Math.min(shoreY, Math.round(row0.line - 70));
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
    const kf = 0.7 * kp, km = (portrait ? 0.72 : 0.86) * kp; // portrait furniture a bit smaller: the shelf top shows under the board
    const kg = clamp((H - shoreY) / 220, 1, 1.8);
    // the primary window: landscape in the free column right of the board, portrait near the top left of the HUD
    const winCX = portrait ? ins.left + 0.42 * (W - ins.left - ins.right) : W - ins.right - 150;
    const paneTop = ins.top + (portrait ? 24 : 30);
    const farY = Math.round(paneTop - PANE_BOX.y * kf);
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(winCX - 600 * kf), y: farY };
    const midX = portrait ? ins.left + 150 : ins.left + 112;   // toy shelf centre (mid x 140) → the column above Lulu
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(midX - 140 * km), y: shoreY - MID_BASE * km };
    const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W / 2 - 600 * kg), y: shoreY - GROUND_LINE * kg };
    ground.fillY = ground.y + 258 * kg;
    const sea = { y0: Math.round(far.y + 720 * kf) - 1, y1: Math.round(mid.y + (MID_WALL + 2) * km) };
    const pane = r => ({ x: r + PANE_BOX.x * kf, y: far.y + PANE_BOX.y * kf, w: PANE_BOX.w * kf, h: PANE_BOX.h * kf });
    const window = pane(far.x0);
    const windows = tileXs(far.x0, far.w, W).map(pane).filter(p => p.x + p.w > 0 && p.x < W);
    const px0 = window.x, px1 = window.x + window.w, py0 = window.y, py1 = window.y + window.h;
    // UI boxes (exact when ui is passed, else estimates of world.js)
    const fr = (ui && ui.frame) || 22;
    const hud = ui && ui.hud ? ui.hud : { x: W - ins.right - 160, y: ins.top, w: 160, h: 96 };
    const hudB = hud.y + hud.h;
    let sun, moon, stars, clouds;
    if (!portrait) {
      const boardR = ui && ui.board ? ui.board.x + ui.board.w + fr : W - ins.right - Math.max(170, 0.2 * W);
      let vx0 = Math.max(px0, boardR + 4), vx1 = Math.min(px1, W - ins.right);
      if (vx1 - vx0 < 70) { vx0 = px0; vx1 = px1; }
      const vw = vx1 - vx0, vh = py1 - py0;
      const s = clamp(Math.min(vw, vh) * 0.5, 64, 120);
      const clearHud = (x, y, sz) => (x + sz * 0.5 > hud.x && y - sz * 0.5 < hudB) ? Math.max(y, hudB + sz * 0.5) : y;
      const mx = vx0 + 0.32 * vw, nx = vx0 + 0.5 * vw, sx = vx0 + 0.46 * vw;
      sun = {
        morning: { x: mx, y: clearHud(mx, py1 - 0.3 * vh, s), size: s },
        noon: { x: nx, y: clearHud(nx, py0 + 0.24 * vh, s * 0.9), size: s * 0.9 },
        sunset: { x: sx, y: py1 - 0.08 * vh, size: s * 1.3 },
        night: { x: sx, y: py1 + s * 0.9, size: s },
      };
      moon = { x: vx0 + 0.42 * vw, y: clearHud(vx0 + 0.42 * vw, py0 + 0.32 * vh, s * 0.9), size: s * 0.9 };
      stars = { x: vx0, y: py0, w: vw, h: vh };
      clouds = { y0: Math.max(py0 + 0.14 * vh, hudB - 10), y1: py0 + 0.6 * vh, s: 0.42 };
    } else {
      const bub = ui && ui.bubble ? ui.bubble : { x: 24, y: ins.top + 110, w: W - 48, h: 124 };
      const boardT = ui && ui.board ? ui.board.y - fr : bub.y + bub.h + 12;
      const t0 = py0, t1 = Math.min(py1, bub.y - 4);                     // top strip (above the bubble)
      const g0 = Math.max(py0, bub.y + bub.h + 4), g1 = Math.min(py1, boardT - 2);   // gap strip (bubble → board)
      const xr = Math.min(px1, W - ins.right), xt = Math.min(px1, hud.x - 8), pw = xr - px0;
      const th = Math.max(20, t1 - t0), gh = Math.max(20, g1 - g0);
      const s = clamp(Math.min(th, gh, 110) * 0.95, 60, 100);
      sun = {
        morning: { x: px0 + 0.24 * pw, y: g0 + 0.62 * gh, size: s },
        noon: { x: Math.min(px0 + 0.55 * pw, xt - s * 0.55), y: t0 + 0.52 * th, size: s * 0.92 },
        sunset: { x: px0 + 0.66 * pw, y: g1 - 0.06 * gh, size: s * 1.3 },
        night: { x: px0 + 0.66 * pw, y: g1 + s * 1.2, size: s },
      };
      moon = { x: px0 + 0.3 * pw, y: t0 + 0.5 * th, size: s * 0.9 };
      stars = { x: px0, y: py0, w: pw, h: py1 - py0 };
      clouds = { y0: t0 + 0.3 * th, y1: g0 + 0.4 * gh, s: 0.4 };
    }
    // potted plants (base points on the floor, s = scale of the 260 × 420 sprite, flip = mirror)
    let trees;
    if (!portrait) {
      const by = shoreY + 30;
      trees = [{ x: Math.round(W - ins.right - 34), y: by, s: W >= 1300 ? 0.62 : 0.54, flip: false }];
    } else {
      trees = [{ x: Math.round(W - ins.right - 0.05 * W), y: Math.round(shoreY + 30 * kp), s: 0.46 * kp, flip: true }];
    }
    return { portrait, tall, shoreY, streetY: shoreY, sandY: shoreY, horizonY: py1, kp, far, sea, mid, ground, wallFillY: far.y,
      skyY0: py0, skyY1: py1, window, windows, sun, moon, stars, clouds, trees, rainbow: null, clock: [], volcano: [], hillTop: py1, starsY1: py1 };
  }
  /** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
  /** screen points of a mid-layer spot p = {x, y} (mid px) on every mid tile on screen; odd tiles are mirrored like the render's */
  function midSpots(L, W, p, pad) {
    const M = L.mid, out = [];
    for (const x of tileXs(M.x0, M.w, W)) {
      const k = Math.round((x - M.x0) / M.w), sx = x + (k & 1 ? 1200 - p.x : p.x) * M.k;
      if (sx + pad > 0 && sx - pad < W) out.push({ x: sx, y: M.y + p.y * M.k, k: M.k });
    }
    return out;
  }
  const WINDMILL = { fx: WINDMILL_PX.x / 1200, fy: WINDMILL_PX.y / 300, fs: WINDMILL_PX.size / 1200, layer: 'mid' };   // fractions of the MID layer
  function windmills(L, W) { return midSpots(L, W, WINDMILL_PX, 60).map(q => ({ x: q.x, y: q.y, size: WINDMILL_PX.size * q.k })); }
  function nightlights(L, W) { return midSpots(L, W, NIGHTLIGHT_PX, 40).map(q => ({ x: q.x, y: q.y, w: NIGHTLIGHT_PX.w * q.k, h: NIGHTLIGHT_PX.h * q.k })); }
  function lamps(L, W) { return midSpots(L, W, LAMP_PX, LAMP_PX.r).map(q => ({ x: q.x, y: q.y, r: LAMP_PX.r * q.k })); }


  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this.gallery = []; this._galleryT = 0;
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      TB.Assets.dropExact();
      this._envKey = '';
    }
    prewarm(layout, level) {   // rasterise the big tiles of a season ahead of time
      if (layout) this._envFor(layout);
      const E = this._env; if (!E) return;
      const m = MOODS[clamp(level | 0, 0, 3) % 4];
      for (const l of ['far', 'mid', 'ground']) this._tile(l, m);
      this._tree(m, 1);
    }
    /** the session's finished pictures for the done screen (main passes sessionDone.pictures) */
    setGallery(list) { this.gallery = (list || []).slice(-8); this._galleryT = 0; }   // the last 8: big enough to recognise on a phone
    clearGallery() { this.gallery = []; }

    /* ---------- env ---------- */
    _envFor(L) {
      const ins = (L && L.ins) || { top: 0, left: 0, right: 0, bottom: 0 };
      const B = L && L.board, r0 = L && L.tray && L.tray.rows && L.tray.rows[0];
      const key = [this.W, this.H, Math.round(ins.top), Math.round(ins.left), Math.round(ins.right),
        B ? [B.x, B.y, B.w, B.h].map(Math.round).join('/') : '', r0 ? Math.round(r0.line) : ''].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, ins, L);
      this._envKey = key;
      return this._env;
    }
    _tree(m, k) {   // one tree raster per mood at the biggest tree scale on screen
      const E = this._env; if (!E || !E.trees || !E.trees.length) return null;
      const s = Math.max.apply(null, E.trees.map(p => p.s));
      return TB.Assets.exact('tree_' + m, Math.max(1, Math.round(PALM.w * s * this.rs)), Math.max(1, Math.round(PALM.h * s * this.rs)));
    }
    _tile(layer, m) {
      const E = this._env, Ly = E[layer];
      return TB.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, dt = o.dt || 0;
      this.lang = o.lang || 'en';
      this.time += dt; this._dt = dt; this._speaking = !!o.speaking;
      const a = world.alpha == null ? 1 : clamp(world.alpha, 0, 1);
      this._L = world.layout;
      const amb = weather.ambient || {};
      this._amb = amb;
      this._season = amb.moodIndex != null ? amb.moodIndex : 0;
      this._envFor(this._L);
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      this._backdrop(amb, weather);
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) this._doneScene(world, o);
      else this._game(world, Object.assign({ weather }, o), a);
      this._particles(weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }

    /* ---------- backdrop (DESIGN §D.1): sky gradient (only the window panes show it) → sun / moon + stars → clouds → wall fill
       above the far layer → far (the back wall with its window) + wainscot fill → mid (furniture) → pinwheel + night-light →
       ground (floorboards + play rug, + fill) → potted plants → room tint → lamp pool + night-light glow + projected stars;
       moods crossfade ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : 'morning', from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1), fading = from !== to && mix < 1;
      const t = this.time;
      // sky: the weather's crossfaded ambient colours from the pane top to the pane bottom
      const gr = g.createLinearGradient(0, E.skyY0, 0, E.skyY1);
      if (amb.skyTop) { gr.addColorStop(0, amb.skyTop); if (amb.skyMid) gr.addColorStop(0.5, amb.skyMid); gr.addColorStop(1, amb.skyBottom || amb.skyTop); }
      else for (const [o, c] of SKY[to]) gr.addColorStop(o, c);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // night: twinkling stars + the moon (only visible through the panes)
      const starsA = clamp(amb.starsA == null ? (to === 'night' ? mix : 0) : amb.starsA, 0, 1);
      if (starsA > 0.02 && E.stars) {
        const S = E.stars;
        for (let i = 0; i < 46; i++) {
          const fx = ((i * 0.6180339) % 1), fy = ((i * 0.7548776 + 0.13) % 1);
          const tw = 0.55 + 0.45 * Math.sin(t * (1.3 + (i % 5) * 0.31) + i * 2.1);
          g.fillStyle = `rgba(255,248,225,${(starsA * tw * 0.9).toFixed(3)})`;
          g.beginPath(); g.arc(S.x + fx * S.w, S.y + fy * S.h, 0.9 + (i % 3) * 0.7, 0, TAU); g.fill();
        }
      }
      const moonA = clamp(amb.moonA == null ? (to === 'night' ? mix : 0) : amb.moonA, 0, 1);
      if (moonA > 0.02 && E.moon) {
        const m = E.moon, hg = g.createRadialGradient(m.x, m.y, m.size * 0.2, m.x, m.y, m.size * 1.15);
        hg.addColorStop(0, `rgba(230,226,255,${0.35 * moonA})`); hg.addColorStop(1, 'rgba(230,226,255,0)');
        g.fillStyle = hg; g.beginPath(); g.arc(m.x, m.y, m.size * 1.15, 0, TAU); g.fill();
        g.globalAlpha = moonA; this._img('moon', m.x - m.size / 2, m.y - m.size / 2 + Math.sin(t * 0.6) * 2, m.size, m.size); g.globalAlpha = 1;
      }
      // the sun: glides between the moods' spots inside the window (night = below the sill)
      const sunA = clamp(amb.sunA == null ? 1 : amb.sunA, 0, 1);
      const s1 = E.sun[to], s0 = fading ? E.sun[from] : s1;
      const sp = { x: lerp(s0.x, s1.x, mix), y: lerp(s0.y, s1.y, mix), size: lerp(s0.size, s1.size, mix) };
      if (sunA > 0.02) {
        const glow = g.createRadialGradient(sp.x, sp.y, sp.size * 0.2, sp.x, sp.y, sp.size * 1.25);
        const warm = to === 'sunset' ? '255,196,150' : '255,248,220';
        glow.addColorStop(0, `rgba(${warm},${0.45 * sunA})`); glow.addColorStop(1, `rgba(${warm},0)`);
        g.fillStyle = glow; g.beginPath(); g.arc(sp.x, sp.y, sp.size * 1.25, 0, TAU); g.fill();
        g.globalAlpha = sunA; this._img('sun', sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size); g.globalAlpha = 1;
      }
      const cs = E.clouds.s / 0.6, cloudK = to === 'night' ? 0.3 : 1;
      for (const c of weather.clouds || []) {
        if (!(c.alpha > 0.01)) continue;
        const w = 300 * (c.s || 0.6) * cs, h = 140 * (c.s || 0.6) * cs;
        g.save(); g.globalAlpha = c.alpha * cloudK; g.translate(c.x, clamp(c.y, E.clouds.y0, E.clouds.y1)); if (c.flipX) g.scale(-1, 1);
        this._img(c.type || 'cloud_a', -w / 2, -h / 2, w, h); g.restore();
      }
      const fill = (tab, y0, y1) => { if (y1 <= y0) return;
        const one = (m, al) => { if (al <= 0.01) return; g.globalAlpha = al; g.fillStyle = tab[m]; g.fillRect(0, y0, W, y1 - y0); g.globalAlpha = 1; };
        if (fading) { one(from, 1); one(to, mix); } else one(to, 1); };
      if (E.wallFillY > 0) fill(WALL, 0, E.wallFillY + 1);
      const layer = l => {
        const Ly = E[l];
        const one = (m, al) => {
          if (al <= 0.01) return;
          const tl = this._tile(l, m); if (!tl) return;
          g.globalAlpha = al;
          for (const x of tileXs(Ly.x0, Ly.w, W)) {   // far / mid: every other tile is MIRRORED (seamless, no repeated landmarks)
            const k = Math.round((x - Ly.x0) / Ly.w), mirror = l !== 'ground' && (k & 1);
            if (mirror) { g.save(); g.translate(x + Ly.w, Ly.y); g.scale(-1, 1); g.drawImage(tl, 0, 0, Ly.w + 0.5, Ly.h); g.restore(); }
            else g.drawImage(tl, x, Ly.y, Ly.w + 0.5, Ly.h);
          }
          if (l === 'ground' && Ly.fillY < H) { g.fillStyle = SAND_BOTTOM[m]; g.fillRect(0, Ly.fillY - 0.5, W, H - Ly.fillY + 0.5); }
          if (l === 'far' && E.sea && E.sea.y1 > E.sea.y0) {
            const sg = g.createLinearGradient(0, E.sea.y0, 0, E.sea.y1); sg.addColorStop(0, MEADOW[m].mid); sg.addColorStop(1, MEADOW[m].near);
            g.fillStyle = sg; g.fillRect(0, E.sea.y0, W, E.sea.y1 - E.sea.y0);
          }
          g.globalAlpha = 1;
        };
        if (fading) { one(from, 1); one(to, mix); } else one(to, 1);
      };
      layer('far'); layer('mid');
      // the paper pinwheel in the pencil cup on the shelf: spins faster in the window breeze (RECIPE.WINDMILL_SPIN)
      const wind = clamp(amb.wind || 0, -1, 1);
      this._millA = ((this._millA || 0) + (this._dt || 0) * (wind < 0 ? -1 : 1) * (WINDMILL_SPIN.base + WINDMILL_SPIN.perWind * Math.abs(wind))) % TAU;
      for (const wm of windmills(E, W)) {
        const spr = TB.Assets.sprite('windmill_wheel', wm.size * this.rs * 1.1); if (!spr) break;
        g.save(); g.translate(wm.x, wm.y); g.rotate(this._millA); g.drawImage(spr, -wm.size / 2, -wm.size / 2, wm.size, wm.size); g.restore();
      }
      const nls = nightlights(E, W);
      for (const n of nls) this._img('nightlight', n.x - n.w / 2, n.y - n.h * 0.98, n.w, n.h);
      layer('ground');
      // potted plants sway about their base with the breeze (+ a gentle idle sway); both moods while crossfading
      const trees = m => { for (let i = 0; i < (E.trees || []).length; i++) {
        const p = E.trees[i], img = this._tree(m); if (!img) continue;
        const sway = Math.sin(t * (0.9 + i * 0.17) + i * 1.7) * 0.015 * (1 + Math.abs(wind));
        g.save(); g.translate(p.x, p.y); g.rotate(wind * 0.05 + sway); g.scale(p.flip ? -p.s : p.s, p.s);
        g.drawImage(img, -PALM.ax, -PALM.ay, PALM.w, PALM.h); g.restore();
      } };
      if (fading) { g.globalAlpha = 1; trees(from); g.globalAlpha = mix; trees(to); g.globalAlpha = 1; } else trees(to);
      // room light (over the backdrop only: the board, pieces and Lulu are drawn after it and never dim)
      if (amb.tint) { g.fillStyle = typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`; g.fillRect(0, 0, W, H); }
      // morning: soft light beams falling in from the window
      const beamA = clamp(amb.beamA || 0, 0, 1);
      if (beamA > 0.02 && E.window) {
        const Wn = E.window; g.save(); g.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 2; k++) {
          const x0 = Wn.x + Wn.w * (0.15 + k * 0.45), dx = -Math.min(W * 0.35, 380), len = H - Wn.y;
          const bg = g.createLinearGradient(x0, Wn.y, x0 + dx, Wn.y + len);
          const al = beamA * (0.09 + 0.03 * Math.sin(t * 0.7 + k));
          bg.addColorStop(0, `rgba(255,236,190,${al.toFixed(3)})`); bg.addColorStop(1, 'rgba(255,236,190,0)');
          g.fillStyle = bg; g.beginPath(); g.moveTo(x0, Wn.y); g.lineTo(x0 + Wn.w * 0.32, Wn.y);
          g.lineTo(x0 + Wn.w * 0.32 + dx, Wn.y + len); g.lineTo(x0 + dx, Wn.y + len); g.closePath(); g.fill();
        }
        g.restore();
      }
      // sunset / night: the warm table-lamp pool; night: the night-light glow and its slowly turning projected stars
      const lampA = clamp(amb.lampA == null ? (LAMP_ON[to] || 0) : amb.lampA, 0, 1);
      if (lampA > 0.02) {
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const lp of lamps(E, W)) {
          const lg = g.createRadialGradient(lp.x, lp.y, 0, lp.x, lp.y, lp.r);
          lg.addColorStop(0, `rgba(255,214,150,${(0.32 * lampA).toFixed(3)})`); lg.addColorStop(1, 'rgba(255,214,150,0)');
          g.fillStyle = lg; g.beginPath(); g.arc(lp.x, lp.y, lp.r, 0, TAU); g.fill();
        }
        g.restore();
      }
      if (starsA > 0.02) {
        g.save(); g.globalCompositeOperation = 'lighter';
        const R0 = 0.35 * Math.min(W, H);
        for (const n of nls) {
          const cx = n.x, cy = n.y - n.h * 0.55, ng = g.createRadialGradient(cx, cy, 0, cx, cy, n.h * 1.6);
          ng.addColorStop(0, `rgba(200,188,240,${(0.3 * starsA).toFixed(3)})`); ng.addColorStop(1, 'rgba(200,188,240,0)');
          g.fillStyle = ng; g.beginPath(); g.arc(cx, cy, n.h * 1.1, 0, TAU); g.fill();
          const pcx = n.x, pcy = n.y - 3 * n.h, rot = t * 0.08;
          for (let i = 0; i < 26; i++) {
            const a = i * 2.39996 + rot, r = R0 * Math.sqrt((i + 0.5) / 26), px = pcx + Math.cos(a) * r, py = pcy + Math.sin(a) * r * 0.75;
            const tw = 0.6 + 0.4 * Math.sin(t * 1.1 + i), sz = 7 + (i % 3) * 3;
            g.globalAlpha = starsA * 0.5 * tw; this._sprite('pstar', px, py, sz, a);
          }
        }
        g.restore(); g.globalAlpha = 1;
      }
    }
    /* ---------- the round ---------- */
    _game(w, o, a) {
      const L = this._L; if (!L) return;
      this._pegSeason = w.board ? w.board.season : this._season;
      this._easelLegs(w, a);
      this._flowers(w, a);
      this._board(w, a);
      const P = PA();
      const pieces = w.pieces || [], lines = w.lines || [];
      this._rowGlow(lines);        // night: a warm lamp glow behind each rug row so the answer pieces stay bright (QA P3-5)
      this._trains(w, lines, a);   // the rug rows with their toy chests, behind the pieces
      // DRAW ORDER (world keeps w.pieces sorted): pieces standing in the hay (each with straw tufts in front of its bottom);
      // then the moving pieces; the held piece LAST
      const onLine = p => p.state === 'rest' || p.state === 'drop';
      let held = null;
      for (const p of pieces) {
        if (!onLine(p)) continue;
        this._piece(p, a, w);
        this._hay(p, a, lines, w);
      }
      // Lulu stands in front of the trains (they drive in from behind her feet) but behind every moving / held piece
      this._lulu(w.lulu, L.lulu, { nightcap: this._capA() });
      for (const p of pieces) {
        if (onLine(p) || p.state === 'placed') continue;          // placed: drawn on the board
        if (p.state === 'held') { held = p; continue; }
        this._piece(p, a, w);
      }
      this._seed(w.seed, a);
      this._chick(w.chick, a);
      const fish = w.fish;
      if (fish && (fish.a || 0) > 0.01 && P && P.drawFish) {
        this.g.save(); this.g.translate(fish.x, ip(fish, 'y', a));
        const puff = clamp(fish.puff || 0, 0, 1); if (puff > 0) this.g.scale(1 + 0.05 * puff, 1 - 0.03 * puff);
        try { P.drawFish(this.g, 70, clamp(ip(fish, 'a', a), 0, 1)); } catch (e) { /* skip */ }
        this.g.restore();
      }
      for (const b of w.bubbles || []) this._bubble(b, a);
      this._hintHand(w.hintHand, w, a);
      if (held) this._piece(held, a, w);
    }
    _rowGlow(lines) {
      const A = this._amb || {}, k = clamp((A.starsA || 0) * 0.8 + (A.lampA || 0) * 0.2, 0, 1), item = (this._L && this._L.item) || 112;
      if (k < 0.05 || !lines.length) return;
      const g = this.g;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const ln of lines) {
        const cx = (ln.x0 + ln.x1) / 2, cy = ln.y - item * 0.45, rx = Math.max(item * 1.6, (ln.x1 - ln.x0) / 2 + item * 0.8), ry = item * 1.1;
        g.save(); g.translate(cx, cy); g.scale(rx / ry, 1);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, ry);
        gr.addColorStop(0, `rgba(255,214,150,${(0.25 * k).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,214,150,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, ry, 0, TAU); g.fill(); g.restore();
      }
      g.restore();
    }
    /** the toy chests on the rug rows (MECHANICS §3) */
    _trains(w, lines, a) {
      const P = PA(), g = this.g; if (!P || !P.drawTrain || !lines.length) return;
      const season = w.board ? w.board.season : this._season;
      for (const ln of lines) {
        const al = clamp(ln.a == null ? 1 : ln.a, 0, 1); if (al <= 0.01) continue;
        // the toy chest: lid (springy open, may overshoot past 1), jolt (squash) and happy hop, interpolated (MECHANICS §3)
        const lid = Math.max(0, ip(ln, 'lid', a) || 0), jolt = ip(ln, 'jolt', a) || 0, hop = Math.max(0, ip(ln, 'hop', a) || 0);
        const tr = ln.tractor ? Object.assign({}, ln.tractor, { y: ln.tractor.y - hop }) : ln.tractor;
        const v = Object.assign({}, ln, { lid, jolt, hop, tractor: tr, item: this._L.item });
        g.save(); g.globalAlpha *= al;
        try { P.drawTrain(g, v, season, this.time); } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** the wooden stand foot + rug fuzz in front of a standing piece's bottom */
    _hay(p, a, lines, w) {
      const P = PA(), B = p.base; if (!P || !P.drawHayFront || !B || p.air || p.state !== 'rest') return;   // the stand foot: only under a standing piece
      const ln = lines[p.line]; const al = ln ? clamp(ln.a == null ? 1 : ln.a, 0, 1) : 1; if (al <= 0.01) return;
      const box = P.pieceBox ? P.pieceBox(p.thing, p.size) : null, bw = box && box.w ? box.w : p.size, bh = box && box.h ? box.h : p.size;
      const g = this.g; g.save(); g.globalAlpha *= al;
      try { P.drawHayFront(g, ip(B, 'x', a), ip(B, 'y', a), bw, clamp(p.hay || 0, 0, 1), w.board ? w.board.season : this._season, this.time + (p.i || 0), bh); } catch (e) { /* skip */ }
      g.restore();
    }
    /** the flower bed: one flower per finished picture (sway about the base, grow spring may overshoot, finale pulse) */
    _flowers(w, a) {
      const P = PA(), fl = w.flowers || []; if (!P || !P.drawFlower || !fl.length) return;
      const g = this.g, L = this._L, size = clamp((L.item || 112) * 0.66, 60, 90);
      // while the child is choosing pieces the toy parade nearly fades away (QA P2-1: ghost toys between the answer pieces); full colour for the page turn / planting and the finale (eased)
      const calm = w.state === 'round' ? 1 : 0;
      this._bedK = this._bedK == null ? calm : this._bedK + (calm - this._bedK) * Math.min(1, (this._dt || 0.016) * 3);
      const q = clamp(this._bedK, 0, 1), sc = 1 - 0.25 * q, canFilter = 'filter' in g;
      for (const f of fl) {
        const grow = Math.max(0, ip(f, 'grow', a) || 0); if (grow <= 0.001) continue;
        g.save(); g.translate(f.x, f.y); g.rotate(f.sway || 0); const k = (1 + 0.15 * (f.pulse || 0)) * sc; g.scale(k, k);
        if (q > 0.01) { g.globalAlpha *= 1 - 0.85 * q; if (canFilter) g.filter = `saturate(${(1 - 0.65 * q).toFixed(2)})`; }
        try { P.drawFlower(g, size, f.kind || 0, f.color || '#F48FB1', Math.min(grow, 1.3), this.time + (f.i || 0) * 0.7); } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** the seed flying from the turned page into the flower bed (rotated to its flight direction: the trail points back) */
    _seed(S, a) {
      const P = PA(); if (!S || !P || !P.drawSeed) return;
      const x = ip(S, 'x', a), y = ip(S, 'y', a), dx = S.x - (S._px == null ? S.x : S._px), dy = S.y - (S._py == null ? S.y : S._py);
      if (Math.hypot(dx, dy) > 0.01) this._seedAng = Math.atan2(dy, dx);
      const g = this.g;
      g.save(); g.globalAlpha *= clamp(S.a == null ? 1 : S.a, 0, 1); g.translate(x, y); g.rotate(this._seedAng || 0);
      try { P.drawSeed(g, 15, this.time); } catch (e) { /* skip */ }
      g.restore();
    }
    /** the easel's legs: drawn before Lulu (the easel stands behind him) and before the painting */
    _easelLegs(w, a) {
      const B = w.board, P = PA(), g = this.g, L = this._L; if (!P) return;
      const F = L.frame || 22, ox = B ? ip(B, 'ox', a) || 0 : 0;
      // the easel's legs stand on the lawn BEHIND the washing line (perspective: feet a little below the fence line, so on tall
      // portrait they don't run down past Lulu's head); the easel stays while only the paper turns
      if (P.drawEaselLegs && B && B.show && B.w > 4) {
        const E = this._env, rows = (L.tray && L.tray.rows) || [];
        let feet = Math.min(L.groundY - 2, Math.max(B.y + B.h * 1.5, (E ? E.shoreY : L.groundY) + 60));
        if (L.portrait && rows.length) feet = Math.min(feet, (rows[0].top != null ? rows[0].top : rows[0].line) - 20);   // portrait: the posts' feet stay above the top train
        g.save(); g.translate(ox, 0); g.translate(B.x, B.y);
        try { P.drawEaselLegs(g, { w: B.w, h: B.h, frame: F, ground: feet - B.y }); } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** the painting on its easel, with its shadows and placed pieces, in the board transform (MECHANICS §3): the paper WIPES in
     *  top → bottom (`unroll`), the page TURNS away at the end (x scaled by cos(turn·π/2) about the left edge, a little darker) */
    _board(w, a) {
      const B = w.board, P = PA(), g = this.g, L = this._L;
      if (!B || !P || !(B.w > 4) || !B.show) return;
      const F = L.frame || 22;
      const ox = ip(B, 'ox', a) || 0, jig = ip(B, 'jig', a) || 0, tilt = ip(B, 'tilt', a) || 0, turn = clamp(ip(B, 'turn', a) || 0, 0, 1);
      const unroll = clamp(B.unroll == null ? 1 : ip(B, 'unroll', a), 0, 1);
      const shine = clamp(ip(B, 'shine', a) || 0, 0, 1), alive = clamp(ip(B, 'alive', a) || 0, 0, 1);
      const cx = B.x + B.w / 2, cy = B.y + B.h / 2;
      const sc = Math.cos(turn * Math.PI / 2), r = Math.min((B.r || 26) * 0.5, B.w / 2, B.h / 2);
      const board = () => { g.save(); g.translate(B.x, B.y);
        try { P.drawBoard(g, { w: B.w, h: B.h, r: B.r || 26 }, B.scene, B.season, { frame: F, shine, alive, t: this.time, flip: !!B.flip }); } catch (e) { /* skip */ }
        g.restore(); };
      g.save();
      g.translate(ox, jig);
      if (tilt) { g.translate(cx, cy); g.rotate(tilt); g.translate(-cx, -cy); }
      board();   // the easel frame (furniture) never turns
      if (turn > 0) {
        // PAGE TURN (QA P3-8): only the painted sheet turns about its left edge, revealing a fresh cream sheet on the easel
        g.save(); g.beginPath(); roundRect(g, B.x, B.y, B.w, B.h, r); g.clip();
        g.fillStyle = '#FBF5E8'; g.fillRect(B.x, B.y, B.w, B.h);
        g.restore();
        if (sc < 0.01) { g.restore(); return; }
        g.save();
        g.translate(B.x, 0); g.scale(sc, 1); g.translate(-B.x, 0);
        g.beginPath(); roundRect(g, B.x, B.y, B.w, B.h, r); g.clip();
        board();
      }
      const pulse = 0.55 + 0.45 * Math.sin(this.time * TAU * 1.6);
      for (const s of w.slots || []) {
        if (s.filled || !s.thing) continue;
        g.save(); g.translate(s.x, s.y);
        try { P.drawShadow(g, s.thing, s.size, { glow: (s.glow || 0) * pulse }); } catch (e) { /* skip */ }
        g.restore();
      }
      for (const p of w.pieces || []) if (p.state === 'placed') this._piece(p, a, w);
      if (unroll < 0.999) {   // the painting wipes in top → bottom: the part below the edge is still blank cream paper
        const ey = B.y + B.h * unroll, soft = Math.min(40, B.h * 0.15);
        g.save(); g.beginPath(); roundRect(g, B.x, B.y, B.w, B.h, r); g.clip();
        const gr = g.createLinearGradient(0, ey - soft, 0, ey + 2);
        gr.addColorStop(0, 'rgba(251,245,232,0)'); gr.addColorStop(1, 'rgba(251,245,232,1)');
        g.fillStyle = gr; g.fillRect(B.x, ey - soft, B.w, soft + 2);
        g.fillStyle = '#FBF5E8'; g.fillRect(B.x, ey, B.w, B.y + B.h - ey + 1);
        g.restore();
      }
      if (turn > 0) {   // the turning sheet darkens a little as it goes edge-on; a thin shadow line at its free edge
        if (turn > 0.01) { g.fillStyle = `rgba(60,45,30,${(0.28 * turn).toFixed(3)})`; g.fillRect(B.x, B.y, B.w, B.h); }
        g.restore();
        const ex = B.x + B.w * sc;
        g.fillStyle = `rgba(60,45,30,${(0.25 * Math.sin(turn * Math.PI)).toFixed(3)})`; g.fillRect(ex, B.y, Math.max(2, 10 * turn), B.h);
      }
      g.restore();
    }
    _piece(p, a, w) {
      const P = PA(); if (!P || p.state === 'gone') return;
      const pop = ip(p, 'pop', a); if (!(pop > 0)) return;
      const g = this.g;
      const x = ip(p, 'x', a) + (ip(p, 'ax', a) || 0), y = ip(p, 'y', a) + (ip(p, 'ay', a) || 0);
      const rot = (ip(p, 'rot', a) || 0) + (ip(p, 'arot', a) || 0);
      const sx = (ip(p, 'sx', a) || 1) * pop, sy = (ip(p, 'sy', a) || 1) * pop;
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(sx, sy);
      try {
        P.drawPiece(g, p.thing, p.size, { glow: p.glow || 0, lift: clamp(ip(p, 'lift', a) || 0, 0, 1), dim: p.dim || 0,
          count: p.count == null ? -1 : p.count, alive: p.alive || 0, season: w.board ? w.board.season : this._season, t: this.time });
      } catch (e) { /* skip */ }
      g.restore();
    }
    _capA() { const A = this._amb || {}; return clamp(A.moonA != null ? A.moonA * 1.4 : (this._season === 3 ? 1 : 0), 0, 1); }
    _luluFrame(mood, blink) {
      let nm = 'lulu_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood || mood === 'talk')) nm = 'lulu_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'lulu_talk';
      return TB.Assets.has(nm) ? nm : 'lulu_idle';
    }
    /** Lulu at feet (x, y), visible height h */
    _lulu(b, box, opt = {}) {
      if (!box) return;
      b = b || {};
      const nm = opt.frame || this._luluFrame(b.mood, b.blink);
      const hop = clamp(b.hop || 0, 0, 1);
      const k = box.h / POM.body, bob = Math.sin(this.time * 2.1) * 2.5 - hop * 20, lean = clamp(b.look || 0, -1, 1) * 0.03;
      const st = 1 + hop * 0.05;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      g.fillStyle = `rgba(60,50,40,${0.2 - hop * 0.08})`; g.beginPath(); g.ellipse(4 * k, -2, box.h * 0.36 * (1 - hop * 0.2), box.h * 0.05, 0, 0, TAU); g.fill();
      g.rotate(lean);
      g.translate(0, bob); g.scale(1 / Math.sqrt(st), st);
      if (opt.flip) g.scale(-1, 1);
      this._img(nm, -POM.ax * k, -POM.ay * k, POM.w * k, POM.h * k);
      const ca = clamp(opt.nightcap || 0, 0, 1);
      if (ca > 0.02 && TB.Assets.has('nightcap')) {   // night: Lulu's floppy striped nightcap, in front of her head (lulu_hand.json)
        const c = CAP_AT[nm.slice(5)] || CAP_AT.idle;
        g.save(); g.globalAlpha *= ca;
        g.translate((c[0] - POM.ax) * k, (c[1] - POM.ay) * k); g.rotate((c[2] + Math.sin(this.time * 1.3) * 1.5) * Math.PI / 180); g.scale(CAP.s * k, CAP.s * k);
        this._img('nightcap', -CAP.ax, -CAP.ay, CAP.w, CAP.h);
        g.restore();
      }
      g.restore();
    }
    /** the chick creeping on its ledge (feet at x, y; the art faces right — flipped by its travel dir); tucked in = chick_flap */
    _chick(p, a) {
      if (!p) return;
      const g = this.g, x = ip(p, 'x', a), y = ip(p, 'y', a), size = p.size || 96, k = size / SNAIL.w;
      if (!(x > -size && x < this.W + size)) return;
      const al = clamp(p.a == null ? 1 : p.a, 0, 1); if (al <= 0.01) return;
      const nm = (p.flap || 0) >= 0.5 && TB.Assets.has('chick_flap') ? 'chick_flap' : 'chick';
      const creep = clamp(p.creep || 0, 0, 1) * (nm === 'chick' ? 1 : 0), ph = Math.sin((p.step || 0) * TAU);
      const st = 1 + 0.03 * creep * ph;                     // a little rattle while it zooms (volume kept)
      g.save(); g.globalAlpha *= al;
      g.fillStyle = 'rgba(60,50,40,0.16)'; g.beginPath(); g.ellipse(x, y + 1, size * 0.36 * st, size * 0.05, 0, 0, TAU); g.fill();
      g.translate(x, y);
      if ((p.dir || -1) < 0) g.scale(-1, 1);
      g.rotate((p.peck || 0) * 0.04 * Math.sin(this.time * 3));
      const spin = ip(p, 'spin', a) || 0; if (spin) g.scale(Math.abs(Math.cos(spin)) < 0.12 ? 0.12 * Math.sign(Math.cos(spin) || 1) : Math.cos(spin), 1);   // tapped: it spins round in place
      g.scale(st, 1 / st);
      this._img(nm, -SNAIL.ax * k, -SNAIL.ay * k, SNAIL.w * k, SNAIL.h * k);
      g.restore();
    }
    _bubble(b, a) {
      const P = PA(); if (!P) return;
      const g = this.g, x = ip(b, 'x', a), y = ip(b, 'y', a);
      g.save(); g.translate(x, y);
      try { P.drawBubble(g, b.r, { pop: b.pop || 0, t: this.time + (b.r || 0) }); } catch (e) { /* skip */ }
      g.restore();
    }
    _hintHand(H, w) {
      const P = PA(); if (!H || !P) return;
      const g = this.g, al = H.alpha == null ? 1 : H.alpha;
      if (al <= 0.01) return;
      g.save(); g.globalAlpha *= al; g.translate(H.x, H.y);
      try { P.drawGhostHand(g, Math.max(110, (this._L && this._L.item) || 112), H.press != null ? H.press : 0); } catch (e) { /* skip */ }
      g.restore();
    }

    /* ---------- a small board with pieces (title + gallery): origin = the board's top-left, size bw × bh ---------- */
    _miniBoard(pic, bw, bh, opt = {}) {
      const P = PA(); if (!P) return;
      const g = this.g, W0 = 440, k = bw / W0, H0 = bh / k;
      g.save(); g.scale(k, k);
      try { P.drawBoard(g, { w: W0, h: H0, r: 22 }, pic.scene || 'playroom', pic.season || 0, { frame: 20, alive: opt.alive || 0, shine: opt.shine || 0, t: this.time, flip: !!pic.flip }); } catch (e) { /* skip */ }
      const m = Math.min(W0, H0);
      for (const s of opt.shadows || []) {
        g.save(); g.translate(s.u * W0, s.v * H0);
        try { P.drawShadow(g, s.thing, (s.rs || 0.36) * m, { glow: s.glow || 0 }); } catch (e) { /* skip */ }
        g.restore();
      }
      (pic.pieces || []).forEach((q, i) => {
        if (!q || !q.thing) return;
        const hop = opt.alive ? Math.max(0, Math.sin(this.time * 4.2 - i * 0.9)) * 8 : 0;
        g.save(); g.translate(q.u * W0, q.v * H0 - hop);
        try { P.drawPiece(g, q.thing, (q.rs || 0.36) * m, { alive: opt.alive || 0, season: pic.season || 0, t: this.time + i }); } catch (e) { /* skip */ }
        g.restore();
      });
      g.restore();
    }

    /* ---------- title: Lulu waving with a big puzzle piece beside a small board (2 shadows, 1 piece in, 1 hovering) ---------- */
    _titleScene(w, o) {
      const W = this.W, H = this.H, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY;
      const blink = Math.sin(this.time * 1.3) > 0.985;
      const pic = { scene: 'playroom', season: this._season, pieces: [{ thing: { kind: 'obj', obj: 'bucket', color: 'red' }, u: 0.28, v: 0.6, rs: 0.42 }] };
      const shadows = [{ thing: { kind: 'obj', obj: 'ball', color: 'blue' }, u: 0.72, v: 0.45, rs: 0.42, glow: 0.5 + 0.5 * Math.sin(this.time * 4) }];
      let nh, px, bw, bx, by;
      if (portrait) {
        nh = Math.min(300, H * 0.21); px = (ins.left || 0) + 34 + nh * 0.42;
        bw = Math.min(330, W - (ins.right || 0) - (px + nh * 0.5) - 40); bx = W - (ins.right || 0) - 36 - bw; by = gy - 34 - bw * 0.68;
      } else {
        nh = Math.min(330, H * 0.46); px = (ins.left || 0) + 34 + nh * 0.44;
        bw = clamp(W * 0.25, 230, 340); bx = W - (ins.right || 0) - 44 - bw; by = gy - 40 - bw * 0.68;
      }
      const bh = bw * 0.68;
      this._lulu({ blink }, { x: px, y: gy - 4, h: nh }, { frame: 'lulu_full_wave', nightcap: this._capA() });
      this.g.save(); this.g.translate(bx, by + Math.sin(this.time * 1.4) * 3); this.g.rotate(-0.03);
      this._miniBoard(pic, bw, bh, { shadows, alive: 0.6 });
      this.g.restore();
      // a piece floating towards its shadow, bobbing
      const P = PA();
      if (P) {
        const u = (Math.sin(this.time * 1.1) + 1) / 2, s = bw / 440 * 0.42 * Math.min(440, bh / (bw / 440));
        const hx = bx + bw * 0.74 + 30 - u * 30, hy = by + bh * 0.4 - 46 - u * 14;
        this.g.save(); this.g.translate(hx, hy); this.g.rotate(0.12 * Math.sin(this.time * 1.7)); this.g.scale(1.1, 1.1);
        try { P.drawPiece(this.g, { kind: 'obj', obj: 'ball', color: 'blue' }, s, { lift: 1, glow: 0.3 }); } catch (e) { /* skip */ }
        this.g.restore();
      }
      this._sparkT = (this._sparkT || 0) - (o.dt || 0);
      if (this._sparkT <= 0) { this._sparkT = 1.1; this.burst('sparkles', bx + bw * (0.2 + Math.random() * 0.6), by + bh * 0.3, { n: 4 }); }
    }
    /* ---------- session done: the session's finished pictures pop in one by one and come alive; Lulu cheers ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY;
      this._galleryT += o.dt || 0;
      const panel = o.boxes && o.boxes.done;
      const pics = this.gallery.length ? this.gallery : [{ scene: 'playroom', season: 0, pieces: [{ thing: { kind: 'obj', obj: 'bucket', color: 'red' }, u: 0.3, v: 0.6, rs: 0.4 }] }];
      const n = pics.length, AR = 0.66, gap = 14;
      // the grid (cols × rows) that gives the biggest cards in a free area
      const fit = (x0, x1, y0, y1) => {
        let best = { s: 0, c: 1, r: 1, x0, x1, y0, y1 };
        for (let c = 1; c <= n; c++) {
          const r = Math.ceil(n / c), cw = (x1 - x0 - gap * (c - 1)) / c, ch = (y1 - y0 - gap * (r - 1)) / r;
          const s = Math.min(cw, ch / AR);
          if (s > best.s) best = { s, c, r, x0, x1, y0, y1 };
        }
        return best;
      };
      // the giant music box: rises from behind the shelf and opens (world.bloom animates rise / open / squash / glow; the spot and
      // size are ours so it never runs under the done panel or the gallery)
      const C = w.bloom;
      let bloom = null;
      if (portrait) {
        const cs = clamp(W * 0.26, 140, 200);
        bloom = { x: W - (ins.right || 0) - 28 - cs / 2, gy: gy - 6, size: cs };
      } else {
        // under the done panel when there is room for most of it, else in its own column between Lulu and the gallery
        const room = panel ? gy - (panel.y + panel.h) - 20 : 0;
        if (panel && room >= 200) bloom = { x: panel.x + panel.w / 2, gy: gy - 6, size: clamp(room / 1.62, 120, 210) };
        else { const cs = clamp(H * 0.24, 120, 180); bloom = { x: (ins.left || 0) + 250 + cs / 2, gy: gy - 6, size: cs, col: true }; }
      }
      if (bloom && (w.flowers || []).length) {   // keep the music box ≥ 50 px from every bed flower (QA P3-9)
        const fx = w.flowers.map(f => f.x), ok = x => fx.every(v => Math.abs(v - x) >= 50);
        const lo = (ins.left || 0) + bloom.size * 0.5, hi = W - (ins.right || 0) - bloom.size * 0.5;
        if (!ok(bloom.x)) for (let k = 1; k < 80; k++) {
          const xs = [bloom.x - k * 5, bloom.x + k * 5].filter(x => x >= lo && x <= hi && ok(x));
          if (xs.length) { const dx = xs[0] - bloom.x; bloom.x = xs[0]; if (bloom.col) bloom.dx = dx; break; }
        }
      }
      let best;
      if (portrait) {   // above Lulu and the bloom across the full width
        const xa = (ins.left || 0) + 20, xb = W - (ins.right || 0) - 20, ya = panel ? panel.y + panel.h + 20 : H * 0.4, PB = L.luluBox;
        best = fit(xa, xb, ya, Math.min(PB ? PB.y : gy - 220, bloom.gy - bloom.size * 1.62) - 10);
      } else best = fit((ins.left || 0) + 250 + (bloom.col ? bloom.size + 20 + Math.max(0, bloom.dx || 0) : 0), (panel ? panel.x : W * 0.6) - 20, (ins.top || 0) + 24, gy - ((w.flowers || []).length ? 88 : 24));   // above the flower bed
      const { x0, x1, y0, y1 } = best;
      const cw = Math.min(best.s, 300), ch = cw * AR;
      const tw = best.c * cw + (best.c - 1) * gap, th = best.r * ch + (best.r - 1) * gap;
      const ox = x0 + (x1 - x0 - tw) / 2, oy = y0 + (y1 - y0 - th) / 2;
      const g = this.g, P = PA();
      if (P && P.drawBloom && bloom && C) {
        const rise = clamp(ip(C, 'y', 1), 0, 1), open = clamp(C.open || 0, 0, 1), glow = clamp(C.glow || 0, 0, 1), H1 = bloom.size * 1.6;
        if (glow > 0.01) {   // a soft warm glow behind the music box
          const hy = bloom.gy - bloom.size * 0.45, gr = g.createRadialGradient(bloom.x, hy, 0, bloom.x, hy, bloom.size * 0.9);
          gr.addColorStop(0, `rgba(255,236,160,${(0.45 * glow).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,236,160,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(bloom.x, hy, bloom.size * 0.9, 0, TAU); g.fill();
        }
        g.save(); g.beginPath(); g.rect(bloom.x - bloom.size * 1.2, bloom.gy - H1 - 40, bloom.size * 2.4, H1 + 44); g.clip();
        g.fillStyle = 'rgba(60,80,40,0.2)'; g.beginPath(); g.ellipse(bloom.x, bloom.gy, bloom.size * 0.45 * rise, bloom.size * 0.06, 0, 0, TAU); g.fill();
        g.translate(bloom.x, bloom.gy + (1 - rise) * H1); g.rotate(C.sway || 0); g.scale(ip(C, 'sx', 1) || 1, ip(C, 'sy', 1) || 1);
        try { P.drawBloom(g, bloom.size, open, C.t != null ? C.t : t); } catch (e) { /* skip */ }
        g.restore();
        this._bloomPos = { x: bloom.x, y: bloom.gy - bloom.size * 0.45 };
      }
      this._flowers(w, 1);   // the toy parade in front of the music box
      this._lulu({ blink: false, hop: Math.max(0, Math.sin(t * 5)) * 0.6 }, L.lulu, { frame: Math.sin(t * 3) > 0 ? 'lulu_cheer' : 'lulu_happy', nightcap: this._capA() });
      pics.forEach((pic, i) => {
        const T = this._galleryT - 0.4 - i * 0.28; if (T <= 0) return;
        const s = easeOutBack(clamp(T / 0.45, 0, 1)), c = i % best.c, r = Math.floor(i / best.c);
        const cx = ox + c * (cw + gap) + cw / 2, cy = oy + r * (ch + gap) + ch / 2 + Math.sin(t * 1.6 + i * 0.8) * 4;
        g.save(); g.translate(cx, cy); g.rotate(Math.sin(t * 1.1 + i) * 0.025 + (i % 2 ? 0.02 : -0.02)); g.scale(s, s); g.translate(-cw / 2, -ch / 2);
        this._miniBoard(pic, cw, ch, { alive: clamp(T - 0.3, 0, 1) });
        g.restore();
        if (T > 0 && T - (o.dt || 0) <= 0.05) this.burst('sparkles', cx, cy, { n: 6 });
      });
      this._noteT = (this._noteT || 0) - (o.dt || 0);
      if (this._noteT <= 0) { this._noteT = 0.6; this.burst('sparkles', x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0), { n: 6 }); }
    }
    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((TB.CONFIG && TB.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * (H > W ? 0.4 : 0.42);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(110,80,50,.22)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#C9A57A'; g.stroke();
      g.fillStyle = '#FFFAF2'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#EAD7BA'; g.stroke();
      const I = TB.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#7A5A44', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 58, '#6A4A34', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#7A5A44', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#6A4A34', '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random, q = Math.max(0.5, this.quality);
      const colOf = c => (c && TB.PALETTE && TB.PALETTE[c]) ? TB.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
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
        const n = Math.round(110 * q);
        for (let i = 0; i < n; i++) {
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'confetti_a' : 'confetti_b', tint: CONF[i % CONF.length], x: R() * this.W, y: -20 - R() * this.H * 0.5, vx: (R() - 0.5) * 60, vy: 60 + R() * 120,
            g: 30, drag: 0.6, t: 0, life: 5 + R() * 2, size: 22 + R() * 12, rot: R() * TAU, vr: (R() - 0.5) * 10, sway: R() * TAU });
        }
      } else if (type === 'drop') {    // a rain drop falling off a hanging piece onto the lawn (rings where it lands)
        const gy = opt.ground || ((this._L && this._L.groundY) || this.H) - 6;
        fx.push({ k: 'drop', x, y, y0: y, gy: Math.max(y + 8, gy - R() * 10), vy: 30, t: 0, life: 3 });
      } else if (type === 'count') {   // a big numeral floats up over the counted balloons / dots
        fx.push({ k: 'num', x, y, t: 0, life: 0.9, text: String(opt.n || '') });
      } else if (type === 'puff') {    // the poof of a leftover piece / a ooh cloud
        const n = Math.round((opt.n || 7) * q);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + R() * 0.4, sp = 60 + R() * 70;
          fx.push({ k: 'p', sprite: 'dust', tint: opt.color || '#FFFFFF', x, y, vx: Math.cos(a) * sp + (opt.vx || 0), vy: Math.sin(a) * sp - 30, g: -20, drag: 2, t: 0, life: 0.6 + R() * 0.3, size: 26 + R() * 18, rot: R() * TAU, vr: 1 });
        }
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
          outlinedText(g, f.text, 0, 0, 84, '#FFF6D8', '#6A4A34', 200); g.restore();
        } else if (f.k === 'drop') {
          if (!f.hit) {
            f.vy += 1500 * dt; f.y += f.vy * dt;
            if (f.y >= f.gy) { f.hit = true; f.y = f.gy; f.t = 0; f.life = 0.45; }
            const r = 4.2, st = clamp(1 + f.vy / 900, 1, 1.8);
            g.save(); g.translate(f.x, f.y); g.scale(1 / Math.sqrt(st), st);
            g.fillStyle = 'rgba(176,214,236,0.92)'; g.strokeStyle = 'rgba(80,128,160,0.75)'; g.lineWidth = 1.4;
            g.beginPath(); g.moveTo(0, -r * 2.3); g.quadraticCurveTo(r * 1.1, -r * 0.2, 0, r); g.quadraticCurveTo(-r * 1.1, -r * 0.2, 0, -r * 2.3); g.fill(); g.stroke();
            g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(-r * 0.3, -r * 0.4, r * 0.3, 0, TAU); g.fill();
            g.restore();
          } else {
            g.strokeStyle = `rgba(230,244,252,${(0.85 * (1 - u)).toFixed(3)})`; g.lineWidth = 2;
            g.beginPath(); g.ellipse(f.x, f.y, 6 + 18 * u, (6 + 18 * u) * 0.3, 0, 0, TAU); g.stroke();
          }
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha) {
      const spr = TB.Assets.tinted ? TB.Assets.tinted(name, color, size * this.rs) : TB.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particles(list, layer) {
      if (!list) return;
      for (const p of list) {
        if ((p.layer || 'back') !== layer || !(p.alpha > 0.01)) continue;
        const nm = (p.sprite || p.type) === 'star' ? 'pstar' : (p.sprite || p.type);
        const tint = p.color && TINTABLE[nm] ? p.color : null;
        if (tint) this._tinted(nm, tint, p.x, p.y, p.size, p.rot || 0, p.alpha);
        else this._sprite(nm, p.x, p.y, p.size, p.rot || 0, p.alpha, null, p.flipX);
      }
    }
    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = TB.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
      const spr = TB.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.luluHit && w.luluHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h); }
      g.strokeStyle = 'rgba(255,140,0,.7)';
      for (const s of w.slots || []) { const z = w.slotZone && w.slotZone(s.id); if (z) g.strokeRect(z.x, z.y, z.w, z.h); }
      for (const p of w.pieces || []) {
        if (p.state !== 'rest') continue;
        const c = w.pieceHit && w.pieceHit(p.id); if (!c) continue;
        g.strokeStyle = 'rgba(0,160,0,.7)'; g.beginPath(); g.arc(c.x, c.y, c.r, 0, TAU); g.stroke();
      }
    }
  }
  /** A Talk-time picture (question or answer button), drawn with PuzzleArt.drawIcon into a small canvas. */
  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    if (!thing || !PA()) return;
    try { g.save(); g.translate(cw / 2, ch / 2); PA().drawIcon(g, thing, Math.min(ch, cw) * 0.94); g.restore(); } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.tileXs = tileXs;
  Renderer.windmills = windmills;
  Renderer.nightlights = nightlights;
  Renderer.lamps = lamps;
  TB.Renderer = Renderer;
})(window.TB = window.TB || {});
