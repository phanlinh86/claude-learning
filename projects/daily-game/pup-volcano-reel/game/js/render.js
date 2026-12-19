/* PR.Renderer — side view of one floor of the Ember Lighthouse: the floor's sky, Gizmo the robot pup on the balcony,
 * the apple pool below the hatch (DESIGN §2). Internal names (taffy, jar, flake, gummy, dock) are kept from the
 * scaffold: taffy = Gizmo, jar = apple basket, flake = apple, gummy = Snippy crab, dock = balcony.
 * Layers: the sky + far layer drift slowly (pre-rendered device-pixel strips, blitted pixel-exact); the water,
 * pool bed, balcony (with the 64 px gap cut out) and the gap ends are pre-rendered ONCE per level and size into
 * one device-pixel canvas. Level changes crossfade. On top: Gizmo, the basket, the gravity gauge, the swaying line
 * and claw, apples in bubbles, little fish, crabs, apple tosses, particles, the reel meter, juicy effects and the HUD.
 * Positions are lerped with world.alpha. */
(function (PR) {
  'use strict';
  const ZONE_INFO = [
    { name: 'Lagoon Dock', color: '#ffe9a0', dark: '#1f5a7a', back: ['#7fd6f0', '#3a9ec8'], hint: 'Normal gravity. Hold to sink, let go to float!', grav: 'Gravity 1× · normal' },
    { name: 'Banana Loft', color: '#d8f59a', dark: '#2a5a3a', back: ['#b4e4cf', '#7fbf8f'], hint: 'Floaty gravity! Everything drifts slowly.', grav: 'Gravity 0.7× · floaty' },
    { name: 'Hot-Spring Terrace', color: '#ffc49a', dark: '#6a3440', back: ['#f7b3a6', '#c98580'], hint: 'Heavy gravity! Things drop fast.', grav: 'Gravity 1.3× · heavy' },
    { name: 'Starry Lookout', color: '#fff0c0', dark: '#16235a', back: ['#24346f', '#0a1234'], hint: 'Moon gravity! Super floaty and slow.', grav: 'Gravity 0.5× · moon-floaty' }
  ];
  const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const HERO = 128, HK = HERO / 160;                       // Gizmo drawn 128 px from a 160 viewBox
  const ROD = { idle: [150, 22], happy: [150, 22], oops: [150, 22], reel: [146, 14] };
  const FLAKE = 40, FLAKE_G = 44, BUBBLE = 62, HOOK = [24, 36], GUM = [64, 53], GUM_P = 80, FISH = [50, 30], JAR = 44;
  const HOOK_K = HOOK[0] / 32, HOOK_ATTACH = [16 * HOOK_K, 2 * HOOK_K], HOOK_HIT = 32 * HOOK_K;   // hook.svg: line (16,2), hit (16,32)
  const FLAKE_COL = { berry: '#ff5a5a', lime: '#a8f03c', grape: '#ffe34a', gold: '#ffd84a' };
  const PIPS = { berry: 1, lime: 2, grape: 3 };
  const GAP = 64;                                          // the hatch in the balcony (DESIGN §2)
  const GAUGE = [72, 48];                                  // gauge.svg 96×64, needle pivot (48,54)

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.world = null; this.weather = null;
      this.fx = []; this.texts = [];
      this.time = 0; this.shake = 0; this.flash = 0; this.goldFlash = 0;
      this.vis = { cur: 0, prev: 0, t: 1 };
      this.banner = null; this.landings = []; this.cheer = 0; this.current = 0; this.drift = 0; this.skyDrift = 0; this.lean = 0; this.comboPop = 0; this.comboShown = 0;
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
      const dpr = window.devicePixelRatio || 1, touch = !!(PR.Game && PR.Game.isTouch);
      let px = v.s * dpr;
      const cap = touch ? 3.2e6 : 1920 * 1080;
      if (v.VW * v.VH * px * px > cap) px = Math.sqrt(cap / (v.VW * v.VH));
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = Math.max(0.5, px);
      c.width = Math.round(v.VW * this.px); c.height = Math.round(v.VH * this.px);
      this._bg.clear();
      this._hudK = clamp(0.95 / v.s, 1, 1.7);
      this._view = v;
      const hud = document.getElementById('hud'), toast = document.getElementById('toast');
      const I = v.ins, S = v.s;
      if (hud) { hud.style.top = (v.top + (I.top + 10) * S) + 'px'; hud.style.right = (v.left + (I.right + 10) * S) + 'px'; }
      if (toast) toast.style.bottom = (v.top + (I.bottom + 40) * S) + 'px';
      if (this.weather && this.weather.resize) this.weather.resize(v.VW, v.VH);
      this._syncLayout(this.world);
      this._measureHud();
      PR.Assets.setScale(this.px);
    }
    _measureHud() {
      const hud = document.getElementById('hud'); if (!hud) return;
      const r = hud.getBoundingClientRect(), c = this.canvas.getBoundingClientRect();
      this._hudBtn = (r.width > 0 && c.width > 0) ? { l: (r.left - c.left) * this.VW / c.width, b: (r.bottom - c.top) * this.VH / c.height } : null;
    }
    toLogical(cx, cy) { const r = this.canvas.getBoundingClientRect(); return [(cx - r.left) / r.width * this.VW, (cy - r.top) / r.height * this.VH]; }
    attach(world, weather) {
      this.world = world; this.weather = weather; this.fx.length = 0; this.texts.length = 0; this.landings = []; this.cheer = 0;
      this.banner = null; this.shake = 0; this.flash = 0; this.goldFlash = 0;
      if (weather && weather.resize) weather.resize(this.VW, this.VH);
      this._syncLayout(world);
    }
    /* In portrait the whole scene (sky band, dock, water top) moves down by the top safe-area inset, so the HUD under a
     * notch never covers the basket, the combo bubbles or the balcony. */
    sceneTop() { return this.VW < this.VH ? Math.round(this.ins.top || 0) : 0; }
    _syncLayout(world) {
      const L = world && world.setLayout && world.layout, T = this.sceneTop();
      if (L && (L.width !== this.VW || L.height !== this.VH || (L.top || 0) !== T)) world.setLayout(this.VW, this.VH, T);
    }
    setLevel(i, instant) {
      i = ((i % 4) + 4) % 4;
      this.prewarm((i + 1) % 4);
      if (instant) { this.vis = { cur: i, prev: i, t: 1 }; return; }
      if (i === this.vis.cur) return;
      this.vis = { cur: i, prev: this.vis.t < 0.5 ? this.vis.prev : this.vis.cur, t: 0 };
    }
    showBanner(z) { this.banner = { s: z, t: 0, loop: this.world ? this.world.loop || 0 : 0 }; }

    // ---------------- pre-rendered scene per zone ----------------
    _custom(b) { return PR.Assets.hasCustom(PR.Assets.SLOTS[3 + b].id); }
    _bgKey(b) { return b + '|' + this.VW + 'x' + this.VH + '+' + this.sceneTop() + '|' + this.px.toFixed(3) + '|' + (PR.Assets._ver || 0) + '|' + (this._custom(b) ? 1 : 0); }
    prewarm(b) {
      const key = this._bgKey(b);
      if (this._bg.has(key) || (this._warmQ && this._warmQ.includes(b))) return;
      (this._warmQ = this._warmQ || []).push(b);
      const ric = window.requestIdleCallback || (f => setTimeout(f, 60));
      ric(() => { this._warmQ = this._warmQ.filter(x => x !== b); this.background(b); }, { timeout: 400 });
    }
    _canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
    /* {sky, low, custom}: sky = one 960-wide tile (sky+far) in device px for the drifting band; low = full-screen
     * canvas (water, lake bed, the opening in the gap, the dock with the gap cut out, the gap ends). With a custom picture: low holds it all. */
    background(b) {
      const key = this._bgKey(b);
      let bg = this._bg.get(key);
      if (bg) return bg;
      const A = PR.Assets, n = A.SEASONS[b], px = this.px, VW = this.VW, VH = this.VH, info = ZONE_INFO[b];
      const holeX = Math.round(VW / 2), cust = this._custom(b), T = this.sceneTop();
      const low = this._canvas(VW * px, VH * px), g = low.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.setTransform(px, 0, 0, px, 0, 0);
      let sky = null;
      if (cust) {
        const im = A.custom[A.SLOTS[3 + b].id], k = Math.max(VW / im.width, VH / im.height);
        g.drawImage(im, (VW - im.width * k) / 2, (VH - im.height * k) / 2, im.width * k, im.height * k);
      } else {
        // sky tile (sky + far) — drawn separately so it can drift
        const tw = Math.round(960 * px), th = Math.round(200 * px);
        sky = this._canvas(tw, th);
        const sg = sky.getContext('2d'); sg.imageSmoothingQuality = 'high';
        if (A.img[n + '_sky']) sg.drawImage(A.img[n + '_sky'], 0, 0, tw, th); else { sg.fillStyle = info.dark; sg.fillRect(0, 0, tw, th); }
        const far = A.img[n + '_far'];
        bg = { sky, far: null, low };
        if (far) { const fc = this._canvas(tw, th); fc.getContext('2d').drawImage(far, 0, 0, tw, th); bg.far = fc; }
        // water stretched from y 170 to the bottom
        const water = A.img[n + '_water'];
        if (water) g.drawImage(water, 0, 170 + T, VW, VH - 170 - T);
        else { const gr = g.createLinearGradient(0, 170 + T, 0, VH); gr.addColorStop(0, info.back[1]); gr.addColorStop(1, info.dark); g.fillStyle = gr; g.fillRect(0, 170 + T, VW, VH - 170 - T); }
        // reef: bottom-aligned, tiles, its calm centre (svg x 480) under the gap
        const reef = A.img[n + '_reef'];
        if (reef) { const off = ((holeX - 480) % 960 + 960) % 960 - 960; for (let x = off; x < VW; x += 960) g.drawImage(reef, x, VH - 320, 960, 320); }
      }
      if (cust) {
        // a busy photo: a light water tint under the balcony keeps the apples and crabs readable
        g.fillStyle = 'rgba(20,60,90,.18)'; g.fillRect(0, 190 + T, VW, VH - 190 - T);
      } else {
        // through the gap: soda water from the deck line down (so the opening reads as a way into the lake)
        const bw = g.createLinearGradient(0, 158 + T, 0, 192 + T);
        bw.addColorStop(0, info.back[0]); bw.addColorStop(1, info.back[1]);
        g.fillStyle = bw; g.fillRect(holeX - GAP / 2 - 2, 158 + T, GAP + 4, 34);
      }
      // wafer dock with the gap cut out
      const dock = A.img[n + '_dock'];
      if (dock) {
        g.save(); g.beginPath(); g.rect(0, 0, holeX - GAP / 2, VH); g.rect(holeX + GAP / 2, 0, VW, VH); g.clip();
        const off = ((holeX - 480) % 960 + 960) % 960 - 960;
        for (let x = off; x < VW; x += 960) g.drawImage(dock, x, 140 + T, 960, 80);
        g.restore();
      } else { g.fillStyle = '#e9b86a'; g.fillRect(0, 150 + T, holeX - GAP / 2, 40); g.fillRect(holeX + GAP / 2, 150 + T, VW, 40); }
      const ends = A.img.dock_gap;
      if (ends) g.drawImage(ends, holeX - 48, 140 + T, 96, 80);
      bg = bg || { sky: null, far: null, low };
      bg.custom = cust;
      this._bg.set(key, bg);
      // keep only the current, previous and next zones
      if (this._bg.size > 4) { const keep = [this.vis.cur, this.vis.prev, (this.vis.cur + 1) % 4].map(z => this._bgKey(z)); for (const k of this._bg.keys()) if (!keep.includes(k)) this._bg.delete(k); }
      return bg;
    }
    _blitTile(g, tile, off, alpha, fillTop) {
      if (!tile) return;
      const tw = tile.width, cw = this.canvas.width, y = Math.round(this.sceneTop() * this.px);
      let x = -Math.round(((off * this.px) % tw + tw) % tw);
      g.globalAlpha = alpha;
      for (; x < cw; x += tw) {
        g.drawImage(tile, x, y);
        if (fillTop && y > 0) g.drawImage(tile, 0, 0, tw, 1, x, 0, tw, y);   // the strip under the notch: the sky's top colour
      }
    }
    drawScene(g, b, alpha) {
      const bg = this.background(b);
      if (!bg) return;
      if (bg.sky) {
        // the clouds drift with the wind a little (speed only; a tile never jumps)
        this._blitTile(g, bg.sky, this.skyDrift, alpha, true);
        this._blitTile(g, bg.far, this.drift * 2, alpha);
      }
      g.globalAlpha = alpha; g.drawImage(bg.low, 0, 0); g.globalAlpha = 1;
    }

    // ---------------- events → juice ----------------
    onEvents(evts) {
      const w = this.world, L = w && w.layout, wx = this.weather;
      for (const e of evts) {
        switch (e.type) {
          case 'hook': {
            const it = e.item;
            this.ring(it.x, it.y, '#e3fbff', 0.45, 46);
            if (wx) wx.burst('bubble_s', it.x, it.y, 8, { speed: 90, life: 0.8, size: 12, up: 0.6 });
            // beside the hook, on the side away from the reel meter (never over the plate's "Reel" label)
            const side = this.reelPos(w)[0] > it.x ? -1 : 1;
            this.say(it.type === 'gold' ? 'Golden apple!' : 'Got it!', it.x + side * 40, it.y - 50, it.type === 'gold' ? '#ffe14d' : '#e3fbff', 26, side < 0 ? 'right' : 'left');
            break;
          }
          case 'reelGood': { this._reelIdle = 0;
            const hk = w.hook, [sx, sy] = this.tapWordPos(w, -30);
            if (e.perfect) { this.say('Perfect!', sx, sy, '#ffe14d', 24); this.ring(hk.x, e.y + 18, '#ffe14d', 0.4, 40); }
            else { this.say('Good!', sx, sy, '#9dffbf', 20); this.ring(hk.x, e.y + 18, '#53d88a', 0.35, 34); }
            if (wx) wx.burst('bubble_s', hk.x, hk.y + 10, e.perfect ? 7 : 4, { speed: 70, life: 0.7, size: 10, up: 0.9 });
            break;
          }
          case 'reelSlip': this._reelIdle = 0; { const [sx, sy] = this.tapWordPos(w, -20); this.say('Oops!', sx, sy, '#ff8a7a', 22); this.reelFlash = 0.3; break; }
          case 'escape':
            this.texts = this.texts.filter(t => !(t.text === 'Oops!' && t.life < 0.05));   // the slip that caused it: one message, not two
            if (e.item) this.say('It floated away!', e.item.x, e.item.y - 50, '#ffd0b0', 22);
            break;
          case 'catch': {
            const it = e.item, gold = it && it.type === 'gold';
            // the "+N" pops over the basket when the tossed apple lands in it (tossLand), not over the flight arc
            this.landings.push({ item: it, points: e.points, gold, t: 3 });
            if (wx) {
              wx.burst('drop', e.x, L.waterTop - 6, 10, { speed: 160, gravity: 500, life: 0.8, size: 12, up: 1, spread: 1.6 });
              wx.burst(gold ? 'star' : 'sparkle', e.x, L.waterTop - 30, gold ? 18 : 9, { speed: gold ? 200 : 130, gravity: 120, life: 1, size: gold ? 20 : 14 });
            }
            if (gold) { this.goldFlash = 1; this.shake = 0.18; }
            break;
          }
          case 'splash': if (wx) wx.burst('drop', e.x, e.y - 4, 6, { speed: 110, gravity: 500, life: 0.6, size: 10, up: 1, spread: 1.4 }); break;
          case 'puff': if (e.item) this.ring(e.item.x, e.item.y, '#ffb54a', 0.5, 60); break;
          case 'snap': {
            this.shake = 0.35; this.flash = 0.6;
            this.say('Snip! Boing! The line was cut', e.x, Math.max(L.waterTop + 60, e.y - 60), '#ffd36b', 24);
            if (wx) { wx.burst('puff', e.x, e.y, 8, { speed: 80, life: 0.9, size: 34 }); wx.burst('bubble_s', e.x, e.y, 12, { speed: 120, life: 0.9, size: 10, up: 0.8 }); }
            break;
          }
          case 'lineBack': this.say('+1 line', 90, this.ins.top + 120, '#ff8f8f', 22); break;
          case 'golden': this.goldHint = 2.5; break;
          case 'levelUp': {
            // a little celebration first: stars from the jar, Taffy cheers, "Level clear!" under the pill, then the banner
            this.showBanner(e.zone); this.banner.t = -0.7; this.banner.shift = true; this.cheer = 1.4;
            if (wx && L) wx.burst('star', L.holeX - 150, L.surfaceY - 30, 16, { speed: 230, gravity: 160, life: 1.1, size: 20, up: 0.8, layer: 'sky' });
            const P = this.pillRect(w), tall = this.VW < this.VH;
            if (tall) { this.say('Next floor!', this.VW * 0.72, L.waterTop + 46, '#ffe14d', 26); this.texts[this.texts.length - 1].max = 0.7; }   // portrait: gone before the banner arrives
            else this.say('Next floor!', Math.max(this.ins.left + 90, L.holeX - 210), L.surfaceY - 95, '#ffe14d', 26);   // landscape: over the basket, clear of the pill and gauge
            break;
          }
          case 'gravityShift': this.gaugePop = 1; break;
          case 'toss': this.tossSwing = 1; break;
          case 'tossLand': {
            const i = this.landings.findIndex(l => l.item === e.item), l = i >= 0 ? this.landings.splice(i, 1)[0] : null;
            this.land(l ? l.points : 0, l ? l.gold : e.appleType === 'gold');
            break;
          }
        }
      }
    }
    /* where a reel-tap word goes: beside the claw away from the meter */
    tapWordPos(w, dy) {
      const hk = w.hook;
      return [this.reelPos(w)[0] > hk.x ? hk.x - 70 : hk.x + 70, hk.y + dy];
    }
    say(text, x, y, color, size, align) {
      // a new text replaces one sitting on the same spot (no stacked, unreadable words)
      this.texts = this.texts.filter(t => !(Math.abs(t.y - y) < 30 && Math.abs(t.x - x) < 140));
      this.texts.push({ text, x, y, color, size, align: align || 'center', life: 0, max: 1.3 }); if (this.texts.length > 12) this.texts.shift();
    }
    /* an apple dropped into the basket: basket bounce, "+N", sparkles and a little leaf burst */
    land(points, gold) {
      const w = this.world; if (!w) return; const L = w.layout;
      this.jarPop = 1;
      const portrait = this.VW < this.VH, jx = L.basketX != null ? L.basketX : L.holeX - 150;
      const x = portrait && this._plateR ? Math.max(jx, this._plateR + 30) : jx;
      if (points) this.say('+' + points, x, L.surfaceY - 70, gold ? '#ffe14d' : '#ffffff', gold ? 40 : 30);
      if (this.weather) {
        this.weather.burst(gold ? 'star' : 'sparkle', jx, L.surfaceY - 30, gold ? 10 : 6, { speed: 110, gravity: 140, life: 0.7, size: gold ? 18 : 12, up: 0.8, layer: 'sky' });
        this.weather.burst('leaf', jx, L.surfaceY - 30, 3, { speed: 90, gravity: 220, life: 0.9, size: 14, up: 0.9, layer: 'sky' });
      }
    }
    ring(x, y, color, max, r1) { this.fx.push({ k: 'circle', x, y, life: 0, max, r0: 10, r1, color }); }

    update(dt) {
      this.time += dt; this.drift += dt;
      const wv = this.world && this.world.wind ? this.world.wind.value : 0;
      this.skyDrift += dt * (5 + 12 * wv);
      this.lean += (wv * 0.15 - this.lean) * (1 - Math.exp(-dt * 3));   // Gizmo stands on the balcony: only his rod leans a hair with the current
      this.gaugePop = Math.max(0, (this.gaugePop || 0) - dt * 1.2);
      this.tossSwing = Math.max(0, (this.tossSwing || 0) - dt * 3);
      const gv = this.world && this.world.gravity ? this.world.gravity.value : 1;
      this.needle = this.needle == null ? gv : this.needle + (gv - this.needle) * (1 - Math.exp(-dt * 6));
      this._reelDt = dt;
      const rl = this.world && this.world.reel; this._reelIdle = rl && rl.active && this.world.phase === 'reel' ? (this._reelIdle || 0) + dt : 0;
      if (this.world && this.world.reel && !this.world.reel.active) this._reelSide = null;
      if (this.vis.t < 1) this.vis.t = Math.min(1, this.vis.t + dt / 1.1);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.6) this.banner = null; }
      this.shake = Math.max(0, this.shake - dt);
      this.flash = Math.max(0, this.flash - dt * 2.2);
      this.goldFlash = Math.max(0, this.goldFlash - dt * 1.5);
      this.jarPop = Math.max(0, (this.jarPop || 0) - dt * 3);
      this.cheer = Math.max(0, (this.cheer || 0) - dt);
      this.current += dt * (14 + 50 * Math.abs(wv)) * (wv >= 0 ? 1 : -1);   // faint current streaks in the apple pool
      // safety: a catch whose toss never reported landing (e.g. game over mid-flight) still shows its points
      for (const l of this.landings) { l.t -= dt; if (l.t <= 0) this.land(l.points, l.gold); }
      this.landings = this.landings.filter(l => l.t > 0);
      this.goldHint = Math.max(0, (this.goldHint || 0) - dt);
      this.reelFlash = Math.max(0, (this.reelFlash || 0) - dt);
      for (const f of this.fx) f.life += dt;
      this.fx = this.fx.filter(f => f.life < f.max);
      for (const t of this.texts) { t.life += dt; t.y -= 26 * dt; }
      this.texts = this.texts.filter(t => t.life < t.max);
    }

    // ---------------- drawing ----------------
    draw(mode) {
      const g = this.ctx, w = this.world, px = this.px;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      if (!w) { g.fillStyle = '#1d3a6b'; g.fillRect(0, 0, this.canvas.width, this.canvas.height); return; }
      g.fillStyle = '#1d3a6b'; g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.drawScene(g, this.vis.cur, 1);
      if (this.vis.t < 1 && this.vis.prev !== this.vis.cur) this.drawScene(g, this.vis.prev, 1 - this.vis.t);
      let shx = 0, shy = 0;
      if (this.shake > 0) { const m = this.shake * 10; shx = (Math.random() - 0.5) * m; shy = (Math.random() - 0.5) * m; }
      g.setTransform(px, 0, 0, px, shx * px, shy * px);
      const amb = this.weather && this.weather.ambient;
      const al = clamp(w.alpha == null ? 1 : w.alpha, 0, 1);
      this.drawParticles(g, 'sky');
      this.drawParticles(g, 'back');
      if (amb && amb.tint) { g.fillStyle = amb.tint; g.fillRect(0, w.layout.waterTop, this.VW, this.VH - w.layout.waterTop); }   // water light only; items stay bright
      this.drawCurrent(g, w);
      this.drawItems(g, w, al, false);
      // the title screen's logo and icon sit over the balcony: no second Gizmo, basket or gauge under them
      const title = mode === 'title';
      if (!title) {
        this.drawJar(g, w);
        this.drawGauge(g, w);
        this.drawLineAndHook(g, w, al);
        this.drawTaffy(g, w);
        this.drawItems(g, w, al, true);     // the hooked apple above the line
        this.drawTosses(g, w, al);          // tossed apples fly over Gizmo's shoulder into the basket
      }
      this.drawParticles(g, 'front');
      this.drawFx(g);
      g.setTransform(px, 0, 0, px, 0, 0);
      if (this.flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (this.flash * 0.35) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (this.goldFlash > 0) { g.fillStyle = 'rgba(255,220,90,' + (this.goldFlash * 0.22) + ')'; g.fillRect(0, 0, this.VW, this.VH); }
      if (w.reel && w.reel.active && mode !== 'title') {
        this.drawReel(g, w);
        // a little one who never taps: after 6 s a pulsing "Tap, tap!" under the meter
        if ((this._reelIdle || 0) > 6) { const [rx, ry, R] = this.reelPos(w), k = 1 + 0.12 * Math.sin(this.time * 8); g.globalAlpha = clamp((this._reelIdle - 6) * 2, 0, 1);
          this.text(g, PR.Game && PR.Game.isTouch ? 'Tap, tap!' : 'Tap SPACE!', rx, Math.min(this.VH - this.ins.bottom - 18, ry + R + 30), Math.round(22 * k), '#ffe14d'); g.globalAlpha = 1; }
      }
      if (mode !== 'title') { this.drawHint(g, w); this.drawHud(g, w); this.drawBanner(g); }
      if (mode !== 'title') this.drawTexts(g);
      if (this.debug) this.drawDebug(g, w);
    }

    /* A few faint current streaks in the apple pool, sliding with the gentle current (all floors). */
    drawCurrent(g, w) {
      const a = 0.55;
      const L = w.layout, H = L.floorY - L.waterTop, VW = this.VW;
      g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineWidth = 2.2;
      for (let i = 0; i < 5; i++) {
        const y = L.waterTop + H * (0.12 + i * 0.19), len = 110 + (i % 3) * 50, sp = 0.6 + (i % 3) * 0.25;
        const span = VW + len + 80, x = ((this.current * sp + i * 237) % span + span) % span - len - 40;
        g.globalAlpha = a * 0.25;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 1; k <= 6; k++) g.lineTo(x + len * k / 6, y + Math.sin(this.time * 1.4 + i + k * 0.9) * 2.5);
        g.stroke();
      }
      g.globalAlpha = 1; g.lineCap = 'butt';
    }
    spr(key, w, h) { return PR.Assets.sprite(key, w, h); }
    drawSprite(g, key, x, y, w, h) { const c = this.spr(key, w, h); if (c) g.drawImage(c, x, y, w, h); return !!c; }
    /* a sprite centred on (x,y), optionally flipped / rotated / squashed */
    drawC(g, key, x, y, w, h, flip, rot, sx, sy) {
      const c = this.spr(key, w, h); if (!c) return false;
      if (!flip && !rot && !sx && !sy) { g.drawImage(c, x - w / 2, y - h / 2, w, h); return true; }
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale((flip ? -1 : 1) * (sx || 1), sy || 1);
      g.drawImage(c, -w / 2, -h / 2, w, h); g.restore(); return true;
    }
    custom(slot, bw, bh) { const A = PR.Assets; if (!A.hasCustom(slot)) return null; const [w, h] = A.fit(slot, bw, bh); return { key: 'custom:' + slot, w, h }; }

    drawParticles(g, layer) {
      const P = this.weather && this.weather.particles; if (!P) return;
      for (const p of P) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        g.globalAlpha = clamp(p.alpha, 0, 1);
        const q = p.size <= 8 ? 8 : p.size <= 16 ? 16 : p.size <= 32 ? 32 : 64, c = this.spr('p_' + p.sprite, q, q);   // 4 cached sizes per sprite
        if (!c) { g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(p.x, p.y, p.size / 4, 0, TAU); g.fill(); continue; }
        if (p.glow) g.globalCompositeOperation = 'lighter';
        const sy = p.sx || 1, fl = p.flipX ? -1 : 1;   // rings: size wide × size·sx tall (flat ripples)
        if (!p.rot && fl === 1 && sy === 1) g.drawImage(c, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        else {
          g.save(); g.translate(p.x, p.y); if (p.rot) g.rotate(p.rot); if (fl !== 1) g.scale(-1, 1);
          g.drawImage(c, -p.size / 2, -p.size * sy / 2, p.size, p.size * sy); g.restore();
        }
        if (p.glow) g.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = 1;
    }

    // ---------------- Gizmo, basket, gravity gauge, line, claw, tosses ----------------
    heroBox(w) { const L = w.layout; return { x: L.holeX - 4 - ROD.idle[0] * HK, y: L.surfaceY - 150 * HK - this.hover() }; }
    /* Gizmo stands on the balcony: his happy hop comes from the world (taffy.hop, gravity-dependent), lerped */
    hover() {
      const t = this.world && this.world.taffy; if (!t || t.hop == null) return 0;
      const al = clamp(this.world.alpha == null ? 1 : this.world.alpha, 0, 1);
      return Math.max(0, lerp(t.prevHop == null ? t.hop : t.prevHop, t.hop, al));
    }
    /* Taffy leans a little behind the wind (a skew around the seat): + = top pushed right */
    leanK() { return clamp(this.lean, -1, 1) * 0.035; }
    rodTip(w) {
      const b = this.heroBox(w), a = w.taffy && w.taffy.anim || 'idle', r = ROD[a] || ROD.idle, tug = w.reel ? w.reel.tug || 0 : 0;
      const L = w.layout, lk = this.leanK();
      if (PR.Assets.hasCustom('hero')) return [L.holeX - 2 + lk * 100, L.surfaceY - 100 - this.hover() + tug * 6];
      const ty = b.y + r[1] * HK + tug * 7;
      // the rod tip flexes downwind a bit more than the body leans
      return [b.x + r[0] * HK - lk * (ty - L.surfaceY) * 1.6, ty];
    }
    drawTaffy(g, w) {
      const L = w.layout, b = this.heroBox(w), ch = this.cheer || 0;
      const a = ch > 0 ? 'happy' : (w.taffy && w.taffy.anim) || 'idle', t = ch > 0 ? (1.4 - ch) % 0.5 : w.taffy ? w.taffy.t : 0;   // level clear: two happy hops
      const breathe = Math.sin(this.time * 2.2) * 0.012, hop = a === 'happy' ? Math.max(0, Math.sin(Math.min(t, 0.5) / 0.5 * Math.PI)) * 8 : 0;
      const lk = this.leanK() + Math.sin(this.time * 7.3) * 0.004 * Math.abs(this.lean);   // a little flutter in strong wind
      const cu = this.custom('hero', 112, 112);
      if (cu) {
        // custom hero: sits left of the gap, bobs and squashes; we draw the rod ourselves
        const cx = L.holeX - 70, by = L.surfaceY + 2 - this.hover() - hop, sq = 1 + breathe * 2 + (a === 'reel' ? Math.sin(this.time * 18) * 0.03 : 0);
        g.save(); g.translate(cx, by); g.transform(1, 0, -lk, 1, 0, 0); g.scale(1 / sq, sq);
        g.drawImage(this.spr(cu.key, cu.w, cu.h), -cu.w / 2, -cu.h, cu.w, cu.h); g.restore();
        const tip = this.rodTip(w);
        g.strokeStyle = '#c98a4a'; g.lineWidth = 5; g.lineCap = 'round';   // the fishing rod
        g.beginPath(); g.moveTo(cx + 18, by - cu.h * 0.45); g.lineTo(tip[0], tip[1]); g.stroke();
        g.strokeStyle = '#8a5a2b'; g.lineWidth = 1.5; g.stroke();
        return;
      }
      const sqz = (w.taffy && w.taffy.squash) || 0, key = 'taffy_' + a, sy = 1 + breathe - sqz * 0.14;
      const c = this.spr(key, HERO, HERO) || this.spr('taffy_idle', HERO, HERO);
      if (!c) return;
      g.save(); g.translate(b.x + 72 * HK, L.surfaceY - this.hover() - hop); g.transform(1, 0, -lk, 1, 0, 0); g.scale(1 / sy, sy);
      g.drawImage(c, -72 * HK, -150 * HK, HERO, HERO); g.restore();
      // a soft shadow on the balcony, smaller and fainter while he hops
      g.globalAlpha = Math.max(0.05, 0.2 - this.hover() * 0.004); g.fillStyle = '#10243a';
      g.beginPath(); g.ellipse(b.x + 72 * HK, L.surfaceY + 2, 44, 5, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
    drawJar(g, w) {
      const L = w.layout, x = L.basketX != null ? L.basketX : L.holeX - 150, p = this.jarPop || 0, s = 1 + p * 0.18;
      g.save(); g.translate(x, L.surfaceY + 1); g.scale(1 / (1 + p * 0.1), s);
      this.drawSprite(g, 'jar', -JAR / 2, -JAR * 62 / 64, JAR, JAR); g.restore();
      // apple counter on the balcony front under the basket
      if (w.totalFlakes > 0) this.text(g, String(w.totalFlakes), x, L.surfaceY + 17, 15, '#ffffff', 'center', 'rgba(110,50,30,.85)');
    }
    /* The combo widget sits on the balcony right of the hatch (kept clear of the HUD pill and buttons; inside the screen in
     * portrait). Returns [poleX, poleBottomY]. */
    sockPos(w) {
      const L = w.layout;
      const x = Math.min(L.holeX + 150, this.VW - this.ins.right - 86 * this.sockScale());
      return [Math.round(x), L.surfaceY];
    }
    /* drawn bigger in landscape (there is room in the sky under the level pill); 72×48 in portrait */
    sockScale() { return this.VW < this.VH ? 1.15 : this.VW < 800 ? 1 : 1.3; }
    /* Gravity gauge on the balcony right of the hatch: a dial from feather (0.3×) to rock (1.5×). The needle eases to
     * world.gravity.value (it already blends over 2.5 s), wobbles a little when a shift starts, and the plate glows. */
    /* portrait: the gauge is mounted lower, on the balcony front, so the one-line level pill fits above it under the buttons */
    comboPos(w) { const [x, y] = this.sockPos(w), SC = this.sockScale(); return [x, y - 22 * SC + (this.VW < this.VH ? 24 : 0)]; }
    drawGauge(g, w) {
      const SC = this.sockScale(), [cx, cy] = this.comboPos(w), gw = GAUGE[0] * SC, gh = GAUGE[1] * SC, K = gw / 96;
      const v = this.needle == null ? 1 : this.needle, pop = this.gaugePop || 0;
      const x0 = cx - gw / 2, y0 = cy - gh / 2 - 6 * SC;
      if (pop > 0) {
        const gr = g.createRadialGradient(cx, cy, 4, cx, cy, gw * 0.8);
        gr.addColorStop(0, 'rgba(255,240,170,' + (0.6 * pop) + ')'); gr.addColorStop(1, 'rgba(255,240,170,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, gw * 0.8, 0, TAU); g.fill();
      }
      if (!this.drawSprite(g, 'gauge', x0, y0, gw, gh)) { g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(cx, y0 + 54 * K, 40 * K, Math.PI, TAU); g.fill(); }
      const px = x0 + 48 * K, py = y0 + 54 * K, wob = pop > 0 ? Math.sin(this.time * 18) * 0.08 * pop : 0;
      const ang = Math.PI * (1 - clamp((v - 0.3) / 1.2, 0, 1)) + wob, len = 34 * K;
      g.strokeStyle = '#c0392b'; g.lineWidth = 3.2 * K; g.lineCap = 'round';
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(ang) * len, py - Math.sin(ang) * len); g.stroke(); g.lineCap = 'butt';
      g.fillStyle = '#7a4a1a'; g.beginPath(); g.arc(px, py, 4 * K, 0, TAU); g.fill();
      // value label under the dial, on a small plate
      const lbl = (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '') + '× gravity', fs = Math.round(12 * SC * (this.VW < this.VH ? 1.3 : 1));
      g.font = '900 ' + fs + 'px ' + FONT; const tw = g.measureText(lbl).width;
      g.fillStyle = 'rgba(16,34,70,.78)'; this.rr(g, cx - tw / 2 - 7, y0 + gh + 1, tw + 14, fs + 6, (fs + 6) / 2); g.fill();
      this.text(g, lbl, cx, y0 + gh + 1 + (fs + 6) / 2, fs, '#fff3c4');
    }
    /* Apples Gizmo tossed: real ballistic arcs from the world (gravity = 900·g), spinning, shrinking a touch into the basket */
    drawTosses(g, w, al) {
      const T = w.tosses; if (!T || !T.length) return;
      const IK = (w.layout && w.layout.itemK) || 1;
      for (const ts of T) {
        const x = lerp(ts.prevX == null ? ts.x : ts.prevX, ts.x, al), y = lerp(ts.prevY == null ? ts.y : ts.prevY, ts.y, al);
        const k = ts.T ? clamp(ts.t / ts.T, 0, 1) : 0;
        const s = (ts.type === 'gold' ? FLAKE_G : FLAKE) * IK * (1 - 0.25 * k), cu = this.custom('flake', s, s);
        if (cu) this.drawC(g, cu.key, x, y, cu.w, cu.h, false, ts.rot || 0);
        else if (!this.drawC(g, this.flakeKey(ts.type), x, y, s, s, false, ts.rot || 0)) { g.fillStyle = FLAKE_COL[ts.type] || '#f44'; g.beginPath(); g.arc(x, y, s / 2.4, 0, TAU); g.fill(); }
      }
    }
    hookPos(w, al) { const h = w.hook; return [lerp(h.prevX == null ? h.x : h.prevX, h.x, al), lerp(h.prevY == null ? h.y : h.prevY, h.y, al)]; }
    /* The line: rod tip → through the dock gap → the bobber. Above the water it is a gently bowed curve pushed
     * downwind; under water it bows downwind with depth (the current drags it) and is tighter while reeling. */
    drawLineAndHook(g, w, al) {
      const hk = w.hook; if (!hk) return;
      const L = w.layout, tip = this.rodTip(w), [hx, hy] = this.hookPos(w, al);
      const v = w.wind ? clamp(w.wind.value || 0, -1, 1) : 0;
      if (hk.lost) {   // snapped: a curly loose end dangles from the rod, blown by the wind
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(tip[0], tip[1]);
        for (let i = 1; i <= 18; i++) g.lineTo(tip[0] + Math.sin(i * 1.4 + this.time * 3) * 5 + v * i * 0.9, tip[1] + i * 3);
        g.stroke();
        // the cut bobber sinks and fades in the water with a short wavy bit of line
        const fa = clamp((w._snapT || 0) / 1.0, 0, 1);
        if (fa > 0.02 && hy > L.waterTop) {
          g.globalAlpha = fa; g.beginPath(); g.moveTo(hx, hy - 70);
          for (let i = 1; i <= 8; i++) g.lineTo(hx + Math.sin(i * 1.3 + this.time * 4) * 4, hy - 70 + i * 5);
          g.stroke();
          const hc = this.spr('hook', HOOK[0], HOOK[1]);
          if (hc) { g.save(); g.translate(hx, hy - 30); g.rotate(hk.tilt || 0.3); g.drawImage(hc, -HOOK_ATTACH[0], -HOOK_ATTACH[1], HOOK[0], HOOK[1]); g.restore(); }
          g.globalAlpha = 1;
        }
        return;
      }
      // line attach point on the bobber (the hook is drawn rotated by tilt around it)
      const ax = hx, ay = hy - (HOOK_HIT - HOOK_ATTACH[1]);
      const reel = w.reel && w.reel.active, tense = reel || hk.holding ? 1 : clamp(1 - Math.abs(hk.vy || 0) / 200, 0, 1) * 0.4 + 0.6;
      const sag = (1 - tense) * 18 + Math.sin(this.time * 1.7) * 1.5;
      const flutter = Math.sin(this.time * 9.5) * 1.4 * Math.abs(v);
      g.strokeStyle = 'rgba(250,250,255,.92)'; g.lineWidth = 1.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(tip[0], tip[1]);
      if (ay <= L.waterTop + 2) {
        // bobber above or at the surface (dropping in / hanging after a catch): one soft curve
        g.quadraticCurveTo((tip[0] + ax) / 2 + v * 10 + sag * 0.3 + flutter, (tip[1] + ay) / 2, ax, ay);
      } else {
        const depth = clamp((ay - L.waterTop) / Math.max(1, L.maxHookY - L.waterTop), 0, 1);
        // where the line enters the water: inside the dock gap, nudged by the wind and toward the swayed bobber
        const ex = clamp(lerp(tip[0], ax, 0.18) + v * 5, L.holeX - GAP / 2 + 6, L.holeX + GAP / 2 - 6), ey = L.waterTop;
        // air part: bowed downwind
        g.quadraticCurveTo((tip[0] + ex) / 2 + v * (reel ? 4 : 9) + flutter, (tip[1] + ey) / 2, ex, ey);
        // water part: leaves the surface nearly straight down, then the current drags it toward the bobber
        const bow = v * (reel ? 6 : 16) * (0.4 + depth) + sag * 0.5;
        g.quadraticCurveTo(lerp(ex, ax, 0.15) + bow, lerp(ey, ay, 0.6), ax, ay);
      }
      g.stroke(); g.lineCap = 'butt';
      // bobber + hook sprite rotated around the attach point
      const c = this.spr('hook', HOOK[0], HOOK[1]);
      g.save(); g.translate(ax, ay); g.rotate(hk.tilt || 0);
      if (c) g.drawImage(c, -HOOK_ATTACH[0], -HOOK_ATTACH[1], HOOK[0], HOOK[1]);
      else { g.fillStyle = '#ff6fa8'; g.beginPath(); g.arc(0, 8, 6, 0, TAU); g.fill(); }
      g.restore();
    }

    // ---------------- swimmers ----------------
    flakeKey(type) { return 'flake_' + type; }
    /* A apple: coloured glow ring (values stay readable on any water and with a custom picture), a slow
     * spin, a twinkle when golden, and the soda bubble around it while it drifts. */
    drawFlake(g, type, x, y, scale, bubble, alpha, spin, pips) {
      const A0 = alpha == null ? 1 : alpha, glow = this.weather && this.weather.ambient ? this.weather.ambient.glow : 0, gold = type === 'gold';
      const s = (gold ? FLAKE_G : FLAKE) * scale, cu = this.custom('flake', s, s), col = FLAKE_COL[type] || '#fff';
      const r = s * (bubble ? 0.86 : 0.8), gr = g.createRadialGradient(x, y, s * 0.18, x, y, r);
      const ga = gold ? 0.6 + 0.25 * Math.sin(this.time * 6) : 0.34 + glow * 0.45 + (cu ? 0.15 : 0);
      gr.addColorStop(0, col); gr.addColorStop(0.5, col); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = A0 * Math.min(1, ga); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      // a solid ring in the value colour: survives a busy custom photo and bright water
      const rr = FLAKE * scale * 0.62;
      g.globalAlpha = A0 * 0.9; g.strokeStyle = col; g.lineWidth = 2.5 * scale; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.stroke();
      g.globalAlpha = A0;
      if (cu) {
        g.globalAlpha = A0 * 0.25; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, Math.max(cu.w, cu.h) * 0.55, 0, TAU); g.fill(); g.globalAlpha = A0;
        g.drawImage(this.spr(cu.key, cu.w, cu.h), x - cu.w / 2, y - cu.h / 2, cu.w, cu.h);
      }
      else if (!this.drawC(g, this.flakeKey(type), x, y, s, s, false, spin || 0)) { g.fillStyle = col; g.beginPath(); g.arc(x, y, s / 2.4, 0, TAU); g.fill(); }
      if (gold) {   // twinkle
        const k = (this.time * 1.3) % 1;
        g.globalAlpha = A0 * (1 - k);
        this.drawC(g, 'p_sparkle', x + s * 0.32, y - s * 0.3, 14 + 6 * k, 14 + 6 * k);
      }
      if (bubble) {
        g.globalAlpha = A0 * 0.95;
        const wob = Math.sin(this.time * 3.1 + x * 0.05) * 0.03;   // soft soda-bubble wobble
        this.drawC(g, 'bubble', x, y, BUBBLE * scale, BUBBLE * scale, false, 0, 1 + wob, 1 - wob);
      }
      if (pips) { g.globalAlpha = A0; this.drawPips(g, type, x, y + FLAKE * scale * 0.72, scale); }
      g.globalAlpha = 1;
    }
    /* value pips under a apple (a second cue beside colour): berry 1, lime 2, grape 3 dots; gold a 4-point star */
    drawPips(g, type, x, y, scale) {
      g.lineWidth = 1.6 * scale; g.strokeStyle = '#16305a';
      if (type === 'gold') {
        const R = 8 * scale, q = 2.8 * scale;
        g.fillStyle = '#fff3a8'; g.beginPath();
        for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? q : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        g.closePath(); g.fill(); g.stroke(); return;
      }
      const n = PIPS[type] || 0, d = 11 * scale;
      g.fillStyle = '#ffffff';
      for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x + (i - (n - 1) / 2) * d, y, 4.6 * scale, 0, TAU); g.fill(); g.stroke(); }
    }
    drawItems(g, w, al, top) {
      const IK = (w.layout && w.layout.itemK) || 1;   // portrait: items 15% bigger (matches the world's hit radii)
      for (const it of w.items) {
        const hooked = it.state === 'hooked' || it.state === 'caught';
        if (hooked !== top) continue;
        const x = lerp(it.prevX == null ? it.x : it.prevX, it.x, al), y = lerp(it.prevY == null ? it.y : it.prevY, it.y, al);
        const left = (it.vx || 0) < 0;
        if (it.kind === 'flake') {
          const spin = Math.sin(this.time * 0.9 + it.id * 1.7) * 0.35;
          if (it.state === 'caught') { const k = clamp(it.t / 0.75, 0, 1); this.drawFlake(g, it.type, x, y, IK * (1 - clamp((k - 0.6) / 0.4, 0, 1) * 0.45), false, 1, k * TAU); }
          else if (it.state === 'hooked') this.drawFlake(g, it.type, x, y, IK, false, 1, Math.sin(this.time * 6) * 0.25, true);
          else if (it.state === 'escape') this.drawFlake(g, it.type, x, y, IK, true, clamp((3 - it.t) / 0.8, 0, 1), spin, true);
          else this.drawFlake(g, it.type, x, y + Math.sin(this.time * 2 + it.id) * 1.5, IK, true, 1, spin, true);
        } else if (it.kind === 'fish') {
          const wig = Math.sin(this.time * 9 + it.id) * 0.06;
          g.globalAlpha = 0.95;
          this.drawC(g, 'fish_' + (it.type === 'b' ? 'b' : 'a'), x, y, FISH[0], FISH[1], left, wig * (left ? -1 : 1), 1 - Math.abs(wig));
          g.globalAlpha = 1;
        } else if (it.kind === 'gummy') {
          const cu = this.custom('gummy', GUM[0] * IK, GUM[1] * IK);
          let a = 1;
          if (it.state === 'puffed' && it.t > 5) a = clamp((7 - it.t) / 2, 0, 1);
          if (it.leaving || it.state === 'leave') a = Math.min(a, 0.85);
          g.globalAlpha = a;
          const pf = it.state === 'puffed' ? (it.puff == null ? 1 : it.puff) : 0;
          if (cu) {
            const s = 1 + pf * 0.45, wob = pf > 0 ? Math.sin(this.time * 10) * 0.05 : 0;
            // a custom crab picture keeps the violet hazard ring
            g.strokeStyle = '#a274e8'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, Math.max(cu.w, cu.h) * s * 0.5 + 3, 0, TAU); g.stroke();
            this.drawC(g, cu.key, x, y, cu.w * s, cu.h * s, left, wob, 1, 1);
          } else if (pf > 0.35) {
            const s = GUM_P * IK * (0.8 + 0.2 * pf) * (1 + Math.sin(this.time * 8) * 0.02);
            this.drawC(g, 'gummy_puffed', x, y, s, s, left, it.rot != null ? it.rot : Math.sin(this.time * 2.3 + it.id) * 0.12);
          } else {
            // jelly swim: squash and stretch along the body
            const sw = Math.sin(this.time * 6 + it.id), q = 1 + sw * 0.035;
            this.drawC(g, 'gummy', x, y, GUM[0] * IK, GUM[1] * IK, left, sw * 0.04, q * (1 + pf * 0.3), (1 / q) * (1 + pf * 0.3));
          }
          g.globalAlpha = 1;
        }
      }
    }

    // ---------------- reel meter ----------------
    /* The reel meter sits beside the (wind-swayed) hook: right of it, or mirrored left when it would leave the
     * screen. Its x eases after the hook so it never jitters; it keeps its side unless it really has to switch. */
    reelPos(w) {
      const L = w.layout, hy = w.hook.y, R = 64, off = 140, hx = w.hook.x;
      const fitsR = hx + off + R + 16 <= this.VW - this.ins.right - 6, fitsL = hx - off - R - 16 >= this.ins.left + 6;
      if (this._reelSide == null || !(this._reelSide > 0 ? fitsR : fitsL)) this._reelSide = fitsR || !fitsL ? 1 : -1;
      const want = hx + this._reelSide * off;
      if (this._reelX == null || !w.reel.active) this._reelX = want;
      else this._reelX += (want - this._reelX) * Math.min(1, (this._reelDt || 0.016) * 6);
      const cx = clamp(this._reelX, R + 22 + this.ins.left, this.VW - this.ins.right - R - 22);
      const cy = clamp(hy + 20, L.waterTop + R + 50, this.VH - this.ins.bottom - 46);
      return [cx, cy, R];
    }
    drawReel(g, w) {
      const r = w.reel, [cx, cy, R] = this.reelPos(w);
      const a0 = Math.PI * 1.08, a1 = Math.PI * 1.92, ang = u => lerp(a0, a1, clamp(u, 0, 1));
      // plate
      const rf = this.reelFlash || 0, nx = rf > 0 ? Math.sin(rf * 60) * 3 : 0;
      g.fillStyle = rf > 0 ? 'rgba(150,40,50,.8)' : 'rgba(12,28,60,.72)'; this.rr(g, cx - R - 16 + nx, cy - R - 42, 2 * R + 32, R + 86, 22); g.fill();
      g.strokeStyle = 'rgba(227,251,255,.55)'; g.lineWidth = 2; g.stroke();
      g.lineCap = 'round';
      g.lineWidth = 16; g.strokeStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
      const z0 = r.zone - r.width / 2, z1 = r.zone + r.width / 2;
      g.strokeStyle = '#53d88a'; g.beginPath(); g.arc(cx, cy, R, ang(z0), ang(z1)); g.stroke();
      const p0 = r.zone - r.perfect / 2, p1 = r.zone + r.perfect / 2;
      // Perfect: wider than the green band, with white ticks at its ends (tells it apart without colour)
      g.lineCap = 'butt'; g.lineWidth = 22; g.strokeStyle = '#ffd84a'; g.beginPath(); g.arc(cx, cy, R, ang(p0), ang(p1)); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 2;
      for (const u of [p0, p1]) { const a = ang(u); g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 11), cy + Math.sin(a) * (R - 11)); g.lineTo(cx + Math.cos(a) * (R + 11), cy + Math.sin(a) * (R + 11)); g.stroke(); }
      // needle
      const na = ang(r.needle), inZone = Math.abs(r.needle - r.zone) <= r.width / 2;
      g.strokeStyle = inZone ? '#ffffff' : '#ffb3a0'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(na) * (R + 12), cy + Math.sin(na) * (R + 12)); g.stroke(); g.lineCap = 'butt';
      g.fillStyle = '#e5383b'; g.beginPath(); g.arc(cx, cy, 9 + (r.tug || 0) * 4, 0, TAU); g.fill();
      g.strokeStyle = '#fff3e0'; g.lineWidth = 3; g.stroke();
      // taps left (dots) and slips left (bubbles)
      const steps = r.steps || 0, show = Math.min(steps, 8);
      for (let i = 0; i < show; i++) { g.fillStyle = '#e3fbff'; g.beginPath(); g.arc(cx - (show - 1) * 7 + i * 14, cy + 22, 5, 0, TAU); g.fill(); }
      for (let i = 0; i < (r.maxSlips || 3); i++) {
        g.fillStyle = i < (r.slips || 0) ? 'rgba(255,140,120,.95)' : 'rgba(255,255,255,.28)';
        g.beginPath(); g.arc(cx - 14 + i * 14, cy + 36, 5, 0, TAU); g.fill();
      }
      const pulse = inZone ? 1 + 0.08 * Math.sin(this.time * 20) : 1;
      this.text(g, inZone ? 'TAP!' : 'Reel', cx, cy - R - 24, Math.round(17 * pulse), inZone ? '#9dffbf' : '#e3fbff');
    }

    // ---------------- fx, text, HUD ----------------
    drawFx(g) {
      for (const f of this.fx) {
        const k = f.life / f.max, a = 1 - k;
        if (f.k === 'circle') { g.globalAlpha = a; g.strokeStyle = f.color; g.lineWidth = 3 * a + 1; g.beginPath(); g.arc(f.x, f.y, lerp(f.r0, f.r1, Math.sqrt(k)), 0, TAU); g.stroke(); }
      }
      g.globalAlpha = 1;
    }
    text(g, s, x, y, size, color, align, stroke) {
      g.font = '900 ' + size + 'px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = Math.max(3, size * 0.16); g.strokeStyle = stroke || 'rgba(16,30,60,.85)';
      g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
    }
    drawTexts(g) {
      for (const t of this.texts) {
        const k = t.life / t.max, a = k > 0.7 ? (1 - k) / 0.3 : 1, sc = t.life < 0.18 ? easeOutBack(t.life / 0.18) : 1;
        g.globalAlpha = clamp(a, 0, 1);
        g.font = '900 ' + t.size + 'px ' + FONT;
        const tw = g.measureText(t.text).width, al = t.align || 'center';
        const x = al === 'left' ? clamp(t.x, 8, this.VW - tw - 8) : al === 'right' ? clamp(t.x, tw + 8, this.VW - 8) : clamp(t.x, tw / 2 + 8, this.VW - tw / 2 - 8);
        this.text(g, t.text, x, t.y, Math.max(1, Math.round(t.size * sc)), t.color, al);
      }
      g.globalAlpha = 1;
    }
    drawHint(g, w) {
      // first floor: a pulsing "hold to sink" chip next to the claw until the player grabs the first apple
      if (w.level === 0 && w.stats && w.stats.hooks === 0 && w.phase === 'roam' && !(PR.Game && PR.Game.bot)) {
        const [hx, hy] = this.hookPos(w, 1), a = 0.9 + 0.1 * Math.sin(this.time * 5);
        const touch = PR.Game && PR.Game.isTouch, msg = touch ? 'Hold = sink · let go = float' : 'Hold SPACE = sink · let go = float';
        const fs = Math.round(17 * Math.min(this._hudK || 1, 1.4));
        g.font = '900 ' + fs + 'px ' + FONT; const tw = g.measureText(msg).width;
        // beside the claw (never on the apple under it): right of it when it fits, else left; fades when an apple is near
        const roomR = this.VW - this.ins.right - (hx + 34 + tw + 24), roomL = hx - 34 - tw - 24 - this.ins.left;
        let cx = roomR >= 0 ? hx + 34 + tw / 2 + 12 : roomL >= 0 ? hx - 34 - tw / 2 - 12 : hx;
        let ty = clamp(hy, w.layout.waterTop + 30, this.VH - 40);
        if (roomR < 0 && roomL < 0) ty = hy > this.VH - 110 ? hy - 56 : Math.min(this.VH - 40, Math.max(w.layout.waterTop + 40, hy + 56));   // narrow: above / below
        const near = w.items.some(it => it.kind === 'flake' && it.state === 'swim' && Math.abs(it.x - cx) < tw / 2 + 40 && Math.abs(it.y - ty) < 50);
        // narrow screens: the start banner sits in the water; show only the arrow until it is gone
        const bannerUp = this.banner && this.banner.t >= 0 && this.banner.t < 2.6 && !(w.layout.holeX - 150 >= 300);
        g.globalAlpha = near ? 0.3 : a;
        if (!bannerUp) { g.fillStyle = 'rgba(16,34,70,.62)'; this.rr(g, cx - tw / 2 - 12, ty - fs * 0.8, tw + 24, fs * 1.6, fs * 0.8); g.fill();
          this.text(g, msg, cx, ty, fs, '#ffffff'); }
        g.globalAlpha = a;
        // arrow under the hook
        const ay = hy + 24 + Math.sin(this.time * 5) * 4;
        g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(hx - 7, ay); g.lineTo(hx + 7, ay); g.lineTo(hx, ay + 10); g.closePath(); g.fill();
        g.globalAlpha = 1;
      }
      if (this.goldHint > 0 && w.phase === 'roam') {
        const fl = w.items.find(it => it.type === 'gold' && it.state === 'swim');
        if (fl) { g.globalAlpha = clamp(this.goldHint, 0, 1); this.text(g, '★ Golden apple! ★', clamp(fl.x, 130, this.VW - 130), fl.y - 46, 18, '#ffe14d'); g.globalAlpha = 1; }
      }
    }
    /* HUD: score + lines plate (top-left) and the level pill with apple progress (right of the gap at the top in
     * landscape, below the buttons in portrait). The windsock stands on the dock under it (drawWindsock). */
    drawHud(g, w) {
      const I = this.ins, L = w.layout, portrait = this.VW < this.VH;
      const K = portrait ? Math.min(this._hudK || 1, 1.1) : (this._hudK || 1);
      const x0 = I.left + 12, y0 = I.top + 10;
      const ss = Math.round(26 * K), ic = Math.round(26 * K);
      const plateW = Math.round(Math.max(3 * (ic + 4) + 16, 120 * K)), plateH = Math.round(76 * K);
      g.fillStyle = 'rgba(16,34,70,.72)'; this.rr(g, x0 - 4, y0 - 4, plateW, plateH, 12); g.fill();
      this._plateR = x0 - 4 + plateW;
      this.text(g, String(w.score || 0), x0 + 6, y0 + ss * 0.55, ss, '#ffffff', 'left');
      const ly = y0 + ss + 18 * K;
      for (let i = 0; i < (w.maxLines || 3); i++) {
        g.globalAlpha = i < w.lines ? 1 : 0.25;
        if (!this.drawSprite(g, 'spool', x0 + 4 + i * (ic + 4), ly - ic / 2, ic, ic)) { g.fillStyle = '#e5383b'; g.beginPath(); g.arc(x0 + 16 + i * (ic + 4), ly, ic / 3, 0, TAU); g.fill(); }
      }
      g.globalAlpha = 1;
      // level name + apple progress
      const P = this.pillRect(w), info = ZONE_INFO[(w.zone || 0) % 4], name = info.name + (w.loop ? ' ' + (w.loop + 1) : '');
      if (!P) return;
      const n = w.flakesNeeded || 8, got = Math.min(n, w.flakesInZone || 0), PK = P.K;
      g.fillStyle = 'rgba(16,34,70,.78)'; this.rr(g, P.x, P.y, P.w, P.h, 12); g.fill();
      const dot = (gx, gy, d, i) => {
        if (i < got) this.drawC(g, 'flake_berry', gx, gy, Math.min(15 * PK, d * 0.95), Math.min(15 * PK, d * 0.95));
        else { g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(gx, gy, Math.min(5 * PK, d * 0.32), 0, TAU); g.fill(); g.strokeStyle = 'rgba(16,34,70,.5)'; g.lineWidth = 1.5; g.stroke(); }
      };
      if (P.row) {   // compact: name on the left, the apple dots on the right, one line
        g.font = '900 ' + Math.round(16 * PK) + 'px ' + FONT;
        const nw = Math.min(g.measureText(name).width, P.w * 0.46), fs = Math.round(16 * PK * Math.min(1, nw / Math.max(1, g.measureText(name).width)));
        this.text(g, name, P.x + 10, P.y + P.h / 2, fs, '#ffffff', 'left');
        const room = P.w - nw - 30, d = Math.min(17 * PK, room / n), gx0 = P.x + P.w - 12 - (n - 1) * d - d * 0.2;
        for (let i = 0; i < n; i++) dot(gx0 + i * d, P.y + P.h / 2, d, i);
      } else {
        const pw = P.w - 16, cx = P.x + P.w / 2;
        g.font = '900 ' + Math.round(15 * PK) + 'px ' + FONT;
        const fs = Math.round(15 * PK * Math.min(1, pw / Math.max(1, g.measureText(name).width)));
        this.text(g, name, cx, P.y + 4 + 9 * PK, fs, '#ffffff');
        const d = Math.min(18 * PK, pw / n), gx0 = cx - (n - 1) * d / 2;
        for (let i = 0; i < n; i++) dot(gx0 + i * d, P.y + 4 + 30 * PK, d, i);
      }
    }
    /* Level pill: two lines at the top right of the gap in landscape; in portrait (or a narrow sky) a compact one-line
     * pill under the HUD buttons, so the windsock on the dock below it stays clear. */
    pillRect(w) {
      const I = this.ins, L = w.layout, portrait = this.VW < this.VH;
      const K = portrait ? Math.min(this._hudK || 1, 1.1) : (this._hudK || 1);
      const btnL = this._hudBtn ? this._hudBtn.l : this.VW - 110, btnB = this._hudBtn && this._hudBtn.b > 0 ? this._hudBtn.b : I.top + 62 * (this._hudK || 1);
      let left = L.holeX + 60, right = btnL - 10;
      if (!portrait && right - left >= 200) {
        const pw = Math.min(250 * K, right - left - 16);
        return { x: (left + right) / 2 - pw / 2 - 8, y: I.top + 6, w: pw + 16, h: Math.round(50 * K), K, row: false };
      }
      left = L.holeX + 34; right = this.VW - I.right - 8;
      // fit between the buttons and the combo widget's plate (a very tall notch inset leaves no room: then sit under the buttons)
      const SC = this.sockScale(), sockTop = this.comboPos(w)[1] - 30 * SC - 4, y = btnB + 6;
      const room = sockTop - y, h = Math.round(room >= 20 ? Math.min(28 * K, room) : 28 * K), PK = Math.min(K, h / 28);
      if (right - left < 120) return null;
      return { x: left, y, w: right - left, h, K: PK, row: true };
    }
    rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    drawBanner(g) {
      const b = this.banner; if (!b) return;
      if (b.t < 0) return;   // waits for the level-clear cheer
      const info = ZONE_INFO[b.s % 4], k = b.t;
      let a = k < 0.25 ? k / 0.25 : k > 2.1 ? (2.6 - k) / 0.5 : 1;
      const L = this.world.layout, side = L.holeX - 150 >= 300;
      // keep the hook column clear: beside it on wide screens, low in the water on narrow ones
      const w = side ? Math.min(460, L.holeX - 160) : Math.min(this.VW - 40, 520);
      const bx = side ? Math.max(this.ins.left + 12, (L.holeX - 150 - w) / 2 + 6) : this.VW / 2 - w / 2, mx = bx + w / 2;
      // narrow / portrait: just under the water top, and see-through while the bobber is behind it
      const cy = side ? L.waterTop + 110 : Math.round(L.waterTop + 92);
      if (!side && this.world.hook && Math.abs(this.world.hook.y - cy) < 60) a = Math.min(a, 0.55);
      const loop = b.loop ? '  (round ' + (b.loop + 1) + ')' : '';
      g.globalAlpha = clamp(a, 0, 1);
      g.fillStyle = info.dark + 'd9'; this.rr(g, bx, cy - 42, w, 88, 22); g.fill();
      g.strokeStyle = info.color; g.lineWidth = 4; g.stroke();
      const fit = (t, sz) => { g.font = '900 ' + sz + 'px ' + FONT; return Math.max(10, Math.floor(sz * Math.min(1, (w - 28) / g.measureText(t).width))); };
      this.text(g, info.name + loop, mx, cy - 12, fit(info.name + loop, w < 420 ? 26 : 32), '#ffffff');
      this.text(g, info.hint, mx, cy + 24, fit(info.hint, w < 420 ? 14 : 17), '#e3fbff');
      // "Gravity shift!" tag on top of the banner (not on the first floor of a new game)
      if (b.shift) { const tg = 'Gravity shift! ' + info.grav.replace('Gravity ', ''), fs = fit(tg, 18); g.font = '900 ' + fs + 'px ' + FONT; const tw = g.measureText(tg).width;
        g.fillStyle = '#ffe14d'; this.rr(g, mx - tw / 2 - 12, cy - 42 - fs * 0.75, tw + 24, fs * 1.5, fs * 0.75); g.fill(); this.text(g, tg, mx, cy - 42, fs, '#4a2a00', 'center', '#ffe14d'); }
      g.globalAlpha = 1;
    }
    drawDebug(g, w) {
      g.strokeStyle = 'rgba(255,255,0,.8)'; g.lineWidth = 1;
      const hk = w.hook; g.beginPath(); g.arc(hk.x, hk.y, hk.r || 11, 0, TAU); g.stroke();
      for (const it of w.items) { g.strokeStyle = it.kind === 'gummy' ? 'rgba(255,80,80,.9)' : 'rgba(80,255,120,.9)'; g.beginPath(); g.arc(it.x, it.y, it.r || 20, 0, TAU); g.stroke(); }
      const L = w.layout; g.strokeStyle = 'rgba(255,255,255,.4)';
      for (const y of L.bands) { g.beginPath(); g.moveTo(0, y); g.lineTo(this.VW, y); g.stroke(); }
      const st = PR.debug && PR.debug.getState && PR.debug.getState();
      if (st) { g.font = '12px monospace'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(JSON.stringify(st).slice(0, 170), 10, this.VH - 10); }
    }
  }
  Renderer.ZONE_INFO = ZONE_INFO;
  PR.Renderer = Renderer;
})(window.PR = window.PR || {});
