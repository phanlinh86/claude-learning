/* TE.Renderer — mobile-first top-down renderer for Tuck's Egg Parade. The canvas fills the screen in portrait and
 * landscape (logical VW×VH, see computeView); world coordinates = logical canvas coordinates. The playable arena is the
 * canvas minus safe-area insets, the HUD band and a cloud-bank border; the world is told about it with setArena().
 * The static background (tiled moss + rotated bush strips + decor + the chapter landmark + tint) is pre-rendered ONCE per
 * chapter and size into a device-pixel canvas and blitted pixel-exact. On top: the nest and Lumi the fairy (live), eggs in
 * the moss (incl. the rolling golden egg), the rocking egg parade, Tuck, weather particles, juicy effects (hatching chicks),
 * the HUD, and a page turn between chapters. */
(function (TE) {
  'use strict';
  // chapter palette: color = accent, dark = deep fill behind everything, sand = fallback moss colour,
  // wash = tint baked into the background, edge = vignette at the arena edges
  const BIOME_INFO = [
    { name: 'The Mushroom Ring', color: '#ffb3c6', dark: '#3b6b38', sand: '#a9d98a', wash: 'rgba(255,250,220,0.03)', edge: 'rgba(30,70,30,0.20)', hint: 'Find the sleepy eggs for your parade!' },
    { name: 'The Bluebell Brook', color: '#a9bcff', dark: '#2f6258', sand: '#a8d6c6', wash: 'rgba(220,245,255,0.03)', edge: 'rgba(20,60,60,0.20)', hint: "Don't bump into your own parade!" },
    { name: 'The Honey Hollow', color: '#ffd27a', dark: '#5f5a2c', sand: '#e6c98a', wash: 'rgba(255,230,180,0.03)', edge: 'rgba(90,70,20,0.20)', hint: 'Catch the golden egg: it counts as 5!' },
    { name: 'The Moonlit Glade', color: '#8ff0ea', dark: '#142c40', sand: '#34477e', wash: 'rgba(20,30,80,0.05)', edge: 'rgba(6,14,40,0.35)', hint: 'Hop over your parade to slip free!' }
  ];
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const STAR_COLORS = ['#ff7fa8', '#5ab8ff', '#b48cff', '#ff8a4c'];   // pink (dots), sky-blue (zigzag), lilac (stars), coral (stripes)
  const STAR_DARK = ['#9c2755', '#15569a', '#50309c', '#973d0c'];
  const CHICK_TINT = ['#ffb8cf', '#aedcff', '#d2c2ff', '#ffc9a3'];   // chicks: a light wash of their egg's colour
  const GOLD = '#ffcf2e';
  const HERO = 64, HERO_CX = 50 / 100 * HERO, HERO_CY = 54 / 100 * HERO;
  const EGG_W = 30, EGG_H = 34, EGG_GW = 36, EGG_GH = 40, EGG_BOT = 45 / 48;   // egg sprite: 48-box, shell bottom at y≈45
  const STAR = 34;
  const CRUISE = 0;             // Tuck stands on the moss
  const FAIRY = 64, FAIRY_K = FAIRY / 120;   // Lumi: 120-box drawn at 64 px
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
      this._tints = new Map();             // tinted copies of white sprites per colour + scale
      this._badgePop = 0;
      this._volc = null;                   // the nest on the top bank {x, y (base), s}
      this._lumi = null;                   // Lumi the fairy: {x, y, face, mode, t, dur, from, to, wave}
      this._hv = { fx: 1, tilt: 0 };       // Tuck's smoothed facing (scale x, passes through 0 when she turns round) and body tilt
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
      const dpr = window.devicePixelRatio || 1, touch = !!(TE.Game && TE.Game.isTouch);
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
      const aw = ar.x1 - ar.x0;
      if (aw <= 700) avoid.push({ x: ar.x0 + 40, y: ar.y0 + 40, r: 62 });            // the small nest + Lumi (narrow screens)
      if (aw <= 1000) avoid.push({ x: ar.x0 + aw * 0.2, y: ar.y1 - 10, r: 56 });      // the landmark on the bottom bank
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
      // live prop on the top bank: the nest (Lumi lives there)
      this._volc = null;
      for (const [x, y, k, sz] of this._decorSpots()) if (k === 'v') this._volc = { x, y, s: sz };
      if (this._lumi) { const h = this._lumiHome(); Object.assign(this._lumi, { x: h.x, y: h.y, mode: 'home' }); }
      TE.Assets.setScale(this.px);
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
      const h = this._lumiHome(); this._lumi = { x: h.x, y: h.y, face: 1, mode: 'home', t: 0, dur: 1, from: h, to: h, wave: 0 };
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
    _bgKey(b) { const A = TE.Assets; return b + '|' + this.VW + 'x' + this.VH + '|' + this.px.toFixed(3) + '|' + (A._ver || 0) + '|' + (A.hasCustom(A.bgSlot(b).id) ? 1 : 0); }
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
      const A = TE.Assets, n = A.SEASONS[b], px = this.px, L = this.layout, ar = L.arena, info = BIOME_INFO[b];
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
        if (k === 'v') continue;   // the nest is drawn live (Lumi sits on it)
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
      const L = this.layout, ar = L.arena, touch = !!(TE.Game && TE.Game.isTouch), out = [];
      const W = ar.x1 - ar.x0, H = ar.y1 - ar.y0, s = 84;
      const nSide = Math.max(1, Math.round(H / 260));
      for (let i = 0; i < nSide; i++) {
        const y = ar.y0 + H * (i + 0.6) / (nSide + 0.2);
        out.push([Math.max(ar.x0 - 30, s * 0.5 + 2), y, i % 2 === 0 ? 1 : 3, i % 2 === 0 ? s : s * 0.8, false]);   // on the bank strip, never off-screen
        out.push([Math.min(ar.x1 + 30, this.VW - s * 0.45 - 2), y + 40, i % 2 === 0 ? 2 : 3, s * 0.9, true]);
      }
      const nB = Math.max(1, Math.round(W / 330));
      for (let i = 0; i < nB; i++) {
        const x = ar.x0 + W * (i + 0.5) / nB;
        if (touch && x > L.act.x - 60) continue;
        if (Math.abs(x - (ar.x0 + W * 0.2)) < 90 && W <= 1000) continue;   // the landmark's spot
        out.push([x, Math.min(ar.y1 + 24, this.VH - L.ins.bottom - 6), [3, 2, 1, 2][i % 4], s, i % 2 === 1]);
      }
      // top bank: the landmark between the hearts and the score (once), the nest between the score and the buttons
      if (W > 1000) out.push([ar.x0 + W * 0.39, ar.y0 - 4, 0, 98, false]);
      else out.push([ar.x0 + W * 0.2, Math.min(ar.y1 + 22, this.VH - L.ins.bottom - 4), 0, 92, false]);   // no room up top: the landmark sits on the bottom bank
      if (W > 700) out.push([ar.x0 + W * 0.71, ar.y0 + 6, 'v', 120, false]);
      else out.push([ar.x0 + 40, ar.y0 + 44, 'v', 76, false]);   // narrow screens: a small nest in the top-left corner of the clearing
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
    /* Lumi's perch beside the nest */
    _lumiHome() {
      const v = this._volc;
      if (!v) return { x: this.VW * 0.7, y: 60 };
      if (v.s < 100) return { x: v.x + v.s * 0.75, y: v.y - v.s * 0.08 };   // small nest (phones): Lumi sits beside it, below the hearts
      return { x: v.x + v.s * 0.62, y: Math.max(v.y - v.s * 0.3, (this.ins.top || 0) + 34) };
    }
    /* send Lumi on a smooth flight (cubic Hermite, tangents up-and-over) to (x, y) in dur s */
    _lumiFly(x, y, dur, mode) {
      const L = this._lumi; if (!L) return;
      L.from = { x: L.x, y: L.y }; L.to = { x, y }; L.t = 0; L.dur = Math.max(0.2, dur); L.mode = mode;
    }
    _lumiUpdate(dt) {
      const L = this._lumi; if (!L) return;
      L.wave = Math.max(0, L.wave - dt);
      if ((L.wave > 0 || L.mode === 'hover') && L.tip) {
        L.sparkT = (L.sparkT || 0) - dt;
        if (L.sparkT <= 0) { L.sparkT = 0.05; const tip = L.tip; this.fx.push({ k: 'sprite', spr: 'p_sparkle', x: tip.x, y: tip.y, vx: (Math.random() - .5) * 40, vy: 20 + Math.random() * 40, g: 30, life: 0, max: 0.6, size: 10 + Math.random() * 6, rot: 0, vr: 4 }); }
      }
      if (L.backIn > 0) { L.backIn -= dt; if (L.backIn <= 0) { L.wave = Math.max(L.wave, 0.3); this._lumiFly(0, 0, 0.9, 'back'); } }
      const home = this._lumiHome();
      if (L.mode === 'home') { L.x += (home.x - L.x) * Math.min(1, dt * 4); L.y += (home.y - L.y) * Math.min(1, dt * 4); L.vx = 0; L.bank = 0; return; }
      if (L.mode === 'hover') { L.t += dt; if (!(this.world && this.world.goldWarn) && !(L.backIn > 0) && L.t > L.dur + 1.5) this._lumiFly(0, 0, 0.9, 'back'); return; }
      L.t += dt; const u = clamp(L.t / L.dur, 0, 1), e = u * u * (3 - 2 * u);
      const a = L.from, b = L.mode === 'back' ? home : L.to, dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
      // Hermite with tangents that rise first and sink into the target: a soft, bird-like swoop
      const h00 = 2 * e * e * e - 3 * e * e + 1, h10 = e * e * e - 2 * e * e + e, h01 = -2 * e * e * e + 3 * e * e, h11 = e * e * e - e * e;
      const m0 = { x: dx * 0.6, y: dy * 0.6 - dist * 0.5 }, m1 = { x: dx * 0.6, y: dy * 0.6 + dist * 0.3 };
      const nx = h00 * a.x + h10 * m0.x + h01 * b.x + h11 * m1.x, ny = h00 * a.y + h10 * m0.y + h01 * b.y + h11 * m1.y;
      const vx = (nx - L.x) / Math.max(dt, 1e-4);
      L.bank += (clamp(vx / 600, -0.35, 0.35) - (L.bank || 0)) * Math.min(1, dt * 8);
      if (Math.abs(vx) > 20) L.face = vx < 0 ? -1 : 1;
      L.x = nx; L.y = ny;
      if (u >= 1) L.mode = L.mode === 'back' ? 'home' : 'hover';
    }
    splash(x, y, n) { this.burst('puff', x, y, n || 3, '#e8f0d8'); }

    // ---------------- events → effects ----------------
    burst(sprite, x, y, n, tint) { if (this.weather && this.weather.burst) { try { this.weather.burst(sprite, x, y, n, tint); } catch (e) { /* older weather */ } } }
    goldFx(x, y, points) {
      this._goldFxAt = this.time;
      this.goldFlash = 1; this.shake = Math.max(this.shake, 0.12);
      this.sparks(x, y - 10, 20, GOLD); this.ring(x, y - 8, GOLD, 0.55, true); this.ring(x, y - 8, '#fff6c2', 0.35, false);
      // pop-ups sit behind and above Tuck so she never waddles under them
      const h = (this.world && this.world.hero && this.world.hero.heading) || 0;
      const ox = -Math.cos(h) * 48, oy = -Math.sin(h) * 48;
      this._badgePop = 1;
      this.texts.push({ text: '+5!', x: x + ox, y: y + oy - 70, life: 0, max: 1.4, size: 58, color: '#ffd84a', stroke: 'rgba(120,70,0,.9)', pop: true });
      if (points) this.texts.push({ text: '+' + points, x: x + ox, y: y + oy - 40, life: 0, max: 1.1, size: 22, color: '#fff3b0' });
      this.burst('sparkle', x, y, 8);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; this.fx.push({ k: 'sprite', spr: 'p_sparkle', x: x + Math.cos(a) * 14, y: y - 8 + Math.sin(a) * 14, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, g: 0, life: 0, max: 0.7, size: 18, rot: 0, vr: 5 }); }
    }
    onEvents(evts) {
      const w = this.world, L = this.layout;
      for (const e of evts) {
        switch (e.type) {
          case 'note': {
            if (e.gold) break;   // the 'gold' event does the golden fanfare
            const col = STAR_COLORS[e.kind || 0];
            this.sparks(e.x, e.y - 10, 8, col);
            this.ring(e.x, e.y - 6, col, 0.4, false);
            { const h = (w && w.hero && w.hero.heading) || 0; this.texts.push({ text: '+' + e.points, x: e.x - Math.cos(h) * 48, y: e.y - Math.sin(h) * 48 - 40, life: 0, max: 0.9, size: 20, color: '#ffffff' }); }
            this.splash(e.x, e.y, 2);
            break;
          }
          case 'goldwarn': {   // Lumi flies to the spot and waves her wand; a sparkle ring grows on the moss
            if (this._lumi) this._lumi.backIn = 0;
            this._lumiFly(e.x - 26, e.y - 46, Math.max(0.35, (e.lead || 1.2) * 0.62), 'go');
            this._warnAt = { x: e.x, y: e.y, t0: this.time, lead: e.lead || 1.2 };
            break;
          }
          case 'goldspawn': {
            if (this._lumi) this._lumi.wave = 0.5;
            this._warnAt = null;
            this.sparks(e.x, e.y - 8, 14, GOLD); this.ring(e.x, e.y - 6, GOLD, 0.5, true); this.burst('sparkle', e.x, e.y, 8);
            const ar = L.arena, sp = w && w.hero, hx = sp ? sp.x : this.VW / 2, W = ar.x1 - ar.x0;
            this.texts.push({ text: 'Golden egg!', x: hx < (ar.x0 + ar.x1) / 2 ? ar.x0 + W * 0.7 : ar.x0 + W * 0.3, y: ar.y0 + 26, life: 0, max: 1.6, size: 24, color: '#ffe066', stroke: 'rgba(90,55,0,.95)', still: true, pill: true });
            if (this._lumi) this._lumi.backIn = 0.35;
            break;
          }
          case 'goldhide': {   // Lumi zips over and twinkles it back
            this._lumiFly(e.x - 22, e.y - 40, 0.35, 'go');
            if (this._lumi) this._lumi.backIn = 0.42 + 0.35;
            this.burst('glint', e.x, e.y, 6);
            break;
          }
          case 'gold': this.goldFx(e.x, e.y, e.points); break;
          case 'hatch': {
            const eggs = e.eggs || [];
            eggs.forEach((eg, i) => this.fx.push({ k: 'hatch', x: eg.x, y: eg.y, kind: eg.kind || 0, gold: !!eg.gold, life: -0.25 - i * 0.12, max: 2.3 + Math.random() * 0.3, seed: Math.random(), cracked: false }));
            break;
          }
          case 'regrab': break;
          case 'bonk':
            this.shake = 0.3; this.redFlash = 0.45;
            this.texts.push({ text: 'Boing!', x: e.x, y: e.y - 60, life: 0, max: 1, size: 30, color: '#ffd1e6' });
            this.stars(e.x, e.y - 40);
            this.splash(e.x, e.y, 5);
            break;
          case 'bounce': this.puffs(e.x, e.y + 6, 4, 'rgba(240,252,255,.8)'); this.splash(e.x, e.y, 2); break;
          case 'flip': case 'land': break;   // the weather adds the hop puffs + air rings (hero.jump)
          case 'flipready': this._flipPop = 1; break;
          case 'loosegone': this.splash(e.x, e.y, 2); break;
          case 'songdone': this._bigY = (w && w.hero && w.hero.y < this.VH / 2) ? 0.68 : 0.28; this.texts.push({ text: 'The lullaby is done!', x: this.VW / 2, y: this.VH * this._bigY, life: 0, max: 2.2, size: 44, color: '#ffe14d', big: true }); break;
          case 'cleared': {
            if (e.bonus) this.texts.push({ text: 'Heart bonus +' + e.bonus, x: this.VW / 2, y: this.VH * (this._bigY || 0.28) + 52, life: 0, max: 2.2, size: 24, color: '#ffffff', big: true });
            const sp = w && w.hero, cx = sp ? sp.x : this.VW / 2, cy = sp ? sp.y : this.VH / 2;
            for (let i = 0; i < 14; i++) {   // petals of joy (the chicks are the hatch event)
              const a = Math.random() * TAU, v = 100 + Math.random() * 160;
              this.fx.push({ k: 'sprite', spr: 'p_sparkle', x: cx, y: cy - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 200, drag: 1.2, life: -i * 0.02, max: 1.4, size: 16 + Math.random() * 8, rot: 0, vr: (Math.random() - 0.5) * 6 });
            }
            this.splash(cx, cy, 6);
            break;
          }
          case 'go': this.texts.push({ text: 'Waddle!', x: this.VW / 2, y: this.VH * 0.66, life: 0, max: 0.8, size: 42, color: '#ffffff', big: true }); break;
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
      if (this.vis.t < 1) this.vis.t = Math.min(1, this.vis.t + dt / 1.0);   // page turn
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 1.8) this.banner = null; }
      this.shake = Math.max(0, this.shake - dt);
      this.flash = Math.max(0, this.flash - dt * 2.2);
      this.redFlash = Math.max(0, this.redFlash - dt * 2);
      this.goldFlash = Math.max(0, this.goldFlash - dt * 3);
      this._flipPop = Math.max(0, (this._flipPop || 0) - dt * 2);
      this._badgePop = Math.max(0, this._badgePop - dt * 2);
      this._lumiUpdate(dt);
      const w = this.world, s = w && w.hero;
      if (s) {
        // Tuck's body: smooth facing (passes through 0 = a quick turn-round squash) and a tilt toward her heading (±0.5 rad)
        const hv = this._hv, f = s.facing < 0 ? -1 : 1, h = s.heading || 0;
        hv.fx += (f - hv.fx) * Math.min(1, dt * 18);
        const tt = clamp(Math.atan2(Math.sin(h), Math.cos(h) * f), -0.5, 0.5);
        hv.tilt += (tt - hv.tilt) * Math.min(1, dt * 8);
      }
      for (const fx of this.fx) {
        fx.life += dt; if (fx.life < 0) continue;
        if (fx.drag) { const k = Math.exp(-fx.drag * dt); fx.vx *= k; fx.vy *= k; }   // air drag
        fx.vy += (fx.g || 0) * dt; fx.x += (fx.vx || 0) * dt; fx.y += (fx.vy || 0) * dt;
        if (fx.vr) fx.rot += fx.vr * dt;
        if (fx.k === 'hatch' && !fx.cracked && fx.life >= 0.4) {   // crack! shell bits fly in ballistic arcs
          fx.cracked = true;
          const col = fx.gold ? GOLD : STAR_COLORS[fx.kind];
          this.burst('shell', fx.x, fx.y - 8, 6, col); this.burst('feather', fx.x, fx.y - 10, 2);
          if (TE.Audio && TE.Audio.play && TE.Game && TE.Game.mode !== 'title' && fx.life < 0.6) { try { TE.Audio.play('hatch'); } catch (e) { /* */ } }
        }
      }
      this.fx = this.fx.filter(f => f.life < f.max);
      if (this.fx.length > 400) this.fx.splice(0, this.fx.length - 400);
      // golden egg: remember when it started to twinkle away
      if (w) for (const n of w.notes) if (n.gold && n.state === 'hide' && !this._hide.has(n.id)) this._hide.set(n.id, this.time);
      if (this._hide.size > 8) this._hide.clear();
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
      if (this.vis.t < 1 && this.vis.prev !== this.vis.cur) this.drawPageTurn(g, this.background(this.vis.prev), shx, shy);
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

    drawCaustics() { /* the forest floor has no water caustics */ }

    /* storybook page turn: the old chapter is a page lifting from the right edge and folding over to the left. Left of the
     * fold the old page still shows; a paper-coloured curl (the back of the page) sits just left of the fold, with a soft
     * shadow falling on the new chapter to its right. All pixel-exact (the old page is clipped, never stretched). */
    drawPageTurn(g, prev, shx, shy) {
      const px = this.px, t = this.vis.t, e = t * t * (3 - 2 * t), W = this.VW, H = this.VH;
      const xf = W * (1 - e) * 1.08 - W * 0.04;          // the fold line (logical x), slightly slanted below
      const slant = 40 * Math.sin(e * Math.PI);
      const curl = 12 + 70 * Math.sin(e * Math.PI);      // width of the curled-over paper
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(xf * px, 0); g.lineTo((xf - slant) * px, H * px); g.lineTo(0, H * px); g.closePath(); g.clip();
      if (prev) g.drawImage(prev, shx, shy); else { g.fillStyle = '#2b3a2b'; g.fillRect(0, 0, W * px, H * px); }
      g.restore();
      g.save(); g.setTransform(px, 0, 0, px, 0, 0);
      // shadow cast onto the new page right of the fold
      const sg = g.createLinearGradient(xf, 0, xf + 50, 0); sg.addColorStop(0, 'rgba(20,25,10,0.35)'); sg.addColorStop(1, 'rgba(20,25,10,0)');
      g.fillStyle = sg; g.beginPath(); g.moveTo(xf, 0); g.lineTo(xf + 50, 0); g.lineTo(xf - slant + 50, H); g.lineTo(xf - slant, H); g.closePath(); g.fill();
      // the back of the page (paper) curling over, lit at its edge
      const pg = g.createLinearGradient(xf - curl, 0, xf, 0);
      pg.addColorStop(0, '#f3e6c4'); pg.addColorStop(0.55, '#fff8e6'); pg.addColorStop(1, '#d9c79c');
      g.fillStyle = pg; g.beginPath(); g.moveTo(xf - curl, 0); g.lineTo(xf, 0); g.lineTo(xf - slant, H); g.lineTo(xf - slant - curl * 1.15, H); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(120,95,50,0.5)'; g.lineWidth = 2; g.stroke();
      g.restore();
    }

    spr(key, w, h) { return TE.Assets.sprite(key, w, h); }
    drawSprite(g, key, x, y, w, h) { const c = this.spr(key, w, h); if (c) g.drawImage(c, x, y, w, h); return !!c; }

    drawParticles(g, layer) {
      const P = this.weather && this.weather.particles; if (!P) return;
      const AS = TE.Assets.PARTICLE_ASPECT || {};
      for (const p of P) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        g.globalAlpha = clamp(p.alpha, 0, 1);
        if (p.sprite === 'dot') { g.fillStyle = p.color || '#fff'; g.beginPath(); g.arc(p.x, p.y, p.size / 2, 0, TAU); g.fill(); continue; }
        // tall sprites (the summer light shafts): p.w/p.h when given, otherwise size = drawn WIDTH (Weather contract), height = width × aspect
        let pw = p.size, ph = p.size;
        if (p.w && p.h) { pw = p.w; ph = p.h; } else if (AS[p.sprite]) { pw = p.size; ph = p.size * AS[p.sprite]; }
        if (p.sx || p.sy) { pw *= p.sx || 1; ph *= p.sy || 1; }
        const c = p.tint ? this.tinted(p.sprite === 'puff' ? 'puff' : 'p_' + p.sprite, pw, p.tint) : this.spr(p.sprite === 'puff' ? 'puff' : 'p_' + p.sprite, pw, ph);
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

    /* one egg; x, y = its centre (the renderer anchors at the shell bottom when it rocks). scale 1 = default size,
     * rot in rad, pivot 'bottom' rotates about the bottom of the shell (rocking) instead of the centre (rolling). */
    drawStar(g, x, y, kind, gold, scale, alpha, rot, pivot) {
      const A = TE.Assets;
      if (alpha != null) g.globalAlpha = alpha;
      const big = this.layout && this.layout.s < 0.75 ? 1.15 : 1;   // bigger on phones (patterns stay readable)
      const ew = (gold ? EGG_GW : EGG_W) * scale * big, eh = (gold ? EGG_GH : EGG_H) * scale * big;
      const bot = pivot === 'bottom' ? eh * (EGG_BOT - 0.5) : 0;    // centre → shell bottom
      g.save(); g.translate(x, y + bot); if (rot) g.rotate(rot); g.translate(0, -bot);
      if (A.hasCustom('note')) {
        const [fw, fh] = A.fit('note', 28, 28), col = gold ? GOLD : STAR_COLORS[kind || 0], r = 17 * scale * big;
        g.beginPath(); g.arc(0, 0, r + 2, 0, TAU); g.fillStyle = gold ? '#fff3a6' : '#ffffff'; g.fill();
        g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
        g.lineWidth = 3; g.strokeStyle = 'rgba(30,40,60,.7)'; g.stroke();
        const c = this.spr('custom:note', fw, fh);
        if (c) g.drawImage(c, -fw * scale * big / 2, -fh * scale * big / 2, fw * scale * big, fh * scale * big);
      } else {
        const c = gold ? this.spr('egg_gold', EGG_GW * 48 / 36, EGG_GW * 48 / 36) : this.spr('egg_' + (kind || 0), EGG_W * 48 / 30, EGG_W * 48 / 30);
        const d = ew * 48 / (gold ? 36 : 30);                 // the 48-box drawn square
        if (c) g.drawImage(c, -d / 2, -d * 25 / 48, d, d);
        else {   // procedural fallback egg
          g.beginPath(); g.ellipse(0, 0, ew * 0.42, eh * 0.48, 0, 0, TAU);
          g.fillStyle = gold ? GOLD : STAR_COLORS[kind || 0]; g.fill();
          g.lineWidth = 2.5; g.strokeStyle = gold ? '#a26a00' : STAR_DARK[kind || 0]; g.stroke();
        }
      }
      g.restore();
      g.globalAlpha = 1;
    }

    drawWorld(g, al) {
      const w = this.world, s = w.hero, t = this.time;
      const ip = o => lerp(o._px != null ? o._px : o.x, o.x, al);
      const iq = o => lerp(o._py != null ? o._py : o.y, o.y, al);
      this.drawNest(g);
      // the golden-egg warning: a sparkle ring growing on the moss where Lumi waves her wand
      if (w.goldWarn) {
        const gw = w.goldWarn, lead = (w.cfg && w.cfg.goldLead) || 1.2, k = clamp(1 - (gw.t || 0) / lead, 0, 1);
        const R = 14 + 26 * k;
        g.globalAlpha = 0.45 + 0.5 * k;
        g.fillStyle = 'rgba(255,214,70,' + (0.12 + 0.18 * k) + ')'; g.beginPath(); g.ellipse(gw.x, gw.y, R, R * 0.55, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(110,70,0,.55)'; g.lineWidth = 6; g.stroke();
        g.strokeStyle = '#ffe066'; g.lineWidth = 3.5; g.setLineDash([7, 6]); g.lineDashOffset = -t * 30; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
        for (let i = 0; i < 5; i++) {
          const a = t * 2.5 + i * TAU / 5, rr = R + 4, c = this.spr('p_glint', 20, 20);
          if (c) g.drawImage(c, gw.x + Math.cos(a) * rr - 10, gw.y + Math.sin(a) * rr * 0.55 - 10 - 6 * k, 20, 20);
        }
        g.globalAlpha = 1;
      }
      // eggs in the moss (spawn / idle / loose / golden flee / hide)
      for (const n of w.notes) {
        const x = ip(n), y = iq(n), id = n.id || 0;
        let sc = 1, a = 1, z = n.z || 0, rot = n.rot || 0;
        if (n.gold) {
          if (n.state === 'spawn') sc = easeOutBack(clamp((n.t || 0) / ((w.cfg && w.cfg.goldSpawnTime) || 0.4), 0, 1));
          if (n.state === 'flee' && n.life < ((w.cfg && w.cfg.goldBlink) || 2)) a = (Math.floor(n.life * 8) % 2) ? 0.45 : 1;
          if (n.state === 'hide') { const h0 = this._hide.get(id), k = clamp((this.time - (h0 != null ? h0 : this.time)) / 0.5, 0, 1); sc = 1 - k; a = 1 - k * 0.5; }
          // warm glow under it + glints around it
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 * a * (0.85 + 0.15 * Math.sin(t * 6));
          g.drawImage(this.glow(), x - 34 * sc, y - 34 * sc, 68 * sc, 68 * sc);
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
          this.shadow(g, x + 3, y + 14, 14 * sc, 5 * sc, 0.16 * a);
          this.drawStar(g, x, y - z, 0, true, sc, a, rot);
          const gc = this.spr('p_glint', 14, 14);
          if (gc) for (let i = 0; i < 2; i++) { const ph = t * 1.7 + i * 3.1 + id, k2 = (Math.sin(ph * 2) + 1) / 2; g.globalAlpha = k2 * a; g.drawImage(gc, x + Math.cos(ph) * 18 - 7, y - z - 8 + Math.sin(ph * 1.3) * 16 - 7, 14, 14); }
          g.globalAlpha = 1;
          continue;
        }
        if (n.state === 'spawn') sc = easeOutBack(clamp((n.t || 0) / 0.3, 0, 1));
        if (n.state === 'idle') { g.globalAlpha = 0.55; g.drawImage(this.softDisc(), x - 22, y - 18, 44, 44); g.globalAlpha = 1; }
        if (n.state === 'loose') {
          if (n.life < 1.2) a = (Math.floor(n.life * 8) % 2) ? 0.35 : 1;
          g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,' + (0.85 * a) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 21, 0, TAU); g.stroke(); g.setLineDash([]);
        }
        this.shadow(g, x + 3, y + 13, 11 * sc, 4 * sc, 0.15 * a);
        this.drawStar(g, x, y - z, n.kind, n.gold, sc, a, rot, n.state === 'idle' || n.state === 'spawn' ? 'bottom' : null);
      }
      // the egg parade: shadows, then eggs from the tail forward (each rocking about its bottom), Tuck on top
      const hx = ip(s), hy = iq(s);
      for (const tr of w.trail) this.shadow(g, ip(tr) + 3, iq(tr) + 13, 10, 4, 0.15);
      const neck = (w.cfg && w.cfg.safeNeck) || 4, TS = 0.92;
      for (let i = w.trail.length - 1; i >= 0; i--) {
        const tr = w.trail[i], x = ip(tr), y = iq(tr);
        const sc = tr.join != null ? 0.5 + 0.5 * easeOutBack(clamp(tr.join, 0, 1)) : 1;
        const pop = tr.pop ? 1 + tr.pop * 0.3 : 1;
        if (tr.gold) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; g.drawImage(this.glow(), x - 26, y - 26, 52, 52); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
        this.drawStar(g, x, y - (tr.z || 0), tr.kind, !!tr.gold, TS * sc * pop, s.invuln > 0 && i >= neck ? 0.75 : 1, tr.rock || 0, 'bottom');
      }
      this.drawHero(g, hx, hy, s);
      this.drawFairy(g);
    }
    _hopK(s) { const cfg = (this.world && this.world.cfg) || {}; const jt = s.jump > 0 && cfg.jumpTime ? clamp(s.jump / cfg.jumpTime, 0, 1) : 0; return jt ? Math.sin(jt * Math.PI) : 0; }

    /* Tuck: a soft shadow on the moss, body tilted toward her heading (never upside down: the sprite is mirrored for
     * left), a side-to-side waddle sway and step bob from hero.waddle. A hop lifts her UP: bigger, her shadow shrinks,
     * fades and slides down-right (light from the top-left). */
    drawHero(g, x, y, s) {
      const A = TE.Assets, t = this.time, hv = this._hv;
      const dk = this._hopK(s);                                // 0 → 1 (highest) → 0
      this.shadow(g, x + 4 + dk * 14, y + 10 + dk * 22, 24 * (1 - 0.35 * dk), 9 * (1 - 0.35 * dk), 0.2 * (1 - 0.6 * dk));
      const inv = s.invuln > 0 && Math.floor(t * 12) % 2 === 0;
      g.globalAlpha = inv ? 0.55 : 1;
      const wd = s.waddle || 0, moving = clamp((s.speed || 0) / 60, 0, 1);
      const stroke = dk ? 0 : Math.abs(Math.sin(wd)) * 2 - 1;            // squash on each footfall
      const amp = 0.03 * moving;
      const bob = dk ? 0 : -Math.abs(Math.sin(wd)) * 2.5 * moving;
      const sway = dk ? 0 : Math.sin(wd) * 0.105 * moving + Math.sin(t * 2.2) * 0.02;   // ±6° waddle
      const k = 1 + 0.35 * dk;
      const fxs = Math.abs(hv.fx) < 0.45 ? (hv.fx < 0 ? -0.45 : 0.45) : hv.fx;   // quick squash-and-flip, never a paper-thin sliver
      g.save();
      g.translate(x, y - CRUISE + bob - dk * 16);
      g.scale(fxs * k, k);
      g.rotate(hv.tilt * 0.55 + sway + (s.dizzy > 0 ? Math.sin(t * 20) * 0.12 : 0) - dk * 0.15);
      g.scale(1 + amp * stroke, 1 - amp * stroke);
      if (A.hasCustom('hero')) {
        const [fw, fh] = A.fit('hero', 58, 58), c = this.spr('custom:hero', fw, fh);
        const sq = s.frame === 'ouch' ? 0.9 : s.frame === 'happy' ? 1.06 : 1;
        if (c) g.drawImage(c, -fw / 2, -fh * sq / 2, fw, fh * sq);
      } else {
        const c = this.spr('tuck_' + (s.frame || 'idle'), HERO, HERO) || this.spr('tuck_idle', HERO, HERO);
        if (c) g.drawImage(c, -HERO_CX, -HERO_CY, HERO, HERO);
        else this.drawOtterFallback(g, s.frame);
      }
      g.restore();
      g.globalAlpha = 1;
      if (s.dizzy > 0) {   // dizzy sparkles circling her head
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + i * TAU / 3, px = x + Math.cos(a) * 20, py = y - CRUISE - 36 + Math.sin(a) * 6;
          const c = this.spr('p_sparkle', 14, 14);
          if (c) g.drawImage(c, px - 7, py - 7, 14, 14); else { g.fillStyle = '#fff6b0'; starPath(g, px, py, 6, a); g.fill(); }
        }
      }
    }
    /* simple placeholder hero drawn with paths (only while the SVGs are missing), facing right, centred on the body */
    drawOtterFallback(g, frame) {
      g.lineJoin = 'round'; g.lineWidth = 3;
      g.fillStyle = '#6f4630'; g.beginPath(); g.ellipse(-26, 6, 12, 5, 0.3, 0, TAU); g.fill();            // tail
      g.fillStyle = '#8a5a3c'; g.strokeStyle = '#43261a'; g.beginPath(); g.ellipse(-2, 2, 24, 16, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.arc(16, -8, 13, 0, TAU); g.fill(); g.stroke();                                    // head
      g.fillStyle = '#f2dcbb'; g.beginPath(); g.ellipse(20, -4, 8, 6, 0, 0, TAU); g.fill();              // muzzle
      g.fillStyle = '#2a170e'; g.beginPath(); g.arc(18, -12, frame === 'happy' ? 2 : 2.8, 0, TAU); g.fill();
      g.beginPath(); g.arc(25, -5, 2.2, 0, TAU); g.fill();                                               // nose
    }
    /* the twig nest on the top bank (Lumi's home; the chicks fly into it) */
    drawNest(g) {
      const v = this._volc; if (!v) return;
      const w = v.s, h = v.s * 100 / 160, c = this.spr('nest', w, h);
      if (c) g.drawImage(c, v.x - w / 2, v.y - h * 92 / 100, w, h);
    }
    /* Lumi the fairy: body + two flapping wings (the wing sprite mirrored behind her, a fainter narrow copy in front),
     * a hover bob, banking on turns, her wand raised while she waves */
    drawFairy(g) {
      const L = this._lumi; if (!L) return;
      const t = this.time, S = FAIRY, k = FAIRY_K, wave = L.wave > 0 || L.mode === 'hover';
      const body = this.spr(wave ? 'fairy_wave' : 'fairy', S, S) || this.spr('fairy', S, S); if (!body) return;
      const wing = this.spr('fairy_wing', 40, 40), flap = 0.35 + 0.65 * Math.abs(Math.sin(t * 26));
      const narrow = this.VW < 700 ? 0.8 : 1;
      g.save(); g.translate(L.x, L.y + Math.sin(t * 3.2) * 3); g.rotate(L.bank || 0); g.scale((L.face < 0 ? -1 : 1) * narrow, narrow);
      const ax = (48 - 60) * k, ay = (56 - 64) * k;     // wing attach, relative to the body centre
      if (wing) {
        g.save(); g.translate(ax, ay); g.scale(-flap, 1); g.drawImage(wing, -8 * 40 / 64, -56 * 40 / 64, 40, 40); g.restore();
        g.save(); g.globalAlpha = 0.6; g.translate(ax + 2, ay); g.scale(flap * 0.7, 0.9); g.drawImage(wing, -8 * 40 / 64, -56 * 40 / 64, 40, 40); g.restore();
      }
      g.drawImage(body, -60 * k, -64 * k, S, S);
      g.restore();
      // wand sparkles while she waves
      if (wave) {
        const tip = { x: L.x + (L.face < 0 ? -1 : 1) * (96 - 60) * k * narrow, y: L.y + (24 - 64) * k * narrow };
        L.tip = tip;   // _lumiUpdate sheds the sparkles (draw() also runs while paused)
      }
    }

    drawFx(g) {
      for (const f of this.fx) {
        if (f.life < 0 && f.k !== 'hatch') continue;   // hatch eggs stay visible while they wait their turn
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
        else if (f.k === 'hatch') this.drawHatch(g, f);
      }
      g.globalAlpha = 1;
    }
    /* one egg of the chapter-end hatch: wobble (0–0.4 s), crack + a chick pops up (0.4–0.9 s), then the chick flaps in a
     * rising arc to the nest (0.9 s → end), shrinking a little with distance */
    drawHatch(g, f) {
      const T = f.life, col = f.gold ? '#ffe27a' : CHICK_TINT[f.kind];
      if (T < 0.4) {
        const wob = T <= 0 ? 0 : Math.sin(T * 40) * 0.25 * (T / 0.4);
        this.drawStar(g, f.x, f.y, f.kind, f.gold, 0.92, 1, wob, 'bottom');
        return;
      }
      const nest = this._volc ? { x: this._volc.x, y: this._volc.y - this._volc.s * 0.35 } : { x: this.VW / 2, y: 30 };
      if (T < 0.9) {
        const k = easeOutBack(clamp((T - 0.4) / 0.3, 0, 1)), c = this.tinted('chick', 52, col);
        if (c) { g.save(); g.translate(f.x, f.y + 6); g.scale(k, k); g.drawImage(c, -26, -39, 52, 52); g.restore(); }
        return;
      }
      const u = clamp((T - 0.9) / (f.max - 0.9), 0, 1), e = u * u * (3 - 2 * u);
      const cx = lerp(f.x, nest.x, 0.5) + (f.seed - 0.5) * 160, cy = Math.min(f.y, nest.y) - 80 - f.seed * 60;   // the arc's control point
      const x = (1 - e) * (1 - e) * f.x + 2 * (1 - e) * e * cx + e * e * nest.x;
      const y = (1 - e) * (1 - e) * f.y + 2 * (1 - e) * e * cy + e * e * nest.y;
      const c = this.tinted('chick_fly', 52, col), sz = 52 * (1 - 0.25 * e), flap = 0.8 + 0.2 * Math.sin(T * 30);
      g.globalAlpha = u > 0.9 ? (1 - u) / 0.1 : 1;
      if (c) { g.save(); g.translate(x, y); g.scale(nest.x < f.x ? -1 : 1, flap); g.drawImage(c, -sz / 2, -sz / 2, sz, sz); g.restore(); }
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
          const ex = t.star != null || t.arrow != null ? ts * 1.3 : 0;
          g.fillStyle = 'rgba(10,30,55,.45)'; this.rr(g, tx - pw / 2 - ex / 2, ty - ph / 2, pw + ex, ph, ph / 2); g.fill();
          if (t.star != null) { g.font = '900 ' + ts + 'px ' + FONT; const tw = g.measureText(t.text).width || ts * t.text.length * 0.55; this.drawStar(g, tx + ts * 0.5 - tw / 2 - ts * 0.75, ty, t.star, false, ts * 1.15 / STAR, g.globalAlpha, 0); g.globalAlpha = clamp(a, 0, 1); }
        }
        if (t.pill && t.arrow != null) {   // an arrow left of the word
          g.font = '900 ' + ts + 'px ' + FONT; const tw = g.measureText(t.text).width || ts * t.text.length * 0.55;
          this.arrow(g, tx + ts * 0.5 - tw / 2 - ts * 0.8, ty, ts * 0.5, t.arrow, '#ffffff');
        }
        this.text(g, t.text, tx + (t.star != null || t.arrow != null ? ts * 0.5 : 0), ty, ts, t.color, 'center', t.stroke);
      }
      g.globalAlpha = 1;
    }
    drawHud(g, w) {
      const I = this.ins, K = this._hudK || 1, x0 = I.left + 14, y0 = I.top + 12, touch = !!(TE.Game && TE.Game.isTouch);
      // hearts on a soft plate (readable on every sand colour)
      const hs = Math.round(26 * K), bw = Math.round((this.VW < 700 ? 96 : 130) * K), bh = Math.round(13 * K);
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
      // golden-egg counter: a small gold egg and ×N (faded until the first golden catch)
      const bs = plateH, bxx = x0 - 7 + plateW + 8, byy = y0 - 6;
      {
        const pop = 1 + this._badgePop * 0.18 * Math.sin(this._badgePop * Math.PI * 3), n = w.golds || 0;
        this._badgeAt = { x: bxx + bs / 2, y: byy + bs / 2 };
        g.fillStyle = 'rgba(10,30,55,.62)'; this.rr(g, bxx, byy, bs, bs, 12); g.fill();
        g.strokeStyle = n ? '#ffe066' : 'rgba(255,255,255,.35)'; g.lineWidth = 2; this.rr(g, bxx + 1.5, byy + 1.5, bs - 3, bs - 3, 11); g.stroke();
        this.drawStar(g, bxx + bs / 2, byy + bs * 0.42, 0, true, bs / 62 * pop, n ? 1 : 0.45, 0);
        this.text(g, '×' + n, bxx + bs * 0.62, byy + bs * 0.8, Math.round(14 * K), n ? '#ffe066' : 'rgba(255,255,255,.7)', 'left');
      }
      // score: centred between the badge and the HUD buttons
      const right = this._hudBtn ? this._hudBtn.l : this.VW - 120, leftEdge = x0 + plateW + bs + 8;
      const avail = Math.max(40, right - leftEdge - 10);
      let ss = Math.round(Math.min(36, 26 * K * 1.15));
      g.font = '900 ' + ss + 'px ' + FONT; const tw = g.measureText(String(w.score)).width * 1.08;   // + outline
      if (tw > avail) ss = Math.max(18, Math.floor(ss * avail / tw));   // phones: shrink to fit, never under the pause button
      const cx = (right - leftEdge) > 260 ? clamp(this.VW / 2, leftEdge + 70, right - 70) : (leftEdge + right) / 2;
      if (this.VW < 700) {   // phones: a dark plate so the score reads on every sky
        g.font = '900 ' + ss + 'px ' + FONT; const pw = g.measureText(String(w.score)).width + ss * 0.9;
        g.fillStyle = 'rgba(10,30,55,.5)'; this.rr(g, cx - pw / 2, y0 + ss * 0.55 - ss * 0.68, pw, ss * 1.36, ss * 0.5); g.fill();
      }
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
    /* a chunky rounded arrow centred at (x, y), half-length r, pointing at angle a */
    arrow(g, x, y, r, a, color) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [lw, col] of [[Math.max(5, r * 0.5), 'rgba(15,25,60,.85)'], [Math.max(2.5, r * 0.28), color]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0);
        g.moveTo(r - r * 0.55, -r * 0.5); g.lineTo(r, 0); g.lineTo(r - r * 0.55, r * 0.5); g.stroke();
      }
      g.restore();
    }
    rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    drawBanner(g) {
      const b = this.banner; if (!b) return;
      const info = BIOME_INFO[b.s % 4], k = b.t, a = k < 0.25 ? k / 0.25 : k > 1.4 ? (1.8 - k) / 0.4 : 1;
      const lap = this.world && this.world.lap ? '  (again!)' : '';
      const cy = this.layout.arena.y0 + 80, w = Math.min(this.VW - 24, 540);
      g.globalAlpha = clamp(a, 0, 1);
      g.fillStyle = info.dark + 'e0'; this.rr(g, this.VW / 2 - w / 2, cy - 70, w, 118, 22); g.fill();
      g.strokeStyle = info.color; g.lineWidth = 4; g.stroke();
      this.text(g, 'Chapter ' + (b.s % 4 + 1), this.VW / 2, cy - 52, 17, info.color);
      this.text(g, info.name + lap, this.VW / 2, cy - 14, this.VW < 700 ? 28 : 34, '#ffffff');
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
      const st = TE.debug && TE.debug.getState && TE.debug.getState();
      if (st) { g.font = '12px monospace'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(JSON.stringify({ st: st.state, lvl: st.level, tr: st.trail, golds: st.golds, warn: !!st.goldWarn, fx: this.fx.length, p: st.particles }), 10, this.VH - 10); }
    }
  }
  Renderer.BIOME_INFO = BIOME_INFO;
  TE.Renderer = Renderer;
})(window.TE = window.TE || {});
