/* FD.Render — Toto's Jungle Blooms (forked from Suri's Clam Pairs; identifiers still say leaf/card/clam/ledge/tree/Bao for
 * flower bud / branch / jungle tree / Toto). Draws: sky (sun, clouds, sunbeams through the canopy, rain, drips, winter mist),
 * parallax jungle layers in four seasons that scroll as the hornbill swings Toto to the next tree, the giant jungle tree whose
 * flower buds are the memory cards (FD.DoorArt: sprout, bloom, fold, droop, ferns), Toto the little turtle on his mossy stump
 * (SVG body/head + code leg and tail from FD.TotoArt), the tree frog, the gecko and the hummingbird, weather particles and juice
 * (leaf puffs, pollen sparkles, butterflies from every found pair).
 * Logical coordinates (short side 720) × render scale `rs` = device pixels. Positions interpolate with world.alpha. */
(function (FD) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const LA = () => FD.DoorArt;
  const KA = () => FD.TotoArt;
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const FLOOR = { sunny: '#A1C682', breezy: '#A3C78B', rain: '#9FB992', rainbow: '#9CC57D' };
  const CANDY = ['red', 'pink', 'purple', 'blue', 'green', 'orange', 'yellow'];
  // the lollipop's colour: the pair's own colour on colour cards, otherwise a candy colour fixed per pair key
  const candyColour = c => (c.face && c.face.color) || CANDY[[...String(c.key || c.id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % CANDY.length];
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0'];
  const BFLY = ['#3C8DE8', '#FF9A2E', '#FFD23F', '#9B6BE0', '#FF8FC0', '#5FC7C9'];
  const DEF_TREE = { rock: '#C9A878', rockDark: '#9A7B55', sand: '#E6CFA3', ledge: '#B79B74', ledgeDark: '#8A7152', flag: '#E88A5A', fern: '#7FB069', rope: '#CFA968', ropeDark: '#8A6A3E', kind: 'quarry', seed: 1 };
  const ip = (o, k, a) => { if (!o) return undefined; const p = o['_p' + k]; const v = o[k]; return p == null || v == null ? v : lerp(p, v, a); };
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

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
      this._lopt = {};
      this._spr = (n, x, y, s) => this._sprite(n, x, y, s);
      this._leafRects = [];
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      FD.Assets.dropExact();
    }
    _k(layout) { return layout && layout.H > layout.W * 1.6 ? 1.36 : 1; }
    prewarm(layout, mood) {
      const rs = this.rs, k = this._k(layout), m = MOODS[clamp(mood | 0, 0, 3)];
      FD.Assets.exact('far_' + m, Math.round(1200 * k * rs), Math.round(420 * k * rs));
      FD.Assets.exact('mid_' + m, Math.round(1200 * k * rs), Math.round(360 * k * rs));
      FD.Assets.exact('ground_' + m, Math.round(1200 * k * rs), Math.round(260 * k * rs));
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, W = this.W, H = this.H;
      this.lang = o.lang || 'en';
      this.time += o.dt || 0;
      const L = world.layout, a = world.alpha == null ? 1 : world.alpha;
      const amb = weather.ambient || {};
      const mood = o.title ? 0 : o.done ? 3 : clamp(num(amb.mood, world.level | 0) | 0, 0, 3);
      this._mood = mood; this._amb = amb; this._weather = weather;
      const scroll = o.title ? this.time * 6 : (ip(world, 'scroll', a) || 0);
      g.setTransform(rs, 0, 0, rs, 0, 0); g.globalAlpha = 1;
      this._sky(world, weather, amb, L);
      this._jungle(L, mood, scroll, amb);
      if (amb.tint) { g.fillStyle = amb.tint; g.fillRect(0, 0, W, H); }
      const dk = num(amb.darkness, 0);
      if (dk > 0.01) { g.fillStyle = `rgba(40,52,46,${clamp(dk, 0, 0.7)})`; g.fillRect(0, 0, W, H); }
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) this._doneScene(world, o);
      else this._game(world, o, a, weather);
      this._particles(weather.particles, 'front');
      this._fx(o.dt || 0);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug) this._debug(world);
    }
    _sky(world, weather, amb, L) {
      this._wind = num(amb.wind, 0);
      const g = this.g, W = this.W, H = this.H, gy = L.groundY, k = this._k(L);
      const sky = g.createLinearGradient(0, 0, 0, gy);
      sky.addColorStop(0, amb.skyTop || '#9FD4EE'); sky.addColorStop(1, amb.skyBottom || '#F3EFD6');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      if (amb.horizon && /^#[0-9a-f]{6}$/i.test(amb.horizon)) {
        const hz = g.createLinearGradient(0, gy - 620 * k, 0, gy - 140);
        hz.addColorStop(0, amb.horizon + '00'); hz.addColorStop(0.6, amb.horizon + '88'); hz.addColorStop(1, amb.horizon + 'CC');
        g.fillStyle = hz; g.fillRect(0, Math.max(0, gy - 620 * k), W, gy);
      }
      const top = (L.ins ? L.ins.top : 0);
      const st = num(amb.stars, 0);
      if (st > 0.01 && weather.stars && weather.stars.length) {
        g.save(); g.fillStyle = '#FFF8DC';
        for (const q of weather.stars) { g.globalAlpha = st * num(q.a, 1); g.beginPath(); g.arc(q.x, q.y, num(q.r, 1.5), 0, TAU); g.fill(); }
        g.restore();
      } else if (st > 0.01) {   // twinkling stars in the upper sky
        g.save();
        for (let i = 0; i < 70; i++) {
          const x = hash(i) * W, y = top + hash(i + 99) * (gy - 380 * k - top);
          if (y < top) continue;
          const tw = 0.55 + 0.45 * Math.sin(this.time * (1.2 + hash(i + 7) * 2) + i);
          g.globalAlpha = st * tw * (0.5 + 0.5 * hash(i + 3));
          g.fillStyle = '#FFF8DC';
          const r = 1.2 + hash(i + 5) * 1.8;
          g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        }
        g.restore();
      }
      if (num(amb.sun, 0) > 0.01) {
        const sy = Math.max(top + 70, Math.min(H * num(amb.sunY, 0.14), gy - 300 * k));
        this._sprite('sun', this._clearX(L, W * num(amb.sunX, 0.7), sy, 85), sy, 170 * num(amb.sunSize, 1), 0, amb.sun);
      }
      if (num(amb.moon, 0) > 0.01) {
        const my = Math.max(top + 70, Math.min(H * num(amb.moonY, 0.16), gy - 360 * k));
        const mx = this._clearX(L, W * num(amb.moonX, 0.78), my, 70);
        const gl = g.createRadialGradient(mx, my, 10, mx, my, 150);
        gl.addColorStop(0, `rgba(255,248,214,${0.35 * amb.moon})`); gl.addColorStop(1, 'rgba(255,248,214,0)');
        g.fillStyle = gl; g.fillRect(mx - 150, my - 150, 300, 300);
        this._sprite('moon', mx, my, 140, 0, amb.moon);
      }
      for (const c of weather.clouds || []) this._sprite(c.sprite, c.x, c.y, 300 * (c.scale || 1), 0, c.alpha == null ? 1 : c.alpha);
      const birds = weather.birds || (weather.wx && weather.wx.birds) || [];
      if (birds.length) {   // little V silhouettes flying home at sunset
        g.save(); g.strokeStyle = 'rgba(60,40,50,.75)'; g.lineCap = 'round'; g.lineJoin = 'round';
        for (const b of birds) {
          const s = num(b.s, 18) / 2, f = Math.sin(b.flap != null ? b.flap * TAU : this.time * 9) * 0.6;
          g.globalAlpha = b.alpha == null ? 1 : b.alpha;
          g.lineWidth = Math.max(1.6, s * 0.26);
          g.beginPath(); g.moveTo(b.x - s, b.y - s * (0.3 + f)); g.quadraticCurveTo(b.x - s * 0.4, b.y - s * 0.4, b.x, b.y);
          g.quadraticCurveTo(b.x + s * 0.4, b.y - s * 0.4, b.x + s, b.y - s * (0.3 + f)); g.stroke();
        }
        g.restore();
      }
      this._surface(amb);
      this._particles(weather.particles, 'sky');
    }
    _clearX(L, x, y, r) {   // slide a sun / moon disc sideways out of the HUD and the speech bubble (visual QA P2-4)
      const rects = [L && L.hudKeep, L && L.hud, L && L.bubble].filter(q => q && q.w > 0 && q.h > 0);
      for (let it = 0; it < 3; it++) {
        const q = rects.find(q => x + r > q.x && x - r < q.x + q.w && y + r > q.y && y - r < q.y + q.h);
        if (!q) break;
        const left = q.x - r - 12, right = q.x + q.w + r + 12;
        x = (left > r && (x - left < right - x || right > this.W - r)) ? left : (right < this.W - r ? right : left);
      }
      return x;
    }
    _layer(name, w, h, y, off) {
      const rs = this.rs, tw = Math.round(w * rs), th = Math.round(h * rs);
      const tile = FD.Assets.exact(name, tw, th);
      if (!tile) return;
      const g = this.g;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      let x = -Math.round((((off % w) + w) % w) * rs);
      const yy = Math.round(y * rs);
      for (; x < this.canvas.width; x += tw) g.drawImage(tile, x, yy);
      g.restore();
    }
    _jungle(L, mood, scroll, amb) {
      const g = this.g, gy = L.groundY, k = this._k(L), m = MOODS[mood], W = this.W;
      const rb = num(amb.rainbow, 0);
      if (rb > 0.01 && FD.Assets.has('rainbow')) {   // a soft rainbow over the icebergs, behind the far layer (env/rainbow.svg: arc centre (500,500), R 490)
        const R = 0.42 * Math.max(W, this.H), rw = 2 * R * 1000 / 980, rh = rw / 2, cy = gy - 26 - 100 * k - 0.12 * this.H;
        const spr = FD.Assets.sprite('rainbow', rw * this.rs);
        if (spr) { g.save(); g.globalAlpha = 0.55 * Math.min(1, rb); g.drawImage(spr, W / 2 - rw / 2, cy - rh, rw, rh); g.restore(); }
      }
      this._layer('far_' + m, 1200 * k, 420 * k, gy - 26 - 100 * k - 420 * k, scroll * 0.15);
      const mist = num(amb.mist, 0);
      if (mist > 0.01) {   // soft morning mist bands drifting between the far and mid layers
        g.save();
        for (let i = 0; i < 3; i++) {
          const y = gy - 120 * k - i * 90 * k, x = ((this.time * (8 + i * 4) + i * 300) % (W + 600)) - 300;
          const gr = g.createLinearGradient(0, y - 40, 0, y + 40);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(250,253,250,${0.28 * mist})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(0, y - 40, W, 80);
          g.fillStyle = `rgba(250,253,250,${0.15 * mist})`;
          g.beginPath(); g.ellipse(x, y, 320, 34, 0, 0, TAU); g.fill();
        }
        g.restore();
      }
      this._layer('mid_' + m, 1200 * k, 360 * k, gy - 26 - 360 * k, scroll * 0.4);
      const rays = num(amb.rays, 0);
      if (rays > 0.01) {   // light shafts slanting down from the surface, gently swaying (DESIGN §8)
        const rc = /^#[0-9a-f]{6}$/i.test(amb.raysColor || '') ? amb.raysColor : '#FFF4C8';
        const R0 = parseInt(rc.slice(1, 3), 16), G0 = parseInt(rc.slice(3, 5), 16), B0 = parseInt(rc.slice(5, 7), 16);
        const n = W > 1100 ? 6 : 5;
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < n; i++) {
          const x0 = W * (-0.05 + i / (n - 0.6)) + Math.sin(this.time * 0.25 + i * 1.3) * 26, w0 = 40 + 50 * hash(i + 1);
          const al = rays * (0.07 + 0.035 * Math.sin(this.time * 0.7 + i * 1.7));
          const gr = g.createLinearGradient(0, 0, 0, gy);
          gr.addColorStop(0, `rgba(${R0},${G0},${B0},${al})`); gr.addColorStop(0.7, `rgba(${R0},${G0},${B0},${al * 0.35})`); gr.addColorStop(1, `rgba(${R0},${G0},${B0},0)`);
          g.fillStyle = gr;
          const sl = 0.32 * gy;
          g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + w0, 0); g.lineTo(x0 + w0 * 2.2 + sl, gy); g.lineTo(x0 + sl, gy); g.closePath(); g.fill();
        }
        g.restore();
      }
      this._layer('ground_' + m, 1200 * k, 260 * k, gy - 30 - 40 * k, scroll);
      const fillY = gy - 30 + 220 * k;
      if (fillY < this.H) { g.fillStyle = FLOOR[m]; g.fillRect(0, fillY - 1, W, this.H - fillY + 1); }
      this._caustics(gy, num(amb.caustics, 0), scroll);
    }
    _caustics(gy, cs, scroll) {   // dancing net of light on the sand (noon strongest)
      if (cs < 0.02) return;
      const g = this.g, W = this.W, H = this.H, t = this.time, y0 = gy - 40;
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      g.strokeStyle = `rgba(255,255,235,${0.16 * cs})`;
      const step = 46;
      for (let row = 0; y0 + row * 22 < H; row++) {
        const y = y0 + row * 22, persp = 0.6 + 0.4 * row / 6;
        g.lineWidth = 2 + persp * 1.5;
        g.beginPath();
        for (let x = -step; x < W + step; x += step * persp) {
          const ph = (x + scroll * 0.9) * 0.05 + row * 1.7;
          const yy = y + Math.sin(ph + t * 1.6) * 6 + Math.sin(ph * 0.6 - t * 1.1) * 4;
          const xx = x + Math.sin(t * 0.9 + row + x * 0.01) * 8;
          if (x === -step) g.moveTo(xx, yy); else g.quadraticCurveTo(xx - step * 0.25 * persp, yy - 7 * Math.sin(ph * 1.3 + t), xx, yy);
        }
        g.stroke();
      }
      g.restore();
    }
    _surface(amb) {   // the water surface: a bright wavy shimmer band along the very top
      const sf = num(amb.surface, 0); if (sf < 0.02) return;
      const g = this.g, W = this.W, t = this.time, night = num(amb.night, 0);
      const gr = g.createLinearGradient(0, 0, 0, 70);
      gr.addColorStop(0, `rgba(255,255,255,${(0.32 - 0.16 * night) * sf})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 70);
      g.save(); g.strokeStyle = `rgba(255,255,255,${(0.5 - 0.25 * night) * sf})`; g.lineWidth = 2.5;
      for (let k2 = 0; k2 < 2; k2++) {
        g.beginPath();
        for (let x = 0; x <= W + 20; x += 20) {
          const y = 10 + k2 * 12 + Math.sin(x * 0.025 + t * (1.4 + k2 * 0.5)) * 3 + Math.sin(x * 0.011 - t * 0.8) * 2;
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.globalAlpha = k2 ? 0.5 : 1; g.stroke();
      }
      g.restore();
    }

    /* ---------- the round ---------- */
    _game(w, o, a, weather) {
      const L = w.layout;
      const sT = w.phase === 'scroll' ? clamp(num(ip(w, 'scrollT', a), 1), 0, 1) : 1;
      this._leafRects.length = 0;
      // swinging across: Bao stays in FRONT so the swing reads (no taps are possible during the scroll, so briefly
      // passing over a picture is harmless — QA: drawn behind she was almost invisible)
      const behind = false;
      if (behind) this._bao(w, o, a);
      if (w.prevBuilding && w.phase === 'scroll') this._tree(w.prevBuilding, num(w.prevDx, -sT * this.W), true, a, w);
      if (L.grid && L.grid.building && w.building) {
        this._tree({ building: w.building, rect: L.grid.building, grid: L.grid, cards: w.cards }, w.phase === 'scroll' ? num(w.buildingDx, (1 - sT) * this.W) : 0, false, a, w);
      } else if (w.lastBuilding) this._tree(w.lastBuilding, 0, true, a, w);
      const cr = w.critter;
      if (cr && cr.type === 'trike') this._trike(cr, a);
      if (!behind) this._bao(w, o, a);
      if (cr && cr.type === 'ptero_baby') this._pteroBaby(cr, a);
      if (cr && cr.type === 'dragonfly') this._dfly(cr, a);
    }
    _tree(B, dx, frozen, a, w) {
      const art = LA(); if (!art || !B || !B.rect) return;
      const g = this.g, R = B.rect;
      if (R.x + dx > this.W + 80 || R.x + R.w + dx < -80) return;
      const r = Object.assign({}, R, { x: R.x + dx });
      if (R.rows) r.rows = R.rows.map((q, ri) => Object.assign({}, q, { x0: q.x0 + dx, x1: q.x1 + dx,
        pods: (B.cards || []).filter(c => c.row === ri).map(c => c.x + dx) }));   // docking pads under the pods (DoorArt)
      if (B.cards && B.cards[0] && !r.cw) r.cw = B.cards[0].w;
      const tree = B.building || DEF_TREE;
      const amb = this._amb || {};
      const cheer = frozen ? 1 : num(w.cheer, 0);
      const night = 0;
      g.fillStyle = 'rgba(20,18,50,.22)'; g.beginPath(); g.ellipse(r.x + r.w / 2, r.y + r.h, r.w * 0.55, 10, 0, 0, TAU); g.fill();
      if (art.drawTree) art.drawTree(g, r, tree, { light: frozen ? 0.5 : cheer, t: this.time, night, season: this._mood, sway: 0 });
      if (cheer > 0.01 && art.drawGarland) {
        g.save(); g.globalAlpha = clamp(cheer * 1.5, 0, 1);
        art.drawGarland(g, r.x + 10, r.y - (r.roofH || 30) * 0.35, r.x + r.w - 10, r.y - (r.roofH || 30) * 0.35, this.time);
        g.restore();
      }
      for (const c of B.cards || []) this._leaf(c, tree, dx, frozen, a, cheer, night, B.grid);
    }
    _leaf(c, tree, dx, frozen, a, cheer, night, grid) {   // one candy card on its wafer shelf (DESIGN §1.1/§1.2, MECHANICS §2)
      const g = this.g, art = LA();
      const deal = frozen ? 1 : num(c.deal, 1);
      if (deal <= 0) return;                       // still in Toto's deck
      const cx = (frozen ? c.x : num(ip(c, 'x', a), c.x)) + dx;
      if (cx + c.w < -40 || cx - c.w > this.W + 40) return;
      const px = (frozen ? num(c.px, c.x) : num(ip(c, 'px', a), num(c.px, c.x))) + dx;
      const py = frozen ? num(c.py, c.y + c.h / 2) : num(ip(c, 'py', a), num(c.py, c.y + c.h / 2));
      const open = frozen ? (c.state === 'matched' ? 1 : num(c.open, 0)) : num(ip(c, 'open', a), 0);
      const swing = frozen ? 0 : clamp(num(ip(c, 'swing', a), 0), -0.2, 0.2);
      const hop = frozen ? 0 : Math.max(0, num(ip(c, 'hop', a), 0));
      const squash = frozen ? 0 : clamp(num(ip(c, 'squash', a), 0), -0.3, 0.6);
      const O = this._lopt;
      O.light = clamp(num(c.light, 0) + (c.state === 'matched' ? cheer * 0.3 : 0), 0, 1);
      O.glow = num(c.glow, 0);
      O.bloom = 0; O.noFern = true; O.squash = 0; O.season = this._mood; O.fern = tree.fern;
      O.bounce = frozen ? 0 : num(ip(c, 'bounce', a), 0);
      O.wiggle = num(c.wiggle, 0); O.night = night; O.t = this.time; O.seed = c.seed || 0;
      O.sprite = this._spr; O.alpha = c.alpha == null ? 1 : c.alpha;
      O.axis = c.axis || 'x'; O.fdir = c.fdir || 1; O.lift = clamp(hop / (0.16 * c.h), 0, 1.5); O.shadow = true;
      const grow = frozen ? 1 : clamp(num(ip(c, 'grow', a), deal), 0, 1.2);   // the sprout (DESIGN §1.2)
      if (grow <= 0.001) return;
      O.droop = frozen ? 0 : clamp(num(ip(c, 'droop', a), 0), 0, 1); O.grow = 1;
      const drot = frozen ? 0 : num(ip(c, 'dealRot', a), 0);
      // soft contact shadow on the shelf, smaller while the card is in the air
      const shk = Math.min(1, grow) / (1 + hop / (0.25 * c.h));
      g.fillStyle = `rgba(60,50,30,${0.16 * shk})`;
      g.beginPath(); g.ellipse(px, py - 1, c.w * 0.36 * shk, c.h * 0.035 * shk, 0, 0, TAU); g.fill();
      g.save(); g.translate(px, py - hop); g.rotate(swing + drot);
      g.scale(grow * (1 + 0.5 * squash), grow * (1 - squash));
      g.translate(0, -c.h / 2);
      if (art && art.drawLeaf) art.drawLeaf(g, c.w, c.h, c.face, open, O);
      g.restore();
      // the lollipop pops up out of the shelf (shelf-fixed), drawn after the card so its head reads
      const bloom = frozen ? num(c.bloom, c.state === 'matched' ? 1 : 0) : num(ip(c, 'bloom', a), 0);
      if (bloom > 0.01 && art && art.drawFern) art.drawFern(g, px + 0.36 * c.w, py, 0.5 * c.h, bloom, this._mood, candyColour(c), this.time);
      if (!frozen) this._leafRects.push({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h });
    }
    _pteroBaby(p, a) {   // 128 box, feet (64, 120), drawn 96 px
      const x = ip(p, 'x', a), y = ip(p, 'y', a), s = 96;
      const flying = p.state === 'fly' || p.state === 'away' || p.state === 'enter' || p.state === 'leave' || p.state === 'hop';
      const spr = FD.Assets.sprite(flying && num(p.flap, 0) > 0.5 ? 'ptero_baby_flap' : 'ptero_baby', s * this.rs);
      if (!spr) return;
      const g = this.g, f = (p.face || 1) < 0 ? -1 : 1;
      g.save(); g.globalAlpha *= p.alpha == null ? 1 : p.alpha;
      g.translate(x, y); g.rotate(num(ip(p, 'rot', a), 0) + num(p.bob, num(p.peck, 0)) * 0.2 * f);
      g.scale(num(p.sx, 1) * f, num(p.sy, 1));
      g.drawImage(spr, -s / 2, -s * 120 / 128, s, s);
      g.restore();
    }
    _trike(p, a) {   // 192×128 box, feet (96, 122), drawn 144 × 96
      const x = ip(p, 'x', a), gy0 = ip(p, 'y', a), hy = num(ip(p, 'hy', a), 0), y = gy0 - hy, sw = 144, sh = 96;
      const air = hy > 2 || p.state === 'jump' || p.air;
      const spr = FD.Assets.sprite(air ? 'trike_hop' : 'trike', sw * this.rs);
      const g = this.g, f = (p.face || 1) < 0 ? -1 : 1;
      g.fillStyle = 'rgba(60,40,20,.22)'; g.beginPath(); g.ellipse(x, gy0 - 2, 46 / (1 + hy / 80), 7, 0, 0, TAU); g.fill();
      if (!spr) return;
      const nod = num(p.nod, num(p.croak, 0));
      g.save(); g.translate(x, y); g.rotate(num(ip(p, 'rot', a), 0) + nod * 0.08 * f); g.scale(num(p.sx, 1) * f, num(p.sy, 1));
      g.drawImage(spr, -sw * 96 / 192, -sh * 122 / 128, sw, sh);
      g.restore();
    }
    _dfly(b, a) {   // the big shimmering dragonfly (88 px, centred)
      const x = ip(b, 'x', a), y = ip(b, 'y', a), s = 88;
      const g = this.g;
      g.save(); g.globalAlpha *= b.alpha == null ? 1 : b.alpha; g.translate(x, y); g.rotate(num(ip(b, 'rot', a), 0));
      const spr = FD.Assets.sprite('dragonfly', s * this.rs);
      if (spr) {
        const buzz = 1 + 0.06 * Math.sin(num(b.flap, this.time * 150));
        g.scale(buzz, 1); g.drawImage(spr, -s / 2, -s / 2, s, s);
      } else { const art = LA(); if (art && art.drawButterfly) art.drawButterfly(g, b.color || 'blue', s, num(b.flap, this.time * 20)); }
      g.restore();
    }

    /* ---------- Bao ---------- */
    _bao(w, o, a) {
      const L = w.layout, G = w.bao || {}, LG = L.bao;
      if (!LG) return;
      const h = LG.h, g = this.g;
      const V = G.vine;
      const head = this._baoHead(G, o);
      // the log she sits on (stays put; a new log comes with the new tree)
      const sT = w.phase === 'scroll' ? clamp(num(ip(w, 'scrollT', a), 1), 0, 1) : 1;
      this._log(LG.x + (w.phase === 'scroll' ? -sT * this.W : 0), LG.y, h);
      if (w.phase === 'scroll') this._log(LG.x + (1 - sT) * this.W, LG.y, h);
      if (V) this._liana(V, a);
      if (G.hang && V) { this._baoHang(G, V, h, head, a); return; }
      const hop = num(ip(G, 'hop', a), 0);
      const lean = num(ip(G, 'lean', a), 0), flip = num(ip(G, 'flipRot', a), 0), sq = clamp(num(G.squash, 0), -0.3, 0.3);
      // shadow on the log top
      const shk = 1 / (1 + hop / 60);
      g.fillStyle = `rgba(40,30,20,${0.2 * shk})`;
      g.beginPath(); g.ellipse(LG.x + num(ip(G, 'dx', a), 0), LG.y - 2, h * 0.3 * shk, h * 0.045 * shk, 0, 0, TAU); g.fill();
      const body = hop > 6 || Math.abs(flip) > 0.05 ? 'toto_body_hop' : 'toto_body_sit';
      const k = h / 256;
      const AN = (KA() && KA().ANCHORS) || {};
      const B = AN.body || { feet: [128, 244], socket: [128, 118], shoulder: [152, 136], tail: [84, 220] };
      const Hd = AN.head || { joint: [96, 172] };
      const hs = (AN.headScale || 0.62) * h / 192;
      // local frame: origin at the feet, body rotated by the lean and the backflip
      const fx = LG.x + num(ip(G, 'dx', a), 0), fy = LG.y - hop;
      const rot = lean + flip, pivotY = -0.42 * h;
      const toWorld = (lx, ly) => {   // lean about the feet + flip about the body centre
        let x = lx, y = ly - pivotY; const cf = Math.cos(flip), sf = Math.sin(flip);
        let x2 = x * cf - y * sf, y2 = x * sf + y * cf; y2 += pivotY;
        const cl = Math.cos(lean), sl = Math.sin(lean);
        return { x: fx + x2 * cl - y2 * sl, y: fy + x2 * sl + y2 * cl };
      };
      g.save(); g.translate(fx, fy); g.rotate(lean); g.translate(0, pivotY); g.rotate(flip); g.translate(0, -pivotY);
      g.scale(1 + sq, 1 - sq);
      const ka = KA();
      const tl = { x: (B.tail[0] - B.feet[0]) * k, y: (B.tail[1] - B.feet[1]) * k };
      if (ka && ka.drawTail) ka.drawTail(g, tl.x, tl.y, h, num(G.tail, this.time * 2), { side: -1 });
      if (ka && ka.drawScarf && B.scarf) ka.drawScarf(g, (B.scarf[0] - B.feet[0]) * k, (B.scarf[1] - B.feet[1]) * k, h, this.time * 3, { side: -1, wind: clamp(Math.abs(num(this._wind, 0)) / 45, 0, 2) });
      const spr = FD.Assets.sprite(body, h * this.rs) || FD.Assets.sprite('toto_body_sit', h * this.rs);
      if (spr) g.drawImage(spr, -B.feet[0] * k, -B.feet[1] * k, h, h);
      const sk = { x: (B.socket[0] - B.feet[0]) * k, y: (B.socket[1] - B.feet[1]) * k };
      const hsp = FD.Assets.sprite(head, 192 * hs * this.rs) || FD.Assets.sprite('toto_head_idle', 192 * hs * this.rs);
      const tilt = ka && ka.headTilt ? num(ka.headTilt(lean, G.lookX, G.lookY, fx, fy - 0.6 * h), 0) : 0;
      if (hsp) {
        g.save(); g.translate(sk.x, sk.y); g.rotate(clamp(tilt - lean * 0.5, -0.35, 0.35));
        g.drawImage(hsp, -Hd.joint[0] * hs, -Hd.joint[1] * hs, 192 * hs, 192 * hs);
        g.restore();
      }
      g.restore();
      // the pointing arm (screen angle), drawn last; clamp so the hand never lands on a leaf
      if (ka && ka.drawArm) {
        const own = Math.abs(flip) > 0.05 || G.shX == null || !G.armLen;
        const sh = own ? toWorld((B.shoulder[0] - B.feet[0]) * k, (B.shoulder[1] - B.feet[1]) * k) : { x: G.shX, y: G.shY };
        const ang = num(ip(G, 'armA', a), 1.0);
        const ext = clamp(num(G.armExt, 0), 0, 1);
        let len = own ? h * (0.3 + 0.16 * ext) : num(ip(G, 'armLen', a), h * 0.3);
        for (let i = 0; i < 6; i++) {
          const hx = sh.x + Math.cos(ang) * len, hy = sh.y + Math.sin(ang) * len;
          if (!this._leafRects.some(r => hx > r.x - 8 && hx < r.x + r.w + 8 && hy > r.y - 8 && hy < r.y + r.h + 8)) break;
          len *= 0.82;
        }
        ka.drawArm(g, sh.x, sh.y, Math.abs(flip) > 0.05 ? ang + flip : ang, len, { point: ext > 0.4, scale: h / 150 });
      }
      void rot;
    }
    _baoHang(G, V, h, head, a) {
      const g = this.g, ka = KA();
      const AN = (ka && ka.ANCHORS) || {};
      const HG = AN.hang || { hand: [128, 18], socket: [128, 118], tail: [84, 200] };
      const Hd = AN.head || { joint: [96, 172] };
      const k = h / 256, hs = (AN.headScale || 0.62) * h / 192;
      const hx = num(ip(V, 'hx', a), V.hx), hy = num(ip(V, 'hy', a), V.hy);
      const ang = num(ip(V, 'ang', a), 0);
      const px = num(V.px, hx), py = num(V.py, -60);
      void px; void py;
      g.save(); g.translate(hx, hy); g.rotate(ang);
      const tl = { x: (HG.tail[0] - HG.hand[0]) * k, y: (HG.tail[1] - HG.hand[1]) * k };
      if (ka && ka.drawTail) ka.drawTail(g, tl.x, tl.y, h, num(G.tail, this.time * 3), { side: -1, hang: true });
      if (ka && ka.drawScarf && HG.scarf) ka.drawScarf(g, (HG.scarf[0] - HG.hand[0]) * k, (HG.scarf[1] - HG.hand[1]) * k, h, this.time * 4, { side: -1, hang: true, wind: 2 });
      const spr = FD.Assets.sprite('toto_body_hang', h * this.rs);
      if (spr) g.drawImage(spr, -HG.hand[0] * k, -HG.hand[1] * k, h, h);
      const hsp = FD.Assets.sprite(head, 192 * hs * this.rs);
      if (hsp) g.drawImage(hsp, (HG.socket[0] - HG.hand[0]) * k - Hd.joint[0] * hs, (HG.socket[1] - HG.hand[1]) * k - Hd.joint[1] * hs, 192 * hs, 192 * hs);
      if (ka && ka.drawHangPaws) ka.drawHangPaws(g, 0, 0, h);
      g.restore();
    }
    _liana(V, a) {   // the pterosaur's rope Bao swings on: from its feet (px, py) to the rope end (his paws while held)
      const g = this.g, al = clamp(num(ip(V, 'alpha', a), 1), 0, 1);
      if (al < 0.02) return;
      const px = num(ip(V, 'px', a), 0), py = num(ip(V, 'py', a), num(V.py, 40));
      const ex = num(ip(V, 'ex', a), num(V.hx, px)), ey = num(ip(V, 'ey', a), num(V.hy, py + 200));
      const RC = (KA() && KA().ANCHORS && KA().ANCHORS.rope) || { fill: '#CFA968', dark: '#8A6A3E' };
      g.save(); g.globalAlpha *= al;
      this._rope(px, py, ex, ey, RC);
      const flapping = V.phase !== 'done' || num(V.fly, 0) > 0;
      this._ptero(px, py, flapping, num(V.fly, 0));
      g.restore();
    }
    _rope(x0, y0, x1, y1, RC) {   // the manta's kelp rope: a gently waving olive stalk with little leaves
      const g = this.g, dx = x1 - x0, dy = y1 - y0, L0 = Math.hypot(dx, dy) || 1, nx = -dy / L0, ny = dx / L0, N = 14, t = this.time;
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, wv = Math.sin(u * Math.PI) * (2.2 * Math.sin(u * 6 - t * 2.4));
        pts.push([x0 + dx * u + nx * wv, y0 + dy * u + ny * wv + Math.sin(u * Math.PI) * 6]);
      }
      g.lineCap = 'round'; g.lineJoin = 'round';
      const path = () => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i <= N; i++) g.lineTo(pts[i][0], pts[i][1]); };
      path(); g.strokeStyle = RC.dark; g.lineWidth = 7; g.stroke();
      path(); g.strokeStyle = RC.fill; g.lineWidth = 4; g.stroke();
      g.strokeStyle = RC.leaf || '#F4E9D6'; g.lineWidth = 3; g.lineCap = 'butt';   // knitted scarf: cream stripes across the rope
      for (let i = 1; i < N; i++) {
        const [x, y] = pts[i], [xa, ya] = pts[i - 1], an = Math.atan2(y - ya, x - xa) + Math.PI / 2, c = Math.cos(an) * 3.2, s2 = Math.sin(an) * 3.2;
        g.beginPath(); g.moveTo(x - c, y - s2); g.lineTo(x + c, y + s2); g.stroke();
      }
      g.lineCap = 'round';
      const [ex, ey] = pts[N];   // two fringe tassels at the end
      g.strokeStyle = RC.fill; g.lineWidth = 2.4;
      for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + sd * 4 + Math.sin(t * 3 + sd) * 2, ey + 9); g.stroke(); }
    }
    _ptero(fx, fy, flapping, fly) {   // carrier pterosaur, feet anchor (128, 158) of 256×192, drawn 170 px wide
      const AN = (KA() && KA().ANCHORS && KA().ANCHORS.ptero) || { w: 256, h: 192, feet: [128, 158] };
      const w = 220, k = w / AN.w, h = AN.h * k;   // the manta glides: slow, deep wing beats
      const up = flapping ? Math.sin(this.time * 3.2) > 0.35 : false;
      const spr = FD.Assets.sprite(up ? 'ptero_flap' : 'ptero', w * this.rs);
      if (!spr) return;
      const g = this.g, bob = flapping ? Math.sin(this.time * 3.2) * 5 : 0;
      g.save(); g.translate(fx, fy + bob); g.rotate(clamp(fly * 0.5, 0, 0.35) * -1);
      g.drawImage(spr, -AN.feet[0] * k, -AN.feet[1] * k, w, h);
      g.restore();
    }
    _log(x, y, h) {
      if (x < -h * 2 || x > this.W + h * 2) return;
      const w = h * 1.35, hh = w * 140 / 320;
      const spr = FD.Assets.sprite('log', w * this.rs);
      if (!spr) { this.g.fillStyle = '#7A5A3E'; this.g.beginPath(); roundRect(this.g, x - w / 2, y, w, hh * 0.7, 20); this.g.fill(); return; }
      this.g.drawImage(spr, x - w / 2, y - hh * 34 / 140, w, hh);
    }
    _baoHead(G, o) {
      const m = (G.moodT || 0) > 0 ? G.mood : 'idle';
      if (m === 'happy' || m === 'cheer' || m === 'think' || m === 'oops') return 'toto_head_' + m;
      if (o.speaking && Math.floor(this.time / 0.15) % 2 === 0) return 'toto_head_talk';
      if ((G.blink || 0) > 0.5) return 'toto_head_blink';
      return 'toto_head_idle';
    }

    /* ---------- title & celebration ---------- */
    _miniTree(cx, groundY, cw, faces, opens, lights, tree, swingT) {   // a one-row dig site (title, celebration)
      const art = LA(); if (!art || !art.drawLeaf) return null;
      const g = this.g, ch = cw, gap = Math.max(18, cw * 0.18), gapY = Math.max(34, 0.30 * cw), pad = Math.max(26, cw * 0.22);
      const n = faces.length, rowW = n * cw + (n - 1) * gap;
      const ledgeY = groundY - 0.16 * cw - 26;
      const top = ledgeY - ch - gapY - pad * 0.4;
      const r = { x: cx - rowW / 2 - pad, y: top, w: rowW + 2 * pad, h: groundY + 4 - top, roofH: cw * 0.30, pad, door: null, cw,
        rows: [{ y: ledgeY, ye: ledgeY, top: ledgeY - ch, sag: 0, thick: 0.16 * cw, x0: cx - rowW / 2 - Math.min(0.3 * cw, pad), x1: cx + rowW / 2 + Math.min(0.3 * cw, pad) }] };
      if (art.drawTree) art.drawTree(g, r, tree, { light: 0.3, t: this.time, night: 0, season: this._mood, sway: 0 });
      for (let i = 0; i < n; i++) {
        const lx = cx - rowW / 2 + cw / 2 + i * (cw + gap);
        const o = opens[i], hop = o > 0.02 && o < 0.98 ? Math.sin(clamp(o, 0, 1) * Math.PI) * 0.06 * ch : 0;
        if (lights[i] && art.drawFern) art.drawFern(g, lx + 0.4 * cw, ledgeY, 0.6 * ch, 1, this._mood, CANDY[i % CANDY.length], this.time);
        const O = { light: lights[i] || 0, bloom: 0, noFern: true, season: this._mood, fern: tree.fern, sprite: this._spr, t: this.time, night: 0, seed: i * 37 };
        g.save(); g.translate(lx, ledgeY - hop); g.rotate(Math.sin(this.time * 3.1 + i * 1.3) * 0.03 * (swingT == null ? 1 : swingT));
        g.translate(0, -ch / 2);
        art.drawLeaf(g, cw, ch, faces[i], o, O);
        g.restore();
      }
      return r;
    }
    _hangingBao(x, topY, hgt, t, ax, ay) {   // the title Bao hanging from the pterosaur's rope (the pterosaur's feet at (ax, ay))
      const g = this.g, sway = Math.sin(t * 1.3) * 0.06, w = hgt * 320 / 480;
      const hx = x - w / 2 + w * 0.12, hy = topY + hgt * 0.03;   // where the liana meets the sprite's own vine
      const RC = (KA() && KA().ANCHORS && KA().ANCHORS.rope) || { fill: '#CFA968', dark: '#8A6A3E' };
      g.save();
      this._rope(ax, ay, hx, hy, RC);
      this._ptero(ax, ay, true, 0);
      g.translate(hx, hy); g.rotate(sway); g.translate(-hx, -hy);
      const spr = FD.Assets.sprite('toto_title', hgt * this.rs);
      if (spr) g.drawImage(spr, x - w / 2, topY, w, hgt);
      g.restore();
    }
    _titleScene(w, o) {
      const L = w.layout, W = this.W, H = this.H, portrait = H > W;
      const cw = portrait ? 104 : 88;
      const cx = portrait ? W * 0.64 : W - L.ins.right - Math.max(200, W * 0.18);
      const faces = [{ kind: 'color', value: 'red', color: 'red', obj: 'tractor' }, { kind: 'animal', value: 'cow', sprite: 'animal_cow' }, { kind: 'shape', value: 'star', shape: 'star', color: 'blue' }];
      const opens = [0, 1, 2].map(i => {
        const ph = (this.time * 0.3 + i / 3) % 1;
        if (ph < 0.14) return easeOutBack(ph / 0.14);
        if (ph < 0.55) return 1;
        if (ph < 0.68) return 1 - (ph - 0.55) / 0.13;
        return 0;
      });
      const r = this._miniTree(cx, L.groundY, cw, faces, opens, [0, 0, 0], DEF_TREE);
      if (portrait && r) {   // Bao hangs from the left end of the tree's branch
        const hgt = Math.min(340, W * 0.46), sw = hgt * 320 / 480;
        const gx = Math.max(L.ins.left + sw / 2 + 6, r.x - sw / 2 + 24), topY = Math.min(r.y - r.roofH * 0.2 + 30, H - L.ins.bottom - 10 - hgt);   // whole Toto on screen (visual QA P2-1)
        this._hangingBao(gx, topY, hgt, this.time, gx - sw / 2 + sw * 0.12 + 40, Math.max(L.ins.top + 60, topY - 150));
      } else {
        // the pterosaur hovers right above Bao, just below the language pills (≈ 84 CSS px tall, top-left corner)
        const css = Math.min(this.canvas.clientWidth || W, this.canvas.clientHeight || H) || H;
        const pillsBottom = L.ins.top + 84 * Math.min(H, W) / css;
        const ay = pillsBottom + 132, topY = Math.max(H * 0.37, ay + 46);
        const hgt = Math.max(240, Math.min(H * 0.5, 380, L.groundY + 30 - topY)), sw = hgt * 320 / 480;
        const gx = L.ins.left + W * 0.03 + sw / 2;
        this._hangingBao(gx, topY, hgt, this.time, gx - sw * 0.38 + 26, ay);
      }
    }
    _doneScene(w, o) {   // the night jungle party: a tree full of glowing leaves with what the child found
      const L = w.layout, W = this.W, H = this.H, t = this.time, portrait = H > W;
      const all = w.collected || [], col = [];
      for (let i = 0; i < Math.min(5, all.length); i++) col.push(all[Math.floor((i + 0.5) * all.length / Math.min(5, all.length))]);
      const faces = col.length ? col.map(p => p.faceA) : [{ kind: 'color', value: 'red', color: 'red', obj: 'kite' }, { kind: 'animal', value: 'pig', sprite: 'animal_pig' }, { kind: 'shape', value: 'heart', shape: 'heart', color: 'purple' }];
      const compact = !!(o && o.compact);
      const hgt = Math.min(H * (compact ? 0.5 : 0.3), 400);
      const lh = Math.min(portrait ? 230 : 180, hgt * 0.6);   // Bao's body height
      const gx = L.ins.left + Math.max(100, lh * 0.95);
      const left = gx + lh * 0.85, right = compact ? W * 0.5 : W - L.ins.right - 24;
      const per = Math.min(portrait ? 3 : 4, faces.length);
      const row = faces.slice(0, per);
      const cw = Math.min(portrait ? 140 : 116, (right - left) / (row.length * 1.25 + 0.6));
      const bw = row.length * cw + (row.length - 1) * Math.max(18, cw * 0.18) + 2 * Math.max(26, cw * 0.24);
      this._miniTree(left + bw / 2, L.groundY, cw, row.map(f => Object.assign({}, f)), row.map(() => 1), row.map(() => 1),
        Object.assign({}, DEF_TREE, { rock: '#B9A58A', flag: '#5BB8B0', kind: 'mesa', seed: 9 }));
      // Bao dances on his boulder, a backflip every few seconds
      const cyc = t % 2.4, flip = cyc < 0.7 ? -TAU * (cyc / 0.7) : 0, hop = cyc < 0.7 ? Math.sin(cyc / 0.7 * Math.PI) * 60 : Math.abs(Math.sin(t * 5)) * 8;
      const fake = { layout: { bao: { x: gx, y: L.groundY + 10, h: lh }, groundY: L.groundY },
        bao: { hop, flipRot: flip, lean: 0, armA: -1.2, armExt: 1, mood: 'cheer', moodT: 1, tail: t * 3 }, phase: 'done' };
      this._leafRects.length = 0;
      this._bao(fake, {}, 1);
    }

    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, L = w.layout;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((FD.CONFIG && FD.CONFIG.introTime) || 1.8) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = clamp((L.board ? L.board.y + L.board.h * 0.45 : this.H * 0.45), L.ins.top + 120, this.H - 300);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(70,50,30,.28)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#FFF8EA'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 34); g.fill();
      g.lineWidth = 5; g.strokeStyle = '#E2BE85'; g.stroke();
      const I = FD.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#5f6a4a', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 62, '#3F8F8A', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#5f6a4a', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#3F8F8A', '#ffffff', 160);
      }
      g.restore();
    }

    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random;
      if (type === 'pop') {   // a found leaf: warm flash + sparkles + a few pollen-coloured confetti
        const C = LA() && LA().COLORS && LA().COLORS[opt.color];
        const col = C ? (C.base || C.fill) : CONF[(R() * CONF.length) | 0], size = opt.size || 110;
        fx.push({ k: 'flash', x, y, t: 0, life: 0.32, size });
        const n = Math.round(8 * this.quality);
        for (let i = 0; i < n; i++) {
          const an = R() * TAU, sp = 140 + R() * 220;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'confetti_a' : 'confetti_b', tint: col, x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 120,
            g: 520, drag: 1.4, t: 0, life: 0.8 + R() * 0.4, size: 16 + R() * 10, rot: R() * TAU, vr: (R() - 0.5) * 14, sway: R() * TAU });
        }
        for (let i = 0; i < 5; i++) {
          const an = R() * TAU, sp = 80 + R() * 120;
          fx.push({ k: 'p', sprite: 'sparkle', x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, g: 0, t: 0, life: 0.5 + R() * 0.2, size: 20 + R() * 12, rot: R() * TAU, vr: 4 });
        }
      } else if (type === 'bloom') {   // the fern unfurls: a few crystal sparkles + a little dragonfly zips off
        for (let i = 0; i < 4; i++) fx.push({ k: 'p', sprite: 'sparkle', x: x + (R() - 0.5) * 30, y: y - 10, vx: (R() - 0.5) * 100, vy: -80 - R() * 80, g: 120, t: 0, life: 0.8, size: 14 + R() * 8, rot: R() * TAU, vr: 5 });
        const dir = x < this.W / 2 ? 1 : -1;
        fx.push({ k: 'bfly', x, y, x0: x, y0: y, vx: dir * (40 + R() * 40), vy: -90 - R() * 40, t: 0, life: 2.6, color: opt.color || BFLY[(R() * BFLY.length) | 0], ph: R() * TAU, size: 40 });
      } else if (type === 'petals') {    // the dig site cheers: seasonal petals / sparkles drift down over it
        const n = Math.round(36 * this.quality), w0 = opt.w || 300;
        for (let i = 0; i < n; i++) {
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'petal' : 'straw', x: x + (R() - 0.5) * w0, y: y - R() * 30, vx: (R() - 0.5) * 80, vy: -60 - R() * 120,
            g: 120, drag: 0.8, t: 0, life: 2.2 + R() * 1.0, size: 16 + R() * 10, rot: R() * TAU, vr: (R() - 0.5) * 8, sway: R() * TAU });
        }
        for (let i = 0; i < 8; i++) fx.push({ k: 'p', sprite: 'sparkle', x: x + (R() - 0.5) * w0, y: y + R() * 80, vx: 0, vy: -20, g: 0, t: 0, life: 0.9, size: 20 + R() * 10, rot: 0, vr: 3 });
      } else if (type === 'land') {
        for (let i = 0; i < 5; i++) fx.push({ k: 'p', sprite: 'puff', x: x + (R() - 0.5) * 40, y: y - 6, vx: (R() - 0.5) * 110, vy: -20 - R() * 30, g: 40, t: 0, life: 0.45, size: 20 + R() * 10, rot: R() * TAU, vr: 0, grow: 1.5, a0: 0.6 });
      } else if (type === 'dust') {   // a stone lands: a soft sand puff on both sides of the contact point
        const n = opt.hard ? 6 : 3, wd = opt.w || 100;
        for (let i = 0; i < n; i++) { const sd = i % 2 ? 1 : -1; fx.push({ k: 'p', sprite: R() < 0.3 ? 'straw' : 'puff', tint: '#F3E2B8', x: x + sd * (0.18 + R() * 0.22) * wd, y: y - 4, vx: sd * (40 + R() * 70), vy: -15 - R() * 30, g: 30, t: 0, life: 0.5 + R() * 0.15, size: (opt.hard ? 22 : 15) + R() * 10, rot: R() * TAU, vr: 0, grow: 1.6, a0: 0.55 }); }
      } else if (type === 'bubbles' || type === 'pollen' || type === 'glitter' || type === 'straw') {   // straw bits + sparkles out of the opening doors
        const n = Math.round((opt.n || 8) * this.quality);
        for (let i = 0; i < n; i++) {
          const an = -Math.PI / 2 + (R() - 0.5) * 2.6, sp = 60 + R() * 110;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'straw' : (R() < 0.6 ? 'sparkle' : 'glint'), x: x + (R() - 0.5) * 16, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, g: 140, drag: 1.6, t: 0, life: 0.6 + R() * 0.3, size: 7 + R() * 7, rot: R() * TAU, vr: (R() - 0.5) * 10, sway: R() * TAU });
        }
      } else if (type === 'splash') {
        for (let i = 0; i < 4; i++) { const an = -Math.PI / 2 + (R() - 0.5) * 2; fx.push({ k: 'p', sprite: 'drip', x, y, vx: Math.cos(an) * 60, vy: Math.sin(an) * 90, g: 500, t: 0, life: 0.35, size: 6, rot: 0, vr: 0 }); }
      } else if (type === 'sparkle') {
        for (let i = 0; i < 10; i++) { const an = R() * TAU, sp = 60 + R() * 160; fx.push({ k: 'p', sprite: 'sparkle', x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 60, g: 60, t: 0, life: 0.8, size: 18 + R() * 12, rot: 0, vr: 4 }); }
      } else if (type === 'star') {
        fx.push({ k: 'star', x0: x, y0: y, x1: this.hudStar.x, y1: this.hudStar.y, t: -(opt.delay || 0), life: 0.8, size: 70, onDone: opt.onDone });
      } else if (type === 'confetti') {   // session done: confetti + petals + dragonflies everywhere
        const n = Math.round(80 * this.quality);
        for (let i = 0; i < n; i++) {
          fx.push({ k: 'p', sprite: i % 3 === 0 ? 'confetti_a' : (i % 3 === 1 ? 'petal' : 'confetti_b'), tint: i % 3 === 0 ? CONF[i % CONF.length] : null, x: R() * this.W, y: -20 - R() * this.H * 0.5, vx: (R() - 0.5) * 60, vy: 60 + R() * 120,
            g: 30, drag: 0.6, t: 0, life: 5 + R() * 2, size: 22 + R() * 12, rot: R() * TAU, vr: (R() - 0.5) * 10, sway: R() * TAU });
        }
        for (let i = 0; i < 6 && this._mood !== 3; i++) fx.push({ k: 'bfly', x: R() * this.W, y: this.H * (0.5 + R() * 0.3), x0: 0, y0: 0, vx: (R() - 0.5) * 80, vy: -40 - R() * 40, t: -R() * 1.5, life: 6, color: BFLY[i % BFLY.length], ph: R() * TAU, size: 44 });
      } else if (type === 'hint') {
        const r0 = (opt.size || 110) * 0.75;
        for (let i = 0; i < 7; i++) { const an = i / 7 * TAU; fx.push({ k: 'p', sprite: 'sparkle', x: x + Math.cos(an) * r0, y: y + Math.sin(an) * r0, vx: Math.cos(an) * 30, vy: Math.sin(an) * 30 - 20, g: 0, t: 0, life: 0.9, size: 22, rot: 0, vr: 3 }); }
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
          if (f.drag) { f.vx *= 1 - f.drag * dt; f.vy = Math.min(f.vy, 160); f.sway += dt * 3; f.x += Math.sin(f.sway) * 30 * dt; }
          f.x += f.vx * dt; f.y += f.vy * dt; f.rot += (f.vr || 0) * dt;
          const s = f.size * (f.grow ? 1 + (f.grow - 1) * u : 1);
          const al = (f.a0 || 1) * (u > 0.7 ? (1 - u) / 0.3 : 1);
          if (f.tint) this._tinted(f.sprite, f.tint, f.x, f.y, s, f.rot, al);
          else this._sprite(f.sprite, f.x, f.y, s, f.rot, al);
        } else if (f.k === 'bfly') {   // a butterfly flutters up on a wavy path
          f.x += (f.vx + Math.sin(f.t * 3 + f.ph) * 50) * dt; f.y += (f.vy + Math.cos(f.t * 4 + f.ph) * 30) * dt;
          const art = LA();
          if (art && art.drawButterfly) {
            g.save(); g.globalAlpha *= u > 0.75 ? (1 - u) / 0.25 : clamp(f.t / 0.2, 0, 1);
            g.translate(f.x, f.y); g.rotate(Math.sin(f.t * 3 + f.ph) * 0.3 + (f.vx > 0 ? 0.2 : -0.2));
            art.drawButterfly(g, f.color, f.size, f.t * 18 + f.ph);
            g.restore();
          }
        } else if (f.k === 'flash') {
          g.strokeStyle = `rgba(255,240,180,${0.9 * (1 - u)})`; g.lineWidth = 8 * (1 - u) + 1;
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.25 + 0.6 * u), 0, TAU); g.stroke();
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha) {
      const spr = FD.Assets.tinted ? FD.Assets.tinted(name, color, size * this.rs) : FD.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particles(list, layer) {
      if (!list) return;
      const g = this.g;
      for (const p of list) if ((p.layer || 'back') === layer && p.alpha > 0.01) {
        if (p.sprite === 'dot') { g.fillStyle = `rgba(255,255,255,${p.alpha})`; g.beginPath(); g.arc(p.x, p.y, p.size / 2, 0, TAU); g.fill(); continue; }
        if (p.sprite === 'firefly') {   // a soft additive glow behind the sprite
          g.save(); g.globalCompositeOperation = 'lighter';
          const r = p.size * 1.4, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          gr.addColorStop(0, `rgba(230,255,140,${0.45 * p.alpha})`); gr.addColorStop(1, 'rgba(230,255,140,0)');
          g.fillStyle = gr; g.fillRect(p.x - r, p.y - r, 2 * r, 2 * r); g.restore();
        }
        if (p.sprite === 'ring') {   // a rain splash ring on the ground
          g.save(); g.strokeStyle = `rgba(255,255,255,${p.alpha})`; g.lineWidth = 1.6;
          const r = num(p.r, p.size / 2 || 6); g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.35, 0, 0, TAU); g.stroke(); g.restore(); continue;
        }
        const upright = p.sprite === 'dragonfly_s' || p.sprite === 'bubble' || p.sprite === 'dew' || p.sprite === 'glint';
        const fl = p.sprite === 'dragonfly_s' ? (p.flipX === -1 || (p.flipX == null && num(p.vx, 0) < 0)) : p.flipX === -1;
        if (p.color && p.sprite === 'puff') { this._tinted('puff', p.color, p.x, p.y, p.size, p.rot || 0, p.alpha); continue; }
        this._sprite(p.sprite === 'star' ? 'pstar' : p.sprite, p.x, p.y, p.size, upright ? 0 : (p.rot || 0), p.alpha, null, fl);
      }
    }

    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = FD.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
      if (!spr) return;
      const k = size / Math.max(spr.width, spr.height);
      const w = spr.width * k, h = spr.height * k;
      if (alpha != null && alpha < 1) g.globalAlpha *= alpha;
      if (rot || flipX) {
        g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (flipX) g.scale(-1, 1);
        g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
      } else g.drawImage(spr, x - w / 2, y - h / 2, w, h);
      if (alpha != null && alpha < 1 && alpha > 0) g.globalAlpha /= alpha;
    }
    _debug(w) {
      const g = this.g, L = w.layout;
      g.strokeStyle = 'rgba(255,0,0,.6)'; g.lineWidth = 2;
      const B = L.board; if (B) g.strokeRect(B.x, B.y, B.w, B.h);
      for (const c of w.cards || []) g.strokeRect(c.x - c.w / 2 - 10, c.y - c.h / 2 - 10, c.w + 20, c.h + 20);
      const r = L.baoRect; if (r) g.strokeRect(r.x, r.y, r.w, r.h);
    }
    /* A stone's geode face for Talk-time previews and choices. */
    drawItemBody(g, it, s) {
      const art = LA(); if (!art || !art.drawFace) return;
      const face = it.face || it;
      const cw = s * (this._preview === 'choice' ? 0.9 : 0.66), ch = cw;
      art.drawFace(g, cw, ch, face, { plain: this._preview === 'choice', sprite: (n, sx, sy, sz) => this._sprite(n, sx, sy, sz, 0, 1, g === this.g ? null : g) });
    }
  }

  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    const r = FD.render; if (!r) return;
    const saveG = r.g, saveRs = r.rs;
    r.g = g; r.rs = dpr; r._preview = canvas.id === 'talkShow' ? 'show' : 'choice';
    try {
      g.save(); g.translate(cw / 2, ch / 2);
      r.drawItemBody(g, thing, Math.min(ch * 0.98, cw * 1.2));
      g.restore();
    } finally { r.g = saveG; r.rs = saveRs; r._preview = null; }
  };
  FD.Renderer = Renderer;
})(window.FD = window.FD || {});
