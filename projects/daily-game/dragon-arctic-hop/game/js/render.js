/* EAH.Renderer — draws Ember's Aurora Hop on a canvas.
 * The 960×540 logical stage is fitted with "contain"; the letterbox is filled by drawing the tileable
 * layers wider, so platforms can be seen sliding in on wide phones.
 * Order: sky → night sky (darken, stars, aurora, sun & moon) → back particles → far → mid → lantern posts → belugas
 *        → mid particles → platforms → notes → Ember → water → splashes → darkness with light holes (Ember's glow,
 *        lanterns, glowing notes) → tint → front particles → juice → HUD (hearts, score, planet bar, day dial) → banner.
 * Day/night comes from world.day { light, phase, cyc, sunX, sunY, moonX, moonY, vis, dark } (docs/DESIGN.md §5).
 * Rendering is interpolated between fixed simulation steps (w.alpha). */
(function (EAH) {
  'use strict';
  const LW = 960, LH = 540, WATER_Y = 488;
  const TAU = Math.PI * 2;
  // tint / banner / sky / night from assets/default/levels/palette.json (environment artist); night = the colour each planet darkens to; aurora = strength of the aurora ribbons at full night
  const ZONE_INFO = [
    { key: 'moon', name: 'Snowball Moon', tint: '#d6e6f8', tintA: 0.06, banner: '#4f8fd6', sky: '#8dbbe2', deep: '#1f4a7a', night: '#1a2552', aurora: 0.25 },
    { key: 'glacier', name: 'Glacier Planet', tint: '#c2eaf2', tintA: 0.07, banner: '#2a9fb8', sky: '#73c8dd', deep: '#17516e', night: '#0f2a4e', aurora: 0.45 },
    { key: 'aurora', name: 'Aurora Planet', tint: '#d9caf2', tintA: 0.08, banner: '#8a6cd2', sky: '#a596d4', deep: '#2a3570', night: '#22194c', aurora: 1 },
    { key: 'star', name: 'Starlight Planet', tint: '#e6dcf2', tintA: 0.07, banner: '#636fd0', sky: '#8c98de', deep: '#232a66', night: '#191c52', aurora: 0.8 }
  ];
  const WARP_T = 1.5;   // s, the rocket-sled warp between planets
  const PART_AR = {};
  const PART_SRC = { snow: [16, 16], drop: [16, 16], crystal: [24, 24], sparkle: [32, 32], glow: [16, 16], mist: [64, 64], star: [12, 12] };
  const PAR = { sky: 0.05, far: 0.3, mid: 0.6, water: 1 };
  const POST_SPAN = 1500, POST_X = 700;   // ice-lantern posts on the mid bank, one per 1500 px (parallax 0.6)
  const PHASE_TXT = { day: 'Day', dusk: 'Sunset', night: 'Night · notes ×2', dawn: 'Sunrise' };

  /* The day/night state, tolerant of a world that has not got it yet. */
  function dayOf(w) {
    const d = w && w.day;
    if (d) return d;
    return { light: 1, phase: 'day', cyc: 0.3, sunX: 760, sunY: 90, moonX: -999, moonY: -999, vis: 2000, dark: 0 };
  }

  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')'; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function zoneNight(w) { return ZONE_INFO[(((w && w.zone) || 0) % 4 + 4) % 4].night; }

  class Renderer {
    constructor(canvas) {
      this.c = canvas; this.g = canvas.getContext('2d', { alpha: false });
      this.px = 1; this.cssScale = 1; this.maxPx = 0;
      this.VW = LW; this.VH = LH; this.ox = 0; this.oy = 0;
      this.vis = { cur: 0, prev: -1, k: 1 };
      this.texts = []; this.rings = []; this.flyers = [];
      this.shake = 0; this.flash = 0; this.banner = null; this.t = 0;
      this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
      this._spr = { clear: () => EAH.Assets._cache.clear() };
      this.dk = document.createElement('canvas'); this.dg = this.dk.getContext('2d');
      this._bgCache = {};
      // procedural stars on a 1920-px wide tile (parallax like the sky), seeded so they never jump
      this.stars = []; let q = 12345;
      const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 110; i++) this.stars.push({ x: rnd() * 1920, y: -200 + rnd() * 500 * rnd() + rnd() * 160, r: 0.8 + rnd() * rnd() * 2.2, ph: rnd() * TAU, sp: 1 + rnd() * 2.5 });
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
      EAH.Assets.setScale(px);
      this._bgCache = {};
      this._measureHud();
      this.prewarm(this.vis.cur);
    }
    _measureHud() {
      const k = 1 / this.cssScale, i = this.insets || {};
      this.safe = { l: (i.left || 0) * k, r: (i.right || 0) * k, t: (i.top || 0) * k, b: (i.bottom || 0) * k };
    }
    toLogical(cx, cy) { return [cx / this.cssScale - this.ox, cy / this.cssScale - this.oy]; }

    attach(world, weather) { this.world = world; this.weather = weather; this.texts.length = 0; this.rings.length = 0; this.flyers.length = 0; this.shake = 0; this.flash = 0; this._phase = null; }
    setLevel(zone, instant) {
      zone = mod(zone, 4);
      if (instant || zone === this.vis.cur) { this.vis = { cur: zone, prev: -1, k: 1 }; }
      else this.vis = { cur: zone, prev: this.vis.cur, k: 0 };
      this.prewarm(zone); this.prewarm((zone + 1) % 4);
      // keep only the layers of the two planets on screen (and the next one)
      const keep = [zone, (zone + 1) % 4, this.vis.prev].filter(z => z >= 0).map(z => ZONE_INFO[z].key);
      for (const k in this._bgCache) { const m = /^(sky|far|mid|water)_(\w+)@/.exec(k); if (m && !keep.includes(m[2])) delete this._bgCache[k]; }
    }
    /* One day/night text at a time, and only after the planet banner has gone (visual QA P1-1). */
    _phaseText(text, col, size, life) {
      this.texts = this.texts.filter(t => !t.phase);
      const wait = this.banner ? Math.max(0, 2.4 - this.banner.t) : 0;
      this.texts.push({ phase: true, x: 600, y: 214, text, t: -wait, life, col, size });
    }
    showBanner(zone) {
      const z = mod(zone, 4), loop = this.world ? this.world.loop || 0 : 0;
      this.banner = { text: ZONE_INFO[z].name, t: 0, zone: z, sub: 'Planet ' + (z + 1) + (loop > 0 ? ' · Round ' + (loop + 1) : '') };
    }

    /* Background layers rasterized pixel-exact at the current scale, in idle time where possible. */
    _layer(key, w, h) {
      const ck = key + '@' + this.px.toFixed(4);
      let c = this._bgCache[ck];
      if (c) return c;
      let src = EAH.Assets.img[key];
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
    /* A player's background picture: scaled to the stage height and tiled with every second copy mirrored (seamless). */
    _customBg() {
      const A = EAH.Assets, src = A.custom.garden;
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
            if (e.n === 2 && wx) { if (wx.flap) wx.flap(e.x, e.y - 40); else wx.burst('snow', e.x, e.y - 30, 6); }
            break;
          case 'land':
            if (wx) wx.burst('snow', e.x, e.y, e.kind === 'pad' || e.kind === 'bed' ? 6 : 3);
            if (e.kind === 'pad' || e.kind === 'stone') this.rings.push({ x: e.x, y: WATER_Y + 2, r: 20, t: 0, life: 0.8, col: '255,255,255', w: 3, flat: true });
            break;
          case 'bounce':
            this.texts = this.texts.filter(t => !t.follow);
            this.texts.push({ follow: true, dx: 40, dy: -120, x: 0, y: 0, text: 'Boing!', t: 0, life: 0.8, col: '#8a55d8', size: 30 });
            break;
          case 'note':
            if (wx) wx.burst('sparkle', e.x, e.y, e.glow ? 11 : 7);
            { const pts = e.score || (e.glow ? 2 : 1), live = this.texts.find(t => t.plus && t.t < 0.6);   // notes caught a few frames apart: one "+N"
              if (live) { live.plus += pts; live.text = '+' + live.plus; live.t = 0; live.size = Math.min(38, live.size + 2); if (e.glow) live.col = '#c2189a'; }
              else this.texts.push({ x: e.x + 30, y: Math.max(-this.oy + 185 + ((this.safe && this.safe.t) || 0), e.y - 70), text: '+' + pts, plus: pts, t: 0, life: 0.8, col: e.glow ? '#c2189a' : '#d63c8c', size: e.glow ? 34 : 30 }); }
            this.rings.push({ x: e.x, y: e.y, r: 16, t: 0, life: e.glow ? 0.5 : 0.35, col: e.glow ? '255,200,255' : '255,220,250', w: e.glow ? 6 : 4 });
            this.flyers.push({ x: e.x, y: e.y, sprite: e.sprite, glow: !!e.glow, t: 0, life: 0.55 });
            break;
          case 'splash':
            if (wx) { wx.splash(e.x, WATER_Y, 14); }
            this.rings.push({ x: e.x, y: WATER_Y + 2, r: 24, t: 0, life: 0.9, col: '255,255,255', w: 4, flat: true });
            if (e.cost !== false) {
              this.shake = 0.28; this.flash = 0.18;
              this.texts = this.texts.filter(t => !t.follow);
              this.texts.push({ follow: true, dx: 46, dy: -130, x: 0, y: 0, text: 'Brr! Splash!', t: 0, life: 0.9, col: '#1f7fbf', size: 32 });
            }
            break;
          case 'heart': this.texts.push({ x: w.frog.x, y: Math.max(-this.oy + 185 + ((this.safe && this.safe.t) || 0), w.frog.y - 150), text: 'Heart +1!', t: 0, life: 1.3, col: '#2f9e44', size: 30 }); break;
          case 'dusk': this._phaseText('The sun is setting…', '#c4542a', 28, 2); break;
          case 'night': this._phaseText('Night! Glowing notes ×2', '#7a49c8', 32, 2.4); break;
          case 'dawn': this._phaseText('Good morning, Ember!', '#c4700f', 30, 2); break;
          case 'levelUp': this.showBanner(e.zone); if (e.clean && !e.skip) this.texts.push({ x: 600, y: 230, text: 'No splashes! +5', t: 0, life: 1.8, col: '#e08a1e', size: 36 }); break;
          case 'down': this.texts = this.texts.filter(t => !t.follow); this.texts.push({ follow: true, dx: 50, dy: -130, x: 0, y: 0, text: 'Zzz…', t: 0, life: 1.6, col: '#6f7fd6', size: 32 }); break;
        }
      }
    }

    update(dt) {
      this.t += dt;
      const w = this.world, wx = this.weather;
      if (wx && w) wx.update(dt, w.scrollSpeed, dayOf(w));
      if (this.vis.k < 1) { this.vis.k = Math.min(1, this.vis.k + dt / WARP_T); if (this.vis.k >= 1) this.vis.prev = -1; }
      for (const a of [this.texts, this.rings, this.flyers]) { for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t >= a[i].life) a.splice(i, 1); } }
      this.shake = Math.max(0, this.shake - dt); this.flash = Math.max(0, this.flash - dt);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.4) this.banner = null; }
      // rings ride the scrolling land
      if (w && w.scrollSpeed) for (const r of this.rings) if (r.flat) r.x -= w.scrollSpeed * dt * (r.y > WATER_Y - 10 ? 1 : 0);
    }

    // ------------------------------------------------------------------ drawing helpers
    _draw(key, x, y, w, h) { const s = EAH.Assets.sprite(key, w, h); if (s) this.g.drawImage(s, x, y, w, h); }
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
      if (!w) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#bcd6f2'; g.fillRect(0, 0, this.c.width, this.c.height); return; }
      const a = w.alpha || 0, A = EAH.Assets;
      const scroll = w.scroll - w.scrollSpeed * (1 - a) * (w.cfg ? w.cfg.step : 1 / 120);
      const vis = this.vis, z = vis.cur, zi = ZONE_INFO[z];
      let sx = 0, sy = 0;
      if (this.shake > 0) { const s = this.shake / 0.28 * 6; sx = Math.sin(this.t * 71) * s; sy = Math.cos(this.t * 53) * s * 0.6; }
      const ox0 = this.ox, oy0 = this.oy; this.ox += sx; this.oy += sy;

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = zi.sky; g.fillRect(0, 0, this.c.width, this.c.height);

      // 1. scenery. Between planets the old planet stays outside a growing warp circle around Ember.
      const cb = this._customBg(), day = dayOf(w);
      if (!cb) {
        this._scenery(z, scroll, true, day);
        if (vis.prev >= 0 && vis.k < 1) this._warp(vis.prev, scroll, vis.k, day, w, a);
      } else {
        this._tileC(cb, cb.tw, scroll * PAR.far, 0);
        this._logical();
        this._nightSky(z, day, scroll, 0.6);
        g.globalAlpha = 0.6; this._particles('back'); g.globalAlpha = 1;
        this._posts(scroll);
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
        if (n.glow) {   // night notes glow: a soft pulsing halo and a slightly bigger note
          const pu = 1 + 0.08 * Math.sin(this.t * 6 + n.id), hg = g.createRadialGradient(0, 0, 4, 0, 0, 40 * pu);
          hg.addColorStop(0, 'rgba(255,210,250,.75)'); hg.addColorStop(1, 'rgba(255,170,240,0)');
          g.fillStyle = hg; g.beginPath(); g.arc(0, 0, 40 * pu, 0, TAU); g.fill();
          g.scale(1.12 * pu, 1.12 * pu);
        }
        if (custNote) {
          const hg = g.createRadialGradient(0, 0, 0, 0, 0, 30); hg.addColorStop(0, 'rgba(255,250,240,.6)'); hg.addColorStop(1, 'rgba(255,250,240,0)');
          g.fillStyle = hg; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
          const [fw, fh] = A.fit('note', 48, 48); this._draw('custom:note', -fw / 2, -fh / 2, fw, fh); }
        else {   // a soft dark shadow by day so pink/teal notes don't vanish on pale snow for colour-blind players (visual QA P2-5)
          const lt = dayOf(w).light;
          if (lt > 0.2) { g.shadowColor = 'rgba(30,30,90,' + (0.5 * lt).toFixed(3) + ')'; g.shadowBlur = 6 * (this.px || 1); }
          this._draw('note_' + n.sprite, -22, -22, 44, 44);
          g.shadowColor = 'rgba(0,0,0,0)'; g.shadowBlur = 0;
        }
        g.restore();
      }
      // 4. Ember (in front of the water while she sits on an ice floe)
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
      drawPlats(true);   // ice floes float ON the water
      if (onPad) this._frog(w, a);
      // 6. darkness with light holes, tint
      this._night(w, a, day, scroll);
      this._tint();
      this._logical();
      // 7. front particles, juice
      this._particles('front');
      this._juice();
      if (this.debugView || EAH.Game && EAH.Game.debugView) this._debug(w);
      this.ox = ox0; this.oy = oy0;
      this._logical();
      // 8. HUD + banner + ready prompt
      if (mode !== 'title' && mode !== 'over') this._hud(w);
      if (this.banner && mode !== 'title') this._banner();
      if (w.phase === 'ready' && (mode === 'playing' || mode === 'ready' || mode === 'paused')) this._readyPrompt(w);
      if (this.flash > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(120,190,255,' + (this.flash / 0.18 * 0.16).toFixed(3) + ')'; g.fillRect(0, 0, this.c.width, this.c.height); }
    }

    _scenery(zone, scroll, parts, day) {
      const k = ZONE_INFO[zone].key;
      this._tile('sky_' + k, 960, 540, scroll * PAR.sky, 0);
      this._logical();
      this._nightSky(zone, day || dayOf(this.world), scroll, 1);
      if (parts) this._particles('back');
      this._tile('far_' + k, 1200, 540, scroll * PAR.far, 0);
      this._tile('mid_' + k, 1200, 540, scroll * PAR.mid, 0);
      this._logical();
      { const lt = (day || dayOf(this.world)).light, nd = 0.5 * (1 - (lt == null ? 1 : lt));   // visual QA P1-2: the land darkens too
        if (nd > 0.01) { const g = this.g, rgb = hexRgb(ZONE_INFO[zone].night).join(','), gr = g.createLinearGradient(0, 220, 0, 330);
          gr.addColorStop(0, 'rgba(' + rgb + ',0)'); gr.addColorStop(1, 'rgba(' + rgb + ',' + nd.toFixed(3) + ')');
          g.fillStyle = gr; g.fillRect(-this.ox - 2, 220, this.VW + 4, 110);
          g.fillStyle = 'rgba(' + rgb + ',' + nd.toFixed(3) + ')'; g.fillRect(-this.ox - 2, 330, this.VW + 4, WATER_Y - 330 + 1); } }
      { const g = this.g, gr = g.createLinearGradient(0, 436, 0, WATER_Y);
        gr.addColorStop(0, 'rgba(70,130,190,0)'); gr.addColorStop(1, 'rgba(60,110,170,.45)');
        g.fillStyle = gr; g.fillRect(-this.ox - 2, 436, this.VW + 4, WATER_Y - 436 + 1); }
      this._posts(scroll);
      this._ducks(scroll, zone);
    }
    /* Night sky over the day sky tile: darken toward the planet's night colour, stars, aurora ribbons, sun and moon. */
    _nightSky(zone, day, scroll, amount) {
      const g = this.g, zi = ZONE_INFO[zone], n = Math.max(0, Math.min(1, 1 - day.light)) * amount;
      const L = -this.ox - 2, T = -this.oy - 2, W = this.VW + 4;
      // dusk/dawn glow along the horizon
      const warm = day.phase === 'dusk' || day.phase === 'dawn' ? Math.sin(Math.PI * Math.min(1, n * 1.6)) * 0.45 * amount : 0;
      if (warm > 0.01) {
        const gr = g.createLinearGradient(0, 120, 0, 420);
        gr.addColorStop(0, 'rgba(255,170,190,0)'); gr.addColorStop(1, 'rgba(255,170,150,' + warm.toFixed(3) + ')');
        g.fillStyle = gr; g.fillRect(L, 120, W, 300);
      }
      // the sun (behind the night colour so it sinks into the dusk)
      if (day.sunY > -80 && day.sunY < 560) {
        const sx = day.sunX, sy = day.sunY, gr = g.createRadialGradient(sx, sy, 10, sx, sy, 90);
        gr.addColorStop(0, 'rgba(255,248,214,.85)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, 90, 0, TAU); g.fill();
        g.fillStyle = n > 0.3 ? '#ffd0a0' : '#fff4cc'; g.beginPath(); g.arc(sx, sy, 30, 0, TAU); g.fill();
      }
      if (n > 0.01) {
        g.globalAlpha = Math.min(0.88, n * 0.92); g.fillStyle = zi.night; g.fillRect(L, T, W, this.VH + 4); g.globalAlpha = 1;
      }
      const sa = Math.max(0, (n - 0.25) / 0.75);
      if (sa > 0.01) {
        // stars, twinkling; a 1920 px tile with a little parallax
        const off = scroll * 0.02;
        for (const st of this.stars) {
          let x = st.x - mod(off, 1920);
          if (x < L - 4) x += 1920;
          if (x > L + W + 4 || st.y > 330) continue;
          const tw = 0.55 + 0.45 * Math.sin(this.t * st.sp + st.ph);
          g.globalAlpha = sa * tw; g.fillStyle = '#ffffff';
          g.fillRect(x - st.r / 2, st.y - st.r / 2, st.r, st.r);
          if (st.r > 2) { g.fillRect(x - st.r * 1.5, st.y - 0.5, st.r * 3, 1); g.fillRect(x - 0.5, st.y - st.r * 1.5, 1, st.r * 3); }
        }
        g.globalAlpha = 1;
        // aurora ribbons: two soft curtains, green with a pink top, drifting slowly
        const au = zi.aurora * sa;
        if (au > 0.02) {
          g.globalCompositeOperation = 'lighter';
          for (let r = 0; r < 2; r++) {
            const base = 120 + r * 50, amp = 26 + r * 10, ph = this.t * (0.25 + r * 0.1) + r * 2 + scroll * 0.0006, hgt = 70 + r * 20;
            const gr = g.createLinearGradient(0, base - hgt, 0, base + 20);
            gr.addColorStop(0, 'rgba(255,120,210,0)'); gr.addColorStop(0.45, 'rgba(200,120,255,' + (0.18 * au).toFixed(3) + ')');
            gr.addColorStop(0.8, 'rgba(110,255,190,' + (0.34 * au).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(110,255,190,0)');
            g.fillStyle = gr; g.beginPath();
            const x0 = L, x1 = L + W, step = 32;
            g.moveTo(x0, base + 20);
            for (let x = x0; x <= x1 + step; x += step) g.lineTo(x, base + Math.sin(x * 0.006 + ph) * amp + Math.sin(x * 0.017 - ph * 1.7) * amp * 0.35);
            for (let x = x1 + step; x >= x0; x -= step) g.lineTo(x, base - hgt + Math.sin(x * 0.006 + ph + 0.6) * amp * 1.2);
            g.closePath(); g.fill();
          }
          g.globalCompositeOperation = 'source-over';
        }
      }
      // the moon (in front of the night colour)
      if (day.moonY > -60 && day.moonY < 560) {
        const mx = day.moonX, my = day.moonY, ma = Math.min(1, 0.35 + n);
        const gr = g.createRadialGradient(mx, my, 14, mx, my, 80);
        gr.addColorStop(0, 'rgba(230,236,255,' + (0.35 * ma).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(230,236,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(mx, my, 80, 0, TAU); g.fill();
        g.globalAlpha = ma; g.fillStyle = '#eef1ff'; g.beginPath(); g.arc(mx, my, 24, 0, TAU); g.fill();
        g.fillStyle = 'rgba(170,180,220,.55)';
        g.beginPath(); g.arc(mx - 8, my - 5, 5, 0, TAU); g.arc(mx + 7, my + 6, 4, 0, TAU); g.arc(mx + 4, my - 10, 2.5, 0, TAU); g.fill();
        g.globalAlpha = 1;
      }
    }
    /* Warp between planets: the new planet opens in a circle around Ember; a sparkly ring rides its edge. */
    _warp(prev, scroll, k, day, w, a) {
      const g = this.g, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const p = w.frog, cx = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), cy = lerp(p.prevY, p.y, a) - 60;
      const far = Math.hypot(Math.max(cx + this.ox, LW + this.ox - cx), Math.max(cy + this.oy, this.VH - this.oy - cy)) + 40;
      const R = 30 + e * far;
      if (R >= far) return;
      g.save();
      g.beginPath(); g.rect(-this.ox - 10, -this.oy - 10, this.VW + 20, this.VH + 20); g.arc(cx, cy, R, 0, TAU, true); g.clip();
      this._scenery(prev, scroll, false, day);
      this._logical();
      const pv = ZONE_INFO[prev]; g.globalAlpha = pv.tintA; g.fillStyle = pv.tint; g.fillRect(-this.ox - 10, -this.oy - 10, this.VW + 20, this.VH + 20); g.globalAlpha = 1;
      g.restore();
      this._logical();
      // the ring: a glowing band + spinning sparkle streaks
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(200,230,255,.55)'; g.lineWidth = 14; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,190,240,.8)'; g.lineWidth = 3;
      for (let i = 0; i < 18; i++) {
        const an = i / 18 * TAU + this.t * 2.2;
        g.beginPath(); g.arc(cx, cy, R + 10 + (i % 3) * 6, an, an + 0.18); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      if (k < 0.75) this._text('Planet ' + (this.vis.cur + 1) + '!', 600, 250, 30, ZONE_INFO[this.vis.cur].banner, Math.min(1, (0.75 - k) / 0.15), '#fffaf0');
    }

    /* Ice-lantern posts on the bank (they light the night). */
    _posts(scroll) {
      const g = this.g, s = scroll * PAR.mid;
      let start = -mod(s, POST_SPAN) + POST_X;
      while (start > -this.ox) start -= POST_SPAN;
      const fx = this.world ? this.world.frog.x : 280;
      for (let x = start; x < LW + this.ox + 100; x += POST_SPAN) {
        if (x < -this.ox - 100) continue;
        g.globalAlpha = Math.abs(x - fx) < 140 ? 0.55 + 0.45 * Math.abs(x - fx) / 140 : 1;
        this._draw('lantern', x - 30, 480 - 150, 60, 150);
        g.globalAlpha = 1;
      }
    }
    /* screen x of the lantern glass centres (for the light holes) */
    _postXs(scroll) {
      const s = scroll * PAR.mid, out = [];
      let start = -mod(s, POST_SPAN) + POST_X;
      while (start > -this.ox) start -= POST_SPAN;
      for (let x = start; x < LW + this.ox + 100; x += POST_SPAN) if (x > -this.ox - 100) out.push(x);
      return out;
    }
    /* Baby belugas peek out of the far water (decor, behind the play band; never where Ember lands). */
    _ducks(scroll, zone) {
      const g = this.g, par = 0.45, span = zone === 1 ? 1100 : 1700, s = scroll * par;
      let start = -mod(s, span) + 520;
      while (start > -this.ox) start -= span;
      for (let x = start; x < LW + this.ox + 60; x += span) {
        const n = Math.round((x + s) / span), fr = Math.floor(this.t * 0.8 + n) % 2;
        g.save(); g.translate(x, 462 + Math.sin(this.t * 1.6 + n) * 2); g.scale(0.5, 0.5);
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
        const s = EAH.Assets.sprite('p_' + p.sprite, ...(PART_SRC[p.sprite] || [32, 32]));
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
      const g = this.g, d = EAH.PLATS[P.kind]; if (!d) return;
      const sq = P.kind === 'mush' ? (P.squash || 0) : 0;
      // a soft ripple ring where it meets the water
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, WATER_Y + 3, d.halfW + 14 + Math.sin(this.t * 2 + P.id) * 3, 5, 0, 0, TAU); g.stroke();
      const y0 = top - d.topY;
      if (sq > 0.01) {
        const bottom = y0 + d.h, syk = 1 - 0.14 * sq, sxk = 1 + 0.1 * sq;
        g.save(); g.translate(x, bottom); g.scale(sxk, syk); this._draw('plat_' + P.kind, -d.w / 2, -d.h, d.w, d.h); g.restore();
      } else this._draw('plat_' + P.kind, x - d.w / 2, y0, d.w, d.h);
      if (P.kind === 'pad') { g.strokeStyle = 'rgba(230,250,255,.85)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, top + 2, d.halfW + 2, 6, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); }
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
      const g = this.g, p = w.frog, A = EAH.Assets;
      const x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a), rot = lerp(p.prevRot, p.rot, a);
      // shadow on what is under him: the platform below, or the water
      let floor = WATER_Y + 2;
      for (const P of w.plats) { const d = EAH.PLATS[P.kind]; if (d && Math.abs(P.x - x) < d.halfW + 6 && P.top >= y - 2 && P.top < floor) floor = P.top; }
      const hgt = Math.max(0, floor - y), k = Math.max(0.25, 1 - hgt / 360);
      g.fillStyle = 'rgba(30,40,80,' + (0.25 * k).toFixed(3) + ')'; g.beginPath(); g.ellipse(x, floor + 2, 30 * k + 6, 5 * k + 1, 0, 0, TAU); g.fill();
      if (p.hurtT > 0 && p.state !== 'sleep' && Math.floor(p.hurtT * 10) % 2 === 1) g.globalAlpha = 0.78;
      const sq = p.squash || 1, sxk = 1 + (1 - sq) * 0.8;
      g.save(); g.translate(x, y); g.scale(sxk, sq); g.translate(0, -40); g.rotate(rot);
      if (A.custom.frog) {
        const [fw, fh] = A.fit('frog', 92, 92), bob = p.onGround ? Math.sin(this.t * 5) * 2 : 0;
        // little lilac dragon wings behind a photo: they flap fast on a double hop, slowly in the air
        const flapping = p.state === 'flap', wa = flapping ? Math.sin(this.t * 30) * 0.6 : p.onGround ? 0.1 : Math.sin(this.t * 8) * 0.25;
        g.fillStyle = '#c9b2f2'; g.strokeStyle = '#7d63b8'; g.lineWidth = 3;
        for (const sd of [-1, 1]) { g.save(); g.translate(sd * fw * 0.32, -fh * 0.12 + bob); g.rotate(sd * (-0.5 - wa)); g.beginPath(); g.ellipse(sd * 18, -10, 22, 12, 0, 0, TAU); g.fill(); g.stroke(); g.restore(); }
        this._draw('custom:frog', -fw / 2, -fh / 2 - 4 + bob, fw, fh);
        // little coral dragon feet so a photo still hops
        g.fillStyle = '#ff7a4d'; g.strokeStyle = '#b8462a'; g.lineWidth = 3;
        const spread = p.onGround ? 14 : 20;
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * spread, fh / 2 - 4 + bob, 11, 7, 0, 0, TAU); g.fill(); g.stroke(); }
      } else {
        const st = p.state || 'sit', key = 'frog_' + (['sit', 'crouch', 'jump', 'flap', 'fall', 'splash', 'sleep'].includes(st) ? st : 'sit');
        this._draw(key, -60, -72, 120, 120);
      }
      g.restore(); g.globalAlpha = 1;
    }

    /* Night: a dark overlay (half resolution) with soft holes where light is: Ember's warm glow (about world.day.vis
     * ahead of her), the ice lanterns and the glowing notes. The sky above the land is darkened less (it already has
     * the night colour + stars), so the overlay fades in from y 120 to y 300. Warm glows are added on top. */
    _night(w, a, day, scroll) {
      const d = Math.max(0, Math.min(0.9, day.dark || 0));
      if (d < 0.01) return;
      const g = this.g, dk = this.dk, dg = this.dg, s = dk.width / this.VW, zi = ZONE_INFO[this.vis.cur];
      const p = w.frog, x = lerp(p.prevX != null ? p.prevX : p.x, p.x, a), y = lerp(p.prevY, p.y, a);
      const rgb = hexRgb(zi.night).join(',');
      dg.setTransform(1, 0, 0, 1, 0, 0); dg.globalCompositeOperation = 'source-over';
      dg.clearRect(0, 0, dk.width, dk.height);
      const vg = dg.createLinearGradient(0, (120 + this.oy) * s, 0, (300 + this.oy) * s);
      vg.addColorStop(0, 'rgba(' + rgb + ',' + (d * 0.3).toFixed(3) + ')'); vg.addColorStop(1, 'rgba(' + rgb + ',' + d.toFixed(3) + ')');
      dg.fillStyle = vg; dg.fillRect(0, 0, dk.width, dk.height);
      dg.globalCompositeOperation = 'destination-out';
      const hole = (cx, cy, r, k, inner) => {
        const gr = dg.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(0,0,0,' + k + ')'); gr.addColorStop(inner || 0.55, 'rgba(0,0,0,' + (k * 0.85).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        dg.fillStyle = gr; dg.beginPath(); dg.arc(cx, cy, r, 0, TAU); dg.fill();
      };
      // Ember's glow reaches about `vis` px ahead: an ellipse stretched sideways, centred a little ahead of her
      const vis = Math.max(200, Math.min(900, day.vis || 430));
      // a lantern-beam ellipse ahead of her (from just behind her to ~1.1 × vis ahead) + a round glow around her
      const rx = vis * 0.62, ry = 190;
      dg.save(); dg.translate((x + vis * 0.5 + this.ox) * s, (y - 50 + this.oy) * s); dg.scale(1, ry / rx);
      hole(0, 0, rx * s, 0.86, 0.6);
      dg.restore();
      hole((x + this.ox) * s, (y - 50 + this.oy) * s, 210 * s, 0.92, 0.5);
      for (const lx of this._postXs(scroll)) hole((lx + this.ox) * s, (480 - 150 + 34 + this.oy) * s, 120 * s, 0.85);
      for (const n of w.notes) hole((lerp(n.prevX, n.x, a) + this.ox) * s, (lerp(n.prevY, n.y, a) + this.oy) * s, (n.glow ? 70 : 40) * s, n.glow ? 0.9 : 0.6);
      dg.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true;
      g.drawImage(dk, 0, 0, this.c.width, this.c.height);
      this._logical();
      const k = Math.min(1, d / 0.6);
      g.globalCompositeOperation = 'lighter';
      const glow = (cx, cy, r, col, al) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
      const pulse = 0.9 + 0.1 * Math.sin(this.t * 2.4);
      glow(x, y - 36, 150, '255,150,90', (0.16 * k * pulse).toFixed(3));   // Ember's warm tummy glow
      glow(x, y - 34, 34, '255,210,150', (0.32 * k * pulse).toFixed(3));
      for (const lx of this._postXs(scroll)) { glow(lx, 480 - 150 + 34, 60, '255,236,170', (0.3 * k).toFixed(3)); glow(lx, 480 - 150 + 34, 12, '255,250,220', (0.8 * k).toFixed(3)); }
      for (const n of w.notes) glow(lerp(n.prevX, n.x, a), lerp(n.prevY, n.y, a), n.glow ? 46 : 30, '240,170,255', ((n.glow ? 0.45 : 0.22) * k).toFixed(3));
      const wx = this.weather;
      if (wx) for (const q of wx.particles) if (q.sprite === 'glow' && q.alpha > 0.05) glow(q.x, q.y, q.size * 1.6, '255,226,170', (0.5 * k * Math.min(1, q.alpha)).toFixed(3));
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
      for (const f of this.flyers) {   // the caught note zips to the score
        const k = f.t / f.life, e = k * k, tx = 480, ty = 34 - this.oy * 0;
        const x = lerp(f.x, tx, e), y = lerp(f.y, ty, e) - Math.sin(k * Math.PI) * 40, s = 44 * (1 - k * 0.6);
        g.globalAlpha = 1 - k * 0.3;
        if (EAH.Assets.custom.note) { const [fw, fh] = EAH.Assets.fit('note', s, s); this._draw('custom:note', x - fw / 2, y - fh / 2, fw, fh); }
        else this._draw('note_' + f.sprite, x - s / 2, y - s / 2, s, s);
      }
      g.globalAlpha = 1;
      if (this._mode !== 'title') for (const t of this.texts) {
        if (t.t < 0) continue;
        const k = t.t / t.life, pop = Math.min(1, t.t / 0.12);
        const f = this.world && this.world.frog;
        const tx = t.follow && f ? f.x + t.dx : t.x, ty = t.follow && f ? Math.max(-this.oy + 185 + ((this.safe && this.safe.t) || 0), f.y + t.dy) : t.y;
        this._text(t.text, tx, ty - k * 30, Math.round(t.size * (0.7 + 0.3 * pop)), t.col, k > 0.7 ? (1 - k) / 0.3 : 1);
      }
    }

    _hud(w) {
      const g = this.g, sf = this.safe || { l: 0, r: 0, t: 0 };
      const left = Math.max(-this.ox + 14 + sf.l, -this.ox + 14), top = -this.oy + 12 + sf.t;
      const pill = (x, y, ww, hh) => {
        g.fillStyle = 'rgba(250,255,250,.74)'; g.strokeStyle = 'rgba(40,100,80,.35)'; g.lineWidth = 2;
        g.beginPath(); if (g.roundRect) g.roundRect(x, y, ww, hh, hh / 2); else g.rect(x, y, ww, hh); g.fill(); g.stroke();
      };
      const mh = w.maxHearts || 3;
      // Ember high up (seal bounce, rescue boing): fade the HUD part she is under (visual QA P2-2)
      const fr = w.frog, high = fr && fr.y - 110 < top + 130;
      const fadeL = high && fr.x < left + mh * 46 + 60 ? 0.35 : 1, fadeC = high && Math.abs(fr.x - 480) < 230 ? 0.35 : 1;
      this._hudA = this._hudA || { l: 1, c: 1 };
      this._hudA.l += (fadeL - this._hudA.l) * 0.2; this._hudA.c += (fadeC - this._hudA.c) * 0.2;
      g.save(); g.globalAlpha = this._hudA.l;
      pill(left - 8, top - 6, mh * 46 + 10, 46);
      for (let i = 0; i < mh; i++) {
        const full = i < w.hearts, x = left + i * 46, low = w.hearts === 1 && full && Math.floor(this.t * 3) % 2 === 0;
        g.globalAlpha = (low ? 0.55 : 1) * this._hudA.l;
        this._draw(full ? 'heart_full' : 'heart_empty', x, top, 40, 35);
      }
      g.restore();
      g.save(); g.globalAlpha = this._hudA.c;
      const hudC = this._hudA.c;
      this._text(String(w.score), 480, top + 26, 48, '#d63c8c', hudC, '#fffaf6');
      // planet bar under the score: 4 planet segments + Ember's place on the trip
      const bw = 200, bx = 480 - bw / 2, by = top + 58;
      pill(bx - 14, by - 7, bw + 28, 22);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ZONE_INFO[i].banner; g.globalAlpha = (i === w.zone % 4 ? 1 : 0.6) * hudC;
        g.beginPath(); g.roundRect ? g.roundRect(bx + i * 50 + 2, by, 46, 8, 4) : g.rect(bx + i * 50 + 2, by, 46, 8); g.fill();
      }
      g.globalAlpha = hudC;
      const trip = w.dayT != null ? w.dayT : (((w.zone || 0) % 4) + Math.min(1, (w.levelT || 0) / (w.levelLen || 60))) / 4;
      const mx = bx + Math.max(0, Math.min(1, trip)) * bw;
      g.fillStyle = '#ffd233'; g.strokeStyle = '#b87a08'; g.lineWidth = 2.5; g.beginPath(); g.arc(mx, by + 4, 7, 0, TAU); g.fill(); g.stroke();
      // the day dial under the planet bar: a little sky window with the sun or moon on an arc, and the time of day
      { const day = dayOf(w), dx = 480, dy = by + 40, ph = day.phase || 'day';
        const txt = PHASE_TXT[ph] || 'Day', tw = 86 + txt.length * 10;
        g.fillStyle = 'rgba(250,255,255,.82)'; g.strokeStyle = 'rgba(40,60,120,.4)'; g.lineWidth = 2;
        g.beginPath(); g.roundRect ? g.roundRect(dx - tw / 2, dy - 18, tw, 36, 12) : g.rect(dx - tw / 2, dy - 18, tw, 36); g.fill(); g.stroke();
        const wx0 = dx - tw / 2 + 8, sky = mix('#9fd4ff', zoneNight(w), Math.max(0, Math.min(1, 1 - day.light)));
        g.fillStyle = sky; g.beginPath(); g.roundRect ? g.roundRect(wx0, dy - 13, 48, 26, 8) : g.rect(wx0, dy - 13, 48, 26); g.fill();
        g.save(); g.beginPath(); g.rect(wx0, dy - 13, 48, 26); g.clip();
        const cyc = day.cyc || 0, an = Math.PI + cyc * TAU;   // sun: rises left at cyc 0, sets right at 0.5; moon opposite
        for (const [isSun, aa] of [[true, an], [false, an + Math.PI]]) {
          const cx = wx0 + 24 + Math.cos(aa) * 20, cy = dy + 12 + Math.sin(aa) * 20;
          if (cy > dy + 14) continue;
          g.fillStyle = isSun ? '#ffd84a' : '#f2f4ff'; g.strokeStyle = isSun ? '#d89a10' : '#8f98c8'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(cx, cy, isSun ? 6 : 5, 0, TAU); g.fill(); g.stroke();
        }
        g.restore();
        this._text(txt, dx + 30, dy + 1, 18, ph === 'night' ? '#7a49c8' : '#24427a', hudC, '#fffaf6');
      }
      g.restore();
      if (w.phase === 'playing' && w.hearts < mh && w.cfg && w.cfg.notesPerHeart) {
        const per = w.cfg.notesPerHeart, left2 = per - (w.noteCount % per);
        this._text('♥ in ' + left2 + ' notes', left + mh * 23 - 4, top + 56, 17, '#b8462a', 0.9, '#fffaf6');
      }
    }
    _banner() {
      const b = this.banner, k = b.t, al = k < 0.25 ? k / 0.25 : k > 1.8 ? Math.max(0, 1 - (k - 1.8) / 0.6) : 1;
      const col = ZONE_INFO[b.zone].banner, y = 190, turning = this.vis.prev >= 0 && this.vis.k < 0.8;
      const sz = Math.round(44 * (0.85 + 0.15 * Math.min(1, k / 0.25)));
      const nightB = dayOf(this.world).light < 0.5;   // visual QA P2-4: white title with a planet-colour outline at night
      if (nightB) this._text(b.text, 600, y, sz, '#ffffff', al, col); else this._text(b.text, 600, y, sz, col, al, '#fffaf0');
      if (b.sub && !turning) this._text(b.sub, 600, y - 40, 24, nightB ? '#e8e4ff' : '#2c3f6e', al, nightB ? '#2a2366' : '#fffaf0');
    }
    _readyPrompt(w) {
      const g = this.g, p = w.frog, bob = Math.sin(this.t * 4) * 6;
      const isTouch = EAH.Game && EAH.Game.isTouch;
      this._text(isTouch ? 'Tap to hop!' : 'Tap, click or Space to hop!', 600, 250 + bob, 34, '#27306e', 1, '#fffaf0');
      this._text('Tap again in the air to flap your wings', 600, 294, 20, '#2c3f6e', 0.95, '#fffaf0');
      this._text('Catch the notes: at night they glow ×2!', 600, 322, 20, '#2c3f6e', 0.95, '#fffaf0');
      const k = (this.t % 1);
      g.strokeStyle = 'rgba(39,48,110,' + (1 - k).toFixed(3) + ')'; g.lineWidth = 4;
      g.beginPath(); g.arc(p.x, p.y - 150, 12 + k * 18, 0, TAU); g.stroke();
    }
    _skyTop(key) {
      this._skyTopC = this._skyTopC || {};
      if (key in this._skyTopC) return this._skyTopC[key];   // null cached too (file:// SecurityError)
      const im = EAH.Assets.img['sky_' + key]; if (!im) return null;
      try {
        const c = document.createElement('canvas'); c.width = 96; c.height = 54;
        const q = c.getContext('2d'); q.drawImage(im, 0, 0, 96, 54);
        const d = q.getImageData(0, 0, 96, 1).data; let r = 0, gg = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4, hx = v => Math.round(v / n).toString(16).padStart(2, '0');
        return (this._skyTopC[key] = '#' + hx(r) + hx(gg) + hx(b));
      } catch (e) { return (this._skyTopC[key] = null); }
    }
    _bandTop() {
      const g = this.g, zi = ZONE_INFO[this.vis.cur];
      g.setTransform(1, 0, 0, 1, 0, 0);
      const h = Math.round((this.oy + 2) * this.px);
      const top = this._skyTop(zi.key) || zi.sky;   // the sky tile's own top colour: no seam
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, mix(top, '#000000', 0.15)); gr.addColorStop(1, top);
      g.fillStyle = gr; g.fillRect(0, 0, this.c.width, h);
      const n = this.world ? Math.max(0, Math.min(1, 1 - dayOf(this.world).light)) : 0;   // same night colour as the sky below
      if (n > 0.01) { g.globalAlpha = Math.min(0.88, n * 0.92); g.fillStyle = zi.night; g.fillRect(0, 0, this.c.width, h); g.globalAlpha = 1; }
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
  EAH.Renderer = Renderer;
})(window.EAH = window.EAH || {});
