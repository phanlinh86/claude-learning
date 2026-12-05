/* PB.Renderer (Pudi's Peekaboo Bakery) — draws the bakery kitchen and the peekaboo pots on one canvas (MECHANICS §3):
 * the wall + the sky / sun / moon / stars / clouds inside the arched window panes (moods morning → noon → sunset → night
 * crossfading), far wall, mid back counter, the front counter (tools/env_scenes.js RECIPE), back particles, the service
 * bell, Pudi the puppy baker (mood frames, blink, talk flaps, hop), the cupcake display shelf, the pots (back → the
 * peeker clipped at the rim → front; leaping peekers over everything), frosting dollops, surprises (hedgehog, sparrow,
 * twinkle stars), the hint hand, front particles, fx and the chapter banner. Title: Pudi waving beside 3 peeking pots.
 * Session done: Pudi dances under a shelf of every cupcake frosted this session. Logical coordinates (short side 720). */
(function (PB) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['morning', 'noon', 'sunset', 'night'];
  // tools/env_scenes.js RECIPE tables (bakery kitchen; DESIGN §0.7). SKY = inside the window panes (pane top → pane bottom)
  const SKY = { morning: [[0, '#F4C3CF'], [0.55, '#FBDCD6'], [1, '#FFEEDC']], noon: [[0, '#86C7EE'], [0.6, '#BFE3F7'], [1, '#E4F5FC']],
    sunset: [[0, '#B98AC0'], [0.5, '#F2A992'], [1, '#FFD7A6']], night: [[0, '#18204A'], [0.6, '#2B3568'], [1, '#3D4A86']] };
  // the plaster wall behind / above the far tile: [screen top, the far tile's plaster colour (reached at the far tile top)]
  const WALL = { morning: ['#E5D1B9', '#F1E0CA'], noon: ['#E4D2B8', '#F1E2CB'], sunset: ['#E5CCAD', '#F1DABD'], night: ['#C5B39B', '#D0C0AA'] };
  const GROUND_BOTTOM = { morning: '#EEE0CA', noon: '#EEE2CB', sunset: '#EEDABD', night: '#CEC0AA' };
  // window glass in far-tile coords (2 per 1200 tile): centre x, half width r (= arch radius), arch spring line, bottom
  const PANES = [{ cx: 300, r: 146, spring: 246, bot: 478 }, { cx: 900, r: 146, spring: 246, bot: 478 }];
  // far: scale per orientation, its bottom overlaps the counter by FAR_DROP tile px; mid: worktop MID_WL sits MID_UP tile px above the
  // counter's back edge; ground: back edge GROUND_LINE, front lip GROUND_LIP (tile px), the lip lands LIP_UP px above the
  // bottom safe edge. kp = 1 landscape, 1.15 portrait, 1.36 tall portrait (skill rule) scales every layer.
  const ENV = { FAR: { landscape: 0.85, portrait: 1.15, tall: 1.5 }, MID: 0.62, FAR_DROP: 24, MID_WL: 250, MID_UP: 30, GROUND_LINE: 30, GROUND_LIP: 150,
    LIP_UP: { landscape: 8, portrait: 10, tall: 10 }, MOODS };
  // sun / moon: wanted x (fraction of the safe width) → snapped to the nearest fully visible pane; y = fraction of the pane
  // (top of the arch → pane bottom); size capped at 0.95 × the pane half-width. hi = high in the sky: avoid panes under the bubble.
  // dx = offset from the pane centre in pane half-widths (keeps it off the centre mullion)
  const SUN = { morning: { x: .2, y: .6, dx: -.45, size: 140, hi: 0 }, noon: { x: .62, y: .26, dx: .42, size: 150, hi: 1 },
    sunset: { x: .85, y: .66, dx: .4, size: 170, hi: 0 }, night: { x: .75, y: .26, dx: .42, size: 130, hi: 1 } };
  const MOON = { x: .75, y: .26, dx: .42, size: 120, hi: 1 };
  const STARS = { density: 1 / 1900, max: 260, r: [0.7, 2.1], twinkle: 0.35 };
  const CLOUDS = { morning: { alpha: .85, tint: 'rgba(255,214,226,0.35)' }, noon: { alpha: .95, tint: null },
    sunset: { alpha: .85, tint: 'rgba(255,190,170,0.42)' }, night: { alpha: .3, tint: 'rgba(84,94,160,0.62)' } };
  // Pudi: 300×300 frames, feet anchor (150, 292); visible body y 7…295 (chef's hat included) (docs/art/pudi_bbox.json)
  const PUDI = { w: 300, h: 300, ax: 150, ay: 292, body: 288 };
  const HOG = { w: 160, h: 120, ax: 80, ay: 116 };
  const BIRD = { w: 120, h: 100, ax: 60, ay: 96 };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const CA = () => PB.DrumArt;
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
    const cw = W - ins.left - ins.right;
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
    const kf = ENV.FAR[ok], km = ENV.MID * kp, kg = kp;   // far: its own scale per orientation (portrait: one big window)
    // the front counter: its lip just above the bottom safe edge; its back edge (campY) (LIP − LINE) × kg higher
    const lip = Math.round(H - ins.bottom - ENV.LIP_UP[ok]);
    const campY = Math.round(lip - (ENV.GROUND_LIP - ENV.GROUND_LINE) * kg);
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W / 2 - (portrait ? 300 : 600) * kf), y: Math.round(campY + ENV.FAR_DROP * kf - 720 * kf) };   // portrait: one window centred
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(W / 2 - 600 * km), y: Math.round(campY - (ENV.MID_UP + ENV.MID_WL) * km) };
    mid.wl = Math.round(mid.y + ENV.MID_WL * km);
    const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W / 2 - 600 * kg), y: campY - ENV.GROUND_LINE * kg, lip };
    ground.fillY = ground.y + 258 * kg;
    // the window panes on screen (every far tile that shows); full = not cut by a screen / safe-area side
    const panes = [];
    for (const tx of tileXs(far.x0, far.w, W)) for (const p of PANES) {
      const cx = tx + p.cx * kf, r = p.r * kf, spring = far.y + p.spring * kf, bot = far.y + p.bot * kf;
      if (cx + r <= 0 || cx - r >= W) continue;
      panes.push({ cx, r, spring, top: spring - r, bot, full: cx - r >= ins.left - 2 && cx + r <= W - ins.right + 2 });
    }
    const skyY0 = panes.length ? Math.min(...panes.map(p => p.top)) : far.y, skyY1 = panes.length ? Math.max(...panes.map(p => p.bot)) : far.y;
    // sun / moon snapped into the nearest fully visible pane (high ones avoid the speech bubble in landscape)
    const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
    const pick = s => {
      const want = ins.left + s.x * cw; let best = null, bd = Infinity;
      for (const p of panes) {
        const d = Math.abs(p.cx - want) + (p.full ? 0 : 1e5) + (s.hi && !portrait && p.cx - p.r < bx ? 5e4 : 0);
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) return { x: ins.left + s.x * cw, y: far.y + 300 * kf, size: s.size, pane: -1 };
      return { x: best.cx + s.dx * best.r, y: best.top + s.y * (best.bot - best.top), size: Math.min(s.size, 0.95 * best.r), pane: panes.indexOf(best) };
    };
    const sun = {};
    for (const m of ENV.MOODS) sun[m] = pick(SUN[m]);
    const moon = pick(MOON);
    const stars = { y0: skyY0, y1: skyY1, n: Math.min(STARS.max, Math.round(W * skyY1 * STARS.density)) };
    const clouds = { y0: skyY0 + 40 * kf, y1: skyY0 + 170 * kf, s: 0.5 * kp };
    const sea = { y0: skyY1, y1: campY, shore: campY };      // no sea: kept for old readers (done-scene rainbow, weather bands)
    return { portrait, tall, campY, streetY: campY, sandY: campY, kp, far, mid, ground, panes, wallTop: far.y, skyY0, skyY1, sea, lake: sea,
      hillTop: skyY0, sun, moon, stars, clouds, clock: [], volcano: [], starsY1: skyY1 };
  }
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this.gallery = []; this._galleryT = 0; this._stars = null; this._cloudC = {};
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      PB.Assets.dropExact();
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
      // our own star field (weather.stars may be absent): deterministic per size
      let s = 12345; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const n = this._env.stars.n, y1 = this._env.stars.y1;
      this._stars = Array.from({ length: n }, () => ({ x: R() * this.W, y: R() * y1, r: lerp(STARS.r[0], STARS.r[1], R() * R()), tw: R() < STARS.twinkle ? R() * TAU : -1 }));
      return this._env;
    }
    _tile(layer, m) {
      const E = this._env, Ly = E[layer];
      return PB.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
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
      // night-ness for the drums' warm rim light: sunset 0.35, night 1 (crossfaded with the light level)
      this._night = 0;   // no night on the ice: rain only dims the backdrop (weather tint), never the drums
      this._wind = clamp(amb.wind || 0, 0, 1);
      this._envFor(this._L);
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

    /* ---------- backdrop: wall fill → [clip to the window panes: sky → stars → sun / moon → clouds] → far → mid → ground (+ fill);
     * moods crossfade (env / envFrom / envMix); the weather tint over everything last ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : 'morning', from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1), fading = from !== to && mix < 1;
      const both = (fn) => { if (fading) { fn(from, 1); fn(to, mix); } else fn(to, 1); };
      // 1. the plaster wall over the whole screen (a little darker toward the top, the far tile's plaster from its top down)
      both((m, al) => {
        if (al <= 0.01) return;
        const c = WALL[m] || WALL.morning, y1 = E.far.y;
        if (y1 > 24) { const gr = g.createLinearGradient(0, 0, 0, y1); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g.fillStyle = gr; }
        else g.fillStyle = c[1];
        g.globalAlpha = al; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      });
      // 2. the view through the windows: clip to the panes (arched glass), then sky, stars, sun / moon, clouds
      const panes = E.panes || [];
      if (panes.length) {
        g.save(); g.beginPath();
        for (const p of panes) { g.moveTo(p.cx - p.r, p.bot); g.lineTo(p.cx - p.r, p.spring); g.arc(p.cx, p.spring, p.r, Math.PI, 0); g.lineTo(p.cx + p.r, p.bot); g.closePath(); }
        g.clip();
        const y0 = E.skyY0, y1 = Math.max(E.skyY1, y0 + 1);
        both((m, al) => {
          if (al <= 0.01) return;
          const gr = g.createLinearGradient(0, y0, 0, y1);
          for (const [o, c] of SKY[m] || SKY.morning) gr.addColorStop(o, c);
          g.globalAlpha = al; g.fillStyle = gr; g.fillRect(0, y0 - 2, W, y1 - y0 + 4); g.globalAlpha = 1;
        });
        const nightF = lerp(from === 'night' ? 1 : 0, to === 'night' ? 1 : 0, fading ? mix : 1);
        // stars (weather starsA, else the night-ness)
        const sA = clamp(Math.max(amb.starsA || 0, nightF), 0, 1);
        if (sA > 0.02 && this._stars) {
          g.fillStyle = '#FFF8E6';
          for (const s of this._stars) {
            if (s.y < y0 - 4) continue;
            const tw = s.tw >= 0 ? 0.55 + 0.45 * Math.sin(this.time * 2.2 + s.tw) : 1;
            g.globalAlpha = sA * tw * 0.9; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill();
            if (s.r > 1.9 && tw > 0.9) { g.globalAlpha = sA * 0.7; this._sprite('pstar', s.x, s.y, 14, 0, 1); }
          }
          g.globalAlpha = 1;
        }
        // the sun glides between the moods' panes (always snapped inside a visible pane by envLayout); the moon at night
        const sunA = clamp(Math.min(amb.sunA == null ? 1 : amb.sunA, 1 - nightF), 0, 1);
        const s1 = E.sun[to] || E.sun.morning, s0 = fading ? (E.sun[from] || s1) : s1;
        const sp = { x: lerp(s0.x, s1.x, mix), y: lerp(s0.y, s1.y, mix), size: lerp(s0.size, s1.size, mix) };
        if (sunA > 0.02) {
          const warm = to === 'sunset' ? '255,196,140' : to === 'morning' ? '255,226,190' : '255,248,220';
          const glow = g.createRadialGradient(sp.x, sp.y, sp.size * 0.2, sp.x, sp.y, sp.size * 1.3);
          glow.addColorStop(0, `rgba(${warm},${0.45 * sunA})`); glow.addColorStop(1, `rgba(${warm},0)`);
          g.fillStyle = glow; g.beginPath(); g.arc(sp.x, sp.y, sp.size * 1.3, 0, TAU); g.fill();
          g.globalAlpha = sunA; this._img('sun', sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size); g.globalAlpha = 1;
        }
        const moonA = clamp(Math.max(amb.moonA || 0, nightF), 0, 1);
        if (moonA > 0.02) { const m = E.moon; g.globalAlpha = moonA; this._img('moon', m.x - m.size / 2, m.y - m.size / 2, m.size, m.size); g.globalAlpha = 1; }
        // clouds: white art tinted per mood (offscreen, source-atop); only seen through the glass
        const cs = E.clouds.s / 0.6, CT = CLOUDS[to] || CLOUDS.noon;
        for (const c of weather.clouds || []) {
          if (!(c.alpha > 0.01)) continue;
          const w = 300 * (c.s || 0.6) * cs, h = 140 * (c.s || 0.6) * cs;
          const spr = this._cloud(c.type || 'cloud_a', to, w, h);
          g.save(); g.globalAlpha = c.alpha * (CT.alpha || 1); g.translate(c.x, c.y); if (c.flipX) g.scale(-1, 1);
          if (spr) g.drawImage(spr, -w / 2, -h / 2, w, h);
          g.restore();
        }
        g.restore();
      }
      // 3. the kitchen layers: far wall (panes transparent) → back counter → front counter (+ its panel colour below)
      const layer = l => {
        const Ly = E[l];
        both((m, al) => {
          if (al <= 0.01) return;
          const t = this._tile(l, m); if (!t) return;
          g.globalAlpha = al;
          for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(t, x, Ly.y, Ly.w + 0.5, Ly.h);
          if (l === 'ground' && Ly.fillY < H) { g.fillStyle = GROUND_BOTTOM[m]; g.fillRect(0, Ly.fillY - 0.5, W, H - Ly.fillY + 0.5); }
          g.globalAlpha = 1;
        });
      };
      layer('far'); layer('mid'); layer('ground');
      if (amb.tint) { g.fillStyle = typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`; g.fillRect(0, 0, W, H); }
    }
    /** no sea in the bakery (kept as a no-op for old callers) */
    _sea() {}
    _cloud(name, mood, w, h) {
      const key = name + mood + Math.round(w);
      if (this._cloudC[key]) return this._cloudC[key];
      const base = PB.Assets.sprite(name, Math.max(w, h) * this.rs);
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
      if (C && L.cymbal) {
        const cy = w.cymbal || {};
        try { C.drawCymbal(g, L.cymbal, { tilt: ip(cy, 'tilt', a) || 0, ring: cy.ring || 0, night, t }); } catch (e) { /* skip */ }
      }
      this._pudi(w.pudi, L.pudi);
      if (!C) return;
      const lan = (w.lanterns || []).map(q => Object.assign({}, q, { lit: ip(q, 'lit', a), swing: ip(q, 'swing', a) }));
      if (L.garland) { try { C.drawGarland(g, L.garland, lan, { t, night, wind: this._wind }); } catch (e) { /* skip */ } }
      const drums = (w.drums || []).filter(c => c.state !== 'gone').slice().sort((p, q) => (p.padY - q.padY) || (p.padX - q.padX));
      for (const c of drums) {
        const po = this._potOpt(c, a); if (!po) continue;
        try { C.drawPot(g, po.x, po.y, po.w, Object.assign({ part: 'back' }, po.o)); } catch (e) { /* skip */ }
        if (!c.front) this._drum(c, a, c.clipY != null ? ip(c, 'clipY', a) : po.y + 0.11 * po.w);
        try { C.drawPot(g, po.x, po.y, po.w, Object.assign({ part: 'front' }, po.o)); } catch (e) { /* skip */ }
      }
      for (const c of drums) if (c.front) this._drum(c, a, null);
      const cd = w.card;
      if (cd) {
        const pop = ip(cd, 'pop', a);
        if (pop > 0.01) { try { C.drawCard(g, cd.x, cd.y, cd.n, { lit: cd.lit || 0, pop, flash: cd.flash || 0, size: cd.h || 140 }); } catch (e) { /* skip */ } }
      }
      for (const n of w.notes || []) {
        const x = ip(n, 'x', a), y = ip(n, 'y', a);
        try { C.drawNote(g, x, y, 34, { color: n.color, alpha: n.alpha == null ? 1 : n.alpha, rot: n.rot || 0 }); } catch (e) { /* skip */ }
      }
      this._lamb(w.lamb, a);
      this._bird(w.bird, a);
      for (const f of w.fireflies || []) { try { C.drawFirefly(g, ip(f, 'x', a), ip(f, 'y', a), f.r || 5, f.glow == null ? 1 : f.glow); } catch (e) { /* skip */ } }
      this._hintHand(w.hintHand, a);
    }
    _potOpt(c, a) {
      if (c.state === 'gone') return null;
      const cp = ip(c, 'cushionPop', a); if (!(cp > 0.01)) return null;
      const al = c.alpha == null ? 1 : clamp(ip(c, 'alpha', a), 0, 1);
      const padY = ip(c, 'padY', a) != null ? ip(c, 'padY', a) : c.padY;
      return { x: c.padX, y: padY, w: c.cushionW || this._L.cushion.w,
        o: { kind: c.potKind || 0, dent: Math.max(0, ip(c, 'dent', a) || 0), pop: cp, alpha: c.state === 'out' ? Math.min(al, clamp(cp, 0, 1)) : al,
          glow: c.potGlow || 0, sparkle: c.sparkle || 0, shelfW: c.shelfW || 0, t: this.time + (c.id || 0) * 0.7 } };
    }
    /** a peeker: clipped at its pot's front rim (clipY) unless it is leaping in front of everything (clipY null) */
    _drum(c, a, clipY) {
      const C = CA(); if (!C || c.state === 'gone') return;
      const pop = ip(c, 'pop', a); if (!(pop > 0)) return;
      const g = this.g, x = ip(c, 'x', a), y = ip(c, 'y', a);
      const cx = ip(c, 'cx', a) != null ? ip(c, 'cx', a) : x, cy = ip(c, 'cy', a) != null ? ip(c, 'cy', a) : y - c.size / 2;
      const alpha = c.alpha == null ? 1 : clamp(ip(c, 'alpha', a), 0, 1); if (alpha <= 0.01) return;
      if (clipY != null && y - c.size * 1.3 > clipY) return;   // fully inside the pot
      g.save();
      if (clipY != null) { g.beginPath(); g.rect(-50, -50, this.W + 100, clipY + 50); g.clip(); }
      g.globalAlpha *= alpha;
      g.translate(cx, cy); g.rotate(ip(c, 'spin', a) || 0); g.translate(x - cx, y - cy); g.rotate(ip(c, 'tilt', a) || 0);
      try {
        C.drawDrum(g, c.thing, c.size, { face: c.face || 'idle', look: c.look || 0, blink: c.blink || 0, glow: c.glow || 0, ring: c.ring || 0,
          dull: c.dull ? 1 : 0, sq: ip(c, 'sq', a) || 1, skin: ip(c, 'skin', a) || 0, skinPh: c.skinPh || 0, dim: c.dim || 0,
          count: c.count == null ? -1 : c.count, night: 0, pop,
          sing: c.thing && c.thing.kind === 'animal' && ((c.ring || 0) > 0.5 || c.face === 'boo') ? 1 : 0 });
      } catch (e) { /* skip */ }
      g.restore();
    }
    _pudiFrame(mood, blink) {
      let nm = 'pudi_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood || mood === 'talk')) nm = 'pudi_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'pudi_talk';
      return PB.Assets.has(nm) ? nm : 'pudi_idle';
    }
    /** Pudi at feet (x, y), visible height h */
    _pudi(b, box, opt = {}) {
      if (!box) return;
      b = b || {};
      const nm = opt.frame || this._pudiFrame(b.mood, b.blink);
      const hop = clamp(ip(b, 'hop', 1) || 0, 0, 1);
      const k = box.h / PUDI.body, bob = Math.sin(this.time * 2.3) * 2.5 - hop * 18;
      const st = 1 + hop * 0.05;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      g.fillStyle = `rgba(40,35,30,${0.22 - hop * 0.08})`; g.beginPath(); g.ellipse(6 * k, -2, box.h * 0.34 * (1 - hop * 0.2), box.h * 0.05, 0, 0, TAU); g.fill();
      g.translate(0, bob); g.scale(1 / Math.sqrt(st), st);
      this._img(nm, -PUDI.ax * k, -PUDI.ay * k, PUDI.w * k, PUDI.h * k);
      g.restore();
    }
    _lamb(h, a) {
      if (!h) return;
      const g = this.g, x = ip(h, 'x', a), y = h.y, size = this._L && (this._L.phone || this._L.tall) ? 160 : 136, k = size / HOG.w;
      if (!(x > -size && x < this.W + size)) return;
      const ball = clamp(ip(h, 'ball', a) || 0, 0, 1), walk = h.state === 'walk' || h.state === 'leave' ? Math.sin((h.step || 0) * TAU) : 0;
      g.save();
      g.fillStyle = 'rgba(40,35,30,0.18)'; g.beginPath(); g.ellipse(x, y + 1, size * 0.34, size * 0.05, 0, 0, TAU); g.fill();
      g.translate(x, y - Math.abs(walk) * 2 - (h.sniff || 0) * 2);
      if ((h.dir || 1) < 0) g.scale(-1, 1);
      if (ball > 0.5) {
        g.translate(0, -44 * k); g.rotate((ip(h, 'roll', a) || 0) * 0.35 * ((h.dir || 1) < 0 ? -1 : 1)); g.translate(0, 44 * k);
        this._img('hedgehog_ball', -HOG.ax * k, -HOG.ay * k, HOG.w * k, HOG.h * k);
      } else {
        g.rotate(walk * 0.05);
        this._img('hedgehog', -HOG.ax * k, -HOG.ay * k, HOG.w * k, HOG.h * k);
      }
      g.restore();
    }
    _bird(b, a) {
      if (!b) return;
      const g = this.g, x = ip(b, 'x', a), y = ip(b, 'y', a), size = this._L && (this._L.phone || this._L.tall) ? 104 : 90, k = size / BIRD.w;
      if (!(x > -size && x < this.W + size)) return;
      const nm = (b.sing || 0) > 0.2 && PB.Assets.has('sparrow_sing') ? 'sparrow_sing' : 'sparrow';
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

    /* ---------- a small row of pots (title): friends peek up and duck in turn ---------- */
    _miniRow(x0, x1, y, things, size, opt = {}) {
      const C = CA(); if (!C) return;
      const g = this.g, n = things.length, t = this.time;
      if (opt.lanterns) {
        const gl = { x0, x1, y: opt.garlandY != null ? opt.garlandY : y - size * 2.2, sag: 0 }, m = opt.lanterns.length;
        const lan = opt.lanterns.map((col, i) => ({ x: lerp(gl.x0, gl.x1, (i + 0.5) / m), y: gl.y, lit: col === undefined ? 0 : 1, color: col || null, swing: Math.sin(t * 1.4 + i) * 0.04, flash: 0 }));
        try { C.drawGarland(g, gl, lan, { t }); } catch (e) { /* skip */ }
      }
      const pw = size * 1.3;
      things.forEach((th, i) => {
        const px = x0 + (x1 - x0) * (i + 0.5) / n, py = y + (i % 2 ? -30 : 0);
        // each friend: up for 2.4 s, down 0.8 s, staggered; a springy pop
        const T = ((t + i * 1.07) % 3.2), up = T < 0.25 ? easeOutBack(T / 0.25) : T < 2.4 ? 1 + Math.sin(t * 2.2 + i) * 0.02 : T < 2.6 ? 1 - (T - 2.4) / 0.2 : 0;
        const bh = size, y0 = py + (1 - clamp(up, 0, 1.2)) * (0.84 * bh + 0.11 * pw + 6) + 0.16 * bh;
        const po = { kind: i % 4, dent: T < 0.3 ? 0.5 * (1 - T / 0.3) : 0, t: t + i, shelfW: pw * 1.15 };
        try { C.drawPot(g, px, py, pw, Object.assign({ part: 'back' }, po)); } catch (e) { /* skip */ }
        g.save(); g.beginPath(); g.rect(-50, -50, this.W + 100, py + 0.11 * pw + 50); g.clip(); g.translate(px, y0);
        try { C.drawDrum(g, th, size, { face: T < 0.7 ? 'boo' : 'idle', look: Math.sin(t * 0.9 + i * 2), blink: Math.sin(t * 1.7 + i * 3) > 0.97 ? 1 : 0, sq: T < 0.15 ? 1.1 : 1, sing: th.kind === 'animal' && T < 0.7 ? 1 : 0 }); } catch (e) { /* skip */ }
        g.restore();
        try { C.drawPot(g, px, py, pw, Object.assign({ part: 'front' }, po)); } catch (e) { /* skip */ }
      });
    }

    /* ---------- title: Pudi waving beside 3 pots whose friends peek up in turn ---------- */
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
      this._pudi({ blink }, { x: px, y: gy - 4, h: nh }, { frame: 'pudi_full_wave' });
      const beat = this.time * 1.6, cur = Math.floor(beat) % 3, ph = beat - Math.floor(beat);
      const things = [{ kind: 'drum', color: 'red' }, { kind: 'animal', animal: 'cat' }, { kind: 'shape', shape: 'star', color: 'yellow' }];
      let sz = portrait ? 104 : 100;
      if (portrait) {
        // QA visual P2-5: the pots' shelves stay clear of Pudi's chef hat, the peeking friends clear of the logo / ▶ / stars pill
        const hatTop = gy - 4 - nh, lb = o.boxes && o.boxes.logo ? o.boxes.logo.y + o.boxes.logo.h + 12 : 0;
        for (; sz > 72; sz -= 4) { by = hatTop - 16 - 1.08 * sz; if (!lb || by - 1.12 * sz >= lb) break; }
      }
      this._miniRow(x0, x1, by, things, sz, {
        lanterns: portrait || H < 760 ? null : ['red', 'yellow', undefined, undefined], garlandY: by - sz * 2.3 });
    }
    /* ---------- session done: Pudi dances under a string of every star lantern lit this session ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY, C = CA(), g = this.g;
      this._galleryT += o.dt || 0;
      const panel = o.boxes && o.boxes.done;
      if (C && L.cymbal) { try { C.drawCymbal(g, L.cymbal, { tilt: Math.sin(t * 6) * 0.08, ring: Math.max(0, Math.sin(t * 3)), night: this._night, t }); } catch (e) { /* skip */ } }
      this._pudi({ hop: Math.max(0, Math.sin(t * 5)) * 0.6 }, L.pudi, { frame: Math.sin(t * 3) > 0 ? 'pudi_dance' : 'pudi_cheer' });
      const cols = [];
      for (const s of this.gallery) for (const c of s.colors || []) cols.push(c || null);
      const list = cols.slice(-12); if (!list.length) list.push('red', 'yellow', 'blue');
      const x0 = (ins.left || 0) + 30, x1 = W - (ins.right || 0) - 30;
      const yTop = portrait ? (panel ? panel.y + panel.h + 70 : H * 0.55) : (ins.top || 0) + 60;
      const y = Math.min(yTop, gy - 330), n = list.length;
      const gl = { x0, x1, y, sag: 0 };
      const lan = list.map((col, i) => { const u = (i + 0.5) / n, T = this._galleryT - 0.4 - i * 0.18;
        return { x: lerp(x0, x1, u), y, lit: clamp(T / 0.6, 0, 1), color: col, swing: Math.sin(t * 1.6 + i) * 0.08, flash: T > 0 && T < 0.4 ? 1 - T / 0.4 : 0 }; });
      if (C) { try { C.drawGarland(g, gl, lan, { t, night: this._night }); } catch (e) { /* skip */ } }
      list.forEach((_, i) => { const T = this._galleryT - 0.4 - i * 0.18; if (T > 0 && T - (o.dt || 0) <= 0.02) this.burst('sparkles', lan[i].x, lan[i].y, { n: 6, color: lan[i].color }); });
      this._noteT = (this._noteT || 0) - (o.dt || 0);
      if (this._noteT <= 0) { this._noteT = 0.5; this.burst('sparkles', x0 + Math.random() * (x1 - x0), y + 60 + Math.random() * 80, { n: 5 }); }
    }
    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((PB.CONFIG && PB.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * (H > W ? 0.4 : 0.42);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(50,35,25,.28)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#D9B48A'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#9E7550'; g.stroke();
      g.fillStyle = '#FFF9EE'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#F0D6B4'; g.stroke();
      const I = PB.I18N, lang = this.lang;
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
      const colOf = c => (c && PB.PALETTE && PB.PALETTE[c]) ? PB.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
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
      const spr = PB.Assets.tinted ? PB.Assets.tinted(name, color, size * this.rs) : PB.Assets.sprite(name, size * this.rs);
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
      const spr = PB.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
      const spr = PB.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.pudiHit && w.pudiHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x, n.y, n.w, n.h); }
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
  Renderer.tileXs = tileXs;
  PB.Renderer = Renderer;
})(window.PB = window.PB || {});
