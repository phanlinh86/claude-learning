/* PWT.Renderer — Pip's Windy Treasure on a 2D canvas (DESIGN §2, §5). A fixed camera maps the world field
 * (x 0…16 u, y up, ground line y 0, ceiling 8.6) to the screen: landscape unit = min(VH/9.1, VW/16.4), field centred,
 * ground line 0.4 u above the bottom edge. Per island the sky, the far layer and the near boardwalk are pre-rendered
 * once into device-pixel canvases and blitted pixel-exact (the far layer slides with Pip at whole device pixels, so
 * it is never resampled). An island change is a sideways "sail": the old scene slides out to the left while the new
 * one comes in from the right. Everything that moves is lerped with world.alpha. Juice: crate chips, popups, rings,
 * sparkles, sand puffs, a ball trail, Pip's squash and bob, the compass ring and glow, the dotted wind-bent aim arc,
 * the ship's flag and Gusty the wind cloud (both show the wind), the wind gauge, screen shake, a flash, a banner. */
(function (PWT) {
  'use strict';
  const PAL = {   // overridden by levels/palette.json (environment artist)
    beach:  { skyTop: '#4f97d4', skyBottom: '#b2dcee', ink: '#1d3a56', bar: '#f2faff', glow: '#ffb44a', ground: '#d2aa70', ground2: '#b08650' },
    jungle: { skyTop: '#4e948c', skyBottom: '#ddd49a', ink: '#203a24', bar: '#f4f8e4', glow: '#ffd25a', ground: '#3d5a32', ground2: '#2a3f24' },
    cliffs: { skyTop: '#574a8c', skyBottom: '#f4ad86', ink: '#3a2244', bar: '#fff1ea', glow: '#ff9466', ground: '#6a4c5c', ground2: '#4a3444' },
    frost:  { skyTop: '#0c193c', skyBottom: '#2c4e86', ink: '#14244d', bar: '#eaf2ff', glow: '#8fe4ff', ground: '#97acd0', ground2: '#6a82b0' }
  };
  const ZONE_INFO = [
    { key: 'beach', name: 'Palm Beach', wind: 'Gentle breezes', hint: 'Watch the flag · tap to serve!' },
    { key: 'jungle', name: 'Jungle Cove', wind: 'Breezy!', hint: 'The wind bends the dotted arc' },
    { key: 'cliffs', name: 'Windy Cliffs', wind: 'The windiest island!', hint: 'Big gusts: watch Gusty the cloud' },
    { key: 'frost', name: 'Frosty Isle', wind: 'Chilly gusts!', hint: 'The snow shows which way it blows' }
  ];
  const W_WORD = { calm: 'Calm', breeze: 'Breeze', gust: 'Gust!' };
  const syncInfo = () => ZONE_INFO.forEach(z => { const p = PAL[z.key]; z.top = p.skyTop; z.bottom = p.skyBottom; z.pal = p; });
  syncInfo();
  const GEM_COL = ['#ffcc33', '#e4ecf4', '#f0a080'];   // coins: gold, silver, rose-copper
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const BALL = 0.6, GEM = 0.7, MAG = 0.8;
  // Pip art (240×100): sail top (bounce line) y 14 across x 6…234 (= paddle w), wheels bottom y 98, face centre (120, 57)
  const WISP_ART_W = 240, WISP_ART_H = 100, WISP_SPAN = 228, WISP_TOP = 14, WISP_BOTTOM = 98;
  const DESCEND_T = 2.3;
  const CONFIG_Y = () => (PWT.World && PWT.World.CONFIG ? PWT.World.CONFIG.PADDLE_Y : 1.35);

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.world = null; this.weather = null;
      this.texts = []; this.flyers = []; this.rings = []; this.trail = [];
      this.time = 0; this.shake = 0; this.flash = 0; this.flashCol = '#f4f2ff';
      this.vis = { cur: 0, prev: 0, t: 1, dur: DESCEND_T };
      this.banner = null; this.heartPulse = 0; this.gemPulse = 0; this.squash = 0; this.netFlash = 0; this.brickIn = 9; this.magPulse = 0;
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
      const dpr = window.devicePixelRatio || 1, touch = !!(PWT.Game && PWT.Game.isTouch);
      let px = v.s * dpr;
      const cap = touch ? 3.2e6 : 1920 * 1080;
      if (v.VW * v.VH * px * px > cap) px = Math.sqrt(cap / (v.VW * v.VH));
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = Math.max(0.5, px);
      c.width = Math.round(v.VW * this.px); c.height = Math.round(v.VH * this.px);
      this._bg.clear(); this._spr.clear();
      this.portrait = v.VH > v.VW;
      if (this.portrait) { this.unit = v.VW / 16.4; this.groundPx = Math.round(v.VH - Math.max(0.4 * this.unit, 0.14 * v.VH)); }
      else { this.unit = Math.min(v.VH / 9.1, v.VW / 16.4); this.groundPx = Math.round(v.VH - 0.4 * this.unit); }
      this.ox = (v.VW - 16 * this.unit) / 2;
      this.k = this.unit / 60;   // the art was drawn for 60 px per unit
      // the letterbox (outside the canvas) takes the zone's own night colour, never black bars
      this._syncLetterbox();
      const hud = document.getElementById('hud'), toast = document.getElementById('toast');
      const I = v.ins, S = v.s;
      const uc = Math.min(window.innerWidth / 100, window.innerHeight * 0.0178), btn = Math.max(44, uc * 4);
      this._btnL = v.VW - I.right - 8 - (2 * btn + 0.8 * uc) / S - 10;   // logical x where the pause / mute buttons begin
      if (hud) { hud.style.top = (v.top + (I.top + 5) * S) + 'px'; hud.style.right = (v.left + (I.right + 8) * S) + 'px'; }
      if (toast) toast.style.bottom = (v.top + (I.bottom + 40) * S) + 'px';
      this._syncWeather();
      PWT.Assets.setScale(this.px);
      if (this.vis) this.prewarm((this.vis.cur + 1) % 4);
    }
    _syncLetterbox() {
      const p = PAL[ZONE_INFO[(this.vis ? this.vis.cur : 0) % 4].key];
      const st = document.getElementById('stage');
      if (st) st.style.background = 'linear-gradient(' + p.skyTop + ',' + p.skyBottom + ' 70%,' + p.ground2 + ')';
    }
    _syncWeather() { const wx = this.weather; if (wx) { if (wx.resize) wx.resize(this.VW, this.VH); if (wx.setGround) wx.setGround(this.groundPx); } }
    _measureHud() {}
    toLogical(cx, cy) { const r = this.canvas.getBoundingClientRect(); return [(cx - r.left) / r.width * this.VW, (cy - r.top) / r.height * this.VH]; }
    /* screen px → world x (u) for the pointer */
    toWorldX(lx) { return (lx - this.ox) / this.unit; }
    attach(world, weather) {
      this.world = world; this.weather = weather; this.texts.length = 0; this.flyers.length = 0; this.rings.length = 0; this.trail.length = 0;
      this.banner = null; this.shake = 0; this.flash = 0; this.heartPulse = 0; this.gemPulse = 0; this.squash = 0; this.netFlash = 0; this.windPulse = 0; this.gusty = null; this.flagAx = 0; this.flagPh = 0;
      this.brickIn = 0; this.hint = world && (world.level || 0) === 0; this._lastGem = 0;
      this._syncWeather();
    }
    /* switch the scene to zone i: instantly, or with the descend transition (unless one is already heading there) */
    setLevel(i, instant) {
      i = ((i % 4) + 4) % 4;
      this.prewarm((i + 1) % 4);
      if (instant) { this.vis = { cur: i, prev: i, t: 1, dur: DESCEND_T }; this._syncLetterbox(); return; }
      if (i === this.vis.cur) return;
      this.descend(i, 1.4);
    }
    /* start floating down to zone i (called when a zone is cleared, so the 2.5 s 'clear' phase is the journey) */
    descend(i, dur) {
      i = ((i % 4) + 4) % 4;
      if (i === this.vis.cur) return;
      this.background(i);   // normally pre-warmed already; a cache hit costs nothing
      this.vis = { cur: i, prev: this.vis.t < 0.5 ? this.vis.prev : this.vis.cur, t: 0, dur: dur || DESCEND_T };
      this._syncLetterbox();
      this.prewarm((i + 1) % 4);
    }
    showBanner(z) { this.banner = { s: z, t: 0, loop: this.world ? this.world.loop || 0 : 0 }; }

    // ---------------- mapping ----------------
    sx(x) { return this.ox + x * this.unit; }
    sy(y) { return this.groundPx - y * this.unit; }

    // ---------------- sprites ----------------
    spr(key, w, h) {
      const W = Math.max(4, Math.round(w)), H = Math.max(4, Math.round(h)), ck = key + '|' + W + '|' + H;
      let c = this._spr.get(ck);
      if (c) return c;
      c = PWT.Assets.sprite(key, W, H);
      if (c) { if (this._spr.size > 500) this._spr.clear(); this._spr.set(ck, c); }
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
    /* a custom picture fitted into a box (keeps its aspect), else the default sprite */
    drawSlot(g, slot, defKey, cx, cy, bw, bh, ax, ay, rot, sx, sy) {
      if (PWT.Assets.hasCustom(slot)) {
        const [w, h] = PWT.Assets.fit(slot, bw, bh);
        return this.drawSpr(g, 'custom:' + slot, cx, cy + (ay - 0.5) * (bh - h), w, h, ax, ay, rot, sx, sy);
      }
      return this.drawSpr(g, defKey, cx, cy, bw, bh, ax, ay, rot, sx, sy);
    }

    // ---------------- pre-rendered zone backgrounds (device px) ----------------
    _slot(b) { return PWT.Assets.SLOTS[3 + b].id; }
    _custom(b) { return PWT.Assets.hasCustom(this._slot(b)); }
    _bgKey(b) { return b + '|' + this.VW + 'x' + this.VH + '|' + this.px.toFixed(3) + '|' + (PWT.Assets._ver || 0) + '|' + (this._custom(b) ? 1 : 0); }
    prewarm(b) {
      const key = this._bgKey(b);
      if (this._bg.has(key) || (this._warmQ && this._warmQ.includes(b))) return;
      (this._warmQ = this._warmQ || []).push(b);
      const ric = window.requestIdleCallback || (f => setTimeout(f, 60));
      ric(() => { this._warmQ = this._warmQ.filter(x => x !== b); this.background(b); }, { timeout: 400 });
    }
    /* three device-pixel canvases per zone: sky (opaque, full screen, with the ground fill), far (wider than the
     * screen by the parallax margin) and near (the ground Pip skates on). World y 0 = near art y 150. */
    background(b) {
      const key = this._bgKey(b);
      let bg = this._bg.get(key);
      if (bg) return bg;
      const A = PWT.Assets, n = A.ZONES[b], pal = PAL[n], P = this.px, W = this.VW, H = this.VH, k = this.k, gy = this.groundPx;
      const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * P)); c.height = Math.max(1, Math.round(h * P)); const g = c.getContext('2d'); g.scale(P, P); g.imageSmoothingQuality = 'high'; return [c, g]; };
      const [sky, g] = mk(W, H);
      const gr = g.createLinearGradient(0, 0, 0, gy); gr.addColorStop(0, pal.skyTop); gr.addColorStop(1, pal.skyBottom);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const custom = this._custom(b) ? A.custom[this._slot(b)] : null;
      const cover = (gg, img, iw, ih, bottom) => { const s = Math.max(W / iw, bottom / ih); gg.drawImage(img, (W - iw * s) / 2, bottom - ih * s, iw * s, ih * s); };
      const groundFill = (gg, from) => { const g2 = gg.createLinearGradient(0, from, 0, H); g2.addColorStop(0, pal.ground); g2.addColorStop(1, pal.ground2); gg.fillStyle = g2; gg.fillRect(0, from, W, H - from); };
      // tiles at whole device pixels so the seams never show a hairline; one tile centred
      const tile = (gg, img, iw, ih, top, width, x0off) => {
        if (!img) return;
        const w = Math.round(iw * k * P) / P, h = ih * k;
        const x0 = Math.round((((width - w) / 2) % w - w + (x0off || 0)) * P) / P;
        for (let x = x0; x < width; x += w) gg.drawImage(img, x, top, w + 1 / P, h);
      };
      let far = null, near = null, farM = 0;
      if (custom) {
        g.filter = 'blur(6px) saturate(.6) brightness(.85)'; cover(g, custom, custom.width, custom.height, gy + 10 * k); g.filter = 'none';
        g.fillStyle = 'rgba(20,22,60,0.6)'; g.fillRect(0, 0, W, gy);   // a night veil keeps a busy photo behind the play (keeps Pip and the ball readable)
        groundFill(g, gy);
        g.fillStyle = 'rgba(220,225,255,0.35)'; g.fillRect(0, gy, W, 3 * k);
      } else {
        if (A.img[n + '_sky']) {
          if (this.portrait) { const s2 = W / 960, bot = gy - 40 * k + (540 - 330) * s2 * 0.35; g.drawImage(A.img[n + '_sky'], 0, bot - 540 * s2, W, 540 * s2); }   // upright: fit the width, horizon near the field
          else cover(g, A.img[n + '_sky'], 960, 540, Math.max(gy + 24 * k, H * 0.9));
        }
        groundFill(g, gy + 40 * k);
        if (A.img[n + '_far']) {
          farM = Math.ceil(0.9 * this.unit);
          const fh = 300 * k, [fc, fg] = mk(W + 2 * farM, fh);
          tile(fg, A.img[n + '_far'], 960, 300, 0, W + 2 * farM, 0);
          far = { c: fc, top: gy - 56 * k - fh, m: farM };
        }
        if (A.img[n + '_near']) {
          const nh = 200 * k, [nc, ng] = mk(W, nh);
          tile(ng, A.img[n + '_near'], 960, 200, 0, W, 0);
          near = { c: nc, top: gy - 150 * k };
        }
      }
      bg = { sky, far, near, b };
      this._bg.set(key, bg);
      if (this._bg.size > 6) { const first = this._bg.keys().next().value; this._bg.delete(first); }
      return bg;
    }
    /* one zone scene at a vertical offset (logical px, rounded to device px) — every blit is 1:1 */
    drawScene(g, b, dx, alpha, par) {
      const bg = this.background(b), P = this.px, d = Math.round(dx * P);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = alpha;
      if (d) { g.beginPath(); g.rect(d, 0, Math.round(this.VW * P), this.canvas.height); g.clip(); }   // one clean seam during a trot
      g.drawImage(bg.sky, d, 0);
      if (bg.far) g.drawImage(bg.far.c, Math.round((-bg.far.m + par) * P) + d, Math.round(bg.far.top * P));
      if (bg.near) g.drawImage(bg.near.c, d, Math.round(bg.near.top * P));
      g.restore();
    }

    // ---------------- events → juice ----------------
    onEvents(evts) {
      const w = this.world; if (!w) return;
      const u = this.unit;
      for (const e of evts) {
        switch (e.type) {
          case 'brick': {
            const X = this.sx(e.x), Y = this.sy(e.y), z = PWT.Assets.ZONES[(e.zone != null ? e.zone : w.zone) % 4];
            const n = e.broken ? 7 : 3;
            for (let i = 0; i < n; i++) this.flyers.push({ key: 'p_chip_' + z, x: X + (Math.random() - 0.5) * 0.9 * u, y: Y, vx: (Math.random() - 0.5) * 5 * u, vy: -(1.5 + Math.random() * 3) * u, g: 14 * u, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 10, size: (0.22 + Math.random() * 0.14) * u, life: 0.9, t: 0 });
            if (e.broken) this.rings.push({ x: X, y: Y, r0: 0.2 * u, r1: 1.0 * u, t: 0, life: 0.35, col: e.kind === 'gem' ? GEM_COL[0] : e.kind === 'magnet' ? '#ffb347' : '#fff3e2' });
            if (e.broken && (e.kind === 'gem' || e.kind === 'magnet')) this.sparkle(X, Y, 6, '#ffffff');
            if (e.pts) this.popup(X, Y, '+' + e.pts, e.combo >= 3 ? '#ffe36a' : '#ffffff', e.combo >= 3 ? 1.15 : 0.9);
            break;
          }
          case 'combo': this.popup(this.sx(w.ball ? w.ball.x : 8), this.sy(w.ball ? w.ball.y + 0.8 : 4), 'Combo ×' + e.n + '!', '#ffcf3f', 1.3); break;
          case 'paddle': {
            this.squash = 1;
            const X = this.sx(e.x), Y = this.sy(e.y != null ? e.y : w.paddle.y);
            this.rings.push({ x: X, y: Y, r0: 0.1 * u, r1: 0.6 * u, t: 0, life: 0.25, col: '#fff1a8' });
            this.puffs(X, Y + 0.1 * u, 2, 0.5);
            break;
          }
          case 'wall': this.rings.push({ x: this.sx(e.x), y: this.sy(e.y), r0: 0.05 * u, r1: 0.35 * u, t: 0, life: 0.2, col: '#ffffff' }); break;
          case 'gemSpawn': this.sparkle(this.sx(e.x), this.sy(e.y), 4, GEM_COL[e.color || 0]); break;
          case 'gemCatch': {
            this.gemPulse = 1; const c = GEM_COL[e.color || 0];
            this.popup(this.sx(e.x), this.sy(e.y + 0.6), '+' + (e.pts || 25), c, 1.1);
            this.sparkle(this.sx(e.x), this.sy(e.y), 9, c);
            this.rings.push({ x: this.sx(e.x), y: this.sy(e.y), r0: 0.1 * u, r1: 0.7 * u, t: 0, life: 0.3, col: c });
            break;
          }
          case 'gemMiss': this.puffs(this.sx(clamp(e.x, 0.5, 15.5)), this.sy(0.1), 2, 0.3); break;
          case 'magnetSpawn': this.sparkle(this.sx(e.x), this.sy(e.y), 6, '#ffd08a'); break;
          case 'magnetGet':
            this.magPulse = 1; this.flash = 0.25; this.flashCol = '#ffe8b0';
            this.popup(this.sx(w.paddle.x), this.sy(3.4), 'Compass!', '#ffd24a', 1.35);
            this.rings.push({ x: this.sx(w.paddle.x), y: this.sy(0.8), r0: 0.4 * u, r1: 2.6 * u, t: 0, life: 0.55, col: '#ffb347' });
            this.rings.push({ x: this.sx(w.paddle.x), y: this.sy(0.8), r0: 0.2 * u, r1: 2.0 * u, t: -0.1, life: 0.5, col: '#fff1a8' });
            break;
          case 'magnetMiss': this.puffs(this.sx(clamp(e.x, 0.5, 15.5)), this.sy(0.1), 3, 0.4); break;
          case 'magnetWarn': this.magPulse = 0.6; break;
          case 'magnetEnd': this.puffs(this.sx(w.paddle.x), this.sy(1.0), 3, 0.5); break;
          case 'stick': this.squash = 0.7; this.rings.push({ x: this.sx(e.x), y: this.sy(e.y), r0: 0.1 * u, r1: 0.55 * u, t: 0, life: 0.3, col: '#ffc060' }); this.sparkle(this.sx(e.x), this.sy(e.y), 4, '#fff1c4'); break;
          case 'release': this.rings.push({ x: this.sx(e.x), y: this.sy(e.y), r0: 0.1 * u, r1: 0.8 * u, t: 0, life: 0.3, col: '#ffffff' }); this.sparkle(this.sx(e.x), this.sy(e.y), 5, '#dfe8ff'); break;
          case 'net': this.netFlash = 1; this.rings.push({ x: this.sx(e.x), y: this.sy(0.3), r0: 0.1 * u, r1: 1.2 * u, t: 0, life: 0.45, col: '#ffe2a0' }); this.sparkle(this.sx(e.x), this.sy(0.3), 8, '#fff1c4'); break;
          case 'ballLost': { const lx = this.sx(clamp(e.x, 0.5, 15.5)); this.puffs(lx, this.sy(0.05), 3, 0.6); this.rings.push({ x: lx, y: this.sy(0.05), r0: 0.1 * u, r1: 0.9 * u, t: 0, life: 0.4, col: '#ffd0d8' }); }
            this.shake = 0.45; this.popup(this.sx(clamp(e.x, 1, 15)), this.sy(1.9), 'Oops!', '#ffd0d8', 1.2); break;
          case 'heartLost': this.heartPulse = -1; break;
          case 'heartGain': this.heartPulse = 1; this.popup(this.sx(w.paddle.x), this.sy(2.9), '+1 ♥', '#ff8fae', 1.2); break;
          case 'levelClear':
            if (this.gusty) this.gusty.t = Math.max(this.gusty.t, this.gusty.life - 0.8);
            this.flash = 0.45; this.flashCol = '#eef0ff';
            for (let i = 0; i < 4; i++) this.sparkle(this.sx(2 + Math.random() * 12), this.sy(4 + Math.random() * 3), 8, '#ffe36a');
            this.descend(((e.zone != null ? e.zone : w.zone) + 1) % 4, DESCEND_T);
            break;
          case 'levelUp': this.brickIn = 0; this.showBanner(e.zone); this.hint = false; break;
          case 'windWarn': this.windPulse = 1; this.gusty = { dir: e.dir || 0, t: 0, life: 4.2, prev: w.wind ? w.wind.dir : 0 }; break;
          case 'wind': if (e.start) { this.windPulse = 1; this.gusty = null; } break;
        }
      }
    }
    popup(x, y, s, col, sc) {
      if (this.texts.length > 30) this.texts.shift();
      // never pile up: the same word again refreshes the recent one; a new popup near a recent one goes below it
      const u = this.unit, same = this.texts.find(t => t.s === s && t.t < 0.6);
      if (same) { same.t = 0; same.x = x; return; }
      for (let n = 0; n < 4; n++) {
        const hit = this.texts.some(t => t.t < 0.5 && Math.abs(t.x - x) < 1.8 * u && Math.abs(t.y - y) < 0.45 * u);
        if (!hit) break; y += 0.42 * u * (sc || 1) * 1.2;
      }
      this.texts.push({ x, y, s, col, sc: sc || 1, t: 0, life: 1.1 });
    }
    sparkle(x, y, n) {
      const u = this.unit;
      for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (1.5 + Math.random() * 2.5) * u; this.flyers.push({ key: 'p_sparkle', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - u, g: 3 * u, drag: 2.5, rot: 0, spin: 3, size: (0.22 + Math.random() * 0.2) * u, life: 0.7, t: 0 }); }
    }
    /* little dust puffs (Pip's squash, misses): drift sideways, grow and fade */
    puffs(x, y, n, sc) {
      const u = this.unit;
      for (let i = 0; i < n * 2; i++) {
        const side = i % 2 ? 1 : -1;
        this.flyers.push({ key: 'p_puff', x: x + side * (0.2 + Math.random() * 0.3) * u, y, vx: side * (0.8 + Math.random() * 0.8) * u, vy: -(0.1 + Math.random() * 0.3) * u, g: 0, drag: 2.4, rot: 0, spin: 0, size: (0.3 + 0.2 * Math.random()) * u * (sc || 1) * 1.6, grow: 0.7, life: 0.55, t: 0 });
      }
    }

    update(dt) {
      this.time += dt;
      const v = this.vis;
      if (v.t < 1) { v.t = Math.min(1, v.t + dt / (v.dur || DESCEND_T)); if (v.t >= 1) this.trim(); }
      this.shake = Math.max(0, this.shake - dt * 1.6);
      this.flash = Math.max(0, this.flash - dt * 1.8);
      this.squash = Math.max(0, this.squash - dt * 4.5);
      this.netFlash = Math.max(0, this.netFlash - dt * 2);
      this.gemPulse = Math.max(0, this.gemPulse - dt * 3);
      this.magPulse = Math.max(0, this.magPulse - dt * 2);
      this.windPulse = Math.max(0, (this.windPulse || 0) - dt * 0.6);
      if (this.gusty) { this.gusty.t += dt; if (this.gusty.t > this.gusty.life) this.gusty = null; }
      {   // the flag follows the wind with a little lag (cloth has inertia) and flaps faster in a stronger wind
        const wa = this.world && this.world.wind ? this.world.wind.ax : 0;
        this.flagAx += (wa - this.flagAx) * Math.min(1, dt * 3);
        this.flagPh += dt * (2 + 9 * Math.min(1, Math.abs(this.flagAx) / 0.6));
      }
      this.heartPulse = this.heartPulse > 0 ? Math.max(0, this.heartPulse - dt * 2) : Math.min(0, this.heartPulse + dt * 2);
      this.brickIn += dt;
      if (this.banner) { this.banner.t += dt; if (this.world && this.world.phase === 'play' && this.banner.t < 1.5) this.banner.t = 1.5; if (this.banner.t > 1.9) this.banner = null; }
      for (const f of this.flyers) {
        f.t += dt; f.vy += (f.g || 0) * dt;
        if (f.drag) { const d = Math.exp(-f.drag * dt); f.vx *= d; f.vy *= d; }
        f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.spin * dt;
        if (f.grow) f.size *= 1 + f.grow * dt;
      }
      this.flyers = this.flyers.filter(f => f.t < f.life);
      if (this.flyers.length > 160) this.flyers.splice(0, this.flyers.length - 160);
      for (const t of this.texts) t.t += dt;
      this.texts = this.texts.filter(t => t.t < t.life);
      for (const r of this.rings) r.t += dt;
      this.rings = this.rings.filter(r => r.t < r.life);
      const w = this.world;
      // sailing on: little sand puffs kick up behind Pip's wheels so the journey reads
      if (v.t < 0.85 && v.prev !== v.cur && w && w.paddle) {
        this._streamT = (this._streamT || 0) - dt;
        if (this._streamT <= 0) {
          this._streamT = 0.12; const u = this.unit, X = this.sx(w.paddle.x - w.paddle.w * 0.15);
          this.flyers.push({ key: 'p_puff', x: X, y: this.sy(0.1), vx: -(1.5 + Math.random() * 1.5) * u, vy: -(0.4 + Math.random() * 0.6) * u, g: 0.6 * u, drag: 1.5, rot: 0, spin: 0, size: (0.3 + Math.random() * 0.25) * u, grow: 0.8, life: 0.7, t: 0, fade: 0.7 });
        }
      }
      // ball trail (world positions)
      if (w && w.ball && !w.ball.onPaddle) {
        const b = w.ball; this.trail.push([b.x, b.y]); if (this.trail.length > 10) this.trail.shift();
      } else this.trail.length = 0;
    }
    /* drop cached scenes that are neither on screen nor next */
    trim() {
      const keep = [this.vis.cur, (this.vis.cur + 1) % 4];
      for (const [k, bg] of this._bg) if (!keep.includes(bg.b)) this._bg.delete(k);
    }

    // ---------------- draw ----------------
    draw(mode) {
      const g = this.ctx, w = this.world, P = this.px, u = this.unit;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = true;
      const v = this.vis, par = w && w.paddle ? Math.round(-(lerp(w.paddle.px != null ? w.paddle.px : w.paddle.x, w.paddle.x, w.alpha || 0) - 8) * 0.1 * u * P) / P : 0;
      if (v.t < 1 && v.prev !== v.cur) {
        // trot: the old scene slides out to the left, the new one comes in from the right (they meet edge to edge)
        const e = smooth(v.t), D = this.VW;
        this.drawScene(g, v.prev, Math.round(-e * D * this.px) / this.px, 1, par);
        this.drawScene(g, v.cur, Math.round((1 - e) * D * this.px) / this.px, 1, par);
      } else this.drawScene(g, v.cur, 0, 1, par);
      let shx = 0, shy = 0;
      if (this.shake > 0) { const s = this.shake * 0.14 * u; shx = Math.sin(this.time * 71) * s; shy = Math.cos(this.time * 53) * s; }
      g.setTransform(P, 0, 0, P, shx * P, shy * P);
      if (this.weather) this.drawParticles(g, 'back');
      if (w) {
        const a = w.alpha || 0;
        this.drawFlag(g, w);
        this.drawNet(g, w);
        this.drawBricks(g, w);
        this.drawGems(g, w, a);
        this.drawMagnets(g, w, a);
        this.drawGusty(g, w, a);
        this.drawAim(g, w, a);
        this.drawWisp(g, w, a);
        this.drawBall(g, w, a);
        this.drawFlyers(g);
        if (this.debug) this.drawDebug(g, w, a);
      }
      if (this.weather) this.drawParticles(g, 'front');
      g.setTransform(P, 0, 0, P, 0, 0);
      if (w) this.drawTexts(g);
      if (this.flash > 0) { g.save(); g.globalAlpha = Math.min(0.6, this.flash); g.fillStyle = this.flashCol; g.fillRect(0, 0, this.VW, this.VH); g.restore(); }
      if (w && mode !== 'title') {
        this.drawHud(g, w);
        this.drawHints(g, w, mode);
      }
      if (this.banner && mode !== 'title') this.drawBanner(g);
    }

    drawParticles(g, layer) {
      for (const p of this.weather.particles) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        const sx = (p.flipX ? -1 : 1) * (p.flap != null ? 0.35 + 0.65 * p.flap : 1);
        this.drawSpr(g, p.sprite, p.x, p.y, p.size, p.size, 0.5, 0.5, p.rot, sx, 1, p.alpha);
      }
    }

    /* the hay-net (Easy): a soft golden straw rope just above the ground, one bead per save left */
    drawNet(g, w) {
      const n = w.net ? w.net.saves : 0;
      if (n <= 0 && this.netFlash <= 0) return;
      const y = this.sy(0.3), x0 = this.sx(0.1), x1 = this.sx(15.9), u = this.unit, t = this.time;
      g.save();
      g.globalAlpha = n > 0 ? 0.7 + 0.3 * this.netFlash : this.netFlash;
      g.lineCap = 'round';
      const wave = x => y + Math.sin(x * 0.03 + t * 1.3) * 0.04 * u;
      const path = () => { g.beginPath(); for (let x = x0; x <= x1 + 1; x += 10) { const yy = wave(x); x === x0 ? g.moveTo(x, yy) : g.lineTo(x, yy); } };
      g.strokeStyle = 'rgba(255,214,130,0.25)'; g.lineWidth = 0.3 * u; path(); g.stroke();
      g.strokeStyle = 'rgba(255,226,160,0.6)'; g.lineWidth = 0.1 * u; path(); g.stroke();
      g.strokeStyle = '#fff4d6'; g.lineWidth = 0.03 * u; path(); g.stroke();
      // a shimmer travelling along the beam
      const sx = lerp(x0, x1, (t * 0.25) % 1);
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(sx, wave(sx), 0.5 * u, 0.06 * u, 0, 0, TAU); g.fill();
      for (let i = 0; i < Math.min(n, 8); i++) {
        const x = this.sx(8 + (i - (Math.min(n, 8) - 1) / 2) * 1.2), yy = wave(x);
        const r = (0.1 + 0.025 * Math.sin(t * 3 + i)) * u;
        g.fillStyle = 'rgba(255,200,90,0.28)'; g.beginPath(); g.arc(x, yy, r * 2.2, 0, TAU); g.fill();
        g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(x, yy, r, 0, TAU); g.fill();
      }
      g.restore();
    }

    brickKey(b, zone) {
      const z = PWT.Assets.ZONES[zone];
      if (b.kind === 'gem') return 'brick_gem';
      if (b.kind === 'magnet') return 'brick_magnet';
      if (b.kind === 'tough') return b.hp >= 2 ? 'brick_' + z + '_tough' : 'brick_' + z + '_crack';
      return 'brick_' + z;
    }
    drawBricks(g, w) {
      const u = this.unit, zone = w.zone % 4;
      for (const b of w.bricks) {
        if (!b.alive) continue;
        const bw = (b.w || 1.4) * u, bh = (b.h || 0.5) * u;
        let X = this.sx(b.x), Y = this.sy(b.y), al = 1, sc = 1;
        // the biome's blocks pop up into place row by row
        const row = b.row != null ? b.row : Math.round((8 - b.y) / 0.6), col = b.col != null ? b.col : Math.round((b.x - 1) / 1.55);
        const d = this.brickIn - (row * 0.07 + col * 0.025);
        if (d < 0.5) { const e = easeOut(d / 0.5); Y += (1 - e) * 1.2 * u; al = clamp(d / 0.25, 0, 1); }
        if (b.hitT != null && b.hitT < 0.3) sc = 1 + 0.12 * Math.sin(b.hitT * 30) * (1 - b.hitT / 0.3);
        if (al <= 0) continue;
        if (b.kind === 'magnet') {   // a soft warm pulse ring so the compass block reads
          const ph = (this.time * 0.8 + b.x * 0.1) % 1;
          g.save(); g.globalAlpha = 0.35 * (1 - ph) * al; g.strokeStyle = '#ffc060'; g.lineWidth = 0.05 * u;
          g.beginPath(); g.ellipse(X, Y, bw * (0.5 + 0.15 * ph), bh * (0.5 + 0.5 * ph), 0, 0, TAU); g.stroke(); g.restore();
        }
        this.drawSpr(g, this.brickKey(b, zone), X, Y, bw, bh, 0.5, 0.5, 0, sc, 2 - sc, al);
        if (b.kind === 'gem') {   // a soft glint sweeping across the glass
          const ph = (this.time * 0.5 + b.x * 0.13) % 1;
          if (ph < 0.25) { g.save(); g.globalAlpha = 0.5 * Math.sin(ph / 0.25 * Math.PI) * al; g.fillStyle = '#fff'; g.beginPath(); g.arc(X - bw / 2 + ph / 0.25 * bw, Y, 0.1 * u, 0, TAU); g.fill(); g.restore(); }
        }
      }
    }
    glow(g, x, y, r, col, al) {
      const c = this.spr('p_glow', r * 2, r * 2);
      g.save(); g.globalAlpha = al;
      if (c) { g.globalCompositeOperation = 'lighter'; g.drawImage(c, x - r, y - r, r * 2, r * 2); }
      else { g.fillStyle = col; g.beginPath(); g.arc(x, y, r * 0.6, 0, TAU); g.fill(); }
      g.restore();
      g.save(); g.globalAlpha = al * 0.55; g.fillStyle = col; g.beginPath(); g.arc(x, y, r * 0.55, 0, TAU); g.fill(); g.restore();
    }
    drawGems(g, w, a) {
      const u = this.unit, s = GEM * u;
      for (const m of (w.gems || [])) {
        const x = this.sx(lerp(m.px != null ? m.px : m.x, m.x, a)), y = this.sy(lerp(m.py != null ? m.py : m.y, m.y, a)), col = GEM_COL[m.color || 0];
        if (m.pulled) {   // pull streaks: short lines trailing behind the coin as it curves toward Pip
          const sp = Math.hypot(m.vx || 0, m.vy || 0) || 1, dx = -(m.vx || 0) / sp, dy = (m.vy || 0) / sp;
          g.save(); g.strokeStyle = col; g.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const off = (i - 1) * 0.14 * u, L = (0.5 + 0.12 * sp) * u * (i === 1 ? 1 : 0.7);
            const ox = -dy * off, oy = -dx * off;
            g.globalAlpha = 0.5 - Math.abs(i - 1) * 0.2; g.lineWidth = 0.06 * u;
            g.beginPath(); g.moveTo(x + ox + dx * 0.3 * u, y + oy + dy * 0.3 * u); g.lineTo(x + ox + dx * L, y + oy + dy * L); g.stroke();
          }
          g.restore();
        }
        this.glow(g, x, y, s * 0.8, col, 0.45 + 0.12 * Math.sin(this.time * 6 + m.id));
        g.save(); g.globalAlpha = 0.45; g.fillStyle = '#1c1a48'; const fl0 = m.flap != null ? m.flap : this.time * 10 + m.id, rx0 = Math.cos(fl0) > -0.2 ? 0.55 + 0.45 * Math.abs(Math.cos(fl0)) : 0.42; g.beginPath(); g.ellipse(x, y, s * 0.41 * rx0, s * 0.41, 0, 0, TAU); g.fill(); g.restore();   // a thin dark rim behind (reads on crates)
        // coin flip: face frame / edge frame from the world's flip phase, a small wobble
        const flap = m.flap != null ? m.flap : this.time * 10 + m.id, face = Math.cos(flap) > -0.2;
        const tilt = clamp(m.rot || 0, -0.4, 0.4), fx = face ? 0.55 + 0.45 * Math.abs(Math.cos(flap)) : 1;
        if (PWT.Assets.hasCustom('gem')) this.drawSlot(g, 'gem', 'gem_0', x, y, s, s, 0.5, 0.5, tilt, 0.35 + 0.65 * Math.abs(Math.cos(flap)), 1);
        else this.drawSpr(g, 'gem_' + (m.color || 0) + (face ? '' : 'b'), x, y, s, s, 0.5, 0.5, -tilt, fx, 1);
      }
    }
    drawMagnets(g, w, a) {
      const u = this.unit, s = MAG * u;
      for (const m of (w.powerups || [])) {
        const x = this.sx(lerp(m.px != null ? m.px : m.x, m.x, a)), y = this.sy(lerp(m.py != null ? m.py : m.y, m.y, a));
        const wob = m.wob != null ? m.wob : this.time * 5 + m.id;
        // a falling bubble: wobbles (one axis stretches while the other squeezes), shadow on the boardwalk
        const k = clamp(1 - m.y / 8, 0.15, 1);
        g.save(); g.globalAlpha = 0.12 + 0.2 * k; g.fillStyle = '#10122e';
        g.beginPath(); g.ellipse(x, this.sy(0) - 0.03 * u, (0.2 + 0.25 * k) * u, (0.05 + 0.04 * k) * u, 0, 0, TAU); g.fill(); g.restore();
        this.glow(g, x, y, s * 0.85, '#ffe08a', 0.34);
        this.drawSpr(g, 'magnet', x, y, s, s, 0.5, 0.5, Math.sin(wob * 0.7) * 0.15, 1 + 0.06 * Math.sin(wob), 1 - 0.06 * Math.sin(wob));
      }
    }
    _ballPos(w, a) { const b = w.ball; return [this.sx(lerp(b.px != null ? b.px : b.x, b.x, a)), this.sy(lerp(b.py != null ? b.py : b.y, b.y, a))]; }
    drawBall(g, w, a) {
      const b = w.ball; if (!b) return;
      const u = this.unit;
      let [x, y] = this._ballPos(w, a);
      if (b.onPaddle) {   // rides on Pip: follow the drawn (interpolated) paddle exactly, plus the bob
        const p = w.paddle, px = this.sx(lerp(p.px != null ? p.px : p.x, p.x, a));
        x = px + (b.stuck ? (b.stuckOff || 0) : (b.x - p.x)) * u;
        y = this.sy(p.y + (b.r || 0.22)) + this._bob();
      }
      g.save();
      for (let i = 0; i < this.trail.length - 1; i++) {
        const [tx, ty] = this.trail[i], k = (i + 1) / this.trail.length;
        g.globalAlpha = 0.3 * k; g.fillStyle = '#fff4d0';
        g.beginPath(); g.arc(this.sx(tx), this.sy(ty), (b.r || 0.22) * u * (0.4 + 0.6 * k), 0, TAU); g.fill();
      }
      g.restore();
      const s = BALL * u * (1 + 0.035 * Math.sin(this.time * 7));
      if (PWT.Assets.hasCustom('ball')) {
        this.glow(g, x, y, s * 0.75, '#fff4d0', 0.5);
        this.drawSlot(g, 'ball', 'ball', x, y, s * 0.8, s * 0.8, 0.5, 0.5, this.time * 2);
      } else this.drawSpr(g, 'ball', x, y, s, s, 0.5, 0.5);
    }
    _bob() { return Math.sin(this.time * 2.4) * 0.04 * this.unit; }
    /* serve or compass-held ball: the dotted arc from World.previewArc() (the exact launch under this biome's
     * gravity, up to the first wall / ceiling / block contact), with marching dots and a soft ring at the contact */
    drawAim(g, w, a) {
      const b = w.ball, p = w.paddle;
      if (!b || !p || !(b.stuck || (w.phase === 'serve' && b.onPaddle)) || typeof w.previewArc !== 'function') return;
      if (this.banner) return;   // let the biome banner be read first (QA: the arc ran through its text)
      let pts; try { pts = w.previewArc(); } catch (e) { pts = null; }
      if (!pts || pts.length < 2) return;
      const u = this.unit, dxp = (lerp(p.px != null ? p.px : p.x, p.x, a) - p.x) * u + this._bob() * 0;
      const ph = (this.time * 2.2) % 1, n = pts.length;
      g.save();
      for (let i = 1; i < n - 1; i++) {
        const k = 1 - i / n, f = i + ph;   // the dots march along the arc
        const j = Math.min(n - 2, Math.floor(f)), t = f - j, q = pts[j], r = pts[j + 1];
        const x = this.sx(lerp(q.x, r.x, t)) + dxp, y = this.sy(lerp(q.y, r.y, t));
        g.globalAlpha = (0.45 + 0.55 * k) * (i === 1 ? ph : 1);
        g.fillStyle = i % 2 ? '#fff1b0' : '#ffffff'; g.strokeStyle = 'rgba(28,26,72,.55)'; g.lineWidth = 0.035 * u;
        g.beginPath(); g.arc(x, y, (0.09 + 0.05 * k) * u, 0, TAU); g.fill(); g.stroke();
      }
      const L = pts[n - 1];
      g.globalAlpha = 0.55 + 0.25 * Math.sin(this.time * 6); g.strokeStyle = '#ffffff'; g.lineWidth = 0.05 * u;
      g.beginPath(); g.arc(this.sx(L.x) + dxp, this.sy(L.y), 0.22 * u, 0, TAU); g.stroke();
      g.restore();
    }
    /* the ship's pennant on a mast at the left of the field (behind the play): blows the way the wind blows, limp when
     * calm, flaps faster in a stronger wind. Mast foot on the boardwalk at x 1.7 u, top at y 3.85 (under the crates). */
    drawFlag(g, w) {
      const u = this.unit, k = this.k, X = this.sx(1.7), top = this.sy(3.85), foot = this.sy(0);
      const under = w.paddle && Math.abs(w.paddle.x - 1.7) < w.paddle.w / 2 + 0.8;   // fade while Pip skates under it
      this._flagAl = lerp(this._flagAl == null ? 1 : this._flagAl, under ? 0.5 : 1, 0.15);
      g.save(); g.globalAlpha *= this._flagAl * (under ? 0.8 : 1); g.lineCap = 'round';
      g.strokeStyle = '#6b4a2e'; g.lineWidth = 0.13 * u; g.beginPath(); g.moveTo(X, foot); g.lineTo(X, top - 0.12 * u); g.stroke();
      g.strokeStyle = '#a77b4f'; g.lineWidth = 0.05 * u; g.beginPath(); g.moveTo(X - 0.02 * u, foot); g.lineTo(X - 0.02 * u, top - 0.1 * u); g.stroke();
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(X, top - 0.16 * u, 0.09 * u, 0, TAU); g.fill();
      g.restore();
      const scale = w._windScale ? Math.max(0.05, w._windScale()) : 0.6, f = clamp(this.flagAx / scale, -1, 1), a = Math.abs(f);
      const fw = 96 * k * 1.0, fh = 64 * k * 1.0, hx = 4 / 96, hy = 8 / 64;
      const fa = 0.4 + 0.6 * clamp((this._flagAl - 0.5) / 0.5, 0, 1) * 1 + 0.2 * (1 - clamp((this._flagAl - 0.5) / 0.5, 0, 1));
      if (a < 0.12) { this.drawSpr(g, 'flag_calm', X, top, fw, fh, hx, hy, Math.sin(this.time * 1.3) * 0.03, 1, 1, fa); return; }
      const fr = Math.sin(this.flagPh) > 0 ? 'flag_0' : 'flag_1', dir = f > 0 ? 1 : -1;
      // a weaker wind lets the cloth droop a little (rotate down from the hoist), a gust holds it straight out
      const droop = (1 - Math.min(1, a)) * 0.45;
      this.drawSpr(g, fr, X, top, fw, fh, hx, hy, dir * droop, dir * (0.75 + 0.25 * Math.min(1, a)), 1, fa);
    }
    /* Gusty the wind cloud: floats in on the upwind side at a windWarn and puffs the new wind across the field (for a
     * calm he arrives sleepy in the middle and yawns), then drifts off. Low and to the side, so the ball stays clear. */
    drawGusty(g, w, a) {
      const G = this.gusty; if (!G) return;
      const u = this.unit, t = G.t, dir = G.dir;
      const inK = easeOut(clamp(t / 0.6, 0, 1)), outK = clamp((t - (G.life - 0.8)) / 0.8, 0, 1);
      // upwind side; a calm comes from the side the last wind blew from (never parks over Pip in the middle)
      const side = dir !== 0 ? -dir : (G.prev > 0 ? -1 : 1);
      const X0 = side < 0 ? 0.95 : 15.05, wx = X0 + side * (1 - inK) * 1.6 + (dir === 0 ? 0 : dir * outK * 0.8), wy = 3.25 + 0.6 * outK;
      const X = this.sx(wx), Y = this.sy(wy) + Math.sin(this.time * 2.2) * 0.06 * u;
      let al = inK * (1 - outK) * 0.95;
      if (w.ball) { const b = w.ball; if (Math.hypot(b.x - wx, b.y - wy) < 1.4) al *= 0.35; }   // see-through when the ball is near
      if (al <= 0.01) return;
      const puffing = dir !== 0 && t > 1.0 && t < G.life - 0.6;
      const sz = 1.6 * u * (puffing ? 1 + 0.06 * Math.sin(this.time * 9) : 1);
      this.drawSpr(g, puffing ? 'gusty_puff' : 'gusty_idle', X, Y, sz, sz * 0.75, 0.5, 0.5, 0, dir < 0 ? -1 : 1, 1, al);
      if (puffing) {   // breath streaks flying downwind
        g.save(); g.lineCap = 'round'; g.strokeStyle = '#ffffff';
        for (let i = 0; i < 3; i++) {
          const ph = (this.time * 1.4 + i / 3) % 1, x0 = X + dir * (0.7 + ph * 3.2) * u, yy = Y + (i - 1) * 0.28 * u + Math.sin(ph * 6 + i) * 0.08 * u;
          g.globalAlpha = al * 0.55 * Math.sin(ph * Math.PI); g.lineWidth = 0.07 * u;
          g.beginPath(); g.moveTo(x0, yy); g.lineTo(x0 + dir * 0.7 * u, yy); g.stroke();
        }
        g.restore();
      }
    }
    /* Pip IS the paddle. Art bounce line (sail top, y 14, x 6…234) sits on the physics line, uniform scale = w / 228. */
    drawWisp(g, w, a) {
      const p = w.paddle, u = this.unit;
      const x = this.sx(lerp(p.px != null ? p.px : p.x, p.x, a)), lineY = this.sy(p.y);
      const k = p.w * u / WISP_SPAN, W = WISP_ART_W * k, H = WISP_ART_H * k;
      const bob = this._bob(), sq = Math.max(this.squash, p.squash || 0);
      const lean = clamp(-(p.vx || 0) * 0.006, -0.05, 0.05);
      // soft shadow on the ground line
      const roof = this.sy(0), hb = (WISP_BOTTOM - WISP_TOP) * k;
      g.save(); g.globalAlpha = 0.28 + 0.06 * (bob / (0.04 * u)); g.fillStyle = '#1a1424';
      g.beginPath(); g.ellipse(x, roof - 0.03 * u, p.w * u * 0.4, 0.09 * u, 0, 0, TAU); g.fill(); g.restore();
      const mag = w.magnet && w.magnet.t > 0;
      if (mag) this.drawMagnetField(g, w, x, lineY + bob, k);
      // squash: anchored at the body bottom; wider and flatter for a moment after a hit, then springs back
      const sxk = 1 + 0.09 * sq, syk = 1 - 0.15 * sq + 0.01 * Math.sin(this.time * 3);
      const bottomY = lineY + hb + bob, ay = WISP_BOTTOM / WISP_ART_H;
      if (PWT.Assets.hasCustom('hero')) {
        const bw = Math.min(p.w * 0.55, 2.0) * u, bh = (hb - 0.25 * u);
        g.save(); g.translate(x, bottomY); g.rotate(lean); g.scale(sxk, syk);
        this.drawSlot(g, 'hero', 'pup_idle', 0, 0, bw, bh, 0.5, 1, 0);
        g.restore();
        this.drawMat(g, x, lineY + bob, p.w * u, k, sxk);
      } else {
        // visual QA P1: the body keeps one size on every difficulty (1.35 u from the sail to the wheels, so the wheels
        // always touch the boardwalk); only the sail (art y 0…26) stretches to the paddle width
        const face = p.face || 'idle';
        const key = PWT.Assets.img['pup_' + face] ? 'pup_' + face : 'pup_idle';
        const k0 = (CONFIG_Y() * u) / (WISP_BOTTOM - WISP_TOP), W0 = WISP_ART_W * k0, H0 = WISP_ART_H * k0;
        const by0 = lineY + (WISP_BOTTOM - WISP_TOP) * k0 + bob, cut = lineY + bob + (26 - WISP_TOP) * k0;
        g.save(); g.beginPath(); g.rect(x - W0, cut, 2 * W0, H0); g.clip();
        this.drawSpr(g, key, x, by0, W0, H0, 0.5, ay, lean, 1 + 0.05 * sq, 1 - 0.06 * sq);
        g.restore();
        g.save(); g.beginPath(); g.rect(x - W, lineY + bob - 30 * k0, 2 * W, cut - (lineY + bob - 30 * k0)); g.clip();
        this.drawSpr(g, key, x, lineY + bob, W * sxk, H0, 0.5, WISP_TOP / WISP_ART_H, 0, 1, syk);
        g.restore();
      }
      if (mag) this.drawMagnetRing(g, w, x, lineY + hb * 0.3 + bob, p.w * u, hb);
    }
    /* the bounce-sail drawn in code over a custom hero picture: bamboo rim, coral-and-white stripes, two poles */
    drawMat(g, x, top, wpx, k, sxk) {
      const w = wpx * sxk, h = 12 * k;
      g.save(); g.translate(x, top);
      g.strokeStyle = '#b08c3e'; g.lineWidth = 3 * k; g.lineCap = 'round';
      for (const f of [-0.12, 0.12]) { g.beginPath(); g.moveTo(f * w, h); g.lineTo(f * w * 0.8, h + 22 * k); g.stroke(); }
      this.pill(g, -w / 2, 0, w, h, '#b08c3e');
      g.save(); g.beginPath(); g.rect(-w / 2 + 2 * k, 2 * k, w - 4 * k, h - 4 * k); g.clip();
      const n = 9, sw = (w - 4 * k) / n;
      for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#fff8f0' : '#ff5a4c'; g.fillRect(-w / 2 + 2 * k + i * sw, 2 * k, sw + 0.5, h - 4 * k); }
      g.restore();
      g.restore();
    }
    /* compass pull: golden arcs over Pip's sail shrinking inward (coins are drawn to him) */
    drawMagnetField(g, w, x, y, k) {
      const u = this.unit, t = this.time, R0 = w.paddle.w * u * 0.45;
      g.save(); g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const ph = 1 - ((t * 0.9 + i / 3) % 1);   // inward: arcs shrink toward Pip
        const r = R0 + ph * 2.2 * u;
        g.globalAlpha = 0.28 * Math.sin(ph * Math.PI);
        g.strokeStyle = i % 2 ? '#fff1a8' : '#ffc23a'; g.lineWidth = 0.06 * u;
        g.setLineDash([0.22 * u, 0.2 * u]);
        g.beginPath(); g.ellipse(x, y, r, r * 0.62, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      }
      g.restore();
    }
    /* compass timer: an ellipse ring around Pip that empties clockwise; blinks in the last 2 s */
    drawMagnetRing(g, w, x, cy, wpx, h) {
      const u = this.unit, m = w.magnet, f = clamp(m.t / (m.max || 10), 0, 1);
      const warn = m.t < 2 ? 0.55 + 0.45 * Math.sin(this.time * 18) : 1;
      const rx = wpx * 0.5 + 0.22 * u, ry = h * 0.42 + 0.12 * u;
      g.save(); g.lineCap = 'round';
      g.globalAlpha = 0.22; g.strokeStyle = '#ffffff'; g.lineWidth = 0.09 * u;
      g.beginPath(); g.ellipse(x, cy, rx, ry, 0, 0, TAU); g.stroke();
      g.globalAlpha = 0.9 * warn; g.lineWidth = (0.09 + 0.05 * this.magPulse) * u;
      const a0 = -Math.PI / 2, a1 = a0 + TAU * f;
      const grd = g.createLinearGradient(x - rx, 0, x + rx, 0); grd.addColorStop(0, '#ffb347'); grd.addColorStop(1, '#ffe27a');
      g.strokeStyle = grd;
      g.beginPath(); g.ellipse(x, cy, rx, ry, 0, a0, a1); g.stroke();
      // a bright bead at the moving end
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + Math.cos(a1) * rx, cy + Math.sin(a1) * ry, 0.09 * u, 0, TAU); g.fill();
      g.restore();
    }
    drawFlyers(g) {
      for (const f of this.flyers) {
        const al = clamp(1 - f.t / f.life, 0, 1) * (f.t < 0.06 ? f.t / 0.06 : 1) * (f.fade || 1);
        if (f.key === 'p_sparkle') { g.save(); g.globalCompositeOperation = 'lighter'; }   // glow, never grey dust
        this.drawSpr(g, f.key, f.x, f.y, f.size, f.size, 0.5, 0.5, f.rot, 1, 1, al);
        if (f.key === 'p_sparkle') g.restore();
      }
      for (const r of this.rings) {
        if (r.t < 0) continue;
        const k = r.t / r.life;
        g.save(); g.globalAlpha = (1 - k) * 0.8; g.strokeStyle = r.col; g.lineWidth = Math.max(1, 0.06 * this.unit * (1 - k));
        g.beginPath(); g.arc(r.x, r.y, lerp(r.r0, r.r1, easeOut(k)), 0, TAU); g.stroke(); g.restore();
      }
    }
    drawTexts(g) {
      const u = this.unit;
      g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      for (const t of this.texts) {
        const k = t.t / t.life, pop = k < 0.15 ? 0.6 + 0.4 * easeOut(k / 0.15) * 1.15 : 1;
        const size = 0.42 * u * t.sc * pop;
        g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        g.font = '900 ' + size.toFixed(1) + 'px ' + FONT;
        const y = t.y - easeOut(k) * 0.8 * u;
        g.lineWidth = size * 0.22; g.strokeStyle = 'rgba(28,26,72,0.92)'; g.strokeText(t.s, t.x, y);
        g.fillStyle = t.col; g.fillText(t.s, t.x, y);
      }
      g.restore();
    }

    pill(g, x, y, w, h, col) {
      const r = h / 2;
      g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(x + r, y + h); g.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); g.closePath();
      g.fillStyle = col; g.fill();
    }
    /* HUD: [score | hearts | gem n/10 | magnet timer] pill top-left, the zone name in a dark pill right of it */
    drawHud(g, w) {
      const pal = PAL[PWT.Assets.ZONES[w.zone % 4]], I = this.ins;
      // bigger on phones (undo the small CSS scale), but the pill never reaches down over the top brick row:
      // its height is capped to the free band, and the contents may grow up to 1.2× inside it
      const s0 = Math.max(0.8, Math.min(1.15, this.VH / 540)) * (this.portrait ? 1.25 : Math.max(1, Math.min(1.4, 0.95 / (this.cssScale || 1))));
      const x0 = 10 + I.left, y0 = 8 + I.top;
      let top = 0; for (const b of w.bricks) top = Math.max(top, b.y + (b.h || 0.5) / 2);
      const h0 = 34 * Math.min(s0, Math.max(0.8, top ? (this.sy(top) - 3 - y0) / 34 : s0));
      let s = Math.min(s0, h0 / 34 * 1.2);
      const sFull = s;
      {   // the main pill must end before the pause / mute buttons (QA: upright phones ran it under Pause)
        g.save(); g.font = '900 ' + (22 * s).toFixed(1) + 'px ' + FONT;
        const tw0 = g.measureText(String(w.score)).width, sh = Math.min(w.maxHearts, Math.max(3, w.hearts + 1));
        const W0 = 18 * s + tw0 + 14 * s + sh * 22 * s + 76 * s + (w.magnet && w.magnet.t > 0 ? 34 * s : 0);
        g.restore();
        const room = (this._btnL || this.VW) - 6 - x0;
        if (W0 > room) s *= Math.max(0.55, room / W0);
      }
      const h = h0 * (s / sFull);
      g.save();
      g.font = '900 ' + (22 * s).toFixed(1) + 'px ' + FONT; g.textBaseline = 'middle';
      const sc = String(w.score), tw = g.measureText(sc).width;
      const shown = Math.min(w.maxHearts, Math.max(3, w.hearts + 1));
      const heartsW = shown * 22 * s, gemW = 76 * s, mag = w.magnet && w.magnet.t > 0, magW = mag ? 34 * s : 0;
      const W = 18 * s + tw + 14 * s + heartsW + gemW + magW;
      const zn = ZONE_INFO[w.zone % 4].name + ((w.loop || 0) > 0 ? ' · ' + (w.loop + 1) : '');
      const wd = w.wind || { ax: 0, dir: 0, label: 'calm' }, pend = wd.pending, warnOn = !!pend && this.time % 0.5 < 0.32;
      const gw = warnOn ? (pend.dir === 0 ? 'Calm soon' : 'Wind coming!') : (W_WORD[wd.label] || 'Calm');
      g.font = '800 ' + (14 * s).toFixed(1) + 'px ' + FONT;
      const gaugeW = 46 * s, gTxtW = Math.max(g.measureText(gw).width, g.measureText('Wind coming!').width);
      const zw = g.measureText(zn).width + 20 * s + 10 * s + 18 * s + gaugeW + 6 * s + gTxtW, zh = Math.min(26 * s, h);
      const zRight = x0 + W + 8 * s + zw < (this._btnL || this.VW);   // the zone name fits beside the main pill
      const zx = zRight ? x0 + W + 8 * s : x0 + 6 * s, zy = zRight ? y0 + (h - zh) / 2 : y0 + h + 4 * s;
      g.font = '900 ' + (22 * s).toFixed(1) + 'px ' + FONT;
      this._hudW = zRight ? zx + zw : x0 + W;
      // fade both pills when the ball flies behind them, so a child never loses sight of it
      let al = 0.88;
      if (w.ball) { const [bx, by] = this._ballPos(w, w.alpha || 0); if (bx < Math.max(x0 + W, zx + zw) + 20 && by < (zRight ? y0 + h : zy + zh) + 16) al = 0.4; }
      this._hudAl = this._hudAl == null ? al : lerp(this._hudAl, al, 0.25);
      g.globalAlpha = this._hudAl;
      this.pill(g, x0, y0, W, h, pal.bar);
      g.fillStyle = '#2c2f5a'; g.fillText(sc, x0 + 14 * s, y0 + h / 2 + 1);
      let hx = x0 + 14 * s + tw + 14 * s;
      for (let i = 0; i < shown; i++) {
        const full = i < w.hearts;
        let sz = 20 * s;
        if (this.heartPulse > 0 && i === w.hearts - 1) sz *= 1 + 0.4 * this.heartPulse;
        if (this.heartPulse < 0 && i === w.hearts) sz *= 1 + 0.4 * -this.heartPulse;
        const es = full ? sz : sz * 0.78;
        this.drawSpr(g, full ? 'heart' : 'heart_empty', hx + 10 * s, y0 + h / 2, es, es, 0.5, 0.5, 0, 1, 1, full ? 1 : 0.55);
        hx += 22 * s;
      }
      hx += 6 * s;
      const ss = 22 * s * (1 + 0.35 * this.gemPulse);
      if (PWT.Assets.hasCustom('gem')) this.drawSlot(g, 'gem', 'gem_hud', hx + 10 * s, y0 + h / 2, ss, ss, 0.5, 0.5, 0);
      else this.drawSpr(g, 'gem_hud', hx + 10 * s, y0 + h / 2, ss, ss, 0.5, 0.5);
      g.font = '900 ' + (17 * s).toFixed(1) + 'px ' + FONT; g.fillStyle = '#2c2f5a';
      g.fillText(String((w.gemCount || 0) % 10) + '/10', hx + 23 * s, y0 + h / 2 + 1);
      if (mag) {   // a small magnet with a pie that empties
        const cx = hx + gemW + 12 * s, cy = y0 + h / 2, r = 13 * s, f = clamp(w.magnet.t / (w.magnet.max || 10), 0, 1);
        g.fillStyle = 'rgba(255,107,107,0.28)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * f); g.closePath(); g.fill();
        if (w.magnet.t < 2) g.globalAlpha *= 0.55 + 0.45 * Math.sin(this.time * 18);
        this.drawSpr(g, 'magnet', cx, cy, 24 * s, 24 * s, 0.5, 0.5);
      }
      // zone name: a smaller dark pill on the same row, right of the first (shares its fade)
      g.globalAlpha = this._hudAl * 0.9;
      g.font = '800 ' + (14 * s).toFixed(1) + 'px ' + FONT;
      this.pill(g, zx, zy, zw, zh, 'rgba(40,26,52,0.72)'); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#fff6ea'; g.fillText(zn, zx + 10 * s, zy + zh / 2 + 1);
      // wind gauge: a windsock icon, a bar with a centre tick and an arrow growing toward the way the wind blows now
      // (the eased value), the word; while a change is announced the word blinks and a ghost arrow shows the new wind
      {
        let cx = zx + 10 * s + g.measureText(zn).width + 10 * s;
        const gp = 1 + 0.3 * (this.windPulse || 0);
        this.drawSpr(g, 'wind_hud', cx + 8 * s, zy + zh / 2, 20 * s * gp, 20 * s * gp, 0.5, 0.5);
        cx += 18 * s;
        const bh = 8 * s, by = zy + zh / 2 - bh / 2, mid = cx + gaugeW / 2, cy = zy + zh / 2;
        const scale = w._windScale ? Math.max(0.05, w._windScale()) : 0.6;
        const col = wd.label === 'gust' ? '#ffb44a' : wd.label === 'breeze' ? '#8fe4ff' : '#d8e6f0';
        this.pill(g, cx, by, gaugeW, bh, 'rgba(255,255,255,0.22)');
        g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(mid - 0.75, by - 1, 1.5, bh + 2);
        const arrow = (f, c, al) => {
          f = clamp(f, -1, 1); if (Math.abs(f) < 0.04) { g.fillStyle = c; g.beginPath(); g.arc(mid, cy, bh * 0.45, 0, TAU); g.fill(); return; }
          const L = f * gaugeW * 0.5, hd = Math.sign(f) * Math.min(Math.abs(L), 6 * s);
          g.save(); g.globalAlpha *= al; g.strokeStyle = c; g.fillStyle = c; g.lineWidth = bh * 0.55; g.lineCap = 'round';
          g.beginPath(); g.moveTo(mid, cy); g.lineTo(mid + L - hd * 0.6, cy); g.stroke();
          g.beginPath(); g.moveTo(mid + L, cy); g.lineTo(mid + L - hd, cy - bh * 0.8); g.lineTo(mid + L - hd, cy + bh * 0.8); g.closePath(); g.fill();
          g.restore();
        };
        if (pend) arrow(pend.ax / scale, '#ffffff', 0.35 + 0.35 * Math.sin(this.time * 12));
        arrow(wd.ax / scale, col, 1);
        if (this.windPulse > 0) { g.save(); g.globalAlpha *= this.windPulse; g.strokeStyle = col; g.lineWidth = 2 * s; g.beginPath(); g.ellipse(mid, cy, gaugeW * (0.6 + 0.3 * (1 - this.windPulse)), bh * 1.6, 0, 0, TAU); g.stroke(); g.restore(); }
        g.fillStyle = warnOn ? '#ffffff' : col; g.fillText(gw, cx + gaugeW + 6 * s, cy + 1);
      }
      g.restore();
    }
    drawHints(g, w, mode) {
      if (mode !== 'playing') return;
      const u = this.unit, touch = !!(PWT.Game && PWT.Game.isTouch);
      const say = (msg, x, y, size, col) => {
        g.font = '900 ' + size.toFixed(1) + 'px ' + FONT;
        g.lineWidth = size * 0.24; g.strokeStyle = 'rgba(24,22,64,0.88)'; g.strokeText(msg, x, y);
        g.fillStyle = col; g.fillText(msg, x, y);
      };
      g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const size = 0.4 * u * (this.portrait ? 1.2 : 1), bob = Math.sin(this.time * 4) * 0.08 * u;
      const x = clamp(this.sx(w.paddle.x), 3 * u, this.VW - 3 * u), y = this.sy(w.paddle.y + 1.35);
      if (w.phase === 'serve' && w.ball && !this.banner) {
        if ((w.gems || []).length) g.globalAlpha = 0.75;   // see-through while gems fall behind it
        // beside Pip, on the side away from where the dotted arc goes (visual QA: it sat on the arc)
        const side = (w.ball.stuckOff || 0) >= 0 ? -1 : 1, hx = clamp(x + side * 3.6 * u, 3.4 * u, this.VW - 3.4 * u), hy = this.sy(w.paddle.y + 0.95);
        say(touch ? 'Tap to serve!' : 'Click or Space to serve!', hx, hy + bob, size, '#ffffff');
        if (this.hint) say(touch ? '← slide to move Pip →' : '← move the mouse or use the arrow keys →', clamp(hx, 4.2 * u, this.VW - 4.2 * u), hy + bob - size * 1.15, size * 0.75, '#fff3c8');
      } else if (w.ball && w.ball.stuck) {
        const side = (w.ball.stuckOff || 0) >= 0 ? -1 : 1;   // on the side away from the aim guide
        say(touch ? 'Slide to aim · tap to let go!' : 'Aim · click or Space to let go!', clamp(x + side * 3.4 * u, 4.2 * u, this.VW - 3 * u), this.sy(w.paddle.y + 1.0) + bob, size * 0.85, '#ffe8b0');
      }
      g.restore();
      if (w.phase === 'clear') {
        const t = this.vis.t < 1 ? this.vis.t : 1, k = clamp(t / 0.12, 0, 1) * clamp((1 - t) / 0.15 + 0.15, 0, 1);
        this.bigText(g, 'All cleared!', this.VW / 2, this.sy(5.0), 0.85 * u * (0.6 + 0.4 * easeOut(k)), '#ffe36a', k);
        this.bigText(g, 'Sailing on…', this.VW / 2, this.sy(4.1), 0.45 * u, '#fff3e2', k * 0.95);
      }
    }
    bigText(g, s, x, y, size, col, al) {
      g.save(); g.globalAlpha = clamp(al, 0, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.font = '900 ' + size.toFixed(1) + 'px ' + FONT;
      g.lineWidth = size * 0.2; g.strokeStyle = '#1e1c52'; g.strokeText(s, x, y);
      g.fillStyle = col; g.fillText(s, x, y); g.restore();
    }
    drawBanner(g) {
      const b = this.banner, z = ZONE_INFO[b.s % 4], u = this.unit, t = b.t;
      const al = t < 0.3 ? t / 0.3 : t > 1.5 ? Math.max(0, (1.9 - t) / 0.4) : 1;
      // reads top-down: name, wind word, hint — all above the ball resting on the sail (QA P1). Upright phones:
      // the field is a strip at the bottom, so the banner goes in the empty sky above it, bigger
      const pk = this.portrait ? 1.6 : 1;
      const y = this.portrait ? Math.max(this.sy(8.6) - 2.6 * u, this.ins.top + 150) : this.sy(3.55) - 1.12 * u;
      const name = z.name + (b.loop > 0 ? ' · round ' + (b.loop + 1) : '');
      const hint = z.hint;
      this.bigText(g, name, this.VW / 2, y, 0.75 * u * pk, '#ffffff', al);
      this.bigText(g, z.wind, this.VW / 2, y + 0.62 * u * pk, 0.5 * u * pk, z.pal.glow, al);
      g.save(); g.globalAlpha = al * 0.95; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const s2 = 0.34 * u * pk;
      g.font = '800 ' + s2.toFixed(1) + 'px ' + FONT; g.lineWidth = s2 * 0.22; g.strokeStyle = 'rgba(24,22,64,0.88)';
      g.strokeText(hint, this.VW / 2, y + 1.12 * u * pk); g.fillStyle = '#fff3c8'; g.fillText(hint, this.VW / 2, y + 1.12 * u * pk);
      g.restore();
    }
    drawDebug(g, w, a) {
      const u = this.unit, p = w.paddle;
      g.save(); g.lineWidth = 1; g.strokeStyle = '#f0f';
      for (const b of w.bricks) if (b.alive) g.strokeRect(this.sx(b.x - b.w / 2), this.sy(b.y + b.h / 2), b.w * u, b.h * u);
      if (w.ball) { g.beginPath(); g.arc(this.sx(w.ball.x), this.sy(w.ball.y), w.ball.r * u, 0, TAU); g.stroke(); }
      g.strokeStyle = '#0ff'; g.beginPath(); g.moveTo(this.sx(p.x - p.w / 2), this.sy(p.y)); g.lineTo(this.sx(p.x + p.w / 2), this.sy(p.y)); g.stroke();
      g.strokeStyle = '#0f0'; g.strokeRect(this.sx(p.x - p.w / 2 - 0.25), this.sy(1.8), (p.w + 0.5) * u, 1.6 * u);   // gem catch box
      for (const m of (w.gems || [])) { g.beginPath(); g.arc(this.sx(m.x), this.sy(m.y), 0.3 * u, 0, TAU); g.stroke(); }
      for (const m of (w.powerups || [])) { g.beginPath(); g.arc(this.sx(m.x), this.sy(m.y), 0.35 * u, 0, TAU); g.stroke(); }
      g.strokeStyle = '#ff0'; g.strokeRect(this.sx(0), this.sy(8.6), 16 * u, 8.6 * u);
      g.fillStyle = '#ff0'; g.font = '12px monospace'; g.fillText((w.phase || '') + ' mag ' + (w.magnet ? w.magnet.t.toFixed(1) : 0), this.sx(0.2), this.sy(8.2));
      g.restore();
    }
  }
  /* zone palettes from levels/palette.json (environment artist) override the built-in ones when present */
  Renderer.W_WORD = W_WORD;
  Renderer.applyPalette = function (json) {
    if (!json) return;
    for (const k in PAL) if (json[k]) Object.assign(PAL[k], json[k]);
    syncInfo();
  };
  Renderer.ZONE_INFO = ZONE_INFO;
  Renderer.PAL = PAL;
  Renderer.GEM_COL = GEM_COL;
  PWT.Renderer = Renderer;
})(window.PWT = window.PWT || {});
