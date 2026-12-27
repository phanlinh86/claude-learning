/* DDO.Renderer — Drizzle's Deep Orchard on a 2D canvas (DESIGN §2, §5).
 * The board (6×5 cells, world units u, y up) is mapped to the screen with cell size C: sx(x) = bx + x·C,
 * sy(y) = by + 5C − y·C. Landscape: the board in the middle, the combo vine in the left panel, the zone, basket,
 * next piece and Mo's badge in the right panel. Portrait: the panels sit in a band above Drizzle.
 * Per zone the sky, far and near layers AND the garden bed (frame + soil tiles) are pre-rendered once into
 * device-pixel canvases and blitted pixel-exact. A zone change is a "Dig down!": the old scene slides up and out
 * while the new one comes up from below. Everything that moves is lerped with world.alpha.
 * Juice: pop springs, sway, hop squash, raindrop stretch, splash rings, soil puffs, the harvest shake and the apples'
 * ballistic flight into the basket, the growing vine (leaves unfurl, flowers bloom, wilts droop), popups, flash. */
(function (DDO) {
  'use strict';
  const PAL = {   // overridden by levels/palette.json (environment artist)
    orchard: { skyTop: '#6aa9d8', skyBottom: '#d9ecdc', ink: '#24384c', bar: '#f6fbff', glow: '#ffd86a', ground: '#6e9a48', ground2: '#56793a', frame: '#a8774a', frameDark: '#6e4a2c', frameLight: '#d2a874', hover: '#fff1a6' },
    burrow:  { skyTop: '#6e4c34', skyBottom: '#5a3c28', ink: '#3e2616', bar: '#fff4e4', glow: '#ffb45c', ground: '#5c3f2a', ground2: '#46301f', frame: '#9a7048', frameDark: '#5e3e22', frameLight: '#c49a6a', hover: '#ffe3a0' },
    cellar:  { skyTop: '#4a3324', skyBottom: '#5e5046', ink: '#3c2618', bar: '#fff2de', glow: '#ffc46a', ground: '#6a5c50', ground2: '#4e433a', frame: '#8e8478', frameDark: '#5a524a', frameLight: '#b8aea0', hover: '#ffdc8c' },
    grotto:  { skyTop: '#1c1838', skyBottom: '#1f4a52', ink: '#22264a', bar: '#eef5ff', glow: '#7ff2dc', ground: '#2e4a4c', ground2: '#223638', frame: '#5c5488', frameDark: '#38325c', frameLight: '#8a82b8', hover: '#a4fbe6' }
  };
  const ZONE_INFO = [
    { key: 'orchard', name: 'Sunny Orchard', sub: 'Plant three together!', hint: 'Plant a square · 3 the same grow up' },
    { key: 'burrow', name: 'Rabbit Burrows', sub: 'Pebbles in the soil!', hint: '3 pebbles make a shiny crystal' },
    { key: 'cellar', name: 'Root Cellar', sub: 'Deeper and cosier', hint: 'Keep the vine growing for big points' },
    { key: 'grotto', name: 'Glow-worm Grotto', sub: 'The deepest, glowiest zone!', hint: 'Rainbow drops join any group' }
  ];
  const syncInfo = () => ZONE_INFO.forEach(z => { const p = PAL[z.key]; z.top = p.skyTop; z.bottom = p.skyBottom; z.pal = p; });
  syncInfo();
  const PIECE_KEY = ['piece_seed', 'piece_sprout', 'piece_sapling', 'piece_tree'];
  const pieceKey = p => !p ? null : p.kind === 'plant' ? PIECE_KEY[Math.max(0, Math.min(3, p.tier))] : 'piece_' + p.kind;
  const PIECE_NAME = { seed: 'seed', sprout: 'sprout', sapling: 'sapling', tree: 'apple tree', pebble: 'pebble', crystal: 'crystal', rainbow: 'rainbow drop' };
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const popSpring = t => t <= 0 ? 0 : 1 - Math.exp(-11 * t) * Math.cos(17 * t);   // 0 → 1 with one ≈ 1.15 overshoot
  const COLS = 6, ROWS = 5;
  const PIECE_S = 0.94;
  const TIER_S = [0.88, 0.94, 1.0, 1.08];
  const tierScale = p => p && p.kind === 'plant' ? TIER_S[Math.max(0, Math.min(3, p.tier))] : 1;         // piece art size in cells (art 120: soil mound bottom at y 108 → 0.9 of the box)
  const BASE_AY = 108 / 120;
  const DESCEND_T = 1.6;
  const CFG = () => (DDO.World && DDO.World.CONFIG) || { DRIZZLE_Y: 6.15, DROP_Y0: 5.75, HARVEST_T: 1.1, CRYSTAL_T: 0.7, MOLE_T: 1.4, CLEAR_T: 2.6, DRY_LIMIT: 3, COMBO_MAX: 12, COMBO_PER_FLOWER: 3 };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.world = null; this.weather = null;
      this.texts = []; this.flyers = []; this.rings = []; this.apples = [];
      this.time = 0; this.shake = 0; this.flash = 0; this.flashCol = '#fffbe8';
      this.vis = { cur: 0, prev: 0, t: 1, dur: DESCEND_T };
      this.banner = null; this.basketPulse = 0; this.multPulse = 0; this.fullPulse = 0; this.giftPulse = 0;
      this.leafBorn = new Array(12).fill(-9); this.shownCombo = 0; this.shownApples = 0;
      this.hover = null;   // {c, r} from the pointer (main.js)
      this.VW = 960; this.VH = 540; this.ins = { top: 0, right: 0, bottom: 0, left: 0 };
      this._bg = new Map(); this._spr = new Map();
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
      const dpr = window.devicePixelRatio || 1, touch = !!(DDO.Game && DDO.Game.isTouch);
      let px = v.s * dpr;
      const cap = touch ? 3.2e6 : 1920 * 1080;
      if (v.VW * v.VH * px * px > cap) px = Math.sqrt(cap / (v.VW * v.VH));
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = Math.max(0.5, px);
      c.width = Math.round(v.VW * this.px); c.height = Math.round(v.VH * this.px);
      this._bg.clear(); this._spr.clear();
      this.portrait = v.VH > v.VW;
      this.layout();
      this._syncLetterbox();
      const hud = document.getElementById('hud'), toast = document.getElementById('toast');
      const I = v.ins, S = v.s;
      const uc = Math.min(window.innerWidth / 100, window.innerHeight * 0.0178), btn = Math.max(44, uc * 4);
      this._btnL = v.VW - I.right - 8 - (2 * btn + 0.8 * uc) / S - 10;   // logical x where the pause / mute buttons begin
      this._btnB = I.top + 5 + btn / S;                                  // … and where they end (logical y)
      if (hud) { hud.style.top = (v.top + (I.top + 5) * S) + 'px'; hud.style.right = (v.left + (I.right + 8) * S) + 'px'; }
      if (toast) toast.style.bottom = (v.top + (I.bottom + 40) * S) + 'px';
      this._syncWeather();
      DDO.Assets.setScale(this.px);
      if (this.vis) this.prewarm((this.vis.cur + 1) % 4);
    }

    /* board rectangle + panel anchors in logical px (DESIGN §2) */
    layout() {
      const W = this.VW, H = this.VH, I = this.ins;
      const L = this.L = {};
      if (!this.portrait) {
        const bottom = H - 12 - I.bottom;
        const C = Math.floor(Math.min(96, (bottom - I.top - 18) / 6.62, (W - I.left - I.right - 2 * 205) / 6));
        this.C = Math.max(30, C);
        this.bx = Math.round((W - 6 * this.C) / 2); this.by = Math.round(bottom - 5 * this.C);
        const lx0 = I.left, lx1 = this.bx - 14, rx0 = this.bx + 6 * this.C + 14, rx1 = W - I.right;
        L.vertical = true;
        L.left = { x: (lx0 + lx1) / 2, w: lx1 - lx0 };
        L.right = { x: (rx0 + rx1) / 2, w: rx1 - rx0 };
        const top = Math.max(this.by - 0.4 * this.C, I.top + 64);
        L.zone = { x: L.right.x, y: top + 10 };
        L.basket = { x: L.right.x, y: top + 56 + 0.75 * this.C, s: clamp(L.right.w * 0.62, 90, 150) };
        { const r = clamp(this.C * 0.62, 34, 56); L.next = { x: L.right.x, y: Math.min(bottom - r - 8, L.basket.y + L.basket.s * 0.36 + r + 84), r }; }
        const two = L.right.w >= 170;
        if (two) L.next.x = L.right.x - Math.min(L.right.w * 0.18, 40);
        L.mo = { x: two ? L.right.x + Math.min(L.right.w * 0.3, 72) : -999, y: L.next.y, s: 54 };
        L.badge = { x: L.left.x, y: top + 22 };
        L.vine = { x0: L.left.x, y0: bottom - 6, x1: L.left.x, y1: top + 92 };
        L.dry = { x: L.left.x, y: top + 66 };
        L.score = { x: I.left + 10, y: I.top + 8 };
      } else {
        const bottom = H - Math.max(16, 0.02 * H) - I.bottom;
        this.C = Math.floor(Math.min((W - 36 - I.left - I.right) / 6, (bottom - I.top - 320) / 6.62));
        this.bx = Math.round((W - 6 * this.C) / 2); this.by = Math.round(bottom - 5 * this.C);
        const dTop = bottom - 6.7 * this.C;
        const A0 = I.top + 70, span = Math.max(260, dTop - 20 - A0);
        L.vertical = false;
        L.zone = { x: W / 2, y: A0 + Math.min(40, span * 0.08) };
        const bs = clamp(Math.min(span * 0.36, (dTop - 40 - (A0 + 80)) / 1.36 - 60), 90, 180);
        L.basket = { x: W * 0.3, y: L.zone.y + 40 + bs * 0.5 + Math.max(0, span * 0.12 - 20), s: bs };
        L.next = { x: W * 0.66, y: L.basket.y + bs * 0.05, r: clamp(bs * 0.38, 44, 64) };
        L.mo = { x: W * 0.88, y: L.next.y, s: 58 };
        const vy = Math.min(dTop - 40, Math.max(L.basket.y + bs * 0.36 + 80, Math.min(dTop - 40, L.basket.y + bs * 0.36 + 150)));
        L.badge = { x: W - 54 - I.right, y: vy - 6 };
        L.vine = { x0: 30 + I.left, y0: vy, x1: W - 110 - I.right, y1: vy };
        L.dry = { x: W - 54 - I.right, y: vy + 36 };
        L.score = { x: I.left + 10, y: I.top + 8 };
      }
    }
    _syncLetterbox() {
      const p = PAL[ZONE_INFO[(this.vis ? this.vis.cur : 0) % 4].key];
      const st = document.getElementById('stage');
      if (st) st.style.background = 'linear-gradient(' + p.skyTop + ',' + p.skyBottom + ' 70%,' + p.ground2 + ')';
    }
    _syncWeather() { const wx = this.weather; if (wx) { if (wx.resize) wx.resize(this.VW, this.VH); if (wx.setGround) wx.setGround(this.VH - 4); } }
    _measureHud() {}
    toLogical(cx, cy) { const r = this.canvas.getBoundingClientRect(); return [(cx - r.left) / r.width * this.VW, (cy - r.top) / r.height * this.VH]; }
    /* logical px → board cell {c, r} (r null when above the board in Drizzle's lane), or null when off the board */
    toCell(lx, ly) {
      const C = this.C, c = Math.floor((lx - this.bx) / C), r = Math.floor((this.by + 5 * C - ly) / C);
      if (c < 0 || c >= COLS) return null;
      if (r >= ROWS && ly > this.sy(CFG().DRIZZLE_Y + 0.9)) return { c, r: null };
      if (r < 0 || r >= ROWS) return null;
      return { c, r };
    }
    cellCenter(c, r) { return [this.sx(c + 0.5), this.sy(r + 0.5)]; }
    cellToClient(c, r) { const [x, y] = this.cellCenter(c, r), b = this.canvas.getBoundingClientRect(); return [b.left + x / this.VW * b.width, b.top + y / this.VH * b.height]; }
    attach(world, weather) {
      this.world = world; this.weather = weather; this.texts.length = 0; this.flyers.length = 0; this.rings.length = 0; this.apples.length = 0;
      this.banner = null; this.shake = 0; this.flash = 0; this.basketPulse = 0; this.multPulse = 0; this.fullPulse = 0; this.giftPulse = 0;
      this.shownCombo = world ? world.combo : 0; this.shownApples = world ? world.apples : 0; this.leafBorn.fill(-9); this.hover = null;
      this._digStarted = false;
      this._syncWeather();
    }
    setLevel(i, instant) {
      i = ((i % 4) + 4) % 4;
      this.prewarm((i + 1) % 4);
      if (instant) { this.vis = { cur: i, prev: i, t: 1, dur: DESCEND_T }; this._syncLetterbox(); return; }
      if (i === this.vis.cur) return;
      this.descend(i, 1.2);
    }
    descend(i, dur) {
      i = ((i % 4) + 4) % 4;
      if (i === this.vis.cur) return;
      this.background(i);
      this.vis = { cur: i, prev: this.vis.t < 0.5 ? this.vis.prev : this.vis.cur, t: 0, dur: dur || DESCEND_T };
      this._syncLetterbox();
      this.prewarm((i + 1) % 4);
    }
    showBanner(z) { this.banner = { s: z, t: 0, loop: this.world ? this.world.loop || 0 : 0 }; }

    // ---------------- mapping ----------------
    sx(x) { return this.bx + x * this.C; }
    sy(y) { return this.by + 5 * this.C - y * this.C; }

    // ---------------- sprites ----------------
    spr(key, w, h) {
      const W = Math.max(4, Math.round(w)), H = Math.max(4, Math.round(h)), ck = key + '|' + W + '|' + H;
      let c = this._spr.get(ck);
      if (c) return c;
      c = DDO.Assets.sprite(key, W, H);
      if (c) { if (this._spr.size > 500) this._spr.clear(); this._spr.set(ck, c); }
      return c;
    }
    /* sprites are cached at quantised sizes (≈ 4 % steps) so springs and sways never re-rasterise every frame */
    q(s) { return Math.max(4, Math.round(Math.pow(1.04, Math.round(Math.log(Math.max(4, s)) / Math.log(1.04))))); }
    drawSpr(g, key, cx, cy, w, h, ax, ay, rot, sx, sy, alpha) {
      const qw = this.q(w), qh = Math.max(4, Math.round(qw * h / Math.max(1, w)));
      const c = this.spr(key, qw, qh); if (!c) return false;
      g.save();
      if (alpha != null && alpha < 1) g.globalAlpha *= alpha;
      g.translate(cx, cy);
      if (rot) g.rotate(rot);
      if (sx != null) g.scale(sx, sy);
      g.drawImage(c, -ax * w, -ay * h, w, h);
      g.restore();
      return true;
    }
    drawSlot(g, slot, defKey, cx, cy, bw, bh, ax, ay, rot, sx, sy, alpha) {
      if (DDO.Assets.hasCustom(slot)) {
        const [w, h] = DDO.Assets.fit(slot, bw, bh);
        return this.drawSpr(g, 'custom:' + slot, cx, cy + (ay - 0.5) * (bh - h), w, h, ax, ay, rot, sx, sy, alpha);
      }
      return this.drawSpr(g, defKey, cx, cy, bw, bh, ax, ay, rot, sx, sy, alpha);
    }

    // ---------------- pre-rendered zone scenes (device px) ----------------
    _slot(b) { return DDO.Assets.SLOTS[2 + b].id; }
    _custom(b) { return DDO.Assets.hasCustom(this._slot(b)); }
    _bgKey(b) { return b + '|' + this.VW + 'x' + this.VH + '|' + this.px.toFixed(3) + '|' + (DDO.Assets._ver || 0) + '|' + (this._custom(b) ? 1 : 0) + '|' + (DDO.Assets.img[DDO.Assets.ZONES[b] + '_sky'] ? 1 : 0); }
    prewarm(b) {
      const key = this._bgKey(b);
      if (this._bg.has(key) || (this._warmQ && this._warmQ.includes(b))) return;
      (this._warmQ = this._warmQ || []).push(b);
      const ric = window.requestIdleCallback || (f => setTimeout(f, 60));
      ric(() => { this._warmQ = this._warmQ.filter(x => x !== b); this.background(b); }, { timeout: 400 });
    }
    /* one opaque device-pixel canvas per zone: sky + far + near + the garden bed (frame and soil tiles) */
    background(b) {
      const key = this._bgKey(b);
      let bg = this._bg.get(key);
      if (bg) return bg;
      const A = DDO.Assets, n = A.ZONES[b], pal = PAL[n], P = this.px, W = this.VW, H = this.VH;
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * P)); c.height = Math.max(1, Math.round(H * P));
      const g = c.getContext('2d'); g.scale(P, P); g.imageSmoothingQuality = 'high';
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, pal.skyTop); gr.addColorStop(0.75, pal.skyBottom); gr.addColorStop(1, pal.ground2);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const custom = this._custom(b) ? A.custom[this._slot(b)] : null;
      const cover = (img, iw, ih) => { const s = Math.max(W / iw, H / ih); g.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s); };
      const k = this.portrait ? Math.max(0.9, W / 640) : Math.max(1, H / 540);
      const tile = (img, iw, ih, top) => {
        if (!img) return;
        const w = Math.round(iw * k * P) / P, h = ih * k;
        const x0 = Math.round((((W - w) / 2) % w - w) * P) / P;
        for (let x = x0; x < W; x += w) g.drawImage(img, x, top, w + 1 / P, h);
      };
      if (custom) {
        cover(custom, custom.width, custom.height);
        g.fillStyle = 'rgba(20,18,40,0.28)'; g.fillRect(0, 0, W, H);
      } else {
        if (A.img[n + '_sky']) cover(A.img[n + '_sky'], 960, 540);
        tile(A.img[n + '_far'], 960, 300, H - 64 * k - 300 * k);
        tile(A.img[n + '_near'], 960, 200, H - 200 * k);
      }
      // the garden bed: a soft shadow, a chunky frame (wood / stone per palette), the checkerboard of soil tiles
      const C = this.C, X = this.bx, Y = this.by, BW = 6 * C, BH = 5 * C, f = Math.max(8, Math.round(C * 0.16)), rad = f * 1.4;
      const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      g.save(); g.fillStyle = 'rgba(10,8,20,0.35)'; rr(X - f + 4, Y - f + 8, BW + 2 * f, BH + 2 * f, rad); g.fill(); g.restore();
      rr(X - f, Y - f, BW + 2 * f, BH + 2 * f, rad); g.fillStyle = pal.frameDark; g.fill();
      rr(X - f + 2, Y - f + 2, BW + 2 * f - 4, BH + 2 * f - 6, rad - 2); g.fillStyle = pal.frame; g.fill();
      g.fillStyle = pal.frameLight; g.globalAlpha = 0.55; rr(X - f + 5, Y - f + 4, BW + 2 * f - 10, f * 0.35, f * 0.2); g.fill(); g.globalAlpha = 1;
      g.save(); g.strokeStyle = pal.frameDark; g.globalAlpha = 0.45; g.lineWidth = 1.5;   // plank / stone joints
      for (let i = 1; i < 6; i++) { const x = X + i * C; g.beginPath(); g.moveTo(x, Y - f + 3); g.lineTo(x, Y - 3); g.moveTo(x, Y + BH + 3); g.lineTo(x, Y + BH + f - 4); g.stroke(); }
      g.restore();
      for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) {
        const im = A.img['tile_' + n + ((r + cc) % 2 ? '_b' : '_a')];
        const x = X + cc * C, y = Y + (ROWS - 1 - r) * C;
        if (im) g.drawImage(im, x, y, C + 0.5 / P, C + 0.5 / P); else { g.fillStyle = (r + cc) % 2 ? '#6a4a30' : '#7a5838'; g.fillRect(x, y, C, C); }
      }
      g.save(); g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1;
      for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(X + i * C, Y); g.lineTo(X + i * C, Y + BH); g.stroke(); }
      for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(X, Y + i * C); g.lineTo(X + BW, Y + i * C); g.stroke(); }
      g.restore();
      g.save(); const ig = g.createLinearGradient(0, Y, 0, Y + 14); ig.addColorStop(0, 'rgba(0,0,0,0.3)'); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; g.fillRect(X, Y, BW, 14); g.restore();
      bg = { c, b };
      this._bg.set(key, bg);
      if (this._bg.size > 5) { const first = this._bg.keys().next().value; this._bg.delete(first); }
      return bg;
    }
    drawScene(g, b, dy, alpha) {
      const bg = this.background(b), P = this.px, d = Math.round(dy * P);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = alpha;
      g.drawImage(bg.c, 0, d);
      g.restore();
    }

    // ---------------- events → juice ----------------
    onEvents(evts) {
      const w = this.world; if (!w) return;
      const C = this.C, wx = this.weather;
      const zone = DDO.Assets.ZONES[w.zone % 4];
      for (const e of evts) {
        switch (e.type) {
          case 'land': {
            const [X, Y] = this.cellCenter(e.c, e.r);
            const by = Y + 0.3 * C;
            this.rings.push({ x: X, y: by, r0: 0.1 * C, r1: 0.55 * C, t: 0, life: 0.35, col: '#bfe8ff', flat: true });
            if (wx) { wx.burst('drop', X, Y, 6); wx.burst('puff', X, by, 3); }
            this.squashAt = { c: e.c, r: e.r, t: this.time };
            break;
          }
          case 'merge': {
            const [X, Y] = this.cellCenter(e.c, e.r);
            const col = e.kind === 'pebble' || (e.result && e.result.kind === 'crystal') ? '#d8c4ff' : e.tier >= 3 ? '#ffd86a' : '#c8ff9a';
            this.rings.push({ x: X, y: Y, r0: 0.2 * C, r1: 0.95 * C, t: 0, life: 0.4, col });
            this.rings.push({ x: X, y: Y, r0: 0.1 * C, r1: 0.7 * C, t: -0.08, life: 0.35, col: '#ffffff' });
            if (wx) { wx.burst(zone === 'grotto' ? 'spore' : 'leaf', X, Y, 4 + Math.min(6, e.count)); wx.burst('sparkle', X, Y, 6); }
            if (e.points) this.popup(X, Y - 0.35 * C, '+' + e.points, e.mult > 1 ? '#ffe36a' : '#ffffff', e.mult > 1 ? 1.1 : 0.95);
            if (e.chain >= 2) this.popup(X, Y - 0.95 * C, 'Chain ×' + e.chain + '!', '#9ff0ff', 1.15);
            break;
          }
          case 'harvest': {
            const [X, Y] = this.cellCenter(e.c, e.r);
            const n = Math.min(9, e.apples), L = this.L.basket, ty = L.y - L.s * 0.18;
            for (let i = 0; i < n; i++) {
              const sx = X + (Math.random() - 0.5) * 0.7 * C, sy = Y - (0.1 + Math.random() * 0.4) * C;
              const T = 0.75 + i * 0.07 + Math.random() * 0.1, gpx = 9 * C;
              const tx = L.x + (Math.random() - 0.5) * L.s * 0.35;
              this.apples.push({ x: sx, y: sy, vx: (tx - sx) / T, vy: (ty - sy - 0.5 * gpx * T * T) / T, g: gpx, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 9, t: -i * 0.04, T, worth: i === n - 1 ? e.apples - (n - 1) : 1 });
            }
            if (wx) wx.burst(zone === 'grotto' ? 'spore' : 'leaf', X, Y - 0.3 * C, 8);
            this.popup(X, Y - 0.6 * C, '+' + e.apples + ' apples', '#ff8a7a', 1.2);
            if (e.points) this.popup(X, Y + 0.1 * C, '+' + e.points, '#ffe36a', 0.95);
            break;
          }
          case 'crystal': {
            const [X, Y] = this.cellCenter(e.c, e.r);
            this.rings.push({ x: X, y: Y, r0: 0.2 * C, r1: 1.2 * C, t: 0, life: 0.45, col: '#d8c4ff' });
            if (wx) { wx.burst('star', X, Y, 8); wx.burst('sparkle', X, Y, 8); }
            this.popup(X, Y - 0.4 * C, 'Crystal! +' + e.points, '#e2d0ff', 1.1);
            this.flash = 0.18; this.flashCol = '#efe6ff';
            break;
          }
          case 'rainbow': { const [X, Y] = this.cellCenter(e.c, e.r); if (wx) wx.burst('star', X, Y, 8); this.rings.push({ x: X, y: Y, r0: 0.2 * C, r1: 1.0 * C, t: 0, life: 0.4, col: '#ffe1ff' }); break; }
          case 'multUp': {
            this.multPulse = 1;
            const p = this.flowerPos(Math.min(3, e.mult - 2));
            if (p && wx) { wx.burst('petal', p[0], p[1], 10); wx.burst('sparkle', p[0], p[1], 6); }
            if (p) this.popup(p[0], p[1] - 30, 'Flower! ×' + e.mult, '#ffb3d9', 1.2);
            break;
          }
          case 'gift': { this.giftPulse = 1; const d = this.world.drizzle; this.popup(this.sx(d.x), this.sy(CFG().DRIZZLE_Y + 0.9), 'Rainbow drop!', '#ffe1ff', 1.1); break; }
          case 'wilt': {
            const p = this.flowerPos(Math.max(0, Math.min(3, (e.mult || 1) - 1)));
            if (p) { this.popup(p[0], p[1] - 26, 'The vine wilted…', '#ffd0d8', 0.85); this.flyers.push({ key: 'p_petal', x: p[0], y: p[1], vx: 20, vy: 10, g: 60, drag: 1.5, rot: 0, spin: 2, size: 18, life: 1.4, t: 0 }); }
            break;
          }
          case 'stray': {
            const [X, Y] = this.cellCenter(e.c, e.r);
            if (this.weather) this.weather.burst('crumb', X, Y, 6);
            this.rings.push({ x: X, y: Y + 0.3 * C, r0: 0.1 * C, r1: 0.6 * C, t: 0, life: 0.3, col: '#d6c2a8', flat: true });
            break;
          }
          case 'rescue':
            this.popup(this.VW / 2, this.sy(2.6), 'Mo the mole to the rescue!', '#ffe6b8', 1.15);
            for (const [c, r] of (e.cells || [])) { const [X, Y] = this.cellCenter(c, r); if (wx) wx.burst('crumb', X, Y, 4); }
            break;
          case 'nearFull': this.fullPulse = 1; break;
          case 'levelClear':
            this.flash = 0.35; this.flashCol = '#fffbe8';
            if (wx) for (let i = 0; i < 3; i++) wx.burst('sparkle', this.L.basket.x + (Math.random() - 0.5) * 80, this.L.basket.y - 20, 8);
            this._digStarted = false;
            break;
          case 'levelUp': this.showBanner(e.zone); this.shownApples = 0; this.apples.length = 0; this._digStarted = true; break;
          case 'gameOver': this.shake = 0.5; break;
        }
      }
    }
    popup(x, y, s, col, sc) {
      if (this.texts.length > 24) this.texts.shift();
      const same = this.texts.find(t => t.s === s && t.t < 0.5);
      if (same) { same.t = 0; same.x = x; same.y = y; return; }
      const top = this.by + 0.3 * this.C + 34, down = y < this.by + 1.5 * this.C;
      if (y < top && x > this.bx - 20 && x < this.bx + 6 * this.C + 20) y = top;
      for (let n = 0; n < 4; n++) {
        const hit = this.texts.some(t => t.t < 0.5 && Math.abs(t.x - x) < 120 && Math.abs(t.y - y) < 24);
        if (!hit) break; y += (down ? 26 : -26) * (sc || 1);
      }
      this.texts.push({ x, y, s, col, sc: sc || 1, t: 0, life: 1.2 });
    }

    update(dt) {
      this.time += dt;
      const v = this.vis, w = this.world;
      if (v.t < 1) { v.t = Math.min(1, v.t + dt / (v.dur || DESCEND_T)); if (v.t >= 1) this.trim(); }
      // the dig starts 1 s into the 'clear' celebration and lasts until the new board appears
      if (w && w.phase === 'clear' && !this._digStarted && w.clearT > 0.95) {
        this._digStarted = true;
        this.descend((w.zone + 1) % 4, Math.max(0.6, CFG().CLEAR_T - w.clearT));
      }
      this.shake = Math.max(0, this.shake - dt * 1.6);
      this.flash = Math.max(0, this.flash - dt * 1.8);
      this.basketPulse = Math.max(0, this.basketPulse - dt * 3);
      this.multPulse = Math.max(0, this.multPulse - dt * 1.5);
      this.fullPulse = Math.max(0, this.fullPulse - dt * 0.5);
      if (w && w.phase === 'aim' && w.emptyCount() <= 4) this.fullPulse = Math.max(this.fullPulse, 0.7);
      this.giftPulse = Math.max(0, this.giftPulse - dt * 0.8);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.4) this.banner = null; }
      // vine: leaves unfurl one by one (catching up 0.12 s apart), wilted ones drop off as falling leaves
      if (w) {
        const target = Math.min(12, w.combo | 0);
        this._vineT = (this._vineT || 0) - dt;
        if (this.shownCombo < target && this._vineT <= 0) { this.leafBorn[this.shownCombo] = this.time; this.shownCombo++; this._vineT = 0.12; }
        while (this.shownCombo > target) {
          this.shownCombo--;
          const p = this.leafPos(this.shownCombo);
          if (p) this.flyers.push({ key: 'vine_leaf', x: p[0], y: p[1], vx: (Math.random() - 0.5) * 40, vy: -20, g: 90, drag: 1.2, rot: p[2], spin: (Math.random() - 0.5) * 4, size: 22, life: 1.4, t: 0, sway: 1 });
        }
      }
      for (const f of this.flyers) {
        f.t += dt; f.vy += (f.g || 0) * dt;
        if (f.drag) { const d = Math.exp(-f.drag * dt); f.vx *= d; f.vy *= d; }
        f.x += f.vx * dt + (f.sway ? Math.sin(f.t * 5) * 30 * dt : 0); f.y += f.vy * dt; f.rot += f.spin * dt;
      }
      this.flyers = this.flyers.filter(f => f.t < f.life);
      for (const a of this.apples) {
        a.t += dt;
        if (a.t >= a.T && !a.done) { a.done = true; this.shownApples += a.worth; this.basketPulse = 1; if (DDO.Audio && DDO.Game && DDO.Game.mode !== 'title') DDO.Audio.play('appleIn'); }
      }
      this.apples = this.apples.filter(a => !a.done);
      if (w && !this.apples.length) this.shownApples = w.phase === 'clear' ? Math.max(this.shownApples, w.goal) : w.apples;
      for (const t of this.texts) t.t += dt;
      this.texts = this.texts.filter(t => t.t < t.life);
      for (const r of this.rings) r.t += dt;
      this.rings = this.rings.filter(r => r.t < r.life);
    }
    trim() {
      const keep = [this.vis.cur, (this.vis.cur + 1) % 4];
      for (const [k, bg] of this._bg) if (!keep.includes(bg.b)) this._bg.delete(k);
    }

    // ---------------- draw ----------------
    draw(mode) {
      const g = this.ctx, w = this.world, P = this.px;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = true;
      const v = this.vis;
      let boardDy = 0;
      if (v.t < 1 && v.prev !== v.cur) {
        // dig down: the old scene slides up and out, the new one comes up from below (edge to edge)
        const e = smooth(v.t), D = this.VH;
        const dOld = Math.round(-e * D * P) / P, dNew = Math.round((1 - e) * D * P) / P;
        this.drawScene(g, v.prev, dOld, 1);
        this.drawScene(g, v.cur, dNew, 1);
        g.setTransform(P, 0, 0, P, 0, 0);
        const seam = dNew;   // a band of soil crumbs along the seam
        g.fillStyle = 'rgba(60,40,24,0.55)'; g.fillRect(0, seam - 5, this.VW, 10);
        boardDy = w && w.phase === 'clear' ? dOld : dNew;
      } else this.drawScene(g, v.cur, 0, 1);
      let shx = 0, shy = 0;
      if (this.shake > 0) { const s = this.shake * 8; shx = Math.sin(this.time * 71) * s; shy = Math.cos(this.time * 53) * s; }
      g.setTransform(P, 0, 0, P, shx * P, shy * P);
      if (this.weather) this.drawParticles(g, 'back');
      if (w) {
        const a = w.alpha || 0;
        g.save(); g.translate(0, boardDy);
        if (mode !== 'title') this.drawHover(g, w);
        this.drawPieces(g, w, a);
        this.drawHops(g, w);
        this.drawMole(g, w);
        if (this.fullPulse > 0) this.drawFullWarn(g, w);
        g.restore();
        this.drawGuide(g, w, a, mode);
        this.drawDrop(g, w, a);
        this.drawDrizzle(g, w, a);
        this.drawFlyers(g);
        if (this.debug) this.drawDebug(g, w);
      }
      if (this.weather) this.drawParticles(g, 'front');
      g.setTransform(P, 0, 0, P, 0, 0);
      if (w && mode !== 'title') {
        this.drawPanels(g, w);
        this.drawApples(g);
        this.drawHud(g, w);
      }
      if (w) this.drawTexts(g);
      if (this.flash > 0) { g.save(); g.globalAlpha = Math.min(0.5, this.flash); g.fillStyle = this.flashCol; g.fillRect(0, 0, this.VW, this.VH); g.restore(); }
      if (w && mode !== 'title') { this.drawCenterText(g, w); this.drawHints(g, w, mode); }
      if (this.banner && mode !== 'title') this.drawBanner(g);
    }

    drawParticles(g, layer) {
      for (const p of this.weather.particles) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        const sx = (p.flipX ? -1 : 1) * (p.flap != null ? 0.35 + 0.65 * p.flap : 1);
        const glow = p.sprite === 'p_spore' || p.sprite === 'p_glow' || p.sprite === 'p_sparkle' || p.sprite === 'p_star';
        if (glow) { g.save(); g.globalCompositeOperation = 'lighter'; }
        this.drawSpr(g, p.sprite, p.x, p.y, p.size, p.size, 0.5, 0.5, p.rot, sx, 1, p.alpha);
        if (glow) g.restore();
      }
    }

    /* a piece (or null) at screen point (x, y) = its CELL CENTRE, size in px; opts: rot, sx, sy, alpha */
    drawPiece(g, p, x, y, size, rot, sx, sy, alpha) {
      const key = pieceKey(p); if (!key) return;
      const base = y + (BASE_AY - 0.5) * size;
      this.drawSpr(g, key, x, base, size, size, 0.5, BASE_AY, rot || 0, sx == null ? 1 : sx, sy == null ? 1 : sy, alpha);
    }
    shadow(g, x, y, rx, al) {
      g.save(); g.globalAlpha = al; g.fillStyle = '#1a0e06';
      g.beginPath(); g.ellipse(x, y, rx, rx * 0.28, 0, 0, TAU); g.fill(); g.restore();
    }
    drawPieces(g, w) {
      const C = this.C, S = PIECE_S * C, t = w.time, cfg = CFG();
      for (let r = ROWS - 1; r >= 0; r--) for (let c = 0; c < COLS; c++) {
        const p = w.grid[r] && w.grid[r][c]; if (!p) continue;
        const [X, Y] = this.cellCenter(c, r);
        const age = t - (p.born || 0), sq0 = this.squashAt;
        let s = popSpring(age + (p.born ? 0 : 1)), rot = Math.sin(t * 1.7 + p.id * 1.3) * (p.kind === 'plant' ? 0.045 : 0.012), sx = 1, sy = 1, al = 1;
        if (sq0 && sq0.c === c && sq0.r === r && age < 0.6) s = lerp(0.78, 1, popSpring(age));
        else if (age < 0.06 && p.born) s = Math.max(s, 0.05);
        // landing squash on the square that was just planted
        const sq = this.squashAt;
        if (sq && sq.c === c && sq.r === r) { const k = t - (p.born || 0); if (k < 0.3) { const e = Math.exp(-9 * k) * Math.sin(k * 24); sx = 1 + 0.16 * e; sy = 1 - 0.16 * e; } }
        if (p.leaving != null) {
          const lt = t - p.leaving;
          if (p.kind === 'plant' && p.tier >= 3) {          // harvest: swell, shake, then shrink away as the apples fly
            const T = cfg.HARVEST_T, k = lt / T;
            s *= 1 + 0.18 * easeOut(Math.min(1, k * 3));
            rot = Math.sin(lt * 32) * 0.16 * Math.exp(-lt * 1.2) * (k < 0.85 ? 1 : 0);
            if (k > 0.82) { const q = (k - 0.82) / 0.18; s *= 1 - 0.5 * q; al = 1 - q; }
            this.glow(g, X, Y, 0.8 * C, '#ffe9a0', 0.35 * Math.min(1, k * 4));
          } else if (p.kind === 'crystal') {
            const T = cfg.CRYSTAL_T, k = lt / T;
            s *= 1 + 0.12 * Math.sin(lt * 20); this.glow(g, X, Y, 0.9 * C, '#e6d8ff', 0.5 * k);
            if (k > 0.8) { s *= 1 + (k - 0.8) * 2; al = 1 - (k - 0.8) / 0.2; }
          } else {                                          // Mo digs it up: wobble, then sink into the soil
            const T = cfg.MOLE_T, k = lt / T;
            rot = Math.sin(lt * 26) * 0.1;
            if (k > 0.55) { const q = (k - 0.55) / 0.45; sy *= 1 - q; sx *= 1 - 0.3 * q; al = 1 - q * 0.6; }
          }
        }
        g.save(); g.globalAlpha = 0.26 * al; g.fillStyle = '#fff0d2'; g.beginPath(); g.ellipse(X, Y + 0.34 * C, 0.4 * C, 0.15 * C, 0, 0, TAU); g.fill(); g.restore();
        this.shadow(g, X, Y + 0.38 * C, 0.33 * C * Math.min(1, s), 0.22 * al);
        this.drawPiece(g, p, X, Y, S * s * tierScale(p), rot, sx, sy, al);
      }
    }
    drawHops(g, w) {
      const W = DDO.World, C = this.C, S = PIECE_S * C, a = w.alpha || 0;
      for (const h of w.hops) {
        const tt = Math.min(h.dur, h.t + a * (CFG().STEP || 1 / 120));
        const p = W.hopPos(h, tt), X = this.sx(p.x), Y = this.sy(p.y);
        const s = p.s, st = 1 + 0.12 * Math.sin(s * Math.PI);             // stretch at the top of the hop
        const [gx, gy] = this.cellCenter(h.fc + (h.tc - h.fc) * s, h.fr + (h.tr - h.fr) * s);
        this.shadow(g, gx, gy + 0.38 * C, 0.3 * C, 0.18);
        this.drawPiece(g, h.piece, X, Y, S * (1 - 0.25 * s), (h.tc - h.fc) * 0.25 * Math.sin(s * Math.PI), 1 / st, st, 1);
      }
    }
    drawMole(g, w) {
      const m = w.mole; if (!m) return;
      const C = this.C, k = m.t / m.dur;
      const up = k < 0.2 ? popSpring(k * 1.6) : k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1;
      const [X, Y] = this.cellCenter(m.c, m.r);
      const base = Y + 0.45 * C, s = 1.3 * C;
      g.save(); g.beginPath(); g.rect(X - s, base - 2 * s, 2 * s, 2 * s); g.clip();
      this.drawSpr(g, k > 0.6 ? 'mo_cheer' : 'mo_up', X, base + (1 - up) * s * 0.95, s, s, 0.5, 152 / 160, Math.sin(m.t * 18) * 0.06 * (k > 0.2 && k < 0.6 ? 1 : 0), 1, 1, 1);
      g.restore();
    }
    drawFullWarn(g, w) {
      const C = this.C, k = Math.min(1, this.fullPulse), f = Math.max(8, Math.round(C * 0.16));
      g.save(); g.globalAlpha = 0.95 * k * (0.55 + 0.45 * Math.sin(this.time * 7)); g.strokeStyle = '#ff3b3b'; g.lineWidth = 7;
      this.rrect(g, this.bx - f * 0.55, this.by - f * 0.55, 6 * C + f * 1.1, 5 * C + f * 1.1, f); g.stroke();
      g.globalAlpha = 0.22 * k; g.fillStyle = '#ff6b6b';
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!w.grid[r][c]) g.fillRect(this.sx(c) + 2, this.sy(r + 1) + 2, C - 4, C - 4);
      g.restore();
    }
    glow(g, x, y, r, col, al) {
      if (al <= 0.01) return;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(al, 0, 1);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore();
    }
    /* the hovered square glows; the pieces that would join pulse and point at it */
    hoverCell(w) {
      if (w.phase !== 'aim' || !w.current) return null;
      const h = (this.hover && this.hover.r != null) ? this.hover : w.cursor;
      if (!h || h.r == null || !w.isEmpty(h.c, h.r)) return null;
      return h;
    }
    drawHover(g, w) {
      const h = this.hoverCell(w); if (!h) return;
      const C = this.C, pal = PAL[DDO.Assets.ZONES[w.zone % 4]], [X, Y] = this.cellCenter(h.c, h.r);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
      g.save(); g.globalAlpha = 0.28 + 0.12 * pulse; g.fillStyle = pal.hover;
      g.fillRect(X - C / 2 + 3, Y - C / 2 + 3, C - 6, C - 6);
      g.globalAlpha = 0.9; g.strokeStyle = pal.hover; g.lineWidth = 3; g.setLineDash([8, 6]); g.lineDashOffset = -this.time * 20;
      g.strokeRect(X - C / 2 + 4, Y - C / 2 + 4, C - 8, C - 8); g.restore();
      // ghost of the piece that would land here
      this.drawPiece(g, w.current, X, Y, PIECE_S * C * 0.82, 0, 1, 1, 0.38);
      const pm = w.previewMerge(h.c, h.r); if (!pm) return;
      g.save(); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.globalAlpha = 0.6 + 0.35 * pulse;
      for (const [c, r] of pm.cells) {
        if (c === h.c && r === h.r) continue;
        const [x, y] = this.cellCenter(c, r);
        g.beginPath(); g.arc(x, y, 0.44 * C + pulse * 3, 0, TAU); g.stroke();
        const dx = X - x, dy = Y - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;   // a little arrow toward the square
        const ax = x + ux * 0.42 * C, ay = y + uy * 0.42 * C;
        g.beginPath(); g.moveTo(ax + ux * 9, ay + uy * 9); g.lineTo(ax - uy * 7, ay + ux * 7); g.lineTo(ax + uy * 7, ay - ux * 7); g.closePath(); g.fillStyle = '#ffffff'; g.fill();
      }
      g.restore();
      // what it grows into, as a little badge on the hovered square
      const res = pm.result; if (!res) return;
      const bx = X + 0.32 * C, byy = Y - 0.34 * C, br = 0.22 * C;
      g.save(); g.globalAlpha = 0.95; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx, byy, br, 0, TAU); g.fill();
      g.strokeStyle = '#5a9a3a'; g.lineWidth = 2; g.stroke(); g.restore();
      this.drawPiece(g, { kind: res.kind, tier: res.tier }, bx, byy, br * 1.9, 0, 1, 1, 1);
    }
    /* a dotted rain line from Drizzle down to the square she will plant */
    drawGuide(g, w, a, mode) {
      if (mode === 'title' || w.phase !== 'aim') return;
      const h = this.hoverCell(w); if (!h) return;
      const d = w.drizzle, x = this.sx(lerp(d.px, d.x, a)), X = this.sx(h.c + 0.5);
      if (Math.abs(x - X) > 0.3 * this.C) return;
      const y0 = this.sy(CFG().DROP_Y0 - 0.45), y1 = this.sy(h.r + 0.95);
      if (y1 <= y0) return;
      g.save(); g.fillStyle = '#e8f6ff'; g.globalAlpha = 0.75;
      const step = 0.22 * this.C, off = (this.time * 60) % step;
      for (let y = y0 + off; y < y1; y += step) { g.beginPath(); g.ellipse(X, y, 2.5, 4.5, 0, 0, TAU); g.fill(); }
      g.restore();
    }
    /* a piece inside the translucent raindrop; vy (u/s) stretches it along the fall */
    drawDrip(g, piece, x, y, scale, vy, wob) {
      const C = this.C, st = 1 + Math.min(0.22, Math.abs(vy || 0) * 0.018), w = 0.95 * C * scale;
      const rot = wob || 0;
      this.drawPiece(g, piece, x, y, PIECE_S * C * 0.8 * scale, rot, 1 / st, st, 1);
      this.drawSpr(g, 'raindrop', x, y, w, w * 140 / 120, 0.5, 82 / 140, rot, 1 / st, st, 0.6);
    }
    drawDrop(g, w, a) {
      const d = w.drop; if (!d || d.held) return;
      const x = this.sx(lerp(d.px != null ? d.px : d.x, d.x, a)), y = this.sy(lerp(d.py, d.y, a));
      this.drawDrip(g, d.piece, x, y, 1, d.vy, 0);
    }
    drawDrizzle(g, w, a) {
      const d = w.drizzle, cfg = CFG(), C = this.C;
      const x = this.sx(lerp(d.px, d.x, a)), bob = Math.sin(this.time * 2.2) * 0.05 * C;
      const y = this.sy(cfg.DRIZZLE_Y) + bob, tilt = clamp(-d.vx * 0.035, -0.22, 0.22);
      // the piece she carries hangs under her in a drip, swinging like a pendulum against her motion
      const carry = w.phase === 'aim' ? w.current : (w.drop && w.drop.held ? w.drop.piece : null);
      if (carry) {
        const swing = clamp(-d.vx * 0.06, -0.35, 0.35) + Math.sin(this.time * 3) * 0.05;
        const hy = this.sy(cfg.DROP_Y0) + bob + 0.12 * C;
        const sq = w.drop && w.drop.held ? 1 + 0.08 * Math.sin(this.time * 30) : 1;
        if (carry.kind === 'rainbow') this.glow(g, x, hy, 0.7 * C, '#ffe1ff', 0.4 + 0.2 * Math.sin(this.time * 5));
        this.drawDrip(g, carry, x + Math.sin(swing) * 0.2 * C, hy + 0.08 * C, 1.0 * sq, 0, swing);
      }
      const face = w.phase === 'over' ? 'oops' : (d.face || 'idle');
      const bw = 1.6 * C, bh = bw * 140 / 200;
      const sq = face === 'drop' ? 1 + 0.05 * Math.sin(this.time * 28) : 1;
      if (this.giftPulse > 0) this.glow(g, x, y, 1.1 * C, '#ffe1ff', this.giftPulse * 0.6);
      this.drawSlot(g, 'hero', 'drizzle_' + face, x, y, bw, bh, 0.5, 0.5, tilt, sq, 1 / sq);
    }
    drawFlyers(g) {
      for (const f of this.flyers) {
        const al = clamp(1 - f.t / f.life, 0, 1) * (f.t < 0.06 ? f.t / 0.06 : 1);
        this.drawSpr(g, f.key, f.x, f.y, f.size, f.size, 0.5, 0.5, f.rot, 1, 1, al);
      }
      for (const r of this.rings) {
        if (r.t < 0) continue;
        const k = r.t / r.life, rad = lerp(r.r0, r.r1, easeOut(k));
        g.save(); g.globalAlpha = (1 - k) * 0.85; g.strokeStyle = r.col; g.lineWidth = Math.max(1.5, 5 * (1 - k));
        g.beginPath(); if (r.flat) g.ellipse(r.x, r.y, rad, rad * 0.32, 0, 0, TAU); else g.arc(r.x, r.y, rad, 0, TAU); g.stroke(); g.restore();
      }
    }
    drawApples(g) {
      const s = Math.max(26, 0.48 * this.C), w = this.world, dz = w ? [this.sx(w.drizzle.x), this.sy(CFG().DRIZZLE_Y)] : null;
      for (const a of this.apples) {
        if (a.t < 0) continue;
        const t = Math.min(a.t, a.T), x = a.x + a.vx * t, y = a.y + a.vy * t + 0.5 * a.g * t * t;
        const near = dz && Math.hypot(x - dz[0], y - dz[1]) < 0.95 * this.C;
        this.drawSlot(g, 'apple', 'apple', x, y, s, s, 0.5, 34 / 64, a.rot + a.spin * t, 1, 1, near ? 0.35 : 1);
      }
    }
    drawTexts(g) {
      g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const base = clamp(this.C * 0.36, 20, 30);
      for (const t of this.texts) {
        const k = t.t / t.life, pop = k < 0.15 ? 0.6 + 0.4 * easeOut(k / 0.15) * 1.15 : 1;
        const size = base * t.sc * pop;
        g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        g.font = '900 ' + size.toFixed(1) + 'px ' + FONT;
        const y = t.y - easeOut(k) * 34;
        g.lineWidth = size * 0.24; g.strokeStyle = 'rgba(36,22,40,0.92)'; g.strokeText(t.s, t.x, y);
        g.fillStyle = t.col; g.fillText(t.s, t.x, y);
      }
      g.restore();
    }

    rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    pill(g, x, y, w, h, col) { this.rrect(g, x, y, w, h, h / 2); g.fillStyle = col; g.fill(); }
    text(g, s, x, y, size, col, align, stroke) {
      g.font = '900 ' + size.toFixed(1) + 'px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle';
      if (stroke) { g.lineJoin = 'round'; g.lineWidth = size * 0.22; g.strokeStyle = stroke; g.strokeText(s, x, y); }
      g.fillStyle = col; g.fillText(s, x, y);
    }

    /* vine geometry: point at parameter u (0 bottom … 1 top) with a gentle sway; leaves alternate sides */
    vinePt(u) {
      const V = this.L.vine, sway = Math.sin(this.time * 1.3 + u * 3) * 4 * u;
      if (this.L.vertical) return [V.x0 + Math.sin(u * Math.PI * 2.2) * 12 + sway, lerp(V.y0, V.y1, u)];
      return [lerp(V.x0, V.x1, u), V.y0 + Math.sin(u * Math.PI * 3) * 8 + sway];
    }
    leafPos(i) {   // 12 leaf slots; every 3rd is a flower (index 2, 5, 8, 11)
      const u = (i + 1) / 12.6, [x, y] = this.vinePt(u), side = i % 2 ? 1 : -1;
      if (this.L.vertical) return [x + side * 4, y, side > 0 ? 0.2 : Math.PI - 0.2];
      return [x, y + side * 4, side > 0 ? Math.PI / 2 + 0.3 : -Math.PI / 2 + 0.3];
    }
    flowerPos(k) { const p = this.leafPos(k * 3 + 2); return p ? [p[0], p[1]] : null; }
    drawPanels(g, w) {
      const L = this.L, pal = PAL[DDO.Assets.ZONES[w.zone % 4]];
      g.save();
      // --- zone name ---
      {
        const s = this.portrait ? 26 : 22, name = ZONE_INFO[w.zone % 4].name + ((w.loop || 0) > 0 ? ' · ' + (w.loop + 1) : '');
        g.font = '900 ' + s + 'px ' + FONT; const tw = g.measureText(name).width;
        const maxW = this.portrait ? this.VW * 0.7 : L.right.w - 16, k = Math.min(1, maxW / (tw + 30));
        g.save(); g.globalAlpha = 0.88; this.pill(g, L.zone.x - (tw * k + 30) / 2, L.zone.y - s * 0.8 * k, tw * k + 30, s * 1.6 * k, pal.bar); g.restore();
        this.text(g, name, L.zone.x, L.zone.y, s * k, pal.ink);
      }
      // --- basket with the apple count ---
      {
        const B = L.basket, s = B.s, pk = 1 + 0.12 * this.basketPulse * Math.sin(this.basketPulse * 12);
        const full = this.shownApples >= w.goal * 0.5;
        this.glow(g, B.x, B.y - s * 0.1, s * 0.7, pal.glow, 0.25 + 0.3 * this.basketPulse);
        this.drawSpr(g, full ? 'basket_full' : 'basket', B.x, B.y + s * 0.36, s * pk, s * 110 / 140 * pk, 0.5, 104 / 110, 0, 1, 1, 1);
        const label = Math.min(this.shownApples, w.goal) + ' / ' + w.goal, ts = this.portrait ? 30 : 26;
        g.font = '900 ' + ts + 'px ' + FONT; const tw = g.measureText(label).width;
        const ly = B.y + s * 0.36 + ts * 0.85;
        this.pill(g, B.x - tw / 2 - 30, ly - ts * 0.7, tw + 46, ts * 1.4, pal.bar);
        this.drawSlot(g, 'apple', 'apple', B.x - tw / 2 - 12, ly, ts * 1.05, ts * 1.05, 0.5, 0.53);
        this.text(g, label, B.x + 10, ly + 1, ts, pal.ink);
      }
      // --- next piece bubble ---
      {
        const N = L.next, r = N.r;
        g.save(); g.globalAlpha = 0.85; g.fillStyle = pal.bar; g.beginPath(); g.arc(N.x, N.y, r, 0, TAU); g.fill();
        g.globalAlpha = 1; g.strokeStyle = pal.frameDark; g.lineWidth = 3; g.stroke(); g.restore();
        if (w.next) {
          if (w.next.kind === 'rainbow') this.glow(g, N.x, N.y, r * 1.4, '#ffd6ff', 0.5 + 0.2 * Math.sin(this.time * 5));
          this.drawPiece(g, w.next, N.x, N.y - r * 0.05, r * 1.55, 0, 1, 1, 1);
        }
        this.text(g, 'Next', N.x, N.y - r - 14, this.portrait ? 24 : 19, '#ffffff', 'center', 'rgba(30,20,30,0.85)');
      }
      // --- Mo's rescue badge ---
      if (w.rescues > 0 && L.mo.x > 0) {
        const M = L.mo, s = M.s;
        g.save(); g.globalAlpha = 0.92; this.drawSpr(g, 'mo_up', M.x, M.y + s * 0.5, s, s, 0.5, 152 / 160, 0, 1, 1, 1); g.restore();
        this.text(g, 'Help', M.x, M.y - s * 0.62, this.portrait ? 21 : 16, '#ffffff', 'center', 'rgba(30,20,30,0.85)');
      }
      // --- combo vine ---
      this.drawVine(g, w, pal);
      g.restore();
    }
    drawVine(g, w, pal) {
      const L = this.L;
      // stem
      g.save(); g.lineCap = 'round';
      g.strokeStyle = '#2e6a26'; g.lineWidth = 9; g.beginPath();
      for (let i = 0; i <= 30; i++) { const [x, y] = this.vinePt(i / 30); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      g.strokeStyle = '#5cb848'; g.lineWidth = 5; g.stroke(); g.restore();
      // leaves and flowers
      for (let i = 0; i < 12; i++) {
        const [x, y, rot] = this.leafPos(i), flower = i % 3 === 2;
        const on = i < this.shownCombo, age = this.time - this.leafBorn[i];
        if (flower) {
          const s = 40 * (on ? popSpring(age + (this.leafBorn[i] < 0 ? 1 : 0)) : 0.62);
          if (on) this.glow(g, x, y, 34, '#ffd0ec', 0.35);
          this.drawSpr(g, on ? 'vine_flower' : 'vine_bud', x, y, Math.max(6, s), Math.max(6, s), 0.5, 0.5, Math.sin(this.time * 1.5 + i) * 0.08, 1, 1, 1);
        } else if (on) {
          const s = 26 * popSpring(age + (this.leafBorn[i] < 0 ? 1 : 0));
          this.drawSpr(g, 'vine_leaf', x, y, Math.max(4, s), Math.max(4, s), 6 / 48, 42 / 48, rot - Math.PI / 4 + Math.sin(this.time * 2 + i) * 0.1, 1, 1, 1);
        } else {
          g.save(); g.fillStyle = 'rgba(40,80,30,0.45)'; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); g.restore();
        }
      }
      // multiplier badge
      const B = L.badge, pk = 1 + 0.35 * this.multPulse * Math.abs(Math.sin(this.multPulse * 9)), s = (this.portrait ? 30 : 32) * pk;
      const m = w.mult || 1;
      g.save(); g.fillStyle = m > 1 ? '#ff7eb6' : 'rgba(255,255,255,0.85)'; g.strokeStyle = m > 1 ? '#a8326a' : pal.frameDark; g.lineWidth = 3;
      g.beginPath(); g.arc(B.x, B.y, s * 0.95, 0, TAU); g.fill(); g.stroke(); g.restore();
      this.text(g, '×' + m, B.x, B.y + 1, s * 0.9, m > 1 ? '#ffffff' : pal.ink);
      // dryness: 3 water drops; one empties per planting without a merge; the 3rd wilts a flower
      if ((w.combo || 0) > 0) {
        const left = (CFG().DRY_LIMIT || 3) - (w.dry || 0), D = L.dry;
        for (let i = 0; i < 3; i++) {
          const x = D.x + (i - 1) * 16, y = D.y + (this.L.vertical ? 0 : 0);
          g.save(); g.globalAlpha = i < left ? 1 : 0.35; g.fillStyle = i < left ? '#7fcfff' : '#9a8a7a'; g.strokeStyle = '#2e5e88'; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(x, y - 9); g.quadraticCurveTo(x + 7, y, x, y + 6); g.quadraticCurveTo(x - 7, y, x, y - 9); g.fill(); g.stroke(); g.restore();
        }
      }
    }
    /* HUD: the score pill top-left (never under the pause / sound buttons) */
    drawHud(g, w) {
      const L = this.L, pal = PAL[DDO.Assets.ZONES[w.zone % 4]];
      const s = this.portrait ? 1.3 : Math.max(1, Math.min(1.35, 0.95 / (this.cssScale || 1)));
      const sc = String(w.score);
      g.save(); g.font = '900 ' + (24 * s).toFixed(1) + 'px ' + FONT;
      const tw = g.measureText(sc).width, h = 38 * s, W0 = tw + 52 * s;
      this.pill(g, L.score.x, L.score.y, W0, h, pal.bar);
      g.fillStyle = '#ffc83a'; this.star(g, L.score.x + 20 * s, L.score.y + h / 2, 11 * s);
      this.text(g, sc, L.score.x + 36 * s, L.score.y + h / 2 + 1, 24 * s, pal.ink, 'left');
      g.restore();
    }
    star(g, x, y, r) {
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.closePath(); g.fill(); g.strokeStyle = '#a8701a'; g.lineWidth = 1.5; g.stroke();
    }
    bigText(g, s, x, y, size, col, al) {
      g.save(); g.globalAlpha = clamp(al, 0, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.font = '900 ' + size.toFixed(1) + 'px ' + FONT;
      const tw = g.measureText(s).width, max = this.VW - 30;
      if (tw > max) { size *= max / tw; g.font = '900 ' + size.toFixed(1) + 'px ' + FONT; }
      g.lineWidth = size * 0.2; g.strokeStyle = '#2a1a30'; g.strokeText(s, x, y);
      g.fillStyle = col; g.fillText(s, x, y); g.restore();
    }
    drawCenterText(g, w) {
      if (w.phase !== 'clear') return;
      const t = w.clearT, k = clamp(t / 0.25, 0, 1) * clamp((1.0 - t) / 0.2 + 1, 0, 1);
      const al = t < 0.95 ? k : clamp(1 - (t - 0.95) / 0.3, 0, 1);
      const y = this.by + 1.6 * this.C;
      this.bigText(g, 'Basket full!', this.VW / 2, y, 0.8 * this.C * (0.6 + 0.4 * easeOut(k)), '#ffe36a', al);
      this.bigText(g, 'Dig down!', this.VW / 2, y + 0.75 * this.C, 0.45 * this.C, '#ffffff', al);
    }
    drawHints(g, w, mode) {
      if (mode !== 'playing' || (w.level || 0) > 0 || w.phase !== 'aim' || (DDO.Game && DDO.Game.bot) || this.banner) return;
      let s = null;
      if (w.stats.drops === 0) s = DDO.Game && DDO.Game.isTouch ? 'Tap a soil square to plant!' : 'Click a soil square to plant!';
      else if (w.stats.merges === 0 && w.stats.drops < 8) s = 'Put 3 of the same side by side!';
      if (!s) return;
      const al = 0.75 + 0.25 * Math.sin(this.time * 4);
      this.bigText(g, s, this.VW / 2, this.by + 0.42 * this.C, Math.min(30, 0.36 * this.C), '#fff6c8', al);
    }
    drawBanner(g) {
      const b = this.banner, z = ZONE_INFO[b.s % 4], t = b.t, C = this.C;
      const al = t < 0.3 ? t / 0.3 : t > 1.9 ? Math.max(0, (2.4 - t) / 0.5) : 1;
      const y = this.by + 1.3 * C;
      const name = z.name + (b.loop > 0 ? ' · round ' + (b.loop + 1) : '');
      this.bigText(g, name, this.VW / 2, y, 0.62 * C * (this.portrait ? 1.1 : 1), '#ffffff', al);
      this.bigText(g, z.sub, this.VW / 2, y + 0.6 * C, 0.36 * C, z.pal.glow, al);
      this.bigText(g, z.hint, this.VW / 2, y + 1.08 * C, 0.27 * C, '#fff3c8', al * 0.95);
    }
    drawDebug(g, w) {
      g.save(); g.fillStyle = '#ff0'; g.font = '12px monospace'; g.textAlign = 'left';
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const [x, y] = this.cellCenter(c, r); g.fillText(c + ',' + r, x - this.C / 2 + 3, y - this.C / 2 + 12); }
      g.fillText(w.phase + ' combo ' + w.combo + ' dry ' + w.dry + ' empty ' + w.emptyCount(), this.bx, this.by - 6);
      g.restore();
    }
  }
  Renderer.applyPalette = function (json) {
    if (!json) return;
    for (const k in PAL) if (json[k]) Object.assign(PAL[k], json[k]);
    syncInfo();
  };
  Renderer.ZONE_INFO = ZONE_INFO;
  Renderer.PAL = PAL;
  Renderer.PIECE_NAME = PIECE_NAME;
  Renderer.pieceKey = pieceKey;
  DDO.Renderer = Renderer;
})(window.DDO = window.DDO || {});
