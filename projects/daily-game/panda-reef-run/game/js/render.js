/* SR.Renderer — Suki's Cupcake Reef in pseudo-3D (DESIGN §2–§4): a sandy 3-lane reef path projected with a simple
 * camera, roadside props, coral towers / sponge stacks / barnacle logs / pufferfish / cupcakes / the magnet, Suki from
 * behind, particles, juice, the time-of-day badge and the canvas HUD. Per time of day the water gradient + sea floor, the
 * surface/light-shaft décor tile and the far reef band are pre-rendered once into device-pixel canvases and blitted
 * pixel-exact; level changes crossfade. world.light drives a soft darkness (sunset/night) with Suki's pearl head-lamp pool.
 * THE TWIST (magnet): a ring around Suki, a HUD timer, pulled cupcakes swirl in with a sparkle trail.
 * Everything that moves is lerped with world.alpha. Sprites are rasterized on a size ladder (×1.25 steps) so the
 * cache stays small while things grow with perspective. */
(function (SR) {
  'use strict';
  // colours from assets/default/levels/palette.json (built in so file:// works without fetch)
  const PAL = {
    dawn: {skyTop: '#f6d4df', skyBottom: '#86b4d0', floorFar: '#9fbfd2', floorNear: '#c2aebd', path: '#f3dccb', pathEdge: '#ad8a8e', divider: '#fff4ee', vig: 'rgba(70,60,110,0.16)', haze: '#86b4d0', dark: '#2e2f66'},
    noon: {skyTop: '#b4ecf0', skyBottom: '#4aa3c2', floorFar: '#6db1c3', floorNear: '#79ad9f', path: '#eedcb3', pathEdge: '#a88c63', divider: '#fff8e4', vig: 'rgba(10,60,90,0.16)', haze: '#4aa3c2', dark: '#1b3a62'},
    sunset: {skyTop: '#f6c9a4', skyBottom: '#7878b2', floorFar: '#8c8ab4', floorNear: '#a98ea4', path: '#ecd0b9', pathEdge: '#94717f', divider: '#fbebe0', vig: 'rgba(60,30,90,0.18)', haze: '#7878b2', dark: '#2a2458'},
    night: {skyTop: '#33599a', skyBottom: '#182f68', floorFar: '#1f3a72', floorNear: '#2b4577', path: '#8496c2', pathEdge: '#4d6196', divider: '#c9d6f3', vig: 'rgba(4,10,40,0.30)', haze: '#182f68', dark: '#0a1842'}
  };
  const ZONE_INFO = [
    { key: 'dawn', name: 'Rosy Dawn', label: 'Dawn', hint: 'Swipe to change lanes! Grab the magnet!', props: [1.4, 1.4, 1.3, 1.3] },
    { key: 'noon', name: 'Sunny Noon', label: 'Noon', hint: 'Swim-hop over the barnacle logs!', props: [1.4, 1.4, 1.3, 1.3] },
    { key: 'sunset', name: 'Golden Sunset', label: 'Sunset', hint: 'Pufferfish bounce across. Hop or swim round!', props: [1.4, 1.4, 1.3, 1.3] },
    { key: 'night', name: 'Glowing Night', label: 'Night', hint: 'Follow the glowing cupcakes!', props: [1.4, 1.4, 1.3, 1.3] }
  ];
  ZONE_INFO.forEach(z => { const p = PAL[z.key]; z.top = p.skyTop; z.bottom = p.skyBottom; z.pal = p; });
  const CAKE_COL = ['#ff9ec7', '#c9b4ff', '#ffc247'];
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const CAM = { h: 1.9, d: 3.2 }, ZMAX = 36, ZMIN = -1.15;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const clear = c => { if (c[0] === '#') { const v = hex(c); return 'rgba(' + v.join(',') + ',0)'; } return c.replace('rgb(', 'rgba(').replace(')', ',0)'); };
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',') + ')'; };
  const hash = n => { const h = Math.sin(n * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); };
  // sprite boxes [viewBox w, h, anchor x, anchor y (feet/base line)]
  const BOX = {
    hero: [128, 128, 64, 120], tower: [128, 160, 64, 154], blocks: [160, 80, 80, 74], ball: [96, 96, 48, 48],
    cake: [64, 64, 32, 34], magnet: [64, 64, 32, 32], prop: [160, 220, 80, 214]
  };
  const WIDTH = { hero: 0.95, tower: 0.86, blocks: 0.95, ball: 0.62, cake: 0.42, magnet: 0.5 };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.world = null; this.weather = null;
      this.fx = []; this.texts = []; this.flyers = [];
      this.time = 0; this.shake = 0; this.flash = 0; this.flashCol = '#fff6d0';
      this.vis = { cur: 0, prev: 0, t: 1 };
      this.banner = null; this.hintOn = true; this.heartPulse = 0; this.cakePulse = 0; this.gravPulse = 0; this.gravMsg = 0;
      this.VW = 960; this.VH = 540; this.ins = { top: 0, right: 0, bottom: 0, left: 0 };
      this._bg = new Map(); this._spr = new Map(); this._dustT = 0; this._dist = 0;
      this.debug = /[?&]debug=1/.test(location.search);
      const mp = /[?&]maxpx=([\d.]+)/.exec(location.search); this.maxPx = mp ? +mp[1] : 0;
      this.resize();
    }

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
      const dpr = window.devicePixelRatio || 1, touch = !!(SR.Game && SR.Game.isTouch);
      let px = v.s * dpr;
      const cap = touch ? 3.2e6 : 1920 * 1080;
      if (v.VW * v.VH * px * px > cap) px = Math.sqrt(cap / (v.VW * v.VH));
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = Math.max(0.5, px);
      c.width = Math.round(v.VW * this.px); c.height = Math.round(v.VH * this.px);
      this._bg.clear(); this._spr.clear(); this._vig = null;
      this._view = v;
      // projection (DESIGN §2)
      const portrait = v.VH > v.VW;
      this.portrait = portrait;
      this.footY = v.VH - Math.max(0.13 * v.VH, 70) - v.ins.bottom;
      // landscape: the moon-jump apex (head ≈ 2.08 lane widths above the feet) must stay under the HUD pills
      this.laneW0 = portrait ? 0.27 * v.VW : Math.min(0.19 * v.VW, 0.36 * v.VH, (this.footY - v.ins.top - 62) / 2.08);
      this.horizonY = Math.round(v.VH * (portrait ? 0.36 : 0.40));
      const hud = document.getElementById('hud'), toast = document.getElementById('toast');
      const I = v.ins, S = v.s;
      if (hud) { hud.style.top = (v.top + (I.top + 10) * S) + 'px'; hud.style.right = (v.left + (I.right + 10) * S) + 'px'; }
      if (toast) toast.style.bottom = (v.top + (I.bottom + 40) * S) + 'px';
      this._syncWeather();
      SR.Assets.setScale(this.px);
    }
    _syncWeather() {
      const wx = this.weather; if (!wx) return;
      if (wx.resize) wx.resize(this.VW, this.VH);
      if (wx.setHorizon) wx.setHorizon(this.horizonY);
    }
    playInsets() { return { top: (this.ins ? this.ins.top : 0) + 90, left: 0, right: 0 }; }
    _measureHud() { this._hudB = null; }
    /* bottom of the Pause/Sound button row in logical px (portrait: the progress pill goes under it); re-measured twice a second */
    _hudBottom() {
      if (this._hudB != null && this.time - (this._hudBT || 0) < 0.5) return this._hudB;
      const hud = document.getElementById('hud');
      if (hud && !hud.classList.contains('hidden')) {
        const r = hud.getBoundingClientRect(), c = this.canvas.getBoundingClientRect();
        if (r.height > 0 && c.height > 0) { this._hudB = (r.bottom - c.top) / c.height * this.VH; this._hudBT = this.time; }
      }
      return this._hudB || 0;
    }
    toLogical(cx, cy) { const r = this.canvas.getBoundingClientRect(); return [(cx - r.left) / r.width * this.VW, (cy - r.top) / r.height * this.VH]; }
    attach(world, weather) {
      this.world = world; this.weather = weather; this.fx.length = 0; this.texts.length = 0; this.flyers.length = 0;
      this.banner = null; this.shake = 0; this.flash = 0; this.heartPulse = 0; this.cakePulse = 0; this.gravPulse = 0; this.gravMsg = 0;
      this.hintOn = !!world && (world.level || 0) === 0; this._hintT = 0;
      this._syncWeather();
    }
    setLevel(i, instant) {
      i = ((i % 4) + 4) % 4;
      this.prewarm((i + 1) % 4);
      if (instant) { this.vis = { cur: i, prev: i, t: 1 }; return; }
      if (i === this.vis.cur) return;
      this.vis = { cur: i, prev: this.vis.t < 0.5 ? this.vis.prev : this.vis.cur, t: 0 };
    }
    showBanner(z) { this.banner = { s: z, t: 0, loop: this.world ? this.world.loop || 0 : 0, level: this.world ? this.world.level || 0 : z }; }

    // ---------------- projection ----------------
    camX() { const w = this.world; if (!w) return 0; const h = w.hero; return 0.35 * lerp(h.prevX, h.x, w.alpha || 0); }
    proj(x, y, z, cx) {
      const k = CAM.d / Math.max(0.05, z + CAM.d), L = this.laneW0;
      return { sx: this.VW / 2 + (x - cx) * L * k, sy: this.horizonY + (this.footY - this.horizonY) * k - y * L * k, k, u: L * k };
    }

    // ---------------- sprites on a size ladder ----------------
    spr(key, w, h) {
      const W = Math.max(8, Math.pow(1.25, Math.ceil(Math.log(Math.max(8, w)) / Math.log(1.25))));
      const H = W * h / w, ck = key + '|' + Math.round(W) + '|' + Math.round(H);
      let c = this._spr.get(ck);
      if (c) return c;
      c = SR.Assets.sprite(key, W, H);
      if (c) this._spr.set(ck, c);
      return c;
    }
    drawSpr(g, key, cx, cy, w, h, ax, ay, rot, sx, sy, alpha) {
      const c = this.spr(key, w, h); if (!c) return false;
      g.save();
      if (alpha != null && alpha < 1) g.globalAlpha *= alpha;
      g.translate(cx, cy);
      if (rot) g.rotate(rot);
      if (sx != null) g.scale(sx, sy);
      g.drawImage(c, -ax * w, -ay * h, w, h);
      g.restore();
      return true;
    }

    // ---------------- pre-rendered biome scenes ----------------
    _slot(b) { return SR.Assets.SLOTS[2 + b].id; }
    _custom(b) { return SR.Assets.hasCustom(this._slot(b)); }
    _bgKey(b) { return b + '|' + this.VW + 'x' + this.VH + '|' + this.px.toFixed(3) + '|' + (SR.Assets._ver || 0) + '|' + (this._custom(b) ? 1 : 0); }
    prewarm(b) {
      const key = this._bgKey(b);
      if (this._bg.has(key) || (this._warmQ && this._warmQ.includes(b))) return;
      (this._warmQ = this._warmQ || []).push(b);
      const ric = window.requestIdleCallback || (f => setTimeout(f, 60));
      ric(() => { this._warmQ = this._warmQ.filter(x => x !== b); this.background(b); }, { timeout: 400 });
    }
    _canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
    /* {base (sky gradient or photo + floor plain), sky (décor tile, drifts), far (horizon tile, parallax)} in device px. */
    background(b) {
      const key = this._bgKey(b);
      let bg = this._bg.get(key);
      if (bg) return bg;
      const A = SR.Assets, n = A.SEASONS[b], px = this.px, VW = this.VW, VH = this.VH, P = ZONE_INFO[b].pal, hy = this.horizonY;
      bg = { base: null, sky: null, far: null, custom: false };
      {
        const c = this._canvas(VW * px, VH * px), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high'; g.setTransform(px, 0, 0, px, 0, 0);
        if (this._custom(b)) {
          const im = A.custom[this._slot(b)], s = Math.max(VW / im.width, (hy + 30) / im.height);
          g.filter = 'saturate(0.8)';
          g.drawImage(im, (VW - im.width * s) / 2, hy + 30 - im.height * s, im.width * s, im.height * s);
          g.filter = 'none';
          if (b === 3) { g.globalAlpha = 0.4; g.fillStyle = '#18204a'; g.fillRect(0, 0, VW, hy); g.globalAlpha = 1; }
          bg.custom = true;
        } else {
          const gr = g.createLinearGradient(0, 0, 0, hy); gr.addColorStop(0, P.skyTop); gr.addColorStop(1, P.skyBottom);
          g.fillStyle = gr; g.fillRect(0, 0, VW, hy + 2);
        }
        const sg = g.createLinearGradient(0, hy, 0, VH); sg.addColorStop(0, P.floorFar); sg.addColorStop(1, P.floorNear);
        g.fillStyle = sg; g.fillRect(0, hy, VW, VH - hy);
        if (bg.custom) { const fg = g.createLinearGradient(0, hy - 24, 0, hy + 4); fg.addColorStop(0, clear(P.floorFar)); fg.addColorStop(1, P.floorFar); g.fillStyle = fg; g.fillRect(0, hy - 24, VW, 28); }
        // the sea floor's texture (static): soft sand ripples
        g.globalAlpha = b === 3 ? 0.2 : 0.14; g.strokeStyle = b === 3 ? '#8d97c4' : '#ffffff'; g.lineWidth = 2; g.lineCap = 'round';
        for (let i = 0; i < 10; i++) {
          const y = hy + (VH - hy) * Math.pow((i + 1) / 11, 1.6), w = 50 + i * 34, amp = 1.5 + i * 0.5;
          for (let j = 0; j < 3; j++) {
            const x0 = hash(i * 7 + j + b * 31) * VW;
            g.beginPath();
            for (let k = 0; k <= 16; k++) { const x = x0 - w / 2 + w * k / 16, yy = y + Math.sin(k / 16 * Math.PI * 3) * amp; if (k) g.lineTo(x, yy); else g.moveTo(x, yy); }
            g.stroke();
          }
        }
        g.setLineDash([]); g.globalAlpha = 1;
        bg.base = c;
      }
      if (!bg.custom && A.img[n + '_sky']) {
        const ks = Math.max(VW, 960) / 960, tw = Math.round(960 * ks * px), th = Math.round(540 * ks * px);
        const c = this._canvas(tw, th), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(A.img[n + '_sky'], 0, 0, tw, th); bg.sky = c;
      }
      if (!bg.custom && A.img[n + '_far']) {
        const kf = clamp(VW / 960, 0.75, 1.1), tw = Math.round(960 * kf * px), th = Math.round(300 * kf * px);
        const c = this._canvas(tw, th), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(A.img[n + '_far'], 0, 0, tw, th); bg.far = c;
      }
      this._bg.set(key, bg);
      if (this._bg.size > 4) { const keep = [this.vis.cur, this.vis.prev, (this.vis.cur + 1) % 4].map(z => this._bgKey(z)); for (const kk of this._bg.keys()) if (!keep.includes(kk)) this._bg.delete(kk); }
      return bg;
    }
    drawScene(g, b, alpha, camX) {
      const bg = this.background(b), px = this.px;
      g.globalAlpha = alpha;
      g.drawImage(bg.base, 0, 0);
      const cw = this.canvas.width;
      if (bg.sky) {   // clipped to the sky: on wide screens the scaled tile's low clouds would land on the floor
        g.save(); g.beginPath(); g.rect(0, 0, cw, Math.round(this.horizonY * px)); g.clip();
        const tw = bg.sky.width;
        let x = -Math.round(((this.time * 4 * px) % tw + tw) % tw);
        for (; x < cw; x += tw) g.drawImage(bg.sky, x, 0);
        g.restore();
      }
      if (bg.far) {
        const tw = bg.far.width, sh = this.weather && this.weather.ambient ? this.weather.ambient.shimmer || 0 : 0;
        const y = Math.round((this.horizonY + 1) * px - bg.far.height + Math.sin(this.time * 2.2) * sh * 1.2 * px);
        let x = -Math.round(((camX * 18 * px) % tw + tw) % tw);
        for (; x < cw; x += tw) g.drawImage(bg.far, x, y);
      }
      g.globalAlpha = 1;
    }

    // ---------------- the path ----------------
    drawPath(g, P, cx) {
      const w = this.world, dist = w ? w.dist - w.speed * SR.World.CONFIG.step * (1 - (w.alpha || 0)) : 0;
      this._dist = dist;
      const quad = (x0, x1, z0, z1) => {
        const a = this.proj(x0, 0, z0, cx), b = this.proj(x1, 0, z0, cx), c = this.proj(x1, 0, z1, cx), d = this.proj(x0, 0, z1, cx);
        g.beginPath(); g.moveTo(a.sx, a.sy); g.lineTo(b.sx, b.sy); g.lineTo(c.sx, c.sy); g.lineTo(d.sx, d.sy); g.closePath(); g.fill();
      };
      g.fillStyle = P.path; quad(-1.55, 1.55, ZMIN, ZMAX);
      g.fillStyle = P.pathEdge; g.globalAlpha = 0.28; quad(-1.55, -1.4, ZMIN, ZMAX); quad(1.4, 1.55, ZMIN, ZMAX); g.globalAlpha = 1;
      // lane dividers: stitched dashes every 2 u
      const base = Math.floor(dist / 2) * 2;
      g.fillStyle = P.divider;
      for (let i = 0; i < 20; i++) {
        const z0 = base + i * 2 - dist; if (z0 > ZMAX || z0 + 0.9 < ZMIN) continue;
        const z1 = Math.min(ZMAX, z0 + 0.9), zz0 = Math.max(ZMIN, z0);
        quad(-0.535, -0.465, zz0, z1); quad(0.465, 0.535, zz0, z1);
      }
      // edge studs (little shells) every 1 u, just inside the path edge
      const b1 = Math.floor(dist);
      g.fillStyle = P.divider; g.globalAlpha = 0.7;
      for (let i = 0; i < 38; i++) {
        const z = b1 + i - dist; if (z > ZMAX || z < ZMIN) continue;
        for (const lx of [-1.48, 1.48]) {
          const p = this.proj(lx, 0, z, cx), r = 0.05 * p.u;
          if (r < 0.6) continue;
          g.beginPath(); g.ellipse(p.sx, p.sy, r * 1.6, r * 0.7, 0, 0, TAU); g.fill();
        }
      }
      g.globalAlpha = 1;
      // caustic shimmer: wavy light bands across the sand that drift and wobble (water above the path)
      const shim = this.weather && this.weather.ambient ? this.weather.ambient.shimmer : 0.6;
      if (shim > 0.05) {
        const bc = Math.floor(dist / 1.7);
        g.strokeStyle = this.vis.cur === 3 ? '#bfe9ff' : '#ffffff'; g.lineCap = 'round';
        for (let i = 0; i < 16; i++) {
          const z = (bc + i) * 1.7 - dist + 0.5 * Math.sin(this.time * 0.9 + (bc + i)); if (z > 22 || z < ZMIN) continue;
          const pa = this.proj(0, 0, z, cx); if (pa.u < 3) continue;
          g.globalAlpha = 0.16 * shim * clamp((22 - z) / 8, 0, 1); g.lineWidth = Math.max(1, 0.05 * pa.u);
          g.beginPath();
          for (let k = 0; k <= 12; k++) {
            const x = -1.5 + 3 * k / 12, zz = z + 0.18 * Math.sin(k * 1.3 + this.time * 1.7 + (bc + i) * 2.1);
            const q = this.proj(x, 0, zz, cx); if (k) g.lineTo(q.sx, q.sy); else g.moveTo(q.sx, q.sy);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
      }
      // haze toward the horizon
      const hy = this.horizonY, fh = (this.footY - hy) * 0.16;
      const fg = g.createLinearGradient(0, hy, 0, hy + fh); fg.addColorStop(0, P.floorFar); fg.addColorStop(1, clear(P.floorFar));
      g.fillStyle = fg; g.fillRect(0, hy, this.VW, fh);
    }

    // ---------------- world items (sorted far → near) ----------------
    _items(cx) {
      const w = this.world, a = w.alpha || 0, items = [], dist = this._dist, zi = this.vis.cur;
      // roadside props (deterministic per 2.6 u segment)
      const SEG = 2.6, s0 = Math.floor((dist + ZMIN) / SEG);
      for (let i = s0; i < s0 + Math.ceil((ZMAX - ZMIN) / SEG) + 2; i++) {
        for (const side of [-1, 1]) {
          const hsh = hash(i * 2 + (side > 0 ? 1 : 0)); if (hsh < 0.35) continue;
          const z = i * SEG + hash(i * 3.3 + side) * 1.2 - dist; if (z > ZMAX || z < ZMIN) continue;
          const idx = Math.floor(hash(i * 5.7 + side * 9) * 4) % 4;
          const pz = (w.endS != null && i * SEG > w.endS) ? (zi + 1) % 4 : zi;   // past the party arch: the next level's look
          const pw = ZONE_INFO[pz].props[idx];
          items.push({ t: 'prop', z, x: side * (1.7 + 0.45 * pw + hash(i * 1.9 + side) * 1.2), idx, zone: pz });
        }
      }
      for (const o of w.objects) {
        if (o.state === 'gone') continue;
        const z = lerp(o.prevZ, o.z, a); if (z > ZMAX + 2 || z < ZMIN) continue;
        // a tower Suki bumped into is passed through: draw it behind him (and faded) so the child sees the 'ouch'
        const thru = o.kind === 'tower' && o.state === 'hit' && z < 0.8;
        items.push({ t: 'obj', o, z, sz: thru ? Math.max(z, 0.02) : z, thru, x: lerp(o.prevX, o.x, a), y: lerp(o.prevY, o.y, a), rot: lerp(o.prevRot || 0, o.rot || 0, a) });
      }
      const H = w.hero;
      items.push({ t: 'hero', z: 0, x: lerp(H.prevX, H.x, a), y: lerp(H.prevY, H.y, a) });
      if (w.endS != null) { const z = w.endS - dist; if (z < ZMAX && z > ZMIN) items.push({ t: 'arch', z }); }
      items.sort((p, q) => ((q.sz != null ? q.sz : q.z) - (p.sz != null ? p.sz : p.z)) || (p.t === 'hero' ? 1 : q.t === 'hero' ? -1 : 0));
      return items;
    }
    /* far things fade in over the last 5 u before the draw distance (vis is a constant 36 u now) */
    fade(z) { const w = this.world, V = w && w.vis ? Math.min(ZMAX, w.vis) : ZMAX; return clamp((V - z) / (V >= ZMAX ? 5 : 6), 0, 1); }
    shadow(g, x, z, wU, cx, alpha) {
      const p = this.proj(x, 0, z, cx);
      g.globalAlpha = alpha * this.fade(z);
      g.fillStyle = this.vis.cur === 3 ? '#0a1238' : '#2d4a6a';
      g.beginPath(); g.ellipse(p.sx, p.sy, wU * p.u * 0.5, wU * p.u * 0.13, 0, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }
    drawItem(g, it, cx) {
      const f = this.fade(it.z);
      if (it.t === 'prop') {
        const z = ZONE_INFO[it.zone], wU = z.props[it.idx], p = this.proj(it.x, 0, it.z, cx), W = wU * p.u, H = W * 220 / 160;
        if (W < 2 || p.sx + W < 0 || p.sx - W > this.VW) return;
        this.shadow(g, it.x, it.z, wU * 0.7, cx, 0.18);
        this.drawSpr(g, z.key + '_prop_' + it.idx, p.sx, p.sy, W, H, 0.5, 214 / 220, 0, null, null, f);
        return;
      }
      if (it.t === 'arch') { this.drawArch(g, it.z, cx); return; }
      if (it.t === 'hero') { this.drawHero(g, it, cx); return; }
      const o = it.o, kind = o.kind;
      if (kind === 'cake') {
        const p = this.proj(it.x, it.y, it.z, cx), W = WIDTH.cake * p.u;
        if (W < 1.5) return;
        if (o.state === 'taken') return;   // the flyer carries it to the counter
        const al = f;
        if (o.state === 'live' && it.y < 0.6) this.shadow(g, it.x, it.z, 0.3, cx, 0.16);
        const bob = o.pulled ? 0 : Math.sin(this.time * 3 + o.id) * 0.03 * p.u;
        if (o.pulled) {   // magnet swirl: a pink-white sparkle trail along the curved path + a red magnetic glow
          const a = this.world.alpha || 0, px0 = this.proj(o.prevX, o.prevY, o.prevZ, cx);
          const dx = p.sx - px0.sx, dy = p.sy - px0.sy;
          for (let i = 1; i <= 4; i++) {
            g.globalAlpha = 0.45 * (1 - i / 5); g.fillStyle = i % 2 ? '#ffffff' : '#ffb3c6';
            g.beginPath(); g.arc(p.sx - dx * i * 2.2, p.sy - dy * i * 2.2, Math.max(1.2, W * (0.16 - i * 0.025)), 0, TAU); g.fill();
          }
          g.globalAlpha = 1; void a;
        }
        { const hr = W * 0.56, hg = g.createRadialGradient(p.sx, p.sy + bob, 0, p.sx, p.sy + bob, hr);   // soft light halo: cakes pop on any floor
          hg.addColorStop(0, 'rgba(255,255,240,0.4)'); hg.addColorStop(0.7, 'rgba(255,255,240,0.16)'); hg.addColorStop(1, 'rgba(255,255,240,0)');
          g.globalAlpha = f; g.fillStyle = hg; g.beginPath(); g.arc(p.sx, p.sy + bob, hr, 0, TAU); g.fill(); g.globalAlpha = 1; }
        const wob = o.pulled ? 0.35 * Math.sin(it.rot) : Math.sin(this.time * 2.4 + o.id * 1.7) * 0.12;
        if (SR.Assets.hasCustom('cake')) {
          const col = CAKE_COL[o.variant % 3];
          g.save(); g.globalAlpha = al; g.fillStyle = '#fff';
          g.beginPath(); g.arc(p.sx, p.sy + bob, W * 0.5, 0, TAU); g.fill(); g.restore();
          this.drawSpr(g, 'custom:cake', p.sx, p.sy + bob, W * 0.86, W * 0.86, 0.5, 0.5, wob, null, null, al);
          g.save(); g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = Math.max(1, W * 0.09); g.beginPath(); g.arc(p.sx, p.sy + bob, W * 0.47, 0, TAU); g.stroke(); g.restore();
        } else this.drawSpr(g, 'cake_' + (o.variant % 3), p.sx, p.sy + bob, W, W, 0.5, 34 / 64, wob, null, null, al);
        return;
      }
      if (kind === 'magnet') {
        const p = this.proj(it.x, it.y, it.z, cx), W = WIDTH.magnet * p.u; if (W < 1.5) return;
        if (o.state === 'taken') return;   // it flies to the HUD pill instead (a flyer)
        const taken = false, pulse = 1 + 0.08 * Math.sin(this.time * 6 + o.id);
        if (!taken) {
          this.shadow(g, it.x, it.z, 0.34, cx, 0.16);
          const hr = W * 0.75 * pulse, hg = g.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, hr);   // a red-white "pick me" halo
          hg.addColorStop(0, 'rgba(255,240,245,0.55)'); hg.addColorStop(0.6, 'rgba(255,110,140,0.22)'); hg.addColorStop(1, 'rgba(255,110,140,0)');
          g.globalAlpha = f; g.fillStyle = hg; g.beginPath(); g.arc(p.sx, p.sy, hr, 0, TAU); g.fill(); g.globalAlpha = 1;
        }
        const k = taken ? 1.25 : pulse;
        this.drawSpr(g, 'magnet', p.sx, p.sy, W * k, W * k, 0.5, 0.5, it.rot, null, null, taken ? 0.55 : f);
        return;
      }
      const B = BOX[kind], Wu = WIDTH[kind], p = this.proj(it.x, it.y, it.z, cx), W = Wu * p.u, H = W * B[1] / B[0];
      if (!B || W < 1.5) return;
      if (kind === 'ball') {   // its shadow stays on the floor while it bounces: the "where will it land" cue
        const p0 = this.proj(it.x, 0, it.z, cx);
        const air = clamp(it.y / 1.6, 0, 1);
        this.shadow(g, it.x, it.z, Wu * 0.85 * (1 - 0.4 * air), cx, 0.26 * (1 - 0.5 * air));
        const sq = o.squash || 0, sxk = 1 + 0.2 * sq * (it.y < 0.08 ? 1 : 0.3), syk = 1 - 0.25 * sq * (it.y < 0.08 ? 1 : 0.3);
        this.drawSpr(g, 'puffball', p.sx, p.sy - W / 2 * syk, W, W, 0.5, 0.5, Math.sin(it.rot) * 0.22, sxk, syk, f);   // a pufferfish wobbles, it doesn't roll over
        void p0;
        return;
      }
      if (it.y < 1.5) this.shadow(g, it.x, it.z, Wu * (kind === 'tower' ? 0.95 : 0.85), cx, 0.22 * clamp(1 - it.y / 1.5, 0, 1));
      const sq = o.squash || 0, sxk = 1 + 0.18 * sq, syk = 1 - 0.22 * sq;
      const key = kind === 'tower' ? 'tower_' + ((o.variant || 0) % 2) : kind === 'blocks' ? 'log' : kind;
      this.drawSpr(g, key, p.sx, p.sy, W, H, B[2] / B[0], B[3] / B[1], it.rot, sxk, syk, it.thru ? f * 0.3 : f);
    }
    drawHero(g, it, cx) {
      const w = this.world, h = w.hero, p = this.proj(it.x, it.y, 0, cx), u = p.u;
      const W = WIDTH.hero * u;
      const air = clamp(it.y / 1.3, 0, 1);
      this.shadow(g, it.x, 0, 0.75 * (1 - 0.35 * air), cx, 0.3 * (1 - 0.5 * air));
      let alpha = 1;
      if (h.invuln > 0 && w.phase !== 'over') alpha = (Math.floor(this.time * 12) % 2) ? 0.4 : 1;
      const sq = h.squash || 0, st = h.stretch || 0, sx = 1 - 0.08 * st + 0.18 * sq, sy = 1 + 0.18 * st - 0.22 * sq;
      const tilt = h.tilt || 0, run = lerp(h.prevRun || 0, h.run || 0, w.alpha || 0);
      const mg = w.magnet;
      if (SR.Assets.hasCustom('hero')) {
        if (mg) this.drawMagnetRing(g, p, u, mg, true);
        const R = W * 0.42, bob = h.onGround ? Math.abs(Math.sin(run * Math.PI * 2)) * 0.08 * u : 0;
        g.save(); g.globalAlpha = alpha; g.translate(p.sx, p.sy - bob); g.rotate(tilt); g.scale(sx, sy);
        g.fillStyle = '#4a2a20'; g.strokeStyle = '#2a1610'; g.lineWidth = Math.max(1, u * 0.02);
        for (let i = 0; i < 2; i++) { const ph = Math.sin(run * TAU + i * Math.PI) * 0.06 * u; g.beginPath(); g.ellipse((i ? 1 : -1) * R * 0.45, -R * 0.12 + (h.onGround ? ph : -0.04 * u), R * 0.2, R * 0.16, 0, 0, TAU); g.fill(); g.stroke(); }
        g.restore();
        this.drawSpr(g, 'custom:hero', p.sx, p.sy - bob - R * 1.1 * sy, R * 2, R * 2, 0.5, 0.5, tilt, sx, sy, alpha);
        if (mg) this.drawMagnetRing(g, p, u, mg, false);
        return;
      }
      if (mg) this.drawMagnetRing(g, p, u, mg, true);
      let key;
      if (h.mood === 'ouch') key = 'suki_ouch';
      else if (h.mood === 'happy') key = 'suki_happy';
      else if (!h.onGround) key = 'suki_jump';
      else key = 'suki_' + ((Math.floor(run * 4) % 4) + 4) % 4;
      this.drawSpr(g, key, p.sx, p.sy, W, W, 0.5, 120 / 128, tilt, sx, sy, alpha);
      if (mg) this.drawMagnetRing(g, p, u, mg, false);
    }
    /* the magnet field around Suki: a soft red glow behind her (back) and a rotating ring of red/silver sparks in front;
     * it blinks in the last 1.5 s (world.magnet.warn) */
    drawMagnetRing(g, p, u, mg, back) {
      const cy = p.sy - 0.5 * u, blink = mg.warn ? (Math.floor(this.time * 8) % 2 ? 0.3 : 1) : 1;
      const wp = mg.warn ? 0.08 * Math.abs(Math.sin(this.time * 12)) : 0;   // a size pulse in the warning
      const R = 0.62 * u * (1 + 0.04 * Math.sin(this.time * 5) + wp), ry = 0.42;
      g.save();
      if (back) {
        const gr = g.createRadialGradient(p.sx, cy, R * 0.3, p.sx, cy, R * 1.25);
        gr.addColorStop(0, 'rgba(255,120,150,0)'); gr.addColorStop(0.7, 'rgba(255,120,150,' + (0.22 * blink).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,120,150,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(p.sx, cy, R * 1.25, R * 1.05, 0, 0, TAU); g.fill();
        g.globalAlpha = 0.55 * blink; g.strokeStyle = '#ff5a78'; g.lineWidth = Math.max(1, 0.02 * u);   // the far half of the ring
        g.beginPath(); g.ellipse(p.sx, cy, R, R * ry, 0, Math.PI, TAU); g.stroke();
      } else {
        g.globalAlpha = 0.75 * blink; g.strokeStyle = '#ff5a78'; g.lineWidth = Math.max(1, 0.022 * u);   // the near half, in front of Suki
        g.beginPath(); g.ellipse(p.sx, cy, R, R * ry, 0, 0, Math.PI); g.stroke();
        const n = 14, rot = this.time * 2.4;
        for (let i = 0; i < n; i++) {
          const a = rot + i / n * TAU; if (Math.sin(a) <= 0) continue;
          g.globalAlpha = 0.9 * blink; g.fillStyle = i % 2 ? '#ffffff' : '#ff5a78';
          g.beginPath(); g.arc(p.sx + Math.cos(a) * R, cy + Math.sin(a) * R * ry, Math.max(1.2, 0.03 * u), 0, TAU); g.fill();
        }
      }
      g.restore();
    }
    drawArch(g, z, cx) {
      // the party arch at the end of a level: two pillars of rounded coral, a rope of shell bunting and the next badge
      const f = this.fade(z), u = this.proj(-1.8, 0, z, cx).u;
      if (u < 2 || f <= 0) return;
      const STONES = ['#ff8a65', '#ff9ec7', '#ffb59a'], LINE = '#8a3320', bs = 0.42;
      g.save(); g.globalAlpha = f; g.lineJoin = 'round';
      const stone = (x, y, i) => {
        const wv = bs * (1.08 - 0.06 * (i % 3)), a = this.proj(x - wv / 2, y, z, cx), b = this.proj(x + wv / 2, y + bs, z, cx);
        g.fillStyle = STONES[i % 3]; g.strokeStyle = LINE; g.lineWidth = Math.max(1, 0.03 * u);
        this._rr(g, a.sx, b.sy, b.sx - a.sx, a.sy - b.sy, Math.max(1, 0.18 * u)); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(a.sx + 0.06 * u, b.sy + 0.06 * u, (b.sx - a.sx) * 0.3, (a.sy - b.sy) * 0.16);
        if (i % 2 === 0) { g.fillStyle = '#c9a6ff'; for (const ox of [0.3, 0.7]) { g.beginPath(); g.arc(a.sx + (b.sx - a.sx) * ox, b.sy + 0.02 * u, 0.045 * u, 0, TAU); g.fill(); } }
      };
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) stone(side * 1.85, i * bs, i + (side > 0 ? 1 : 0));
      // a sagging rope with little bunting flags in the cupcake colours, and two shells hanging from it
      const top = 6 * bs, L = this.proj(-1.85, top - 0.1, z, cx), R = this.proj(1.85, top - 0.1, z, cx), C = this.proj(0, top - 0.55, z, cx);
      const sway = Math.sin(this.time * 1.4) * 0.04 * u, bz = (t, k) => (1 - t) * (1 - t) * L[k] + 2 * t * (1 - t) * (C[k] + (k === 'sy' ? sway : 0)) + t * t * R[k];
      g.lineCap = 'round'; g.strokeStyle = '#f3e9d2'; g.lineWidth = Math.max(1, 0.035 * u);
      g.beginPath(); g.moveTo(L.sx, L.sy); g.quadraticCurveTo(C.sx, C.sy + sway, R.sx, R.sy); g.stroke();
      const FL = ['#ff9ec7', '#6fd3b8', '#ffc247', '#a98bf0'];
      for (let i = 1; i < 12; i++) {
        const t = i / 12, x = bz(t, 'sx'), y = bz(t, 'sy'), fw = 0.11 * u, fh = 0.2 * u;
        g.fillStyle = FL[i % 4]; g.strokeStyle = 'rgba(80,40,60,.5)'; g.lineWidth = Math.max(1, 0.015 * u);
        g.beginPath(); g.moveTo(x - fw, y); g.lineTo(x + fw, y); g.lineTo(x, y + fh); g.closePath(); g.fill(); g.stroke();
      }
      g.restore();
      const nz = ((this.vis.cur + 1) % 4), tp = this.proj(0, top + 0.35, z, cx);
      this.drawSpr(g, 'tod_' + nz, tp.sx, tp.sy, 0.62 * u, 0.62 * u, 0.5, 0.5, Math.sin(this.time * 2) * 0.08, null, null, f);
    }

    // ---------------- events → juice ----------------
    onEvents(evts) {
      const w = this.world; if (!w) return;
      const cx = this.camX(), wx = this.weather;
      for (const e of evts) {
        switch (e.type) {
          case 'cake': {
            const p = this.proj(e.x, e.y, Math.max(0, e.z), cx);
            const yMin = this.banner ? (this.portrait ? this.ins.top + 250 : this.horizonY + 20) : this.ins.top + 140;
            if (e.pulled) {   // a magnet catch: two small sparks out on the ring (not on Suki), one running "+N" text
              const h = this.proj(w.hero.x, w.hero.y, 0, cx), a = Math.random() * TAU, R = 0.62 * h.u;
              if (wx) wx.burst('sparkle', h.sx + Math.cos(a) * R, h.sy - 0.5 * h.u + Math.sin(a) * R * 0.42, 2, { speed: 90, life: 0.35, size: 0.08 * h.u + 4, spread: TAU, layer: 'front' });
              if (SR.Game && SR.Game.mode !== 'playing') break;
              let run = this.texts.find(t => t.run && t.t < 0.7);
              if (!run) { run = { x: h.sx + 0.75 * h.u, y: Math.max(yMin, h.sy - 1.45 * h.u), s: '', pts: 0, t: 0, col: '#ffb3c6', run: true }; this.texts.push(run); }
              run.pts += e.points; run.s = '+' + run.pts; run.t = Math.min(run.t, 0.12);
              if ((this._pullN = (this._pullN || 0) + 1) % 3 === 0) this.flyers.push({ x: h.sx, y: h.sy - 0.5 * h.u, t: 0, v: e.variant % 3, small: true });
              break;
            }
            if (wx) { wx.burst('sparkle', p.sx, p.sy, 5, { speed: 120, life: 0.45, size: 0.12 * p.u + 6, spread: TAU, layer: 'front' }); wx.burst('ring', p.sx, p.sy, 1, { speed: 0, life: 0.3, size: 0.3 * p.u, layer: 'front' }); }
            if (SR.Game && SR.Game.mode !== 'playing') break;   // no juice text in the title demo
            this.texts.push({ x: p.sx + 0.45 * p.u, y: Math.max(yMin, p.sy - 1.25 * p.u), s: '+' + e.points, t: 0, col: CAKE_COL[e.variant % 3] });   // beside and above Suki's head, never on it
            this.flyers.push({ x: p.sx, y: p.sy, t: 0, v: e.variant % 3 });
            break;
          }
          case 'combo': if (!w.magnet) this._bigText(e.combo + ' cupcakes in a row!', '#fff3c4'); break;   // during a magnet the running +N says it
          case 'land': {
            const p = this.proj(w.hero.x, 0, 0, cx);
            if (wx) wx.burst('dust', p.sx, p.sy, e.hard ? 7 : 4, { speed: 90, life: 0.5, size: 0.22 * p.u, spread: Math.PI * 0.8, angle: -Math.PI / 2, gravity: -20, drag: 2.5, layer: 'front' });
            break;
          }
          case 'bump': {
            this.shake = Math.max(this.shake, 0.35); this.flash = 0.16; this.flashCol = '#ffd6d6';
            const p = this.proj(w.hero.x, 0.6, 0.3, cx);
            if (wx) { wx.burst('puff', p.sx, p.sy, 6, { speed: 140, life: 0.9, size: 0.16 * p.u, spread: TAU, gravity: -80, up: 1, spin: 3, drag: 1.5, layer: 'front' }); wx.burst('bubble', p.sx, p.sy, 6, { speed: 90, life: 1.1, size: 0.08 * p.u + 4, spread: TAU, gravity: -120, up: 1, drag: 1.2, layer: 'front' }); }
            this.texts.push({ x: p.sx, y: p.sy - 0.9 * p.u, s: e.kind === 'ball' ? 'Boing!' : e.kind === 'blocks' ? 'Thunk!' : 'Bwomp!', t: 0, col: '#ffffff' });
            break;
          }
          case 'heartLost': case 'heartGain': this.heartPulse = 1; break;
          case 'lantern': if (e.on) { this._bigText('Head-lamp on!', '#ffe08a'); this.lanternPop = 1; } break;
          case 'levelUp': this.showBanner(e.zone); this.gravPulse = 1; this.gravMsg = 2.6; this.flash = 0.3; this.flashCol = '#fffaf0'; if (e.bonus) this.texts.push({ x: this.VW / 2, y: this.portrait ? this.ins.top + 150 + 112 : this.horizonY - 82 - 24, s: 'Level bonus +' + e.bonus, t: 0, col: '#fff3c4', big: true }); break;   // under the banner, clear of the HUD
          case 'magnetGet': {   // a ring that goes AROUND Suki, sparks flying out, and the magnet flies to its HUD pill
            const h = this.proj(w.hero.x, w.hero.y, 0, cx), hc = h.sy - 0.5 * h.u;
            if (wx) { wx.burst('sparkle', h.sx, hc, 10, { speed: 260, life: 0.6, size: 0.12 * h.u + 6, spread: TAU, layer: 'front' }); wx.burst('ring', h.sx, hc, 1, { speed: 0, life: 0.45, size: 1.5 * h.u, layer: 'front' }); }
            this.flash = 0.12; this.flashCol = '#ffe0e8';
            if (SR.Game && SR.Game.mode === 'playing') this.flyers.push({ x: h.sx, y: hc, t: 0, key: 'magnet', to: 'mag' });
            break;
          }
          case 'magnet':
            if (e.on) { this.magPop = 1; if (SR.Game && SR.Game.mode === 'playing') this._bigText(e.refresh ? 'More magnet!' : 'Magnet!', '#ffb3c6'); }
            break;
          case 'gameOver': this.shake = 0.3; break;
        }
      }
    }

    /* big juice texts stack downward (never on top of each other), starting under the HUD pills */
    _bigText(s, col) {
      const n = this.texts.filter(t => t.big && t.t < 1.5).length;
      this.texts.push({ x: this.VW / 2, y: Math.max(this.ins.top + 96, this.footY - this.laneW0 * 2.1) + 34 * n, s, t: 0, col, big: true });
    }
    update(dt) {
      this.time += dt;
      if (this.vis.t < 1) this.vis.t = Math.min(1, this.vis.t + dt / 1.3);
      this.shake = Math.max(0, this.shake - dt); this.flash = Math.max(0, this.flash - dt);
      this.heartPulse = Math.max(0, this.heartPulse - dt * 2); this.lanternPop = Math.max(0, (this.lanternPop || 0) - dt); this.magPop = Math.max(0, (this.magPop || 0) - dt * 2); this.cakePulse = Math.max(0, this.cakePulse - dt * 3); this.gravPulse = Math.max(0, this.gravPulse - dt);
      if (this.gravMsg > 0 && (!this.banner || this.banner.t > 2.4)) this.gravMsg = Math.max(0, this.gravMsg - dt);   // waits for the biome banner
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 3.2) this.banner = null; }
      for (const t of this.texts) t.t += dt;
      this.texts = this.texts.filter(t => t.t < (t.big ? 1.8 : 0.9));
      for (const f of this.flyers) { f.t += dt; if (f.t >= (f.small ? 0.4 : 0.55) && !f.done) { f.done = true; if (f.to === 'mag') this.magPop = 1; else this.cakePulse = 1; } }
      this.flyers = this.flyers.filter(f => f.t < (f.small ? 0.4 : 0.55));
      if (this.hintOn) { this._hintT += dt; if (this._hintT > 12) this.hintOn = false; }
      const w = this.world;
      if (w && w.speed > 1 && this.weather) {   // little bubbles from Suki's flippers
        this._dustT += dt * w.speed;
        if (this._dustT > 2.2) {
          this._dustT = 0;
          const p = this.proj(w.hero.x, 0, -0.1, this.camX());
          this.weather.burst('bubble', p.sx + (Math.random() - 0.5) * 0.4 * p.u, p.sy - 0.1 * p.u - w.hero.y * p.u, 1, { speed: 30, life: 0.9, size: 0.06 * p.u + 3, spread: 1.2, angle: -Math.PI / 2, gravity: -90, up: 1, drag: 2, layer: 'front' });
        }
      }
    }

    // ---------------- frame ----------------
    draw(mode) {
      const g = this.ctx, px = this.px, VW = this.VW, VH = this.VH, w = this.world;
      g.setTransform(1, 0, 0, 1, 0, 0);
      const cx = this.camX(), v = this.vis;
      if (v.t < 1) { this.drawScene(g, v.prev, 1, cx); this.drawScene(g, v.cur, v.t, cx); } else this.drawScene(g, v.cur, 1, cx);
      const Pa = ZONE_INFO[v.prev].pal, Pb = ZONE_INFO[v.cur].pal, t = v.t;
      const P = t >= 1 ? Pb : { path: mix(Pa.path, Pb.path, t), pathEdge: mix(Pa.pathEdge, Pb.pathEdge, t), divider: mix(Pa.divider, Pb.divider, t), floorFar: mix(Pa.floorFar, Pb.floorFar, t) };
      const sh = this.shake > 0 ? this.shake * 10 : 0;
      g.setTransform(px, 0, 0, px, sh ? (Math.random() - 0.5) * sh * px : 0, sh ? (Math.random() - 0.5) * sh * px : 0);
      const wx = this.weather;
      if (wx) this.drawParticles(g, 'back');
      let items = null;
      if (w) {
        this.drawPath(g, P, cx);
        items = this._items(cx);
        for (const it of items) this.drawItem(g, it, cx);
      }
      if (wx) {
        this.drawParticles(g, 'front');
        if (wx.ambient && wx.ambient.tint) { g.fillStyle = wx.ambient.tint; g.fillRect(0, 0, VW, VH); }
      }

      const vk = VW + 'x' + VH + '|' + v.cur;
      if (!this._vig || this._vig.k !== vk) {
        const vg = g.createRadialGradient(VW / 2, VH * 0.55, Math.min(VW, VH) * 0.45, VW / 2, VH * 0.55, Math.max(VW, VH) * 0.85);
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, Pb.vig);
        this._vig = { k: vk, g: vg };
      }
      if (w) this.drawLight(g, items, cx);
      if (!this._lightOn) { g.fillStyle = this._vig.g; g.fillRect(0, 0, VW, VH); }   // the darkness layer already darkens the edges
      if (wx) this.drawGlows(g);
      if (w) this.drawJuice(g);
      if (this.flash > 0) { g.globalAlpha = Math.min(0.6, this.flash); g.fillStyle = this.flashCol; g.fillRect(0, 0, VW, VH); g.globalAlpha = 1; }
      g.setTransform(px, 0, 0, px, 0, 0);
      if (w && (mode === 'playing' || mode === 'paused' || mode === 'over')) this.drawHud(g, mode);
      if (w && mode === 'playing') { this.drawBanner(g); this.drawHints(g); }
      if (this.debug && w) this.drawDebug(g, cx);
    }
    drawParticles(g, layer) {
      const ps = this.weather.particles;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]; if (p.glow || p.layer !== layer || p.alpha <= 0.01 || p.size < 1) continue;
        this.drawSpr(g, 'p_' + p.sprite, p.x, p.y, p.size, p.size, 0.5, 0.5, p.rot || 0, p.flipX ? -1 : 1, 1, p.alpha);
      }
    }
    /* a cached soft round glow (64 px, rgb at the centre → transparent), drawn with 'lighter' — far cheaper than a gradient per item */
    _glow(rgb) {
      const k = rgb.join(','), m = this._glows || (this._glows = {});
      if (m[k]) return m[k];
      const c = this._canvas(64, 64), d = c.getContext('2d'), gr = d.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(' + k + ',1)'); gr.addColorStop(0.45, 'rgba(' + k + ',0.45)'); gr.addColorStop(1, 'rgba(' + k + ',0)');
      d.fillStyle = gr; d.fillRect(0, 0, 64, 64);
      return (m[k] = c);
    }
    _glowAt(g, rgb, x, y, r, a) { if (a <= 0.01 || r < 1) return; g.globalAlpha = Math.min(1, a); g.drawImage(this._glow(rgb), x - r, y - r, 2 * r, 2 * r); }
    /* darkness (alpha from world.light, tinted palette.dark) as ONE full-screen radial-gradient fill whose clear centre is
     * Suki's light pool (it stretches down the trail when the lantern is lit); then additive glows for the lantern, the
     * cupcakes, glowing plankton on obstacles. (An offscreen layer with cut-out holes cost ≈ 30 ms a frame on a
     * software-rendered phone-size canvas; this costs about one vignette.) */
    drawLight(g, items, cx) {
      const w = this.world, dark = clamp((1 - (w.light == null ? 1 : w.light)) * 0.92, 0, 0.75);
      this._lightOn = dark > 0.02;
      if (!this._lightOn) return;
      const VW = this.VW, VH = this.VH;
      const Pa = ZONE_INFO[this.vis.prev].pal, Pb = ZONE_INFO[this.vis.cur].pal;
      const dc = hex(this.vis.t >= 1 ? Pb.dark : '#' + mix(Pa.dark, Pb.dark, this.vis.t).match(/\d+/g).map(v => (+v).toString(16).padStart(2, '0')).join(''));
      const L = w.lantern || 0, H = w.hero, hx = lerp(H.prevX, H.x, w.alpha || 0), hy = lerp(H.prevY, H.y, w.alpha || 0);
      const ph = this.proj(hx, hy + 0.35, 0, cx), ahead = this.proj(hx * 0.8, 0, 4, cx), flick = 1 + 0.03 * Math.sin(this.time * 17) + 0.02 * Math.sin(this.time * 7.3);
      this._lanternAt = ph;
      const cxp = lerp(ph.sx, ahead.sx, 0.45 * L), cyp = lerp(ph.sy, ahead.sy, 0.45 * L);
      const R = this.laneW0 * (1.25 + 1.6 * L) * flick, sy = 0.8 - 0.15 * L, k = 0.55 + 0.45 * L;   // k: how clear the pool's centre is
      const col = a => 'rgba(' + dc.join(',') + ',' + a.toFixed(3) + ')';
      g.save();
      g.translate(cxp, cyp); g.scale(1, sy);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
      gr.addColorStop(0, col(dark * (1 - k))); gr.addColorStop(0.5, col(dark * (1 - 0.6 * k))); gr.addColorStop(1, col(dark));
      g.fillStyle = gr; g.fillRect(-cxp - 2, -cyp / sy - 2, VW + 4, VH / sy + 4);
      g.restore();
      g.save(); g.globalCompositeOperation = 'lighter';
      const pearl = this.proj(hx, hy, 0, cx), noPearl = H.mood === 'ouch' || H.mood === 'happy' || SR.Assets.hasCustom('hero');
      if (L > 0.01 && !noPearl) this._glowAt(g, [255, 236, 170], pearl.sx + 0.215 * pearl.u, pearl.sy - 0.62 * pearl.u, this.laneW0 * 0.45 * flick * (1 + 0.4 * (this.lanternPop || 0)), 0.38 * L);
      if (items) for (const it of items) {
        if (it.t !== 'obj' || it.o.state === 'gone') continue;
        const kd = it.o.kind, f = this.fade(it.z); if (f <= 0) continue;
        if (kd === 'cake' && it.o.state === 'live') {   // cakes glow softly in the dark (never over Suki)
          const p = this.proj(it.x, it.y, it.z, cx);
          if (it.z < 3.5 && Math.abs(p.sx - ph.sx) < 0.75 * this.laneW0) continue;
          this._glowAt(g, hex(CAKE_COL[it.o.variant % 3]), p.sx, p.sy, Math.max(6, p.u * 0.45), f * dark * (0.5 + 0.4 * L));
        } else if (kd !== 'cake' && kd !== 'magnet' && it.z > 3 && L > 0.2) {   // glowing plankton on obstacles: their outlines glimmer in the dark
          const h = kd === 'tower' ? 1.5 : kd === 'blocks' ? 0.4 : 0.6, wdt = kd === 'blocks' ? 0.42 : 0.3;
          for (let i = 0; i < 4; i++) {
            const tw = 0.5 + 0.5 * Math.sin(this.time * (2.3 + i * 0.7) + it.o.id * 1.9 + i);
            const p = this.proj(it.x + (hash(it.o.id * 4 + i) - 0.5) * 2 * wdt, (kd === 'ball' ? it.y : 0) + hash(it.o.id * 4 + i + 0.5) * h, it.z, cx);
            this._glowAt(g, [150, 235, 255], p.sx, p.sy, Math.max(4, p.u * 0.18), 0.75 * tw * L * f);
          }
        }
      }
      g.restore();
    }
    /* fireflies (weather particles with glow) above the darkness: a cached soft additive halo + the sprite */
    drawGlows(g) {
      const ps = this.weather.particles;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ps.length; i++) { const p = ps[i]; if (p.glow && p.alpha > 0.01 && p.size >= 1) this._glowAt(g, [160, 232, 255], p.x, p.y, p.size * 1.6, p.alpha * 0.5); }
      g.restore();
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]; if (!p.glow || p.alpha <= 0.01 || p.size < 1) continue;
        this.drawSpr(g, 'p_' + p.sprite, p.x, p.y, p.size, p.size, 0.5, 0.5, p.rot || 0, p.flipX ? -1 : 1, 1, p.alpha);
      }
    }
    drawJuice(g) {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const t of this.texts) {
        const life = t.big ? 1.8 : 0.9, k = t.t / life, a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        const y = t.y - (t.big ? 18 : 40) * Math.min(1, t.t / 0.5), fs = t.big ? 28 : 22, pop = 1 + 0.3 * Math.max(0, 1 - t.t / 0.15);
        g.globalAlpha = Math.max(0, a); g.font = '900 ' + Math.round(fs * pop) + 'px ' + FONT;
        g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(70,40,20,.75)'; g.strokeText(t.s, t.x, y);
        g.fillStyle = t.col; g.fillText(t.s, t.x, y);
      }
      g.globalAlpha = 1;
      const hp = this._hudCake || { x: 40, y: 80 };
      for (const f of this.flyers) {
        const T = f.small ? 0.4 : 0.55, k = Math.min(1, f.t / T), e = k * k * (3 - 2 * k), to = f.to === 'mag' ? (this._hudMag || hp) : hp;
        const x = lerp(f.x, to.x, e), y = lerp(f.y, to.y, e) - Math.sin(k * Math.PI) * 60, s = f.small ? lerp(24, 18, e) : lerp(34, 22, e);
        if (f.key) this.drawSpr(g, f.key, x, y, s * 1.2, s * 1.2, 0.5, 0.5, k * TAU);
        else this.drawSpr(g, SR.Assets.hasCustom('cake') ? 'custom:cake' : 'cake_' + f.v, x, y, s, s, 0.5, 0.5);
      }
    }
    _rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
    _pill(g, x, y, w, h) {
      const night = this.vis.cur >= 2 && (!this.world || (this.world.light || 1) < 0.7);
      g.fillStyle = night ? 'rgba(10,14,40,.6)' : 'rgba(255,248,232,.78)';
      g.strokeStyle = night ? 'rgba(200,210,255,.35)' : 'rgba(107,74,43,.35)'; g.lineWidth = 2;
      this._rr(g, x, y, w, h, h / 2); g.fill(); g.stroke();
    }
    drawHud(g) {
      const w = this.world, I = this.ins, night = (w.light || 1) < 0.7, ink = night ? '#fff6e3' : '#5a3a1e';
      const x0 = I.left + 12, y0 = I.top + 10;
      const n = w.maxHearts || 3, hs = 26, gap = 4;
      this._pill(g, x0, y0, n * (hs + gap) + 14, 38);
      for (let i = 0; i < n; i++) {
        const full = i < w.hearts, pulse = (i === w.hearts || i === w.hearts - 1) ? this.heartPulse : 0, s = hs * (1 + 0.3 * pulse);
        this.drawSpr(g, full ? 'heart' : 'heart_empty', x0 + 7 + i * (hs + gap) + hs / 2, y0 + 19, s, s, 0.5, 0.5);
      }
      const y1 = y0 + 46;
      this._pill(g, x0, y1, 196, 38);
      const ss = 28 * (1 + 0.35 * this.cakePulse);
      this._hudCake = { x: x0 + 22, y: y1 + 19 };
      this.drawSpr(g, SR.Assets.hasCustom('cake') ? 'custom:cake' : 'cake_0', x0 + 22, y1 + 19, ss, ss, 0.5, 0.5);
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '900 22px ' + FONT; g.fillStyle = ink;
      g.fillText(String(w.cakes || 0), x0 + 40, y1 + 20);
      g.font = '800 16px ' + FONT; g.globalAlpha = 0.8; g.textAlign = 'right'; g.fillText(String(w.score) + ' pts', x0 + 186, y1 + 20); g.globalAlpha = 1;
      // the magnet timer: a pill under the score with the magnet and a shrinking red bar (blinks in the last 1.5 s)
      this._magPill = null;
      if (w.magnet) {
        const m = w.magnet, y2 = y1 + 46, k = clamp(m.t / Math.max(0.1, m.dur), 0, 1), bl = m.warn && Math.floor(this.time * 8) % 2;
        this._pill(g, x0, y2, 150, 34);
        this._magPill = { x0, y0: y2, x1: x0 + 150, y1: y2 + 34 }; this._hudMag = { x: x0 + 20, y: y2 + 17 };
        const ms = 28 * (1 + 0.35 * (this.magPop || 0));
        this.drawSpr(g, 'magnet', x0 + 20, y2 + 17, ms, ms, 0.5, 0.5, Math.sin(this.time * 4) * 0.15);
        g.fillStyle = night ? 'rgba(255,255,255,.18)' : 'rgba(107,74,43,.18)'; this._rr(g, x0 + 40, y2 + 12, 98, 10, 5); g.fill();
        g.fillStyle = bl ? '#ffd0da' : '#ff4f6d'; this._rr(g, x0 + 40, y2 + 12, Math.max(10, 98 * k), 10, 5); g.fill();
      }
      // biome progress (gravity badge + bar); in portrait it sits under the buttons row on the right
      const bw = Math.min(250, this.VW * (this.portrait ? 0.5 : 0.3));
      const bx = this.portrait ? this.VW - I.right - 12 - bw - 8 : this.VW / 2 - bw / 2, by = this.portrait ? Math.max(y0 + 76, this._hudBottom() + 10) : y0 + 4;
      this._pill(g, bx - 8, by - 4, bw + 16, 38);
      this._biomePill = { x0: bx - 8, y0: by - 4, x1: bx + bw + 8, y1: by + 34 };   // read by the layout tests
      const bk = 32 * (1 + 0.3 * this.gravPulse), gz = (w.zone != null ? w.zone : (w.level || 0) % 4);
      this.drawSpr(g, 'tod_' + gz, bx + 14, by + 15, bk, bk, 0.5, 0.5, Math.sin(this.time * 2.5) * 0.08);
      const tx = bx + 36, tw = bw - 44;
      g.font = '900 15px ' + FONT; g.fillStyle = ink; g.textAlign = 'left';
      g.fillText('Level ' + ((w.level || 0) + 1) + ' · ' + ZONE_INFO[gz].label, tx, by + 7);
      g.fillStyle = night ? 'rgba(255,255,255,.18)' : 'rgba(107,74,43,.18)';
      this._rr(g, tx, by + 17, tw, 9, 4.5); g.fill();
      g.fillStyle = '#2ec4b6';
      this._rr(g, tx, by + 17, Math.max(9, tw * clamp(w.progress || 0, 0, 1)), 9, 4.5); g.fill();
    }
    drawBanner(g) {
      const VW = this.VW;
      const topY = this.portrait ? this.ins.top + 150 : this.horizonY - 82;
      if (this.banner) {
        const b = this.banner, t = b.t, a = t < 0.35 ? t / 0.35 : t > 2.6 ? Math.max(0, 1 - (t - 2.6) / 0.6) : 1;
        const y = topY - (1 - Math.min(1, t / 0.35)) * 20;
        const info = ZONE_INFO[b.s], bw = Math.min(VW - 40, 460), bh = 76;
        g.globalAlpha = a;
        g.fillStyle = '#fff6e3'; g.strokeStyle = '#a8875a'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(VW / 2 - bw / 2, y); g.lineTo(VW / 2 + bw / 2, y); g.lineTo(VW / 2 + bw / 2 - 14, y + bh / 2); g.lineTo(VW / 2 + bw / 2, y + bh); g.lineTo(VW / 2 - bw / 2, y + bh); g.lineTo(VW / 2 - bw / 2 + 14, y + bh / 2); g.closePath(); g.fill(); g.stroke();
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '800 15px ' + FONT; g.fillStyle = '#2a8f86';
        g.fillText('Level ' + ((b.level || 0) + 1) + (b.loop ? '  ·  day ' + (b.loop + 1) : ''), VW / 2, y + 22);
        g.font = '900 ' + (bw < 400 ? 24 : 28) + 'px ' + FONT; g.fillStyle = '#5a3a1e';
        g.fillText(info.name, VW / 2, y + 50);
        g.globalAlpha = 1;
      }
      if (this.gravMsg > 0 && (!this.banner || this.banner.t > 2.4)) {
        const a = Math.min(1, this.gravMsg / 0.4), y = this.portrait ? topY + 110 : topY + 38;
        const z = this.world ? this.world.zone % 4 : 0, s = (z === 0 && !(SR.Game && SR.Game.isTouch)) ? 'Use ← → to change lanes! Grab the magnet!' : ZONE_INFO[z].hint;
        g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 ' + (VW < 700 ? 20 : 24) + 'px ' + FONT;
        g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = 'rgba(21,88,102,.9)'; g.fillStyle = '#ffe9b0';
        g.strokeText(s, VW / 2, y); g.fillText(s, VW / 2, y);
        g.globalAlpha = 1;
      }
    }
    drawHints(g) {
      if (!this.hintOn || (this.banner && this.banner.t < 2.4)) return;
      const t = this._hintT, a = Math.min(1, t / 0.5) * (t > 11 ? Math.max(0, 1 - (t - 11)) : 1);
      if (a <= 0) return;
      const VW = this.VW, y = this.VH - (this.portrait ? 60 : 30) - this.ins.bottom, touch = SR.Game && SR.Game.isTouch;
      g.globalAlpha = a * 0.92; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (touch) {
        const labels = ['◀ tap', '▲ hop', 'tap ▶'];
        for (let i = 0; i < 3; i++) {
          const x = VW * (i + 0.5) / 3;
          this._pill(g, x - 56, y - 18, 112, 36);
          g.font = '900 17px ' + FONT; g.fillStyle = this.vis.cur === 3 ? '#fff' : '#5a3a1e'; g.fillText(labels[i], x, y);
        }
      } else {
        this._pill(g, VW / 2 - 200, y - 18, 400, 36);
        g.font = '900 16px ' + FONT; g.fillStyle = this.vis.cur === 3 ? '#fff' : '#5a3a1e';
        g.fillText('←  →  change lanes      ↑ / Space  swim-hop', VW / 2, y);
      }
      g.globalAlpha = 1;
    }
    drawDebug(g, cx) {
      const w = this.world;
      g.strokeStyle = 'rgba(255,0,0,.8)'; g.lineWidth = 1;
      for (const o of w.objects) {
        if (o.state === 'gone' || o.z > ZMAX || o.z < ZMIN) continue;
        const a = this.proj(o.x - o.w, 0, o.z - o.d, cx), b = this.proj(o.x + o.w, o.h, o.z - o.d, cx);
        g.strokeRect(a.sx, b.sy, b.sx - a.sx, a.sy - b.sy);
      }
      g.fillStyle = '#000'; g.font = '12px monospace'; g.textAlign = 'left';
      g.fillText('dist ' + w.dist.toFixed(1) + ' v ' + w.speed.toFixed(2) + ' obj ' + w.objects.length + ' vis ' + (w.vis || 0).toFixed(1) + ' light ' + (w.light || 0).toFixed(2) + ' lantern ' + (w.lantern || 0).toFixed(2), 10, this.VH - 10);
    }
  }
  Renderer.ZONE_INFO = ZONE_INFO;
  Renderer.PAL = PAL;
  SR.Renderer = Renderer;
})(window.SR = window.SR || {});
