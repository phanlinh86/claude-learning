/* OD.Renderer (Coco's Chalk Dots) — draws the café street on one canvas: the sky gradient (ambient colours that crossfade by
 * time of day), stars, sun / moon, clouds, far skyline / mid café terrace / cobbled sidewalk (tools/env_scenes.js recipe),
 * night lamp glows; then the tile wall on its pillars (OD.SandArt.drawBoard), Coco the puppy in front of its pillars (mood
 * frames, blink, talk flaps, a gentle bob), the previous outline (ghost) + the sponge wipe, the chalk lines, the live /
 * retracting finger line, the dots (OD.SandArt.drawDot), the full-colour picture blooming in (SandArt.drawReveal) and
 * coming alive with the w.pic transform, the ladybug, the pigeon, the chalk stick (in Coco's paw or on the board), the hint
 * hand, weather particles (incl. chalk dust) and juice; the title (Coco waving beside a board with a chalk star) and the
 * session-done parade of the session's pictures.
 * Logical coordinates (short side 720) × render scale rs = device pixels. No camera. Missing art is tolerated. */
(function (OD) {
  'use strict';
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeOutBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const CONF = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
  const MOODS = ['spring', 'summer', 'autumn', 'winter'];
  const ROAD = { spring: '#E1C493', summer: '#DEBF8A', autumn: '#E1BB86', winter: '#746D71' };   // tools/art_env.js
  const SKY = { spring: ['#CDEBF0', '#FFF2D8'], summer: ['#7CC6EE', '#E3F4FB'], autumn: ['#F2B27E', '#FFE6B8'], winter: ['#24305E', '#5A6894'] };   // DESIGN §00 oasis skies
  const SUN_POS = { spring: { fx: 0.16, fy: 0.34 }, summer: { fx: 0.53, fy: 0.13 }, autumn: { fx: 0.89, fy: 0.38 }, winter: { fx: 0.53, fy: 0.16 } };   // noon / winter: in the gap between the bubble and the HUD
  const SUN_POS_PORT = { spring: { fx: 0.2, top: 60 }, summer: { fx: 0.2, top: 58 }, autumn: { fx: 0.44, top: 58 }, winter: { fx: 0.2, top: 60 } };
  const CLOUD_ALPHA = { spring: 0.75, summer: 1, autumn: 0.6, winter: 0 };
  const COCO = { w: 300, h: 300, ax: 150, ay: 292 };
  // docs/art/coco_hand.json (artist A): Coco's right-paw grip point per frame (viewBox px) + the chalk direction (deg, canvas
  // convention: 0 = right, −90 = up; from the grip towards the chalk tip). Coco spans x 23–263, y 30–292 of the 300 box.
  const HAND = { idle: [219, 248, -62], blink: [219, 248, -62], talk: [226, 245, -58], happy: [236, 237, -48], cheer: [235, 170, -35],
    think: [220, 180, 20], oops: [242, 230, -55], wave: [249, 182, -28], paint: [250, 200, -24], point: [242, 180, -42], full_wave: [249, 182, -28] };
  // Zip's home point (viewBox px, head) for frames whose paw is raised near the face (muzzle ≈ x 200–265, y 95–200)
  const ZIP_HOME = { happy: [288, 236, -12], cheer: [290, 228, -10], think: [286, 238, -14], wave: [290, 230, -10], point: [290, 230, -10], oops: [288, 238, -12] };
  const ip = (o, k, a) => { const p = o['_p' + k]; return p == null || o[k] == null ? o[k] : p + (o[k] - p) * a; };
  const PA = () => OD.PaintArt;
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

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
  function envLayout(W, H, groundY) {
    const portrait = H > W;
    const band = portrait ? 180 : 150;                           // paving visible above groundY
    const wallY = Math.round(groundY - band);
    const kg = band / 150;                                       // ground: vb 0 → wallY, vb 150 → groundY
    const km = portrait ? 1.2 : 0.82;
    const kf = portrait ? 1.3 : 0.84;
    const cx = W / 2;
    const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: cx - 600 * kf, y: wallY + 30 * kf - 720 * kf };
    const mid = { k: km, w: 1200 * km, h: 300 * km, x0: portrait ? 0.72 * W - 300 * km : cx - 600 * km, y: wallY + 3 - 290 * km };
    const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: cx - 600 * kg, y: groundY - 150 * kg };
    ground.fillY = ground.y + 258 * kg;
    const cloudK = portrait ? 0.75 : 0.62;
    const clouds = portrait
      ? [{ x: 0.08, y: wallY * 0.16, v: 'a' }, { x: 0.62, y: wallY * 0.26, v: 'b' }, { x: 0.30, y: wallY * 0.44, v: 'b' }]
      : [{ x: 0.30, y: wallY * 0.30, v: 'a' }, { x: 0.74, y: wallY * 0.36, v: 'b' }, { x: 0.02, y: wallY * 0.12, v: 'b' }];
    const ks = portrait ? 0.9 : 1;
    const sun = m => {
      const sz = (m === 'winter' ? 150 : 190) * ks;
      if (!portrait) return { x: SUN_POS[m].fx * W, y: SUN_POS[m].fy * wallY, s: sz };
      const p = SUN_POS_PORT[m]; return { x: p.fx * W, y: p.top != null ? p.top : wallY - p.dy, s: sz };
    };
    const lamps = (Wd = W) => {
      const out = [], LAMPS = [{ x: 150, y: 262 }, { x: 40, y: 214 }, { x: 292, y: 214 }];   // oasis glows: tent door + tent lantern + well lantern (= art_env.js)
      for (const tx of tileXs(mid.x0, mid.w, Wd)) for (const l of LAMPS) { const x = tx + l.x * km; if (x > -100 && x < Wd + 100) out.push({ x, y: mid.y + l.y * km }); }
      return out;
    };
    return { portrait, wallY, sandY: wallY, band, far, mid, ground, cloudK, clouds, sun, lamps };
  }
  /** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
  function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.g = canvas.getContext('2d');
      this.W = 960; this.H = 720; this.rs = 1; this.lang = 'en';
      this.fx = []; this.time = 0; this.quality = 1; this.hudStar = { x: 900, y: 40 };
      this._env = null; this._envKey = ''; this._chalkV = null; this.gallery = [];
    }
    resize(W, H, rs) {
      this.W = W; this.H = H; this.rs = rs;
      const bw = Math.round(W * rs), bh = Math.round(H * rs);
      if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
      OD.Assets.dropExact();
      this._envKey = '';
    }
    prewarm(layout, level) {   // rasterise the big tiles of a season ahead of time
      if (layout) this._envFor(layout);
      const E = this._env; if (!E) return;
      const m = MOODS[clamp(level | 0, 0, 3)];
      for (const l of ['far', 'mid', 'ground']) this._tile(l, m);
    }
    /** keep a finished picture for the session-done parade (main calls it on alive); st is the world's own full-colour state */
    keepPicture(pic, st, alive) {
      if (!pic) return;
      this.gallery.push({ pic, st: st || {}, alive: alive || pic.alive || 'drive', ph: Math.random() * TAU });
      if (this.gallery.length > 16) this.gallery.shift();
    }
    clearGallery() { this.gallery = []; }

    /* ---------- env ---------- */
    _envFor(L) {
      const gy = L.groundY || this.H - 18;
      const key = [this.W, this.H, Math.round(gy)].join(',');
      if (this._envKey === key && this._env) return this._env;
      this._env = envLayout(this.W, this.H, gy);
      this._envKey = key;
      return this._env;
    }
    _tile(layer, m) {
      const E = this._env, Ly = E[layer];
      return OD.Assets.exact(layer + '_' + m, Math.max(1, Math.round(Ly.w * this.rs)), Math.max(1, Math.round(Ly.h * this.rs)));
    }

    /* ---------- frame ---------- */
    draw(world, weather, o) {
      const g = this.g, rs = this.rs, dt = o.dt || 0;
      this.lang = o.lang || 'en';
      this.time += dt; this._dt = dt; this._speaking = !!o.speaking;
      const a = world.alpha == null ? 1 : world.alpha;
      this._L = world.layout;
      const amb = weather.ambient || {};
      this._amb = amb; this._stars = weather.stars;
      this._envFor(this._L);
      g.setTransform(rs, 0, 0, rs, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      this._backdrop(amb);
      this._particles(weather.particles, 'back');
      if (o.title) this._titleScene(world, o);
      else if (o.done) this._doneScene(world, o);
      else this._game(world, o, a);
      this._particles(weather.particles, 'front');
      this._fx(dt);
      if (!o.title && !o.done) this._banner(world);
      if (o.debug && !o.title && !o.done) this._debug(world);
    }

    /* ---------- backdrop: sky → stars → sun / moon → clouds → far → mid → ground (+ road fill) → lamp glows ---------- */
    _backdrop(amb) {
      const g = this.g, W = this.W, H = this.H, E = this._env;
      const to = MOODS.includes(amb.env) ? amb.env : (MOODS.includes(amb.mood) ? amb.mood : 'spring');
      const from = MOODS.includes(amb.envFrom) ? amb.envFrom : to;
      const mix = amb.envMix == null ? 1 : clamp(amb.envMix, 0, 1);
      const gr = g.createLinearGradient(0, 0, 0, E.wallY);
      gr.addColorStop(0, amb.skyTop || SKY[to][0]); gr.addColorStop(1, amb.skyBottom || SKY[to][1]);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const lil = clamp(amb.skyLilac || 0, 0, 1);
      if (lil > 0.01) {
        const lg = g.createLinearGradient(0, 0, 0, E.wallY * 0.45);
        lg.addColorStop(0, `rgba(198,160,200,${0.55 * lil})`); lg.addColorStop(1, 'rgba(198,160,200,0)');
        g.fillStyle = lg; g.fillRect(0, 0, W, E.wallY * 0.45);
      }
      // stars (night)
      const sa = clamp(amb.stars || 0, 0, 1);
      if (sa > 0.01 && this._stars) for (const st of this._stars) {
        const tw = st.tw == null ? 0.6 + 0.4 * Math.sin(this.time * (1.3 + (st.r % 1.7)) + st.x) : st.tw;
        this._sprite('pstar', st.x, st.y, (st.r || 5) * 2, 0, sa * clamp(tw, 0, 1));
      }
      // sun and moon (crossfading position between moods)
      const sp = (m) => E.sun(m);
      const pf = sp(from), pt = sp(to), u = from !== to ? mix : 1;
      const sx = lerp(pf.x, pt.x, u), sy = lerp(pf.y, pt.y, u), ss = lerp(pf.s, pt.s, u);
      const sunA = clamp(amb.sun == null ? (to === 'winter' ? 0 : 1) : amb.sun, 0, 1), moonA = clamp(amb.moon == null ? (to === 'winter' ? 1 : 0) : amb.moon, 0, 1);
      if (sunA > 0.01) this._img2('sun', sx, sy, ss, sunA);
      if (moonA > 0.01) { const m = sp('winter'); this._img2('moon', lerp(sx, m.x, moonA), lerp(sy, m.y, moonA), m.s, moonA); }
      // clouds drifting
      const ca = clamp(amb.clouds == null ? 1 : amb.clouds, 0, 1) * lerp(CLOUD_ALPHA[from], CLOUD_ALPHA[to], u);
      if (ca > 0.02) {
        const k = E.cloudK, cw = 320 * k, ch = 140 * k, span = W + cw * 2;
        for (const c of E.clouds) {
          const x = ((c.x * W + this.time * 6 + cw) % span + span) % span - cw;
          this._img(c.v === 'a' ? 'cloud_a' : 'cloud_b', x, c.y - ch / 2, cw, ch, ca);
        }
      }
      const stack = (m, al) => {
        if (al <= 0.01) return;
        g.save(); g.globalAlpha = al;
        for (const l of ['far', 'mid', 'ground']) {
          const t = this._tile(l, m), Ly = E[l]; if (!t) continue;
          for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(t, x, Ly.y, Ly.w + 0.5, Ly.h);
        }
        if (E.ground.fillY < H) { g.fillStyle = ROAD[m]; g.fillRect(0, E.ground.fillY - 0.5, W, H - E.ground.fillY + 0.5); }
        g.restore();
      };
      if (from !== to && mix < 1) { stack(from, 1); stack(to, mix); } else stack(to, 1);
      // oasis glows in winter (tent door + lanterns)
      const la = clamp(amb.lamps || 0, 0, 1);
      if (la > 0.02 && OD.Assets.has('glow')) {
        const km = E.mid.k, py = E.wallY + 0.35 * (this._L.groundY - E.wallY);
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const l of E.lamps(W)) {
          const flick = 0.94 + 0.06 * Math.sin(this.time * 7 + l.x);
          this._img('glow', l.x - 75 * km, l.y - 75 * km, 150 * km, 150 * km, 0.55 * la * flick);
          this._img('glow', l.x - 110 * km, py - 30 * km, 220 * km, 60 * km, 0.45 * la);
        }
        g.restore();
      }
      if (amb.tint) { g.fillStyle = typeof amb.tint === 'string' ? amb.tint : `rgba(${amb.tint.join(',')})`; g.fillRect(0, 0, W, H); }
    }

    /* ---------- the round ---------- */
    _box(L) { const C = L.canvas; return { x: C.x, y: C.y, w: C.w, h: C.h, frame: L.frame || 16 }; }
    _game(w, o, a) {
      const L = this._L, g = this.g, C = L.canvas, CA = OD.SandArt;
      const night = clamp(this._amb.lamps || 0, 0, 1);
      const box = this._box(L);
      const wipe = clamp(ip(w, 'wipe', a) == null ? 1 : ip(w, 'wipe', a), 0, 1);
      // the tile wall barely moves when a thread lands / the shape closes (w.sway, radians, ≤ 0.02)
      const sw = ip(w, 'sway', a) || 0, piv = sw && w.swayPivot ? w.swayPivot() : null;
      const swayOn = () => { if (piv) { g.translate(piv.x, piv.y); g.rotate(sw); g.translate(-piv.x, -piv.y); } };
      this._swayOn = swayOn;
      // 1. the tile wall: teal tiles in a sandstone arch on two pillars (lantern lit in winter)
      if (CA) { g.save(); swayOn(); try { CA.drawBoard(g, box, { groundY: L.groundY, night, season: (this._amb && this._amb.mood) || 'summer', glow: w.canvasGlow || 0, time: this.time }); } catch (e) { /* skip */ } g.restore(); }
      // 2. Coco in front of the board legs
      this._coco(w.coco, w.coco && w.coco.mood, L.coco);
      // 3. the board's content in picture px (board transform)
      const showBoard = w.state === 'round' || w.state === 'roundDone' || w.state === 'intro' || w.state === 'talk' || w.state === 'levelDone';
      if (CA && showBoard) {
        g.save(); swayOn();
        // the previous outline (ghost): during the sponge wipe only the part right of the band
        if (w.ghost && w.ghost.length) {
          g.save();
          if (wipe > 0 && wipe < 1) { const ex = CA.wipeEdge(box, wipe); g.beginPath(); g.rect(ex, C.y - 4, C.x + C.w - ex + 4, C.h + 8); g.clip(); }
          g.translate(C.x, C.y); g.scale(C.s, C.s);
          const ga = (OD.CONFIG && OD.CONFIG.lineAlphaEnd) || 0.25;
          for (const l of w.ghost) { try { CA.drawChalkLine(g, l.x0, l.y0, l.x1, l.y1, 1, { seed: l.seed, alpha: ga }); } catch (e) { /* skip */ } }
          g.restore();
        }
        if (wipe > 0 && wipe < 1) { try { CA.drawWipe(g, box, wipe, {}); } catch (e) { /* skip */ } }
        if (w.state === 'round' || w.state === 'roundDone') this._boardContent(w, a);
        g.restore();
      }
      // 4. the picture: blooms in (reveal), then comes alive and leaves the board (w.pic transform)
      if (w.picture && (w.state === 'round' || w.state === 'roundDone')) this._picture(w, a);
      // 5. surprises, the chalk, the hint hand
      this._ladybug(w.bug, a);
      this._pigeon(w.pigeon, a);
      this._chalk(w, a);
      this._hintHand(w.hintHand);
    }
    _boardContent(w, a) {
      const g = this.g, C = this._L.canvas, CA = OD.SandArt, D = w.dots || [];
      const la = clamp(ip(w, 'lineAlpha', a) == null ? 1 : ip(w, 'lineAlpha', a), 0, 1);
      const mode = (w.cur && w.cur.mode) || 'pick', rseed = ((w.cur && w.cur.seed) | 0) % 9973;
      g.save(); g.translate(C.x, C.y); g.scale(C.s, C.s);
      try {
        // chalk lines (under the dots)
        for (const l of w.lines || []) {
          const A = D[l.a], B = D[l.b]; if (!A || !B) continue;
          const t = clamp(ip(l, 't', a) || 0, 0, 1); if (t <= 0.001) continue;
          CA.drawChalkLine(g, A.x, A.y, B.x, B.y, t, { seed: l.seed, alpha: la, time: this.time });
        }
        // the finger's live line / a cancelled line shrinking back
        const live = (L0, t) => {
          const A = D[L0.from]; if (!A) return;
          const fx = (L0.x - C.x) / C.s, fy = (L0.y - C.y) / C.s;
          CA.drawLiveLine(g, A.x, A.y, lerp(A.x, fx, t), lerp(A.y, fy, t), { seed: 'live' + rseed, time: this.time });
        };
        if (w.drag) live(w.drag, 1);
        if (w.retract && w.retract.t > 0.01) live(w.retract, clamp(w.retract.t, 0, 1));
        // dots: done / pen / future first, then the live ones (active / decoy) on top
        const order = d => (d.state === 'active' || d.state === 'decoy' ? 2 : d.state === 'pen' ? 1 : 0);
        const list = D.filter(d => (ip(d, 'pop', a) || 0) > 0.001).sort((p, q) => order(p) - order(q));
        for (const d of list) {
          const st = d.state === 'gone' ? (d.role === 'decoy' ? 'decoy' : 'done') : d.state;   // 'gone' = popping out
          CA.drawDot(g, d.x, d.y, d.label, st, { mode, pop: Math.max(0, ip(d, 'pop', a) || 0), jig: ip(d, 'jig', a) || 0, glow: d.glow || 0,
            alpha: clamp(ip(d, 'alpha', a) == null ? 1 : ip(d, 'alpha', a), 0, 1), time: this.time, seed: (d.id * 131 + rseed) % 997 });
        }
      } catch (e) { /* skip */ }
      g.restore();
    }
    _picture(w, a) {
      const g = this.g, C = this._L.canvas, P = w.pic || {}, CA = OD.SandArt;
      const al = clamp(ip(P, 'alpha', a) == null ? 1 : ip(P, 'alpha', a), 0, 1);
      const u = w.phase === 'reveal' ? clamp(ip(w, 'reveal', a) || 0, 0, 1) : 1;
      if (al <= 0.01 || u <= 0.001 || !CA) return;
      const x = ip(P, 'x', a) || 0, y = ip(P, 'y', a) || 0, rot = ip(P, 'rot', a) || 0, wig = ip(P, 'wig', a) || 0;
      const sx = ip(P, 'sx', a) || 1, sy = ip(P, 'sy', a) || 1;
      g.save();
      g.translate(C.x + x + C.w / 2, C.y + y + C.h);
      if (rot) g.rotate(rot);
      if (wig) g.transform(1, 0, -Math.tan(wig), 1, 0, 0);
      if (sx !== 1 || sy !== 1) g.scale(sx, sy);
      g.translate(-C.w / 2, -C.h);
      g.scale(C.s, C.s);
      try { CA.drawReveal(g, w.picture, w.st, u, { time: this.time, alpha: al, chalkRim: true, under: false }); } catch (e) { /* skip */ }
      const gl = clamp(ip(P, 'glow', a) || 0, 0, 1);
      if (gl > 0.01) {   // alive 'glow': the picture lights up (windows on, a warm shine)
        g.globalCompositeOperation = 'lighter';
        const rg = g.createRadialGradient(300, 220, 20, 300, 220, 360);
        rg.addColorStop(0, `rgba(255,226,150,${0.2 * gl})`); rg.addColorStop(1, 'rgba(255,226,150,0)');
        g.fillStyle = rg; g.fillRect(0, 0, 600, 400);
        g.globalCompositeOperation = 'source-over';
      }
      g.restore();
    }
    _cocoFrame(mood, blink) {
      let nm = 'coco_' + (mood || 'idle');
      if (blink && (mood === 'idle' || !mood)) nm = 'coco_blink';
      if (this._speaking && (mood === 'idle' || mood === 'talk' || !mood) && Math.sin(this.time * 17) > -0.2) nm = 'coco_talk';
      return OD.Assets.has(nm) ? nm : 'coco_idle';
    }
    /** Coco at feet (x, y), height h. Returns the chalk grip point {x, y, ang (rad, grip → tip)} of the drawn frame. */
    _coco(m, mood, box, opt = {}) {
      if (!box) return null;
      m = m || {};
      const nm = opt.frame || this._cocoFrame(mood, m.blink);
      const k = box.h / COCO.h, bob = Math.sin(this.time * 2.1) * 2.5, lean = clamp(m.look || 0, -1, 1) * 0.025;
      const g = this.g;
      g.save();
      g.translate(box.x, box.y);
      g.rotate(lean);
      // a soft shadow on the cobbles
      g.fillStyle = 'rgba(60,50,40,0.2)'; g.beginPath(); g.ellipse(0, -2, box.h * 0.36, box.h * 0.05, 0, 0, TAU); g.fill();
      g.translate(0, bob);
      this._img(nm, -COCO.ax * k, -COCO.ay * k, COCO.w * k, COCO.h * k);
      g.restore();
      const hd = HAND[nm.slice(5)] || HAND.idle;
      const hx = (hd[0] - COCO.ax) * k, hy = (hd[1] - COCO.ay) * k + bob, c = Math.cos(lean), s = Math.sin(lean);
      const G = { x: box.x + hx * c - hy * s, y: box.y + hx * s + hy * c, ang: hd[2] * Math.PI / 180 + lean, k, h: box.h, frame: nm };
      const zh = ZIP_HOME[nm.slice(5)];   // raised-paw frames: Zip hovers in front of Coco's chest, never on her face (visual QA P1)
      if (zh) { const zx = (zh[0] - COCO.ax) * k, zy = (zh[1] - COCO.ay) * k + bob; G.zip = { x: box.x + zx * c - zy * s, y: box.y + zx * s + zy * c, ang: zh[2] * Math.PI / 180 + lean }; }
      return (this._grip = G);
    }
    /** the chalk in Coco's paw: tip ahead of the grip along the art's direction (SandArt angle = grip dir + 225°) */
    _pawChalk(G) {
      const len = clamp(0.25 * G.h, 40, 84), d = 0.42 * len;
      if (G.zip) return { x: G.zip.x, y: G.zip.y, ang: G.zip.ang + Math.PI * 1.25, len };
      return { x: G.x + Math.cos(G.ang) * d, y: G.y + Math.sin(G.ang) * d, ang: G.ang + Math.PI * 1.25, len };
    }
    _chalk(w, a) {
      const CA = OD.SandArt, B = w.chalk; if (!CA || !B) return;
      const G = this._grip, C = this._L.canvas;
      let tx, ty, ta, tl, press = 0;
      const home = B.state === 'home' && G;
      if (home) { const p = this._pawChalk(G); tx = p.x; ty = p.y; ta = p.ang; tl = p.len; }
      else {
        tx = ip(B, 'x', a); ty = ip(B, 'y', a); ta = ip(B, 'angle', a) || 0; tl = clamp(64 * (C.s || 1), 46, 80);
        press = clamp(ip(B, 'press', a) || 0, 0, 1);
      }
      // smooth hand-offs (paw ↔ board, frame changes): an offset that decays, never a jump
      const key = home ? 'h:' + G.frame : 'b';
      const V = this._chalkV || (this._chalkV = { key, ox: 0, oy: 0, oa: 0, ol: 0, x: tx, y: ty, a: ta, l: tl });
      if (V.key !== key) { V.ox = V.x - tx; V.oy = V.y - ty; V.oa = angDiff(V.a, ta); V.ol = V.l - tl; V.key = key; }
      const dec = Math.exp(-(this._dt || 0.016) * (home ? 9 : 16));
      V.ox *= dec; V.oy *= dec; V.oa *= dec; V.ol *= dec;
      V.x = tx + V.ox; V.y = ty + V.oy; V.a = ta + V.oa; V.l = tl + V.ol;
      try { CA.drawChalk(this.g, V.x, V.y, V.a, { press, len: V.l, time: this.time }); } catch (e) { /* skip */ }
    }
    _pigeon(f, a) {
      if (!f || f.state === 'gone') return;
      const g = this.g, x = ip(f, 'x', a), y = ip(f, 'y', a), size = f.size || 120, h = size * 0.75;
      if (!(x > -size && x < this.W + size)) return;
      const nm = f.state === 'happy' && OD.Assets.has('pigeon_happy') ? 'pigeon_happy' : 'pigeon';
      const flap = ip(f, 'flap', a) || 0, rot = ip(f, 'rot', a) || 0;
      g.save(); g.translate(x, y - flap * 3);
      if (rot) g.rotate(rot);
      g.scale((f.dir || 1) < 0 ? -1 : 1, 1);
      g.scale(1, 1 + flap * 0.07);   // the wing beat: a little stretch up / squash down
      this._img(nm, -size / 2, -h / 2, size, h);
      g.restore();
    }
    _ladybug(b, a) {
      if (!b) return;
      const g = this.g, x = ip(b, 'x', a), y = ip(b, 'y', a); if (x == null || y == null) return;
      const size = b.size || 56, h = size * 100 / 120, rot = ip(b, 'rot', a) || 0, wing = clamp(ip(b, 'wing', a) || 0, 0, 1);
      const fly = wing > 0.5 && OD.Assets.has('ladybug_fly');
      g.save(); g.translate(x, y);
      if (b.state !== 'crawl') {   // a soft shadow on the frame while it flies
        g.fillStyle = 'rgba(40,30,20,0.18)'; g.beginPath(); g.ellipse(0, size * 0.5, size * 0.3, size * 0.08, 0, 0, TAU); g.fill();
      }
      if (rot) g.rotate(rot);
      g.scale((b.dir || 1) < 0 ? -1 : 1, 1);
      const sq = clamp(ip(b, 'sq', a) || 1, 0.5, 1.5);   // the hop gait: squash on landing, stretch at take-off (about the feet)
      if (sq !== 1) { g.translate(0, h / 2); g.scale(1 / Math.sqrt(sq), sq); g.translate(0, -h / 2); }
      const night = clamp((this._amb && this._amb.moon) || 0, 0, 1);
      if (night > 0.02) {   // at night a soft cream rim-light so the sandy jerboa reads on the winter sky
        const rg = g.createRadialGradient(0, 0, size * 0.18, 0, 0, size * 0.62);
        rg.addColorStop(0, `rgba(255,240,210,${(0.6 * night).toFixed(3)})`); rg.addColorStop(0.6, `rgba(255,240,210,${(0.3 * night).toFixed(3)})`); rg.addColorStop(1, 'rgba(255,240,210,0)');
        g.fillStyle = rg; g.beginPath(); g.ellipse(0, 0, size * 0.62, h * 0.62, 0, 0, TAU); g.fill();
        g.save(); g.shadowColor = `rgba(255,240,210,${(0.6 * night).toFixed(3)})`; g.shadowBlur = Math.max(2, size * 0.12 * (this.rs || 1));
        this._img(fly ? 'ladybug_fly' : 'ladybug', -size / 2, -h / 2, size, h);
        g.restore();
      } else this._img(fly ? 'ladybug_fly' : 'ladybug', -size / 2, -h / 2, size, h);
      g.restore();
    }
    _hintHand(H) {
      if (!H || !PA()) return;
      const g = this.g, al = H.alpha == null ? 1 : H.alpha;
      if (al <= 0.01) return;
      g.save(); g.globalAlpha *= al; g.translate(H.x, H.y);
      try { PA().drawGhostHand(g, 130, H.t != null ? H.t : (this.time % 1)); } catch (e) { /* skip */ }
      g.restore();
    }

    /* ---------- title: Coco waving beside a chalkboard with a finished chalk star, the café street at sunset ---------- */
    _starBoard(box) {   // a small A-frame board (box = inner area, screen px) with a connected, coloured chalk star
      const g = this.g, CA = OD.SandArt; if (!CA) return;
      try { CA.drawBoard(g, box, { groundY: box.groundY, winter: 0, season: 'autumn', time: this.time }); } catch (e) { return; }
      const s = box.w / 600, pts = [];
      for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 66 : 158; pts.push([300 + Math.cos(an) * r, 214 + Math.sin(an) * r]); }
      g.save(); g.translate(box.x, box.y); g.scale(s, s);
      // the bloomed colour: a warm yellow star with a soft highlight
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      const yg = g.createLinearGradient(220, 60, 380, 360); yg.addColorStop(0, '#FFEB9C'); yg.addColorStop(0.5, '#FFD23F'); yg.addColorStop(1, '#E9B520');
      g.fillStyle = yg; g.globalAlpha = 0.92; g.fill(); g.globalAlpha = 1;
      // eyes + smile so it is a friendly star
      g.fillStyle = '#5A3E1A';
      g.beginPath(); g.ellipse(270, 214, 11, 15, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(330, 214, 11, 15, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(273, 208, 4, 0, TAU); g.fill(); g.beginPath(); g.arc(333, 208, 4, 0, TAU); g.fill();
      g.strokeStyle = '#5A3E1A'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(300, 238, 22, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.fillStyle = 'rgba(246,140,120,0.55)'; g.beginPath(); g.ellipse(246, 240, 13, 8, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(354, 240, 13, 8, 0, 0, TAU); g.fill();
      try {
        pts.forEach((p, i) => { const q = pts[(i + 1) % 10]; CA.drawChalkLine(g, p[0], p[1], q[0], q[1], 1, { seed: 40 + i, time: this.time }); });
        pts.forEach((p, i) => CA.drawDot(g, p[0], p[1], null, 'done', { seed: i * 13 }));
      } catch (e) { /* skip */ }
      g.restore();
    }
    _titleScene(w, o) {
      const W = this.W, H = this.H, L = this._L, ins = L.ins || {}, portrait = H > W;
      const gy = L.groundY;
      if (portrait) {
        const nh = Math.min(300, H * 0.2);
        const s = clamp((W - (ins.left || 0) - (ins.right || 0) - nh * 0.8 - 90) / 600, 0.5, 0.72), bw = 600 * s, bh = 400 * s;
        const x = W - (ins.right || 0) - 40 - bw, y = gy - Math.max(70, bh * 0.38) - bh;
        this._starBoard({ x, y, w: bw, h: bh, frame: Math.max(10, 16 * s * 1.4), groundY: gy });
        this._coco({ blink: Math.sin(this.time * 1.3) > 0.985, look: 0.5 }, 'wave', { x: (ins.left || 0) + 26 + nh * 0.4, y: gy - 4, h: nh }, { frame: 'coco_full_wave' });
      } else {
        const nh = Math.min(330, H * 0.46);
        const nx = (ins.left || 0) + 34 + nh * 0.42;
        const s = clamp((W * 0.5 - 250) / 600, 0.36, 0.54), bw = 600 * s, bh = 400 * s;
        const x = W - (ins.right || 0) - 50 - bw, y = gy - Math.max(60, bh * 0.36) - bh;
        this._starBoard({ x, y, w: bw, h: bh, frame: Math.max(10, 16 * s * 1.4), groundY: gy });
        this._coco({ blink: Math.sin(this.time * 1.3) > 0.985, look: 0.5 }, 'wave', { x: nx, y: gy - 4, h: nh }, { frame: 'coco_full_wave' });
      }
      this._bubbleT = (this._bubbleT || 0) - (o.dt || 0);
      if (this._bubbleT <= 0) { this._bubbleT = 1.4; this.burst('sparkles', W * (0.1 + Math.random() * 0.8), gy - 60 - Math.random() * 200, { n: 4 }); }
    }
    /* ---------- session done: the session's pictures parade along the café street, Coco cheers, confetti ---------- */
    _doneScene(w, o) {
      const W = this.W, H = this.H, t = this.time, L = this._L, ins = L.ins || {}, portrait = H > W, gy = L.groundY;
      const g = this.g, panel = o.boxes && o.boxes.done, CA = OD.SandArt;
      const fx0 = (ins.left || 0) + 12, fy0 = portrait ? (panel ? panel.y + panel.h + 14 : H * 0.42) : (ins.top || 0) + 16;
      const pics = this.gallery.length ? this.gallery : [];
      // Coco cheers in the foreground (left); the parade walks along the sidewalk right of him, never behind him
      const nh = clamp((gy - fy0) * (portrait ? 0.42 : 0.55), 130, portrait ? 280 : 300);
      const nx = fx0 + nh * 0.42, px0 = nx + nh * 0.42, baseY = gy - 8;   // baseY: the pictures' feet on the sidewalk
      const geo = fx1 => {
        const ph = clamp(Math.min((gy - fy0) * (portrait ? 0.5 : 0.62), (fx1 - px0) / 1.6 * 400 / 600), 70, 260);
        return { fx1, ph, topY: baseY - ph - 26 };
      };
      // the parade runs to the safe right edge, unless the done card reaches down into its band (then it stops before it)
      let GE = geo(W - (ins.right || 0) - 12);
      if (!portrait && panel && panel.y + panel.h > GE.topY - 8 && panel.x < GE.fx1) GE = geo(Math.max(px0 + 160, panel.x - 14));
      const fx1 = GE.fx1, px1 = fx1, ph = GE.ph, topY = GE.topY, sc = ph / 400, pw = 600 * sc;
      const label = OD.I18N ? OD.I18N.t(this.lang, 'ui.gallery') : 'Our pictures';
      if (label && label !== 'ui.gallery' && topY - fy0 > 40 && pics.length) {   // "Our pictures" on a dark pill (readable over the lights)
        const fs = clamp(ph * 0.16, 26, 38), lx = (px0 + px1) / 2, ly = Math.max(fy0 + 22, topY - 20), lw = Math.min(px1 - px0 - 20, label.length * fs * 0.56 + 36);
        g.save(); g.fillStyle = 'rgba(40,48,92,0.62)'; g.beginPath(); roundRect(g, lx - lw / 2, ly - fs * 0.78, lw, fs * 1.56, fs * 0.78); g.fill(); g.restore();
        outlinedText(g, label, lx, ly, fs, '#ffffff', '#5B4636', lw - 24);
      }
      if (pics.length && CA) {
        const gap = pw * 0.3, span = pw + gap, n = pics.length, loop = Math.max(n * span, px1 - px0 + span);
        const speed = clamp(pw * 0.35, 40, 90), ramp = 40;
        // the parade is drawn into an offscreen band, then both ends are faded out over `ramp` px (no hard cut)
        const bx = px0, bwid = Math.max(1, px1 - px0), by = topY - 8, bh = baseY + 14 - by, rs = this.rs || 1;
        const oc = this._parC || (this._parC = typeof document !== 'undefined' ? document.createElement('canvas') : null);
        const og = oc && oc.getContext('2d');
        const D = og || g;
        if (og) {
          const cw = Math.ceil(bwid * rs), chh = Math.ceil(bh * rs);
          if (oc.width !== cw || oc.height !== chh) { oc.width = cw; oc.height = chh; }
          og.setTransform(1, 0, 0, 1, 0, 0); og.globalCompositeOperation = 'source-over'; og.globalAlpha = 1; og.clearRect(0, 0, cw, chh);
          og.setTransform(rs, 0, 0, rs, -bx * rs, -by * rs);
        } else { g.save(); g.beginPath(); g.rect(bx, by, bwid, bh); g.clip(); }
        pics.forEach((P, i) => {
          const x = px1 - ((i * span + t * speed) % loop);
          if (x < px0 - pw - 10 || x > px1 + 10) return;
          const kind = P.alive || 'drive';
          const hop = kind === 'hop' ? Math.abs(Math.sin(t * 4 + i)) * 26 : kind === 'fly' || kind === 'float' ? 18 + Math.sin(t * 2 + i) * 10 : Math.abs(Math.sin(t * 7 + i)) * 4;
          const rot = kind === 'drive' ? Math.sin(t * 7 + i) * 0.01 : Math.sin(t * 2.2 + i) * 0.05;
          D.save(); D.translate(x + pw / 2, baseY - hop); D.rotate(rot); D.translate(-pw / 2, -ph); D.scale(sc, sc);
          try { CA.drawReveal(D, P.pic, P.st, 1, { time: t, chalkRim: true, under: false }); } catch (e) { /* skip */ }
          D.restore();
        });
        if (og) {
          og.setTransform(1, 0, 0, 1, 0, 0); og.globalCompositeOperation = 'destination-out';
          const rp = Math.min(ramp * rs, oc.width / 3);
          const gl = og.createLinearGradient(0, 0, rp, 0); gl.addColorStop(0, 'rgba(0,0,0,1)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
          og.fillStyle = gl; og.fillRect(0, 0, rp, oc.height);
          const gr = og.createLinearGradient(oc.width - rp, 0, oc.width, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
          og.fillStyle = gr; og.fillRect(oc.width - rp, 0, rp, oc.height);
          og.globalCompositeOperation = 'source-over';
          g.drawImage(oc, bx, by, bwid, bh);
        } else g.restore();
      }
      const G = this._coco({ blink: false, look: 0.6 }, Math.sin(t * 3) > 0 ? 'cheer' : 'happy', { x: nx, y: gy - 4, h: nh });
      if (G && CA) { const p = this._pawChalk(G); try { CA.drawChalk(g, p.x, p.y, p.ang, { len: p.len, time: this.time }); } catch (e) { /* skip */ } }
      this._doneGeom = { coco: { x: nx - nh * 0.4, y: gy - 4 - nh * 0.9, w: nh * 0.8, h: nh * 0.9 }, parade: { x: px0, y: topY, w: px1 - px0, h: baseY - topY }, s: sc };
      this._noteT = (this._noteT || 0) - (o.dt || 0);
      if (this._noteT <= 0) { this._noteT = 0.5; this.burst('sparkles', fx0 + Math.random() * (fx1 - fx0), fy0 + Math.random() * (gy - fy0) * 0.6, { n: 8 }); }
    }
    _banner(w) {
      if (w.state !== 'intro' && w.state !== 'levelDone') return;
      const g = this.g, W = this.W, H = this.H;
      const t = w.stateTime || 0;
      const k = w.state === 'intro' ? clamp(t / 0.35, 0, 1) * clamp((((OD.CONFIG && OD.CONFIG.introTime) || 2.5) - t) / 0.3, 0, 1) : clamp(t / 0.35, 0, 1);
      if (k <= 0.01) return;
      const s = easeOutBack(clamp(k, 0, 1));
      const bw = Math.min(620, W - 80), bh = 170, cx = W / 2, cy = H * (H > W ? 0.4 : 0.42);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha = clamp(k * 1.5, 0, 1);
      // a little tile plaque: sandstone rim, teal tiles
      g.fillStyle = 'rgba(30,24,18,.3)'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2 + 9, bw, bh, 26); g.fill();
      g.fillStyle = '#E3C08C'; g.beginPath(); roundRect(g, -bw / 2, -bh / 2, bw, bh, 26); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#C29A62'; g.stroke();
      g.fillStyle = '#1F4F5B'; g.beginPath(); roundRect(g, -bw / 2 + 14, -bh / 2 + 14, bw - 28, bh - 28, 12); g.fill();
      g.save(); g.beginPath(); roundRect(g, -bw / 2 + 14, -bh / 2 + 14, bw - 28, bh - 28, 12); g.clip();   // faint tile grout
      g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1.5; g.beginPath();
      for (let x = -bw / 2 + 14 + 48; x < bw / 2 - 14; x += 48) { g.moveTo(x, -bh / 2); g.lineTo(x, bh / 2); }
      for (let y = -bh / 2 + 14 + 48; y < bh / 2 - 14; y += 48) { g.moveTo(-bw / 2, y); g.lineTo(bw / 2, y); }
      g.stroke(); g.restore();
      g.lineWidth = 3; g.strokeStyle = '#F2DCB0'; g.beginPath(); roundRect(g, -bw / 2 + 11, -bh / 2 + 11, bw - 22, bh - 22, 14); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.ellipse(-bw * 0.18, -bh * 0.1, bw * 0.22, bh * 0.22, -0.3, 0, TAU); g.fill();
      const I = OD.I18N, lang = this.lang;
      if (w.state === 'intro') {
        const top = I ? I.t(lang, 'ui.chapter', { n: (w.level | 0) + 1 }) : 'Chapter ' + ((w.level | 0) + 1);
        const name = I ? I.t(lang, 'topic.' + w.topic) : w.topic;
        outlinedText(g, top, 0, -bh * 0.2, 30, '#F4F1E8', null, bw - 70);
        outlinedText(g, name, 0, bh * 0.15, 56, '#FFE28A', null, bw - 70);
      } else {
        const s1 = I ? I.t(lang, 'ui.stars') : 'Stars';
        outlinedText(g, s1, 0, -bh * 0.22, 32, '#F4F1E8', null, bw - 70);
        this._sprite('star', -48, bh * 0.14, 80, Math.sin(this.time * 3) * 0.12);
        outlinedText(g, '× ' + (w.levelStars || 0), 44, bh * 0.16, 60, '#FFE28A', null, 160);
      }
      g.restore();
    }

    /* ---------- juice ---------- */
    burst(type, x, y, opt = {}) {
      const fx = this.fx;
      if (fx.length > 240) fx.splice(0, fx.length - 240);
      const R = Math.random, q = Math.max(0.5, this.quality);
      const colOf = c => (c && OD.PALETTE && OD.PALETTE[c]) ? OD.PALETTE[c].base : (c && c[0] === '#' ? c : CONF[(R() * CONF.length) | 0]);
      if (type === 'sparkles') {
        const n = Math.round((opt.n || 20) * q);
        for (let i = 0; i < n; i++) {
          const a = R() * TAU, sp = 100 + R() * 240;
          fx.push({ k: 'p', sprite: R() < 0.5 ? 'sparkle' : 'pstar', tint: opt.color ? colOf(opt.color) : CONF[i % CONF.length], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 160, drag: 1.2, t: 0, life: 0.8 + R() * 0.5, size: 16 + R() * 14, rot: R() * TAU, vr: 3 });
        }
      } else if (type === 'bubbles') {
        for (let i = 0; i < (opt.n || 5); i++) fx.push({ k: 'p', sprite: 'bubble', x: x + (R() - 0.5) * 30, y, vx: (R() - 0.5) * 30, vy: -60 - R() * 80, g: -30, drag: 0.6, t: 0, life: 1.2 + R() * 0.8, size: 10 + R() * 16, rot: 0, vr: 0, sway: R() * TAU });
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
      } else if (type === 'puffs') {
        for (let i = 0; i < (opt.n || 3); i++) fx.push({ k: 'p', sprite: 'puff', x: x + (R() - 0.5) * 16, y: y + (R() - 0.5) * 10, vx: -40 - R() * 50, vy: -20 - R() * 30, g: -20, drag: 1.4, t: 0, life: 0.9 + R() * 0.5, size: 22 + R() * 18, rot: R() * TAU, vr: 1, grow: 1.2 });
      } else if (type === 'feather') {
        fx.push({ k: 'p', sprite: 'feather', x, y, vx: (R() - 0.5) * 40, vy: -30, g: 40, drag: 1.5, t: 0, life: 2.4, size: 26, rot: R() * TAU, vr: 1.5, sway: R() * TAU });
      } else if (type === 'count') {   // a big numeral floats up over the painted spot
        fx.push({ k: 'num', x, y, t: 0, life: 0.9, text: String(opt.n || '') });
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
          if (f.grow) f.size *= 1 + f.grow * dt;
          if (f.tint) this._tinted(f.sprite, f.tint, f.x, f.y, f.size, f.rot, al);
          else this._sprite(f.sprite, f.x, f.y, f.size, f.rot, al);
        } else if (f.k === 'ring') {
          g.strokeStyle = `rgba(${f.color},${0.8 * (1 - u)})`; g.lineWidth = 6 * (1 - u) + 1;
          g.beginPath(); g.arc(f.x, f.y, f.size * (0.3 + u * 0.5), 0, TAU); g.stroke();
        } else if (f.k === 'num') {
          const s = easeOutBack(clamp(u * 3, 0, 1)), al = u > 0.6 ? (1 - u) / 0.4 : 1;
          g.save(); g.globalAlpha *= al; g.translate(f.x, f.y - u * 50); g.scale(s, s);
          outlinedText(g, f.text, 0, 0, 84, '#FFF6D8', '#6B5A8E', 200); g.restore();
        } else if (f.k === 'star') {
          const e = u * u * (3 - 2 * u);
          const x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(u * Math.PI) * 140;
          this._sprite('star', x, y, f.size * (1 - 0.5 * u), u * 6, 1);
        }
      }
    }
    _tinted(name, color, x, y, size, rot, alpha) {
      const spr = OD.Assets.tinted ? OD.Assets.tinted(name, color, size * this.rs) : OD.Assets.sprite(name, size * this.rs);
      if (!spr) return;
      const g = this.g, k = size / Math.max(spr.width, spr.height), w = spr.width * k, h = spr.height * k;
      g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot || 0); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
    }
    _particles(list, layer) {
      if (!list) return;
      for (const p of list) {
        if ((p.layer || 'back') !== layer || !(p.alpha > 0.01)) continue;
        const nm = p.sprite === 'star' ? 'pstar' : p.sprite;
        const tint = p.color && (p.kind === 'dot' || p.kind === 'confetti' || p.sprite === 'dot') ? p.color : null;
        if (tint) this._tinted(nm, tint, p.x, p.y, p.size, p.rot || 0, p.alpha);
        else this._sprite(nm, p.x, p.y, p.size, p.rot || 0, p.alpha, null, p.flipX);
      }
    }
    /* ---------- helpers ---------- */
    _sprite(name, x, y, size, rot, alpha, ctx, flipX) {
      const g = ctx || this.g;
      const spr = OD.Assets.sprite(name, size * this.rs * (ctx ? 2 : 1));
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
    _img(name, x, y, w, h, alpha) {
      const spr = OD.Assets.sprite(name, Math.max(w, h) * this.rs * 1.1);
      if (!spr) return;
      if (alpha != null && alpha < 1) { const a0 = this.g.globalAlpha; this.g.globalAlpha = a0 * alpha; this.g.drawImage(spr, x, y, w, h); this.g.globalAlpha = a0; }
      else this.g.drawImage(spr, x, y, w, h);
    }
    _img2(name, cx, cy, s, alpha) { this._img(name, cx - s / 2, cy - s / 2, s, s, alpha); }
    _debug(w) {
      const g = this.g, L = this._L;
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,255,.5)';
      for (const k of [].concat(L.keep || [], w.hudKeep || [])) if (k) g.strokeRect(k.x, k.y, k.w, k.h);
      const n = w.cocoHit && w.cocoHit(); if (n) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.strokeRect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h); }
      for (const d of w.dots || []) {
        if (d.state === 'gone' || !(d.pop > 0.01) || !w.dotScreen) continue;
        const q = w.dotScreen(d.id); g.strokeStyle = d.state === 'active' ? 'rgba(0,200,0,.8)' : 'rgba(255,80,0,.6)';
        g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.stroke();
      }
      const p = w.penScreen && w.penScreen(); if (p) { g.strokeStyle = 'rgba(255,255,0,.7)'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.stroke(); }
    }
  }
  /** A Talk-time picture (question or answer button), drawn with PaintArt.drawIcon into a small canvas. */
  Renderer.preview = function (canvas, thing) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    if (!thing || !PA()) return;
    try {
      g.save(); g.translate(cw / 2, ch / 2);
      PA().drawIcon(g, thing, Math.min(ch, cw) * 0.96);
      g.restore();
    } catch (e) { /* skip */ }
  };
  Renderer.envLayout = envLayout;
  Renderer.tileXs = tileXs;
  OD.Renderer = Renderer;
})(window.OD = window.OD || {});
