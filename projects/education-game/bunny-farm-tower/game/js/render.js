/* BT.Render (Momo's Farm Tower) — draws the farm on one canvas: the sky gradient of the time of day (weather.ambient), the
 * sun on its arc, the moon and twinkling stars at night, mood-tinted clouds, the far / mid / ground farm layers (crossfaded
 * with the weather's fade) with the windmill sails turning on the mid-layer hub, a night veil on the SCENERY only (never on
 * crates, Momo or the speech bubble) and warm window glow; the round: the hay bale with the wobbly crate tower
 * (BT.World.blockPose), the golden carrot on its little cloud, sunflowers, Momo (offset by World.momoJump() for the super
 * hop), the BARN HOIST (beam, trolley, rope, hook and the swinging crate), the choice crates (BT.BlockArt), hay-dust puffs,
 * the robin, hens pecking at the finale, the ghost-hand hint, weather particles and juice. Logical coordinates (short side
 * 720) × render scale `rs` = device pixels. No camera. Missing art or missing world fields are skipped (defensive). */
(function (BT) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const PETALC = ['#F7C6D0', '#FFE3A3', '#F9D2B5', '#E6D3F2', '#FFF3D6', '#CDE8C4'];   // soft petal confetti (never an answer colour)
  const MOODS = ['morning', 'noon', 'sunset', 'night'];
  // flat fills under / between the tiled layers (in case a tile is missing or the screen is taller than the art)
  // (values from docs/art/ENV_NOTES.md — the layer art bakes each time of day)
  const FARFILL = { morning: '#C5D2AC', noon: '#B7D1AE', sunset: '#C9C798', night: '#6B7697' };
  const GROUNDFILL = { morning: '#C2D5A1', noon: '#B9D39A', sunset: '#C5C993', night: '#7F8AA3' };
  // mood washes for sprites that are NOT baked per mood: [colour, strength]; clouds get their own (+ alpha at night)
  const SPRITE_WASH = { morning: null, noon: null, sunset: ['#F2A878', 0.15], night: ['#262A64', 0.4] };
  const CLOUD_WASH = { morning: ['#FFE3D2', 0.35], noon: null, sunset: ['#FFC2A2', 0.45], night: ['#5A6496', 0.7] };
  const MOMO = { w: 300, h: 400, ax: 150, ay: 392 };
  /* Windmill hub on the mid layer, in mid_*.svg viewBox units (0 0 1200 380). The env artist records it in
   * docs/art/ENV_NOTES.md; BT.Render.WINDMILL can be overridden at runtime. sails = drawn diameter in viewBox units. */
  const WINDMILL = { x: 330, y: 104, sails: 220 };   // ENV_NOTES: hub {x: 330, y: 104}; sails.svg 220×220 at the mid tile's scale
  /* Barn / farmhouse windows on the mid layer (viewBox units) for the warm sunset/night glow; filled from ENV_NOTES. */
  const WINDOWS = [];
  const HOOK_H = 0.73;   // BlockArt.drawHook reaches ≈ 72 px at s = 1 (LH 99): rope end → crate top (fallback geometry only)
  const TROLLEY = { w: 80, h: 60, ropeX: 40, ropeY: 52 };   // env/trolley.svg, drawn 1:1 (world: rope top = beam.y + 34)
  const ip = (o, k, a) => { const p = o['_p' + k]; return p == null ? o[k] : p + (o[k] - p) * a; };
  const BA = () => BT.BlockArt;
  const imgOf = name => (BT.Assets && BT.Assets.images ? BT.Assets.images[name] || null : null);
  const PAL = c => (BT.PALETTE && BT.PALETTE[c]) || { base: c || '#ccc', dark: '#555', light: '#eee' };

  function roundRect(g, x, y, w, h, r) {
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  }
  function fitText(g, text, maxW, px, weight) {
    let f = px;
    g.font = `${weight || 900} ${f}px ${FONT}`;
    const w = g.measureText(text).width;
    if (w > maxW) { f = Math.max(8, f * maxW / w); g.font = `${weight || 900} ${f}px ${FONT}`; }
    return f;
  }
  function outlinedText(g, text, x, y, px, fill, stroke, maxW) {
    fitText(g, text, maxW || 9999, px);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (stroke) { g.lineWidth = Math.max(3, px * 0.16); g.strokeStyle = stroke; g.strokeText(text, x, y); }
    g.fillStyle = fill; g.fillText(text, x, y);
  }
  function hash(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._blinkT = 2; this._blink = 0; this._fwT = 0; this._momoDx = 0; this._talkT = 0;
      this._sailA = 0; this._hoistIdle = null;
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      BT.Assets.dropExact();
    }
    prewarm(layout, level) {   // rasterise the big tiles of a time of day ahead of time (no hitch at the crossfade)
      const m = MOODS[clamp(level | 0, 0, 3)];
      for (const l of ['far', 'mid', 'ground']) { const d = this._layerDims(l); BT.Assets.exact(l + '_' + m, Math.round(d.w * this.rs), Math.round(d.h * this.rs)); }
      void layout;
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, dt = o.dt || 0;
      this.lang = o.lang || 'en';
      this.time += dt;
      this._dt = dt;
      this._speaking = !!o.speaking;
      const a = world.alpha == null ? 1 : world.alpha;
      this._alpha = a;
      this._L = (world.layout && world.layout.tower) ? world.layout : this._fallbackLayout();
      const amb = (weather && weather.ambient) || {};
      this._amb = amb;
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1;
      this._backdrop(weather || {}, amb);
      this._particles(weather && weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) { if (!this._wasDone) this.fx = this.fx.filter(f => f.k !== 'hen'); this._doneScene(world, o, amb); }
      else this._game(world, o, a);
      this._wasDone = !!o.done;
      this._particles(weather && weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }
    _fallbackLayout() {
      const W = this.W, H = this.H, portrait = H > W, groundY = H - (portrait ? 40 : 28), S = 124, LW = 139, LH = 99;
      const tx = portrait ? 0.58 * W : Math.max(0.42 * W, 400), baseTop = portrait ? groundY - LH - 150 : groundY - 96;
      return { W, H, portrait, ins: { top: 0, right: 0, bottom: 0, left: 0 }, groundY, S, LW, LH, tower: { x: tx, baseTop, baseW: LW + 60 },
        goalY: baseTop - 3 * LH - 8, momo: { x: portrait ? 110 : 120, y: portrait ? baseTop + 70 : groundY - 4, h: portrait ? 300 : 330 }, slots: [] };
    }
    _moodOf(amb) {
      if (amb.mood && MOODS.includes(amb.mood)) return amb.mood;
      if (amb.env && MOODS.includes(amb.env)) return amb.env;
      if (amb.moodIndex != null) return MOODS[clamp(amb.moodIndex | 0, 0, 3)];
      return 'morning';
    }

    /* ---------- backdrop ---------- */
    _layerDims(l) {   // bottom-anchored tiles, ×1.36 in portrait so the farm fills the tall screen
      const W = this.W, H = this.H, portrait = H > W, k = portrait ? 1.36 : 1;
      const vh = l === 'far' ? 420 : l === 'mid' ? 380 : 260;
      const bottom = l === 'far' ? (portrait ? 0.72 : 0.76) : l === 'mid' ? (portrait ? 0.80 : 0.86) : 1.0;
      return { w: 1200 * k, h: vh * k, k, bottom: bottom * H + (l === 'ground' ? 2 : 0) };
    }
    _tileX0(tw) { const left = this.W * this.rs / 2 - tw / 2; return Math.round(((left % tw) + tw) % tw - tw); }   // device px: a tile centred on W/2 (ENV_NOTES)
    _layer(l, from, to, mix) {
      const g = this.g, d = this._layerDims(l), W = this.W;
      const one = (m, al) => {
        if (al <= 0.01) return false;
        const tile = BT.Assets.exact(l + '_' + m, Math.round(d.w * this.rs), Math.round(d.h * this.rs));
        if (!tile) return false;
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = al;
        const y = Math.round((d.bottom - d.h) * this.rs), tw = tile.width, x0 = this._tileX0(tw);
        for (let x = x0; x < W * this.rs; x += tw) g.drawImage(tile, x, y);
        g.restore();
        return true;
      };
      if (from && from !== to && mix < 1) { const ok = one(from, 1); const ok2 = one(to, mix); return ok || ok2; }
      return one(to, 1);
    }
    _backdrop(weather, amb) {
      const g = this.g, W = this.W, H = this.H, portrait = H > W;
      const to = (amb.env && MOODS.includes(amb.env)) ? amb.env : this._moodOf(amb);
      const from = (amb.envFrom && MOODS.includes(amb.envFrom)) ? amb.envFrom : to, mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1);
      this._from = from; this._to = to; this._mix = mix;
      const farD = this._layerDims('far'), midD = this._layerDims('mid');
      // the sky: a vertical gradient down to the hills
      const sky = g.createLinearGradient(0, 0, 0, farD.bottom);
      sky.addColorStop(0, amb.skyTop || '#AEDCF2');
      if (amb.skyMid) sky.addColorStop(0.55, amb.skyMid);
      sky.addColorStop(1, amb.skyBottom || '#FCE9D2');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      const ins = this._L.ins || {};
      this._stars(clamp(amb.stars || 0, 0, 1), farD);
      this._particles(weather.particles, 'sky');
      // the sun on its arc (sunX / sunY are 0..1 of the screen), the moon at night
      const sunA = clamp(amb.sun || 0, 0, 1);
      if (sunA > 0.01) {
        const sz = portrait ? 250 : 236;
        const sx = W * (amb.sunX == null ? 0.2 : amb.sunX), sy = Math.max((ins.top || 0) + (portrait ? 110 : 140), this._skyTop(portrait, sz * 0.3), H * (amb.sunY == null ? 0.2 : amb.sunY));   // clear of the HUD + bubble
        const sunsetW = this._moodW('sunset', from, to, mix);   // a warmer, oranger sun low at sunset (ambient.sunTint)
        if (BT.Assets.has('sun')) this._washed('sun', amb.sunTint && sunsetW > 0.02 ? [amb.sunTint, 0.35 * sunsetW] : null, sx, sy, sz, this.time * 0.04, sunA);
        else { g.save(); g.globalAlpha = sunA; g.fillStyle = '#FFE9A8'; g.beginPath(); g.arc(sx, sy, sz * 0.28, 0, TAU); g.fill(); g.restore(); }
      }
      const moonA = clamp(amb.moon || 0, 0, 1);
      if (moonA > 0.01) {
        const ms = portrait ? 170 : 156, bob = Math.sin(this.time * 0.5) * 3;
        const mx = W * (amb.moonX == null ? 0.8 : amb.moonX), my = Math.max((ins.top || 0) + (portrait ? 110 : 150), this._skyTop(portrait, ms * 0.38), H * (amb.moonY == null ? 0.14 : amb.moonY));
        // a soft halo behind the friendly crescent
        const rg = g.createRadialGradient(mx, my + bob, 0, mx, my + bob, ms * 0.9);
        rg.addColorStop(0, `rgba(255,246,210,${0.28 * moonA})`); rg.addColorStop(1, 'rgba(255,246,210,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(mx, my + bob, ms * 0.9, 0, TAU); g.fill();
        if (BT.Assets.has('moon')) this._sprite('moon', mx, my + bob, ms, Math.sin(this.time * 0.3) * 0.05, moonA);
        else { g.save(); g.globalAlpha = moonA; g.fillStyle = '#FFF3C4'; g.beginPath(); g.arc(mx, my, ms * 0.3, 0, TAU); g.fill(); g.restore(); }
      }
      // clouds, washed per time of day (ENV_NOTES); dimmer at night
      const cw = this._wash(CLOUD_WASH, from, to, mix), nightW = this._moodW('night', from, to, mix);
      for (const c of weather.clouds || []) {
        const al = c.alpha == null ? 1 : c.alpha;
        if (!(al > 0.01)) continue;
        let nm = c.sprite || ('cloud_' + (c.kind || 'a'));
        if (!BT.Assets.has(nm)) nm = 'cloud_a';
        const size = 320 * (c.scale || c.s || 1) * (portrait ? 1.15 : 1);
        this._washed(nm, cw, c.x, c.y, size, 0, clamp(al, 0, 1) * 0.92 * (1 - 0.45 * nightW));
      }
      this._sw = this._wash(SPRITE_WASH, from, to, mix);   // for the beam, trolley, sails and hay bale
      // the farm: far hills → mid (barn, windmill + its turning sails) → ground
      if (!this._layer('far', from, to, mix)) { g.fillStyle = FARFILL[to]; g.beginPath(); g.ellipse(W * 0.3, farD.bottom, W * 0.6, 120, 0, Math.PI, 0); g.ellipse(W * 0.85, farD.bottom, W * 0.5, 90, 0, Math.PI, 0); g.fill(); }
      g.fillStyle = FARFILL[to] || '#C5D2AC'; g.fillRect(0, farD.bottom - 1, W, H - farD.bottom + 1);
      if (!this._layer('mid', from, to, mix)) { g.fillStyle = GROUNDFILL[to]; g.fillRect(0, midD.bottom - 60, W, 60); }
      this._sails(midD, amb);
      g.fillStyle = GROUNDFILL[to] || '#B9D39A'; g.fillRect(0, midD.bottom - 2, W, H - midD.bottom + 2);
      this._layer('ground', from, to, mix);
      // the time-of-day veil: on the SCENERY only (it is drawn before the crates, Momo and the DOM bubble). The layer art
      // bakes each time of day (ENV_NOTES), so the weather's tint/dark is softened and capped at 0.12 here.
      const farTop = farD.bottom - farD.h;
      const veil = (r, gg, b, al) => {
        if (!(al > 0.004)) return;
        const gr = g.createLinearGradient(0, farTop + farD.h * 0.25, 0, farD.bottom);
        gr.addColorStop(0, `rgba(${r},${gg},${b},${al * 0.35})`); gr.addColorStop(1, `rgba(${r},${gg},${b},${al})`);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      };
      const dark = clamp((amb.dark != null ? amb.dark : (amb.darkness || 0)) * 0.4, 0, 0.12);
      const tint = typeof amb.tint === 'string' ? (amb.tint.match(/[\d.]+/g) || []).map(Number) : amb.tint;
      if (tint && tint.length >= 4) veil(tint[0], tint[1], tint[2], clamp(tint[3] * 0.4, 0, 0.12));
      if (dark > 0.004) veil(18, 26, 64, dark);
      this._windowGlow(midD, clamp(amb.windowGlow || 0, 0, 1));
    }
    _moodW(m, from, to, mix) { return (to === m ? mix : 0) + (from === m ? 1 - mix : 0); }
    /* The dominant wash of the crossfade: [colour, strength] or null. */
    _wash(table, from, to, mix) {
      const a = table[from], b = table[to];
      if (from === to || mix >= 0.999) return b ? [b[0], b[1]] : null;
      if (a && b && a[0] === b[0]) return [b[0], lerp(a[1], b[1], mix)];
      if (mix >= 0.5) return b ? [b[0], b[1] * mix] : (a ? [a[0], a[1] * (1 - mix)] : null);
      return a ? [a[0], a[1] * (1 - mix)] : (b ? [b[0], b[1] * mix] : null);
    }
    _washed(name, wash, x, y, size, rot, alpha) {   // a centred sprite with the mood wash
      if (!wash || !(wash[1] > 0.01) || !BT.Assets.shade) { this._sprite(name, x, y, size, rot, alpha); return; }
      const spr = BT.Assets.shade(name, wash[0], wash[1], size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); if (alpha != null && alpha < 1) g.globalAlpha *= alpha; g.translate(x, y); if (rot) g.rotate(rot); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _imgWashed(name, wash, x, y, w, h, maxA) {   // a box-placed sprite with the mood wash (strength capped by maxA)
      if (!wash || !(wash[1] > 0.01) || !BT.Assets.shade) { this._img(name, x, y, w, h); return; }
      const spr = BT.Assets.shade(name, wash[0], Math.min(wash[1], maxA == null ? 1 : maxA), Math.max(w, h) * this.rs * 1.5);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _stars(a, farD) {   // twinkling stars (night): deterministic positions above the hills, behind everything else
      if (!(a > 0.01)) return;
      const g = this.g, W = this.W, maxY = farD.bottom - farD.h * 0.45, n = this.H > W ? 46 : 54;
      g.save();
      for (let i = 0; i < n; i++) {
        const x = hash(i) * W, y = 8 + hash(i + 99) * Math.max(60, maxY - 8);
        const tw = 0.55 + 0.45 * Math.sin(this.time * (1.2 + hash(i + 7) * 2.2) + i * 1.7);
        const r = 1.2 + hash(i + 3) * 1.8;
        g.globalAlpha = a * tw;
        g.fillStyle = i % 7 === 0 ? '#FFF1B8' : '#FFFFFF';
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        if (i % 9 === 0) {   // a few sparkly cross stars
          g.strokeStyle = '#FFF8D8'; g.lineWidth = 1.2; g.beginPath();
          g.moveTo(x - r * 3.2, y); g.lineTo(x + r * 3.2, y); g.moveTo(x, y - r * 3.2); g.lineTo(x, y + r * 3.2); g.stroke();
        }
      }
      g.restore();
    }
    _sails(midD, amb) {   // windmill sails turning on the mid-layer hub (one per visible mid tile); faster in the breeze
      const wm = (BT.Renderer && BT.Renderer.WINDMILL) || WINDMILL;
      this._sailA += (this._dt || 0) * (0.4 + clamp(Math.abs(amb.wind || 0), 0, 1) * 2.2 + clamp(amb.gust || 0, 0, 1) * 1.2);
      if (!BT.Assets.has('windmill_sails')) return;
      const k = midD.k, top = midD.bottom - midD.h, size = (wm.sails || 220) * k;
      const twd = Math.round(midD.w * this.rs), x0 = this._tileX0(twd) / this.rs, tw = twd / this.rs;
      const wash = this._wash(SPRITE_WASH, this._from || 'noon', this._to || 'noon', this._mix == null ? 1 : this._mix);
      for (let x = x0; x < this.W + tw; x += tw) {
        const hx = x + wm.x * k, hy = top + wm.y * k;
        if (hx < -size || hx > this.W + size) continue;
        this._washed('windmill_sails', wash, hx, hy, size, this._sailA, 1);
      }
    }
    _windowGlow(midD, a) {   // warm lit windows of the barn / farmhouse (sunset + night), drawn over the veil
      const list = (BT.Renderer && BT.Renderer.WINDOWS) || WINDOWS;
      if (!(a > 0.01) || !list.length) return;
      const g = this.g, k = midD.k, top = midD.bottom - midD.h;
      const twd = Math.round(midD.w * this.rs), x0 = this._tileX0(twd) / this.rs, tw = twd / this.rs;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let x = x0; x < this.W + tw; x += tw) {
        for (let i = 0; i < list.length; i++) {
          const w = list[i], cx = x + w.x * k, cy = top + w.y * k, r = (w.r || 22) * k * (1 + 0.06 * Math.sin(this.time * 2 + i));
          if (cx < -r || cx > this.W + r) continue;
          const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
          rg.addColorStop(0, `rgba(255,217,138,${0.55 * a})`); rg.addColorStop(1, 'rgba(255,217,138,0)');
          g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
        }
      }
      g.restore();
    }

    /** Visual QA P2-2: in portrait the sun / moon disc (radius r) stays below the HUD pills and the speech bubble. */
    _skyTop(portrait, r) {
      const L = this._L; if (!portrait || !L) return 0;
      const hb = L.hud ? L.hud.y + L.hud.h : 0, bb = L.bubble && L.bubble.w > 0 ? L.bubble.y + L.bubble.h : 0;
      return Math.max(hb, bb) + r + 8;
    }

    /* ---------- the round ---------- */
    _dims() { const L = this._L, S = L.S || 124; return { S, LW: L.LW || Math.round(1.12 * S), LH: L.LH || Math.round(0.8 * S) }; }
    _game(w, o, a) {
      const g = this.g, L = this._L, D = this._dims(), T = w.tower || { x: L.tower.x, baseTop: L.tower.baseTop, blocks: [] };
      const order = w.drawOrder ? w.drawOrder() : (w.pieces || []);
      this._beam(w, D);
      // visual QA P1-1: the rope, trolley and hook are drawn BEHIND the cloud and the golden carrot (and the tower), so a rope
      // passing the goal reads as depth, never as a skewer through the carrot; the hooked crate itself is drawn late (z 4)
      this._hoist(w, a, D, order);
      this._stand(T.x, T.baseTop, (L.tower && L.tower.baseW) || D.LW + 60);   // the big round hay bale
      this._cloud(w, a);
      // low wooden pallets under the second row of crates
      const used = new Set((w.pieces || []).filter(p => p.state !== 'gone' && p.state !== 'out' && p.row === 1).map(p => p.slot));
      if (BA() && BA().drawPlate) for (let si = 0; si < (L.slots || []).length; si++) { const sl = L.slots[si]; if (sl.row !== 1 || !used.has(si)) continue; g.save(); g.translate(sl.x, sl.y + D.LH / 2); try { BA().drawPlate(g, D.LW * 1.25, D.LH * 0.3); } catch (e) { /* skip */ } g.restore(); }
      const jumping = this._jump(w);
      if (!jumping) this._momo(w, o);
      this._hens(this._dt || 0);          // visual QA P2-3: the finale hens walk BEHIND the crates
      for (const p of order) if ((p.z || 0) <= 3 && !this._hoisted(w, p)) this._piece(w, p, a, D);
      this._tower(w, a, D);
      this._flowers(w, a, D);
      if (jumping) this._momo(w, o);     // the super hop: Momo leaps in front of the tower's side
      this._carrot(w, a);
      this._robin(w.bird, a);
      for (const p of order) if ((p.z || 0) > 3 && !this._hoisted(w, p)) this._piece(w, p, a, D);
      this._hintHand(w.hintHand, w, D);
    }
    _shadow(x, y, w, al) {
      const g = this.g; g.fillStyle = `rgba(80,60,30,${0.2 * (al == null ? 1 : al)})`; g.beginPath(); g.ellipse(x, y, w / 2, Math.max(4, w * 0.09), 0, 0, TAU); g.fill();
    }
    _stand(x, top, baseW) {
      const ks = baseW / 220, w = 260 * ks, h = 120 * ks;
      this._shadow(x, top + (116 - 18) * ks, w * 0.8, 1);
      if (BT.Assets.has('rock')) this._imgWashed('rock', this._sw, x - 130 * ks, top - 18 * ks, w, h, 0.2);   // night wash ≤ 0.2: the tower base still reads
      else {
        const g = this.g; g.fillStyle = '#E8CF8A'; g.strokeStyle = '#C9A85E'; g.lineWidth = 4;
        g.beginPath(); roundRect(g, x - baseW / 2, top, baseW, 90 * ks, 40 * ks); g.fill(); g.stroke();
      }
    }
    _block(block, x, y, rot, sx, sy, D, opt, alpha) {
      const g = this.g;
      if (alpha != null && alpha <= 0.01) return;
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(sx || 1, sy || 1);
      if (alpha != null && alpha < 1) g.globalAlpha *= alpha;
      if (BA()) { try { BA().drawBlock(g, block, D.LW, D.LH, Object.assign({ dpr: this.rs, img: imgOf, t: this.time }, opt || {})); } catch (e) { this._placeholderBlock(g, block, D); } }
      else this._placeholderBlock(g, block, D);
      g.restore();
    }
    _placeholderBlock(g, b, D) {
      const c = PAL(b.color || 'yellow'); g.fillStyle = b.kind === 'color' ? c.base : '#EDCB92'; g.strokeStyle = '#A8763E'; g.lineWidth = 4;
      g.beginPath(); roundRect(g, -D.LW / 2, -D.LH / 2, D.LW, D.LH, D.LH * 0.16); g.fill(); g.stroke();
    }
    _piece(w, p, a, D) {
      if (p.state === 'gone') return;
      const x = ip(p, 'x', a), y = ip(p, 'y', a), rot = ip(p, 'rot', a) || 0, sc = p.scale || 1, al = p.alpha == null ? 1 : p.alpha;
      if (al <= 0.01) return;
      const small = p.block && p.block.size === 'small' ? 0.72 : 1;
      const bw = (p.bw || D.LW) * sc, bh = (p.bh || D.LH) * sc;
      const L = this._L, gy = (p.homeY != null ? p.homeY + (p.bh || D.LH) / 2 + 2 : L.groundY - 6);
      const lift = clamp((gy - (y + bh / 2)) / 260, 0, 1);
      if (p.state !== 'fall' || lift < 0.98) this._shadow(x, gy, bw * small * (0.95 - 0.45 * lift), al * (1 - 0.6 * lift) * 1.6);
      // a soft dark halo so pale crates (yellow, natural pine) pop on the sage grass
      const halo = !(p.glow > 0.01);
      if (halo) { this.g.save(); this.g.shadowColor = 'rgba(70,45,10,0.5)'; this.g.shadowBlur = 5 * this.rs; this.g.shadowOffsetY = 1.5 * this.rs; }
      this._block(p.block, x, y, rot, p.sx, p.sy, { S: D.S, LW: D.LW * sc, LH: D.LH * sc }, { glow: p.glow || 0, lift: p.state === 'drag' || p.state === 'lift' ? 1 : 0, id: p.block && p.block.id != null ? p.block.id : p.id }, al);
      if (halo) this.g.restore();
    }

    /* ---------- the barn hoist ---------- */
    _beamGeo(w) {
      const L = this._L, B = L.beam;
      if (!B || B.y == null) return null;
      const ins = L.ins || {};
      return { y: B.y, x0: B.x0 != null ? B.x0 : (ins.left || 0) + 40, x1: B.x1 != null ? B.x1 : this.W - (ins.right || 0) - 40,
        anchorY: B.anchorY != null ? B.anchorY : B.y + 34, h: 37 };   // beam tile 600×60 drawn 37 px tall (body ≈ 26 px)
    }
    _beam(w, D) {   // the hay-loft beam across the top (centred on beam.y) + two iron brackets going up out of view
      const B = this._beamGeo(w); if (!B) return;
      const g = this.g, h = B.h, y = B.y - h / 2, xa = B.x0 - 24, xb = B.x1 + 24;
      g.fillStyle = '#6B4A2E';
      for (const bx of [B.x0 - 10, B.x1 + 10]) { const top = Math.max(-4, y - 40); g.beginPath(); roundRect(g, bx - 5, top, 10, y + h * 0.5 - top, 4); g.fill(); }
      const wash = this._sw;
      let tile = BT.Assets.has('beam') ? BT.Assets.exact('beam', Math.round(600 * h / 60 * this.rs), Math.round(h * this.rs)) : null;
      if (tile && wash && wash[1] > 0.01) {   // the wash on the exact tile (cached per mood strength by key)
        const key = 'beam^' + wash[0] + (Math.round(wash[1] * 20) / 20) + '#' + tile.width + 'x' + tile.height, cache = BT.Assets._cache;
        let c = cache.get(key);
        if (!c) { c = BT.Assets.makeCanvas(tile.width, tile.height); const cg = c.getContext('2d'); cg.drawImage(tile, 0, 0); cg.globalCompositeOperation = 'source-atop'; cg.globalAlpha = Math.round(wash[1] * 20) / 20; cg.fillStyle = wash[0]; cg.fillRect(0, 0, c.width, c.height); cache.set(key, c); }
        tile = c;
      }
      g.save(); g.shadowColor = 'rgba(60,40,20,.3)'; g.shadowBlur = 6 * this.rs; g.shadowOffsetY = 3 * this.rs;
      if (tile) {
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
        const ty = Math.round(y * this.rs), x1 = Math.round(xb * this.rs);
        for (let x = Math.floor(xa * this.rs); x < x1; x += tile.width) { const wd = Math.min(tile.width, x1 - x); g.drawImage(tile, 0, 0, wd, tile.height, x, ty, wd, tile.height); }
        g.restore();
      } else {
        g.fillStyle = '#C8955A'; g.strokeStyle = '#8A5A2E'; g.lineWidth = 3;
        g.beginPath(); roundRect(g, xa, B.y - 13, xb - xa, 26, 8); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(138,90,46,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xa + 8, B.y); g.lineTo(xb - 8, B.y); g.stroke();
      }
      g.restore();
      void D;
    }
    _hoisted(w, p) {   // fallback only (no hoistPose): the crate hanging on the hook is drawn with the hoist
      if (w.hoistPose) return false;
      const Hs = w.hoist;
      return !!(Hs && Hs.pieceId != null && p.id === Hs.pieceId && p.state === 'lift' && this._attached(Hs));
    }
    _attached(Hs) { return Hs.phase === 'reel' || (Hs.phase === 'let' && !((Hs.hookOpen || 0) > 0.5)); }
    /* rope top (x, y), rope end = top of the hook (hx, hy), rope angle rot, hook open 0..1, + the crate drawn with it (fallback). */
    _hoistGeo(w, a, D, B, order) {
      let HP = null;
      if (typeof w.hoistPose === 'function') { try { HP = w.hoistPose(a); } catch (e) { HP = null; } }
      if (HP && HP.x != null && HP.hx != null) return { x: HP.x, y: HP.y != null ? HP.y : B.anchorY, hx: HP.hx, hy: HP.hy, rot: HP.rot || 0, open: clamp(HP.open == null ? 1 : HP.open, 0, 1), piece: null };
      // fallback from w.hoist = {x, ropeLen, hookOpen, pieceId, phase}
      const Hs = w.hoist || null;
      if (this._hoistIdle == null) this._hoistIdle = B.x1 - 40;
      const x = clamp(Hs && Hs.x != null ? ip(Hs, 'x', a) : this._hoistIdle, B.x0, B.x1), y = B.anchorY;
      let p = null;
      if (Hs && Hs.pieceId != null && this._attached(Hs)) p = (w.pieceById ? w.pieceById(Hs.pieceId) : (order || []).find(q => q.id === Hs.pieceId)) || null;
      if (p && p.state !== 'lift') p = null;
      let hx, hy, rot;
      if (p) {
        const px = ip(p, 'x', a), py = ip(p, 'y', a), r = clamp(ip(p, 'rot', a) || 0, -0.6, 0.6), bh = (p.bh || D.LH) * (p.scale || 1) * (p.sy || 1), hk = HOOK_H * D.LH;
        hx = px + Math.sin(r) * (bh / 2 + hk); hy = py - Math.cos(r) * (bh / 2 + hk); rot = r;
      } else {
        const len = Hs && Hs.ropeLen != null ? Math.max(6, ip(Hs, 'ropeLen', a)) : 14;
        rot = Math.sin(this.time * 1.7) * 0.03; hx = x + Math.sin(rot) * len; hy = y + len;
      }
      const open = Hs ? clamp(Hs.hookOpen != null ? +Hs.hookOpen : (p ? 0 : 1), 0, 1) : 1;
      return { x, y, hx, hy, rot, open, piece: p };
    }
    _hoist(w, a, D, order) {
      const B = this._beamGeo(w); if (!B) return;
      const g = this.g, s = D.LH / 99, H = this._hoistGeo(w, a, D, B, order);
      // the rope: dark brown (2.8 px) with a light twisted strand
      g.save(); g.lineCap = 'round';
      g.strokeStyle = '#5A3A1E'; g.lineWidth = 2.8; g.beginPath(); g.moveTo(H.x, H.y); g.lineTo(H.hx, H.hy); g.stroke();
      g.strokeStyle = 'rgba(214,170,110,.55)'; g.lineWidth = 1; g.setLineDash([3, 4]); g.lineDashOffset = -H.hy * 0.5; g.beginPath(); g.moveTo(H.x, H.y); g.lineTo(H.hx, H.hy); g.stroke();
      g.restore();
      // the trolley: the rope leaves it at (40, 52) of its 80 × 60 art
      const tx = H.x - TROLLEY.ropeX, ty = H.y - TROLLEY.ropeY;
      if (BT.Assets.has('trolley')) this._imgWashed('trolley', this._sw, tx, ty, TROLLEY.w, TROLLEY.h, 0.45);
      else {
        g.fillStyle = '#7A7F8C'; g.beginPath(); roundRect(g, tx + 14, ty + 20, 52, 30, 6); g.fill();
        g.fillStyle = '#4A4F5C'; for (const dx of [22, 58]) { g.beginPath(); g.arc(tx + dx, ty + 12, 9, 0, TAU); g.fill(); }
      }
      if (H.piece) this._piece(w, H.piece, a, D);   // fallback: the hanging crate, then the hook over its top edge
      g.save(); g.translate(H.hx, H.hy); g.rotate(H.rot);
      if (BA() && BA().drawHook) { try { BA().drawHook(g, s, H.open); } catch (e) { this._hookFallback(g, s, H.open); } }
      else this._hookFallback(g, s, H.open);
      g.restore();
    }
    _hookFallback(g, s, open) {
      g.fillStyle = '#8A8F9C'; g.strokeStyle = '#4A4F5C'; g.lineWidth = 2;
      g.beginPath(); roundRect(g, -10 * s, 8 * s, 20 * s, 26 * s, 6 * s); g.fill(); g.stroke();
      g.strokeStyle = '#5A5F6C'; g.lineWidth = 5 * s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 34 * s); g.lineTo(0, 56 * s); g.arc(8 * s, 58 * s, 8 * s, Math.PI, Math.PI * (0.1 + open * 0.3), true); g.stroke();
    }

    _tower(w, a, D) {
      const T = w.tower; if (!T || !T.blocks) return;
      const n = T.blocks.length;
      for (let i = 0; i < n; i++) {
        const b = T.blocks[i], P = w.blockPose ? w.blockPose(i, a) : null; if (!P) continue;
        this._block(b.block, P.x, P.y, P.rot, P.sx, P.sy, D, { glow: b.glow || 0, id: b.id }, P.alpha);
      }
      // the robin hops on the top crate: it is drawn by _robin (world gives its position)
    }
    _cloud(w, a) {
      const C = w.cloudPose ? w.cloudPose(a) : null; if (!C || !(C.alpha > 0.01)) return;
      const g = this.g;
      g.save(); g.globalAlpha *= clamp(C.alpha, 0, 1);
      this._rideCloud(C.x, C.y, C.s || 1);
      g.restore();
    }
    _rideCloud(x, y, s) {   // the little smiling cloud the golden carrot rests on; (x, y) = its seat (100, 30)
      const g = this.g, k = 150 / 200 * s, sq = Math.sin(this.time * TAU * 0.55) * 0.025;
      g.save(); g.translate(x, y); g.scale(1 + sq, 1 - sq);
      if (BT.Assets.has('cloud_ride')) this._img('cloud_ride', -100 * k, -30 * k, 200 * k, 200 * k);
      else {
        g.fillStyle = '#FFFDF6';
        for (const [cx, cy, r] of [[-38, 40, 34], [0, 28, 42], [40, 42, 32], [0, 58, 36]]) { g.beginPath(); g.arc(cx * k, cy * k, r * k, 0, TAU); g.fill(); }
      }
      g.restore();
    }
    _carrot(w, a) {
      const C = w.carrotPose ? w.carrotPose(a) : null; if (!C || !(C.alpha > 0.01)) return;
      const g = this.g, h = 72, wd = 64;
      g.save(); g.globalAlpha *= clamp(C.alpha, 0, 1); g.translate(C.x, C.y); if (C.rot) g.rotate(C.rot); g.scale(C.sx || 1, C.sy || 1);
      if (BT.Assets.has('carrot')) this._img('carrot', -40 * wd / 80, -86 * h / 90, wd, h);
      else { g.fillStyle = '#F5B83D'; g.beginPath(); g.moveTo(-14, -h * 0.85); g.lineTo(14, -h * 0.85); g.lineTo(0, 0); g.closePath(); g.fill(); }
      g.restore();
    }
    _flowers(w, a, D) {
      if (!w.flowers || !w.flowerPose || !BA() || !BA().drawFlower) return;
      const g = this.g, h = 0.55 * D.LH;
      const lean = clamp((w.breeze || 0) * 0.15, 0, 0.8);
      for (let j = 0; j < w.flowers.length; j++) {
        const P = w.flowerPose(j, a); if (!P || !(P.alpha > 0.01)) continue;
        g.save(); g.globalAlpha *= clamp(P.alpha, 0, 1); g.translate(P.x, P.y); g.rotate((P.rot || 0) + lean * 0.15);
        try { BA().drawFlower(g, (P.h || w.flowerH || h) * (P.s || 1), P.lit || 0, P.out || 0, this.time + j * 0.37); } catch (e) { /* skip */ }
        g.restore();
      }
    }

    /* ---------- Momo ---------- */
    _jump(w) {   // World.momoJump() → { dx, dy, rot, sx, sy, state } | null
      let J = null;
      try { J = typeof w.momoJump === 'function' ? w.momoJump(this._alpha == null ? 1 : this._alpha) : (w.momoJump || null); } catch (e) { J = null; }
      if (!J) return null;
      const st = J.state || (w.momoHop && w.momoHop.state) || null;
      if (!st && !J.dx && !J.dy && (J.sx == null || J.sx === 1) && (J.sy == null || J.sy === 1)) return null;
      return { dx: J.dx || 0, dy: J.dy || 0, rot: J.rot || 0, sx: J.sx == null ? 1 : J.sx, sy: J.sy == null ? 1 : J.sy, state: st };
    }
    _momoFrame(w, J) {
      if (J && J.state === 'air') return BT.Assets.has('momo_jump') ? 'momo_jump' : 'momo_cheer';
      const m = (w.momo && w.momo.mood) || 'idle';
      if (m === 'idle' || m === 'talk') {
        if (this._blinking(this._dt)) return 'momo_blink';
        if (this._speaking || m === 'talk') { this._talkT += this._dt; return (this._talkT % 0.3) < 0.15 ? 'momo_talk' : 'momo_idle'; }
        return 'momo_idle';
      }
      return 'momo_' + m;
    }
    _momo(w, o) {
      const L = this._L, Q = L.momo || L.lulu; if (!Q) return;
      const g = this.g, h = Q.h, k = h / MOMO.h, wd = MOMO.w * k, D = this._dims();
      const J = this._jump(w);
      const nm = this._momoFrame(w, J);
      // hold: Momo scoots to the tower so her paws touch it (the art's paw tips are at x ≈ 290)
      let want = 0;
      if (nm === 'momo_hold' && L.tower && !J) want = clamp(L.tower.x - D.LW / 2 - 2 - (Q.x + (290 - MOMO.ax) * k), 0, 380);
      this._momoDx += (want - this._momoDx) * clamp((this._dt || 0) * 4, 0, 1);
      const cheer = nm === 'momo_cheer' || nm === 'momo_happy';
      const walking = Math.abs(want - this._momoDx) > 4;
      // on the ground a bunny hops: little bounces when cheering or scooting, a gentle breathing squash at rest
      let bob = 0, sx = 1, sy = 1;
      if (J) { sx = J.sx; sy = J.sy; }
      else if (cheer) bob = Math.abs(Math.sin(this.time * 6)) * 12;
      else if (walking) bob = Math.abs(Math.sin(this.time * 10)) * 10;
      else { const br = Math.sin(this.time * 2.2) * 0.012; sx = 1 - br; sy = 1 + br; }
      const x = Q.x + this._momoDx + (J ? J.dx : 0), y = Q.y + (J ? J.dy : 0) - bob;
      const air = clamp(-(J ? J.dy : 0) / 300, 0, 1);
      this._shadow(Q.x + this._momoDx + (J ? J.dx : 0), Q.y + 2, wd * 0.55 * (1 - 0.5 * air), 1 - 0.6 * air);
      const name = BT.Assets.has(nm) ? nm : 'momo_idle';
      g.save(); g.translate(x, y); if (J && J.rot) g.rotate(J.rot); g.scale(sx, sy);
      if (BT.Assets.has(name)) this._img(name, -MOMO.ax * k, -MOMO.ay * k, wd, h);
      else { g.fillStyle = '#F3E6D3'; g.beginPath(); g.ellipse(0, -h * 0.4, h * 0.25, h * 0.36, 0, 0, TAU); g.fill(); }
      g.restore();
      void o;
    }
    _robin(B, a) {   // the little robin: (x, y) = centre of bird.svg (≈ 96 × 80); flap ≥ 0.5 → bird_up; peck dips the head
      if (!B) return;
      const x = ip(B, 'x', a), y = ip(B, 'y', a);
      const flap = clamp(B.flap != null ? +B.flap : 0, 0, 1);
      const nm = flap >= 0.5 && BT.Assets.has('bird_up') ? 'bird_up' : 'bird';
      const size = 96 * (B.s || 1);
      const flip = (B.flip || -1) > 0;   // the art faces LEFT: mirror it when facing right
      const peck = clamp(B.peck || 0, 0, 1) * 0.35 * (flip ? 1 : -1);
      const rot = ip(B, 'rot', a) || 0;
      if (B.state === 'sit') this._shadow(x, y + size * 0.4, size * 0.5, 0.6);
      if (BT.Assets.has(nm)) this._sprite(nm, x, y, size, rot + peck, B.alpha == null ? 1 : B.alpha, null, flip);
      else { const g = this.g; g.fillStyle = '#A88B73'; g.beginPath(); g.arc(x, y, size * 0.3, 0, TAU); g.fill(); g.fillStyle = '#F5C3A0'; g.beginPath(); g.arc(x - 4, y + 4, size * 0.18, 0, TAU); g.fill(); }
    }
    _hintHand(H, w, D) {
      if (!H || !(H.alpha > 0.01) || !BA() || !BA().drawGhostHand) return;
      const g = this.g;
      if (H.press) {
        const p = w.pieceById ? w.pieceById(H.pieceId) : null;
        if (p) this._block(p.block, H.x, H.y + D.LH * 0.2, 0, 1, 1, D, { glow: 0.4 }, 0.35 * H.alpha);
      }
      const tapBob = (H.tap || !H.press) ? -Math.abs(Math.sin((H.t || this.time) * 5)) * 16 : 0;   // the hand TAPS the right crate
      g.save(); g.globalAlpha *= H.alpha; g.translate(H.x, H.y + tapBob);
      try { BA().drawGhostHand(g, D.S * 0.85, H.t || 0); } catch (e) { /* skip */ }
      g.restore();
    }
    _blinking(dt) {
      this._blinkT -= dt || 0;
      if (this._blinkT <= 0) { this._blink = 0.13; this._blinkT = 2.5 + Math.random() * 3; }
      if (this._blink > 0) { this._blink -= dt || 0; return true; }
      return false;
    }

    /* ---------- title & celebration ---------- */
    _miniTower(tx, baseTop, LW, LH, cols, t, opt) {   // a decorative crate tower on the hay bale (title / party)
      opt = opt || {};
      const D = { S: LW / 1.12, LW, LH };
      this._stand(tx, baseTop, LW + 60);
      const n = cols.length;
      for (let i = 0; i < n; i++) {
        const sway = Math.sin(t * 1.7 + i * 0.3) * 0.012 * (i + 1);
        const glow = opt.glow ? Math.max(0, Math.sin(t * 3 - i * 0.7)) * 0.6 : 0;
        this._block({ kind: 'color', value: cols[i], color: cols[i] }, tx + Math.sin(sway) * (i + 0.5) * LH, baseTop - LH / 2 - i * LH, sway, 1, 1, D, { glow, id: i * 3 + 1 }, 1);
      }
      const topY = baseTop - n * LH, g = this.g;
      if (opt.flowers && BA() && BA().drawFlower) {
        for (let j = 0; j < Math.min(opt.flowers, n); j++) {   // a sunflower on each crate's side
          const fy = baseTop - LH * (j + 0.35);
          g.save(); g.translate(tx + LW / 2 + 4, fy); g.rotate(0.35); try { BA().drawFlower(g, 0.5 * LH, 1, 0, t + j * 0.37); } catch (e) { /* skip */ } g.restore();
        }
      }
      const bob = opt.float ? Math.sin(t * 2) * 3 : 0;
      const cb = opt.cloud ? topY - 110 + bob : topY + 4;   // the carrot's bottom
      if (opt.cloud) this._rideCloud(tx, cb, 1);
      if (!opt.noCarrot && BT.Assets.has('carrot')) this._img('carrot', tx - 32, cb - 69, 64, 72);
      return topY;
    }
    _titleScene(w, o) {
      const L = this._L, W = this.W, H = this.H, portrait = H > W, ins = L.ins || {};
      const gy = H - (ins.bottom || 0) - (portrait ? 60 : 30);
      let LW = portrait ? 150 : 132;
      const tx = portrait ? W * 0.7 : W - (ins.right || 0) - Math.max(180, W * 0.16);
      const lg = o.boxes && o.boxes.logo;
      // keep the tower + carrot under the logo when it stands below it (iPad landscape)
      if (!portrait && lg && tx + LW * 0.6 > lg.x && tx - LW * 0.6 < lg.x + lg.w) LW = clamp(((gy - 72 - 150 - (lg.y + lg.h + 8)) / 3) / 0.71, 80, 132);
      this._miniTower(tx, gy - 72, LW, Math.round(LW * 0.71), ['red', 'yellow', 'blue'], this.time, { cloud: true, float: true });
      const lh = portrait ? 380 : Math.min(360, H * 0.54), k = lh / MOMO.h;
      const lx = portrait ? W * 0.26 : (ins.left || 0) + Math.max(150, W * 0.14);
      const ph = this.time % 2.6, hop = ph < 0.5 ? Math.sin(ph / 0.5 * Math.PI) * 18 : 0;
      const sq = ph < 0.08 ? 0.06 * (1 - ph / 0.08) : 0;   // a tiny squash at take-off
      this._shadow(lx, gy + 2, MOMO.w * k * 0.55 * (1 - hop / 60), 1);
      const nm = BT.Assets.has('momo_full_wave') ? 'momo_full_wave' : 'momo_happy';
      const g = this.g;
      g.save(); g.translate(lx, gy - hop); g.scale(1 + sq, 1 - sq);
      if (BT.Assets.has(nm)) this._img(nm, -MOMO.ax * k, -MOMO.ay * k, MOMO.w * k, lh);
      g.restore();
    }
    _doneScene(w, o, amb) {   // the starry party: fireworks + petals, a glowing crate tower with sunflowers, Momo cheering
      const L = this._L, W = this.W, H = this.H, t = this.time, portrait = H > W, ins = L.ins || {};
      this._fwT -= o.dt || 0;
      if (this._fwT <= 0) { this._fwT = 0.9 + Math.random() * 0.7; this.burst(Math.random() < 0.6 ? 'firework' : 'petals', W * (0.12 + Math.random() * 0.76), H * (0.15 + Math.random() * 0.3), { n: 10 }); }
      const dp = o.boxes && o.boxes.done;
      const gy = portrait ? Math.min(H * 0.62, dp ? dp.y - 20 : H) : H - (ins.bottom || 0) - 30;
      const LW = portrait ? 130 : 110, LH = Math.round(LW * 0.71), tx = portrait ? W * 0.62 : (ins.left || 0) + Math.max(340, W * 0.34);
      this._miniTower(tx, gy - 64, LW, LH, ['red', 'orange', 'yellow', 'green', 'blue'], t, { glow: true, flowers: 5, noCarrot: true });
      const lh = portrait ? Math.min(340, gy - 120) : Math.min(360, H * 0.52), k = lh / MOMO.h;
      const lx = portrait ? (ins.left || 0) + 130 : tx - LW * 0.6 - MOMO.w * k * 0.56;   // the raised arms clear the tower
      const hop = Math.max(0, Math.sin(t * 4)) * 16;
      this._shadow(lx, gy + 2, MOMO.w * k * 0.55, 1);
      const nm = BT.Assets.has('momo_cheer') ? 'momo_cheer' : 'momo_idle';
      if (BT.Assets.has(nm)) this._img(nm, lx - MOMO.ax * k, gy - MOMO.ay * k - hop, MOMO.w * k, lh);
      // two hens peck happily on the grass beside the tower
      if (BT.Assets.has('hen')) for (let i = 0; i < 2; i++) {
        const hx = tx + LW * 0.9 + 40 + i * 80, peck = Math.max(0, Math.sin(t * 3 + i * 1.7)) > 0.85 ? 0.3 : 0;
        if (hx > W - (ins.right || 0) - 30) continue;
        this._drawHen(hx, gy, 64, peck, i === 1);
      }
      void amb;
    }
    _drawHen(x, y, h, peck, flip) {   // hen feet anchor (60, 104) of 120 × 110
      const g = this.g, k = h / 110;
      g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); g.rotate(peck);
      this._shadow(0, 2, 70 * k, 0.8);
      this._img('hen', -60 * k, -104 * k, 120 * k, 110 * k);
      g.restore();
    }
    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((BT.CONFIG && BT.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * 0.42;
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(80,50,20,.22)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#FFF8EA'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 34); g.fill();
      g.lineWidth = 5; g.strokeStyle = '#E3C98F'; g.stroke();
      const I = BT.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#7A6040', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 62, '#5E8A68', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#7A6040', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#8A5A2E', '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- effects ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 260) fx.splice(0, fx.length - 260);
      const R = Math.random;
      const colOf = c => (c && BT.PALETTE && BT.PALETTE[c]) ? BT.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
      if (type === 'pop' || type === 'found' || type === 'collect') {
        const col = colOf(opt.color), size = opt.size || 110;
        fx.push({ k: 'flash', x, y, t: 0, life: 0.32, size });
        const n = Math.round((type === 'pop' ? 10 : 22) * this.quality);
        for (let i = 0; i < n; i++) {
          const a = R() * TAU, sp = 160 + R() * 260;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'confetti_a' : 'confetti_b', tint: opt.color ? col : CONF[i % CONF.length], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
            g: 520, drag: 1.4, t: 0, life: 0.8 + R() * 0.5, size: 20 + R() * 12, rot: R() * TAU, vr: (R() - 0.5) * 14, sway: R() * TAU });
        }
        for (let i = 0; i < 6; i++) {
          const a = R() * TAU, sp = 90 + R() * 140;
          fx.push({ k: 'p', sprite: 'sparkle', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, t: 0, life: 0.5 + R() * 0.2, size: 20 + R() * 12, rot: R() * TAU, vr: 4 });
        }
      } else if (type === 'hay' || type === 'land') {   // a wooden clonk: a puff of hay dust + a few straw bits flicking out
        const wd = opt.w || 80, n = Math.round((opt.n || 7) * Math.max(0.5, this.quality));
        for (let i = 0; i < n; i++) {
          const side = i % 2 ? 1 : -1;
          fx.push({ k: 'p', sprite: 'puff', tint: '#EADBB0', x: x + side * (wd * 0.3 + R() * wd * 0.25), y: y - 2, vx: side * (50 + R() * 80), vy: -20 - R() * 35, g: 0, drag: 2.6, t: 0, life: 0.55 + R() * 0.3, size: 20 + R() * 14, rot: R() * TAU, vr: (R() - 0.5) * 2, grow: 0.8 });
        }
        for (let i = 0; i < Math.round(5 * this.quality); i++) {
          const side = R() < 0.5 ? -1 : 1;
          fx.push({ k: 'p', sprite: 'dust', x: x + side * wd * 0.4, y: y - 4, vx: side * (80 + R() * 120), vy: -120 - R() * 140, g: 900, drag: 0.6, t: 0, life: 0.6 + R() * 0.3, size: 12 + R() * 8, rot: R() * TAU, vr: (R() - 0.5) * 16 });
        }
      } else if (type === 'rustle' || type === 'leaves' || type === 'petals') {   // a puff of petals / leaves
        const sprites = type === 'leaves' ? ['leaf', 'petal'] : ['petal', 'petal', 'leaf'];
        const n = Math.round((opt.n || 8) * this.quality);
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (R() - 0.5) * 2.4, sp = 90 + R() * 160;
          const spr = sprites[i % sprites.length];
          fx.push({ k: 'p', sprite: BT.Assets.has(spr) ? spr : 'sparkle', tint: null, x: x + (R() - 0.5) * (opt.size || 120) * 0.6, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            g: 160, drag: 1.6, t: 0, life: 0.9 + R() * 0.6, size: 16 + R() * 10, rot: R() * TAU, vr: (R() - 0.5) * 8, sway: R() * TAU });
        }
      } else if (type === 'crumbs') {   // Momo munches the golden carrot: little golden crumbs + sparkles
        for (let i = 0; i < Math.round(10 * this.quality); i++) {
          const a = -Math.PI / 2 + (R() - 0.5) * 2.6, sp = 80 + R() * 140;
          fx.push({ k: 'p', sprite: 'confetti_b', tint: R() < 0.7 ? '#F5B83D' : '#9CC27A', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 700, drag: 0.8, t: 0, life: 0.7 + R() * 0.3, size: 9 + R() * 6, rot: R() * TAU, vr: (R() - 0.5) * 12 });
        }
        for (let i = 0; i < 4; i++) fx.push({ k: 'p', sprite: 'sparkle', x: x + (R() - 0.5) * 40, y: y - R() * 30, vx: (R() - 0.5) * 60, vy: -40 - R() * 40, g: 0, t: 0, life: 0.6, size: 18, rot: 0, vr: 4 });
      } else if (type === 'whoosh') {   // the super-hop take-off: a ring of dust under Momo's feet
        for (let i = 0; i < Math.round(8 * this.quality); i++) {
          const side = i % 2 ? 1 : -1;
          fx.push({ k: 'p', sprite: 'puff', tint: '#EFE3C2', x: x + side * (10 + R() * 30), y, vx: side * (90 + R() * 90), vy: -10 - R() * 20, g: 0, drag: 3, t: 0, life: 0.5 + R() * 0.2, size: 18 + R() * 12, rot: R() * TAU, vr: 1, grow: 0.8 });
        }
      } else if (type === 'sparkles') {   // white + golden sparkles
        for (let i = 0; i < 16; i++) {
          const a = R() * TAU, sp = 100 + R() * 240;
          fx.push({ k: 'p', sprite: 'sparkle', tint: i % 3 === 0 ? '#FFE29A' : null, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, g: 160, t: 0, life: 0.8 + R() * 0.5, size: 18 + R() * 12, rot: R() * TAU, vr: 5 });
        }
      } else if (type === 'feathers') {   // the robin flaps off: two soft feathers drift down
        for (let i = 0; i < 2; i++) fx.push({ k: 'p', sprite: BT.Assets.has('fluff') ? 'fluff' : 'sparkle', tint: '#F5C3A0', x: x + (R() - 0.5) * 20, y, vx: (R() - 0.5) * 50, vy: -30, g: 60, drag: 1.8, t: 0, life: 1.6, size: 16, rot: R() * TAU, vr: 2, sway: R() * TAU });
      } else if (type === 'hens') {   // the finale: two hens walk in from the right, peck, and walk out again
        const L = this._L, gy = (opt.y != null ? opt.y : (L.groundY || this.H - 30)) - 2;
        const T0 = L.tower || { x: this.W / 2 }, LW = L.LW || 139;
        for (let i = 0; i < 2; i++) {
          const target = Math.min(this.W - ((L.ins && L.ins.right) || 0) - 50, T0.x + LW * 0.75 + 40 + i * 78);
          fx.push({ k: 'hen', x: this.W + 60 + i * 70, y: gy, tx: target, t: -i * 0.25, life: opt.life || 2.2, flip: i === 1, ph: R() * TAU });   // visual QA P2-3: 2.2 s (was 4.6): gone before the next deal
        }
      } else if (type === 'flame' || type === 'bloom') {   // a sunflower lights: one small soft flash
        fx.push({ k: 'flash', x, y, t: 0, life: 0.28, size: 34 });
      } else if (type === 'firework') {
        const col = CONF[(R() * CONF.length) | 0];
        for (let i = 0; i < 28 * this.quality; i++) {
          const a = i / 28 * TAU, sp = 180 + R() * 60;
          fx.push({ k: 'p', sprite: 'sparkle', tint: col, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 90, drag: 1.2, t: 0, life: 1.1 + R() * 0.3, size: 18 + R() * 8, rot: 0, vr: 3 });
        }
        fx.push({ k: 'flash', x, y, t: 0, life: 0.3, size: 90 });
      } else if (type === 'star') {
        fx.push({ k: 'star', x0: x, y0: y, x1: this.hudStar.x, y1: this.hudStar.y, t: -(opt.delay || 0), life: 0.8, size: 70, onDone: opt.onDone });
      } else if (type === 'confetti' || type === 'petalConfetti') {   // petal confetti drifting down + paper confetti
        const n = Math.round((type === 'confetti' ? 70 : 34) * this.quality), W = this.W;
        const cx = type === 'confetti' ? null : x, t0 = -(opt.delay || 0);
        for (let i = 0; i < n; i++) {
          const px = cx == null ? R() * W : cx + (R() - 0.5) * (opt.w || 360);
          if (i % 3 === 0) fx.push({ k: 'p', sprite: R() < 0.5 ? 'confetti_a' : 'confetti_b', tint: CONF[i % CONF.length], x: px, y: (cx == null ? -20 : y) - R() * this.H * 0.35, vx: (R() - 0.5) * 40, vy: 40 + R() * 60,
            g: 30, drag: 0.8, t: t0, life: 5 + R() * 2, size: 20 + R() * 10, rot: R() * TAU, vr: (R() - 0.5) * 4, sway: R() * TAU });
          else fx.push({ k: 'petal', x: px, y: (cx == null ? -20 : y) - R() * this.H * 0.35, vx: (R() - 0.5) * 40, vy: 35 + R() * 45, t: t0, life: 5 + R() * 2.5, len: 14 + R() * 8, color: PETALC[i % PETALC.length], rot: R() * TAU, vr: (R() - 0.5) * 3, sway: R() * TAU });
        }
      } else if (type === 'hint') {
        const r0 = (opt.size || 110) * 0.6;
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; fx.push({ k: 'p', sprite: 'sparkle', x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0 * 0.6, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 - 20, g: 0, t: 0, life: 0.9, size: 22, rot: 0, vr: 3 }); }
      } else if (type === 'wrong') {
        fx.push({ k: 'ring', x, y, t: 0, life: 0.35, size: (opt.size || 110) * 1.1, color: '255,255,255' });
      } else if (type === 'count') {   // a big numeral floats up while Momo counts
        fx.push({ k: 'num', x, y, t: 0, life: 0.85, text: String(opt.n || '') });
      }
    }
    _drawPetal(x, y, len, color, rot) {
      const g = this.g;
      g.save(); g.translate(x, y);
      if (BA() && BA().drawSprinkle) { try { BA().drawSprinkle(g, len, color, rot); g.restore(); return; } catch (e) { /* fall back */ } }
      g.rotate(rot); g.fillStyle = color; g.beginPath(); g.ellipse(0, 0, len * 0.5, len * 0.28, 0, 0, TAU); g.fill();
      g.restore();
    }
    _fx(dt) {
      const g = this.g, fx = this.fx;
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        if (f.k === 'hen') continue;   // stepped + drawn by _hens (behind the crates)
        f.t += dt;
        if (f.t < 0) continue;
        const u = f.t / f.life;
        if (u >= 1) { if (f.onDone) f.onDone(); fx.splice(i, 1); continue; }
        if (f.k === 'petal') {   // flutters down: sway + spin, fades at the end
          f.sway += dt * 2.4; f.x += (f.vx + Math.sin(f.sway) * 40) * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
          g.save(); g.globalAlpha = (u > 0.8 ? (1 - u) / 0.2 : 1);
          this._drawPetal(f.x, f.y, f.len, f.color, f.rot + Math.sin(f.sway) * 0.6); g.restore();
          continue;
        }
        if (f.k === 'p') {
          f.vy += (f.g || 0) * dt;
          if (f.drag) { f.vx *= 1 - Math.min(0.9, f.drag * dt); if (f.g < 400) f.vy = Math.min(f.vy, 200); if (f.sway != null) { f.sway += dt * 3; f.x += Math.sin(f.sway) * 30 * dt; } }
          f.x += f.vx * dt; f.y += f.vy * dt; f.rot += (f.vr || 0) * dt;
          const al = u > 0.6 ? (1 - u) / 0.4 : 1, sz = f.size * (1 + (f.grow || 0) * u);
          if (f.tint) this._tinted(f.sprite, f.tint, f.x, f.y, sz, f.rot, al);
          else this._sprite(f.sprite, f.x, f.y, sz, f.rot, al);
        } else if (f.k === 'flash') {
          g.strokeStyle = `rgba(255,250,220,${0.9 * (1 - u)})`; g.lineWidth = 8 * (1 - u) + 1;
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.25 + 0.6 * u), 0, TAU); g.stroke();
          g.fillStyle = `rgba(255,255,240,${0.55 * (1 - u) * (1 - u)})`; g.beginPath(); g.arc(f.x, f.y, f.size * 0.35 * (1 - u * 0.5), 0, TAU); g.fill();
        } else if (f.k === 'ring') {
          g.strokeStyle = `rgba(${f.color || '255,240,150'},${0.8 * (1 - u)})`; g.lineWidth = 6 * (1 - u) + 1;
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.3 + u * 0.5), 0, TAU); g.stroke();
        } else if (f.k === 'num') {
          const s = easeOutBack(clamp(u * 3, 0, 1)), al = u > 0.7 ? (1 - u) / 0.3 : 1;
          g.save(); g.globalAlpha *= al; g.translate(f.x, f.y - u * 40); g.scale(s, s);
          // white numeral on a sage disc: never mistaken for the dark-brown numerals ON the crates
          const R0 = 38;
          g.fillStyle = 'rgba(94,138,104,.75)'; g.strokeStyle = '#FFFFFF'; g.lineWidth = 4;
          g.beginPath(); g.arc(0, 0, R0, 0, TAU); g.fill(); g.stroke();
          outlinedText(g, f.text, 0, 3, 54, '#FFFFFF', '#3F6649', R0 * 1.7); g.restore();
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          const sz = f.size * (1 - 0.5 * u);
          g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x, y, sz * 0.62, 0, TAU); g.fill();
          this._sprite('star', x, y, sz, u * 6, 1);
        }
      }
    }
    /** The finale hens (fx 'hen'): walk in (mirrored: the art faces right) → peck → walk out to the right. Drawn in _game
     *  before the crates; main removes them on the next 'deal' (clearHens) so they never stand on the answer crates. */
    _hens(dt) {
      const g = this.g, fx = this.fx;
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; if (f.k !== 'hen') continue;
        f.t += dt;
        if (f.t < 0) continue;
        if (f.t >= f.life) { fx.splice(i, 1); continue; }
        const walkIn = Math.min(1.3, 0.27 * f.life), walkOut = Math.min(1.3, 0.32 * f.life), out0 = f.life - walkOut;
        let x, peck = 0, flip, step = 0;
        if (f.t < walkIn) { const e = 1 - Math.pow(1 - f.t / walkIn, 2); x = lerp(f.x, f.tx, e); flip = true; step = Math.abs(Math.sin(f.t * 14)) * 4; }
        else if (f.t < out0) { x = f.tx; flip = f.flip; peck = Math.max(0, Math.sin((f.t - walkIn) * 5 + f.ph)) > 0.6 ? 0.42 : 0; }
        else { const e = Math.pow((f.t - out0) / walkOut, 2); x = lerp(f.tx, this.W + 90, e); flip = false; step = Math.abs(Math.sin(f.t * 14)) * 4; }
        if (BT.Assets.has('hen')) { g.save(); g.translate(0, -step); this._drawHen(x, f.y + step, 62, flip ? -peck : peck, flip); g.restore(); }
      }
    }
    clearHens() { this.fx = this.fx.filter(f => f.k !== 'hen'); }
    _tinted(name, color, x, y, size, rot, alpha) {
      const spr = BT.Assets.tinted ? BT.Assets.tinted(name, color, size * this.rs) : BT.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    /* Weather particles. Accepts both field styles: { kind, s, a, tint, flipX } and { sprite, size, alpha, color, glow }. */
    _particles(list, layer) {
      if (!list) return;
      const g = this.g;
      for (const p of list) {
        if ((p.layer || 'back') !== layer) continue;
        const al = p.alpha != null ? p.alpha : p.a;
        if (!(al > 0.01) || p.kind === 'streak') continue;
        let nm = p.sprite || p.kind; if (nm === 'star') nm = 'pstar';
        const size = p.size != null ? p.size : (p.s || 12), tint = p.color || p.tint || null;
        const glow = p.glow != null ? p.glow : (nm === 'firefly' ? 1 : 0);
        if (glow > 0.01) {   // firefly / golden mote halo
          const r = size * 1.6, rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          rg.addColorStop(0, `rgba(240,255,160,${0.45 * al * glow})`); rg.addColorStop(1, 'rgba(240,255,160,0)');
          g.fillStyle = rg; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
        }
        if (!BT.Assets.has(nm)) continue;
        const flip = p.flipX === true || (typeof p.flipX === 'number' && p.flipX < 0);
        if (p.flap != null) {   // butterflies: the wing beat squashes the width
          g.save(); g.translate(p.x, p.y); g.scale((0.35 + 0.65 * clamp(p.flap, 0, 1)) * (flip ? -1 : 1), 1);
          if (tint) this._tinted(nm, tint, 0, 0, size, p.rot || 0, al); else this._sprite(nm, 0, 0, size, p.rot || 0, al);
          g.restore(); continue;
        }
        if (tint) this._tinted(nm, tint, p.x, p.y, size, p.rot || 0, al);
        else this._sprite(nm, p.x, p.y, size, p.rot || 0, al, null, flip);
      }
    }

    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = BT.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
      if (!spr) return;
      const k = size / Math.max(spr.width, spr.height);
      const w = spr.width * k, h = spr.height * k;
      const a0 = g.globalAlpha;
      if (alpha != null && alpha < 1) g.globalAlpha = a0 * alpha;
      if (rot || flipX) {
        g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (flipX) g.scale(-1, 1);
        g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
      } else g.drawImage(spr, x - w / 2, y - h / 2, w, h);
      g.globalAlpha = a0;
    }
    _img(name, x, y, w, h) {
      const spr = BT.Assets.sprite(name, Math.max(w, h) * this.rs * 1.5);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.strokeStyle = 'rgba(255,0,0,.6)'; g.lineWidth = 2;
      for (const p of w.pieces || []) { const b = w.pieceHit && w.pieceHit(p.id); if (b) g.strokeRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h); }
      if (L.drop) { g.strokeStyle = 'rgba(0,160,0,.7)'; g.strokeRect(L.drop.x0, 0, L.drop.x1 - L.drop.x0, L.drop.y1); }
      const lb = w.momoHit && w.momoHit(); if (lb) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(lb.x - lb.w / 2, lb.y - lb.h / 2, lb.w, lb.h); }
      if (L.beam) { g.strokeStyle = 'rgba(255,120,0,.7)'; g.beginPath(); g.moveTo(L.beam.x0, L.beam.y); g.lineTo(L.beam.x1, L.beam.y); g.stroke(); }
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      if (w.hoist) { g.fillStyle = '#000'; g.font = '14px sans-serif'; g.textAlign = 'left'; g.fillText('hoist ' + (w.hoist.phase || '-') + ' x' + Math.round(w.hoist.x || 0) + ' L' + Math.round(w.hoist.ropeLen || 0), 10, this.H - 10); }
    }
    /* A Talk-time picture (question or answer button): the same crate the child stacks. */
    drawItemBody(g, it, s) {
      const b = Object.assign({}, it.token || it);
      if (b.kind === 'stars') b.kind = 'dots';
      if (b.kind === 'number' && this._talkDots) b.showDots = b.n <= 10;
      const LW = s * 0.92, LH = LW * 0.66;
      g.save();
      if (BA()) { try { BA().drawBlock(g, b, LW, LH, { dpr: this.rs, img: imgOf, cache: false, id: 3 }); } catch (e) { this._placeholderBlock(g, b, { LW, LH }); } }
      else this._placeholderBlock(g, b, { LW, LH });
      g.restore();
    }
  }

  Renderer.WINDMILL = WINDMILL;
  Renderer.WINDOWS = WINDOWS;
  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    const r = BT.render; if (!r) return;
    const saveG = r.g, saveRs = r.rs;
    r.g = g; r.rs = dpr;
    try {
      g.save(); g.translate(cw / 2, ch / 2);
      r.drawItemBody(g, thing, Math.min(ch * 0.95, cw * 0.95));
      g.restore();
    } finally { r.g = saveG; r.rs = saveRs; }
  };
  BT.Renderer = Renderer;
})(window.BT = window.BT || {});
