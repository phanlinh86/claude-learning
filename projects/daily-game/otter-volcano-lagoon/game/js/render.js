/* VL.Renderer — mobile-first top-down renderer for Kiko's Volcano Lagoon. The canvas fills the screen in portrait and
 * landscape (logical VW×VH, see computeView); world coordinates = logical canvas coordinates. The playable arena is the
 * canvas minus safe-area insets, the HUD band and a shore border; the world is told about it with setArena().
 * The static background (tiled water + rotated shore strips + decor + Old Puff the volcano + tint) is pre-rendered ONCE per
 * weather level and size into a device-pixel canvas and blitted pixel-exact. On top: sun shimmer, the windsock, stars on the
 * water, the parade, Kiko swimming (with her colour flower), weather particles, juicy effects and the HUD. */
(function (VL) {
  'use strict';
  // island palette per weather level: color = accent, dark = deep water behind everything, sand = fallback water colour,
  // wash = depth tint baked into the background (winter darker/bluer), edge = vignette at the arena edges, caus = caustic strength
  const BIOME_INFO = [
    { name: 'Sunny Beach', color: '#ffd23f', dark: '#7a5a2e', sand: '#42c9cd', wash: 'rgba(255,225,140,0.04)', edge: 'rgba(8,60,70,0.22)', caus: 0.07, hint: 'Gather the stars that match your flower!' },
    { name: 'Rainy Lagoon', color: '#9cc6cc', dark: '#262d36', sand: '#4b8790', wash: 'rgba(40,60,85,0.10)', edge: 'rgba(8,18,36,0.38)', caus: 0.03, hint: "Don't bump into your own parade!" },
    { name: 'Windy Cove', color: '#7fe0c4', dark: '#4e4a40', sand: '#2c9c86', wash: 'rgba(40,120,100,0.04)', edge: 'rgba(8,40,36,0.30)', caus: 0.03, hint: 'Whoosh! The wind gives Kiko a push.' },
    { name: 'Snowy Hot Spring', color: '#d6f0ff', dark: '#1b1d22', sand: '#2a7c80', wash: 'rgba(30,60,110,0.12)', edge: 'rgba(6,14,40,0.45)', caus: 0.025, hint: 'Dive under your parade to slip free!' }
  ];
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const STAR_COLORS = ['#ff6f9a', '#ffd23f', '#b48cff', '#8fe05a'];   // coral pink (dots), sunny yellow (stripes), lavender (ring), lime (tip caps)
  const STAR_DARK = ['#9a1f4c', '#8f5a00', '#4c2a9c', '#2f6e17'];
  const STAR_NAMES = ['pink', 'yellow', 'purple', 'green'];
  const GOLD = '#ffd23f';
  const HERO = 64, HERO_CX = 50 / 100 * HERO, HERO_CY = 52 / 100 * HERO, STAR = 34, STAR_G = 36;
  const CRUISE = 3;             // px Kiko floats above her reflection/shadow on the water
  const FLOWER = { cx: 49 / 100 * HERO, cy: 27 / 100 * HERO, s: 28 / 100 * HERO };   // flower anchor in the 100×100 otter box
  const HUD_H = 64, BORDER = 28, TILE = 384;

  /* Tileable caustic light pattern: bright where two Voronoi cells meet (the classic pool-floor network). */
  function makeCaustics(n, seed) {
    const c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data;
    let sd = seed || 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const P = []; for (let i = 0; i < 11; i++) P.push([rnd(), rnd()]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n; let d1 = 9, d2 = 9;
      for (const [px, py] of P) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const dx = px + ox - u, dy = py + oy - v, dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
      }
      const k = Math.pow(clamp(1 - (d2 - d1) * 11, 0, 1), 2.4), i = (y * n + x) * 4;
      d[i] = 255; d[i + 1] = 255; d[i + 2] = 236; d[i + 3] = Math.round(k * 255);
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function radial(size, stops) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, col] of stops) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return c;
  }
  /* chunky 5-armed sea star path (fallback when the SVG is not there, also used for the HUD count) */
  function starPath(g, x, y, r, rot) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.5 : r;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.closePath();
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.world = null; this.weather = null;
      this.fx = []; this.texts = [];
      this.time = 0; this.shake = 0; this.flash = 0; this.redFlash = 0; this.goldFlash = 0;
      this.vis = { cur: 0, prev: 0, t: 1 };
      this.banner = null; this.pointer = null;
      this.VW = 960; this.VH = 540; this.ins = { top: 0, right: 0, bottom: 0, left: 0 };
      this._bg = new Map();
      this._sortBuf = [];
      this._tints = new Map();             // tinted copies of white sprites (flower, smoke) per colour + scale
      this._flowerPop = 0; this._badgePop = 0;
      this._socks = []; this._volc = null;
      this._hv = { fx: 1, tilt: 0 };       // Kiko's smoothed facing (scale x, passes through 0 when she turns round) and body tilt
      this._hide = new Map();              // golden-star id → renderer time it started to burrow
      this._bubT = 0; this._sparkT = 0;
      this.debug = /[?&]debug=1/.test(location.search);
      const mp = /[?&]maxpx=([\d.]+)/.exec(location.search); this.maxPx = mp ? +mp[1] : 0;
      this.resize();
    }

    /* Logical canvas size by aspect (education-game rule): landscape ≥ 16:9 → 540 tall, up to 1280 wide;
     * other landscape → 960 wide, up to 960 tall; portrait → 560 wide (720 on tablets), up to 1600 tall.
     * Beyond the clamps the canvas letter-boxes. insets = safe-area insets in CSS px (from #safeProbe). */
    static computeView(vw, vh, insetsCss) {
      const ar = vw / Math.max(1, vh);
      let VW, VH;
      if (ar >= 16 / 9) { VH = 540; VW = Math.min(1280, Math.round(540 * ar)); }
      else if (ar >= 1) { VW = 960; VH = Math.min(960, Math.round(960 / ar)); }
      else { VW = ar >= 0.6 ? 720 : 560; VH = Math.min(1600, Math.round(VW / ar)); }
      const s = Math.min(vw / VW, vh / VH), cssW = VW * s, cssH = VH * s, left = (vw - cssW) / 2, top = (vh - cssH) / 2;
      const sa = insetsCss || { top: 0, right: 0, bottom: 0, left: 0 };
      const ins = { top: Math.max(0, sa.top - top) / s, right: Math.max(0, sa.right - left) / s, bottom: Math.max(0, sa.bottom - top) / s, left: Math.max(0, sa.left - left) / s };
      return { VW, VH, s, cssW, cssH, left, top, ins };
    }

    resize(insetsCss) {
      if (insetsCss) this._insCss = insetsCss;
      const v = Renderer.computeView(window.innerWidth, window.innerHeight, this._insCss);
      Object.assign(this, { VW: v.VW, VH: v.VH, ins: v.ins, cssScale: v.s });
      const c = this.canvas;
      c.style.width = v.cssW + 'px'; c.style.height = v.cssH + 'px'; c.style.left = v.left + 'px'; c.style.top = v.top + 'px';
      const dpr = window.devicePixelRatio || 1, touch = !!(VL.Game && VL.Game.isTouch);
      let px = v.s * dpr;
      const cap = touch ? 3.2e6 : 1920 * 1080;
      if (v.VW * v.VH * px * px > cap) px = Math.sqrt(cap / (v.VW * v.VH));
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = Math.max(0.5, px);
      c.width = Math.round(v.VW * this.px); c.height = Math.round(v.VH * this.px);
      this._bg.clear();
      const S = v.s, I = v.ins;
      // arena: whole canvas minus safe areas, HUD band and the shore border
      const hudH = S < 0.75 ? 80 : HUD_H;   // phones: the HUD is drawn bigger, so the band is taller
      this._hudK = clamp(0.8 / S, 1, 1.6);   // HUD scale so hearts / counters stay ≥ ~20 CSS px on phones
      const ar = { x0: Math.round(I.left + BORDER), y0: Math.round(I.top + hudH + 12), x1: Math.round(v.VW - I.right - BORDER), y1: Math.round(v.VH - I.bottom - BORDER + 4) };
      // touch Flip button: bottom-right, ≥ 66 CSS px; stars never spawn under it
      const B = Math.max(84, 70 / S);
      const ab = { x: v.VW - I.right - 14 - B, y: v.VH - I.bottom - 14 - B, w: B, h: B };
      const avoid = touch ? [{ x: ab.x + B / 2, y: ab.y + B / 2, r: B * 0.75 + 20 }] : [];
      this.layout = { VW: v.VW, VH: v.VH, s: S, ins: I, arena: ar, avoid, act: ab };
      const hud = document.getElementById('hud'), toast = document.getElementById('toast'), act = document.getElementById('btnAction');
      if (hud) { hud.style.top = (v.top + (I.top + 12) * S) + 'px'; hud.style.right = (v.left + (I.right + 12) * S) + 'px'; }
      if (toast) toast.style.bottom = (v.top + (I.bottom + 40) * S) + 'px';
      if (act) {
        act.style.width = act.style.height = (B * S) + 'px';
        act.style.left = (v.left + ab.x * S) + 'px'; act.style.top = (v.top + ab.y * S) + 'px';
        act.style.right = act.style.bottom = 'auto';
        this._act = act;
      }
      if (this.weather && this.weather.resize) this.weather.resize(v.VW, v.VH);
      this._measureHud();
      // live props on the shore: the windsock spots (decor 0 of the windy level) and Old Puff's crater (smoke source)
      this._socks = []; this._volc = null;
      for (const [x, y, k, sz] of this._decorSpots()) {
        if (k === 'v') { const S = sz * 0.9; this._volc = { x, y: y - S * (190 - 47) / 200, s: S }; }
        else if (k === 0 && x > sz && x < this.VW - sz && y < this.VH - 20) this._socks.push({ x, y, s: sz });   // only socks with room to swing
      }
      VL.Assets.setScale(this.px);
    }
    _measureHud() {
      const hud = document.getElementById('hud'); if (!hud) return;
      const r = hud.getBoundingClientRect(), c = this.canvas.getBoundingClientRect();
      this._hudBtn = (r.width > 0 && c.width > 0) ? { l: (r.left - c.left) * this.VW / c.width } : null;
    }
    toLogical(cx, cy) { const r = this.canvas.getBoundingClientRect(); return [(cx - r.left) / r.width * this.VW, (cy - r.top) / r.height * this.VH]; }
    attach(world, weather) {
      this.world = world; this.weather = weather; this.fx.length = 0; this.texts.length = 0; this.banner = null;
      this.shake = 0; this.flash = 0; this.redFlash = 0; this.goldFlash = 0; this._hide.clear();
      if (world && world.hero) this._hv = { fx: world.hero.facing < 0 ? -1 : 1, tilt: 0 };
      if (weather && weather.resize) weather.resize(this.VW, this.VH);
    }
    setSeason(i, instant) {
      i = ((i % 4) + 4) % 4;
      this.prewarm((i + 1) % 4);
      if (instant) { this.vis = { cur: i, prev: i, t: 1 }; return; }
      if (i === this.vis.cur) return;
      this.vis = { cur: i, prev: this.vis.t < 0.5 ? this.vis.prev : this.vis.cur, t: 0 };
    }
    showBanner(b) { this.banner = { s: b, t: 0 }; }

    // ---------------- static background (pre-rendered per season + size) ----------------
    _bgKey(b) { const A = VL.Assets; return b + '|' + this.VW + 'x' + this.VH + '|' + this.px.toFixed(3) + '|' + (A._ver || 0) + '|' + (A.hasCustom(A.bgSlot(b).id) ? 1 : 0); }
    prewarm(b) {
      const key = this._bgKey(b);
      if (this._bg.has(key) || (this._warmQ && this._warmQ.includes(b))) return;
      (this._warmQ = this._warmQ || []).push(b);
      const ric = window.requestIdleCallback || (f => setTimeout(f, 60));
      ric(() => { this._warmQ = this._warmQ.filter(x => x !== b); this.background(b); }, { timeout: 400 });
    }
    background(b) {
      const key = this._bgKey(b);
      let c = this._bg.get(key);
      if (c) return c;
      const A = VL.Assets, n = A.SEASONS[b], px = this.px, L = this.layout, ar = L.arena, info = BIOME_INFO[b];
      const ground = A.img[n + '_ground'];
      if (!ground && !A.restDone && b !== 0) return null;   // not loaded yet: caller falls back
      c = document.createElement('canvas'); c.width = Math.round(this.VW * px); c.height = Math.round(this.VH * px);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.fillStyle = info.dark; g.fillRect(0, 0, c.width, c.height);
      const custom = A.custom[A.bgSlot(b).id];
      if (custom) {   // player's picture: cover the whole canvas, calmed a little so the stars read
        const k = Math.max(c.width / custom.width, c.height / custom.height);
        g.drawImage(custom, (c.width - custom.width * k) / 2, (c.height - custom.height * k) / 2, custom.width * k, custom.height * k);
        g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, c.width, c.height);
      } else if (ground) {
        const t = document.createElement('canvas'); t.width = t.height = Math.max(8, Math.round(TILE * px));
        t.getContext('2d').drawImage(ground, 0, 0, t.width, t.height);
        g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, c.width, c.height);
      } else {        // art not there: soft procedural sand with ripples
        g.setTransform(px, 0, 0, px, 0, 0);
        g.fillStyle = info.sand; g.fillRect(ar.x0 - 8, ar.y0 - 8, ar.x1 - ar.x0 + 16, ar.y1 - ar.y0 + 16);
        g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 3;
        for (let y = ar.y0 + 20; y < ar.y1; y += 34) { g.beginPath(); for (let x = ar.x0; x <= ar.x1; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + y) * 5); g.stroke(); }
        g.setTransform(1, 0, 0, 1, 0, 0);
      }
      // depth tint over the sea floor (baked, so it costs nothing per frame)
      g.fillStyle = info.wash; g.fillRect(0, 0, c.width, c.height);
      // shore border strips: rotated so the strip's bottom lies on the arena edge, facing inward (clockwise)
      const edge = A.img[n + '_edge'];
      if (edge) {
        const es = document.createElement('canvas'); es.width = Math.round(512 * px); es.height = Math.round(72 * px);
        es.getContext('2d').drawImage(edge, 0, 0, es.width, es.height);
        const sides = [
          [ar.x0 - 72, ar.y0, 0, ar.x1 - ar.x0 + 144], [ar.x1, ar.y0 - 72, Math.PI / 2, ar.y1 - ar.y0 + 144],
          [ar.x1 + 72, ar.y1, Math.PI, ar.x1 - ar.x0 + 144], [ar.x0, ar.y1 + 72, -Math.PI / 2, ar.y1 - ar.y0 + 144]
        ];
        // fill beyond the strips (safe areas / margins): extra strips stacked outward
        for (const [ox, oy, a, len] of sides) {
          for (let row = 2; row >= 0; row--) {   // outer rows first: the inner row's foam line stays on top
            g.save(); g.setTransform(px, 0, 0, px, 0, 0); g.translate(ox, oy); g.rotate(a);
            const offset = (row * 173) % 512;
            for (let x = -offset; x < len; x += 512) g.drawImage(es, x, -72 - row * 52, 512, 72);
            g.restore();
          }
        }
      } else {        // no strip art yet: a soft shore-coloured rim
        g.save(); g.setTransform(px, 0, 0, px, 0, 0);
        g.fillStyle = info.dark;
        g.fillRect(0, 0, this.VW, ar.y0); g.fillRect(0, ar.y1, this.VW, this.VH - ar.y1); g.fillRect(0, 0, ar.x0, this.VH); g.fillRect(ar.x1, 0, this.VW - ar.x1, this.VH);
        g.strokeStyle = info.color; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeRect(ar.x0 - 5, ar.y0 - 5, ar.x1 - ar.x0 + 10, ar.y1 - ar.y0 + 10);
        g.restore();
      }
      // decor props on the border (avoid the HUD: hearts top-left, score top-centre, buttons top-right; and the touch button)
      const spots = this._decorSpots();
      g.setTransform(px, 0, 0, px, 0, 0);
      for (const [x, y, k, s, flip] of spots) {
        if (k === 'v') {   // Old Puff the volcano on the top shore (snow cap in the snowy level); crater = smoke source
          const im = A.img[b === 3 ? 'volcano_snow' : 'volcano'] || A.img.volcano, S = s * 0.9;
          if (im) g.drawImage(im, x - S / 2, y - S * 190 / 200, S, S);
          continue;
        }
        if (b === 2 && k === 0 && x > s && x < this.VW - s && y < this.VH - 20) continue;   // the windsock is drawn live (it follows the wind)
        const im = A.img[n + '_decor_' + k]; if (!im) continue;
        g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
        g.drawImage(im, -s / 2, -s * 112 / 128, s, s); g.restore();
      }
      // depth vignette: the water gets deeper (darker) toward the shore, and a soft inner shadow under it
      const cx = (ar.x0 + ar.x1) / 2, cy = (ar.y0 + ar.y1) / 2, R = Math.hypot(this.VW, this.VH) / 2;
      const vg = g.createRadialGradient(cx, cy, Math.min(ar.x1 - ar.x0, ar.y1 - ar.y0) * 0.35, cx, cy, R);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, info.edge);
      g.fillStyle = vg; g.fillRect(0, 0, this.VW, this.VH);
      g.strokeStyle = 'rgba(10,30,50,0.12)'; g.lineWidth = 6; g.strokeRect(ar.x0 + 3, ar.y0 + 3, ar.x1 - ar.x0 - 6, ar.y1 - ar.y0 - 6);
      g.setTransform(1, 0, 0, 1, 0, 0);
      this._bg.set(key, c);
      if (this._bg.size > 6) this._bg.delete(this._bg.keys().next().value);
      return c;
    }
    _decorSpots() {
      const L = this.layout, ar = L.arena, touch = !!(VL.Game && VL.Game.isTouch), out = [];
      const W = ar.x1 - ar.x0, H = ar.y1 - ar.y0, s = 84;
      const nSide = Math.max(1, Math.round(H / 260));
      for (let i = 0; i < nSide; i++) {
        const y = ar.y0 + H * (i + 0.6) / (nSide + 0.2);
        out.push([Math.max(ar.x0 - 30, s * 0.5 + 2), y, i % 2 === 0 ? 3 : 0, s, false]);   // on the shore strip, never off-screen
        out.push([Math.min(ar.x1 + 30, this.VW - s * 0.45 - 2), y + 40, i % 2 === 0 ? 1 : 2, s * 0.9, true]);
      }
      const nB = Math.max(1, Math.round(W / 330));
      for (let i = 0; i < nB; i++) {
        const x = ar.x0 + W * (i + 0.5) / nB;
        if (touch && x > L.act.x - 60) continue;
        out.push([x, ar.y1 + 50, [0, 2, 1][i % 3], s, i % 2 === 1]);
      }
      // top: only between the hearts and the score, and between the score and the buttons
      // Old Puff sits on the top shore between the score and the buttons (wide screens); narrow screens puff from the HUD badge
      if (W > 700) out.push([ar.x0 + W * 0.71, ar.y0 - 2, 'v', s, false]);
      if (W > 1000) out.push([ar.x0 + W * 0.28, ar.y0 - 18, 2, s * 0.8, true]);
      if (W > 700) out.push([ar.x0 + W * 0.36, ar.y0 - 6, 0, s * 0.8, false]);   // windy level: a windsock on the top shore with room to swing
      return out;
    }

    /* a tinted copy of a white sprite (flower petals, smoke): multiply by the colour, keep the sprite's alpha */
    tinted(key, size, color) {
      const c = this.spr(key, size, size); if (!c) return null;
      const k = key + '|' + color + '|' + c.width;
      let t = this._tints.get(k);
      if (!t) {
        t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
        const g = t.getContext('2d');
        g.drawImage(c, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, t.width, t.height);
        g.globalCompositeOperation = 'destination-in'; g.drawImage(c, 0, 0);
        if (this._tints.size > 40) this._tints.clear();
        this._tints.set(k, t);
      }
      return t;
    }
    /* Old Puff puffs coloured smoke rings out of the crater (or from the HUD badge when the volcano is not on screen) */
    smoke(kind) {
      const v = this._volc, col = STAR_COLORS[kind || 0];
      const src = v ? { x: v.x, y: v.y } : (this._badgeAt || { x: this.VW / 2, y: 40 });
      for (let i = 0; i < 9; i++) {
        // seen from above the smoke drifts out over the lagoon (down the screen) and grows: it never leaves the screen
        const a = Math.PI / 2 + (Math.random() - 0.5) * 1.8, sp = 30 + Math.random() * 60;
        this.fx.push({ k: 'smoke', color: col, x: src.x + (Math.random() - .5) * 12, y: src.y + (v ? 6 : 40), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 1.6, life: -i * 0.04, max: 1.3 + Math.random() * 0.5, size: 22 + Math.random() * 14, rot: Math.random() * TAU, vr: (Math.random() - .5) * 1.2 });
      }
      if (v) this.fx.push({ k: 'circle', x: v.x, y: v.y - 6, life: 0, max: 0.8, r0: 10, r1: 46, color: col });
    }
    splash(x, y, n) { this.burst('splash', x, y, n || 3); }

    // ---------------- events → effects ----------------
    burst(sprite, x, y, n) { if (this.weather && this.weather.burst) { try { this.weather.burst(sprite, x, y, n); } catch (e) { /* older weather */ } } }
    goldFx(x, y, points) {
      this._goldFxAt = this.time;
      this.goldFlash = 1; this.shake = Math.max(this.shake, 0.12);
      this.sparks(x, y - 10, 20, GOLD); this.ring(x, y - 8, GOLD, 0.55, true); this.ring(x, y - 8, '#fff6c2', 0.35, false);
      // pop-ups sit behind and above Kiko so she never swims under them
      const h = (this.world && this.world.hero && this.world.hero.heading) || 0;
      const ox = -Math.cos(h) * 46, oy = -Math.abs(Math.sin(h)) * 20;
      this.texts.push({ text: '+5!', x: x + ox, y: y - 78 + oy, life: 0, max: 1.4, size: 58, color: '#ffd84a', stroke: 'rgba(120,70,0,.9)', pop: true });
      if (points) this.texts.push({ text: '+' + points, x: x + ox, y: y - 44 + oy, life: 0, max: 1.1, size: 22, color: '#fff3b0' });
      this.burst('sparkle', x, y, 8);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; this.fx.push({ k: 'sprite', spr: 'p_sparkle', x: x + Math.cos(a) * 14, y: y - 8 + Math.sin(a) * 14, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, g: 0, life: 0, max: 0.7, size: 18, rot: 0, vr: 5 }); }
    }
    onEvents(evts) {
      const w = this.world, L = this.layout;
      for (const e of evts) {
        switch (e.type) {
          case 'note': {
            if (e.gold) { if (this.time - (this._goldFxAt == null ? -9 : this._goldFxAt) > 0.05) this.goldFx(e.x, e.y, e.points); break; }
            const col = STAR_COLORS[e.kind || 0];
            this.sparks(e.x, e.y - 10, 8, col);
            this.ring(e.x, e.y - 6, col, 0.4, false);
            this.texts.push({ text: '+' + e.points, x: e.x, y: e.y - 56, life: 0, max: 0.9, size: 20, color: '#ffffff' });
            this.splash(e.x, e.y, 2);
            if (!e.regrab) this._badgePop = Math.max(this._badgePop, 0.6);
            break;
          }
          case 'wrong': {   // a wrong-colour star: "Boop!", a grey ring and a splash; Kiko wobbles (world: hero.oops)
            this.ring(e.x, e.y, 'rgba(255,255,255,.85)', 0.35, false);
            this.splash(e.x, e.y, 3);
            const h = (w && w.hero) || e;
            this.texts.push({ text: e.points ? 'Boop! ' + e.points : 'Boop!', x: h.x, y: h.y - 52, life: 0, max: 0.8, size: 24, color: '#e8f4ff', stroke: 'rgba(30,50,80,.9)' });
            this._badgePop = 1;   // look at the badge: this is the colour you need
            break;
          }
          case 'color': {   // Old Puff puffs a new colour; Kiko's flower pops
            this._flowerPop = 1; this._badgePop = 1;
            if (e.prev == null || e.prev < 0) break;   // level start: the banner already says what to do
            this.smoke(e.kind);
            const col = STAR_COLORS[e.kind || 0], sp = w && w.hero;
            if (sp) this.ring(sp.x, sp.y - 8, col, 0.6, true);
            const ar = L.arena, W = ar.x1 - ar.x0, hx = sp ? sp.x : this.VW / 2;
            const tx = hx < (ar.x0 + ar.x1) / 2 ? ar.x0 + W * 0.72 : ar.x0 + W * 0.28;   // away from Kiko, just under the HUD
            this.texts.push({ text: 'New colour: ' + STAR_NAMES[e.kind || 0] + '!', x: tx, y: ar.y0 + 22, life: 0, max: 1.6, size: 24, color: col, stroke: 'rgba(25,30,50,.95)', still: true, pill: true, star: e.kind || 0 });
            break;
          }
          case 'recolor': this.sparks(e.x, e.y - 4, 10, '#ffffff'); this.sparks(e.x, e.y - 4, 6, STAR_COLORS[e.kind || 0]); break;
          case 'gust': {
            const ar = L.arena, sp = w && w.hero, hx = sp ? sp.x : this.VW / 2, W = ar.x1 - ar.x0;
            this.texts.push({ text: 'Whoosh!', x: hx < (ar.x0 + ar.x1) / 2 ? ar.x0 + W * 0.75 : ar.x0 + W * 0.25, y: ar.y0 + 70, life: 0, max: 1.1, size: 24, color: '#ffffff', still: true });
            this._sockKick = 1;
            break;
          }
          case 'gold': if (this.time - (this._goldFxAt == null ? -9 : this._goldFxAt) > 0.05) this.goldFx(e.x, e.y, e.points); else this.goldFlash = 1; break;
          case 'goldspawn': {
            const hx = w && w.hero ? w.hero.x : this.VW / 2, ar = L.arena, W = ar.x1 - ar.x0;
            const tx = hx < (ar.x0 + ar.x1) / 2 ? ar.x0 + W * 0.74 : ar.x0 + W * 0.26;   // away from Kiko, just under the HUD
            this.texts.push({ text: 'Golden star!', x: tx, y: ar.y0 + 30, life: 0, max: 1.8, size: 26, color: '#ffe066', stroke: 'rgba(70,35,0,.95)', still: true, pill: true });
            this.ring(e.x, e.y, GOLD, 0.6, true);
            this.puffs(e.x, e.y + 4, 6, 'rgba(240,215,160,.85)');
            this.burst('sand', e.x, e.y, 4); this.burst('sparkle', e.x, e.y, 4);
            break;
          }
          case 'goldhide': this.puffs(e.x, e.y + 4, 8, 'rgba(235,210,160,.85)'); this.burst('sand', e.x, e.y, 5); break;
          case 'regrab': break;
          case 'bonk':
            this.shake = 0.3; this.redFlash = 0.45;
            this.texts.push({ text: 'Boing!', x: e.x, y: e.y - 60, life: 0, max: 1, size: 30, color: '#ffd1e6' });
            this.stars(e.x, e.y - 40);
            this.splash(e.x, e.y, 5);
            break;
          case 'bounce': this.puffs(e.x, e.y + 6, 4, 'rgba(240,252,255,.8)'); this.splash(e.x, e.y, 2); break;
          case 'flip': case 'land': break;   // the weather adds the dive splash + ripples (hero.jump)
          case 'flipready': this._flipPop = 1; break;
          case 'loosegone': this.splash(e.x, e.y, 2); break;
          case 'songdone': this.texts.push({ text: 'Parade complete!', x: this.VW / 2, y: this.VH * 0.4, life: 0, max: 2.2, size: 44, color: '#ffe14d', big: true }); break;
          case 'cleared': {
            if (e.bonus) this.texts.push({ text: 'Heart bonus +' + e.bonus, x: this.VW / 2, y: this.VH * 0.4 + 52, life: 0, max: 2.2, size: 24, color: '#ffffff', big: true });
            const sp = w && w.hero, cx = sp ? sp.x : this.VW / 2, cy = sp ? sp.y : this.VH / 2;
            for (let i = 0; i < 22; i++) {
              const a = Math.random() * TAU, v = 140 + Math.random() * 220;
              this.fx.push({ k: 'star', kind: i % 4, x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, g: 220, drag: 1.2, life: -i * 0.02, max: 1.6, size: 22 + Math.random() * 10, rot: 0, vr: (Math.random() - 0.5) * 6 });
            }
            this.splash(cx, cy, 6);
            break;
          }
          case 'go': this.texts.push({ text: 'Swim!', x: this.VW / 2, y: this.VH * 0.66, life: 0, max: 0.8, size: 42, color: '#ffffff', big: true }); break;
          case 'biome': case 'season': { const z = e.biome != null ? e.biome : e.season; this.showBanner(z); this.setSeason(z); break; }
          case 'dead': this.flash = 0.4; this.shake = 0.3; this.texts.push({ text: 'Out of hearts!', x: this.VW / 2, y: this.VH * 0.45, life: 0, max: 2.5, size: 40, color: '#ffd1e6', big: true }); break;
        }
      }
    }
    sparks(x, y, n, color) {
      for (let i = 0; i < n; i++) { const a = Math.random() * TAU, sp = 70 + Math.random() * 150; this.fx.push({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 3, life: 0, max: 0.35 + Math.random() * 0.25, size: 2 + Math.random() * 2.5, color }); }
    }
    puffs(x, y, n, color) {
      for (let i = 0; i < n; i++) this.fx.push({ k: 'puff', x: x + (Math.random() - .5) * 18, y: y + (Math.random() - .5) * 8, vx: (Math.random() - .5) * 60, vy: -10 - Math.random() * 20, g: 0, drag: 2, life: 0, max: 0.5 + Math.random() * 0.25, size: 6 + Math.random() * 6, color });
    }
    /* small bubbles that wobble up toward the surface (= up the screen), grow a little and pop */
    bubbles(x, y, n) {
      for (let i = 0; i < n; i++) this.fx.push({ k: 'bubble', x: x + (Math.random() - .5) * 14, y: y + (Math.random() - .5) * 10, vx: (Math.random() - .5) * 30, vy: -30 - Math.random() * 40, g: -20, drag: 1.5, life: 0, max: 0.8 + Math.random() * 0.6, size: 4 + Math.random() * 5, ph: Math.random() * TAU });
    }
    stars(x, y) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; this.fx.push({ k: 'sprite', spr: 'p_sparkle', x: x + Math.cos(a) * 18, y: y + Math.sin(a) * 8, vx: Math.cos(a) * 40, vy: Math.sin(a) * 20 - 20, g: 0, life: 0, max: 0.8, size: 16, rot: 0, vr: 4 }); } }
    ring(x, y, color, max, big) { this.fx.push({ k: 'circle', x, y, life: 0, max, r0: 8, r1: big ? 62 : 34, color }); }

    update(dt) {
      this.time += dt;
      if (this.vis.t < 1) this.vis.t = Math.min(1, this.vis.t + dt / 0.7);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 1.8) this.banner = null; }
      this.shake = Math.max(0, this.shake - dt);
      this.flash = Math.max(0, this.flash - dt * 2.2);
      this.redFlash = Math.max(0, this.redFlash - dt * 2);
      this.goldFlash = Math.max(0, this.goldFlash - dt * 3);
      this._flipPop = Math.max(0, (this._flipPop || 0) - dt * 2);
      this._flowerPop = Math.max(0, this._flowerPop - dt * 2.5);
      this._badgePop = Math.max(0, this._badgePop - dt * 2);
      this._sockKick = Math.max(0, (this._sockKick || 0) - dt * 1.5);
      const w = this.world, s = w && w.hero;
      if (s) {
        // Kiko's body: smooth facing (passes through 0 = a quick turn-round squash) and a tilt toward her heading (±0.5 rad)
        const hv = this._hv, f = s.facing < 0 ? -1 : 1, h = s.heading || 0;
        hv.fx += (f - hv.fx) * Math.min(1, dt * 18);
        const tt = clamp(Math.atan2(Math.sin(h), Math.cos(h) * f), -0.5, 0.5);
        hv.tilt += (tt - hv.tilt) * Math.min(1, dt * 8);
        // golden star sparkles + burrow tracking
        this._sparkT -= dt;
        for (const n of w.notes) {
          if (!n.gold) continue;
          if (n.state === 'hide' && !this._hide.has(n.id)) { this._hide.set(n.id, this.time); this.puffs(n.x, n.y + 4, 5, 'rgba(235,210,160,.85)'); }
          if (this._sparkT <= 0 && n.state !== 'hide') {
            const a = Math.random() * TAU, r = 14 + Math.random() * 12;
            this.fx.push({ k: 'sprite', spr: 'p_sparkle', x: n.x + Math.cos(a) * r, y: n.y - 4 + Math.sin(a) * r * 0.8, vx: 0, vy: -18, g: 0, life: 0, max: 0.6, size: 10 + Math.random() * 6, rot: 0, vr: 3 });
          }
        }
        if (this._sparkT <= 0) this._sparkT = 0.16;
        if (this._hide.size > 8) this._hide.clear();
      }
      for (const fx of this.fx) {
        fx.life += dt; if (fx.life < 0) continue;
        if (fx.drag) { const k = Math.exp(-fx.drag * dt); fx.vx *= k; fx.vy *= k; }   // water slows everything down
        fx.vy += (fx.g || 0) * dt; fx.x += (fx.vx || 0) * dt; fx.y += (fx.vy || 0) * dt;
        if (fx.vr) fx.rot += fx.vr * dt;
      }
      this.fx = this.fx.filter(f => f.life < f.max);
      if (this.fx.length > 400) this.fx.splice(0, this.fx.length - 400);
      for (const t of this.texts) { t.life += dt; if (!t.big && !t.still) t.y -= 34 * dt; }
      this.texts = this.texts.filter(t => t.life < t.max);
    }

    // ---------------- drawing ----------------
    draw(mode) {
      const g = this.ctx, w = this.world, px = this.px;
      if (!w) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = BIOME_INFO[0].dark; g.fillRect(0, 0, this.canvas.width, this.canvas.height); return; }
      const al = w._acc != null && w.cfg ? clamp(w._acc / w.cfg.step, 0, 1) : 1;
      this._al = al;
      // background (pixel-exact blit, crossfade between seasons)
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      let shx = 0, shy = 0;
      if (this.shake > 0) { const m = this.shake * 14; shx = Math.round((Math.random() - 0.5) * m * px); shy = Math.round((Math.random() - 0.5) * m * px); }
      const cur = this.background(this.vis.cur) || this.background(0);
      if (cur) g.drawImage(cur, shx, shy); else { g.fillStyle = BIOME_INFO[this.vis.cur].dark; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
      if (this.vis.t < 1 && this.vis.prev !== this.vis.cur) {
        const prev = this.background(this.vis.prev);
        if (prev) { g.globalAlpha = 1 - this.vis.t; g.drawImage(prev, shx, shy); g.globalAlpha = 1; }
      }
      g.setTransform(px, 0, 0, px, shx, shy);
      this.drawCaustics(g);
      this.drawParticles(g, 'back');
      this.drawWorld(g, al);
      this.drawParticles(g, 'front');
      this.drawFx(g);
      const amb = this.weather && this.weather.ambient;
      if (amb && amb.tint) { g.fillStyle = amb.tint; g.fillRect(0, 0, this.VW, this.VH); }
      g.setTransform(px, 0, 0, px, 0, 0);
      if (this.redFlash > 0) { g.fillStyle = 'rgba(255,120,150,' + (this.redFlash * 0.22) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (this.goldFlash > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,205,70,' + (this.goldFlash * 0.22) + ')'; g.fillRect(0, 0, this.VW, this.VH); g.globalCompositeOperation = 'source-over'; }
      if (this.flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (this.flash * 0.5) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (mode !== 'title') { this.drawHud(g, w); this.drawBanner(g); }
      if (mode !== 'title') this.drawTexts(g);   // no demo pop-ups beside the menu buttons
      if (this.debug) this.drawDebug(g, w);
      this.syncActionButton(w, mode);
    }

    /* Light caustics: one (or two, at full quality) scrolled copies of a pre-rendered tileable pattern, added with
     * 'lighter' at low alpha over the arena only. The pattern tile is small (128 px) and scaled up: soft and cheap. */
    drawCaustics(g) {
      const ar = this.layout.arena, info = BIOME_INFO[this.vis.cur], t = this.time;
      if (!this._caus) {
        try { this._caus = makeCaustics(128, 11); this._causPat = g.createPattern(this._caus, 'repeat'); }
        catch (e) { this._caus = 'none'; }
      }
      const pat = this._causPat; if (!pat || !pat.setTransform || typeof DOMMatrix === 'undefined') return;
      const layers = this.maxPx && VL.Game && VL.Game._adaptHold != null ? 1 : 2;   // adaptive quality dropped the resolution → one layer
      g.save(); g.globalCompositeOperation = 'lighter';
      g.beginPath(); g.rect(ar.x0 - 6, ar.y0 - 6, ar.x1 - ar.x0 + 12, ar.y1 - ar.y0 + 12); g.clip();
      for (let i = 0; i < layers; i++) {
        const k = i ? 2.3 : 1.75, ox = i ? -t * 7 + Math.sin(t * 0.31) * 30 : t * 9 + Math.sin(t * 0.23) * 24, oy = i ? t * 6 : t * 4 + Math.cos(t * 0.27) * 20;
        pat.setTransform(new DOMMatrix([k, 0, 0, k, ox, oy]));
        g.globalAlpha = info.caus * (i ? 0.75 : 1) * (0.85 + 0.15 * Math.sin(t * 0.9 + i * 2));
        g.fillStyle = pat; g.fillRect(ar.x0 - 6, ar.y0 - 6, ar.x1 - ar.x0 + 12, ar.y1 - ar.y0 + 12);
      }
      g.restore();
    }

    spr(key, w, h) { return VL.Assets.sprite(key, w, h); }
    drawSprite(g, key, x, y, w, h) { const c = this.spr(key, w, h); if (c) g.drawImage(c, x, y, w, h); return !!c; }

    drawParticles(g, layer) {
      const P = this.weather && this.weather.particles; if (!P) return;
      const AS = VL.Assets.PARTICLE_ASPECT || {};
      for (const p of P) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        g.globalAlpha = clamp(p.alpha, 0, 1);
        if (p.sprite === 'dot') { g.fillStyle = p.color || '#fff'; g.beginPath(); g.arc(p.x, p.y, p.size / 2, 0, TAU); g.fill(); continue; }
        // tall sprites (the summer light shafts): p.w/p.h when given, otherwise size = drawn WIDTH (Weather contract), height = width × aspect
        let pw = p.size, ph = p.size;
        if (p.w && p.h) { pw = p.w; ph = p.h; } else if (AS[p.sprite]) { pw = p.size; ph = p.size * AS[p.sprite]; }
        if (p.sx || p.sy) { pw *= p.sx || 1; ph *= p.sy || 1; }
        const c = this.spr('p_' + p.sprite, pw, ph);
        if (!c) {
          if (p.sprite === 'bubble') { g.strokeStyle = 'rgba(230,250,255,.9)'; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, p.size / 2.4, 0, TAU); g.stroke(); }
          continue;
        }
        if (p.sprite === 'ray' || p.additive) g.globalCompositeOperation = 'lighter';
        if (!p.rot && (p.flipX || 1) === 1) g.drawImage(c, p.x - pw / 2, p.y - ph / 2, pw, ph);
        else { g.save(); g.translate(p.x, p.y); if (p.rot) g.rotate(p.rot); g.scale(p.flipX || 1, 1); g.drawImage(c, -pw / 2, -ph / 2, pw, ph); g.restore(); }
        g.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = 1;
    }

    shadow(g, x, y, rx, ry, a) { g.fillStyle = 'rgba(16,40,62,' + a + ')'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
    glow() { return this._glow || (this._glow = radial(128, [[0, 'rgba(255,236,140,0.95)'], [0.35, 'rgba(255,214,70,0.55)'], [0.7, 'rgba(255,190,40,0.16)'], [1, 'rgba(255,190,40,0)']])); }
    softDisc() { return this._disc || (this._disc = radial(64, [[0, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']])); }

    /* one sea star; x, y = its centre. scale 1 = default size, rot in rad. */
    drawStar(g, x, y, kind, gold, scale, alpha, rot) {
      const A = VL.Assets;
      if (alpha != null) g.globalAlpha = alpha;
      if (A.hasCustom('note')) {
        const [fw, fh] = A.fit('note', 28, 28), col = gold ? GOLD : STAR_COLORS[kind || 0], r = 17 * scale;
        g.beginPath(); g.arc(x, y, r + 2, 0, TAU); g.fillStyle = '#ffffff'; g.fill();
        g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.lineWidth = 3; g.strokeStyle = 'rgba(30,40,60,.7)'; g.stroke();
        const c = this.spr('custom:note', fw, fh);
        if (c) { g.save(); g.translate(x, y); if (rot) g.rotate(rot * 0.5); g.drawImage(c, -fw * scale / 2, -fh * scale / 2, fw * scale, fh * scale); g.restore(); }
      } else {
        const s = gold ? STAR_G : STAR, d = (this.layout && this.layout.s < 0.75 ? 40 / 34 : 1) * s * scale,   /* bigger on phones (patterns stay readable) */ c = this.spr(gold ? 'star_gold' : 'star_' + (kind || 0), s, s);
        if (c) {
          if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(c, -d / 2, -d / 2, d, d); g.restore(); }
          else g.drawImage(c, x - d / 2, y - d / 2, d, d);
        } else {   // procedural fallback
          starPath(g, x, y, d * 0.48, rot || 0);
          g.fillStyle = gold ? GOLD : STAR_COLORS[kind || 0]; g.fill();
          g.lineJoin = 'round'; g.lineWidth = 2.5; g.strokeStyle = gold ? '#b07a00' : STAR_DARK[kind || 0]; g.stroke();
          g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x - d * 0.08, y - d * 0.1, d * 0.07, 0, TAU); g.fill();
        }
      }
      g.globalAlpha = 1;
    }

    drawWorld(g, al) {
      const w = this.world, s = w.hero, t = this.time, C = w.cfg || {};
      const ip = o => lerp(o._px != null ? o._px : o.x, o.x, al);
      const iq = o => lerp(o._py != null ? o._py : o.y, o.y, al);
      this.drawSocks(g, w);
      const easy = !!(VL.Game && VL.Game.runDifficulty === 'easy'), cur = w.color;
      // stars on the water (spawn / idle / loose / boop / recolour); the ones matching Kiko's flower get a pulsing ring
      for (const n of w.notes) {
        const x = ip(n), y = iq(n), id = n.id || 0;
        let sc = 1, a = 1, z = n.z || 0, rot = Math.sin(t * 1.3 + id) * 0.22, dy = 0;
        if (n.state === 'spawn') sc = easeOutBack(clamp((n.t || 0) / (n.gold ? (C.goldSpawnTime || 0.4) : 0.3), 0, 1));
        if (n.state === 'idle') { sc *= 1 + Math.sin(t * 2.4 + id) * 0.04; g.globalAlpha = 0.8; g.drawImage(this.softDisc(), x - 22, y - 22, 44, 44); g.globalAlpha = 1; }
        if (n.state === 'loose') {   // cut-off star: a dashed "grab me" ring, blinking before it pops
          rot = t * 1.6 + id; if (n.life < 1.2) a = (Math.floor(n.life * 8) % 2) ? 0.35 : 1;
          g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,' + (0.8 * a) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 2, 20, 0, TAU); g.stroke(); g.setLineDash([]);
        }
        if (n.state === 'boop') rot = t * 9 + id;   // skidding away, spinning
        const match = cur != null && !n.gold && n.kind === cur && (n.state === 'idle' || n.state === 'spawn');
        if (match) {   // "this one!": a soft ring in the star's colour, brighter on Easy
          const pk = 0.5 + 0.5 * Math.sin(t * 5 + id), rr = (21 + pk * 4) * sc;
          g.strokeStyle = STAR_COLORS[n.kind]; g.globalAlpha = (easy ? 0.85 : 0.6) * (0.6 + 0.4 * pk); g.lineWidth = easy ? 4 : 3;
          g.beginPath(); g.arc(x, y - 2, rr, 0, TAU); g.stroke();
          g.strokeStyle = '#ffffff'; g.globalAlpha *= 0.6; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y - 2, rr + 3, 0, TAU); g.stroke();
          g.globalAlpha = 1;
          if (easy && Math.random() < 0.03) this.fx.push({ k: 'sprite', spr: 'p_sparkle', x: x + (Math.random() - .5) * 30, y: y - 10 + (Math.random() - .5) * 20, vx: 0, vy: -16, g: 0, life: 0, max: 0.5, size: 10, rot: 0, vr: 3 });
        } else if (!n.gold && (n.state === 'idle' || n.state === 'spawn')) { a *= 0.88; sc *= 0.94; }   // other colours: a touch quieter (never hidden)
        if (n.gold) {
          rot = Math.sin(t * 7 + id) * 0.28;
          if (n.state === 'flee' && n.life != null && n.life < (C.goldBlink || 2)) a = (Math.floor(n.life * 5) % 2) ? 0.5 : 1;
          if (n.state === 'hide') {   // burrow: sink and shrink into a sand puff
            const k = C.goldHideTime && n.t != null ? clamp(n.t / C.goldHideTime, 0, 1) : clamp((t - (this._hide.get(id) != null ? this._hide.get(id) : t)) / 0.5, 0, 1);
            sc *= 1 - k * 0.85; dy = k * 7; a *= 1 - k * 0.6; rot += k * 3;
          }
          // dark halo base so the additive glow pops on every sand colour (autumn amber too)
          g.fillStyle = 'rgba(70,35,0,' + (0.22 * a) + ')';
          g.beginPath(); g.arc(x, y - 2, 24 * sc, 0, TAU); g.fill();
          // glow ring
          const gr = 34 * sc * (1 + Math.sin(t * 5) * 0.08);
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.75 * a;
          g.drawImage(this.glow(), x - gr, y - gr, gr * 2, gr * 2);
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
          g.strokeStyle = 'rgba(255,224,90,' + ((0.65 + 0.3 * Math.sin(t * 6)) * a) + ')'; g.lineWidth = 3;
          g.beginPath(); g.arc(x, y - 2, (22 + Math.sin(t * 6) * 3) * sc, 0, TAU); g.stroke();
        }
        this.shadow(g, x + 2, y + 4, 11 * sc, 4.5 * sc, 0.16 * a);
        if (n.recolor > 0 && n.fromKind != null && n.fromKind !== n.kind) {   // shimmer: old colour fades out under a white flash
          this.drawStar(g, x, y - 2 - z + dy, n.fromKind, false, sc, a * n.recolor, rot);
          this.drawStar(g, x, y - 2 - z + dy, n.kind, false, sc, a * (1 - n.recolor), rot);
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.sin(n.recolor * Math.PI) * 0.8;
          g.drawImage(this.softDisc(), x - 26, y - 28, 52, 52); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        } else this.drawStar(g, x, y - 2 - z + dy, n.kind, n.gold, sc, a, rot);
      }
      // parade + Kiko, y-sorted (Kiko UNDER everything while she dives)
      const list = this._sortBuf; list.length = 0;
      for (let i = 0; i < w.trail.length; i++) list.push(i);
      list.push(-1);
      const sy = (s.z || 0) > 3 ? -1e4 : 1e9;   // on the surface Kiko is always above her parade; diving she is under it
      const ty = i => i < 0 ? sy : iq(w.trail[i]);
      list.sort((a, b) => ty(a) - ty(b));
      for (const tr of w.trail) this.shadow(g, ip(tr) + 3, iq(tr) + 6, 10, 4, 0.16);
      const neck = (w.cfg && w.cfg.safeNeck) || 4;
      for (const i of list) {
        if (i < 0) { this.drawHero(g, ip(s), iq(s), s); continue; }
        const tr = w.trail[i], x = ip(tr), y = iq(tr);
        const sc = tr.join != null ? 0.5 + 0.5 * easeOutBack(clamp(tr.join, 0, 1)) : 1;
        const pop = tr.pop ? 1 + tr.pop * 0.3 : 1, wave = 1 + Math.sin(t * 6 - i * 0.6) * 0.05;   // a happy wave runs down the parade
        if (tr.gold) { const gr = 26; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45; g.drawImage(this.glow(), x - gr, y - 2 - gr, gr * 2, gr * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
        this.drawStar(g, x, y - 3 - (tr.z || 0), tr.kind, tr.gold, sc * pop * wave, s.invuln > 0 && i >= neck ? 0.75 : 1, Math.sin(t * 5 + i * 0.7) * 0.2);
      }
    }

    /* Kiko swimming on the water: a soft dark reflection under her, body tilted toward her heading (never upside down:
     * the sprite is mirrored for left), a gentle bob and paddle squash-stretch (faster on turns). A dive takes her UNDER the
     * water: smaller, see-through and bluish, then back up. Her flower is tinted with the colour she is collecting. */
    drawHero(g, x, y, s) {
      const A = VL.Assets, t = this.time, cfg = (this.world && this.world.cfg) || {}, hv = this._hv;
      const jt = s.jump > 0 && cfg.jumpTime ? clamp(s.jump / cfg.jumpTime, 0, 1) : 0;
      const dk = jt ? Math.sin(jt * Math.PI) : 0;              // 0 → 1 (deepest) → 0
      this.shadow(g, x + 3, y + 7, 24 * (1 - 0.4 * dk), 9 * (1 - 0.4 * dk), 0.22 * (1 - 0.7 * dk));
      const inv = s.invuln > 0 && Math.floor(t * 12) % 2 === 0;
      let alpha = (inv ? 0.55 : 1) * (1 - 0.55 * dk);
      g.globalAlpha = alpha;
      const turnK = clamp(Math.abs(s.lean || 0), 0, 1);
      const stroke = jt ? 0 : Math.sin(t * (7 + 6 * turnK));
      const amp = 0.03 + 0.06 * turnK;
      const bob = jt ? 0 : Math.sin(t * 3.4) * 1.6;
      const k = 1 - 0.2 * dk;
      const fxs = Math.abs(hv.fx) < 0.45 ? (hv.fx < 0 ? -0.45 : 0.45) : hv.fx;   // quick squash-and-flip, never a paper-thin sliver
      const oops = s.oops > 0 ? Math.sin(t * 30) * 0.1 : 0;
      g.save();
      g.translate(x, y - CRUISE + bob + dk * 4);
      g.scale(fxs * k, k);
      g.rotate(hv.tilt + (s.dizzy > 0 ? Math.sin(t * 20) * 0.12 : 0) + oops + dk * 0.35);
      g.scale(1 + amp * stroke, 1 - amp * stroke);
      const fcol = this.world && this.world.color != null ? STAR_COLORS[this.world.color] : null;
      const fp = 1 + this._flowerPop * 0.5 * Math.sin(this._flowerPop * Math.PI);
      if (A.hasCustom('hero')) {
        const [fw, fh] = A.fit('hero', 58, 58), c = this.spr('custom:hero', fw, fh);
        const sq = s.frame === 'ouch' ? 0.9 : s.frame === 'happy' ? 1.06 : 1;
        if (c) g.drawImage(c, -fw / 2, -fh * sq / 2, fw, fh * sq);
        if (fcol) { const fs = 20 * fp, fc = this.tinted('flower', 20, fcol); if (fc) g.drawImage(fc, fw * 0.18 - fs / 2, -fh * 0.42 - fs / 2, fs, fs); }
      } else {
        const c = this.spr('otter_' + (s.frame || 'idle'), HERO, HERO) || this.spr('otter_idle', HERO, HERO);
        if (c) g.drawImage(c, -HERO_CX, -HERO_CY, HERO, HERO);
        else this.drawOtterFallback(g, s.frame);
        if (fcol) {
          const fs = FLOWER.s * fp, fc = this.tinted('flower', Math.round(FLOWER.s), fcol);
          if (fc) g.drawImage(fc, FLOWER.cx - HERO_CX - fs / 2, FLOWER.cy - HERO_CY - fs / 2, fs, fs);
        }
      }
      g.restore();
      if (dk > 0.05) {   // under water: a blue veil over her
        g.globalAlpha = dk * 0.35; g.fillStyle = '#1d7f95'; g.beginPath(); g.ellipse(x, y - CRUISE + dk * 4, 26 * k, 20 * k, 0, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      if (s.dizzy > 0) {   // dizzy sparkles circling her head
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + i * TAU / 3, px = x + Math.cos(a) * 20, py = y - CRUISE - 34 + Math.sin(a) * 6;
          const c = this.spr('p_sparkle', 14, 14);
          if (c) g.drawImage(c, px - 7, py - 7, 14, 14); else { g.fillStyle = '#fff6b0'; starPath(g, px, py, 6, a); g.fill(); }
        }
      }
    }
    /* simple otter drawn with paths (only while the SVGs are missing), facing right, centred on the body */
    drawOtterFallback(g, frame) {
      g.lineJoin = 'round'; g.lineWidth = 3;
      g.fillStyle = '#6f4630'; g.beginPath(); g.ellipse(-26, 6, 12, 5, 0.3, 0, TAU); g.fill();            // tail
      g.fillStyle = '#8a5a3c'; g.strokeStyle = '#43261a'; g.beginPath(); g.ellipse(-2, 2, 24, 16, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.arc(16, -8, 13, 0, TAU); g.fill(); g.stroke();                                    // head
      g.fillStyle = '#f2dcbb'; g.beginPath(); g.ellipse(20, -4, 8, 6, 0, 0, TAU); g.fill();              // muzzle
      g.fillStyle = '#2a170e'; g.beginPath(); g.arc(18, -12, frame === 'happy' ? 2 : 2.8, 0, TAU); g.fill();
      g.beginPath(); g.arc(25, -5, 2.2, 0, TAU); g.fill();                                               // nose
    }
    /* the windsock (windy level): drawn live so it swings round and fills out with the wind */
    drawSocks(g, w) {
      if (this.vis.cur !== 2 && !(this.vis.prev === 2 && this.vis.t < 1)) return;
      const a = this.vis.cur === 2 ? (this.vis.prev !== 2 ? this.vis.t : 1) : 1 - this.vis.t;
      const wd = w.wind || { x: 0, y: 0, strength: 0 }, push = (w.cfg && w.cfg.windPush) || 24;
      const st = clamp((wd.strength || Math.hypot(wd.x, wd.y)) / push, 0, 1);
      const dir = wd.x < -0.5 ? -1 : 1, t = this.time;
      for (const so of this._socks) {
        const S = so.s, c = this.spr('wind_decor_0', S, S); if (!c) continue;
        g.save(); g.globalAlpha = a; g.translate(so.x, so.y);
        const flap = Math.sin(t * (6 + 6 * st) + so.x) * 0.04 * (0.4 + st) + this._sockKick * Math.sin(t * 20) * 0.05;
        g.rotate(clamp(Math.atan2(wd.y, Math.abs(wd.x) + 1), -0.9, 0.9) * dir + flap);
        g.scale(dir * (0.55 + 0.45 * st), 1);
        g.drawImage(c, -S / 2, -S * 112 / 128, S, S);
        g.restore();
      }
      g.globalAlpha = 1;
    }

    drawFx(g) {
      for (const f of this.fx) {
        if (f.life < 0) continue;
        const k = f.life / f.max, a = 1 - k;
        if (f.k === 'spark') { g.globalAlpha = a; g.fillStyle = f.color; g.beginPath(); g.arc(f.x, f.y, f.size * (1 - k * 0.5), 0, TAU); g.fill(); }
        else if (f.k === 'puff') { g.globalAlpha = a * 0.8; g.fillStyle = f.color; g.beginPath(); g.arc(f.x, f.y, f.size * (0.6 + k), 0, TAU); g.fill(); }
        else if (f.k === 'bubble') {
          const r = f.size * (0.8 + k * 0.5), bx = f.x + Math.sin(f.life * 9 + f.ph) * 2.5;
          g.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 0.9;
          const c = this.spr('p_bubble', 16, 16);
          if (c) g.drawImage(c, bx - r, f.y - r, r * 2, r * 2);
          else { g.strokeStyle = 'rgba(235,250,255,.95)'; g.lineWidth = 1.4; g.beginPath(); g.arc(bx, f.y, r, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(bx - r * 0.35, f.y - r * 0.35, r * 0.25, 0, TAU); g.fill(); }
        }
        else if (f.k === 'circle') { g.globalAlpha = a; g.strokeStyle = f.color; g.lineWidth = 3 * a + 1; g.beginPath(); g.arc(f.x, f.y, lerp(f.r0, f.r1, Math.sqrt(k)), 0, TAU); g.stroke(); }
        else if (f.k === 'sprite') {
          const c = this.spr(f.spr, f.size, f.size); g.globalAlpha = a;
          if (c) { g.save(); g.translate(f.x, f.y); g.rotate(f.rot || 0); g.drawImage(c, -f.size / 2, -f.size / 2, f.size, f.size); g.restore(); }
          else { g.fillStyle = '#fff4b0'; starPath(g, f.x, f.y, f.size * 0.4, f.rot || 0); g.fill(); }
        }
        else if (f.k === 'smoke') {   // tinted puff: grows and fades as it rises
          const sz = f.size * (0.6 + k * 0.9), c = this.tinted('smoke', 48, f.color);
          g.globalAlpha = a * 0.85;
          if (c) { g.save(); g.translate(f.x, f.y); g.rotate(f.rot || 0); g.drawImage(c, -sz / 2, -sz / 2, sz, sz); g.restore(); }
          else { g.fillStyle = f.color; g.beginPath(); g.arc(f.x, f.y, sz / 2, 0, TAU); g.fill(); }
        }
        else if (f.k === 'star') { this.drawStar(g, f.x, f.y, f.kind, false, f.size / STAR, a, f.rot); }
      }
      g.globalAlpha = 1;
    }
    text(g, s, x, y, size, color, align, stroke) {
      g.font = '900 ' + size + 'px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = Math.max(3, size * 0.16); g.strokeStyle = stroke || 'rgba(20,35,60,.85)';
      g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
    }
    drawTexts(g) {
      for (const t of this.texts) {
        const k = t.life / t.max, a = k > 0.75 ? (1 - k) / 0.25 : 1;
        const sc = (t.big || t.pop) ? (t.life < 0.25 ? easeOutBack(t.life / 0.25) : 1) : 1;
        g.globalAlpha = clamp(a, 0, 1);
        const tx = clamp(t.x, 90, this.VW - 90), ty = Math.max(t.y, this.layout.arena.y0 + t.size * 0.6), ts = Math.max(1, Math.round(t.size * sc));
        if (t.pill) {   // soft plate behind the call-out, like the hearts plate (readable on light sand)
          g.font = '900 ' + ts + 'px ' + FONT;
          const pw = (g.measureText(t.text).width || ts * t.text.length * 0.55) + ts * 1.1, ph = ts * 1.45;
          const ex = t.star != null ? ts * 1.3 : 0;
          g.fillStyle = 'rgba(10,30,55,.45)'; this.rr(g, tx - pw / 2 - ex / 2, ty - ph / 2, pw + ex, ph, ph / 2); g.fill();
          if (t.star != null) { g.font = '900 ' + ts + 'px ' + FONT; const tw = g.measureText(t.text).width || ts * t.text.length * 0.55; this.drawStar(g, tx + ts * 0.5 - tw / 2 - ts * 0.75, ty, t.star, false, ts * 1.15 / STAR, g.globalAlpha, 0); g.globalAlpha = clamp(a, 0, 1); }
        }
        this.text(g, t.text, tx + (t.star != null ? ts * 0.5 : 0), ty, ts, t.color, 'center', t.stroke);
      }
      g.globalAlpha = 1;
    }
    drawHud(g, w) {
      const I = this.ins, K = this._hudK || 1, x0 = I.left + 14, y0 = I.top + 12, touch = !!(VL.Game && VL.Game.isTouch);
      // hearts on a soft plate (readable on every sand colour)
      const hs = Math.round(26 * K), bw = Math.round(130 * K), bh = Math.round(13 * K);
      const plateW = Math.max(w.heartsMax * (hs + 3), 30 * K + bw + 48 * K) + 14, plateH = hs + bh + 30 * K;
      g.fillStyle = 'rgba(10,30,55,.62)'; this.rr(g, x0 - 7, y0 - 6, plateW, plateH, 12); g.fill();
      for (let i = 0; i < w.heartsMax; i++) {
        const full = i < w.hearts;
        if (!this.drawSprite(g, full ? 'heart_full' : 'heart_empty', x0 + i * (hs + 3), y0, hs, hs)) {
          g.fillStyle = full ? '#ff6b8f' : 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x0 + i * (hs + 3) + hs / 2, y0 + hs / 2, hs * 0.4, 0, TAU); g.fill();
        }
      }
      // song (parade) progress bar under the hearts
      const by = y0 + hs + 8 * K, ic = Math.round(26 * K), bx = x0 + ic;
      if (!this.drawSprite(g, 'songbar', x0 - 3, by - 6 * K, ic, ic)) { g.fillStyle = '#ffd23f'; starPath(g, x0 - 3 + ic / 2, by - 6 * K + ic / 2, ic * 0.4, 0); g.fill(); }
      g.fillStyle = 'rgba(15,30,55,.7)'; this.rr(g, bx, by, bw, bh, bh / 2); g.fill();
      const f = w.songTarget ? clamp(w.song / w.songTarget, 0, 1) : 0;
      if (f > 0) { const grd = g.createLinearGradient(bx, 0, bx + bw, 0); grd.addColorStop(0, STAR_COLORS[0]); grd.addColorStop(0.35, STAR_COLORS[1]); grd.addColorStop(0.7, STAR_COLORS[2]); grd.addColorStop(1, STAR_COLORS[3]); g.fillStyle = grd; this.rr(g, bx, by, Math.max(bh, bw * f), bh, bh / 2); g.fill(); }
      this.text(g, w.song + '/' + w.songTarget, bx + bw + 6, by + bh / 2, Math.round(16 * K), '#ffffff', 'left');
      // colour badge: the star Kiko needs right now, with one dot per star until the colour changes
      const bs = plateH, bxx = x0 - 7 + plateW + 8, byy = y0 - 6;
      if (w.color != null) {
        const pop = 1 + this._badgePop * 0.18 * Math.sin(this._badgePop * Math.PI * 3);
        const cxb = bxx + bs / 2, cyb = byy + bs * 0.42;
        this._badgeAt = { x: cxb, y: cyb };
        g.fillStyle = 'rgba(10,30,55,.62)'; this.rr(g, bxx, byy, bs, bs, 12); g.fill();
        g.strokeStyle = STAR_COLORS[w.color]; g.lineWidth = 3; this.rr(g, bxx + 1.5, byy + 1.5, bs - 3, bs - 3, 11); g.stroke();
        this.drawStar(g, cxb, cyb, w.color, false, bs * 0.56 * pop / STAR, 1, Math.sin(this.time * 2) * 0.12);
        const n = w.colorEvery || (w.cfg && w.cfg.colorEvery) || 4, got = n - clamp(w.colorLeft == null ? n : w.colorLeft, 0, n);
        const dr = Math.max(3.5, 4.2 * K), gap = dr * 2.8, dx0 = cxb - (n - 1) * gap / 2, dy = byy + bs - dr - 5 * K;
        for (let i = 0; i < n; i++) {
          g.beginPath(); g.arc(dx0 + i * gap, dy, dr, 0, TAU);
          g.fillStyle = i < got ? STAR_COLORS[w.color] : 'rgba(255,255,255,.5)'; g.fill();
          g.lineWidth = 1.2; g.strokeStyle = i < got ? 'rgba(255,255,255,.9)' : 'rgba(10,30,55,.7)'; g.stroke();
        }
      }
      // score: centred between the badge and the HUD buttons
      const right = this._hudBtn ? this._hudBtn.l : this.VW - 120, leftEdge = x0 + plateW + (w.color != null ? bs + 8 : 0);
      const avail = Math.max(40, right - leftEdge - 10);
      let ss = Math.round(Math.min(36, 26 * K * 1.15));
      g.font = '900 ' + ss + 'px ' + FONT; const tw = g.measureText(String(w.score)).width * 1.08;   // + outline
      if (tw > avail) ss = Math.max(14, Math.floor(ss * avail / tw));   // phones: shrink to fit, never under the pause button
      const cx = (right - leftEdge) > 260 ? clamp(this.VW / 2, leftEdge + 70, right - 70) : (leftEdge + right) / 2;
      this.text(g, String(w.score), cx, y0 + ss * 0.55, ss, '#ffffff');
      // Flip charge (desktop: small meter under the score; touch: the button shows it)
      if (!touch) {
        const s = w.hero, fc = clamp(s.flip, 0, 1), mx = cx - 46, my = y0 + 44;
        this.drawSprite(g, 'flip', mx - 4, my - 9, 26, 26);
        g.fillStyle = 'rgba(15,30,55,.45)'; this.rr(g, mx + 26, my, 66, 9, 4.5); g.fill();
        g.fillStyle = fc >= 1 ? '#ffd34d' : '#7fd8ff'; this.rr(g, mx + 26, my, Math.max(9, 66 * fc), 9, 4.5); g.fill();
        if (this._flipPop > 0) { g.globalAlpha = this._flipPop; g.strokeStyle = '#fff'; g.lineWidth = 2; this.rr(g, mx + 24, my - 2, 70, 13, 6); g.stroke(); g.globalAlpha = 1; }
      }
    }
    rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    drawBanner(g) {
      const b = this.banner; if (!b) return;
      const info = BIOME_INFO[b.s % 4], k = b.t, a = k < 0.25 ? k / 0.25 : k > 1.4 ? (1.8 - k) / 0.4 : 1;
      const lap = this.world && this.world.lap ? '  (lap ' + (this.world.lap + 1) + ')' : '';
      const cy = this.layout.arena.y0 + 70, w = Math.min(this.VW - 24, 520);
      g.globalAlpha = clamp(a, 0, 1);
      g.fillStyle = info.dark + 'd8'; this.rr(g, this.VW / 2 - w / 2, cy - 44, w, 92, 22); g.fill();
      g.strokeStyle = info.color; g.lineWidth = 4; g.stroke();
      this.text(g, info.name + lap, this.VW / 2, cy - 12, this.VW < 700 ? 32 : 36, '#ffffff');
      this.text(g, info.hint, this.VW / 2, cy + 26, 19, '#ffe9a8');
      g.globalAlpha = 1;
    }
    syncActionButton(w, mode) {
      const b = this._act; if (!b || b.classList.contains('hidden')) return;
      const f = Math.round(clamp(w.hero.flip, 0, 1) * 100);
      if (f !== this._lastFlip) { this._lastFlip = f; b.style.setProperty('--charge', f + '%'); b.classList.toggle('ready', f >= 100); }
    }
    drawDebug(g, w) {
      const A = w.arena; g.strokeStyle = 'rgba(255,0,0,.8)'; g.lineWidth = 1; g.strokeRect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0);
      g.strokeStyle = 'rgba(0,255,255,.8)';
      g.beginPath(); g.arc(w.hero.x, w.hero.y, w.cfg.heroR, 0, TAU); g.stroke();
      for (let i = 0; i < w.trail.length; i++) { const t = w.trail[i]; g.strokeStyle = i < w.cfg.safeNeck ? 'rgba(0,255,0,.6)' : 'rgba(255,80,80,.8)'; g.beginPath(); g.arc(t.x, t.y, w.cfg.bonkR, 0, TAU); g.stroke(); }
      for (const a of this.layout.avoid) { g.strokeStyle = 'rgba(255,255,0,.7)'; g.beginPath(); g.arc(a.x, a.y, a.r, 0, TAU); g.stroke(); }
      const st = VL.debug && VL.debug.getState && VL.debug.getState();
      if (st) { g.font = '12px monospace'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(JSON.stringify({ st: st.state, lvl: st.level, tr: st.trail, gold: (w.notes || []).filter(n => n.gold).map(n => n.state).join(), fx: this.fx.length, p: st.particles }), 10, this.VH - 10); }
    }
  }
  Renderer.BIOME_INFO = BIOME_INFO;
  VL.Renderer = Renderer;
})(window.VL = window.VL || {});
