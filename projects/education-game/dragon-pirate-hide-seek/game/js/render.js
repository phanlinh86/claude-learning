/* PK.Render (Kai's Pirate Island Hide & Seek) — draws the island on one canvas: the sky of the weather (crossfaded),
 * the sea with far islands, the palm-grove island layer with its jetty, the sandy beach, a soft rainbow, the treasure chest
 * with its driftwood bench, the moored ship and a lantern post, the hiding places with friends tucked BEHIND them
 * (clipped at the place's peek line so only the clue — a pirate hat, a pennant, a starfish sign, ears — shows), friends
 * hopping in the open, Kai the tiny dragon, the crab surprise, rain drops, splashes and juice. In the rain only the
 * backdrop is darkened (DESIGN §0.2). Logical coordinates (short side 720) × render scale `rs` = device pixels.
 * Clues, the chest shimmer, glow and butterflies come from PK.CampArt; SVG art from PK.Assets (cached rasters).
 * Missing art is tolerated (simple placeholders). */
(function (PK) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CA = () => PK.CampArt;
  const SEASONS = ['sunny', 'breezy', 'rain', 'rainbow'];   // weathers (internal name kept)
  const SKY = [['#7CC8F2', '#E4F6FF'], ['#9ACFEA', '#EAF4F2'], ['#8E9DAE', '#C9D2DA'], ['#86CDEB', '#F3F1E2']];
  const GROUND = [['#EFD8A2', '#F2DDAA'], ['#EFDAA8', '#F1DFAF'], ['#CEC1A1', '#D0C4A6'], ['#EDD7A2', '#F0DBA9']];
  const MOUNT = ['#8FD3E0', '#9AD3DD', '#93A9B3', '#8FD3E0'];
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0'];
  const SPOT_VB = { w: 240, h: 200, ax: 120, ay: 196 };
  const PEEK_DEFAULT = { barrel: 49, palm: 53, shell: 55, rock: 50, boat: 45, crates: 54, hut: 38, sandcastle: 56 };
  const LAYERS = { mountains: 'far', forest: 'island', meadow: 'beach' };   // internal layer → env file prefix
  const HIDDEN_STATES = { hidden: 1, pop: 1, boo: 1, duck: 1 };
  const SEATED = { seated: 1, dance: 1, leave: 1, gone: 1 };
  const ip = (o, k, a) => { const p = o['_p' + k]; return p == null ? o[k] : p + (o[k] - p) * a; };
  const PAL = c => (PK.PALETTE && PK.PALETTE[c]) || (CA() && CA().COLORS && CA().COLORS[c]) || { base: c || '#ccc', dark: '#555', light: '#eee' };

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
  function shapePath(g, shape, r) {   // a simple vector shape of radius r centred at 0,0
    g.beginPath();
    switch (shape) {
      case 'square': roundRect(g, -r * 0.82, -r * 0.82, r * 1.64, r * 1.64, r * 0.18); break;
      case 'rect': roundRect(g, -r, -r * 0.6, r * 2, r * 1.2, r * 0.16); break;
      case 'triangle': g.moveTo(0, -r); g.lineTo(r * 0.95, r * 0.75); g.lineTo(-r * 0.95, r * 0.75); g.closePath(); break;
      case 'diamond': g.moveTo(0, -r); g.lineTo(r * 0.75, 0); g.lineTo(0, r); g.lineTo(-r * 0.75, 0); g.closePath(); break;
      case 'oval': g.ellipse(0, 0, r, r * 0.66, 0, 0, TAU); break;
      case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); break;
      case 'heart':
        g.moveTo(0, r * 0.85);
        g.bezierCurveTo(-r * 1.25, r * 0.05, -r * 0.75, -r * 0.95, 0, -r * 0.35);
        g.bezierCurveTo(r * 0.75, -r * 0.95, r * 1.25, r * 0.05, 0, r * 0.85); g.closePath(); break;
      default: g.arc(0, 0, r, 0, TAU);
    }
  }
  function starPath(g, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); }
  const DICE = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._blinkT = 2; this._blink = 0; this._fwT = 0;
      this._season = 0; this._prevSeason = 0; this._fadeU = 1;
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      PK.Assets.dropExact();
    }
    prewarm(layout, level) {   // rasterise the big tiles of a season ahead of time
      const s = SEASONS[clamp(level | 0, 0, 3)], H = this.H;
      this._L = (layout && layout.rows) ? layout : (this._L || this._fallbackLayout());
      for (const l of ['mountains', 'forest', 'meadow']) {
        const k = this._layerScale(l);
        PK.Assets.exact(LAYERS[l] + '_' + s, Math.round(1200 * k * this.rs), Math.round(this._layerH(l) * k * this.rs));
      }
      void layout; void H;
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, dt = o.dt || 0;
      this.lang = o.lang || 'en';
      this.time += dt;
      const a = world.alpha == null ? 1 : world.alpha;
      const season = o.title ? 0 : o.done ? 3 : clamp(world.level | 0, 0, 3);
      if (season !== this._season) { this._prevSeason = this._season; this._season = season; this._fadeU = 0; }
      this._fadeU = Math.min(1, this._fadeU + dt / 1.6);
      this._L = (world.layout && world.layout.rows) ? world.layout : this._fallbackLayout();
      const amb = weather.ambient || {}; this._amb = amb;
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1;
      this._backdrop(weather, amb);
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) this._doneScene(world, o, amb);
      else this._game(world, o, a);
      this._particles(weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }
    _fallbackLayout() {
      const W = this.W, H = this.H, portrait = H > W, groundY = H - (portrait ? 40 : 28);
      return { W, H, portrait, ins: { top: 0, right: 0, bottom: 0, left: 0 }, groundY, spotW: 220,
        pip: { x: 120, y: groundY - 6, h: portrait ? 250 : 230 }, camp: { x: W - 150, y: groundY - 10, w: 150 }, bench: [],
        rows: portrait ? [{ y: 0.47 * H, scale: 0.88 }, { y: groundY - 300, scale: 1 }] : [{ y: 0.58 * H, scale: 0.86 }, { y: groundY - 150, scale: 1 }] };
    }

    /* ---------- backdrop: sky, sun, clouds, mountains, forest, meadow (season crossfade) ---------- */
    _horizon() {   // screen y of the forest's foot (the meadow starts here)
      const L = this._L, H = this.H, back = L.rows && L.rows[0] ? L.rows[0].y : H * 0.58;
      const spot = (L.spotW || 220) * 0.8 * (L.rows && L.rows[0] ? L.rows[0].scale || 1 : 1);
      return Math.max(H * 0.28, back - spot * 0.55);
    }
    _layerH(l) { return l === 'mountains' ? 420 : l === 'forest' ? 360 : 300; }
    _layerScale(l) {
      const H = this.H, portrait = H > this.W;
      if (l === 'meadow') return Math.max(1, (H - this._horizon()) / 300 * 0.55);
      return portrait ? 1.25 : 1;
    }
    _backdrop(weather, amb) {
      const g = this.g, W = this.W, H = this.H, u = this._fadeU, s0 = this._prevSeason, s1 = this._season;
      const mix = (arr, i) => (u >= 1 || s0 === s1) ? arr[s1][i] : this._mixHex(arr[s0][i], arr[s1][i], u);
      const top = amb.skyTop || mix(SKY, 0), bot = amb.skyBottom || mix(SKY, 1);
      const sky = g.createLinearGradient(0, 0, 0, this._horizon());
      sky.addColorStop(0, top); sky.addColorStop(1, bot);
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      const hz = this._horizon();
      if (amb.skyBand && (amb.skyBandA || 0) > 0.01) {   // optional tinted band at the top of the sky
        const bd = g.createLinearGradient(0, 0, 0, hz * 0.55);
        bd.addColorStop(0, amb.skyBand); bd.addColorStop(1, 'rgba(185,162,216,0)');
        g.save(); g.globalAlpha = clamp(amb.skyBandA, 0, 1); g.fillStyle = bd; g.fillRect(0, 0, W, hz * 0.55); g.restore();
      }
      // twinkling sky stars (weather kind 'twinkle') stay above the far hills
      for (const p of weather.particles || []) {
        if (p.kind !== 'twinkle' || p.alpha <= 0.01 || p.y > hz - 150) continue;
        g.save(); g.globalCompositeOperation = 'lighter';
        this._sprite(p.sprite === 'star' ? 'pstar' : (p.sprite || 'sparkle'), p.x, p.y, p.size, p.rot || 0, p.alpha);
        g.restore();
      }
      // sun
      const sunA = amb.sun == null ? 1 : amb.sun;
      if (sunA > 0.01) {
        const sx = W * (amb.sunX == null ? 0.2 : amb.sunX), sy = Math.max(this._skyTopY(), Math.min(hz - 180, H * (amb.sunY == null ? 0.14 : amb.sunY)));
        if (PK.Assets.has('sun')) this._sprite('sun', sx, sy, H > W ? 110 : 170, 0, sunA);
        else { g.fillStyle = `rgba(255,226,120,${0.8 * sunA})`; g.beginPath(); g.arc(sx, sy, 50, 0, TAU); g.fill(); }
      }
      // the rainbow arc: behind the clouds and the far sea, its feet on the horizon (env artist notes)
      if ((amb.rainbow || 0) > 0.01 && PK.Assets.has('rainbow')) {
        const k0 = this._layerScale('mountains'), seaY = hz - 20 - 102 * k0;
        let rw = Math.min(1.1 * W, seaY * 1.2 * 1200 / 520);
        if (H > W) rw = Math.min(rw, Math.max(0, seaY - this._skyTopY() + 60) * 1200 / 520);   // portrait: keep the arc below the bubble (visual QA P3-11)
        const rh = rw * 520 / 1200;
        this._img('rainbow', W * 0.56 - rw / 2, seaY + 6 - rh, rw, rh, clamp(amb.rainbow, 0, 1));
      }
      // clouds (weather supplies positions)
      for (const c of weather.clouds || []) {
        if (c.alpha <= 0.01 || c.y > hz) continue;
        const nm = PK.Assets.has(c.sprite) ? c.sprite : (PK.Assets.has('cloud_a') ? 'cloud_a' : null);
        const w = 320 * (c.scale || 1);
        if (nm) {
          this._sprite(nm, c.x, c.y, w, 0, clamp(c.alpha, 0, 1) * 0.9);
          const ta = c.tintA != null ? c.tintA : (amb.cloudTintA || 0), tc = c.tint || amb.cloudTint;
          if (tc && ta > 0.01) this._tinted(nm, tc, c.x, c.y, w, 0, clamp(c.alpha, 0, 1) * 0.45 * ta);
        }
      }
      // layers, crossfaded between seasons
      const layer = (l, bottomY) => {
        const k = this._layerScale(l), lw = 1200 * k, lh = this._layerH(l) * k;
        const one = (si, al) => {
          if (al <= 0.01) return false;
          const nm = (l === 'glow' ? 'island_glow' : LAYERS[l] + '_' + SEASONS[si]);
          const tile = PK.Assets.exact(nm, Math.round(lw * this.rs), Math.round(lh * this.rs));
          if (!tile) return false;
          g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = al;
          const y = Math.round((bottomY - lh) * this.rs), tw = tile.width;
          let x0 = Math.round((W / 2 - 520 * k) * this.rs) % tw; if (x0 > 0) x0 -= tw;   // the jetty and open sea near the centre
          for (let x = x0 - tw; x < W * this.rs; x += tw) g.drawImage(tile, x, y);
          g.restore();
          return true;
        };
        let ok;
        if (u < 1 && s0 !== s1) { ok = one(s0, 1); one(s1, u); } else ok = one(s1, 1);
        return ok;
      };
      if (!layer('mountains', hz - 20)) {   // placeholder range
        g.fillStyle = mix(MOUNT, 0) || MOUNT[s1];
        g.beginPath(); g.moveTo(0, hz);
        for (let i = 0; i <= 8; i++) g.lineTo(W * i / 8, hz - 120 - ((i * 37) % 5) * 26 - (i % 2 ? 0 : 60));
        g.lineTo(W, hz); g.closePath(); g.fill();
      }
      layer('forest', hz + 30);
      // ground base (under the meadow tile)
      const gr = g.createLinearGradient(0, hz, 0, H);
      gr.addColorStop(0, mix(GROUND, 0)); gr.addColorStop(1, mix(GROUND, 1));
      g.fillStyle = gr; g.fillRect(0, hz + 20, W, H - hz);
      layer('meadow', H + 4);
      // rain: darken the backdrop only (places, friends, Kai and the HUD stay bright), then the lit windows
      const dk = clamp(amb.darkness || 0, 0, 0.18);
      if (dk > 0.005) { g.fillStyle = `rgba(20,22,60,${dk})`; g.fillRect(0, 0, W, H); }
      if ((amb.lamps || 0) > 0.01 && PK.Assets.has('island_glow')) {
        const k = this._layerScale('forest'), lw = 1200 * k, lh = 360 * k;
        const tile = PK.Assets.exact('island_glow', Math.round(lw * this.rs), Math.round(lh * this.rs));
        if (tile) {
          g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = clamp(amb.lamps, 0, 1);
          const y = Math.round((hz + 30 - lh) * this.rs), tw = tile.width;
          let x0 = Math.round((W / 2 - 520 * k) * this.rs) % tw; if (x0 > 0) x0 -= tw;
          for (let x = x0; x < W * this.rs; x += tw) g.drawImage(tile, x, y);
          g.restore();
        }
      }
    }
    _skyTopY() {   // highest y for the sun: below the HUD, and in portrait below the speech bubble (visual QA P3-6)
      const L = this._L || {}, top = (L.ins ? L.ins.top : 0) + 70;
      if (this.H > this.W && L.bubble) return Math.max(top, L.bubble.y + L.bubble.h + 70);
      return top;
    }
    _mixHex(a, b, t) {
      const p = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      if (!a || !b || a[0] !== '#' || b[0] !== '#') return b || a;
      const x = p(a), y = p(b);
      return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('');
    }

    /* ---------- the round ---------- */
    _game(w, o, a) {
      const L = this._L;
      this._camp(w, a, 'back');
      // depth order: everything sorted by its ground y (back row first)
      const items = [];
      const byPlace = {};
      for (const f of w.friends || []) {
        if (f.state === 'gone') continue;
        if (f.place != null && HIDDEN_STATES[f.state]) (byPlace[f.place] = byPlace[f.place] || []).push(f);
        else items.push({ y: ip(f, 'y', a), k: 'friend', o: f });
      }
      for (const p of w.places || []) items.push({ y: p.y, k: 'place', o: p, hid: byPlace[p.id] || [] });
      if (w.pip || L.pip) items.push({ y: (L.pip ? L.pip.y : this.H) + 1, k: 'pip' });
      if (w.critter) items.push({ y: w.critter.y - 0.5, k: 'critter', o: w.critter });
      items.sort((p, q) => p.y - q.y);
      for (const it of items) {
        if (it.k === 'place') this._place(w, it.o, it.hid, a);
        else if (it.k === 'friend') this._friend(w, it.o, a, false);
        else if (it.k === 'pip') this._pip(w, o);
        else if (it.k === 'critter') this._critter(it.o);
      }
      this._camp(w, a, 'front');
    }
    friendSize(w, f) {   // px of the 128-box sprite
      if (f.size) return f.size;
      const L = this._L, base = (L.spotW || 220) * (SEATED[f.state] ? 0.55 : 0.75);
      return base * (f.scale || 1);
    }
    _peekY(p) {
      if (p.peekY != null) return p.peekY;
      const meta = PK.Assets.spots && PK.Assets.spots[p.kind];
      const vy = meta && meta.peekY != null ? meta.peekY : (PEEK_DEFAULT[p.kind] || 64);
      return p.y - (SPOT_VB.ay - vy) * (p.w / SPOT_VB.w);
    }
    _place(w, p, hid, a) {
      const g = this.g, CAx = CA(), k = p.w / SPOT_VB.w;
      const ap = p.appear == null ? 1 : clamp(p.appear, 0, 1);
      if (ap <= 0.001) return;
      const sc = easeOutBack(ap);
      const x = p.x, y = p.y, open = clamp(p.open || 0, 0, 1);
      const breeze = (this._amb && this._amb.breeze) || 0, swayK = p.kind === 'palm' ? 0.022 : p.kind === 'hut' ? 0.008 : 0;
      const sh = (ip(p, 'shake', a) || 0) + (swayK ? Math.sin(this.time * 2.2 + p.x * 0.01) * swayK * breeze : 0);
      // rain: a warm lantern-light pool behind the top of every place so the clues read (DESIGN §0.2)
      const lampA = clamp(((this._amb && this._amb.lamps) || 0) - 0.3, 0, 0.7);
      if (lampA > 0.01) {
        const cy = this._peekY(p) - p.w * 0.05, r = p.w * 0.85;
        const rg = g.createRadialGradient(x, cy, 6, x, cy, r);
        rg.addColorStop(0, `rgba(255,214,150,${0.75 * lampA})`); rg.addColorStop(1, 'rgba(255,214,150,0)');
        g.fillStyle = rg; g.beginPath(); g.ellipse(x, cy, r, r * 0.8, 0, 0, TAU); g.fill();
      }
      // hint glow behind (after the lamp pool so it never reads as one): big, centred on the peek line, gold rim (visual QA P2-3)
      if ((p.glow || 0) > 0.01) {
        const gy = this._peekY(p) - p.w * 0.05, gl = clamp(p.glow, 0, 1), pul = 0.85 + 0.15 * Math.sin(this.time * 5);
        if (CAx && CAx.drawGlow) { g.save(); g.translate(x, gy); CAx.drawGlow(g, p.w * 1.8, p.w * 1.5, this.time, Math.min(1, gl * 1.4)); g.restore(); }
        const rg = g.createRadialGradient(x, gy, 4, x, gy, p.w * 0.8);
        rg.addColorStop(0, `rgba(255,236,140,${0.75 * gl * pul})`); rg.addColorStop(0.7, `rgba(255,210,63,${0.35 * gl * pul})`); rg.addColorStop(1, 'rgba(255,210,63,0)');
        g.fillStyle = rg; g.beginPath(); g.ellipse(x, gy, p.w * 0.85, p.w * 0.68, 0, 0, TAU); g.fill();
        g.save(); g.strokeStyle = `rgba(255,196,40,${0.9 * gl})`; g.lineWidth = 6; g.setLineDash([14, 12]); g.lineDashOffset = -this.time * 40;
        g.beginPath(); g.ellipse(x, gy - p.w * 0.05, p.w * 0.62 * pul, p.w * 0.42 * pul, 0, 0, TAU); g.stroke(); g.restore();
      }
      // hidden friends, clipped at the peek line
      if (hid.length) {
        const py = this._peekY(p) + (open > 0.5 ? p.w * 0.12 * (open - 0.5) * 2 : 0);   // an opened place lets more show (the _open art is leak-free)
        g.save(); g.beginPath(); g.rect(-50, -400, this.W + 100, py + 400); g.clip();
        for (const f of hid) this._friend(w, f, a, true, p);
        g.restore();
      }
      // the place itself (rotation/squash about its bottom anchor)
      const pulse = Math.sin(open * Math.PI) * 0.08;
      g.save(); g.translate(x, y); g.rotate(sh); g.scale((p.sx || 1) * sc * (1 + pulse), (p.sy || 1) * sc * (1 - pulse * 0.6));
      const nm = 'spot_' + p.kind + (open > 0.5 && PK.Assets.has('spot_' + p.kind + '_open') ? '_open' : '');
      if (PK.Assets.has(nm)) this._img(nm, -SPOT_VB.ax * k, -SPOT_VB.ay * k, SPOT_VB.w * k, SPOT_VB.h * k);
      else this._placeholderSpot(g, p, k);
      g.restore();
    }
    _placeholderSpot(g, p, k) {
      const col = { barrel: '#D9A46A', palm: '#9CBF7A', shell: '#F6CDB8', rock: '#B8B2A6', boat: '#C98F57', crates: '#D9A46A', hut: '#E3C48A', sandcastle: '#E9CF94' }[p.kind] || '#E9CF94';
      const top = (this._peekY(p) - p.y);
      g.fillStyle = col; g.strokeStyle = 'rgba(60,60,60,.45)'; g.lineWidth = 4;
      g.beginPath(); g.ellipse(0, (top) / 2, 110 * k, -top / 2 + 8, 0, 0, TAU); g.fill(); g.stroke();
    }
    _friend(w, f, a, hidden, place) {
      const g = this.g, CAx = CA();
      const s = this.friendSize(w, f);
      const x = ip(f, 'x', a), y = ip(f, 'y', a), rot = ip(f, 'rot', a) || 0;
      const L = this._L;
      let flip = false;
      if (f.flip != null) flip = !!f.flip;
      else if (SEATED[f.state] && L.camp) flip = x > L.camp.x;
      else if (f._px != null && f.x < f._px - 0.4) flip = true;
      const nm0 = 'animal_' + f.animal, nm = (f.wave || f.state === 'boo' || f.state === 'dance') && PK.Assets.has(nm0 + '_wave') ? nm0 + '_wave' : nm0;
      // shadow on the grass (not for hidden friends)
      if (!hidden) {
        const gy = f.groundY != null ? f.groundY : y;
        const lift = clamp((gy - y) / 120, 0, 1);
        g.fillStyle = `rgba(40,60,30,${0.18 * (1 - lift * 0.6)})`;
        g.beginPath(); g.ellipse(x, gy + 2, s * 0.32 * (1 - lift * 0.4), s * 0.07, 0, 0, TAU); g.fill();
      }
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(f.sx || 1, f.sy || 1);
      if (flip) g.scale(-1, 1);
      if (PK.Assets.has(nm)) this._img(nm, -s / 2, -s * 0.96, s, s);
      else { g.fillStyle = '#E0A060'; g.beginPath(); g.arc(0, -s * 0.45, s * 0.4, 0, TAU); g.fill(); }
      if (flip) g.scale(-1, 1);
      // the clue sits on the head top (≈ 14 % down the 128 box)
      const c = f.clue;
      if (c && CAx && CAx.drawClue && c.kind !== 'ears' && c.kind !== 'size') {
        const bob = (place && (place.glow || 0) > 0.3) ? Math.sin(this.time * 6) * 4 : 0;
        g.save(); g.translate(0, -s * 0.96 + s * 0.14 + bob);
        try { CAx.drawClue(g, c, s, { t: this.time, sway: Math.sin(this.time * 2 + (f.id | 0)) * 0.05 }); } catch (e) { /* art still in progress */ }
        g.restore();
      }
      g.restore();
    }
    _pipFrame(w, o) {
      const m = (w.pip && w.pip.mood) || 'idle';
      let f = 'kai_' + (['happy', 'cheer', 'think', 'oops', 'cover', 'peek', 'talk'].includes(m) ? m : 'idle');
      if (f === 'kai_idle' || (f === 'kai_happy' && o.speaking)) {
        if (o.speaking && Math.floor(this.time / 0.15) % 2 === 0) f = 'kai_talk';
        else if (f === 'kai_idle' && this._blinking(o.dt)) f = 'kai_blink';
      }
      return PK.Assets.has(f) ? f : 'kai_idle';
    }
    _pip(w, o) {
      const L = this._L, P = L.pip; if (!P) return;
      const g = this.g, h = P.h, ww = h * 256 / 300;
      const m = (w.pip && w.pip.mood) || 'idle';
      const hop = m === 'cheer' ? Math.abs(Math.sin(this.time * 7)) * 14 : 0;
      const breathe = 1 + Math.sin(this.time * 2.4) * 0.012;
      g.fillStyle = 'rgba(40,60,30,.2)'; g.beginPath(); g.ellipse(P.x, P.y + 2, ww * 0.36, 12, 0, 0, TAU); g.fill();
      g.save(); g.translate(P.x, P.y - hop); g.scale(1 / breathe, breathe);
      const f = this._pipFrame(w, o);
      if (PK.Assets.has(f)) this._img(f, -ww / 2, -h * 292 / 300, ww, h);
      else { g.fillStyle = '#A8DCCB'; g.beginPath(); g.ellipse(0, -h * 0.4, ww * 0.35, h * 0.38, 0, 0, TAU); g.fill(); g.fillStyle = '#6B4A34'; g.fillRect(-ww * 0.25, -h * 0.82, ww * 0.5, 18); }
      g.restore();
    }
    _critter(c) {
      const t = c.t || 0, up = c.state === 'up' || c.state === 'tapped';
      const rise = c.state === 'in' ? clamp(t / 0.35, 0, 1) : c.state === 'out' ? 1 - clamp(t / 0.35, 0, 1) : 1;
      const nm = up && PK.Assets.has('critter_pop') && Math.floor(this.time * 2) % 2 ? 'critter_pop' : 'critter';
      const s = 96;
      const g = this.g;
      g.save(); g.beginPath(); g.rect(c.x - s, c.y - s * 1.6, s * 2, s * 1.6); g.clip();
      this._sprite(nm, c.x, c.y - s * 0.45 + (1 - rise) * s, s);
      g.restore();
    }
    _camp(w, a, layer) {
      const L = this._L, C = L.camp; if (!C) return;
      const g = this.g, cw = C.w || 150, k = cw / 200, power = clamp(w.fire ? w.fire.power || 0 : 0, 0, 1);
      if (layer === 'back') {
        // the little pirate ship moored behind the chest (portholes lit in the rain) and a driftwood lantern post
        const tw = cw * 1.3, lit = ((this._amb && this._amb.lamps) || 0) >= 0.5;
        const ship = lit && PK.Assets.has('ship_lit') ? 'ship_lit' : 'ship';
        if (PK.Assets.has(ship)) {
          const bob = Math.sin(this.time * 1.3) * 2.5, tilt = Math.sin(this.time * 1.1) * 0.015 * (1 + ((this._amb && this._amb.breeze) || 0));
          const SB = L.ship; const sx0 = SB ? SB.x + SB.w / 2 : C.x + cw * 0.05, sy0 = SB ? SB.y + SB.h : C.y - cw * 0.25;
          g.save(); g.translate(sx0, sy0 + bob); g.rotate(tilt);
          this._img(ship, -tw / 2, -tw * 200 / 260, tw, tw * 200 / 260); g.restore();
        }
        const lamp = lit && PK.Assets.has('lantern_on') ? 'lantern_on' : 'lantern';
        if (PK.Assets.has(lamp)) {
          const lh = cw * 0.95, lw = lh * 48 / 120, ly = C.y - cw * 0.12, lx = Math.min(C.x + cw * 0.62, this.W - ((L.ins && L.ins.right) || 0) - lw * 0.6);   // right of the ship, clear of the bench (visual QA P2-2)
          if (lit) {
            const gy0 = ly - lh * (118 - 34) / 120, rg = g.createRadialGradient(lx, gy0, 4, lx, gy0, lh * 0.7);
            rg.addColorStop(0, 'rgba(255,226,160,.55)'); rg.addColorStop(1, 'rgba(255,226,160,0)');
            g.fillStyle = rg; g.beginPath(); g.arc(lx, gy0, lh * 0.7, 0, TAU); g.fill();
          }
          this._img(lamp, lx - lw / 2, ly - lh * 118 / 120, lw, lh);
        }
        const seats = L.bench || [];
        const groups = [seats.slice(0, 3), seats.slice(3, 6)];
        for (const grp of groups) {
          if (!grp.length) continue;
          const x0 = Math.min(...grp.map(s => s.x)), x1 = Math.max(...grp.map(s => s.x)), yy = Math.max(...grp.map(s => s.y));
          const bw = (x1 - x0) + (L.spotW || 220) * 0.55, bx = (x0 + x1) / 2;
          if (PK.Assets.has('bench')) this._img('bench', bx - bw / 2, yy + 8 - bw * 84 / 360, bw, bw * 90 / 360);
          else { g.fillStyle = '#8E6A4A'; g.beginPath(); roundRect(g, bx - bw / 2, yy - 6, bw, 18, 9); g.fill(); }
        }
        // soft golden treasure glow (brighter on a find)
        const gl = 0.12 + 0.22 * power + ((this._amb && this._amb.lamps) || 0) * 0.12;
        const rg = g.createRadialGradient(C.x, C.y - cw * 0.3, 10, C.x, C.y - cw * 0.3, cw * 1.6);
        rg.addColorStop(0, `rgba(255,236,170,${gl})`); rg.addColorStop(1, 'rgba(255,236,170,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(C.x, C.y - cw * 0.3, cw * 1.6, 0, TAU); g.fill();
        return;
      }
      // front: the open treasure chest, then the gold shimmer over its coin heap (chest.svg burst origin (100, 62))
      if (PK.Assets.has('chest')) this._img('chest', C.x - cw / 2, C.y - 132 * k, cw, 140 * k);
      else { g.fillStyle = '#A8743F'; g.beginPath(); roundRect(g, C.x - cw * 0.4, C.y - 70 * k, cw * 0.8, 62 * k, 10); g.fill(); }
      const CAx = CA(), spray = CAx && (CAx.drawSpray || CAx.drawFlames);
      if (spray) {
        g.save(); g.translate(C.x, C.y - (132 - 62) * k);
        try { spray.call(CAx, g, 0.25 + 0.75 * power, this.time, cw * 0.45, clamp(((this._amb && this._amb.darkness) || 0) * 4, 0, 1)); } catch (e) { /* in progress */ }
        g.restore();
      }
      if (power > 0.5 && Math.random() < 0.3 * this.quality) {
        this._coin(C.x + (Math.random() - 0.5) * 24, C.y - 70 * k, 160, 1.0);
      }
    }
    _coin(x, y, sp, life) {   // one coin (or, 1 in 4, a tinted gem) leaping out of the chest
      const gem = Math.random() < 0.25;
      this.fx.push({ k: 'p', sprite: gem ? 'gem' : 'coin', tint: gem ? CONF[(Math.random() * CONF.length) | 0] : null, spin: gem ? null : Math.random() * TAU, x, y,
        vx: (Math.random() - 0.5) * sp, vy: -sp - Math.random() * sp, g: 420, t: 0, life, size: gem ? 16 : 18, rot: gem ? Math.random() * TAU : 0, vr: gem ? 6 : 0 });
    }
    _blinking(dt) {
      this._blinkT -= dt || 0;
      if (this._blinkT <= 0) { this._blink = 0.13; this._blinkT = 2.5 + Math.random() * 3; }
      if (this._blink > 0) { this._blink -= dt || 0; return true; }
      return false;
    }

    /* ---------- title & celebration ---------- */
    _titleScene(w, o) {
      const g = this.g, L = this._L, W = this.W, H = this.H, portrait = H > W, ins = L.ins || {};
      const gy = H - (ins.bottom || 0) - (portrait ? 70 : 34);
      // the little ship and a barrel on the right with a friend peeking (red pirate hat), Kai waving on the left
      const tw = portrait ? 300 : 280;
      const tx = portrait ? W * 0.7 : W - (ins.right || 0) - Math.max(200, W * 0.17);
      if (PK.Assets.has('ship')) this._img('ship', tx - tw / 2 + 40, gy - tw * 200 / 260 - 30 + Math.sin(this.time * 1.3) * 2.5, tw, tw * 200 / 260);
      const bw = portrait ? 250 : 230, bx = tx - (portrait ? 70 : 110), k = bw / SPOT_VB.w;
      const fake = { kind: 'barrel', x: bx, y: gy, w: bw };
      const peek = this._peekY(fake);
      const cyc = this.time % 3.2, rise = cyc < 0.4 ? cyc / 0.4 : cyc < 2.4 ? 1 : cyc < 2.8 ? 1 - (cyc - 2.4) / 0.4 : 0;
      const fs = bw * 0.72, fy = peek + fs * 0.62 - rise * fs * 0.42;
      g.save(); g.beginPath(); g.rect(0, 0, W, peek); g.clip();
      this._friend(w, { id: 1, animal: 'cat', x: bx + 6, y: fy, size: fs, state: 'hidden', clue: { kind: 'hat', value: 'red', color: 'red' } }, 1, true);
      g.restore();
      const sh = Math.sin(this.time * 11) * 0.03 * (rise > 0 && rise < 1 ? 1 : 0);
      g.save(); g.translate(bx, gy); g.rotate(sh);
      if (PK.Assets.has('spot_barrel')) this._img('spot_barrel', -SPOT_VB.ax * k, -SPOT_VB.ay * k, SPOT_VB.w * k, SPOT_VB.h * k);
      else this._placeholderSpot(g, fake, k);
      g.restore();
      // Kai waving
      const ph = portrait ? 290 : 250, pw = ph * 256 / 300;
      const px = portrait ? W * 0.27 : (ins.left || 0) + Math.max(170, W * 0.16);
      const hop = (this.time % 2.4) < 0.5 ? Math.sin((this.time % 2.4) / 0.5 * Math.PI) * 18 : 0;
      g.fillStyle = 'rgba(40,60,30,.2)'; g.beginPath(); g.ellipse(px, gy + 2, pw * 0.36, 12, 0, 0, TAU); g.fill();
      const nm = PK.Assets.has('kai_full_wave') ? 'kai_full_wave' : 'kai_happy';
      if (PK.Assets.has(nm)) this._img(nm, px - pw / 2, gy - hop - ph * 292 / 300, pw, ph);
    }
    _doneScene(w, o, amb) {   // the rainbow beach party: lanterns, the treasure chest bursting coins, fireworks and every friend met
      const g = this.g, L = this._L, W = this.W, H = this.H, t = this.time, portrait = H > W, ins = L.ins || {};
      void amb;   // the backdrop is the rainbow weather (3) with the party boost (weather.setNight)
      this._fwT -= o.dt || 0;
      if (this._fwT <= 0) { this._fwT = 0.7 + Math.random() * 0.6; this.burst('firework', W * (0.12 + Math.random() * 0.76), H * (0.12 + Math.random() * 0.28)); }
      const gy = portrait ? H * 0.38 : H - (ins.bottom || 0) - 50;
      const fxC = portrait ? W / 2 : (ins.left || 0) + Math.max(260, W * 0.27);
      // a row of lit lantern posts behind the party
      const ly = gy - (portrait ? 330 : 300);
      for (let i = 0; i < 5; i++) {
        const u = (i + 0.5) / 5, lx = fxC - 300 + 600 * u, lh = 150, lw = lh * 48 / 120, gyl = gy - 4 - (i % 2) * 6;
        const cy = gyl - lh * (118 - 34) / 120;
        const rg = g.createRadialGradient(lx, cy, 2, lx, cy, 60);
        rg.addColorStop(0, 'rgba(255,226,160,.6)'); rg.addColorStop(1, 'rgba(255,226,160,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(lx, cy, 60, 0, TAU); g.fill();
        if (PK.Assets.has('lantern_on')) this._img('lantern_on', lx - lw / 2, gyl - lh * 118 / 120, lw, lh);
      }
      void ly;
      // the big treasure chest
      const cw = 190, k = cw / 200;
      const rg = g.createRadialGradient(fxC, gy - 60, 10, fxC, gy - 60, 300);
      rg.addColorStop(0, 'rgba(255,240,200,.45)'); rg.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(fxC, gy - 60, 300, 0, TAU); g.fill();
      if (PK.Assets.has('chest')) this._img('chest', fxC - cw / 2, gy - 132 * k, cw, 140 * k);
      const spr = CA() && (CA().drawSpray || CA().drawFlames);
      if (spr) { g.save(); g.translate(fxC, gy - (132 - 62) * k); try { spr.call(CA(), g, 1, t, cw * 0.45, 0); } catch (e) { } g.restore(); }
      if (Math.random() < 0.5 * this.quality) this._coin(fxC + (Math.random() - 0.5) * 30, gy - 70 * k, 210, 1.2);
      // Kai cheering left of the chest, friends dancing on both sides
      const ph = Math.min(portrait ? 270 : 250, H * 0.4), pw = ph * 256 / 300, cyc = t % 1.1, hop = cyc < 0.55 ? Math.sin(cyc / 0.55 * Math.PI) * 26 : 0;
      const pipX = portrait ? fxC - cw * 0.5 - pw * 0.3 : fxC - cw * 0.5 - pw * 0.42;
      const met = [...new Set(w.met && w.met.length ? w.met : (PK.ANIMALS || []))].slice(0, 8);
      const n = met.length, gap = portrait ? 70 : 84;
      // landscape: slots right of the fire up to the done panel (≈ 0.54·W), then left of Pip, then a back row (visual QA P2-6)
      const slots = [];
      if (!portrait) {
        const xr = W - (ins.right || 0) - 50, xl = (ins.left || 0) + 40;
        for (let x = fxC + cw * 0.55 + 40; x <= xr; x += gap) slots.push({ x, y: gy + 14, s: 92, flip: true });
        for (let x = pipX - pw * 0.45 - 30; x >= xl; x -= gap) slots.push({ x, y: gy + 14, s: 92, flip: false });
        for (let x = fxC + cw * 0.55 + 40 + gap / 2; x <= xr && slots.length < n; x += gap) slots.push({ x, y: gy - 38, s: 78, flip: true, back: true });
      }
      const order = [];
      for (let i = 0; i < n; i++) order.push(i);
      if (!portrait) order.sort((a, b) => ((slots[a] && slots[a].back) ? 0 : 1) - ((slots[b] && slots[b].back) ? 0 : 1));   // back row first
      for (const i of order) {
        let fx, fyy, sz = portrait ? 80 : 92, flip = i % 2 === 1;
        if (portrait) { fx = (ins.left || 0) + 40 + (W - (ins.left || 0) - (ins.right || 0) - 80) * (i + 0.5) / n; fyy = gy + 115 + (i % 2) * 18; }
        else { const sl = slots[i]; if (!sl) continue; fx = sl.x; fyy = sl.y; sz = sl.s; flip = sl.flip; }
        if (fx < (ins.left || 0) + 40 || fx > W - (ins.right || 0) - 40) continue;
        const hp = Math.max(0, Math.sin(t * 3.2 + i * 0.9)) * 16;
        this._friend(w, { id: i, animal: met[i], x: fx, y: fyy - hp, size: sz, state: 'dance', wave: hp > 8, flip }, 1, false);
      }
      const nm = PK.Assets.has('kai_cheer') ? 'kai_cheer' : 'kai_idle';
      if (PK.Assets.has(nm)) this._img(nm, pipX - pw / 2, gy + 30 - hop - ph * 292 / 300, pw, ph);
    }

    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((PK.CONFIG && PK.CONFIG.introTime) || 1.8) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * 0.42;
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(60,50,30,.25)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#FFFBF2'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 34); g.fill();
      g.lineWidth = 5; g.strokeStyle = '#D9C9A8'; g.stroke();
      const I = PK.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#7a6a55', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 62, '#1E7A74', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#7a6a55', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#1E7A74', '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 260) fx.splice(0, fx.length - 260);
      const R = Math.random;
      const colOf = c => (c && PK.PALETTE && PK.PALETTE[c]) ? PK.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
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
      } else if (type === 'rustle' || type === 'leaves') {   // a puff of sand (and a palm leaflet / splash) off a hiding place
        const s = this._season, sprites = ['sand', 'sand', 'puff', s === 1 ? 'leaf' : s === 2 ? 'splash' : 'sparkle'];
        const n = Math.round((opt.n || 8) * this.quality);
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (R() - 0.5) * 2.4, sp = 90 + R() * 160;
          const spr = sprites[i % sprites.length];
          fx.push({ k: 'p', sprite: PK.Assets.has(spr) ? spr : 'puff', tint: null, x: x + (R() - 0.5) * (opt.size || 120) * 0.6, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            g: 260, drag: 1.6, t: 0, life: 0.7 + R() * 0.5, size: 16 + R() * 10, rot: R() * TAU, vr: (R() - 0.5) * 10, sway: R() * TAU });
        }
      } else if (type === 'land') {
        for (let i = 0; i < 5; i++) fx.push({ k: 'p', sprite: 'puff', x: x + (R() - 0.5) * 40, y: y - 4, vx: (R() < 0.5 ? -1 : 1) * (50 + R() * 70), vy: -10 - R() * 25, g: 0, drag: 2, t: 0, life: 0.45, size: 18 + R() * 10, rot: 0, vr: 0 });
      } else if (type === 'sparkles') {
        for (let i = 0; i < 26; i++) {
          const a = R() * TAU, sp = 120 + R() * 300;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'sparkle' : 'pstar', tint: CONF[i % CONF.length], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100, g: 220, t: 0, life: 1 + R() * 0.6, size: 20 + R() * 16, rot: R() * TAU, vr: 5 });
        }
      } else if (type === 'butterfly') {
        const col = CONF[(R() * CONF.length) | 0];
        for (let i = 0; i < (opt.n || 1); i++) fx.push({ k: 'bfly', x: x + (R() - 0.5) * 30, y, vx: (R() < 0.5 ? -1 : 1) * (50 + R() * 40), vy: -90 - R() * 40, t: 0, life: 2.4, size: 34, color: i ? CONF[(R() * CONF.length) | 0] : col, ph: R() * TAU });
      } else if (type === 'firework') {
        const col = CONF[(R() * CONF.length) | 0];
        for (let i = 0; i < 28 * this.quality; i++) {
          const a = i / 28 * TAU, sp = 180 + R() * 60;
          fx.push({ k: 'p', sprite: 'sparkle', tint: col, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 90, drag: 1.2, t: 0, life: 1.1 + R() * 0.3, size: 18 + R() * 8, rot: 0, vr: 3 });
        }
        fx.push({ k: 'flash', x, y, t: 0, life: 0.3, size: 90 });
      } else if (type === 'star') {
        fx.push({ k: 'star', x0: x, y0: y, x1: this.hudStar.x, y1: this.hudStar.y, t: -(opt.delay || 0), life: 0.8, size: 70, onDone: opt.onDone });
      } else if (type === 'confetti') {
        const n = Math.round(120 * this.quality);
        for (let i = 0; i < n; i++) {
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'confetti_a' : 'confetti_b', tint: CONF[i % CONF.length], x: R() * this.W, y: -20 - R() * this.H * 0.5, vx: (R() - 0.5) * 60, vy: 60 + R() * 120,
            g: 30, drag: 0.6, t: 0, life: 5 + R() * 2, size: 22 + R() * 12, rot: R() * TAU, vr: (R() - 0.5) * 10, sway: R() * TAU });
        }
      } else if (type === 'hint') {
        const r0 = (opt.size || 110) * 0.6;
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; fx.push({ k: 'p', sprite: 'sparkle', x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0 * 0.6, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 - 20, g: 0, t: 0, life: 0.9, size: 22, rot: 0, vr: 3 }); }
      } else if (type === 'wrong') {
        fx.push({ k: 'ring', x, y, t: 0, life: 0.35, size: (opt.size || 110) * 1.1, color: '255,255,255' });
      } else if (type === 'count') {   // a big numeral floats up while Kai counts
        fx.push({ k: 'num', x, y, t: 0, life: 0.85, text: String(opt.n || '') });
      }
    }
    _fx(dt) {
      const g = this.g, fx = this.fx;
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        f.t += dt;
        if (f.t < 0) continue;
        const u = f.t / f.life;
        if (u >= 1) { if (f.onDone) f.onDone(); fx.splice(i, 1); continue; }
        if (f.k === 'p') {
          f.vy += (f.g || 0) * dt;
          if (f.drag) { f.vx *= 1 - f.drag * dt; f.vy = Math.min(f.vy, 200); if (f.sway != null) { f.sway += dt * 3; f.x += Math.sin(f.sway) * 30 * dt; } }
          f.x += f.vx * dt; f.y += f.vy * dt; f.rot += (f.vr || 0) * dt;
          const al = u > 0.7 ? (1 - u) / 0.3 : 1;
          if (f.spin != null) { f.spin += dt * 12; this._sprite(f.sprite, f.x, f.y, f.size, 0, al, null, false, Math.cos(f.spin)); }
          else if (f.tint) this._tinted(f.sprite, f.tint, f.x, f.y, f.size, f.rot, al);
          else this._sprite(f.sprite, f.x, f.y, f.size, f.rot, al);
        } else if (f.k === 'bfly') {
          f.ph += dt * 3; f.x += (f.vx + Math.sin(f.ph) * 60) * dt; f.y += (f.vy + Math.cos(f.ph * 1.3) * 40) * dt; f.vy *= 1 - 0.6 * dt;
          const al = u > 0.75 ? (1 - u) / 0.25 : 1;
          g.save(); g.globalAlpha *= al; g.translate(f.x, f.y);
          if (CA() && CA().drawButterfly) { try { CA().drawButterfly(g, f.size, this.time + f.ph, f.color); } catch (e) { } }
          else { g.fillStyle = f.color; g.beginPath(); g.ellipse(-8, 0, 9, 13 * Math.abs(Math.sin(this.time * 14)), 0, 0, TAU); g.ellipse(8, 0, 9, 13 * Math.abs(Math.sin(this.time * 14)), 0, 0, TAU); g.fill(); }
          g.restore();
        } else if (f.k === 'flash') {
          g.strokeStyle = `rgba(255,250,220,${0.9 * (1 - u)})`; g.lineWidth = 8 * (1 - u) + 1;
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.25 + 0.6 * u), 0, TAU); g.stroke();
          g.fillStyle = `rgba(255,255,240,${0.55 * (1 - u) * (1 - u)})`; g.beginPath(); g.arc(f.x, f.y, f.size * 0.35 * (1 - u * 0.5), 0, TAU); g.fill();
        } else if (f.k === 'ring') {
          g.strokeStyle = `rgba(${f.color || '255,240,150'},${0.8 * (1 - u)})`; g.lineWidth = 6 * (1 - u) + 1;
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.3 + u * 0.5), 0, TAU); g.stroke();
        } else if (f.k === 'num') {
          const s = easeOutBack(clamp(u * 3, 0, 1)), al = u > 0.6 ? (1 - u) / 0.4 : 1;
          g.save(); g.globalAlpha *= al; g.translate(f.x, f.y - u * 40); g.scale(s, s);
          outlinedText(g, f.text, 0, 0, 84, '#FFD23F', '#7E3F25', 200); g.restore();
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha, sx, sy) {
      const spr = PK.Assets.tinted ? PK.Assets.tinted(name, color, size * this.rs) : PK.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); if (sx != null || sy != null) g.scale(sx == null ? 1 : sx, sy == null ? 1 : sy); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particles(list, layer) {
      if (!list) return;
      const g = this.g;
      for (const p of list) {
        if ((p.layer || 'back') !== layer || p.alpha <= 0.01 || p.kind === 'streak' || p.kind === 'twinkle') continue;
        if (p.kind === 'firefly' || p.sprite === 'firefly') {   // soft warm glow dot
          g.save(); g.globalCompositeOperation = 'lighter';
          const r = (p.size || 14) * 0.9, rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          rg.addColorStop(0, `rgba(255,240,170,${0.9 * p.alpha})`); rg.addColorStop(0.35, `rgba(255,214,120,${0.45 * p.alpha})`); rg.addColorStop(1, 'rgba(255,214,120,0)');
          g.fillStyle = rg; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill(); g.restore();
          continue;
        }
        if (p.kind === 'butterfly' || p.sprite === 'butterfly') {
          if (CA() && CA().drawButterfly) { g.save(); g.globalAlpha *= p.alpha; g.translate(p.x, p.y); try { CA().drawButterfly(g, p.size || 30, this.time + (p.ph || 0), p.color || '#FFD23F'); } catch (e) { } g.restore(); }
          continue;
        }
        const nm = p.sprite === 'star' ? 'pstar' : p.sprite;
        if (p.color) this._tinted(nm, p.color, p.x, p.y, p.size, p.rot || 0, p.alpha, p.sx, p.sy);
        else this._sprite(nm, p.x, p.y, p.size, p.rot || 0, p.alpha, null, false, p.sx, p.sy);
      }
    }

    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX, sx, sy) {
      const g = ctx || this.g;
      const spr = PK.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
      if (!spr) return;
      const k = size / Math.max(spr.width, spr.height);
      const w = spr.width * k, h = spr.height * k;
      const a0 = g.globalAlpha;
      if (alpha != null && alpha < 1) g.globalAlpha = a0 * alpha;
      const scl = (sx != null && sx !== 1) || (sy != null && sy !== 1);
      if (rot || flipX || scl) {
        g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (flipX) g.scale(-1, 1); if (scl) g.scale(sx == null ? 1 : sx, sy == null ? 1 : sy);
        g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
      } else g.drawImage(spr, x - w / 2, y - h / 2, w, h);
      g.globalAlpha = a0;
    }
    _img(name, x, y, w, h) {
      const spr = PK.Assets.sprite(name, Math.max(w, h) * this.rs * 1.5);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g;
      g.strokeStyle = 'rgba(255,0,0,.6)'; g.lineWidth = 2;
      for (const p of w.places || []) {
        const b = w.placeHit && w.placeHit(p.id); if (b) g.strokeRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
        g.strokeStyle = 'rgba(0,160,0,.7)'; g.beginPath(); g.moveTo(p.x - p.w / 2, this._peekY(p)); g.lineTo(p.x + p.w / 2, this._peekY(p)); g.stroke(); g.strokeStyle = 'rgba(255,0,0,.6)';
      }
      const pb = w.pipHit && w.pipHit(); if (pb) g.strokeRect(pb.x - pb.w / 2, pb.y - pb.h / 2, pb.w, pb.h);
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
    }
    /* A Talk-time picture (or answer-button picture): colour = a round gem, shape, starfish, number, letter, animal. */
    drawItemBody(g, it, s) {
      const tk = it.token || it.clue || it, kind = tk.kind === 'dots' ? 'stars' : tk.kind;
      g.save();
      g.lineJoin = 'round';
      if (kind === 'color' || kind === 'hat') {
        const c = PAL(tk.color || tk.value), r = s * 0.36;
        g.fillStyle = c.base; g.strokeStyle = c.dark; g.lineWidth = Math.max(3, s * 0.035);
        g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.stroke();
        // a round polished gem with a gloss
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-r * 0.35, -r * 0.4, r * 0.3, r * 0.18, -0.6, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(r * 0.42, r * 0.3, r * 0.08, 0, TAU); g.fill();
      } else if (kind === 'shape' || kind === 'flag') {
        const c = PAL(tk.color || 'blue'), r = s * 0.36;
        shapePath(g, tk.shape || tk.value, r);
        g.fillStyle = c.base; g.fill(); g.strokeStyle = c.dark; g.lineWidth = Math.max(3, s * 0.035); g.stroke();
      } else if (kind === 'stars' || kind === 'sign') {
        const n = Math.max(1, Math.min(10, +(tk.n != null ? tk.n : tk.value) || 1));
        const pos = DICE[n] || Array.from({ length: n }, (_, i) => [((i % 4) - 1.5) / 1.5, (Math.floor(i / 4) - (Math.ceil(n / 4) - 1) / 2) * 0.9]);
        const sp = s * 0.26, r = n > 6 ? s * 0.09 : s * 0.12;
        for (const [dx, dy] of pos) {
          g.save(); g.translate(dx * sp, dy * sp);
          if (CA() && CA().drawStarfish) { try { CA().drawStarfish(g, r * 2.3); } catch (e) { } }
          else { starPath(g, r); g.fillStyle = '#F2B544'; g.fill(); g.strokeStyle = '#B5781E'; g.lineWidth = Math.max(2, s * 0.022); g.stroke(); }
          g.restore();
        }
      } else if (kind === 'animal' || kind === 'size' || kind === 'ears') {
        const a = tk.animal || (tk.sprite ? String(tk.sprite).replace('animal_', '') : tk.value);
        const sc = tk.scale || (tk.size === 'small' || tk.value === 'small' ? 0.6 : 1);
        const z = s * 0.9 * sc;
        this._sprite('animal_' + a, 0, s * 0.45 - z / 2, z, 0, 1, g);
      } else {
        const txt = String(tk.text != null ? tk.text : tk.value);
        g.fillStyle = '#F2C14E'; g.strokeStyle = '#B5862A'; g.lineWidth = Math.max(3, s * 0.03);
        g.beginPath(); g.arc(0, 0, s * 0.38, 0, TAU); g.fill(); g.stroke();
        outlinedText(g, txt, 0, s * 0.02, s * 0.42, '#4A2E1E', null, s * 0.6);
      }
      g.restore();
    }
  }

  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    const r = PK.render; if (!r) return;
    const saveG = r.g, saveRs = r.rs;
    r.g = g; r.rs = dpr;
    try {
      g.save(); g.translate(cw / 2, ch / 2);
      r.drawItemBody(g, thing, Math.min(ch * 0.95, cw * 0.95));
      g.restore();
    } finally { r.g = saveG; r.rs = saveRs; }
  };
  PK.Renderer = Renderer;
})(window.PK = window.PK || {});
