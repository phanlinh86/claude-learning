/* HCM.Renderer — draws the world (logical 960×540 stage, y down) onto a full-window canvas.
 * The stage is fitted (contain) and centred; the backgrounds cover the letterbox.
 * Per biome three full-screen layers are pre-rendered once per size (pixel-exact, never stretched):
 *   back  = sky (cover) … far (drifting, tiled, drawn live) … floor + burrow backs
 *   front = burrow fronts + near foliage frame
 * Critters, cupcakes, paws and Hum (body frames + two flapping wings) are pre-rasterized sprites drawn between back and front.
 * Rendering is interpolated between fixed simulation steps (world.alpha). */
(function (HCM) {
  'use strict';
  const LW = 960, LH = 540, JAR = { x: 640, y: 38 }, HOME = { x: 480, y: 146 };
  const GLOW = 'rgba(255,150,200,', GOLDG = 'rgba(255,214,70,', HONEY = '#ffc928';
  // per moon: name, letterbox colours, banner ink, far-layer drift (px/s; 0 = static: one fewer full-screen draw), HUD pill tint
  const ZONE_INFO = [
    { name: 'Moon Meadow', sky: '#3b3a86', ground: '#b9a9d6', banner: '#4a3b8c', drift: 0, pill: 'rgba(40,30,92,.8)' },
    { name: 'Crystal Canyon', sky: '#244a6e', ground: '#7b6aa8', banner: '#3d2f78', drift: 0, pill: 'rgba(28,40,86,.8)' },
    { name: 'Comet Ice Fields', sky: '#2c4f8a', ground: '#cfe3f4', banner: '#24507e', drift: 0, pill: 'rgba(22,48,96,.8)' },
    { name: 'Jelly Nebula', sky: '#4a3d86', ground: '#7d5ea6', banner: '#6a2f7c', drift: 0, pill: 'rgba(66,28,86,.8)' }
  ];
  const P_ASPECT = { stardust: 1, shooting: 24 / 96, pebble: 1, crystal_bit: 1, snowflake: 1, ice_glint: 1, bubble: 1, spore: 1, glow: 1, sparkle: 1, crumb: 1, star_tw: 1 };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.VW = LW; this.VH = LH;
      this.px = 1; this.maxPx = 0; this.cssScale = 1; this.k = 1; this.ox = 0; this.oy = 0;
      this.vis = { cur: -1, prev: -1, fade: 1 };
      this._bg = new Map();     // zone → { back, far, front, w, h }
      this._spr = { clear: () => { this._bg.clear(); HCM.Assets._cache.clear(); } };
      this.texts = []; this.rings = []; this.flyers = []; this.pending = new Map();
      this.shake = 0; this.flash = 0; this.time = 0; this.drift = 0;
      this.banner = null; this.leafPulse = 0; this.scorePulse = 0; this.jarPulse = 0; this.padBob = 0; this.growPulse = 0; this.buzzRings = []; this.humLift = 0; this.mode = 'title';
      this.portrait = false;
    }

    // ---------- layout ----------
    resize(insets) {
      if (insets) this.insets = insets;
      const W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight);
      let px = window.devicePixelRatio || 1;
      // cap the backing store at ~1920×1080 worth of pixels; CSS upscales the rest
      const cap = Math.sqrt((1920 * 1080) / (W * H));
      px = Math.min(px, Math.max(1, cap));
      if (this.maxPx) px = Math.min(px, this.maxPx);
      this.px = px;
      const bw = Math.round(W * px), bh = Math.round(H * px);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
      this.W = W; this.H = H; this.portrait = H > W * 1.05;
      this.cssScale = Math.min(W / LW, H / LH);
      // device px per logical px, rounded to 1/64 so cached layers stay pixel-exact
      this.k = Math.floor(this.cssScale * px * 64) / 64;
      this.ox = Math.floor((bw - LW * this.k) / 2); this.oy = Math.round((bh - LH * this.k) / 2);
      // portrait phones/tablets: keep the stage nearer the bottom thumb area but leave sky above
      if (this.portrait) this.oy = Math.round((bh - LH * this.k) * 0.55);
      // narrow screens (portrait phones): the DOM pause/sound buttons (~112 CSS px + the safe inset) would cover the honey pot
      // and growth meter at the top-right, so those move to a second row under the score / hearts
      const ins = this.insets || {};
      let hudLeft = W - 112 - (ins.right || 0);   // fallback; measured below (the buttons grow with --u, e.g. 155 px on iPad portrait)
      const hudEl = document.getElementById('hud');
      if (hudEl) {
        const hid = hudEl.classList.contains('hidden');
        if (hid) { hudEl.style.visibility = 'hidden'; hudEl.classList.remove('hidden'); }
        const r = hudEl.getBoundingClientRect(); if (r.width > 0) hudLeft = r.left;
        if (hid) { hudEl.classList.add('hidden'); hudEl.style.visibility = ''; }
      }
      const btnLeft = (hudLeft - 8 - this.ox / px) / this.cssScale;
      this.hudCompact = btnLeft < 830;
      this.jar = this.hudCompact ? { x: 44, y: 98 } : JAR;
      this.growX = this.hudCompact ? 84 : 676; this.growY = this.hudCompact ? 74 : 14;
      HCM.Assets.setScale(this.k);
      this._bg.clear();
      if (this.vis.cur >= 0) this._layers(this.vis.cur);
    }
    toLogical(cx, cy) {
      const r = this.canvas.getBoundingClientRect();
      const dx = (cx - r.left) * (this.canvas.width / r.width), dy = (cy - r.top) * (this.canvas.height / r.height);
      return [(dx - this.ox) / this.k, (dy - this.oy) / this.k];
    }
    _measureHud() {}
    /* logical y offset that moves the HUD band from the stage top to the screen top (tall screens), below the notch */
    hudDy() { const top = ((this.insets && this.insets.top) || 0) * this.px; return -Math.max(0, this.oy - top) / this.k; }

    attach(world, weather) { this.world = world; this.weather = weather; this.texts.length = 0; this.rings.length = 0; this.flyers.length = 0; this.buzzRings.length = 0; this.pending = new Map(); this.pendingBuzz = null; this.banner = null; }
    setLevel(zone, instant) {
      zone = ((zone % 4) + 4) % 4;
      if (zone === this.vis.cur) return;
      this.vis.prev = instant ? -1 : this.vis.cur; this.vis.cur = zone; this.vis.fade = instant || this.vis.prev < 0 ? 1 : 0;
      this._layers(zone);
      for (const z of [...this._bg.keys()]) if (z !== zone && z !== this.vis.prev) this._bg.delete(z);
      this.prewarm((zone + 1) % 4);
    }
    showBanner(zone) {
      const lp = this.world ? this.world.loop || 0 : 0, z = zone % 4;
      this.banner = { text: ZONE_INFO[z].name, t: 0, zone: z, sub: 'Moon ' + (z + 1) + (lp ? ' · Trip ' + (lp + 1) : '') };
    }
    /* Pre-render the next biome in idle time so a level change never rasterizes on the transition frame. */
    prewarm(zone) {
      if (this._bg.has(zone) || this._warming === zone) return;
      this._warming = zone;
      const ric = window.requestIdleCallback || (f => setTimeout(f, 200));
      ric(() => { this._warming = -1; if (HCM.Assets.restDone || zone === 0) this._layers(zone); }, { timeout: 1500 });
    }

    // ---------- pre-rendered biome layers ----------
    _layers(zone) {
      let L = this._bg.get(zone);
      if (L && L.w === this.canvas.width && L.h === this.canvas.height && L.k === this.k && L.ver === HCM.Assets._ver) return L;
      const A = HCM.Assets, n = A.SEASONS[zone], k = this.k, bw = this.canvas.width, bh = this.canvas.height;
      const info = ZONE_INFO[zone], ox = this.ox, oy = this.oy;
      const custom = A.custom['bg_' + n];
      const back = mk(bw, bh), bg = back.getContext('2d');
      bg.imageSmoothingQuality = 'high';
      // sky: cover the whole canvas
      const sky = custom || A.img[n + '_sky'];
      if (sky) {
        const sw = sky.naturalWidth || sky.width || LW, sh = sky.naturalHeight || sky.height || LH;
        const sc = Math.max(bw / sw, bh / sh);
        bg.drawImage(sky, (bw - sw * sc) / 2, (bh - sh * sc) / 2, sw * sc, sh * sc);
        if (custom) { bg.fillStyle = 'rgba(255,255,255,.18)'; bg.fillRect(0, 0, bw, bh); }
      } else { bg.fillStyle = info.sky; bg.fillRect(0, 0, bw, bh); }
      // far layer: one 1920-wide tile at logical scale (drawn live so it can drift)
      let far = null;
      if (!custom && A.img[n + '_far']) {
        far = mk(1920 * k, LH * k);
        far.getContext('2d').drawImage(A.img[n + '_far'], 0, 0, far.width, far.height);
      }
      const floorC = mk(bw, bh), fg = floorC.getContext('2d');
      if (!custom) {
        const fl = A.img[n + '_floor'];
        // ground colour under the stage (portrait / tall screens)
        fg.fillStyle = info.ground; fg.fillRect(0, oy + (LH - 2) * k, bw, bh);
        if (fl) {
          const tw = 1920 * k, x0 = ox + (480 - 960) * k;   // stage x480 = file x960
          for (let x = x0 - Math.ceil((x0 + 1) / tw) * tw; x < bw; x += tw) {
            fg.drawImage(fl, Math.round(x), oy, Math.round(tw), Math.round(LH * k));
            // tall screens: repeat the floor's lower band (file y 380–540) downward so there is no flat band or streaks
            for (let y = oy + (LH - 1) * k; y < bh; y += 160 * k - 1) fg.drawImage(fl, 0, 380, 1920, 160, Math.round(x), Math.round(y), Math.round(tw), Math.round(160 * k));
          }
        }
      }
      const layout = HCM.World.LAYOUTS[zone];
      const front = mk(bw, bh), frg = front.getContext('2d');
      const bb = A.img[n + '_burrow_back'], bf = A.img[n + '_burrow_front'];
      for (const h of layout) {
        const w = 170 * h.s * k, hh = 90 * h.s * k, x = ox + h.x * k - w / 2, y = oy + h.y * k - hh / 2;
        if (custom) {   // soft shadow so burrows sit on a photo
          fg.fillStyle = 'rgba(30,40,20,.28)'; fg.beginPath(); fg.ellipse(ox + h.x * k, oy + (h.y + 14 * h.s) * k, 82 * h.s * k, 30 * h.s * k, 0, 0, Math.PI * 2); fg.fill();
        }
        if (bb) fg.drawImage(bb, x, y, w, hh);
      }   // the burrow fronts are drawn per hole right after its critter (so a back-row lip never covers a front-row face)
      const nr = !custom && A.img[n + '_near'];
      if (nr) {
        // each quarter of the foliage frame hugs its own screen corner (wide phones, tall iPads); the gaps between
        // quarters are bridged by stretching the frame's middle row / column, so vines and stalks run on unbroken
        const hw = LW / 2, hh = LH / 2, qw = hw * k, qh = hh * k;
        const xl = ox > 2 ? 0 : ox, xr = ox > 2 ? bw - qw : ox + qw, yt = oy > 2 ? 0 : oy, yb = oy > 2 ? bh - qh : oy + qh;
        frg.drawImage(nr, 0, 0, hw, hh, xl, yt, qw, qh); frg.drawImage(nr, hw, 0, hw, hh, xr, yt, qw, qh);
        frg.drawImage(nr, 0, hh, hw, hh, xl, yb, qw, qh); frg.drawImage(nr, hw, hh, hw, hh, xr, yb, qw, qh);
        if (yb > yt + qh + 1) { frg.drawImage(nr, 0, hh - 1, hw, 2, xl, yt + qh - 1, qw, yb - yt - qh + 2); frg.drawImage(nr, hw, hh - 1, hw, 2, xr, yt + qh - 1, qw, yb - yt - qh + 2); }
        if (xr > xl + qw + 1) { frg.drawImage(nr, hw - 1, 0, 2, hh, xl + qw - 1, yt, xr - xl - qw + 2, qh); frg.drawImage(nr, hw - 1, hh, 2, hh, xl + qw - 1, yb, xr - xl - qw + 2, qh); }
      }
      // compose sky + floor into one canvas when the far layer is static (one fewer full-screen draw)
      L = { back, far, floor: floorC, front, w: bw, h: bh, k, ver: A._ver, zone };
      if (!far || !info.drift) {
        if (far) {
          let x = ox + (480 - 960) * k; while (x > 0) x -= far.width;
          for (; x < bw; x += far.width) { bg.drawImage(far, Math.round(x), oy); if (oy > 0) bg.drawImage(far, 0, 0, far.width, 1, Math.round(x), 0, far.width, oy + 1); }
        }
        bg.drawImage(floorC, 0, 0); L.far = null; L.floor = null;
      }
      this._bg.set(zone, L);
      return L;
    }
    _drawBack(L, alpha) {
      const g = this.g;
      g.globalAlpha = alpha;
      g.drawImage(L.back, 0, 0);
      if (L.far) {
        const tw = L.far.width, off = ((this.drift * this.k) % tw + tw) % tw;
        let x = Math.round(this.ox + (480 - 960) * this.k - off);
        while (x > 0) x -= tw;
        for (; x < L.w; x += tw) { g.drawImage(L.far, x, this.oy); if (this.oy > 0) g.drawImage(L.far, 0, 0, tw, 1, x, 0, tw, this.oy + 1); }
      }
      if (L.floor) g.drawImage(L.floor, 0, 0);
      g.globalAlpha = 1;
    }

    // ---------- events → juice ----------
    onEvents(evts) {
      // a Big Buzz batch: one combined text, no per-catch "+N" and no combo cheer (P1: no pile-up over Hum)
      const bz = evts.find(e => e.type === 'buzz' && e.n > 0);
      if (bz) { bz.total = evts.filter(e => e.type === 'boop').reduce((t, e) => t + (e.points || 0), 0); }
      for (const e of evts) {
        switch (e.type) {
          case 'boop': if (bz) e.quiet = true; this.pending.set(e.hole, { e, age: 0 }); break;   // shown when Hum lands on that critter (Big Buzz catches too)
          case 'buzz': this.pendingBuzz = { e, age: 0 }; break;
          case 'pipLand': {
            this.padBob = 0; this.rings.push({ x: e.x, y: e.y - 6, t: 0, col: 'rgba(255,255,255,.85)', max: 0.3, small: true });
            if (this.pending.has(e.hole)) { this._catch(this.pending.get(e.hole).e); this.pending.delete(e.hole); }
            for (const [h, p] of this.pending) if (p.e.buzz) { this._catch(p.e); this.pending.delete(h); }
            if (this.pendingBuzz) { this._buzzFx(this.pendingBuzz.e); this.pendingBuzz = null; }
            break;
          }
          case '_catch': {
            const col = e.gold ? '#ffd23f' : '#ff9ccc';
            this.rings.push({ x: e.x, y: e.y, t: 0, col, max: e.gold ? 0.6 : 0.45 });
            // beside the critter, never under Hum (who settles on its head); front-row texts stay low, below the back-row bodies
            const side = e.x <= 480 ? 1 : -1, hole = this.world && this.world.holes[e.hole], front = hole && hole.y >= 440;
            if (!e.quiet) this._text({ x: e.x + side * (e.gold ? 135 : 112), y: clamp(e.y - (front ? 30 : 100), 120, 500), t: 0, text: (e.gold ? 'Golden! +' : '+') + e.points, col: e.gold ? '#ffe37a' : '#fff3a6', size: e.gold ? 36 : e.mult > 1 ? 34 : 28, sub: e.mult > 1 ? '×' + e.mult : '' });
            if (this.weather) { this.weather.burst('crumbs', e.x, e.y); this.weather.burst(e.gold ? 'gold' : 'sparkle', e.x, e.y); }
            this.flyers.push(this._starFlight(e.x, e.y - 20, !!e.gold));   // a sweet star flies into the honey pot
            if (e.gold) this.flash = Math.max(this.flash, 0.25);
            break;
          }
          case 'levelUp': this.pending.clear(); this.pendingBuzz = null; this.showBanner(e.zone); break;
          case 'grow': {
            const z = this.world && this.world.pip; this.growPulse = 1;
            if (z) { this.rings.push({ x: z.x, y: z.y - 50, t: 0, col: HONEY, max: 0.55 }); this._text(Object.assign(this._besideHum(z, -1), { t: 0, text: 'Hum grew! Size ' + e.size, col: '#ffe27a', size: 28, life: 1.4 })); }
            break;
          }
          case 'shrink': {
            const z = this.world && this.world.pip;
            if (z) { this.rings.push({ x: z.x, y: z.y - 45, t: 0, col: 'rgba(230,236,255,.9)', max: 0.4, small: true }); this._text(Object.assign(this._besideHum(z, 1), { t: 0, text: 'Oops! Size ' + e.size, col: '#dfe4ff', size: 26, life: 1.3 })); if (this.weather) this.weather.burst('sparkle', z.x, z.y - 50); }
            break;
          }
          case 'wrong': {   // above the woken critter's head (centre column: beside it, the hive pod is above)
            const h = this.world && this.world.holes[e.hole], sc = h ? h.s : 1, hy = h ? h.y : e.y + 45;
            const mid = h && Math.abs(h.x - 480) < 10;
            this._text({ x: mid ? e.x + 150 * sc : e.x, y: mid ? hy - 95 * sc : Math.max(118, hy - 150 * sc), t: 0, text: 'Shh… napping!', col: '#dfe4ff', size: 24 }); this.shake = 0.22; break;
          }
          case 'empty': this.rings.push({ x: e.x, y: e.y, t: 0, col: 'rgba(255,255,255,.8)', max: 0.3, small: true }); break;
          case 'pipHome': this.padBob = 1; break;
          case 'leafLost': this.leafPulse = -1; break;
          case 'leafGained': this.leafPulse = 1; this.texts.push({ x: 300, y: 84, t: 0, text: '+1 heart', col: '#9bf07f', size: 22 }); break;
          case 'combo': if (!bz) this._text({ x: 300, y: 118, t: 0, text: 'Combo ' + e.n + '!', col: '#fff6c8', size: 22 }); break;   // by the hearts: never over Hum
          case 'levelClear': this.flash = 0.6; this.jarPulse = 1; this._text({ x: 480, y: 250, t: 0, text: 'Moon cleared! +' + e.bonus, col: '#fff6c8', size: 32, big: true, life: 1.6 }); break;
          case 'gameOver': this.shake = 0.15; break;
          case 'nap': this._text({ x: 480, y: 250, t: 0, text: 'Zzz… look for the cupcakes!', col: '#ffffff', size: 26, big: true, life: 1.6 }); break;
        }
      }
      if (this.texts.length > 14) this.texts.splice(0, this.texts.length - 14);
      if (this.rings.length > 12) this.rings.splice(0, this.rings.length - 12);
    }

    /* Big Buzz: an expanding soft honey-yellow ring of radius r around the target, with little wing-whoosh arcs */
    _buzzFx(e) {
      this.buzzRings.push({ x: e.x, y: e.y, r: e.r || 160, t: 0, T: 0.7 });
      // one combined text at the bottom of the stage under the target (clear of Hum on its head, the pod and the critters' faces)
      if (e.n > 0) this._text({ x: clamp(e.x, 210, 750), y: this._bottomY(26), t: 0, text: 'Big Buzz! ×' + (e.n + 1) + (e.total ? '  +' + e.total : ''), col: '#ffe27a', size: 30, big: true, life: 1.5 });
      this.shake = Math.max(this.shake, 0.08);
    }
    /* push a floating text, nudged down/up so it never sits on another live one */
    _text(t) {
      for (let k = 0; k < 4; k++) {
        const hit = this.texts.find(o => o.t < 0.8 && Math.abs(o.x - t.x) < 150 && Math.abs(o.y - t.y) < 32);
        if (!hit) break;
        t.y = hit.y + (t.y >= hit.y ? 36 : -36);
      }
      t.y = clamp(t.y, 96, 520);
      this.texts.push(t);
    }
    /* a spot beside Hum (side −1 left / +1 right, flipped near the edges), at her body's height */
    _besideHum(z, side) {
      const S = z.scale || 1;
      if (z.x + side * 200 > 900 || z.x + side * 200 < 60) side = -side;
      return { x: z.x + side * (110 + 70 * S), y: clamp(z.y - 50 * S, 112, 480) };
    }
    /* logical y for a line of text near the stage bottom but above the home-indicator safe area */
    _bottomY(half) {
      const ins = (this.insets && this.insets.bottom) || 0, bh = this.canvas.height;
      const bottom = Math.min(LH, (bh - ins * this.px - this.oy) / this.k);
      return Math.min(512, bottom - half - 8);
    }
    /* a little star thrown from (x0,y0) into the honey pot on a ballistic arc (g = 1500 px/s²): it rises to 18 px above
     * the pot, then drops in. T = √(2(y0−top)/g) + √(2(y1−top)/g). */
    _starFlight(x0, y0, gold) {
      const J = this.jar || JAR, g = 1500, x1 = J.x, y1 = J.y - 6 + this.hudDy();
      const top = Math.min(y0, y1) - 18, t1 = Math.sqrt(2 * (y0 - top) / g), t2 = Math.sqrt(2 * (y1 - top) / g), T = t1 + t2;
      return { x0, y0, vx: (x1 - x0) / T, vy: -g * t1, g, T, t: 0, gold, spin: 6 + Math.random() * 3 };
    }
    _catch(e) { this.onEvents([Object.assign({}, e, { type: '_catch' })]); }
    update(dt) {
      this.time += dt; this._dt = dt;
      for (const [h, p] of this.pending) { p.age += dt; if (p.age > 0.9) { this._catch(p.e); this.pending.delete(h); } }
      if (this.pendingBuzz && (this.pendingBuzz.age += dt) > 0.9) { this._buzzFx(this.pendingBuzz.e); this.pendingBuzz = null; }
      for (const b of this.buzzRings) b.t += dt;
      this.buzzRings = this.buzzRings.filter(b => b.t < b.T);
      this.drift += dt * ZONE_INFO[Math.max(0, this.vis.cur)].drift;
      if (this.vis.fade < 1) this.vis.fade = Math.min(1, this.vis.fade + dt / 1.1);
      for (const t of this.texts) t.t += dt;
      for (const r of this.rings) r.t += dt;
      for (const f of this.flyers) {
        f.t += dt;
        if (f.t >= f.T && !f.done) { f.done = true; this.jarPulse = 1; this.scorePulse = 1; }
      }
      this.texts = this.texts.filter(t => t.t < (t.life || (t.big ? 1.3 : 0.9)));
      this.rings = this.rings.filter(r => r.t < r.max);
      this.flyers = this.flyers.filter(f => f.t < f.T);
      this.growPulse = Math.max(0, this.growPulse - dt * 1.5);
      this.shake = Math.max(0, this.shake - dt);
      this.flash = Math.max(0, this.flash - dt);
      this.scorePulse = Math.max(0, this.scorePulse - dt * 4);
      this.jarPulse = Math.max(0, this.jarPulse - dt * 2.5);
      this.padBob = Math.max(0, this.padBob - dt * 1.4);
      if (this.leafPulse) this.leafPulse = this.leafPulse > 0 ? Math.max(0, this.leafPulse - dt * 2) : Math.min(0, this.leafPulse + dt * 2);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 1.4) this.banner = null; }
    }

    // ---------- drawing ----------
    /* whoosh between moons: the old moon slides down and away while the new one comes down from above;
     * Hum and her hive pod stay fixed on screen. Returns device-px offsets { cur, prev } (eased). */
    _lift() { const t = this.vis.fade, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, H = this.canvas.height; return { cur: Math.round(-(1 - e) * H), prev: Math.round(e * H) }; }
    _slab(y) {   // the seam between two moons: a soft starlight glow with a few speed streaks
      const g = this.g, w = this.canvas.width, k = this.k;
      const gr = g.createLinearGradient(0, y - 60 * k, 0, y + 30 * k);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(220,230,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, y - 60 * k, w, 90 * k);
      g.fillStyle = 'rgba(255,255,255,.6)';
      for (let i = 0; i < 14; i++) { const x = ((i * 137.5) % 960) * w / 960, len = (40 + (i * 53) % 90) * k; g.fillRect(x, y - 50 * k - ((i * 29) % 40) * k - len, 2 * k, len); }
    }

    draw(mode) {
      const g = this.g, w = this.world; this.mode = mode;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = true;
      const cur = this._layers(Math.max(0, this.vis.cur));
      const prev = this.vis.fade < 1 && this.vis.prev >= 0 ? this._bg.get(this.vis.prev) : null;
      const lift = prev ? this._lift() : { cur: 0, prev: 0 };
      g.save(); g.translate(0, lift.cur); this._drawBack(cur, 1); g.restore();
      if (prev) { g.save(); g.translate(0, lift.prev); this._drawBack(prev, 1); g.restore(); this._slab(lift.prev); }
      let sx = 0, sy = 0;
      if (this.shake > 0) { const a = this.shake * 24; sx = Math.sin(this.time * 70) * a; sy = Math.cos(this.time * 53) * a * 0.6; }
      const T = () => g.setTransform(this.k, 0, 0, this.k, this.ox + sx * this.k, this.oy + sy * this.k);
      T();
      if (w) {
        this._particles('back');
        if (prev) g.translate(0, lift.cur / this.k);
        this._critters(w);
        if (prev) g.translate(0, -lift.cur / this.k);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(cur.front, Math.round(sx * this.k), Math.round(sy * this.k) + lift.cur);
      if (prev) {
        g.drawImage(prev.front, 0, lift.prev);
        g.setTransform(this.k, 0, 0, this.k, this.ox, this.oy + lift.prev);   // the old moon keeps its crater fronts as it slides away
        const pn = HCM.Assets.SEASONS[this.vis.prev];
        for (const h of HCM.World.LAYOUTS[this.vis.prev]) this._img(pn + '_burrow_front', h.x - 85 * h.s, h.y - 45 * h.s, 170 * h.s, 90 * h.s);
      }
      T();
      if (w) { this._pad(w); this._ripples(); }
      if (w) {
        this._particles('front');
        this._buzzRings();
        this._fx();
        this._pip(w);
        if (mode !== 'title') { g.translate(0, this.hudDy()); this._hud(w); g.translate(0, -this.hudDy()); }
        this._flyers();
        this._banner();
        if (HCM.Game && HCM.Game.debugView) this._debug(w);
      }
      if (this.flash > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,250,215,' + (this.flash * 0.5).toFixed(3) + ')'; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    }

    _sprite(key, w, h) { return HCM.Assets.sprite(key, w, h); }
    _img(key, x, y, w, h) { const s = this._sprite(key, w, h); if (s) this.g.drawImage(s, x, y, w, h); return !!s; }

    _particles(layer) {
      const wx = this.weather; if (!wx) return;
      const g = this.g, night = true;
      for (const p of wx.particles) {
        if (p.layer !== layer || p.alpha <= 0.01) continue;
        const asp = P_ASPECT[p.sprite] || 1, w = p.size, h = p.size * asp;
        const q = w > 24 ? 4 : 1, s = this._sprite('p_' + p.sprite, Math.max(4, Math.round(w / q) * q), Math.max(4, Math.round(h / q) * q));   // 4 px steps keep the sprite cache small
        if (!s) continue;
        g.save(); g.globalAlpha = clamp(p.alpha * (p.sprite === 'glow' && p.y > 240 ? 0.45 : 1), 0, 1);
        g.translate(p.x, p.y);
        if (p.sprite === 'glow' || p.sprite === 'spore') {   // glowing dots and spores: a soft halo
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, w * (night ? 1.6 : 1.1));
          gr.addColorStop(0, night ? 'rgba(220,230,255,.5)' : 'rgba(255,246,210,.45)'); gr.addColorStop(1, 'rgba(255,246,210,0)');
          g.fillStyle = gr; g.fillRect(-w * 1.6, -w * 1.6, w * 3.2, w * 3.2);
        }
        if (p.rot) g.rotate(p.rot); if (p.flipX) g.scale(-1, 1);
        g.drawImage(s, -w / 2, -h / 2, w, h);
        g.restore();
      }
    }
    _ripples() {
      const wx = this.weather; if (!wx || !wx.ripples) return;
      const g = this.g, night = true;
      g.lineWidth = 2;
      for (const r of wx.ripples) {
        if (r.alpha <= 0.01) continue;
        g.strokeStyle = (night ? 'rgba(220,226,255,' : 'rgba(255,250,235,') + clamp(r.alpha, 0, 1).toFixed(3) + ')';
        g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, Math.PI * 2); g.stroke();
      }
    }
    /* Hum's hive pod: hovers with a slow bob, dips springily when she lands back on it */
    _pad(w) {
      if (this.mode === 'title') return;   // the title logo sits here; the icon above it is Hum's portrait
      const g = this.g, b = this.padBob, dip = Math.sin(b * Math.PI * 3) * b * 4, hover = Math.sin(this.time * 1.6) * 2.5;
      g.save(); g.translate(HOME.x, HOME.y + 4 + dip + hover);
      g.rotate(Math.sin(b * Math.PI * 4) * b * 0.03 + Math.sin(this.time * 1.1) * 0.012);
      this._img('lilypad', -88, -31, 176, 62);
      g.restore();
    }

    _critters(w) {
      const A = HCM.Assets, a = w.alpha || 0;
      const customC = A.custom.critter;
      this._held = [];
      for (const hole of w.holes) {
        this._critter(w, hole, a, customC);
        this._img(A.SEASONS[w.zone % 4] + '_burrow_front', hole.x - 85 * hole.s, hole.y - 45 * hole.s, 170 * hole.s, 90 * hole.s);
      }
      // 9-crater moons: a critter in front can hide the cupcake of the one behind it (same column). Re-draw the cupcakes
      // (and paws) of covered critters on top, clipped above their own crater lip, so a cupcake is never hidden.
      for (const q of this._held) {
        const hole = q.hole;
        if (!w.holes.some(o => o !== hole && o.y > hole.y + 20 && Math.abs(o.x - hole.x) < 120 * hole.s && o.critter && o.critter.h > 0.3)) continue;
        const g = this.g;
        g.save(); g.beginPath(); g.rect(hole.x - 120 * hole.s, q.fy - 80 * hole.s, 240 * hole.s, hole.y + 2 * hole.s - (q.fy - 80 * hole.s)); g.clip();
        this._cupcake(q);
        g.restore();
      }
    }
    _cupcake(q) {
      const g = this.g, s = q.s, ss = 62 * s, wig = Math.sin(this.time * 5 + q.id) * 0.07;
      if (q.gold) {   // golden cupcake: slowly turning white rays + a dark rim, a cue that does not rely on hue (yellow chick, colour-blind)
        g.save(); g.translate(q.fx, q.fy); g.rotate(this.time * 0.9);
        g.fillStyle = 'rgba(255,255,255,.75)';
        for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(-5 * s, 0); g.lineTo(0, -50 * s); g.lineTo(5 * s, 0); g.closePath(); g.fill(); }
        g.restore();
        g.strokeStyle = 'rgba(160,80,0,.85)'; g.lineWidth = 4 * s; g.beginPath(); g.arc(q.fx, q.fy, 33 * s, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2 * s; g.beginPath(); g.arc(q.fx, q.fy, 36 * s, 0, Math.PI * 2); g.stroke();
      }
      g.save(); g.translate(q.fx, q.fy); g.rotate(wig);
      this._img(q.gold ? 'firefly_gold' : 'firefly', -ss / 2, -ss / 2, ss, ss);
      g.restore();
      if (!q.custom) this._img(q.kind + '_paws', q.x0, q.y0, q.cw, q.ch);
    }
    _critter(w, hole, a, customC) {
      const g = this.g, A = HCM.Assets;
      const c = hole.critter; if (!c) return;
      const s = hole.s, h = lerp(c.hPrev == null ? c.h : c.hPrev, c.h, a);
      if (h <= 0.01) return;
      const bottom = hole.y + 25 * s + (1 - h) * 140 * s;
      const cw = 140 * s, ch = 150 * s, x0 = hole.x - cw / 2, y0 = bottom - ch;
      const sleepy = c.type === 'sleepy', gold = c.type === 'gold';
      const waiting = c.state === 'booped' && !(c.bounceAt >= 0);   // tapped, Hum still flying there

      let sqx = 1, sqy = 1;
      if (c.state === 'booped' && !waiting) { const t = Math.max(0, (c.t || 0) - (c.bounceAt || 0)), e = Math.exp(-t * 7) * Math.cos(t * 26); sqx = 1 + 0.1 * e; sqy = 1 - 0.1 * e; }
      else if (c.state === 'wow') { const t = c.t || 0; sqx = 1 + 0.05 * Math.sin(t * 40) * Math.exp(-t * 6); }
      else if (sleepy) { const br = Math.sin(this.time * 2.2 + c.id) * 0.015; sqx = 1 + br; sqy = 1 - br; }   // slow sleepy breathing
      g.save();
      g.beginPath(); g.rect(hole.x - 120 * s, hole.y - 260 * s, 240 * s, 264 * s); g.clip();
      g.translate(hole.x, bottom); g.scale(sqx, sqy); g.translate(-hole.x, -bottom);
      const face = c.state === 'booped' && !waiting ? 'happy' : c.state === 'wow' ? 'wow' : sleepy ? 'sleepy' : 'up';
      const fx = hole.x, fy = y0 + 94 * s;
      const holding = !sleepy && (c.state !== 'booped' || waiting) && c.state !== 'wow';
      if (holding) {   // the cupcake's sweet glow lights the critter from the front
        const pr = 0.5 + 0.5 * Math.sin(this.time * (gold ? 9 : 5) + c.id);
        const G = gold ? GOLDG : GLOW, R = (gold ? 96 : 80) * s;
        const gr = g.createRadialGradient(fx, fy, 6 * s, fx, fy, R);
        gr.addColorStop(0, G + (0.55 + pr * 0.25) + ')'); gr.addColorStop(0.45, G + (0.22 + pr * 0.1) + ')'); gr.addColorStop(1, G + '0)');
        g.fillStyle = gr; g.fillRect(fx - R, fy - R, R * 2, R * 2);
      }
      if (customC) {
        const [fw, fh] = A.fit('critter', 120 * s, 120 * s);
        if (sleepy) g.globalAlpha = 0.75;
        this._img('custom:critter', hole.x - fw / 2, bottom - 18 * s - fh, fw, fh);
        g.globalAlpha = 1;
      } else this._img(c.kind + '_' + face, x0, y0, cw, ch);
      if (holding) {
        const q = { hole, s, fx, fy, x0, y0, cw, ch, gold, kind: c.kind, id: c.id, custom: !!customC };
        this._cupcake(q);
        if (this._held && sqx === 1 && sqy === 1) this._held.push(q);
      }
      g.restore();
      if (sleepy && c.state !== 'wow' && h > 0.5) this._zzz(hole.x + 44 * s, y0 + 34 * s, s, c.id);
    }
    /* little "z" bubbles rising from a napping critter (drawn as strokes, no fonts) */
    _zzz(x, y, s, id) {
      const g = this.g;
      for (let i = 0; i < 3; i++) {
        const t = ((this.time * 0.6 + i / 3 + id * 0.17) % 1), sz = (7 + i * 2 + t * 4) * s;
        const zx = x + t * 30 * s + Math.sin(t * 6 + i) * 3 * s, zy = y - t * 26 * s;
        g.globalAlpha = Math.sin(t * Math.PI) * 0.95;
        g.lineWidth = 5 * s; g.strokeStyle = 'rgba(60,64,130,.85)'; g.lineJoin = 'round'; g.lineCap = 'round';
        const zp = () => { g.beginPath(); g.moveTo(zx - sz / 2, zy - sz / 2); g.lineTo(zx + sz / 2, zy - sz / 2); g.lineTo(zx - sz / 2, zy + sz / 2); g.lineTo(zx + sz / 2, zy + sz / 2); };
        zp(); g.stroke(); g.lineWidth = 2.6 * s; g.strokeStyle = '#ffffff'; zp(); g.stroke();
      }
      g.globalAlpha = 1;
    }

    /* Hum: one of four wingless body frames (160×140 art, anchor = bottom of the body (80,124), drawn 120×105 × scale),
     * banked by tilt and squashed on landing, with two wings (pip_wing, hinge (12,50)) flapping about body-local
     * hinges (72,46) back and (86,44) front from pip.flap. Flying adds a faint ghost wing at the other end of the beat. */
    _pip(w) {
      const g = this.g, z = w.pip, a = w.alpha || 0, A = HCM.Assets;
      const x = lerp(z.px, z.x, a), y = lerp(z.py, z.y, a);
      const st = z.state, S = (z.scale || 1) * (1 + this.growPulse * 0.06 * Math.sin(this.growPulse * Math.PI * 4)), sc = 0.75 * S;
      const air = st === 'hop' || st === 'return';
      // soft shadow on the ground under Hum when she is over the play band (depth cue)
      // a big Hum munching sits a little higher so the critter behind her stays visible (eased in and out)
      const liftTo = st === 'boop' && S > 1.25 ? -40 * (S - 1.2) : 0;
      this.humLift += (liftTo - this.humLift) * (1 - Math.exp(-(this._dt || 0.016) * 14));
      const ly = y + this.humLift;
      // title screen: the logo sits over the hive pod, so Hum fades in only as she flies away from home (the icon is the mascot there)
      const PA = this.mode === 'title' ? clamp((Math.hypot(x - HOME.x, y - HOME.y) - 50) / 90, 0, 1) : 1;
      if (PA <= 0.01) return;
      g.globalAlpha = PA;
      if (y > 200) { g.fillStyle = 'rgba(20,16,60,.16)'; g.beginPath(); g.ellipse(x, Math.min(520, y + 34), 34 * S, 8 * S, 0, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
      g.save();
      g.translate(x, ly);
      let sqx = 1, sqy = 1;
      const sq = z.squash || 0;
      if (sq > 0) { sqx = 1 + 0.16 * sq; sqy = 1 - 0.14 * sq; }
      else if (air) { const v = Math.hypot(z.vx || 0, z.vy || 0); const st2 = Math.min(0.08, v / 12000); sqx = 1 + st2; sqy = 1 - st2 * 0.6; }
      g.scale(sqx, sqy);
      g.translate(0, -44 * sc); g.rotate(z.tilt || 0);   // bank around her body centre
      if (st === 'dizzy') g.rotate(Math.sin(this.time * 18) * 0.12);
      if (z.face < 0) g.scale(-1, 1);
      g.translate(0, 44 * sc);
      const flap = z.flap != null ? z.flap : this.time * Math.PI * 2 * 10;
      // near the top of the stage (size 4–5 at home) the upstroke would leave the screen: shrink the beat and the wing a little
      const hingeY = y + this.humLift - 80 * sc, room = clamp((hingeY - 2) / (63 * S), 0.72, 1);
      const wing = (hx, hy, ph, alpha, back) => {
        const amp = (air ? 0.62 : 0.5) * room, an = -0.15 * room + amp * Math.sin(flap + ph);
        const ww = 60 * S * room, wh = 45 * S * room, px = (hx - 80) * sc, py = (hy - 124) * sc;
        const one = (ang, al) => {
          g.save(); g.translate(px, py); g.rotate(-ang); g.scale(-1, 1);   // mirrored: the tip points up and back
          g.globalAlpha = al * PA; this._img('pip_wing', -12 / 80 * ww, -50 / 60 * wh, ww, wh); g.restore();
        };
        if (air) one(-0.15 + amp * Math.sin(flap + ph + Math.PI), alpha * 0.28);   // motion-blur ghost
        one(an, alpha);
        g.globalAlpha = PA;
      };
      if (A.custom.hero) {
        const [fw, fh] = A.fit('hero', 96 * S, 96 * S);
        wing(64, 54, 0.4, 0.7); wing(96, 52, 0, 0.9);
        g.strokeStyle = HONEY; g.lineWidth = 6; g.beginPath(); g.arc(0, -fh / 2, Math.max(fw, fh) / 2 + 5, 0, Math.PI * 2); g.stroke();
        // procedural life: a gentle wobble while she flies
        const wob = air ? Math.sin(this.time * 14) * 0.05 : Math.sin(this.time * 3) * 0.03;
        g.save(); g.translate(0, -fh / 2); g.rotate(wob); g.translate(0, fh / 2);
        this._img('custom:hero', -fw / 2, -fh, fw, fh); g.restore();
      } else {
        const key = air ? 'pip_hop' : st === 'boop' ? 'pip_boop' : st === 'dizzy' ? 'pip_dizzy' : 'pip_idle';
        wing(72, 46, 0.45, 0.62, true);
        g.globalAlpha = PA;
        this._img(key, -80 * sc, -124 * sc, 120 * S, 105 * S);
        wing(86, 44, 0, 0.9);
      }
      g.restore();
      g.globalAlpha = 1;
      // munch: a little sparkle pops at Hum's mouth
      if (st === 'boop' && (z.t || 0) < 0.2) {
        const t = (z.t || 0) / 0.2, r = 8 + 22 * t;
        g.globalAlpha = 1 - t; this._img('p_sparkle', x + (z.face < 0 ? -40 : 40) * S - r / 2, y - 50 * S - r / 2, r, r); g.globalAlpha = 1;
      }
      if (st === 'dizzy') {   // little stars circling her head
        for (let i = 0; i < 3; i++) {
          const an = this.time * 5 + i * 2.1, cx = x + Math.cos(an) * 30 * S, cy = y - 90 * S + Math.sin(an) * 7;
          this._img('p_sparkle', cx - 9, cy - 9, 18, 18);
        }
      }
    }

    _buzzRings() {
      const g = this.g;
      for (const b of this.buzzRings) {
        const u = b.t / b.T, e = 1 - Math.pow(1 - u, 3), r = b.r * (0.25 + 0.75 * e);
        g.globalAlpha = (1 - u) * 0.9;
        const gr = g.createRadialGradient(b.x, b.y, r * 0.7, b.x, b.y, r);
        gr.addColorStop(0, 'rgba(255,214,70,0)'); gr.addColorStop(0.8, 'rgba(255,214,70,.35)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.62, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(70,40,0,.45)'; g.lineWidth = 8 * (1 - u) + 2;   // dark under-stroke: readable on the pale comet / meadow ground
        g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.62, 0, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#ffe27a'; g.lineWidth = 4 * (1 - u) + 1;
        g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.62, 0, 0, Math.PI * 2); g.stroke();
        // wing-whoosh arcs spinning outward
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const an = i * Math.PI / 3 + u * 2.2, rr = r * 0.82;
          g.beginPath(); g.ellipse(b.x, b.y, rr, rr * 0.62, 0, an, an + 0.42); g.stroke();
        }
        g.lineCap = 'butt';
      }
      g.globalAlpha = 1;
    }

    _fx() {
      const g = this.g;
      for (const r of this.rings) {
        const t = r.t / r.max;
        g.strokeStyle = r.col; g.globalAlpha = 1 - t; g.lineWidth = (r.small ? 3 : 6) * (1 - t) + 1;
        g.beginPath(); g.arc(r.x, r.y, (r.small ? 14 : 26) + t * (r.small ? 22 : 60), 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      for (const t of this.texts) {
        const life = t.life || (t.big ? 1.3 : 0.9), p = t.t / life;
        const y = t.y - (t.big ? 10 : 46) * Math.min(1, p * 1.6);
        const pop = t.t < 0.12 ? 0.6 + 0.4 * (t.t / 0.12) * 1.15 : 1;
        g.globalAlpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
        g.font = '900 ' + Math.round(t.size * pop) + 'px "Baloo 2", "Trebuchet MS", system-ui, sans-serif';
        g.lineWidth = 7; g.strokeStyle = 'rgba(50,32,40,.78)'; g.strokeText(t.text, t.x, y);
        g.fillStyle = t.col; g.fillText(t.text, t.x, y);
        if (t.sub) { const tw = g.measureText(t.text).width; g.font = '900 20px system-ui, sans-serif'; g.lineWidth = 5; g.strokeText(t.sub, t.x + tw / 2 + 16, y - 16); g.fillStyle = '#fff6c8'; g.fillText(t.sub, t.x + tw / 2 + 16, y - 16); }
      }
      g.globalAlpha = 1;
    }

    _flyers() {
      const g = this.g;
      // sweet stars flying into the honey pot: an exact parabola, spinning
      for (const f of this.flyers) {
        const t = Math.min(f.t, f.T), u = t / f.T;
        const x = f.x0 + f.vx * t, y = f.y0 + f.vy * t + 0.5 * f.g * t * t, s = lerp(34, 20, u);
        const G = f.gold ? GOLDG : 'rgba(255,236,150,';
        const gr = g.createRadialGradient(x, y, 0, x, y, s * 1.2);
        gr.addColorStop(0, G + '0.5)'); gr.addColorStop(1, G + '0)');
        g.fillStyle = gr; g.fillRect(x - s * 1.2, y - s * 1.2, s * 2.4, s * 2.4);
        g.save(); g.translate(x, y); g.rotate(f.t * f.spin);
        this._img('p_sparkle', -s / 2, -s / 2, s, s);
        g.restore();
      }
    }

    _pill(x, y, w, h) {
      const g = this.g, r = h / 2;
      g.fillStyle = ZONE_INFO[Math.max(0, this.vis.cur)].pill; g.beginPath();
      g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.stroke();
    }
    _hud(w) {
      const g = this.g;
      // score (top-left)
      this._pill(14, 12, 172, 48);
      g.textAlign = 'left'; g.textBaseline = 'middle';
      const sp = 1 + this.scorePulse * 0.12;
      g.save(); g.translate(30, 37); g.scale(sp, sp);
      g.font = '900 30px "Baloo 2", "Trebuchet MS", system-ui, sans-serif'; g.fillStyle = '#fff'; g.fillText(String(w.score), 0, 0);
      g.restore();
      // hearts
      const n = w.maxLeaves || 5, lp = this.leafPulse;
      for (let i = 0; i < n; i++) {
        const full = i < w.leaves, s = 30 + (full && i === w.leaves - 1 && lp > 0 ? lp * 10 : 0);
        const x = 200 + i * 33, y = 36;
        if (!full && i >= Math.max(3, w.leaves + (lp < 0 ? 1 : 0))) continue;
        let dx = 0; if (lp < 0 && i === w.leaves) dx = Math.sin(this.time * 60) * 4 * -lp;
        this._img(full ? 'leaf' : 'leaf_empty', x - s / 2 + dx + 15, y - s / 2, s, s);
      }
      // honey pot: the ring shows how full this moon's goal is
      const J = this.jar || JAR, cx = J.x, cy = J.y, R = 28 + this.jarPulse * 4;
      const prog = clamp((w.levelBoops || 0) / (w.levelGoal || 15), 0, 1);
      g.fillStyle = ZONE_INFO[Math.max(0, this.vis.cur)].pill; g.beginPath(); g.arc(cx, cy, R + 3, 0, Math.PI * 2); g.fill();
      if (this.jarPulse > 0) {
        const gr = g.createRadialGradient(cx, cy, 2, cx, cy, R + 14);
        gr.addColorStop(0, 'rgba(255,214,70,' + (this.jarPulse * 0.5).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,214,70,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R + 14, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, R - 2, 0, Math.PI * 2); g.stroke();
      if (prog > 0) { g.strokeStyle = HONEY; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, R - 2, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); g.stroke(); g.lineCap = 'butt'; }
      const js = 44 * (1 + this.jarPulse * 0.12), wig = this.jarPulse * Math.sin(this.time * 30) * 0.12;
      g.save(); g.translate(cx, cy + 1); g.rotate(wig); this._img('jar', -js / 2, -js / 2, js, js); g.restore();
      this._growth(w);
    }

    /* growth meter: five honeycomb cells (filled = sizes reached, the next one fills from the bottom) + "×N" */
    _growth(w) {
      const g = this.g, z = w.pip || {}, size = z.size || 1, ge = w.growEvery || (HCM.World.CONFIG && HCM.World.CONFIG.GROW_EVERY) || 5;
      const part = size >= 5 ? 0 : clamp((z.grow || 0) / ge, 0, 1), p = this.growPulse;
      const X = (this.growX == null ? 676 : this.growX) - 676, Y = (this.growY == null ? 14 : this.growY) - 14;
      g.save(); g.translate(X, Y);
      this._pill(676, 14, 152, 48);
      const hex = (cx, cy, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const an = Math.PI / 6 + i * Math.PI / 3; g.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); } g.closePath(); };
      for (let i = 0; i < 5; i++) {
        const cx = 696 + i * 21, cy = 38 + (i % 2 ? 3 : -3), r = 10.5 * (i === size - 1 ? 1 + p * 0.35 : 1);
        hex(cx, cy, r); g.fillStyle = 'rgba(255,255,255,.14)'; g.fill();
        if (i < size) { g.fillStyle = HONEY; g.fill(); }
        else if (i === size && part > 0) { g.save(); hex(cx, cy, r); g.clip(); g.fillStyle = 'rgba(255,201,40,.75)'; g.fillRect(cx - r, cy + r - 2 * r * part, 2 * r, 2 * r * part); g.restore(); }
        hex(cx, cy, r); g.strokeStyle = i < size ? '#b27a12' : 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.stroke();
      }
      g.textAlign = 'right'; g.textBaseline = 'middle';
      const ts = 1 + p * 0.3;
      g.save(); g.translate(818, 38); g.scale(ts, ts);
      g.font = '900 24px "Baloo 2", "Trebuchet MS", system-ui, sans-serif'; g.fillStyle = size > 1 ? '#ffe27a' : '#fff'; g.fillText('×' + size, 0, 1);
      g.restore();
      g.restore();
    }

    /* moon sign: a starry night-blue card with "Moon N" above the moon's name */
    _banner() {
      const b = this.banner; if (!b) return;
      const g = this.g, t = b.t;
      const a = t < 0.3 ? t / 0.3 : t > 0.95 ? Math.max(0, 1 - (t - 0.95) / 0.4) : 1;
      if (a <= 0) return;
      const y = this._bottomY(30) + (t < 0.3 ? (1 - t / 0.3) * 16 : 0);   // low, under the critters' faces (only crater lips behind it)
      g.globalAlpha = a;
      g.font = '900 28px "Baloo 2", "Trebuchet MS", system-ui, sans-serif';
      const tw = Math.max(240, g.measureText(b.text).width + 20), x0 = 480 - tw / 2, h = 58, r = 18;
      g.fillStyle = 'rgba(10,8,40,.3)'; g.beginPath(); g.roundRect ? g.roundRect(x0 + 4, y - h / 2 + 6, tw, h, r) : g.rect(x0 + 4, y - h / 2 + 6, tw, h); g.fill();
      g.fillStyle = 'rgba(32,30,92,.94)'; g.strokeStyle = '#ffe27a'; g.lineWidth = 3;
      g.beginPath(); g.roundRect ? g.roundRect(x0, y - h / 2, tw, h, r) : g.rect(x0, y - h / 2, tw, h); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.8)';
      for (let i = 0; i < 9; i++) { const sx = x0 + 14 + ((i * 97) % (tw - 28)), sy = y - h / 2 + 10 + ((i * 41) % (h - 20)); g.fillRect(sx, sy, 2, 2); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 15px "Baloo 2", "Trebuchet MS", system-ui, sans-serif'; g.fillStyle = '#ffe27a';
      g.fillText(b.sub, 480, y - 14);
      g.font = '900 28px "Baloo 2", "Trebuchet MS", system-ui, sans-serif'; g.fillStyle = '#ffffff';
      g.fillText(b.text, 480, y + 9);
      g.globalAlpha = 1;
    }

    _debug(w) {
      const g = this.g;
      g.lineWidth = 2;
      w.holes.forEach((h, i) => {
        g.strokeStyle = 'rgba(255,0,255,.8)'; g.beginPath(); g.arc(h.x, h.y - 45 * h.s, 88 * h.s, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#f0f'; g.font = '700 16px monospace'; g.fillText(String(i + 1), h.x, h.y - 45 * h.s);
      });
    }
  }
  Renderer.ZONE_INFO = ZONE_INFO;
  HCM.Renderer = Renderer;
})(window.HCM = window.HCM || {});
