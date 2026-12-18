/* TB.Renderer (Tutu's Mushroom Band) — draws the outdoor back garden and the mushroom band on one canvas (MECHANICS §3,
 * DESIGN §T): a full-bleed sky (no window clip: gradient, sun + beams, clouds, the rainbow over the hills; moods sunny → breezy →
 * rain → rainbow crossfading), the far layer (hills, tree line, cottage), the lawn fill, the mid layer (picket fence, hedge,
 * shed, hollyhocks, sunflowers, flower bed), the ground layer (lawn details, puddles) — tools/env_scenes.js RECIPE — then the
 * weather particles full-screen (rain falls over the whole garden), the watering can on its crook, Tutu, the bluebell vine,
 * the stumps + mushrooms, the plant label, flying notes, surprises (hedgehog, robin, butterflies), the hint hand, front
 * particles, fx and the chapter banner. (Internal names come from the drum games: see DESIGN §T.1 — drum = mushroom, cushion = stump, lanterns = bluebells.)
 * Logical coordinates (short side 720) × render scale rs = device pixels. */
(function (TB) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  // tools/env_scenes.js RECIPE tables (outdoor back garden; DESIGN §T.3). SKY = full-bleed, screen top → the lawn line (the
  // weather's ambient skyTop / skyMid / skyBottom win when present — the same colours, crossfaded)
  const SKY = { sunny: [[0, '#8FD3F5'], [0.45, '#B9E5F9'], [1, '#E6F7FF']], breezy: [[0, '#A9C9E6'], [0.45, '#C9DDF0'], [1, '#EAF2FA']],
    rain: [[0, '#8C9DB4'], [0.45, '#AAB8CA'], [1, '#C9D4E2']], rainbow: [[0, '#9FD8F2'], [0.45, '#C8EAF8'], [1, '#F1FAFF']] };
  // the lawn fill (tools/art_env.js LAWN): [at the lawn line (fence base), at the screen bottom]
  const LAWN = { sunny: ['#C8D89F', '#A6C17D'], breezy: ['#C6D8A1', '#A5C180'], rain: ['#AEC095', '#91AD78'], rainbow: ['#C6D79F', '#A3C07C'] };
  // layout: the lawn line (fence base) sits LAWN_AT × the safe height below the safe top; far (1200×480 tile, its meadow line
  // FAR_BASE on the lawn line), mid (1200×300, fence base MID_BASE on the lawn line, flower bed at BED_X / BED_Y), ground
  // (1200×600, bottom-anchored at the screen bottom, cropped GROUND_CROP mid-tile px under the lawn line). Scales per orientation
  // (portrait / tall portrait bigger so the hills fill the sky band). HILL = the highest tree / roof top in the far tile.
  const ENV = { LAWN_AT: { landscape: 0.58, portrait: 0.47, tall: 0.47 }, FAR: { landscape: 1.0, portrait: 1.15, tall: 1.5 }, FAR_H: 480, FAR_BASE: 440, HILL: 250,
    MID: { landscape: 0.85, portrait: 0.95, tall: 1.05 }, MID_H: 300, MID_BASE: 250, BED_X: 900, BED_Y: 222,
    GROUND: { landscape: 0.8, portrait: 1.0, tall: 1.2 }, GROUND_H: 600, GROUND_CROP: 20, MOODS };
  // sun: landscape x = fraction of the safe width, clamped between the speech bubble's right edge and the HUD (≈ hud px wide), y px
  // below the safe top; when that gap is too narrow (iPad 4:3) it sits under the HUD instead (low: dx from the right safe edge,
  // y, size). Portrait: px / py = left of the HUD pills, above the bubble; size ≤ psize. Always above the bluebell vine.
  const SUN = { sunny: { x: .62, y: 84, px: .14, py: 58, size: 128 }, breezy: { x: .7, y: 80, px: .18, py: 56, size: 116 },
    rain: { x: .74, y: 86, px: .2, py: 58, size: 108 }, rainbow: { x: .8, y: 82, px: .12, py: 58, size: 120 }, hud: 330, psize: 96, low: { dx: 110, y: 138, size: 100 } };
  // the rainbow over the hills (rainbow.svg 600×300: centre (300, 286), outer radius 262): centre x = fraction of the safe width,
  // feet FEET far-tile px above the lawn line (hidden by the hills), outer radius R × (lawn line − safe top) landscape, pR × safe width portrait
  const RAINBOW = { x: .5, px: .58, R: .74, pR: .5, FEET: 40 };
  // sunbeams fanning down from the sun over the far / mid / ground layers: strength per mood, rgb, ray count, fan half-angle
  const BEAMS = { sunny: 0.06, breezy: 0.03, rain: 0, rainbow: 0.04, rgb: '255,246,214', n: 7, fan: 0.9 };
  const CLOUDS = { sunny: { alpha: .95, tint: null }, breezy: { alpha: .9, tint: 'rgba(214,226,238,0.3)' },
    rain: { alpha: .95, tint: 'rgba(112,126,148,0.55)' }, rainbow: { alpha: .9, tint: 'rgba(255,238,246,0.2)' } };
  // Tutu: 300×300 frames, feet anchor (150, 292); visible body y 43…295 (docs/art/tutu_bbox.json)
  const TUTU = { w: 300, h: 300, ax: 150, ay: 292, body: 264 };
  const HEDGEHOG = { w: 160, h: 120, ax: 80, ay: 116 };   // characters/hedgehog*.svg: facing RIGHT, bottom anchor

  const BIRD = { w: 120, h: 100, ax: 60, ay: 96 };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const CA = () => TB.DrumArt;
  const TINTABLE = { dot: 1, confetti_a: 1, confetti_b: 1, mote: 1, dust: 1, sparkle: 1, pstar: 1, note: 1, mist: 1 };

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
  function envLayout(W, H, ins) {
    ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const portrait = H > W, tall = H / W > 1.6, ok = portrait ? (tall ? 'tall' : 'portrait') : 'landscape';
    const cw = W - ins.left - ins.right, sh = H - ins.top - ins.bottom;
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;
    const kf = ENV.FAR[ok], km = ENV.MID[ok], kg = ENV.GROUND[ok];
    // the lawn line = the fence base: mushrooms on stumps stand below it, the hills and the sky above
    const lawnY = Math.round(ins.top + ENV.LAWN_AT[ok] * sh), lip = Math.round(H - ins.bottom);
    const far = { k: kf, w: 1200 * kf, h: ENV.FAR_H * kf, x0: Math.round(W / 2 - 620 * kf), y: Math.round(lawnY - ENV.FAR_BASE * kf) };
    far.hill = Math.round(far.y + ENV.HILL * kf);
    const mid = { k: km, w: 1200 * km, h: ENV.MID_H * km, x0: Math.round(W / 2 - 600 * km), y: Math.round(lawnY - ENV.MID_BASE * km) };
    mid.wl = lawnY;
    const ground = { k: kg, w: 1200 * kg, h: ENV.GROUND_H * kg, x0: Math.round(W / 2 - 560 * kg), y: H - ENV.GROUND_H * kg, lip, fillY: H };
    ground.crop = Math.round(lawnY + ENV.GROUND_CROP * km);
    const lawn = { y0: lawnY, y1: lip, top: LAWN, fence: lawnY };
    // the sun high in the open sky: landscape right of the speech bubble and left of the HUD; portrait above the bubble
    const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
    const sun = {};
    for (const m of ENV.MOODS) {
      const s = SUN[m];
      if (portrait) { const size = Math.min(s.size, SUN.psize); sun[m] = { x: Math.round(ins.left + s.px * cw), y: Math.round(ins.top + s.py), size }; }
      else {
        const lo = bx + 0.6 * s.size, hi = W - ins.right - SUN.hud - 0.6 * s.size;
        sun[m] = lo <= hi ? { x: Math.round(clamp(ins.left + s.x * cw, lo, hi)), y: Math.round(ins.top + s.y), size: s.size }
          : { x: Math.round(W - ins.right - SUN.low.dx), y: Math.round(ins.top + SUN.low.y), size: SUN.low.size };
      }
    }
    // the rainbow arching over the hills (its feet behind them)
    const base = lawnY - RAINBOW.FEET * kf, R = portrait ? RAINBOW.pR * cw : RAINBOW.R * (lawnY - ins.top), rcx = ins.left + (portrait ? RAINBOW.px : RAINBOW.x) * cw;
    const rainbow = { x: rcx - 300 * R / 262, y: base - 286 * R / 262, w: 600 * R / 262, h: 300 * R / 262 };
    // the flower bed(s) on screen (butterflies flutter up from there in the rainbow chapter; world.setSink)
    const sinks = [];
    for (const tx of tileXs(mid.x0, mid.w, W)) { const x = tx + ENV.BED_X * km; if (x > ins.left + 30 && x < W - ins.right - 30) sinks.push({ x, y: Math.round(mid.y + ENV.BED_Y * km) }); }
    // the cloud band (weather may use it): landscape near the top, portrait lower (between the bubble and the hills)
    const clouds = portrait ? { y0: ins.top + 0.12 * sh, y1: far.hill - 40 * kf, s: 0.5 * kp } : { y0: ins.top + 40, y1: Math.min(ins.top + 180, far.hill - 30), s: 0.5 };
    const sea = { y0: lawnY, y1: lip, shore: lawnY };      // the lawn (old readers: weather setShore / setSea)
    return { portrait, tall, kp, lawnY, lawn, campY: lawnY, streetY: lawnY, sandY: lawnY, far, mid, ground, panes: [], sconces: [], wallTop: 0, skyY0: 0, skyY1: lawnY, sea, lake: sea,
      counter: { top: lawnY, lip }, sinks, rainbow, hillTop: far.hill, sun, clouds, stars: { y0: 0, y1: lawnY, n: 0 }, clock: [], volcano: [], starsY1: lawnY };
  }
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this.gallery = []; this._galleryT = 0; this._cloudC = {};
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      TB.Assets.dropExact();
      this._envKey = ''; this._cloudC = {};
    }
    prewarm(layout, level) {
      if (layout) this._envFor(layout);
      const E = this._env; if (!E) return;
      const m = MOODS[clamp(level | 0, 0, 3) % 4];
      for (const l of ['far', 'mid', 'ground']) this._tile(l, m);
    }
    /** the session's songs for the done screen (sessionDone.songs): every lantern colour lit this session */
    setGallery(list) { this.gallery = (list || []).slice(); this._galleryT = 0; }
    clearGallery() { this.gallery = []; }

    /* ---------- env ---------- */
    _envFor(L) {
      const ins = (L && L.ins) || { top: 0, left: 0, right: 0, bottom: 0 };
      const key = [this.W, this.H, Math.round(ins.top), Math.round(ins.left), Math.round(ins.right)].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, ins);
      this._envKey = key;
      return this._env;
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
      this._mood = amb.moodIndex != null ? amb.moodIndex : 0;
      this._night = 0;   // no night in the garden: rain only dims the backdrop art (mood tiles + half the weather tint), never the mushrooms
      this._wind = clamp(amb.wind || 0, 0, 1);
      this._envFor(this._L);
      // the butterflies start at the flower bed the child can see: the right-most bed on screen (envLayout sinks)
      if (typeof world.setSink === 'function') {
        const sk = (this._env.sinks || []).filter(q => q.x > 40 && q.x < this.W - 40).sort((p, q) => q.x - p.x)[0];
        world.setSink(sk ? sk.x : NaN, sk ? sk.y : NaN);
      }
      if (typeof world.setSconces === 'function') world.setSconces(this._env.sconces);   // cookie lights off the sconces (P3-7)
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      // the done scene shows a rainbow over the hills (fades in) unless the weather already shows one
      this._doneRb = o.done ? Math.min(1, (this._doneRb || 0) + dt / 1.2) : 0;
      this._backdrop(amb, weather);
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) this._doneScene(world, o);
      else this._game(world, o, a);
      this._particles(weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }

    /* ---------- backdrop (OUTDOORS, full-bleed, no clip): sky → sun → clouds → rainbow → far (hills, cottage) → lawn fill →
     * mid (fence, hedge, shed, flower bed) → ground (lawn details, cropped under the fence) → sunbeams → the weather tint; moods
     * crossfade (env / envFrom / envMix). Rain and every other weather particle is drawn full-screen by _particles. ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : (MOODS.includes(amb.mood) ? amb.mood : 'sunny'), from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1), fading = from !== to && mix < 1;
      const both = (fn) => { if (fading) { fn(from, 1); fn(to, mix); } else fn(to, 1); };
      const tint = amb.tint ? (typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`) : null;
      const y1 = Math.max(E.lawnY, 1);
      // 1. the sky over the whole screen (gradient from the top to the lawn line)
      if (amb.skyTop) {   // the weather's crossfaded sky colours
        const gr = g.createLinearGradient(0, 0, 0, y1);
        gr.addColorStop(0, amb.skyTop); if (amb.skyMid) gr.addColorStop(0.45, amb.skyMid); gr.addColorStop(1, amb.skyBottom || amb.skyTop);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      } else both((m, al) => {
        if (al <= 0.01) return;
        const gr = g.createLinearGradient(0, 0, 0, y1);
        for (const [o, c] of SKY[m] || SKY.sunny) gr.addColorStop(o, c);
        g.globalAlpha = al; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      });
      // 2. the sun glides between the moods' spots (high in the open sky); dim in the rain
      const sunA = clamp(amb.sunA == null ? 1 : amb.sunA, 0, 1);
      const s1 = E.sun[to] || E.sun.sunny, s0 = fading ? (E.sun[from] || s1) : s1;
      const sp = { x: lerp(s0.x, s1.x, mix), y: lerp(s0.y, s1.y, mix), size: lerp(s0.size, s1.size, mix) };
      if (sunA > 0.02) {
        const warm = to === 'rain' ? '236,240,248' : '255,248,220';
        const glow = g.createRadialGradient(sp.x, sp.y, sp.size * 0.2, sp.x, sp.y, sp.size * 1.5);
        glow.addColorStop(0, `rgba(${warm},${0.5 * sunA})`); glow.addColorStop(1, `rgba(${warm},0)`);
        g.fillStyle = glow; g.beginPath(); g.arc(sp.x, sp.y, sp.size * 1.5, 0, TAU); g.fill();
        g.globalAlpha = sunA; this._img('sun', sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size); g.globalAlpha = 1;
      }
      // 3. clouds: white art tinted per mood (offscreen, source-atop)
      const cs = E.clouds.s / 0.6, CT = CLOUDS[to] || CLOUDS.sunny;
      for (const c of weather.clouds || []) {
        if (!(c.alpha > 0.01)) continue;
        const w = 300 * (c.s || 0.6) * cs, h = 140 * (c.s || 0.6) * cs;
        const spr = this._cloud(c.type || 'cloud_a', to, w, h);
        g.save(); g.globalAlpha = c.alpha * (CT.alpha || 1); g.translate(c.x, c.y); if (c.flipX) g.scale(-1, 1);
        if (spr) g.drawImage(spr, -w / 2, -h / 2, w, h);
        g.restore();
      }
      // 4. the rainbow over the hills after the rain (weather ambient.rainbowA) or on the done screen; its feet behind the hills
      const rbA = clamp(Math.max(amb.rainbowA || 0, this._doneRb || 0), 0, 1), R = E.rainbow;
      if (rbA > 0.02 && R) { g.globalAlpha = rbA * 0.85; this._img('rainbow', R.x, R.y, R.w, R.h); g.globalAlpha = 1; }
      // 5. the garden layers: far (hills, cottage) → the lawn fill → mid (fence, hedge, shed, flower bed) → ground (lawn details)
      const layer = l => {
        const Ly = E[l];
        both((m, al) => {
          if (al <= 0.01) return;
          if (l === 'mid') {   // the lawn from the fence base down (under the mid + ground tiles)
            const c = LAWN[m] || LAWN.sunny, gr = g.createLinearGradient(0, E.lawnY, 0, H);
            gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]);
            g.globalAlpha = al; g.fillStyle = gr; g.fillRect(0, E.lawnY - 0.5, W, H - E.lawnY + 0.5); g.globalAlpha = 1;
          }
          const t = this._tile(l, m); if (!t) return;
          g.globalAlpha = al;
          if (l === 'ground') {   // bottom-anchored; only the part below the crop line (just under the fence foot)
            const cy = Math.max(Ly.y, Ly.crop), k = t.height / Ly.h, sy = (cy - Ly.y) * k;
            if (cy < H) for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(t, 0, sy, t.width, t.height - sy, x, cy, Ly.w + 0.5, H - cy);
          } else for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(t, x, Ly.y, Ly.w + 0.5, Ly.h);
          g.globalAlpha = 1;
        });
      };
      layer('far'); layer('mid'); layer('ground');
      // 6. soft sunbeams fanning down from the sun to the lawn line
      both((m, al) => {
        const A = (BEAMS[m] || 0) * al * sunA; if (A <= 0.005) return;
        const ya = sp.y, yb = E.lawnY + 0.25 * (H - E.lawnY), n = BEAMS.n;
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < n; i++) {
          const a = Math.PI / 2 + BEAMS.fan * ((i + 0.5) / n * 2 - 1) + 0.25, w = 0.06 + 0.03 * (i % 2);
          const L = (yb - ya) / Math.max(0.2, Math.sin(a)), x1 = sp.x + Math.cos(a - w) * L, x2 = sp.x + Math.cos(a + w) * L;
          const gr = g.createLinearGradient(0, ya, 0, yb);
          gr.addColorStop(0, `rgba(${BEAMS.rgb},0)`); gr.addColorStop(0.3, `rgba(${BEAMS.rgb},${A * (i % 2 ? 0.6 : 1)})`); gr.addColorStop(1, `rgba(${BEAMS.rgb},0)`);
          g.fillStyle = gr; g.beginPath(); g.moveTo(sp.x, ya); g.lineTo(x1, yb); g.lineTo(x2, yb); g.closePath(); g.fill();
        }
        g.restore();
      });
      // 7. the weather tint over the whole garden
      if (tint) { g.fillStyle = tint; g.fillRect(0, 0, W, H); }
    }
    /** no sea in the garden (kept as a no-op for old callers) */
    _sea() {}
    _cloud(name, mood, w, h) {
      const key = name + mood + Math.round(w);
      if (this._cloudC[key]) return this._cloudC[key];
      const base = TB.Assets.sprite(name, Math.max(w, h) * this.rs);
      if (!base) return null;
      const c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
      const x = c.getContext('2d'); x.drawImage(base, 0, 0);
      const T = (CLOUDS[mood] || {}).tint;
      if (T) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = T; x.fillRect(0, 0, c.width, c.height); }
      this._cloudC[key] = c;
      return c;
    }

    /* ---------- the round ---------- */
    _game(w, o, a) {
      const L = this._L, C = CA(); if (!L) return;
      const g = this.g, night = this._night, t = this.time;
      // the bluebell vine first: its bean poles stand by the fence BEHIND Tutu and the watering can (QA visual P1-1)
      if (C && L.garland) {
        const lan = (w.lanterns || []).map(q => Object.assign({}, q, { lit: ip(q, 'lit', a), swing: ip(q, 'swing', a) }));
        const E = this._env, pg = E && isFinite(E.lawnY) ? Math.min(L.groundY, E.lawnY + 40) : L.groundY;
        try { C.drawGarland(g, L.garland, lan, { t, night, wind: this._wind, r: L.phone || L.tall ? 34 : 26, groundY: pg }); } catch (e) { /* skip */ }
      }
      if (C && L.cymbal) {
        const cy = w.cymbal || {};
        try { C.drawCymbal(g, L.cymbal, { tilt: ip(cy, 'tilt', a) || 0, ring: cy.ring || 0, night, t }); } catch (e) { /* skip */ }
      }
      this._tutu(w.tutu, L.tutu);
      if (!C) return;
      const drums = w.drums || [];
      for (const c of drums) this._cushion(c, a, night);
      for (const c of drums) this._drum(c, a, night);
      const cd = w.card;
      if (cd) {
        const pop = ip(cd, 'pop', a);
        if (pop > 0.01) {
          // 'above' (portrait): no soil under it, so it hangs from the vine (QA visual P2-3); 'side': staked in the lawn
          const sz = cd.h || 140, top = cd.y - sz * 0.5, vy = L.garland ? L.garland.y + 4 * (L.garland.sag || 0) * 0.25 : top;
          const hang = cd.mode === 'above' && L.garland && vy < top - 10 ? Math.min(top - vy, 400) : 0;
          try { C.drawCard(g, cd.x, cd.y, cd.n, { lit: cd.lit || 0, pop, flash: cd.flash || 0, size: sz, hang }); } catch (e) { /* skip */ }
        }
      }
      for (const n of w.notes || []) {
        const x = ip(n, 'x', a), y = ip(n, 'y', a);
        try { C.drawNote(g, x, y, 34, { color: n.color, alpha: n.alpha == null ? 1 : n.alpha, rot: n.rot || 0 }); } catch (e) { /* skip */ }
      }
      this._lamb(w.lamb, a);
      this._bird(w.bird, a);
      (w.fireflies || []).forEach((f, i) => { try { g.save(); g.globalAlpha *= f.alpha == null ? 1 : f.alpha; C.drawFirefly(g, ip(f, 'x', a), ip(f, 'y', a), f.r || 5, f.glow == null ? 1 : f.glow, f.tapped ? 1 : 0, { t: this.time, i: i % 4, dir: f.dir, flap: f.flap, tilt: f.tilt }); g.restore(); } catch (e) { g.restore(); } });
      this._hintHand(w.hintHand, a);
    }
    _cushion(c, a, night) {
      const C = CA(); if (!C || c.state === 'gone') return;
      const cp = ip(c, 'cushionPop', a); if (!(cp > 0.01)) return;
      const al = c.state === 'out' ? Math.max(0, Math.min(1, cp)) : 1;
      try { C.drawCushion(this.g, ip(c, 'padX', a) != null ? ip(c, 'padX', a) : c.padX, ip(c, 'padY', a), c.cushionW || this._L.cushion.w,
        { dent: Math.max(-0.4, ip(c, 'dent', a) || 0), rip: clamp(ip(c, 'rip', a) || 0, 0, 1), tilt: ip(c, 'floeTilt', a) || 0,
          wind: this._wind, t: this.time + (c.id || 0) * 0.7, night, pop: cp, alpha: al }); } catch (e) { /* skip */ }
    }
    _drum(c, a, night) {
      const C = CA(); if (!C || c.state === 'gone') return;
      const pop = ip(c, 'pop', a); if (!(pop > 0)) return;
      const g = this.g, x = ip(c, 'x', a), y = ip(c, 'y', a);
      const alpha = c.alpha == null ? 1 : clamp(ip(c, 'alpha', a), 0, 1); if (alpha <= 0.01) return;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate((ip(c, 'tilt', a) || 0) + (ip(c, 'floeTilt', a) || 0));
      try {
        C.drawDrum(g, c.thing, c.size, { glow: c.glow || 0, ring: c.ring || 0, dull: c.dull ? 1 : 0, sq: ip(c, 'sq', a) || 1,
          skin: ip(c, 'skin', a) || 0, skinPh: c.skinPh || 0, dim: c.dim || 0, count: c.count == null ? -1 : c.count, night, pop,
          sing: c.thing && c.thing.kind === 'animal' && (c.ring || 0) > 0.35 ? 1 : 0 });
      } catch (e) { /* skip */ }
      g.restore();
    }
    _tutuFrame(mood, blink) {
      let nm = 'tutu_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood || mood === 'talk')) nm = 'tutu_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'tutu_talk';
      return TB.Assets.has(nm) ? nm : 'tutu_idle';
    }
    /** Tutu at feet (x, y), visible height h */
    _tutu(b, box, opt = {}) {
      if (!box) return;
      b = b || {};
      const nm = opt.frame || this._tutuFrame(b.mood, b.blink);
      const hop = clamp(ip(b, 'hop', 1) || 0, 0, 1);
      const k = box.h / TUTU.body, bob = Math.sin(this.time * 2.3) * 2.5 - hop * 18;
      const st = 1 + hop * 0.05;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      g.fillStyle = `rgba(40,35,30,${0.22 - hop * 0.08})`; g.beginPath(); g.ellipse(6 * k, -2, box.h * 0.34 * (1 - hop * 0.2), box.h * 0.05, 0, 0, TAU); g.fill();
      g.translate(0, bob); g.scale(1 / Math.sqrt(st), st);
      this._img(nm, -TUTU.ax * k, -TUTU.ay * k, TUTU.w * k, TUTU.h * k);
      g.restore();
    }
    /** the hedgehog trundling along the lawn (internal name lamb); tapped: curls into a spiky ball, rolls along, unrolls */
    _lamb(h, a) {
      if (!h) return;
      const g = this.g, x = ip(h, 'x', a), y = h.y, size = this._L && (this._L.phone || this._L.tall) ? 160 : 136, k = size / HEDGEHOG.w;
      if (!(x > -size && x < this.W + size)) return;
      const ball = clamp(ip(h, 'ball', a) || 0, 0, 1), curled = ball > 0.5;
      const bob = (ip(h, 'bob', a) || 0) * k, waddle = curled ? 0 : (h.waddle || 0);
      g.save();
      g.fillStyle = 'rgba(40,35,30,0.17)'; g.beginPath(); g.ellipse(x, y + 1, size * (curled ? 0.24 : 0.32), size * 0.045, 0, 0, TAU); g.fill();
      if (curled) {
        // the ball (≈ 103 px wide art, centre ≈ (84, 70) in the 160×120 box) spins about its own centre as it rolls
        const cx = 84 * k, cy = (116 - 70) * k, rot = ip(h, 'roll', a) || h.rot || 0;
        g.translate(x, y - cy); g.rotate(rot);
        this._img('hedgehog_ball', -cx, -(70 * k), HEDGEHOG.w * k, HEDGEHOG.h * k);
      } else {
        g.translate(x, y - Math.abs(bob) - (h.sniff || 0) * 2);
        if ((h.dir || 1) < 0) g.scale(-1, 1);
        g.rotate(waddle * 0.05);
        this._img('hedgehog', -HEDGEHOG.ax * k, -HEDGEHOG.ay * k, HEDGEHOG.w * k, HEDGEHOG.h * k);
      }
      g.restore();
    }
    _bird(b, a) {
      if (!b) return;
      const g = this.g, x = ip(b, 'x', a), y = ip(b, 'y', a), size = this._L && (this._L.phone || this._L.tall) ? 104 : 90, k = size / BIRD.w;
      if (!(x > -size && x < this.W + size)) return;
      const nm = (b.sing || 0) > 0.2 && TB.Assets.has('robin_sing') ? 'robin_sing' : 'robin';   // characters/robin*.svg: facing LEFT, feet anchor
      g.save(); g.translate(x, y - (b.hop || 0) * 14);
      if ((b.dir || -1) > 0) g.scale(-1, 1);
      if (b.state === 'fly') g.rotate(Math.sin(this.time * 18) * 0.08);
      this._img(nm, -BIRD.ax * k, -BIRD.ay * k, BIRD.w * k, BIRD.h * k);
      g.restore();
    }
    _hintHand(H, a) {
      const C = CA(); if (!H || !C) return;
      const g = this.g, al = H.alpha == null ? 1 : H.alpha;
      if (al <= 0.01) return;
      const x = ip(H, 'x', a), y = ip(H, 'y', a);
      g.save(); g.globalAlpha *= al; g.translate(x, y);
      try { C.drawGhostHand(g, 96, H.press != null ? H.press : 0); } catch (e) { /* skip */ }
      g.restore();
    }

    /* ---------- a small drum row (title / done): drums standing on cloud cushions, taking turns booming ---------- */
    /** The bottom of a DOM element in logical px (null headless / hidden); cached ½ s. */
    _domBottom(sel) {
      const now = this.time, c = this._domC || (this._domC = {});
      if (c[sel] && now - c[sel].t < 0.5 && c[sel].W === this.W) return c[sel].v;
      let v = null;
      try {
        const el = typeof document !== 'undefined' && document.querySelector(sel), cr = this.canvas.getBoundingClientRect && this.canvas.getBoundingClientRect();
        if (el && cr && cr.width) { const r = el.getBoundingClientRect(); if (r.height) v = (r.bottom - cr.top) * this.W / cr.width; }
      } catch (e) { v = null; }
      c[sel] = { t: now, W: this.W, v };
      return v;
    }
    _miniRow(x0, x1, y, things, size, opt = {}) {
      const C = CA(); if (!C) return;
      const g = this.g, n = things.length, t = this.time, night = this._night;
      if (opt.lanterns) {
        const gl = { x0, x1, y: opt.garlandY != null ? opt.garlandY : y - size * 2.2, sag: 22 }, m = opt.lanterns.length;
        const lan = opt.lanterns.map((col, i) => { const u = (i + 0.5) / m; return { x: lerp(gl.x0, gl.x1, u), y: gl.y + 4 * gl.sag * u * (1 - u), lit: col === undefined ? 0 : 1, color: col || null, swing: Math.sin(t * 1.4 + i) * 0.06, flash: 0 }; });
        try { C.drawGarland(g, gl, lan, { t, night }); } catch (e) { /* skip */ }
      }
      things.forEach((th, i) => {
        const px = x0 + (x1 - x0) * (i + 0.5) / n, py = y + (i % 2 ? -26 : 0) + Math.sin(t * 2.2 + i * 1.7) * 3;
        const hit = opt.hit ? opt.hit(i) : 0;   // 0..1 just struck
        const hop = hit > 0 ? Math.sin(Math.min(1, hit) * Math.PI) * 20 : 0;
        const sq = hit > 0.85 ? 0.86 : hit > 0 && hit < 0.2 ? 0.86 + hit * 0.7 : 1;
        const dent = hit > 0 && hit < 0.3 ? 1 - hit / 0.3 : 0, dip = C.cushionDip ? C.cushionDip(size * 1.25, dent) : 0;
        try { C.drawCushion(g, px, py + dip, size * 1.25, { dent, t: t + i, night }); } catch (e) { /* skip */ }
        g.save(); g.translate(px, py + dip - hop);
        try { C.drawDrum(g, th, size, { ring: opt.ring ? opt.ring(i) : 0, night, sq, skin: opt.ring ? opt.ring(i) : 0, skinPh: t * 40, glow: opt.glow ? opt.glow(i) : 0 }); } catch (e) { /* skip */ }
        g.restore();
      });
    }

    /* ---------- title: Tutu waving with a stick beside 3 cloud drums ---------- */
    _titleScene(w, o) {
      const W = this.W, H = this.H, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY, C = CA();
      const blink = Math.sin(this.time * 1.3) > 0.985;
      let nh, px, x0, x1, by;
      if (portrait) {
        nh = Math.min(300, H * 0.22); px = (ins.left || 0) + 40 + nh * 0.42;
        x0 = (ins.left || 0) + 60; x1 = W - (ins.right || 0) - 60; by = gy - nh - 90;
      } else {
        nh = Math.min(330, H * 0.46); px = (ins.left || 0) + 40 + nh * 0.46;
        x1 = W - (ins.right || 0) - 50; x0 = Math.max(px + nh * 0.6, x1 - clamp(W * 0.38, 400, 460)); by = gy - 120;
      }
      if (C) { try { C.drawCymbal(this.g, { x: px + nh * 0.62, y: gy - 4, s: 0.75 }, { tilt: Math.sin(this.time * 2) * 0.04, ring: 0, night: this._night, t: this.time }); } catch (e) { /* skip */ } }
      this._tutu({ blink }, { x: px, y: gy - 4, h: nh }, { frame: 'tutu_full_wave' });
      const beat = this.time * 1.6, cur = Math.floor(beat) % 3, ph = beat - Math.floor(beat);
      const things = [{ kind: 'drum', color: 'red' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'drum', color: 'blue' }];
      const sz = portrait ? 104 : 100;
      if (portrait) {   // the pot row stays below the star / age pill (QA visual P2-1); pushed down → it moves right of Tutu
        const pb = this._domBottom('.title-info');
        if (pb != null) {
          const want = pb + 16 + 26 + 0.95 * sz + 20;   // pill bottom + gap + the raised middle pot + its lid + the hop
          if (want > by) { by = Math.min(want, gy - 0.3 * nh); x0 = Math.max(x0, px + nh * 0.42); }
        }
      }
      this._miniRow(x0, x1, by, things, sz, { hit: i => (i === cur ? ph : 0), ring: i => (i === cur ? Math.max(0, 1 - ph * 1.3) : 0),
        lanterns: portrait || H < 760 ? null : ['red', 'yellow', undefined, undefined], garlandY: by - sz * 2.3 });
    }
    /* ---------- session done: Tutu dances under a string of every star lantern lit this session ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY, C = CA(), g = this.g;
      this._galleryT += o.dt || 0;
      const panel = o.boxes && o.boxes.done;
      // (the rainbow in the windows: _backdrop, this._doneRb)
      if (C && L.cymbal) { try { C.drawCymbal(g, L.cymbal, { tilt: Math.sin(t * 6) * 0.08, ring: Math.max(0, Math.sin(t * 3)), night: this._night, t }); } catch (e) { /* skip */ } }
      this._tutu({ hop: Math.max(0, Math.sin(t * 5)) * 0.6 }, L.tutu, { frame: Math.sin(t * 3) > 0 ? 'tutu_dance' : 'tutu_cheer' });
      const cols = [];
      for (const s of this.gallery) for (const c of s.colors || []) cols.push(c || null);
      const list = cols.slice(-12); if (!list.length) list.push('red', 'yellow', 'blue');
      const x0 = (ins.left || 0) + 30, x1 = W - (ins.right || 0) - 30;
      const yTop = portrait ? (panel ? panel.y + panel.h + 70 : H * 0.55) : (ins.top || 0) + 60;
      const y = Math.min(yTop, gy - 330), n = list.length;
      const gl = { x0, x1, y, sag: 40 };
      const lan = list.map((col, i) => { const u = (i + 0.5) / n, T = this._galleryT - 0.4 - i * 0.18;
        return { x: lerp(x0, x1, u), y: y + 4 * gl.sag * u * (1 - u), lit: clamp(T / 0.3, 0, 1), color: col, swing: Math.sin(t * 1.6 + i) * 0.08, flash: T > 0 && T < 0.4 ? 1 - T / 0.4 : 0 }; });
      if (C) { try { C.drawGarland(g, gl, lan, { t, night: this._night }); } catch (e) { /* skip */ } }
      list.forEach((_, i) => { const T = this._galleryT - 0.4 - i * 0.18; if (T > 0 && T - (o.dt || 0) <= 0.02) this.burst('sparkles', lan[i].x, lan[i].y, { n: 6, color: lan[i].color }); });
      this._noteT = (this._noteT || 0) - (o.dt || 0);
      if (this._noteT <= 0) { this._noteT = 0.5; this.burst('note', x0 + Math.random() * (x1 - x0), y + 60 + Math.random() * 80); }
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
      g.fillStyle = 'rgba(50,35,25,.28)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#D9B48A'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#9E7550'; g.stroke();
      g.fillStyle = '#FFF9EE'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#F0D6B4'; g.stroke();
      const I = TB.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#9E7550', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 58, '#5A3A26', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#7D6A4A', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#6E4526', '#ffffff', 160);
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
      } else if (type === 'count') {   // a big numeral floats up over the counted bells / dots
        for (const f of fx) if (f.k === 'num') f.t = Math.max(f.t, f.life * 0.85);   // the previous numeral leaves (visual P2-3)
        fx.push({ k: 'num', x, y, t: 0, life: 0.48, text: String(opt.n || '') });
      } else if (type === 'note') {    // a little music note drifting up (song cascade, done screen)
        fx.push({ k: 'p', sprite: 'note', tint: opt.color ? colOf(opt.color) : CONF[(R() * 5) | 0], x, y, vx: (R() - 0.5) * 40, vy: -70 - R() * 50, g: -10, drag: 0.4, t: 0, life: 1.4, size: 26 + R() * 10, rot: (R() - 0.5) * 0.6, vr: (R() - 0.5), sway: R() * TAU });
      } else if (type === 'puff') {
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
          outlinedText(g, f.text, 0, 0, 84, '#FFF6D8', '#6E4526', 200); g.restore();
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
    /** weather particles of one layer ('back' | 'front'), full-screen (outdoors: no window clip; an old `pane` flag is ignored) */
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
      const n = w.tutuHit && w.tutuHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x, n.y, n.w, n.h); }
      if (L.band) { g.strokeStyle = 'rgba(255,140,0,.6)'; g.strokeRect(L.band.x, L.band.y, L.band.w, L.band.h); }
      for (const c of w.drums || []) {
        const h = w.drumHit && w.drumHit(c.id); if (!h) continue;
        g.strokeStyle = 'rgba(0,160,0,.7)'; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke();
      }
    }
  }
  /** A Talk-time picture (question or answer button), drawn with DrumArt.drawIcon into a small canvas. */
  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    if (!thing || !CA()) return;
    try { g.save(); g.translate(cw / 2, ch / 2); CA().drawIcon(g, thing, Math.min(ch, cw) * 0.94); g.restore(); } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.MOODS = MOODS;
  Renderer.tileXs = tileXs;
  TB.Renderer = Renderer;
})(window.TB = window.TB || {});
