/* PB.Renderer — side-view factory renderer, mobile-first. The canvas fills the screen in portrait and landscape
 * (logical VW×VH, see computeView). The world is screen-independent: it works in the normalised play box P (x, y in
 * 0..1, DESIGN §2); computeLayout() maps P onto the screen rectangle L.box. Bolt the leaf press hangs from the beam at
 * the top centre and puffs leaves out of his chute; they flutter down (w.notePos: drag + beat-locked sway) onto three
 * springy pads; Pim the penguin stands right of the pad of his lane, bonks it, and grows bigger as he keeps the beat.
 * The static shift (wall, windows, pipes, lamps, floor, props, beam) is pre-rendered ONCE per shift and size into a
 * device-pixel canvas and blitted pixel-exact, with a crossfade between shifts. On top: the wall clock, pads with
 * approach rings, Bolt, Pim, leaves, weather particles, juicy effects and the HUD. */
(function (PB) {
  'use strict';
  const TOD_INFO = [
    { key: 'dawn', name: 'Dawn Shift', floor: 'Shift 1', color: '#ffa8c8', dark: '#4a3360', wall: '#bdb5cf', deck: '#9d95b3', hour: 6,
      sub: 'Sunrise · calm little swings', hint: 'Tap the pad when the leaf lands!' },
    { key: 'noon', name: 'Noon Shift', floor: 'Shift 2', color: '#7fd0ff', dark: '#24425f', wall: '#c4d0de', deck: '#9fadc0', hour: 12,
      sub: 'Bright noon · busy steam', hint: 'Watch the leaf swing tick … tock … tap!' },
    { key: 'sunset', name: 'Sunset Shift', floor: 'Shift 3', color: '#ffb45e', dark: '#5a3424', wall: '#cbc0ba', deck: '#a69a9b', hour: 18,
      sub: 'Golden sunset · breezy, wide swings', hint: 'The breeze swings the leaves wide!' },
    { key: 'night', name: 'Night Shift', floor: 'Shift 4', color: '#c4a2ff', dark: '#211c4a', wall: '#474479', deck: '#4f4c86', hour: 21,
      sub: 'Night · glowing leaves', hint: 'Follow the glowing leaves!' }
  ];
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const PIM = 84, COIN = 44, COIN_S = 50, BOLT = 150, PAD = [120, 72];
  const HUD_H = 64, TILE = 192;
  const JUDGE = { perfect: ['Perfect!', '#ffe14d'], good: ['Good', '#9ff0c0'] };
  const GEOM = () => PB.GEOM || { launch: { x: 0.5, y: 0.12 }, pads: [{ x: 0.22, y: 0.84 }, { x: 0.5, y: 0.84 }, { x: 0.78, y: 0.84 }], deckY: 0.97, pimDx: 0.095 };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.world = null; this.weather = null;
      this.fx = []; this.texts = []; this.fly = [];
      this.time = 0; this.shake = 0; this.flash = 0; this.redFlash = 0; this.beatPulse = 0; this.padFlash = [0, 0, 0];
      this.vis = { cur: 0, prev: 0, t: 1 };
      this.banner = null; this.count = null;
      this.VW = 960; this.VH = 540; this.ins = { top: 0, right: 0, bottom: 0, left: 0 };
      this._bg = new Map();
      this.debug = /[?&]debug=1/.test(location.search);
      const mp = /[?&]maxpx=([\d.]+)/.exec(location.search); this.maxPx = mp ? +mp[1] : 0;
      this.resize();
    }

    /* Logical canvas size by aspect: landscape ≥ 16:9 → 540 tall, up to 1280 wide; other landscape → 960 wide, up to
     * 960 tall; portrait → 560 wide (720 on tablets), up to 1600 tall. Beyond the clamps the canvas letter-boxes. */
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
      const dpr = window.devicePixelRatio || 1, touch = !!(PB.Game && PB.Game.isTouch);
      let px = v.s * dpr;
      const cap = touch ? 3.2e6 : 1920 * 1080;
      if (v.VW * v.VH * px * px > cap) px = Math.sqrt(cap / (v.VW * v.VH));
      if (this.maxPx) px = Math.min(px, this.maxPx);
      px = Math.max(0.5, px);
      // PERF: only reallocate the backing store and drop the pre-rendered floors when the pixels really change
      // (iOS fires resize / visualViewport events for toolbar moves that keep the same logical size).
      const cw = Math.round(v.VW * px), ch = Math.round(v.VH * px);
      const changed = c.width !== cw || c.height !== ch || this.px !== px || !this._view || this._view.VW !== v.VW || this._view.VH !== v.VH ||
        this._view.ins.left !== v.ins.left || this._view.ins.bottom !== v.ins.bottom || this._view.ins.top !== v.ins.top || this._view.ins.right !== v.ins.right;
      this.px = px;
      if (changed) { c.width = cw; c.height = ch; this._bg.clear(); }
      this._hudK = clamp(0.95 / v.s, 1, 1.7);   // HUD scale so small HUD text stays ≥ ~14 CSS px on phones
      this._view = v;
      this.layout = this.computeLayout(v);
      const hud = document.getElementById('hud'), toast = document.getElementById('toast');
      const I = v.ins, S = v.s;
      if (hud) { hud.style.top = (v.top + (I.top + 12) * S) + 'px'; hud.style.right = (v.left + (I.right + 12) * S) + 'px'; }
      if (toast) toast.style.bottom = (v.top + (I.bottom + 40) * S) + 'px';
      this._measureHud();
      this.layout = this.computeLayout(v);   // again, now that the HUD buttons are measured
      if (this.weather && this.weather.resize) this.weather.resize(v.VW, v.VH, { deckY: this.layout.deck });
      PB.Assets.setScale(this.px);
      // PERF: _bg.clear() dropped the next floor's prewarmed background → re-queue it (else the next floor change
      // rebuilds it inside a frame: 70–270 ms), and re-rasterize this floor's sprites in idle time.
      if (changed && this.world) { this.prewarm((this.vis.cur + 1) % 4); this.warmSprites([this.vis.cur, (this.vis.cur + 1) % 4]); }
    }

    /* DESIGN §2: the play box P → screen, plus drum, Bolt, Pim and window placement. All logical px. */
    computeLayout(v) {
      const VW = v.VW, VH = v.VH, I = v.ins, portrait = VW < VH, G = GEOM();
      const gs = this.gs = portrait && v.s < 0.9 ? 1.3 : (!portrait && v.s < 0.85 ? 1.2 : 1);   // phones: bigger leaves / drums
      const hudH = (v.s < 0.75 ? 80 : HUD_H) * (portrait ? 1.1 : 1) * (this._hudK > 1.2 ? 1.15 : 1);
      // portrait: the shift plate sits under the score plate (top left), so the play box (Bolt, leaf paths) starts below both
      const top = I.top + (portrait ? Math.max(hudH, 12 + 110 * (this._hudK || 1)) : hudH) + 6;
      const bx = I.left + 10, bw = VW - I.left - I.right - 20;
      // deck line = P y deckY; the drums' logs stand on it. Landscape: leave ~100 px of deck under the line.
      let deck, bh;
      if (!portrait) { deck = VH - I.bottom - Math.max(84, Math.round(VH * 0.18)); bh = (deck - top) / G.deckY; }
      else { deck = Math.round(VH - I.bottom - Math.max(120, VH * 0.2)); bh = Math.min(bw * 1.5, (deck - top) / G.deckY); }   // tall: the leaves fall a long way on phones
      const by = deck - G.deckY * bh;
      const box = { x: bx, y: by, w: bw, h: bh };
      const P = (x, y) => [box.x + x * box.w, box.y + y * box.h];
      // drums: 120×72 (skin centre at 60,21 of the drawn box), never overlapping on narrow screens
      const padW = Math.min(PAD[0] * gs, 0.19 * bw), ps = padW / 160;
      const pads = G.pads.map(p => P(p.x, p.y));
      // Bolt: chute mouth (100,152 of 200×160) on the launch point; hangs from the beam above
      const [lx, ly] = P(G.launch.x, G.launch.y);
      let bs = Math.min(BOLT * gs, 0.3 * bw, (ly - I.top + 10) / 152 * 200 * 1.15);
      if (portrait) bs = Math.max(60, Math.min(bs, (ly - (I.top + 14 + 112 * (this._hudK || 1))) / 152 * 200));   // hang below the score + shift plates
      const bk = bs / 200;
      const bolt = { x: lx - 100 * bk, y: ly - 152 * bk, s: bs, h: 160 * bk, k: bk };
      const zs = Math.min(PIM * gs, 0.17 * bw);
      // two factory windows, left and right of Bolt, above the pads' approach rings
      const room = Math.max(90, pads[0][1] - 70 * gs - Math.max(top + 6, bolt.y + 24));
      const ww = clamp(Math.min(room * 0.62 * 320 / 260, VW * (portrait ? 0.32 : 0.27)), 100, 330), wh = ww * 260 / 320;
      const gap = bolt.s / 2 + 24;
      const cxL = Math.min(VW * 0.25, VW / 2 - gap - ww / 2), cxR = VW - cxL;
      const win = [cxL, cxR].map(cx => ({ x: Math.round(cx - ww / 2), y: Math.round(Math.max(top + 6, bolt.y + 24)), w: Math.round(ww), h: Math.round(wh) }));
      return { VW, VH, s: v.s, ins: I, portrait, gs, hudH, top, box, deck, pads, padW, ps, bolt, zs, win, launch: [lx, ly], pimDx: (G.pimDx || 0.095) * box.w };
    }
    _measureHud() {
      const hud = document.getElementById('hud'); if (!hud) return;
      const r = hud.getBoundingClientRect(), c = this.canvas.getBoundingClientRect();
      this._hudBtn = (r.width > 0 && c.width > 0) ? { l: (r.left - c.left) * this.VW / c.width } : null;
    }
    toLogical(cx, cy) { const r = this.canvas.getBoundingClientRect(); return [(cx - r.left) / r.width * this.VW, (cy - r.top) / r.height * this.VH]; }
    P(x, y) { const b = this.layout.box; return [b.x + x * b.w, b.y + y * b.h]; }
    /* drum under a logical x: boundaries midway between the drum centres (left of drum 0 = drum 0) */
    laneAtX(x) {
      const p = this.layout.pads;
      if (x < (p[0][0] + p[1][0]) / 2) return 0;
      if (x < (p[1][0] + p[2][0]) / 2) return 1;
      return 2;
    }
    laneAt() { return 1; }   // fork API (rows): kept so old callers don't crash
    attach(world, weather) {
      this.world = world; this.weather = weather; this.fx.length = 0; this.texts.length = 0; this.fly.length = 0;
      this.banner = null; this.count = null; this.shake = 0; this.flash = 0; this.redFlash = 0; this._deadAt = null; this._clearAt = null; this._arriveAt = null;
      if (weather && weather.resize) weather.resize(this.VW, this.VH, { deckY: this.layout.deck });
    }
    setSeason(i, instant) {
      i = ((i % 4) + 4) % 4;
      this.prewarm((i + 1) % 4);
      this.warmSprites([i, (i + 1) % 4]);
      if (instant) { this.vis = { cur: i, prev: i, t: 1 }; return; }
      if (i === this.vis.cur) return;
      this.vis = { cur: i, prev: this.vis.t < 0.5 ? this.vis.prev : this.vis.cur, t: 0 };
    }
    setLevel(i, instant) { this.setSeason(i, instant); }
    showBanner(tod) { this.banner = { s: tod, t: 0 }; }

    // ---------------- static treehouse floor (pre-rendered per floor + size) ----------------
    _bgKey(b) { return b + '|' + this.VW + 'x' + this.VH + '|' + this.px.toFixed(3) + '|' + (PB.Assets._ver || 0) + '|' + (PB.Assets.hasCustom(PB.Assets.SLOTS[3 + b].id) ? 1 : 0) + '|' + (this.ins.left + ',' + this.ins.bottom); }
    prewarm(b) {
      const key = this._bgKey(b);
      if (this._bg.has(key) || (this._warmQ && this._warmQ.includes(b))) return;
      (this._warmQ = this._warmQ || []).push(b);
      const ric = window.requestIdleCallback || (f => setTimeout(f, 60));
      ric(() => { this._warmQ = this._warmQ.filter(x => x !== b); this.background(b); }, { timeout: 400 });
    }
    _strip(g, img, iw, ih, y, h, alpha) {   // a horizontally tileable strip, drawn at logical height h, full width
      if (!img) return false;
      const w = iw * h / ih;
      if (alpha != null) g.globalAlpha = alpha;
      for (let x = -((this.VW * 0.37) % w); x < this.VW; x += w) g.drawImage(img, x, y, w + 0.5, h);
      g.globalAlpha = 1;
      return true;
    }
    background(b) {
      const key = this._bgKey(b);
      let c = this._bg.get(key);
      if (c) return c;
      const A = PB.Assets, n = A.SEASONS[b], px = this.px, L = this.layout, info = TOD_INFO[b];
      const wall = A.img[n + '_wallpaper'];
      if (!A.restDone && b !== 0) return null;   // upper floors still streaming in (assets.js): caller falls back; never bake a half-loaded floor
      c = document.createElement('canvas'); c.width = Math.round(this.VW * px); c.height = Math.round(this.VH * px);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.fillStyle = info.wall; g.fillRect(0, 0, c.width, c.height);
      const custom = A.custom[A.SLOTS[3 + b].id];
      if (custom) {   // player's picture covers the wall (not the deck); blurred, desaturated and washed so leaves read
        const wallH = Math.round(L.deck * px);
        const k = Math.max(c.width / custom.width, wallH / custom.height);
        g.save(); g.beginPath(); g.rect(0, 0, c.width, wallH); g.clip();
        if ('filter' in g) g.filter = 'blur(' + Math.max(1, Math.round(2 * px)) + 'px) saturate(.45)';
        g.drawImage(custom, (c.width - custom.width * k) / 2, (wallH - custom.height * k) / 2, custom.width * k, custom.height * k);
        if ('filter' in g) g.filter = 'none';
        g.globalAlpha = b === 3 ? 0.55 : 0.5; g.fillStyle = b === 3 ? 'rgb(20,24,60)' : info.wall; g.fillRect(0, 0, c.width, wallH);
        g.restore();
      } else if (wall) {
        const t = document.createElement('canvas'); t.width = t.height = Math.max(8, Math.round(TILE * px));
        t.getContext('2d').drawImage(wall, 0, 0, t.width, t.height);
        g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, c.width, c.height);
      }
      g.setTransform(px, 0, 0, px, 0, 0);
      const WS = L.win;
      // light shafts from the windows (dawn / noon / sunset), soft gradients on the wall
      if (b < 3) {
        const col = ['255,214,220', '240,250,255', '255,214,160'][b];
        for (const W of WS) {
          const gr = g.createLinearGradient(W.x, W.y, W.x - W.w * 0.3, L.deck);
          gr.addColorStop(0, 'rgba(' + col + ',.26)'); gr.addColorStop(1, 'rgba(' + col + ',0)');
          g.fillStyle = gr; g.beginPath(); g.moveTo(W.x, W.y + W.h * 0.25); g.lineTo(W.x + W.w, W.y + W.h * 0.25);
          g.lineTo(W.x + W.w * 0.75, L.deck); g.lineTo(W.x - W.w * 0.45, L.deck); g.closePath(); g.fill();
        }
      }
      // pipes at the wall margins and outside the windows (vertically tileable)
      const pipe = A.img.pipe;
      if (pipe) {
        const pw = 34 * (L.portrait ? 1.1 : 1), ph = pw * 4;
        const spots = [WS[0].x - pw * 0.9, WS[1].x + WS[1].w + pw * 0.9];
        for (const vx of spots) {
          if (vx < L.ins.left + pw / 2 || vx > this.VW - L.ins.right - pw / 2) continue;
          for (let y = -((this.VH * 0.31) % ph); y < L.deck; y += ph) g.drawImage(pipe, vx - pw / 2, y, pw, Math.min(ph, L.deck - y + 1));
        }
        this._pipes = spots.map(x => ({ x, y: L.top + 20 }));
      }
      const win = A.img[n + '_window'];
      for (const W of WS) {
        if (win) { g.save(); g.shadowColor = 'rgba(20,20,40,.25)'; g.shadowBlur = 12; g.shadowOffsetY = 4; g.drawImage(win, W.x, W.y, W.w, W.h); g.restore(); }
        else { g.fillStyle = ['#f3b8c8', '#9fd3f5', '#ffb36b', '#151b42'][b]; g.fillRect(W.x, W.y, W.w, W.h); }
      }
      // hanging lamps between the windows and Bolt (glowing halo baked on the Night Shift)
      const lamp = A.img.lamp;
      if (lamp) {
        const ls = 56 * Math.min(L.gs, 1.2);
        for (const W of WS) {
          const nx = W.x < this.VW / 2 ? W.x + W.w + (L.bolt.x - W.x - W.w) / 2 : L.bolt.x + L.bolt.s + (W.x - L.bolt.x - L.bolt.s) / 2;
          if (Math.abs(nx - this.VW / 2) < L.bolt.s / 2 + ls * 0.4) continue;
          const ny = L.top - 4;
          if (b === 3) {
            const hg = g.createRadialGradient(nx, ny + ls * 0.75, 2, nx, ny + ls * 0.75, ls * 1.6);
            hg.addColorStop(0, 'rgba(255,240,170,.45)'); hg.addColorStop(1, 'rgba(255,240,170,0)');
            g.fillStyle = hg; g.beginPath(); g.arc(nx, ny + ls * 0.75, ls * 1.6, 0, TAU); g.fill();
          }
          g.strokeStyle = 'rgba(90,100,120,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(nx, 0); g.lineTo(nx, ny); g.stroke();
          g.drawImage(lamp, nx - ls / 2, ny, ls, ls);
        }
      }
      // factory floor from the deck line down (tileable plates), contact shadow at the wall
      const fl = A.img[n + '_floor'];
      g.fillStyle = info.deck; g.fillRect(0, L.deck, this.VW, this.VH - L.deck);
      if (fl) {   // visual QA P2-9: the safety stripe once at the deck line, then only the stripe-free plates below
        this._strip(g, fl, 512, 192, L.deck, 192);
        for (let y = L.deck + 190; y < this.VH; y += 142) { const w2 = 512; for (let x = -((this.VW * 0.37) % w2); x < this.VW; x += w2) g.drawImage(fl, 0, 48, 512, 144, x, y, w2 + 0.5, 144); }
      }
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, L.deck - 3, this.VW, 3);
      // props on the floor corners (never under the pads)
      const toy = (k, x, base, s, flip) => { const im = A.img['decor_' + k]; if (!im) return; g.save(); g.translate(x, base); if (flip) g.scale(-1, 1); g.drawImage(im, -s / 2, -s * 150 / 160, s, s); g.restore(); };
      const base = this.VH - L.ins.bottom - 4, fs = clamp((base - L.deck) * 0.95, 50, L.portrait ? 120 : 96);
      const leftEnd = L.pads[0][0] - L.padW / 2 - 10, rightStart = L.pads[2][0] + L.padW / 2 + L.pimDx + L.zs * 0.5;
      const DEC = [[1, 3], [2, 0], [5, 4], [3, 0]][b];
      if (leftEnd - L.ins.left > fs * 0.9) toy(DEC[0], L.ins.left + fs * 0.55, base, fs, false);
      if (leftEnd - L.ins.left > fs * 1.9) toy(DEC[1], L.ins.left + fs * 1.45, base, fs * 0.8, true);
      if (this.VW - L.ins.right - rightStart > fs * 0.8) toy(b === 3 ? 0 : 4, this.VW - L.ins.right - fs * 0.5, base, fs, true);
      // the steel beam across the top; Bolt hangs from it on two rods (drawn with Bolt)
      const beam = A.img.beam, bmH = 30 * Math.min(L.gs, 1.2), bmY = Math.max(-bmH * 0.4, L.bolt.y - bmH * 0.85);
      this._beamY = bmY + bmH;
      if (beam) { g.save(); g.shadowColor = 'rgba(20,20,40,.25)'; g.shadowBlur = 8; g.shadowOffsetY = 4; this._strip(g, beam, 512, 48, bmY, bmH); g.restore(); }
      else { g.fillStyle = '#7f90a8'; g.fillRect(0, bmY, this.VW, bmH); }
      // floor light: warm morning, green dapple, rainy grey, night
      g.fillStyle = ['rgba(255,170,200,0.05)', 'rgba(255,255,255,0.03)', 'rgba(255,170,90,0.07)', 'rgba(20,24,70,0.10)'][b]; g.fillRect(0, 0, this.VW, this.VH);
      // soft vignette so the play box reads first
      g.setTransform(1, 0, 0, 1, 0, 0);
      const vg = g.createRadialGradient(c.width * 0.55, c.height * 0.55, Math.min(c.width, c.height) * 0.3, c.width * 0.55, c.height * 0.55, Math.max(c.width, c.height) * 0.8);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, b === 3 ? 'rgba(5,5,25,.34)' : 'rgba(30,30,50,.16)');
      g.fillStyle = vg; g.fillRect(0, 0, c.width, c.height);
      this._bg.set(key, c);
      if (this._bg.size > 6) this._bg.delete(this._bg.keys().next().value);
      return c;
    }

    // ---------------- events → effects ----------------
    padXY(lane) { return this.layout.pads[clamp(lane | 0, 0, 2)]; }
    meterXY() { return this._jarXY || [this.ins.left + 30, this.ins.top + 50]; }
    onEvents(evts) {
      const L = this.layout;
      for (const e of evts) {
        switch (e.type) {
          case 'hit': {
            const [x, y] = this.padXY(e.lane), sun = e.kind === 'gold', gs = L.gs || 1;
            this.padFlash[e.lane] = 1;
            const col0 = sun ? '#ffcb2e' : '#9ff0c0';
            this.sparks(x, y, sun ? 16 : e.judge === 'perfect' ? 10 : 6, col0);
            this.ring(x, y, col0, 0.35, e.judge === 'perfect');
            // the pad springs the leaf up, then it zooms into the spark meter in the HUD
            this.fly.push({ k: 'leaf', sun, x0: x, y0: y, t: 0, max: 0.62, up: 70 + 40 * Math.random() });
            const [word, col] = JUDGE[e.judge] || JUDGE.good;
            // judgement on the deck under the drum: never over Pim or the leaves coming down (visual QA P1-3)
            const ty = this._judgeY();
            this.texts.push({ text: word + (e.points ? '  +' + e.points : ''), lane: e.lane, x, y: ty, life: 0, max: 0.7, size: Math.round((e.judge === 'perfect' ? 22 : 19) * Math.sqrt(gs) * this._txtK()), color: col, deck: true });
            if (sun && this.weather && this.weather.burst) this.weather.burst('sparkle', x, y, 6);
            break;
          }
          case 'miss': {
            const [x, y] = this.padXY(e.lane), gs = L.gs || 1;
            this.texts.push({ text: e.early ? 'Too early' : 'Oops', lane: e.lane, x, y: this._judgeY(), life: 0, max: 0.7, size: Math.round(19 * Math.sqrt(gs) * this._txtK()), color: '#efeaff', deck: true });
            break;
          }
          case 'empty': { const [x, y] = this.padXY(e.lane < 0 ? (this.world.pim ? this.world.pim.lane : 1) : e.lane); this.puffs(x, y, 2, 'rgba(255,255,255,.6)'); break; }
          case 'tap': if (e.lane >= 0) this.padFlash[e.lane] = Math.max(this.padFlash[e.lane], 0.45); break;
          case 'puff': { const [x, y] = L.launch; this.puffs(x, y + 4, 3, 'rgba(255,255,255,.75)'); break; }
          case 'grow': {
            const [px, py] = this._zxy || [this.VW / 2, L.deck];
            this.texts.push({ text: (e.size >= 4 ? 'BIG Pim! ×' : 'Pim grew! ×') + e.size, follow: 1.35, x: px, y: py - L.zs * 1.7, life: 0, max: 1.3, size: 30, color: ['#fff', '#fff', '#9ff0c0', '#5ec2ff', '#ff9de2'][e.size] || '#ffe14d', big: true });
            this.confetti(px, py - L.zs * 0.8, 16); this._growAt = this.time; break;
          }
          case 'shrink': { const [px, py] = this._zxy || [this.VW / 2, L.deck]; this.puffs(px, py - L.zs * 0.5, 5, 'rgba(255,255,255,.7)'); this.texts.push({ text: 'shrink…', follow: 1.1, x: px, y: py - L.zs * 1.4, life: 0, max: 0.9, size: Math.round(18 * this._txtK()), color: '#dfe8ff' }); break; }
          case 'count': this.count = { n: e.n, t: 0 }; break;
          case 'beat': this.beatPulse = 1; this._down = e.down; if (this.weather && this.weather.pulse) this.weather.pulse(); break;
          case 'groovelow': this.redFlash = 0.4; break;
          case 'songdone': this.texts.push({ text: 'Shift complete!', x: this.VW / 2, y: this._clearTextY(), life: 0, max: 2.4, size: 44, color: '#ffe14d', big: true }); this.confetti(this.VW / 2, this._clearTextY(), 40); this._clearAt = this.time; break;
          case 'cleared': if (e.bonus) this.texts.push({ text: 'Spark bonus +' + e.bonus, x: this.VW / 2, y: this._clearTextY() + 52, life: 0, max: 2.2, size: 24, color: '#ffffff', big: true }); if (this._clearAt == null) this._clearAt = this.time; break;
          case 'level': this.showBanner(e.tod); this.setSeason(e.tod); this._deadAt = null; this._arriveAt = (e.level || 0) > 0 ? this.time : null; this._clearAt = null; break;
          case 'start': this._deadAt = null; this._clearAt = null; this._arriveAt = null; break;
          case 'dead': this._deadAt = this.time; this._deadPuffs = 0; this.banner = null; this.count = null; this.flash = 0.4; this.shake = 0.3; this.texts.push({ text: 'The factory takes a nap…', x: this.VW / 2, y: this.VH * 0.3, life: 0, max: 2.5, size: 40, color: '#ffe9a8', big: true }); break;
        }
      }
    }
    _clearTextY() { const L = this.layout; return Math.max(this.VH * 0.3, L.bolt.y + L.bolt.h + 40); }
    _txtK() { return clamp(0.85 / (this.cssScale || 1), 1, 1.5); }   // ≥ ~16 CSS px on phones
    _judgeY() { const L = this.layout; return Math.min(L.deck + 26 * (L.gs || 1), this.VH - L.ins.bottom - 18); }
    sparks(x, y, n, color) {
      for (let i = 0; i < n; i++) { const a = -Math.PI * Math.random(), sp = 70 + Math.random() * 150; this.fx.push({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 260, life: 0, max: 0.35 + Math.random() * 0.25, size: 2 + Math.random() * 2.5, color }); }
    }
    puffs(x, y, n, color) {
      for (let i = 0; i < n; i++) this.fx.push({ k: 'puff', x: x + (Math.random() - .5) * 18, y: y + (Math.random() - .5) * 8, vx: (Math.random() - .5) * 60, vy: -10 - Math.random() * 30, g: 0, life: 0, max: 0.45 + Math.random() * 0.2, size: 6 + Math.random() * 6, color });
    }
    confetti(x, y, n) {
      const cols = ['#ff7fb0', '#5ec2ff', '#5edfa6', '#ffd23f', '#b99cff'];
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 160 + Math.random() * 240; this.fx.push({ k: 'conf', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, life: -i * 0.01, max: 1.4 + Math.random() * 0.5, size: 7 + Math.random() * 4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, color: cols[i % cols.length] }); }
    }
    ring(x, y, color, max, big) { this.fx.push({ k: 'circle', x, y, life: 0, max, r0: 14, r1: big ? 62 : 44, color }); }

    update(dt) {
      this.time += dt;
      if (this.vis.t < 1) this.vis.t = Math.min(1, this.vis.t + dt / 0.9);
      if (this.banner) {
        this.banner.t += dt;
        const w = this.world, counting = (w && w.state === 'ready') || (this.count && this.count.n === 0 && this.count.t < 0.45);
        if (counting && this.banner.t > 1.0) this.banner.t = 1.0;
        if (this.banner && this.banner.t > 1.5) this.banner = null;   // fades within 0.5 s of "Go!" so the first leaves are clear
      }
      // out of sparks: Pim sits down by his pad and dozes off (three floating "z")
      if (this._deadAt != null && this.world && this.world.state === 'dead') {
        const dt2 = this.time - this._deadAt;
        while (this._deadPuffs < 3 && dt2 >= 0.3 + 0.35 * this._deadPuffs) {
          this._deadPuffs++;
          const z = this._zxy || [this.VW / 2, this.VH / 2], gs = this.layout.gs || 1;
          this.texts.push({ text: 'z', x: z[0] + (14 + 10 * this._deadPuffs) * gs, y: z[1] - (44 + 8 * this._deadPuffs) * gs, life: 0, max: 1.4, size: Math.round((22 + 7 * this._deadPuffs) * Math.sqrt(gs) * this._txtK()), color: '#ffffff' });
        }
      }
      if (this.count) { this.count.t += dt; if (this.count.t > 0.7) this.count = null; }
      this.shake = Math.max(0, this.shake - dt);
      this.flash = Math.max(0, this.flash - dt * 2.2);
      this.redFlash = Math.max(0, this.redFlash - dt * 2);
      this.beatPulse = Math.max(0, this.beatPulse - dt * 4);
      for (let i = 0; i < 3; i++) this.padFlash[i] = Math.max(0, this.padFlash[i] - dt * 4);
      for (const f of this.fx) {
        f.life += dt; if (f.life < 0) continue;
        f.vy += (f.g || 0) * dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt;
        if (f.k === 'conf') { f.vx *= 1 - 1.2 * dt; f.vy = Math.min(f.vy, 160); }
        if (f.vr) f.rot += f.vr * dt;
      }
      this.fx = this.fx.filter(f => f.life < f.max);
      if (this.fx.length > 400) this.fx.splice(0, this.fx.length - 400);
      for (const f of this.fly) f.t += dt;
      this.fly = this.fly.filter(f => f.t < f.max);
      if (this.fly.length > 40) this.fly.splice(0, this.fly.length - 40);
      for (const t of this.texts) { t.life += dt; if (!t.big && !t.deck && t.life > 0) t.y -= 30 * dt; }
      this.texts = this.texts.filter(t => t.life < t.max);
    }

    // ---------------- drawing ----------------
    draw(mode) {
      const g = this.ctx, w = this.world, px = this.px;
      if (!w) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#2b2350'; g.fillRect(0, 0, this.canvas.width, this.canvas.height); return; }
      const al = w._acc != null && w.cfg && w.cfg.step ? clamp(w._acc / w.cfg.step, 0, 1) : 1;
      this._al = al;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      let shx = 0, shy = 0;
      if (this.shake > 0) { const m = this.shake * 12; shx = Math.round((Math.random() - 0.5) * m * px); shy = Math.round((Math.random() - 0.5) * m * px); }
      const cur = this.background(this.vis.cur) || this.background(0);
      if (cur) g.drawImage(cur, shx, shy); else { g.fillStyle = '#2b2350'; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
      if (this.vis.t < 1 && this.vis.prev !== this.vis.cur) {
        const prev = this.background(this.vis.prev);
        if (prev) { g.globalAlpha = 1 - this.vis.t; g.drawImage(prev, shx, shy); g.globalAlpha = 1; }
      }
      g.setTransform(px, 0, 0, px, shx, shy);
      const amb = this.weather && this.weather.ambient;
      if (amb && amb.tint) { g.fillStyle = amb.tint; g.fillRect(0, 0, this.VW, this.VH); }   // room light only; characters stay bright
      this.drawClock(g, w);
      this.drawParticles(g, 'back');
      this.drawLaneHints(g, w);
      this.drawCoins(g, w, true);
      this.drawPads(g, w);
      this.drawBolt(g, w);
      this.drawPim(g, w, al);
      this.drawCoins(g, w, false);
      this.drawFly(g);
      this.drawParticles(g, 'front');
      this.drawFx(g);
      g.setTransform(px, 0, 0, px, 0, 0);
      if (this.redFlash > 0) { g.fillStyle = 'rgba(255,120,150,' + (this.redFlash * 0.2) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (this.flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (this.flash * 0.5) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (mode !== 'title') {
        this.drawHud(g, w); this.drawBanner(g); this.drawCount(g);
        // visual QA P1-2: during the count-in the first leaves fly OVER the banner, so Bolt's first puffs read
        if (this.banner) { g.setTransform(px, 0, 0, px, shx, shy); this.drawCoins(g, w, false); g.setTransform(px, 0, 0, px, 0, 0); }
      }
      this.drawTexts(g);
      if (this.debug) this.drawDebug(g, w);
    }

    spr(key, w, h) { return PB.Assets.sprite(key, w, h); }
    /* PERF: sprites whose drawn size animates (drum pulse, leaves flying to the jar, twinkling / pulsing / growing
     * particles) are rasterized at a STABLE size and scaled at draw time. Requesting the exact animated size made
     * the cache rasterize a new SVG copy almost every frame (≈ 870 in-frame rasterizations per run). */
    static bucket(s) { return s <= 1 ? 1 : Math.pow(2, Math.ceil(Math.log2(s) * 8 - 1e-6) / 8); }   // ≥ s, steps of 2^(1/8) ≈ 9 %
    /* Rasterize what this floor and the next one draw in idle time (at a floor change or a resize), not inside a frame. */
    warmSprites(tods) {
      const L = this.layout, A = PB.Assets; if (!L || !A || !A.warm) return;
      const gs = L.gs || 1, PW = L.padW, PH = PW * 96 / 160, zs = L.zs, s = zs / 120, B = L.bolt;
      const list = [['pad', PW, PH], ['pad_glow', PW, PH], ['leaf', COIN * gs, COIN * gs], ['leaf_gold', COIN_S * gs, COIN_S * gs],
        ['bolt_idle', B.s, B.h], ['bolt_puff', B.s, B.h], ['p_sparkle', 14, 14]];
      // Pim is rasterized once per size step (1 … 4), drawn with the eased scale
      for (let k = 1; k <= 4; k++) {
        const z = zs * (1 + 0.15 * (k - 1)), sk = z / 120;
        ['idle', 'tap', 'happy', 'sleepy'].forEach(f => list.push(['pim_' + f, z, z]));
        list.push(['pim_flipper', 64 * sk, 48 * sk]);
      }
      const K = this._hudK || 1, lw = zs * 1.15, chip = 44 * Math.min(gs, 1.2);
      list.push(['battery', Math.round(30 * K), Math.round(30 * K)], ['lift', lw, lw * 0.5], ['tap_chip', chip, chip], ['size_badge', Math.round(22 * K), Math.round(22 * K)], ['clock', 64, 64]);
      ['dawn', 'noon', 'sunset', 'night'].forEach(k => list.push(['tod_' + k, Math.round(22 * K), Math.round(22 * K)], ['tod_' + k, Math.round(24 * this._txtK()), Math.round(24 * this._txtK())]));
      const rng = { sparkle: [10, 18] }, add = (k, a, b) => { const r = rng[k] || (rng[k] = [a, b]); r[0] = Math.min(r[0], a); r[1] = Math.max(r[1], b); };
      const T = PB.Weather && PB.Weather.TODS;   // the floors' emitters (size ranges in logical px)
      for (const t of tods || []) for (const e of (T && T[t] && T[t].emitters) || []) {
        if (e.sprite === 'dot') continue;
        add(e.sprite, e.size[0], e.size[1]);
        if (e.sprite === 'steam') add('steam', e.size[0] * 0.5, e.size[1] * 1.8);   // steam puffs grow as they rise
      }
      for (const k in rng) {   // drawn sizes: star twinkle 0.4…1.2×, splash grows from 0.4×, firefly pulse ≤ 1.12×, sparkle 0.5…1×
        for (let b = Renderer.bucket(rng[k][0] * 0.4), top = Renderer.bucket(rng[k][1] * 1.2); b <= top * 1.0001; b = Renderer.bucket(b * 1.05)) list.push(['p_' + k, b, b]);
      }
      A.warm(list);
    }
    drawSprite(g, key, x, y, w, h) { const c = this.spr(key, w, h); if (c) g.drawImage(c, x, y, w, h); return !!c; }

    drawParticles(g, layer) {
      const W = this.weather, P = W && W.particles; if (!P) return;
      // PERF/feel: weather runs fixed 1/60 s steps; draw between the last two steps (Weather keeps _px/_py) so particles
      // glide on 120 Hz screens and never stutter when a frame runs 0 or 2 steps. Teleports (> 48 px) are not blended.
      const a = W.stepH && W._acc != null ? clamp(W._acc / W.stepH, 0, 1) : 1;
      for (const p of P) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        let x = p.x, y = p.y;
        if (a < 1 && p._px != null) { const dx = x - p._px, dy = y - p._py; if (dx * dx + dy * dy < 2304) { x = p._px + dx * a; y = p._py + dy * a; } }
        g.globalAlpha = clamp(p.alpha, 0, 1);
        if (p.sprite === 'dot') { g.fillStyle = p.color || '#fff'; g.beginPath(); g.arc(x, y, p.size / 2, 0, TAU); g.fill(); continue; }
        const q = Renderer.bucket(p.size), c = this.spr('p_' + p.sprite, q, q);
        if (!c) { g.fillStyle = p.color || 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(x, y, p.size / 4, 0, TAU); g.fill(); continue; }
        const sx = (p.flipX || 1) * (p.sx != null ? p.sx : 1);
        if (!p.rot && sx === 1) { g.drawImage(c, x - p.size / 2, y - p.size / 2, p.size, p.size); continue; }
        g.save(); g.translate(x, y); if (p.rot) g.rotate(p.rot); g.scale(sx || 0.05, 1);
        g.drawImage(c, -p.size / 2, -p.size / 2, p.size, p.size); g.restore();
      }
      g.globalAlpha = 1;
    }

    rt(w) { return (w.songTime || 0) + (w._acc || 0); }   // render time: the world's song time incl. the sub-step leftover

    drawLaneHints(g, w) {
      // touch hint chips on the deck under each drum for the first two floors (Easy: one chip in the middle)
      const touch = !!(PB.Game && PB.Game.isTouch), L = this.layout;
      if (!touch || (w.level || 0) > 1 || PB.Game.mode !== 'playing') return;
      const one = w.cfg && w.cfg.oneButton, s = 44 * Math.min(L.gs, 1.2), y = Math.min(L.deck + 10, this.VH - L.ins.bottom - s - 4);
      g.globalAlpha = 0.5 + 0.3 * this.beatPulse;
      const lanes = one ? [1] : [0, 1, 2];
      const busy = [0, 1, 2].map(i => this.texts.some(t => t.deck && (t.lane === i || one)));
      for (const i of lanes) { const x = L.pads[i][0]; g.globalAlpha = (0.5 + 0.3 * this.beatPulse) * (busy[i] ? 0.15 : 1); if (!this.drawSprite(g, 'tap_chip', x - s / 2, y, s, s)) { g.fillStyle = '#5cc65a'; g.beginPath(); g.arc(x, y + s / 2, s / 2.4, 0, TAU); g.fill(); } }
      g.globalAlpha = 1;
    }

    drawPads(g, w) {
      const L = this.layout, t = this.rt(w), ps = L.ps, PW = L.padW, PH = PW * 96 / 160;
      const beatFrac = w.beat != null ? ((w.beat % 1) + 1) % 1 : 0;
      const pulse = (w.state === 'playing' || w.state === 'ready') ? Math.pow(1 - beatFrac, 3) : 0;
      // which drums have a leaf coming down: the closest landing per drum drives the approach ring
      const next = [null, null, null];
      if (w.notes) for (const n of w.notes) {
        if (n.state !== 'live' || n.tLaunch == null) continue;
        if (n.tLaunch > t) break;
        const left = n.time - t;
        if (left < -0.05) continue;
        if (!next[n.lane] || left < next[n.lane].left) next[n.lane] = { left, n };
      }
      for (let lane = 0; lane < 3; lane++) {
        const [x, y] = L.pads[lane], f = this.padFlash[lane];
        // contact shadow on the deck
        g.fillStyle = 'rgba(20,20,40,.25)'; g.beginPath(); g.ellipse(x, L.deck + 2, PW * 0.42, 6, 0, 0, TAU); g.fill();
        // the skin squashes down on a hit and springs back; tiny pulse on the beat
        const sq = 1 - 0.12 * f * f, sc = 1 + 0.03 * pulse;
        const dx = x - 80 * ps * sc, dy = y - 28 * ps * sc;
        const nx = next[lane];
        if (nx || f > 0) {   // target / hit glow (additive)
          const a = Math.max(f, nx ? clamp(1 - nx.left / Math.max(0.3, w.flight || 1.4), 0, 1) * 0.55 : 0);
          const gc = a > 0.02 && this.spr('pad_glow', PW, PH);   // PERF: rest-size raster, scaled by the pulse
          if (gc) { g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; g.drawImage(gc, dx, dy, PW * sc, PH * sc); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
        }
        const c = this.spr('pad', PW, PH);   // PERF: was PW*sc → a new raster on most frames of every beat
        if (c) { g.drawImage(c, 0, 0, c.width, c.height * 0.36, dx, dy + PH * sc * 0.36 * (1 - sq) * 0.5, PW * sc, PH * sc * 0.36 * sq); g.drawImage(c, 0, c.height * 0.36, c.width, c.height * 0.64, dx, dy + PH * sc * 0.36, PW * sc, PH * sc * 0.64); }
        else { g.fillStyle = '#8595a8'; this.rr(g, x - PW * 0.4, y, PW * 0.8, PH * 0.6, 8); g.fill(); g.fillStyle = '#ff6b5e'; g.beginPath(); g.ellipse(x, y, PW * 0.41, PW * 0.11, 0, 0, TAU); g.fill(); }
        // approach ring: shrinks onto the skin edge exactly when the leaf lands
        if (nx && w.state !== 'dead') {
          const span = Math.min(w.flight || 1.4, 2 * (w.beatLen || 0.7)), k = clamp(nx.left / span, 0, 1);
          if (k < 1) {
            const rx = 66 * ps * (1 + 1.3 * k), ry = 18 * ps * (1 + 1.3 * k);
            g.globalAlpha = (1 - k) * 0.9;
            g.lineWidth = 6 + 2 * (1 - k); g.strokeStyle = 'rgba(20,24,50,.45)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke();   // dark underlay: reads on light floors
            g.lineWidth = 3 + 2 * (1 - k); g.strokeStyle = nx.n.kind === 'gold' ? '#ffd23c' : '#d6ffe4';
            g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke();
            g.globalAlpha = 1;
          }
        }
      }
    }

    drawCoin(g, x, y, sun, rot, scale, alpha) {
      const A = PB.Assets, glow = this.weather && this.weather.ambient ? this.weather.ambient.glow || 0 : 0;
      const s0 = (sun ? COIN_S : COIN) * (this.gs || 1), s = s0 * (scale || 1);   // PERF: raster at s0, draw at s
      if (alpha != null) g.globalAlpha = alpha;
      if (glow > 0) {   // Night Shift: the tin leaves glow (one cached glow sprite, not a gradient per leaf per frame)
        const r = s * 1.05, gc = this._glowSprite(s0 * 1.05), ga = g.globalAlpha;
        g.globalAlpha = ga * glow; g.drawImage(gc, x - r, y - r, r * 2, r * 2); g.globalAlpha = ga;
      }
      // soft round halo so the leaf reads on light walls and in front of the bright windows
      if (glow < 0.5) {   // visual QA P2-1: a soft dark radial halo (baked per size) instead of a flat grey disc
        const r = s * 0.62, hc = this._haloSprite(s0 * 0.62);
        g.drawImage(hc, x - r, y + 1 - r, r * 2, r * 2);
      }
      g.save(); g.translate(x, y); g.rotate(rot || 0);
      if (A.hasCustom('leaf')) {
        const r = s / 2;
        g.beginPath(); g.arc(0, 0, r + 2, 0, TAU); g.fillStyle = sun ? '#ffcb2e' : '#5fd08a'; g.fill();
        g.lineWidth = 2.5; g.strokeStyle = sun ? 'rgba(122,72,6,.85)' : 'rgba(22,90,55,.85)'; g.stroke();
        const k = scale || 1, [fw, fh] = A.fit('leaf', s0 * 0.86, s0 * 0.86), c = this.spr('custom:leaf', fw, fh);
        if (c) g.drawImage(c, -fw * k / 2, -fh * k / 2, fw * k, fh * k);
      } else {
        const c = this.spr(sun ? 'leaf_gold' : 'leaf', s0, s0);
        if (c) g.drawImage(c, -s / 2, -s / 2, s, s);
        else { g.fillStyle = sun ? '#ffcb2e' : '#5fd08a'; g.beginPath(); g.ellipse(0, 0, s / 2, s / 4, -0.7, 0, TAU); g.fill(); g.lineWidth = 3; g.strokeStyle = '#165a37'; g.stroke(); }
      }
      g.restore();
      g.globalAlpha = 1;
    }
    _haloSprite(r) {
      const key = 'h' + Math.round(r * 4) + '|' + this.px, G = this._glows || (this._glows = new Map());
      if (G.has(key)) return G.get(key);
      const px = this.px, n = Math.max(2, Math.ceil(2 * r * px)), c = document.createElement('canvas'); c.width = c.height = n;
      const gg = c.getContext('2d'), gr = gg.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      gr.addColorStop(0, 'rgba(20,24,50,0.4)'); gr.addColorStop(0.7, 'rgba(20,24,50,0.2)'); gr.addColorStop(1, 'rgba(20,24,50,0)');
      gg.fillStyle = gr; gg.fillRect(0, 0, n, n);
      G.set(key, c);
      return c;
    }
    /* The leaf glow (Moon / Rain): radial gradient 0.5 → 0 from r=2 to r, baked once per radius and pixel scale. */
    _glowSprite(r) {
      const key = Math.round(r * 4) + '|' + this.px, G = this._glows || (this._glows = new Map());
      if (G.has(key)) return G.get(key);
      if (G.size > 14) G.clear();
      const px = this.px, n = Math.max(2, Math.ceil(2 * r * px)), c = document.createElement('canvas'); c.width = c.height = n;
      const gg = c.getContext('2d'), k = n / (2 * r);
      const gr = gg.createRadialGradient(n / 2, n / 2, 2 * k, n / 2, n / 2, r * k);
      gr.addColorStop(0, 'rgba(190,255,210,0.6)'); gr.addColorStop(1, 'rgba(190,255,210,0)');
      gg.fillStyle = gr; gg.fillRect(0, 0, n, n);
      G.set(key, c);
      return c;
    }
    /* landed = true: leaves after their landing (bonk / bounce / roll) — drawn BEFORE the drums so they roll behind the
     * logs; false: leaves in flight, drawn after. Leaves that are not the next to land are a little dimmer (busy Moon). */
    drawCoins(g, w, landed) {
      const ns = w.notes; if (!ns || !w.notePos) return;
      const t = this.rt(w), L = this.layout;
      let nextT = Infinity;
      if (!landed) for (const n of ns) { if (n.state === 'live' && n.time >= t - 0.05) { nextT = n.time; break; } }
      // game over: leaves still in the air drop and fade instead of freezing mid-air
      const dk = w.state === 'dead' && this._deadAt != null ? clamp((this.time - this._deadAt) / 0.6, 0, 1) : 0;
      for (const n of ns) {
        if (n.tLaunch != null && n.tLaunch > t) break;   // sorted by time; later ones aren't thrown yet
        if (n.state === 'hit') continue;
        if ((t > n.time) !== !!landed) continue;
        const p = w.notePos(n, t);
        if (!p || !p.vis || p.alpha <= 0.01) continue;
        let [x, y] = this.P(p.x, p.y);
        const sun = n.kind === 'gold';
        let alpha = p.alpha * (1 - dk);
        if (dk > 0) y += dk * dk * 120;
        if (alpha <= 0.01) continue;
        if (!landed && n.time > nextT + 0.05) alpha *= 0.72;
        // shadow on the deck, smaller and fainter the higher the leaf flies
        const hgt = clamp((L.deck - y) / Math.max(1, L.box.h), 0, 1);
        g.fillStyle = 'rgba(20,20,40,' + (0.18 * (1 - hgt) * alpha) + ')'; g.beginPath(); g.ellipse(x, L.deck + 3, 14 * (1 - hgt * 0.6) * L.gs, 3.5, 0, 0, TAU); g.fill();
        this.drawCoin(g, x, y, sun, p.rot, 1, alpha);
        if (sun && n.state === 'live') { g.strokeStyle = 'rgba(255,215,90,' + (0.45 + 0.35 * Math.sin(this.time * 7)) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, COIN_S * L.gs * 0.62, 0, TAU); g.stroke(); }
      }
    }

    drawBolt(g, w) {
      const A = PB.Assets, L = this.layout, B = L.bolt, b = w.bolt || { frame: 'idle', puffT: 9 };
      const beatPh = w.beat != null ? w.beat : this.time * 1.5;
      const puff = b.frame === 'puff', pk = puff ? clamp(1 - (b.puffT || 0) / 0.25, 0, 1) : 0;
      const sway = Math.sin(beatPh * Math.PI) * 0.025 * (w.state === 'dead' ? 0.2 : 1);   // hangs and sways a little with the beat
      const cx = B.x + 100 * B.k, topY = B.y + 6 * B.k;
      // the two hanger rods up to the beam
      const bmH = 30 * Math.min(L.gs, 1.2), beamY = Math.max(-bmH * 0.4, B.y - bmH * 0.85) + bmH * 0.8;
      g.strokeStyle = '#5d6b80'; g.lineWidth = Math.max(2, 4 * B.k * 1.4);
      for (const ox of [-52, 52]) { g.beginPath(); g.moveTo(cx + ox * B.k, beamY); g.lineTo(cx + ox * B.k + Math.sin(sway) * 6, topY); g.stroke(); }
      g.save(); g.translate(cx, topY); g.rotate(sway);
      // the puff squashes the press down a little and stretches the chute (a pump stroke)
      const sy = 1 - 0.06 * pk, sx = 1 + 0.05 * pk;
      g.scale(sx, sy); g.translate(-cx, -topY);
      if (A.hasCustom('helper')) {
        const [fw, fh] = A.fit('helper', B.s * 0.85, B.h * 0.92), c = this.spr('custom:helper', fw, fh);
        // a small steel chute under the custom picture so the leaves still come out of something
        g.fillStyle = '#8595a8'; g.strokeStyle = '#3c4859'; g.lineWidth = 2; this.rr(g, cx - 14 * B.k * 1.4, B.y + 128 * B.k, 28 * B.k * 1.4, 24 * B.k, 5); g.fill(); g.stroke();
        if (c) g.drawImage(c, cx - fw / 2, B.y + 128 * B.k - fh, fw, fh);
      } else {
        const c = this.spr(puff ? 'bolt_puff' : 'bolt_idle', B.s, B.h);
        if (c) g.drawImage(c, B.x, B.y, B.s, B.h);
        else { g.fillStyle = '#f6eedb'; this.rr(g, B.x + 20 * B.k, B.y + 20 * B.k, 160 * B.k, 100 * B.k, 18); g.fill(); }
      }
      g.restore();
    }

    /* Pim's feet position: on the floor, right of the pad of his (eased, overshooting) lane position. */
    pimXY(al) {
      const w = this.world, L = this.layout; if (!w || !L) return [0, 0];
      const z = w.pim || w.kit || { pos: 1 }; al = al == null ? (this._al == null ? 1 : this._al) : al;
      const pos = lerp(z._ppos != null ? z._ppos : z.pos, z.pos, al);
      const i = clamp(Math.floor(pos), 0, 1), f = pos - i;
      const sc = this.pimScale(al);
      const px = lerp(L.pads[i][0], L.pads[i + 1][0], f) + Math.max(L.pimDx, L.padW * 0.42 + L.zs * sc * 0.3);
      const x = Math.min(px, this.VW - L.ins.right - L.zs * sc * 0.5), y = L.deck + 2;
      return [x, y];
    }
    pimScale(al) {
      const w = this.world, z = w && (w.pim || w.kit); if (!z || z.scale == null) return 1;
      al = al == null ? (this._al == null ? 1 : this._al) : al;
      return lerp(z._pscale != null ? z._pscale : z.scale, z.scale, al);
    }
    drawPim(g, w, al) {
      const z = w.pim || w.kit; if (!z) return;
      const A = PB.Assets, L = this.layout, t = this.time;
      const sc = this.pimScale(al), size = clamp(Math.round(z.size || 1), 1, 4);
      const zr = L.zs * (1 + 0.15 * (size - 1)), zs = L.zs * sc, k = zs / 120;   // raster per size step, drawn at the eased scale
      let [x, y] = this.pimXY(al);
      const beatPh = w.beat != null ? w.beat : t * 1.5, bp = Math.pow(1 - (((beatPh % 1) + 1) % 1), 3);
      // bonk: a fast lean into the pad, eased back
      const tapT = z.tapT != null ? z.tapT : 9, u = tapT / 0.18;
      const tk = u < 0.3 ? Math.sin(u / 0.3 * Math.PI / 2) : u < 1 ? Math.cos((u - 0.3) / 0.7 * Math.PI / 2) : 0;
      const dead = w.state === 'dead' && this._deadAt != null, dT = dead ? this.time - this._deadAt : 0;
      // shift change: he rides the hover lift up and out; on the next shift he comes down with it
      // visual QA P2-3: he first slides to the right edge, so the lift never passes through Bolt or the HUD
      let liftY = null;
      const sideX = this.VW - L.ins.right - zs * 0.75;
      if (this._clearAt != null && (w.state === 'cleared' || this._clearAt > this.time - 3)) {
        const t0 = this.time - this._clearAt;
        x = lerp(x, sideX, easeInOut(clamp((t0 - 0.6) / 0.5, 0, 1)));
        liftY = -easeInOut(clamp((t0 - 1.1) / 1.3, 0, 1)) * (y + 40);
      } else if (this._arriveAt != null && this.time - this._arriveAt < 1.4) {
        const t0 = this.time - this._arriveAt;
        liftY = -(1 - easeInOut(clamp(t0 / 0.9, 0, 1))) * (y + 40);
        x = lerp(sideX, x, easeInOut(clamp((t0 - 0.9) / 0.5, 0, 1)));
      }
      const vel = (z.pos - (z._ppos != null ? z._ppos : z.pos)) / ((w.cfg && w.cfg.step) || 1 / 120);
      const moving = Math.abs(vel) > 0.6;
      // waddle while gliding between pads (bigger Pim = slower, heavier rock), happy hop on the beat
      let ang = clamp(-vel * 0.035, -0.2, 0.2) + (moving ? Math.sin(t * 26) * 0.08 : 0) - tk * 0.2;
      let hop = moving ? Math.abs(Math.sin(t * 26)) * 4 * k : 0;
      if (z.oops > 0 && !dead) ang += Math.sin(t * 22) * 0.06;
      if (dead) ang = -0.08 * Math.min(1, dT / 0.6);
      let sqy = 1 - 0.035 * bp * (dead ? 0 : 1), sqx = 1 + 0.025 * bp * (dead ? 0 : 1);
      if (dead) { const d = Math.min(1, dT / 0.8); sqy *= 1 - 0.1 * d; sqx *= 1 + 0.06 * d; }
      if (this._growAt != null && t - this._growAt < 0.4) { const q = (t - this._growAt) / 0.4; sqy *= 1 + 0.12 * Math.sin(q * Math.PI * 2) * (1 - q); sqx *= 1 - 0.08 * Math.sin(q * Math.PI * 2) * (1 - q); }
      if (liftY != null) {
        y += liftY;
        const lw = zs * 1.15, lh = lw * 0.5, ly = y - 12 / 60 * lh;
        this.drawSprite(g, 'lift', x - lw / 2, ly, lw, lh);
      } else {
        g.fillStyle = 'rgba(20,20,40,.2)'; g.beginPath(); g.ellipse(x, L.deck + 3, zs * 0.33, 5 * Math.sqrt(sc), 0, 0, TAU); g.fill();
      }
      let frame = z.frame || 'idle';
      if (dead) frame = 'sleepy';
      g.save(); g.translate(x, y - hop); g.rotate(ang); g.scale(sqx, sqy);
      // flipper (mirrored about its hinge so it points forward, toward the pad): raised → slaps down on a bonk
      const drawFlipper = () => {
        const fa = dead ? 0.15 : u < 0.3 ? lerp(-1.4, 0.35, u / 0.3) : u < 1 ? lerp(0.35, 0, (u - 0.3) / 0.7) : 0.05 * Math.sin(beatPh * Math.PI * 2);
        const fr = zr / 120, c = this.spr('pim_flipper', 64 * fr, 48 * fr);   // PERF: raster per size step
        g.save(); g.translate((44 - 60) * k, (58 - 114) * k); g.scale(-1, 1); g.rotate(fa);
        if (c) g.drawImage(c, -8 * k, -10 * k, 64 * k, 48 * k);
        else { g.fillStyle = '#2e4a7a'; g.beginPath(); g.ellipse(14 * k, 14 * k, 9 * k, 20 * k, -0.5, 0, TAU); g.fill(); }
        g.restore();
      };
      if (A.hasCustom('hero')) {
        const [fw, fh] = A.fit('hero', zs * 0.9, zs * 0.9), [rw, rh] = A.fit('hero', zr * 0.9, zr * 0.9), c = this.spr('custom:hero', rw, rh);
        if (c) g.drawImage(c, -fw / 2, -fh, fw, fh);
        drawFlipper();
      } else {
        const c = this.spr('pim_' + frame, zr, zr) || this.spr('pim_idle', zr, zr);
        if (c) g.drawImage(c, -60 * k, -114 * k, zs, zs);
        else { g.fillStyle = '#2e4a7a'; g.beginPath(); g.ellipse(0, -50 * k, 38 * k, 46 * k, 0, 0, TAU); g.fill(); }
        drawFlipper();
      }
      g.restore();
      // size pips over his head while he is bigger than small
      if (size > 1 && !dead && liftY == null) {
        for (let i = 0; i < size; i++) { g.fillStyle = i < size ? ['#fff', '#fff', '#9ff0c0', '#5ec2ff', '#ff9de2'][size] : '#555'; g.beginPath(); g.arc(x + (i - (size - 1) / 2) * 11, y - zs * 1.08 - hop, 4, 0, TAU); g.fill(); g.strokeStyle = 'rgba(20,24,50,.6)'; g.lineWidth = 1.5; g.stroke(); }
      }
      if (z.oops > 0 && !dead) {
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + i * TAU / 3, sx = x + Math.cos(a) * 20 * L.gs, sy = y - zs * 1.0 + Math.sin(a) * 5;
          this.drawSprite(g, 'p_sparkle', sx - 7, sy - 7, 14, 14);
        }
      }
      this._zxy = [x, y - zs * 0.5];
    }

    /* Shift change: a big wall clock in the upper middle spins its hands from this shift's hour to the next one. */
    drawClock(g, w) {
      if (this._clearAt == null || w.state === 'dead') return;
      const dtc = this.time - this._clearAt; if (dtc < 0.6 || dtc > 3.4) return;
      const L = this.layout, a = dtc < 0.9 ? (dtc - 0.6) / 0.3 : dtc > 3.0 ? (3.4 - dtc) / 0.4 : 1;
      const R = Math.min(56, (L.pads[0][1] - L.top) * 0.24), cx = this.VW / 2, cy = this._clearTextY() + 52 + 26 + R;
      const h0 = TOD_INFO[(w.tod || 0) % 4].hour, h1 = TOD_INFO[((w.tod || 0) + 1) % 4].hour;
      const span = ((h1 - h0) + 24) % 24 || 24, q = easeInOut(clamp((dtc - 1.0) / 1.6, 0, 1)), hr = h0 + span * q;
      g.globalAlpha = clamp(a, 0, 1);
      if (!this.drawSprite(g, 'clock', cx - R, cy - R, R * 2, R * 2)) { g.fillStyle = '#f6eedb'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill(); }
      const hand = (ang, len, wd, col) => { g.strokeStyle = col; g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(ang) * len, cy - Math.cos(ang) * len); g.stroke(); };
      hand((hr % 12) / 12 * TAU, R * 0.45, 5, '#2b3550');
      hand((hr % 1) * TAU, R * 0.66, 3, '#e0384a');
      g.fillStyle = '#2b3550'; g.beginPath(); g.arc(cx, cy, 4, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }

    drawFly(g) {
      const [jx, jy] = this.meterXY(), gs = this.layout.gs || 1;
      for (const f of this.fly) {
        const k = clamp(f.t / f.max, 0, 1);
        if (f.k === 'leaf') {   // sprung up off the pad (first 30 %), then a curved flight into the spark meter
          let x, y, sc = 1;
          if (k < 0.3) { const u = k / 0.3; x = f.x0; y = f.y0 - f.up * gs * (1 - (1 - u) * (1 - u)); }
          else {
            const u = easeInOut((k - 0.3) / 0.7), sx = f.x0, sy = f.y0 - f.up * gs, cx = (sx + jx) / 2, cy = Math.min(sy, jy, this.layout.top) - 40;
            x = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * jx; y = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * cy + u * u * jy;
            sc = 1 - u * 0.55;
          }
          sc *= 0.7;   // smaller than a live leaf, so it never reads as a new toss
          if (Math.random() < 0.5) this.fx.push({ k: 'spark', x, y, vx: 0, vy: 10, g: 0, life: 0, max: 0.3, size: 2, color: '#d6ffe4' });
          this.drawCoin(g, x, y, f.sun, k * 9, sc, 1 - Math.max(0, k - 0.85) / 0.15 * 0.8);
        }
      }
    }

    drawFx(g) {
      for (const f of this.fx) {
        if (f.life < 0) continue;
        const k = f.life / f.max, a = 1 - k;
        if (f.k === 'spark') { g.globalAlpha = a; g.fillStyle = f.color; g.beginPath(); g.arc(f.x, f.y, f.size * (1 - k * 0.5), 0, TAU); g.fill(); }
        else if (f.k === 'puff') { g.globalAlpha = a * 0.8; g.fillStyle = f.color; g.beginPath(); g.arc(f.x, f.y, f.size * (0.6 + k), 0, TAU); g.fill(); }
        else if (f.k === 'circle') { g.globalAlpha = a; g.strokeStyle = f.color; g.lineWidth = 3 * a + 1; g.beginPath(); g.ellipse(f.x, f.y, lerp(f.r0, f.r1, Math.sqrt(k)), lerp(f.r0, f.r1, Math.sqrt(k)) * 0.35, 0, 0, TAU); g.stroke(); }
        else if (f.k === 'conf') { g.globalAlpha = Math.min(1, a * 2); g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.scale(1, Math.cos(f.rot * 1.7)); g.fillStyle = f.color; g.fillRect(-f.size / 2, -f.size / 4, f.size, f.size / 2); g.restore(); }
      }
      g.globalAlpha = 1;
    }
    text(g, s, x, y, size, color, align, stroke) {
      g.font = '900 ' + size + 'px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = Math.max(3, size * 0.16); g.strokeStyle = stroke || 'rgba(40,30,50,.85)';
      g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
    }
    drawTexts(g) {
      const L = this.layout;
      for (const t of this.texts) {
        if (t.life < 0) continue;
        if (t.follow && this._zxy) { const z = this.world && this.world.pim, sz = z ? z.size || 1 : 1; t.x = this._zxy[0]; t.y = this._zxy[1] - L.zs * (t.follow + 0.15 * (sz - 1)); }
        const k = t.life / t.max, a = k > 0.7 ? (1 - k) / 0.3 : 1, sc = t.life < 0.18 ? easeOutBack(t.life / 0.18) : 1;
        g.globalAlpha = clamp(a, 0, 1);
        this.text(g, t.text, clamp(t.x, 70, this.VW - 70), Math.max(t.y, L.ins.top + L.hudH + t.size * 0.6), Math.max(1, Math.round(t.size * sc)), t.color);
      }
      g.globalAlpha = 1;
    }
    drawCount(g) {
      const c = this.count; if (!c || this.banner) return;   // with the banner up, the count is drawn inside it
      const L = this.layout, k = c.t / 0.7, s = (c.n === 0 ? 56 : 64) * (c.t < 0.15 ? easeOutBack(c.t / 0.15) : 1 - (k - 0.2) * 0.25);
      g.globalAlpha = clamp((1 - k) * 2, 0, 1);
      this.text(g, c.n === 0 ? 'Go!' : String(c.n), L.pads[1][0], L.pads[1][1] - 150 * L.gs, Math.round(s), c.n === 0 ? '#9ff0c0' : '#ffffff');
      g.globalAlpha = 1;
    }
    drawHud(g, w) {
      const I = this.ins, K = this._hudK || 1, x0 = I.left + 14, y0 = I.top + 12;
      // left plate: score + combo multiplier, buzz meter (honey jar) under it
      const bw = Math.round(150 * K), bh = Math.round(14 * K), ic = Math.round(30 * K);
      const plateW = ic + bw + 20 * K + 22 * K, plateH = Math.round(70 * K);
      g.fillStyle = 'rgba(40,28,40,.62)'; this.rr(g, x0 - 7, y0 - 6, plateW + 14, plateH, 12); g.fill();
      const ss = Math.round(28 * K);
      this.text(g, String(w.score || 0), x0, y0 + ss * 0.55, ss, '#ffffff', 'left');
      const mult = w.mult || 1;
      if (mult > 1 || (w.combo || 0) >= 3) {
        g.font = '900 ' + ss + 'px ' + FONT; const sw = g.measureText(String(w.score || 0)).width;
        const mx = x0 + sw + 12 * K, col = ['#fff', '#fff', '#9ff0c0', '#5ec2ff', '#ff9de2'][mult];
        const pop = 1 + this.beatPulse * 0.06, bi = Math.round(20 * K);
        let tx = mx;
        if (mult > 1) { this.drawSprite(g, 'size_badge', mx, y0 + ss * 0.6 - bi / 2, bi, bi); tx += bi + 3 * K; }
        this.text(g, (mult > 1 ? '×' + mult + '  ' : '') + w.combo + ' in a row', tx, y0 + ss * 0.6, Math.round(15 * K * pop), col, 'left');
      }
      const gy = y0 + ss + 8 * K, bx = x0 + ic + 2, lowG = (w.groove || 0) < 0.25 && w.state !== 'dead';
      const shk = lowG ? Math.sin(this.time * 40) * 2 * this.beatPulse : 0;
      const jx = x0 - 4 + shk, jy = gy - ic / 2 + bh / 2;
      if (!this.drawSprite(g, 'battery', jx, jy, ic, ic)) { g.fillStyle = '#5ec2ff'; g.beginPath(); g.arc(x0 + ic / 2 - 4, gy + bh / 2, ic / 3, 0, TAU); g.fill(); }
      this._jarXY = [jx + ic / 2, jy + ic / 2];
      if (lowG) { const bx2 = bx + bw + 12 * K, by2 = gy + bh / 2; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx2, by2, 8 * K, 0, TAU); g.fill(); this.text(g, '!', bx2, by2 + 1, Math.round(13 * K), '#e0384a', 'center', 'rgba(255,255,255,.9)'); }
      g.fillStyle = 'rgba(20,20,40,.55)'; this.rr(g, bx, gy, bw, bh, bh / 2); g.fill();
      const f = clamp(w.groove || 0, 0, 1), low = f < 0.25;
      if (f > 0) {
        const col = f < 0.25 ? '#ff6b6b' : f < 0.5 ? '#ffc53d' : '#5edfa6';
        g.fillStyle = low && Math.floor(this.time * 6) % 2 ? '#ffb0b0' : col; this.rr(g, bx, gy, Math.max(bh, bw * f), bh, bh / 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; this.rr(g, bx + 3, gy + 2, Math.max(bh - 6, bw * f - 6), bh * 0.3, bh * 0.15); g.fill();
      }
      // song progress: shift name + time-of-day badge + a thin bar. Always under the score plate: the top centre is Bolt's
      const right = this._hudBtn ? this._hudBtn.l : this.VW - 120, leftEdge = x0 + plateW + 18;
      let pw = Math.min(260 * K, right - leftEdge - 20), px0, py;
      const under = true;
      if (under) {
        pw = plateW; px0 = x0; py = y0 - 6 + plateH + 12 * K;
        g.fillStyle = 'rgba(40,28,40,.5)'; this.rr(g, x0 - 7, py - 10 * K, plateW + 14, 36 * K, 10); g.fill();
      } else { px0 = (leftEdge + right) / 2 - pw / 2; py = y0 + 8; }
      const info = TOD_INFO[(w.tod || 0) % 4], lap = w.lap ? ' ' + (w.lap + 1) : '';
      const gk = w.todKey || info.key, gi = Math.round(22 * K);
      g.font = '900 ' + Math.round(15 * K) + 'px ' + FONT;
      const tw = g.measureText(info.name + lap).width, cx = px0 + pw / 2 + gi * 0.6;
      this.text(g, info.name + lap, cx, py + 4, Math.round(15 * K), '#ffffff');
      this.drawSprite(g, 'tod_' + gk, cx - tw / 2 - gi - 4, py + 4 - gi / 2, gi, gi);
      const by = py + 18 * K;
      g.fillStyle = 'rgba(20,20,40,.45)'; this.rr(g, px0, by, pw, 8 * K, 4 * K); g.fill();
      const p = clamp(w.progress || 0, 0, 1);
      if (p > 0) { g.fillStyle = info.color; this.rr(g, px0, by, Math.max(8 * K, pw * p), 8 * K, 4 * K); g.fill(); }
    }
    rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    drawBanner(g) {
      const b = this.banner; if (!b) return;
      const info = TOD_INFO[b.s % 4], k = b.t, a = k < 0.25 ? k / 0.25 : k > 1.0 ? (1.5 - k) / 0.5 : 1;
      const L = this.layout, w0 = this.world, lap = w0 && w0.lap ? '  (round ' + (w0.lap + 1) + ')' : '';
      const one = w0 && w0.cfg && w0.cfg.oneButton && (w0.level || 0) === 0;
      const hint = one ? 'Tap anywhere when the leaf lands!' : info.hint;
      const gk = info.key, TK = this._txtK(), narrow = this.VW < 700;
      const w = Math.min(this.VW - 24, 600);
      // below Bolt's chute, over the upper middle; the leaves' last third (near the pads) stays clear
      const cy = Math.max(L.top + 54 + (narrow ? 44 * (this._hudK || 1) : 0), L.launch[1] + 50);
      g.globalAlpha = clamp(a, 0, 1);
      g.fillStyle = info.dark + 'b3'; this.rr(g, this.VW / 2 - w / 2, cy - 44, w, 104 + (TK - 1) * 40, 22); g.fill();
      g.strokeStyle = info.color; g.lineWidth = 4; g.stroke();
      this.text(g, info.floor + ' · ' + info.name + lap, this.VW / 2, cy - 20, Math.round((narrow ? 24 : 30) * Math.min(TK, 1.2)), '#ffffff');
      // the time-of-day line and the hint stay up for the whole count-in
      const gi = Math.round(24 * TK), fs1 = Math.round(16 * TK), s1 = info.sub;
      g.font = '900 ' + fs1 + 'px ' + FONT;
      this.drawSprite(g, 'tod_' + gk, this.VW / 2 - g.measureText(s1).width / 2 - gi - 8, cy + 14 * TK - gi / 2, gi, gi);
      this.text(g, s1, this.VW / 2, cy + 14 * TK, fs1, info.color);
      this.text(g, hint, this.VW / 2, cy + 40 * TK, Math.round((narrow ? 15 : 18) * TK), '#ffe9a8');
      // the 3 · 2 · 1 · Go! count in a bubble on the banner's right end
      const c = this.count;
      if (c) {
        const k2 = c.t / 0.7, sc = c.t < 0.15 ? easeOutBack(c.t / 0.15) : 1, r = 30 * Math.min(TK, 1.2);
        const bx = Math.min(this.VW / 2 + w / 2 - r * 0.6, this.VW - L.ins.right - r - 4), by = cy - 40;
        g.globalAlpha = clamp(a, 0, 1) * clamp((1 - k2) * 2.5, 0.35, 1);
        g.fillStyle = info.color; g.beginPath(); g.arc(bx, by, r * sc, 0, TAU); g.fill();
        g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
        this.text(g, c.n === 0 ? 'Go!' : String(c.n), bx, by + 1, Math.max(1, Math.round((c.n === 0 ? 22 : 30) * sc * Math.min(TK, 1.2))), '#ffffff');
      }
      g.globalAlpha = 1;
    }
    drawDebug(g, w) {
      const L = this.layout, B = L.box;
      g.strokeStyle = 'rgba(255,255,0,.6)'; g.lineWidth = 1; g.strokeRect(B.x, B.y, B.w, B.h);
      g.strokeStyle = 'rgba(255,0,255,.7)';
      for (let i = 1; i < 3; i++) { const x = (L.pads[i - 1][0] + L.pads[i][0]) / 2; g.beginPath(); g.moveTo(x, B.y); g.lineTo(x, this.VH); g.stroke(); }
      g.fillStyle = 'rgba(0,255,0,.8)'; g.beginPath(); g.arc(L.launch[0], L.launch[1], 4, 0, TAU); g.fill();
      for (const p of L.pads) { g.beginPath(); g.arc(p[0], p[1], 4, 0, TAU); g.fill(); }
      const st = PB.debug && PB.debug.getState && PB.debug.getState();
      if (st) { g.font = '12px monospace'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(JSON.stringify(st).slice(0, 160), 10, this.VH - 10); }
    }
  }
  PB.Renderer = Renderer;
})(window.PB = window.PB || {});
