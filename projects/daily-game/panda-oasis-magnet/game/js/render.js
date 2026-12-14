/* POM.Renderer — draws Dango's Lucky Oasis on a canvas.
 * The 960×540 logical stage is fitted with "contain"; the letterbox is filled with the tileable rippled sand
 * (the ground art's outer edge is exactly the surround colour, so the oasis sits in one continuous desert).
 * Order: surround → ground (a storybook page turn between chapters) → tint → ground particles → landing marks
 *        → shadows → magnet aura → y-sorted props / Burble / tumbleweeds / coins / melon / magnet / Dango
 *        → flying coins → air particles → front particles → juice (rings, "+N") → HUD → banners.
 * Moving things are interpolated between fixed simulation steps (world.alpha). Background layers are
 * rasterized once per scale and blitted pixel-exact. */
(function (POM) {
  'use strict';
  const LW = 960, LH = 540, TAU = Math.PI * 2;
  const SEASON_INFO = [
    { key: 'palms', name: 'The Palm Spring' }, { key: 'bazaar', name: 'The Rug Bazaar' },
    { key: 'dunes', name: 'The Windy Dunes' }, { key: 'stars', name: 'The Starlit Well' }
  ];
  const PSIZE = { mote: [16, 16], wisp: [48, 64], firefly: [24, 24], glint: [24, 24], droplet: [16, 20], sandgrain: [24, 24], smoke: [64, 64], dust: [32, 32], sparkle: [32, 32], spark: [12, 12], ripple: [48, 24] };
  const PROP_SIZE = { jar: [96, 120], cube: [70, 56], bun: [80, 64] };
  const COIN_COL = ['#e8a512', '#5f8fc4', '#d9622b', '#23a58a'];   // gold, silver-blue, copper, jade
  const TURN_T = 1.2;   // s; the storybook page turn between chapters

  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function ix(o, a) { return o.prevX != null ? lerp(o.prevX, o.x, a) : o.x; }
  function iy(o, a) { return o.prevY != null ? lerp(o.prevY, o.y, a) : o.y; }
  function iz(o, a) { return o.z == null ? 0 : (o.prevZ != null ? lerp(o.prevZ, o.z, a) : o.z); }
  /* the few raster sizes a particle sprite is cached at (prewarm and draw must ask for the same key) */
  function partBox(sprite, w) { const ps = PSIZE[sprite] || [16, 16], bw = Math.ceil(ps[0] * 1.5 / 8) * 8 * (w > ps[0] * 1.5 ? 2 : 1); return [bw, bw * ps[1] / ps[0]]; }
  /* a popup's y: high above the catch point (clear of Dango's face), or under her when she is near the top */
  /* '#rgb' / '#rrggbb' / 'rgb(…)' / 'rgba(…)' → the same colour at alpha 0 */
  function transparent(col) {
    let m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(col || '');
    if (m) return 'rgba(' + parseInt(m[1] + m[1], 16) + ',' + parseInt(m[2] + m[2], 16) + ',' + parseInt(m[3] + m[3], 16) + ',0)';
    m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(col || '');
    if (m) return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',0)';
    m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(col || '');
    if (m) return 'rgba(' + m[1] + ',' + m[2] + ',' + m[3] + ',0)';
    return 'rgba(0,0,0,0)';
  }
  function above(y, off) { return y - off >= 96 ? y - off : y + 30 + (off - 118); }
  function pal(zone) { const P = POM.Assets.palette || POM.Assets.DEFAULT_PALETTE; return P[SEASON_INFO[mod(zone, 4)].key] || POM.Assets.DEFAULT_PALETTE.palms; }

  class Renderer {
    constructor(canvas) {
      this.c = canvas; this.g = canvas.getContext('2d', { alpha: false });
      this.px = 1; this.cssScale = 1; this.maxPx = 0;
      this.VW = LW; this.VH = LH; this.ox = 0; this.oy = 0;
      this.vis = { cur: 0, prev: -1, k: 1 };
      this.texts = []; this.rings = [];
      this.shake = 0; this.t = 0; this.banner = null; this.ribbon = null;
      this.comboPop = 9; this.meterPop = 9; this.heartPop = 9; this.dispGot = 0;
      this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
      this.hudRight = LW - 110;
      this._spr = { clear: () => { POM.Assets._cache.clear(); POM.Assets._stale = null; this._bgCache = {}; this._bgStale = null; } };
      this._bgCache = {};
    }
    static get SEASON_INFO() { return SEASON_INFO; }

    resize(insets) {
      if (insets) this.insets = insets;
      const W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight), dpr = window.devicePixelRatio || 1;
      const stale = Object.assign({}, this._bgStale);
      for (let s = 0; s < 4; s++) { const L = this._cachedGround(s); if (L) stale[s] = L; }
      this.cssScale = Math.min(W / LW, H / LH);
      let px = this.cssScale * dpr;
      const cap = Math.sqrt((1920 * 1080) / (W * H * dpr * dpr));   // backing store ≈ ≤ 1920×1080 device px
      if (cap < 1) px *= cap;
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = px;
      this.VW = W / this.cssScale; this.VH = H / this.cssScale;
      this.ox = (this.VW - LW) / 2; this.oy = (this.VH - LH) / 2;
      this.c.width = Math.round(this.VW * px); this.c.height = Math.round(this.VH * px);
      this.c.style.width = W + 'px'; this.c.style.height = H + 'px';
      this.portrait = H > W;
      POM.Assets.setScale(px);
      this._bgCache = {}; this._seaPat = null; this._bgStale = stale;
      this._measureHud();
      this.prewarm(this.vis.cur); this.prewarm(this.vis.cur + 1);
    }
    _measureHud() {
      const k = 1 / this.cssScale, i = this.insets || {};
      this.safe = { l: (i.left || 0) * k, r: (i.right || 0) * k, t: (i.top || 0) * k, b: (i.bottom || 0) * k };
      const b = document.getElementById('hud');
      if (b && !b.classList.contains('hidden')) {
        const r = b.getBoundingClientRect();
        if (r.width > 0) { this.hudRight = r.left * k - this.ox - 10; this.hudBottom = r.bottom * k - this.oy; }
      }
    }
    /* CSS px (relative to the canvas' top-left) → logical stage coordinates */
    toLogical(cx, cy) { return [cx / this.cssScale - this.ox, cy / this.cssScale - this.oy]; }

    attach(world, weather) {
      this.world = world; this.weather = weather; this.texts.length = 0; this.rings.length = 0; this.shake = 0;
      this.banner = null; this.ribbon = null; this.comboPop = 9; this.meterPop = 9; this.heartPop = 9; this.dispGot = 0;
      this._lastHearts = world ? world.hearts : 0;
    }
    setLevel(zone, instant) {
      zone = mod(zone, 4);
      if (instant || zone === this.vis.cur) this.vis = { cur: zone, prev: -1, k: 1 };
      else this.vis = { cur: zone, prev: this.vis.cur, k: 0 };
      const keep = [zone, mod(zone + 1, 4), this.vis.prev];
      for (const k in this._bgCache) {
        const m = /^(?:ground_(\w+)|cg(\d))@/.exec(k); if (!m) continue;
        const s = m[1] ? SEASON_INFO.findIndex(i => i.key === m[1]) : +m[2];
        if (!keep.includes(s)) delete this._bgCache[k];
      }
      this.prewarm(zone); this.prewarm(zone + 1);
    }

    /* ---------- cached layers ---------- */
    _layer(key, w, h) {
      const ck = key + '@' + this.px.toFixed(4);
      let c = this._bgCache[ck];
      if (c) return c;
      const src = POM.Assets.img[key];
      if (!src) return null;
      c = document.createElement('canvas');
      c.width = Math.round(w * this.px); c.height = Math.round(h * this.px);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      this._bgCache[ck] = c;
      return c;
    }
    /* The ground of a zone; with a custom "meadow" picture, the picture covers the island inside the beach. */
    _ground(zone) {
      const key = 'ground_' + SEASON_INFO[mod(zone, 4)].key, A = POM.Assets;
      if (!A.custom.ground) return this._layer(key, LW, LH);
      const ck = 'cg' + zone + '@' + this.px.toFixed(4) + '|' + (A._ver || 0);
      if (this._bgCache[ck]) return this._bgCache[ck];
      for (const k in this._bgCache) if (k.startsWith('cg' + zone + '@')) delete this._bgCache[k];
      const base = this._layer(key, LW, LH);
      const c = document.createElement('canvas'); c.width = Math.round(LW * this.px); c.height = Math.round(LH * this.px);
      const g = c.getContext('2d'), p = this.px;
      if (base) g.drawImage(base, 0, 0);
      const src = A.custom.ground, bx = 28, by = 80, bw = LW - 56, bh = LH - 80 - 18;
      const k = Math.max(bw / src.width, bh / src.height), dw = src.width * k, dh = src.height * k;
      g.save(); g.scale(p, p); rr(g, bx, by, bw, bh, 26); g.clip();
      // soften a photo so Dango, the tumbles and the coins stay readable on it (filter where supported + a light wash)
      try { g.filter = 'saturate(.55) contrast(.7) brightness(1.1)'; } catch (e) { /* old Safari */ }
      g.drawImage(src, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
      g.filter = 'none';
      g.fillStyle = 'rgba(255,250,235,.28)'; g.fillRect(bx, by, bw, bh);
      g.restore();
      this._bgCache[ck] = c;
      return c;
    }
    /* the ground layer if it is already rasterized at the current scale (never rasterizes) */
    _cachedGround(zone) {
      zone = mod(zone, 4);
      const A = POM.Assets, px = this.px.toFixed(4);
      return this._bgCache[A.custom.ground ? 'cg' + zone + '@' + px + '|' + (A._ver || 0) : 'ground_' + SEASON_INFO[zone].key + '@' + px] || null;
    }
    /* for the frame: current-scale layer, else the old-scale stand-in after a resize, else rasterize now */
    _groundNow(zone) { return this._cachedGround(zone) || (this._bgStale && this._bgStale[mod(zone, 4)]) || this._ground(zone); }
    _sea() {
      if (this._seaPat) return this._seaPat;
      const L = this._layer('sea', 240, 240); if (!L) return null;
      this._seaPat = this.g.createPattern(L, 'repeat');
      return this._seaPat;
    }
    prewarm(zone) {
      zone = mod(zone, 4);
      const key = SEASON_INFO[zone].key, jobs = this._warmJobs || (this._warmJobs = []);
      const add = (id, fn) => { if (!jobs.some(j => j.id === id)) jobs.push({ id, fn }); };
      if (POM.Assets.custom.ground) add('ground_' + key, () => this._force(this._ground(zone)));
      else add('ground_' + key, this._groundStrip(zone));   // the full-screen SVG in 4 bands: no single long task
      add('sea', () => this._force(this._layer('sea', 240, 240)));
      add('props_' + key, () => {
        const A = POM.Assets, list = [[zone >= 3 ? 'maker_night' : 'maker', 216, 180]];
        ['jar', 'cube', 'bun'].forEach(k => list.push([k + '_' + key, PROP_SIZE[k][0], PROP_SIZE[k][1]]));
        A.warm(list);
      });
      add('chars', () => {
        const list = [];
        ['idle', 'walk1', 'walk2', 'happy', 'hurt', 'sleep'].forEach(f => list.push(['dango_' + f, 72, 72]));
        ['tumble_body', 'tumble_face', 'tumble_face_dizzy'].forEach(f => list.push([f, 56, 56]));
        list.push(['magnet', 40, 40], ['magnet', 20, 20], ['melon', 36, 36], ['heart_full', 26, 24], ['heart_empty', 26, 24], ['p_sparkle', 24, 24]);
        [0, 1, 2, 3].forEach(k => list.push(['coin_' + k, 40, 40], ['coin_' + k, 22, 22]));
        POM.Assets.warm(list);
      });
      const ps = { palms: ['mote', 'ripple'], bazaar: ['wisp', 'glint'], dunes: ['sandgrain'], stars: ['firefly', 'glint'] }[key];
      add('parts_' + key, () => POM.Assets.warm(ps.concat(['smoke', 'dust', 'ripple', 'sparkle', 'spark', 'droplet']).map(p => ['p_' + p].concat(partBox(p, 0)))));
      this._pumpWarm();
    }
    /* One idle job that rasterizes the zone's ground layer one horizontal band per call (clip + whole-SVG draw;
     * Skia only rasterizes inside the clip) and re-queues itself until the layer is complete. A 960×540 ground at
     * a 1920×1080 backing store was one 80–150 ms task at 4× CPU; a band is ≤ ~38 ms. The layer only enters the
     * cache when all bands are drawn, so a frame never shows a half-drawn ground (it falls back to _ground()). */
    _groundStrip(zone) {
      const key = 'ground_' + SEASON_INFO[zone].key, N = 4;
      let job = null;
      const step = () => {
        const ck = key + '@' + this.px.toFixed(4), src = POM.Assets.img[key];
        if (this._bgCache[ck] || !src) { job = null; return; }
        if (!job || job.ck !== ck) {   // first band, or the scale changed since the last band: start over
          const c = document.createElement('canvas'); c.width = Math.round(LW * this.px); c.height = Math.round(LH * this.px);
          job = { ck, c, g: c.getContext('2d'), next: 0 };
        }
        const W = job.c.width, H = job.c.height, y0 = Math.floor(H * job.next / N), y1 = Math.floor(H * (job.next + 1) / N), g = job.g;
        g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); g.drawImage(src, 0, 0, W, H); g.restore();
        try { g.getImageData(0, y0, 1, 1); } catch (e) { /* ignore */ }
        if (++job.next >= N) { this._bgCache[ck] = job.c; job = null; }
        else this._warmJobs.unshift({ id: key, fn: step });   // next band in the next idle slot
      };
      return step;
    }
    _pumpWarm() {
      if (!this._warmJobs || !this._warmJobs.length) { if (!this._warmT) this._bgStale = null; return; }   // all new layers ready
      if (this._warmT) return;
      const ric = window.requestIdleCallback ? (f => window.requestIdleCallback(f, { timeout: 300 }))
                                             : (f => setTimeout(() => f({ timeRemaining: () => 0 }), 40));   // iOS Safari: no rIC
      this._warmT = ric(dl => {
        this._warmT = 0;
        do { const j = this._warmJobs.shift(); if (!j) break; try { j.fn(); } catch (e) { /* missing art: fallbacks */ } }
        while (this._warmJobs.length && dl.timeRemaining() > 12);
        this._pumpWarm();
      });
    }
    _force(c) { if (c) { try { c.getContext('2d').getImageData(0, 0, 1, 1); } catch (e) { /* ignore */ } } return c; }
    _draw(key, x, y, w, h) { const s = POM.Assets.sprite(key, w, h); if (s) { this.g.drawImage(s, x, y, w, h); return true; } return false; }

    /* ---------- events → juice ---------- */
    onEvents(evts) {
      const wx = this.weather, w = this.world;
      for (const e of evts) {
        switch (e.type) {
          case 'intro': {
            const s = mod(e.zone != null ? e.zone : e.level, 4), P = pal(s), lv = (e.level != null ? e.level : s);
            this.banner = null;
            this.ribbon = { text: SEASON_INFO[s].name, sub: 'Chapter ' + (lv + 1) + ' · Catch ' + (w ? w.goal : 10) + ' coins!' + ((w && w.loop > 0) ? ' · Faster!' : ''), t: 0, life: 1.6, col: P.banner };
            this.dispGot = 0;
            break;
          }
          case 'go': this.ribbon = { text: 'Go!', t: 0, life: 0.8, col: '#3c9a3d' }; break;
          case 'step': break;
          case 'pop': this.rings.push({ x: e.x, y: e.y, r: 8, t: 0, life: 0.45, col: '255,236,170', w: 3, flat: true }); if (wx) wx.dust(e.x, e.y); break;
          case 'rumble': this.shake = Math.max(this.shake, 0.25); this._shakeAmp = 2; break;
          case 'blow': if (wx) {
            const S = POM.SPOUT; wx.smoke(S.x, S.y); wx.smoke(S.x - 8, S.y + 4);
            if (wx.splash) wx.splash(S.x, S.y); else wx.burst('drops', S.x, S.y, 8);
          } break;
          case 'land': if (wx) { wx.dust(e.x, e.y); } this.rings.push({ x: e.x, y: e.y, r: 6, t: 0, life: 0.3, col: '255,240,200', w: 2, flat: true }); break;
          case 'bounce': if (wx && e.x != null) wx.dust(e.x, e.y); break;
          case 'tumbleHop': if (wx && e.x != null) wx.dust(e.x, e.y); break;
          case 'coin': {
            const col = COIN_COL[e.kind || 0];
            if (wx) { wx.burst('sparkle', e.x, e.y - 22, 6); wx.burst('spark', e.x, e.y - 22, 4); }
            this.rings.push({ x: e.x, y: e.y - 22, r: 14, t: 0, life: 0.4, col: '255,232,150', w: 4 });
            // magnet catches come 4–6 in < 0.5 s: fan them out (±26 px, stepping up 20 px), smaller and shorter
            const live = e.magnet ? this.texts.filter(t => t.t < 0.35 && /^\+\d/.test(t.text)).length : 0, slot = live % 3;
            this.texts.push({ x: e.x + (e.magnet ? (slot - 1) * 26 : 0), y: above(e.y, 118) - (e.magnet ? slot * 20 : 0), text: '+' + e.score, t: 0, life: e.magnet ? 0.6 : 0.8, col, size: e.magnet ? 22 : 28 });
            if (e.combo >= 2) { this.comboPop = 0; if (e.combo === 5 || e.combo % 10 === 0) this.texts.push({ x: e.x, y: e.magnet ? above(e.y, 118) - 64 : above(e.y, 148), text: 'Combo ×' + e.combo + '!', t: 0, life: 0.95, col: '#e0662a', size: e.magnet ? 22 : 24, delay: e.magnet ? 0 : 0.06 }); }
            this.meterPop = 0; this.magPop = 0;
            break;
          }
          case 'comboEnd': break;
          case 'magnetSpawn':
            this.rings.push({ x: e.x, y: e.y, r: 10, t: 0, life: 0.6, col: '255,120,110', w: 4, flat: true });
            if (wx) wx.burst('sparkle', e.x, e.y - 40, 8);
            this.texts.push({ x: e.x, y: Math.max(110, above(e.y, 90)), text: 'A magnet!', t: 0, life: 1.1, col: '#d8343a', size: 24 });
            this.magPop = 0;
            break;
          case 'magnetOn':
            this.magPop = 0;
            this.ribbon = { text: 'Magnet!', sub: 'Coins fly to Dango', t: 0, life: 1.5, col: '#d8343a', y: null };
            this.rings.push({ x: e.x, y: e.y - 30, r: 20, t: 0, life: 0.5, col: '255,150,140', w: 5 });
            this.rings.push({ x: e.x, y: e.y, r: 24, t: 0, life: 0.7, col: '255,200,190', w: 3, flat: true });
            if (wx) { wx.burst('sparkle', e.x, e.y - 34, 10); wx.burst('coins', e.x, e.y - 34, 8); }
            break;
          case 'magnetOff': { const T = w && w.dango; if (T) { this.rings.push({ x: T.x, y: T.y, r: 60, t: 0, life: 0.4, col: '255,190,180', w: 2, flat: true }); } break; }
          case 'magnetGone': if (wx && e.x != null) { wx.dust(e.x, e.y); wx.burst('sparkle', e.x, e.y - 24, 5); } break;
          case 'pinch': this.shake = 0.35; this._shakeAmp = 6; this.heartPop = 0; if (wx) wx.burst('stars', e.x, e.y - 50, 7); { const M = POM.MAKER, by = above(e.y, 120), onB = Math.abs(e.x - M.x) < 130 && by > M.y - 190 && by < M.y + 20;
            // never on Burble's face (the last bump → nap happens right in front of the basin): step sideways, away from it
            this.texts.push({ x: onB ? M.x + (e.x < M.x ? -1 : 1) * 150 : e.x, y: by, text: 'Boing!', t: 0, life: 0.8, col: '#d94a3a', size: 26 }); } break;
          case 'melonPop': this.rings.push({ x: e.x, y: e.y, r: 12, t: 0, life: 0.6, col: '255,150,150', w: 4, flat: true }); break;
          case 'melon': this.heartPop = 0; if (wx) wx.burst('sparkle', e.x, e.y - 20, 10); this.texts.push({ x: e.x, y: above(e.y, 112), text: '+1 ♥', t: 0, life: 0.9, col: '#ff4d6a', size: 28 }); break;
          case 'fade': if (wx && e.x != null) { if (wx.sink) wx.sink(e.x, e.y); else wx.dust(e.x, e.y); } break;
          case 'levelClear': {
            const s = mod(e.level, 4), P = pal(s);
            if (wx) { wx.burst('confetti', 480, 150, 60); wx.burst('sparkle', 480, 270, 12); }
            this.banner = { text: 'The end of ' + SEASON_INFO[s].name.replace(/^The /, 'the ') + '!', sub: 'Bonus +' + (e.bonus || 0) + (e.perfect ? '  ·  Perfect!' : '') + '  ·  Turn the page…', t: 0, life: 2.5, col: P.banner };
            this.ribbon = null;
            break;
          }
          case 'gameOver': this.banner = { text: 'Nap time!', sub: 'Dango curls up on the carpet…', t: 0, life: 99, col: '#6f86c8' }; this.ribbon = null; break;
        }
      }
    }

    update(dt) {
      this._dtLast = dt;
      this.t += dt;
      const w = this.world, wx = this.weather;
      if (wx) wx.update(dt);
      if (this.vis.k < 1) {
        const V = this.vis;
        V.wait = (V.wait || 0) + dt;
        if (V.k > 0 || this._cachedGround(V.cur) || V.wait > 0.6) V.k = Math.min(1, V.k + dt / TURN_T);
        else this._pumpWarm();
        if (V.k >= 1) V.prev = -1;
      }
      for (const a of [this.texts, this.rings]) { for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t >= a[i].life + (a[i].delay || 0)) a.splice(i, 1); } }
      this.shake = Math.max(0, this.shake - dt);
      this.comboPop += dt; this.meterPop += dt; this.heartPop += dt; this.magPop = (this.magPop == null ? 9 : this.magPop) + dt;
      if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.life) this.banner = null; }
      if (this.ribbon) { this.ribbon.t += dt; if (this.ribbon.t > this.ribbon.life) this.ribbon = null; }
      if (w) this.dispGot += ((w.got || 0) - this.dispGot) * Math.min(1, dt * 10);
    }

    /* ---------- frame ---------- */
    draw(mode) {
      const g = this.g, p = this.px, w = this.world;
      const a = w && w.alpha != null ? w.alpha : 0;
      g.setTransform(1, 0, 0, 1, 0, 0);
      let sx = 0, sy = 0;
      if (this.shake > 0) { const m = (this._shakeAmp || 4) * Math.min(1, this.shake / 0.25); sx = Math.sin(this.t * 71) * m; sy = Math.cos(this.t * 53) * m; }
      const gx = Math.round((this.ox + sx) * p), gy = Math.round((this.oy + sy) * p), gw = Math.round(LW * p), gh = Math.round(LH * p);
      const V = this.vis, CW = this.c.width, CH = this.c.height;
      // while the new chapter's page is still rasterizing in idle time, the old page simply stays (no long frame)
      const held = V.prev >= 0 && V.k === 0 && !this._cachedGround(V.cur) && (V.wait || 0) <= 0.6;
      const cur = held ? (this._cachedGround(V.prev) || (this._bgStale && this._bgStale[mod(V.prev, 4)]) || this._groundNow(V.cur)) : this._groundNow(V.cur);
      // 1. the rippled-sand surround (still: sand does not drift) — only where the opaque ground will not cover it
      if (!cur || gx > 0 || gy > 0 || gx + gw < CW || gy + gh < CH) {
        g.save();
        if (cur) { g.beginPath(); g.rect(0, 0, CW, CH); g.rect(gx + 1, gy + 1, gw - 2, gh - 2); g.clip('evenodd'); }
        const pat = this._sea();
        if (pat) {
          const dx = 0, dy = 0;
          g.setTransform(1, 0, 0, 1, Math.round((this.ox - dx) * p), Math.round((this.oy + dy) * p));
          g.fillStyle = pat; g.fillRect(-(this.ox - dx + 240) * p, -(this.oy + 240) * p, CW + 480 * p, CH + 480 * p);
        } else { g.fillStyle = pal(this.vis.cur).sea || '#7f8794'; g.fillRect(0, 0, CW, CH); }
        g.restore();
      }
      // 2. ground (pixel-exact); between chapters the old page turns away to the left (storybook page turn)
      const turning = this.vis.prev >= 0 && this.vis.k < 1;
      const pr = turning ? (this._cachedGround(this.vis.prev) || (this._bgStale && this._bgStale[mod(this.vis.prev, 4)])) : null;
      let edge = -1;
      if (pr) {
        edge = this._turnEdge(gx, gw);
        if (edge < CW) { const nw = this._cachedGround(this.vis.cur) || (this.vis.k > 0 ? cur : null); if (nw) g.drawImage(nw, gx, gy, gw, gh); }
        if (edge > 0) { g.save(); g.beginPath(); g.rect(0, 0, edge, CH); g.clip(); g.drawImage(pr, gx, gy, gw, gh); g.restore(); }
        this._curl(edge, gy, gh);
      } else if (cur) g.drawImage(cur, gx, gy, gw, gh);
      this._edgeL = pr ? edge / p - this.ox - sx : -1e9;   // logical x of the turning edge (props appear right of it)

      g.setTransform(p, 0, 0, p, (this.ox + sx) * p, (this.oy + sy) * p);
      const P = pal(this.vis.cur);
      // letterbox: blend the island picture's flat sea edge into the wavy tiled sea (no visible band)
      if (cur && (this.ox > 1 || this.oy > 1)) this._seaBlend(P.sea || '#7f8794');
      if (P.tintAlpha > 0) { g.globalAlpha = P.tintAlpha; g.fillStyle = P.tint; g.fillRect(0, 0, LW, LH); g.globalAlpha = 1; }
      if (w) {
        this._particles('ground');
        this._landMarks(w);
        this._shadows(w, a);
        this._magnetAura(w, a);
        this._sorted(w, a);
      }
      this._particles('air');
      this._particles('front');
      this._juice();
      if (w && this.debugView) this._debug(w, a);
      // HUD + banners (no shake)
      g.setTransform(p, 0, 0, p, this.ox * p, this.oy * p);
      if (mode !== 'title' && w) { this._hud(w); g.globalAlpha = 1; }
      this._banners(mode);
      if (mode === 'over') this._napBeside();
    }

    /* page turn: the old page slides off to the left with a curled, shaded edge (device px) */
    _turnEdge(gx, gw) { const t = this.vis.k, e = t * t * (3 - 2 * t); return Math.round(gx + gw * (1 - e) + (e >= 1 ? -1 : 0)); }
    _curl(edge, gy, gh) {
      const g = this.g, t = this.vis.k, cw = Math.max(8, 70 * this.px * Math.sin(Math.PI * clamp(t, 0, 1)));
      g.save();
      const sh = g.createLinearGradient(edge, 0, edge + cw * 0.9, 0);   // shadow cast on the new page
      sh.addColorStop(0, 'rgba(60,35,10,.35)'); sh.addColorStop(1, 'rgba(60,35,10,0)');
      g.fillStyle = sh; g.fillRect(edge, gy, cw * 0.9, gh);
      const pg = g.createLinearGradient(edge - cw, 0, edge, 0);         // the back of the turning page (paper)
      pg.addColorStop(0, 'rgba(251,241,217,0)'); pg.addColorStop(0.55, 'rgba(251,241,217,.88)'); pg.addColorStop(1, 'rgba(214,190,150,.97)');
      g.fillStyle = pg; g.fillRect(edge - cw, gy, cw, gh);
      g.restore();
    }

    _particles(layer) {
      const wx = this.weather; if (!wx) return;
      const g = this.g;
      for (const q of wx.particles) {
        if (q.layer !== layer || q.alpha <= 0.01) continue;
        g.globalAlpha = clamp(q.alpha, 0, 1);
        if (q.sprite === 'confetti') {
          g.save(); g.translate(q.x, q.y); g.rotate(q.rot || 0); g.scale(q.flipX || 1, 1);
          g.fillStyle = q.color || '#ffd23f'; g.fillRect(-q.size / 2, -q.size * 0.3, q.size, q.size * 0.6); g.restore();
          continue;
        }
        const ps = PSIZE[q.sprite] || [16, 16], w = q.size, h = q.size * ps[1] / ps[0];
        const bb = partBox(q.sprite, w);   // cache a few raster sizes only
        const s = POM.Assets.sprite('p_' + q.sprite, bb[0], bb[1]);
        if (!s) continue;
        if (q.color && q.sprite === 'sparkle') { /* tinted stars: draw a soft dot of the colour behind */ g.fillStyle = q.color; g.beginPath(); g.arc(q.x, q.y, w * 0.18, 0, TAU); g.fill(); }
        if ((q.rot || 0) !== 0 || (q.flipX || 1) !== 1) {
          g.save(); g.translate(q.x, q.y); g.rotate(q.rot || 0); g.scale(q.flipX || 1, 1);
          g.drawImage(s, -w / 2, -h / 2, w, h); g.restore();
        } else g.drawImage(s, q.x - w / 2, q.y - h / 2, w, h);
      }
      g.globalAlpha = 1;
    }

    /* where a falling coin will land: a soft pulsing ring (kids read it like the shadow) */
    _landMarks(w) {
      const g = this.g;
      for (const n of w.coins) {
        if (n.state !== 'fly' || n.landX == null || (n.bounces || 0) > 0 || (n.z || 0) < 6) continue;
        const k = 0.5 + 0.5 * Math.sin(this.t * 10 + n.id), near = clamp(1 - (n.z || 0) / 220, 0.3, 1);
        g.strokeStyle = 'rgba(255,246,214,' + ((0.3 + 0.35 * k) * near).toFixed(3) + ')'; g.lineWidth = 2.5;
        g.beginPath(); g.ellipse(n.landX, n.landY, 14 + 3 * k, 6.5 + 1.5 * k, 0, 0, TAU); g.stroke();
      }
    }
    _shadow(x, y, rx, ry, al) { const g = this.g; g.fillStyle = 'rgba(70,46,30,' + al.toFixed(3) + ')'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
    _shadows(w, a) {
      const T = w.dango, tz = iz(T, a), tk = 1 / (1 + tz / 70);
      this._shadow(ix(T, a), iy(T, a) - 1, 30 * tk, 8 * tk, 0.24 * tk + 0.04);   // the carpet is wide
      for (const c of w.tumbles) { const z = iz(c, a), k = 1 / (1 + z / 60); this._shadow(ix(c, a), iy(c, a) - 1, 21 * k, 6 * k, (c.state === 'enter' ? 0.1 : 0.22) * k); }
      const blink = (w.cfg && w.cfg.blinkTime) || (POM.CONFIG && POM.CONFIG.blinkTime) || 2;
      for (const n of w.coins) {
        const z = iz(n, a), k = 1 / (1 + z / 120), left = (n.life || 99) - (n.age || 0);
        const s = n.state === 'ground' && left < blink ? 0.3 + 0.7 * clamp(left / blink, 0, 1) : 1;   // shrinks as the coin sinks (same s as _coin)
        this._shadow(ix(n, a), iy(n, a), 13 * k * s, 5 * k * s, 0.22 * k * s);
      }
      if (w.melon) { const m = w.melon, z = iz(m, a), k = 1 / (1 + z / 120); this._shadow(ix(m, a), iy(m, a), 13 * k, 5 * k, 0.22 * k); }
      const M = w.magnetItem; if (M) { const z = iz(M, a), k = 1 / (1 + z / 120); this._shadow(ix(M, a), iy(M, a), 15 * k, 5.5 * k, 0.24 * k); }
    }

    /* the twist on the ground: pulsing rings around Dango and faint field lines while the magnet is on */
    _magnetAura(w, a) {
      const Mg = w.magnet; if (!Mg || !Mg.on) return;
      const g = this.g, T = w.dango, x = ix(T, a), y = iy(T, a), z = iz(T, a);
      const R = (w.cfg && w.cfg.magnetR) || (POM.CONFIG && POM.CONFIG.magnetR) || 220;
      const tOn = Mg.t != null ? Mg.t : 9, left = Mg.left != null ? Mg.left : 9;
      let str = clamp(tOn / 0.35, 0, 1);
      if (left < 1.5) str *= 0.55 + 0.45 * (0.5 + 0.5 * Math.cos(this.t * 18));   // flickers when it runs out
      // 3 rings shrinking towards Dango (the pull), on the ground plane
      for (let i = 0; i < 3; i++) {
        const k = mod(this.t * 0.9 + i / 3, 1), r = R * (1 - k) + 26 * k;
        g.strokeStyle = 'rgba(255,110,100,' + (0.32 * str * Math.sin(k * Math.PI)).toFixed(3) + ')'; g.lineWidth = 2 + 2 * k;
        g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, TAU); g.stroke();
      }
      // faint field lines: little arcs that curl in from the ring to Dango, slowly turning
      g.lineWidth = 1.6; g.setLineDash([5, 7]); g.lineDashOffset = -this.t * 40;
      for (let i = 0; i < 6; i++) {
        const ang = i * TAU / 6 + this.t * 0.35, ox = Math.cos(ang) * R * 0.62, oy = Math.sin(ang) * R * 0.62 * 0.42;
        g.strokeStyle = 'rgba(255,214,200,' + (0.35 * str).toFixed(3) + ')';
        g.beginPath(); g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox * 0.35 - oy * 0.6, y + oy * 0.35 + ox * 0.25 - z * 0.5, x, y - z * 0.6);
        g.stroke();
      }
      g.setLineDash([]); g.lineDashOffset = 0;
      // a warm glow under the carpet
      const rg = g.createRadialGradient(x, y - z * 0.5, 4, x, y - z * 0.5, 70);
      rg.addColorStop(0, 'rgba(255,150,130,' + (0.28 * str).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,150,130,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y - z * 0.5, 70, 0, TAU); g.fill();
    }

    _sorted(w, a) {
      const list = [];
      for (const o of (w.obstacles || [])) list.push({ y: o.y, k: 'obs', o });
      for (const c of w.tumbles) list.push({ y: iy(c, a), k: 'tumble', o: c });
      const flying = [];
      for (const n of w.coins) { if (n.state === 'fly' && iz(n, a) > 24) flying.push(n); else list.push({ y: iy(n, a), k: 'coin', o: n }); }
      if (w.melon) list.push({ y: iy(w.melon, a), k: 'melon', o: w.melon });
      if (w.magnetItem) list.push({ y: iy(w.magnetItem, a), k: 'magnet', o: w.magnetItem });
      list.push({ y: iy(w.dango, a), k: 'dango', o: w.dango });
      list.sort((A, B) => A.y - B.y);
      for (const it of list) {
        if (it.k === 'obs') this._obstacle(it.o, w);
        else if (it.k === 'tumble') this._tumble(it.o, a);
        else if (it.k === 'coin') this._coin(it.o, a, w);
        else if (it.k === 'melon') this._melon(it.o, a);
        else if (it.k === 'magnet') this._magnetItem(it.o, a);
        else this._dango(w, a);
      }
      for (const n of flying) this._coin(n, a, w);
    }

    /* 1 normally; lower when Dango is behind this obstacle (so a child never loses sight of him) */
    _seeThrough(o, w, halfW, height, al) {
      const T = w.dango, dx = Math.abs(T.x - o.x), dy = o.y - T.y;
      if (dy > 0 && dy < height && dx < halfW) return al;
      return 1;
    }
    _obstacle(o, w) {
      const g = this.g, key = SEASON_INFO[this.vis.cur].key;
      if (o.kind === 'maker') {
        g.globalAlpha = this._seeThrough(o, w, 96, 150, 0.6);
        const V = w.maker || {}, x = POM.MAKER.x, y = POM.MAKER.y;
        let sxk = 1, syk = 1, rot = 0;
        if (V.rumbleT > 0) { const k = V.rumbleT; rot = Math.sin(this.t * 38) * 0.015; sxk = 1 + 0.02 * Math.sin(this.t * 31); syk = 1 - 0.015 * Math.sin(this.t * 31) + 0.02 * (1 - k); }
        if (V.puffT > 0) { const k = V.puffT / 0.6; syk *= 1 + 0.06 * Math.sin(k * Math.PI); sxk *= 1 - 0.03 * Math.sin(k * Math.PI); }
        const sp = this.vis.cur >= 3 ? 'maker_night' : 'maker';
        g.save(); g.translate(x, y); g.rotate(rot); g.scale(sxk, syk);
        if (!this._draw(sp, -108, -171, 216, 180)) { g.fillStyle = '#5d8fc0'; g.beginPath(); g.ellipse(0, -40, 96, 40, 0, 0, TAU); g.fill(); }
        g.restore();
        // the jet glows while Burble gurgles / splashes
        const glow = Math.max(V.rumbleT > 0 ? 0.5 + 0.5 * Math.sin(this.t * 20) : 0, V.puffT > 0 ? V.puffT / 0.6 : 0);
        if (glow > 0.02) {
          const C = POM.SPOUT, rg = g.createRadialGradient(C.x, C.y, 2, C.x, C.y, 46);
          rg.addColorStop(0, 'rgba(200,240,255,' + (0.6 * glow).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(160,220,255,0)');
          g.fillStyle = rg; g.beginPath(); g.arc(C.x, C.y, 46, 0, TAU); g.fill();
        }
        g.globalAlpha = 1;
        return;
      }
      const S = PROP_SIZE[o.kind] || [70, 56];
      // during the page turn the new chapter's props pop up once the turning page has uncovered them
      const el = this._edgeL != null ? this._edgeL : -1e9;
      const pop = el > -1e8 ? clamp((o.x - S[0] / 2 - el) / 90, 0, 1) : 1;
      if (pop <= 0) return;
      g.globalAlpha = this._seeThrough(o, w, S[0] * 0.62, S[1] * 0.95, o.kind === 'jar' ? 0.5 : 0.6) * Math.min(1, pop * 1.5);
      if (pop < 1) { const e = 1 - Math.pow(1 - pop, 3), sc = 0.5 + 0.5 * e + Math.sin(pop * Math.PI) * 0.08; g.save(); g.translate(o.x, o.y); g.scale(sc, sc); g.translate(-o.x, -o.y); this._propDraw(o, S, key); g.restore(); }
      else this._propDraw(o, S, key);
      g.globalAlpha = 1;
    }
    _propDraw(o, S, key) {
      const g = this.g;
      let rot = 0;
      if (o.kind === 'jar') rot = Math.sin(this.t * 0.9 + o.x * 0.01) * 0.02;   // palms / lanterns sway a little
      if (rot) { g.save(); g.translate(o.x, o.y); g.rotate(rot); this._draw(o.kind + '_' + key, -S[0] / 2, -S[1], S[0], S[1]); g.restore(); }
      else if (!this._draw(o.kind + '_' + key, o.x - S[0] / 2, o.y - S[1], S[0], S[1])) { g.fillStyle = '#a8865a'; g.beginPath(); g.arc(o.cx || o.x, o.cy || o.y, o.r || 24, 0, TAU); g.fill(); }
    }

    /* tumbleweed: the bramble body really rolls (rotation = roll, from the world); the face does not rotate,
     * it leans a few px towards where the ball is going. Hops lift it (z), landings squash it. */
    _tumble(c, a) {
      const g = this.g, x = ix(c, a), y = iy(c, a), z = iz(c, a);
      let roll = c.roll;
      if (roll == null) roll = x / 26;   // older world: fake it from the position
      else if (c.prevRoll != null) roll = lerp(c.prevRoll, c.roll, a);
      const q = clamp(c.squash || 0, -1, 1), dizzy = c.state === 'dizzy';
      const sp = Math.hypot(c.vx || 0, c.vy || 0), lean = Math.min(1, sp / 40) * 3.5;
      const fx = sp > 1 ? (c.vx / sp) * lean : 0, fy = sp > 1 ? (c.vy / sp) * lean * 0.5 : 0;
      g.save();
      if (c.state === 'enter') g.globalAlpha = clamp((c.stateT || 0) / 0.35, 0, 1);
      g.translate(x, y - z); g.scale(1 - 0.14 * q, 1 + 0.18 * q);   // squash about the ground point
      g.translate(0, -25.8);                                        // body centre (50,50) of a 100 box drawn 56 px, ground at (50,96)
      g.save(); g.rotate(roll);
      if (!this._draw('tumble_body', -28, -28, 56, 56)) {
        g.strokeStyle = '#a57d48'; g.lineWidth = 3; g.fillStyle = 'rgba(201,160,106,.55)';
        g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-20, -6); g.quadraticCurveTo(0, 18, 20, -6); g.moveTo(-12, -18); g.quadraticCurveTo(6, 0, 14, 18); g.stroke();
      }
      g.restore();
      if (dizzy) g.rotate(Math.sin(this.t * 9) * 0.08);
      if (!this._draw(dizzy ? 'tumble_face_dizzy' : 'tumble_face', -28 + fx, -28 + fy, 56, 56) && !this._draw('tumble_face', -28 + fx, -28 + fy, 56, 56)) {
        g.fillStyle = '#3a2a1c'; g.beginPath(); g.arc(-7 + fx, -2 + fy, 3, 0, TAU); g.arc(7 + fx, -2 + fy, 3, 0, TAU); g.fill();
      }
      g.restore();
      if (dizzy) this._stars(x, y - z - 58, 14, 3);
    }

    _coin(n, a, w) {
      const g = this.g, x = ix(n, a), y = iy(n, a), z = iz(n, a);
      const age = n.age || 0, left = (n.life || 99) - age;
      const blink = (w.cfg && w.cfg.blinkTime) || (POM.CONFIG && POM.CONFIG.blinkTime) || 2;
      let s = 1, sink = 0, rot = 0, fw = 1;
      if (n.state === 'ground') {
        if (left < blink) { const k = clamp(left / blink, 0, 1); s = 0.3 + 0.7 * k; sink = (1 - k) * 12; }   // sinks into the sand
        const wb = clamp(n.wob || 0, 0, 1);
        if (wb > 0.001) { rot = Math.sin(age * 26) * 0.32 * wb; fw = 1 - 0.18 * wb * Math.abs(Math.sin(age * 26)); }   // settle wobble
      } else {
        let sp = n.spin || 0; if (n.prevSpin != null) sp = lerp(n.prevSpin, n.spin, a);
        fw = Math.max(0.15, Math.abs(Math.cos(sp)));
        if (age < 0.12) s = 0.5 + 0.5 * age / 0.12;   // pops out of the sand
      }
      const sz = 40;
      if (n.state === 'pull') this._pullStreak(n, x, y - 22 - z);
      g.save(); g.translate(x, y - 22 - z + sink); if (rot) g.rotate(rot); g.scale(s * fw, s);
      if (POM.Assets.hasCustom('coin')) { const [cw, ch] = POM.Assets.fit('coin', sz, sz); this._draw('custom:coin', -cw / 2, -ch / 2, cw, ch); }
      else if (!this._draw('coin_' + (n.kind || 0), -sz / 2, -sz / 2, sz, sz)) {
        g.fillStyle = COIN_COL[n.kind || 0]; g.strokeStyle = '#fff6dc'; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill(); g.stroke();
      }
      // the coin's edge shows while it is nearly edge-on (a flipping coin, not a shrinking one)
      if (fw < 0.5 && n.state !== 'ground') { g.fillStyle = 'rgba(120,80,20,.35)'; g.fillRect(-1.5 / Math.max(0.15, fw), -14, 3 / Math.max(0.15, fw), 28); }
      g.restore();
    }
    /* motion streaks behind a coin the magnet is pulling */
    _pullStreak(n, x, y) {
      const g = this.g, vx = n.vx || 0, vy = (n.vy || 0) - (n.vz || 0), v = Math.hypot(vx, vy);
      if (v < 40) return;
      const ux = vx / v, uy = vy / v, L = Math.min(46, v * 0.09), px = -uy, py = ux;
      g.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const ox = px * i * 7, oy = py * i * 7, l = L * (i === 0 ? 1 : 0.7);
        const gr = g.createLinearGradient(x + ox, y + oy, x + ox - ux * l, y + oy - uy * l);
        gr.addColorStop(0, 'rgba(255,236,170,.75)'); gr.addColorStop(1, 'rgba(255,236,170,0)');
        g.strokeStyle = gr; g.lineWidth = i === 0 ? 4 : 2.5;
        g.beginPath(); g.moveTo(x + ox - ux * 8, y + oy - uy * 8); g.lineTo(x + ox - ux * l, y + oy - uy * l); g.stroke();
      }
      g.lineCap = 'butt';
    }
    _melon(m, a) {
      const g = this.g, x = ix(m, a), y = iy(m, a), z = iz(m, a);
      const left = (m.life || 99) - (m.age || 0);
      if (left < 2 && Math.floor(left * 8) % 2 === 0) return;
      const bob = Math.sin(this.t * 4) * 2.5;
      g.save(); g.translate(x, y - 20 - z - bob); g.rotate(Math.sin(this.t * 3) * 0.12);
      if (!this._draw('melon', -18, -18, 36, 36)) { g.fillStyle = '#ff6b6b'; g.beginPath(); g.arc(0, 4, 14, Math.PI, TAU); g.fill(); }
      g.restore();
    }
    /* the magnet power-up waiting on the sand: bobs (z from the world), soft glow, a pulsing ring near the end */
    _magnetItem(M, a) {
      const g = this.g, x = ix(M, a), y = iy(M, a), z = iz(M, a);
      const left = (M.life != null ? M.life : 10) - (M.age || 0), cy = y - 22 - z;
      const rg = g.createRadialGradient(x, cy, 4, x, cy, 38), gl = 0.35 + 0.12 * Math.sin(this.t * 4);
      rg.addColorStop(0, 'rgba(255,200,180,' + gl.toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,170,150,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, cy, 38, 0, TAU); g.fill();
      if (left < 3 && M.state !== 'drop') {
        const k = mod(this.t * 1.6, 1);
        g.strokeStyle = 'rgba(255,120,110,' + (0.7 * (1 - k)).toFixed(3) + ')'; g.lineWidth = 3;
        g.beginPath(); g.ellipse(x, y, 16 + 30 * k, (16 + 30 * k) * 0.42, 0, 0, TAU); g.stroke();
      }
      const tilt = Math.sin(this.t * 2.6) * 0.12, sc = M.state === 'drop' ? 1 : 1 + 0.04 * Math.sin(this.t * 5);
      g.save(); g.translate(x, cy); g.rotate(tilt); g.scale(sc, sc);
      if (!this._draw('magnet', -20, -20, 40, 40)) this._magnetIcon(0, 0, 15);
      g.restore();
    }
    /* vector stand-in for magnet.svg (and the HUD icon if the art is missing) */
    _magnetIcon(x, y, r) {
      const g = this.g;
      g.save(); g.translate(x, y); g.lineCap = 'butt';
      g.strokeStyle = '#d8343a'; g.lineWidth = r * 0.55;
      g.beginPath(); g.arc(0, 0, r * 0.7, Math.PI, 0, true); g.stroke();
      g.strokeStyle = '#dfe6ee';
      g.beginPath(); g.moveTo(-r * 0.7, 0); g.lineTo(-r * 0.7, -r * 0.45); g.moveTo(r * 0.7, 0); g.lineTo(r * 0.7, -r * 0.45); g.stroke();
      g.restore();
    }

    _dango(w, a) {
      const g = this.g, T = w.dango, x = ix(T, a), y = iy(T, a), A = POM.Assets;
      const st = T.state || 'idle', ph = T.walk || 0, z = iz(T, a);
      // the carpet ripples all the time (4-frame cycle: edge up · flat · edge down · flat); phase from the world
      const FL = ['dango_walk1', 'dango_idle', 'dango_walk2', 'dango_idle'];
      let key = FL[Math.floor(ph * 4) % 4], sq = 1, rot = clamp(T.bank || 0, -1, 1) * 0.2;
      if (st === 'happy') { key = 'dango_happy'; const k = clamp((T.stateT || 0) / 0.45, 0, 1); sq = 1 + Math.sin(k * Math.PI) * 0.06; }
      else if (st === 'hurt') { key = 'dango_hurt'; rot += Math.sin(this.t * 18) * 0.1; }
      else if (st === 'sleep') { key = 'dango_sleep'; rot = 0; }
      else if (st === 'idle') { sq = 1 + Math.sin(this.t * 2.4) * 0.015; }
      if (w.invulnT > 0 && st !== 'sleep' && Math.floor(w.invulnT * 10) % 2 === 0) g.globalAlpha = 0.45;
      g.save(); g.translate(x, y - z); g.rotate(rot); g.scale((T.face || 1) < 0 ? -1 : 1, 1); g.scale(1 / sq, sq);
      if (A.hasCustom('hero')) {
        const [fw, fh] = A.fit('hero', 64, 64);
        this._carpet(ph, st === 'sleep');   // a custom picture still rides the flying carpet
        this._draw('custom:hero', -fw / 2, -fh - 4, fw, fh);
      } else if (!this._draw(key, -36, -68.4, 72, 72) && !this._draw('dango_idle', -36, -68.4, 72, 72)) {
        this._carpet(ph, st === 'sleep');
        g.fillStyle = '#f7f5f0'; g.beginPath(); g.arc(0, -30, 22, 0, TAU); g.fill();
        g.fillStyle = '#2e2a33'; g.beginPath(); g.arc(-15, -48, 7, 0, TAU); g.arc(15, -48, 7, 0, TAU); g.fill();
      }
      g.restore(); g.globalAlpha = 1;
      if (st === 'hurt') this._stars(x, y - z - 74, 20, 3);
      if (st === 'sleep') {
        g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '900 18px ' + this._font(); g.textAlign = 'center';
        const k = (this.t * 0.6) % 1; g.globalAlpha = 1 - k; g.fillText('z', x + 30 + k * 10, y - 70 - k * 26); g.globalAlpha = 1;
      }
    }
    /* a small teal carpet with a gold border (under a custom hero picture / when the art is missing) */
    _carpet(ph, flat) {
      const g = this.g, wv = flat ? 0 : Math.sin(ph * TAU) * 4;
      // a darker teal under-edge (≈ 5 px thick) so the carpet has body and grounds the picture riding it
      g.fillStyle = '#137371'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-40, -10 + wv); g.quadraticCurveTo(-10, -14, 34, -12); g.lineTo(44, -2 - wv * 0.6);
      g.lineTo(44, 4 - wv * 0.6); g.quadraticCurveTo(0, 8, -32, 6 + wv); g.lineTo(-40, -4 + wv); g.closePath(); g.fill();
      g.fillStyle = '#1fa3a0'; g.strokeStyle = '#e2b84a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-40, -10 + wv); g.quadraticCurveTo(-10, -14, 34, -12); g.lineTo(44, -2 - wv * 0.6);
      g.quadraticCurveTo(0, 2, -32, 0 + wv); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#e2b84a'; g.lineWidth = 2;
      for (const tx of [-36, -30, 40, 46]) { g.beginPath(); g.moveTo(tx, tx < 0 ? 5 + wv : 3); g.lineTo(tx - 2, (tx < 0 ? 11 + wv : 10)); g.stroke(); }
    }
    _stars(x, y, r, n) {
      const g = this.g;
      for (let i = 0; i < n; i++) {
        const ang = this.t * 5 + i * TAU / n, sx = x + Math.cos(ang) * r, sy = y + Math.sin(ang) * r * 0.35;
        const s = POM.Assets.sprite('p_sparkle', 24, 24); if (s) g.drawImage(s, sx - 7, sy - 7, 14, 14);
        else { g.fillStyle = '#ffe066'; g.beginPath(); g.arc(sx, sy, 4, 0, TAU); g.fill(); }
      }
    }

    _juice() {
      const g = this.g;
      for (const r of this.rings) {
        const k = r.t / r.life, al = 1 - k;
        g.strokeStyle = 'rgba(' + r.col + ',' + al.toFixed(3) + ')'; g.lineWidth = r.w * (1 - k * 0.5);
        g.beginPath();
        if (r.flat) g.ellipse(r.x, r.y, r.r + 34 * k, (r.r + 34 * k) * 0.45, 0, 0, TAU);
        else g.arc(r.x, r.y, r.r + 30 * k, 0, TAU);
        g.stroke();
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const q of this.texts) {
        const tt = q.t - (q.delay || 0); if (tt < 0) continue;
        const k = tt / q.life, pop = k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - Math.min(0.1, (k - 0.15));
        const y = q.y - 26 * Math.sqrt(k);
        g.globalAlpha = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1;
        g.font = '900 ' + Math.round(q.size * pop) + 'px ' + this._font();
        g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineJoin = 'round'; g.strokeText(q.text, q.x, y);
        g.fillStyle = q.col; g.fillText(q.text, q.x, y);
      }
      g.globalAlpha = 1;
    }

    _font() { return '"Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif'; }

    _pill(x, y, w, h, col) {
      const g = this.g;
      g.fillStyle = 'rgba(0,0,0,.18)'; rr(g, x, y + 3, w, h, h / 2); g.fill();
      g.fillStyle = col; rr(g, x, y, w, h, h / 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; rr(g, x + 1, y + 1, w - 2, h - 2, h / 2 - 1); g.stroke();
    }
    /* eased alpha for a HUD group: 0.3 while Dango (or a high coin) is behind it, so she is never hidden */
    _hudFade(id, x, y, ww, hh, w) {
      const S = this._hudT; if (S && S.k !== 1) { x = S.left + (x - S.left) * S.k; y = S.top + (y - S.top) * S.k; ww *= S.k; hh *= S.k; }
      const T = w.dango, a = w.alpha || 0, bx = ix(T, a), by = iy(T, a) - iz(T, a);
      let hit = bx + 40 > x && bx - 40 < x + ww && by - 74 < y + hh && by + 4 > y;
      if (!hit) for (const n of w.coins) { const fy = iy(n, a) - 22 - iz(n, a), fx = ix(n, a); if (fx + 20 > x && fx - 20 < x + ww && fy - 20 < y + hh && fy + 20 > y) { hit = true; break; } }
      const F = this._fades || (this._fades = {}), cur = F[id] == null ? 1 : F[id], dt = Math.min(0.05, this._dtLast || 0.016);
      F[id] = cur + ((hit ? 0.3 : 1) - cur) * Math.min(1, dt * 10);
      return F[id];
    }
    /* HUD geometry in logical px. On an upright phone the whole HUD is drawn k× bigger (≤ 1.5, as much as fits
     * between the left edge and the pause/sound buttons), scaled about (left, top); `right` is in the scaled space. */
    hudLayout(w) {
      const sf = this.safe || { l: 0, r: 0, t: 0 };
      const top = (this.portrait ? -this.oy + sf.t : Math.max(-this.oy + sf.t, -64)) + 8;
      const left = Math.max(12, -this.ox + sf.l + 12);
      const right0 = Math.min(LW + this.ox - sf.r - 12, this.hudRight != null ? this.hudRight : LW - 110);
      let k = 1;
      if (this.portrait && this.cssScale < 0.625) {
        const n = (w && w.maxHearts) || 3, need = 168 + 18 + 120 + 22 + n * 28 + 18;   // score, meter (min), hearts
        k = clamp((right0 - left) / need, 1, 1.5);
      }
      return { top, left, right: left + (right0 - left) / k, k };
    }
    _hud(w) {
      const g = this.g, P = pal(this.vis.cur), F = this._font();
      const L = this.hudLayout(w), top = L.top, left = L.left, right = L.right;
      this._hudT = L;
      if (L.k !== 1) { g.translate(left, top); g.scale(L.k, L.k); g.translate(-left, -top); }
      g.textBaseline = 'middle';
      // score (+ the magnet meter under it)
      g.globalAlpha = this._hudFade('L', left, top, 168, 76, w);
      this._pill(left, top, 168, 42, P.hud);
      const s = POM.Assets.sprite('coin_0', 22, 22); if (s) g.drawImage(s, left + 10, top + 10, 22, 22);
      g.font = '900 26px ' + F; g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText(String(w.score || 0), left + 40, top + 22);
      // hearts (right)
      const n = w.maxHearts || 3, hw = 28, hx0 = right - n * hw - 14;
      g.globalAlpha = this._hudFade('R', hx0 - 4, top, n * hw + 22, 42, w);
      this._pill(hx0 - 4, top, n * hw + 22, 42, P.hud);
      for (let i = 0; i < n; i++) {
        const full = i < (w.hearts || 0);
        let k = 1;
        if (this.heartPop < 0.4 && i === (w.hearts || 0) - (full ? 1 : 0)) k = 1 + Math.sin(this.heartPop / 0.4 * Math.PI) * 0.35;
        const hx = hx0 + 7 + i * hw + 13, hy = top + 21;
        g.save(); g.translate(hx, hy); g.scale(k, k);
        if (!this._draw(full ? 'heart_full' : 'heart_empty', -13, -12, 26, 24)) { g.fillStyle = full ? '#ff4d6a' : '#ddd'; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill(); }
        g.restore();
      }
      // song meter (centre between the pills)
      const mx0 = left + 168 + 18, mx1 = hx0 - 22, mw = Math.max(120, mx1 - mx0), my = top + 6, mh = 30;
      g.globalAlpha = this._hudFade('C', mx0, top, mw, 84, w);
      this._pill(mx0, top, mw, 42, P.hud);
      const goal = Math.max(1, w.goal || 1), fill = clamp(this.dispGot / goal, 0, 1);
      const bx = mx0 + 14, bw = mw - 28, by = my + 9, bh = 12;
      g.fillStyle = 'rgba(255,255,255,.28)'; rr(g, bx, by, bw, bh, 6); g.fill();
      if (fill > 0) { const grd = g.createLinearGradient(bx, 0, bx + bw, 0); grd.addColorStop(0, '#ffe066'); grd.addColorStop(1, '#ff8fb1'); g.fillStyle = grd; rr(g, bx, by, Math.max(bh, bw * fill), bh, 6); g.fill(); }
      // a dot per coin of the song
      if (goal <= 30) for (let i = 1; i < goal; i++) { const dx = bx + bw * i / goal; g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(dx - 0.75, by + 2, 1.5, bh - 4); }
      const pk = this.meterPop < 0.3 ? 1 + Math.sin(this.meterPop / 0.3 * Math.PI) * 0.3 : 1;
      g.save(); g.translate(bx + bw * fill, by + bh / 2); g.scale(pk, pk);
      const ns = POM.Assets.sprite('coin_2', 22, 22); if (ns) g.drawImage(ns, -11, -13, 22, 22); g.restore();
      g.font = '900 15px ' + F; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.95)';
      g.fillText(Math.min(w.got || 0, goal) + ' / ' + goal + ' coins', mx0 + mw / 2, top + 34);
      // combo badge under the meter, with a ring that empties as the chain window runs out
      if ((w.combo || 0) >= 2 && w.comboT > 0) {
        const cx = mx0 + mw / 2, cy = top + 66, pk2 = this.comboPop < 0.3 ? 1 + Math.sin(this.comboPop / 0.3 * Math.PI) * 0.25 : 1;
        g.save(); g.translate(cx, cy); g.scale(pk2, pk2);
        this._pill(-68, -16, 136, 32, '#e0662a');
        const k = clamp(w.comboT / (w.comboWindow || 2.4), 0, 1);
        g.strokeStyle = '#ffe066'; g.lineWidth = 3; g.beginPath(); g.arc(-50, 0, 9, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke();
        g.font = '900 17px ' + F; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('Combo ×' + w.combo, 12, 1);
        g.restore();
      }
      // magnet meter under the score: 12 dots fill towards the next magnet; while it is on, a draining bar
      g.globalAlpha = this._hudFade('L', left, top, 168, 76, w);
      {
        const sy = top + 50, cfg = w.cfg || POM.CONFIG || {}, every = Math.max(1, cfg.magnetEvery || w.magnetEvery || 12);
        const nOn = clamp(w.toMagnet || 0, 0, every), Mg = w.magnet;
        this._pill(left, sy, 168, 26, P.hud);
        const pk = this.magPop != null && this.magPop < 0.3 ? 1 + Math.sin(this.magPop / 0.3 * Math.PI) * 0.3 : 1;
        g.save(); g.translate(left + 16, sy + 13); g.scale(pk, pk); g.rotate(Mg && Mg.on ? Math.sin(this.t * 10) * 0.15 : 0);
        const mi = POM.Assets.sprite('magnet', 20, 20); if (mi) g.drawImage(mi, -10, -10, 20, 20); else this._magnetIcon(0, 1, 9);
        g.restore();
        if (Mg && Mg.on) {
          const dur = Mg.dur || (cfg.magnetTime || 8), k = clamp((Mg.left || 0) / dur, 0, 1);
          const bx = left + 32, bw = 124, by = sy + 8, bh = 10;
          g.fillStyle = 'rgba(255,255,255,.3)'; rr(g, bx, by, bw, bh, 5); g.fill();
          const low = (Mg.left || 0) < 1.5 && Math.floor(this.t * 6) % 2 === 0;
          g.fillStyle = low ? '#ffd0c8' : '#ff6a5e'; rr(g, bx, by, Math.max(bh, bw * k), bh, 5); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; rr(g, bx, by, bw, bh, 5); g.stroke();
        } else {
          const step = every > 1 ? Math.min(11.2, 120 / (every - 1)) : 0;
          for (let i = 0; i < every; i++) {
            const on = i < nOn, cx = left + 37 + i * step, cyy = sy + 13;
            g.fillStyle = on ? '#ffcf4a' : 'rgba(255,255,255,.4)';
            g.beginPath(); g.arc(cx, cyy, on ? 5.2 : 4.2, 0, TAU); g.fill();
            if (on) { g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.stroke(); }
          }
        }
      }
    }

    _banners(mode) {
      const g = this.g, F = this._font();
      const draw = (b, y, big) => {
        const k = b.t, life = b.life, ain = Math.min(1, k / 0.18), aout = life < 50 ? Math.min(1, (life - k) / 0.3) : 1;
        const al = clamp(Math.min(ain, aout), 0, 1); if (al <= 0) return;
        const sc = 0.7 + 0.3 * Math.min(1, k / 0.18) + (k < 0.3 ? Math.sin(k / 0.3 * Math.PI) * 0.06 : 0);
        const ga = b.ga == null ? 1 : b.ga, gt = b.ghost ? 0.35 : 1;
        b.ga = ga + (gt - ga) * Math.min(1, Math.min(0.05, this._dtLast || 0.016) * 10);   // eased like the HUD
        g.save(); g.globalAlpha = al * b.ga; g.translate(LW / 2, y); g.scale(sc, sc);
        g.font = '900 ' + (big ? 46 : 36) + 'px ' + F; g.textAlign = 'center'; g.textBaseline = 'middle';
        const tw = g.measureText(b.text).width, bw = tw + 64, bh = big ? 70 : 58;
        g.fillStyle = 'rgba(0,0,0,.2)'; rr(g, -bw / 2, -bh / 2 + 5, bw, bh, bh / 2); g.fill();
        g.fillStyle = b.col || '#e0662a'; rr(g, -bw / 2, -bh / 2, bw, bh, bh / 2); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; rr(g, -bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6, bh / 2 - 3); g.stroke();
        g.fillStyle = '#fff'; g.fillText(b.text, 0, 2);
        if (b.sub) {
          g.font = '800 20px ' + F; const sw = g.measureText(b.sub).width + 34;
          g.fillStyle = 'rgba(255,255,255,.94)'; rr(g, -sw / 2, bh / 2 + 6, sw, 32, 16); g.fill();
          g.fillStyle = '#5a4030'; g.fillText(b.sub, 0, bh / 2 + 23);
        }
        g.restore();
      };
      if (mode === 'title') return;
      // banners sit in the top third, above the maker (Dango starts at the bottom)
      const side = b => {   // pick the half of the screen away from Dango when the banner starts, then keep it …
        const w = this.world, T = w && w.dango, ty = T ? T.y - (T.z || 0) : 999;
        if (b.y == null) b.y = ty < 250 ? 420 : 127;
        b.ghost = !!T && Math.abs(ty - 40 - b.y) < 70 && Math.abs(T.x - LW / 2) < 270;   // … but fade it to 35 % while Dango's head is under it
        return b.y;
      };
      if (this.banner) draw(this.banner, side(this.banner), true);
      else if (this.ribbon) draw(this.ribbon, side(this.ribbon), false);
    }

    _seaBlend(col) {
      const g = this.g, F = 48;
      const clear = transparent(col);   // the same colour at alpha 0 (a grey 'transparent' made a bluish band)
      const grad = (x0, y0, x1, y1) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, col); q.addColorStop(1, clear); return q; };
      if (this.oy > 1) {
        g.fillStyle = grad(0, 0, 0, -F); g.fillRect(-this.ox, -F, this.VW, F);
        g.fillStyle = grad(0, LH, 0, LH + F); g.fillRect(-this.ox, LH, this.VW, F);
      }
      if (this.ox > 1) {
        g.fillStyle = grad(0, 0, -F, 0); g.fillRect(-F, -this.oy, F, this.VH);
        g.fillStyle = grad(LW, 0, LW + F, 0); g.fillRect(LW, -this.oy, F, this.VH);
      }
    }
    /* the game-over panel covers the island centre: show Dango's nap in the free strip left of it */
    _napBeside() {
      const el = document.querySelector('#scrOver .panel'); if (!el) return;
      const r = el.getBoundingClientRect(), k = 1 / this.cssScale;
      const panelL = r.left * k - this.ox, room = panelL + this.ox;   // logical px between the screen edge and the panel
      if (room < 120) return;
      const s = Math.min(144, room * 0.8), x = panelL - room / 2, y = Math.min(LH - 40, (r.bottom * k - this.oy) - 10);
      const g = this.g, b = Math.sin(this.t * 2) * 0.02;
      g.fillStyle = 'rgba(36,34,58,.22)'; g.beginPath(); g.ellipse(x, y, s * 0.32, s * 0.08, 0, 0, TAU); g.fill();
      g.save(); g.translate(x, y); g.scale(1 + b, 1 - b);
      if (POM.Assets.hasCustom('hero')) { const [fw, fh] = POM.Assets.fit('hero', s, s); this._draw('custom:hero', -fw / 2, -fh, fw, fh); }
      else this._draw('dango_sleep', -s / 2, -s * 0.95, s, s);
      g.restore();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '900 ' + Math.round(s * 0.18) + 'px ' + this._font(); g.textAlign = 'center';
      const q = (this.t * 0.6) % 1; g.globalAlpha = 1 - q; g.fillText('z', x + s * 0.35 + q * 12, y - s * 0.9 - q * 30); g.globalAlpha = 1;
    }

    _debug(w, a) {
      const g = this.g, A = POM.ARENA;
      g.strokeStyle = 'rgba(255,0,255,.8)'; g.lineWidth = 1.5; g.strokeRect(A.x, A.y, A.w, A.h);
      for (const o of (w.obstacles || [])) { g.beginPath(); g.arc(o.cx != null ? o.cx : o.x, o.cy != null ? o.cy : o.y, o.r, 0, TAU); g.stroke(); }
      const T = w.dango; g.strokeStyle = 'rgba(0,255,255,.9)'; g.beginPath(); g.arc(ix(T, a), iy(T, a), w.cfg ? w.cfg.dangoR : 18, 0, TAU); g.stroke();
      g.beginPath(); g.arc(ix(T, a), iy(T, a), POM.CONFIG.pickR, 0, TAU); g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
      g.strokeStyle = 'rgba(255,80,0,.9)'; for (const c of w.tumbles) { g.beginPath(); g.arc(ix(c, a), iy(c, a), POM.CONFIG.tumbleR, 0, TAU); g.stroke(); }
      if (w.target) { g.fillStyle = 'rgba(255,255,0,.9)'; g.beginPath(); g.arc(w.target.x, w.target.y, 5, 0, TAU); g.fill(); }
    }
  }
  POM.Renderer = Renderer;
})(window.POM = window.POM || {});
