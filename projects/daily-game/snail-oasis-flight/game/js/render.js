/* NOO.Renderer — draws Nutmeg's Oasis Orbit on a canvas.
 * The 960×540 logical stage is fitted with "contain"; the letterbox is filled by drawing the tileable
 * forest layers wider, so obstacles can be seen sliding in on wide phones.
 * Order: outside → outside particles → wall (transparent windows) → curtains/frost → room particles → rail
 *        → hangers → stacks/vents → leaves → Nutmeg → counter → darkness + lamp → tint → front particles
 *        → juice → HUD → banner.  Rendering is interpolated between fixed simulation steps (w.alpha). */
(function (NOO) {
  'use strict';
  const LW = 960, LH = 540, COUNTER_Y = 470, RAIL_Y = 40;
  const TAU = Math.PI * 2;
  const ZONE_INFO = [
    { key: 'dune', sky: '#86c3ef', name: 'Honey Dune Planet', sub: 'Sunny morning', tint: '#fff1c8', tintA: 0.06, banner: '#d9961c', wall: '#c99a62' },
    { key: 'mesa', sky: '#ffd8ad', name: 'Rosy Rock Planet', sub: 'Two little moons', tint: '#ffd9c2', tintA: 0.08, banner: '#c4675a', wall: '#c99a62' },
    { key: 'ring', sky: '#fff1bf', name: 'Ringed Sand Planet', sub: 'Under the big rings', tint: '#fff2c6', tintA: 0.06, banner: '#4a86c8', wall: '#c99a62' },
    { key: 'night', sky: '#1a3262', name: 'Twin-Moon Planet', sub: 'Starry night', tint: '#1a2d5a', tintA: 0.2, banner: '#3a62b0', wall: '#3a3f5e' }
  ];
  // room/wall.svg (1200 wide tile): pennant pivots, window openings, fan housings + warning lamps
  const CURTAINS = [288, 612, 888, 1212];
  const OPENINGS = [[300, 600], [900, 1200]], WIN_Y0 = 120, WIN_Y1 = 390;
  const FANS = [150, 750], FAN_Y = 300, LAMP_Y = 228;
  const SPROUT_AT = [[29, 42], [42, 30], [59, 26], [76, 30]];   // sprout stems on the shell rim (pup viewBox units)
  const FADE_T = 1.2;   // s, soft crossfade from one planet to the next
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
      this.texts = []; this.rings = []; this.flyers = []; this.sprouts = []; this.droops = []; this.meterShake = 0; this.multFlash = 0;
      this.shake = 0; this.flash = 0; this.banner = null; this.t = 0;
      this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
      this._spr = { clear: () => NOO.Assets._cache.clear() };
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
      this.ox = (this.VW - LW) / 2; this.oy = (this.VH - LH) * (H > W ? 0.65 : 0.5);   // portrait: more wall above, forest floor nearer the thumb
      this.c.width = Math.round(this.VW * px); this.c.height = Math.round(this.VH * px);
      this.c.style.width = W + 'px'; this.c.style.height = H + 'px';
      this.portrait = H > W;
      this.dk.width = Math.max(1, Math.round(this.VW / 2)); this.dk.height = Math.max(1, Math.round(this.VH / 2));
      NOO.Assets.setScale(px);
      this._bgCache = {};
      this._measureHud();
      try { document.documentElement.style.setProperty('--hud-top', Math.round((this.oy - Math.min(this.oy, 120) + 12) * this.cssScale) + 'px'); } catch (e) {}
      this.prewarm(this.vis.cur);
    }
    _measureHud() {
      const k = 1 / this.cssScale, i = this.insets || {};
      this.safe = { l: (i.left || 0) * k, r: (i.right || 0) * k, t: (i.top || 0) * k, b: (i.bottom || 0) * k };
    }
    toLogical(cx, cy) { return [cx / this.cssScale - this.ox, cy / this.cssScale - this.oy]; }

    attach(world, weather) { this.world = world; this.weather = weather; this.sprouts = []; this.droops = []; this.meterShake = 0; this.multFlash = 0; this.texts.length = 0; this.rings.length = 0; this.flyers.length = 0; this.shake = 0; this.flash = 0; }
    setLevel(zone, instant) {
      zone = mod(zone, 4);
      if (instant || zone === this.vis.cur) { this.vis = { cur: zone, prev: -1, k: 1 }; }
      else this.vis = { cur: zone, prev: this.vis.cur, k: 0 };
      this.prewarm(zone); this.prewarm((zone + 1) % 4);
    }
    showBanner(zone) {
      const z = mod(zone, 4), loop = this.world ? this.world.loop || 0 : 0;
      this.banner = { text: ZONE_INFO[z].name, t: 0, zone: z, sub: ZONE_INFO[z].sub + (loop > 0 ? ' · Round ' + (loop + 1) : '') };
    }

    /* Background layers rasterized pixel-exact at the current scale, in idle time where possible. */
    _layer(key, w, h) {
      const ck = key + '@' + this.px.toFixed(4);
      let c = this._bgCache[ck];
      if (c) return c;
      let src = NOO.Assets.img[key];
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
      const A = NOO.Assets, src = A.custom.wall;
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
          case 'leaf':
            if (wx) { wx.burst('sparkle', e.x, e.y, 7); wx.burst('bit', e.x, e.y, 4); }
            { const live = this.texts.find(t => t.plus && t.t < 0.6);   // leaves caught a few frames apart: one "+N", not "+11"
              const add = e.score || 1;
              if (live) { live.plus += add; live.text = '+' + live.plus; live.t = 0; live.size = Math.min(40, live.size + 2); }
              else this.texts.push({ x: e.x + 36, y: Math.max(-this.oy + 100, e.y - 96), text: '+' + add, plus: add, t: 0, life: 0.8, col: (e.mult || 1) > 1 ? '#3f9a2a' : '#c9701e', size: 32 }); }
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
          case 'battery': this.texts.push({ x: w.pup.x, y: w.pup.y - 70, text: 'Heart +1!', t: 0, life: 1.3, col: '#2f9e44', size: 30 }); break;
          case 'steam': break;
          case 'multUp': {
            const i = Math.max(0, e.mult - 2);
            this.sprouts[i] = 0;   // pop-in timer for that sprout
            this.multFlash = 0.6;
            const pp = w.pup; if (wx) wx.burst('sparkle', pp.x, pp.y - 40, 10);
            this.rings.push({ x: pp.x, y: pp.y - 10, r: 30, t: 0, life: 0.5, col: '140,230,110', w: 6 });
            this.texts.push({ follow: true, dx: 0, dy: -100, x: 0, y: 0, text: '×' + e.mult + '!', t: 0, life: 1.1, col: '#3f9a2a', size: 40 });
            break; }
          case 'multDown': {
            const i = Math.max(0, e.mult - 1);   // the sprout that just fell off
            const A = SPROUT_AT[Math.min(3, i)], pp = w.pup;
            this.droops.push({ x: pp.x + (A[0] - 60), y: pp.y + (A[1] - 64) - 10, vx: -60 - Math.random() * 40, vy: -140, rot: 0, vr: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 2), t: 0, life: 1.4 });
            this.sprouts.length = Math.max(0, e.mult - 1);
            this.meterShake = 0.45;
            break; }
          case 'comboMiss': this.meterShake = 0.35; break;
          case 'levelUp': this.showBanner(e.zone); if (wx && wx.warp) wx.warp(true); if (e.clean && !e.skip) this.texts.push({ x: 480, y: 210, text: 'No bumps! +5', t: 0, life: 1.8, col: '#f2b33d', size: 38 }); break;
          case 'down': this.texts = this.texts.filter(t => !t.follow); this.texts.push({ follow: true, dx: 46, dy: -96, x: 0, y: 0, text: 'Zzz…', t: 0, life: 1.6, col: '#6f7fd6', size: 32 }); break;
        }
      }
    }

    update(dt) {
      this.t += dt;
      const w = this.world, wx = this.weather;
      if (wx && w) wx.update(dt, w.scrollSpeed);
      if (this.vis.k < 1) { this.vis.k = Math.min(1, this.vis.k + dt / FADE_T); if (this.vis.k >= 1) this.vis.prev = -1; }
      for (const a of [this.texts, this.rings, this.flyers]) { for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t >= a[i].life) a.splice(i, 1); } }
      this.shake = Math.max(0, this.shake - dt); this.flash = Math.max(0, this.flash - dt);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.4) this.banner = null; }
      this.meterShake = Math.max(0, this.meterShake - dt); this.multFlash = Math.max(0, this.multFlash - dt);
      for (let i = 0; i < this.sprouts.length; i++) if (this.sprouts[i] != null) this.sprouts[i] += dt;
      for (let i = this.droops.length - 1; i >= 0; i--) { const d = this.droops[i]; d.t += dt; d.vy += 520 * dt; d.vx *= Math.exp(-1.5 * dt); d.vy = Math.min(d.vy, 120 + 30 * Math.sin(d.t * 9)); d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt; if (d.t >= d.life) this.droops.splice(i, 1); }
      // vent steam puffs (the world counts them; we turn them into particles)
      if (w && wx) for (const o of w.obstacles) if (o.kind === 'vent' && o.puffs !== o._seen) { o._seen = o.puffs; if (o.x > -100 && o.x < LW + this.ox + 100) { o._pn = (o._pn || 0) + 1; if (o._pn % 4 === 0) wx.steam(o.x + 50, COUNTER_Y - 82); else wx.steam(o.x + (Math.random() * 24 - 12), COUNTER_Y - 122); } }
    }

    // ------------------------------------------------------------------ drawing helpers
    _draw(key, x, y, w, h) { const s = NOO.Assets.sprite(key, w, h); if (s) this.g.drawImage(s, x, y, w, h); }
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
      const a = w.alpha || 0, A = NOO.Assets;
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
        this._scenery(z, scroll, true, vis.prev >= 0 && vis.k < 1 ? vis.prev : -1, vis.k);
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
      // 5. leaves
      const custLeaf = A.custom.leaf;
      for (const l of w.leaves) {
        const x = lerp(l.prevX, l.x, a), y = lerp(l.prevY, l.y, a), r = lerp(l.prevRot, l.rot, a);
        if (x < -this.ox - 60 || x > LW + this.ox + 60) continue;
        g.save(); g.translate(x, y); g.rotate(r);
        if (custLeaf) {
          const hg = g.createRadialGradient(0, 0, 0, 0, 0, 30); hg.addColorStop(0, 'rgba(255,250,220,.55)'); hg.addColorStop(1, 'rgba(255,250,220,0)');
          g.fillStyle = hg; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
          const [fw, fh] = A.fit('leaf', 48, 48); this._draw('custom:leaf', -fw / 2, -fh / 2, fw, fh); }
        else this._draw('leaf_' + l.sprite, -22, -22, 44, 44);
        g.restore();
      }
      // 6. Nutmeg (+ shadow on the sand, + her leafy crown)
      this._pup(w, a);
      this._droops();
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
      // 9. front particles, juice
      this._particles('front');
      this._juice();
      if (this.debugView || NOO.Game && NOO.Game.debugView) this._debug(w);
      this.ox = ox0; this.oy = oy0;
      this._logical();
      // 10. HUD + banner + ready prompt
      if (mode !== 'title') this._hud(w);
      if (this.banner && mode !== 'title') this._banner();
      if (w.phase === 'ready' && (mode === 'playing' || mode === 'ready' || mode === 'paused')) this._readyPrompt(w);
      if (this.flash > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,120,100,' + (this.flash / 0.18 * 0.16).toFixed(3) + ')'; g.fillRect(0, 0, this.c.width, this.c.height); }
    }

    /* Far view (crossfading from the previous weather while k < 1), weather particles, then the forest layer. */
    _scenery(zone, scroll, parts, prev, k) {
      this._tile('outside_' + ZONE_INFO[zone].key, 960, 540, scroll * PAR.outside, 0);
      if (prev >= 0) { const e = k * k * (3 - 2 * k); this._tile('outside_' + ZONE_INFO[prev].key, 960, 540, scroll * PAR.outside, 0, 1 - e); }
      this._logical();
      if (parts) this._particles('outside');
      this._tile('room_wall', 1200, 540, scroll * PAR.wall, 0);
      this._logical();
      this._wallScroll = scroll * PAR.wall;
      this._windowDecor(scroll * PAR.wall, zone, prev, k);
      this._robots(scroll);
    }
    /* Little forest fairies wave from the back of the glade (decor, no collisions). */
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
        const s = NOO.Assets.sprite('p_' + p.sprite, p.sprite === 'wind' ? 120 : p.sprite === 'raindrop' ? 10 : 32, p.sprite === 'wind' ? 16 : p.sprite === 'raindrop' ? 30 : 32);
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
     * (sway with the wind) and frost corners on the night windows. */
    _windowDecor(s, zone, prev, fk) {
      const g = this.g, w = this.world, wd = w.wind || {};
      const frostA = zone === 3 ? (prev >= 0 ? fk : 1) : prev === 3 ? 1 - fk : 0;
      const ph = (wd.fanPh || 0) * TAU;
      let start = -mod(s, 1200);
      while (start > -this.ox) start -= 1200;
      for (let base = start; base < LW + this.ox; base += 1200) {
        // frost first (on the glass), then curtains in front
        if (frostA > 0.01) {
          g.globalAlpha = Math.min(1, frostA) * 0.9;
          for (const [x0, x1] of OPENINGS) {
            const fw = 190, fh = 140;
            this._mir(base + x0 - 18, 128, fw * 0.8, fh * 0.8, 1, 1); this._mir(base + x1 + 18, 128, fw * 0.8, fh * 0.8, -1, 1);
          }
          g.globalAlpha = 1;
        }
        FANS.forEach((fx, i) => {
          const x = base + fx; if (x < -this.ox - 80 || x > LW + this.ox + 80) return;
          g.save(); g.translate(x, FAN_Y); g.rotate(ph + i * 0.6); this._draw('room_fan', -54, -54, 108, 108); g.restore();
          // glass lamp: lights up warm gold with the combo multiplier
          this._lamp(x);
        });
        CURTAINS.forEach((cx, i) => {
          const x = base + cx; if (x < -this.ox - 140 || x > LW + this.ox + 140) return;
          const sway = Math.sin(this.t * (1.3 + i * 0.17) + i) * 0.035;   // a lazy desert breeze
          g.save(); g.translate(x, 98); g.rotate(sway);
          this._draw('room_curtain', -60, 0, 120, 300);
          g.restore();
        });
      }
    }
    /* Glass lamp over each windcatcher: off at ×1, warm gold from ×2, brighter with every step, flashes on ×N up. */
    _lamp(x) {
      const g = this.g, m = this._mult();
      if (m < 2 && this.multFlash <= 0) return;
      const k = Math.min(1, (m - 1) / 4 * 0.7 + 0.3 + this.multFlash * 0.8), col = '255,200,90';
      const gr = g.createRadialGradient(x, LAMP_Y, 0, x, LAMP_Y, 26 + 14 * k);
      gr.addColorStop(0, 'rgba(' + col + ',' + (0.95 * k).toFixed(3) + ')'); gr.addColorStop(0.35, 'rgba(' + col + ',' + (0.55 * k).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, LAMP_Y, 26 + 14 * k, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,236,160,' + (0.6 + 0.4 * k).toFixed(3) + ')'; g.beginPath(); g.arc(x, LAMP_Y, 9, 0, TAU); g.fill();
    }
    _mult() { const c = this.world && this.world.combo; return c ? c.mult || 1 : 1; }
    _mir(x, y, w, h, fx, fy) {
      const g = this.g; g.save(); g.translate(x, y); g.scale(fx, fy); this._draw('room_frost', 0, 0, w, h); g.restore();
    }
    /* Tall screens (iPad portrait): leafy canopy above the stage, soil and roots below — never flat colour bands. */
    _bandTop(s) {
      // plain wallpaper (same 60 px stripe + sprig pattern as room/wall.svg), scrolling with the wall
      if (!this._paper) {
        const c = document.createElement('canvas'); c.width = c.height = 60; const q = c.getContext('2d');
        q.fillStyle = '#5f7a38'; q.fillRect(0, 0, 60, 60);
        q.fillStyle = '#6f8c42'; for (const [cx, cy, r] of [[12, 14, 11], [44, 8, 9], [34, 40, 13], [2, 48, 9], [62, 48, 9]]) { q.beginPath(); q.ellipse(cx, cy, r, r * 0.6, 0.6, 0, TAU); q.fill(); }
        q.fillStyle = '#4d6630'; for (const [cx, cy] of [[24, 28], [52, 26], [14, 56]]) { q.beginPath(); q.arc(cx, cy, 3, 0, TAU); q.fill(); }
        this._paper = c;
      }
      const g = this.g, pat = g.createPattern(this._paper, 'repeat');
      this._logical();
      // the planet's sky above (crossfaded with the planets), then a short band of palm canopy over the stage
      const v = this.vis, skyCol = v.prev >= 0 ? mix(ZONE_INFO[v.prev].sky, ZONE_INFO[v.cur].sky, v.k) : ZONE_INFO[v.cur].sky;
      const top = -this.oy - 2, can = Math.min(this.oy + 2, 60);
      g.fillStyle = skyCol; g.fillRect(-this.ox - 2, top, this.VW + 4, this.oy + 2 - can);
      const sg = g.createLinearGradient(0, top, 0, -can); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(255,250,235,.35)');
      g.fillStyle = sg; g.fillRect(-this.ox - 2, top, this.VW + 4, this.oy + 2 - can);
      if (v.cur === 3 || v.cur === 2) {   // a few stars on the night / ringed sky
        g.fillStyle = 'rgba(255,250,220,' + (v.cur === 3 ? 0.85 : 0.4) + ')';
        for (let i = 0; i < 40; i++) { const hx = mod(i * 197.3 - s * 0.2, this.VW + 40) - this.ox - 20, hy = top + mod(i * 71.9, Math.max(1, this.oy - can)); g.beginPath(); g.arc(hx, hy, 1.2 + (i % 3) * 0.6, 0, TAU); g.fill(); }
      }
      g.save(); g.translate(-mod(s, 60), 0);
      g.fillStyle = pat; g.fillRect(-this.ox - 60, -can, this.VW + 120, can);
      g.restore();
      g.fillStyle = '#4a5f2c'; g.fillRect(-this.ox, -4, this.VW, 6);   // shadow under the palm canopy
    }
    _bandBottom(s) {
      // deeper sand under the floor, with little pebbles that scroll with it
      const g = this.g;
      this._logical();
      const y0 = LH, x0 = -this.ox - 2, wv = this.VW + 4, hh = this.VH - this.oy - LH + 2;
      g.fillStyle = '#d9ae6c'; g.fillRect(x0, y0, wv, hh);
      g.fillStyle = '#c99a58'; g.fillRect(x0, y0, wv, 10);
      g.fillStyle = '#b98a4c';
      for (let row = 0, yy = y0 + 40; yy < y0 + hh; row++, yy += 120) {
        const gap = row === 0 ? 80 : 120, off = mod(s, gap);
        for (let x = x0 - off; x < x0 + wv + gap; x += gap) { g.beginPath(); g.arc(x, yy, 3, 0, TAU); g.fill(); }
      }
      const gr = g.createLinearGradient(0, y0, 0, y0 + 160);
      gr.addColorStop(0, 'rgba(150,100,50,0)'); gr.addColorStop(1, 'rgba(150,100,50,.55)');
      g.fillStyle = gr; g.fillRect(x0, y0, wv, hh);
    }
    _rail() {
      const g = this.g, x0 = -this.ox - 10, x1 = LW + this.ox + 10;
      g.fillStyle = '#8a6434'; g.fillRect(x0, 33, x1 - x0, 14);   // a braided rope over a player's own picture
      g.fillStyle = '#c99a5a'; g.fillRect(x0, 35, x1 - x0, 9);
      g.fillStyle = '#6f8c42'; g.fillRect(x0, 30, x1 - x0, 5);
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
          g.strokeStyle = i % 2 ? '#8a6434' : '#c99a5a'; g.lineWidth = i % 2 ? 3.5 : 4.5;
          g.beginPath(); g.moveTo(lerp(x, hx, t0), lerp(RAIL_Y, hy, t0)); g.lineTo(lerp(x, hx, t1), lerp(RAIL_Y, hy, t1)); g.stroke();
        }
      }
      g.fillStyle = '#8a6434'; g.beginPath(); g.arc(x, RAIL_Y, 5, 0, TAU); g.fill();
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
      // faint water-spray column so it reads as a lift zone, even between puffs
      const top = COUNTER_Y - 120 - o.steamH;
      const gr = g.createLinearGradient(0, COUNTER_Y - 120, 0, top);
      gr.addColorStop(0, 'rgba(200,230,255,.55)'); gr.addColorStop(1, 'rgba(200,230,255,0)');
      g.fillStyle = gr;
      for (const [hw, al] of [[40, 0.35], [28, 0.45], [16, 0.55]]) {   // soft nested columns, no hard box edge
        g.globalAlpha = al; g.beginPath(); if (g.roundRect) g.roundRect(x - hw, top, hw * 2, o.steamH + 20, hw); else g.rect(x - hw, top, hw * 2, o.steamH); g.fill();
      }
      g.globalAlpha = 1;
      // rising chevrons: "this lifts you up"
      g.strokeStyle = 'rgba(40,110,190,.8)'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
      const off = (this.t * 40) % 60;
      for (let yy = COUNTER_Y - 140 - off; yy > top + 20; yy -= 60) {
        g.globalAlpha = Math.min(1, (yy - top) / 80);
        g.beginPath(); g.moveTo(x - 14, yy + 7); g.lineTo(x, yy - 5); g.lineTo(x + 14, yy + 7); g.stroke();
      }
      g.globalAlpha = 1;
      this._draw('vent', x - 70, COUNTER_Y - 120, 140, 120);
    }

    _pup(w, a) {
      const g = this.g, p = w.pup, A = NOO.Assets;
      const x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a), rot = lerp(p.prevRot, p.rot, a);
      // shadow on the counter: smaller and fainter the higher he flies
      const hgt = Math.max(0, COUNTER_Y - y - 40), k = Math.max(0.25, 1 - hgt / 420);
      g.fillStyle = 'rgba(50,35,20,' + (0.22 * k).toFixed(3) + ')'; g.beginPath(); g.ellipse(x, COUNTER_Y + 4, 34 * k + 6, 6 * k + 1, 0, 0, TAU); g.fill();
      if (p.hurtT > 0 && p.state !== 'sleep' && Math.floor(p.hurtT * 10) % 2 === 1) g.globalAlpha = 0.75;
      const sq = p.squash || 1, sxk = 1 + (1 - sq) * 0.8;
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(sxk, sq);
      if (A.custom.pup) {
        const [fw, fh] = A.fit('pup', 96, 96), bob = Math.sin(this.t * 6) * 2;
        this._draw('custom:pup', -fw / 2, -fh / 2 + 6 + bob, fw, fh);
        // a little procedural jetpack flame so a photo still flies
        const ph = (p.prop || 0) * TAU, fl = 14 + 8 * Math.abs(Math.sin(ph)) + (p.vy < -200 ? 10 : 0), bx = -fw / 2 + 4, by = fh / 2 - 6 + bob;
        g.fillStyle = '#ffb340'; g.beginPath(); g.ellipse(bx - fl / 2, by, fl / 2 + 2, 7, -0.2, 0, TAU); g.fill();
        g.fillStyle = '#fff2a6'; g.beginPath(); g.ellipse(bx - fl / 4, by, fl / 4 + 1, 4, -0.2, 0, TAU); g.fill();
      } else {
        const key = p.state === 'sleep' ? 'pup_sleep' : p.state === 'hurt' || p.hurtT > 1.1 ? 'pup_hurt' : 'pup_' + (Math.floor((p.prop || 0) * 3) % 3);
        this._draw(key, -60, -64, 120, 110);
      }
      this._crown(p);
      if ((w.darkness || 0) > 0.05 && !A.custom.pup) {   // the antenna lamp: a warm glowing dot on her eye stalk
        const k = Math.min(1, (w.darkness || 0) / 0.5), gr = g.createRadialGradient(42, -50, 0, 42, -50, 16);
        gr.addColorStop(0, 'rgba(255,240,170,' + (0.95 * k).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,220,120,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(42, -50, 16, 0, TAU); g.fill();
      }
      g.restore(); g.globalAlpha = 1;
    }

    /* The leafy crown: one sprout on the shell per multiplier step above ×1, popping in with a squash. */
    _crown(p) {
      const m = this._mult(), n = Math.min(4, m - 1);
      if (this.sprouts.length > n) this.sprouts.length = n;
      for (let i = 0; i < n; i++) {
        const t = this.sprouts[i] == null ? 9 : this.sprouts[i];
        const pop = t < 0.35 ? (t / 0.35) : 1, over = t < 0.6 ? Math.sin(Math.min(1, t / 0.6) * Math.PI) * 0.25 : 0;
        const sy = (0.2 + 0.8 * pop) * (1 + over), sx = 1 + (1 - sy) * 0.5;
        const [ax, ay] = SPROUT_AT[i], tilt = (ax - 60) / 60 * 1.4 + Math.sin(this.t * 2.2 + i * 1.7) * 0.06;
        const g = this.g; g.save(); g.translate(ax - 60, ay - 64 + 4); g.rotate(tilt); g.scale(sx, sy);
        this._draw('sprout', -18, -34.2, 36, 36);   // drawn a little bigger than 28 so the crown reads at phone size
        if (i === 3) {   // ×5: a golden flower bud blooms on the top sprout
          g.fillStyle = '#ffd34d'; g.strokeStyle = '#c98a12'; g.lineWidth = 2.5;
          for (let k = 0; k < 5; k++) { const an = k * TAU / 5 + this.t * 0.8; g.beginPath(); g.arc(Math.cos(an) * 5, -34 + Math.sin(an) * 5, 4.2, 0, TAU); g.fill(); g.stroke(); }
          g.fillStyle = '#ff9db5'; g.beginPath(); g.arc(0, -34, 3.5, 0, TAU); g.fill();
        }
        g.restore();
      }
    }
    _droops() {
      const g = this.g;
      for (const d of this.droops) {
        const k = d.t / d.life; g.save(); g.translate(d.x, d.y); g.rotate(d.rot); g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        this._draw('sprout', -14, -14, 28, 28); g.restore();
      }
      g.globalAlpha = 1;
    }

    /* Night: a soft dark overlay with a hole where Nutmeg's headlamp shines; leaves glow; obstacles get a light rim. */
    _night(w, a) {
      let d = w.darkness || 0;
      if (this.vis.prev >= 0 && this.vis.cur === 3) d *= this.vis.k;   // the dark fades in with the night night
      if (d < 0.01) return;
      const g = this.g, dk = this.dk, dg = this.dg, s = dk.width / this.VW;
      const p = w.pup, x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a);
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
      for (const l of w.leaves) hole((lerp(l.prevX, l.x, a) + this.ox) * s, (lerp(l.prevY, l.y, a) + this.oy) * s, 40 * s, 0.75);
      dg.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true;
      g.drawImage(dk, 0, 0, this.c.width, this.c.height);
      this._logical();
      // warm lamp glow + leaf glows + obstacle rims (fade in with the dark)
      const k = Math.min(1, d / 0.62);
      g.globalCompositeOperation = 'lighter';
      const glow = (cx, cy, r, col, al) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
      glow(L.x + (x - p.x), L.y + (y - p.y), L.r * 0.7, '255,214,120', (0.28 * k).toFixed(3));
      for (const l of w.leaves) glow(lerp(l.prevX, l.x, a), lerp(l.prevY, l.y, a), 34, '170,255,150', (0.32 * k).toFixed(3));
      const lampOn = this._mult() >= 2;
      if (lampOn && !NOO.Assets.custom.wall) {   // the combo lamps shine through the night
        const sw = this._wallScroll || 0; let base = -mod(sw, 1200); while (base > -this.ox) base -= 1200;
        for (; base < LW + this.ox; base += 1200) for (const fx of FANS) {
          const x = base + fx; if (x < -this.ox - 60 || x > LW + this.ox + 60) continue;
          glow(x, LAMP_Y, 40, '255,200,90', (0.6 * k).toFixed(3));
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
      for (const f of this.flyers) {   // the caught leaf zips to the score
        const k = f.t / f.life, e = k * k, tx = 480, ty = 34 - this.oy * 0;
        const x = lerp(f.x, tx, e), y = lerp(f.y, ty, e) - Math.sin(k * Math.PI) * 40, s = 44 * (1 - k * 0.6);
        g.globalAlpha = 1 - k * 0.3;
        if (NOO.Assets.custom.leaf) { const [fw, fh] = NOO.Assets.fit('leaf', s, s); this._draw('custom:leaf', x - fw / 2, y - fh / 2, fw, fh); }
        else this._draw('leaf_' + f.sprite, x - s / 2, y - s / 2, s, s);
      }
      g.globalAlpha = 1;
      for (const t of this.texts) {
        const k = t.t / t.life, pop = Math.min(1, t.t / 0.12);
        const f = this.world && this.world.pup;
        const tx = t.follow && f ? f.x + t.dx : t.x, ty = t.follow && f ? Math.max(-this.oy + 100, f.y + t.dy) : t.y;
        this._text(t.text, tx, ty - k * 30, Math.round(t.size * (0.7 + 0.3 * pop)), t.col, k > 0.7 ? (1 - k) / 0.3 : 1);
      }
    }
    _hud(w) {
      const g = this.g, sf = this.safe || { l: 0, r: 0, t: 0 };
      const left = Math.max(-this.ox + 14 + sf.l, -this.ox + 14), top = Math.max(-this.oy + 12 + sf.t, -Math.min(this.oy, 120) + 12);   // tall iPad: HUD near the play area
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
      // day bar under the score: 4 zone segments + Nutmeg's position in the day
      const bw = 200, bx = 480 - bw / 2, by = top + 58;
      pill(bx - 14, by - 7, bw + 28, 22);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ZONE_INFO[i].banner; g.globalAlpha = i === w.zone ? 1 : 0.7;
        g.beginPath(); g.roundRect ? g.roundRect(bx + i * 50 + 2, by, 46, 8, 4) : g.rect(bx + i * 50 + 2, by, 46, 8); g.fill();
      }
      g.globalAlpha = 1;
      const mx = bx + (w.dayT || 0) * bw;
      g.fillStyle = '#fff'; g.strokeStyle = '#1d6763'; g.lineWidth = 2.5; g.beginPath(); g.arc(mx, by + 4, 7, 0, TAU); g.fill(); g.stroke();
      // the combo meter under the planet bar: 4 leaf pips + the ×N badge
      this._meter(w, 480, by + 42);
      if (w.batteries < w.maxBatteries && w.phase === 'playing') {
        const per = (w.cfg && w.cfg.leavesPerBattery) || 15, left2 = per - (w.leafCount % per);
        this._text('+♥ in ' + left2 + ' leaves', left + w.maxBatteries * 27 - 4, top + 50, 15, '#2f6e3a', 0.9, '#fff7e6');
      }
    }
    _meter(w, cx, cy) {
      const g = this.g, c = w.combo || { pips: 0, mult: 1, pipsPerStep: 4, multMax: 5 }, per = c.pipsPerStep || 4;
      const sh = this.meterShake > 0 ? Math.sin(this.t * 60) * 4 * this.meterShake / 0.45 : 0, x0 = cx - 92 + sh;
      const pill = (x, y, ww, hh, fill) => { g.fillStyle = fill; g.strokeStyle = 'rgba(122,66,34,.35)'; g.lineWidth = 2; g.beginPath(); if (g.roundRect) g.roundRect(x, y, ww, hh, hh / 2); else g.rect(x, y, ww, hh); g.fill(); g.stroke(); };
      pill(x0, cy - 19, 184, 38, 'rgba(255,247,230,.78)');
      const full = c.mult >= (c.multMax || 5);
      for (let i = 0; i < per; i++) {
        const on = i < c.pips || full, x = x0 + 22 + i * 30;
        if (on) { g.save(); g.translate(x, cy); g.rotate(-0.5); this._draw('leaf_round', -13, -13, 26, 26); g.restore(); }
        else { g.fillStyle = 'rgba(120,140,90,.25)'; g.strokeStyle = 'rgba(90,110,60,.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, cy, 9, 6, -0.5, 0, TAU); g.fill(); g.stroke(); }
      }
      const bxk = 1 + this.multFlash * 0.6, bx = x0 + 150;
      g.save(); g.translate(bx, cy); g.scale(bxk, bxk);
      g.fillStyle = c.mult > 1 ? '#5cc23a' : '#cdbf9c'; g.strokeStyle = c.mult > 1 ? '#2f7a22' : '#9a8a68'; g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, 19, 0, TAU); g.fill(); g.stroke();
      g.restore();
      this._text('×' + c.mult, bx, cy + 1, Math.round(22 * bxk), '#ffffff', 1, c.mult > 1 ? '#2f7a22' : '#9a8a68');
    }
    _banner() {
      const b = this.banner, k = b.t, al = k < 0.25 ? k / 0.25 : k > 1.8 ? Math.max(0, 1 - (k - 1.8) / 0.6) : 1;
      const col = ZONE_INFO[b.zone].banner, y = 498, cx = 560;   // on the sand strip: never over Nutmeg's flight band (visual QA P2)
      const sz = Math.round(36 * (0.85 + 0.15 * Math.min(1, k / 0.25)));
      this._text(b.text, cx, y, sz, col, al, '#fffaf0');
      if (b.sub) this._text(b.sub, cx, y + 30, 18, '#5a4a32', al, '#fffaf0');
      this.g.font = '900 ' + sz + 'px "Arial Rounded MT Bold","Segoe UI Black","Trebuchet MS",system-ui,sans-serif';
      this._weatherIcon(b.zone, Math.max(390, cx - this.g.measureText(b.text).width / 2 - 46), y, 20, al);
    }
    /* A little drawn planet icon (no emoji fonts needed): sun, two moons, ringed planet, crescent + star. */
    _weatherIcon(z, x, y, r, al) {
      const g = this.g; g.save(); g.translate(x, y); g.globalAlpha = al; g.lineCap = 'round'; g.lineJoin = 'round';
      const disc = (cx, cy, rr, fill) => { g.fillStyle = fill; g.strokeStyle = '#fffaf0'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.stroke(); g.fill(); };
      if (z === 0) {
        g.strokeStyle = '#e2a91c'; g.lineWidth = 4;
        for (let i = 0; i < 8; i++) { const a = i * TAU / 8; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75); g.lineTo(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05); g.stroke(); }
        disc(0, 0, r * 0.55, '#ffd34d');
      } else if (z === 1) {
        disc(-r * 0.3, r * 0.15, r * 0.6, '#f3c9b8'); disc(r * 0.55, -r * 0.5, r * 0.32, '#fff1d6');
      } else if (z === 2) {
        g.strokeStyle = '#4a86c8'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, r * 1.1, r * 0.32, -0.3, Math.PI, TAU); g.stroke();
        disc(0, 0, r * 0.55, '#f5b98a');
        g.strokeStyle = '#4a86c8'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, r * 1.1, r * 0.32, -0.3, 0, Math.PI); g.stroke();
      } else {
        g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(0, 0, r * 0.7, 0, TAU); g.arc(r * 0.3, -r * 0.2, r * 0.6, 0, TAU, true); g.fill('evenodd');
        g.fillStyle = '#ffe27a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.14 : r * 0.34; g.lineTo(r * 0.75 + Math.cos(a) * rr, -r * 0.5 + Math.sin(a) * rr); } g.closePath(); g.fill();
      }
      g.restore(); g.globalAlpha = 1;
    }
    _readyPrompt(w) {
      const g = this.g, p = w.pup, bob = Math.sin(this.t * 4) * 6;
      const isTouch = NOO.Game && NOO.Game.isTouch;
      this._text(isTouch ? 'Tap to puff!' : 'Tap, click or Space to puff!', 560, 330 + bob, 34, '#1d6763', 1, '#fffaf0');
      this._text('Catch leaves in a row to grow a leafy crown!', 560, 374, 20, '#3f5a52', 0.95, '#fffaf0');
      // a little tapping hand: a circle pulse
      const k = (this.t % 1);
      g.strokeStyle = 'rgba(29,103,99,' + (1 - k).toFixed(3) + ')'; g.lineWidth = 4;
      g.beginPath(); g.arc(p.x, p.y + 92, 12 + k * 18, 0, TAU); g.stroke();
    }
    _debug(w) {
      const g = this.g; g.lineWidth = 2;
      for (const s of w.hitShapes()) {
        g.strokeStyle = s.tag === 'pup' ? '#00e' : s.tag === 'leaf' ? '#0a0' : s.tag === 'steam' ? '#0aa' : '#e00';
        g.beginPath();
        if (s.kind === 'circle') g.arc(s.x, s.y, s.r, 0, TAU);
        else if (s.kind === 'rect') g.rect(s.x, s.y, s.w, s.h);
        else { g.lineWidth = s.r * 2; g.globalAlpha = 0.35; g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke(); g.globalAlpha = 1; g.lineWidth = 2; continue; }
        g.stroke();
      }
    }
  }
  NOO.Renderer = Renderer;
})(window.NOO = window.NOO || {});
