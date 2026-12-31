/* LP.Renderer (Tibu's Lotus Pond Puzzle) — draws the jungle lotus pond and the jigsaw on one canvas (DESIGN §E):
 * the season sky (ambient colours crossfading spring → summer → autumn (rainy) → winter (misty)), the sun / the pale winter sun
 * disc, clouds, soft sunbeams, the far jungle (hazy hills, emergent trees, a far waterfall), winter mist bands, the mid jungle
 * (palms, bananas, elephant ears, ferns on the far bank), the ground (mossy bank strip + the calm jade-teal pond, + water fill),
 * the near mossy bank under Tibu, the season tint (backdrop only) — tools/env_scenes.js RECIPE — weather particles (petals,
 * butterflies, pond glints, dragonflies, rain + ripple rings on the pond, drips, dew, mist puffs), then the round: a soft animated
 * water shimmer band under every pond row, the bamboo easel poles, the lotus bank, the teak frame with the painting (paper
 * wipe-in, jiggle, page turn — MECHANICS §3) with its holes and placed pieces, the mossy rocks + reeds at the rows' ends, the
 * floating lotus leaves (PuzzleArt.drawLeaf, E.8), the standing pieces, Tibu the little monkey (mood frames, blink, talk flaps,
 * hop, lean; his knitted scarf in winter), the moving pieces, the firefly, surprises (the tree frog, the koi blowing bubbles), the
 * hint hand and the held piece LAST, then fx and the chapter banner. The board, pieces and Tibu are drawn after the rain / mist /
 * tint, so the answers never dim. Title: Tibu waving with a wooden piece beside a small board. Session done: the lotus bank sways,
 * the giant lotus rises and opens, the finished pictures pop in. Logical coordinates (short side 720) × render scale rs. */
(function (LP) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['spring', 'summer', 'autumn', 'winter'];
  // tools/art_env.js / env_scenes.js RECIPE tables: SKY (fallback gradient), WATER_BOTTOM (pond fill below the ground tile),
  // SHIMMER (pond-row shimmer + ripple rings), FAR_FILL (tall-portrait gap fill far → mid), BANK (the near bank under Tibu)
  const SKY = {"spring":[[0,"#BFE3EE"],[1,"#E8F3DA"]],"summer":[[0,"#A9DDF0"],[1,"#F4F0C8"]],"autumn":[[0,"#A8BCC4"],[1,"#D9DEC8"]],"winter":[[0,"#D5E2E2"],[1,"#EEF2E8"]]};
  const WATER_BOTTOM = {"spring":"#85BCB4","summer":"#8DBFB5","autumn":"#82AEA9","winter":"#A7C1BF"};
  const SHIMMER = {"spring":"#D6EDE5","summer":"#D9EDE3","autumn":"#C6DAD6","winter":"#DCE9E6"};
  const FAR_FILL = {"spring":["#BBD1AF","#92AE85"],"summer":["#BFD1AC","#97B084"],"autumn":["#AFC0A9","#8CA486"],"winter":["#CED8CB","#B2BFAE"]};
  const BANK = {"spring":{"moss":"#A3BB8A","mossSh":"#8CA675","mossLt":"#C0D3A8","earth":"#CCB590","earthSh":"#B79F78","rock":"#C1BBAC","rockSh":"#A8A294","ol":"#687862","water":"#D6EDE5","reed":"#ACBA8A"},"summer":{"moss":"#A9BE8D","mossSh":"#93AA7A","mossLt":"#C4D5AA","earth":"#CFB893","earthSh":"#BCA37C","rock":"#C5BEAE","rockSh":"#ADA697","ol":"#717E67","water":"#D9EDE3","reed":"#B2BD8D"},"autumn":{"moss":"#98AD8B","mossSh":"#849B79","mossLt":"#B1C2A5","earth":"#B8AB91","earthSh":"#A5977D","rock":"#B0AFA6","rockSh":"#9A9990","ol":"#657466","water":"#C6DAD6","reed":"#A0AD8B"},"winter":{"moss":"#B5C1AD","mossSh":"#A4B19D","mossLt":"#CAD4C2","earth":"#CAC2B3","earthSh":"#B9B1A1","rock":"#C5C6BF","rockSh":"#B3B2AE","ol":"#8A948B","water":"#DCE9E6","reed":"#B9C2AE"}};
  // Tibu: 300×300 frames, feet anchor (150, 292); the visible body is ≈ 262 tall (docs/art/tibu_bbox.json y ≈ 35…297)
  const POM = { w: 300, h: 300, ax: 150, ay: 292, body: 287 };
  const SNAIL = { w: 160, h: 140, ax: 80, ay: 136 };
  // docs/art/tibu_hand.json `scarf` (frame space, the same in every frame): where characters/scarf.svg's neck-band anchor (100, 50)
  // sits, drawn w px wide, rotated rot° about the anchor, in FRONT of Tibu (winter: alpha = ambient.winterA)
  const SCARF = { w: 200, h: 120, ax: 100, ay: 50 };
  const SCARF_AT = { x: 152, y: 201, w: 112, rot: 0 };
  // LEGACY fallback (scarf.svg missing): the old nightcap.svg band anchor per frame
  const CAP = { w: 200, h: 180, ax: 100, ay: 150, s: 0.75 };
  const CAP_AT = { idle: [160, 72, 0], blink: [160, 72, 0], talk: [160, 72, 0], happy: [157.8, 68.8, -3], cheer: [157.8, 68.8, -3],
    think: [148.6, 73.9, -10], oops: [161.8, 74, 8], wave: [158.5, 71.9, -2], full_wave: [158.5, 71.9, -2], point: [172.4, 68.6, 6], ooh: [157.1, 68.8, -4] };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const PA = () => LP.PuzzleArt;
  const TINTABLE = { dot: 1, confetti_a: 1, confetti_b: 1, mote: 1, sparkle: 1, pstar: 1, dust: 1 };
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`; };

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
  const TILE = { far: [1200, 720], mid: [1200, 300], ground: [1200, 260] };
  const FAR_HILLTOP = 430, FAR_OPAQUE = 600, MID_BASE = 212, MID_OPAQUE = 196, GROUND_LINE = 56, BANK_TOP = 28;
  /** Pure layout of the jungle-pond layers for a W × H screen. ins = safe-area insets; ui = world.layout (optional: board, bubble,
   *  hud, tray.rows, item, tibu) → the water line sits above the first pond row and below the board; without ui it is estimated. */
  function envLayout(W, H, ins, ui) {
    ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const portrait = H > W, tall = H / W > 1.6;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
    const kf = kp, km = kp, kg = portrait ? 1.15 : 1;
    const fr = (ui && ui.frame) || 22, item = (ui && ui.item) || 112;
    const B = ui && ui.board, rows = (ui && ui.tray && ui.tray.rows) || [], row0 = rows[0];
    const boardT = B ? B.y - fr : (portrait ? 0.24 * H : ins.top + 26);
    const boardB = B ? B.y + B.h + fr : (portrait ? 0.6 * H : 0.6 * H);
    // the WATER LINE (far bank front edge = ground y GROUND_LINE): just under the board, always above the first pond row
    let shoreY = Math.round(Math.max(boardB + 34, H * (portrait ? 0.6 : 0.62)));
    if (row0 && row0.line) shoreY = Math.min(shoreY, Math.round(row0.line - 0.75 * item));
    shoreY = Math.min(shoreY, H - ins.bottom - 90);
    const midBase = shoreY - 22 * kg;                         // the far-bank plants stand just behind the bank's top edge
    const hillTop = portrait ? Math.max(ins.top + 150, boardT - 26 * kf) : midBase - 150 * km;
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W / 2 - 600 * kf), y: Math.round(hillTop - FAR_HILLTOP * kf) };
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round((ins.left || 0) + 40 - 70 * km), y: Math.round(midBase - MID_BASE * km) };
    const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W / 2 - 600 * kg), y: shoreY - GROUND_LINE * kg };
    ground.fillY = ground.y + 258 * kg;
    // the gap between the far tile's bottom and the mid tile's opaque band (tall portraits): FAR_FILL gradient
    const gap = { y0: Math.round(far.y + 720 * kf) - 1, y1: Math.round(mid.y + (MID_OPAQUE + 4) * km) };
    const bankTop = shoreY - (GROUND_LINE - BANK_TOP) * kg;
    // the sun: landscape in the free column right of the board (below the HUD); portrait in the gap bubble → board, right side
    const hud = ui && ui.hud ? ui.hud : { x: W - ins.right - 160, y: ins.top, w: 160, h: 96 };
    const hudB = hud.y + hud.h;
    let sun, clouds;
    if (!portrait) {
      const bx = B ? B.x + B.w + fr : W - ins.right - Math.max(170, 0.2 * W);
      const x0 = bx + 8, x1 = W - ins.right - 4;
      if (x1 - x0 >= 100) { const s = clamp((x1 - x0) * 0.62, 72, 124); sun = { x: (x0 + x1) / 2, y: Math.max(hudB + s * 0.62, ins.top + 70), size: s }; }
      else {   // no free column: in the sky strip above the board, between the bubble and the HUD
        const bub = ui && ui.bubble ? ui.bubble : { x: ins.left + 12, y: ins.top + 18, w: 206, h: 168 };
        const s = clamp((boardT - ins.top) * 0.8, 60, 100), xa = bub.x + bub.w + s * 0.7, xb = hud.x - s * 0.7;
        sun = { x: xb > xa ? xa + 0.62 * (xb - xa) : (W - ins.right) * 0.6, y: Math.max(ins.top + s * 0.55, (ins.top + boardT) / 2), size: s };
      }
      clouds = { y0: ins.top + 40, y1: Math.max(ins.top + 60, hillTop - 50), s: 0.5 };
    } else {
      const bub = ui && ui.bubble ? ui.bubble : { x: 24, y: ins.top + 110, w: W - 48, h: 124 };
      const g0 = bub.y + bub.h + 6, g1 = Math.max(g0 + 40, boardT - 4);
      const s = clamp((g1 - g0) * 0.85, 64, 104);
      sun = { x: W - ins.right - Math.max(70, 0.17 * W), y: g0 + Math.min(s * 0.62, (g1 - g0) * 0.48), size: s };
      clouds = { y0: ins.top + 36, y1: Math.max(ins.top + 60, boardT - 60), s: 0.46 };
    }
    // the near bank under Tibu (a mossy corner of the bank at the bottom left: Tibu's feet stand on its top)
    const tb = ui && ui.tibu ? ui.tibu : { x: ins.left + 118, y: H - ins.bottom - 18, h: 230 };
    const nearBank = { x: tb.x, y: tb.y, h: tb.h };
    return { portrait, tall, kp, shoreY, waterY: shoreY, bankTop, midBase, hillTop, horizonY: shoreY, skyY0: ins.top, skyY1: shoreY,
      far, mid, ground, gap, sun, clouds, nearBank,
      mist: [hillTop + 80 * kf, midBase - 70 * km, shoreY + 10 * kg],
      water: { y0: shoreY, y1: H } };
  }
  /** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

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
      LP.Assets.dropExact();
      this._envKey = '';
    }
    prewarm(layout, level) {   // rasterise the big tiles of a season ahead of time
      if (layout) this._envFor(layout);
      const E = this._env; if (!E) return;
      const m = MOODS[clamp(level | 0, 0, 3) % 4];
      for (const l of ['far', 'mid', 'ground']) this._tile(l, m);
    }
    /** the session's finished pictures for the done screen (main passes sessionDone.pictures) */
    setGallery(list) { this.gallery = (list || []).slice(-8); this._galleryT = 0; }   // the last 8: big enough to recognise on a phone
    clearGallery() { this.gallery = []; }

    /* ---------- env ---------- */
    _envFor(L) {
      const ins = (L && L.ins) || { top: 0, left: 0, right: 0, bottom: 0 };
      const B = L && L.board, r0 = L && L.tray && L.tray.rows && L.tray.rows[0];
      const key = [this.W, this.H, Math.round(ins.top), Math.round(ins.left), Math.round(ins.right),
        B ? [B.x, B.y, B.w, B.h].map(Math.round).join('/') : '', r0 ? Math.round(r0.line) : ''].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, ins, L);
      this._envKey = key;
      return this._env;
    }
    _tile(layer, m) {
      const E = this._env, Ly = E[layer];
      return LP.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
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
      const E = this._envFor(this._L);
      if (weather.setWater && this._waterKey !== this._envKey) { weather.setWater(E.water.y0 + 6, E.water.y1 - 4); this._waterKey = this._envKey; }   // rain rings / glints on the pond
      this._bankAt = o.title ? this._titleGeo() : (this._L && this._L.tibu) || E.nearBank;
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

    /* ---------- backdrop (DESIGN §E.1, RECIPE): sky gradient → sun (or the pale winter sun) → clouds → sunbeams → far jungle (+ gap
       fill on tall portraits) → mist band → mid jungle → mist band → ground (bank + pond, + water fill) → mist over the far water →
       the near bank under Tibu → season tint (backdrop only: the board, pieces and Tibu are drawn after it); seasons crossfade ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : 'spring', from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1), fading = from !== to && mix < 1;
      const t = this.time;
      // sky: the weather's crossfaded ambient colours from the top down to the water line
      const gr = g.createLinearGradient(0, E.skyY0, 0, E.skyY1);
      if (amb.skyTop) { gr.addColorStop(0, amb.skyTop); if (amb.skyMid) gr.addColorStop(0.5, amb.skyMid); gr.addColorStop(1, amb.skyBottom || amb.skyTop); }
      else for (const [o, c] of SKY[to]) gr.addColorStop(o, c);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // the warm sun (summer a little bigger and higher) / the pale winter sun disc behind the mist (env/moon.svg)
      const sn = E.sun, summer = clamp(amb.rays == null ? 0 : (amb.rays - 0.45) / 0.35, 0, 1);
      const sp = { x: sn.x, y: sn.y - 6 * summer, size: sn.size * (1 + 0.08 * summer) };
      const sunA = clamp(amb.sunA == null ? 1 : amb.sunA, 0, 1), moonA = clamp(amb.moonA || 0, 0, 1);
      if (sunA > 0.02) {
        const glow = g.createRadialGradient(sp.x, sp.y, sp.size * 0.2, sp.x, sp.y, sp.size * 1.3);
        glow.addColorStop(0, `rgba(255,248,220,${(0.45 * sunA).toFixed(3)})`); glow.addColorStop(1, 'rgba(255,248,220,0)');
        g.fillStyle = glow; g.beginPath(); g.arc(sp.x, sp.y, sp.size * 1.3, 0, TAU); g.fill();
        g.globalAlpha = sunA; this._img('sun', sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size); g.globalAlpha = 1;
      }
      if (moonA > 0.02) {
        const m = { x: sp.x, y: sp.y + Math.sin(t * 0.3) * 2, size: sp.size * 1.05 };
        const hg = g.createRadialGradient(m.x, m.y, m.size * 0.2, m.x, m.y, m.size * 1.2);
        hg.addColorStop(0, `rgba(255,252,240,${(0.4 * moonA).toFixed(3)})`); hg.addColorStop(1, 'rgba(255,252,240,0)');
        g.fillStyle = hg; g.beginPath(); g.arc(m.x, m.y, m.size * 1.2, 0, TAU); g.fill();
        g.globalAlpha = moonA; this._img('moon', m.x - m.size / 2, m.y - m.size / 2, m.size, m.size); g.globalAlpha = 1;
      }
      // clouds drift in the upper sky (behind the jungle)
      const cs = E.clouds.s / 0.6;
      for (const c of weather.clouds || []) {
        if (!(c.alpha > 0.01)) continue;
        const w = 300 * (c.s || 0.6) * cs, h = 160 * (c.s || 0.6) * cs;
        g.save(); g.globalAlpha = c.alpha; g.translate(c.x, clamp(c.y, E.clouds.y0, E.clouds.y1)); if (c.flipX) g.scale(-1, 1);
        this._img(c.type || 'cloud_a', -w / 2, -h / 2, w, h); g.restore();
      }
      // soft sunbeams slanting down from the sun through the canopy (spring / summer)
      const rays = clamp(amb.rays || 0, 0, 1) * sunA;
      if (rays > 0.02) {
        const rc = /^#[0-9a-f]{6}$/i.test(amb.raysColor || '') ? amb.raysColor : '#FFF4C8';
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) {
          const ang = 2.05 + i * 0.16 + Math.sin(t * 0.21 + i * 1.7) * 0.025, len = Math.max(W, H) * 0.9, wd = 0.05 + 0.025 * (i % 2);
          const al = rays * (0.055 + 0.02 * Math.sin(t * 0.6 + i * 1.3));
          const bg = g.createLinearGradient(sp.x, sp.y, sp.x + Math.cos(ang) * len, sp.y + Math.sin(ang) * len);
          bg.addColorStop(0, hexA(rc, al)); bg.addColorStop(0.65, hexA(rc, al * 0.4)); bg.addColorStop(1, hexA(rc, 0));
          g.fillStyle = bg; g.beginPath(); g.moveTo(sp.x, sp.y);
          g.lineTo(sp.x + Math.cos(ang - wd) * len, sp.y + Math.sin(ang - wd) * len); g.lineTo(sp.x + Math.cos(ang + wd) * len, sp.y + Math.sin(ang + wd) * len);
          g.closePath(); g.fill();
        }
        g.restore();
      }
      const mist = clamp(amb.mist || 0, 0, 1);
      const layer = l => {
        const Ly = E[l];
        const one = (m, al) => {
          if (al <= 0.01) return;
          const tl = this._tile(l, m); if (!tl) return;
          g.globalAlpha = al;
          for (const x of tileXs(Ly.x0, Ly.w, W)) {   // far / mid: every other tile is MIRRORED (seamless, no repeated landmarks)
            const k = Math.round((x - Ly.x0) / Ly.w), mirror = l !== 'ground' && (k & 1);
            if (mirror) { g.save(); g.translate(x + Ly.w, Ly.y); g.scale(-1, 1); g.drawImage(tl, 0, 0, Ly.w + 0.5, Ly.h); g.restore(); }
            else g.drawImage(tl, x, Ly.y, Ly.w + 0.5, Ly.h);
          }
          if (l === 'far' && E.gap && E.gap.y1 > E.gap.y0) {
            const fg = g.createLinearGradient(0, E.gap.y0, 0, E.gap.y1); fg.addColorStop(0, FAR_FILL[m][0]); fg.addColorStop(1, FAR_FILL[m][1]);
            g.fillStyle = fg; g.fillRect(0, E.gap.y0, W, E.gap.y1 - E.gap.y0);
          }
          if (l === 'ground' && Ly.fillY < H) { g.fillStyle = WATER_BOTTOM[m]; g.fillRect(0, Ly.fillY - 0.5, W, H - Ly.fillY + 0.5); }
          g.globalAlpha = 1;
        };
        if (fading) { one(from, 1); one(to, mix); } else one(to, 1);
      };
      layer('far');
      if (mist > 0.01) this._mistBand(E.mist[0], 46 * E.far.k, mist, 0);
      layer('mid');
      if (mist > 0.01) this._mistBand(E.mist[1], 40 * E.mid.k, mist * 0.85, 1);
      layer('ground');
      if (mist > 0.01) this._mistBand(E.mist[2], 30 * E.ground.k, mist * 0.7, 2);
      // the near mossy bank under Tibu (both seasons while crossfading)
      if (this._bankAt) { if (fading) { this._nearBank(this._bankAt, from, 1); this._nearBank(this._bankAt, to, mix); } else this._nearBank(this._bankAt, to, 1); }
      // season light (over the backdrop only: the board, pieces and Tibu are drawn after it and never dim)
      if (amb.tint) { g.fillStyle = typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`; g.fillRect(0, 0, W, H); }
    }
    /** a soft drifting fog band centred at y (half height hh): a horizontal gradient strip + two slow wandering puffs */
    _mistBand(y, hh, k, i) {
      const g = this.g, W = this.W, t = this.time;
      const gr = g.createLinearGradient(0, y - hh, 0, y + hh);
      gr.addColorStop(0, 'rgba(250,253,250,0)'); gr.addColorStop(0.5, `rgba(250,253,250,${(0.3 * k).toFixed(3)})`); gr.addColorStop(1, 'rgba(250,253,250,0)');
      g.fillStyle = gr; g.fillRect(0, y - hh, W, 2 * hh);
      g.fillStyle = `rgba(250,253,250,${(0.14 * k).toFixed(3)})`;
      for (let j = 0; j < 2; j++) {
        const span = W + 700, x = ((t * (7 + i * 3 + j * 2) + i * 310 + j * 0.5 * span) % span) - 350;
        g.beginPath(); g.ellipse(x, y + (j ? -0.2 : 0.15) * hh, 320, hh * 0.55, 0, 0, TAU); g.fill();
      }
    }
    /** the near bank: a mossy corner of the pond bank at the bottom left that Tibu stands on (feet b.x, b.y; Tibu height b.h) */
    _nearBank(b, m, al) {
      if (!b || al <= 0.01) return;
      const g = this.g, C = BANK[m] || BANK.spring, H = this.H, L = this._L || {}, ins = L.ins || {};
      const h = b.h || 230, x = b.x, y = b.y, xl = (ins.left || 0) - 30, xr = x + 0.5 * h, top = y - 0.02 * h, bot = H + 6;
      g.save(); g.globalAlpha *= al;
      // its soft reflection / shade on the water
      g.fillStyle = 'rgba(70,110,100,0.16)'; g.beginPath(); g.ellipse(xr - 0.12 * h, y + 0.05 * h, 0.32 * h, 0.05 * h, 0, 0, TAU); g.fill();
      // earthy side
      g.beginPath(); g.moveTo(xl, top - 0.16 * h);
      g.quadraticCurveTo(x - 0.25 * h, top - 0.07 * h, x + 0.12 * h, top - 0.03 * h);
      g.quadraticCurveTo(xr - 0.02 * h, top - 0.01 * h, xr, top + 0.06 * h);
      g.quadraticCurveTo(xr + 0.02 * h, y + 0.12 * h, xr - 0.08 * h, bot); g.lineTo(xl, bot); g.closePath();
      const eg = g.createLinearGradient(0, top, 0, Math.min(bot, top + 0.5 * h)); eg.addColorStop(0, C.earth); eg.addColorStop(1, C.earthSh);
      g.fillStyle = eg; g.fill(); g.lineWidth = 2.2; g.strokeStyle = C.ol; g.globalAlpha *= 0.55; g.stroke(); g.globalAlpha /= 0.55;
      // the moss cap with a scalloped lower edge
      g.beginPath(); g.moveTo(xl, top - 0.16 * h - 3);
      g.quadraticCurveTo(x - 0.25 * h, top - 0.07 * h - 3, x + 0.12 * h, top - 0.03 * h - 3);
      g.quadraticCurveTo(xr - 0.02 * h, top - 0.01 * h - 3, xr + 1, top + 0.06 * h);
      const n = 11; for (let i = n; i >= 0; i--) { const u = i / n, px = lerp(xl, xr, u), py = lerp(top - 0.06 * h, top + 0.09 * h, Math.sqrt(u)) + (i % 2 ? 0.024 * h : 0); g.lineTo(px, py); }
      g.closePath(); g.fillStyle = C.moss; g.fill();
      g.strokeStyle = C.mossLt; g.lineWidth = 3; g.globalAlpha *= 0.9;
      g.beginPath(); g.moveTo(xl, top - 0.16 * h - 2); g.quadraticCurveTo(x - 0.25 * h, top - 0.07 * h - 2, x + 0.12 * h, top - 0.03 * h - 2); g.stroke(); g.globalAlpha /= 0.9;
      // pebbles + grass tufts + a little reed clump at its water edge
      for (const [u, r] of [[0.18, 0.035], [0.62, 0.028], [0.82, 0.022]]) {
        const px = lerp(xl, xr, u), py = top + 0.16 * h + u * 0.05 * h;
        g.fillStyle = C.rock; g.beginPath(); g.ellipse(px, py, r * h, r * h * 0.62, 0, 0, TAU); g.fill();
        g.strokeStyle = C.ol; g.lineWidth = 1.2; g.globalAlpha *= 0.6; g.stroke(); g.globalAlpha /= 0.6;
      }
      g.strokeStyle = C.mossSh; g.lineWidth = 2.4; g.lineCap = 'round';
      for (const u of [0.1, 0.35, 0.7, 0.92]) {
        const px = lerp(xl, xr, u), py = top - 0.04 * h + u * 0.03 * h - (1 - u) * (1 - u) * 0.1 * h;
        g.beginPath(); for (let k = -2; k <= 2; k++) { g.moveTo(px + k * 3, py); g.lineTo(px + k * 5, py - 9 - (2 - Math.abs(k)) * 3); } g.stroke();
      }
      const rx = xr - 0.03 * h, ry = top + 0.06 * h, sway = Math.sin(this.time * 1.1) * 0.03;
      g.strokeStyle = C.reed; g.lineWidth = 3;
      g.beginPath(); for (let k = 0; k < 4; k++) { const a = -Math.PI / 2 + (k - 1.5) * 0.18 + sway; g.moveTo(rx + k * 3, ry); g.lineTo(rx + k * 3 + Math.cos(a) * 0.2 * h, ry + Math.sin(a) * 0.2 * h); } g.stroke();
      // a slow ripple ring where the bank meets the water
      const u2 = (this.time * 0.35) % 1;
      g.strokeStyle = hexA(C.water, 0.7 * (1 - u2)); g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(xr - 0.04 * h, y + 0.07 * h, 0.1 * h + u2 * 0.25 * h, (0.1 * h + u2 * 0.25 * h) * 0.22, 0, -Math.PI * 0.55, Math.PI * 0.55); g.stroke();
      g.restore();
    }
    /* ---------- the round ---------- */
    _game(w, o, a) {
      const L = this._L; if (!L) return;
      this._pegSeason = w.board ? w.board.season : this._season;
      const P = PA();
      const pieces = w.pieces || [], lines = w.lines || [];
      this._pondRows(lines);       // a soft animated water shimmer band under every pond row (behind the poles, leaves and pieces)
      this._easelLegs(w, a);
      this._flowers(w, a);
      this._board(w, a);
      this._trains(w, lines, a);   // the mossy rocks + reeds at the rows' right ends, behind the pieces
      this._leaves(w, a);          // the floating lotus leaves (E.8): after the water, before the pieces
      // DRAW ORDER (world keeps w.pieces sorted): pieces standing on their leaves (each with ripples in front of its leaf edge);
      // then the moving pieces; the held piece LAST
      const onLine = p => p.state === 'rest' || p.state === 'drop';
      let held = null;
      for (const p of pieces) {
        if (!onLine(p)) continue;
        this._piece(p, a, w);
        this._hay(p, a, lines, w);
      }
      // Tibu stands on the near bank in front of the rows but behind every moving / held piece
      this._tibu(w.tibu, L.tibu, { scarf: this._scarfA() });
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
    /** the pond rows' water (RECIPE): a soft lighter band along each row's surface (leaves float on ln.y) with slowly drifting
     *  highlight dashes — season colour SHIMMER, brighter in summer, calmer in winter */
    _pondRows(lines) {
      if (!lines.length) return;
      const g = this.g, A = this._amb || {}, item = (this._L && this._L.item) || 112, t = this.time;
      const to = MOODS.includes(A.env) ? A.env : 'spring', col = SHIMMER[to];
      const k = 1 + 0.25 * clamp((A.rays || 0) - 0.45, 0, 1) - 0.2 * clamp(A.mist || 0, 0, 1);
      for (const ln of lines) {
        const al = clamp(ln.a == null ? 1 : ln.a, 0, 1) * k; if (al <= 0.01) continue;
        const T = ln.tractor, x0 = ln.x0 - 0.35 * item, x1 = Math.max(ln.x1, T ? T.x + T.w : ln.x1) + 0.25 * item;
        const cx = (x0 + x1) / 2, cy = ln.y + 0.02 * item, rx = (x1 - x0) / 2, ry = 0.24 * item;
        g.save(); g.translate(cx, cy); g.scale(rx / ry, 1);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, ry);
        gr.addColorStop(0, hexA(col, 0.7 * al)); gr.addColorStop(0.55, hexA(col, 0.38 * al)); gr.addColorStop(1, hexA(col, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, ry, 0, TAU); g.fill(); g.restore();
        // drifting highlight dashes (two lanes, gentle sine lift)
        g.save(); g.lineCap = 'round';
        const n = Math.max(6, Math.round(rx / 34));
        for (let i = 0; i < n; i++) {
          const ph = (i * 0.6180339 + t * (0.012 + (i % 3) * 0.004)) % 1, x = x0 + 0.06 * (x1 - x0) + ph * 0.88 * (x1 - x0);
          const lane = (i % 2 ? 0.42 : -0.18) * ry, y = cy + lane + Math.sin(t * 1.3 + i * 1.9) * 1.6;
          const len = 10 + (i % 4) * 6, fade = Math.sin(Math.PI * ph) * (0.55 + 0.45 * Math.sin(t * 1.7 + i * 2.3));
          if (fade <= 0.05) continue;
          g.strokeStyle = `rgba(255,255,255,${(0.85 * fade * al).toFixed(3)})`; g.lineWidth = i % 2 ? 2.2 : 3;
          g.beginPath(); g.moveTo(x - len / 2, y); g.quadraticCurveTo(x, y - 1.6, x + len / 2, y); g.stroke();
        }
        g.restore();
      }
    }
    /** the floating lotus leaves (DESIGN §E.8: w.leaves from world, drawn by PuzzleArt.drawLeaf) — after the water, before the pieces */
    _leaves(w, a) {
      const P = PA(); if (!(P && P.drawLeaf && w.leaves && w.leaves.length)) return;
      const g = this.g, season = w.board ? w.board.season : this._season;
      for (const lf of w.leaves) {
        const x = ip(lf, 'x', a), y = ip(lf, 'y', a);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        g.save();
        try { P.drawLeaf(g, x, y, lf.w || 120, clamp(lf.unfurl == null ? 1 : lf.unfurl, 0, 1), clamp(lf.sink || 0, 0, 1), lf.rock || 0, season, this.time + (lf.id || 0) * 0.37); } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** the toy chests on the rug rows (MECHANICS §3) */
    _trains(w, lines, a) {
      const P = PA(), g = this.g; if (!P || !P.drawTrain || !lines.length) return;
      const season = w.board ? w.board.season : this._season;
      for (const ln of lines) {
        const al = clamp(ln.a == null ? 1 : ln.a, 0, 1); if (al <= 0.01) continue;
        // the toy chest: lid (springy open, may overshoot past 1), jolt (squash) and happy hop, interpolated (MECHANICS §3)
        const lid = Math.max(0, ip(ln, 'lid', a) || 0), jolt = ip(ln, 'jolt', a) || 0, hop = Math.max(0, ip(ln, 'hop', a) || 0);
        const tr = ln.tractor ? Object.assign({}, ln.tractor, { y: ln.tractor.y - hop }) : ln.tractor;
        const v = Object.assign({}, ln, { lid, jolt, hop, tractor: tr, item: this._L.item });
        g.save(); g.globalAlpha *= al;
        try { P.drawTrain(g, v, season, this.time); } catch (e) { /* skip */ }
        g.restore();
      }
    }
    /** the ripple rings + droplets in front of a standing piece's leaf edge (PuzzleArt.drawHayFront, E.8) */
    _hay(p, a, lines, w) {
      const P = PA(), B = p.base; if (!P || !P.drawHayFront || !B || p.air || p.state !== 'rest') return;   // the stand foot: only under a standing piece
      const ln = lines[p.line]; const al = ln ? clamp(ln.a == null ? 1 : ln.a, 0, 1) : 1; if (al <= 0.01) return;
      const box = P.pieceBox ? P.pieceBox(p.thing, p.size) : null, bw = box && box.w ? box.w : p.size, bh = box && box.h ? box.h : p.size;
      const g = this.g; g.save(); g.globalAlpha *= al;
      try { P.drawHayFront(g, ip(B, 'x', a), ip(B, 'y', a), bw, clamp(p.hay || 0, 0, 1), w.board ? w.board.season : this._season, this.time + (p.i || 0), bh); } catch (e) { /* skip */ }
      g.restore();
    }
    /** the flower bed: one flower per finished picture (sway about the base, grow spring may overshoot, finale pulse) */
    _flowers(w, a) {
      const P = PA(), fl = w.flowers || []; if (!P || !P.drawFlower || !fl.length) return;
      const g = this.g, L = this._L, size = clamp((L.item || 112) * 0.66, 60, 90);
      // while the child is choosing pieces the toy parade nearly fades away (QA P2-1: ghost toys between the answer pieces); full colour for the page turn / planting and the finale (eased)
      const calm = w.state === 'round' ? 1 : 0;
      this._bedK = this._bedK == null ? calm : this._bedK + (calm - this._bedK) * Math.min(1, (this._dt || 0.016) * 3);
      const q = clamp(this._bedK, 0, 1), sc = 1 - 0.25 * q, canFilter = 'filter' in g;
      for (const f of fl) {
        const grow = Math.max(0, ip(f, 'grow', a) || 0); if (grow <= 0.001) continue;
        g.save(); g.translate(f.x, f.y); g.rotate(f.sway || 0); const k = (1 + 0.15 * (f.pulse || 0)) * sc; g.scale(k, k);
        if (q > 0.01) { g.globalAlpha *= 1 - 0.85 * q; if (canFilter) g.filter = `saturate(${(1 - 0.65 * q).toFixed(2)})`; }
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
    /** the easel's legs: drawn before Tibu (the easel stands behind him) and before the painting */
    _easelLegs(w, a) {
      const B = w.board, P = PA(), g = this.g, L = this._L; if (!P) return;
      const F = L.frame || 22, ox = B ? ip(B, 'ox', a) || 0 : 0;
      // the easel's legs stand on the lawn BEHIND the washing line (perspective: feet a little below the fence line, so on tall
      // portrait they don't run down past Tibu's head); the easel stays while only the paper turns
      if (P.drawEaselLegs && B && B.show && B.w > 4) {
        const E = this._env, rows = (L.tray && L.tray.rows) || [];
        let feet = Math.min(L.groundY - 2, Math.max(B.y + B.h * 1.5, (E ? E.shoreY : L.groundY) + 60));
        if (L.portrait && rows.length) feet = Math.min(feet, (rows[0].top != null ? rows[0].top : rows[0].line) - 20);   // portrait: the posts' feet stay above the top train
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
    _scarfA() { const A = this._amb || {}; return clamp(A.winterA != null ? A.winterA : (this._season === 3 ? 1 : 0), 0, 1); }
    _tibuFrame(mood, blink) {
      let nm = 'tibu_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood || mood === 'talk')) nm = 'tibu_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'tibu_talk';
      return LP.Assets.has(nm) ? nm : 'tibu_idle';
    }
    /** Tibu at feet (x, y), visible height h */
    _tibu(b, box, opt = {}) {
      if (!box) return;
      b = b || {};
      const nm = opt.frame || this._tibuFrame(b.mood, b.blink);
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
      this._img(nm, -POM.ax * k, -POM.ay * k, POM.w * k, POM.h * k);
      const ca = clamp(opt.scarf || 0, 0, 1);
      if (ca > 0.02 && LP.Assets.has('scarf')) {   // winter: Tibu's chunky knitted scarf round his neck, in front (tibu_hand.json `scarf`)
        const c = SCARF_AT, s = c.w / SCARF.w * k;
        g.save(); g.globalAlpha *= ca;
        g.translate((c.x - POM.ax) * k, (c.y - POM.ay) * k); g.rotate(((c.rot || 0) + Math.sin(this.time * 1.3) * 0.8) * Math.PI / 180); g.scale(s, s);
        this._img('scarf', -SCARF.ax, -SCARF.ay, SCARF.w, SCARF.h);
        g.restore();
      } else if (ca > 0.02 && LP.Assets.has('nightcap')) {   // legacy fallback
        const c = CAP_AT[nm.slice(5)] || CAP_AT.idle;
        g.save(); g.globalAlpha *= ca;
        g.translate((c[0] - POM.ax) * k, (c[1] - POM.ay) * k); g.rotate((c[2] + Math.sin(this.time * 1.3) * 1.5) * Math.PI / 180); g.scale(CAP.s * k, CAP.s * k);
        this._img('nightcap', -CAP.ax, -CAP.ay, CAP.w, CAP.h);
        g.restore();
      }
      g.restore();
    }
    /** the chick creeping on its ledge (feet at x, y; the art faces right — flipped by its travel dir); tucked in = chick_flap */
    _chick(p, a) {
      if (!p) return;
      const g = this.g, x = ip(p, 'x', a), y = ip(p, 'y', a), size = p.size || 96, k = size / SNAIL.w;
      if (!(x > -size && x < this.W + size)) return;
      const al = clamp(p.a == null ? 1 : p.a, 0, 1); if (al <= 0.01) return;
      const nm = (p.flap || 0) >= 0.5 && LP.Assets.has('chick_flap') ? 'chick_flap' : 'chick';
      const creep = clamp(p.creep || 0, 0, 1) * (nm === 'chick' ? 1 : 0), ph = Math.sin((p.step || 0) * TAU);
      const st = 1 + 0.03 * creep * ph;                     // a little rattle while it zooms (volume kept)
      g.save(); g.globalAlpha *= al;
      g.fillStyle = 'rgba(60,50,40,0.16)'; g.beginPath(); g.ellipse(x, y + 1, size * 0.36 * st, size * 0.05, 0, 0, TAU); g.fill();
      g.translate(x, y);
      if ((p.dir || -1) < 0) g.scale(-1, 1);
      g.rotate((p.peck || 0) * 0.04 * Math.sin(this.time * 3));
      const spin = ip(p, 'spin', a) || 0; if (spin) g.scale(Math.abs(Math.cos(spin)) < 0.12 ? 0.12 * Math.sign(Math.cos(spin) || 1) : Math.cos(spin), 1);   // tapped: it spins round in place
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
      try { P.drawBoard(g, { w: W0, h: H0, r: 22 }, pic.scene || 'riverbank', pic.season || 0, { frame: 20, alive: opt.alive || 0, shine: opt.shine || 0, t: this.time, flip: !!pic.flip }); } catch (e) { /* skip */ }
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

    /** Tibu's feet + height on the title screen (the near bank is drawn under him in the backdrop) */
    _titleGeo() {
      const W = this.W, H = this.H, L = this._L || {}, ins = L.ins || {}, gy = L.groundY || H - 14;
      const nh = H > W ? Math.min(300, H * 0.21) : Math.min(330, H * 0.46);
      return { x: (ins.left || 0) + 34 + nh * (H > W ? 0.42 : 0.44), y: gy - 4, h: nh };
    }
    /* ---------- title: Tibu waving with a big puzzle piece beside a small board (2 shadows, 1 piece in, 1 hovering) ---------- */
    _titleScene(w, o) {
      const W = this.W, H = this.H, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY;
      const blink = Math.sin(this.time * 1.3) > 0.985;
      const pic = { scene: 'riverbank', season: this._season, pieces: [{ thing: { kind: 'obj', obj: 'bucket', color: 'red' }, u: 0.28, v: 0.6, rs: 0.42 }] };
      const shadows = [{ thing: { kind: 'obj', obj: 'ball', color: 'blue' }, u: 0.72, v: 0.45, rs: 0.42, glow: 0.5 + 0.5 * Math.sin(this.time * 4) }];
      let nh, px, bw, bx, by;
      if (portrait) {
        nh = Math.min(300, H * 0.21); px = (ins.left || 0) + 34 + nh * 0.42;
        bw = Math.min(330, W - (ins.right || 0) - (px + nh * 0.5) - 40); bx = W - (ins.right || 0) - 36 - bw; by = gy - 34 - bw * 0.68;
      } else {
        nh = Math.min(330, H * 0.46); px = (ins.left || 0) + 34 + nh * 0.44;
        bw = clamp(W * 0.25, 230, 340); bx = W - (ins.right || 0) - 44 - bw; by = gy - 40 - bw * 0.68;
      }
      const bh = bw * 0.68;
      this._tibu({ blink }, { x: px, y: gy - 4, h: nh }, { frame: 'tibu_full_wave', scarf: this._scarfA() });
      this.g.save(); this.g.translate(bx, by + Math.sin(this.time * 1.4) * 3); this.g.rotate(-0.03);
      this._miniBoard(pic, bw, bh, { shadows, alive: 0.6 });
      this.g.restore();
      // a piece floating towards its shadow, bobbing
      const P = PA();
      if (P) {
        const u = (Math.sin(this.time * 1.1) + 1) / 2, s = bw / 440 * 0.42 * Math.min(440, bh / (bw / 440));
        const hx = bx + bw * 0.74 + 30 - u * 30, hy = by + bh * 0.4 - 46 - u * 14;
        this.g.save(); this.g.translate(hx, hy); this.g.rotate(0.12 * Math.sin(this.time * 1.7)); this.g.scale(1.1, 1.1);
        try { P.drawPiece(this.g, { kind: 'obj', obj: 'ball', color: 'blue' }, s, { lift: 1, glow: 0.3 }); } catch (e) { /* skip */ }
        this.g.restore();
      }
      this._sparkT = (this._sparkT || 0) - (o.dt || 0);
      if (this._sparkT <= 0) { this._sparkT = 1.1; this.burst('sparkles', bx + bw * (0.2 + Math.random() * 0.6), by + bh * 0.3, { n: 4 }); }
    }
    /* ---------- session done: the session's finished pictures pop in one by one and come alive; Tibu cheers ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY;
      this._galleryT += o.dt || 0;
      const panel = o.boxes && o.boxes.done;
      const pics = this.gallery.length ? this.gallery : [{ scene: 'riverbank', season: 0, pieces: [{ thing: { kind: 'obj', obj: 'bucket', color: 'red' }, u: 0.3, v: 0.6, rs: 0.4 }] }];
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
      // the GIANT LOTUS: rises out of the pond in clear water to the right of Tibu (never behind him), in front of the bank
      // flowers (so no cattail runs through it); world.bloom animates rise / open / squash / glow, the spot and size are ours.
      // Its star tops out at ≈ 1.45·size above the water; the flower head at ≈ 0.95·size.
      const C = w.bloom, TB = L.tibuBox || { x: ins.left || 0, w: 0 }, tibR = TB.x + TB.w;
      let bloom = null, best;
      if (portrait) {
        const cs = clamp(W * 0.36, 150, 300);
        bloom = { x: Math.max(tibR + cs * 0.5, W - (ins.right || 0) - 14 - cs * 0.55), gy: gy - 2, size: cs };
        const xa = (ins.left || 0) + 20, xb = W - (ins.right || 0) - 20, ya = panel ? panel.y + panel.h + 20 : H * 0.4, PB = L.tibuBox;
        const yT = (PB ? PB.y : gy - 220) - 10;   // above Tibu: full width over the lotus's star, or beside the lotus down to Tibu's hat
        const F1 = fit(xa, xb, ya, Math.min(yT, bloom.gy - bloom.size * 1.5 - 10)), F2 = fit(xa, bloom.x - bloom.size * 0.62, ya, yT);
        best = F2.s > F1.s ? F2 : F1;
      } else {
        const yTop = (ins.top || 0) + 24, xr = (panel ? panel.x : W * 0.62) - 20, yBed = gy - ((w.flowers || []).length ? 88 : 24);
        let cs = Math.min(clamp(H * 0.42, 150, 320), (gy - yTop - 10) / 1.5);
        cs = Math.max(90, Math.min(cs, (xr - tibR) / 1.3));
        const lo = tibR + cs * 0.5, hi = Math.max(lo, xr - cs * 0.6);
        // A: the lotus in its own column beside Tibu, the gallery to its right; B: the gallery above the lotus (short screens)
        const A = fit(lo + cs * 0.65 + 16, xr, yTop, yBed), Bf = fit(tibR + 16, xr, yTop, gy - cs * 1.5 - 12);
        if (A.s >= Bf.s * 0.92) {
          best = A;
          const cw0 = Math.min(A.s, 300), gx0 = A.x0 + (A.x1 - A.x0 - (A.c * cw0 + (A.c - 1) * gap)) / 2;   // the gallery's real left edge
          bloom = { x: clamp((tibR + gx0) / 2, lo, Math.max(lo, gx0 - cs * 0.55)), gy: gy - 6, size: cs };
        } else { best = Bf; bloom = { x: clamp((tibR + xr) / 2, lo, hi), gy: gy - 6, size: cs }; }
      }
      const { x0, x1, y0, y1 } = best;
      const cw = Math.min(best.s, 300), ch = cw * AR;
      const tw = best.c * cw + (best.c - 1) * gap, th = best.r * ch + (best.r - 1) * gap;
      const ox = x0 + (x1 - x0 - tw) / 2, oy = y0 + (y1 - y0 - th) / 2;
      const g = this.g, P = PA();
      this._flowers(w, 1);   // the bank flowers behind the giant lotus
      if (P && P.drawBloom && bloom && C) {
        const rise = clamp(ip(C, 'y', 1), 0, 1), open = clamp(C.open || 0, 0, 1), glow = clamp(C.glow || 0, 0, 1), H1 = bloom.size * 1.6;
        if (glow > 0.01) {   // a soft warm glow behind the music box
          const hy = bloom.gy - bloom.size * 0.45, gr = g.createRadialGradient(bloom.x, hy, 0, bloom.x, hy, bloom.size * 0.9);
          gr.addColorStop(0, `rgba(255,236,160,${(0.45 * glow).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,236,160,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(bloom.x, hy, bloom.size * 0.9, 0, TAU); g.fill();
        }
        g.save(); g.beginPath(); g.rect(bloom.x - bloom.size * 1.2, bloom.gy - H1 - 40, bloom.size * 2.4, H1 + 44); g.clip();
        g.fillStyle = 'rgba(60,80,40,0.2)'; g.beginPath(); g.ellipse(bloom.x, bloom.gy, bloom.size * 0.45 * rise, bloom.size * 0.06, 0, 0, TAU); g.fill();
        g.translate(bloom.x, bloom.gy + (1 - rise) * H1); g.rotate(C.sway || 0); g.scale(ip(C, 'sx', 1) || 1, ip(C, 'sy', 1) || 1);
        try { P.drawBloom(g, bloom.size, open, C.t != null ? C.t : t); } catch (e) { /* skip */ }
        g.restore();
        this._bloomPos = { x: bloom.x, y: bloom.gy - bloom.size * 0.45 };
      }
      this._tibu({ blink: false, hop: Math.max(0, Math.sin(t * 5)) * 0.6 }, L.tibu, { frame: Math.sin(t * 3) > 0 ? 'tibu_cheer' : 'tibu_happy', scarf: this._scarfA() });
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
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((LP.CONFIG && LP.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * (H > W ? 0.4 : 0.42);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(110,80,50,.22)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#C9A57A'; g.stroke();
      g.fillStyle = '#FFFAF2'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#EAD7BA'; g.stroke();
      const I = LP.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#7A5A44', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 58, '#6A4A34', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#7A5A44', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#6A4A34', '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random, q = Math.max(0.5, this.quality);
      const colOf = c => (c && LP.PALETTE && LP.PALETTE[c]) ? LP.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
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
          outlinedText(g, f.text, 0, 0, 84, '#FFF6D8', '#6A4A34', 200); g.restore();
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
      const spr = LP.Assets.tinted ? LP.Assets.tinted(name, color, size * this.rs) : LP.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particles(list, layer) {
      if (!list) return;
      const g = this.g, A = this._amb || {}, ringC = SHIMMER[MOODS.includes(A.env) ? A.env : 'spring'];
      for (const p of list) {
        if ((p.layer || 'back') !== layer || !(p.alpha > 0.01)) continue;
        if (p.kind === 'ring') {   // a ripple ring on the water (perspective-flattened), with a faint inner ring
          const r = Math.max(1, p.r || p.size / 2);
          g.lineWidth = 1.6; g.strokeStyle = hexA(ringC, clamp(p.alpha, 0, 1));
          g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.32, 0, 0, TAU); g.stroke();
          if (r > 6) { g.lineWidth = 1; g.strokeStyle = `rgba(255,255,255,${(0.6 * clamp(p.alpha, 0, 1)).toFixed(3)})`; g.beginPath(); g.ellipse(p.x, p.y, r * 0.5, r * 0.16, 0, 0, TAU); g.stroke(); }
          continue;
        }
        const nm = (p.sprite || p.type) === 'star' ? 'pstar' : (p.sprite || p.type);
        const tint = p.color && TINTABLE[nm] ? p.color : null;
        if (tint) this._tinted(nm, tint, p.x, p.y, p.size, p.rot || 0, p.alpha);
        else this._sprite(nm, p.x, p.y, p.size, p.rot || 0, p.alpha, null, p.flipX);
      }
    }
    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = LP.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
      if (!spr) return;
      const k = size / Math.max(spr.width, spr.height);
      const w = spr.width * k, h = spr.height * k;
      const a0 = g.globalAlpha;
      if (alpha != null && alpha < 1) g.globalAlpha = a0 * alpha;
      const fx = typeof flipX === 'number' ? (Math.abs(flipX) < 0.15 ? 0.15 * (flipX < 0 ? -1 : 1) : flipX) : flipX ? -1 : 1;
      if (rot || fx !== 1) {
        g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (fx !== 1) g.scale(fx, 1);
        g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
      } else g.drawImage(spr, x - w / 2, y - h / 2, w, h);
      g.globalAlpha = a0;
    }
    _img(name, x, y, w, h) {
      const spr = LP.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.tibuHit && w.tibuHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h); }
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
  LP.Renderer = Renderer;
})(window.LP = window.LP || {});
