/* BJ.CanopyArt (Bobo's Jungle Rocket) — the near jungle canopy along the bottom + Bobo's treehouse, pure canvas code
 * (DESIGN §2, §3, §4.4). Replaces the camp's BJ.MeadowArt.
 *
 *   BJ.CanopyArt.drawCanopy(ctx, layout, mood, opt)  the treetop foreground: rows of lumpy leaf crowns whose tops sit around
 *       layout.canopyY (−24 … +30, seeded) filling to the screen bottom, a few bromeliads and pale blossoms, AND the treehouse in
 *       layout.home: a big trunk (landscape: at the left screen edge; portrait: at the right edge, the vine tree), the branch the
 *       garland vine hangs from at (vine.x, vine.y0), the plank launch platform under layout.pad (layout.platform) on a support
 *       branch, a rope ladder dangling from it, a little woven hut with a leaf-thatch roof on its own deck (landscape: up in the
 *       tree above the rocket, with a ladder down to the platform when there is room; portrait: right of the platform, joined by a
 *       little rope bridge), a leafy crown behind the hut. The hut, ladders, bridge and perch never enter the pad keep box (pad.x ±
 *       90, from the platform up to pad.y − rocketH − 30) nor the vine box (vine ± 36 px, slots + lanterns + 12).
 *       opt = { t (s), night 0..1 (default 1 at mood 3, else 0: the hut window + door glow warm), quality (< 0.5: no leaf sway),
 *       alpha (mood crossfade: draw the old mood, then the new one with alpha = mix), dpr (device px per logical px, default 1),
 *       noPlatform (true: skip the planks of the launch platform — when render draws BJ.IsleArt.drawPlatform instead) }.
 *       The static part is cached per (layout geometry, mood, dpr, noPlatform) as two offscreen bitmaps (the canopy band and the
 *       tree above it; ≤ 6 entries kept, so a crossfade keeps both moods); a frame draws the bitmaps + 4–6 big swaying leaves in
 *       front + the night window glow.
 *   BJ.CanopyArt.drawLianas(ctx, layout, mood, opt)  2–3 decorative lianas at the top edges (behind the isles, never in the sky
 *       centre): the long gibbon liana (= gibbonLiana(layout)) across the top band and 1–2 short strands hanging down at the screen
 *       edges; gentle sway. opt = { t, alpha }.
 *   BJ.CanopyArt.homeProps(layout) → [{kind, x, y, w, h, behind?}]  the placed treehouse parts (boxes, logical px). Kinds: hut
 *       (walls + roof), deck, ladder (from the platform), hutLadder, bridge, perch (the toucan's box above its perch), platform,
 *       trunk, branch (behind: true — drawn behind the vine/lanterns and the rocket; they may touch the keep boxes).
 *   BJ.CanopyArt.keepBoxes(layout) → [{n:'pad'|'vine', x, y, w, h}]  the boxes the props stay out of.
 *   BJ.CanopyArt.gibbonLiana(layout) → {x0, x1, y0, y1, sag, y}  the top liana the gibbon swings along: a quadratic sag from
 *       (x0, y0) to (x1, y1) whose middle hangs `sag` px lower; y = the middle's y. yAt(L, x) gives the liana's y at x.
 *   BJ.CanopyArt.toucanPerch(layout) → {x, y}  where the toucan's feet go (landscape: the hut's roof ridge; portrait: the right end
 *       of the hut deck), clear of the vine lanterns and the pad box.
 *   BJ.CanopyArt.COLORS (per mood), MOODS, _reset().
 * mood: 'morning'|'noon'|'sunset'|'night' or 0..3. Layout: world.layout (home / camp as {x0,x1,y0,y1} or {x,y,w,h}; canopyY,
 * pad, platform, vine, rocketH, play, ins). Missing fields fall back to the DESIGN §2 formulas. Node-safe at load (no DOM until
 * drawing; no canvas available → draws live, uncached).
 */
(function (BJ) {
  'use strict';
  const MOODS = ['morning', 'noon', 'sunset', 'night'];
  const TAU = Math.PI * 2;
  const mIndex = m => (typeof m === 'number' ? ((Math.round(m) % 4) + 4) % 4 : Math.max(0, MOODS.indexOf(m)));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const mix = (a, b, t) => '#' + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
  const rgba = (h, a) => { const c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------------------------------------------------------------- palette (DESIGN §3) */
  // canopy greens: c = DESIGN #6F9A6A / s #5E8A5E / d #4E7556 (morning a touch lighter; night #2E4A48 blue-green); hi = the
  // light-side highlight (sunset warm, night cool moonlight), ol = outline, lit = upper crowns
  const CAN = [
    { lit: '#87AE7C', c: '#729C6B', s: '#5F8B5E', d: '#4F7656', hi: '#AECB94', ol: '#3F5F48', back: '#82A77A', leaf: '#93B07A' },
    { lit: '#80A873', c: '#6F9A6A', s: '#5E8A5E', d: '#4E7556', hi: '#A6C68C', ol: '#3C5C45', back: '#7CA474', leaf: '#8EAD74' },
    { lit: '#91A276', c: '#7A9068', s: '#677D5E', d: '#556856', hi: '#C6B88C', ol: '#43524A', back: '#8C9A78', leaf: '#A2AB7A' },
    { lit: '#3E625F', c: '#2E4A48', s: '#273F40', d: '#203436', hi: '#628A8C', ol: '#172728', back: '#36524F', leaf: '#46685E' },
  ];
  // the mood wash over wood / hut colours (= tools/art_env.js GRADE, a bit lighter so the treehouse stays readable)
  const GRADE = [['#FFE2BC', 0.07], ['#FFFFFF', 0], ['#E79A84', 0.13], ['#1C2E52', 0.46]];
  const grade = (h, mi) => (GRADE[mi][1] ? mix(h, GRADE[mi][0], GRADE[mi][1]) : h);
  const WOOD = { trunk: '#7A5A44', trunkSh: '#634938', trunkOl: '#4A3426', trunkHi: '#94735A', moss: '#93A86A', mossSh: '#7A9058',
    plank: '#B8915E', plankSh: '#9C7848', plankOl: '#7A5A3A', plankHi: '#CFAB78',
    wall: '#D3B88C', wallSh: '#B89C70', wallOl: '#7A5A3A', door: '#6B4E3A', glass: '#A9BDB2',
    roof: '#7FA06C', roofSh: '#6A8A5A', roofOl: '#4E6A44', roofHi: '#9CBA86',
    rope: '#CDB78C', ropeOl: '#8C7752', liana: '#7C8F58', lianaOl: '#56663E', lianaLeaf: '#8EA86C', brom: '#8FA46A', bromSh: '#768C58', bromC: '#E2B49A' };
  const BLOSSOM = ['#F4EAD8', '#F0D6C4', '#E6DCE8'];
  const GLOW = '#FBE3A6';

  /* ---------------------------------------------------------------- layout normalisation + keep boxes (DESIGN §2) */
  const rectOf = r => (!r ? null : r.x0 != null ? { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 } : { x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.h });
  function norm(L) {
    const W = L.W, H = L.H, ins = L.ins || { top: 0, left: 0, right: 0, bottom: 0 };
    const portrait = L.portrait != null ? L.portrait : H > W, tall = L.tall != null ? L.tall : H / W > 1.6;
    const play = L.play || { x0: ins.left, y0: portrait ? ins.top + 244 : ins.top + 162, x1: W - ins.right, y1: H - ins.bottom };
    const home = rectOf(L.home || L.camp) || (portrait ? { x0: 0, x1: W, y0: H - ins.bottom - Math.round(280 * (tall ? 1.15 : 1)), y1: H } : { x0: 0, x1: ins.left + 272, y0: play.y0, y1: H });
    const canopyY = L.canopyY != null ? L.canopyY : (portrait ? home.y0 + 30 : H - ins.bottom - 70);
    const pad = L.pad || (portrait ? { x: ins.left + 170, y: H - ins.bottom - 80 } : { x: ins.left + 150, y: H - ins.bottom - 70 });
    const platform = L.platform || { x0: pad.x - 84, x1: pad.x + 84, y: pad.y };
    const v = L.vine || (portrait ? { x: W - ins.right - 60, y0: home.y0 - 4 * 56 - 70 } : { x: ins.left + 44, y0: play.y0 + 6 });
    const vine = { x: v.x, y0: v.y0, y1: v.y1 != null ? v.y1 : v.y0 + 46 + 56 * 3 + 12 };
    const rocketH = L.rocketH || 150;
    return { W, H, ins, portrait, tall, play, home, canopyY, pad, platform, vine, rocketH, bubble: L.bubble || null, hud: L.hud || null };
  }
  function keepOf(N) {
    const p = N.pad, v = N.vine;
    const vb = N.vineBox0 || { x: v.x - 24 - 12, y: v.y0 - 12, w: 48 + 24, h: 46 + 56 * 3 + 60 + 24 };
    return [{ n: 'pad', x: p.x - 90, y: p.y - N.rocketH - 30, w: 180, h: N.rocketH + 30 }, { n: 'vine', x: vb.x, y: vb.y, w: vb.w, h: vb.h }];
  }
  function geomKey(L) {
    const N = norm(L), r = v => (v == null ? '' : Math.round(v));
    return [N.W, N.H, N.ins.left, N.ins.right, N.ins.top, N.ins.bottom, N.home.x0, N.home.x1, N.home.y0, N.canopyY, N.pad.x, N.pad.y,
      N.platform.x0, N.platform.x1, N.platform.y, N.vine.x, N.vine.y0, N.rocketH, N.play.y0].map(r).join(',');
  }
  const hit = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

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
  function makePlan(N) {
    const { W, H, ins, portrait, home, canopyY, pad, platform, vine, rocketH, play } = N;
    const R = rng(0xB0B0 ^ (W * 31 + H * 17));
    const keep = keepOf(N), padBox = keep[0], vineBox = keep[1];
    const g = { N, keep, crowns: [], front: [], broms: [], blossoms: [], trunks: [], branches: [], mass: [], tufts: [], props: [] };
    // ---- canopy rows (back → front). Tops stay ≥ canopyY − 24 (the isles hover ≥ 24 px above canopyY)
    const band = H - canopyY;
    const rows = portrait ? Math.max(2, Math.min(4, Math.round(band / 90))) : 2;
    for (let k = 0; k < rows; k++) {
      const t = rows > 1 ? k / (rows - 1) : 0;
      const r0 = portrait ? 54 + 34 * t : 46 + 10 * k, step = r0 * (portrait ? 1.55 : 1.7);
      const yTop = k === 0 ? canopyY - 10 : canopyY + (portrait ? (band - 60) * t : 38);
      const list = [];
      for (let x = -r0 * 0.8 + R() * step * 0.5; x < W + r0; x += step * (0.8 + R() * 0.35)) {
        const r = r0 * (0.85 + R() * 0.3);
        let top = yTop + (k === 0 ? -14 + R() * 38 : -10 + R() * 22);
        if (k === 0) top = Math.max(top, canopyY - 24);
        list.push({ x, top, r, seed: (R() * 1e9) | 0, row: k });
      }
      g.crowns.push(list);
    }
    // bromeliads + blossoms on the back row (sky side only; never under the pad / vine)
    for (const c of g.crowns[0]) {
      const bx = c.x + (R() - 0.5) * c.r * 0.8, by = c.top + c.r * 0.35;
      const box = { x: bx - 22, y: by - 30, w: 44, h: 36 };
      if (hit(box, padBox, 10) || hit(box, vineBox, 10) || (!portrait && bx < home.x1 + 20)) continue;
      if (R() < 0.13) g.broms.push({ x: bx, y: by, s: 0.7 + R() * 0.35 });
      else if (R() < 0.6) g.blossoms.push({ x: bx, y: by + 6, k: (R() * 3) | 0 });
    }
    // ---- the treehouse
    if (!portrait) planLandscape(g, N, R, padBox, vineBox);
    else planPortrait(g, N, R, padBox, vineBox);
    // ---- the big swaying front leaves (bottom corners + a few along the sky's canopy band)
    const fl = g.front;
    if (!portrait) {
      fl.push({ x: ins.left - 6, y: H + 8, a: -0.95, len: 96, wid: 34, ph: R() * 6 });
      fl.push({ x: W - ins.right + 8, y: H + 10, a: -2.25, len: 110, wid: 38, ph: R() * 6 });
      fl.push({ x: W - ins.right + 10, y: H - 34, a: -2.8, len: 84, wid: 30, ph: R() * 6 });
    } else {
      fl.push({ x: ins.left - 8, y: H + 6, a: -0.7, len: 110, wid: 38, ph: R() * 6 });
      fl.push({ x: W - ins.right + 8, y: H + 8, a: -2.35, len: 104, wid: 36, ph: R() * 6 });
    }
    // front leaves must not reach into the pad box / onto the hut
    g.front = fl.filter(l => {
      const tx = l.x + Math.cos(l.a) * l.len, ty = l.y + Math.sin(l.a) * l.len;
      const b = { x: Math.min(l.x, tx) - l.wid * 0.5, y: Math.min(l.y, ty) - l.wid * 0.5, w: Math.abs(tx - l.x) + l.wid, h: Math.abs(ty - l.y) + l.wid };
      for (const p of g.props) if (!p.behind && p.kind !== 'ladder' && hit(b, p, 0)) return false;
      return !hit(b, padBox, 0) && !hit(b, vineBox, 0);
    });
    // ---- front crown row in portrait (in front of the trunk base), only where it leaves the treehouse parts free
    if (portrait) {
      const last = g.crowns[g.crowns.length - 1];
      g.frontCrowns = last.filter(c => {
        const b = { x: c.x - c.r * 1.25, y: c.top, w: c.r * 2.5, h: H - c.top };
        for (const p of g.props) if (!p.behind && hit(b, p, 4)) return false;
        return !hit(b, { x: platform.x0, y: platform.y - 10, w: platform.x1 - platform.x0, h: 40 }, 4) && !hit(b, padBox, 0);
      });
      g.crowns[g.crowns.length - 1] = last.filter(c => g.frontCrowns.indexOf(c) < 0);
    } else g.frontCrowns = [];
    // ---- cache pieces: the band (full width) and the tree above it
    const bandTop = Math.floor(Math.min(canopyY - 30, platform.y - 20));
    let x0 = 1e9, y0 = 1e9, x1 = -1e9;
    for (const p of g.props) if (p.y < bandTop) { x0 = Math.min(x0, p.x - 24); y0 = Math.min(y0, p.y - 24); x1 = Math.max(x1, p.x + p.w + 24); }
    for (const m of g.mass) if (m.y - m.r < bandTop) { x0 = Math.min(x0, m.x - m.r - 6); y0 = Math.min(y0, m.y - m.r - 6); x1 = Math.max(x1, m.x + m.r + 6); }
    g.pieces = [{ x: 0, y: bandTop, w: W, h: H - bandTop }];
    if (x1 > x0) { x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W, Math.ceil(x1)); y0 = Math.max(0, Math.floor(y0)); if (bandTop - y0 > 2 && x1 - x0 > 2) g.pieces.push({ x: x0, y: y0, w: x1 - x0, h: bandTop - y0 }); }
    return g;
  }
  function addProp(g, kind, x, y, w, h, extra) { const p = Object.assign({ kind, x, y, w, h }, extra || {}); g.props.push(p); return p; }

  function planLandscape(g, N, R, padBox, vineBox) {
    const { H, ins, home, pad, platform, vine, rocketH, play } = N;
    // the big trunk at the left screen edge (mostly in the inset / off-screen; a frame), flared roots at the bottom
    // its right edge sits at te (top); it always reaches past the left screen edge (a notch inset just shows more bark)
    const te = ins.left + 24, xl = -14, tx = (te + xl) / 2, wTop = te - xl;
    g.trunks.push({ x: tx, top: -20, bot: H + 10, wTop, wBot: wTop + 32, side: 1 });
    addProp(g, 'trunk', xl - 30, -20, wTop + 92, H + 30, { behind: true });
    // the vine branch: from the trunk out to just past the vine, the vine hangs at (vine.x, vine.y0)
    const vb = { x0: te - 10, y0: vine.y0 + 30, cx: vine.x - 10, cy: vine.y0 + 4, x1: vine.x + 34, y1: vine.y0 - 8, w0: 20, w1: 7 };
    g.branches.push(vb); g.tufts.push({ x: vb.x1, y: vb.y1, s: 0.8, dir: 1 });
    addProp(g, 'branch', te - 10, vine.y0 - 16, vine.x + 50 - te, 52, { behind: true });
    // the hut up in the tree, above the rocket's keep box and right of the vine box
    const xa = vineBox.x + vineBox.w + 8, xb = home.x1 - 8;
    const hutW = clamp(Math.min(124, xb - xa - 34), 70, 124);
    const hx = (xa + xb) / 2;
    const deckY = Math.round(padBox.y - 18);
    let wallH = clamp(hutW * 0.6, 48, 74), roofH = clamp(hutW * 0.5, 40, 60);
    const minTop = play.y0 + 16;
    if (deckY - wallH - roofH < minTop) { const k = (deckY - minTop) / (wallH + roofH); wallH *= k; roofH *= k; }
    g.hut = { x: hx, y: deckY, w: hutW, wallH, roofH, door: -1 };
    const ov = 15;
    addProp(g, 'hut', hx - hutW / 2 - ov, deckY - wallH - roofH, hutW + 2 * ov, wallH + roofH);
    g.deck = { x0: hx - hutW / 2 - 12, x1: hx + hutW / 2 + 12, y: deckY, th: 10 };
    addProp(g, 'deck', g.deck.x0, deckY, g.deck.x1 - g.deck.x0, 12);
    // the branch holding the hut deck
    g.branches.push({ x0: te - 6, y0: deckY + 46, cx: (te + g.deck.x0) / 2 + 14, cy: deckY + 30, x1: g.deck.x1 - 8, y1: deckY + 14, w0: 24, w1: 10 });
    g.tufts.push({ x: g.deck.x1 + 2, y: deckY + 14, s: 0.7, dir: 1 });
    addProp(g, 'branch', te - 6, deckY, g.deck.x1 - te + 6, 56, { behind: true });
    // the leafy crown behind the hut (inside the column, right of the vine box)
    const cR = hutW * 0.62, cy = deckY - wallH - roofH * 0.3;
    for (const [dx, dy, k] of [[-0.55, 0.15, 0.62], [-0.2, -0.32, 0.72], [0.28, -0.3, 0.7], [0.62, 0.12, 0.6], [0, 0.05, 0.8], [-0.35, 0.55, 0.5], [0.45, 0.55, 0.5]]) {
      let r = cR * k, x = hx + dx * hutW * 0.85, y = cy + dy * cR;
      x = Math.min(x, home.x1 - 4 - r); x = Math.max(x, xa - 6 + r * 0.5);
      if (y - r < play.y0 - 30) y = play.y0 - 30 + r;
      g.mass.push({ x, y, r });
    }
    // the launch platform on its support branch + a brace
    g.platform = { x0: platform.x0, x1: platform.x1, y: platform.y, th: 13 };
    addProp(g, 'platform', platform.x0, platform.y, platform.x1 - platform.x0, 16, { behind: true });
    g.branches.push({ x0: te, y0: platform.y + 52, cx: (te + platform.x0) / 2 + 14, cy: platform.y + 26, x1: platform.x1 - 14, y1: platform.y + 15, w0: 26, w1: 12 });
    // a rope ladder dangling from the platform into the leaves
    g.ladders = [{ x: platform.x1 - 30, y0: platform.y + 10, y1: H + 12, w: 20 }];
    addProp(g, 'ladder', platform.x1 - 42, platform.y + 10, 24, H + 12 - platform.y - 10);
    // a second ladder from the hut deck down to the platform when there is room right of the pad box
    const lx = padBox.x + padBox.w + 16;
    if (lx + 10 <= home.x1 - 6 && lx - 10 >= g.deck.x0 - 4) {
      g.ladders.push({ x: lx, y0: deckY + 10, y1: platform.y + 2, w: 18 });
      addProp(g, 'hutLadder', lx - 11, deckY + 10, 22, platform.y - deckY - 8);
    }
    // the toucan perches on the roof ridge (feet), facing left; its box (≈ 100 × 88) is reported as 'perch'
    g.perch = { x: hx + hutW * 0.12, y: deckY - wallH - roofH + 5 };
    addProp(g, 'perch', g.perch.x - 50, g.perch.y - 88, 100, 88);
  }

  function planPortrait(g, N, R, padBox, vineBox) {
    const { W, H, ins, home, canopyY, pad, platform, vine } = N;
    // the vine tree: a big trunk at the right screen edge, from the bottom up to above the vine branch; a leafy tuft on top
    // its left edge sits at te (top); it always reaches past the right screen edge
    const te = W - ins.right - 16, xr = W + 14, tx = (te + xr) / 2, wTop = xr - te, tc = te + 26;
    const top = vine.y0 - 46;
    g.trunks.push({ x: tx, top, bot: H + 10, wTop, wBot: wTop + 66, side: -1 });
    addProp(g, 'trunk', te - 40, top, wTop + 80, H + 10 - top, { behind: true });
    for (const [dx, dy, r] of [[-14, -6, 34], [12, -22, 30], [-34, 10, 22], [18, 12, 26]]) g.mass.push({ x: tc + dx, y: top + dy, r, tuft: true });
    const vb = { x0: te + 10, y0: vine.y0 + 30, cx: vine.x + 16, cy: vine.y0 + 2, x1: vine.x - 32, y1: vine.y0 - 10, w0: 18, w1: 7 };
    g.branches.push(vb); g.tufts.push({ x: vb.x1, y: vb.y1, s: 0.8, dir: -1 });
    addProp(g, 'branch', vine.x - 40, vine.y0 - 18, tc - vine.x + 40, 52, { behind: true });
    // the hut right of the platform on its own deck (a bit higher), on a branch of the vine tree
    const xa = padBox.x + padBox.w + 12, xb = te - 26;
    const hutW = clamp(Math.min(150, xb - xa - 46), 80, 150);
    const hx = clamp((xa + xb) / 2 + 6, xa + hutW / 2 + 23, xb - hutW / 2 - 15);
    const deckY = Math.round(pad.y - 34);
    let wallH = clamp(hutW * 0.56, 50, 82), roofH = clamp(hutW * 0.44, 40, 64);
    const maxUp = deckY - (canopyY - 22);
    if (wallH + roofH > maxUp) { const k = maxUp / (wallH + roofH); wallH *= k; roofH *= k; }
    g.hut = { x: hx, y: deckY, w: hutW, wallH, roofH, door: 1 };
    const ov = 15;
    addProp(g, 'hut', hx - hutW / 2 - ov, deckY - wallH - roofH, hutW + 2 * ov, wallH + roofH);
    g.deck = { x0: hx - hutW / 2 - 14, x1: hx + hutW / 2 + 22, y: deckY, th: 10 };
    addProp(g, 'deck', g.deck.x0, deckY, g.deck.x1 - g.deck.x0, 12);
    g.branches.push({ x0: te + 4, y0: deckY + 52, cx: (tc + g.deck.x1) / 2, cy: deckY + 30, x1: g.deck.x0 + 12, y1: deckY + 14, w0: 28, w1: 10 });
    addProp(g, 'branch', g.deck.x0, deckY, tc - g.deck.x0, 56, { behind: true });
    // the crown behind the hut (low: stays ≤ 22 px above canopyY)
    const cy = deckY - wallH - roofH * 0.2, cR = hutW * 0.5;
    for (const [dx, k] of [[-0.62, 0.62], [-0.25, 0.7], [0.25, 0.7], [0.62, 0.62]]) {
      const r = cR * k; let y = cy + r * 0.2; y = Math.max(y, canopyY - 22 + r);
      g.mass.push({ x: hx + dx * hutW, y, r });
    }
    // the launch platform on two log posts + a rope ladder down into the leaves; a rope bridge to the hut deck
    g.platform = { x0: platform.x0, x1: platform.x1, y: platform.y, th: 13 };
    addProp(g, 'platform', platform.x0, platform.y, platform.x1 - platform.x0, 16, { behind: true });
    g.posts = [{ x: platform.x0 + 26, y0: platform.y + 8, y1: H + 10 }, { x: platform.x1 - 22, y0: platform.y + 8, y1: H + 10 }];
    g.ladders = [{ x: platform.x0 + 58, y0: platform.y + 10, y1: H + 12, w: 20 }];
    addProp(g, 'ladder', platform.x0 + 46, platform.y + 10, 24, H + 12 - platform.y - 10);
    if (g.deck.x0 - (padBox.x + padBox.w) > 24) {
      g.bridge = { x0: padBox.x + padBox.w + 4, y0: platform.y + 2, x1: g.deck.x0 + 6, y1: deckY + 2, sag: 16 };
      addProp(g, 'bridge', padBox.x + padBox.w + 4, deckY - 20, g.deck.x0 + 6 - padBox.x - padBox.w, platform.y - deckY + 42);
    }
    g.perch = { x: g.deck.x1 - 12, y: deckY };
    addProp(g, 'perch', g.perch.x - 50, g.perch.y - 88, 100, 88);
  }

  /* ---------------------------------------------------------------- drawing helpers */
  function crown(ctx, cx, top, r, C, seed, sd, light) {
    const rnd = rng(seed), n = 5 + ((rnd() * 3) | 0), cs = [];
    for (let i = 0; i < n; i++) { const a = -Math.PI + (i + 0.5) / n * Math.PI, rr = r * (0.48 + rnd() * 0.22); cs.push([cx + Math.cos(a) * r * 0.66, top + r * 0.92 + Math.sin(a) * r * 0.6, rr]); }
    cs.push([cx, top + r * 0.6, r * 0.62]);
    cs.push([cx, top + r * 1.3, r * 1.0]);
    const body = light ? mix(C.c, C.lit, 0.5) : C.c;
    ctx.fillStyle = C.ol; ctx.beginPath(); for (const [x, y, rr] of cs) { ctx.moveTo(x + rr + 2.5, y); ctx.arc(x, y, rr + 2.5, 0, TAU); } ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); for (const [x, y, rr] of cs) { ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, TAU); } ctx.fill();
    ctx.fillStyle = C.s; ctx.beginPath(); for (const [x, y, rr] of cs) { const sx = x + sd * rr * 0.24, sy = y + rr * 0.3; ctx.moveTo(sx + rr * 0.78, sy); ctx.arc(sx, sy, rr * 0.78, 0, TAU); } ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); for (const [x, y, rr] of cs) { const sx = x - sd * rr * 0.12, sy = y - rr * 0.08; ctx.moveTo(sx + rr * 0.7, sy); ctx.arc(sx, sy, rr * 0.7, 0, TAU); } ctx.fill();
    // highlights (towards the light) + a few leaf marks
    ctx.fillStyle = rgba(C.hi, 0.55); ctx.beginPath();
    for (let i = 0; i < n; i++) { if (rnd() > 0.75) continue; const [x, y, rr] = cs[i], hx = x - sd * rr * 0.3, hy = y - rr * 0.38; ctx.moveTo(hx + rr * 0.28, hy); ctx.ellipse(hx, hy, rr * 0.28, rr * 0.15, -sd * 0.35, 0, TAU); }
    ctx.fill();
    ctx.fillStyle = rgba(C.d, 0.3); ctx.beginPath();
    for (let i = 0; i < 4; i++) { const a = rnd() * Math.PI, x = cx + Math.cos(a) * r * 0.5 * (rnd() * 0.6 + 0.4), y = top + r * (0.9 + rnd() * 0.6), lr = r * 0.12; ctx.moveTo(x + lr, y); ctx.ellipse(x, y, lr, lr * 0.45, 0.5 + rnd(), 0, TAU); }
    ctx.fill();
  }
  function taper(ctx, b, fill, ol, hiCol) {
    // a tapered branch along a quadratic curve (x0,y0) → (x1,y1) via (cx,cy), width w0 → w1
    const n = 14, L = [], Rr = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const x = u * u * b.x0 + 2 * u * t * b.cx + t * t * b.x1, y = u * u * b.y0 + 2 * u * t * b.cy + t * t * b.y1;
      const dx = 2 * u * (b.cx - b.x0) + 2 * t * (b.x1 - b.cx), dy = 2 * u * (b.cy - b.y0) + 2 * t * (b.y1 - b.cy), dl = Math.hypot(dx, dy) || 1;
      const w = (b.w0 + (b.w1 - b.w0) * t) / 2;
      L.push([x - dy / dl * w, y + dx / dl * w]); Rr.push([x + dy / dl * w, y - dx / dl * w]);
    }
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); for (const p of L) ctx.lineTo(p[0], p[1]);
    const e = b.w1 / 2; ctx.arcTo(b.x1 + (b.x1 - b.cx) * 0.05, b.y1, Rr[n][0], Rr[n][1], e);
    for (let i = n; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = ol; ctx.lineJoin = 'round'; ctx.stroke();
    if (hiCol) { ctx.strokeStyle = hiCol; ctx.lineWidth = Math.max(2, b.w1 * 0.4); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(Rr[2][0] * 0.7 + L[2][0] * 0.3, Rr[2][1] * 0.7 + L[2][1] * 0.3); for (let i = 3; i < n - 1; i++) ctx.lineTo(Rr[i][0] * 0.7 + L[i][0] * 0.3, Rr[i][1] * 0.7 + L[i][1] * 0.3); ctx.stroke(); }
  }
  function leafShape(ctx, x, y, a, len, wid) {
    const c = Math.cos(a), s = Math.sin(a), nx = -s, ny = c;
    const px = (u, v) => [x + c * len * u + nx * wid * v, y + s * len * u + ny * wid * v];
    const p0 = px(0, 0), p1 = px(0.3, 1), p2 = px(0.75, 0.85), tip = px(1.06, 0), q1 = px(0.75, -0.85), q2 = px(0.3, -1);
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]);
    ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], tip[0], tip[1]);
    ctx.bezierCurveTo(q1[0], q1[1], q2[0], q2[1], p0[0], p0[1]); ctx.closePath();
  }
  function bigLeaf(ctx, x, y, a, len, wid, C) {
    leafShape(ctx, x, y, a, len, wid);
    ctx.fillStyle = C.lit; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ol; ctx.lineJoin = 'round'; ctx.stroke();
    // shade half
    const c = Math.cos(a), s = Math.sin(a);
    ctx.save(); leafShape(ctx, x, y, a, len, wid); ctx.clip();
    ctx.fillStyle = rgba(C.s, 0.85); ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + c * len * 1.1, y + s * len * 1.1); ctx.lineTo(x + c * len * 1.1 + s * wid * 1.2, y + s * len * 1.1 - c * wid * 1.2); ctx.lineTo(x + s * wid * 1.2, y - c * wid * 1.2); ctx.closePath(); ctx.fill();
    ctx.restore();
    // midrib + veins
    ctx.strokeStyle = rgba(C.hi, 0.85); ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + c * len * 0.98, y + s * len * 0.98);
    for (let i = 1; i <= 4; i++) { const u = i / 5.2, bx = x + c * len * u, by = y + s * len * u; for (const sg of [1, -1]) { ctx.moveTo(bx, by); ctx.lineTo(bx + c * len * 0.13 - s * sg * wid * 0.62, by + s * len * 0.13 + c * sg * wid * 0.62); } }
    ctx.stroke();
  }
  function tuft(ctx, x, y, s, dir, C) {
    for (const [a, l, w] of [[-1.9, 34, 10], [-1.2, 38, 11], [-0.5, 32, 10], [0.3, 28, 9], [-2.6, 26, 8]]) {
      const aa = dir > 0 ? a : Math.PI - a;
      leafShape(ctx, x, y, aa, l * s, w * s); ctx.fillStyle = C.c; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.ol; ctx.stroke();
    }
    leafShape(ctx, x, y, dir > 0 ? -1.2 : Math.PI + 1.2, 30 * s, 8 * s); ctx.fillStyle = C.lit; ctx.fill();
  }
  function bromeliad(ctx, x, y, s, mi) {
    const c = grade(WOOD.brom, mi), cs = grade(WOOD.bromSh, mi), ol = CAN[mi].ol;
    const leaves = [[-2.75, 30], [-2.35, 36], [-1.95, 40], [-1.57, 42], [-1.2, 40], [-0.8, 36], [-0.4, 30]];
    leaves.forEach(([a, l], i) => { leafShape(ctx, x, y, a, l * s, 6.5 * s); ctx.fillStyle = i % 2 ? cs : c; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = ol; ctx.stroke(); });
    ctx.fillStyle = grade(WOOD.bromC, mi); ctx.strokeStyle = ol; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, y - 10 * s, 6 * s, 9 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  function trunk(ctx, T, mi, H) {
    const c = grade(WOOD.trunk, mi), sh = grade(WOOD.trunkSh, mi), ol = grade(WOOD.trunkOl, mi), hi = grade(WOOD.trunkHi, mi);
    const x = T.x, wT = T.wTop / 2, wB = T.wBot / 2, yT = T.top, yB = T.bot, mid = (yT + yB) / 2;
    ctx.beginPath();
    ctx.moveTo(x - wT, yT); ctx.bezierCurveTo(x - wT - 4, mid, x - wB * 0.9, yB - 80, x - wB - 30, yB);
    ctx.lineTo(x + wB + 30, yB); ctx.bezierCurveTo(x + wB * 0.9, yB - 80, x + wT + 4, mid, x + wT, yT);
    if (T.top > 0) ctx.quadraticCurveTo(x, yT - 16, x - wT, yT);
    ctx.closePath();
    ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = ol; ctx.stroke();
    // the shaded side (the inner side faces the screen centre and is lit; the outer edge darker)
    ctx.save(); ctx.clip();
    ctx.fillStyle = sh; ctx.beginPath();
    const so = -T.side;   // outer side
    ctx.moveTo(x + so * wT * 0.15, yT - 20); ctx.lineTo(x + so * (wT + 10), yT - 20); ctx.lineTo(x + so * (wB + 40), yB + 10); ctx.lineTo(x + so * wB * 0.1, yB + 10); ctx.closePath(); ctx.fill();
    // bark lines (soft vertical wavy strokes) + a light stripe on the lit side
    ctx.strokeStyle = rgba(ol, 0.45); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath();
    const R = rng(77 + Math.round(x));
    for (let i = 0; i < 9; i++) {
      const u = (i + 0.5) / 9 - 0.5, y0 = yT + R() * (yB - yT) * 0.8, len = 40 + R() * 90;
      const xw = (y) => wT + (wB - wT) * clamp((y - yT) / (yB - yT), 0, 1);
      ctx.moveTo(x + u * 1.6 * xw(y0), y0); ctx.bezierCurveTo(x + u * 1.6 * xw(y0) + 5, y0 + len * 0.33, x + u * 1.6 * xw(y0) - 5, y0 + len * 0.66, x + u * 1.6 * xw(y0 + len), y0 + len);
    }
    ctx.stroke();
    ctx.strokeStyle = rgba(hi, 0.7); ctx.lineWidth = 4; ctx.beginPath();
    const lx = x + T.side * wT * 0.55; ctx.moveTo(lx, yT + 20); ctx.bezierCurveTo(lx + T.side * 2, mid, lx + T.side * (wB - wT) * 0.4, yB - 120, lx + T.side * (wB - wT) * 0.5, yB - 60); ctx.stroke();
    // moss patches
    ctx.fillStyle = grade(WOOD.moss, mi);
    const edge = x + T.side * wT / 2;   // the lit (inner) edge: moss clumps cling to it at irregular heights
    for (let i = 0; i < 3; i++) {
      const y = yT + (0.12 + i * 0.27 + R() * 0.12) * (yB - yT), xx = edge - T.side * (4 + R() * 8), s = 0.7 + R() * 0.6;
      ctx.beginPath(); ctx.ellipse(xx, y, 7 * s, 15 * s, T.side * 0.15, 0, TAU); ctx.moveTo(xx + 9 * s, y - 12 * s); ctx.arc(xx + 3 * s * T.side, y - 12 * s, 6 * s, 0, TAU); ctx.moveTo(xx + 6 * s, y + 13 * s); ctx.arc(xx - 2 * s * T.side, y + 13 * s, 5 * s, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function planks(ctx, x0, x1, y, th, mi, seams) {
    const c = grade(WOOD.plank, mi), sh = grade(WOOD.plankSh, mi), ol = grade(WOOD.plankOl, mi), hi = grade(WOOD.plankHi, mi);
    ctx.lineJoin = 'round';
    ctx.fillStyle = sh; ctx.strokeStyle = ol; ctx.lineWidth = 3;
    rr(ctx, x0, y, x1 - x0, th, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c; rr(ctx, x0 + 1.5, y + 1.5, x1 - x0 - 3, th * 0.5, 3); ctx.fill();
    ctx.strokeStyle = rgba(hi, 0.9); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0 + 6, y + 3); ctx.lineTo(x1 - 6, y + 3); ctx.stroke();
    ctx.strokeStyle = rgba(ol, 0.7); ctx.lineWidth = 1.6; ctx.beginPath();
    for (let x = x0 + seams; x < x1 - 6; x += seams) { ctx.moveTo(x, y + 2); ctx.lineTo(x, y + th - 2); }
    ctx.stroke();
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function ladder(ctx, l, mi) {
    const rope = grade(WOOD.rope, mi), ol = grade(WOOD.ropeOl, mi);
    const xl = l.x - l.w / 2, xr = l.x + l.w / 2;
    ctx.lineCap = 'round';
    for (const [col, w] of [[ol, 5], [rope, 2.6]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
      ctx.moveTo(xl, l.y0); ctx.quadraticCurveTo(xl - 2, (l.y0 + l.y1) / 2, xl + 1, l.y1);
      ctx.moveTo(xr, l.y0); ctx.quadraticCurveTo(xr + 2, (l.y0 + l.y1) / 2, xr - 1, l.y1);
      ctx.stroke();
    }
    for (let y = l.y0 + 14; y < l.y1 - 4; y += 17) planksRung(ctx, xl - 3, xr + 3, y, mi);
  }
  function planksRung(ctx, x0, x1, y, mi) { ctx.fillStyle = grade(WOOD.plank, mi); ctx.strokeStyle = grade(WOOD.plankOl, mi); ctx.lineWidth = 2; rr(ctx, x0, y - 3, x1 - x0, 6, 3); ctx.fill(); ctx.stroke(); }
  function bridge(ctx, b, mi) {
    const rope = grade(WOOD.rope, mi), ol = grade(WOOD.ropeOl, mi);
    const at = (t, dy) => { const u = 1 - t, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2 + b.sag * 2; return [u * u * b.x0 + 2 * u * t * cx + t * t * b.x1, u * u * (b.y0 + dy) + 2 * u * t * (cy + dy * 0.6) + t * t * (b.y1 + dy)]; };
    // a short stub plank joins the launch platform's end to the first bridge plank
    planks(ctx, b.x0 - 14, b.x0 + 6, b.y0 - 1, 9, mi, 40);
    // hand rope + verticals
    ctx.lineCap = 'round';
    for (const [col, w] of [[ol, 4.5], [rope, 2.2]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
      let p = at(0, -30); ctx.moveTo(p[0], p[1]); for (let i = 1; i <= 16; i++) { p = at(i / 16, -30); ctx.lineTo(p[0], p[1]); }
      for (let i = 0; i <= 6; i++) { const a = at(i / 6, -30), q = at(i / 6, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
    }
    // planks along the walk
    const n = Math.max(3, Math.round(Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 15));
    for (let i = 0; i <= n; i++) { const p = at(i / n, 0); ctx.fillStyle = grade(i % 2 ? WOOD.plank : WOOD.plankHi, mi); ctx.strokeStyle = grade(WOOD.plankOl, mi); ctx.lineWidth = 2; rr(ctx, p[0] - 5, p[1] - 3, 10, 9, 2.5); ctx.fill(); ctx.stroke(); }
    for (const [col, w] of [[ol, 4], [rope, 2]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); let p = at(0, 4); ctx.moveTo(p[0], p[1]); for (let i = 1; i <= 16; i++) { p = at(i / 16, 4); ctx.lineTo(p[0], p[1]); } ctx.stroke(); }
  }
  function hut(ctx, h, mi) {
    const { x, y, w, wallH, roofH } = h, x0 = x - w / 2, yw = y - wallH;
    const wall = grade(WOOD.wall, mi), wallSh = grade(WOOD.wallSh, mi), ol = grade(WOOD.wallOl, mi);
    // walls (woven bamboo, vertical canes)
    ctx.fillStyle = wall; ctx.strokeStyle = ol; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    rr(ctx, x0, yw, w, wallH + 2, 6); ctx.fill(); ctx.stroke();
    ctx.save(); rr(ctx, x0, yw, w, wallH + 2, 6); ctx.clip();
    ctx.fillStyle = wallSh; ctx.fillRect(x + w * 0.22, yw, w * 0.3, wallH + 4);   // the right part a step darker (light from the left)
    ctx.fillRect(x0, yw, w, wallH * 0.18);                                      // shadow under the eaves
    ctx.strokeStyle = rgba(ol, 0.35); ctx.lineWidth = 1.6; ctx.beginPath();
    for (let xx = x0 + 9; xx < x0 + w - 4; xx += 9) { ctx.moveTo(xx, yw); ctx.lineTo(xx, y); }
    ctx.stroke();
    ctx.strokeStyle = rgba(ol, 0.5); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x0, yw + wallH * 0.55); ctx.lineTo(x0 + w, yw + wallH * 0.55); ctx.stroke();
    ctx.restore();
    // door (arched) + round window (glass; the glow is live at night)
    const dw = w * 0.26, dh = wallH * 0.7, dx = x + h.door * w * 0.24 - dw / 2, dy = y - dh;
    ctx.fillStyle = grade(WOOD.door, mi); ctx.strokeStyle = ol; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(dx, y); ctx.lineTo(dx, dy + dw / 2); ctx.arc(dx + dw / 2, dy + dw / 2, dw / 2, Math.PI, 0); ctx.lineTo(dx + dw, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = grade(WOOD.plankHi, mi); ctx.beginPath(); ctx.arc(dx + dw * (h.door > 0 ? 0.25 : 0.75), y - dh * 0.45, 2.4, 0, TAU); ctx.fill();
    const wr = Math.min(w * 0.13, wallH * 0.24), wx = x - h.door * w * 0.2, wy = yw + wallH * 0.46;
    h.win = { x: wx, y: wy, r: wr }; h.doorBox = { x: dx, y: dy, w: dw, h: dh };
    ctx.fillStyle = grade(WOOD.plank, mi); ctx.strokeStyle = ol; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(wx, wy, wr + 4, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = grade(WOOD.glass, mi); ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.fill();
    ctx.strokeStyle = ol; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(wx - wr, wy); ctx.lineTo(wx + wr, wy); ctx.moveTo(wx, wy - wr); ctx.lineTo(wx, wy + wr); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(wx - wr * 0.4, wy - wr * 0.45, wr * 0.28, wr * 0.16, -0.6, 0, TAU); ctx.fill();
    // leaf-thatch roof: a rounded peak made of 3 rows of overlapping leaf tips
    const ov = 15, rx0 = x0 - ov, rx1 = x0 + w + ov, ry = yw + 8, top = y - wallH - roofH;
    const roof = grade(WOOD.roof, mi), roofSh = grade(WOOD.roofSh, mi), rol = grade(WOOD.roofOl, mi), rhi = grade(WOOD.roofHi, mi);
    const shape = () => { ctx.beginPath(); ctx.moveTo(rx0, ry); ctx.quadraticCurveTo(x - w * 0.36, top + roofH * 0.2, x, top); ctx.quadraticCurveTo(x + w * 0.36, top + roofH * 0.2, rx1, ry); ctx.closePath(); };
    shape(); ctx.fillStyle = roof; ctx.fill(); ctx.strokeStyle = rol; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); shape(); ctx.clip();
    ctx.fillStyle = roofSh; ctx.beginPath(); ctx.moveTo(x + 2, top - 4); ctx.lineTo(rx1 + 4, ry + 4); ctx.lineTo(x + w * 0.1, ry + 4); ctx.closePath(); ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
    for (let row = 0; row < 3; row++) {
      const yy = top + roofH * (0.32 + row * 0.27), half = (rx1 - rx0) / 2 * (0.4 + row * 0.24) + 6, n = 3 + row * 2;
      for (let i = 0; i < n; i++) {
        const lx = x - half + (i + 0.5) / n * 2 * half;
        ctx.fillStyle = i % 2 ? roofSh : roof; ctx.strokeStyle = rol; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(lx - half / n - 2, yy - 6); ctx.quadraticCurveTo(lx - half / n * 0.6, yy + 8, lx, yy + 12); ctx.quadraticCurveTo(lx + half / n * 0.6, yy + 8, lx + half / n + 2, yy - 6); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
    // eave leaf tips hanging over the wall + a highlight on the lit slope + a sprout on the top
    const nT = Math.max(5, Math.round((rx1 - rx0) / 16));
    for (let i = 0; i < nT; i++) {
      const lx = rx0 + 4 + (i + 0.5) / nT * (rx1 - rx0 - 8);
      ctx.fillStyle = i % 2 ? roofSh : roof; ctx.strokeStyle = rol; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(lx - 8, ry - 3); ctx.quadraticCurveTo(lx - 5, ry + 8, lx, ry + 11); ctx.quadraticCurveTo(lx + 5, ry + 8, lx + 8, ry - 3); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = rgba(rhi, 0.9); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 6, top + 6); ctx.quadraticCurveTo(x - w * 0.3, top + roofH * 0.3, rx0 + 12, ry - 6); ctx.stroke();
    ctx.fillStyle = roof; ctx.strokeStyle = rol; ctx.lineWidth = 2;
    leafShape(ctx, x, top + 2, -1.15, 20, 6); ctx.fill(); ctx.stroke();
    leafShape(ctx, x, top + 2, -2.0, 16, 5); ctx.fillStyle = rhi; ctx.fill(); ctx.stroke();
  }

  /* ---------------------------------------------------------------- the static scene */
  function drawStatic(ctx, L, mi, noPlatform) {
    const g = plan(L), N = g.N, C = CAN[mi], H = N.H;
    const sd = mi === 2 ? -1 : 1;   // shade side: away from the light (sunset light from the right)
    // 1 canopy rows behind the treehouse (back → front); a solid fill under them
    { // deep foliage under the crowns: a scalloped top (never a straight edge between two crowns)
      const y0 = N.canopyY + 38, rs = 24;
      ctx.fillStyle = C.d; ctx.beginPath(); ctx.moveTo(-2, H + 2); ctx.lineTo(-2, y0);
      for (let x = -2, i = 0; x < N.W + rs; x += rs * 1.6, i++) ctx.quadraticCurveTo(x + rs * 0.8, y0 - rs * (i % 2 ? 0.9 : 1.2), x + rs * 1.6, y0);
      ctx.lineTo(N.W + rs * 2, H + 2); ctx.closePath(); ctx.fill();
    }
    g.crowns.forEach((row, k) => { for (const c of row) crown(ctx, c.x, c.top, c.r, k === 0 ? Object.assign({}, C, { c: C.back }) : C, c.seed, sd, k === 0); });
    for (const b of g.blossoms) { ctx.fillStyle = grade(BLOSSOM[b.k], mi); ctx.beginPath(); for (const [dx, dy, r] of [[0, 0, 2.8], [5, 2, 2.4], [1.5, 5, 2.2]]) { ctx.moveTo(b.x + dx + r, b.y + dy); ctx.arc(b.x + dx, b.y + dy, r, 0, TAU); } ctx.fill(); }
    for (const b of g.broms) bromeliad(ctx, b.x, b.y, b.s, mi);
    // 2 the treehouse: crown mass behind, trunk(s), branches, posts, deck, hut, ladders, bridge, platform
    for (const m of g.mass) if (!m.tuft) crown(ctx, m.x, m.y - m.r, m.r, Object.assign({}, C, { c: C.back }), (m.x * 7 + m.y) | 0, sd, true);
    for (const T of g.trunks) trunk(ctx, T, mi, H);
    for (const m of g.mass) if (m.tuft) crown(ctx, m.x, m.y - m.r, m.r, C, (m.x * 7 + m.y) | 0, sd, true);
    const bc = grade(WOOD.trunk, mi), bol = grade(WOOD.trunkOl, mi), bhi = grade(WOOD.trunkHi, mi);
    for (const b of g.branches) taper(ctx, b, bc, bol, bhi);
    for (const t of g.tufts) tuft(ctx, t.x, t.y, t.s, t.dir, C);
    if (g.posts) for (const p of g.posts) { ctx.fillStyle = bc; ctx.strokeStyle = bol; ctx.lineWidth = 3; rr(ctx, p.x - 9, p.y0, 18, p.y1 - p.y0, 6); ctx.fill(); ctx.stroke(); ctx.strokeStyle = rgba(bhi, 0.8); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.x - 3, p.y0 + 6); ctx.lineTo(p.x - 3, p.y1); ctx.stroke(); }
    if (g.posts && g.posts.length > 1) { const a = g.posts[0], b = g.posts[1]; ctx.strokeStyle = bol; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a.x, a.y0 + 52); ctx.lineTo(b.x, a.y0 + 8); ctx.stroke(); ctx.strokeStyle = bc; ctx.lineWidth = 5; ctx.stroke(); }
    if (g.deck) planks(ctx, g.deck.x0, g.deck.x1, g.deck.y, g.deck.th, mi, 15);
    if (g.hut) hut(ctx, g.hut, mi);
    if (g.bridge) bridge(ctx, g.bridge, mi);
    for (const l of g.ladders || []) ladder(ctx, l, mi);
    if (g.platform && !noPlatform) {
      const p = g.platform;
      planks(ctx, p.x0, p.x1, p.y, p.th, mi, 17);
      // little rope-wrapped posts at both ends
      for (const x of [p.x0 + 7, p.x1 - 7]) { ctx.fillStyle = grade(WOOD.plankSh, mi); ctx.strokeStyle = grade(WOOD.plankOl, mi); ctx.lineWidth = 2.5; rr(ctx, x - 5, p.y - 16, 10, 20, 4); ctx.fill(); ctx.stroke(); ctx.strokeStyle = grade(WOOD.rope, mi); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 5, p.y - 10); ctx.lineTo(x + 5, p.y - 7); ctx.stroke(); }
    }
    // 3 portrait: the front crown row (in front of the trunk base / posts), clear of every treehouse part
    for (const c of g.frontCrowns) crown(ctx, c.x, c.top, c.r, C, c.seed, sd, false);
  }

  /* ---------------------------------------------------------------- cache + drawCanopy */
  function makeCanvas(w, h) {
    const A = BJ.Assets;
    if (A && A.makeCanvas) return A.makeCanvas(w, h);
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c;
  }
  let CACHE = new Map();
  function bitmaps(L, mi, dpr, noPlatform) {
    const g = plan(L), key = g.key + '#' + mi + '@' + dpr.toFixed(3) + (noPlatform ? 'n' : '');
    let e = CACHE.get(key);
    if (e) return e;
    e = [];
    for (const p of g.pieces) {
      const cv = makeCanvas(Math.max(1, Math.round(p.w * dpr)), Math.max(1, Math.round(p.h * dpr)));
      if (!cv || !cv.getContext) return null;
      const x = cv.getContext('2d'); if (!x) return null;
      x.setTransform(dpr, 0, 0, dpr, -p.x * dpr, -p.y * dpr);
      x.beginPath(); x.rect(p.x, p.y, p.w, p.h); x.clip();
      drawStatic(x, L, mi, noPlatform);
      e.push({ cv, p });
    }
    if (CACHE.size >= 6) CACHE.delete(CACHE.keys().next().value);
    CACHE.set(key, e);
    return e;
  }
  function drawCanopy(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W || !layout.H) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, dpr = opt.dpr || 1, g = plan(layout), C = CAN[mi];
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    const a0 = ctx.globalAlpha;
    const bm = bitmaps(layout, mi, dpr, !!opt.noPlatform);
    if (bm) for (const b of bm) ctx.drawImage(b.cv, b.p.x, b.p.y, b.p.w, b.p.h);
    else drawStatic(ctx, layout, mi, !!opt.noPlatform);
    // the hut's window + door glow (night)
    const night = opt.night != null ? clamp(opt.night, 0, 1) : (mi === 3 ? 1 : 0);
    const h = g.hut;
    if (h && night > 0.01) {
      if (!h.win) { const wr = Math.min(h.w * 0.13, h.wallH * 0.24); h.win = { x: h.x - h.door * h.w * 0.2, y: h.y - h.wallH + h.wallH * 0.46, r: wr }; const dw = h.w * 0.26, dh = h.wallH * 0.7; h.doorBox = { x: h.x + h.door * h.w * 0.24 - dw / 2, y: h.y - dh, w: dw, h: dh }; }
      const fl = 0.9 + 0.1 * Math.sin(t * 2.3) * Math.sin(t * 3.7 + 1);
      const w = h.win, gr = ctx.createRadialGradient(w.x, w.y, w.r * 0.3, w.x, w.y, w.r * 3.4);
      gr.addColorStop(0, rgba(GLOW, 0.55 * night * fl)); gr.addColorStop(1, rgba(GLOW, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(w.x, w.y, w.r * 3.4, 0, TAU); ctx.fill();
      ctx.globalAlpha = a0 * night; ctx.fillStyle = mix(GLOW, '#FFF6DC', 0.3 * fl);
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r - 1, 0, TAU); ctx.fill();
      ctx.strokeStyle = grade(WOOD.wallOl, mi); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w.x - w.r, w.y); ctx.lineTo(w.x + w.r, w.y); ctx.moveTo(w.x, w.y - w.r); ctx.lineTo(w.x, w.y + w.r); ctx.stroke();
      const d = h.doorBox; ctx.globalAlpha = a0 * night * 0.85; ctx.fillStyle = GLOW;
      ctx.beginPath(); ctx.moveTo(d.x + d.w * 0.5, d.y + d.w * 0.25); ctx.lineTo(d.x + d.w * 0.5, h.y - 1); ctx.lineWidth = 3; ctx.strokeStyle = GLOW; ctx.stroke();
      ctx.globalAlpha = a0;
    }
    // big front leaves, swaying gently
    const sway = opt.quality != null && opt.quality < 0.5 ? 0 : 1;
    const LC = { lit: C.lit, s: C.s, ol: C.ol, hi: C.hi };
    for (const l of g.front) {
      const a = l.a + sway * (0.035 * Math.sin(t * 0.9 + l.ph) + 0.015 * Math.sin(t * 2.1 + l.ph * 1.7));
      bigLeaf(ctx, l.x, l.y, a, l.len, l.wid, LC);
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- lianas */
  function gibbonLiana(layout) {
    const N = norm(layout), { W, ins, play, portrait, vine } = N;
    if (!portrait) {
      const x0 = vine.x + 38, y0 = vine.y0 - 6, x1 = W + 14, y1 = play.y0 + 14, sag = 46;
      return { x0, y0, x1, y1, sag, y: (y0 + y1) / 2 + sag };
    }
    const x0 = -14, x1 = W + 14, y0 = play.y0 + 8, y1 = play.y0 + 2, sag = 40;
    return { x0, y0, x1, y1, sag, y: (y0 + y1) / 2 + sag };
  }
  /** y of the gibbon liana at x (quadratic sag) */
  function yAt(layout, x) { const l = gibbonLiana(layout), u = clamp((x - l.x0) / (l.x1 - l.x0), 0, 1); return l.y0 + (l.y1 - l.y0) * u + 4 * l.sag * u * (1 - u); }
  function lianaPlan(layout) {
    const N = norm(layout), { W, H, ins, play, portrait, hud } = N;
    const l = gibbonLiana(layout);
    const strands = [];
    const hb = (hud && hud.y + hud.h) || ins.top + 96;
    if (!portrait) {
      strands.push({ x: W - ins.right - 22, y0: -6, y1: Math.max(hb + 90, play.y0 + 70), ph: 0.4 });
      const sx = l.x1 - 80; strands.push({ x: sx, y0: yAt(layout, sx), y1: yAt(layout, sx) + 64, ph: 2.1 });
    } else {
      strands.push({ x: ins.left + 20, y0: -6, y1: play.y0 + 96, ph: 1.1 });
      strands.push({ x: W - ins.right - 20, y0: hb - 4, y1: play.y0 + 70, ph: 2.6 });
      const sx = l.x0 + 120; strands.push({ x: sx, y0: yAt(layout, sx), y1: yAt(layout, sx) + 48, ph: 0.2 });
    }
    return { l, strands };
  }
  function lianaLeaves(ctx, pts, C, every, s) {
    for (let i = every; i < pts.length - 1; i += every) {
      const p = pts[i], q = pts[i + 1], a = Math.atan2(q[1] - p[1], q[0] - p[0]), side = (i / every) % 2 ? 1 : -1;
      leafShape(ctx, p[0], p[1], a + side * 1.0, 15 * s, 5.5 * s); ctx.fillStyle = side > 0 ? C.leaf : C.leafSh; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = C.ol; ctx.stroke();
    }
  }
  function drawLianas(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, P = lianaPlan(layout);
    const C = { line: grade(WOOD.liana, mi), ol: grade(WOOD.lianaOl, mi), leaf: grade(WOOD.lianaLeaf, mi), leafSh: grade(WOOD.liana, mi) };
    if (mi === 3) { C.line = mix(C.line, '#5E7F86', 0.25); C.leaf = mix(C.leaf, '#6F95A0', 0.25); }
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // the gibbon liana (a gentle breathing sag)
    const l = P.l, n = 28, pts = [];
    const sg = l.sag + 2.5 * Math.sin(t * 0.7);
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push([l.x0 + (l.x1 - l.x0) * u, l.y0 + (l.y1 - l.y0) * u + 4 * sg * u * (1 - u)]); }
    for (const [col, w] of [[C.ol, 7.5], [C.line, 4.5]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.stroke(); }
    ctx.strokeStyle = rgba(C.leaf, 0.8); ctx.lineWidth = 1.5; ctx.beginPath();   // a twist line
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[i + 1]; ctx.moveTo(p[0] + 2, p[1] - 1.5); ctx.lineTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 1.5); }
    ctx.stroke();
    lianaLeaves(ctx, pts, C, 2, 1);
    // hanging strands
    for (const s of P.strands) {
      const sp = [], m = 12, sw = 6 * Math.sin(t * 0.8 + s.ph);
      for (let i = 0; i <= m; i++) { const u = i / m; sp.push([s.x + Math.sin(u * 3 + s.ph) * 5 + sw * u * u, s.y0 + (s.y1 - s.y0) * u]); }
      for (const [col, w] of [[C.ol, 6], [C.line, 3.4]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1]); for (const p of sp) ctx.lineTo(p[0], p[1]); ctx.stroke(); }
      lianaLeaves(ctx, sp, C, 2, 0.9);
      const e = sp[m]; leafShape(ctx, e[0], e[1] - 2, Math.PI / 2 + sw * 0.03, 18, 7); ctx.fillStyle = C.leaf; ctx.fill(); ctx.strokeStyle = C.ol; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- public */
  function homeProps(layout) { if (!layout || !layout.W) return []; return plan(layout).props.map(p => Object.assign({}, p)); }
  function keepBoxes(layout) { if (!layout || !layout.W) return []; return plan(layout).keep.map(k => Object.assign({}, k)); }
  function toucanPerch(layout) { if (!layout || !layout.W) return null; const p = plan(layout).perch; return { x: p.x, y: p.y }; }

  BJ.CanopyArt = {
    drawCanopy, drawLianas, homeProps, keepBoxes, gibbonLiana, yAt, toucanPerch,
    COLORS: MOODS.reduce((o, m, i) => (o[m] = CAN[i], o), {}), WOOD, MOODS,
    _plan: plan, _norm: norm,
    _reset() { PLANS = new Map(); CACHE = new Map(); },
  };
})(typeof window !== 'undefined' ? (window.BJ = window.BJ || {}) : (globalThis.BJ = globalThis.BJ || {}));
