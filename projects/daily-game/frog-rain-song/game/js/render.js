/* PRS.Renderer — draws Plink's Rain Song on a canvas.
 * The 960×540 logical stage is fitted with "contain"; the letterbox is filled by drawing the tileable
 * garden layers wider, so platforms can be seen sliding in on wide phones.
 * Order: sky → back particles → far → mid → windsock posts → ducklings → mid particles → platforms → notes → Plink
 *        → water → darkness + lantern → tint → front particles → juice → wind arrow → HUD → banner.
 * Rendering is interpolated between fixed simulation steps (w.alpha). */
(function (PRS) {
  'use strict';
  const LW = 960, LH = 540, WATER_Y = 488;
  const TAU = Math.PI * 2;
  const ZONE_INFO = [
    { key: 'gate', name: 'The Garden Gate', tint: '#c8d4e0', tintA: 0.08, banner: '#3f8f89', sky: '#aebdcc', deep: '#2e7f86' },
    { key: 'pond', name: 'The Lily Pond', tint: '#bfe4e6', tintA: 0.06, banner: '#2f8fb4', sky: '#bad8e9', deep: '#2a8193' },
    { key: 'patch', name: 'The Pumpkin Patch', tint: '#f6c0b0', tintA: 0.12, banner: '#a8609a', sky: '#d8a6b8', deep: '#6d6a86' },
    { key: 'night', name: 'The Firefly Night', tint: '#3a4a8c', tintA: 0.18, banner: '#6f7fd6', sky: '#26346a', deep: '#17224a' }
  ];
  const DIR_ANG = { up: 0, fwd: Math.PI / 2, down: Math.PI, back: -Math.PI / 2 };   // arrow rotation (arrow drawn pointing up)
  const PAGE_T = 1.5;   // s, storybook page turn between chapters
  const PART_AR = { raindrop: 3, wind: 16 / 120 };   // height / width for non-square particles
  const PART_SRC = { raindrop: [10, 30], wind: [120, 16], drop: [16, 16], firefly: [16, 16], petal: [16, 16], leaf: [24, 24], sparkle: [32, 32], mist: [64, 64] };
  const PAR = { sky: 0.05, far: 0.3, mid: 0.6, water: 1 };
  const SOCK_SPAN = 1500, SOCK_X = 700;   // windsock posts on the mid bank, one per 1500 px (parallax 0.6)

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
      this._spr = { clear: () => PRS.Assets._cache.clear() };
      this.dk = document.createElement('canvas'); this.dg = this.dk.getContext('2d');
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
      PRS.Assets.setScale(px);
      this._bgCache = {};
      this._measureHud();
      this.prewarm(this.vis.cur);
    }
    _measureHud() {
      const k = 1 / this.cssScale, i = this.insets || {};
      this.safe = { l: (i.left || 0) * k, r: (i.right || 0) * k, t: (i.top || 0) * k, b: (i.bottom || 0) * k };
    }
    toLogical(cx, cy) { return [cx / this.cssScale - this.ox, cy / this.cssScale - this.oy]; }

    attach(world, weather) { this.world = world; this.weather = weather; this.texts.length = 0; this.rings.length = 0; this.flyers.length = 0; this.shake = 0; this.flash = 0; this.gustWarn = null; }
    setLevel(zone, instant) {
      zone = mod(zone, 4);
      if (instant || zone === this.vis.cur) { this.vis = { cur: zone, prev: -1, k: 1 }; }
      else this.vis = { cur: zone, prev: this.vis.cur, k: 0 };
      this.prewarm(zone); this.prewarm((zone + 1) % 4);
      // keep only the layers of the two chapters on screen (and the next one)
      const keep = [zone, (zone + 1) % 4, this.vis.prev].filter(z => z >= 0).map(z => ZONE_INFO[z].key);
      for (const k in this._bgCache) { const m = /^(sky|far|mid|water)_(\w+)@/.exec(k); if (m && !keep.includes(m[2])) delete this._bgCache[k]; }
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
      let src = PRS.Assets.img[key];
      if (!src) return null;
      c = document.createElement('canvas');
      c.width = Math.round(w * this.px); c.height = Math.round(h * this.px);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      this._bgCache[ck] = c;
      return c;
    }

    prewarm(zone) {
      const k = ZONE_INFO[zone].key;
      const go = () => { this._layer('sky_' + k, 960, 540); this._layer('far_' + k, 1200, 540); this._layer('mid_' + k, 1200, 540); this._layer('water_' + k, 600, 60); };
      const ric = window.requestIdleCallback || (f => setTimeout(f, 30));
      ric(go, { timeout: 400 });
    }
    /* A player's garden picture: scaled to the stage height and tiled with every second copy mirrored (seamless). */
    _customBg() {
      const A = PRS.Assets, src = A.custom.garden;
      if (!src) return null;
      const ck = 'cg@' + this.px.toFixed(4) + '|' + (A._ver || 0);
      if (this._bgCache[ck]) return this._bgCache[ck];
      for (const k in this._bgCache) if (k.startsWith('cg@')) delete this._bgCache[k];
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
          case 'hop':
            this.rings.push({ x: e.x, y: e.y, r: 8, t: 0, life: 0.3, col: '255,255,255', w: 3, flat: true });
            if (e.n === 2 && wx) wx.burst('sparkle', e.x, e.y - 30, 4);
            break;
          case 'land':
            if (wx) wx.burst('drop', e.x, e.y, e.kind === 'pad' ? 6 : 3);
            if (e.kind === 'pad' || e.kind === 'stone') this.rings.push({ x: e.x, y: WATER_Y + 2, r: 20, t: 0, life: 0.8, col: '255,255,255', w: 3, flat: true });
            break;
          case 'bounce':
            this.texts = this.texts.filter(t => !t.follow);
            this.texts.push({ follow: true, dx: 40, dy: -120, x: 0, y: 0, text: 'Boing!', t: 0, life: 0.8, col: '#8a55d8', size: 30 });
            break;
          case 'note':
            if (wx) wx.burst('sparkle', e.x, e.y, 7);
            { const live = this.texts.find(t => t.plus && t.t < 0.6);   // notes caught a few frames apart: one "+N"
              if (live) { live.plus++; live.text = '+' + live.plus; live.t = 0; live.size = Math.min(38, live.size + 2); }
              else this.texts.push({ x: e.x + 30, y: Math.max(-this.oy + 110, e.y - 70), text: '+1', plus: 1, t: 0, life: 0.8, col: '#d63c8c', size: 30 }); }
            this.rings.push({ x: e.x, y: e.y, r: 16, t: 0, life: 0.35, col: '255,220,250', w: 4 });
            this.flyers.push({ x: e.x, y: e.y, sprite: e.sprite, t: 0, life: 0.55 });
            break;
          case 'splash':
            if (wx) wx.splash(e.x, WATER_Y, 14);
            this.rings.push({ x: e.x, y: WATER_Y + 2, r: 24, t: 0, life: 0.9, col: '255,255,255', w: 4, flat: true });
            if (e.cost !== false) {
              this.shake = 0.28; this.flash = 0.18;
              this.texts = this.texts.filter(t => !t.follow);
              this.texts.push({ follow: true, dx: 46, dy: -130, x: 0, y: 0, text: 'Splash!', t: 0, life: 0.9, col: '#1f7fbf', size: 32 });
            }
            break;
          case 'heart': this.texts.push({ x: w.frog.x, y: Math.max(-this.oy + 120, w.frog.y - 150), text: 'Heart +1!', t: 0, life: 1.3, col: '#2f9e44', size: 30 }); break;
          case 'gustWarn': this.gustWarn = { dir: e.dir, t: 0 }; break;
          case 'gust': if (wx) wx.gust(e.dir); break;
          case 'gustEnd': if (wx) wx.calm(); this.gustWarn = null; break;
          case 'levelUp': this.showBanner(e.zone); if (e.clean && !e.skip) this.texts.push({ x: 600, y: 230, text: 'No splashes! +5', t: 0, life: 1.8, col: '#e08a1e', size: 36 }); break;
          case 'down': this.texts = this.texts.filter(t => !t.follow); this.texts.push({ follow: true, dx: 50, dy: -130, x: 0, y: 0, text: 'Zzz…', t: 0, life: 1.6, col: '#6f7fd6', size: 32 }); break;
        }
      }
    }

    update(dt) {
      this.t += dt;
      const w = this.world, wx = this.weather;
      if (wx && w) wx.update(dt, w.scrollSpeed, w.wind);
      if (this.vis.k < 1) { this.vis.k = Math.min(1, this.vis.k + dt / PAGE_T); if (this.vis.k >= 1) this.vis.prev = -1; }
      for (const a of [this.texts, this.rings, this.flyers]) { for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t >= a[i].life) a.splice(i, 1); } }
      this.shake = Math.max(0, this.shake - dt); this.flash = Math.max(0, this.flash - dt);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.4) this.banner = null; }
      if (this.gustWarn) this.gustWarn.t += dt;
      // rings ride the scrolling garden
      if (w && w.scrollSpeed) for (const r of this.rings) if (r.flat) r.x -= w.scrollSpeed * dt * (r.y > WATER_Y - 10 ? 1 : 0);
    }

    // ------------------------------------------------------------------ drawing helpers
    _draw(key, x, y, w, h) { const s = PRS.Assets.sprite(key, w, h); if (s) this.g.drawImage(s, x, y, w, h); }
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
      this._mode = mode;
      if (!w) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#aebdcc'; g.fillRect(0, 0, this.c.width, this.c.height); return; }
      const a = w.alpha || 0, A = PRS.Assets;
      const scroll = w.scroll - w.scrollSpeed * (1 - a) * (w.cfg ? w.cfg.step : 1 / 120);
      const vis = this.vis, z = vis.cur, zi = ZONE_INFO[z];
      let sx = 0, sy = 0;
      if (this.shake > 0) { const s = this.shake / 0.28 * 6; sx = Math.sin(this.t * 71) * s; sy = Math.cos(this.t * 53) * s * 0.6; }
      const ox0 = this.ox, oy0 = this.oy; this.ox += sx; this.oy += sy;

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = zi.sky; g.fillRect(0, 0, this.c.width, this.c.height);

      // 1. scenery. Between chapters the old chapter is a storybook page that turns away (right → left).
      const cb = this._customBg();
      if (!cb) {
        this._scenery(z, scroll, true);
        if (vis.prev >= 0 && vis.k < 1) this._pageTurn(vis.prev, scroll, vis.k);
      } else {
        this._tileC(cb, cb.tw, scroll * PAR.far, 0);
        this._logical();
        g.globalAlpha = 0.6; this._particles('back'); g.globalAlpha = 1;
        this._socks(scroll);
      }
      if (this.oy > 0.5) this._bandTop();
      this._logical();
      this._particles('mid');
      // 2. platforms
      const drawPlats = pads => { for (const P of w.plats) {
        if ((P.kind === 'pad') !== pads) continue;
        const x = lerp(P.prevX != null ? P.prevX : P.x, P.x, a);
        if (x < -this.ox - 200 || x > LW + this.ox + 200) continue;
        this._plat(P, x, lerp(P.prevTop != null ? P.prevTop : P.top, P.top, a));
      } };
      drawPlats(false);
      const onPad = w.frog.onGround && w.plats.some(P => P.id === w.frog.plat && P.kind === 'pad');
      // 3. notes
      const custNote = A.custom.note;
      for (const n of w.notes) {
        const x = lerp(n.prevX, n.x, a), y = lerp(n.prevY, n.y, a), r = lerp(n.prevRot != null ? n.prevRot : n.rot, n.rot, a) || 0;
        if (x < -this.ox - 60 || x > LW + this.ox + 60) continue;
        g.save(); g.translate(x, y); g.rotate(r);
        if (custNote) {
          const hg = g.createRadialGradient(0, 0, 0, 0, 0, 30); hg.addColorStop(0, 'rgba(255,250,240,.6)'); hg.addColorStop(1, 'rgba(255,250,240,0)');
          g.fillStyle = hg; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
          const [fw, fh] = A.fit('note', 48, 48); this._draw('custom:note', -fw / 2, -fh / 2, fw, fh); }
        else this._draw('note_' + n.sprite, -22, -22, 44, 44);
        g.restore();
      }
      // 4. Plink (in front of the water while he sits on a lily pad)
      if (!onPad) this._frog(w, a);
      // 5. water in front (platform bottoms read as submerged)
      if (cb) { g.globalAlpha = 1; }
      this._tile('water_' + zi.key, 600, 60, scroll * PAR.water, 480);
      if (vis.prev >= 0 && vis.k < 1) {   // the old water fades with the turning page
        this._tile('water_' + ZONE_INFO[vis.prev].key, 600, 60, scroll * PAR.water, 480, 1 - vis.k);
      }
      if (this.VH - this.oy - LH > 0.5) this._bandBottom(zi);
      this._logical();
      this._ripples();
      drawPlats(true);   // lily pads float ON the water
      if (onPad) this._frog(w, a);
      // 6. darkness + lantern, tint
      this._night(w, a);
      this._tint();
      this._logical();
      // 7. front particles, juice, gust warning
      this._particles('front');
      this._juice();
      this._gustArrow(w, a);
      if (this.debugView || PRS.Game && PRS.Game.debugView) this._debug(w);
      this.ox = ox0; this.oy = oy0;
      this._logical();
      // 8. HUD + banner + ready prompt
      if (mode !== 'title' && mode !== 'over') this._hud(w);
      if (this.banner && mode !== 'title') this._banner();
      if (w.phase === 'ready' && (mode === 'playing' || mode === 'ready' || mode === 'paused')) this._readyPrompt(w);
      if (this.flash > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(120,190,255,' + (this.flash / 0.18 * 0.16).toFixed(3) + ')'; g.fillRect(0, 0, this.c.width, this.c.height); }
    }

    _scenery(zone, scroll, parts) {
      const k = ZONE_INFO[zone].key;
      this._tile('sky_' + k, 960, 540, scroll * PAR.sky, 0);
      this._logical();
      if (parts) this._particles('back');
      this._tile('far_' + k, 1200, 540, scroll * PAR.far, 0);
      this._tile('mid_' + k, 1200, 540, scroll * PAR.mid, 0);
      this._logical();
      { const g = this.g, gr = g.createLinearGradient(0, 436, 0, WATER_Y);
        gr.addColorStop(0, 'rgba(70,140,175,0)'); gr.addColorStop(1, zone === 3 ? 'rgba(30,50,110,.55)' : 'rgba(70,140,175,.5)');
        g.fillStyle = gr; g.fillRect(-this.ox - 2, 436, this.VW + 4, WATER_Y - 436 + 1); }
      this._socks(scroll);
      if (zone <= 1) this._ducks(scroll, zone);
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

    /* Windsock posts on the bank: the sock turns and fills with the wind (the twist's main in-world cue). */
    _socks(scroll) {
      const g = this.g, wd = (this.world && this.world.wind) || {}, s = scroll * PAR.mid;
      let start = -mod(s, SOCK_SPAN) + SOCK_X;
      while (start > -this.ox) start -= SOCK_SPAN;
      const hx = wd.sock || 0, vert = wd.dir === 'up' ? -1 : wd.dir === 'down' ? 1 : 0;
      const vk = (wd.phase === 'gust' || wd.phase === 'warn') ? (wd.k || 0) : 0;
      const str = Math.min(1, Math.max(Math.abs(hx), vk));
      // a hanging sock (0.35, 1) blends toward the wind direction as it fills
      let dx = hx === 0 && vert === 0 ? 0.35 : (Math.abs(hx) > 0.05 ? Math.sign(hx) : 0.3), dy = vert;
      if (vert && Math.abs(hx) < 0.3) dx = 0.25;
      let vx = lerp(0.35, dx, str), vy = lerp(1, dy, str);
      const ang = Math.atan2(vy, vx) + Math.sin(this.t * (5 + 6 * str)) * (0.05 + 0.06 * str);
      const fx = this.world ? this.world.frog.x : 280;
      for (let x = start; x < LW + this.ox + 100; x += SOCK_SPAN) {
        if (x < -this.ox - 100) continue;
        g.globalAlpha = Math.abs(x - fx) < 140 ? 0.5 + 0.5 * Math.abs(x - fx) / 140 : 1;
        g.fillStyle = '#7a5a3a'; g.fillRect(x - 4, 286, 8, 194);
        g.fillStyle = '#a07a50'; g.fillRect(x - 4, 286, 3, 194);
        g.fillStyle = '#5e4630'; g.beginPath(); g.arc(x, 286, 6, 0, TAU); g.fill();
        g.save(); g.translate(x, 290); g.rotate(ang); g.scale(0.55 + 0.45 * str, 0.9 + 0.1 * str);
        this._draw('windsock', -10, -32, 160, 64);
        g.restore();
        g.globalAlpha = 1;
      }
    }
    /* Ducklings paddle along the far bank (decor, behind the play band; never where Plink lands). */
    _ducks(scroll, zone) {
      const g = this.g, par = 0.45, span = zone === 1 ? 900 : 1600, s = scroll * par;
      let start = -mod(s, span) + 260;
      while (start > -this.ox) start -= span;
      for (let x = start; x < LW + this.ox + 60; x += span) {
        const n = Math.round((x + s) / span), fr = Math.floor(this.t * 1.5 + n) % 2;
        g.save(); g.translate(x, 456 + Math.sin(this.t * 2 + n) * 1.5); g.scale(0.42, 0.42);
        this._draw('duck_' + fr, -45, -62, 90, 80);
        g.restore();
      }
    }

    _particles(layer) {
      const wx = this.weather; if (!wx) return;
      const g = this.g, base = g.globalAlpha;
      for (const p of wx.particles) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        const ar = PART_AR[p.sprite] || 1, w = p.size, h = p.size * ar;
        const s = PRS.Assets.sprite('p_' + p.sprite, ...(PART_SRC[p.sprite] || [32, 32]));
        if (!s) continue;
        g.globalAlpha = Math.min(1, p.alpha) * base;
        if (p.rot || (p.flipX != null && p.flipX !== 1)) {
          g.save(); g.translate(p.x, p.y); if (p.rot) g.rotate(p.rot); if (p.flipX != null && p.flipX !== 1) g.scale(p.flipX || 1, 1);
          g.drawImage(s, -w / 2, -h / 2, w, h); g.restore();
        } else g.drawImage(s, p.x - w / 2, p.y - h / 2, w, h);
      }
      g.globalAlpha = base;
    }

    _plat(P, x, top) {
      const g = this.g, d = PRS.PLATS[P.kind]; if (!d) return;
      const sq = P.kind === 'mush' ? (P.squash || 0) : 0;
      // a soft ripple ring where it meets the water
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, WATER_Y + 3, d.halfW + 14 + Math.sin(this.t * 2 + P.id) * 3, 5, 0, 0, TAU); g.stroke();
      const y0 = top - d.topY;
      if (sq > 0.01) {
        const bottom = y0 + d.h, syk = 1 - 0.14 * sq, sxk = 1 + 0.1 * sq;
        g.save(); g.translate(x, bottom); g.scale(sxk, syk); this._draw('plat_' + P.kind, -d.w / 2, -d.h, d.w, d.h); g.restore();
      } else this._draw('plat_' + P.kind, x - d.w / 2, y0, d.w, d.h);
      if (P.kind === 'pad') { g.strokeStyle = 'rgba(234,255,200,.85)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, top + 2, d.halfW + 2, 6, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); }
      if (P.nap) { g.globalAlpha = 0.5; this._text('z', x + 40, top - 70 - (this.t * 20) % 30, 18, '#6f7fd6', 0.6); g.globalAlpha = 1; }
    }
    _ripples() {
      const g = this.g;
      for (const r of this.rings) {
        if (!r.flat || r.y < WATER_Y - 10) continue;
        const k = r.t / r.life;
        g.strokeStyle = 'rgba(' + r.col + ',' + (0.8 * (1 - k)).toFixed(3) + ')'; g.lineWidth = r.w * (1 - k) + 0.5;
        g.beginPath(); g.ellipse(r.x, r.y, (r.r + k * 50) * 1.6, (r.r + k * 50) * 0.22, 0, 0, TAU); g.stroke();
      }
    }

    _frog(w, a) {
      const g = this.g, p = w.frog, A = PRS.Assets;
      const x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a), rot = lerp(p.prevRot, p.rot, a);
      // shadow on what is under him: the platform below, or the water
      let floor = WATER_Y + 2;
      for (const P of w.plats) { const d = PRS.PLATS[P.kind]; if (d && Math.abs(P.x - x) < d.halfW + 6 && P.top >= y - 2 && P.top < floor) floor = P.top; }
      const hgt = Math.max(0, floor - y), k = Math.max(0.25, 1 - hgt / 360);
      g.fillStyle = 'rgba(30,50,40,' + (0.25 * k).toFixed(3) + ')'; g.beginPath(); g.ellipse(x, floor + 2, 30 * k + 6, 5 * k + 1, 0, 0, TAU); g.fill();
      if (p.hurtT > 0 && p.state !== 'sleep' && Math.floor(p.hurtT * 10) % 2 === 1) g.globalAlpha = 0.78;
      const sq = p.squash || 1, sxk = 1 + (1 - sq) * 0.8;
      g.save(); g.translate(x, y); g.scale(sxk, sq); g.translate(0, -40); g.rotate(rot);
      if (A.custom.frog) {
        const [fw, fh] = A.fit('frog', 92, 92), bob = p.onGround ? Math.sin(this.t * 5) * 2 : 0;
        this._draw('custom:frog', -fw / 2, -fh / 2 - 4 + bob, fw, fh);
        // little red boots so a photo still hops
        g.fillStyle = '#ff6236'; g.strokeStyle = '#a8361a'; g.lineWidth = 3;
        const spread = p.onGround ? 14 : 20;
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * spread, fh / 2 - 4 + bob, 11, 7, 0, 0, TAU); g.fill(); g.stroke(); }
      } else {
        const st = p.state || 'sit', key = 'frog_' + (['sit', 'crouch', 'jump', 'fall', 'splash', 'sleep'].includes(st) ? st : 'sit');
        this._draw(key, -60, -72, 120, 120);
      }
      g.restore(); g.globalAlpha = 1;
    }

    /* Night: a soft dark overlay with holes where the firefly lantern, Plink and the notes are; fireflies glow over it. */
    _night(w, a) {
      let d = w.darkness || 0;
      if (this.vis.prev >= 0 && this.vis.cur === 3) d *= this.vis.k;
      if (d < 0.01) return;
      const g = this.g, dk = this.dk, dg = this.dg, s = dk.width / this.VW;
      const p = w.frog, x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a);
      const L = w.lamp || { x, y: y - 100, r: 190 };
      const lx = (L.x + (x - p.x) + this.ox) * s, ly = (L.y + (y - p.y) + this.oy) * s;
      dg.setTransform(1, 0, 0, 1, 0, 0); dg.globalCompositeOperation = 'source-over';
      dg.clearRect(0, 0, dk.width, dk.height);
      dg.fillStyle = 'rgba(10,16,48,' + d.toFixed(3) + ')'; dg.fillRect(0, 0, dk.width, dk.height);
      dg.globalCompositeOperation = 'destination-out';
      const hole = (cx, cy, r, k) => {
        const gr = dg.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
        gr.addColorStop(0, 'rgba(0,0,0,' + k + ')'); gr.addColorStop(0.6, 'rgba(0,0,0,' + (k * 0.7) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        dg.fillStyle = gr; dg.beginPath(); dg.arc(cx, cy, r, 0, TAU); dg.fill();
      };
      hole(lx, ly, (L.r || 190) * s, 0.95);
      hole((x + this.ox) * s, (y - 40 + this.oy) * s, 80 * s, 0.9);
      for (const n of w.notes) hole((lerp(n.prevX, n.x, a) + this.ox) * s, (lerp(n.prevY, n.y, a) + this.oy) * s, 40 * s, 0.75);
      dg.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true;
      g.drawImage(dk, 0, 0, this.c.width, this.c.height);
      this._logical();
      const k = Math.min(1, d / 0.45);
      g.globalCompositeOperation = 'lighter';
      const glow = (cx, cy, r, col, al) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
      const lxl = L.x + (x - p.x), lyl = L.y + (y - p.y);
      glow(lxl, lyl, (L.r || 190) * 0.6, '255,220,120', (0.16 * k).toFixed(3));
      glow(lxl, lyl, 16, '255,240,170', (0.9 * k).toFixed(3));
      for (const n of w.notes) glow(lerp(n.prevX, n.x, a), lerp(n.prevY, n.y, a), 32, '230,190,255', (0.3 * k).toFixed(3));
      // fireflies shine through the dark
      const wx = this.weather;
      if (wx) for (const q of wx.particles) if (q.sprite === 'firefly' && q.alpha > 0.05) glow(q.x, q.y, q.size * 1.6, '255,236,140', (0.5 * k * Math.min(1, q.alpha)).toFixed(3));
      g.globalCompositeOperation = 'source-over';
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
        if (PRS.Assets.custom.note) { const [fw, fh] = PRS.Assets.fit('note', s, s); this._draw('custom:note', x - fw / 2, y - fh / 2, fw, fh); }
        else this._draw('note_' + f.sprite, x - s / 2, y - s / 2, s, s);
      }
      g.globalAlpha = 1;
      if (this._mode !== 'title') for (const t of this.texts) {
        const k = t.t / t.life, pop = Math.min(1, t.t / 0.12);
        const f = this.world && this.world.frog;
        const tx = t.follow && f ? f.x + t.dx : t.x, ty = t.follow && f ? Math.max(-this.oy + 100, f.y + t.dy) : t.y;
        this._text(t.text, tx, ty - k * 30, Math.round(t.size * (0.7 + 0.3 * pop)), t.col, k > 0.7 ? (1 - k) / 0.3 : 1);
      }
    }

    _gustArrow(w, a) {
      const gw = this.gustWarn, wd = w.wind; if (!gw || !wd) return;
      if (wd.phase !== 'warn' && wd.phase !== 'gust') return;
      const g = this.g, dir = wd.dir || gw.dir, ang = DIR_ANG[dir] || 0;
      const fx = lerp(w.frog.prevX != null ? w.frog.prevX : w.frog.x, w.frog.x, a), fy = lerp(w.frog.prevY, w.frog.y, a);
      const off = { up: [0, -150], down: [0, 40], back: [-92, -90], fwd: [100, -90] }[dir] || [0, -78];
      const x = fx + off[0] + (dir === 'up' || dir === 'down' ? 96 : 0), y = Math.max(180, Math.min(430, fy + off[1]));   // stay below the HUD wind sign
      const al = wd.phase === 'warn' ? 0.8 + 0.2 * Math.sin(this.t * 14) : 0.65 + 0.35 * (wd.k || 0);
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
        g.fillStyle = 'rgba(250,255,250,.74)'; g.strokeStyle = 'rgba(40,100,80,.35)'; g.lineWidth = 2;
        g.beginPath(); if (g.roundRect) g.roundRect(x, y, ww, hh, hh / 2); else g.rect(x, y, ww, hh); g.fill(); g.stroke();
      };
      const mh = w.maxHearts || 3;
      pill(left - 8, top - 6, mh * 46 + 10, 46);
      for (let i = 0; i < mh; i++) {
        const full = i < w.hearts, x = left + i * 46, low = w.hearts === 1 && full && Math.floor(this.t * 3) % 2 === 0;
        g.globalAlpha = low ? 0.55 : 1;
        this._draw(full ? 'heart_full' : 'heart_empty', x, top, 40, 35);
      }
      g.globalAlpha = 1;
      this._text(String(w.score), 480, top + 26, 48, '#d63c8c', 1, '#fffaf6');
      // chapter bar under the score: 4 chapter segments + Plink's place in the book
      const bw = 200, bx = 480 - bw / 2, by = top + 58;
      pill(bx - 14, by - 7, bw + 28, 22);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ZONE_INFO[i].banner; g.globalAlpha = i === w.zone % 4 ? 1 : 0.6;
        g.beginPath(); g.roundRect ? g.roundRect(bx + i * 50 + 2, by, 46, 8, 4) : g.rect(bx + i * 50 + 2, by, 46, 8); g.fill();
      }
      g.globalAlpha = 1;
      const mx = bx + (w.dayT || 0) * bw;
      g.fillStyle = '#ffd233'; g.strokeStyle = '#b87a08'; g.lineWidth = 2.5; g.beginPath(); g.arc(mx, by + 4, 7, 0, TAU); g.fill(); g.stroke();
      // the wind sign under the chapter bar: which way the wind blows next
      const wd = w.wind;
      if (wd && (wd.phase === 'warn' || wd.phase === 'gust') && DIR_ANG[wd.dir] != null) {
        const sx2 = 480, sy2 = by + 40, blink = wd.phase === 'warn' && Math.floor(this.t * 6) % 2 === 1;
        g.fillStyle = blink ? 'rgba(255,214,90,.95)' : 'rgba(250,255,250,.88)'; g.strokeStyle = '#1a605b'; g.lineWidth = 2.5;
        g.beginPath(); g.roundRect ? g.roundRect(sx2 - 84, sy2 - 20, 168, 40, 13) : g.rect(sx2 - 84, sy2 - 20, 168, 40); g.fill(); g.stroke();
        g.save(); g.translate(sx2 - 58, sy2); g.rotate(DIR_ANG[wd.dir]); g.scale(0.7, 0.7);
        g.fillStyle = '#36aca4'; g.strokeStyle = '#1a605b'; g.lineWidth = 4; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(0, -22); g.lineTo(18, 0); g.lineTo(7, 0); g.lineTo(7, 20); g.lineTo(-7, 20); g.lineTo(-7, 0); g.lineTo(-18, 0); g.closePath(); g.fill(); g.stroke();
        g.restore();
        this._text({ up: 'Floaty!', down: 'Heavy!', back: 'Slow!', fwd: 'Whoosh!' }[wd.dir], sx2 + 18, sy2 + 1, 20, '#1a605b', 1, '#fffaf6');
      }
      if (w.phase === 'playing' && w.hearts < mh && w.cfg && w.cfg.notesPerHeart) {
        const per = w.cfg.notesPerHeart, left2 = per - (w.noteCount % per);
        this._text('♥ in ' + left2 + ' notes', left + mh * 23 - 4, top + 56, 17, '#2f6e3a', 0.9, '#fffaf6');
      }
    }
    _banner() {
      const b = this.banner, k = b.t, al = k < 0.25 ? k / 0.25 : k > 1.8 ? Math.max(0, 1 - (k - 1.8) / 0.6) : 1;
      const col = ZONE_INFO[b.zone].banner, y = 190, turning = this.vis.prev >= 0 && this.vis.k < 1;
      const sz = Math.round(44 * (0.85 + 0.15 * Math.min(1, k / 0.25)));
      this._text(b.text, 600, y, sz, col, al, '#fffaf0');
      if (b.sub && !turning) this._text(b.sub, 600, y - 40, 24, '#3f5a52', al, '#fffaf0');
    }
    _readyPrompt(w) {
      const g = this.g, p = w.frog, bob = Math.sin(this.t * 4) * 6;
      const isTouch = PRS.Game && PRS.Game.isTouch;
      this._text(isTouch ? 'Tap to hop!' : 'Tap, click or Space to hop!', 600, 250 + bob, 34, '#1d6763', 1, '#fffaf0');
      this._text('Tap again in the air for a double hop', 600, 294, 20, '#3f5a52', 0.95, '#fffaf0');
      this._text('Catch the notes, watch the windsock!', 600, 322, 20, '#3f5a52', 0.95, '#fffaf0');
      const k = (this.t % 1);
      g.strokeStyle = 'rgba(29,103,99,' + (1 - k).toFixed(3) + ')'; g.lineWidth = 4;
      g.beginPath(); g.arc(p.x, p.y - 150, 12 + k * 18, 0, TAU); g.stroke();
    }
    _skyTop(key) {
      this._skyTopC = this._skyTopC || {};
      if (this._skyTopC[key]) return this._skyTopC[key];
      const im = PRS.Assets.img['sky_' + key]; if (!im) return null;
      try {
        const c = document.createElement('canvas'); c.width = 96; c.height = 54;
        const q = c.getContext('2d'); q.drawImage(im, 0, 0, 96, 54);
        const d = q.getImageData(0, 0, 96, 1).data; let r = 0, gg = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4, hx = v => Math.round(v / n).toString(16).padStart(2, '0');
        return (this._skyTopC[key] = '#' + hx(r) + hx(gg) + hx(b));
      } catch (e) { return null; }
    }
    _bandTop() {
      const g = this.g, zi = ZONE_INFO[this.vis.cur];
      g.setTransform(1, 0, 0, 1, 0, 0);
      const h = Math.round((this.oy + 2) * this.px);
      const top = this._skyTop(zi.key) || zi.sky;   // the sky tile's own top colour: no seam
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, mix(top, '#000000', 0.15)); gr.addColorStop(1, top);
      g.fillStyle = gr; g.fillRect(0, 0, this.c.width, h);
    }
    _bandBottom(zi) {
      const g = this.g;
      this._logical();
      const y0 = LH - 1, x0 = -this.ox - 2, wv = this.VW + 4, hh = this.VH - this.oy - LH + 2;
      const gr = g.createLinearGradient(0, y0, 0, y0 + Math.max(60, hh));
      gr.addColorStop(0, zi.deep); gr.addColorStop(1, mix(zi.deep, '#0b1530', 0.55));
      g.fillStyle = gr; g.fillRect(x0, y0, wv, hh);
      // gentle light bands under the water
      g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 3;
      for (let yy = y0 + 30, i = 0; yy < y0 + hh; yy += 46, i++) {
        g.beginPath();
        for (let x = x0; x <= x0 + wv; x += 24) { const yv = yy + Math.sin(x * 0.02 + this.t * 1.2 + i) * 3; if (x === x0) g.moveTo(x, yv); else g.lineTo(x, yv); }
        g.stroke();
      }
    }
    _debug(w) {
      const g = this.g; g.lineWidth = 2;
      for (const s of w.hitShapes()) {
        g.strokeStyle = s.tag === 'frog' ? '#00e' : s.tag === 'note' ? '#0a0' : '#e00';
        g.beginPath();
        if (s.kind === 'circle') g.arc(s.x, s.y, s.r, 0, TAU);
        else if (s.kind === 'rect') g.rect(s.x, s.y, s.w, s.h);
        g.stroke();
      }
      g.strokeStyle = '#0aa'; g.beginPath(); g.moveTo(-this.ox, WATER_Y); g.lineTo(LW + this.ox, WATER_Y); g.stroke();
    }
  }
  PRS.Renderer = Renderer;
})(window.PRS = window.PRS || {});
