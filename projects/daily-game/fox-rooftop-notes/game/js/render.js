/* FRN.Renderer — draws Juni's Rooftop Serenade on a canvas.
 * The 960×540 logical stage is fitted with "contain"; the letterbox is filled with the tileable city roofs
 * (the ground art's outer edge is exactly the surround colour, so the rooftop sits in one continuous city).
 * Order: surround → ground (a calendar page flip between seasons) → tint → ground particles → landing marks
 *        → shadows → y-sorted props / Grammo / soot puffs / notes / cocoa / Juni
 *        → flying notes → Hoot the owl → air particles → front particles → juice (rings, "+N") → HUD → banners.
 * Moving things are interpolated between fixed simulation steps (world.alpha). Background layers are
 * rasterized once per scale and blitted pixel-exact. */
(function (FRN) {
  'use strict';
  const LW = 960, LH = 540, TAU = Math.PI * 2;
  const SEASON_INFO = [
    { key: 'spring', name: 'Spring', place: 'Blossom Rooftops' }, { key: 'summer', name: 'Summer', place: 'Lantern Terrace' },
    { key: 'autumn', name: 'Autumn', place: 'Windy Chimneys' }, { key: 'winter', name: 'Winter', place: 'Snowy Skyline' }
  ];
  const PSIZE = { petal: [20, 20], wisp: [48, 64], firefly: [24, 24], glint: [24, 24], leaf: [24, 24], snow: [16, 16], smoke: [64, 64], dust: [32, 32], sparkle: [32, 32], spark: [12, 12], feather: [24, 24] };
  const AMBIENT = { spring: ['petal', 'glint'], summer: ['firefly', 'glint'], autumn: ['leaf'], winter: ['snow', 'wisp'] };
  const PROP_SIZE = { jar: [96, 120], cube: [70, 56], bun: [80, 64] };
  const NOTE_COL = ['#f2b417', '#3fa6e8', '#f26b7f', '#3cc99a'];   // gold ♩, sky-blue ♪, coral ♫, mint clef
  const TURN_T = 1.2;   // s; the calendar page flip between seasons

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
  /* a popup's y: high above the catch point (clear of Juni's face), or under her when she is near the top */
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
  function pal(zone) { const P = FRN.Assets.palette || FRN.Assets.DEFAULT_PALETTE; return P[SEASON_INFO[mod(zone, 4)].key] || FRN.Assets.DEFAULT_PALETTE.spring; }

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
      this._spr = { clear: () => { FRN.Assets._cache.clear(); FRN.Assets._stale = null; this._bgCache = {}; this._bgStale = null; } };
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
      FRN.Assets.setScale(px);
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
      const obs = (this.world && this.world.obstacles) ? this.world.obstacles.slice() : [];
      if (instant || zone === this.vis.cur) { this.vis = { cur: zone, prev: -1, k: 1 }; this._prevObs = null; }
      else { this.vis = { cur: zone, prev: this.vis.cur, k: 0 }; this._prevObs = this._curObs || null; }
      this._curObs = obs;   // QA: the old season's props stay on the old sheet until it lifts past them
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
      const src = FRN.Assets.img[key];
      if (!src) return null;
      c = document.createElement('canvas');
      c.width = Math.round(w * this.px); c.height = Math.round(h * this.px);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      this._bgCache[ck] = c;
      return c;
    }
    /* The ground of a season; with a custom picture, the picture covers the roof inside the parapet. */
    _ground(zone) {
      const key = 'ground_' + SEASON_INFO[mod(zone, 4)].key, A = FRN.Assets;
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
      // soften a photo so Juni, the soots and the notes stay readable on it (filter where supported + a light wash)
      try { g.filter = 'saturate(.55) contrast(.7) brightness(1.1)'; } catch (e) { /* old Safari */ }
      g.drawImage(src, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
      g.filter = 'none';
      g.fillStyle = 'rgba(40,40,80,.22)'; g.fillRect(bx, by, bw, bh);
      g.restore();
      this._bgCache[ck] = c;
      return c;
    }
    /* the ground layer if it is already rasterized at the current scale (never rasterizes) */
    _cachedGround(zone) {
      zone = mod(zone, 4);
      const A = FRN.Assets, px = this.px.toFixed(4);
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
      if (FRN.Assets.custom.ground) add('ground_' + key, () => this._force(this._ground(zone)));
      else add('ground_' + key, this._groundStrip(zone));   // the full-screen SVG in 4 bands: no single long task
      add('sea', () => this._force(this._layer('sea', 240, 240)));
      add('props_' + key, () => {
        const A = FRN.Assets, list = [[zone >= 3 ? 'maker_night' : 'maker', 216, 180]];
        ['jar', 'cube', 'bun'].forEach(k => list.push([k + '_' + key, PROP_SIZE[k][0], PROP_SIZE[k][1]]));
        A.warm(list);
      });
      add('chars', () => {
        const list = [];
        ['idle', 'walk1', 'walk2', 'happy', 'hurt', 'sleep'].forEach(f => list.push(['juni_' + f, 72, 72]));
        ['soot_body', 'soot_face', 'soot_face_dizzy'].forEach(f => list.push([f, 56, 56]));
        ['hoot_fly1', 'hoot_fly2', 'hoot_catch'].forEach(f => list.push([f, 64, 64]));
        list.push(['hoot_fly1', 20, 20], ['cocoa', 36, 36], ['heart_full', 26, 24], ['heart_empty', 26, 24], ['p_sparkle', 24, 24]);
        [0, 1, 2, 3].forEach(k => list.push(['note_' + k, 40, 40], ['note_' + k, 22, 22]));
        FRN.Assets.warm(list);
      });
      const ps = AMBIENT[key] || [];
      add('parts_' + key, () => FRN.Assets.warm(ps.concat(['smoke', 'dust', 'sparkle', 'spark', 'feather']).map(p => ['p_' + p].concat(partBox(p, 0)))));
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
        const ck = key + '@' + this.px.toFixed(4), src = FRN.Assets.img[key];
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
    _draw(key, x, y, w, h) { const s = FRN.Assets.sprite(key, w, h); if (s) { this.g.drawImage(s, x, y, w, h); return true; } return false; }

    /* ---------- events → juice ---------- */
    onEvents(evts) {
      const wx = this.weather, w = this.world;
      for (const e of evts) {
        switch (e.type) {
          case 'intro': {
            const s = mod(e.zone != null ? e.zone : e.level, 4), P = pal(s), lv = (e.level != null ? e.level : s);
            this.banner = null;
            this.ribbon = { text: SEASON_INFO[s].name + ' · ' + SEASON_INFO[s].place, sub: 'Season ' + (lv + 1) + ' · Catch ' + (w ? w.goal : 10) + ' notes!' + ((w && w.loop > 0) ? ' · Faster!' : ''), t: 0, life: 1.6, col: P.banner };
            this.dispGot = 0;
            break;
          }
          case 'go': this.ribbon = { text: 'Go!', t: 0, life: 0.8, col: '#e0862a' }; break;
          case 'step': break;
          case 'pop': this.rings.push({ x: e.x, y: e.y, r: 8, t: 0, life: 0.45, col: '255,236,170', w: 3, flat: true }); if (wx) wx.burst('sparkle', e.x, e.y - 8, 3); break;
          case 'rumble': this.shake = Math.max(this.shake, 0.25); this._shakeAmp = 2; break;
          case 'blow': if (wx) {
            const S = FRN.SPOUT; wx.smoke(S.x, S.y); wx.smoke(S.x - 8, S.y + 4);
            if (wx.splash) wx.splash(S.x, S.y); else wx.burst('spark', S.x, S.y, 8);
          } break;
          case 'land': this.rings.push({ x: e.x, y: e.y, r: 6, t: 0, life: 0.3, col: '255,240,200', w: 2, flat: true }); break;
          case 'bounce': break;
          case 'sootHop': if (wx && e.x != null) wx.dust(e.x, e.y); break;
          case 'note': {
            const col = NOTE_COL[e.kind || 0], H = !!e.helper;
            if (wx) { wx.burst('sparkle', e.x, e.y - 22, H ? 8 : 6); wx.burst(H ? 'feathers' : 'spark', e.x, e.y - 22, H ? 3 : 4); }
            this.rings.push({ x: e.x, y: e.y - 22, r: 14, t: 0, life: 0.4, col: H ? '255,214,160' : '255,232,150', w: 4 });
            // Hoot's catches are often far from Juni and close together: a little smaller, tagged with her name
            const Ho = H && w && w.hoot; this.texts.push({ x: Ho ? e.x + ((Ho.face || 1) > 0 ? -38 : 38) : e.x, y: Ho ? Math.max(70, e.y - (Ho.z || 60) - 96) : above(e.y, 118), text: '+' + e.score + (H ? ' Hoot!' : ''), t: 0, life: H ? 0.75 : 0.8, col: H ? '#b86a2a' : col, size: H ? 22 : 28 });
            if (e.combo >= 2) { this.comboPop = 0; if (e.combo === 5 || e.combo % 10 === 0) this.texts.push({ x: e.x, y: above(e.y, 148), text: 'Combo ×' + e.combo + '!', t: 0, life: 0.95, col: '#e0662a', size: 24, delay: 0.06 }); }
            this.meterPop = 0; this.hootPop = 0;
            break;
          }
          case 'comboEnd': break;
          case 'hootIn':
            this.hootPop = 0;
            this.ribbon = { text: 'Hoot is here!', sub: 'She catches the far-away notes', t: 0, life: 1.6, col: '#b86a2a', y: null };
            if (wx && e.x != null) { wx.burst('feathers', e.x, Math.max(60, e.y || 80), 6); wx.burst('sparkle', e.x, Math.max(60, e.y || 80), 8); }
            break;
          case 'hootOut': { const H = w && w.hoot; if (wx && H && e.reason !== 'over') wx.burst('feathers', H.x, Math.max(60, H.y - (H.z || 0)), 3); this.hootPop = 0; break; }
          case 'pinch': this.shake = 0.35; this._shakeAmp = 6; this.heartPop = 0; if (wx) wx.burst('stars', e.x, e.y - 50, 7); { const M = FRN.MAKER, by = above(e.y, 120), onB = Math.abs(e.x - M.x) < 130 && by > M.y - 190 && by < M.y + 60;
            // never on Grammo's face (the last bump → nap happens right in front of the basin): step sideways, away from it
            this.texts.push({ x: onB ? M.x + (e.x < M.x ? -1 : 1) * 150 : e.x, y: by, text: 'Boing!', t: 0, life: 0.8, col: '#d94a3a', size: 26 }); } break;
          case 'cocoaPop': this.rings.push({ x: e.x, y: e.y, r: 12, t: 0, life: 0.6, col: '255,150,150', w: 4, flat: true }); break;
          case 'cocoa': this.heartPop = 0; if (wx) wx.burst('sparkle', e.x, e.y - 20, 10); this.texts.push({ x: e.x, y: above(e.y, 112), text: '+1 ♥', t: 0, life: 0.9, col: '#ff4d6a', size: 28 }); break;
          case 'fade': if (wx && e.x != null) { if (wx.sink) wx.sink(e.x, e.y - 22); else wx.burst('sparkle', e.x, e.y - 22, 3); } break;
          case 'levelClear': {
            const s = mod(e.level, 4), P = pal(s);
            if (wx) { wx.burst('confetti', 480, 150, 60); wx.burst('sparkle', 480, 270, 12); }
            this.banner = { text: SEASON_INFO[s].name + ' is done!', sub: 'Bonus +' + (e.bonus || 0) + (e.perfect ? '  ·  Perfect!' : '') + '  ·  Flip the calendar…', t: 0, life: 2.5, col: P.banner };
            this.ribbon = null;
            break;
          }
          case 'gameOver': this.banner = { text: 'Nap time!', sub: 'Juni curls up on the roof…', t: 0, life: 99, col: '#6f86c8' }; this.ribbon = null; break;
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
      this.comboPop += dt; this.meterPop += dt; this.heartPop += dt; this.hootPop = (this.hootPop == null ? 9 : this.hootPop) + dt;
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
      // while the new season's sheet is still rasterizing in idle time, the old sheet simply stays (no long frame)
      const held = V.prev >= 0 && V.k === 0 && !this._cachedGround(V.cur) && (V.wait || 0) <= 0.6;
      const cur = held ? (this._cachedGround(V.prev) || (this._bgStale && this._bgStale[mod(V.prev, 4)]) || this._groundNow(V.cur)) : this._groundNow(V.cur);
      // 1. the city-roofs surround (still) — only where the opaque ground will not cover it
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
      // 2. ground (pixel-exact); between seasons the old calendar sheet is torn off upwards (calendar page flip)
      const turning = this.vis.prev >= 0 && this.vis.k < 1;
      const pr = turning ? (this._cachedGround(this.vis.prev) || (this._bgStale && this._bgStale[mod(this.vis.prev, 4)])) : null;
      let edge = -1;
      if (pr) {
        edge = this._flipY(gy, gh);
        { const nw = this._cachedGround(this.vis.cur) || (this.vis.k > 0 ? cur : null); if (nw) g.drawImage(nw, gx, gy, gw, gh); }
        if (edge > 0) { g.save(); g.beginPath(); g.rect(0, 0, CW, edge); g.clip(); g.drawImage(pr, gx, gy, gw, gh); g.restore(); }
        this._curl(edge, gx, gw);
      } else if (cur) g.drawImage(cur, gx, gy, gw, gh);
      this._edgeL = pr ? edge / p - this.oy - sy : -1e9;   // logical y of the lifting sheet's edge (props appear below it)

      g.setTransform(p, 0, 0, p, (this.ox + sx) * p, (this.oy + sy) * p);
      const P = pal(this.vis.cur);
      // letterbox: blend the rooftop picture's flat edge into the tiled city roofs (no visible band)
      if (cur && (this.ox > 1 || this.oy > 1)) this._seaBlend(P.sea || '#7f8794');
      if (P.tintAlpha > 0) { g.globalAlpha = P.tintAlpha; g.fillStyle = P.tint; g.fillRect(0, 0, LW, LH); g.globalAlpha = 1; }
      if (w) {
        this._particles('ground');
        this._landMarks(w);
        this._shadows(w, a);
        this._sorted(w, a);
        this._hoot(w, a);
      }
      this._particles('air');
      this._particles('front');
      this._juice();
      if (w && this.debugView) this._debug(w, a);
      // HUD + banners (no shake)
      g.setTransform(p, 0, 0, p, this.ox * p, this.oy * p);
      if (mode !== 'title' && w) { g.save(); this._hud(w); g.restore(); g.globalAlpha = 1; }   // QA: the upright-phone HUD scale must not leak into banners
      this._banners(mode);
      if (mode === 'over') this._napBeside();
    }

    /* calendar flip: the old sheet lifts away upwards, curling at its bottom edge (device px). The drawing code
     * clips the old page to x < edge; here edge is used as a horizontal clip, so _turnEdge returns the logical
     * equivalent along y via _flipY. */
    _turnEdge(gx, gw) { return this.c.width; }
    _flipY(gy, gh) { const t = this.vis.k, e = t * t * (3 - 2 * t); return Math.round(gy + gh * (1 - e) + (e >= 1 ? -1 : 0)); }
    _curl(edgeY, gx, gw) {
      const g = this.g, t = this.vis.k, ch = Math.max(8, 60 * this.px * Math.sin(Math.PI * clamp(t, 0, 1)));
      g.save();
      const sh = g.createLinearGradient(0, edgeY, 0, edgeY + ch * 0.9);   // shadow cast on the new sheet
      sh.addColorStop(0, 'rgba(20,16,40,.4)'); sh.addColorStop(1, 'rgba(20,16,40,0)');
      g.fillStyle = sh; g.fillRect(gx, edgeY, gw, ch * 0.9);
      const pg = g.createLinearGradient(0, edgeY - ch, 0, edgeY);          // the back of the lifting sheet (paper)
      pg.addColorStop(0, 'rgba(250,244,230,0)'); pg.addColorStop(0.55, 'rgba(250,244,230,.9)'); pg.addColorStop(1, 'rgba(206,196,178,.97)');
      g.fillStyle = pg; g.fillRect(gx, edgeY - ch, gw, ch);
      // the calendar's spiral binding along the top while it flips
      const p = this.px, n = 18, top = Math.round((this.oy) * p) + 6 * p;
      g.strokeStyle = 'rgba(210,214,230,' + (0.9 * Math.sin(Math.PI * clamp(t, 0, 1))).toFixed(3) + ')'; g.lineWidth = 3 * p;
      for (let i = 0; i < n; i++) { const x = gx + gw * (i + 0.5) / n; g.beginPath(); g.ellipse(x, top, 5 * p, 9 * p, 0, Math.PI * 0.9, Math.PI * 2.1); g.stroke(); }
      g.restore();
    }

    _particles(layer) {
      const wx = this.weather; if (!wx) return;
      const g = this.g;
      for (const q of wx.particles) {
        if (q.layer !== layer || q.alpha <= 0.01) continue;
        g.globalAlpha = clamp(q.alpha, 0, 1);
        if (q.sprite === 'confetti' || (q.sprite === 'spark' && q.color)) {   // tinted sparks = confetti / note flecks
          g.save(); g.translate(q.x, q.y); g.rotate(q.rot || 0); g.scale(q.flipX || 1, 1);
          g.fillStyle = q.color || '#ffd23f'; g.fillRect(-q.size / 2, -q.size * 0.3, q.size, q.size * 0.6); g.restore();
          continue;
        }
        const ps = PSIZE[q.sprite] || [16, 16], w = q.size, h = q.size * ps[1] / ps[0];
        const bb = partBox(q.sprite, w);   // cache a few raster sizes only
        const s = FRN.Assets.sprite('p_' + q.sprite, bb[0], bb[1]);
        if (!s) continue;
        if (q.color && q.sprite === 'sparkle') { /* tinted stars: draw a soft dot of the colour behind */ g.fillStyle = q.color; g.beginPath(); g.arc(q.x, q.y, w * 0.18, 0, TAU); g.fill(); }
        if ((q.rot || 0) !== 0 || (q.flipX || 1) !== 1) {
          g.save(); g.translate(q.x, q.y); g.rotate(q.rot || 0); g.scale(q.flipX || 1, 1);
          g.drawImage(s, -w / 2, -h / 2, w, h); g.restore();
        } else g.drawImage(s, q.x - w / 2, q.y - h / 2, w, h);
      }
      g.globalAlpha = 1;
    }

    /* where a falling note will land: a soft pulsing ring (kids read it like the shadow) */
    _landMarks(w) {
      const g = this.g;
      for (const n of w.notes) {
        if (n.state !== 'fly' || n.landX == null || (n.bounces || 0) > 0 || (n.z || 0) < 6) continue;
        const k = 0.5 + 0.5 * Math.sin(this.t * 10 + n.id), near = clamp(1 - (n.z || 0) / 220, 0.3, 1);
        g.strokeStyle = 'rgba(255,246,214,' + ((0.3 + 0.35 * k) * near).toFixed(3) + ')'; g.lineWidth = 2.5;
        g.beginPath(); g.ellipse(n.landX, n.landY, 14 + 3 * k, 6.5 + 1.5 * k, 0, 0, TAU); g.stroke();
      }
    }
    _shadow(x, y, rx, ry, al) { const g = this.g; g.fillStyle = 'rgba(16,12,36,' + al.toFixed(3) + ')'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
    _shadows(w, a) {
      const T = w.juni, tz = iz(T, a), tk = 1 / (1 + tz / 70);
      this._shadow(ix(T, a), iy(T, a) - 1, 24 * tk, 7 * tk, 0.26 * tk + 0.04);
      for (const c of w.soots) { const z = iz(c, a), k = 1 / (1 + z / 60); this._shadow(ix(c, a), iy(c, a) - 1, 21 * k, 6 * k, (c.state === 'enter' ? 0.1 : 0.22) * k); }
      const blink = (w.cfg && w.cfg.blinkTime) || (FRN.CONFIG && FRN.CONFIG.blinkTime) || 2;
      for (const n of w.notes) {
        const z = iz(n, a), k = 1 / (1 + z / 120), left = (n.life || 99) - (n.age || 0);
        const s = n.state === 'ground' && left < blink ? clamp(left / blink, 0, 1) : 1;   // fades with the note (same as _note)
        this._shadow(ix(n, a), iy(n, a), 13 * k * s, 5 * k * s, 0.22 * k * s);
      }
      if (w.cocoa) { const m = w.cocoa, z = iz(m, a), k = 1 / (1 + z / 120); this._shadow(ix(m, a), iy(m, a), 13 * k, 5 * k, 0.22 * k); }
    }

    _sorted(w, a) {
      const list = [];
      for (const o of (w.obstacles || [])) list.push({ y: o.y, k: 'obs', o });
      if (this._prevObs && this.vis.prev >= 0 && this.vis.k < 1 && this._edgeL > -1e8) for (const o of this._prevObs) if (o.kind !== 'maker') list.push({ y: o.y, k: 'old', o });
      for (const c of w.soots) list.push({ y: iy(c, a), k: 'soot', o: c });
      const flying = [];
      for (const n of w.notes) { if (n.state === 'fly' && iz(n, a) > 24) flying.push(n); else list.push({ y: iy(n, a), k: 'note', o: n }); }
      if (w.cocoa) list.push({ y: iy(w.cocoa, a), k: 'cocoa', o: w.cocoa });
      list.push({ y: iy(w.juni, a), k: 'juni', o: w.juni });
      list.sort((A, B) => A.y - B.y);
      for (const it of list) {
        if (it.k === 'obs') this._obstacle(it.o, w);
        else if (it.k === 'old') this._oldProp(it.o);
        else if (it.k === 'soot') this._soot(it.o, a);
        else if (it.k === 'note') this._note(it.o, a, w);
        else if (it.k === 'cocoa') this._cocoa(it.o, a);
        else this._juni(w, a);
      }
      for (const n of flying) this._note(n, a, w);
    }

    /* 1 normally; lower when Juni is behind this obstacle (so a child never loses sight of her) */
    _seeThrough(o, w, halfW, height, al) {
      const list = w.soots ? [w.juni].concat(w.soots) : [w.juni];   // QA: a soot behind a chimney must not vanish either
      for (const T of list) { const dx = Math.abs(T.x - o.x), dy = o.y - T.y; if (dy > 0 && dy < height && dx < halfW) return al; }
      return 1;
    }
    _obstacle(o, w) {
      const g = this.g, key = SEASON_INFO[this.vis.cur].key;
      if (o.kind === 'maker') {
        g.globalAlpha = this._seeThrough(o, w, 96, 150, 0.6);
        const V = w.maker || {}, x = FRN.MAKER.x, y = FRN.MAKER.y;
        let sxk = 1, syk = 1, rot = 0;
        if (V.rumbleT > 0) { const k = V.rumbleT; rot = Math.sin(this.t * 38) * 0.015; sxk = 1 + 0.02 * Math.sin(this.t * 31); syk = 1 - 0.015 * Math.sin(this.t * 31) + 0.02 * (1 - k); }
        if (V.puffT > 0) { const k = V.puffT / 0.6; syk *= 1 + 0.06 * Math.sin(k * Math.PI); sxk *= 1 - 0.03 * Math.sin(k * Math.PI); }
        const zs = (this.vis.prev >= 0 && this.vis.k < 1 && this._edgeL > FRN.MAKER.y - 120) ? this.vis.prev : this.vis.cur;   // QA: snow cap only once winter is uncovered
        const sp = zs >= 3 ? 'maker_night' : 'maker';
        g.save(); g.translate(x, y); g.rotate(rot); g.scale(sxk, syk);
        if (!this._draw(sp, -108, -171, 216, 180) && !this._draw('maker', -108, -171, 216, 180)) { g.fillStyle = '#8a5a3a'; g.beginPath(); g.ellipse(0, -40, 96, 40, 0, 0, TAU); g.fill(); }
        g.restore();
        // the horn glows while Grammo crackles / puffs
        const glow = Math.max(V.rumbleT > 0 ? 0.5 + 0.5 * Math.sin(this.t * 20) : 0, V.puffT > 0 ? V.puffT / 0.6 : 0);
        if (glow > 0.02) {
          const C = FRN.SPOUT, rg = g.createRadialGradient(C.x, C.y, 2, C.x, C.y, 46);
          rg.addColorStop(0, 'rgba(255,236,180,' + (0.6 * glow).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,210,140,0)');
          g.fillStyle = rg; g.beginPath(); g.arc(C.x, C.y, 46, 0, TAU); g.fill();
        }
        g.globalAlpha = 1;
        return;
      }
      const S = PROP_SIZE[o.kind] || [70, 56];
      // during the calendar flip the new season's props pop up once the lifting sheet has uncovered them
      const el = this._edgeL != null ? this._edgeL : -1e9;
      const pop = el > -1e8 ? clamp((o.y - S[1] - el) / 90, 0, 1) : 1;
      if (pop <= 0) return;
      g.globalAlpha = this._seeThrough(o, w, S[0] * 0.62, S[1] * 0.95, o.kind === 'jar' ? 0.5 : 0.6) * Math.min(1, pop * 1.5);
      if (pop < 1) { const e = 1 - Math.pow(1 - pop, 3), sc = 0.5 + 0.5 * e + Math.sin(pop * Math.PI) * 0.08; g.save(); g.translate(o.x, o.y); g.scale(sc, sc); g.translate(-o.x, -o.y); this._propDraw(o, S, key); g.restore(); }
      else this._propDraw(o, S, key);
      g.globalAlpha = 1;
    }
    /* a prop of the season being flipped away: drawn only on the part of the old sheet that is still down */
    _oldProp(o) {
      const S = PROP_SIZE[o.kind] || [70, 56], el = this._edgeL, key = SEASON_INFO[this.vis.prev].key;
      if (o.y - S[1] >= el) return;
      const g = this.g; g.save(); g.beginPath(); g.rect(-2000, -2000, 5000, el + 2000); g.clip();
      this._propDraw(o, S, key, this.vis.prev); g.restore();
    }
    _propDraw(o, S, key, zone) {
      const g = this.g;
      let rot = 0;
      if (o.kind === 'jar' && (zone != null ? zone : this.vis.cur) < 2) rot = Math.sin(this.t * 0.9 + o.x * 0.01) * 0.02;   // blossom trees / lamp posts sway a little (chimneys do not)
      if (rot) { g.save(); g.translate(o.x, o.y); g.rotate(rot); this._draw(o.kind + '_' + key, -S[0] / 2, -S[1], S[0], S[1]); g.restore(); }
      else if (!this._draw(o.kind + '_' + key, o.x - S[0] / 2, o.y - S[1], S[0], S[1])) { g.fillStyle = '#7a6a80'; g.beginPath(); g.arc(o.cx || o.x, o.cy || o.y, o.r || 24, 0, TAU); g.fill(); }
    }

    /* soot puff: the fluffy body really rolls (rotation = roll, from the world); the face does not rotate,
     * it leans a few px towards where the ball is going. Hops lift it (z), landings squash it. */
    _soot(c, a) {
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
      if (!this._draw('soot_body', -28, -28, 56, 56)) {
        g.strokeStyle = '#6e6580'; g.lineWidth = 3; g.fillStyle = '#9a90a8';
        g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-20, -6); g.quadraticCurveTo(0, 18, 20, -6); g.moveTo(-12, -18); g.quadraticCurveTo(6, 0, 14, 18); g.stroke();
      }
      g.restore();
      if (dizzy) g.rotate(Math.sin(this.t * 9) * 0.08);
      if (!this._draw(dizzy ? 'soot_face_dizzy' : 'soot_face', -28 + fx, -28 + fy, 56, 56) && !this._draw('soot_face', -28 + fx, -28 + fy, 56, 56)) {
        g.fillStyle = '#fff'; g.beginPath(); g.arc(-7 + fx, -2 + fy, 3, 0, TAU); g.arc(7 + fx, -2 + fy, 3, 0, TAU); g.fill();
      }
      g.restore();
      if (dizzy) this._stars(x, y - z - 58, 14, 3);
    }

    _note(n, a, w) {
      const g = this.g, x = ix(n, a), y = iy(n, a), z = iz(n, a);
      const age = n.age || 0, left = (n.life || 99) - age;
      const blink = (w.cfg && w.cfg.blinkTime) || (FRN.CONFIG && FRN.CONFIG.blinkTime) || 2;
      let s = 1, al = 1, rot = n.rot || 0;
      if (n.prevRot != null && n.rot != null) rot = lerp(n.prevRot, n.rot, a);
      if (n.state === 'ground') {
        if (left < blink) { const k = clamp(left / blink, 0, 1); al = k * (0.75 + 0.25 * Math.sin(age * 14)); s = 0.85 + 0.15 * k; }   // fades away, twinkling
      } else if (age < 0.12) s = 0.5 + 0.5 * age / 0.12;   // pops out
      if (al <= 0.01) return;
      const sz = 40;
      g.save(); g.globalAlpha = al; g.translate(x, y - 22 - z); if (rot) g.rotate(rot); g.scale(s, s);
      if (n.claim === 'hoot') { g.strokeStyle = 'rgba(255,214,160,' + (0.5 + 0.3 * Math.sin(this.t * 8)).toFixed(3) + ')'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 23, 0, TAU); g.stroke(); }
      if (FRN.Assets.hasCustom('note')) { const [cw, ch] = FRN.Assets.fit('note', sz, sz); this._draw('custom:note', -cw / 2, -ch / 2, cw, ch); }
      else if (!this._draw('note_' + (n.kind || 0), -sz / 2, -sz / 2, sz, sz)) {
        g.fillStyle = NOTE_COL[n.kind || 0]; g.strokeStyle = '#fff6dc'; g.lineWidth = 3;
        g.beginPath(); g.ellipse(-4, 8, 9, 7, -0.4, 0, TAU); g.fill(); g.stroke();
        g.fillRect(3, -14, 3.5, 22);
      }
      g.restore();
    }
    _cocoa(m, a) {
      const g = this.g, x = ix(m, a), y = iy(m, a), z = iz(m, a);
      const left = (m.life || 99) - (m.age || 0);
      if (left < 2 && Math.floor(left * 8) % 2 === 0) return;
      const bob = Math.sin(this.t * 4) * 2.5;
      g.save(); g.translate(x, y - 20 - z - bob); g.rotate(Math.sin(this.t * 3) * 0.12);
      if (!this._draw('cocoa', -18, -18, 36, 36)) { g.fillStyle = '#ff6b6b'; g.beginPath(); g.arc(0, 4, 14, Math.PI, TAU); g.fill(); }
      g.restore();
    }
    /* Hoot the owl: flies above everything (z from the world), a soft shadow at her ground point */
    _hoot(w, a) {
      const H = w.hoot; if (!H || !H.state || H.state === 'off') return;
      const g = this.g, x = ix(H, a), y = iy(H, a), z = iz(H, a);
      const k = 1 / (1 + z / 90);
      this._shadow(x, y, 22 * k, 6.5 * k, 0.2 * k + 0.03);
      let key = 'hoot_' + (H.frame === 'catch' ? 'catch' : H.frame === 'fly2' ? 'fly2' : 'fly1');
      if (!H.frame) key = (Math.floor((H.flap || this.t * 6) * 2) % 2) ? 'hoot_fly2' : 'hoot_fly1';
      const sp = Math.hypot(H.vx || 0, H.vy || 0), tilt = clamp((H.vy || 0) / 600, -0.2, 0.2) * ((H.face || 1) < 0 ? -1 : 1);
      g.save(); g.translate(x, y - z - 32); g.rotate(tilt + clamp(H.bank || 0, -1, 1) * 0.15 + Math.sin(this.t * 3) * 0.03);
      { const f = H.face == null ? 1 : H.face, fs = (f < 0 ? -1 : 1) * Math.max(0.55, Math.abs(f)); g.scale(fs, 1); }   // she turns round smoothly
      if (!this._draw(key, -32, -33.3, 64, 64) && !this._draw('hoot_fly1', -32, -33.3, 64, 64)) {
        g.fillStyle = '#c98b4f'; g.beginPath(); g.ellipse(0, 0, 20, 22, 0, 0, TAU); g.fill();
        const wf = Math.sin((H.flap || this.t * 6) * TAU) * 10;
        g.beginPath(); g.ellipse(-22, -wf, 14, 6, -0.5, 0, TAU); g.ellipse(22, -wf, 14, 6, 0.5, 0, TAU); g.fill();
        g.fillStyle = '#fff4e2'; g.beginPath(); g.ellipse(0, -4, 14, 12, 0, 0, TAU); g.fill();
        g.fillStyle = '#3a2a1c'; g.beginPath(); g.arc(-6, -5, 3.5, 0, TAU); g.arc(6, -5, 3.5, 0, TAU); g.fill();
      }
      g.restore();
      if (sp > 160 && Math.floor(this.t * 20) % 3 === 0 && this.weather && this.weather.particles.length < 200) this.weather.burst('sparkle', x - (H.vx || 0) * 0.05, y - z - 30, 1);
    }

    _juni(w, a) {
      const g = this.g, T = w.juni, x = ix(T, a), y = iy(T, a), A = FRN.Assets;
      const st = T.state || 'idle', ph = T.walk || 0, z = iz(T, a);
      // trot: walk1 · idle · walk2 · idle (phase from the world); standing still = idle with a soft breath
      const FL = ['juni_walk1', 'juni_idle', 'juni_walk2', 'juni_idle'];
      let key = st === 'walk' ? FL[Math.floor(ph * 4) % 4] : 'juni_idle', sq = 1, rot = clamp(T.bank || 0, -1, 1) * 0.08;
      if (st === 'happy') { key = 'juni_happy'; const k = clamp((T.stateT || 0) / 0.45, 0, 1); sq = 1 + Math.sin(k * Math.PI) * 0.06; }
      else if (st === 'hurt') { key = 'juni_hurt'; rot += Math.sin(this.t * 18) * 0.1; }
      else if (st === 'sleep') { key = 'juni_sleep'; rot = 0; }
      else if (st === 'idle') { sq = 1 + Math.sin(this.t * 2.4) * 0.015; }
      if (w.invulnT > 0 && st !== 'sleep' && Math.floor(w.invulnT * 10) % 2 === 0) g.globalAlpha = 0.45;
      g.save(); g.translate(x, y - z); g.rotate(rot); g.scale((T.face || 1) < 0 ? -1 : 1, 1); g.scale(1 / sq, sq);
      if (A.hasCustom('hero')) {
        // a custom picture still feels alive: a trot squash-and-hop, a lean into the run and a little fox tail
        const [fw, fh] = A.fit('hero', 64, 64), mv = st === 'walk' ? 1 : 0;
        const tr = Math.sin(ph * TAU * 2) * mv, q = 1 + 0.05 * tr;
        g.save(); g.translate(-fw * 0.30, -fh * 0.22); g.scale(0.85, 0.85); this._tail(0, 0, st === 'sleep' ? 0 : Math.sin(this.t * 3 + ph * 4) * 0.35); g.restore();   // QA: tail tucked against the picture
        g.save(); g.rotate(mv * 0.06); g.scale(1 / q, q);
        this._draw('custom:hero', -fw / 2, -fh - 2, fw, fh);
        g.restore();
      } else if (!this._draw(key, -36, -68.4, 72, 72) && !this._draw('juni_idle', -36, -68.4, 72, 72)) {
        this._tail(-22, -24, Math.sin(this.t * 3) * 0.3);
        g.fillStyle = '#e8823a'; g.beginPath(); g.ellipse(0, -22, 22, 16, 0, 0, TAU); g.fill();
        g.beginPath(); g.arc(16, -40, 14, 0, TAU); g.fill();
        g.fillStyle = '#fbefdc'; g.beginPath(); g.arc(22, -36, 6, 0, TAU); g.fill();
      }
      g.restore(); g.globalAlpha = 1;
      if (st === 'hurt') this._stars(x, y - z - 74, 20, 3);
      if (st === 'sleep') {
        g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '900 18px ' + this._font(); g.textAlign = 'center';
        const k = (this.t * 0.6) % 1; g.globalAlpha = 1 - k; g.fillText('z', x + 30 + k * 10, y - 70 - k * 26); g.globalAlpha = 1;
      }
    }
    /* a fluffy fox tail (behind a custom hero picture / when the art is missing); sway in rad */
    _tail(x, y, sway) {
      const g = this.g;
      g.save(); g.translate(x, y); g.rotate(-0.5 + sway); g.lineJoin = 'round';
      g.fillStyle = '#e8823a'; g.strokeStyle = '#a4522a'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-26, -6, -34, -26); g.quadraticCurveTo(-12, -22, 4, -8); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fbefdc'; g.beginPath(); g.moveTo(-34, -26); g.quadraticCurveTo(-30, -14, -24, -14); g.quadraticCurveTo(-26, -22, -34, -26); g.fill();
      g.restore();
    }
    _stars(x, y, r, n) {
      const g = this.g;
      for (let i = 0; i < n; i++) {
        const ang = this.t * 5 + i * TAU / n, sx = x + Math.cos(ang) * r, sy = y + Math.sin(ang) * r * 0.35;
        const s = FRN.Assets.sprite('p_sparkle', 24, 24); if (s) g.drawImage(s, sx - 7, sy - 7, 14, 14);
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
        g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = 'rgba(30,24,50,.55)'; g.strokeText(q.text, q.x, y);   // QA: dark outer edge reads on every roof
        g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.strokeText(q.text, q.x, y);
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
    /* eased alpha for a HUD group: 0.3 while Juni (or a high note) is behind it, so she is never hidden */
    _hudFade(id, x, y, ww, hh, w) {
      const S = this._hudT; if (S && S.k !== 1) { x = S.left + (x - S.left) * S.k; y = S.top + (y - S.top) * S.k; ww *= S.k; hh *= S.k; }
      const T = w.juni, a = w.alpha || 0, bx = ix(T, a), by = iy(T, a) - iz(T, a);
      let hit = bx + 40 > x && bx - 40 < x + ww && by - 74 < y + hh && by + 4 > y;
      const Hh = w.hoot; if (!hit && Hh && Hh.state !== 'off') { const hx = ix(Hh, a), hy = iy(Hh, a) - iz(Hh, a) - 32; if (hx + 30 > x && hx - 30 < x + ww && hy - 30 < y + hh && hy + 30 > y) hit = true; }   // QA P1
      if (!hit) for (const n of w.notes) { const fy = iy(n, a) - 22 - iz(n, a), fx = ix(n, a); if (fx + 20 > x && fx - 20 < x + ww && fy - 20 < y + hh && fy + 20 > y) { hit = true; break; } }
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
      // score (+ the Hoot meter under it)
      g.globalAlpha = this._hudFade('L', left, top, 168, 76, w);
      this._pill(left, top, 168, 42, P.hud);
      const s = FRN.Assets.sprite('note_0', 22, 22); if (s) g.drawImage(s, left + 10, top + 10, 22, 22);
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
      // a dot per note of the song
      const narrow = mw < 200;   // QA: upright iPhone — compact label, no ticks
      if (goal <= 30 && !narrow) for (let i = 1; i < goal; i++) { const dx = bx + bw * i / goal; g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(dx - 0.75, by + 2, 1.5, bh - 4); }
      const pk = this.meterPop < 0.3 ? 1 + Math.sin(this.meterPop / 0.3 * Math.PI) * 0.3 : 1;
      g.save(); g.translate(bx + bw * fill, by + bh / 2); g.scale(pk, pk);
      const ns = FRN.Assets.sprite('note_2', 22, 22); if (ns) g.drawImage(ns, -11, -13, 22, 22); g.restore();
      g.font = '900 ' + (narrow ? 13 : 15) + 'px ' + F; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.95)';
      g.fillText(Math.min(w.got || 0, goal) + ' / ' + goal + (narrow ? '' : ' notes'), mx0 + mw / 2, top + 34);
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
      // Hoot meter under the score: 5 feather dots fill with the combo towards Hoot; while she helps, a draining bar
      g.globalAlpha = this._hudFade('L', left, top, 168, 76, w);
      {
        const sy = top + 50, cfg = w.cfg || FRN.CONFIG || {}, need = Math.max(1, cfg.hootCombo || 5);
        const H = w.hoot, helping = !!H && (H.state === 'enter' || H.state === 'help');
        this._pill(left, sy, 168, 26, P.hud);
        const pk = this.hootPop != null && this.hootPop < 0.3 ? 1 + Math.sin(this.hootPop / 0.3 * Math.PI) * 0.3 : 1;
        g.save(); g.translate(left + 16, sy + 13); g.scale(pk, pk); g.rotate(helping ? Math.sin(this.t * 6) * 0.12 : 0);
        const hi = FRN.Assets.sprite('hoot_fly1', 20, 20); if (hi) g.drawImage(hi, -10, -10, 20, 20);
        else { g.fillStyle = '#c98b4f'; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); g.fillStyle = '#fff4e2'; g.beginPath(); g.arc(0, -1, 5, 0, TAU); g.fill(); }
        g.restore();
        if (helping) {
          const dur = H.dur || cfg.hootTime || 12, k = clamp((H.left != null ? H.left : dur) / dur, 0, 1);
          const bx = left + 32, bw = 124, by = sy + 8, bh = 10;
          g.fillStyle = 'rgba(255,255,255,.3)'; rr(g, bx, by, bw, bh, 5); g.fill();
          const low = (H.left || 0) < 2 && Math.floor(this.t * 6) % 2 === 0;
          g.fillStyle = low ? '#ffe2c0' : '#f0a44a'; rr(g, bx, by, Math.max(bh, bw * k), bh, 5); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; rr(g, bx, by, bw, bh, 5); g.stroke();
        } else {
          const resting = !!H && (H.state === 'leave' || (H.cooldown || 0) > 0);
          const c = (w.combo || 0) > 0 && w.comboT > 0 ? w.combo : 0, nOn = c >= need ? need : c % need;
          const step = 124 / need;
          for (let i = 0; i < need; i++) {
            const on = i < nOn, cx = left + 32 + step * (i + 0.5), cyy = sy + 13;
            g.save(); g.translate(cx, cyy); g.rotate(-0.5);
            g.fillStyle = on ? (resting ? 'rgba(245,196,106,.45)' : '#f5c46a') : (resting ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.4)');
            g.beginPath(); g.ellipse(0, 0, on ? 8 : 6.5, on ? 4.2 : 3.4, 0, 0, TAU); g.fill();   // a little feather
            if (on && !resting) { g.strokeStyle = '#fff'; g.lineWidth = 1.3; g.stroke(); g.strokeStyle = 'rgba(150,90,40,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.stroke(); }
            g.restore();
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
          g.fillStyle = '#3a3460'; g.fillText(b.sub, 0, bh / 2 + 23);
        }
        g.restore();
      };
      if (mode === 'title') return;
      // banners sit in the top third, above Grammo (Juni starts at the bottom)
      const side = b => {   // pick the half of the screen away from Juni when the banner starts, then keep it …
        const w = this.world, T = w && w.juni, ty = T ? T.y - (T.z || 0) : 999;
        if (b.y == null) b.y = ty < 250 ? 420 : 127;
        b.ghost = !!T && Math.abs(ty - 40 - b.y) < 70 && Math.abs(T.x - LW / 2) < 270;   // … but fade it to 35 % while Juni's head is under it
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
    /* the game-over panel covers the roof centre: show Juni's nap in the free strip left of it */
    _napBeside() {
      const el = document.querySelector('#scrOver .panel'); if (!el) return;
      const r = el.getBoundingClientRect(), k = 1 / this.cssScale;
      const panelL = r.left * k - this.ox, room = panelL + this.ox;   // logical px between the screen edge and the panel
      if (room < 120) return;
      const s = Math.min(144, room * 0.8), x = panelL - room / 2, y = Math.min(LH - 40, (r.bottom * k - this.oy) - 10);
      const g = this.g, b = Math.sin(this.t * 2) * 0.02;
      g.fillStyle = 'rgba(36,34,58,.22)'; g.beginPath(); g.ellipse(x, y, s * 0.32, s * 0.08, 0, 0, TAU); g.fill();
      g.save(); g.translate(x, y); g.scale(1 + b, 1 - b);
      if (FRN.Assets.hasCustom('hero')) { const [fw, fh] = FRN.Assets.fit('hero', s, s); this._draw('custom:hero', -fw / 2, -fh, fw, fh); }
      else this._draw('juni_sleep', -s / 2, -s * 0.95, s, s);
      g.restore();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '900 ' + Math.round(s * 0.18) + 'px ' + this._font(); g.textAlign = 'center';
      const q = (this.t * 0.6) % 1; g.globalAlpha = 1 - q; g.fillText('z', x + s * 0.35 + q * 12, y - s * 0.9 - q * 30); g.globalAlpha = 1;
    }

    _debug(w, a) {
      const g = this.g, A = FRN.ARENA;
      g.strokeStyle = 'rgba(255,0,255,.8)'; g.lineWidth = 1.5; g.strokeRect(A.x, A.y, A.w, A.h);
      for (const o of (w.obstacles || [])) { g.beginPath(); g.arc(o.cx != null ? o.cx : o.x, o.cy != null ? o.cy : o.y, o.r, 0, TAU); g.stroke(); }
      const T = w.juni; g.strokeStyle = 'rgba(0,255,255,.9)'; g.beginPath(); g.arc(ix(T, a), iy(T, a), w.cfg ? w.cfg.juniR : 18, 0, TAU); g.stroke();
      g.beginPath(); g.arc(ix(T, a), iy(T, a), FRN.CONFIG.pickR, 0, TAU); g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
      g.strokeStyle = 'rgba(255,80,0,.9)'; for (const c of w.soots) { g.beginPath(); g.arc(ix(c, a), iy(c, a), FRN.CONFIG.sootR, 0, TAU); g.stroke(); }
      if (w.target) { g.fillStyle = 'rgba(255,255,0,.9)'; g.beginPath(); g.arc(w.target.x, w.target.y, 5, 0, TAU); g.fill(); }
    }
  }
  FRN.Renderer = Renderer;
})(window.FRN = window.FRN || {});
