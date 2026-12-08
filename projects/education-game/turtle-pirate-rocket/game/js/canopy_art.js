/* CR.CanopyArt (Coco's Coconut Rocket) — the lagoon surface + Coco's beach foreground, pure canvas code (DESIGN §2, §3, §4.4).
 * The name is kept from Bobo's Jungle Rocket; it now draws the SEA overlay and the BEACH.
 *
 *   CR.CanopyArt.drawSea(ctx, layout, mood, opt)  the lagoon between layout.horizonY and the shoreline (layout.canopyY): lighter
 *       shallows along the shore, rows of gentle animated wave dashes (perspective: small + slow near the horizon, bigger near the
 *       shore), twinkling sun glints under opt.sunX, breezy whitecaps, rain rings. Transparent overlay: the sea GRADIENT itself is
 *       filled by the RECIPE's drawEnv (tools/env_scenes.js); pass opt.fill = true to paint it here too (standalone use).
 *       Draw it AFTER far/mid and BEFORE the islands. opt = { t (s), wind 0..1 (ambient.wind; default breezy 0.6 else 0.15),
 *       rain 0..1 (default 1 at rain), sunX (px; default 0.72·W), quality (< 0.5: fewer waves, no glints), alpha (mood crossfade),
 *       dpr, fill }.
 *   CR.CanopyArt.drawCanopy(ctx, layout, mood, opt)  the BEACH, drawn AFTER the islands: the sand from the shoreline to the
 *       screen bottom (landscape: the beach curves up the home column as a dune — a bay seen in perspective — so the map post and
 *       the slingshot stand on sand), wet sand + animated lapping water with a foam edge, grass tufts, tiny shells and pebbles,
 *       puddles in the rain, and the home props: 1–2 leaning palms (fronds sway with opt.wind), a straw beach hut (portrait), an
 *       upturned toy rowboat and a sandcastle. Props never enter the slingshot box (pad.x ± 110, from the sling tips − 30 / the
 *       rocket top − 30 down to pad.y + 40) nor the map box (layout.map ± 12 and its post).
 *       opt = { t, wind, rain, quality (< 0.5: no sway, no lapping), alpha, dpr }. The static part (sand, props, trunks) is cached
 *       per (geometry, mood, dpr) as one offscreen bitmap (≤ 8 entries: a crossfade keeps both moods); a frame adds the lapping
 *       foam and the swaying palm crowns.
 *   CR.CanopyArt.drawLianas(ctx, layout, mood, opt)  2 palm-frond clusters peeking in from the top screen corners (behind the
 *       HUD / bubble, never below play.y0 − 8); sway with opt.wind. opt = { t, wind, alpha }.
 *   CR.CanopyArt.homeProps(layout) → [{kind, x, y, w, h, behind?}]  the placed beach parts (logical px): palm (crown box), trunk
 *       (behind), hut, boat, castle, perch (the parrot's box above its feet), dune (behind: the sand rise in the home column).
 *   CR.CanopyArt.keepBoxes(layout) → [{n: 'sling'|'map'|'post', x, y, w, h}]  the boxes the props stay out of.
 *   CR.CanopyArt.toucanPerch(layout) → {x, y}  the parrot's feet: landscape a palm frond in the home column (below the map box,
 *       above the slingshot box), else the left slingshot post top; portrait the beach hut's roof ridge.
 *   CR.CanopyArt.gibbonLiana(layout) → {x0, x1, y, y0, y1, sag: 0}  the dolphin's leap lane: a horizontal line in the far part of
 *       the sea (horizonY + 16 % of the sea height, 30…70 px), x inside the sea with 60 px margins. yAt(layout, x) = its y.
 *   CR.CanopyArt.shoreY(layout, x) → the shoreline y at x (where the sand starts; e.g. the map post foot). sandY = alias.
 *   CR.CanopyArt.COLORS (per mood: sea, sand), MOODS, _plan, _norm, _reset().
 * mood: 'sunny'|'breezy'|'rain'|'rainbow' or 0..3 (the old names morning|noon|sunset|night map to 0..3). Layout = world.layout
 * (W, H, ins, portrait, tall, play, home, sky, canopyY, horizonY, sea, pad, sling, map, rocketH, bubble, hud). Missing fields fall
 * back to the DESIGN §2 formulas. Node-safe at load (no DOM until drawing; no canvas available → draws live, uncached).
 */
(function (CR) {
  'use strict';
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const OLD = ['morning', 'noon', 'sunset', 'night'];
  const TAU = Math.PI * 2;
  const mIndex = m => (typeof m === 'number' ? ((Math.round(m) % 4) + 4) % 4 : Math.max(0, MOODS.indexOf(m) >= 0 ? MOODS.indexOf(m) : OLD.indexOf(m)));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const mix = (a, b, t) => '#' + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
  const rgba = (h, a) => { const c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash = (a, b) => { let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x632BE5AB, 0xC2B2AE35); h ^= h >>> 13; h = Math.imul(h, 0x27D4EB2F); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  /* ---------------------------------------------------------------- palette (DESIGN §3; = tools/art_env.js SEA) */
  const SEA = [
    { far: '#5FB0BC', near: '#8FD3D1' },   // sunny
    { far: '#5AA7B6', near: '#88CBCB' },   // breezy
    { far: '#6A8F97', near: '#7FA9AE' },   // rain (greyer)
    { far: '#63B4C0', near: '#94D6D3' },   // rainbow
  ];
  // the mood wash over sand / wood / leaves (rain: grey-blue and darker; breezy: a touch cooler; rainbow: a touch warmer)
  const GRADE = [['#FFFFFF', 0], ['#E6EEF0', 0.07], ['#7E8C9C', 0.24], ['#FFF0DC', 0.06]];
  const grade = (h, mi) => (GRADE[mi][1] ? mix(h, GRADE[mi][0], GRADE[mi][1]) : h);
  const SAND = { dry: '#EBD7AE', lo: '#F1E1BF', hi: '#F6EBD0', dk: '#D9C190', wet: '#CDB487', ol: '#A88B58', speck: '#C9AE7E', dune: '#E2CB9C' };
  const PALM = { trunk: '#A9845E', trunkSh: '#8E6C4A', trunkOl: '#6E5236', trunkHi: '#C4A27A', frond: '#7FA06C', frondSh: '#6A8C5C',
    frondOl: '#4F6B45', frondHi: '#A3BE8C', nut: '#8A6448', nutOl: '#5E4430' };
  const HUT = { wall: '#DCC392', wallSh: '#C4A774', ol: '#8A6A42', roof: '#CDAE6C', roofSh: '#B39256', roofOl: '#7E6236', roofHi: '#E3C98E',
    door: '#7A5E46', post: '#A9845E', curtain: '#EFE4CF' };
  const BOAT = { hull: '#B48A62', hullSh: '#9A7250', ol: '#6E5236', stripe: '#EFE2C6', keel: '#8E6C4A', oar: '#C9A57E' };
  const GRASS = { c: '#9DB07E', s: '#83996A', ol: '#62784E' };
  const SHELLS = ['#F4E6D2', '#EAD3C0', '#E6DDD0'];
  const PEBBLE = ['#BDB7A8', '#A9A598', '#C8C0AE'];

  /* ---------------------------------------------------------------- layout normalisation (DESIGN §2) */
  const rectOf = r => (!r ? null : r.x0 != null ? { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 } : { x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.h });
  function norm(L) {
    const W = L.W, H = L.H, ins = L.ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const portrait = L.portrait != null ? L.portrait : H > W, tall = L.tall != null ? L.tall : H / W > 1.6;
    const play = L.play || { x0: ins.left, y0: portrait ? ins.top + 244 : ins.top + 162, x1: W - ins.right, y1: H - ins.bottom };
    const home = rectOf(L.home || L.camp) || (portrait ? { x0: 0, x1: W, y0: H - ins.bottom - Math.round(280 * (tall ? 1.15 : 1)), y1: H } : { x0: 0, x1: ins.left + 272, y0: play.y0, y1: H });
    const canopyY = L.canopyY != null ? L.canopyY : (portrait ? home.y0 + 30 : H - ins.bottom - 70);
    const pad = L.pad || (portrait ? { x: ins.left + 170, y: H - ins.bottom - 80 } : { x: ins.left + 150, y: H - ins.bottom - 70 });
    const sky = rectOf(L.sky) || { x0: portrait ? ins.left : home.x1, x1: W - ins.right, y0: play.y0, y1: canopyY };
    const horizonY = L.horizonY != null ? L.horizonY : Math.round(sky.y0 + 0.26 * (canopyY - sky.y0));
    const sea = rectOf(L.sea) || { x0: sky.x0, x1: sky.x1, y0: horizonY, y1: canopyY };
    const s = L.sling || {};
    const sling = { lx: s.lx != null ? s.lx : pad.x - 70, ly: s.ly != null ? s.ly : pad.y - 120, rx: s.rx != null ? s.rx : pad.x + 70, ry: s.ry != null ? s.ry : pad.y - 120, postY: s.postY != null ? s.postY : pad.y + 30 };
    let map = rectOf(L.map);
    if (!map) map = portrait ? { x0: W - ins.right - 14 - 220, x1: W - ins.right - 14, y0: home.y0 - 8 - 150, y1: home.y0 - 8 } : { x0: ins.left + 14, x1: ins.left + 234, y0: play.y0 + 6, y1: play.y0 + 156 };
    const rocketH = L.rocketH || 150;
    return { W, H, ins, portrait, tall, play, home, sky, canopyY, horizonY, sea, pad, sling, map, rocketH, bubble: L.bubble || null, hud: L.hud || null };
  }
  function geomKey(L) {
    const N = norm(L), r = v => (v == null ? '' : Math.round(v));
    return [N.W, N.H, N.ins.left, N.ins.right, N.ins.top, N.ins.bottom, N.home.x0, N.home.x1, N.home.y0, N.canopyY, N.horizonY, N.pad.x, N.pad.y,
      N.sling.ly, N.sling.postY, N.map.x0, N.map.y0, N.map.x1, N.map.y1, N.rocketH, N.play.y0, N.sea.x0, N.sea.x1].map(r).join(',');
  }
  const hit = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

  /* ---------------------------------------------------------------- the shoreline */
  function shoreFn(N) {
    const { W, ins, portrait, home, canopyY, map } = N;
    const base = x => N.canopyY + 2.5 * Math.sin(x * 0.021 + 0.7) + 1.8 * Math.sin(x * 0.047 + 2.1);
    if (!portrait) {
      // a dune in the home column: the beach curves up and away (a bay seen in perspective), its top below the map
      const xe = home.x1 + 6, xd = ins.left + 0.34 * (home.x1 - ins.left);
      const top = clamp(map.y1 + 104, canopyY - 260, canopyY - 110);
      return x => { const s = smooth((xe - x) / Math.max(1, xe - xd)); return base(x) + (top + 4 * Math.sin(x * 0.05) - base(x)) * s; };
    }
    // portrait: a gentle bay, the sand rising a little at both screen edges
    return x => base(x) - 30 * smooth((x - (W - 170)) / 170) - 16 * smooth((150 - x) / 150);
  }

  /* ---------------------------------------------------------------- the plan (cached per geometry) */
  let PLANS = new Map();
  function plan(L) {
    const key = geomKey(L);
    let g = PLANS.get(key);
    if (g) return g;
    g = makePlan(norm(L));
    g.key = key;
    if (PLANS.size > 10) PLANS.delete(PLANS.keys().next().value);
    PLANS.set(key, g);
    return g;
  }
  function keepOf(N) {
    const p = N.pad, s = N.sling, m = N.map, ys = shoreFn(N);
    const top = Math.min(s.ly, s.ry, p.y - N.rocketH) - 30;
    const mx = (m.x0 + m.x1) / 2, foot = Math.max(m.y1 + 10, ys(mx) + 14);
    return [{ n: 'sling', x: p.x - 110, y: top, w: 220, h: p.y + 40 - top },
      { n: 'map', x: m.x0 - 12, y: m.y0 - 12, w: m.x1 - m.x0 + 24, h: m.y1 - m.y0 + 24 },
      { n: 'post', x: mx - 14, y: m.y1, w: 28, h: foot - m.y1 }];
  }
  function makePlan(N) {
    const { W, H, ins, portrait, home, canopyY, horizonY, pad, sling, map } = N;
    const R = rng(0xC0C0 ^ (W * 31 + H * 17));
    const ys = shoreFn(N);
    const keep = keepOf(N), slingBox = keep[0], mapBox = keep[1], postBox = keep[2];
    const free = (b, m) => !keep.some(k => hit(b, k, m == null ? 2 : m));
    const g = { N, ys, keep, shore: [], palms: [], props: [], tufts: [], shells: [], pebbles: [], puddles: [], rows: [], glints: [] };
    const pf = y => clamp((y - horizonY) / Math.max(1, canopyY - horizonY), 0.15, 1);   // perspective factor (1 at the shore)
    g.pf = pf;
    // ---- shore polyline (finer where it is steep), with arc length
    let minY = 1e9, s = 0, prev = null;
    for (let x = -6; x <= W + 6; x += 3) {
      const y = ys(x);
      if (prev && Math.abs(y - prev[1]) < 3 && x % 6 !== 0 && x < W + 6) continue;
      if (prev) s += Math.hypot(x - prev[0], y - prev[1]);
      g.shore.push([x, y, s]); prev = [x, y]; minY = Math.min(minY, y);
    }
    g.minShore = minY;
    // ---- palms + props
    if (!portrait) planLandscape(g, N, R, free);
    else planPortrait(g, N, R, free);
    // ---- grass tufts on the dune (landscape) / along the back of the beach, shells, pebbles, puddles
    const nT = portrait ? 7 : 9;
    for (let i = 0, tries = 0; i < nT && tries < 200; tries++) {
      const x = portrait ? ins.left + 10 + R() * (W - ins.left - ins.right - 20) : ins.left + 8 + R() * (home.x1 - ins.left - 40);
      const y = ys(x) + (portrait ? 18 + R() * 40 : 10 + R() * 26), sc = 0.7 + R() * 0.45;
      const b = { x: x - 14 * sc, y: y - 22 * sc, w: 28 * sc, h: 24 * sc };
      if (!free(b, 4) || g.props.some(p => !p.behind && hit(b, p, 2))) continue;
      g.tufts.push({ x, y, s: sc, ph: R() * 6 }); i++;
    }
    const nS = Math.round(W / 120);
    for (let i = 0, tries = 0; i < nS && tries < 300; tries++) {
      const x = 10 + R() * (W - 20), y0 = ys(x) + 16, y1 = H - ins.bottom - 8;
      if (y1 - y0 < 10) continue;
      const y = y0 + R() * (y1 - y0), b = { x: x - 8, y: y - 8, w: 16, h: 16 };
      if (!free(b, 2) || g.props.some(p => !p.behind && hit(b, p, 2))) continue;
      if (R() < 0.55) g.shells.push({ x, y, s: 0.8 + R() * 0.5, k: (R() * 3) | 0, a: (R() - 0.5) * 1.6, spiral: R() < 0.35 });
      else g.pebbles.push({ x, y, r: 2.5 + R() * 3, k: (R() * 3) | 0 });
      i++;
    }
    for (let i = 0, tries = 0; i < 4 && tries < 60; tries++) {
      const x = 30 + R() * (W - 60), y0 = ys(x) + 26, y1 = H - ins.bottom - 14;
      if (y1 - y0 < 16) continue;
      const y = y0 + R() * (y1 - y0), rx = 18 + R() * 22, b = { x: x - rx, y: y - 6, w: 2 * rx, h: 12 };
      if (!free(b, 0) || g.props.some(p => !p.behind && hit(b, p, 4))) continue;
      g.puddles.push({ x, y, rx, ry: rx * 0.28 }); i++;
    }
    // ---- sea: wave-dash rows below the mid band (perspective), glints, rain cells
    const y0 = horizonY + 64, y1 = canopyY - 6;
    if (y1 > y0 + 10) {
      for (let u = 0; u <= 1.001;) {
        const y = y0 + (y1 - y0) * u, p = pf(y), dashes = [];
        const step = 70 + 140 * p;
        for (let x = R() * step; x < W + step; x += step * (0.75 + R() * 0.5)) dashes.push({ x, l: (14 + 40 * p) * (0.7 + R() * 0.6), ph: R() * 6 });
        g.rows.push({ y, p, dashes, sp: (6 + 10 * p) * (R() < 0.5 ? 1 : 0.8) });
        u += 0.05 + 0.14 * p * p;
      }
    }
    for (let i = 0; i < 26; i++) g.glints.push({ u: (R() - 0.5) * 2, v: Math.pow(R(), 1.6), r: 2 + R() * 3.5, ph: R() * 6, sp: 1.4 + R() * 1.8 });
    // ---- the static cache piece: from above the highest beach part down to the bottom
    let top = g.minShore - 8;
    for (const p of g.props) if (!p.live) top = Math.min(top, p.y - 6);
    g.piece = { x: 0, y: Math.max(0, Math.floor(top)), w: W, h: H - Math.max(0, Math.floor(top)) };
    return g;
  }
  function addProp(g, kind, x, y, w, h, extra) { const p = Object.assign({ kind, x, y, w, h }, extra || {}); g.props.push(p); return p; }
  function addPalm(g, x, y, h, lean, s, side) {
    // crown box ≈ fronds reach (len 70·s, droop) around the crown point
    const cx = x + lean, cy = y - h;
    const P = { x, y, h, lean, s, cx, cy, ph: (x * 0.37) % 6, side: side || 1 };
    g.palms.push(P);
    addProp(g, 'trunk', Math.min(x, cx) - 10 * s, cy, Math.abs(lean) + 20 * s, h + 6, { behind: true });
    addProp(g, 'palm', cx - 66 * s, cy - 44 * s, 132 * s, 86 * s, { live: true });   // = the crown box used for placement
    return P;
  }
  function planLandscape(g, N, R, free) {
    const { W, H, ins, home, canopyY, pad, sling, map, rocketH } = N;
    const ys = g.ys, slingBox = g.keep[0], mapBox = g.keep[1];
    addProp(g, 'dune', 0, g.minShore, home.x1, canopyY - g.minShore, { behind: true });
    // the parrot palm: a short leaning palm in the home column; its right frond passes the perch point. Search the spot nearest
    // to (ins.left + 70, just under the map) where the crown box (≈ 108 × 70) and the parrot box (90 × 80 above the feet) clear
    // the slingshot, map and post keep boxes and the trunk foot stands in the sand on screen
    const s = 0.82, cbox = (cx, cy) => ({ x: cx - 66 * s, y: cy - 44 * s, w: 132 * s, h: 86 * s });
    const pbox = (x, y) => ({ x: x - 45, y: y - 80, w: 90, h: 80 });
    const wantX = ins.left + 70, wantY = mapBox.y + mapBox.h + 90;
    let best = null, bd = 1e9;
    for (let py = N.play.y0 + 84; py <= canopyY - 30; py += 4) {
      for (let px = Math.max(48, ins.left * 0.4 + 40); px <= home.x1 - 50; px += 6) {
        const cx = px - 32, cy = py - 6, bx = cx - 14, by = Math.max(ys(bx) + 50, cy + 96);
        if (by > H - ins.bottom - 8 && ys(bx) + 50 > H - ins.bottom - 8) continue;
        if (!free(cbox(cx, cy), 2) || !free(pbox(px, py), 0)) continue;
        const d = Math.abs(px - wantX) + 0.6 * Math.abs(py - wantY);
        if (d < bd) { bd = d; best = { x: px, y: py }; }
      }
    }
    if (best) {
      const cx = best.x - 32, cy = best.y - 6, bx = cx - 14, by = Math.min(H - ins.bottom - 8, Math.max(ys(bx) + 50, cy + 96));
      const P = addPalm(g, bx, by, by - cy, cx - bx, s, 1);
      P.perchFrond = true;
      g.perch = best;
    } else g.perch = { x: sling.lx, y: sling.ly - 6 };
    // a second, taller palm in the notch inset (iPhone landscape), left of the map box, when the perch palm is not there
    if (ins.left >= 70 && (!best || best.x > ins.left + 30)) {
      const bx = ins.left * 0.3, by = Math.min(H - 10, ys(bx) + 120);
      const top = mapBox.y + mapBox.h + 50, cb = cbox(bx + ins.left * 0.25, top);
      if (by - top > 60 && free(cb, 2) && !(best && hit(cb, pbox(best.x, best.y), 0))) addPalm(g, bx, by, by - top, ins.left * 0.25, s, 1);
    }
    addProp(g, 'perch', g.perch.x - 45, g.perch.y - 80, 90, 80, { live: true });
    // the bottom strip: an upturned rowboat right of the slingshot, a sandcastle near the right edge
    const strip = H - ins.bottom - canopyY;
    const yb = Math.min(H - 6, canopyY + Math.max(40, strip * 0.75));
    const bw = 96, bh = 30, bx0 = Math.max(home.x1 + 34, slingBox.x + slingBox.w + 16);
    if (bx0 + bw < W - ins.right - 120) { g.boat = { x: bx0, y: yb, w: bw, h: bh }; addProp(g, 'boat', bx0 - 4, yb - bh - 4, bw + 30, bh + 6); }
    const cs = clamp(strip / 90, 0.6, 0.9), cx = W - ins.right - 70;
    g.castle = { x: cx, y: Math.min(H - 4, canopyY + Math.max(36, strip * 0.72)), s: cs };
    addProp(g, 'castle', cx - 40 * cs, g.castle.y - 58 * cs, 80 * cs, 58 * cs);
  }
  function planPortrait(g, N, R, free) {
    const { W, H, ins, home, canopyY, pad, sling, map } = N;
    const ys = g.ys, slingBox = g.keep[0], postBox = g.keep[2];
    const yb = H - ins.bottom;
    // the beach hut between the slingshot box and the map post
    const xa = slingBox.x + slingBox.w + 14, xb = (postBox.x > xa + 120 ? postBox.x : W - ins.right) - 18;
    const span = xb - xa;
    if (span >= 96) {
      const w = clamp(span - 30, 84, 132), x = (xa + xb) / 2;
      const base = Math.round(canopyY + clamp(0.5 * (yb - canopyY), 96, 160));
      let wallH = w * 0.46, roofH = w * 0.42;
      const room = base - (canopyY + 6) - 8;
      if (wallH + roofH > room) { const k = room / (wallH + roofH); wallH *= k; roofH *= k; }
      g.hut = { x, y: base, w, wallH, roofH };
      addProp(g, 'hut', x - w / 2 - 12, base - wallH - roofH - 4, w + 24, wallH + roofH + 12);
      g.perch = { x: Math.min(x + 2, g.keep[1].x - 48), y: Math.round(base - wallH - roofH + 4) };
      g.castle = { x: x - w * 0.2, y: Math.min(yb - 8, base + 74), s: 0.72 };
      addProp(g, 'castle', g.castle.x - 30, g.castle.y - 44, 60, 44);
    } else {
      g.perch = { x: sling.lx, y: sling.ly - 6 };
    }
    addProp(g, 'perch', g.perch.x - 45, g.perch.y - 80, 90, 80, { live: true });
    // the palm at the right screen edge, leaning in; crown low, under the map box
    const bx = W - ins.right - 22, by = Math.min(yb - 30, canopyY + 160);
    const top = Math.max(canopyY + 26, g.keep[1].y + g.keep[1].h + 34);
    if (by - top > 60) addPalm(g, bx, by, by - top, -24, 0.86, -1);
    // the upturned rowboat front-right (right of the hut), else front-centre
    const bw = 92, bh = 30, by2 = Math.min(yb - 8, canopyY + clamp(0.5 * (yb - canopyY), 96, 160) + 50);
    let bx2 = g.hut ? g.hut.x + g.hut.w / 2 + 14 : slingBox.x + slingBox.w + 20;
    if (bx2 + bw > W - ins.right - 50) bx2 = W - ins.right - 50 - bw;
    const bb = { x: bx2 - 4, y: by2 - bh - 4, w: bw + 30, h: bh + 6 };
    if (free(bb, 4) && !(g.hut && hit(bb, g.props[0], 0))) { g.boat = { x: bx2, y: by2, w: bw, h: bh }; addProp(g, 'boat', bb.x, bb.y, bb.w, bb.h); }
  }

  /* ---------------------------------------------------------------- drawing helpers */
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function sandPath(ctx, g) {
    const N = g.N, S = g.shore;
    ctx.beginPath(); ctx.moveTo(-8, N.H + 8); ctx.lineTo(S[0][0], S[0][1]);
    for (const p of S) ctx.lineTo(p[0], p[1]);
    ctx.lineTo(N.W + 8, N.H + 8); ctx.closePath();
  }
  function shorePath(ctx, g, off) {
    const S = g.shore; ctx.beginPath(); ctx.moveTo(S[0][0], S[0][1] + (off || 0)); for (const p of S) ctx.lineTo(p[0], p[1] + (off || 0));
  }
  /** stroke a polyline (points [x, y, …]) in chunks of n points, each chunk with width wf(point in its middle) */
  function chunkStroke(ctx, pts, n, wf) {
    for (let i = 0; i < pts.length - 1; i += n) {
      const j = Math.min(pts.length - 1, i + n), mid = pts[(i + j) >> 1];
      ctx.lineWidth = wf(mid); ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]);
      for (let k = i + 1; k <= j; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.stroke();
    }
  }
  /** a palm frond: a tapered serrated blade along a drooping curve */
  function frond(ctx, x, y, ang, len, droop, wid, C) {
    const n = 14, c = Math.cos(ang), s = Math.sin(ang);
    const pt = t => [x + c * len * t, y + s * len * t + droop * t * t];
    const L = [], Rr = [], sp = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = pt(t), q = pt(Math.min(1, t + 0.02)), p0 = pt(Math.max(0, t - 0.02));
      const dx = q[0] - p0[0], dy = q[1] - p0[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
      let w = wid * Math.pow(Math.sin(Math.PI * Math.min(t * 1.12, 1)), 0.6) * (1 - 0.3 * t);
      const notch = i % 2 && i > 1 && i < n ? 0.58 : 1;
      L.push([p[0] + nx * w * notch, p[1] + ny * w * notch]); Rr.push([p[0] - nx * w, p[1] - ny * w]); sp.push(p);
    }
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); for (const p of L) ctx.lineTo(p[0], p[1]); for (let i = n; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]); ctx.closePath();
    ctx.fillStyle = C.frond; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = C.frondOl; ctx.lineJoin = 'round'; ctx.stroke();
    // the lower half a step darker
    ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1]); for (const p of sp) ctx.lineTo(p[0], p[1]); for (let i = n; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]); ctx.closePath();
    ctx.fillStyle = C.frondSh; ctx.fill();
    ctx.strokeStyle = C.frondHi; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sp[1][0], sp[1][1]); for (let i = 2; i < n; i++) ctx.lineTo(sp[i][0], sp[i][1]); ctx.stroke();
  }
  const FRONDS = [[-2.95, 64, 30], [-2.45, 70, 16], [-1.95, 50, 4], [-1.25, 50, 4], [-0.7, 70, 16], [-0.2, 64, 30], [0.25, 46, 22], [-3.4, 46, 22]];
  function palmColors(mi) { const o = {}; for (const k of Object.keys(PALM)) o[k] = grade(PALM[k], mi); return o; }
  function palmTrunk(ctx, P, C) {
    const { x, y, h, lean, s } = P, cx = x + lean, cy = P.cy, kx = x + lean * 0.15, ky = y - h * 0.55;
    const at = t => [(1 - t) * (1 - t) * x + 2 * (1 - t) * t * kx + t * t * cx, (1 - t) * (1 - t) * y + 2 * (1 - t) * t * ky + t * t * cy];
    const n = 16, L = [], Rr = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = at(t), q = at(Math.min(1, t + 0.03)), p0 = at(Math.max(0, t - 0.03)), dx = q[0] - p0[0], dy = q[1] - p0[1], dl = Math.hypot(dx, dy) || 1, w = (12 - 5 * t) * s; L.push([p[0] - dy / dl * w, p[1] + dx / dl * w]); Rr.push([p[0] + dy / dl * w, p[1] - dx / dl * w]); }
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); for (const p of L) ctx.lineTo(p[0], p[1]); for (let i = n; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]); ctx.closePath();
    ctx.fillStyle = C.trunk; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.trunkOl; ctx.lineJoin = 'round'; ctx.stroke();
    // ring marks + a shade side + a light stripe
    ctx.save(); ctx.clip();
    ctx.fillStyle = rgba(C.trunkSh, 0.8); ctx.beginPath(); ctx.moveTo(Rr[0][0], Rr[0][1]); for (const p of Rr) ctx.lineTo(p[0], p[1]); for (let i = n; i >= 0; i--) { const a = at(i / n); ctx.lineTo(a[0] * 0.55 + Rr[i][0] * 0.45, a[1] * 0.55 + Rr[i][1] * 0.45); } ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(C.trunkOl, 0.55); ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 1; i < n; i++) { const t = i / n, a = L[i], b = Rr[i], m = at(t); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m[0] + (b[1] - a[1]) * 0.08, m[1] + 3 * s, b[0], b[1]); }
    ctx.stroke();
    ctx.strokeStyle = rgba(C.trunkHi, 0.8); ctx.lineWidth = 2.6; ctx.beginPath();
    for (let i = 1; i < n - 1; i++) { const a = at(i / n), l = L[i], px = a[0] * 0.45 + l[0] * 0.55, py = a[1] * 0.45 + l[1] * 0.55; if (i === 1) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke(); ctx.restore();
    // a soft shadow on the sand at the foot
    ctx.fillStyle = 'rgba(120,96,60,0.18)'; ctx.beginPath(); ctx.ellipse(x + 10 * s, y + 3, 26 * s, 6 * s, 0, 0, TAU); ctx.fill();
  }
  function palmCrown(ctx, P, C, sway, wind, t) {
    const s = P.s, cx = P.cx, cy = P.cy, side = P.side;
    const base = wind * 0.1 * side;
    FRONDS.forEach(([a0, len, dr], i) => {
      const aa = (side > 0 ? a0 : -Math.PI - a0) + base + sway * (0.05 * Math.sin(t * 1.3 + P.ph + i * 0.8) + 0.02 * Math.sin(t * 2.9 + i)) + wind * 0.05 * Math.sin(t * 3.1 + i);
      frond(ctx, cx, cy, aa, len * s, dr * s * (1 + 0.15 * wind), 13 * s, C);
    });
    // coconuts
    for (const [dx, dy] of [[-6, 7], [6, 8], [0, 12]]) { ctx.fillStyle = C.nut; ctx.strokeStyle = C.nutOl; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, 6 * s, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,240,220,0.45)'; ctx.beginPath(); ctx.arc(cx - 8 * s, cy + 5 * s, 2 * s, 0, TAU); ctx.fill();
  }
  function tuft(ctx, x, y, s, mi) {
    const c = grade(GRASS.c, mi), cs = grade(GRASS.s, mi), ol = grade(GRASS.ol, mi);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [a, l, w, k] of [[-2.3, 18, 4, 1], [-1.9, 24, 4.5, 0], [-1.55, 27, 5, 1], [-1.2, 23, 4.5, 0], [-0.85, 17, 4, 1]]) {
      const ex = x + Math.cos(a) * l * s, ey = y + Math.sin(a) * l * s, mx = x + Math.cos(a) * l * s * 0.5 + (a < -1.55 ? -2 : 2) * s, my = y + Math.sin(a) * l * s * 0.5;
      ctx.beginPath(); ctx.moveTo(x - w * s * 0.5, y); ctx.quadraticCurveTo(mx - w * s * 0.4, my, ex, ey); ctx.quadraticCurveTo(mx + w * s * 0.4, my, x + w * s * 0.5, y); ctx.closePath();
      ctx.fillStyle = k ? c : cs; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  function shell(ctx, sh, mi) {
    const c = grade(SHELLS[sh.k], mi), ol = grade('#BFA38A', mi), s = sh.s;
    ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(sh.a); ctx.scale(s, s);
    ctx.fillStyle = c; ctx.strokeStyle = ol; ctx.lineWidth = 1.2;
    if (sh.spiral) { ctx.beginPath(); ctx.ellipse(0, 0, 5, 3.6, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(-0.8, -0.2, 2.1, 0.5, 5.2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-5, 1); ctx.quadraticCurveTo(-5, -5, 0, -5); ctx.quadraticCurveTo(5, -5, 5, 1); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-2.5, -4); ctx.moveTo(0, 4); ctx.lineTo(0, -5); ctx.moveTo(0, 4); ctx.lineTo(2.5, -4); ctx.stroke(); }
    ctx.restore();
  }
  function hut(ctx, h, mi) {
    const { x, y, w, wallH, roofH } = h, x0 = x - w / 2, yw = y - wallH;
    const C = {}; for (const k of Object.keys(HUT)) C[k] = grade(HUT[k], mi);
    // shadow + short stilts
    ctx.fillStyle = 'rgba(120,96,60,0.2)'; ctx.beginPath(); ctx.ellipse(x + 8, y + 6, w * 0.62, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = C.post; ctx.strokeStyle = C.ol; ctx.lineWidth = 2.5;
    for (const px of [x0 + 8, x0 + w - 14]) { rr(ctx, px, y - 4, 7, 12, 2.5); ctx.fill(); ctx.stroke(); }
    // floor plank
    ctx.fillStyle = C.wallSh; rr(ctx, x0 - 6, y - 6, w + 12, 8, 3); ctx.fill(); ctx.stroke();
    // woven straw walls
    ctx.fillStyle = C.wall; rr(ctx, x0, yw, w, wallH - 4, 5); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); rr(ctx, x0, yw, w, wallH - 4, 5); ctx.clip();
    ctx.fillStyle = C.wallSh; ctx.fillRect(x + w * 0.2, yw, w * 0.32, wallH); ctx.fillRect(x0, yw, w, wallH * 0.16);
    ctx.strokeStyle = rgba(C.ol, 0.3); ctx.lineWidth = 1.5; ctx.beginPath();
    for (let yy = yw + 8; yy < y - 4; yy += 7) { ctx.moveTo(x0, yy); ctx.lineTo(x0 + w, yy); }
    ctx.stroke(); ctx.restore();
    // door (dark arch with a cream curtain tied back) + a round window
    const dw = w * 0.28, dh = (wallH - 4) * 0.78, dx = x - dw / 2 - w * 0.12, dy = y - 4 - dh;
    ctx.fillStyle = C.door; ctx.strokeStyle = C.ol; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(dx, y - 4); ctx.lineTo(dx, dy + dw / 2); ctx.arc(dx + dw / 2, dy + dw / 2, dw / 2, Math.PI, 0); ctx.lineTo(dx + dw, y - 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.curtain; ctx.beginPath(); ctx.moveTo(dx + 2, dy + dw * 0.3); ctx.quadraticCurveTo(dx + dw * 0.35, dy + dh * 0.45, dx + 3, y - 6); ctx.lineTo(dx + 2, y - 6); ctx.closePath(); ctx.fill();
    const wr = Math.min(w * 0.1, wallH * 0.2), wx = x + w * 0.24, wy = yw + wallH * 0.42;
    ctx.fillStyle = C.post; ctx.beginPath(); ctx.arc(wx, wy, wr + 3.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = grade('#BFD3D2', mi); ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(wx - wr * 0.35, wy - wr * 0.4, wr * 0.3, wr * 0.16, -0.6, 0, TAU); ctx.fill();
    // straw roof: a rounded cone with a fringe
    const ov = 14, rx0 = x0 - ov, rx1 = x0 + w + ov, ry = yw + 6, top = y - wallH - roofH;
    const shape = () => { ctx.beginPath(); ctx.moveTo(rx0, ry); ctx.quadraticCurveTo(x - w * 0.3, top + roofH * 0.15, x, top); ctx.quadraticCurveTo(x + w * 0.3, top + roofH * 0.15, rx1, ry); ctx.closePath(); };
    shape(); ctx.fillStyle = C.roof; ctx.fill(); ctx.strokeStyle = C.roofOl; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); shape(); ctx.clip();
    ctx.globalAlpha = 0.55; ctx.fillStyle = C.roofSh; ctx.beginPath(); ctx.moveTo(x + 2, top - 4); ctx.lineTo(rx1 + 4, ry + 4); ctx.lineTo(x + w * 0.12, ry + 4); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = rgba(C.roofOl, 0.45); ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = -6; i <= 6; i++) { ctx.moveTo(x, top); ctx.lineTo(x + i * (rx1 - rx0) / 12, ry + 4); }
    ctx.stroke(); ctx.restore();
    // fringe
    const nT = Math.max(7, Math.round((rx1 - rx0) / 9));
    ctx.strokeStyle = C.roofOl; ctx.lineWidth = 1.5;
    for (let i = 0; i < nT; i++) { const lx = rx0 + (i + 0.5) / nT * (rx1 - rx0); ctx.fillStyle = i % 2 ? C.roofSh : C.roof; ctx.beginPath(); ctx.moveTo(lx - 5, ry - 2); ctx.lineTo(lx, ry + 8 + (i % 3) * 2); ctx.lineTo(lx + 5, ry - 2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.strokeStyle = rgba(C.roofHi, 0.9); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 6, top + 8); ctx.quadraticCurveTo(x - w * 0.26, top + roofH * 0.35, rx0 + 14, ry - 6); ctx.stroke();
    // a little topknot
    ctx.fillStyle = C.roofSh; ctx.strokeStyle = C.roofOl; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, top + 1, 5, 4, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  function boat(ctx, b, mi) {
    // an upturned toy rowboat resting on the sand (keel up), a cream stripe, an oar leaning on it
    const C = {}; for (const k of Object.keys(BOAT)) C[k] = grade(BOAT[k], mi);
    const { x, y, w, h } = b;
    ctx.fillStyle = 'rgba(120,96,60,0.2)'; ctx.beginPath(); ctx.ellipse(x + w / 2 + 6, y + 2, w * 0.58, 7, 0, 0, TAU); ctx.fill();
    // oar behind
    ctx.save(); ctx.translate(x + w + 6, y); ctx.rotate(-0.95);
    ctx.fillStyle = C.oar; ctx.strokeStyle = C.ol; ctx.lineWidth = 2.2; rr(ctx, -2.5, -4, 5, 52, 2.5); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 52, 7, 13, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
    const hull = () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4, y - h * 0.9, x + w * 0.32, y - h); ctx.lineTo(x + w * 0.78, y - h); ctx.quadraticCurveTo(x + w + 4, y - h * 0.9, x + w, y); ctx.closePath(); };
    hull(); ctx.fillStyle = C.hull; ctx.fill(); ctx.strokeStyle = C.ol; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.save(); hull(); ctx.clip();
    ctx.fillStyle = C.hullSh; ctx.fillRect(x, y - h * 0.38, w, h);
    ctx.fillStyle = C.stripe; ctx.fillRect(x - 2, y - h * 0.62, w + 4, h * 0.16);
    ctx.strokeStyle = rgba(C.ol, 0.4); ctx.lineWidth = 1.4; ctx.beginPath(); for (const k of [0.2, 0.8]) { ctx.moveTo(x, y - h * k); ctx.lineTo(x + w, y - h * k); } ctx.stroke();
    ctx.restore();
    ctx.fillStyle = C.keel; rr(ctx, x + w * 0.26, y - h - 4, w * 0.56, 6, 3); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,245,225,0.6)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + w * 0.12, y - h * 0.7); ctx.quadraticCurveTo(x + w * 0.2, y - h * 0.92, x + w * 0.36, y - h * 0.94); ctx.stroke();
  }
  function castle(ctx, c, mi) {
    const s = c.s, x = c.x, y = c.y;
    const col = grade('#E3CA98', mi), sh = grade('#CDB27E', mi), ol = grade(SAND.ol, mi);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(120,96,60,0.18)'; ctx.beginPath(); ctx.ellipse(6, 2, 50, 7, 0, 0, TAU); ctx.fill();
    const tower = (tx, w, h) => {
      ctx.beginPath(); ctx.moveTo(tx - w / 2, 0); ctx.lineTo(tx - w / 2 + 2, -h); for (let i = 0; i < 3; i++) { const a = tx - w / 2 + 2 + i * (w - 4) / 3, b = a + (w - 4) / 6; ctx.lineTo(a, -h - 7); ctx.lineTo(b, -h - 7); ctx.lineTo(b, -h); } ctx.lineTo(tx + w / 2 - 2, -h - 7); ctx.lineTo(tx + w / 2 - 2, -h); ctx.lineTo(tx + w / 2, 0); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.fillStyle = sh; ctx.fillRect(tx + w * 0.12, -h + 2, w * 0.3, h - 3);
    };
    ctx.fillStyle = sh; ctx.strokeStyle = ol; ctx.lineWidth = 2.4; rr(ctx, -30, -20, 60, 20, 3); ctx.fill(); ctx.stroke();
    tower(-22, 22, 34); tower(22, 22, 30); tower(0, 26, 46);
    ctx.fillStyle = grade('#8E7452', mi); ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-5, -10); ctx.arc(0, -10, 5, Math.PI, 0); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();
    // a tiny shell on top
    ctx.fillStyle = grade(SHELLS[1], mi); ctx.strokeStyle = grade('#BFA38A', mi); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(-5, -54); ctx.quadraticCurveTo(-5, -60, 0, -60); ctx.quadraticCurveTo(5, -60, 5, -54); ctx.closePath(); ctx.fill(); ctx.stroke();
    // sand speckles
    ctx.fillStyle = rgba(ol, 0.35); for (const [dx, dy] of [[-24, -12], [-18, -26], [4, -30], [-4, -18], [20, -14], [24, -24], [10, -8]]) { ctx.beginPath(); ctx.arc(dx, dy, 1.2, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- the static beach */
  function sandColors(mi) { const o = {}; for (const k of Object.keys(SAND)) o[k] = grade(SAND[k], mi); return o; }
  function drawStatic(ctx, L, mi) {
    const g = plan(L), N = g.N, C = sandColors(mi), H = N.H, W = N.W;
    // 1 sand: a vertical gradient (wetter near the shore, lighter towards the viewer)
    const gr = ctx.createLinearGradient(0, g.minShore, 0, H);
    gr.addColorStop(0, C.dune); gr.addColorStop(clamp((N.canopyY - g.minShore) / Math.max(1, H - g.minShore), 0, 1), C.dry); gr.addColorStop(1, C.lo);
    sandPath(ctx, g); ctx.fillStyle = gr; ctx.fill();
    ctx.save(); sandPath(ctx, g); ctx.clip();
    // wet sand band along the shore (wider near the viewer)
    for (const [k, a] of [[1, 0.5], [0.55, 0.6]]) {
      ctx.strokeStyle = rgba(C.wet, a); ctx.lineJoin = 'round';
      chunkStroke(ctx, g.shore, 6, q => 2 * (6 + 20 * g.pf(q[1])) * k);
    }
    // landscape dune: a darker sea-facing face and a soft light crest
    if (!N.portrait) {
      ctx.strokeStyle = rgba(C.dk, 0.55); ctx.lineWidth = 14; ctx.lineCap = 'round'; shorePath(ctx, g, 16); ctx.stroke();
      ctx.strokeStyle = rgba(C.hi, 0.3); ctx.lineWidth = 12; ctx.beginPath();
      let first = true; for (const p of g.shore) { if (p[0] > N.home.x1 - 40) break; if (first) { ctx.moveTo(p[0], p[1] + 52); first = false; } else ctx.lineTo(p[0], p[1] + 52); } ctx.stroke();
    }
    // a lighter band low on the screen (sun on the sand), sand ripples, speckles
    const R = rng(0x5A9D ^ W);
    ctx.strokeStyle = rgba(C.dk, 0.35); ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < Math.round(W / 70); i++) { const x = R() * W, y = g.ys(x) + 34 + R() * (H - g.ys(x) - 40), l = 14 + R() * 22; if (y > H - 4) continue; ctx.moveTo(x - l / 2, y); ctx.quadraticCurveTo(x, y - 3, x + l / 2, y); }
    ctx.stroke();
    ctx.fillStyle = rgba(C.speck, 0.6);
    for (let i = 0; i < Math.round(W * (H - N.canopyY + 80) / 900); i++) { const x = R() * W, y = g.ys(x) + 10 + R() * (H - g.ys(x)); ctx.beginPath(); ctx.arc(x, y, 0.8 + R() * 1.2, 0, TAU); ctx.fill(); }
    ctx.fillStyle = rgba(C.hi, 0.7);
    for (let i = 0; i < Math.round(W / 30); i++) { const x = R() * W, y = g.ys(x) + 14 + R() * (H - g.ys(x)); ctx.beginPath(); ctx.arc(x, y, 1 + R(), 0, TAU); ctx.fill(); }
    // rain: puddles reflecting the grey sky
    if (mi === 2) for (const p of g.puddles) {
      ctx.fillStyle = 'rgba(150,166,180,0.55)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(232,238,242,0.7)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(p.x - p.rx * 0.2, p.y - p.ry * 0.2, p.rx * 0.5, p.ry * 0.4, 0, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
    }
    ctx.restore();
    // 2 details + props (back to front by y)
    for (const p of g.pebbles) { ctx.fillStyle = grade(PEBBLE[p.k], mi); ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.7, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(p.x - p.r * 0.3, p.y - p.r * 0.25, p.r * 0.35, p.r * 0.2, 0, 0, TAU); ctx.fill(); }
    for (const s of g.shells) shell(ctx, s, mi);
    const items = [];
    for (const t of g.tufts) items.push([t.y, () => tuft(ctx, t.x, t.y, t.s, mi)]);
    const PC = palmColors(mi);
    for (const P of g.palms) items.push([P.y, () => palmTrunk(ctx, P, PC)]);
    if (g.hut) items.push([g.hut.y, () => hut(ctx, g.hut, mi)]);
    if (g.boat) items.push([g.boat.y, () => boat(ctx, g.boat, mi)]);
    if (g.castle) items.push([g.castle.y, () => castle(ctx, g.castle, mi)]);
    items.sort((a, b) => a[0] - b[0]).forEach(it => it[1]());
  }

  /* ---------------------------------------------------------------- cache */
  function makeCanvas(w, h) {
    const A = CR.Assets;
    if (A && A.makeCanvas) return A.makeCanvas(w, h);
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c;
  }
  let CACHE = new Map();
  function bitmap(L, mi, dpr) {
    const g = plan(L), key = g.key + '#' + mi + '@' + dpr.toFixed(3);
    let e = CACHE.get(key);
    if (e) return e;
    const p = g.piece;
    const cv = makeCanvas(Math.max(1, Math.round(p.w * dpr)), Math.max(1, Math.round(p.h * dpr)));
    if (!cv || !cv.getContext) return null;
    const x = cv.getContext('2d'); if (!x) return null;
    x.setTransform(dpr, 0, 0, dpr, -p.x * dpr, -p.y * dpr);
    drawStatic(x, L, mi);
    e = { cv, p };
    if (CACHE.size >= 8) CACHE.delete(CACHE.keys().next().value);
    CACHE.set(key, e);
    return e;
  }

  /* ---------------------------------------------------------------- drawSea */
  function drawSea(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W || !layout.H) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, g = plan(layout), N = g.N, S = SEA[mi];
    const wind = opt.wind != null ? clamp(opt.wind, 0, 1) : (mi === 1 ? 0.6 : 0.15), rain = opt.rain != null ? clamp(opt.rain, 0, 1) : (mi === 2 ? 1 : 0);
    const q = opt.quality == null ? 1 : opt.quality, W = N.W, hz = N.horizonY, cy = N.canopyY;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    ctx.beginPath(); ctx.rect(0, hz, W, Math.max(0, N.H - hz)); ctx.clip();
    if (opt.fill) { const gr = ctx.createLinearGradient(0, hz, 0, cy); gr.addColorStop(0, S.far); gr.addColorStop(1, S.near); ctx.fillStyle = gr; ctx.fillRect(0, hz, W, N.H - hz); }
    // shallows along the shore: a lighter turquoise glow (the beach covers its lower half)
    const sh = mix(S.near, mi === 2 ? '#C9D6D6' : '#E4F5EC', 0.4);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [k, a] of [[1, 0.22], [0.55, 0.3]]) {
      ctx.strokeStyle = rgba(sh, a);
      chunkStroke(ctx, g.shore, 10, q => 2 * (10 + 34 * g.pf(q[1])) * k);
    }
    // wave dashes, drifting slowly (faster + more curl with wind)
    const light = mi === 2 ? '#DCE4E6' : '#FFFFFF', dark = mix(S.far, '#2E5E6A', 0.4);
    const rows = q < 0.5 ? g.rows.filter((r, i) => i % 2 === 0) : g.rows;
    const span = W + 240;
    for (const row of rows) {
      const y = row.y, p = row.p, th = 1.4 + 2.6 * p, cr = (2 + 3 * wind) * (0.5 + p);
      const drift = t * row.sp * (1 + 1.5 * wind);
      ctx.lineWidth = th * 0.8; ctx.strokeStyle = rgba(dark, 0.12); ctx.beginPath();
      for (const d of row.dashes) { const x = ((d.x + drift) % span + span) % span - 120, b = 1.5 * Math.sin(t * 1.1 + d.ph); ctx.moveTo(x - d.l * 0.4, y + th * 1.7 + b); ctx.quadraticCurveTo(x, y + th * 1.7 + cr * 0.6 + b, x + d.l * 0.4, y + th * 1.7 + b); }
      ctx.stroke();
      ctx.lineWidth = th; ctx.strokeStyle = rgba(light, (0.3 + 0.2 * p) * (mi === 2 ? 0.7 : 1)); ctx.beginPath();
      for (const d of row.dashes) { const x = ((d.x + drift) % span + span) % span - 120, b = 1.5 * Math.sin(t * 1.1 + d.ph), l = d.l * (0.85 + 0.15 * Math.sin(t * 0.9 + d.ph)); ctx.moveTo(x - l / 2, y + b); ctx.quadraticCurveTo(x, y - cr + b, x + l / 2, y + b); }
      ctx.stroke();
      // breezy: whitecaps pop up on some dashes
      if (wind > 0.35) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (const d of row.dashes) { const k = Math.sin(t * 0.8 + d.ph * 3); if (k < 0.55) continue; const x = ((d.x + drift) % span + span) % span - 120, s = (0.5 + p) * (k - 0.55) * 2.6 * wind; ctx.beginPath(); ctx.moveTo(x - 8 * s, y); ctx.quadraticCurveTo(x - 1 * s, y - 7 * s, x + 7 * s, y - 3 * s); ctx.quadraticCurveTo(x + 2 * s, y - 1 * s, x + 1 * s, y + 1 * s); ctx.closePath(); ctx.fill(); }
      }
    }
    // sun glints (twinkling 4-point sparkles under the sun, denser near the horizon)
    if (mi !== 2 && q >= 0.5) {
      const sx = opt.sunX != null ? opt.sunX : 0.72 * W, n = mi === 1 ? 14 : 22, H2 = cy - hz;
      ctx.fillStyle = mi === 3 ? '#FFF6E6' : '#FFFDF2';
      for (let i = 0; i < n; i++) {
        const G = g.glints[i], k = Math.sin(t * G.sp + G.ph); if (k < 0.2) continue;
        const a = (k - 0.2) / 0.8, y = hz + 10 + G.v * H2 * 0.75, x = sx + G.u * (60 + 180 * G.v), r = G.r * (0.6 + 0.8 * G.v) * a;
        ctx.globalAlpha = (opt.alpha != null ? clamp(opt.alpha, 0, 1) : 1) * a * 0.9;
        ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x + r * 0.15, y - r * 0.15, x + r * 1.4, y); ctx.quadraticCurveTo(x + r * 0.15, y + r * 0.15, x, y + r); ctx.quadraticCurveTo(x - r * 0.15, y + r * 0.15, x - r * 1.4, y); ctx.quadraticCurveTo(x - r * 0.15, y - r * 0.15, x, y - r); ctx.fill();
      }
      ctx.globalAlpha = opt.alpha != null ? clamp(opt.alpha, 0, 1) : 1;
    }
    // rain rings
    if (rain > 0.02) {
      const n = Math.round(22 * rain * (q < 0.5 ? 0.5 : 1)), per = 1.3;
      ctx.strokeStyle = 'rgba(236,242,244,1)'; ctx.lineWidth = 1.4;
      const a0 = ctx.globalAlpha;
      for (let i = 0; i < n; i++) {
        const ph = hash(i, 7) * per, c = Math.floor((t + ph) / per), k = ((t + ph) / per) - c;
        const x = hash(i, c * 3 + 1) * W, y = hz + 14 + Math.pow(hash(i, c * 3 + 2), 0.7) * (cy - hz - 20), p = g.pf(y), r = (3 + 16 * k) * (0.4 + p);
        ctx.globalAlpha = a0 * (1 - k) * 0.7;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.35, 0, 0, TAU); ctx.stroke();
        if (k < 0.5) { ctx.beginPath(); ctx.ellipse(x, y, r * 0.45, r * 0.16, 0, 0, TAU); ctx.stroke(); }
      }
      ctx.globalAlpha = a0;
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- drawCanopy (the beach) */
  function drawCanopy(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W || !layout.H) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, dpr = opt.dpr || 1, g = plan(layout), N = g.N;
    const wind = opt.wind != null ? clamp(opt.wind, 0, 1) : (mi === 1 ? 0.6 : 0.15);
    const q = opt.quality == null ? 1 : opt.quality, live = q >= 0.5 ? 1 : 0;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    const bm = bitmap(layout, mi, dpr);
    if (bm) ctx.drawImage(bm.cv, bm.p.x, bm.p.y, bm.p.w, bm.p.h);
    else drawStatic(ctx, layout, mi);
    // lapping water: a thin sheet of water washes up the wet sand and back, a foam edge on it (two waves, out of phase)
    const S = SEA[mi], sheet = mix(S.near, '#EAF6F0', 0.3), foam = mi === 2 ? '#EEF2F2' : '#FFFFFF', sh = g.shore;
    const waves = live ? [[0, 1], [2.6, 0.6]] : [[1.2, 1]];
    for (const [ph, k] of waves) {
      const off = [];
      for (let i = 0; i < sh.length; i++) {
        const p = sh[i], pf = g.pf(p[1]), a = (0.5 + 0.5 * Math.sin(t * 0.85 * live + ph - p[2] * 0.004)) * (3 + 13 * pf) * k + 2 * pf;
        const pp = sh[Math.max(0, i - 1)], pn = sh[Math.min(sh.length - 1, i + 1)], dx = pn[0] - pp[0], dy = pn[1] - pp[1], dl = Math.hypot(dx, dy) || 1;
        const wob = 1.2 * pf * Math.sin(p[2] * 0.08 + t * 1.6 * live + ph);
        off.push([p[0] - dy / dl * (a + wob), p[1] + dx / dl * (a + wob), pf]);
      }
      ctx.beginPath(); ctx.moveTo(sh[0][0], sh[0][1]); for (const p of sh) ctx.lineTo(p[0], p[1]); for (let i = off.length - 1; i >= 0; i--) ctx.lineTo(off[i][0], off[i][1]); ctx.closePath();
      ctx.fillStyle = rgba(sheet, 0.5 * k); ctx.fill();
      ctx.strokeStyle = rgba(foam, 0.92 * k); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      chunkStroke(ctx, off, 8, q => 1.4 + 3 * q[2]);
      // foam bubbles along the edge
      ctx.fillStyle = rgba(foam, 0.8 * k);
      ctx.beginPath(); for (let i = 2; i < off.length; i += 5) { const p = off[i], r = (1 + 2.2 * p[2]) * (0.6 + 0.4 * Math.sin(i * 1.7 + t * live)), x = p[0] + 3 * Math.sin(i), y = p[1] - 2 * p[2]; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } ctx.fill();
    }
    // the shoreline itself: a fine foam line
    ctx.strokeStyle = rgba(foam, 0.6); ctx.lineWidth = 1.6; shorePath(ctx, g, 0); ctx.stroke();
    // palms' crowns (sway)
    const PC = palmColors(mi);
    for (const P of g.palms) palmCrown(ctx, P, PC, live, wind, t);
    ctx.restore();
  }

  /* ---------------------------------------------------------------- corner fronds (drawLianas) */
  function lianaPlan(layout) {
    const N = norm(layout), { W, ins, play, portrait } = N;
    const lim = play.y0 - 8, k = portrait ? 1.1 : 1;
    const corner = (x, y, dir) => ({ x, y, dir, fronds: [[0.32, 150 * k, 26], [0.75, 128 * k, 18], [1.12, 100 * k, 10]].map(([a, l, dr]) => {
      // shorten so the tip stays above lim
      const ang = dir > 0 ? a : Math.PI - a, yt = y + Math.sin(ang) * l + dr;
      const L = yt > lim ? Math.max(40, (lim - y - dr) / Math.max(0.2, Math.sin(ang))) : l;
      return [ang, L, dr];
    }) });
    return [corner(-16 + ins.left * 0.3, -18, 1), corner(W + 16 - ins.right * 0.3, -18, -1)];
  }
  function drawLianas(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, wind = opt.wind != null ? clamp(opt.wind, 0, 1) : (mi === 1 ? 0.6 : 0.15);
    const C = palmColors(mi);
    C.frond = mix(C.frond, C.frondSh, 0.3);
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    for (const c of lianaPlan(layout)) {
      c.fronds.forEach(([a, l, dr], i) => {
        const sw = c.dir * (0.04 * Math.sin(t * 1.1 + i * 1.3 + c.dir) + wind * (0.06 + 0.04 * Math.sin(t * 2.7 + i)));
        frond(ctx, c.x, c.y, a + sw, l, dr, 17, C);
      });
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- public */
  function homeProps(layout) { if (!layout || !layout.W) return []; return plan(layout).props.map(p => { const o = Object.assign({}, p); delete o.live; return o; }); }
  function keepBoxes(layout) { if (!layout || !layout.W) return []; return plan(layout).keep.map(k => Object.assign({}, k)); }
  function toucanPerch(layout) { if (!layout || !layout.W) return null; const p = plan(layout).perch; return { x: p.x, y: p.y }; }
  function gibbonLiana(layout) {
    if (!layout || !layout.W) return null;
    const N = norm(layout), sea = N.sea, hz = N.horizonY;
    const y = Math.round(hz + clamp(0.16 * (N.canopyY - hz), 30, 70));
    const x0 = Math.round(sea.x0 + 60), x1 = Math.round(sea.x1 - 60);
    return { x0, x1, y, y0: y, y1: y, sag: 0 };
  }
  function yAt(layout, x) { const l = gibbonLiana(layout); return l ? l.y : 0; }
  function shoreY(layout, x) { if (!layout || !layout.W) return 0; return plan(layout).ys(x); }

  CR.CanopyArt = {
    drawSea, drawCanopy, drawLianas, homeProps, keepBoxes, gibbonLiana, yAt, toucanPerch, shoreY, sandY: shoreY,
    COLORS: MOODS.reduce((o, m, i) => (o[m] = { sea: SEA[i], sand: sandColors(i) }, o), {}), MOODS,
    _plan: plan, _norm: norm,
    _reset() { PLANS = new Map(); CACHE = new Map(); },
  };
})(typeof window !== 'undefined' ? (window.CR = window.CR || {}) : (globalThis.CR = globalThis.CR || {}));
