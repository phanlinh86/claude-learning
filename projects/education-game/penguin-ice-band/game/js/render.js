/* IB.Renderer (Lumi's Ice Band) — draws the arctic coast and the ice drums on one canvas (MECHANICS §3):
 * sky gradient (weather ambient colours crossfading sunny → breezy → rain → rainbow), sun, clouds, the rainbow, far
 * icebergs + snowy mountains, the sea band (_sea: RECIPE SEA from the horizon E.sea.y0 to the shore), mid floes + igloo,
 * the snowy shore (tools/env_scenes.js RECIPE), back particles (glints, drifting snow, rain), the cymbal on its snow
 * block, Lumi the penguin (mood frames, blink, talk flaps, hop), the ice-lantern string, ice floes + bouncing drums, the
 * beat card, flying notes, surprises (seal pup, puffin, glitter snowflakes), the hint hand, front particles, fx and the
 * chapter banner. Title: Lumi waving a stick beside 3 ice drums. Session done: Lumi dances under a rainbow and a string
 * of every ice lantern lit this session. Logical coordinates (short side 720) × render scale rs = device pixels. */
(function (IB) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  // tools/env_scenes.js RECIPE tables (arctic coast; DESIGN §0.1, §0.2, §0.4)
  const SKY = { sunny: [[0, '#8FD3F5'], [1, '#E6F7FF']], breezy: [[0, '#A9C9E6'], [1, '#EAF2FA']],
    rain: [[0, '#8C9DB4'], [1, '#C9D4E2']], rainbow: [[0, '#9FD8F2'], [1, '#F1FAFF']] };
  const GROUND_BOTTOM = { sunny: '#DCE8F2', breezy: '#DEE7EF', rain: '#B9C5D1', rainbow: '#E3ECF6' };
  // the sea band: linear gradient top (at E.sea.y0 = horizon) → bottom (at E.sea.y1, under the shore), shimmer lines in `line`
  const SEA = { sunny: { top: '#AFD6E8', bottom: '#86B9D2', line: '#EAF7FD' }, breezy: { top: '#B3CCDE', bottom: '#8AABC4', line: '#F0F6FB' },
    rain: { top: '#A2B1C1', bottom: '#7F92A6', line: '#CED8E3' }, rainbow: { top: '#B9E0EE', bottom: '#8DC1D8', line: '#F4FCFF' } };
  // tile anchor lines: far horizon (far tile y), mid waterline (mid tile y), ground snow edge (ground tile y); HZ = horizon as a
  // fraction of the safe height (landscape / portrait / tall portrait — keeps it ≥ 1.15 × item above the highest floe)
  const ENV = { FAR_HZ: 640, MID_WL: 262, GROUND_LINE: 30, HZ: { landscape: 0.40, portrait: 0.40, tall: 0.32 },
    SHORE: { landscape: 116, portrait: 270, tall: 300 }, MOODS };
  const SUN = { landscape: { sunny: { x: .72, y: .12, size: 150 }, breezy: { x: .62, y: .15, size: 140 }, rain: { x: .8, y: .14, size: 140 }, rainbow: { x: .86, y: .13, size: 150 } },
    portrait: { sunny: { x: .74, y: .15, size: 130 }, breezy: { x: .64, y: .17, size: 120 }, rain: { x: .78, y: .16, size: 120 }, rainbow: { x: .8, y: .15, size: 130 } } };
  const MOON = { landscape: { x: .74, y: .13, size: 130 }, portrait: { x: .74, y: .2, size: 120 } };   // unused (no night)
  const STARS = { density: 1 / 3800, max: 200, r: [0.7, 2.1], twinkle: 0.35 };                         // unused (starsA 0)
  const CLOUDS = { sunny: { alpha: .95, tint: null }, breezy: { alpha: .9, tint: 'rgba(214,226,238,0.3)' },
    rain: { alpha: .95, tint: 'rgba(112,126,148,0.55)' }, rainbow: { alpha: .9, tint: 'rgba(255,238,246,0.2)' } };
  // Lumi: 300×300 frames, feet anchor (150, 292); visible body y 43…295 (docs/art/lumi_bbox.json)
  const LUMI = { w: 300, h: 300, ax: 150, ay: 292, body: 264 };
  const HOG = { w: 160, h: 120, ax: 80, ay: 116 };
  const BIRD = { w: 120, h: 100, ax: 60, ay: 96 };
  const ip = (o, k, a) => { const p = o['_p' + k], v = o[k]; return p == null || v == null ? v : p + (v - p) * a; };
  const CA = () => IB.DrumArt;
  const TINTABLE = { dot: 1, confetti_a: 1, confetti_b: 1, mote: 1, dust: 1, sparkle: 1, pstar: 1, note: 1, mist: 1 };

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
    const portrait = H > W, tall = H / W > 1.6, o = portrait ? 'portrait' : 'landscape', ok = portrait ? (tall ? 'tall' : 'portrait') : 'landscape';
    const cw = W - ins.left - ins.right, ch = H - ins.top - ins.bottom;
    // horizon (sea top) and the shore line (snow edge, where the sea meets the shore; Lumi stands below it)
    const hz = Math.round(ins.top + ENV.HZ[ok] * ch);
    const shore = Math.round(H - ins.bottom - ENV.SHORE[ok]);
    const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
    const kf = 0.62 * kp, km = 0.7 * kp;
    const kg = Math.max(1, Math.min(1.8, (H - shore + 30) / 230));
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W * (portrait ? 0.5 : 0.6) - 600 * kf), y: hz - ENV.FAR_HZ * kf };
    const wl = hz + Math.max(12, Math.round(0.09 * (shore - hz)));  // the mid layer's waterline: a little below the horizon
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(W * (portrait ? 0.5 : 0.45) - 400 * km), y: wl - ENV.MID_WL * km, wl };
    const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W * 0.5 - 600 * kg), y: shore - ENV.GROUND_LINE * kg };
    ground.fillY = ground.y + 258 * kg;
    const sea = { y0: hz, y1: Math.round(shore + 30 * kg), shore };   // sea band: horizon → under the snow edge (behind ground)
    const skyY1 = hz, lake = sea, hillTop = Math.round(far.y + (ENV.FAR_HZ - 300) * kf);
    const sun = {};
    const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
    for (const m of ENV.MOODS) {
      const s = SUN[o][m]; let x = ins.left + s.x * cw;
      if (!portrait) x = Math.max(x, bx + s.size * 0.5);
      sun[m] = { x, y: ins.top + s.y * ch, size: s.size };
    }
    const mo = MOON[o], moon = { x: ins.left + mo.x * cw, y: ins.top + mo.y * ch, size: mo.size };
    const stars = { y1: hz, n: Math.min(STARS.max, Math.round(W * hz * STARS.density)) };
    const clouds = portrait
      ? { y0: ins.top + 0.05 * H, y1: Math.min(ins.top + 0.28 * H, hz - 70), s: 0.5 }
      : { y0: ins.top + 30, y1: Math.min(ins.top + 150, hz - 70), s: 0.6 };
    return { portrait, tall, campY: shore, streetY: shore, sandY: shore, kp, far, mid, ground, sea, hillTop, skyY1, lake, sun, moon, stars, clouds, clock: [], volcano: [], starsY1: hz };
  }
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this.gallery = []; this._galleryT = 0; this._stars = null; this._cloudC = {};
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      IB.Assets.dropExact();
      this._envKey = ''; this._cloudC = {};
    }
    prewarm(layout, level) {
      if (layout) this._envFor(layout);
      const E = this._env; if (!E) return;
      const m = MOODS[clamp(level | 0, 0, 3) % 4];
      for (const l of ['far', 'mid', 'ground']) this._tile(l, m);
    }
    /** the session's songs for the done screen (sessionDone.songs): every lantern colour lit this session */
    setGallery(list) { this.gallery = (list || []).slice(); this._galleryT = 0; }
    clearGallery() { this.gallery = []; }

    /* ---------- env ---------- */
    _envFor(L) {
      const ins = (L && L.ins) || { top: 0, left: 0, right: 0, bottom: 0 };
      const key = [this.W, this.H, Math.round(ins.top), Math.round(ins.left), Math.round(ins.right)].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, ins);
      this._envKey = key;
      // our own star field (weather.stars may be absent): deterministic per size
      let s = 12345; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const n = this._env.stars.n, y1 = this._env.stars.y1;
      this._stars = Array.from({ length: n }, () => ({ x: R() * this.W, y: R() * y1, r: lerp(STARS.r[0], STARS.r[1], R() * R()), tw: R() < STARS.twinkle ? R() * TAU : -1 }));
      return this._env;
    }
    _tile(layer, m) {
      const E = this._env, Ly = E[layer];
      return IB.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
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
      this._mood = amb.moodIndex != null ? amb.moodIndex : 0;
      // night-ness for the drums' warm rim light: sunset 0.35, night 1 (crossfaded with the light level)
      this._night = 0;   // no night on the ice: rain only dims the backdrop (weather tint), never the drums
      this._wind = clamp(amb.wind || 0, 0, 1);
      this._envFor(this._L);
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      this._backdrop(amb, weather);
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) this._doneScene(world, o);
      else this._game(world, o, a);
      this._particles(weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }

    /* ---------- backdrop: sky → stars → sun / moon → clouds → far → mid → ground (+ fill); moods crossfade ---------- */
    _backdrop(amb, weather) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : 'sunny', from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1), fading = from !== to && mix < 1;
      const gr = g.createLinearGradient(0, 0, 0, E.skyY1);
      if (amb.skyTop) { gr.addColorStop(0, amb.skyTop); if (amb.skyMid) gr.addColorStop(0.45, amb.skyMid); gr.addColorStop(1, amb.skyBottom || amb.skyTop); }
      else for (const [o, c] of SKY[to]) gr.addColorStop(o, c);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // stars
      const sA = clamp(amb.starsA || 0, 0, 1);
      if (sA > 0.02 && this._stars) {
        g.fillStyle = '#FFF8E6';
        for (const s of this._stars) {
          const tw = s.tw >= 0 ? 0.55 + 0.45 * Math.sin(this.time * 2.2 + s.tw) : 1;
          g.globalAlpha = sA * tw * 0.9; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill();
          if (s.r > 1.9 && tw > 0.9) { g.globalAlpha = sA * 0.7; this._sprite('pstar', s.x, s.y, 14, 0, 1); }
        }
        g.globalAlpha = 1;
      }
      // sun glides between the moods' spots; the moon sits in the night spot
      const sunA = clamp(amb.sunA == null ? 1 : amb.sunA, 0, 1);
      const s1 = E.sun[to], s0 = fading ? E.sun[from] : s1;
      const sp = { x: lerp(s0.x, s1.x, mix), y: lerp(s0.y, s1.y, mix), size: lerp(s0.size, s1.size, mix) };
      if (sunA > 0.02) {
        const warm = to === 'rain' ? '236,240,248' : '255,248,220';
        const glow = g.createRadialGradient(sp.x, sp.y, sp.size * 0.2, sp.x, sp.y, sp.size * 1.3);
        glow.addColorStop(0, `rgba(${warm},${0.45 * sunA})`); glow.addColorStop(1, `rgba(${warm},0)`);
        g.fillStyle = glow; g.beginPath(); g.arc(sp.x, sp.y, sp.size * 1.3, 0, TAU); g.fill();
        g.globalAlpha = sunA; this._img('sun', sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size); g.globalAlpha = 1;
      }
      const moonA = clamp(amb.moonA || 0, 0, 1);
      if (moonA > 0.02) { const m = E.moon; g.globalAlpha = moonA; this._img('moon', m.x - m.size / 2, m.y - m.size / 2, m.size, m.size); g.globalAlpha = 1; }
      // clouds: white art tinted per mood (offscreen, source-atop)
      const cs = E.clouds.s / 0.6, CT = CLOUDS[to] || CLOUDS.sunny;
      for (const c of weather.clouds || []) {
        if (!(c.alpha > 0.01)) continue;
        const w = 300 * (c.s || 0.6) * cs, h = 140 * (c.s || 0.6) * cs;
        const spr = this._cloud(c.type || 'cloud_a', to, w, h);
        g.save(); g.globalAlpha = c.alpha * (CT.alpha || 1); g.translate(c.x, c.y); if (c.flipX) g.scale(-1, 1);
        if (spr) g.drawImage(spr, -w / 2, -h / 2, w, h);
        g.restore();
      }
      // rainbow after the rain (weather ambient.rainbowA)
      const rbA = clamp(amb.rainbowA || 0, 0, 1);
      if (rbA > 0.02) {
        const rw = Math.min(W * 0.9, 1100), rh = rw / 2, rx = W * (this._L && this._L.portrait ? 0.5 : 0.58) - rw / 2;
        g.globalAlpha = rbA * 0.8; this._img('rainbow', rx, E.sea.y0 - rh * 0.92, rw, rh); g.globalAlpha = 1;
      }
      const layer = l => {
        const Ly = E[l];
        const one = (m, al) => {
          if (al <= 0.01) return;
          const t = this._tile(l, m); if (!t) return;
          g.globalAlpha = al;
          for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(t, x, Ly.y, Ly.w + 0.5, Ly.h);
          if (l === 'ground' && Ly.fillY < H) { g.fillStyle = GROUND_BOTTOM[m]; g.fillRect(0, Ly.fillY - 0.5, W, H - Ly.fillY + 0.5); }
          g.globalAlpha = 1;
        };
        if (fading) { one(from, 1); one(to, mix); } else one(to, 1);
      };
      layer('far'); this._sea(to, from, mix, fading); layer('mid'); layer('ground');
      if (amb.tint) { g.fillStyle = typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`; g.fillRect(0, 0, W, H); }
    }
    /** the calm arctic sea between the horizon and the shore (env RECIPE SEA, E.sea) with slow shimmer dashes */
    _sea(to, from, mix, fading) {
      const g = this.g, W = this.W, E = this._env, S = E.sea; if (!S) return;
      const y0 = S.y0, y1 = Math.max(S.y1, S.y0 + 10);
      const one = (m, al) => {
        if (al <= 0.01) return;
        const c = SEA[m] || SEA.sunny, gr = g.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, c.top); gr.addColorStop(1, c.bottom);
        g.globalAlpha = al; g.fillStyle = gr; g.fillRect(0, y0, W, y1 - y0);
        // shimmer: deterministic dashes drifting slowly, longer and sparser lower down
        if (this._seaKey !== this._envKey) {
          this._seaKey = this._envKey; let s = 777; const Rn = () => ((s = (s * 16807) % 2147483647) / 2147483647);
          const n = Math.min(160, Math.round(W * (y1 - y0) / 9000));
          this._shim = Array.from({ length: n }, () => { const u = Math.pow(Rn(), 0.8); return { x: Rn() * W, u, len: 10 + u * 40 + Rn() * 16, ph: Rn() * TAU, a: 0.25 + Rn() * 0.2 }; });
        }
        g.strokeStyle = c.line; g.lineCap = 'round';
        const t = this.time, wind = this._wind || 0;
        for (const d of this._shim || []) {
          const y = y0 + 4 + d.u * (y1 - y0 - 8), x = (d.x + t * (6 + 14 * wind) * (0.4 + d.u)) % (W + 60) - 30;
          g.globalAlpha = al * d.a * (0.6 + 0.4 * Math.sin(t * 1.3 + d.ph)); g.lineWidth = 1.5 + d.u;
          g.beginPath(); g.moveTo(x - d.len / 2, y); g.lineTo(x + d.len / 2, y); g.stroke();
        }
        g.globalAlpha = 1;
      };
      if (fading) { one(from, 1); one(to, mix); } else one(to, 1);
    }
    _cloud(name, mood, w, h) {
      const key = name + mood + Math.round(w);
      if (this._cloudC[key]) return this._cloudC[key];
      const base = IB.Assets.sprite(name, Math.max(w, h) * this.rs);
      if (!base) return null;
      const c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
      const x = c.getContext('2d'); x.drawImage(base, 0, 0);
      const T = (CLOUDS[mood] || {}).tint;
      if (T) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = T; x.fillRect(0, 0, c.width, c.height); }
      this._cloudC[key] = c;
      return c;
    }

    /* ---------- the round ---------- */
    _game(w, o, a) {
      const L = this._L, C = CA(); if (!L) return;
      const g = this.g, night = this._night, t = this.time;
      if (C && L.cymbal) {
        const cy = w.cymbal || {};
        try { C.drawCymbal(g, L.cymbal, { tilt: ip(cy, 'tilt', a) || 0, ring: cy.ring || 0, night, t }); } catch (e) { /* skip */ }
      }
      this._lumi(w.lumi, L.lumi);
      if (!C) return;
      const lan = (w.lanterns || []).map(q => Object.assign({}, q, { lit: ip(q, 'lit', a), swing: ip(q, 'swing', a) }));
      if (L.garland) { try { C.drawGarland(g, L.garland, lan, { t, night, wind: this._wind }); } catch (e) { /* skip */ } }
      const drums = w.drums || [];
      for (const c of drums) this._cushion(c, a, night);
      for (const c of drums) this._drum(c, a, night);
      const cd = w.card;
      if (cd) {
        const pop = ip(cd, 'pop', a);
        if (pop > 0.01) { try { C.drawCard(g, cd.x, cd.y, cd.n, { lit: cd.lit || 0, pop, flash: cd.flash || 0, size: cd.h || 140 }); } catch (e) { /* skip */ } }
      }
      for (const n of w.notes || []) {
        const x = ip(n, 'x', a), y = ip(n, 'y', a);
        try { C.drawNote(g, x, y, 34, { color: n.color, alpha: n.alpha == null ? 1 : n.alpha, rot: n.rot || 0 }); } catch (e) { /* skip */ }
      }
      this._lamb(w.lamb, a);
      this._bird(w.bird, a);
      for (const f of w.fireflies || []) { try { C.drawFirefly(g, ip(f, 'x', a), ip(f, 'y', a), f.r || 5, f.glow == null ? 1 : f.glow); } catch (e) { /* skip */ } }
      this._hintHand(w.hintHand, a);
    }
    _cushion(c, a, night) {
      const C = CA(); if (!C || c.state === 'gone') return;
      const cp = ip(c, 'cushionPop', a); if (!(cp > 0.01)) return;
      const al = c.state === 'out' ? Math.max(0, Math.min(1, cp)) : 1;
      try { C.drawCushion(this.g, ip(c, 'padX', a) != null ? ip(c, 'padX', a) : c.padX, ip(c, 'padY', a), c.cushionW || this._L.cushion.w,
        { dent: Math.max(-0.4, ip(c, 'dent', a) || 0), rip: clamp(ip(c, 'rip', a) || 0, 0, 1), tilt: ip(c, 'floeTilt', a) || 0,
          wind: this._wind, t: this.time + (c.id || 0) * 0.7, night, pop: cp, alpha: al }); } catch (e) { /* skip */ }
    }
    _drum(c, a, night) {
      const C = CA(); if (!C || c.state === 'gone') return;
      const pop = ip(c, 'pop', a); if (!(pop > 0)) return;
      const g = this.g, x = ip(c, 'x', a), y = ip(c, 'y', a);
      const alpha = c.alpha == null ? 1 : clamp(ip(c, 'alpha', a), 0, 1); if (alpha <= 0.01) return;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate((ip(c, 'tilt', a) || 0) + (ip(c, 'floeTilt', a) || 0));
      try {
        C.drawDrum(g, c.thing, c.size, { glow: c.glow || 0, ring: c.ring || 0, dull: c.dull ? 1 : 0, sq: ip(c, 'sq', a) || 1,
          skin: ip(c, 'skin', a) || 0, skinPh: c.skinPh || 0, dim: c.dim || 0, count: c.count == null ? -1 : c.count, night, pop,
          sing: c.thing && c.thing.kind === 'animal' && (c.ring || 0) > 0.35 ? 1 : 0 });
      } catch (e) { /* skip */ }
      g.restore();
    }
    _lumiFrame(mood, blink) {
      let nm = 'lumi_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood || mood === 'talk')) nm = 'lumi_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'lumi_talk';
      return IB.Assets.has(nm) ? nm : 'lumi_idle';
    }
    /** Lumi at feet (x, y), visible height h */
    _lumi(b, box, opt = {}) {
      if (!box) return;
      b = b || {};
      const nm = opt.frame || this._lumiFrame(b.mood, b.blink);
      const hop = clamp(ip(b, 'hop', 1) || 0, 0, 1);
      const k = box.h / LUMI.body, bob = Math.sin(this.time * 2.3) * 2.5 - hop * 18;
      const st = 1 + hop * 0.05;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      g.fillStyle = `rgba(40,35,30,${0.22 - hop * 0.08})`; g.beginPath(); g.ellipse(6 * k, -2, box.h * 0.34 * (1 - hop * 0.2), box.h * 0.05, 0, 0, TAU); g.fill();
      g.translate(0, bob); g.scale(1 / Math.sqrt(st), st);
      this._img(nm, -LUMI.ax * k, -LUMI.ay * k, LUMI.w * k, LUMI.h * k);
      g.restore();
    }
    _lamb(h, a) {
      if (!h) return;
      const g = this.g, x = ip(h, 'x', a), y = h.y, size = this._L && (this._L.phone || this._L.tall) ? 160 : 136, k = size / HOG.w;
      if (!(x > -size && x < this.W + size)) return;
      const ball = clamp(ip(h, 'ball', a) || 0, 0, 1), walk = h.state === 'walk' || h.state === 'leave' ? Math.sin((h.step || 0) * TAU) : 0;
      g.save();
      g.fillStyle = 'rgba(40,35,30,0.18)'; g.beginPath(); g.ellipse(x, y + 1, size * 0.34, size * 0.05, 0, 0, TAU); g.fill();
      g.translate(x, y - Math.abs(walk) * 2 - (h.sniff || 0) * 2);
      if ((h.dir || 1) < 0) g.scale(-1, 1);
      if (ball > 0.5) {
        g.translate(0, -44 * k); g.rotate((ip(h, 'roll', a) || 0) * 0.35 * ((h.dir || 1) < 0 ? -1 : 1)); g.translate(0, 44 * k);
        this._img('seal_clap', -HOG.ax * k, -HOG.ay * k, HOG.w * k, HOG.h * k);
      } else {
        g.rotate(walk * 0.05);
        this._img('seal', -HOG.ax * k, -HOG.ay * k, HOG.w * k, HOG.h * k);
      }
      g.restore();
    }
    _bird(b, a) {
      if (!b) return;
      const g = this.g, x = ip(b, 'x', a), y = ip(b, 'y', a), size = this._L && (this._L.phone || this._L.tall) ? 104 : 90, k = size / BIRD.w;
      if (!(x > -size && x < this.W + size)) return;
      const nm = (b.sing || 0) > 0.2 && IB.Assets.has('puffin_sing') ? 'puffin_sing' : 'puffin';
      g.save(); g.translate(x, y - (b.hop || 0) * 14);
      if ((b.dir || -1) > 0) g.scale(-1, 1);
      if (b.state === 'fly') g.rotate(Math.sin(this.time * 18) * 0.08);
      this._img(nm, -BIRD.ax * k, -BIRD.ay * k, BIRD.w * k, BIRD.h * k);
      g.restore();
    }
    _hintHand(H, a) {
      const C = CA(); if (!H || !C) return;
      const g = this.g, al = H.alpha == null ? 1 : H.alpha;
      if (al <= 0.01) return;
      const x = ip(H, 'x', a), y = ip(H, 'y', a);
      g.save(); g.globalAlpha *= al; g.translate(x, y);
      try { C.drawGhostHand(g, 96, H.press != null ? H.press : 0); } catch (e) { /* skip */ }
      g.restore();
    }

    /* ---------- a small drum row (title / done): drums standing on cloud cushions, taking turns booming ---------- */
    _miniRow(x0, x1, y, things, size, opt = {}) {
      const C = CA(); if (!C) return;
      const g = this.g, n = things.length, t = this.time, night = this._night;
      if (opt.lanterns) {
        const gl = { x0, x1, y: opt.garlandY != null ? opt.garlandY : y - size * 2.2, sag: 22 }, m = opt.lanterns.length;
        const lan = opt.lanterns.map((col, i) => { const u = (i + 0.5) / m; return { x: lerp(gl.x0, gl.x1, u), y: gl.y + 4 * gl.sag * u * (1 - u), lit: col === undefined ? 0 : 1, color: col || null, swing: Math.sin(t * 1.4 + i) * 0.06, flash: 0 }; });
        try { C.drawGarland(g, gl, lan, { t, night }); } catch (e) { /* skip */ }
      }
      things.forEach((th, i) => {
        const px = x0 + (x1 - x0) * (i + 0.5) / n, py = y + (i % 2 ? -26 : 0) + Math.sin(t * 2.2 + i * 1.7) * 3;
        const hit = opt.hit ? opt.hit(i) : 0;   // 0..1 just struck
        const hop = hit > 0 ? Math.sin(Math.min(1, hit) * Math.PI) * 20 : 0;
        const sq = hit > 0.85 ? 0.86 : hit > 0 && hit < 0.2 ? 0.86 + hit * 0.7 : 1;
        try { C.drawCushion(g, px, py, size * 1.25, { dent: hit > 0 && hit < 0.3 ? 1 - hit / 0.3 : 0, t: t + i, night }); } catch (e) { /* skip */ }
        g.save(); g.translate(px, py - hop);
        try { C.drawDrum(g, th, size, { ring: opt.ring ? opt.ring(i) : 0, night, sq, skin: opt.ring ? opt.ring(i) : 0, skinPh: t * 40, glow: opt.glow ? opt.glow(i) : 0 }); } catch (e) { /* skip */ }
        g.restore();
      });
    }

    /* ---------- title: Lumi waving with a stick beside 3 cloud drums ---------- */
    _titleScene(w, o) {
      const W = this.W, H = this.H, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY, C = CA();
      const blink = Math.sin(this.time * 1.3) > 0.985;
      let nh, px, x0, x1, by;
      if (portrait) {
        nh = Math.min(300, H * 0.22); px = (ins.left || 0) + 40 + nh * 0.42;
        x0 = (ins.left || 0) + 60; x1 = W - (ins.right || 0) - 60; by = gy - nh - 90;
      } else {
        nh = Math.min(330, H * 0.46); px = (ins.left || 0) + 40 + nh * 0.46;
        x1 = W - (ins.right || 0) - 50; x0 = Math.max(px + nh * 0.6, x1 - clamp(W * 0.38, 400, 460)); by = gy - 120;
      }
      if (C) { try { C.drawCymbal(this.g, { x: px + nh * 0.62, y: gy - 4, s: 0.75 }, { tilt: Math.sin(this.time * 2) * 0.04, ring: 0, night: this._night, t: this.time }); } catch (e) { /* skip */ } }
      this._lumi({ blink }, { x: px, y: gy - 4, h: nh }, { frame: 'lumi_full_wave' });
      const beat = this.time * 1.6, cur = Math.floor(beat) % 3, ph = beat - Math.floor(beat);
      const things = [{ kind: 'drum', color: 'red' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'drum', color: 'blue' }];
      const sz = portrait ? 104 : 100;
      this._miniRow(x0, x1, by, things, sz, { hit: i => (i === cur ? ph : 0), ring: i => (i === cur ? Math.max(0, 1 - ph * 1.3) : 0),
        lanterns: portrait || H < 760 ? null : ['red', 'yellow', undefined, undefined], garlandY: by - sz * 2.3 });
    }
    /* ---------- session done: Lumi dances under a string of every star lantern lit this session ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY, C = CA(), g = this.g;
      this._galleryT += o.dt || 0;
      const panel = o.boxes && o.boxes.done;
      // the rainbow stands on the sea horizon (like the weather's), unless the rainbow chapter already shows one
      if (!((this._amb && this._amb.rainbowA) > 0.3) && this._env && this._env.sea) {
        const rb = Math.min(W * 0.9, 1100), rx = portrait ? W / 2 : W * 0.58;
        g.save(); g.globalAlpha = clamp(this._galleryT / 1.2, 0, 1) * 0.7; this._img('rainbow', rx - rb / 2, this._env.sea.y0 - rb * 0.46, rb, rb / 2); g.restore();
      }
      if (C && L.cymbal) { try { C.drawCymbal(g, L.cymbal, { tilt: Math.sin(t * 6) * 0.08, ring: Math.max(0, Math.sin(t * 3)), night: this._night, t }); } catch (e) { /* skip */ } }
      this._lumi({ hop: Math.max(0, Math.sin(t * 5)) * 0.6 }, L.lumi, { frame: Math.sin(t * 3) > 0 ? 'lumi_dance' : 'lumi_cheer' });
      const cols = [];
      for (const s of this.gallery) for (const c of s.colors || []) cols.push(c || null);
      const list = cols.slice(-12); if (!list.length) list.push('red', 'yellow', 'blue');
      const x0 = (ins.left || 0) + 30, x1 = W - (ins.right || 0) - 30;
      const yTop = portrait ? (panel ? panel.y + panel.h + 70 : H * 0.55) : (ins.top || 0) + 60;
      const y = Math.min(yTop, gy - 330), n = list.length;
      const gl = { x0, x1, y, sag: 40 };
      const lan = list.map((col, i) => { const u = (i + 0.5) / n, T = this._galleryT - 0.4 - i * 0.18;
        return { x: lerp(x0, x1, u), y: y + 4 * gl.sag * u * (1 - u), lit: clamp(T / 0.3, 0, 1), color: col, swing: Math.sin(t * 1.6 + i) * 0.08, flash: T > 0 && T < 0.4 ? 1 - T / 0.4 : 0 }; });
      if (C) { try { C.drawGarland(g, gl, lan, { t, night: this._night }); } catch (e) { /* skip */ } }
      list.forEach((_, i) => { const T = this._galleryT - 0.4 - i * 0.18; if (T > 0 && T - (o.dt || 0) <= 0.02) this.burst('sparkles', lan[i].x, lan[i].y, { n: 6, color: lan[i].color }); });
      this._noteT = (this._noteT || 0) - (o.dt || 0);
      if (this._noteT <= 0) { this._noteT = 0.5; this.burst('note', x0 + Math.random() * (x1 - x0), y + 60 + Math.random() * 80); }
    }
    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((IB.CONFIG && IB.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * (H > W ? 0.4 : 0.42);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      g.fillStyle = 'rgba(50,35,25,.28)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 8, bw, bh, 34); g.fill();
      g.fillStyle = '#9EC3DE'; g.beginPath(); roundRect(g, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 40); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#6F98BA'; g.stroke();
      g.fillStyle = '#FFF9EE'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 30); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#CFE3F2'; g.stroke();
      const I = IB.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.22, 30, '#5E7896', null, bw - 60);
        outlinedText(g, name, 0, bh * 0.14, 58, '#34405E', '#ffffff', bw - 60);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.24, 34, '#7D6A4A', null, bw - 60);
        this._sprite('star', -48, bh * 0.14, 84, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 62, '#6E4526', '#ffffff', 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random, q = Math.max(0.5, this.quality);
      const colOf = c => (c && IB.PALETTE && IB.PALETTE[c]) ? IB.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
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
      } else if (type === 'count') {   // a big numeral floats up over the counted bells / dots
        for (const f of fx) if (f.k === 'num') f.t = Math.max(f.t, f.life * 0.85);   // the previous numeral leaves (visual P2-3)
        fx.push({ k: 'num', x, y, t: 0, life: 0.48, text: String(opt.n || '') });
      } else if (type === 'note') {    // a little music note drifting up (song cascade, done screen)
        fx.push({ k: 'p', sprite: 'note', tint: opt.color ? colOf(opt.color) : CONF[(R() * 5) | 0], x, y, vx: (R() - 0.5) * 40, vy: -70 - R() * 50, g: -10, drag: 0.4, t: 0, life: 1.4, size: 26 + R() * 10, rot: (R() - 0.5) * 0.6, vr: (R() - 0.5), sway: R() * TAU });
      } else if (type === 'puff') {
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
          outlinedText(g, f.text, 0, 0, 84, '#FFF6D8', '#6E4526', 200); g.restore();
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha) {
      const spr = IB.Assets.tinted ? IB.Assets.tinted(name, color, size * this.rs) : IB.Assets.sprite(name, size * this.rs);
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
      const spr = IB.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
      const spr = IB.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (spr) this.g.drawImage(spr, x, y, w, h);
    }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.lumiHit && w.lumiHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x, n.y, n.w, n.h); }
      if (L.band) { g.strokeStyle = 'rgba(255,140,0,.6)'; g.strokeRect(L.band.x, L.band.y, L.band.w, L.band.h); }
      for (const c of w.drums || []) {
        const h = w.drumHit && w.drumHit(c.id); if (!h) continue;
        g.strokeStyle = 'rgba(0,160,0,.7)'; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke();
      }
    }
  }
  /** A Talk-time picture (question or answer button), drawn with DrumArt.drawIcon into a small canvas. */
  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    if (!thing || !CA()) return;
    try { g.save(); g.translate(cw / 2, ch / 2); CA().drawIcon(g, thing, Math.min(ch, cw) * 0.94); g.restore(); } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.tileXs = tileXs;
  IB.Renderer = Renderer;
})(window.IB = window.IB || {});
