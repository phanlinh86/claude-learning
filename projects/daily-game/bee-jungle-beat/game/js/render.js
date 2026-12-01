/* JB.Renderer — side-view treehouse renderer, mobile-first. The canvas fills the screen in portrait and landscape
 * (logical VW×VH, see computeView). The world is screen-independent: it works in the normalised play box P (x, y in
 * 0..1, DESIGN §2); computeLayout() maps P onto the screen rectangle L.box. Bongo sits on his branch at the launch
 * point and tosses coins in true gravity arcs (w.notePos) onto three leaf drums; Zuzu the bee hovers above-right of
 * the drum of her lane and drums. The static floor (wall, window, vines, deck, branch, props) is pre-rendered ONCE per
 * floor and size into a device-pixel canvas and blitted pixel-exact, with a crossfade between floors. On top: drums
 * with approach rings, coins, Bongo, Zuzu, weather particles, juicy effects and the HUD. */
(function (JB) {
  'use strict';
  const TOD_INFO = [
    { name: 'Root Hollow', floor: 'Floor 1', color: '#ffb46b', dark: '#5a3a26', wall: '#c2a594', deck: '#9a7158',
      hint: 'Tap the drum when the coin lands!' },
    { name: 'Vine Lounge', floor: 'Floor 2', color: '#a8e07a', dark: '#2f4a24', wall: '#c3c2a0', deck: '#8d7b62',
      hint: 'Floaty floor! Coins drift up high and slow' },
    { name: 'Rain Deck', floor: 'Floor 3', color: '#8cc4ff', dark: '#26384f', wall: '#878c9a', deck: '#6c6a74',
      hint: 'Heavy rain! Coins come quick and low' },
    { name: 'Moon Lookout', floor: 'Top floor', color: '#c4a2ff', dark: '#211c4a', wall: '#3b3c6b', deck: '#43457a',
      hint: 'Moon gravity! Big slow arcs' }
  ];
  const GRAV_WORD = { normal: 'Normal gravity', floaty: 'Floaty gravity', heavy: 'Heavy gravity' };
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const ZUZU = 84, COIN = 34, COIN_S = 40, BONGO = 128, PAD = [120, 72];
  const HUD_H = 64, TILE = 192;
  const JUDGE = { perfect: ['Perfect!', '#ffe14d'], good: ['Good', '#9ff0c0'] };
  const GEOM = () => JB.GEOM || { launch: { x: 0.13, y: 0.40 }, pads: [{ x: 0.42, y: 0.84 }, { x: 0.63, y: 0.84 }, { x: 0.84, y: 0.84 }], deckY: 0.97, zuzuY: 0.62 };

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
      const dpr = window.devicePixelRatio || 1, touch = !!(JB.Game && JB.Game.isTouch);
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
      JB.Assets.setScale(this.px);
      // PERF: _bg.clear() dropped the next floor's prewarmed background → re-queue it (else the next floor change
      // rebuilds it inside a frame: 70–270 ms), and re-rasterize this floor's sprites in idle time.
      if (changed && this.world) { this.prewarm((this.vis.cur + 1) % 4); this.warmSprites([this.vis.cur, (this.vis.cur + 1) % 4]); }
    }

    /* DESIGN §2: the play box P → screen, plus drum, Bongo, Zuzu and window placement. All logical px. */
    computeLayout(v) {
      const VW = v.VW, VH = v.VH, I = v.ins, portrait = VW < VH, G = GEOM();
      const gs = this.gs = portrait && v.s < 0.9 ? 1.3 : (!portrait && v.s < 0.85 ? 1.2 : 1);   // phones: bigger coins / drums
      const hudH = (v.s < 0.75 ? 80 : HUD_H) * (portrait ? 1.1 : 1) * (this._hudK > 1.2 ? 1.15 : 1);
      const top = I.top + hudH + 6;
      const bx = I.left + 10, bw = VW - I.left - I.right - 20;
      // deck line = P y deckY; the drums' logs stand on it. Landscape: leave ~100 px of deck under the line.
      let deck, bh;
      if (!portrait) { deck = VH - I.bottom - Math.max(84, Math.round(VH * 0.18)); bh = (deck - top) / G.deckY; }
      else { deck = Math.round(VH - I.bottom - Math.max(120, VH * 0.2)); bh = Math.min(bw * 1.15, (deck - top) / G.deckY); }
      const by = deck - G.deckY * bh;
      const box = { x: bx, y: by, w: bw, h: bh };
      const P = (x, y) => [box.x + x * box.w, box.y + y * box.h];
      // drums: 120×72 (skin centre at 60,21 of the drawn box), never overlapping on narrow screens
      const padW = Math.min(PAD[0] * gs, 0.19 * bw), ps = padW / 160;
      const pads = G.pads.map(p => P(p.x, p.y));
      // Bongo: toss hand (132,30 of 160) on the launch point; shrink so he never leaves the left edge
      const [lx, ly] = P(G.launch.x, G.launch.y);
      let bs = Math.min(BONGO * gs, 0.27 * bw);
      bs = Math.min(bs, (lx - I.left + 6) / 132 * 160);
      const bk = bs / 160;
      const bongo = { x: lx - 132 * bk, y: ly - 30 * bk, s: bs, k: bk, seatY: ly + 120 * bk };
      const zs = Math.min(ZUZU * gs, 0.17 * bw);
      // window: centred in the free wall area between Bongo and the right edge, above the drums' approach rings
      const room = Math.max(100, pads[0][1] - 60 - top);
      const ww = clamp(Math.min(room * 0.55 * 320 / 260, VW * (portrait ? 0.6 : 0.34)), 120, 380), wh = ww * 260 / 320;
      const wcx = portrait ? VW * 0.58 : clamp(VW * 0.6, ww / 2 + 10, VW - ww / 2 - 10);
      const win = { x: Math.round(wcx - ww / 2), y: Math.round(top + 4), w: Math.round(ww), h: Math.round(wh) };
      return { VW, VH, s: v.s, ins: I, portrait, gs, hudH, top, box, deck, pads, padW, ps, bongo, zs, win, launch: [lx, ly] };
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
    _bgKey(b) { return b + '|' + this.VW + 'x' + this.VH + '|' + this.px.toFixed(3) + '|' + (JB.Assets._ver || 0) + '|' + (JB.Assets.hasCustom(JB.Assets.SLOTS[3 + b].id) ? 1 : 0) + '|' + (this.ins.left + ',' + this.ins.bottom); }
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
      const A = JB.Assets, n = A.SEASONS[b], px = this.px, L = this.layout, info = TOD_INFO[b];
      const wall = A.img[n + '_wallpaper'];
      if (!A.restDone && b !== 0) return null;   // upper floors still streaming in (assets.js): caller falls back; never bake a half-loaded floor
      c = document.createElement('canvas'); c.width = Math.round(this.VW * px); c.height = Math.round(this.VH * px);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.fillStyle = info.wall; g.fillRect(0, 0, c.width, c.height);
      const custom = A.custom[A.SLOTS[3 + b].id];
      if (custom) {   // player's picture covers the wall (not the deck); blurred, desaturated and washed so coins read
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
      const W = L.win;
      // light shaft from the window (roots / vines / rain), a soft gradient on the wall
      if (b < 3) {
        const col = ['255,226,180', '245,255,220', '225,240,255'][b];
        const gr = g.createLinearGradient(W.x, W.y, W.x - W.w * 0.3, L.deck);
        gr.addColorStop(0, 'rgba(' + col + ',.28)'); gr.addColorStop(1, 'rgba(' + col + ',0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(W.x, W.y + W.h * 0.2); g.lineTo(W.x + W.w, W.y + W.h * 0.2);
        g.lineTo(W.x + W.w * 0.7, L.deck); g.lineTo(W.x - W.w * 0.5, L.deck); g.closePath(); g.fill();
      }
      const win = A.img[n + '_window'];
      if (win) { g.save(); g.shadowColor = 'rgba(30,20,30,.25)'; g.shadowBlur = 12; g.shadowOffsetY = 4; g.drawImage(win, W.x, W.y, W.w, W.h); g.restore(); }
      else { g.fillStyle = ['#a6d3ea', '#cfe3bf', '#a9b8b8', '#151b42'][b]; g.fillRect(W.x, W.y, W.w, W.h); }
      // hanging vines beside the window and at the right margin (vertically tileable, faded at the bottom end)
      const vine = A.img.vine;
      if (vine) {
        const vw = 40 * (L.portrait ? 1.1 : 1), spots = [[W.x - 30, 0.55], [W.x + W.w + 30, 0.4], [this.VW - L.ins.right - 26, 0.7]];
        for (const [vx, f] of spots) {
          if (vx < L.bongo.x + L.bongo.s + 20 && vx < W.x) continue;   // keep Bongo's corner clear
          const len = Math.max(120, (L.pads[0][1] - 90 * L.gs) * f);
          g.globalAlpha = b === 3 ? 0.7 : 0.95;
          for (let y = -20; y < len; y += vw * 4) g.drawImage(vine, vx - vw / 2, y, vw, Math.min(vw * 4, len - y + 4));
          g.globalAlpha = 1;
        }
      }
      // Moon Lookout: a firefly lantern hangs right of the window, with its own baked halo
      if (b === 3 && A.img.lantern) {
        const nx = Math.min(this.VW - L.ins.right - 70, W.x + W.w + 80), ny = W.y + 30;
        if (nx > W.x + W.w + 40) {
          g.strokeStyle = 'rgba(230,210,170,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(nx, 0); g.lineTo(nx, ny - 20); g.stroke();
          g.drawImage(A.img.lantern, nx - 40, ny - 30, 80, 80);
        }
      }
      // deck from the deck line down (tileable planks), contact shadow at the wall
      const fl = A.img[n + '_floor'];
      g.fillStyle = info.deck; g.fillRect(0, L.deck, this.VW, this.VH - L.deck);
      if (fl) for (let y = L.deck; y < this.VH; y += 190) this._strip(g, fl, 512, 192, y, 192);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, L.deck - 3, this.VW, 3);
      // props on the deck corners (never under the drums)
      const toy = (k, x, base, s, flip) => { const im = A.img['decor_' + k]; if (!im) return; g.save(); g.translate(x, base); if (flip) g.scale(-1, 1); g.drawImage(im, -s / 2, -s * 150 / 160, s, s); g.restore(); };
      const base = this.VH - L.ins.bottom - 4, fs = clamp((base - L.deck) * 0.95, 50, L.portrait ? 120 : 96);
      const leftEnd = L.pads[0][0] - L.padW / 2 - 10, rightStart = L.pads[2][0] + L.padW / 2 + 10;
      if (leftEnd - L.ins.left > fs * 0.9) toy(b % 2 ? 0 : 1, L.ins.left + fs * 0.55, base, fs, false);
      if (leftEnd - L.ins.left > fs * 1.9) toy(3, L.ins.left + fs * 1.45, base, fs * 0.8, true);
      if (this.VW - L.ins.right - rightStart > fs * 0.8) toy(b === 2 ? 5 : 2, this.VW - L.ins.right - fs * 0.5, base, fs, true);
      // Bongo's branch: top surface (y 30 of 90) at his seat line, from the left edge to just past his body
      const br = A.img.branch;
      if (br) {
        const need = L.bongo.x + L.bongo.s * 0.95, sk = Math.max(L.bongo.k * 0.9, need / 200);
        const bw = 240 * sk, bh = 90 * sk, x0 = 0, y0 = L.bongo.seatY - 30 * sk;
        g.save(); g.shadowColor = 'rgba(20,10,10,.25)'; g.shadowBlur = 10; g.shadowOffsetY = 6;
        // the slice 0..64 tiles leftwards if the branch has to start left of the canvas edge
        g.drawImage(br, x0, y0, bw, bh);
        g.restore();
      } else { g.fillStyle = '#7a5236'; this.rr(g, -10, L.bongo.seatY, L.bongo.x + L.bongo.s, 26, 12); g.fill(); }
      // floor light: warm morning, green dapple, rainy grey, night
      g.fillStyle = ['rgba(255,196,120,0.06)', 'rgba(150,210,90,0.05)', 'rgba(120,140,170,0.08)', 'rgba(34,20,84,0.14)'][b]; g.fillRect(0, 0, this.VW, this.VH);
      // soft vignette so the play box reads first
      g.setTransform(1, 0, 0, 1, 0, 0);
      const vg = g.createRadialGradient(c.width * 0.55, c.height * 0.55, Math.min(c.width, c.height) * 0.3, c.width * 0.55, c.height * 0.55, Math.max(c.width, c.height) * 0.8);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, b === 3 ? 'rgba(5,5,25,.36)' : 'rgba(50,25,20,.18)');
      g.fillStyle = vg; g.fillRect(0, 0, c.width, c.height);
      this._bg.set(key, c);
      if (this._bg.size > 6) this._bg.delete(this._bg.keys().next().value);
      return c;
    }

    // ---------------- events → effects ----------------
    padXY(lane) { return this.layout.pads[clamp(lane | 0, 0, 2)]; }
    jarXY() { return this._jarXY || [this.ins.left + 30, this.ins.top + 50]; }
    onEvents(evts) {
      const L = this.layout;
      for (const e of evts) {
        switch (e.type) {
          case 'hit': {
            const [x, y] = this.padXY(e.lane), sun = e.kind === 'sun', gs = L.gs || 1;
            this.padFlash[e.lane] = 1;
            const col0 = sun ? '#ff9c5a' : '#ffd23c';
            this.sparks(x, y, sun ? 16 : e.judge === 'perfect' ? 10 : 6, col0);
            this.ring(x, y, col0, 0.35, e.judge === 'perfect');
            // the drum bounces the coin up, then it sails into Zuzu's honey jar in the HUD
            this.fly.push({ k: 'coin', sun, x0: x, y0: y, t: 0, max: 0.62, up: 70 + 40 * Math.random() });
            const [word, col] = JUDGE[e.judge] || JUDGE.good;
            // judgement on the deck under the drum: never over Zuzu or the coins coming down (visual QA P1-3)
            const ty = this._judgeY();
            this.texts.push({ text: word + (e.points ? '  +' + e.points : ''), x, y: ty, life: 0, max: 0.7, size: Math.round((e.judge === 'perfect' ? 22 : 19) * Math.sqrt(gs) * this._txtK()), color: col, deck: true });
            if (sun && this.weather && this.weather.burst) this.weather.burst('sparkle', x, y, 6);
            break;
          }
          case 'miss': {
            const [x, y] = this.padXY(e.lane), gs = L.gs || 1;
            this.texts.push({ text: e.early ? 'Too early' : 'Oops', x, y: this._judgeY(), life: 0, max: 0.7, size: Math.round(19 * Math.sqrt(gs) * this._txtK()), color: '#efeaff', deck: true });
            break;
          }
          case 'empty': { const [x, y] = this.padXY(e.lane < 0 ? (this.world.zuzu ? this.world.zuzu.lane : 1) : e.lane); this.puffs(x, y, 2, 'rgba(255,255,255,.6)'); break; }
          case 'tap': if (e.lane >= 0) this.padFlash[e.lane] = Math.max(this.padFlash[e.lane], 0.45); break;
          case 'toss': { const [x, y] = L.launch; this.puffs(x, y, 2, 'rgba(255,240,200,.7)'); break; }
          case 'multup': this.texts.push({ text: 'Combo ×' + e.mult + '!', x: this.VW / 2, y: L.top + 60, life: 0, max: 1.3, size: 34, color: ['#fff', '#fff', '#9ff0c0', '#5ec2ff', '#ff9de2'][e.mult] || '#ffe14d', big: true }); this.confetti(this.VW / 2, L.top + 60, 14); break;
          case 'count': this.count = { n: e.n, t: 0 }; break;
          case 'beat': this.beatPulse = 1; this._down = e.down; if (this.weather && this.weather.pulse) this.weather.pulse(); break;
          case 'groovelow': this.redFlash = 0.4; break;
          case 'songdone': this.texts.push({ text: 'Song complete!', x: this.VW / 2, y: this.VH * 0.3, life: 0, max: 2.4, size: 44, color: '#ffe14d', big: true }); this.confetti(this.VW / 2, this.VH * 0.3, 40); this._clearAt = this.time; break;
          case 'cleared': if (e.bonus) this.texts.push({ text: 'Honey bonus +' + e.bonus, x: this.VW / 2, y: this.VH * 0.3 + 52, life: 0, max: 2.2, size: 24, color: '#ffffff', big: true }); if (this._clearAt == null) this._clearAt = this.time; break;
          case 'level': this.showBanner(e.tod); this.setSeason(e.tod); this._deadAt = null; this._arriveAt = (e.level || 0) > 0 ? this.time : null; this._clearAt = null; break;
          case 'start': this._deadAt = null; this._clearAt = null; this._arriveAt = null; break;
          case 'dead': this._deadAt = this.time; this._deadPuffs = 0; this.banner = null; this.count = null; this.flash = 0.4; this.shake = 0.3; this.texts.push({ text: 'Zuzu needs a nap…', x: this.VW / 2, y: this.VH * 0.3, life: 0, max: 2.5, size: 40, color: '#ffe9a8', big: true }); break;
        }
      }
    }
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
        if (this.banner.t > 2.2) this.banner = null;
      }
      // out of honey: Zuzu drifts down onto her drum and dozes off (three floating "z")
      if (this._deadAt != null && this.world && this.world.state === 'dead') {
        const dt2 = this.time - this._deadAt;
        while (this._deadPuffs < 3 && dt2 >= 0.7 + 0.35 * this._deadPuffs) {
          this._deadPuffs++;
          const z = this._zxy || [this.VW / 2, this.VH / 2], gs = this.layout.gs || 1;
          this.texts.push({ text: 'z', x: z[0] + (14 + 10 * this._deadPuffs) * gs, y: z[1] - (44 + 8 * this._deadPuffs) * gs, life: 0, max: 1.4, size: Math.round((16 + 5 * this._deadPuffs) * Math.sqrt(gs)), color: '#fff6c2' });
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
      this.drawParticles(g, 'back');
      this.drawLaneHints(g, w);
      this.drawCoins(g, w, true);
      this.drawPads(g, w);
      this.drawBongo(g, w);
      this.drawCoins(g, w, false);
      this.drawZuzu(g, w, al);
      this.drawFly(g);
      this.drawParticles(g, 'front');
      this.drawFx(g);
      g.setTransform(px, 0, 0, px, 0, 0);
      if (this.redFlash > 0) { g.fillStyle = 'rgba(255,120,150,' + (this.redFlash * 0.2) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (this.flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (this.flash * 0.5) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (mode !== 'title') { this.drawHud(g, w); this.drawBanner(g); this.drawCount(g); }
      this.drawTexts(g);
      if (this.debug) this.drawDebug(g, w);
    }

    spr(key, w, h) { return JB.Assets.sprite(key, w, h); }
    /* PERF: sprites whose drawn size animates (drum pulse, coins flying to the jar, twinkling / pulsing / growing
     * particles) are rasterized at a STABLE size and scaled at draw time. Requesting the exact animated size made
     * the cache rasterize a new SVG copy almost every frame (≈ 870 in-frame rasterizations per run). */
    static bucket(s) { return s <= 1 ? 1 : Math.pow(2, Math.ceil(Math.log2(s) * 8 - 1e-6) / 8); }   // ≥ s, steps of 2^(1/8) ≈ 9 %
    /* Rasterize what this floor and the next one draw in idle time (at a floor change or a resize), not inside a frame. */
    warmSprites(tods) {
      const L = this.layout, A = JB.Assets; if (!L || !A || !A.warm) return;
      const gs = L.gs || 1, PW = L.padW, PH = PW * 96 / 160, zs = L.zs, s = zs / 120, B = L.bongo;
      const list = [['pad', PW, PH], ['pad_glow', PW, PH], ['coin', COIN * gs, COIN * gs], ['coin_sun', COIN_S * gs, COIN_S * gs],
        ['zuzu_wing', 64 * s * 1.1, 48 * s * 1.1], ['bongo_idle', B.s, B.s], ['bongo_toss', B.s, B.s], ['p_sparkle', 14, 14]];
      ['idle', 'tap', 'happy', 'sleepy'].forEach(f => list.push(['zuzu_' + f, zs, zs]));
      const K = this._hudK || 1, lw = zs * 1.15, chip = 44 * Math.min(gs, 1.2);
      list.push(['jar', Math.round(30 * K), Math.round(30 * K)], ['lift', lw, lw * 0.5], ['tap_chip', chip, chip]);
      ['normal', 'floaty', 'heavy'].forEach(k => list.push(['grav_' + k, Math.round(22 * K), Math.round(22 * K)], ['grav_' + k, 24, 24]));
      const rng = { sparkle: [10, 18] }, add = (k, a, b) => { const r = rng[k] || (rng[k] = [a, b]); r[0] = Math.min(r[0], a); r[1] = Math.max(r[1], b); };
      const T = JB.Weather && JB.Weather.TODS;   // the floors' emitters (size ranges in logical px)
      for (const t of tods || []) for (const e of (T && T[t] && T[t].emitters) || []) {
        if (e.sprite === 'dot') continue;
        add(e.sprite, e.size[0], e.size[1]);
        if (e.sprite === 'drop') add('splash', e.size[0] * 0.8, e.size[1] * 1.1);   // weather.js _splash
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
      const touch = !!(JB.Game && JB.Game.isTouch), L = this.layout;
      if (!touch || (w.level || 0) > 1 || JB.Game.mode !== 'playing') return;
      const one = w.cfg && w.cfg.oneButton, s = 44 * Math.min(L.gs, 1.2), y = Math.min(L.deck + 10, this.VH - L.ins.bottom - s - 4);
      g.globalAlpha = 0.5 + 0.3 * this.beatPulse;
      const lanes = one ? [1] : [0, 1, 2];
      for (const i of lanes) { const x = L.pads[i][0]; if (!this.drawSprite(g, 'tap_chip', x - s / 2, y, s, s)) { g.fillStyle = '#5cc65a'; g.beginPath(); g.arc(x, y + s / 2, s / 2.4, 0, TAU); g.fill(); } }
      g.globalAlpha = 1;
    }

    drawPads(g, w) {
      const L = this.layout, t = this.rt(w), ps = L.ps, PW = L.padW, PH = PW * 96 / 160;
      const beatFrac = w.beat != null ? ((w.beat % 1) + 1) % 1 : 0;
      const pulse = (w.state === 'playing' || w.state === 'ready') ? Math.pow(1 - beatFrac, 3) : 0;
      // which drums have a coin coming down: the closest landing per drum drives the approach ring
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
        g.fillStyle = 'rgba(30,15,10,.25)'; g.beginPath(); g.ellipse(x, L.deck + 2, PW * 0.42, 6, 0, 0, TAU); g.fill();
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
        else { g.fillStyle = '#5e9a42'; this.rr(g, x - PW * 0.4, y, PW * 0.8, PH * 0.6, 8); g.fill(); g.fillStyle = '#a6e27f'; g.beginPath(); g.ellipse(x, y, PW * 0.41, PW * 0.11, 0, 0, TAU); g.fill(); }
        // approach ring: shrinks onto the skin edge exactly when the coin lands
        if (nx && w.state !== 'dead') {
          const span = Math.min(w.flight || 1.4, 2 * (w.beatLen || 0.7)), k = clamp(nx.left / span, 0, 1);
          if (k < 1) {
            const rx = 66 * ps * (1 + 1.3 * k), ry = 18 * ps * (1 + 1.3 * k);
            g.globalAlpha = (1 - k) * 0.9;
            g.lineWidth = 6 + 2 * (1 - k); g.strokeStyle = 'rgba(40,25,20,.45)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke();   // dark underlay: reads on light floors
            g.lineWidth = 3 + 2 * (1 - k); g.strokeStyle = nx.n.kind === 'sun' ? '#ff9c5a' : '#fff4b0';
            g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke();
            g.globalAlpha = 1;
          }
        }
      }
    }

    drawCoin(g, x, y, sun, rot, scale, alpha) {
      const A = JB.Assets, glow = this.weather && this.weather.ambient ? this.weather.ambient.glow || 0 : 0;
      const s0 = (sun ? COIN_S : COIN) * (this.gs || 1), s = s0 * (scale || 1);   // PERF: raster at s0, draw at s
      if (alpha != null) g.globalAlpha = alpha;
      if (glow > 0) {   // PERF: one cached glow sprite instead of a new radial gradient per coin per frame
        const r = s * 0.95, gc = this._glowSprite(s0 * 0.95), ga = g.globalAlpha;
        g.globalAlpha = ga * glow; g.drawImage(gc, x - r, y - r, r * 2, r * 2); g.globalAlpha = ga;
      }
      // soft dark halo so the coin reads on light walls and the bright window
      // + a light rim, so the gold coin separates from the bark / reed / teak walls even in greyscale (visual QA P1-2)
      g.fillStyle = 'rgba(45,22,10,.55)'; g.beginPath(); g.arc(x, y + 1, s * 0.62, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,250,225,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y + 1, s * 0.62, 0, TAU); g.stroke();
      // spin: scale x with |cos| (a coin turning edge-on), never thinner than half
      const sx = Math.max(0.5, Math.abs(Math.cos(rot || 0)));
      if (A.hasCustom('coin')) {
        const r = s / 2;
        g.save(); g.translate(x, y); g.scale(sx, 1);
        g.beginPath(); g.arc(0, 0, r + 2, 0, TAU); g.fillStyle = sun ? '#ff9c5a' : '#f8ac22'; g.fill();
        g.lineWidth = 2.5; g.strokeStyle = 'rgba(122,58,6,.85)'; g.stroke();
        const k = scale || 1, [fw, fh] = A.fit('coin', s0 * 0.86, s0 * 0.86), c = this.spr('custom:coin', fw, fh);
        if (c) g.drawImage(c, -fw * k / 2, -fh * k / 2, fw * k, fh * k);
        g.restore();
      } else {
        const c = this.spr(sun ? 'coin_sun' : 'coin', s0, s0);
        if (c) { g.save(); g.translate(x, y); g.scale(sx, 1); g.drawImage(c, -s / 2, -s / 2, s, s); g.restore(); }
        else { g.fillStyle = sun ? '#ff9c5a' : '#f8ac22'; g.beginPath(); g.arc(x, y, s / 2, 0, TAU); g.fill(); g.lineWidth = 3; g.strokeStyle = '#7a3a06'; g.stroke(); }
      }
      g.globalAlpha = 1;
    }
    /* The coin glow (Moon / Rain): radial gradient 0.5 → 0 from r=2 to r, baked once per radius and pixel scale. */
    _glowSprite(r) {
      const key = Math.round(r * 4) + '|' + this.px, G = this._glows || (this._glows = new Map());
      if (G.has(key)) return G.get(key);
      if (G.size > 7) G.clear();
      const px = this.px, n = Math.max(2, Math.ceil(2 * r * px)), c = document.createElement('canvas'); c.width = c.height = n;
      const gg = c.getContext('2d'), k = n / (2 * r);
      const gr = gg.createRadialGradient(n / 2, n / 2, 2 * k, n / 2, n / 2, r * k);
      gr.addColorStop(0, 'rgba(255,220,120,0.5)'); gr.addColorStop(1, 'rgba(255,220,120,0)');
      gg.fillStyle = gr; gg.fillRect(0, 0, n, n);
      G.set(key, c);
      return c;
    }
    /* landed = true: coins after their landing (bonk / bounce / roll) — drawn BEFORE the drums so they roll behind the
     * logs; false: coins in flight, drawn after. Coins that are not the next to land are a little dimmer (busy Moon). */
    drawCoins(g, w, landed) {
      const ns = w.notes; if (!ns || !w.notePos) return;
      const t = this.rt(w), L = this.layout;
      let nextT = Infinity;
      if (!landed) for (const n of ns) { if (n.state === 'live' && n.time >= t - 0.05) { nextT = n.time; break; } }
      // game over: coins still in the air drop and fade instead of freezing mid-air
      const dk = w.state === 'dead' && this._deadAt != null ? clamp((this.time - this._deadAt) / 0.6, 0, 1) : 0;
      for (const n of ns) {
        if (n.tLaunch != null && n.tLaunch > t) break;   // sorted by time; later ones aren't thrown yet
        if (n.state === 'hit') continue;
        if ((t > n.time) !== !!landed) continue;
        const p = w.notePos(n, t);
        if (!p || !p.vis || p.alpha <= 0.01) continue;
        let [x, y] = this.P(p.x, p.y);
        const sun = n.kind === 'sun';
        let alpha = p.alpha * (1 - dk);
        if (dk > 0) y += dk * dk * 120;
        if (alpha <= 0.01) continue;
        if (!landed && n.time > nextT + 0.05) alpha *= 0.72;
        // shadow on the deck, smaller and fainter the higher the coin flies
        const hgt = clamp((L.deck - y) / Math.max(1, L.box.h), 0, 1);
        g.fillStyle = 'rgba(30,15,10,' + (0.18 * (1 - hgt) * alpha) + ')'; g.beginPath(); g.ellipse(x, L.deck + 3, 14 * (1 - hgt * 0.6) * L.gs, 3.5, 0, 0, TAU); g.fill();
        this.drawCoin(g, x, y, sun, p.rot, 1, alpha);
        if (sun && n.state === 'live') { g.strokeStyle = 'rgba(255,190,120,' + (0.45 + 0.35 * Math.sin(this.time * 7)) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, COIN_S * L.gs * 0.62, 0, TAU); g.stroke(); }
      }
    }

    drawBongo(g, w) {
      const A = JB.Assets, L = this.layout, B = L.bongo, b = w.bongo || { frame: 'idle', tossT: 9 };
      const beatPh = w.beat != null ? w.beat : this.time * 1.5;
      const toss = b.frame === 'toss';
      const bob = toss ? 0 : Math.abs(Math.sin(beatPh * Math.PI)) * 2.5 * B.k;   // head-bob on the beat
      const lean = toss ? -0.06 * clamp(1 - (b.tossT || 0) / 0.25, 0, 1) : 0;
      g.save(); g.translate(B.x + 78 * B.k, B.seatY); g.rotate(lean); g.translate(-(B.x + 78 * B.k), -B.seatY);
      if (A.hasCustom('helper')) {
        const [fw, fh] = A.fit('helper', B.s * 0.85, B.s * 0.85), c = this.spr('custom:helper', fw, fh);
        const sq = toss ? 1.06 : 1;
        if (c) g.drawImage(c, B.x + 78 * B.k - fw / 2 / sq, B.seatY - fh * sq + bob * 0, fw / sq, fh * sq);
      } else {
        const c = this.spr(toss ? 'bongo_toss' : 'bongo_idle', B.s, B.s);
        if (c) g.drawImage(c, B.x, B.y + bob, B.s, B.s);
        else { g.fillStyle = '#c27b3f'; g.beginPath(); g.arc(B.x + 78 * B.k, B.y + 92 * B.k, 40 * B.k, 0, TAU); g.fill(); }
      }
      g.restore();
    }

    /* Zuzu's screen position: hovering above-right of the drum of her (eased, overshooting) lane position. */
    zuzuXY(al) {
      const w = this.world, L = this.layout; if (!w || !L) return [0, 0];
      const z = w.zuzu || w.kit || { pos: 1 }; al = al == null ? (this._al == null ? 1 : this._al) : al;
      const pos = lerp(z._ppos != null ? z._ppos : z.pos, z.pos, al);
      const i = clamp(Math.floor(pos), 0, 1), f = pos - i;
      const px = lerp(L.pads[i][0], L.pads[i + 1][0], f), py = L.pads[1][1];
      const x = Math.min(px + L.padW * 0.5, this.VW - L.ins.right - L.zs * 0.45), y = py - L.zs * 0.95;
      return [x, y];
    }
    drawZuzu(g, w, al) {
      const z = w.zuzu || w.kit; if (!z) return;
      const A = JB.Assets, L = this.layout, t = this.time, zs = L.zs, s = zs / 120;
      let [x, y] = this.zuzuXY(al);
      const beatPh = w.beat != null ? w.beat : t * 1.5;
      y += Math.sin(t * 5.2) * 3 * s * 1.2 + Math.abs(Math.sin(beatPh * Math.PI)) * -3 * s;   // hover bob + beat bounce
      // tap: a quick dive towards the drum skin, easing back up
      const tapT = z.tapT != null ? z.tapT : 9, u = tapT / 0.16;
      const tk = u < 0.35 ? Math.sin(u / 0.35 * Math.PI / 2) : u < 1 ? Math.cos((u - 0.35) / 0.65 * Math.PI / 2) : 0;   // fast strike, eased return
      x -= tk * zs * 0.3; y += tk * zs * 0.62;
      const dead = w.state === 'dead' && this._deadAt != null, dT = dead ? this.time - this._deadAt : 0;
      if (dead) y += easeInOut(Math.min(1, dT / 1.0)) * zs * 0.45;
      // lift: at a floor clear she rides the vine lift up and out; on the next floor she comes down with it
      let liftY = null;
      if (this._clearAt != null && (w.state === 'cleared' || this._clearAt > this.time - 3)) {
        const k = clamp((this.time - this._clearAt - 1.0) / 1.4, 0, 1);
        liftY = -easeInOut(k) * (y + zs);
      } else if (this._arriveAt != null && this.time - this._arriveAt < 1.0) {
        liftY = -(1 - easeInOut(clamp((this.time - this._arriveAt) / 1.0, 0, 1))) * (y + zs);
      }
      if (liftY != null) {
        y += liftY;
        const lw = zs * 1.15, lh = lw * 0.5, lx = x - lw / 2, ly = y + zs * 0.42;
        g.strokeStyle = '#6b8a3a'; g.lineWidth = 2.5;
        for (const rx of [16, 104]) { g.beginPath(); g.moveTo(lx + rx / 120 * lw, ly + 2 / 60 * lh); g.lineTo(lx + rx / 120 * lw, -20); g.stroke(); }
        this.drawSprite(g, 'lift', lx, ly, lw, lh);
      }
      const vel = (z.pos - (z._ppos != null ? z._ppos : z.pos)) / ((w.cfg && w.cfg.step) || 1 / 120);
      const ang = dead ? 0.12 * Math.min(1, dT / 0.6) : clamp(-vel * 0.05, -0.22, 0.22) + (z.oops > 0 ? Math.sin(t * 22) * 0.07 : 0);
      let frame = z.frame || 'idle';
      if (dead) frame = 'sleepy';
      // wings: flap fast (≈ 22 Hz shown as a blur-ish ±35°), slower and lower while sleepy
      const flap = dead ? Math.sin(t * 6) * 0.25 + 0.2 : Math.sin(t * 80) * 0.6;   // ~13 Hz: a buzzy bee blur, not a butterfly
      const drawWing = (back) => {
        const ws = 64 * s * 1.1, wh = 48 * s * 1.1;
        g.save(); g.translate(6 * s, -24 * s); g.rotate((back ? -0.45 : -0.1) - flap * (back ? 0.7 : 1));
        if (back) g.globalAlpha = 0.65;
        if (!this.drawSprite(g, 'zuzu_wing', -8 * s * 1.1, -40 * s * 1.1, ws, wh)) { g.fillStyle = 'rgba(212,240,255,.7)'; g.beginPath(); g.ellipse(14 * s, -14 * s, 18 * s, 11 * s, -0.7, 0, TAU); g.fill(); }
        g.globalAlpha = 1; g.restore();
      };
      // soft shadow on the deck under her
      g.fillStyle = 'rgba(30,15,10,.15)'; g.beginPath(); g.ellipse(x, L.deck + 4, zs * 0.25, 4, 0, 0, TAU); g.fill();
      g.save(); g.translate(x, y); g.rotate(ang);
      drawWing(true);
      if (A.hasCustom('hero')) {
        const [fw, fh] = A.fit('hero', zs * 0.9, zs * 0.9), c = this.spr('custom:hero', fw, fh);
        const sq = frame === 'tap' ? 1.08 : frame === 'happy' ? 1.05 : frame === 'sleepy' ? 0.94 : 1;
        if (c) g.drawImage(c, -fw / 2 * (2 - sq), -fh / 2 * sq, fw * (2 - sq), fh * sq);
      } else {
        const c = this.spr('zuzu_' + frame, zs, zs) || this.spr('zuzu_idle', zs, zs);
        if (c) g.drawImage(c, -60 * s, -64 * s, zs, zs);
        else { g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(0, 0, 30 * s * 1.2, 0, TAU); g.fill(); }
      }
      drawWing(false);
      g.restore();
      if (z.oops > 0 && !dead) {
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + i * TAU / 3, sx = x + Math.cos(a) * 20 * L.gs, sy = y - zs * 0.55 + Math.sin(a) * 5;
          this.drawSprite(g, 'p_sparkle', sx - 7, sy - 7, 14, 14);
        }
      }
      this._zxy = [x, y];
    }

    drawFly(g) {
      const [jx, jy] = this.jarXY(), gs = this.layout.gs || 1;
      for (const f of this.fly) {
        const k = clamp(f.t / f.max, 0, 1);
        if (f.k === 'coin') {   // bounced up off the drum (first 30 %), then a curved flight into the honey jar
          let x, y, sc = 1;
          if (k < 0.3) { const u = k / 0.3; x = f.x0; y = f.y0 - f.up * gs * (1 - (1 - u) * (1 - u)); }
          else {
            const u = easeInOut((k - 0.3) / 0.7), sx = f.x0, sy = f.y0 - f.up * gs, cx = (sx + jx) / 2, cy = Math.min(sy, jy, this.layout.top) - 40;
            x = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * jx; y = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * cy + u * u * jy;
            sc = 1 - u * 0.55;
          }
          sc *= 0.7;   // smaller than a live coin, so it never reads as a new toss
          if (Math.random() < 0.5) this.fx.push({ k: 'spark', x, y, vx: 0, vy: 10, g: 0, life: 0, max: 0.3, size: 2, color: '#fff4b0' });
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
        const pop = 1 + this.beatPulse * 0.06;
        this.text(g, (mult > 1 ? '×' + mult + '  ' : '') + w.combo + ' combo', mx, y0 + ss * 0.6, Math.round(15 * K * pop), col, 'left');
      }
      const gy = y0 + ss + 8 * K, bx = x0 + ic + 2, lowG = (w.groove || 0) < 0.25 && w.state !== 'dead';
      const shk = lowG ? Math.sin(this.time * 40) * 2 * this.beatPulse : 0;
      const jx = x0 - 4 + shk, jy = gy - ic / 2 + bh / 2;
      if (!this.drawSprite(g, 'jar', jx, jy, ic, ic)) { g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(x0 + ic / 2 - 4, gy + bh / 2, ic / 3, 0, TAU); g.fill(); }
      this._jarXY = [jx + ic / 2, jy + ic / 2];
      if (lowG) { const bx2 = bx + bw + 12 * K, by2 = gy + bh / 2; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx2, by2, 8 * K, 0, TAU); g.fill(); this.text(g, '!', bx2, by2 + 1, Math.round(13 * K), '#e0384a', 'center', 'rgba(255,255,255,.9)'); }
      g.fillStyle = 'rgba(20,20,40,.55)'; this.rr(g, bx, gy, bw, bh, bh / 2); g.fill();
      const f = clamp(w.groove || 0, 0, 1), low = f < 0.25;
      if (f > 0) {
        const col = f < 0.25 ? '#ff6b6b' : f < 0.5 ? '#ffc53d' : '#ffb02e';
        g.fillStyle = low && Math.floor(this.time * 6) % 2 ? '#ffb0b0' : col; this.rr(g, bx, gy, Math.max(bh, bw * f), bh, bh / 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; this.rr(g, bx + 3, gy + 2, Math.max(bh - 6, bw * f - 6), bh * 0.3, bh * 0.15); g.fill();
      }
      // song progress: floor name + gravity badge + a thin bar across the top centre
      const right = this._hudBtn ? this._hudBtn.l : this.VW - 120, leftEdge = x0 + plateW + 18;
      let pw = Math.min(260 * K, right - leftEdge - 20), px0, py;
      const under = pw < 110;
      if (under) {
        pw = plateW; px0 = x0; py = y0 - 6 + plateH + 12 * K;
        g.fillStyle = 'rgba(40,28,40,.5)'; this.rr(g, x0 - 7, py - 10 * K, plateW + 14, 36 * K, 10); g.fill();
      } else { px0 = (leftEdge + right) / 2 - pw / 2; py = y0 + 8; }
      const info = TOD_INFO[(w.tod || 0) % 4], lap = w.lap ? ' ' + (w.lap + 1) : '';
      const gk = w.gravKind || 'normal', gi = Math.round(22 * K);
      g.font = '900 ' + Math.round(15 * K) + 'px ' + FONT;
      const tw = g.measureText(info.name + lap).width, cx = px0 + pw / 2 + gi * 0.6;
      this.text(g, info.name + lap, cx, py + 4, Math.round(15 * K), '#ffffff');
      this.drawSprite(g, 'grav_' + gk, cx - tw / 2 - gi - 4, py + 4 - gi / 2, gi, gi);
      const by = py + 18 * K;
      g.fillStyle = 'rgba(20,20,40,.45)'; this.rr(g, px0, by, pw, 8 * K, 4 * K); g.fill();
      const p = clamp(w.progress || 0, 0, 1);
      if (p > 0) { g.fillStyle = info.color; this.rr(g, px0, by, Math.max(8 * K, pw * p), 8 * K, 4 * K); g.fill(); }
    }
    rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    drawBanner(g) {
      const b = this.banner; if (!b) return;
      const info = TOD_INFO[b.s % 4], k = b.t, a = k < 0.25 ? k / 0.25 : k > 1.8 ? (2.2 - k) / 0.4 : 1;
      const L = this.layout, w0 = this.world, lap = w0 && w0.lap ? '  (round ' + (w0.lap + 1) + ')' : '';
      const one = w0 && w0.cfg && w0.cfg.oneButton && (w0.level || 0) === 0;
      const hint = one ? 'Tap anywhere when the coin lands!' : info.hint;
      const gk = (w0 && w0.gravKind) || 'normal', TK = this._txtK(), narrow = this.VW < 700;
      const w = Math.min(this.VW - 24, 600);
      // narrow screens: the HUD's floor plate sits under the score plate, so the banner goes below both
      const cy = L.top + 54 + (narrow ? 44 * (this._hudK || 1) : 0);
      g.globalAlpha = clamp(a, 0, 1);
      g.fillStyle = info.dark + 'd9'; this.rr(g, this.VW / 2 - w / 2, cy - 44, w, 104 + (TK - 1) * 40, 22); g.fill();
      g.strokeStyle = info.color; g.lineWidth = 4; g.stroke();
      this.text(g, info.floor + ' · ' + info.name + lap, this.VW / 2, cy - 20, Math.round((narrow ? 24 : 30) * Math.min(TK, 1.2)), '#ffffff');
      // the gravity line and the hint stay up for the whole count-in (visual QA P1-1)
      const gi = Math.round(24 * TK), fs1 = Math.round(16 * TK), s1 = GRAV_WORD[gk] || '';
      g.font = '900 ' + fs1 + 'px ' + FONT;
      this.drawSprite(g, 'grav_' + gk, this.VW / 2 - g.measureText(s1).width / 2 - gi - 8, cy + 14 * TK - gi / 2, gi, gi);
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
      const st = JB.debug && JB.debug.getState && JB.debug.getState();
      if (st) { g.font = '12px monospace'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(JSON.stringify(st).slice(0, 160), 10, this.VH - 10); }
    }
  }
  JB.Renderer = Renderer;
})(window.JB = window.JB || {});
