/* KB.Renderer (Miu's Kitchen Band) — draws the bakery kitchen and the pot band on one canvas (MECHANICS §3, DESIGN §K):
 * the plaster wall + the weather OUTSIDE seen through the arched window panes (clip: sky gradient, sun, clouds, the rainbow,
 * pane particles — raindrops / drips on the glass; moods sunny → breezy → rain → rainbow crossfading), the far wall (window
 * frames, curtains, sconces), the mid back counter (oven, jars, sink), the front wooden counter (tools/env_scenes.js
 * RECIPE), back particles (flour motes, glints, leaves), the frying pan on its stand, Miu the kitten baker (mood frames,
 * blink, talk flaps, hop), the cookie fairy lights, the wall shelves + pots, the recipe card, flying notes, surprises (chick,
 * robin, soap bubbles), the hint hand, front particles, fx and the chapter banner. Title: Miu waving a spoon beside 3 pots.
 * Session done: Miu dances under a string of every cookie light lit this session (a rainbow in the windows).
 * Logical coordinates (short side 720) × render scale rs = device pixels. */
(function (KB) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  // tools/env_scenes.js RECIPE tables (bakery kitchen; DESIGN §K.3). SKY = inside the window panes (pane top → pane bottom; the
  // weather's ambient skyTop / skyMid / skyBottom win when present — the same colours, crossfaded)
  const SKY = { sunny: [[0, '#8FD3F5'], [0.45, '#B9E5F9'], [1, '#E6F7FF']], breezy: [[0, '#A9C9E6'], [0.45, '#C9DDF0'], [1, '#EAF2FA']],
    rain: [[0, '#8C9DB4'], [0.45, '#AAB8CA'], [1, '#C9D4E2']], rainbow: [[0, '#9FD8F2'], [0.45, '#C8EAF8'], [1, '#F1FAFF']] };
  // the plaster wall behind / above the far tile: [screen top, the far tile's plaster colour (reached at the far tile top)]
  const WALL = { sunny: ['#E8D5B4', '#F5E5C5'], breezy: ['#E6D5B7', '#F3E5C7'], rain: ['#CFBDA0', '#DBCBAF'], rainbow: ['#E7D5B4', '#F4E5C5'] };
  const GROUND_BOTTOM = { sunny: '#EFE3CB', breezy: '#EEE3CD', rain: '#D6C9B5', rainbow: '#EFE3CC' };
  // window glass in far-tile coords (2 per 1200 tile): centre x, half width r (= arch radius), arch spring line, bottom; side = the
  // curtain side (window 0 left, window 1 right) — the sun sits in the other half of the pane
  const PANES = [{ cx: 300, r: 146, spring: 246, bot: 478, side: -1 }, { cx: 900, r: 146, spring: 246, bot: 478, side: 1 }];
  // far: scale per orientation, its bottom overlaps the counter by FAR_DROP tile px; mid: worktop MID_WL sits MID_UP tile px above the
  // counter's back edge, the sink at SINK_X; ground: back edge GROUND_LINE, front lip GROUND_LIP (tile px), the lip lands LIP_UP px
  // above the bottom safe edge and the counter top is TOP px deep on screen (landscape shallow: the shelves come down to 124 px
  // above the bottom edge). kp = 1 landscape, 1.15 portrait, 1.36 tall portrait (skill rule) scales the mid layer.
  const ENV = { FAR: { landscape: 0.85, portrait: 1.15, tall: 1.5 }, MID: 0.62, FAR_DROP: 24, MID_WL: 250, MID_UP: 30, GROUND_LINE: 30, GROUND_LIP: 150, SINK_X: 540,
    LIP_UP: { landscape: 8, portrait: 10, tall: 10 }, TOP: { landscape: 90, portrait: 138, tall: 163 }, MOODS };
  // sun: wanted x (fraction of the safe width) → snapped to the nearest fully visible pane; y = fraction of the pane (top of the
  // arch → pane bottom); size capped at 0.95 × the pane half-width; dx = offset from the pane centre in half-widths, away from
  // the curtain side; hi = high in the sky: avoid panes under the speech bubble (landscape)
  const SUN = { sunny: { x: .62, y: .28, dx: .42, size: 150, hi: 1 }, breezy: { x: .78, y: .26, dx: .42, size: 130, hi: 1 },
    rain: { x: .7, y: .3, dx: .42, size: 120, hi: 1 }, rainbow: { x: .86, y: .3, dx: .42, size: 140, hi: 1 } };
  // the rainbow behind the glass: centred between the two adjacent full panes nearest x (landscape; outer radius pair × pane
  // height), else on one pane (outer radius one × its half-width); its feet stand on the pane bottom (hidden by the town)
  const RAINBOW = { x: .6, pair: 0.95, one: 1.25 };
  // sunbeams slanting from each pane into the room (over the far / mid / ground layers): strength per mood, slant = dx per dy,
  // rgb colour; each pane gives two shafts (split by the centre mullion) fading from the pane middle to the counter top
  const BEAMS = { sunny: 0.28, breezy: 0.1, rain: 0, rainbow: 0.16, slant: 0.42, rgb: '255,246,214' };
  const CLOUDS = { sunny: { alpha: .95, tint: null }, breezy: { alpha: .9, tint: 'rgba(214,226,238,0.3)' },
    rain: { alpha: .95, tint: 'rgba(112,126,148,0.55)' }, rainbow: { alpha: .9, tint: 'rgba(255,238,246,0.2)' } };
  // Miu: 300×300 frames, feet anchor (150, 292); visible body y 43…295 (docs/art/miu_bbox.json)
  const MIU = { w: 300, h: 300, ax: 150, ay: 292, body: 264 };
  const CHICK = { w: 160, h: 120, ax: 80, ay: 116 };   // characters/chick*.svg: facing RIGHT, bottom anchor

  const BIRD = { w: 120, h: 100, ax: 60, ay: 96 };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const CA = () => KB.DrumArt;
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
    const kf = ENV.FAR[ok], km = ENV.MID * kp, kg = ENV.TOP[ok] / (ENV.GROUND_LIP - ENV.GROUND_LINE);   // far: one big window in portrait
    // the front counter: its lip just above the bottom safe edge; its back edge (campY) TOP px higher
    const lip = Math.round(H - ins.bottom - ENV.LIP_UP[ok]);
    const campY = Math.round(lip - ENV.TOP[ok]);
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
      panes.push({ cx, r, spring, top: spring - r, bot, side: p.side, full: cx - r >= ins.left - 2 && cx + r <= W - ins.right + 2 });
    }
    const skyY0 = panes.length ? Math.min(...panes.map(p => p.top)) : far.y, skyY1 = panes.length ? Math.max(...panes.map(p => p.bot)) : far.y;
    // the sun snapped into the nearest fully visible pane (high ones avoid the speech bubble in landscape), off the curtain side
    const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
    const pick = s => {
      const want = ins.left + s.x * cw; let best = null, bd = Infinity;
      for (const p of panes) {
        const d = Math.abs(p.cx - want) + (p.full ? 0 : 1e5) + (s.hi && !portrait && p.cx - p.r < bx ? 5e4 : 0);
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) return { x: ins.left + s.x * cw, y: far.y + 300 * kf, size: s.size, pane: -1 };
      return { x: best.cx - best.side * s.dx * best.r, y: best.top + s.y * (best.bot - best.top), size: Math.min(s.size, 0.95 * best.r), pane: panes.indexOf(best) };
    };
    const sun = {};
    for (const m of ENV.MOODS) sun[m] = pick(SUN[m]);
    // the rainbow (an arc of the 600×300 rainbow.svg: centre (300, 286), outer radius 262)
    const full = panes.filter(p => p.full);
    let rb = null, want = ins.left + RAINBOW.x * cw, bd = Infinity;
    if (!portrait) for (let i = 0; i + 1 < full.length; i++) {
      const a = full[i], b = full[i + 1], c = (a.cx + b.cx) / 2;
      if (Math.abs(c - want) < bd) { bd = Math.abs(c - want); rb = { cx: c, R: RAINBOW.pair * (a.bot - a.top), base: a.bot }; }
    }
    if (!rb) { const p = full.slice().sort((a, b) => Math.abs(a.cx - want) - Math.abs(b.cx - want))[0] || panes[0]; if (p) rb = { cx: p.cx, R: RAINBOW.one * p.r, base: p.bot }; }
    const rainbow = rb ? { x: rb.cx - 300 * rb.R / 262, y: rb.base - 286 * rb.R / 262, w: 600 * rb.R / 262, h: 300 * rb.R / 262 } : null;
    // the sink(s) on the back counter (soap bubbles rise from there in the rainbow chapter)
    const sinks = [];
    for (const tx of tileXs(mid.x0, mid.w, W)) { const x = tx + ENV.SINK_X * km; if (x > ins.left && x < W - ins.right) sinks.push({ x, y: mid.wl - 30 * km }); }
    // the wall sconces of the far tiles (art_env.js sconceAt at tile x 0 / 600 / 1200: shade + arm + plate y 210…340): the cookie
    // lights keep clear of them (world.setSconces; QA visual P3-7)
    const sconces = [];
    for (const tx of tileXs(far.x0, far.w, W)) for (const sx of [0, 600, 1200]) {
      const x = Math.round(tx + sx * kf);
      if (x > -40 * kf && x < W + 40 * kf && !sconces.some(q => Math.abs(q.x - x) < 2)) sconces.push({ x, hw: Math.round(34 * kf), y0: Math.round(far.y + 210 * kf), y1: Math.round(far.y + 340 * kf) });
    }
    const clouds = { y0: skyY0 + 40 * kf, y1: skyY0 + 170 * kf, s: 0.5 * kp };
    const sea = { y0: skyY1, y1: campY, shore: campY };      // no sea: kept for old readers (weather bands: setShore / setSea)
    return { portrait, tall, campY, streetY: campY, sandY: campY, kp, far, mid, ground, panes, wallTop: far.y, skyY0, skyY1, sea, lake: sea,
      counter: { top: campY, lip }, sinks, sconces, rainbow, hillTop: skyY0, sun, clouds, stars: { y0: skyY0, y1: skyY1, n: 0 }, clock: [], volcano: [], starsY1: skyY1 };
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
      KB.Assets.dropExact();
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
      return KB.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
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
      this._night = 0;   // no night in the kitchen: rain only dims the room art (mood tiles + half the weather tint), never the pots
      this._wind = clamp(amb.wind || 0, 0, 1);
      this._envFor(this._L);
      // the soap bubbles rise from the sink the child can see (QA visual P3-9): the right-most sink on screen
      if (typeof world.setSink === 'function') {
        const sk = (this._env.sinks || []).filter(q => q.x > 40 && q.x < this.W - 40).sort((p, q) => q.x - p.x)[0];
        world.setSink(sk ? sk.x : NaN, sk ? sk.y : NaN);
      }
      if (typeof world.setSconces === 'function') world.setSconces(this._env.sconces);   // cookie lights off the sconces (P3-7)
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      // the done scene shows a rainbow in the windows (fades in) unless the weather already shows one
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

    /* ---------- backdrop: wall fill → [clip to the window panes: sky → sun → clouds → rainbow → pane particles (rain on the
     * glass)] → far (frames, curtains) → mid (back counter) → ground (front counter + fill); moods crossfade (env / envFrom /
     * envMix); the weather tint: full on the view outside, half on the room ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : (MOODS.includes(amb.mood) ? amb.mood : 'sunny'), from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1), fading = from !== to && mix < 1;
      const both = (fn) => { if (fading) { fn(from, 1); fn(to, mix); } else fn(to, 1); };
      const tint = amb.tint ? (typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`) : null;
      // 1. the plaster wall over the whole screen (a little darker toward the top, the far tile's plaster from its top down)
      both((m, al) => {
        if (al <= 0.01) return;
        const c = WALL[m] || WALL.sunny, y1 = E.far.y;
        if (y1 > 24) { const gr = g.createLinearGradient(0, 0, 0, y1); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g.fillStyle = gr; }
        else g.fillStyle = c[1];
        g.globalAlpha = al; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      });
      // 2. the weather outside: clip to the panes (arched glass), then sky, sun, clouds, rainbow, raindrops on the glass
      const panes = E.panes || [];
      if (panes.length) {
        g.save(); g.beginPath();
        for (const p of panes) { g.moveTo(p.cx - p.r, p.bot); g.lineTo(p.cx - p.r, p.spring); g.arc(p.cx, p.spring, p.r, Math.PI, 0); g.lineTo(p.cx + p.r, p.bot); g.closePath(); }
        g.clip();
        const y0 = E.skyY0, y1 = Math.max(E.skyY1, y0 + 1);
        if (amb.skyTop) {   // the weather's crossfaded sky colours
          const gr = g.createLinearGradient(0, y0, 0, y1);
          gr.addColorStop(0, amb.skyTop); if (amb.skyMid) gr.addColorStop(0.45, amb.skyMid); gr.addColorStop(1, amb.skyBottom || amb.skyTop);
          g.fillStyle = gr; g.fillRect(0, y0 - 2, W, y1 - y0 + 4);
        } else both((m, al) => {
          if (al <= 0.01) return;
          const gr = g.createLinearGradient(0, y0, 0, y1);
          for (const [o, c] of SKY[m] || SKY.sunny) gr.addColorStop(o, c);
          g.globalAlpha = al; g.fillStyle = gr; g.fillRect(0, y0 - 2, W, y1 - y0 + 4); g.globalAlpha = 1;
        });
        // the sun glides between the moods' panes (always snapped inside a visible pane by envLayout); dim in the rain
        const sunA = clamp(amb.sunA == null ? 1 : amb.sunA, 0, 1);
        const s1 = E.sun[to] || E.sun.sunny, s0 = fading ? (E.sun[from] || s1) : s1;
        const sp = { x: lerp(s0.x, s1.x, mix), y: lerp(s0.y, s1.y, mix), size: lerp(s0.size, s1.size, mix) };
        if (sunA > 0.02) {
          const warm = to === 'rain' ? '236,240,248' : '255,248,220';
          const glow = g.createRadialGradient(sp.x, sp.y, sp.size * 0.2, sp.x, sp.y, sp.size * 1.3);
          glow.addColorStop(0, `rgba(${warm},${0.45 * sunA})`); glow.addColorStop(1, `rgba(${warm},0)`);
          g.fillStyle = glow; g.beginPath(); g.arc(sp.x, sp.y, sp.size * 1.3, 0, TAU); g.fill();
          g.globalAlpha = sunA; this._img('sun', sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size); g.globalAlpha = 1;
        }
        // clouds: white art tinted per mood (offscreen, source-atop); only seen through the glass
        const cs = E.clouds.s / 0.6, CT = CLOUDS[to] || CLOUDS.sunny;
        for (const c of weather.clouds || []) {
          if (!(c.alpha > 0.01)) continue;
          const w = 300 * (c.s || 0.6) * cs, h = 140 * (c.s || 0.6) * cs;
          const spr = this._cloud(c.type || 'cloud_a', to, w, h);
          g.save(); g.globalAlpha = c.alpha * (CT.alpha || 1); g.translate(c.x, c.y); if (c.flipX) g.scale(-1, 1);
          if (spr) g.drawImage(spr, -w / 2, -h / 2, w, h);
          g.restore();
        }
        // the rainbow after the rain (weather ambient.rainbowA) or on the done screen
        const rbA = clamp(Math.max(amb.rainbowA || 0, this._doneRb || 0), 0, 1), R = E.rainbow;
        if (rbA > 0.02 && R) { g.globalAlpha = rbA * 0.85; this._img('rainbow', R.x, R.y, R.w, R.h); g.globalAlpha = 1; }
        if (tint) { g.fillStyle = tint; g.fillRect(0, y0 - 2, W, y1 - y0 + 4); }
        // raindrops / drips on the glass (weather particles flagged p.pane)
        this._particles(weather.particles, null, true);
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
      // 4. sunbeams from the windows (pane middle → counter top), two shafts per pane
      both((m, al) => {
        const A = (BEAMS[m] || 0) * al * clamp(amb.sunA == null ? 1 : amb.sunA, 0, 1); if (A <= 0.005) return;
        for (const p of panes) {
          const ya = p.spring, yb = E.campY, sx = BEAMS.slant * (yb - ya), gap = 0.06 * p.r;
          const gr = g.createLinearGradient(0, ya, 0, yb);
          gr.addColorStop(0, `rgba(${BEAMS.rgb},0)`); gr.addColorStop(0.35, `rgba(${BEAMS.rgb},${A})`); gr.addColorStop(1, `rgba(${BEAMS.rgb},${A * 0.25})`);
          g.fillStyle = gr;
          for (const [x0, x1] of [[p.cx - p.r, p.cx - gap], [p.cx + gap, p.cx + p.r]]) {
            g.beginPath(); g.moveTo(x0, ya); g.lineTo(x1, ya); g.lineTo(x1 + sx, yb); g.lineTo(x0 + sx, yb); g.closePath(); g.fill();
          }
        }
      });
      if (tint) { g.save(); g.globalAlpha = 0.5; g.fillStyle = tint; g.fillRect(0, 0, W, H); g.restore(); }
    }
    /** no sea in the kitchen (kept as a no-op for old callers) */
    _sea() {}
    _cloud(name, mood, w, h) {
      const key = name + mood + Math.round(w);
      if (this._cloudC[key]) return this._cloudC[key];
      const base = KB.Assets.sprite(name, Math.max(w, h) * this.rs);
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
      this._miu(w.miu, L.miu);
      if (!C) return;
      const lan = (w.lanterns || []).map(q => Object.assign({}, q, { lit: ip(q, 'lit', a), swing: ip(q, 'swing', a) }));
      // bigger cookie lights on phones / tall screens (≈ 37 CSS px on an iPhone; QA visual P2-3); they still clear noteRoom
      if (L.garland) { try { C.drawGarland(g, L.garland, lan, { t, night, wind: this._wind, r: L.phone || L.tall ? 34 : 26 }); } catch (e) { /* skip */ } }
      const drums = w.drums || [];
      for (const c of drums) this._cushion(c, a, night);
      for (const c of drums) this._drum(c, a, night);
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
      for (const f of w.fireflies || []) { try { C.drawFirefly(g, ip(f, 'x', a), ip(f, 'y', a), f.r || 5, f.glow == null ? 1 : f.glow, f.tapped ? 1 : 0); } catch (e) { /* skip */ } }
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
    _miuFrame(mood, blink) {
      let nm = 'miu_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood || mood === 'talk')) nm = 'miu_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'miu_talk';
      return KB.Assets.has(nm) ? nm : 'miu_idle';
    }
    /** Miu at feet (x, y), visible height h */
    _miu(b, box, opt = {}) {
      if (!box) return;
      b = b || {};
      const nm = opt.frame || this._miuFrame(b.mood, b.blink);
      const hop = clamp(ip(b, 'hop', 1) || 0, 0, 1);
      const k = box.h / MIU.body, bob = Math.sin(this.time * 2.3) * 2.5 - hop * 18;
      const st = 1 + hop * 0.05;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      g.fillStyle = `rgba(40,35,30,${0.22 - hop * 0.08})`; g.beginPath(); g.ellipse(6 * k, -2, box.h * 0.34 * (1 - hop * 0.2), box.h * 0.05, 0, 0, TAU); g.fill();
      g.translate(0, bob); g.scale(1 / Math.sqrt(st), st);
      this._img(nm, -MIU.ax * k, -MIU.ay * k, MIU.w * k, MIU.h * k);
      g.restore();
    }
    /** the fluffy chick hopping along the counter (internal name lamb); tapped (state 'ball'): flaps its wings with little hops */
    _lamb(h, a) {
      if (!h) return;
      const g = this.g, x = ip(h, 'x', a), y = h.y, size = this._L && (this._L.phone || this._L.tall) ? 160 : 136, k = size / CHICK.w;
      if (!(x > -size && x < this.W + size)) return;
      const flap = clamp(ip(h, 'ball', a) || 0, 0, 1) > 0.5 || h.state === 'ball', walk = h.state === 'walk' || h.state === 'leave' ? Math.sin((h.step || 0) * TAU) : 0;
      const hop = flap ? Math.abs(Math.sin(this.time * 9)) * 12 * k : Math.abs(walk) * 5 * k;   // a hop-hop walk; happy hops when tapped
      g.save();
      g.fillStyle = `rgba(40,35,30,${0.18 - hop * 0.004})`; g.beginPath(); g.ellipse(x, y + 1, size * 0.3 * (1 - hop * 0.008), size * 0.045, 0, 0, TAU); g.fill();
      g.translate(x, y - hop - (h.sniff || 0) * 2);
      if ((h.dir || 1) < 0) g.scale(-1, 1);
      if (!flap) g.rotate(walk * 0.05);
      const nm = flap && KB.Assets.has('chick_flap') && Math.sin(this.time * 18) > -0.3 ? 'chick_flap' : 'chick';
      this._img(nm, -CHICK.ax * k, -CHICK.ay * k, CHICK.w * k, CHICK.h * k);
      g.restore();
    }
    _bird(b, a) {
      if (!b) return;
      const g = this.g, x = ip(b, 'x', a), y = ip(b, 'y', a), size = this._L && (this._L.phone || this._L.tall) ? 104 : 90, k = size / BIRD.w;
      if (!(x > -size && x < this.W + size)) return;
      const nm = (b.sing || 0) > 0.2 && KB.Assets.has('robin_sing') ? 'robin_sing' : 'robin';   // characters/robin*.svg: facing LEFT, feet anchor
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

    /* ---------- title: Miu waving with a stick beside 3 cloud drums ---------- */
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
      this._miu({ blink }, { x: px, y: gy - 4, h: nh }, { frame: 'miu_full_wave' });
      const beat = this.time * 1.6, cur = Math.floor(beat) % 3, ph = beat - Math.floor(beat);
      const things = [{ kind: 'drum', color: 'red' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'drum', color: 'blue' }];
      const sz = portrait ? 104 : 100;
      if (portrait) {   // the pot row stays below the star / age pill (QA visual P2-1); pushed down → it moves right of Miu
        const pb = this._domBottom('.title-info');
        if (pb != null) {
          const want = pb + 16 + 26 + 0.95 * sz + 20;   // pill bottom + gap + the raised middle pot + its lid + the hop
          if (want > by) { by = Math.min(want, gy - 0.3 * nh); x0 = Math.max(x0, px + nh * 0.42); }
        }
      }
      this._miniRow(x0, x1, by, things, sz, { hit: i => (i === cur ? ph : 0), ring: i => (i === cur ? Math.max(0, 1 - ph * 1.3) : 0),
        lanterns: portrait || H < 760 ? null : ['red', 'yellow', undefined, undefined], garlandY: by - sz * 2.3 });
    }
    /* ---------- session done: Miu dances under a string of every star lantern lit this session ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY, C = CA(), g = this.g;
      this._galleryT += o.dt || 0;
      const panel = o.boxes && o.boxes.done;
      // (the rainbow in the windows: _backdrop, this._doneRb)
      if (C && L.cymbal) { try { C.drawCymbal(g, L.cymbal, { tilt: Math.sin(t * 6) * 0.08, ring: Math.max(0, Math.sin(t * 3)), night: this._night, t }); } catch (e) { /* skip */ } }
      this._miu({ hop: Math.max(0, Math.sin(t * 5)) * 0.6 }, L.miu, { frame: Math.sin(t * 3) > 0 ? 'miu_dance' : 'miu_cheer' });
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
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((KB.CONFIG && KB.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * (H > W ? 0.4 : 0.42);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(50,35,25,.28)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#D9B48A'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#9E7550'; g.stroke();
      g.fillStyle = '#FFF9EE'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#F0D6B4'; g.stroke();
      const I = KB.I18N, lang = this.lang;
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
      const colOf = c => (c && KB.PALETTE && KB.PALETTE[c]) ? KB.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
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
      const spr = KB.Assets.tinted ? KB.Assets.tinted(name, color, size * this.rs) : KB.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    /** weather particles of one layer ('back' | 'front'); pane = true: only those flagged p.pane (rain on the glass: drawn inside
     *  the window clip by _backdrop, never in the room) */
    _particles(list, layer, pane) {
      if (!list) return;
      for (const p of list) {
        if (!!p.pane !== !!pane || (!pane && (p.layer || 'back') !== layer) || !(p.alpha > 0.01)) continue;
        const nm = (p.sprite || p.type) === 'star' ? 'pstar' : (p.sprite || p.type);
        const tint = p.color && TINTABLE[nm] ? p.color : null;
        if (tint) this._tinted(nm, tint, p.x, p.y, p.size, p.rot || 0, p.alpha);
        else this._sprite(nm, p.x, p.y, p.size, p.rot || 0, p.alpha, null, p.flipX);
      }
    }
    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = KB.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
      const spr = KB.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.miuHit && w.miuHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x, n.y, n.w, n.h); }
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
  KB.Renderer = Renderer;
})(window.KB = window.KB || {});
