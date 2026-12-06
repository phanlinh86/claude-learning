/* FW.Renderer (Nana's Hay Wagon Puzzle) — draws the cosy back garden and the jigsaw on one canvas:
 * sky gradient (ambient colours crossfading sunny → breezy → rain → rainbow), sun, rainbow arc, clouds, far hills + cottage +
 * greenhouse, the meadow fill, mid fence / shed / hedges, the lawn, garden trees bending in the wind (tools/env_scenes.js RECIPE),
 * weather particles, Nana (mood frames, blink, talk flaps, hop, lean; a leaf umbrella over his head in the rain), the flower bed,
 * the easel (legs) with the watercolour painting (paper wipe-in, jiggle, page turn — MECHANICS §3) with its shadows and placed
 * pieces, the washing line (posts, rope, pegs) with the hanging pieces, the flying seed, surprises (chick on the easel frame, a
 * frog blowing bubbles), the hint hand and the held piece LAST, then fx (sparkles, drops, petals) and the chapter banner.
 * Title: Nana waving beside a small easel painting. Session done: the flowers re-bloom, a giant sunflower rises and opens,
 * the finished pictures pop in. Logical coordinates (short side 720) × render scale rs. Missing art is tolerated. */
(function (FW) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  // tools/art_env.js tables (RECIPE.SKY / SEA = MEADOW (the near meadow fill) / SAND_BOTTOM (= the dirt farm track below the
  // ground tile))
  const SKY = { sunny: [[0, '#86CDF0'], [1, '#E2F4FB']], breezy: [[0, '#9CCFEA'], [1, '#E8F4F6']],
    rain: [[0, '#8FA3B8'], [1, '#CBD6DE']], rainbow: [[0, '#86C9EE'], [1, '#FBE9D6']] };
  const MEADOW = { sunny: { mid: '#AFD292', near: '#AAD08B' }, breezy: { mid: '#B1D296', near: '#ABCF8E' },
    rain: { mid: '#99B18D', near: '#95AE88' }, rainbow: { mid: '#B2D494', near: '#ACD08C' } };
  const SAND_BOTTOM = { sunny: '#D3BC92', breezy: '#D5BF96', rain: '#B6A584', rainbow: '#D5BE94' };
  const PALM = { w: 260, h: 420, ax: 130, ay: 416 };   // the farm apple tree sprite (base anchor)
  // RECIPE.WINDMILL / WINDMILL_SPIN: env/windmill_wheel.svg (200 × 200, centre anchor) at the far tile's tower head, as
  // fractions of the far layer (x of w, y of h, sprite size of w); spins at base + perWind × |ambient.wind| rad/s
  const WINDMILL = { fx: 636 / 1200, fy: 446 / 720, fs: 112 / 1200 };
  const WINDMILL_SPIN = { base: 0.6, perWind: 3 };
  // Nana: 300×300 frames, feet anchor (150, 292); the visible body is ≈ 236 tall (docs/art/nana_bbox.json y 58…293)
  const POM = { w: 300, h: 300, ax: 150, ay: 292, body: 236 };
  const SNAIL = { w: 160, h: 140, ax: 80, ay: 136 };
  // docs/art/nana_hand.json `umbrella` (same for every frame): leaf_umbrella.svg (240 × 200, stem bottom (120, 196)) at Nana
  // point (130, 240), × 1.25, rotated 8° about the stem bottom, behind Nana
  const UMB = { w: 240, h: 200, ax: 120, ay: 196, x: 130, y: 240, scale: 1.25, rot: 8 * Math.PI / 180 };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const PA = () => FW.PuzzleArt;
  const TINTABLE = { dot: 1, confetti_a: 1, confetti_b: 1, mote: 1, sparkle: 1, pstar: 1 };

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

  /* ---------- env recipe: copied verbatim from tools/env_scenes.js (pure) ---------- */
  function envLayout(W, H, ins) {
    ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const portrait = H > W, tall = H / W > 1.6;
    const shoreY = Math.round(H * (portrait ? 0.74 : 0.60));
    const horizonY = Math.round(ins.top + H * (portrait ? 0.252 : 0.435));
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
    const kf = 0.7 * kp, km = 0.86 * kp;
    const kg = Math.max(1, Math.min(1.8, (H - shoreY) / 220));
    const cx = W / 2;
    const wmX = portrait ? ins.left + 0.38 * (W - ins.left - ins.right) : ins.left + 168;   // where the wind pump (far x 636) lands
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(wmX - 636 * kf), y: Math.round(horizonY - 560 * kf) };
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(portrait ? cx - 330 * km : ins.left + 40 - 120 * km), y: shoreY - 298 * km };
    const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(cx - 600 * kg), y: shoreY - 40 * kg };
    ground.fillY = ground.y + 258 * kg;
    const sea = { y0: Math.round(far.y + 720 * kf) - 1, y1: Math.round(shoreY - 50 * km) };
    const skyY1 = horizonY;
    let sun;
    if (!portrait) {
      // in the free sky between the speech bubble's right edge (bx) and the HUD (W − 160)
      const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24), hx = W - ins.right - 160;
      const sx = d => Math.max(bx + 80, Math.min(hx - 90, hx - 150 - d));
      sun = {
        sunny: { x: sx(0), y: ins.top + 70, size: 150 },
        breezy: { x: sx(70), y: ins.top + 86, size: 140 },
        rain: { x: sx(40), y: ins.top + 80, size: 136 },
        rainbow: { x: sx(-20), y: ins.top + 64, size: 150 },
      };
    } else {
      const s = Math.min(130, Math.max(100, W * 0.17));
      sun = {
        sunny: { x: W * 0.3, y: ins.top + 56, size: s * 1.08 },
        breezy: { x: W * 0.22, y: ins.top + 62, size: s },
        rain: { x: W * 0.26, y: ins.top + 60, size: s },
        rainbow: { x: W * 0.34, y: ins.top + 52, size: s * 1.08 },
      };
    }
    const clouds = portrait
      ? { y0: ins.top + 24, y1: ins.top + 96, s: 0.5 }
      : { y0: ins.top + 26, y1: ins.top + 104, s: 0.6 };
    // trees (base points on the lawn, s = scale of the 260 × 420 sprite, flip = mirror: the art leans left)
    let trees;
    if (!portrait) {
      const by = shoreY + 40, wide = W / H >= 1.9;
      trees = [
        { x: Math.round(W - ins.right - 0.045 * W), y: by, s: 0.8, flip: false },
      ];
      if (wide) trees.push({ x: Math.round(W - ins.right - 0.13 * W), y: by - 10, s: 0.58, flip: true });
    } else {
      const by = shoreY + 36 * kp, s = 0.5 * kp;   // small: the crowns stay in the gap between the board and the tray
      trees = [
        { x: Math.round(ins.left + 0.04 * W), y: Math.round(by), s, flip: true },
        { x: Math.round(W - ins.right - 0.04 * W), y: Math.round(by - 10), s: s * 0.92, flip: false },
      ];
    }
    // rainbow arc (env/rainbow.svg 1200 × 600, bottom-anchored at the horizon): drawn behind the far layer
    const rainbow = portrait
      ? { x: Math.round(W * 0.56), y: horizonY + 10, w: Math.round(W * 1.15), h: Math.round(horizonY - ins.top - 12) }
      : { x: Math.round(W * 0.6), y: horizonY + 10, w: Math.round(Math.min(1400, W * 0.82)), h: Math.round(horizonY - ins.top - 26) };
    return { portrait, tall, shoreY, streetY: shoreY, sandY: shoreY, horizonY, kp, far, sea, mid, ground, skyY1, sun, clouds, trees, rainbow, clock: [], volcano: [], hillTop: horizonY, starsY1: horizonY };
  }
  /** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
  /** wind-pump wheels (centre x, y, sprite box size) for every far tile on screen; odd tiles are mirrored like the far layer */
  function windmills(L, W) {
    const F = L.far, out = [], size = WINDMILL.fs * F.w, y = F.y + WINDMILL.fy * F.h;
    for (const x of tileXs(F.x0, F.w, W)) {
      const k = Math.round((x - F.x0) / F.w), cx = x + (k & 1 ? 1 - WINDMILL.fx : WINDMILL.fx) * F.w;
      if (cx + size / 2 > 0 && cx - size / 2 < W) out.push({ x: cx, y, size });
    }
    return out;
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this.gallery = []; this._galleryT = 0;
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      FW.Assets.dropExact();
      this._envKey = '';
    }
    prewarm(layout, level) {   // rasterise the big tiles of a season ahead of time
      if (layout) this._envFor(layout);
      const E = this._env; if (!E) return;
      const m = MOODS[clamp(level | 0, 0, 3) % 4];
      for (const l of ['far', 'mid', 'ground']) this._tile(l, m);
      this._tree(m, 1);
    }
    /** the session's finished pictures for the done screen (main passes sessionDone.pictures) */
    setGallery(list) { this.gallery = (list || []).slice(-8); this._galleryT = 0; }   // the last 8: big enough to recognise on a phone
    clearGallery() { this.gallery = []; }

    /* ---------- env ---------- */
    _envFor(L) {
      const ins = (L && L.ins) || { top: 0, left: 0, right: 0, bottom: 0 };
      const key = [this.W, this.H, Math.round(ins.top), Math.round(ins.left), Math.round(ins.right)].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, ins);
      this._envKey = key;
      return this._env;
    }
    _tree(m, k) {   // one tree raster per mood at the biggest tree scale on screen
      const E = this._env; if (!E || !E.trees || !E.trees.length) return null;
      const s = Math.max.apply(null, E.trees.map(p => p.s));
      return FW.Assets.exact('tree_' + m, Math.max(1, Math.round(PALM.w * s * this.rs)), Math.max(1, Math.round(PALM.h * s * this.rs)));
    }
    _tile(layer, m) {
      const E = this._env, Ly = E[layer];
      return FW.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, dt = o.dt || 0;
      this.lang = o.lang || 'en';
      this.time += dt; this._dt = dt; this._speaking = !!o.speaking;
      const a = world.alpha == null ? 1 : clamp(world.alpha, 0, 1);
      this._L = world.layout;
      const amb = weather.ambient || {};
      this._amb = amb;
      this._season = amb.moodIndex != null ? amb.moodIndex : 0;
      this._envFor(this._L);
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      this._backdrop(amb, weather);
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) this._doneScene(world, o);
      else this._game(world, Object.assign({ weather }, o), a);
      this._particles(weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }

    /* ---------- backdrop: sky → sun → clouds → far (+ clock hands) → mid → ground (+ fill); seasons crossfade ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : 'sunny', from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1), fading = from !== to && mix < 1;
      // sky: the weather's crossfaded ambient colours (top → mid → bottom) down to the skyline, the last stop below
      const gr = g.createLinearGradient(0, 0, 0, E.skyY1);
      if (amb.skyTop) { gr.addColorStop(0, amb.skyTop); if (amb.skyMid) gr.addColorStop(0.5, amb.skyMid); gr.addColorStop(1, amb.skyBottom || amb.skyTop); }
      else for (const [o, c] of SKY[to]) gr.addColorStop(o, c);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // the sun: glides between the seasons' spots
      const sunA = clamp(amb.sunA == null ? 1 : amb.sunA, 0, 1);
      const s1 = E.sun[to], s0 = fading ? E.sun[from] : s1;
      const sp = { x: lerp(s0.x, s1.x, mix), y: lerp(s0.y, s1.y, mix), size: lerp(s0.size, s1.size, mix) };
      if (sunA > 0.02) {
        const glow = g.createRadialGradient(sp.x, sp.y, sp.size * 0.2, sp.x, sp.y, sp.size * 1.25);
        const warm = '255,248,220';
        glow.addColorStop(0, `rgba(${warm},${0.42 * sunA})`); glow.addColorStop(1, `rgba(${warm},0)`);
        g.fillStyle = glow; g.beginPath(); g.arc(sp.x, sp.y, sp.size * 1.25, 0, TAU); g.fill();
        g.globalAlpha = sunA; this._img('sun', sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size); g.globalAlpha = 1;
      }
      const rb = clamp(amb.rainbow || 0, 0, 1);
      if (rb > 0.01 && E.rainbow) { const R = E.rainbow; g.globalAlpha = rb; this._img('rainbow', R.x - R.w / 2, R.y - R.h, R.w, R.h); g.globalAlpha = 1; }
      const cs = E.clouds.s / 0.6;
      for (const c of weather.clouds || []) {
        if (!(c.alpha > 0.01)) continue;
        const w = 300 * (c.s || 0.6) * cs, h = 140 * (c.s || 0.6) * cs;
        g.save(); g.globalAlpha = c.alpha; g.translate(c.x, c.y); if (c.flipX) g.scale(-1, 1);
        this._img(c.type || 'cloud_a', -w / 2, -h / 2, w, h); g.restore();
      }
      const layer = l => {
        const Ly = E[l];
        const one = (m, al) => {
          if (al <= 0.01) return;
          const t = this._tile(l, m); if (!t) return;
          g.globalAlpha = al;
          // QA P3-14: on wide screens (iPhone landscape ≈ 1561) a second far / mid tile showed a second cottage, shed and bench:
          // every other tile is MIRRORED (seamless at the joins, and the landmarks no longer repeat side by side)
          for (const x of tileXs(Ly.x0, Ly.w, W)) {
            const k = Math.round((x - Ly.x0) / Ly.w), mirror = l !== 'ground' && (k & 1);
            if (mirror) { g.save(); g.translate(x + Ly.w, Ly.y); g.scale(-1, 1); g.drawImage(t, 0, 0, Ly.w + 0.5, Ly.h); g.restore(); }
            else g.drawImage(t, x, Ly.y, Ly.w + 0.5, Ly.h);
          }
          if (l === 'ground' && Ly.fillY < H) { g.fillStyle = SAND_BOTTOM[m]; g.fillRect(0, Ly.fillY - 0.5, W, H - Ly.fillY + 0.5); }
          if (l === 'far' && E.sea && E.sea.y1 > E.sea.y0) {
            const sg = g.createLinearGradient(0, E.sea.y0, 0, E.sea.y1); sg.addColorStop(0, MEADOW[m].mid); sg.addColorStop(1, MEADOW[m].near);
            g.fillStyle = sg; g.fillRect(0, E.sea.y0, W, E.sea.y1 - E.sea.y0);
          }
          g.globalAlpha = 1;
        };
        if (fading) { one(from, 1); one(to, mix); } else one(to, 1);
      };
      layer('far');
      // the wind-pump wheel(s) on the far tower(s): spin faster in the wind (RECIPE.WINDMILL / WINDMILL_SPIN)
      const windW = clamp(amb.wind || 0, -1, 1);
      this._millA = ((this._millA || 0) + (this._dt || 0) * (windW < 0 ? -1 : 1) * (WINDMILL_SPIN.base + WINDMILL_SPIN.perWind * Math.abs(windW))) % TAU;
      for (const wm of windmills(E, W)) {
        const spr = FW.Assets.sprite('windmill_wheel', wm.size * this.rs * 1.1); if (!spr) break;
        g.save(); g.translate(wm.x, wm.y); g.rotate(this._millA); g.drawImage(spr, -wm.size / 2, -wm.size / 2, wm.size, wm.size); g.restore();
      }
      layer('mid'); layer('ground');
      // trees bend about their base with the wind (+ a gentle idle sway); both moods while crossfading
      const wind = clamp(amb.wind || 0, -1, 1);
      const trees = m => { for (let i = 0; i < (E.trees || []).length; i++) {
        const p = E.trees[i], img = this._tree(m); if (!img) continue;
        const sway = Math.sin(this.time * (0.9 + i * 0.17) + i * 1.7) * 0.025 * (1 + Math.abs(wind));
        g.save(); g.translate(p.x, p.y); g.rotate(wind * 0.08 + sway); g.scale(p.flip ? -p.s : p.s, p.s);
        g.drawImage(img, -PALM.ax, -PALM.ay, PALM.w, PALM.h); g.restore();
      } };
      if (fading) { g.globalAlpha = 1; trees(from); g.globalAlpha = mix; trees(to); g.globalAlpha = 1; } else trees(to);
      if (amb.tint) { g.fillStyle = typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`; g.fillRect(0, 0, W, H); }
    }
    /* ---------- the round ---------- */
    _game(w, o, a) {
      const L = this._L; if (!L) return;
      this._pegSeason = w.board ? w.board.season : this._season;
      this._easelLegs(w, a);
      this._lines(w, w.lines || [], 'posts');   // the posts stand behind Nana
      this._nana(w.nana, L.nana, { umbrella: clamp(this._amb && this._amb.rain || 0, 0, 1) });
      this._flowers(w, a);
      this._board(w, a);
      const P = PA();
      const pieces = w.pieces || [], lines = w.lines || [];
      this._lines(w, lines, 'ropes');
      // DRAW ORDER (world keeps w.pieces sorted): pieces hanging on the line, each with its peg clipped on top; then the empty
      // pegs of pieces that are away (placed / held / flying home); then the moving pieces; the held piece LAST
      const onLine = p => p.state === 'rest' || p.state === 'drop';
      let held = null;
      for (const p of pieces) {
        if (!onLine(p)) continue;
        this._piece(p, a, w);
        this._peg(p, a, lines);
      }
      for (const p of pieces) if (!onLine(p) && p.state !== 'gone') this._peg(p, a, lines);
      for (const p of pieces) {
        if (onLine(p) || p.state === 'placed') continue;          // placed: drawn on the board
        if (p.state === 'held') { held = p; continue; }
        this._piece(p, a, w);
      }
      this._seed(w.seed, a);
      this._chick(w.chick, a);
      const fish = w.fish;
      if (fish && (fish.a || 0) > 0.01 && P && P.drawFish) {
        this.g.save(); this.g.translate(fish.x, ip(fish, 'y', a));
        const puff = clamp(fish.puff || 0, 0, 1); if (puff > 0) this.g.scale(1 + 0.05 * puff, 1 - 0.03 * puff);
        try { P.drawFish(this.g, 70, clamp(ip(fish, 'a', a), 0, 1)); } catch (e) { /* skip */ }
        this.g.restore();
      }
      for (const b of w.bubbles || []) this._bubble(b, a);
      this._hintHand(w.hintHand, w, a);
      if (held) this._piece(held, a, w);
    }
    /** the washing line(s): a faint grass shadow, the two wooden posts, the rope (pts already include sag, dips and bounce) */
    _lines(w, lines, part) {
      const P = PA(), g = this.g, L = this._L; if (!P || !lines.length) return;
      const season = w.board ? w.board.season : this._season, spots = (L.tray && (L.tray.roundSpots || L.tray.spots)) || [];
      this._postsDrawn = null;
      for (const ln of lines) {
        const al = clamp(ln.a == null ? 1 : ln.a, 0, 1); if (al <= 0.01 || !ln.pts || ln.pts.length < 2) continue;
        const gy = ln.groundY || L.groundY;
        g.save(); g.globalAlpha *= al;
        try {
          if (part === 'posts') {
            if (P.drawTray) P.drawTray(g, { x: ln.x0, y: ln.y, w: ln.x1 - ln.x0, h: Math.max(8, gy - ln.y), spots: spots.filter(s => s.row === ln.row) }, season, { item: L.item, ground: gy, t: this.time });
            // several ropes share one pair of tall posts: draw each post x once, from the highest rope that uses it
            const top = x => Math.min.apply(null, lines.filter(l => Math.abs(l.x0 - x) < 0.5 || Math.abs(l.x1 - x) < 0.5).map(l => l.y));
            const drawn = this._postsDrawn || (this._postsDrawn = new Set());
            for (const x of [ln.x0, ln.x1]) { const k = Math.round(x); if (drawn.has(k) && lines.length > 1) continue; drawn.add(k); P.drawPost(g, x, top(x) - 16, gy, season); }
          } else P.drawRope(g, ln.pts, season);
        } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** a wooden clothes peg on the rope (origin = the clip point); fades with its line */
    _peg(p, a, lines) {
      const P = PA(), pg = p.peg; if (!P || !P.drawPeg || !pg || pg.show === false) return;
      const ln = lines[p.line]; if (!ln) return;
      const al = clamp(ln.a == null ? 1 : ln.a, 0, 1); if (al <= 0.01) return;
      const L = this._L, g = this.g;
      // a hanging piece's peg tilts a little with its swing (the rope pulls it), an empty peg hangs straight
      const tilt = (p.state === 'rest' || p.state === 'drop') ? clamp((ip(p, 'rot', a) || 0) * 0.35, -0.12, 0.12) : 0;
      g.save(); g.globalAlpha *= al; g.translate(ip(pg, 'x', a), ip(pg, 'y', a)); if (tilt) g.rotate(tilt);
      try { P.drawPeg(g, L.item || 112, clamp(pg.open || 0, 0, 1), this._pegSeason); } catch (e) { /* skip */ }
      g.restore();
    }
    /** the flower bed: one flower per finished picture (sway about the base, grow spring may overshoot, finale pulse) */
    _flowers(w, a) {
      const P = PA(), fl = w.flowers || []; if (!P || !P.drawFlower || !fl.length) return;
      const g = this.g, L = this._L, size = clamp((L.item || 112) * 0.66, 60, 90);
      // while the child is choosing pieces the bed steps back (smaller, paler, greyer) so its colours never compete with the
      // answer pieces on the line; full colour for the page turn / planting and the finale (eased)
      const calm = w.state === 'round' ? 1 : 0;
      this._bedK = this._bedK == null ? calm : this._bedK + (calm - this._bedK) * Math.min(1, (this._dt || 0.016) * 3);
      const q = clamp(this._bedK, 0, 1), sc = 1 - 0.25 * q, canFilter = 'filter' in g;
      for (const f of fl) {
        const grow = Math.max(0, ip(f, 'grow', a) || 0); if (grow <= 0.001) continue;
        g.save(); g.translate(f.x, f.y); g.rotate(f.sway || 0); const k = (1 + 0.15 * (f.pulse || 0)) * sc; g.scale(k, k);
        if (q > 0.01) { g.globalAlpha *= 1 - 0.5 * q; if (canFilter) g.filter = `saturate(${(1 - 0.65 * q).toFixed(2)})`; }
        try { P.drawFlower(g, size, f.kind || 0, f.color || '#F48FB1', Math.min(grow, 1.3), this.time + (f.i || 0) * 0.7); } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** the seed flying from the turned page into the flower bed (rotated to its flight direction: the trail points back) */
    _seed(S, a) {
      const P = PA(); if (!S || !P || !P.drawSeed) return;
      const x = ip(S, 'x', a), y = ip(S, 'y', a), dx = S.x - (S._px == null ? S.x : S._px), dy = S.y - (S._py == null ? S.y : S._py);
      if (Math.hypot(dx, dy) > 0.01) this._seedAng = Math.atan2(dy, dx);
      const g = this.g;
      g.save(); g.globalAlpha *= clamp(S.a == null ? 1 : S.a, 0, 1); g.translate(x, y); g.rotate(this._seedAng || 0);
      try { P.drawSeed(g, 15, this.time); } catch (e) { /* skip */ }
      g.restore();
    }
    /** the easel's legs: drawn before Nana (the easel stands behind him) and before the painting */
    _easelLegs(w, a) {
      const B = w.board, P = PA(), g = this.g, L = this._L; if (!P) return;
      const F = L.frame || 22, ox = B ? ip(B, 'ox', a) || 0 : 0;
      // the easel's legs stand on the lawn BEHIND the washing line (perspective: feet a little below the fence line, so on tall
      // portrait they don't run down past Nana's head); the easel stays while only the paper turns
      if (P.drawEaselLegs && B && B.show && B.w > 4) {
        const E = this._env, rows = (L.tray && L.tray.rows) || [];
        let feet = Math.min(L.groundY - 2, Math.max(B.y + B.h * 1.5, (E ? E.shoreY : L.groundY) + 60));
        if (L.portrait && rows.length) feet = Math.min(feet, rows[0].line - 20);   // portrait: the feet stay ≥ 20 px above the top rope (QA P3-11)
        g.save(); g.translate(ox, 0); g.translate(B.x, B.y);
        try { P.drawEaselLegs(g, { w: B.w, h: B.h, frame: F, ground: feet - B.y }); } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** the painting on its easel, with its shadows and placed pieces, in the board transform (MECHANICS §3): the paper WIPES in
     *  top → bottom (`unroll`), the page TURNS away at the end (x scaled by cos(turn·π/2) about the left edge, a little darker) */
    _board(w, a) {
      const B = w.board, P = PA(), g = this.g, L = this._L;
      if (!B || !P || !(B.w > 4) || !B.show) return;
      const F = L.frame || 22;
      const ox = ip(B, 'ox', a) || 0, jig = ip(B, 'jig', a) || 0, tilt = ip(B, 'tilt', a) || 0, turn = clamp(ip(B, 'turn', a) || 0, 0, 1);
      const unroll = clamp(B.unroll == null ? 1 : ip(B, 'unroll', a), 0, 1);
      const shine = clamp(ip(B, 'shine', a) || 0, 0, 1), alive = clamp(ip(B, 'alive', a) || 0, 0, 1);
      const cx = B.x + B.w / 2, cy = B.y + B.h / 2;
      const sc = Math.cos(turn * Math.PI / 2), r = Math.min((B.r || 26) * 0.5, B.w / 2, B.h / 2);
      const board = () => { g.save(); g.translate(B.x, B.y);
        try { P.drawBoard(g, { w: B.w, h: B.h, r: B.r || 26 }, B.scene, B.season, { frame: F, shine, alive, t: this.time, flip: !!B.flip }); } catch (e) { /* skip */ }
        g.restore(); };
      g.save();
      g.translate(ox, jig);
      if (tilt) { g.translate(cx, cy); g.rotate(tilt); g.translate(-cx, -cy); }
      board();   // the easel frame (furniture) never turns
      if (turn > 0) {
        // PAGE TURN (QA P3-8): only the painted sheet turns about its left edge, revealing a fresh cream sheet on the easel
        g.save(); g.beginPath(); roundRect(g, B.x, B.y, B.w, B.h, r); g.clip();
        g.fillStyle = '#FBF5E8'; g.fillRect(B.x, B.y, B.w, B.h);
        g.restore();
        if (sc < 0.01) { g.restore(); return; }
        g.save();
        g.translate(B.x, 0); g.scale(sc, 1); g.translate(-B.x, 0);
        g.beginPath(); roundRect(g, B.x, B.y, B.w, B.h, r); g.clip();
        board();
      }
      const pulse = 0.55 + 0.45 * Math.sin(this.time * TAU * 1.6);
      for (const s of w.slots || []) {
        if (s.filled || !s.thing) continue;
        g.save(); g.translate(s.x, s.y);
        try { P.drawShadow(g, s.thing, s.size, { glow: (s.glow || 0) * pulse }); } catch (e) { /* skip */ }
        g.restore();
      }
      for (const p of w.pieces || []) if (p.state === 'placed') this._piece(p, a, w);
      if (unroll < 0.999) {   // the painting wipes in top → bottom: the part below the edge is still blank cream paper
        const ey = B.y + B.h * unroll, soft = Math.min(40, B.h * 0.15);
        g.save(); g.beginPath(); roundRect(g, B.x, B.y, B.w, B.h, r); g.clip();
        const gr = g.createLinearGradient(0, ey - soft, 0, ey + 2);
        gr.addColorStop(0, 'rgba(251,245,232,0)'); gr.addColorStop(1, 'rgba(251,245,232,1)');
        g.fillStyle = gr; g.fillRect(B.x, ey - soft, B.w, soft + 2);
        g.fillStyle = '#FBF5E8'; g.fillRect(B.x, ey, B.w, B.y + B.h - ey + 1);
        g.restore();
      }
      if (turn > 0) {   // the turning sheet darkens a little as it goes edge-on; a thin shadow line at its free edge
        if (turn > 0.01) { g.fillStyle = `rgba(60,45,30,${(0.28 * turn).toFixed(3)})`; g.fillRect(B.x, B.y, B.w, B.h); }
        g.restore();
        const ex = B.x + B.w * sc;
        g.fillStyle = `rgba(60,45,30,${(0.25 * Math.sin(turn * Math.PI)).toFixed(3)})`; g.fillRect(ex, B.y, Math.max(2, 10 * turn), B.h);
      }
      g.restore();
    }
    _piece(p, a, w) {
      const P = PA(); if (!P || p.state === 'gone') return;
      const pop = ip(p, 'pop', a); if (!(pop > 0)) return;
      const g = this.g;
      const x = ip(p, 'x', a) + (ip(p, 'ax', a) || 0), y = ip(p, 'y', a) + (ip(p, 'ay', a) || 0);
      const rot = (ip(p, 'rot', a) || 0) + (ip(p, 'arot', a) || 0);
      const sx = (ip(p, 'sx', a) || 1) * pop, sy = (ip(p, 'sy', a) || 1) * pop;
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(sx, sy);
      try {
        P.drawPiece(g, p.thing, p.size, { glow: p.glow || 0, lift: clamp(ip(p, 'lift', a) || 0, 0, 1), dim: p.dim || 0,
          count: p.count == null ? -1 : p.count, alive: p.alive || 0, season: w.board ? w.board.season : this._season, t: this.time });
      } catch (e) { /* skip */ }
      g.restore();
    }
    _nanaFrame(mood, blink) {
      let nm = 'nana_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood || mood === 'talk')) nm = 'nana_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'nana_talk';
      return FW.Assets.has(nm) ? nm : 'nana_idle';
    }
    /** Nana at feet (x, y), visible height h */
    _nana(b, box, opt = {}) {
      if (!box) return;
      b = b || {};
      const nm = opt.frame || this._nanaFrame(b.mood, b.blink);
      const hop = clamp(b.hop || 0, 0, 1);
      const k = box.h / POM.body, bob = Math.sin(this.time * 2.1) * 2.5 - hop * 20, lean = clamp(b.look || 0, -1, 1) * 0.03;
      const st = 1 + hop * 0.05;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      g.fillStyle = `rgba(60,50,40,${0.2 - hop * 0.08})`; g.beginPath(); g.ellipse(4 * k, -2, box.h * 0.36 * (1 - hop * 0.2), box.h * 0.05, 0, 0, TAU); g.fill();
      g.rotate(lean);
      g.translate(0, bob); g.scale(1 / Math.sqrt(st), st);
      if (opt.flip) g.scale(-1, 1);
      const ua = clamp(opt.umbrella || 0, 0, 1);
      if (ua > 0.02 && FW.Assets.has('leaf_umbrella')) {   // the rain mood: a big taro leaf held over his head, behind him
        g.save(); g.globalAlpha *= ua;
        g.translate((UMB.x - POM.ax) * k, (UMB.y - POM.ay) * k); g.rotate(UMB.rot + Math.sin(this.time * 1.7) * 0.025); g.scale(UMB.scale * k, UMB.scale * k);
        this._img('leaf_umbrella', -UMB.ax, -UMB.ay, UMB.w, UMB.h);
        g.restore();
      }
      this._img(nm, -POM.ax * k, -POM.ay * k, POM.w * k, POM.h * k);
      g.restore();
    }
    /** the chick creeping on its ledge (feet at x, y; the art faces right — flipped by its travel dir); tucked in = chick_flap */
    _chick(p, a) {
      if (!p) return;
      const g = this.g, x = ip(p, 'x', a), y = ip(p, 'y', a), size = p.size || 96, k = size / SNAIL.w;
      if (!(x > -size && x < this.W + size)) return;
      const al = clamp(p.a == null ? 1 : p.a, 0, 1); if (al <= 0.01) return;
      const nm = (p.flap || 0) >= 0.5 && FW.Assets.has('chick_flap') ? 'chick_flap' : 'chick';
      const creep = clamp(p.creep || 0, 0, 1) * (nm === 'chick' ? 1 : 0), ph = Math.sin((p.step || 0) * TAU);
      const st = 1 + 0.07 * creep * ph;                     // stretch-squash while creeping (volume kept)
      g.save(); g.globalAlpha *= al;
      g.fillStyle = 'rgba(60,50,40,0.16)'; g.beginPath(); g.ellipse(x, y + 1, size * 0.36 * st, size * 0.05, 0, 0, TAU); g.fill();
      g.translate(x, y);
      if ((p.dir || -1) < 0) g.scale(-1, 1);
      g.rotate((p.peck || 0) * 0.04 * Math.sin(this.time * 3));
      g.scale(st, 1 / st);
      this._img(nm, -SNAIL.ax * k, -SNAIL.ay * k, SNAIL.w * k, SNAIL.h * k);
      g.restore();
    }
    _bubble(b, a) {
      const P = PA(); if (!P) return;
      const g = this.g, x = ip(b, 'x', a), y = ip(b, 'y', a);
      g.save(); g.translate(x, y);
      try { P.drawBubble(g, b.r, { pop: b.pop || 0, t: this.time + (b.r || 0) }); } catch (e) { /* skip */ }
      g.restore();
    }
    _hintHand(H, w) {
      const P = PA(); if (!H || !P) return;
      const g = this.g, al = H.alpha == null ? 1 : H.alpha;
      if (al <= 0.01) return;
      g.save(); g.globalAlpha *= al; g.translate(H.x, H.y);
      try { P.drawGhostHand(g, Math.max(110, (this._L && this._L.item) || 112), H.press != null ? H.press : 0); } catch (e) { /* skip */ }
      g.restore();
    }

    /* ---------- a small board with pieces (title + gallery): origin = the board's top-left, size bw × bh ---------- */
    _miniBoard(pic, bw, bh, opt = {}) {
      const P = PA(); if (!P) return;
      const g = this.g, W0 = 440, k = bw / W0, H0 = bh / k;
      g.save(); g.scale(k, k);
      try { P.drawBoard(g, { w: W0, h: H0, r: 22 }, pic.scene || 'beds', pic.season || 0, { frame: 20, alive: opt.alive || 0, shine: opt.shine || 0, t: this.time, flip: !!pic.flip }); } catch (e) { /* skip */ }
      const m = Math.min(W0, H0);
      for (const s of opt.shadows || []) {
        g.save(); g.translate(s.u * W0, s.v * H0);
        try { P.drawShadow(g, s.thing, (s.rs || 0.36) * m, { glow: s.glow || 0 }); } catch (e) { /* skip */ }
        g.restore();
      }
      (pic.pieces || []).forEach((q, i) => {
        if (!q || !q.thing) return;
        const hop = opt.alive ? Math.max(0, Math.sin(this.time * 4.2 - i * 0.9)) * 8 : 0;
        g.save(); g.translate(q.u * W0, q.v * H0 - hop);
        try { P.drawPiece(g, q.thing, (q.rs || 0.36) * m, { alive: opt.alive || 0, season: pic.season || 0, t: this.time + i }); } catch (e) { /* skip */ }
        g.restore();
      });
      g.restore();
    }

    /* ---------- title: Nana waving with a big puzzle piece beside a small board (2 shadows, 1 piece in, 1 hovering) ---------- */
    _titleScene(w, o) {
      const W = this.W, H = this.H, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY;
      const blink = Math.sin(this.time * 1.3) > 0.985;
      const pic = { scene: 'beds', season: this._season, pieces: [{ thing: { kind: 'obj', obj: 'umbrella', color: 'red' }, u: 0.28, v: 0.6, rs: 0.42 }] };
      const shadows = [{ thing: { kind: 'obj', obj: 'boot', color: 'blue' }, u: 0.72, v: 0.45, rs: 0.42, glow: 0.5 + 0.5 * Math.sin(this.time * 4) }];
      let nh, px, bw, bx, by;
      if (portrait) {
        nh = Math.min(300, H * 0.21); px = (ins.left || 0) + 34 + nh * 0.42;
        bw = Math.min(330, W - (ins.right || 0) - (px + nh * 0.5) - 40); bx = W - (ins.right || 0) - 36 - bw; by = gy - 34 - bw * 0.68;
      } else {
        nh = Math.min(330, H * 0.46); px = (ins.left || 0) + 34 + nh * 0.44;
        bw = clamp(W * 0.25, 230, 340); bx = W - (ins.right || 0) - 44 - bw; by = gy - 40 - bw * 0.68;
      }
      const bh = bw * 0.68;
      this._nana({ blink }, { x: px, y: gy - 4, h: nh }, { frame: 'nana_full_wave' });
      this.g.save(); this.g.translate(bx, by + Math.sin(this.time * 1.4) * 3); this.g.rotate(-0.03);
      this._miniBoard(pic, bw, bh, { shadows, alive: 0.6 });
      this.g.restore();
      // a piece floating towards its shadow, bobbing
      const P = PA();
      if (P) {
        const u = (Math.sin(this.time * 1.1) + 1) / 2, s = bw / 440 * 0.42 * Math.min(440, bh / (bw / 440));
        const hx = bx + bw * 0.74 + 30 - u * 30, hy = by + bh * 0.4 - 46 - u * 14;
        this.g.save(); this.g.translate(hx, hy); this.g.rotate(0.12 * Math.sin(this.time * 1.7)); this.g.scale(1.1, 1.1);
        try { P.drawPiece(this.g, { kind: 'obj', obj: 'boot', color: 'blue' }, s, { lift: 1, glow: 0.3 }); } catch (e) { /* skip */ }
        this.g.restore();
      }
      this._sparkT = (this._sparkT || 0) - (o.dt || 0);
      if (this._sparkT <= 0) { this._sparkT = 1.1; this.burst('sparkles', bx + bw * (0.2 + Math.random() * 0.6), by + bh * 0.3, { n: 4 }); }
    }
    /* ---------- session done: the session's finished pictures pop in one by one and come alive; Nana cheers ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY;
      this._galleryT += o.dt || 0;
      const panel = o.boxes && o.boxes.done;
      const pics = this.gallery.length ? this.gallery : [{ scene: 'beds', season: 0, pieces: [{ thing: { kind: 'obj', obj: 'umbrella', color: 'red' }, u: 0.3, v: 0.6, rs: 0.4 }] }];
      const n = pics.length, AR = 0.66, gap = 14;
      // the grid (cols × rows) that gives the biggest cards in a free area
      const fit = (x0, x1, y0, y1) => {
        let best = { s: 0, c: 1, r: 1, x0, x1, y0, y1 };
        for (let c = 1; c <= n; c++) {
          const r = Math.ceil(n / c), cw = (x1 - x0 - gap * (c - 1)) / c, ch = (y1 - y0 - gap * (r - 1)) / r;
          const s = Math.min(cw, ch / AR);
          if (s > best.s) best = { s, c, r, x0, x1, y0, y1 };
        }
        return best;
      };
      // the giant sunflower: rises from behind the fence and opens (world.bloom animates rise / open / squash / glow; the spot and
      // size are ours so it never runs under the done panel or the gallery)
      const C = w.bloom;
      let bloom = null;
      if (portrait) {
        const cs = clamp(W * 0.26, 140, 200);
        bloom = { x: W - (ins.right || 0) - 28 - cs / 2, gy: gy - 6, size: cs };
      } else {
        // under the done panel when there is room for most of it, else in its own column between Nana and the gallery
        const room = panel ? gy - (panel.y + panel.h) - 20 : 0;
        if (panel && room >= 200) bloom = { x: panel.x + panel.w / 2, gy: gy - 6, size: clamp(room / 1.62, 120, 210) };
        else { const cs = clamp(H * 0.24, 120, 180); bloom = { x: (ins.left || 0) + 250 + cs / 2, gy: gy - 6, size: cs, col: true }; }
      }
      if (bloom && (w.flowers || []).length) {   // keep the sunflower's stem ≥ 50 px from every bed flower (QA P3-9)
        const fx = w.flowers.map(f => f.x), ok = x => fx.every(v => Math.abs(v - x) >= 50);
        const lo = (ins.left || 0) + bloom.size * 0.5, hi = W - (ins.right || 0) - bloom.size * 0.5;
        if (!ok(bloom.x)) for (let k = 1; k < 80; k++) {
          const xs = [bloom.x - k * 5, bloom.x + k * 5].filter(x => x >= lo && x <= hi && ok(x));
          if (xs.length) { const dx = xs[0] - bloom.x; bloom.x = xs[0]; if (bloom.col) bloom.dx = dx; break; }
        }
      }
      let best;
      if (portrait) {   // above Nana and the bloom across the full width
        const xa = (ins.left || 0) + 20, xb = W - (ins.right || 0) - 20, ya = panel ? panel.y + panel.h + 20 : H * 0.4, PB = L.nanaBox;
        best = fit(xa, xb, ya, Math.min(PB ? PB.y : gy - 220, bloom.gy - bloom.size * 1.62) - 10);
      } else best = fit((ins.left || 0) + 250 + (bloom.col ? bloom.size + 20 + Math.max(0, bloom.dx || 0) : 0), (panel ? panel.x : W * 0.6) - 20, (ins.top || 0) + 24, gy - ((w.flowers || []).length ? 88 : 24));   // above the flower bed
      const { x0, x1, y0, y1 } = best;
      const cw = Math.min(best.s, 300), ch = cw * AR;
      const tw = best.c * cw + (best.c - 1) * gap, th = best.r * ch + (best.r - 1) * gap;
      const ox = x0 + (x1 - x0 - tw) / 2, oy = y0 + (y1 - y0 - th) / 2;
      const g = this.g, P = PA();
      if (P && P.drawBloom && bloom && C) {
        const rise = clamp(ip(C, 'y', 1), 0, 1), open = clamp(C.open || 0, 0, 1), glow = clamp(C.glow || 0, 0, 1), H1 = bloom.size * 1.6;
        if (glow > 0.01) {   // a soft warm glow behind the opened flower head
          const hy = bloom.gy - bloom.size * 1.2, gr = g.createRadialGradient(bloom.x, hy, 0, bloom.x, hy, bloom.size * 0.9);
          gr.addColorStop(0, `rgba(255,236,160,${(0.45 * glow).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,236,160,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(bloom.x, hy, bloom.size * 0.9, 0, TAU); g.fill();
        }
        g.save(); g.beginPath(); g.rect(bloom.x - bloom.size * 1.2, bloom.gy - H1 - 40, bloom.size * 2.4, H1 + 44); g.clip();
        g.fillStyle = 'rgba(60,80,40,0.2)'; g.beginPath(); g.ellipse(bloom.x, bloom.gy, bloom.size * 0.45 * rise, bloom.size * 0.06, 0, 0, TAU); g.fill();
        g.translate(bloom.x, bloom.gy + (1 - rise) * H1); g.rotate(C.sway || 0); g.scale(ip(C, 'sx', 1) || 1, ip(C, 'sy', 1) || 1);
        try { P.drawBloom(g, bloom.size, open, C.t != null ? C.t : t); } catch (e) { /* skip */ }
        g.restore();
        this._bloomPos = { x: bloom.x, y: bloom.gy - bloom.size * 1.2 };
      }
      this._flowers(w, 1);   // the flower bed in front of the sunflower's stem
      this._nana({ blink: false, hop: Math.max(0, Math.sin(t * 5)) * 0.6 }, L.nana, { frame: Math.sin(t * 3) > 0 ? 'nana_cheer' : 'nana_happy' });
      pics.forEach((pic, i) => {
        const T = this._galleryT - 0.4 - i * 0.28; if (T <= 0) return;
        const s = easeOutBack(clamp(T / 0.45, 0, 1)), c = i % best.c, r = Math.floor(i / best.c);
        const cx = ox + c * (cw + gap) + cw / 2, cy = oy + r * (ch + gap) + ch / 2 + Math.sin(t * 1.6 + i * 0.8) * 4;
        g.save(); g.translate(cx, cy); g.rotate(Math.sin(t * 1.1 + i) * 0.025 + (i % 2 ? 0.02 : -0.02)); g.scale(s, s); g.translate(-cw / 2, -ch / 2);
        this._miniBoard(pic, cw, ch, { alive: clamp(T - 0.3, 0, 1) });
        g.restore();
        if (T > 0 && T - (o.dt || 0) <= 0.05) this.burst('sparkles', cx, cy, { n: 6 });
      });
      this._noteT = (this._noteT || 0) - (o.dt || 0);
      if (this._noteT <= 0) { this._noteT = 0.6; this.burst('sparkles', x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0), { n: 6 }); }
    }
    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((FW.CONFIG && FW.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * (H > W ? 0.4 : 0.42);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(70,45,25,.25)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#C98D52'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#8E5A2C'; g.stroke();
      g.fillStyle = '#FFF9EE'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#E6B47E'; g.stroke();
      const I = FW.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#7D6A4A', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 58, '#8E5A2C', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#7D6A4A', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#8E5A2C', '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random, q = Math.max(0.5, this.quality);
      const colOf = c => (c && FW.PALETTE && FW.PALETTE[c]) ? FW.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
      if (type === 'sparkles') {
        const n = Math.round((opt.n || 20) * q);
        for (let i = 0; i < n; i++) {
          const a = R() * TAU, sp = 100 + R() * 240;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'sparkle' : 'pstar', tint: opt.color ? colOf(opt.color) : CONF[i % CONF.length], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 160, drag: 1.2, t: 0, life: 0.8 + R() * 0.5, size: 16 + R() * 14, rot: R() * TAU, vr: 3 });
        }
      } else if (type === 'ring') {
        fx.push({ k: 'ring', x, y, t: 0, life: opt.life || 0.4, size: opt.size || 90, color: opt.rgb || '255,255,255' });
      } else if (type === 'star') {
        fx.push({ k: 'star', x0: x, y0: y, x1: this.hudStar.x, y1: this.hudStar.y, t: -(opt.delay || 0), life: 0.8, size: 70, onDone: opt.onDone });
      } else if (type === 'confetti') {
        const n = Math.round(110 * q);
        for (let i = 0; i < n; i++) {
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'confetti_a' : 'confetti_b', tint: CONF[i % CONF.length], x: R() * this.W, y: -20 - R() * this.H * 0.5, vx: (R() - 0.5) * 60, vy: 60 + R() * 120,
            g: 30, drag: 0.6, t: 0, life: 5 + R() * 2, size: 22 + R() * 12, rot: R() * TAU, vr: (R() - 0.5) * 10, sway: R() * TAU });
        }
      } else if (type === 'drop') {    // a rain drop falling off a hanging piece onto the lawn (rings where it lands)
        const gy = opt.ground || ((this._L && this._L.groundY) || this.H) - 6;
        fx.push({ k: 'drop', x, y, y0: y, gy: Math.max(y + 8, gy - R() * 10), vy: 30, t: 0, life: 3 });
      } else if (type === 'count') {   // a big numeral floats up over the counted balloons / dots
        fx.push({ k: 'num', x, y, t: 0, life: 0.9, text: String(opt.n || '') });
      } else if (type === 'puff') {    // the poof of a leftover piece / a ooh cloud
        const n = Math.round((opt.n || 7) * q);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + R() * 0.4, sp = 60 + R() * 70;
          fx.push({ k: 'p', sprite: 'dust', tint: opt.color || '#FFFFFF', x, y, vx: Math.cos(a) * sp + (opt.vx || 0), vy: Math.sin(a) * sp - 30, g: -20, drag: 2, t: 0, life: 0.6 + R() * 0.3, size: 26 + R() * 18, rot: R() * TAU, vr: 1 });
        }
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
          if (f.drag) { f.vx *= 1 - Math.min(0.9, f.drag * dt); f.vy = Math.min(f.vy, 200); if (f.sway != null) { f.sway += dt * 3; f.x += Math.sin(f.sway) * 30 * dt; } }
          f.x += f.vx * dt; f.y += f.vy * dt; f.rot += (f.vr || 0) * dt;
          const al = u > 0.7 ? (1 - u) / 0.3 : 1;
          if (f.tint) this._tinted(f.sprite, f.tint, f.x, f.y, f.size, f.rot, al);
          else this._sprite(f.sprite, f.x, f.y, f.size, f.rot, al);
        } else if (f.k === 'ring') {
          g.strokeStyle = `rgba(${f.color},${0.8 * (1 - u)})`; g.lineWidth = 6 * (1 - u) + 1;
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.3 + u * 0.5), 0, TAU); g.stroke();
        } else if (f.k === 'num') {
          const s = easeOutBack(clamp(u * 3, 0, 1)), al = u > 0.6 ? (1 - u) / 0.4 : 1;
          g.save(); g.globalAlpha *= al; g.translate(f.x, f.y - u * 50); g.scale(s, s);
          outlinedText(g, f.text, 0, 0, 84, '#FFF6D8', '#8E5A2C', 200); g.restore();
        } else if (f.k === 'drop') {
          if (!f.hit) {
            f.vy += 1500 * dt; f.y += f.vy * dt;
            if (f.y >= f.gy) { f.hit = true; f.y = f.gy; f.t = 0; f.life = 0.45; }
            const r = 4.2, st = clamp(1 + f.vy / 900, 1, 1.8);
            g.save(); g.translate(f.x, f.y); g.scale(1 / Math.sqrt(st), st);
            g.fillStyle = 'rgba(176,214,236,0.92)'; g.strokeStyle = 'rgba(80,128,160,0.75)'; g.lineWidth = 1.4;
            g.beginPath(); g.moveTo(0, -r * 2.3); g.quadraticCurveTo(r * 1.1, -r * 0.2, 0, r); g.quadraticCurveTo(-r * 1.1, -r * 0.2, 0, -r * 2.3); g.fill(); g.stroke();
            g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(-r * 0.3, -r * 0.4, r * 0.3, 0, TAU); g.fill();
            g.restore();
          } else {
            g.strokeStyle = `rgba(230,244,252,${(0.85 * (1 - u)).toFixed(3)})`; g.lineWidth = 2;
            g.beginPath(); g.ellipse(f.x, f.y, 6 + 18 * u, (6 + 18 * u) * 0.3, 0, 0, TAU); g.stroke();
          }
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha) {
      const spr = FW.Assets.tinted ? FW.Assets.tinted(name, color, size * this.rs) : FW.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particles(list, layer) {
      if (!list) return;
      for (const p of list) {
        if ((p.layer || 'back') !== layer || !(p.alpha > 0.01)) continue;
        const nm = (p.sprite || p.type) === 'star' ? 'pstar' : (p.sprite || p.type);
        const tint = p.color && TINTABLE[nm] ? p.color : null;
        if (tint) this._tinted(nm, tint, p.x, p.y, p.size, p.rot || 0, p.alpha);
        else this._sprite(nm, p.x, p.y, p.size, p.rot || 0, p.alpha, null, p.flipX);
      }
    }
    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = FW.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
      const spr = FW.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.nanaHit && w.nanaHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h); }
      g.strokeStyle = 'rgba(255,140,0,.7)';
      for (const s of w.slots || []) { const z = w.slotZone && w.slotZone(s.id); if (z) g.strokeRect(z.x, z.y, z.w, z.h); }
      for (const p of w.pieces || []) {
        if (p.state !== 'rest') continue;
        const c = w.pieceHit && w.pieceHit(p.id); if (!c) continue;
        g.strokeStyle = 'rgba(0,160,0,.7)'; g.beginPath(); g.arc(c.x, c.y, c.r, 0, TAU); g.stroke();
      }
    }
  }
  /** A Talk-time picture (question or answer button), drawn with PuzzleArt.drawIcon into a small canvas. */
  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    if (!thing || !PA()) return;
    try { g.save(); g.translate(cw / 2, ch / 2); PA().drawIcon(g, thing, Math.min(ch, cw) * 0.94); g.restore(); } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.tileXs = tileXs;
  Renderer.windmills = windmills;
  FW.Renderer = Renderer;
})(window.FW = window.FW || {});
