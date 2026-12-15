/* DT.Renderer (Bon's Treasure Trails) — draws Dragon Rock cove on one canvas: sky, sun, clouds + rain clouds, the
 * rainbow, the far / mid / ground tiles (tools/env_scenes.js recipe, weather moods crossfade), the lantern / cave glow in
 * the rain, the pier lantern rope with the chapter's lit lanterns, the sand hole + peeking crab, the parchment treasure map
 * (DT.MapArt) with shape islands, sparkle trails, dashed routes, twinkles, flags / island animals, count coins and the gold
 * spark, Bon (perched mood frames, blink, talk flaps — or flying above the finger with his sparkle-breath cone, home arc
 * and loop-the-loop), the sparkle comet to the lantern rope, the seagull, the ghost hand, weather particles and juice;
 * the title (Bon with his map beside a sparkle route that ends at a flag) and the session-done lantern gallery.
 * Logical coordinates (short side 720) × render scale rs = device pixels. No camera. Missing art is tolerated. */
(function (DT) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const BON_MOUTH = { x: 213 - 150, y: 157 - 150 };   // docs/art/bon_hand.json mouth.fly relative to flyAnchor (150, 150)
  const BON = { w: 300, h: 300, ax: 150, ay: 292 };
  const ip = (o, k, a) => { if (!o) return 0; const p = o['_p' + k]; return p == null || o[k] == null ? o[k] : p + (o[k] - p) * a; };
  const GA = () => DT.MapArt;
  const safe = (fn) => { try { fn(); } catch (e) { if (DT.debugErrors) console.warn(e); } };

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
  const SUN_POS = {
    sunny: { fx: 0.72, fy: 0.15 },
    breezy: { fx: 0.64, fy: 0.13 },
    rain: { fx: 0.6, fy: 0.1 },        // hidden behind the rain clouds (alpha 0)
    rainbow: { fx: 0.8, fy: 0.17 },    // the rainbow faces away from it
  };
  const SUN_POS_PORT = { sunny: { fx: 0.2, top: 58 }, breezy: { fx: 0.3, top: 56 }, rain: { fx: 0.5, top: 52 }, rainbow: { fx: 0.16, top: 60 } };
  const LAMPS = [{ x: 200, y: 206, s: 1.5, pool: false }, { x: 456, y: 160, s: 1, pool: true }, { x: 610, y: 152, s: 1, pool: true }];   // = art_env.js MID_LAMPS (mid vb px)
  const PUDDLES = [{ x: 132, y: 66, rx: 62, ry: 13 }, { x: 512, y: 104, rx: 78, ry: 16 }, { x: 812, y: 58, rx: 48, ry: 10 }, { x: 1062, y: 112, rx: 70, ry: 15 }];   // = art_env.js POOLS (tide pools, ground vb px)
  const LAWN = { sunny: '#EACD98', breezy: '#E9CE9B', rain: '#D0BE99', rainbow: '#EBCD99' };   // = art_env.js SAND (sand fill below the ground tile)
  const ENV_ANCHORS = { archVb: 340, caveVb: 200, horizonVb: 430 };   // = art_env.js ARCH_X, CAVE_X, HORIZON

  /** Pure layout of the environment layers for a W × H screen whose feet line is groundY.
   *  Returns { portrait, wallY, band, archX, caveX, horizonY, far, mid, ground: {k, w, h, x0, y[, fillY]}, cloudK, clouds[],
   *  moreClouds[], rainClouds[], sun(m) → {x, y, s}, lamps(W) → [{x, y, s, pool}], puddles(W) → [{x, y, rx, ry}],
   *  rainbow {x, y, w, h}, groundBand {y0, y1}, seaBand {y0, y1} }.   Tile x positions: tileXs(layer.x0, layer.w, W). */
  function envLayout(W, H, groundY) {
    const portrait = H > W;
    const band = portrait ? 180 : 150;                           // beach visible between the water's edge and the feet line
    const wallY = Math.round(groundY - band);                    // the water's edge
    const kg = band / 150;                                       // ground: vb 0 → wallY, vb 150 → groundY
    const km = portrait ? 1.2 : 0.82;                            // mid: cliff ≈ 230 px tall (landscape), 340 (portrait)
    const kf = portrait ? 1.3 : 0.84;                            // far
    const cx = W / 2;
    // Dragon Rock (far vb x 340): its arch right of Bon's cliff, above Bon's head (landscape) / right of the cliff (portrait)
    const archX = portrait ? 0.62 * W : 0.25 * W;
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: archX - 340 * kf, y: wallY + 30 * kf - 720 * kf };
    const horizonY = far.y + 430 * kf;
    // Bon's cave (mid vb x 200) behind Bon's corner
    const caveX = portrait ? 0.2 * W : 0.07 * W;
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: caveX - 200 * km, y: wallY + 3 - 290 * km };
    const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: cx - 600 * kg, y: groundY - 150 * kg };
    ground.fillY = ground.y + 258 * kg;
    const cloudK = portrait ? 0.75 : 0.62;
    const clouds = portrait
      ? [{ x: 0.04, y: 40, v: 'a' }, { x: 0.6, y: 70, v: 'b' }, { x: 0.06, y: wallY - 520, v: 'b' }]
      : [{ x: 0.30, y: wallY * 0.12, v: 'a' }, { x: 0.74, y: wallY * 0.3, v: 'b' }, { x: 0.02, y: wallY * 0.42, v: 'b' }];
    const moreClouds = portrait
      ? [{ x: 0.36, y: 24, v: 'b' }, { x: 0.5, y: wallY - 470, v: 'a' }, { x: -0.2, y: wallY - 420, v: 'a' }]
      : [{ x: 0.52, y: wallY * 0.05, v: 'b' }, { x: 0.9, y: wallY * 0.2, v: 'a' }, { x: 0.16, y: wallY * 0.3, v: 'a' }];
    const rainClouds = portrait
      ? [{ x: 0.42, y: 30 }, { x: -0.12, y: 86 }, { x: 0.52, y: wallY - 500 }, { x: -0.1, y: wallY - 430 }]
      : [{ x: 0.12, y: wallY * 0.06 }, { x: 0.5, y: wallY * 0.1 }, { x: 0.84, y: wallY * 0.16 }, { x: 0.66, y: wallY * 0.4 }];
    const ks = portrait ? 0.9 : 1;
    const sun = m => {
      const s = 190 * ks, q = SUN_POS[m] || SUN_POS.sunny;
      if (!portrait) return { x: q.fx * W, y: q.fy * wallY, s };
      const p = SUN_POS_PORT[m] || SUN_POS_PORT.sunny; return { x: p.fx * W, y: p.top, s };
    };
    const lamps = (Wd = W) => {
      const out = [];
      for (const tx of tileXs(mid.x0, mid.w, Wd)) for (const l of LAMPS) { const x = tx + l.x * km; if (x > -150 && x < Wd + 150) out.push({ x, y: mid.y + l.y * km, s: l.s, pool: l.pool }); }
      return out;
    };
    const puddles = (Wd = W) => {
      const out = [];
      for (const tx of tileXs(ground.x0, ground.w, Wd)) for (const p of PUDDLES) { const x = tx + p.x * kg; if (x > -p.rx * kg && x < Wd + p.rx * kg) out.push({ x, y: ground.y + p.y * kg, rx: p.rx * kg, ry: p.ry * kg }); }
      return out;
    };
    // rainbow.svg (1200 × 600, arc centre (600, 600), outer radius 560): R = the outer radius on screen; its feet stand on the sea
    const rfoot = horizonY + 20;
    const R = portrait ? 0.56 * W : Math.min(0.4 * W, rfoot - 60), rk = R / 560;
    const rcx = portrait ? 0.5 * W : 0.56 * W;
    const rainbow = { x: rcx - 600 * rk, y: rfoot - 600 * rk, w: 1200 * rk, h: 600 * rk };
    const groundBand = { y0: wallY + 26 * kg, y1: groundY + 8 };
    const seaBand = { y0: horizonY + 4, y1: wallY + 2 };
    return { portrait, wallY, band, archX, caveX, horizonY, far, mid, ground, cloudK, clouds, moreClouds, rainClouds, sun, lamps, puddles, rainbow, groundBand, seaBand };
  }
  /** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this._groundKey = '';
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      DT.Assets.dropExact();
      this._envKey = '';
    }
    prewarm(layout, level) {
      if (layout) this._envFor(layout);
      if (!this._env) return;
      const m = MOODS[clamp(level | 0, 0, 3)];
      for (const l of ['far', 'mid', 'ground']) this._tile(l, m);
    }
    clearGallery() { /* the gallery lives in world.gallery */ }
    envLayoutFor(L) { return this._envFor(L); }

    /* ---------- env ---------- */
    _envFor(L) {
      const gy = (L && L.groundY) || this.H - 18;
      const key = this.W + 'x' + this.H + ':' + Math.round(gy);
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, gy);
      this._envKey = key;
      return this._env;
    }
    /** Weather wiring (recipe): where rain lands. Call after every layout change (main does it via syncWeather). */
    syncWeather(weather, L) {
      if (!weather || !L) return;
      const E = this._envFor(L);
      const key = this._envKey + '|' + (weather.width | 0) + 'x' + (weather.height | 0);
      if (key === this._groundKey) return;
      this._groundKey = key;
      if (weather.setGround) safe(() => weather.setGround(E.groundBand.y0, E.groundBand.y1, E.puddles(this.W), E.seaBand));
    }
    _tile(layer, m) {
      const E = this._env, Ly = E[layer];
      return DT.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, dt = o.dt || 0;
      this.lang = o.lang || 'en';
      this.time += dt; this._dt = dt; this._speaking = !!o.speaking;
      const a = world.alpha == null ? 1 : world.alpha;
      this._L = world.layout;
      const amb = weather.ambient || {};
      this._amb = amb;
      this._envFor(this._L);
      this.syncWeather(weather, this._L);
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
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

    /* ---------- backdrop (recipe steps 1–10) ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env, t = this.time;
      const to = MOODS.includes(amb.env) ? amb.env : (MOODS.includes(amb.mood) ? amb.mood : 'sunny');
      const from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1);
      // 1 sky
      const sk = g.createLinearGradient(0, 0, 0, Math.max(10, E.wallY));
      sk.addColorStop(0, amb.skyTop || '#7EC8F0'); sk.addColorStop(1, amb.skyBottom || '#E9F7FF');
      g.fillStyle = sk; g.fillRect(0, 0, W, H);
      // 3 sun / moon
      const sp = (m) => E.sun(m);
      const pf = sp(from), pt = sp(to), u = from !== to ? mix : 1;
      const sx = lerp(pf.x, pt.x, u), sy = lerp(pf.y, pt.y, u), ss = lerp(pf.s, pt.s, u);
      if ((amb.sun || 0) > 0.01) this._img('sun', sx - ss / 2, sy - ss / 2, ss, ss, amb.sun);
      // 4 clouds
      const k = E.cloudK, cw = 320 * k, chh = 140 * k;
      const cxo = amb.cloudX != null ? amb.cloudX : t * 6;
      const cx = (fx) => ((fx * W + cxo + cw) % (W + 2 * cw) + (W + 2 * cw)) % (W + 2 * cw) - cw;
      if ((amb.clouds || 0) > 0.01) for (const c of E.clouds) this._img(c.v === 'b' ? 'cloud_b' : 'cloud_a', cx(c.x), c.y - 70 * k, cw, chh, amb.clouds);
      if ((amb.extraClouds || 0) > 0.01) for (const c of E.moreClouds || []) this._img(c.v === 'b' ? 'cloud_b' : 'cloud_a', cx(c.x), c.y - 70 * k, cw, chh, amb.extraClouds);
      if ((amb.rainClouds || 0) > 0.01) for (const c of E.rainClouds) this._img('cloud_rain', cx(c.x), c.y - 70 * k, cw, chh, amb.rainClouds);
      // 5 rainbow (behind far)
      if ((amb.rainbow || 0) > 0.01) { const R = E.rainbow; this._img('rainbow', R.x, R.y, R.w, R.h, amb.rainbow); }
      // 6–8 far / mid / ground, crossfading mood stacks
      const stack = (m, al) => {
        if (al <= 0.01) return;
        g.globalAlpha = al;
        for (const l of ['far', 'mid', 'ground']) {
          const tile = this._tile(l, m), Ly = E[l]; if (!tile) continue;
          for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(tile, x, Ly.y, Ly.w + 0.5, Ly.h);
        }
        if (E.ground.fillY < H) { g.fillStyle = LAWN[m]; g.fillRect(0, E.ground.fillY - 0.5, W, H - E.ground.fillY + 0.5); }
        g.globalAlpha = 1;
      };
      if (from !== to && mix < 1) { stack(from, 1); stack(to, mix); } else stack(to, 1);
      // 9 gate lanterns
      const lamps = amb.lamps || 0;
      if (lamps > 0.01 && DT.Assets.has('glow')) {
        const km = E.mid.k, gyL = this._L ? this._L.groundY : H;
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const l of E.lamps(W)) {
          const fl = 0.94 + 0.06 * Math.sin(7 * t + l.x), s = 170 * km * (l.s || 1);
          this._img('glow', l.x - s / 2, l.y - s / 2, s, s, clamp(0.6 * lamps * fl, 0, 1));
          if (l.pool) { const py = E.wallY + 0.3 * (gyL - E.wallY); this._img('glow', l.x - 120 * km, py - 28 * km, 240 * km, 56 * km, 0.4 * lamps); }
        }
        g.restore();
      }
      // 10 tint
      if (amb.tint) { g.fillStyle = typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`; g.fillRect(0, 0, W, H); }
    }

    /* ---------- the round ---------- */
    _game(w, o, a) {
      const L = this._L, g = this.g, amb = this._amb || {};
      const wind = amb.wind || 0;
      if (L.border && GA()) {
        const lit = new Set((w.planted || []).map(p => p.slot));
        for (const row of this._planterRows(L.border)) {
          const skip = []; row.slots.forEach((sl, i) => { if (lit.has(L.border.slots.indexOf(sl))) skip.push(i); });
          safe(() => GA().drawPlanter(g, row, { time: this.time, wind, skip }));
        }
      }
      this._planted(w, a);
      this._mole(w.mole, L.molehill, a);
      if (GA()) safe(() => GA().drawBed(g, L.bed, { mood: amb.mood || 'sunny', wind, glow: w.bedGlow || 0, frame: L.frame, time: this.time }));
      const showBed = w.state === 'round' || w.state === 'roundDone';
      if (showBed) this._bedLayer(w, a);
      const fly = w.bon && w.bon.fly, flying = fly && fly.state && fly.state !== 'perch';
      if (!flying) this._bon(w.bon, w.bon && w.bon.mood, L.bon, { jump: 0, squash: (w.bon && w.bon.squash) || 0 });
      else this._bonFly(w.bon, a);
      this._flyer(w.flyer, a);
      this._butterfly(w.butterfly, a);
      this._hintHand(w.hintHand);
    }
    /** Everything in bed picture px. Order: ponds → water → guides → sprouts → goals → count flowers → picture → drop. */
    _bedLayer(w, a) {
      const G = GA(); if (!G) return;
      const g = this.g, B = this._L.bed, t = this.time;
      g.save(); g.translate(B.x, B.y); g.scale(B.s, B.s);
      for (const p of w.ponds || []) {
        const al = p.alpha == null ? 1 : p.alpha; if (al <= 0.01) continue;
        safe(() => G.drawPond(g, p.pts, clamp(ip(p, 'fill', a) || 0, 0, 1), { time: t, alpha: al }));
      }
      for (const wt of w.water || []) {
        const al = wt.alpha == null ? 1 : wt.alpha; if (al <= 0.01 || !wt.pts || wt.pts.length < 2) continue;
        safe(() => G.drawWater(g, wt.pts, 20, { hex: wt.hex || null, wet: wt.wet == null ? 1 : wt.wet, time: t, alpha: al }));
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      const inBed = w.state === 'round';
      // visual QA P1: a soft plate behind each column choice (numbers / letters / shapes) groups its strokes ("16" vs "6")
      if (inBed) for (const p of w.paths || []) {
        if (!(p.what === 'number' || p.what === 'letter' || p.what === 'shape') || p.state === 'out') continue;
        const pop = clamp(ip(p, 'pop', a) || 0, 0, 1.2), bx = p.path && p.path.box; if (pop <= 0.02 || !bx) continue;
        const pad = 22, al = 0.42 * clamp(pop, 0, 1) * (p.alpha == null ? 1 : p.alpha) * (1 - 0.6 * (p.dim || 0));
        g.save(); g.globalAlpha = al; g.translate(ip(p, 'wob', a) || 0, 0);
        g.fillStyle = '#FFFDF6'; g.strokeStyle = 'rgba(185,150,100,0.55)'; g.lineWidth = 2;
        g.beginPath(); roundRect(g, bx.x0 - pad, bx.y0 - pad, bx.x1 - bx.x0 + 2 * pad, bx.y1 - bx.y0 + 2 * pad, 26); g.fill(); g.stroke();
        g.restore();
      }
      for (const p of w.paths || []) {
        if (!inBed || p.state === 'done' || p.state === 'out') continue;
        const pop = clamp(ip(p, 'pop', a) || 0, 0, 1.3); if (pop <= 0.02) continue;
        const al = (p.alpha == null ? 1 : p.alpha) * clamp(pop * 1.4, 0, 1); if (al <= 0.01) continue;
        const bx = p.path && p.path.box, cx = bx ? (bx.x0 + bx.x1) / 2 : 300, cy = bx ? (bx.y0 + bx.y1) / 2 : 200;
        const wob = ip(p, 'wob', a) || 0, fl = clamp(p.flash || 0, 0, 1);
        g.save(); g.translate(cx + wob, cy); g.scale(pop, pop); g.translate(-cx, -cy);
        if (fl > 0.02 && bx) {   // a soft white flash behind a wrongly traced path
          g.globalAlpha = 0.35 * fl; g.fillStyle = '#FFFFFF'; g.beginPath(); roundRect(g, bx.x0 - 18, bx.y0 - 18, bx.x1 - bx.x0 + 36, bx.y1 - bx.y0 + 36, 30); g.fill(); g.globalAlpha = 1;
        }
        safe(() => G.drawGuide(g, p.path, p.st, { hex: p.hex, pulse, glow: p.glow || 0, alpha: al, dim: p.dim || 0, start: true, time: t, screenScale: B.s * this.rs / this._dpr(), dpr: this._dpr() }));
        g.restore();
      }
      for (const s of w.sprouts || []) {
        const gr = ip(s, 'grow', a) || 0, al = s.alpha == null ? 1 : s.alpha; if (gr <= 0.02 || al <= 0.01) continue;
        g.save(); g.translate(s.x, s.y);
        safe(() => G.drawSprout(g, 30, gr, { rot: s.rot || 0, hex: s.hex || null, alpha: al }));
        g.restore();
      }
      for (const q of w.goals || []) {
        const pop = clamp(ip(q, 'pop', a) == null ? 1 : ip(q, 'pop', a), 0, 1.3), al = q.alpha == null ? 1 : q.alpha;
        if (pop <= 0.02 || al <= 0.01) continue;
        // buds on stacked rows: a shorter stem (lifted by the same amount) so it never runs into the bud below
        const many = (w.goals || []).length >= 3;
        let sz = q.size || 70;
        if (q.kind === 'bud' && many) {   // visual QA P1: a bud never taller than ≈ 0.62 × the row spacing
          const ys = (w.goals || []).map(o => o.y).sort((u, v) => u - v); let gap = 1e9;
          for (let i = 1; i < ys.length; i++) gap = Math.min(gap, ys[i] - ys[i - 1]);
          if (gap < 1e8) sz = Math.min(sz, 0.62 * gap / 0.75);
        }
        const lift = q.kind === 'bud' && many ? 0.22 * sz : 0;
        g.save(); g.translate(q.x, q.y - lift); g.scale(pop * (q.sx || 1), pop * (q.sy || 1));
        if (q.kind === 'bud') safe(() => G.drawBud(g, q.hex || q.color, sz, clamp(ip(q, 'open', a) || 0, 0, 1.3), { alpha: al, time: t, wind: (this._amb && this._amb.wind) || 0, sway: Math.sin(t * 1.6 + q.x * 0.03) * 0.05, face: (q.open || 0) > 0.6, stem: many ? 0.4 : 0.62 }));
        else safe(() => G.drawAnimal(g, q.animal, (q.size || 86) * (many ? 0.88 : 1), { happy: !!q.happy, hop: ip(q, 'hop', a) || 0, time: t, alpha: al, look: -0.3 }));
        g.restore();
      }
      for (const c of w.counts || []) {
        const s = clamp(ip(c, 's', a) || 0, 0, 1.3), al = c.alpha == null ? 1 : c.alpha; if (s <= 0.02 || al <= 0.01) continue;
        const sz = c.size || 36;
        g.save(); g.translate(c.x, c.y + sz * 0.45); g.scale(s, s);
        safe(() => G.drawCoin(g, sz * 1.05, { spin: 0.5 + 0.5 * Math.sin(t * 2.4 + c.i), shine: 0.5 + 0.5 * Math.sin(t * 3 + c.i * 1.7), alpha: al }));
        g.restore();
      }
      const P = w.picture;
      if (P && P.kind === 'animal') {
        const pop = clamp(ip(P, 'pop', a) == null ? 1 : ip(P, 'pop', a), 0, 1.3);
        if (pop > 0.02) { g.save(); g.translate(P.x, P.y); g.scale(pop, pop); safe(() => G.drawAnimal(g, P.animal, P.size || 120, { time: t })); g.restore(); }
      }
      const D = w.drop;
      if (D && D.state && D.state !== 'hidden' && inBed) {
        const s = clamp(D.s == null ? 1 : D.s, 0, 1.3);
        if (s > 0.02) {
          g.save(); g.translate(ip(D, 'x', a), ip(D, 'y', a)); g.scale(s, s);
          safe(() => G.drawDrop(g, 40, { glow: D.state === 'head' ? 0.5 + 0.5 * Math.sin(t * 5) : 0.6, squash: D.squash || 0, ang: D.ang || 0, time: t, hex: (w.rightPath && w.rightPath.hex) || null }));
          g.restore();
        }
      }
      g.restore();
    }
    /** The flower box is one little window box per row of slots (a plant shelf when the layout stacks rows). */
    _planterRows(B) {
      if (this._rowsFor === B) return this._rows;
      const rows = new Map();
      for (const sl of B.slots || []) { const k = Math.round(sl.y); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(sl); }
      const out = [];
      for (const [y, sl] of rows) {
        const xs = sl.map(q => q.x), half = (B.size || 56) * 0.55;
        const x0 = Math.min(...xs) - half, x1 = Math.max(...xs) + half;
        out.push({ x: x0, y: y - 3, w: x1 - x0, h: 28, size: B.size, slots: sl });
      }
      this._rowsFor = B; this._rows = out;
      return out;
    }
    _planted(w, a) {
      const L = this._L, G = GA(); if (!L.border || !G) return;
      const g = this.g, size = L.border.size || 56;
      for (const p of w.planted || []) {
        const sl = L.border.slots[p.slot]; if (!sl) continue;
        const s = clamp(ip(p, 's', a) || 0, 0, 1.3); if (s <= 0.02) continue;
        g.save(); g.translate(sl.x, sl.y - (ip(p, 'bounce', a) || 0)); g.scale(s * (p.sx || 1), s * (p.sy || 1));
        const wind = (this._amb && this._amb.wind) || 0;
        safe(() => G.drawLantern(g, p.hex, size, { lit: clamp(s, 0, 1), sway: (p.sway || 0) + G.lanternSway(p.slot, this.time, wind) }));
        g.restore();
      }
    }
    _flyer(f, a) {
      if (!f || !GA()) return;
      const g = this.g;
      const x = ip(f, 'x', a), y = ip(f, 'y', a);
      const ang = Math.atan2(y - (f._ly == null ? y : f._ly), x - (f._lx == null ? x - 1 : f._lx));
      if (Math.hypot(x - (f._lx || 0), y - (f._ly || 0)) > 0.5) f._ang = ang;
      f._lx = x; f._ly = y;
      g.save(); g.translate(x, y);
      safe(() => GA().drawComet(this.g, f.hex, (f.size || 56) * 0.6, { ang: f._ang || 0, time: this.time }));
      g.restore();
    }
    _mole(m, hill, a) {
      if (!hill) return;
      const g = this.g, k = (hill.w || 120) / 160;
      const x0 = hill.x - 80 * k, top = hill.y - 88 * k, mouthY = top + 30 * k;
      const gl = m ? clamp(m.glow || 0, 0, 1) : 0;
      if (gl > 0.02) {
        const rg = g.createRadialGradient(hill.x, mouthY, 4, hill.x, mouthY, 110 * k);
        rg.addColorStop(0, `rgba(255,240,190,${0.55 * gl})`); rg.addColorStop(1, 'rgba(255,240,190,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(hill.x, mouthY, 110 * k, 0, TAU); g.fill();
      }
      const peek = m ? clamp(ip(m, 'peek', a) || 0, 0, 1.25) : 0;
      if (peek > 0.02) {   // the mole rises out of the hole; below the mouth it is hidden (clipped)
        const mk = k * 0.85, mh = 120 * mk;
        const by = mouthY + 10 * k + (1 - peek) * mh * 0.9;
        g.save(); g.beginPath(); g.rect(x0 - 40, mouthY - 220 * k, 240 * k, 220 * k + 12 * k); g.clip();
        this._img(m.happy && DT.Assets.has('crab_happy') ? 'crab_happy' : 'crab', hill.x - 60 * mk, by - 118 * mk, 120 * mk, mh);
        g.restore();
      }
      this._img('sandhole', x0, top, 160 * k, 90 * k);
    }
    _bonFrame(mood, blink) {
      let nm = 'bon_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood)) nm = 'bon_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'bon_talk';
      if (!this._speaking && mood === 'talk' && Math.sin(this.time * 17) < -0.2) nm = 'bon_idle';
      return DT.Assets.has(nm) ? nm : 'bon_idle';
    }
    /** Bon at feet (x, y), height h (mood frame, blink, talk flaps, a gentle bob, jump + squash). */
    _bon(m, mood, box, opt = {}) {
      if (!box) return;
      m = m || {};
      const nm = opt.frame || this._bonFrame(mood, m.blink);
      const k = box.h / BON.h, bob = opt.jump ? 0 : Math.sin(this.time * 2.1) * 2.5, lean = clamp(m.look || 0, -1, 1) * 0.025;
      const sq = clamp(opt.squash || 0, -0.1, 0.25), jump = opt.jump || 0;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      const sh = clamp(1 - jump / 160, 0.4, 1);
      g.fillStyle = 'rgba(40,60,50,0.2)'; g.beginPath(); g.ellipse(0, -2, box.h * 0.3 * sh, box.h * 0.05 * sh, 0, 0, TAU); g.fill();
      g.rotate(lean);
      g.translate(0, bob - jump);
      g.scale(1 + sq * 0.6, 1 - sq);
      this._img(nm, -BON.ax * k, -BON.ay * k, BON.w * k, BON.h * k);
      g.restore();
    }
    /** Bon in flight (riding the finger / going home / loop-the-loop): breath cone of gold sparkles, then the fly frame. */
    _bonFly(m, a) {
      const f = m.fly, g = this.g, t = this.time;
      const x = ip(f, 'x', a), y = ip(f, 'y', a), tilt = ip(f, 'tilt', a) || 0, dir = f.dir || 1;
      const h = f.h || 120, side = h * 1.6, k = side / 300;
      const B = m.breath;
      if (B && (B.on || 0) > 0.02) {
        const c = Math.cos(tilt), s = Math.sin(tilt), mx = BON_MOUTH.x * k * dir, my = BON_MOUTH.y * k;
        const x0 = x + mx * c - my * s, y0 = y + mx * s + my * c, x1 = B.x1, y1 = B.y1;
        const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, wEnd = 16;
        g.save(); g.globalAlpha *= clamp(B.on, 0, 1);
        const lg = g.createLinearGradient(x0, y0, x1, y1);
        lg.addColorStop(0, 'rgba(255,236,170,0.85)'); lg.addColorStop(1, 'rgba(247,183,51,0.35)');
        g.fillStyle = lg; g.beginPath(); g.moveTo(x0 + nx * 3, y0 + ny * 3); g.lineTo(x1 + nx * wEnd, y1 + ny * wEnd);
        g.lineTo(x1 - nx * wEnd, y1 - ny * wEnd); g.lineTo(x0 - nx * 3, y0 - ny * 3); g.closePath(); g.fill();
        for (let i = 0; i < 6; i++) {   // twinkles streaming down the cone
          const u = ((t * 2.2 + i / 6) % 1), j = Math.sin(i * 12.9 + t * 9) * wEnd * u;
          this._sprite('sparkle', x0 + dx * u + nx * j, y0 + dy * u + ny * j, 10 + 10 * u, t * 4 + i, 0.9 * (1 - 0.5 * u));
        }
        g.restore();
      }
      const nm = (f.flap || 0) < 0.5 ? 'bon_fly' : 'bon_fly2';
      g.save(); g.translate(x, y + (f.s ? f.s * 10 : 0)); g.rotate(tilt); g.scale(dir, 1);
      this._img(DT.Assets.has(nm) ? nm : 'bon_idle', -side / 2, -side / 2, side, side);
      g.restore();
    }
    _butterfly(f, a) {
      if (!f) return;
      const g = this.g, x = ip(f, 'x', a), y = ip(f, 'y', a), size = (f.size || 90) * 1.25, h = size * 100 / 140;
      if (!(x > -size && x < this.W + size)) return;
      const nm = (f.flap || 0) > 0.5 && DT.Assets.has('seagull_flap') ? 'seagull_flap' : 'seagull';
      g.save(); g.translate(x, y);
      if ((f.dir || 1) < 0) g.scale(-1, 1);
      this._img(nm, -size / 2, -h / 2, size, h);
      g.restore();
    }
    _hintHand(H) {
      if (!H || !GA()) return;
      const g = this.g, al = H.alpha == null ? 1 : H.alpha;
      if (al <= 0.01) return;
      g.save(); g.globalAlpha *= al; g.translate(H.x, H.y);
      safe(() => GA().drawGhostHand(g, 120, H.press != null ? H.press : 0));
      g.restore();
    }

    /* ---------- title: Bon with her umbrella beside a glowing raindrop path that ends in a big flower ---------- */
    _titlePath() {
      if (this._tPath) return this._tPath;
      const T = DT.Trace;
      if (!T) return null;
      try { this._tPath = T.path({ kind: 'stroke', id: 'wave', cx: 300, cy: 200, w: 420, h: 110 }); } catch (e) { this._tPath = null; }
      return this._tPath;
    }
    _titleScene(w, o) {
      const W = this.W, H = this.H, L = this._L, ins = L.ins || {}, portrait = H > W, g = this.g, t = this.time;
      const gy = L.groundY, G = GA();
      let nh, nx;
      if (portrait) {
        const info = o.boxes && o.boxes.info;
        nh = clamp(Math.min(400, H * 0.27, info ? gy - 4 - (info.y + info.h) - 18 : 400), 150, 400);
        nx = (ins.left || 0) + 30 + nh * 0.38;
      } else { nh = Math.min(400, H * 0.52); nx = (ins.left || 0) + 40 + nh * 0.4; }
      // a little path on the lawn: water half-way, then the big red flower
      const P = this._titlePath();
      if (P && G) {
        const x0 = nx + nh * 0.35, x1 = W - (ins.right || 0) - 30;
        const s = clamp((x1 - x0) / 640, 0.35, portrait ? 0.9 : 0.8);
        const ox = x1 - 640 * s, oy = gy - 40 - 290 * s;
        const u = (Math.sin(t * 0.5) * 0.5 + 0.5) * 0.7 + 0.15, done = u * P.len;
        g.save(); g.translate(ox, oy); g.scale(s, s);
        safe(() => {
          const drawn = DT.Trace.drawn(P, { stroke: 0, done, total: u, complete: false });
          G.drawWater(g, drawn, 20, { hex: '#E84A4A', wet: 1, time: t });
          G.drawGuide(g, P, { stroke: 0, done, total: u, complete: false }, { hex: '#E84A4A', pulse: 0.5 + 0.5 * Math.sin(t * 4), start: true, time: t, screenScale: s * this.rs / this._dpr(), dpr: this._dpr() });
          const e = DT.Trace.pointAt(P, 0, P.strokes[0].len);
          g.translate(e.x + 70, e.y + 60);
          G.drawBud(g, '#E84A4A', 120, clamp(u * 1.6 - 0.2, 0, 1), { time: t, sway: Math.sin(t * 1.4) * 0.05 });
        });
        g.restore();
      }
      this._bon({ blink: Math.sin(t * 1.3) > 0.985 }, 'title', { x: nx, y: gy - 4, h: nh }, { frame: 'bon_title' });
      this._sparkT = (this._sparkT || 0) - (o.dt || 0);
      if (this._sparkT <= 0) { this._sparkT = 1.1; this.burst('sparkles', W * (0.1 + Math.random() * 0.8), gy - 60 - Math.random() * 200, { n: 4, color: '#FFE7A8' }); }
    }
    /* ---------- session done: a meadow of every flower planted this session around a splashing Bon ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY, G = GA(), g = this.g;
      const panel = o.boxes && o.boxes.done;
      const fx0 = (ins.left || 0) + 16, fx1 = portrait ? W - (ins.right || 0) - 16 : (panel ? panel.x - 16 : W * 0.58);
      const fy0 = portrait ? (panel ? panel.y + panel.h + 16 : H * 0.4) : (ins.top || 0) + 20, fy1 = gy;
      const flowers = (w.gallery || []).map(x => (x && x.hex) || x).filter(x => typeof x === 'string');
      const list = flowers.length ? flowers : CONF.slice(0, 6);
      // Bon beside the meadow (never in front of it): left in landscape, bottom-left corner in portrait
      let nh, nx, ny, gx0, gx1 = fx1, gy0 = fy0, gy1;
      if (portrait) { nh = clamp((fy1 - fy0) * 0.3, 120, 240); nx = fx0 + nh * 0.36; ny = gy - 4; gx0 = fx0; gy1 = gy - nh * 1.02 - 46; }   // visual QA P2-5: clear of Bon's 40 px hop
      else { nh = clamp((fy1 - fy0) * 0.52, 160, 320); const nW = nh * 0.72; nx = fx0 + nW / 2; ny = fy1 - 4; gx0 = fx0 + nW + 14; gy1 = gy - 8; }
      const I = DT.I18N, label = I ? I.t(this.lang, 'ui.gallery') : 'Our lanterns';
      const lh = 34;
      if (label && label !== 'ui.gallery' && gy1 - gy0 > 160) { outlinedText(g, label, (gx0 + gx1) / 2, gy0 + lh * 0.6, lh, '#ffffff', '#2F6E6A', gx1 - gx0 - 20); gy0 += lh * 1.4; }
      const n = list.length, mw = Math.max(80, gx1 - gx0), mh = Math.max(80, gy1 - gy0);
      let best = null;
      for (let cols = 1; cols <= n; cols++) {
        const rows = Math.ceil(n / cols); if (rows > 4 && cols < n) continue;
        const sz = Math.min(mw / cols * 1.1, mh / rows * 0.95, 110);
        if (!best || sz > best.s) best = { cols, rows, s: sz };
      }
      const size = clamp(best.s, 30, 110), cw = mw / best.cols, rh = mh / best.rows;
      if (G) for (let r = 0; r < best.rows; r++) {
        const inRow = Math.min(best.cols, n - r * best.cols); if (inRow <= 0) break;
        const x0 = gx0 + (mw - inRow * cw) / 2, y = gy0 + rh * (r + 0.5) + size * 0.5;
        for (let c = 0; c < inRow; c++) {
          const i = r * best.cols + c, x = x0 + cw * (c + 0.5), pop = clamp((t - i * 0.08) * 2.5, 0, 1);
          if (pop <= 0) continue;
          g.save(); g.translate(x, y); g.scale(easeOutBack(pop), easeOutBack(pop));
          safe(() => G.drawLantern(g, list[i], size, { lit: 1, sway: Math.sin(t * 1.6 + i) * 0.08 }));
          g.restore();
        }
      }
      const jump = Math.max(0, Math.sin(t * 3)) * 40;
      this._bon({ blink: false }, jump > 5 ? 'splash' : 'cheer', { x: nx, y: ny, h: nh }, { jump });
      if (jump < 2 && this._lastJump >= 2) this.burst('sparkles', nx, ny - nh * 0.5, { n: 12, color: '#F7B733' });
      this._lastJump = jump;
      this._doneGeom = { bon: { x: nx - nh * 0.36, y: ny - nh, w: nh * 0.72, h: nh } };
      this._noteT = (this._noteT || 0) - (o.dt || 0);
      if (this._noteT <= 0) { this._noteT = 0.5; this.burst('sparkles', fx0 + Math.random() * (fx1 - fx0), fy0 + Math.random() * (gy - fy0) * 0.6, { n: 8 }); }
    }
    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((DT.CONFIG && DT.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const B = this._L && this._L.bed;
      const bw = Math.min(620, W - 80), bh = 170, cx = B ? B.x + B.w / 2 : W / 2, cy = B ? B.y + B.h / 2 : H * 0.45;
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(30,60,60,.25)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#F7FBF6'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 34); g.fill();
      g.lineWidth = 6; g.strokeStyle = '#4E9A9A'; g.stroke();
      g.setLineDash([4, 14]); g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(138,90,52,.55)';
      g.beginPath(); roundRect(g, -bw / 2 + 14, -bh / 2 + 14, bw - 28, bh - 28, 24); g.stroke(); g.setLineDash([]);
      const I = DT.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#367474', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 56, '#2A7DB8', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#367474', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#C4650C', '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random, q = Math.max(0.5, this.quality);
      const colOf = c => (c && DT.PALETTE && DT.PALETTE[c]) ? DT.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
      if (type === 'sparkles') {
        const n = Math.round((opt.n || 20) * q);
        for (let i = 0; i < n; i++) {
          const a = R() * TAU, sp = 100 + R() * 240;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'sparkle' : 'pstar', tint: opt.color ? colOf(opt.color) : CONF[i % CONF.length], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 160, drag: 1.2, t: 0, life: 0.8 + R() * 0.5, size: 16 + R() * 14, rot: R() * TAU, vr: 3 });
        }
      } else if (type === 'splash') {
        const n = Math.round((opt.n || 16) * q);
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (R() - 0.5) * 2.2, sp = 160 + R() * 260;
          fx.push({ k: 'p', sprite: 'drop', tint: '#7CC8F0', x: x + (R() - 0.5) * 30, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 900, t: 0, life: 0.7 + R() * 0.3, size: 10 + R() * 10, rot: 0, vr: 0 });
        }
        fx.push({ k: 'ring', x, y, t: 0, life: 0.6, size: 140, color: '160,210,240', flat: true });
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
      } else if (type === 'count') {   // a big numeral floats up over the flower
        fx.push({ k: 'num', x, y, t: 0, life: 0.9, text: String(opt.n || '') });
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
          if (f.drag) { f.vx *= 1 - f.drag * dt; f.vy = Math.min(f.vy, 200); if (f.sway != null) { f.sway += dt * 3; f.x += Math.sin(f.sway) * 30 * dt; } }
          f.x += f.vx * dt; f.y += f.vy * dt; f.rot += (f.vr || 0) * dt;
          const al = u > 0.7 ? (1 - u) / 0.3 : 1;
          if (f.tint) this._tinted(f.sprite, f.tint, f.x, f.y, f.size, f.rot, al);
          else this._sprite(f.sprite, f.x, f.y, f.size, f.rot, al);
        } else if (f.k === 'ring') {
          g.strokeStyle = `rgba(${f.color},${0.8 * (1 - u)})`; g.lineWidth = 6 * (1 - u) + 1;
          const r = f.size * (0.3 + u * 0.5);
          g.beginPath(); if (f.flat) g.ellipse(f.x, f.y, r, r * 0.28, 0, 0, TAU); else g.arc(f.x, f.y, r, 0, TAU); g.stroke();
        } else if (f.k === 'num') {
          const s = easeOutBack(clamp(u * 3, 0, 1)), al = u > 0.6 ? (1 - u) / 0.4 : 1;
          g.save(); g.globalAlpha *= al; g.translate(f.x, f.y - u * 50); g.scale(s, s);
          outlinedText(g, f.text, 0, 0, 84, '#FFFFFF', '#2A7DB8', 200); g.restore();
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha, sx, sy) {
      const spr = DT.Assets.tinted ? DT.Assets.tinted(name, color, size * this.rs * Math.max(1, sy || 1)) : DT.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); if (sx != null || sy != null) g.scale(sx == null ? 1 : sx, sy == null ? 1 : sy);
      g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particle(p) {
      const nm = p.sprite === 'star' ? 'pstar' : (p.sprite || p.type);
      const sx = p.flipX == null ? 1 : p.flipX, sy = p.sy == null ? 1 : p.sy;
      if (p.tint && p.color) { this._tinted(nm, p.color, p.x, p.y, p.size, p.rot || 0, p.alpha, sx, sy); return; }
      const spr = DT.Assets.sprite(nm, p.size * this.rs * Math.max(1, sy));
      if (!spr) return;
      const g = this.g, k = p.size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= p.alpha; g.translate(p.x, p.y); if (p.rot) g.rotate(p.rot); if (sx !== 1 || sy !== 1) g.scale(sx, sy);
      g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particles(list, layer) {
      if (!list) return;
      for (const p of list) {
        if ((p.layer || 'back') !== layer || !(p.alpha > 0.01)) continue;
        this._particle(p);
      }
    }
    /* ---------- helpers ---------- */
    _dpr() { return (typeof window !== 'undefined' && window.devicePixelRatio) || 1; }
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = DT.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
    _img(name, x, y, w, h, alpha) {
      const spr = DT.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (!spr) return;
      if (alpha != null && alpha < 1) { const a0 = this.g.globalAlpha; this.g.globalAlpha = a0 * clamp(alpha, 0, 1); this.g.drawImage(spr, x, y, w, h); this.g.globalAlpha = a0; }
      else this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.bonHit && w.bonHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.beginPath(); g.arc(n.x, n.y, n.r || 60, 0, TAU); g.stroke(); }
      if (w.pathScreen) { g.fillStyle = 'rgba(255,0,0,.7)'; const pts = w.pathScreen() || []; for (const p of pts) { g.beginPath(); g.arc(p[0] != null ? p[0] : p.x, p[1] != null ? p[1] : p.y, 3, 0, TAU); g.fill(); } }
    }
  }
  /** A Talk-time picture (question or answer button), drawn with GardenArt.drawIcon into a small canvas. */
  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    if (!thing || !GA()) return;
    try {
      g.save(); g.translate(cw / 2, ch / 2);
      GA().drawIcon(g, thing, Math.min(ch, cw) * 0.96);
      g.restore();
    } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.tileXs = tileXs;
  DT.Renderer = Renderer;
})(window.DT = window.DT || {});
