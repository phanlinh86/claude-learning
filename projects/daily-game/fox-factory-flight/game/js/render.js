/* RAW.Renderer — draws Rusty's Acorn Works on a canvas.
 * The 960×540 logical stage is fitted with "contain"; the letterbox is filled by drawing the tileable
 * factory layers wider, so obstacles can be seen sliding in on wide phones.
 * Order: outside → outside particles → wall (transparent windows) → curtains/frost → room particles → rail
 *        → hangers → stacks/vents → acorns → Rusty → counter → darkness + lamp → tint → front particles
 *        → juice → HUD → banner.  Rendering is interpolated between fixed simulation steps (w.alpha). */
(function (RAW) {
  'use strict';
  const LW = 960, LH = 540, COUNTER_Y = 470, RAIL_Y = 40;
  const TAU = Math.PI * 2;
  const ZONE_INFO = [
    { key: 'hall', name: 'The Sorting Hall', tint: '#ffe8b0', tintA: 0.06, banner: '#e9b632', wall: '#e4efe2' },
    { key: 'paint', name: 'The Paint Shop', tint: '#8fa4ba', tintA: 0.12, banner: '#4f9fd0', wall: '#e4efe2' },
    { key: 'garden', name: 'The Gear Garden', tint: '#f2a2b2', tintA: 0.15, banner: '#b86fb0', wall: '#e4efe2' },
    { key: 'dock', name: 'The Moonlit Dock', tint: '#3a4e8c', tintA: 0.22, banner: '#6f7fd6', wall: '#e4efe2' }
  ];
  // room/wall.svg (1200 wide tile): pennant pivots, window openings, fan housings + warning lamps
  const CURTAINS = [288, 612, 888, 1212];
  const OPENINGS = [[300, 600], [900, 1200]], WIN_Y0 = 120, WIN_Y1 = 390;
  const FANS = [150, 750], FAN_Y = 300, LAMP_Y = 228;
  const DIR_ANG = { up: 0, fwd: Math.PI / 2, down: Math.PI, back: -Math.PI / 2 };   // arrow rotation (arrow drawn pointing up)
  const PAGE_T = 1.5;   // s, storybook page turn between chapters
  const PART_AR = { raindrop: 3, wind: 16 / 120 };   // height / width for non-square particles
  const PAR = { outside: 0.08, wall: 0.35, counter: 1 };

  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')'; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mod(a, n) { return ((a % n) + n) % n; }

  class Renderer {
    constructor(canvas) {
      this.c = canvas; this.g = canvas.getContext('2d', { alpha: false });
      this.px = 1; this.cssScale = 1; this.maxPx = 0;
      this.VW = LW; this.VH = LH; this.ox = 0; this.oy = 0;
      this.vis = { cur: 0, prev: -1, k: 1 };
      this.texts = []; this.rings = []; this.flyers = [];
      this.shake = 0; this.flash = 0; this.banner = null; this.t = 0;
      this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
      this._spr = { clear: () => RAW.Assets._cache.clear() };
      this.dk = document.createElement('canvas'); this.dg = this.dk.getContext('2d');
      this.custom = null;
      this._bgCache = {};
    }
    static get ZONE_INFO() { return ZONE_INFO; }

    resize(insets) {
      if (insets) this.insets = insets;
      const W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight), dpr = window.devicePixelRatio || 1;
      this.cssScale = Math.min(W / LW, H / LH);
      let px = this.cssScale * dpr;
      const cap = Math.sqrt((1920 * 1080) / (W * H * dpr * dpr));   // backing store ≈ ≤ 1920×1080 device px
      if (cap < 1) px *= cap;
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = px;
      this.VW = W / this.cssScale; this.VH = H / this.cssScale;
      this.ox = (this.VW - LW) / 2; this.oy = (this.VH - LH) * (H > W ? 0.65 : 0.5);   // portrait: more wall above, kitchen nearer the thumb
      this.c.width = Math.round(this.VW * px); this.c.height = Math.round(this.VH * px);
      this.c.style.width = W + 'px'; this.c.style.height = H + 'px';
      this.portrait = H > W;
      this.dk.width = Math.max(1, Math.round(this.VW / 2)); this.dk.height = Math.max(1, Math.round(this.VH / 2));
      RAW.Assets.setScale(px);
      this._bgCache = {};
      this._measureHud();
      this.prewarm(this.vis.cur);
    }
    _measureHud() {
      const k = 1 / this.cssScale, i = this.insets || {};
      this.safe = { l: (i.left || 0) * k, r: (i.right || 0) * k, t: (i.top || 0) * k, b: (i.bottom || 0) * k };
    }
    toLogical(cx, cy) { return [cx / this.cssScale - this.ox, cy / this.cssScale - this.oy]; }

    attach(world, weather) { this.world = world; this.weather = weather; this.texts.length = 0; this.rings.length = 0; this.flyers.length = 0; this.shake = 0; this.flash = 0; }
    setLevel(zone, instant) {
      zone = mod(zone, 4);
      if (instant || zone === this.vis.cur) { this.vis = { cur: zone, prev: -1, k: 1 }; }
      else this.vis = { cur: zone, prev: this.vis.cur, k: 0 };
      this.prewarm(zone); this.prewarm((zone + 1) % 4);
    }
    showBanner(zone) {
      const z = mod(zone, 4), loop = this.world ? this.world.loop || 0 : 0;
      this.banner = { text: ZONE_INFO[z].name, t: 0, zone: z, sub: 'Chapter ' + (z + 1) + (loop > 0 ? ' · Round ' + (loop + 1) : '') };
    }

    /* Background layers rasterized pixel-exact at the current scale, in idle time where possible. */
    _layer(key, w, h) {
      const ck = key + '@' + this.px.toFixed(4);
      let c = this._bgCache[ck];
      if (c) return c;
      let src = RAW.Assets.img[key];
      if (!src) return null;
      c = document.createElement('canvas');
      c.width = Math.round(w * this.px); c.height = Math.round(h * this.px);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      this._bgCache[ck] = c;
      return c;
    }
    prewarm(zone) {
      const go = () => { this._layer('outside_' + ZONE_INFO[zone].key, 960, 540); this._layer('room_wall', 1200, 540); this._layer('room_counter', 600, 70); };
      const ric = window.requestIdleCallback || (f => setTimeout(f, 30));
      ric(go, { timeout: 400 });
    }
    /* A player's wall picture: scaled to the stage height and tiled with every second copy mirrored (seamless). */
    _customWall() {
      const A = RAW.Assets, src = A.custom.wall;
      if (!src) return null;
      const ck = 'cw@' + this.px.toFixed(4) + '|' + (A._ver || 0);
      if (this._bgCache[ck]) return this._bgCache[ck];
      for (const k in this._bgCache) if (k.startsWith('cw@')) delete this._bgCache[k];   // only keep the current one
      const tw = Math.max(480, Math.round(src.width * LH / src.height)), p = this.px;
      const c = document.createElement('canvas'); c.width = Math.round(tw * 2 * p); c.height = Math.round(LH * p);
      const g = c.getContext('2d'), half = Math.round(tw * p);
      g.drawImage(src, 0, 0, half, c.height);
      g.save(); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0, c.width - half, c.height); g.restore();
      c.tw = tw * 2;
      this._bgCache[ck] = c;
      return c;
    }

    onEvents(evts) {
      const wx = this.weather, w = this.world;
      for (const e of evts) {
        switch (e.type) {
          case 'flap': this.rings.push({ x: e.x, y: e.y - 44, r: 10, t: 0, life: 0.3, col: '255,255,255', w: 3, flat: true }); break;
          case 'acorn':
            if (wx) { wx.burst('sparkle', e.x, e.y, 7); wx.burst('bit', e.x, e.y, 4); }
            { const live = this.texts.find(t => t.plus && t.t < 0.6);   // acorns caught a few frames apart: one "+N", not "+11"
              if (live) { live.plus++; live.text = '+' + live.plus; live.t = 0; live.size = Math.min(38, live.size + 2); }
              else this.texts.push({ x: e.x + 36, y: Math.max(-this.oy + 100, e.y - 96), text: '+1', plus: 1, t: 0, life: 0.8, col: '#e0662a', size: 32 }); }
            this.rings.push({ x: e.x, y: e.y, r: 16, t: 0, life: 0.35, col: '255,236,140', w: 4 });
            this.flyers.push({ x: e.x, y: e.y, sprite: e.sprite, t: 0, life: 0.55 });
            break;
          case 'pass': break;
          case 'bump': case 'counter':
            if (e.type === 'counter' && e.cost === false) break;
            this.shake = 0.28; this.flash = 0.18;
            if (wx) wx.burst('dust', e.x, e.y, 8);
            this.texts = this.texts.filter(t => !t.follow);
            this.texts.push({ follow: true, dx: 34, dy: -108, x: 0, y: 0, text: e.type === 'counter' ? 'Boing!' : 'Bonk!', t: 0, life: 0.9, col: '#e5483c', size: 32 });
            break;
          case 'battery': this.texts.push({ x: w.fox.x, y: w.fox.y - 70, text: 'Battery +1!', t: 0, life: 1.3, col: '#2f9e44', size: 30 }); break;
          case 'steam': break;
          case 'gustWarn': this.gustWarn = { dir: e.dir, t: 0 }; break;
          case 'gust': if (wx) wx.gust(e.dir); break;
          case 'gustEnd': if (wx) wx.calm(); this.gustWarn = null; break;
          case 'levelUp': this.showBanner(e.zone); if (e.clean && !e.skip) this.texts.push({ x: 480, y: 210, text: 'No bumps! +5', t: 0, life: 1.8, col: '#f2b33d', size: 38 }); break;
          case 'down': this.texts = this.texts.filter(t => !t.follow); this.texts.push({ follow: true, dx: 46, dy: -96, x: 0, y: 0, text: 'Zzz…', t: 0, life: 1.6, col: '#6f7fd6', size: 32 }); break;
        }
      }
    }

    update(dt) {
      this.t += dt;
      const w = this.world, wx = this.weather;
      if (wx && w) wx.update(dt, w.scrollSpeed);
      if (this.vis.k < 1) { this.vis.k = Math.min(1, this.vis.k + dt / PAGE_T); if (this.vis.k >= 1) this.vis.prev = -1; }
      for (const a of [this.texts, this.rings, this.flyers]) { for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t >= a[i].life) a.splice(i, 1); } }
      this.shake = Math.max(0, this.shake - dt); this.flash = Math.max(0, this.flash - dt);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.4) this.banner = null; }
      if (this.gustWarn) this.gustWarn.t += dt;
      // vent steam puffs (the world counts them; we turn them into particles)
      if (w && wx) for (const o of w.obstacles) if (o.kind === 'vent' && o.puffs !== o._seen) { o._seen = o.puffs; if (o.x > -100 && o.x < LW + this.ox + 100) { o._pn = (o._pn || 0) + 1; if (o._pn % 4 === 0) wx.steam(o.x + 50, COUNTER_Y - 82); else wx.steam(o.x + (Math.random() * 24 - 12), COUNTER_Y - 122); } }
    }

    // ------------------------------------------------------------------ drawing helpers
    _draw(key, x, y, w, h) { const s = RAW.Assets.sprite(key, w, h); if (s) this.g.drawImage(s, x, y, w, h); }
    _logical() { const p = this.px; this.g.setTransform(p, 0, 0, p, Math.round(this.ox * p), Math.round(this.oy * p)); }

    /* A tileable layer, pixel-exact: scroll in logical px, tile width tw, drawn at logical y. */
    _tile(key, tw, th, scroll, y, alpha) { return this._tileC(this._layer(key, tw, th), tw, scroll, y, alpha); }
    _tileC(L, tw, scroll, y, alpha) {
      if (!L) return false;
      const g = this.g, p = this.px;
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (alpha != null) g.globalAlpha = alpha;
      let start = -mod(scroll, tw);
      while (start > -this.ox) start -= tw;
      const yy = Math.round((this.oy + y) * p);
      for (let X = Math.round((start + this.ox) * p); X < this.c.width; X += L.width) g.drawImage(L, X, yy);
      g.globalAlpha = 1;
      return true;
    }

    draw(mode) {
      const g = this.g, w = this.world;
      if (!w) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e8d7a2'; g.fillRect(0, 0, this.c.width, this.c.height); return; }
      const a = w.alpha || 0, A = RAW.Assets;
      const scroll = w.scroll - w.scrollSpeed * (1 - a) * (w.cfg ? w.cfg.step : 1 / 120);
      const vis = this.vis, z = vis.cur, zi = ZONE_INFO[z];
      // shake: small, damped
      let sx = 0, sy = 0;
      if (this.shake > 0) { const s = this.shake / 0.28 * 6; sx = Math.sin(this.t * 71) * s; sy = Math.cos(this.t * 53) * s * 0.6; }
      const ox0 = this.ox, oy0 = this.oy; this.ox += sx; this.oy += sy;

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = zi.wall; g.fillRect(0, 0, this.c.width, this.c.height);

      // 1. outside + outside particles, 2. wall with transparent windows, fans and pennants.
      //    Between chapters the old chapter is a storybook page that turns away (right → left), revealing the new one.
      const cw = this._customWall();
      if (!cw) {
        this._scenery(z, scroll, true);
        if (vis.prev >= 0 && vis.k < 1) this._pageTurn(vis.prev, scroll, vis.k);
      } else {
        this._tileC(cw, cw.tw, scroll * PAR.wall, 0);
        this._logical();
        g.globalAlpha = 0.5; this._particles('outside'); g.globalAlpha = 1;   // the weather still shows over a photo
      }
      if (this.oy > 0.5) this._bandTop(scroll * PAR.wall);
      this._logical();
      this._particles('room');
      // 3. rail (drawn over a custom wall too; the default wall already has it)
      if (cw) this._rail();
      // 4. obstacles
      for (const o of w.obstacles) {
        const x = lerp(o.prevX != null ? o.prevX : o.x, o.x, a);
        if (x < -this.ox - 200 || x > LW + this.ox + 200) continue;
        if (o.kind === 'hang') this._hanger(o, x, a);
        else if (o.kind === 'stack') this._stack(o, x);
        else this._vent(o, x);
      }
      // 5. acorns
      const custAcorn = A.custom.acorn;
      for (const l of w.acorns) {
        const x = lerp(l.prevX, l.x, a), y = lerp(l.prevY, l.y, a), r = lerp(l.prevRot, l.rot, a);
        if (x < -this.ox - 60 || x > LW + this.ox + 60) continue;
        g.save(); g.translate(x, y); g.rotate(r);
        if (custAcorn) {
          const hg = g.createRadialGradient(0, 0, 0, 0, 0, 30); hg.addColorStop(0, 'rgba(255,250,220,.55)'); hg.addColorStop(1, 'rgba(255,250,220,0)');
          g.fillStyle = hg; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
          const [fw, fh] = A.fit('acorn', 48, 48); this._draw('custom:acorn', -fw / 2, -fh / 2, fw, fh); }
        else this._draw('acorn_' + l.sprite, -22, -22, 44, 44);
        g.restore();
      }
      // 6. Rusty (+ shadow on the counter)
      this._fox(w, a);
      // 7. counter
      {
        this._tile('room_counter', 600, 70, scroll * PAR.counter, COUNTER_Y);
        if (this.VH - this.oy - LH > 0.5) this._bandBottom(scroll * PAR.counter);
        this._logical();
      }
      // 8. darkness + lamp, tint
      this._night(w, a);
      this._tint();
      this._logical();
      // 9. front particles, juice, gust warning
      this._particles('front');
      this._juice();
      this._gustArrow(w, a);
      if (this.debugView || RAW.Game && RAW.Game.debugView) this._debug(w);
      this.ox = ox0; this.oy = oy0;
      this._logical();
      // 10. HUD + banner + ready prompt
      if (mode !== 'title') this._hud(w);
      if (this.banner && mode !== 'title') this._banner();
      if (w.phase === 'ready' && (mode === 'playing' || mode === 'ready' || mode === 'paused')) this._readyPrompt(w);
      if (this.flash > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,120,100,' + (this.flash / 0.18 * 0.16).toFixed(3) + ')'; g.fillRect(0, 0, this.c.width, this.c.height); }
    }

    _scenery(zone, scroll, parts) {
      this._tile('outside_' + ZONE_INFO[zone].key, 960, 540, scroll * PAR.outside, 0);
      this._logical();
      if (parts) this._particles('outside');
      this._tile('room_wall', 1200, 540, scroll * PAR.wall, 0);
      this._logical();
      this._wallScroll = scroll * PAR.wall;
      this._windowDecor(scroll * PAR.wall, zone);
      this._robots(scroll);
    }
    /* The old chapter stays on the left of a curling page edge that sweeps right → left (eased). */
    _pageTurn(prev, scroll, k) {
      const g = this.g, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const L = -this.ox, Rr = LW + this.ox, edge = Rr - e * (Rr - L + 160);
      if (edge <= L - 150) return;
      const curl = 60 + 160 * Math.sin(Math.PI * Math.min(1, k * 1.1));   // width of the lifted page's back
      g.save();
      g.beginPath(); g.rect(L - 10, -this.oy - 10, edge - L + 10, this.VH + 20); g.clip();
      this._scenery(prev, scroll, false);
      this._logical();
      const pv = ZONE_INFO[prev]; g.globalAlpha = pv.tintA; g.fillStyle = pv.tint; g.fillRect(L - 10, -this.oy - 10, edge - L + 20, this.VH + 20); g.globalAlpha = 1;
      g.restore();
      this._logical();
      const top = -this.oy - 10, H = this.VH + 20;
      // shadow cast on the new page, right of the edge
      let gr = g.createLinearGradient(edge, 0, edge + 70, 0);
      gr.addColorStop(0, 'rgba(40,50,60,.32)'); gr.addColorStop(1, 'rgba(40,50,60,0)');
      g.fillStyle = gr; g.fillRect(edge, top, 70, H);
      // the back of the lifted page: cream paper, shaded toward the fold
      gr = g.createLinearGradient(edge - curl, 0, edge, 0);
      gr.addColorStop(0, '#fff8e8'); gr.addColorStop(0.7, '#f3e6c8'); gr.addColorStop(1, '#d9c7a0');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(edge, top); g.quadraticCurveTo(edge - curl * 1.15, top + H * 0.5, edge, top + H); g.lineTo(edge - curl, top + H); g.quadraticCurveTo(edge - curl * 0.7, top + H * 0.5, edge - curl, top); g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(150,120,80,.45)'; g.lineWidth = 2; g.stroke();
      // "Chapter N" on the back of the page while it is wide enough to read
      if (curl > 150) {
        const z = this.vis.cur, al = Math.min(1, (curl - 150) / 50);
        g.save(); g.beginPath(); g.rect(edge - curl * 0.8, top, curl * 0.8, H); g.clip();
        this._text('Chapter ' + (z + 1), edge - curl * 0.48, 230, 22, '#8a6420', al, '#fff8e8');
        this._text('✦', edge - curl * 0.48, 262, 20, ZONE_INFO[z].banner, al, '#fff8e8');
        g.restore();
      }
    }
    /* Little sorting robots wave from the back of the factory floor (decor, no collisions). */
    _robots(scroll) {
      const g = this.g, par = 0.55, span = 760, s = scroll * par;
      let start = -mod(s, span) + 120;
      while (start > -this.ox) start -= span;
      for (let x = start; x < LW + this.ox + 60; x += span) {
        const n = Math.round((x + s) / span), fr = Math.floor(this.t * 2 + n) % 2;
        g.save(); g.translate(x, COUNTER_Y + 2); g.scale(0.62, 0.62);
        this._draw('robot_' + fr, -45, -110, 90, 110);
        g.restore();
      }
    }

    _particles(layer) {
      const wx = this.weather; if (!wx) return;
      const g = this.g, base = g.globalAlpha;
      for (const p of wx.particles) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        const ar = PART_AR[p.sprite] || 1, w = p.size, h = p.size * ar;
        const s = RAW.Assets.sprite('p_' + p.sprite, p.sprite === 'wind' ? 120 : p.sprite === 'raindrop' ? 10 : 32, p.sprite === 'wind' ? 16 : p.sprite === 'raindrop' ? 30 : 32);
        if (!s) continue;
        g.globalAlpha = Math.min(1, p.alpha) * base;
        if (p.rot || (p.flipX != null && p.flipX !== 1)) {
          g.save(); g.translate(p.x, p.y); if (p.rot) g.rotate(p.rot); if (p.flipX != null && p.flipX !== 1) g.scale(p.flipX || 1, 1);
          g.drawImage(s, -w / 2, -h / 2, w, h); g.restore();
        } else g.drawImage(s, p.x - w / 2, p.y - h / 2, w, h);
      }
      g.globalAlpha = base;
    }

    /* Fans in their housings (spin with the wind, lamps blink before a change), pennants at every window edge
     * (sway with the wind) and frost corners on the dock windows. */
    _windowDecor(s, zone) {
      const g = this.g, w = this.world, wd = w.wind || {};
      const k = wd.k || 0, sx = wd.sx != null ? wd.sx : (wd.dir === 'back' ? -1 : wd.dir === 'fwd' ? 1 : 0);
      const frostA = zone === 3 ? 1 : 0;
      const ph = (wd.fanPh || 0) * TAU, warn = wd.phase === 'warn', gust = wd.phase === 'gust';
      let start = -mod(s, 1200);
      while (start > -this.ox) start -= 1200;
      for (let base = start; base < LW + this.ox; base += 1200) {
        // frost first (on the glass), then curtains in front
        if (frostA > 0.01) {
          g.globalAlpha = Math.min(1, frostA) * 0.9;
          for (const [x0, x1] of OPENINGS) {
            const fw = 190, fh = 140;
            this._mir(base + x0, WIN_Y0, fw, fh, 1, 1); this._mir(base + x1, WIN_Y0, fw, fh, -1, 1);
            this._mir(base + x0, WIN_Y1 - 40, fw * 0.8, fh * 0.8, 1, -1); this._mir(base + x1, WIN_Y1 - 40, fw * 0.8, fh * 0.8, -1, -1);
          }
          g.globalAlpha = 1;
        }
        FANS.forEach((fx, i) => {
          const x = base + fx; if (x < -this.ox - 80 || x > LW + this.ox + 80) return;
          g.save(); g.translate(x, FAN_Y); g.rotate(ph + i * 0.6); this._draw('room_fan', -54, -54, 108, 108); g.restore();
          // warning lamp: blinks amber before the wind changes, glows mint while it blows
          this._lamp(x, warn, gust, wd.dir);
        });
        CURTAINS.forEach((cx, i) => {
          const x = base + cx; if (x < -this.ox - 140 || x > LW + this.ox + 140) return;
          const sway = Math.sin(this.t * (1.3 + i * 0.17) + i) * (0.02 + k * 0.1) - sx * k * 0.35 + (wd.sy || 0) * 0 ;
          g.save(); g.translate(x, 98); g.rotate(sway);
          this._draw('room_curtain', -60, 0, 120, 300 * (1 - (wd.dir === 'up' ? k * 0.12 : 0)));
          g.restore();
        });
      }
    }
    /* Fan warning lamp: blinks amber before the wind changes, glows cyan with a little direction arrow while it blows
     * (blue–orange is safe for the common colour-blindnesses; the arrow is a shape cue). */
    _lamp(x, warn, gust, dir) {
      const g = this.g, on = warn ? (Math.floor(this.t * 6) % 2 === 0) : gust;
      if (!on) return;
      const col = warn ? '255,176,0' : '0,170,200';
      const gr = g.createRadialGradient(x, LAMP_Y, 0, x, LAMP_Y, 36);
      gr.addColorStop(0, 'rgba(' + col + ',.95)'); gr.addColorStop(0.35, 'rgba(' + col + ',.6)'); gr.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, LAMP_Y, 36, 0, TAU); g.fill();
      g.fillStyle = 'rgb(' + col + ')'; g.beginPath(); g.arc(x, LAMP_Y, 9, 0, TAU); g.fill();
      g.strokeStyle = '#1d4f5a'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, LAMP_Y, 9, 0, TAU); g.stroke();
      if (gust && DIR_ANG[dir] != null) {
        g.save(); g.translate(x, LAMP_Y); g.rotate(DIR_ANG[dir]); g.scale(0.3, 0.3); g.fillStyle = '#fff';
        g.beginPath(); g.moveTo(0, -22); g.lineTo(18, 0); g.lineTo(7, 0); g.lineTo(7, 20); g.lineTo(-7, 20); g.lineTo(-7, 0); g.lineTo(-18, 0); g.closePath(); g.fill();
        g.restore();
      }
    }
    _mir(x, y, w, h, fx, fy) {
      const g = this.g; g.save(); g.translate(x, y); g.scale(fx, fy); this._draw('room_frost', 0, 0, w, h); g.restore();
    }
    /* Tall screens (iPad portrait): wallpaper above the stage, drawers below — never flat colour bands. */
    _bandTop(s) {
      // plain wallpaper (same 60 px stripe + sprig pattern as room/wall.svg), scrolling with the wall
      if (!this._paper) {
        const c = document.createElement('canvas'); c.width = c.height = 60; const q = c.getContext('2d');
        q.fillStyle = '#e4efe2'; q.fillRect(0, 0, 60, 60); q.fillStyle = '#dae8db'; q.fillRect(0, 0, 3, 60); q.fillRect(0, 0, 60, 3);
        q.fillStyle = '#b9cdc0'; for (const [cx, cy] of [[10, 10], [50, 10], [10, 50], [50, 50]]) { q.beginPath(); q.arc(cx, cy, 2.2, 0, TAU); q.fill(); }
        this._paper = c;
      }
      const g = this.g, pat = g.createPattern(this._paper, 'repeat');
      this._logical();
      g.save(); g.translate(-mod(s, 60), 0);
      g.fillStyle = pat; g.fillRect(-this.ox - 60, -this.oy - 2, this.VW + 120, this.oy + 2);
      g.restore();
      g.fillStyle = '#56646f'; g.fillRect(-this.ox, -4, this.VW, 6);   // steel beam edge
    }
    _bandBottom(s) {
      // a solid machine base under the conveyor (the belt tile already has the safety stripe), bolts scroll with it
      const g = this.g;
      this._logical();
      const y0 = LH, x0 = -this.ox - 2, wv = this.VW + 4, hh = this.VH - this.oy - LH + 2;
      g.fillStyle = '#3e4c56'; g.fillRect(x0, y0, wv, hh);
      g.fillStyle = '#2f3a42'; g.fillRect(x0, y0, wv, 10);
      g.fillStyle = '#56646f';
      for (let row = 0, yy = y0 + 40; yy < y0 + hh; row++, yy += 120) {
        const gap = row === 0 ? 80 : 120, off = mod(s, gap);
        for (let x = x0 - off; x < x0 + wv + gap; x += gap) { g.beginPath(); g.arc(x, yy, 3, 0, TAU); g.fill(); }
      }
      const gr = g.createLinearGradient(0, y0, 0, y0 + 160);
      gr.addColorStop(0, 'rgba(36,44,50,0)'); gr.addColorStop(1, 'rgba(36,44,50,.9)');
      g.fillStyle = gr; g.fillRect(x0, y0, wv, hh);
    }
    _rail() {
      const g = this.g, x0 = -this.ox - 10, x1 = LW + this.ox + 10;
      g.fillStyle = '#333e47'; g.fillRect(x0, 34, x1 - x0, 12);
      g.fillStyle = '#5d6c78'; g.fillRect(x0, 36, x1 - x0, 8);
      g.fillStyle = '#a9b7c1'; g.fillRect(x0, 37, x1 - x0, 2);
    }

    _hanger(o, x, a, only) {
      const g = this.g, w = this.world;
      const ang = lerp(o.prevAng != null ? o.prevAng : o.ang, o.ang, a);
      const hx = x + Math.sin(ang) * o.len, hy = RAIL_Y + Math.cos(ang) * o.len;
      if (only) { g.save(); g.translate(hx, hy); g.rotate(-ang); this._draw('hang_' + o.sprite, -60, -6, 120, 200); g.restore(); return; }
      // ring on the rail + chain links
      g.lineCap = 'round';
      if (o.len > 0) {
        const n = Math.max(1, Math.round(o.len / 10));
        for (let i = 0; i < n; i++) {
          const t0 = i / n, t1 = (i + 1) / n;
          g.strokeStyle = i % 2 ? '#93a2ad' : '#b9c5ce'; g.lineWidth = i % 2 ? 3 : 4.5;
          g.beginPath(); g.moveTo(lerp(x, hx, t0), lerp(RAIL_Y, hy, t0)); g.lineTo(lerp(x, hx, t1), lerp(RAIL_Y, hy, t1)); g.stroke();
        }
      }
      g.fillStyle = '#596773'; g.beginPath(); g.arc(x, RAIL_Y, 5, 0, TAU); g.fill();
      g.save(); g.translate(hx, hy); g.rotate(-ang);
      // soft shadow on the wall
      g.globalAlpha = 0.12; this._draw('hang_' + o.sprite, -60 + 6, -6 + 8, 120, 200); g.globalAlpha = 1;
      this._draw('hang_' + o.sprite, -60, -6, 120, 200);
      g.restore();
    }
    _stack(o, x, only) {
      const g = this.g;
      if (only) { for (const p of o.pieces) this._draw('stack_' + p.sprite, x + (p.dx || 0) - p.w / 2, p.y - p.h, p.w, p.h); return; }
      // contact shadow on the counter
      g.fillStyle = 'rgba(20,30,40,.22)'; g.beginPath(); g.ellipse(x, COUNTER_Y + 3, o.halfW * 0.9, 6, 0, 0, TAU); g.fill();
      for (const p of o.pieces) this._draw('stack_' + p.sprite, x + (p.dx || 0) - p.w / 2, p.y - p.h, p.w, p.h);
    }
    _vent(o, x, only) {
      const g = this.g;
      if (only) { this._draw('vent', x - 70, COUNTER_Y - 120, 140, 120); return; }
      g.fillStyle = 'rgba(60,40,20,.18)'; g.beginPath(); g.ellipse(x, COUNTER_Y + 3, 58, 6, 0, 0, TAU); g.fill();
      // faint warm column so the steam reads as a lift zone, even between puffs
      const top = COUNTER_Y - 120 - o.steamH;
      const gr = g.createLinearGradient(0, COUNTER_Y - 120, 0, top);
      gr.addColorStop(0, 'rgba(140,200,235,.45)'); gr.addColorStop(1, 'rgba(140,200,235,0)');
      g.fillStyle = gr; g.fillRect(x - 40, top, 80, o.steamH);
      // rising chevrons: "this lifts you up"
      g.strokeStyle = 'rgba(40,120,165,.8)'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
      const off = (this.t * 40) % 60;
      for (let yy = COUNTER_Y - 140 - off; yy > top + 20; yy -= 60) {
        g.globalAlpha = Math.min(1, (yy - top) / 80);
        g.beginPath(); g.moveTo(x - 14, yy + 7); g.lineTo(x, yy - 5); g.lineTo(x + 14, yy + 7); g.stroke();
      }
      g.globalAlpha = 1;
      this._draw('vent', x - 70, COUNTER_Y - 120, 140, 120);
    }

    _fox(w, a) {
      const g = this.g, p = w.fox, A = RAW.Assets;
      const x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a), rot = lerp(p.prevRot, p.rot, a);
      // shadow on the counter: smaller and fainter the higher he flies
      const hgt = Math.max(0, COUNTER_Y - y - 40), k = Math.max(0.25, 1 - hgt / 420);
      g.fillStyle = 'rgba(50,35,20,' + (0.22 * k).toFixed(3) + ')'; g.beginPath(); g.ellipse(x, COUNTER_Y + 4, 34 * k + 6, 6 * k + 1, 0, 0, TAU); g.fill();
      if (p.hurtT > 0 && p.state !== 'sleep' && Math.floor(p.hurtT * 10) % 2 === 1) g.globalAlpha = 0.75;
      const sq = p.squash || 1, sxk = 1 + (1 - sq) * 0.8;
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(sxk, sq);
      if (A.custom.fox) {
        const [fw, fh] = A.fit('fox', 96, 96), bob = Math.sin(this.t * 6) * 2;
        this._draw('custom:fox', -fw / 2, -fh / 2 + 6 + bob, fw, fh);
        // a little procedural propeller so a photo still flies
        const ph = (p.prop || 0) * TAU, top = -fh / 2 + 2 + bob, bw = 46 * Math.abs(Math.cos(ph));
        g.fillStyle = '#87241b'; g.fillRect(-3, top - 14, 6, 16);
        g.fillStyle = '#e5483c'; g.beginPath(); g.ellipse(0, top - 16, Math.max(5, bw), 7, 0, 0, TAU); g.fill();
        g.fillStyle = '#3fb8b0'; g.beginPath(); g.arc(0, top - 16, 6, 0, TAU); g.fill();
      } else {
        const key = p.state === 'sleep' ? 'fox_sleep' : p.state === 'hurt' || p.hurtT > 1.1 ? 'fox_hurt' : 'fox_' + (Math.floor((p.prop || 0) * 3) % 3);
        this._draw(key, -60, -64, 120, 110);
      }
      g.restore(); g.globalAlpha = 1;
    }

    /* Night: a soft dark overlay with a hole where Rusty's headlamp shines; acorns glow; obstacles get a light rim. */
    _night(w, a) {
      let d = w.darkness || 0;
      if (this.vis.prev >= 0 && this.vis.cur === 3) d *= this.vis.k;   // the dark arrives with the turned page
      if (d < 0.01) return;
      const g = this.g, dk = this.dk, dg = this.dg, s = dk.width / this.VW;
      const p = w.fox, x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a);
      const L = w.lamp || { x: x + 60, y, r: 180 };
      const lx = (L.x + (x - p.x) + this.ox) * s, ly = (L.y + (y - p.y) + this.oy) * s;
      dg.setTransform(1, 0, 0, 1, 0, 0); dg.globalCompositeOperation = 'source-over';
      dg.clearRect(0, 0, dk.width, dk.height);
      dg.fillStyle = 'rgba(12,16,46,' + d.toFixed(3) + ')'; dg.fillRect(0, 0, dk.width, dk.height);
      dg.globalCompositeOperation = 'destination-out';
      const hole = (cx, cy, r, k) => {
        const gr = dg.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
        gr.addColorStop(0, 'rgba(0,0,0,' + k + ')'); gr.addColorStop(0.6, 'rgba(0,0,0,' + (k * 0.7) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        dg.fillStyle = gr; dg.beginPath(); dg.arc(cx, cy, r, 0, TAU); dg.fill();
      };
      hole(lx, ly, L.r * s, 0.95);
      hole((x + this.ox) * s, (y + this.oy) * s, 80 * s, 0.9);
      for (const l of w.acorns) hole((lerp(l.prevX, l.x, a) + this.ox) * s, (lerp(l.prevY, l.y, a) + this.oy) * s, 40 * s, 0.75);
      dg.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true;
      g.drawImage(dk, 0, 0, this.c.width, this.c.height);
      this._logical();
      // warm lamp glow + acorn glows + obstacle rims (fade in with the dark)
      const k = Math.min(1, d / 0.62);
      g.globalCompositeOperation = 'lighter';
      const glow = (cx, cy, r, col, al) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
      glow(L.x + (x - p.x), L.y + (y - p.y), L.r * 0.7, '255,214,120', (0.16 * k).toFixed(3));
      for (const l of w.acorns) glow(lerp(l.prevX, l.x, a), lerp(l.prevY, l.y, a), 34, '170,255,150', (0.32 * k).toFixed(3));
      const wd = w.wind || {}, warnOn = wd.phase === 'warn' && Math.floor(this.t * 6) % 2 === 0, gustOn = wd.phase === 'gust';
      if ((warnOn || gustOn) && !RAW.Assets.custom.wall) {   // the fan lamps shine through the night
        const sw = this._wallScroll || 0; let base = -mod(sw, 1200); while (base > -this.ox) base -= 1200;
        for (; base < LW + this.ox; base += 1200) for (const fx of FANS) {
          const x = base + fx; if (x < -this.ox - 60 || x > LW + this.ox + 60) continue;
          glow(x, LAMP_Y, 40, warnOn ? '255,176,0' : '0,170,200', (0.75 * k).toFixed(3));
        }
      }
      g.globalCompositeOperation = 'source-over';
      if (k > 0.3) {   // obstacles get a soft warm glow that follows their shape, so they stay readable in the dark
        g.shadowColor = 'rgba(255,230,170,' + (0.55 * k).toFixed(3) + ')'; g.shadowBlur = 10 * this.px;
        g.globalAlpha = 0.35 * (k - 0.3) / 0.7;
        for (const o of w.obstacles) {
          const ox = lerp(o.prevX != null ? o.prevX : o.x, o.x, a);
          if (ox < -this.ox - 200 || ox > LW + this.ox + 200) continue;
          if (o.kind === 'hang') this._hanger(o, ox, a, true); else if (o.kind === 'stack') this._stack(o, ox, true); else this._vent(o, ox, true);
        }
        g.shadowBlur = 0; g.globalAlpha = 1;
      }
    }
    _tint() {
      const v = this.vis, cur = ZONE_INFO[v.cur];
      let col = cur.tint, al = cur.tintA;
      if (v.prev >= 0) { const pv = ZONE_INFO[v.prev]; col = mix(pv.tint, cur.tint, v.k); al = lerp(pv.tintA, cur.tintA, v.k); }
      const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = al; g.fillStyle = col; g.fillRect(0, 0, this.c.width, this.c.height); g.globalAlpha = 1;
    }

    _text(str, x, y, size, col, alpha, outline) {
      const g = this.g;
      g.font = '900 ' + size + 'px "Arial Rounded MT Bold","Segoe UI Black","Trebuchet MS",system-ui,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.globalAlpha = alpha == null ? 1 : alpha;
      g.lineJoin = 'round'; g.lineWidth = size * 0.22; g.strokeStyle = outline || '#ffffff'; g.strokeText(str, x, y);
      g.fillStyle = col; g.fillText(str, x, y);
      g.globalAlpha = 1;
    }
    _juice() {
      const g = this.g;
      for (const r of this.rings) {
        const k = r.t / r.life;
        g.strokeStyle = 'rgba(' + r.col + ',' + (1 - k).toFixed(3) + ')'; g.lineWidth = r.w * (1 - k) + 0.5;
        g.beginPath();
        if (r.flat) g.ellipse(r.x, r.y, (r.r + k * 26) * 1.7, (r.r + k * 26) * 0.35, 0, 0, TAU); else g.arc(r.x, r.y, r.r + k * 26, 0, TAU);
        g.stroke();
      }
      for (const f of this.flyers) {   // the caught acorn zips to the score
        const k = f.t / f.life, e = k * k, tx = 480, ty = 34 - this.oy * 0;
        const x = lerp(f.x, tx, e), y = lerp(f.y, ty, e) - Math.sin(k * Math.PI) * 40, s = 44 * (1 - k * 0.6);
        g.globalAlpha = 1 - k * 0.3;
        if (RAW.Assets.custom.acorn) { const [fw, fh] = RAW.Assets.fit('acorn', s, s); this._draw('custom:acorn', x - fw / 2, y - fh / 2, fw, fh); }
        else this._draw('acorn_' + f.sprite, x - s / 2, y - s / 2, s, s);
      }
      g.globalAlpha = 1;
      for (const t of this.texts) {
        const k = t.t / t.life, pop = Math.min(1, t.t / 0.12);
        const f = this.world && this.world.fox;
        const tx = t.follow && f ? f.x + t.dx : t.x, ty = t.follow && f ? Math.max(-this.oy + 100, f.y + t.dy) : t.y;
        this._text(t.text, tx, ty - k * 30, Math.round(t.size * (0.7 + 0.3 * pop)), t.col, k > 0.7 ? (1 - k) / 0.3 : 1);
      }
    }
    _gustArrow(w, a) {
      const gw = this.gustWarn, wd = w.wind; if (!gw || !wd) return;
      if (wd.phase !== 'warn' && wd.phase !== 'gust') return;
      const g = this.g, dir = wd.dir || gw.dir, ang = DIR_ANG[dir] || 0;
      const fx = lerp(w.fox.prevX != null ? w.fox.prevX : w.fox.x, w.fox.x, a), fy = lerp(w.fox.prevY, w.fox.y, a);
      const off = { up: [0, -78], down: [0, 78], back: [-92, -46], fwd: [100, -46] }[dir] || [0, -78];
      const x = fx + off[0] + (dir === 'up' || dir === 'down' ? 96 : 0), y = Math.max(180, Math.min(430, fy + off[1]));   // stay below the HUD wind sign
      const al = wd.phase === 'warn' ? 0.65 + 0.35 * Math.sin(this.t * 14) : 0.55 + 0.4 * (wd.k || 0);
      g.save(); g.translate(x, y); g.rotate(ang); g.scale(1.6, 1.6);
      g.globalAlpha = Math.max(0, al);
      g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 6 * this.px;
      g.fillStyle = '#ffd25a'; g.strokeStyle = '#1a605b'; g.lineWidth = 4.5; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(0, -22); g.lineTo(18, 0); g.lineTo(7, 0); g.lineTo(7, 20); g.lineTo(-7, 20); g.lineTo(-7, 0); g.lineTo(-18, 0); g.closePath();
      g.fill(); g.shadowBlur = 0; g.stroke();
      g.restore(); g.globalAlpha = 1;
    }

    _hud(w) {
      const g = this.g, sf = this.safe || { l: 0, r: 0, t: 0 };
      const left = Math.max(-this.ox + 14 + sf.l, -this.ox + 14), top = -this.oy + 12 + sf.t;
      const pill = (x, y, ww, hh) => {
        g.fillStyle = 'rgba(255,247,230,.72)'; g.strokeStyle = 'rgba(122,66,34,.35)'; g.lineWidth = 2;
        g.beginPath(); if (g.roundRect) g.roundRect(x, y, ww, hh, hh / 2); else g.rect(x, y, ww, hh); g.fill(); g.stroke();
      };
      pill(left - 8, top - 6, w.maxBatteries * 54 + 8, 42);
      // batteries
      for (let i = 0; i < w.maxBatteries; i++) {
        const full = i < w.batteries, x = left + i * 54, low = w.batteries === 1 && full && Math.floor(this.t * 3) % 2 === 0;
        g.globalAlpha = low ? 0.55 : 1;
        this._draw(full ? 'battery_full' : 'battery_empty', x, top, 48, 30);
      }
      g.globalAlpha = 1;
      // score (centre)
      this._text(String(w.score), 480, top + 26, 48, '#e0662a', 1, '#fff7e6');
      // day bar under the score: 4 zone segments + Rusty's position in the day
      const bw = 200, bx = 480 - bw / 2, by = top + 58;
      pill(bx - 14, by - 7, bw + 28, 22);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ZONE_INFO[i].banner; g.globalAlpha = i === w.zone ? 1 : 0.7;
        g.beginPath(); g.roundRect ? g.roundRect(bx + i * 50 + 2, by, 46, 8, 4) : g.rect(bx + i * 50 + 2, by, 46, 8); g.fill();
      }
      g.globalAlpha = 1;
      const mx = bx + (w.dayT || 0) * bw;
      g.fillStyle = '#fff'; g.strokeStyle = '#1d6763'; g.lineWidth = 2.5; g.beginPath(); g.arc(mx, by + 4, 7, 0, TAU); g.fill(); g.stroke();
      // acorns until the next battery (only when a battery is missing)
      // the wind sign under the chapter bar: which way the fans blow next
      const wd = w.wind;
      if (wd && (wd.phase === 'warn' || wd.phase === 'gust') && DIR_ANG[wd.dir] != null) {
        const sx2 = 480, sy2 = by + 40, blink = wd.phase === 'warn' && Math.floor(this.t * 6) % 2 === 1;
        g.fillStyle = blink ? 'rgba(255,214,90,.95)' : 'rgba(255,247,230,.85)'; g.strokeStyle = '#1a605b'; g.lineWidth = 2.5;
        g.beginPath(); g.roundRect ? g.roundRect(sx2 - 80, sy2 - 20, 160, 40, 13) : g.rect(sx2 - 80, sy2 - 20, 160, 40); g.fill(); g.stroke();
        g.save(); g.translate(sx2 - 54, sy2); g.rotate(DIR_ANG[wd.dir]); g.scale(0.7, 0.7);
        g.fillStyle = '#36aca4'; g.strokeStyle = '#1a605b'; g.lineWidth = 4; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(0, -22); g.lineTo(18, 0); g.lineTo(7, 0); g.lineTo(7, 20); g.lineTo(-7, 20); g.lineTo(-7, 0); g.lineTo(-18, 0); g.closePath(); g.fill(); g.stroke();
        g.restore();
        this._text({ up: 'Lift!', down: 'Push!', back: 'Slow!', fwd: 'Whoosh!' }[wd.dir], sx2 + 18, sy2 + 1, 20, '#1a605b', 1, '#fff7e6');
      }
      if (w.batteries < w.maxBatteries) {
        const per = (w.cfg && w.cfg.acornsPerBattery) || 15, left2 = per - (w.acornCount % per);
        this._text('🔋 in ' + left2 + ' acorns', left + w.maxBatteries * 27 - 4, top + 50, 15, '#2f6e3a', 0.9, '#fff7e6');
      }
    }
    _banner() {
      const b = this.banner, k = b.t, al = k < 0.25 ? k / 0.25 : k > 1.8 ? Math.max(0, 1 - (k - 1.8) / 0.6) : 1;
      const col = ZONE_INFO[b.zone].banner, y = 170;
      const sz = Math.round(44 * (0.85 + 0.15 * Math.min(1, k / 0.25)));
      this._text(b.text, 600, y, sz, col, al, '#fffaf0');
      if (b.sub) this._text(b.sub, 600, y - 40, 24, '#3f5a52', al, '#fffaf0');
    }
    _readyPrompt(w) {
      const g = this.g, p = w.fox, bob = Math.sin(this.t * 4) * 6;
      const isTouch = RAW.Game && RAW.Game.isTouch;
      this._text(isTouch ? 'Tap to fly!' : 'Tap, click or Space to fly!', 560, 330 + bob, 34, '#1d6763', 1, '#fffaf0');
      this._text('Catch the acorns, ride the fan winds!', 560, 374, 20, '#3f5a52', 0.95, '#fffaf0');
      // a little tapping hand: a circle pulse
      const k = (this.t % 1);
      g.strokeStyle = 'rgba(29,103,99,' + (1 - k).toFixed(3) + ')'; g.lineWidth = 4;
      g.beginPath(); g.arc(p.x, p.y + 92, 12 + k * 18, 0, TAU); g.stroke();
    }
    _debug(w) {
      const g = this.g; g.lineWidth = 2;
      for (const s of w.hitShapes()) {
        g.strokeStyle = s.tag === 'fox' ? '#00e' : s.tag === 'acorn' ? '#0a0' : s.tag === 'steam' ? '#0aa' : '#e00';
        g.beginPath();
        if (s.kind === 'circle') g.arc(s.x, s.y, s.r, 0, TAU);
        else if (s.kind === 'rect') g.rect(s.x, s.y, s.w, s.h);
        else { g.lineWidth = s.r * 2; g.globalAlpha = 0.35; g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke(); g.globalAlpha = 1; g.lineWidth = 2; continue; }
        g.stroke();
      }
    }
  }
  RAW.Renderer = Renderer;
})(window.RAW = window.RAW || {});
