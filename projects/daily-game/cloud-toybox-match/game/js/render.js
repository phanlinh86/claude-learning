/* NTT.Renderer — draws Nimbi's Toybox Tunes on a canvas.
 * The 960×540 logical stage is fitted with "contain"; the letterbox is filled by drawing the tileable
 * toy-chest layers wider (and a wooden rim above / plank floor below on tall screens).
 * Order: outside → outside particles → chest frame (openings) → pinwheels → room particles → train track → bench → cards
 *        → drum shelf → Tinka → flyers → Nimbi → tint → front particles → juice → HUD (score, wind-up timer, notes, gravity gauge).
 * Internal names kept from the fork: w.mango = Nimbi, w.lulu = Tinka, flyers/apples = notes, season = zone.
 * Moving things are interpolated between fixed simulation steps (w.alpha). */
(function (NTT) {
  'use strict';
  const LW = 960, LH = 540, FLOOR_Y = 478, FLOOR_DRAW_Y = 470;
  const BOARD = { x: 180, y: 76, w: 720, h: 392 };
  const LULU = { x: 92, y: 478 }, BASKET = { x: 92, y: 372 }, HOME = { x: 120, y: 222 };
  const TAU = Math.PI * 2;
  const SEASON_INFO = [
    { key: 'shelf', name: 'Top Shelf', banner: '#d9722a', wall: '#f3dcb4', grav: 1.0, label: 'normal' },
    { key: 'blocks', name: 'Block Bin', banner: '#2f7fd0', wall: '#dfe7f2', grav: 0.7, label: 'floaty' },
    { key: 'plush', name: 'Plushie Pile', banner: '#c2508a', wall: '#f2dde6', grav: 1.3, label: 'heavy' },
    { key: 'treasure', name: 'Treasure Bottom', banner: '#6a4fc8', wall: '#3a3570', grav: 0.5, label: 'moon' }
  ];
  const CARD = { back: '#4f8fe0', bevel: '#3c74c4', edge: '#1f4488', rivet: '#ffd76a', face: '#fffaf0', panel: '#fff0dc', faceEdge: '#b98a55', glow: '#ffe066', ring: '#ff7a59' };
  const GRAV_TEXT = { normal: 'Normal', floaty: 'Floaty', heavy: 'Heavy', moon: 'Moon' };
  const GRAV_SIGN = { normal: 'Normal gravity', floaty: 'Floaty gravity!', heavy: 'Heavy gravity!', moon: 'Moon gravity!' };
  const PSIZE = { mote: [12, 12], block: [20, 20], feather: [24, 12], fluff: [16, 16], star: [16, 16], note: [16, 20], sparkle: [32, 32], spark: [12, 12], confetti: [10, 6] };

  function lerp(a, b, t) { return a + (b - a) * t; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  const ip = (o, k, a) => (o['prev' + k[0].toUpperCase() + k.slice(1)] != null ? lerp(o['prev' + k[0].toUpperCase() + k.slice(1)], o[k], a) : o[k]);

  class Renderer {
    constructor(canvas) {
      this.c = canvas; this.g = canvas.getContext('2d', { alpha: false });
      this.px = 1; this.cssScale = 1; this.maxPx = 0;
      this.VW = LW; this.VH = LH; this.ox = 0; this.oy = 0;
      this.vis = { cur: 0, prev: -1, k: 1 };
      this.texts = []; this.rings = [];
      this.shake = 0; this.t = 0; this.banner = null; this.ribbon = null;
      this.comboPop = 9; this.comboDrop = 9; this.hurryT = 9; this.faceRight = true; this.dispApples = 0;
      this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
      this._spr = { clear: () => { NTT.Assets._cache.clear(); NTT.Assets._stale = null; this._plates = {}; this._bgCache = {}; } };
      this._bgCache = {}; this._plates = {}; this._bgStale = {};
    }
    static get SEASON_INFO() { return SEASON_INFO; }
    static get ZONE_INFO() { return SEASON_INFO; }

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
      this.ox = (this.VW - LW) / 2; this.oy = (this.VH - LH) * (H > W ? 0.4 : 0.5);   // portrait: the jungle a bit higher, the stream continues below
      this.c.width = Math.round(this.VW * px); this.c.height = Math.round(this.VH * px);
      this.c.style.width = W + 'px'; this.c.style.height = H + 'px';
      this.portrait = H > W;
      NTT.Assets.setScale(px);
      // old layers stay as stand-ins (drawn scaled) until prewarm has rebuilt them at the new scale in idle time
      for (const k in this._bgCache) this._bgStale[k.split('@')[0]] = this._bgCache[k];
      clearTimeout(this._bgStaleTO);
      const t0 = performance.now(), check = () => {
        if (this._warmJobs && this._warmJobs.length && performance.now() - t0 < 20000) this._bgStaleTO = setTimeout(check, 1000); else this._bgStale = {};
      };
      this._bgStaleTO = setTimeout(check, 2000);
      this._bgCache = {}; this._plates = {};
      this._measureHud();
      this.prewarm(this.vis.cur); this.prewarm(this.vis.cur + 1);
    }
    _measureHud() {
      const k = 1 / this.cssScale, i = this.insets || {};
      this.safe = { l: (i.left || 0) * k, r: (i.right || 0) * k, t: (i.top || 0) * k, b: (i.bottom || 0) * k };
    }
    /* CSS px (relative to the canvas' top-left) → logical stage coordinates */
    toLogical(cx, cy) { return [cx / this.cssScale - this.ox, cy / this.cssScale - this.oy]; }

    attach(world, weather) {
      this.world = world; this.weather = weather; this.texts.length = 0; this.rings.length = 0; this.shake = 0;
      this.banner = null; this.ribbon = null; this.dispApples = 0; this.comboPop = 9; this.comboDrop = 9; this.hurryT = 9;
      this.mangoA = 1; this.gravSign = null; this.needle = null; this._tokT = -9;
    }
    setLevel(season, instant) {
      season = mod(season, 4);
      if (!instant && season === this.vis.cur) return;      // already there (or sliding there): don't cancel the slide
      if (instant) this.vis = { cur: season, prev: -1, k: 1 };
      else this.vis = { cur: season, prev: this.vis.cur, k: 0 };
      this.prewarm(season); this.prewarm((season + 1) % 4);
    }

    /* Background layers rasterized pixel-exact at the current scale. */
    _layer(key, w, h) {
      const ck = key + '@' + this.px.toFixed(4);
      let c = this._bgCache[ck];
      if (c) return c;
      const src = NTT.Assets.img[key];
      if (!src) return null;
      if (!this._building && this._bgStale[key]) { this.prewarm(this.vis.cur); return this._bgStale[key]; }   // stand-in
      c = document.createElement('canvas');
      c.width = Math.round(w * this.px); c.height = Math.round(h * this.px);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      this._bgCache[ck] = c;
      return c;
    }
    /* Pre-warm everything a season needs (layers, bench, card plates, gem + particle sprites) in idle time,
     * ONE job per idle callback (an SVG layer costs ~20–30 ms at 1920×1080 on a desktop CPU, 3–4× that on a
     * phone), and force each raster now: canvas 2D defers the SVG draw until the canvas is first used, which
     * would otherwise land the cost in the first frame of the new season. */
    prewarm(season) {
      season = mod(season, 4);
      const key = SEASON_INFO[season].key, jobs = this._warmJobs || (this._warmJobs = []);
      const add = (id, fn) => { if (!jobs.some(j => j.id === id)) jobs.push({ id, fn }); };
      const build = (k, w, h) => () => { this._building = true; try { this._force(this._layer(k, w, h)); } finally { this._building = false; } };
      add('outside_' + key, build('outside_' + key, 960, 540));
      add('wall', build('room_wall', 1200, 540));
      add('floor', build('room_floor', 600, 70));
      const w = this.world, L = NTT.LEVELS && NTT.LEVELS[season];
      // the bench hugs the card grid (gridW + 44): warm THAT width, not the default board width
      const lay0 = w && L && w.layoutFor ? w.layoutFor(L.cols, L.rows) : null;
      add('bench_' + key, () => this._force(this._benchPlate(season, lay0 ? lay0.gridW + 44 : undefined)));
      // characters and the HUD icons (fixed sizes; re-warmed after every scale change)
      const pal = NTT.Assets.palette || NTT.Assets.DEFAULT_PALETTE, gears = ((pal && pal.gears) || []).map(q => ['room_gear', q.r * 2, q.r * 2]);
      add('chars', () => NTT.Assets.warm([['nimbi_sit', 84, 77], ['nimbi_hop', 84, 77], ['nimbi_happy', 84, 77], ['nimbi_oops', 84, 77], ['nimbi_sleep', 84, 77],
        ['tinka_idle', 128, 144], ['tinka_eat', 128, 144], ['tinka_happy', 128, 144], ['tinka_sleep', 128, 144],
        ['note_heart', 32, 32], ['note_star', 30, 30]].concat(gears)));
      if (lay0) {
        const lay = lay0, cw = lay.cardW, ch = lay.cardH, s = Math.min(cw, ch) * 0.74;
        add('plates_' + cw + 'x' + ch, () => { this._force(this._plate('back', cw, ch)); this._force(this._plate('face', cw, ch)); });
        add('gems_' + cw + 'x' + ch, () => NTT.Assets.warm(NTT.Assets.GEM_KINDS.map(k => ['note_' + k, s, s]).concat(NTT.Assets.GEM_KINDS.map(k => ['note_' + k, 56, 56]))));
      }
      const ps = { shelf: ['mote'], blocks: ['block'], plush: ['feather', 'fluff'], treasure: ['star'] }[key].concat(['fluff', 'note', 'sparkle', 'spark']);
      add('parts_' + key, () => NTT.Assets.warm(ps.map(p => ['p_' + p, PSIZE[p][0] * 1.5, PSIZE[p][1] * 1.5])));
      this._pumpWarm();
    }
    _pumpWarm() {
      if (this._warmT || !this._warmJobs || !this._warmJobs.length) return;
      const ric = window.requestIdleCallback ? (f => window.requestIdleCallback(f, { timeout: 300 }))
                                             : (f => setTimeout(() => f({ timeRemaining: () => 0 }), 40));   // iOS Safari: no rIC
      this._warmT = ric(dl => {
        this._warmT = 0;
        do { const j = this._warmJobs.shift(); if (!j) break; try { j.fn(); } catch (e) { /* missing art: renderer has fallbacks */ } }
        while (this._warmJobs.length && dl.timeRemaining() > 12);
        this._pumpWarm();
      });
    }
    _force(c) { if (c) { try { c.getContext('2d').getImageData(0, 0, 1, 1); } catch (e) { /* tainted / lost: ignore */ } } return c; }
    _customWall() {
      const A = NTT.Assets, src = A.custom.wall;
      if (!src) return null;
      const ck = 'cw@' + this.px.toFixed(4) + '|' + (A._ver || 0);
      if (this._bgCache[ck]) return this._bgCache[ck];
      for (const k in this._bgCache) if (k.startsWith('cw@')) delete this._bgCache[k];
      const tw = Math.max(480, Math.round(src.width * LH / src.height)), p = this.px;
      const c = document.createElement('canvas'); c.width = Math.round(tw * 2 * p); c.height = Math.round(LH * p);
      const g = c.getContext('2d'), half = Math.round(tw * p);
      g.drawImage(src, 0, 0, half, c.height);
      g.save(); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0, c.width - half, c.height); g.restore();
      c.tw = tw * 2;
      this._bgCache[ck] = c;
      return c;
    }

    _cardById(id) { const w = this.world; if (!w) return null; return w.cards.find(c => c.id === id) || w.cards[id] || null; }
    onEvents(evts) {
      const wx = this.weather, w = this.world;
      for (const e of evts) {
        switch (e.type) {
          case 'deal': {
            const zs = mod(e.season != null ? e.season : e.level, 4), zi = SEASON_INFO[zs], lv = e.level || 0;
            const pre = lv === 0 ? '' : zs === 0 ? 'Back up to the ' : 'Down to the ';
            this.banner = null;
            this.ribbon = { text: pre + zi.name + ((w && w.loop > 0) ? ' · Round ' + (w.loop + 1) : ''), t: 0, life: 1.8, col: zi.banner };
            if (!this._sawGravity) this.gravSign = { t: 0, life: 2.4, label: zi.label, g: zi.grav, col: zi.banner };
            this._sawGravity = false;
            break;
          }
          case 'gravity': { const zix = e.season != null ? e.season : typeof e.zone === 'number' ? e.zone : Math.max(0, SEASON_INFO.findIndex(z => z.key === e.zone)), zi = SEASON_INFO[mod(zix, 4)]; const lb = e.label || zi.label; this._sawGravity = true;
            this.gravSign = { t: 0, life: 2.4, label: lb, g: e.g != null ? e.g : zi.grav, col: zi.banner }; break; }
          case 'cardLand': {
            if (wx && wx.puff && (e.v == null || e.v > 120)) wx.puff(e.x != null ? e.x : 540, (e.y != null ? e.y : 270));
            break;
          }
          case 'chord': if (wx) wx.burst('notes', e.x != null ? e.x : 540, e.y != null ? e.y : 270, 7); this.comboPop = 0; break;
          case 'peekStart': this.ribbon = { text: 'Remember the notes!', t: 0, life: 99, col: '#2f6fc0', peek: true }; if (this.gravSign) this.gravSign.life = Math.min(this.gravSign.life, this.gravSign.t + 0.3); break;
          case 'peekEnd': this.ribbon = { text: 'Go!', t: 0, life: 0.9, col: '#3c9a3d' }; break;
          case 'flip': break;
          case 'match': {
            const ids = e.ids || [];
            ids.forEach(id => { const c = this._cardById(id); if (!c) return; const cx = c.cx != null ? c.cx : c.x + c.w / 2, cy = c.cy != null ? c.cy : c.y + c.h / 2; if (wx) { wx.burst('sparkle', cx, cy, 6); wx.burst('spark', cx, cy, 5); } this.rings.push({ x: cx, y: cy, r: Math.min(c.w, c.h) * 0.4, t: 0, life: 0.4, col: '255,224,102', w: 5 }); });
            // on the matched card itself (it pops away), never over a neighbour the child wants to tap next
            const mc = this._cardById(ids[1] != null ? ids[1] : ids[0]);
            const x = mc ? (mc.cx != null ? mc.cx : mc.x + mc.w / 2) : (e.x != null ? e.x : 540), y = mc ? (mc.cy != null ? mc.cy : mc.y + mc.h / 2) : (e.y != null ? e.y : 270);
            this.texts.push({ x, y: y - 6, text: '+' + (e.score != null ? e.score : 10), t: 0, life: 0.75, col: '#2f9e44', size: 34, fadeLate: true });
            if (e.chord) this.texts.push({ x, y: y + 26, text: 'Chord! +' + ((NTT.CONFIG && NTT.CONFIG.chordBonus) || 5), t: 0, life: 0.95, col: '#8a4fd0', size: 24, delay: 0.06, fadeLate: true });
            break;
          }
          case 'miss': if (e.broke && e.lost > 0.05) { const n = this.texts.filter(q => q.hud).length; this.texts.push({ x: 0, y: 0, text: '−' + (Math.round(e.lost * 10) / 10) + 's', t: 0, life: 0.9, col: '#e5483c', size: 20, hud: true, slot: n }); this.hurryT = 0; } break;
          case 'appleLand': this.comboPop = 0; this.rings.push({ x: BASKET.x, y: BASKET.y, r: 12, t: 0, life: 0.35, col: '255,236,170', w: 4 }); if (wx) wx.burst('spark', BASKET.x, BASKET.y - 6, 4); break;
          case 'land': if (e.v > 500 && wx && e.y < FLOOR_Y) { if (wx.puff) wx.puff(e.x, e.y + 22); else wx.burst('spark', e.x, e.y + 22, 3); } break;
          case 'timeBonus': { if (!(Math.round(e.s) >= 1)) break; const n = this.texts.filter(q => q.hud).length; this.texts.push({ x: 0, y: 0, text: '+' + Math.round(e.s) + 's', t: 0, life: 0.9, col: '#1f5fb0', size: 22, hud: true, slot: n }); break; }
          case 'hurry': this.hurryT = 0; this.ribbon = { text: 'Hurry, hurry!', t: 0, life: 1.4, col: '#e0662a' }; break;
          case 'tick': this.hurryT = 0; break;
          case 'levelClear':
            if (wx) { wx.burst('confetti', 540, 160, 60); wx.burst('sparkle', 540, 270, 12); }
            this.banner = { text: SEASON_INFO[mod(e.level, 4)].name + ' done!', sub: (e.timeBonus ? 'Time bonus +' + e.timeBonus : '') + (e.perfect ? (e.timeBonus ? '  ·  ' : '') + 'Perfect +' + (e.perfectBonus || 50) : ''), t: 0, life: 2.4, col: SEASON_INFO[mod(e.level, 4)].banner };
            this.ribbon = null;
            break;
          case 'levelUp': break;
          case 'gameOver': this.banner = { text: 'Wound down!', sub: 'Nimbi and Tinka need a nap…', t: 0, life: 99, col: '#5f6fc0' }; this.ribbon = null; this.gravSign = null; break;
        }
      }
    }

    update(dt) {
      this.t += dt; this._dtLast = dt;
      const w = this.world, wx = this.weather;
      if (wx) { if (wx.setGravity && w) wx.setGravity(w.grav != null ? w.grav : SEASON_INFO[mod(w.season || 0, 4)].grav); wx.update(dt); }
      if (this.gravSign) { this.gravSign.t += dt; if (this.gravSign.t > this.gravSign.life) this.gravSign = null; }
      this._needleStep(dt);
      if (this.vis.k < 1) { this.vis.k = Math.min(1, this.vis.k + dt / 1.4); if (this.vis.k >= 1) this.vis.prev = -1; }
      for (const a of [this.texts, this.rings]) { for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t >= a[i].life + (a[i].delay || 0)) a.splice(i, 1); } }
      this.shake = Math.max(0, this.shake - dt);
      this.comboPop += dt; this.comboDrop += dt; this.hurryT += dt;
      if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.life) this.banner = null; }
      if (this.ribbon) { this.ribbon.t += dt; if (this.ribbon.t > this.ribbon.life) this.ribbon = null; }
      if (this.ribbon && this.ribbon.peek && w && w.phase !== 'peek') this.ribbon = null;
      if (w) this.dispApples = w.apples || 0;
    }

    // ------------------------------------------------------------------ helpers
    _draw(key, x, y, w, h) { const s = NTT.Assets.sprite(key, w, h); if (s) { this.g.drawImage(s, x, y, w, h); return true; } return false; }
    _logical() { const p = this.px; this.g.setTransform(p, 0, 0, p, Math.round(this.ox * p), Math.round(this.oy * p)); }
    _tile(key, tw, th, scroll, y, alpha) { return this._tileC(this._layer(key, tw, th), tw, scroll, y, alpha); }
    _tileC(L, tw, scroll, y, alpha) {
      if (!L) return false;
      const g = this.g, p = this.px;
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (alpha != null) g.globalAlpha = alpha;
      let start = -mod(scroll, tw);
      while (start > -this.ox) start -= tw;
      const yy = Math.round((this.oy + y) * p);
      if (Math.abs(L.width - Math.round(tw * p)) > 1) {   // a stand-in from the old scale: draw it scaled
        const dw = tw * p, dh = L.height * dw / L.width;
        for (let X = (start + this.ox) * p; X < this.c.width; X += dw) g.drawImage(L, Math.round(X), yy, Math.ceil(dw) + 1, dh);
      } else for (let X = Math.round((start + this.ox) * p); X < this.c.width; X += L.width) g.drawImage(L, X, yy);
      g.globalAlpha = 1;
      return true;
    }
    _text(s, x, y, size, col, alpha, stroke) {
      const g = this.g;
      g.globalAlpha = alpha == null ? 1 : alpha;
      g.font = '900 ' + size + 'px "Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = Math.max(3, size * 0.16); g.strokeStyle = stroke || '#ffffff'; g.strokeText(s, x, y);
      g.fillStyle = col; g.fillText(s, x, y);
      g.globalAlpha = 1;
    }

    // ------------------------------------------------------------------ frame
    draw(mode) {
      const g = this.g, w = this.world;
      const zi = SEASON_INFO[this.vis.cur];
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = zi.wall; g.fillRect(0, 0, this.c.width, this.c.height);
      if (!w) return;
      const a = w.alpha || 0, vis = this.vis;
      let sx = 0, sy = 0;
      if (this.shake > 0) { const s = this.shake / 0.25 * 4; sx = Math.sin(this.t * 71) * s; sy = Math.cos(this.t * 53) * s * 0.6; }
      const ox0 = this.ox, oy0 = this.oy; this._ox0 = ox0; this._oy0 = oy0; this.ox += sx; this.oy += sy;

      // 1. outside + outside particles, wall with windows
      const cw = this._customWall(), drift = this.t * 6;
      if (!cw) {
        if (vis.prev >= 0) {
          // "Down we go!": the old zone slides up and out, the new one rises from below (back up on a new round)
          const e = vis.k * vis.k * (3 - 2 * vis.k), dirY = vis.cur === 0 ? -1 : 1, yy = Math.round(e * LH) * dirY;
          this._tile('outside_' + SEASON_INFO[vis.prev].key, 960, 540, drift, -yy);
          this._tile('outside_' + zi.key, 960, 540, drift, LH * dirY - yy);
        } else this._tile('outside_' + zi.key, 960, 540, drift, 0);
        this._logical();
        this._particles('outside');
        if (!this._tile('room_wall', 1200, 540, 0, 0)) { this._logical(); this._fallbackWall(); }
      } else {
        this._tileC(cw, cw.tw, 0, 0);
        this._logical();
        g.globalAlpha = 0.45; this._particles('outside'); g.globalAlpha = 1;
      }
      this._logical();
      if (this.oy > 0.5) this._bandTop();
      this._gears();
      this._particles('room');
      // 2. floor / conveyor
      if (!this._tile('room_floor', 600, 70, this.t * 30, FLOOR_DRAW_Y)) { this._logical(); g.fillStyle = '#5b6b78'; g.fillRect(-this.ox, FLOOR_DRAW_Y, this.VW, 70); }
      this._logical();
      if (this.VH - this.oy - LH > 0.5) this._bandBottom();
      this._logical();
      // 3. bench + cards
      this._bench(w);
      this._cards(w, mode);
      // 4. drum shelf, Tinka, flyers, Nimbi
      this._perch();
      this._lulu(w);
      this._flyers(w, a);
      this._mango(w, a);
      // 5. tint, front particles, juice
      this._tint();
      this._logical();
      this._particles('front');
      this._juice();
      if (NTT.Game && NTT.Game.debugView) this._debug(w);
      this.ox = ox0; this.oy = oy0;
      this._logical();
      // 6. HUD + banners
      if (mode !== 'title') this._hud(w);
      if (mode !== 'title') { if (this.gravSign && w.phase === 'deal') this._gravSignDraw(); if (this.ribbon) this._ribbon(); if (this.banner && mode !== 'over') this._banner(); }
    }

    _fallbackWall() {
      const g = this.g;
      g.fillStyle = '#cfe3dc'; g.fillRect(-this.ox, 0, this.VW, LH);
      g.fillStyle = 'rgba(255,255,255,.35)';
      for (let x = -this.ox - mod(-this.ox, 320); x < LW + this.ox; x += 320) { rr(g, x + 40, 100, 220, 190, 16); g.fill(); }
    }
    _bandTop() {
      const g = this.g;
      const gr = g.createLinearGradient(0, -this.oy, 0, 0);
      gr.addColorStop(0, '#b97b3a'); gr.addColorStop(1, '#d99a52');           // the chest's open lid: honey-wood planks
      g.fillStyle = gr; g.fillRect(-this.ox, -this.oy - 2, this.VW, this.oy + 3);
      g.strokeStyle = 'rgba(122,74,34,.45)'; g.lineWidth = 3;
      for (let y = -34; y > -this.oy; y -= 34) { g.beginPath(); g.moveTo(-this.ox, y); g.lineTo(LW + this.ox, y); g.stroke(); }
      g.fillStyle = 'rgba(255,230,180,.25)';
      for (let y = -30, i = 0; y > -this.oy; y -= 34, i++) for (let x = -this.ox - mod(-this.ox + i * 53, 160) + 30; x < LW + this.ox; x += 160) { g.beginPath(); g.ellipse(x, y + 14, 22, 3, 0, 0, TAU); g.fill(); }
      // brass brackets every 240 px
      g.fillStyle = '#f2c94c'; g.strokeStyle = '#a8801e'; g.lineWidth = 2;
      for (let x = -this.ox - mod(-this.ox, 240) + 60; x < LW + this.ox; x += 240) { rr(g, x - 14, -26, 28, 20, 5); g.fill(); g.stroke(); }
      g.fillStyle = '#7a4a22'; g.fillRect(-this.ox, -6, this.VW, 6);
    }
    /* The cloud-floor band (tall screens) is static: draw it once per size into a plate and blit it 1:1. */
    _bandBottom() {
      const p = this.px, ox0 = this._ox0 != null ? this._ox0 : this.ox, h = this.VH - (this._oy0 != null ? this._oy0 : this.oy) - LH + 2;
      const k = 'band|' + this.c.width + 'x' + Math.ceil(h * p) + '|' + Math.round(ox0 * p) + '@' + p.toFixed(3);
      let pl = this._plates[k];
      if (!pl) {
        for (const q in this._plates) if (q.startsWith('band|')) delete this._plates[q];
        pl = document.createElement('canvas'); pl.width = this.c.width; pl.height = Math.ceil(h * p);
        const pg = pl.getContext('2d'), g0 = this.g, oxS = this.ox;
        pg.setTransform(p, 0, 0, p, Math.round(ox0 * p), -LH * p);
        this.g = pg; this.ox = ox0;
        try { this._bandBottomDraw(h); } finally { this.g = g0; this.ox = oxS; }
        this._plates[k] = pl;
      }
      this.g.setTransform(1, 0, 0, 1, 0, 0);
      this.g.drawImage(pl, Math.round((this.ox - ox0) * p), Math.round((this.oy + LH) * p));
      this._logical();
    }
    _bandBottomDraw(h) {
      const g = this.g, top = LH;
      const gr = g.createLinearGradient(0, top, 0, top + h);
      gr.addColorStop(0, '#c98a48'); gr.addColorStop(1, '#a8703a');            // the chest's plank floor continues
      g.fillStyle = gr; g.fillRect(-this.ox, top, this.VW, h);
      g.strokeStyle = 'rgba(110,64,28,.4)'; g.lineWidth = 3;
      for (let y = top + 36; y < top + h; y += 36) { g.beginPath(); g.moveTo(-this.ox, y); g.lineTo(LW + this.ox, y); g.stroke(); }
      for (let y = top, i = 0; y < top + h; y += 36, i++) for (let x = -this.ox - mod(-this.ox + i * 97, 220); x < LW + this.ox; x += 220) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 36); g.stroke(); }
    }
    _gears() {
      const pal = NTT.Assets.palette || NTT.Assets.DEFAULT_PALETTE, list = (pal && pal.gears) || [];
      if (NTT.Assets.custom.wall) return;
      const g = this.g;
      for (let base = -1200; base < LW + this.ox + 1200; base += 1200) {
        list.forEach((q, i) => {
          const x = base + q.x; if (x < -this.ox - q.r * 2 || x > LW + this.ox + q.r * 2) return;
          g.save(); g.translate(x, q.y); g.rotate(this.t * (i % 2 ? -0.12 : 0.16) * (40 / Math.max(16, q.r)));
          if (!this._draw('room_gear', -q.r, -q.r, q.r * 2, q.r * 2)) { g.fillStyle = '#ff7f8f'; g.beginPath(); g.arc(0, 0, q.r * 0.8, 0, TAU); g.fill(); }
          g.restore();
        });
      }
    }
    _particles(layer) {
      const wx = this.weather; if (!wx) return;
      const g = this.g, base = g.globalAlpha;
      for (const p of wx.particles) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        g.globalAlpha = Math.min(1, p.alpha) * base;
        if (p.sprite === 'confetti') {
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot || 0);
          g.fillStyle = p.color || '#ffb43a'; g.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6 * Math.abs(Math.cos((p.rot || 0) * 2)) + 1);
          g.restore(); continue;
        }
        const ns = PSIZE[p.sprite] || [32, 32], ar = ns[1] / ns[0], w = p.size, h = p.size * ar;
        const s = NTT.Assets.sprite('p_' + p.sprite, ns[0] * 1.5, ns[1] * 1.5);
        if (!s) continue;
        if (p.rot || p.flipX) {
          g.save(); g.translate(p.x, p.y); if (p.rot) g.rotate(p.rot); if (p.flipX) g.scale(-1, 1);
          g.drawImage(s, -w / 2, -h / 2, w, h); g.restore();
        } else g.drawImage(s, p.x - w / 2, p.y - h / 2, w, h);
      }
      g.globalAlpha = base;
    }
    _tint() {
      const pal = NTT.Assets.palette || NTT.Assets.DEFAULT_PALETTE, vis = this.vis, g = this.g;
      const one = (s, k) => {
        const p = pal[SEASON_INFO[s].key]; if (!p || !p.tintAlpha) return;
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = p.tintAlpha * k; g.fillStyle = p.tint; g.fillRect(0, 0, this.c.width, this.c.height); g.globalAlpha = 1;
      };
      if (vis.prev >= 0) one(vis.prev, 1 - vis.k);
      one(vis.cur, vis.prev >= 0 ? vis.k : 1);
    }

    /* The bench (big translucent rounded rects + strokes) is static per season: draw it once per scale and blit. */
    /* The bench hugs the card grid (x and width follow the board; it eases over 0.4 s when a new season is dealt). */
    _benchTarget(w) {
      let x0 = 1e9, x1 = -1e9;
      if (w && w.cards) for (const c of w.cards) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x + c.w); }
      if (!(x1 > x0)) return { x: BOARD.x - 12, w: BOARD.w + 24 };
      return { x: Math.round(x0 - 22), w: Math.round(x1 - x0 + 44) };
    }
    _bench(w) {
      const tg = this._benchTarget(w), B = this._benchBox || (this._benchBox = { x: tg.x, w: tg.w, fx: tg.x, fw: tg.w, tx: tg.x, tw: tg.w, t: 1 });
      if (B.tx !== tg.x || B.tw !== tg.w) { B.fx = B.x; B.fw = B.w; B.tx = tg.x; B.tw = tg.w; B.t = 0; }
      if (B.t < 1) {
        B.t = Math.min(1, B.t + (this._dtLast || 1 / 60) / 0.4);
        const e = B.t < 0.5 ? 2 * B.t * B.t : 1 - Math.pow(-2 * B.t + 2, 2) / 2;
        B.x = B.fx + (B.tx - B.fx) * e; B.w = B.fw + (B.tw - B.fw) * e;
        if (B.t < 1) { this._benchDraw(this.g, this.vis.cur, B.x, BOARD.y - 10, B.w, BOARD.h + 18); return; }   // easing: draw live
      }
      const pl = this._benchPlate(this.vis.cur, B.w), p = this.px;
      if (!pl) return;
      // blit 1:1 on whole device pixels (a sub-pixel or scaled blit is resampled, which costs more than the paths)
      this.g.setTransform(1, 0, 0, 1, 0, 0);
      this.g.drawImage(pl, Math.round((this.ox + B.x - 4) * p), Math.round((this.oy + BOARD.y - 10 - 4) * p));
      this._logical();
    }
    _benchPlate(season, bw) {
      bw = Math.round(bw || (BOARD.w + 24));
      const k = 'bench' + season + 'w' + bw + '@' + this.px.toFixed(3);
      if (this._plates[k]) return this._plates[k];
      const ww = bw, hh = BOARD.h + 18, pad = 4, p = this.px, c = document.createElement('canvas');
      c.lw = ww + pad * 2 + 4; c.lh = hh + pad * 2 + 8;
      c.width = Math.ceil(c.lw * p); c.height = Math.ceil(c.lh * p);
      const g = c.getContext('2d'); g.scale(p, p); g.translate(pad, pad);
      this._benchDraw(g, season, 0, 0, ww, hh);
      this._plates[k] = c;
      return c;
    }
    _benchDraw(g, season, x, y, ww, hh) {
      const pal = NTT.Assets.palette || NTT.Assets.DEFAULT_PALETTE, p = pal[SEASON_INFO[season].key] || {};
      g.fillStyle = 'rgba(80,45,15,.22)'; rr(g, x + 4, y + 8, ww, hh, 22); g.fill();
      g.fillStyle = p.bench || '#f6e7c8'; rr(g, x, y, ww, hh, 22); g.fill();                       // opaque: nothing ghosts through
      g.fillStyle = 'rgba(255,255,255,.10)'; rr(g, x + 10, y + 10, ww - 20, hh - 20, 16); g.fill();
      g.lineWidth = 4; g.strokeStyle = p.accent || "#b8936a"; rr(g, x, y, ww, hh, 22); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; rr(g, x + 6, y + 6, ww - 12, hh - 12, 17); g.stroke();
      // corner bolts
      g.fillStyle = 'rgba(255,255,255,.75)';
      [[x + 14, y + 14], [x + ww - 14, y + 14], [x + 14, y + hh - 14], [x + ww - 14, y + hh - 14]].forEach(([bx, by]) => { g.beginPath(); g.arc(bx, by, 4, 0, TAU); g.fill(); });
    }

    /* Card plates are pre-rendered per size (back with emblem; face) so a frame only blits them. */
    _plate(kind, cw, ch) {
      const k = kind + '|' + Math.round(cw) + 'x' + Math.round(ch) + '@' + this.px.toFixed(3);
      if (this._plates[k]) return this._plates[k];
      const p = this.px, pad = 2, c = document.createElement('canvas');
      c.width = Math.ceil((cw + pad * 2) * p); c.height = Math.ceil((ch + pad * 2) * p);
      const g = c.getContext('2d'); g.scale(p, p); g.translate(pad, pad);
      const r = Math.min(cw, ch) * 0.14;
      if (kind === 'back') {
        g.fillStyle = CARD.back; rr(g, 0, 0, cw, ch, r); g.fill();
        g.fillStyle = CARD.bevel; rr(g, 0, ch * 0.55, cw, ch * 0.45, r); g.fill();
        g.fillStyle = CARD.back; g.fillRect(0, ch * 0.55, cw, Math.min(r, ch * 0.1));
        g.strokeStyle = 'rgba(220,236,255,.45)'; g.lineWidth = 2; rr(g, cw * 0.09, ch * 0.08, cw * 0.82, ch * 0.84, r * 0.7); g.stroke();
        g.fillStyle = CARD.rivet;
        const ri = Math.max(2, Math.min(cw, ch) * 0.035);
        [[0.12, 0.1], [0.88, 0.1], [0.12, 0.9], [0.88, 0.9]].forEach(([a, b]) => { g.beginPath(); g.arc(cw * a, ch * b, ri, 0, TAU); g.fill(); });
        const em = NTT.Assets.img.card_emblem, es = cw * 0.58;
        if (em) g.drawImage(em, (cw - es) / 2, (ch - es) / 2, es, es);
        else { g.fillStyle = '#fff7e6'; g.beginPath(); g.arc(cw / 2, ch / 2, es * 0.3, 0, TAU); g.fill(); }
        g.lineWidth = 3; g.strokeStyle = CARD.edge; rr(g, 0, 0, cw, ch, r); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.16)'; rr(g, cw * 0.06, ch * 0.05, cw * 0.88, ch * 0.18, r * 0.6); g.fill();
      } else {
        g.fillStyle = CARD.face; rr(g, 0, 0, cw, ch, r); g.fill();
        g.fillStyle = CARD.panel; rr(g, cw * 0.08, ch * 0.07, cw * 0.84, ch * 0.86, r * 0.7); g.fill();
        g.lineWidth = 3; g.strokeStyle = CARD.faceEdge; rr(g, 0, 0, cw, ch, r); g.stroke();
      }
      this._plates[k] = c;
      return c;
    }
    _gemOnCard(kind, s, alpha) {
      const g = this.g;
      if (kind === 'custom' && NTT.Assets.custom.gem) {
        const [fw, fh] = NTT.Assets.fit('gem', s, s);
        g.globalAlpha = alpha; this._draw('custom:gem', -fw / 2, -fh / 2, fw, fh); g.globalAlpha = 1; return;
      }
      g.globalAlpha = alpha;
      if (!this._draw('note_' + kind, -s / 2, -s / 2, s, s)) {
        const i = Math.max(0, NTT.Assets.GEM_KINDS.indexOf(kind));
        g.fillStyle = 'hsl(' + (i * 30) + ',75%,55%)'; g.beginPath(); g.arc(0, 0, s * 0.38, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
    _cards(w, mode) {
      const g = this.g, cfg = w.cfg || (NTT.CONFIG || {}), popTime = cfg.popTime || 0.6, wigT = cfg.wiggleTime || 0.4, a = w.alpha || 0;
      const cur = w.cursorOn && w.phase === 'playing' && mode !== 'title' ? w.cards[w.cursor] : null;
      for (const c of w.cards) {
        if (c.state === 'gone') continue;
        const ccx = c.cx != null ? c.cx : c.x + c.w / 2, ccy = c.cy != null ? c.cy : c.y + c.h / 2;
        // the deal is a fast fall (~1000+ px/s): interpolate it between 1/120 s steps, or it judders
        const dx = c.prevDealX != null ? lerp(c.prevDealX, c.dealX || 0, a) : (c.dealX || 0);
        const dy = c.prevDealY != null ? lerp(c.prevDealY, c.dealY || 0, a) : (c.dealY || 0);
        const dRot = c.prevDealRot != null ? lerp(c.prevDealRot, c.dealRot || 0, a) : (c.dealRot || 0);
        let x = ccx + dx, y = ccy + dy, scale = 1, alpha = 1;
        if (x - c.w / 2 > LW + this.ox + 20 || y + c.h / 2 < -this.oy - 20) continue;   // still waiting off screen
        if (c.wiggleX != null) x += c.wiggleX; else if (c.wiggleT > 0) x += Math.sin(c.wiggleT * 48) * 6 * Math.min(1, c.wiggleT / wigT);
        const f = clamp(ip(c, 'flip', a) || 0, 0, 1), sxF = Math.max(0.02, Math.abs(Math.cos(Math.PI * f)));   // interpolated: no flip judder at 120 Hz
        const liftPx = c.lift != null ? ip(c, 'lift', a) : Math.sin(Math.PI * f) * 6, lift = Math.sin(Math.PI * f);
        scale *= 1 + 0.07 * lift;
        let glow = 0;
        if (c.state === 'matched') {
          const k = clamp((c.popT || 0) / popTime, 0, 1);
          glow = 1 - k * 0.4;
          scale *= k < 0.55 ? 1 + 0.1 * Math.sin(k / 0.55 * Math.PI / 2) : 1.1 * (1 - (k - 0.55) / 0.45) + 0.0001;
          alpha = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
        }
        const cw = c.w, ch = c.h;
        // shadow (lifts away when the card is mid-flip)
        g.globalAlpha = 0.22 * alpha;
        g.fillStyle = '#0e3a3c';
        rr(g, x - cw * sxF * scale / 2 + 3 + liftPx * 0.6, y - ch * scale / 2 + 5 + liftPx, cw * sxF * scale, ch * scale, Math.min(cw, ch) * 0.14); g.fill();
        g.globalAlpha = 1;
        const face = f > 0.5, pl = this._plate(face ? 'face' : 'back', cw, ch), p = this.px, A = NTT.Assets;
        const gs = Math.min(cw, ch) * 0.74;
        let gem = face && c.kind !== 'custom' && Math.abs(A.scale - p) < 0.01 ? A.sprite('note_' + c.kind, gs, gs) : null;
        if (gem && gem._sc !== A.scale) gem = null;   // an old-scale stand-in: take the scaled path below
        if ((f === 0 || f === 1) && scale === 1 && glow === 0 && alpha === 1 && !c.wiggleRot && Math.abs(dRot) < 0.002 && !(c.wiggleT > 0) && (!face || gem)) {
          // a resting card: blit plate and gem 1:1 on whole device pixels (no resampling: ~4-6x cheaper on a CPU canvas)
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.drawImage(pl, Math.round((this.ox + x - cw / 2 - 2) * p), Math.round((this.oy + y - liftPx - ch / 2 - 2) * p));
          if (gem) g.drawImage(gem, Math.round((this.ox + x - gs / 2) * p), Math.round((this.oy + y - liftPx - gs / 2) * p));
          this._logical();
        } else {
          g.save(); g.translate(x, y - liftPx); if (c.wiggleRot || dRot) g.rotate((c.wiggleRot || 0) + dRot); g.scale(sxF * scale, scale);
          if (glow > 0) { g.globalAlpha = 0.55 * glow * alpha; g.fillStyle = CARD.glow; rr(g, -cw / 2 - 7, -ch / 2 - 7, cw + 14, ch + 14, Math.min(cw, ch) * 0.2); g.fill(); g.globalAlpha = 1; }
          g.globalAlpha = alpha;
          g.drawImage(pl, -cw / 2 - 2, -ch / 2 - 2, cw + 4, ch + 4);
          g.globalAlpha = 1;
          if (face) this._gemOnCard(c.kind, gs, alpha * (c.state === 'matched' ? Math.max(0.25, 1 - (c.popT || 0) / (popTime * 0.4)) : 1));
          if (face && c.wiggleT > 0) { g.fillStyle = 'rgba(255,110,90,.16)'; rr(g, -cw / 2, -ch / 2, cw, ch, Math.min(cw, ch) * 0.14); g.fill(); }   // a soft "no" tint
          g.restore();
        }
        if (cur === c) {
          const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
          g.lineWidth = 4 + pulse * 2; g.strokeStyle = CARD.ring;
          rr(g, x - cw / 2 - 6, y - liftPx - ch / 2 - 6, cw + 12, ch + 12, Math.min(cw, ch) * 0.2); g.stroke();
        }
      }
    }

    _flyers(w, a) {
      const g = this.g;
      for (const f of (w.flyers || [])) {
        const x = ip(f, 'x', a), y = ip(f, 'y', a), r = ip(f, 'rot', a) || 0;
        // shrink with the transform, not the sprite size: a size that changes every frame meant a fresh SVG
        // rasterization per flyer per frame and a sprite cache that kept growing
        const k = f.T ? clamp(f.t / f.T, 0, 1) : 0, sc = 1 - 0.45 * k;
        // starts at the size the gem had on its card, so it visibly "leaves" the card; drawn at a fixed 56 px sprite
        const sz = (f.size || 56) / 56;
        g.save(); g.translate(x, y); g.rotate(r); g.scale(sc * sz, sc * sz);
        this._gemOnCard(f.kind, 56, 1);
        g.restore();
      }
    }
    /* Nimbi's home: a little toy drum on a wooden wall shelf growing in from the left (her bottom sits on the drum head). */
    _perch() {
      const g = this.g, top = HOME.y + 27, x = HOME.x + 2, R = 34, H = 30;
      // shelf plank + bracket
      g.fillStyle = 'rgba(80,45,15,.25)'; g.fillRect(-this.ox - 10, top + H + 10, 180 + this.ox, 6);
      g.fillStyle = '#c98a48'; g.strokeStyle = '#7a4a22'; g.lineWidth = 3;
      rr(g, -this.ox - 10, top + H, 176 + this.ox, 11, 3); g.fill(); g.stroke();
      g.fillStyle = '#b97b3a'; g.beginPath(); g.moveTo(24, top + H + 11); g.lineTo(24, top + H + 46); g.lineTo(58, top + H + 11); g.closePath(); g.fill(); g.stroke();
      // drum body (red with a zig-zag cord), rims, head
      g.fillStyle = '#e5533f'; g.strokeStyle = '#9c2f22';
      g.beginPath(); g.moveTo(x - R, top); g.lineTo(x - R, top + H); g.ellipse(x, top + H, R, 7, 0, Math.PI, 0, true); g.lineTo(x + R, top); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#ffe08a'; g.lineWidth = 2.5; g.beginPath();
      for (let i = 0; i <= 6; i++) { const xx = x - R + 4 + i * (2 * R - 8) / 6; if (i % 2) g.lineTo(xx, top + H - 3); else g.lineTo(xx, top + 4); }
      g.stroke();
      g.fillStyle = '#f2c94c'; g.strokeStyle = '#a8801e'; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(x, top + H, R, 7, 0, 0, Math.PI); g.stroke();
      g.beginPath(); g.ellipse(x, top, R, 8, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#fff5e0'; g.beginPath(); g.ellipse(x, top, R - 5, 5.5, 0, 0, TAU); g.fill();
    }
    _lulu(w) {
      const g = this.g, gz = w.lulu || { state: 'idle', stateT: 0 };
      const st = gz.state || 'idle', T = gz.stateT || 0;
      let sy = 1, sx = 1, bob = Math.sin(this.t * 2.2) * 1.5;
      if (st === 'eat') { const k = Math.min(1, T / 0.35); sy = 1 - 0.06 * Math.sin(k * Math.PI); sx = 1 + 0.04 * Math.sin(k * Math.PI); bob = 0; }
      else if (st === 'happy') { bob = -Math.abs(Math.sin(this.t * 8)) * 5; }
      else if (st === 'sleep') { bob = Math.sin(this.t * 1.2) * 1; }
      const sq = clamp(ip(gz, 'squash', w.alpha || 0) || 0, -0.12, 0.12); sx *= 1 + sq; sy *= 1 - sq;
      if (st !== 'sleep') { const br = Math.sin(this.t * 1.6) * 0.01; sx *= 1 + br; sy *= 1 - br; }   // she breathes
      g.fillStyle = 'rgba(80,45,15,.25)'; g.beginPath(); g.ellipse(LULU.x, LULU.y + 2, 56, 9, 0, 0, TAU); g.fill();
      g.save(); g.translate(LULU.x, LULU.y); g.scale(sx, sy); g.translate(0, bob);
      if (!this._draw('tinka_' + st, -64, -144, 128, 144) && !this._draw('tinka_idle', -64, -144, 128, 144)) {
        g.fillStyle = '#e3a95c'; rr(g, -56, -100, 112, 96, 14); g.fill(); g.fillStyle = '#b97b3a'; rr(g, -58, -128, 116, 30, 10); g.fill();
      }
      g.restore();
    }
    _mangoSprite(st, hop) {
      if (st === 'sleep') return 'nimbi_sleep';
      if (hop && hop.kind === 'happy') return hop.t < hop.T * 0.85 ? 'nimbi_happy' : 'nimbi_sit';
      if (hop && hop.kind === 'oops') return 'nimbi_oops';
      if (hop) return 'nimbi_hop';
      if (st === 'happy') return 'nimbi_happy';
      if (st === 'oops') return 'nimbi_oops';
      return 'nimbi_sit';
    }
    _mango(w, a) {
      const m = w.mango; if (!m) return;
      const g = this.g, A = NTT.Assets;
      const x = ip(m, 'x', a), y = ip(m, 'y', a), rot = ip(m, 'rot', a) || 0, st = m.state || 'sit';
      const dir = m.dir != null ? (m.dir < 0 ? -1 : 1) : 1;
      const sq = clamp(ip(m, 'squash', a) || 0, -0.25, 0.25);
      const onBoard = x > BOARD.x - 10 && y < FLOOR_Y && st !== 'sleep';
      // the scale eases between the perch (1) and the board (0.62) so he never hides an apple
      let minW = 1e9; for (const c of (w.cards || [])) minW = Math.min(minW, c.w);
      const tgtS = onBoard ? clamp((minW < 1e9 ? minW : 105) / 150, 0.55, 0.66) : 1, dt = this._dtLast || 1 / 60;
      this.mangoS = this.mangoS == null ? tgtS : this.mangoS + (tgtS - this.mangoS) * Math.min(1, dt * 10);
      const small = this.mangoS;
      let over = false;
      for (const c of (w.cards || [])) if ((c.state === 'up' || c.flip > 0.5) && c.state !== 'gone' && Math.abs(x - c.cx) < c.w * 0.5 + 14 && Math.abs(y - c.cy) < c.h * 0.5 + 14) { over = true; break; }
      const tgt = over ? 0.6 : 1;
      this.mangoA = this.mangoA == null ? 1 : this.mangoA + (tgt - this.mangoA) * Math.min(1, dt * 18);
      // shadow on what is below him (the card he will land on, the perch, or the bank)
      const gy = m.hop ? m.hop.ty + 26 * small : y + 26 * small, air = m.hop ? clamp((gy - y) / 160, 0, 1) : 0;
      g.fillStyle = 'rgba(30,40,90,' + (0.32 * (1 - air * 0.6)).toFixed(3) + ')';
      g.beginPath(); g.ellipse(m.hop ? x : x, gy, 20 * small * (1 - air * 0.4), 5 * small, 0, 0, TAU); g.fill();
      g.globalAlpha = this.mangoA;
      const feet = 26.6;   // body centre → feet line (px at drawn size)
      g.save(); g.translate(x, y); g.scale(dir * small, small); g.rotate(rot);
      g.translate(0, feet); g.scale(1 + sq, 1 - sq); g.translate(0, -feet);
      if (A.custom.hero) {
        // a custom picture still feels alive: a soft float-bob at rest, a stretch in the air, a little cloud puff under it
        const [fw, fh] = A.fit('hero', 80, 80), bobY = m.hop ? 0 : Math.sin(this.t * 2.6) * 2.5;
        if (m.hop) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-8, fh / 2 - 4, 16, 7, 0, 0, TAU); g.ellipse(10, fh / 2 - 2, 12, 6, 0, 0, TAU); g.fill(); }
        this._draw('custom:hero', -fw / 2, -fh / 2 + bobY, fw, fh);
      } else {
        const key = this._mangoSprite(st, m.hop);
        if (!this._draw(key, -42, -43.4, 84, 77) && !this._draw('nimbi_sit', -42, -43.4, 84, 77)) { g.fillStyle = '#ffffff'; g.strokeStyle = '#8d9bc4'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.fill(); g.stroke(); }
      }
      g.restore();
      g.globalAlpha = 1;
      if (st === 'sleep' && A.custom.hero) { const k = mod(this.t + 1, 2) / 2;  /* the default sprite draws its own z's */ this._text('z', x + 26 + k * 12, y - 34 - k * 24, 16 + k * 6, '#5f6fc0', 1 - k); }
    }

    _juice() {
      const g = this.g;
      for (const r of this.rings) {
        const k = r.t / r.life;
        g.strokeStyle = 'rgba(' + r.col + ',' + (1 - k).toFixed(3) + ')'; g.lineWidth = r.w * (1 - k) + 0.5;
        g.beginPath(); g.arc(r.x, r.y, r.r + k * 26, 0, TAU); g.stroke();
      }
      for (const t of this.texts) {
        if (t.hud) continue;
        this._oneText(t);
      }
    }
    _oneText(t, rise) {
      const tt = t.t - (t.delay || 0); if (tt < 0) return;
      const k = tt / t.life, pop = Math.min(1, tt / 0.12);
      const fade = t.fadeLate ? (k > 0.5 ? (1 - k) / 0.5 : 1) : (k > 0.7 ? (1 - k) / 0.3 : 1);
      this._text(t.text, t.x, t.y - k * (rise != null ? rise : t.fadeLate ? 44 : 30), Math.round(t.size * (0.7 + 0.3 * pop)), t.col, fade);
    }

    _hud(w) {
      const g = this.g, sf = this.safe || { l: 0, r: 0, t: 0 };
      const top = Math.max(-this.oy + sf.t, Math.min(0, -86)) + 10;   // tall screens: the HUD hugs the top of the chest, clear of the HTML buttons
      const pill = (x, y, ww, hh, fill) => {
        g.fillStyle = fill || '#fff7e6'; g.strokeStyle = 'rgba(46,52,120,.4)'; g.lineWidth = 2.5;
        rr(g, x, y, ww, hh, hh / 2); g.fill(); g.stroke();
      };
      // score (left)
      const left = Math.max(16, -this.ox + 16 + sf.l);
      pill(left, top, 168, 44);
      this._draw('note_heart', left + 8, top + 6, 32, 32);
      g.textAlign = 'left';
      this._textL(String(w.score || 0), left + 48, top + 23, 30, '#e0662a');
      // fuel gauge (centre)
      const gx = 270, gw = 236, gy = top + 8, gh = 28;   // narrower than the fork: room for the gravity gauge
      const lim = Math.max(1, w.timeLimit || 60), tl = Math.max(0, w.timeLeft != null ? w.timeLeft : lim), k = clamp(tl / lim, 0, 1);
      const low = tl < 10 && w.phase === 'playing', vlow = tl < 5 && w.phase === 'playing';
      const pulse = low ? 1 + 0.06 * Math.max(0, 1 - this.hurryT / 0.4) : 1;
      g.save(); g.translate(gx + gw / 2, gy + gh / 2); g.scale(pulse, pulse); g.translate(-(gx + gw / 2), -(gy + gh / 2));
      pill(gx - 46, gy - 8, gw + 108, gh + 16);   // +8: room for an "m:ss" label (QA)
      // the wind-up key icon: it turns while the clock runs (and stops when it has wound down)
      { const kx = gx - 22, ky = gy + gh / 2, run = w.phase === 'playing' && tl > 0;
        this._keyAng = (this._keyAng || 0) + (run ? (this._dtLast || 0) * (low ? 5 : 1.6) : 0);
        g.save(); g.translate(kx, ky); g.rotate(Math.sin(this._keyAng) * 0.5 + this._keyAng * 0.0);
        g.fillStyle = '#f2c94c'; g.strokeStyle = '#a8801e'; g.lineWidth = 2.5; g.lineJoin = 'round';
        // two round bows + the shaft
        g.beginPath(); g.ellipse(-7, -4, 7, 6, -0.5, 0, TAU); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(7, -4, 7, 6, 0.5, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = '#fff3c0'; g.beginPath(); g.arc(-7, -4, 2.4, 0, TAU); g.arc(7, -4, 2.4, 0, TAU); g.fill();
        g.fillStyle = '#f2c94c'; rr(g, -3, -2, 6, 17, 2); g.fill(); g.stroke();
        g.restore(); }
      g.fillStyle = 'rgba(46,52,120,.16)'; rr(g, gx, gy, gw, gh, gh / 2); g.fill();
      const col = vlow ? (Math.floor(this.t * 4) % 2 ? '#ff4d4d' : '#e5483c') : low ? '#ff9f43' : k < 0.5 ? '#f2c230' : '#5cc65a';
      if (k > 0.001) { g.fillStyle = col; rr(g, gx + 2, gy + 2, Math.max(gh - 4, (gw - 4) * k), gh - 4, (gh - 4) / 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; rr(g, gx + 8, gy + 5, Math.max(4, (gw - 16) * k), 6, 3); g.fill(); }
      this._textL((tl >= 60 ? Math.floor(Math.ceil(tl) / 60) + ':' + String(Math.ceil(tl) % 60).padStart(2, '0') : Math.ceil(tl) + 's'), gx + gw + 8, gy + gh / 2 + 1, 20, low ? '#e5483c' : '#2e3478');
      g.restore();
      // season dots under the gauge
      for (let i = 0; i < 4; i++) {
        g.fillStyle = SEASON_INFO[i].banner; g.globalAlpha = i === (w.season != null ? w.season : 0) ? 1 : 0.35;
        g.beginPath(); g.arc(gx + gw / 2 - 27 + i * 18, gy + gh + 13, i === w.season ? 6.5 : 5, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      // "+Ns" pops under the seconds label; several in a row stack 22 px apart
      let hi = 0;
      for (const t of this.texts) if (t.hud) { t.x = Math.min(gx + gw - 40, gx + Math.max(40, (gw - 4) * k) - 4) - 44 * (t.slot || 0); t.y = gy + gh / 2 + 1; t.size = 20; this._oneText(t, 0); hi++; }   // under the seconds label, clear of the combo meter
      // note counter (right of the timer): how many notes Tinka has caught; it hops when one lands
      const cx = 584, cy = top + 4;
      pill(cx - 8, cy, 116, 40);
      const bp = this.comboPop < 0.4 ? 1 + 0.3 * Math.sin(this.comboPop / 0.4 * Math.PI) : 1;
      g.save(); g.translate(cx + 14, cy + 20); g.scale(bp, bp);
      if (!this._draw('note_star', -15, -15, 30, 30)) { g.fillStyle = '#f2c230'; g.beginPath(); g.arc(0, 0, 12, 0, TAU); g.fill(); }
      g.restore();
      this._textL('×' + (this.dispApples || 0), cx + 34, cy + 21, 24, '#2f6fc0');
      this._gauge(w, 704, top + 4);
    }
    /* Gravity gauge: a little dial (Floaty ← → Heavy) whose needle swings on a spring to the zone's gravity. */
    _gravNow(w) { return w && w.grav != null ? w.grav : SEASON_INFO[mod((w && w.season) || 0, 4)].grav; }
    _gravLabel(w) {
      if (w && w.gravLabel) return w.gravLabel;
      const gv = this._gravNow(w); return gv <= 0.55 ? 'moon' : gv < 0.9 ? 'floaty' : gv > 1.1 ? 'heavy' : 'normal';
    }
    _needleStep(dt) {
      const w = this.world; if (!w) return;
      const gv = this._gravNow(w), tgt = clamp((gv - 0.9) / 0.4, -1, 1) * 1.15;   // 0.5 → −1.15 rad, 1.3 → +1.15 rad
      const n = this.needle || (this.needle = { a: tgt, v: 0 });
      const k = 90, z = 0.35, st = Math.min(0.05, dt || 0);
      n.v += (-k * (n.a - tgt) - 2 * z * Math.sqrt(k) * n.v) * st; n.a += n.v * st;
    }
    _gauge(w, x, y) {
      const g = this.g, lb = this._gravLabel(w), col = { normal: '#d9722a', floaty: '#2f7fd0', heavy: '#c2508a', moon: '#6a4fc8' }[lb] || '#2e3478';
      const sgn = this.gravSign, wob = sgn && sgn.t < 0.6 ? 1 + 0.12 * Math.sin(sgn.t / 0.6 * Math.PI) : 1;
      g.fillStyle = '#fff7e6'; g.strokeStyle = 'rgba(46,52,120,.4)'; g.lineWidth = 2.5; rr(g, x, y, 102, 40, 20); g.fill(); g.stroke();
      const cx = x + 22, cy = y + 27, R = 16;
      g.save(); g.translate(cx, cy - 6); g.scale(wob, wob); g.translate(-cx, -(cy - 6));
      g.lineWidth = 5; g.lineCap = 'round';
      const seg = (a0, a1, c) => { g.strokeStyle = c; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke(); };
      seg(Math.PI * 1.05, Math.PI * 1.35, '#7fb6ff'); seg(Math.PI * 1.38, Math.PI * 1.62, '#ffc36b'); seg(Math.PI * 1.65, Math.PI * 1.95, '#ff8fb8');
      const an = -Math.PI / 2 + (this.needle ? this.needle.a : 0);
      g.strokeStyle = '#2e3478'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * (R - 2), cy + Math.sin(an) * (R - 2)); g.stroke();
      g.fillStyle = '#2e3478'; g.beginPath(); g.arc(cx, cy, 3.5, 0, TAU); g.fill();
      g.restore();
      g.font = '900 15px "Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
      this._textL(GRAV_TEXT[lb] || 'Normal', x + 42, y + 21, lb === 'normal' || lb === 'floaty' ? 14 : 15, col);
    }
    /* "Floaty gravity!" sign: swings in on a spring while the cards fall (never during the peek or play). */
    _gravSignDraw() {
      const s = this.gravSign, g = this.g, k = s.t;
      const al = k < 0.2 ? k / 0.2 : k > s.life - 0.3 ? Math.max(0, (s.life - k) / 0.3) : 1;
      const sw = Math.exp(-3 * k) * Math.sin(k * 9) * 0.18, text = GRAV_SIGN[s.label] || 'Gravity shift!';
      const x = 540, y = 150;
      g.globalAlpha = al;
      g.save(); g.translate(x, 70); g.rotate(sw);
      g.strokeStyle = '#7a4a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(-90, 0); g.lineTo(-70, y - 70 - 30); g.moveTo(90, 0); g.lineTo(70, y - 70 - 30); g.stroke();
      g.font = '900 34px "Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
      const tw = Math.max(260, g.measureText(text).width + 90);
      g.fillStyle = '#fff6e4'; g.strokeStyle = s.col; g.lineWidth = 5; rr(g, -tw / 2, y - 70 - 34, tw, 72, 20); g.fill(); g.stroke();
      // the arrows: floaty/moon ↑ (things float), heavy ↓
      const up = s.label === 'floaty' || s.label === 'moon', ay = y - 70 + 2, bob = Math.sin(this.t * 6) * 3 * (up ? -1 : 1);
      g.fillStyle = s.col;
      [-tw / 2 + 28, tw / 2 - 28].forEach(ax => {
        g.beginPath();
        if (s.label === 'normal') { g.arc(ax, ay, 7, 0, TAU); }
        else if (up) { g.moveTo(ax, ay - 14 + bob); g.lineTo(ax + 11, ay + 2 + bob); g.lineTo(ax + 4, ay + 2 + bob); g.lineTo(ax + 4, ay + 14 + bob); g.lineTo(ax - 4, ay + 14 + bob); g.lineTo(ax - 4, ay + 2 + bob); g.lineTo(ax - 11, ay + 2 + bob); }
        else { g.moveTo(ax, ay + 14 + bob); g.lineTo(ax + 11, ay - 2 + bob); g.lineTo(ax + 4, ay - 2 + bob); g.lineTo(ax + 4, ay - 14 + bob); g.lineTo(ax - 4, ay - 14 + bob); g.lineTo(ax - 4, ay - 2 + bob); g.lineTo(ax - 11, ay - 2 + bob); }
        g.closePath(); g.fill();
      });
      g.restore();
      g.globalAlpha = 1;
      g.save(); g.translate(x, 70); g.rotate(sw); this._text(text, 0, y - 70 + 2, 34, s.col, al, '#fffaf0'); g.restore();
    }
    _textL(s, x, y, size, col) {
      const g = this.g;
      g.font = '900 ' + size + 'px "Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = Math.max(3, size * 0.16); g.strokeStyle = '#fff'; g.strokeText(s, x, y);
      g.fillStyle = col; g.fillText(s, x, y);
    }
    /* Small messages ride on the conveyor strip below the board, so they never cover a card. */
    _ribbon() {
      const r = this.ribbon, g = this.g, k = r.t;
      const al = k < 0.2 ? k / 0.2 : (r.life < 50 && k > r.life - 0.3) ? Math.max(0, (r.life - k) / 0.3) : 1;
      const size = 28, y = 507, x = 540;
      g.font = '900 ' + size + 'px "Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
      const tw = g.measureText(r.text).width + 48;
      g.globalAlpha = al;
      g.fillStyle = 'rgba(255,247,230,.95)'; g.strokeStyle = r.col; g.lineWidth = 4;
      const pop = k < 0.2 ? 0.85 + 0.15 * (k / 0.2) : 1;
      g.save(); g.translate(x, y); g.scale(pop, pop); rr(g, -tw / 2, -22, tw, 44, 22); g.fill(); g.stroke(); g.restore();
      g.globalAlpha = 1;
      this._text(r.text, x, y + 1, Math.round(size * pop), r.col, al, '#fffaf0');
    }
    _banner() {
      const b = this.banner, k = b.t, al = k < 0.25 ? k / 0.25 : (b.life < 50 && k > b.life - 0.5) ? Math.max(0, (b.life - k) / 0.5) : 1;
      const y = 250, sz = Math.round(56 * (0.8 + 0.2 * Math.min(1, k / 0.25)));
      const g = this.g;
      g.font = '900 ' + sz + 'px "Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
      const bw = Math.min(LW - 200, Math.max(520, g.measureText(b.text).width + 80));
      g.globalAlpha = al * 0.9; g.fillStyle = 'rgba(255,250,240,.9)'; rr(g, 540 - bw / 2, y - 50, bw, b.sub ? 128 : 96, 30); g.fill(); g.globalAlpha = 1;
      this._text(b.text, 540, y, sz, b.col, al, '#fffaf0');
      if (b.sub) this._text(b.sub, 540, y + 50, 24, '#7a4222', al, '#fffaf0');
    }
    _debug(w) {
      const g = this.g;
      g.lineWidth = 1.5; g.strokeStyle = '#ff00aa'; g.fillStyle = '#ff00aa'; g.font = 'bold 12px sans-serif'; g.textAlign = 'left';
      w.cards.forEach((c, i) => { g.strokeRect(c.x, c.y, c.w, c.h); g.fillText(i + ':' + c.kind + (c.seen ? '*' : ''), c.x + 3, c.y + 12); });
      g.strokeRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
      g.beginPath(); g.arc(BASKET.x, BASKET.y, 6, 0, TAU); g.stroke();
    }
  }
  Renderer.BOARD = BOARD; Renderer.LULU = LULU; Renderer.BASKET = BASKET;
  NTT.Renderer = Renderer;
})(window.NTT = window.NTT || {});
