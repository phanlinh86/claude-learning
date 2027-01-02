/* KG.GardenArt (Mika's Garden Rocket) — the near back garden along the bottom + Mika's home corner, pure canvas code
 * (DESIGN §00 GARDEN DELTA, §2, §3, §4.4). Every export name and return shape of the city version is kept.
 *
 *   KG.GardenArt.drawCanopy(ctx, layout, mood, opt)  the garden foreground: a long rounded trimmed hedge whose top sits around
 *       layout.canopyY (−17 … +5, seeded bumps; the giant flowers grow up from behind it), a cream picket fence in front of it in
 *       places, flower beds with small pale flowers, seasonal shrubs, terracotta pots, a stone birdbath, a wheelbarrow, a lawn
 *       with round stepping stones at the bottom and puddles (opt.rain 0..1 → a soft shimmer + small expanding rings);
 *       AND Mika's home corner in layout.home: a big old tree stump under the launch deck (layout.platform; IsleArt.drawPlatform
 *       draws the deck itself when opt.noPlatform), a little potting shed (sage-grey planks, a muted brown-plum gable roof, a
 *       window that glows warm in winter, pots by the door; landscape: behind the rocket, its roof above the rocket's keep box;
 *       portrait: right of the pad on the lawn) and a pergola post with an arm whose hook holds the jar string at
 *       (vine.x, vine.y0) (landscape: at the left screen edge; portrait: at the right edge, tall enough to carry the washing line).
 *       The shed roof, pots and perch never enter the pad keep box (pad.x ± 90, from the deck up to pad.y − rocketH − 30) nor
 *       the vine box (vine ± 36 px, slots + jars + 12); parts drawn behind the rocket / jars (props with behind: true) may.
 *       Seasons: spring blossom shrubs + fresh hedge, summer lush, autumn ochre / amber shrubs + leaves on the lawn, winter snow on
 *       the hedge top, fence, pots, shed roof and lawn (frozen puddles), the shed window lit.
 *       opt = { t (s), night 0..1 (default 1 at winter, else 0: the shed window glows warm), rain 0..1 (weather.ambient.rain: puddle
 *       rings + shimmer), quality (< 0.5: no rings), alpha (mood crossfade), dpr (device px per logical px, default 1),
 *       noPlatform (true: skip the deck under the pad — render draws KG.IsleArt.drawPlatform instead) }.
 *       The static part is cached per (layout geometry, mood, dpr, noPlatform) as offscreen bitmaps (the garden band + the home
 *       corner above it; ≤ 6 entries, so a crossfade keeps both moods); a frame draws the bitmaps + puddle rings + window glow.
 *   KG.GardenArt.drawLianas(ctx, layout, mood, opt)  the washing line across the top band (= possumLiana(layout)) between two
 *       posts at the screen edges (landscape: from the pergola arm to a pole at the right edge; portrait: pole to pergola post),
 *       with a few pegged little cloths (a striped tea towel, a sock, a dusty-teal cloth; winter: mittens) near the edges only,
 *       never in the sky centre; gentle sway. opt = { t, alpha }.
 *   KG.GardenArt.homeProps(layout) → [{kind, x, y, w, h, behind?}]  the placed home-corner parts (boxes, logical px). Kinds:
 *       hut (the shed roof), trunk (the stump, the shed walls, the pergola post), branch (the pergola arm), platform, pots, perch
 *       (the robin's box above its perch) — behind: true parts are drawn behind the jars and the rocket.
 *   KG.GardenArt.keepBoxes(layout) → [{n:'pad'|'vine', x, y, w, h}]  the boxes the props stay out of.
 *   KG.GardenArt.possumLiana(layout) → {x0, x1, y0, y1, sag, y}  the washing line the possum swings along: a quadratic sag
 *       from (x0, y0) to (x1, y1) whose middle hangs `sag` px lower; y = the middle's y. yAt(L, x) gives the line's y at x.
 *   KG.GardenArt.robinPerch(layout) → {x, y}  where the robin's feet go: the finial on the shed roof's apex, clear of the jars and
 *       the pad box.
 *   KG.GardenArt.COLORS (per mood: hedge), HOME (= WOOD, the home-corner palette), MOODS, _reset().
 * mood: 'spring'|'summer'|'autumn'|'winter' or 0..3. Layout: world.layout (home / camp as {x0,x1,y0,y1} or {x,y,w,h}; canopyY,
 * pad, platform, vine, rocketH, play, ins). Missing fields fall back to the DESIGN §2 formulas. Node-safe at load (no DOM until
 * drawing; no canvas available → draws live, uncached).
 */
(function (KG) {
  'use strict';
  const MOODS = ['spring', 'summer', 'autumn', 'winter'];
  const TAU = Math.PI * 2;
  const mIndex = m => (typeof m === 'number' ? ((Math.round(m) % 4) + 4) % 4 : Math.max(0, MOODS.indexOf(m)));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const mix = (a, b, t) => '#' + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
  const rgba = (h, a) => { const c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------------------------------------------------------------- palette (DESIGN §00, §3) */
  // the season wash over every colour (≈ tools/art_env.js GRADE, lighter so the foreground stays crisp)
  const GRADE = [['#FFE6D4', 0.04], ['#FFFFFF', 0], ['#E8C8A8', 0.06], ['#C9D5E4', 0.08]];
  const grade = (h, mi) => (GRADE[mi][1] ? mix(h, GRADE[mi][0], GRADE[mi][1]) : h);
  const HEDGE = [   // never answer green #4CC26B
    { c: '#8AA67A', s: '#789668', hi: '#A9C094', ol: '#5E7A52' },   // spring: fresh
    { c: '#7E9C72', s: '#6E8C66', hi: '#9CB68B', ol: '#56704E' },   // summer: lush (DESIGN)
    { c: '#96986C', s: '#83865E', hi: '#B0AF80', ol: '#62684A' },   // autumn: olive with ochre / amber patches
    { c: '#7F9384', s: '#6E8274', hi: '#98AA9B', ol: '#56695D' },   // winter: dark evergreen under snow
  ];
  const LAWN = [['#B3C48E', '#A1B37E', '#C6D3A4'], ['#A8BC86', '#96AB77', '#BDCD9D'], ['#BCB680', '#A9A371', '#CFCA95'], ['#EEF2F6', '#D8E1E9', '#FAFBFD']];
  const SHRUB = [
    { c: '#F1D3D3', s: '#E0BABA', hi: '#FBEAE6', ol: '#B4918D' },   // spring blossom (calmer than answer pink)
    { c: '#8FB07A', s: '#7B9C69', hi: '#AEC897', ol: '#5C7A4E' },   // summer green
    { c: '#C9A060', s: '#B8875A', hi: '#DDBE88', ol: '#86623E' },   // autumn ochre / amber (never answer orange)
    { c: '#86998B', s: '#748878', hi: '#9DAE9F', ol: '#56695D' },   // winter evergreen (+ snow)
  ];
  const FLOWERS = [['#F6EFE4', '#F1D3D3', '#E6DCEB', '#F3E6B8'], ['#F6EFE4', '#E6DCEB', '#F1D3D3', '#F3E6B8'], ['#EAD6B6', '#E6DCEB', '#DDC0A0', '#F2E6D2'], []];
  const LEAVES = ['#C9A060', '#B8875A', '#D3B27A', '#BF9A6A'];
  const HOME = {
    bark: '#8E6A50', barkSh: '#76563F', barkOl: '#56402F', barkHi: '#A8846A', ring: '#D9BE94', ringSh: '#C4A47A', moss: '#9DB78A',
    plank: '#B9C2B0', plankSh: '#A3AD9A', plankOl: '#6F7A68', plankHi: '#CDD4C5', base: '#C9BFB0', baseOl: '#8E8474',
    roof: '#9C6F5E', roofSh: '#87604F', roofOl: '#5E4238', roofHi: '#B48A78',
    door: '#7FA8A2', doorSh: '#6A938E', doorOl: '#4F7470', brass: '#D8C29A',
    frame: '#F3ECDF', frameOl: '#8E8474', glass: '#BFD0D4', glassSh: '#A6BCC2', glassHi: '#E6EFF0',
    wood: '#A9865F', woodSh: '#93714D', woodOl: '#6E5439', woodHi: '#C2A07A', iron: '#5C6266',
    deck: '#C9A577', deckSh: '#B48F62', deckOl: '#86653F', ringPaint: '#F3EBDA',
    pot: '#C4937A', potSh: '#B07A60', potOl: '#85573F', potRim: '#B98670', soil: '#8A6E58',
    plant: '#94AE82', plantSh: '#7D9870', plantOl: '#5E7650',
    stone: '#D6D0C4', stoneSh: '#BFB8AA', stoneOl: '#8E877A', water: '#C9DBE2', waterHi: '#EEF5F7',
    fence: '#EFE8DA', fenceSh: '#DCD3C2', fenceOl: '#A99C86',
    barrow: '#9FB7B2', barrowSh: '#86A09B', barrowOl: '#5E7470', tyre: '#6E6A66', handle: '#A9865F',
    puddle: '#C7D5DD', puddleSh: '#AFC0CA', puddleHi: '#EEF4F7', puddleOl: '#9EAAA6', ice: '#E4EEF4',
    bed: '#9C8068', bedSh: '#866C56', stepping: '#CFC6B6', steppingSh: '#B9AF9E', steppingOl: '#958B7A',
  };
  const SNOW = '#FAFCFE', SNOW_SH = '#D6E0EA', SNOW_OL = '#B9C7D6';
  const WARM = '#F6DCA0', WARM_HI = '#FFF2D2', GLOW = '#FBE3A6';
  const CLOTH = { cream: '#F3ECDF', creamOl: '#A99C86', teal: '#7FA8A2', tealOl: '#4F7470', sage: '#A9BB98', sageOl: '#6E8A5E', oat: '#E3D2B0', peg: '#C2A07A', pegOl: '#86653F', line: '#8E8474' };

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
    const vb = { x: v.x - 24 - 12, y: v.y0 - 12, w: 48 + 24, h: 46 + 56 * 3 + 60 + 24 };
    return [{ n: 'pad', x: p.x - 90, y: p.y - N.rocketH - 30, w: 180, h: N.rocketH + 30 }, { n: 'vine', x: vb.x, y: vb.y, w: vb.w, h: vb.h }];
  }
  function geomKey(L) {
    const N = norm(L), r = v => (v == null ? '' : Math.round(v));
    return [N.W, N.H, N.ins.left, N.ins.right, N.ins.top, N.ins.bottom, N.home.x0, N.home.x1, N.home.y0, N.canopyY, N.pad.x, N.pad.y,
      N.platform.x0, N.platform.x1, N.platform.y, N.vine.x, N.vine.y0, N.rocketH, N.play.y0].map(r).join(',');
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
  function addProp(g, kind, x, y, w, h, extra) { const p = Object.assign({ kind, x, y, w, h }, extra || {}); g.props.push(p); return p; }

  function makePlan(N) {
    const { W, H, ins, portrait, tall, home, canopyY, pad, platform } = N;
    const R = rng(0x6A4D ^ (W * 31 + H * 17));
    const keep = keepOf(N), padBox = keep[0], vineBox = keep[1];
    const sc = portrait ? (tall ? 1.3 : 1.2) : 1;     // prop scale (portrait has a deeper foreground band)
    const g = { N, keep, sc, props: [], fences: [], beds: [], shrubs: [], pots: [], stones: [], puddles: [], leaves: [], tufts: [], wins: [] };
    // ---- the hedge: top(x) = canopyY − 6 + two seeded waves + small rounded clipping bumps (range ≈ −17 … +5)
    const p1 = R() * TAU, p2 = R() * TAU, l1 = 380 + R() * 160, l2 = 150 + R() * 60, ph = R() * 30;
    const top = x => canopyY - 6 + 6.5 * Math.sin(TAU * x / l1 + p1) + 3.5 * Math.sin(TAU * x / l2 + p2) - 3 * Math.abs(Math.sin(Math.PI * (x + ph) / 26));
    const depth = portrait ? Math.round(64 * sc) : 42;
    g.hedge = { top, bot: canopyY + depth };
    g.lawnTop = canopyY + depth - 4;
    g.ground = H - ins.bottom;                              // the bottom of the safe area (props stand near it)
    // ---- Mika's home corner first (the garden features keep clear of it)
    if (!portrait) planLandscape(g, N, padBox, vineBox); else planPortrait(g, N, padBox, vineBox);
    // ---- open ranges for the garden dressing (x intervals where the foreground is free)
    const blocks = [];
    if (!portrait) blocks.push([-100, home.x1 + 6]);
    else { blocks.push([g.stump.x - g.stump.rx - 8, g.stump.x + g.stump.rx + 8]); blocks.push([g.shed.x0 - 14, g.shed.x1 + 14]); blocks.push([g.pergola.x - 16, W + 100]); }
    const free = (a, b) => !blocks.some(([x0, x1]) => a < x1 && b > x0);
    const lawnMid = (g.lawnTop + Math.min(H, g.ground + 10)) / 2;
    // ---- picket fence stretches in front of the hedge + flower beds where there is no fence
    const fx0 = portrait ? 0 : home.x1 - 20, span = W - fx0;
    const fr = portrait ? [[0.0, 0.2], [0.52, 0.78]] : [[0.13, 0.42], [0.6, 0.86]];
    for (const [a, b] of fr) g.fences.push({ x0: Math.round(fx0 + a * span), x1: Math.round(fx0 + b * span) });
    const bedsAt = portrait ? [[0.2, 0.52], [0.78, 1.02]] : [[0.0, 0.13], [0.42, 0.6], [0.86, 1.02]];
    for (const [a, b] of bedsAt) { const x0 = Math.round(fx0 + a * span) - 4, x1 = Math.round(fx0 + b * span) + 4; g.beds.push({ x0, x1, seed: (R() * 1e9) | 0 }); }
    // ---- seasonal round shrubs in front of the hedge (their tops stay ≥ canopyY − 20)
    const shrubAt = portrait ? [0.08, 0.6, 0.92] : [0.05, 0.5, 0.95];
    for (const a of shrubAt) { const x = fx0 + a * span, r = Math.round((portrait ? 22 : 17) * (0.9 + R() * 0.25)); if (free(x - r, x + r)) g.shrubs.push({ x, y: g.lawnTop + 2, r, seed: (R() * 1e9) | 0 }); }
    // ---- birdbath, wheelbarrow, pot groups
    if (!portrait) {
      g.birdbath = { x: fx0 + 0.3 * span, y: g.lawnTop + 12 };
      g.barrow = { x: fx0 + 0.74 * span, y: g.lawnTop + 14, dir: -1 };
      for (const a of [0.11, 0.55, 0.9]) g.pots.push({ x: fx0 + a * span, y: g.lawnTop + 10, n: 2 + ((R() * 2) | 0), seed: (R() * 1e9) | 0 });
    } else {
      const a = g.shed.x1 + 22, b = g.pergola.x - 22;
      if (b - a >= 70 * sc) g.birdbath = { x: a + 30 * sc, y: g.ground - 30 * sc };
      if (b - a >= 136 * sc) g.barrow = { x: b - 30 * sc, y: g.ground - 8 * sc, dir: -1 };
      else if (b - a >= 110 * sc) g.pots.push({ x: b - 24 * sc, y: g.ground - 12 * sc, n: 2, seed: (R() * 1e9) | 0 });
    }
    // ---- stepping stones along the lawn + puddles between them (portrait: a little path too)
    const sy = portrait ? g.ground - 8 : lawnMid + 2;
    const srx = portrait ? 24 : 17, sry = portrait ? 8 : 5.5;
    let k = 0;
    for (let x = (portrait ? 30 : home.x1 + 30) + R() * 20; x < W + 20; x += (portrait ? 84 : 74) + R() * 16, k++) {
      if (portrait && !free(x - srx, x + srx) && !(x > g.shed.x0 - 14 && x < g.shed.x1 + 14)) continue;
      g.stones.push({ x, y: sy + (k % 2 ? 2 : -1.5), rx: srx * (0.9 + R() * 0.2), ry: sry * (0.9 + R() * 0.2) });
    }
    if (portrait) { const dx = g.shed.doorX; for (let i = 0; i < 2; i++) g.stones.push({ x: dx + (i ? 30 : 8), y: g.shed.ground + 14 + i * 22, rx: srx * 0.85, ry: sry * 0.85 }); }
    if (portrait) {
      const rx = 30 * sc, ry = 7 * sc;
      g.puddles.push({ x: (g.shed.x1 + g.pergola.x) / 2 - 10, y: g.ground - 4 * sc, rx, ry, ph: R() * 6 });
      g.puddles.push({ x: g.shed.cx + 44, y: g.shed.ground + 18 * sc, rx: rx * 0.8, ry: ry * 0.8, ph: R() * 6 });
    } else for (const a of [0.2, 0.47, 0.82]) {
      const x = fx0 + a * span, rx = 26 * (0.85 + R() * 0.3), ry = 5.5, y = lawnMid + 3;
      const s = g.stones.find(q => Math.abs(q.x - x) < q.rx + rx + 4);
      g.puddles.push({ x: s ? s.x + s.rx + rx + 8 : x, y, rx, ry, ph: R() * 6 });
    }
    // ---- grass tufts + autumn leaves on the lawn
    for (let x = R() * 30; x < W; x += 26 + R() * 40) g.tufts.push({ x, y: g.lawnTop + 8 + R() * Math.max(4, Math.min(H, g.ground + 10) - g.lawnTop - 12), s: 0.8 + R() * 0.5 });
    for (let i = 0; i < Math.round(W / 38); i++) g.leaves.push({ x: R() * W, y: g.lawnTop + 6 + R() * Math.max(4, Math.min(H, g.ground + 8) - g.lawnTop - 8), a: R() * TAU, c: (R() * 4) | 0, s: 0.8 + R() * 0.5 });
    // ---- cache pieces: the band (full width) and the home corner above it
    const bandTop = Math.floor(Math.min(canopyY - 30, platform.y - 24));
    let x0 = 1e9, y0 = 1e9, x1 = -1e9;
    for (const p of g.props) if (p.y < bandTop && p.kind !== 'perch') { x0 = Math.min(x0, p.x - 24); y0 = Math.min(y0, p.y - 30); x1 = Math.max(x1, p.x + p.w + 24); }
    g.pieces = [{ x: 0, y: bandTop, w: W, h: H - bandTop }];
    if (x1 > x0) { x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W, Math.ceil(x1)); y0 = Math.max(0, Math.floor(y0)); if (bandTop - y0 > 2 && x1 - x0 > 2) g.pieces.push({ x: x0, y: y0, w: x1 - x0, h: bandTop - y0 }); }
    return g;
  }

  function planStump(g, N) {
    const { platform } = N, cx = (platform.x0 + platform.x1) / 2, hw = (platform.x1 - platform.x0) / 2;
    g.stump = { x: cx, top: platform.y + 9, rx: hw + 12, ry: 11, bw: hw * 0.62, base: Math.max(platform.y + 40, g.ground - 4) };
    addProp(g, 'trunk', cx - hw - 12, platform.y, 2 * hw + 24, g.stump.base - platform.y + 10, { behind: true });
    g.platform = { x0: platform.x0, x1: platform.x1, y: platform.y, th: 14 };
    addProp(g, 'platform', platform.x0, platform.y, platform.x1 - platform.x0, 16, { behind: true });
  }
  function planLandscape(g, N, padBox, vineBox) {
    const { H, ins, home, pad, vine, play } = N;
    planStump(g, N);
    // the pergola post at the left screen edge, its arm reaching past the vine hook (the washing line ties to its end)
    const px = Math.max(ins.left + 14, 12), armY = vine.y0 - 4, armX1 = vine.x + 44;
    g.pergola = { x: px, top: armY - 26, armY, armX0: px - 14, armX1, side: 1, ground: H + 4 };
    addProp(g, 'trunk', px - 8, armY - 26, 16, g.ground - armY + 30, { behind: true });
    addProp(g, 'branch', px - 14, armY - 14, armX1 - px + 14, 16, { behind: true });
    // the potting shed behind the deck: roof above the pad keep box, right of the vine box
    const sx0 = vineBox.x + vineBox.w + 14, sx1 = home.x1 - 12;
    const w = clamp(sx1 - sx0, 110, 210), x0 = sx1 - w, x1 = sx1;
    const eaves = padBox.y - 12, roofH = clamp(w * 0.34, 40, 62), apex = Math.max(play.y0 + 90, eaves - roofH);
    g.shed = { x0, x1, cx: (x0 + x1) / 2, eaves, apex, ground: g.ground - 10, doorX: clamp(pad.x, x0 + 26, x1 - 26), door: 'behind', winX: null, ov: 9 };
    // a side window right of the rocket when there is room (else only the round gable window)
    const wx = pad.x + 60; if (x1 - wx >= 34) g.shed.winX = (wx + x1 - 6) / 2;
    addProp(g, 'trunk', x0, eaves, w, g.shed.ground - eaves, { behind: true });
    addProp(g, 'hut', x0 - g.shed.ov, apex - 8, w + 2 * g.shed.ov, eaves - apex + 12);
    // pots under the jars, left of the pad box
    const pl = ins.left + 20, pr = padBox.x - 4;
    if (pr - pl > 30) { g.pots.push({ x: (pl + pr) / 2, y: g.ground - 4, n: 2, seed: 41, stack: true }); addProp(g, 'pots', pl, g.ground - 44, pr - pl, 44); }
    // the robin perches on the finial at the roof's apex
    g.perch = { x: g.shed.cx, y: apex - 6 };
    addProp(g, 'perch', g.perch.x - 50, g.perch.y - 88, 100, 88);
  }
  function planPortrait(g, N, padBox, vineBox) {
    const { W, H, ins, canopyY, pad, vine, play } = N;
    const sc = g.sc;
    planStump(g, N);
    // the tall pergola post at the right edge (also the washing line's right pole), its arm reaching left to the vine hook
    const px = W - ins.right - 14, armY = vine.y0 - 4, armX1 = vine.x - 30;
    g.pergola = { x: px, top: play.y0 - 6, armY, armX0: px + 14, armX1, side: -1, ground: H + 4 };
    addProp(g, 'trunk', px - 8, play.y0 - 6, 16, g.ground - play.y0 + 12, { behind: true });
    addProp(g, 'branch', armX1, armY - 14, px + 14 - armX1, 16, { behind: true });
    // the potting shed right of the pad box, standing on the lawn (its apex stays ≥ canopyY − 20)
    const a = padBox.x + padBox.w + 14, b = px - 34;
    const w = clamp(Math.min(172, (b - a) * 0.5), 120, 172), x0 = a + 6, x1 = x0 + w;
    const apex = canopyY - 18, roofH = clamp(w * 0.32, 44, 64), eaves = apex + roofH, ground = g.ground - Math.round(30 * sc);
    g.shed = { x0, x1, cx: (x0 + x1) / 2, eaves, apex, ground, doorX: x0 + w * 0.3, door: 'front', winX: x0 + w * 0.72, ov: 10 };
    addProp(g, 'trunk', x0, eaves, w, ground - eaves, { behind: true });
    addProp(g, 'hut', x0 - 10, apex - 8, w + 20, eaves - apex + 12);
    // pots left of the pad box
    const pl = ins.left + 6, pr = padBox.x - 6;
    if (pr - pl > 34) { g.pots.push({ x: (pl + pr) / 2, y: g.ground - 10, n: 2, seed: 43, stack: true }); addProp(g, 'pots', pl, g.ground - 56, pr - pl, 50); }
    g.perch = { x: g.shed.cx, y: apex - 6 };
    addProp(g, 'perch', g.perch.x - 50, g.perch.y - 88, 100, 88);
  }

  /* ---------------------------------------------------------------- drawing helpers */
  function rr(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function box(ctx, x, y, w, h, fill, ol, lw, r) { rr(ctx, x, y, w, h, r || 0); ctx.fillStyle = fill; ctx.fill(); if (ol) { ctx.strokeStyle = ol; ctx.lineWidth = lw || 2; ctx.lineJoin = 'round'; ctx.stroke(); } }
  function ellipse(ctx, x, y, rx, ry, fill, ol, lw) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); ctx.fillStyle = fill; ctx.fill(); if (ol) { ctx.strokeStyle = ol; ctx.lineWidth = lw || 2; ctx.stroke(); } }
  /** a snow cap lying on a flat top from x0 to x1 at y (rounded ends, soft drips) */
  function snowCap(ctx, x0, x1, y, th) {
    th = th || 6; const w = x1 - x0, n = Math.max(2, Math.round(w / 18));
    ctx.beginPath(); ctx.moveTo(x0 - 2, y + 1.5);
    ctx.quadraticCurveTo(x0 - 3, y - th, x0 + th * 0.8, y - th); ctx.lineTo(x1 - th * 0.8, y - th); ctx.quadraticCurveTo(x1 + 3, y - th, x1 + 2, y + 1.5);
    for (let i = n; i >= 0; i--) { const x = x0 + (i / n) * w; ctx.quadraticCurveTo(x + w / n * 0.5, y + 1 + (i % 2 ? th * 0.5 : th * 0.15), x, y + 1.5); }
    ctx.closePath(); ctx.fillStyle = SNOW; ctx.fill(); ctx.strokeStyle = SNOW_OL; ctx.lineWidth = 1.2; ctx.stroke();
  }
  /** a lumpy round bush (shade lumps + lit lumps + highlight) standing on y (bottom), radius r */
  function bush(ctx, x, y, r, C, mi, R, o) {
    o = o || {};
    const lumps = [[0, -0.62, 0.72], [-0.58, -0.36, 0.56], [0.58, -0.38, 0.56], [-0.28, -0.98, 0.5], [0.3, -0.96, 0.48]];
    const pts = lumps.map(([dx, dy, k]) => [x + dx * r, y + dy * r, k * r * (0.92 + R() * 0.14)]);
    ctx.fillStyle = grade(C.ol, mi); ctx.beginPath(); for (const [px, py, pr] of pts) { ctx.moveTo(px + pr + 2, py); ctx.arc(px, py, pr + 2, 0, TAU); } ctx.fill();
    ctx.fillStyle = grade(C.s, mi); ctx.beginPath(); for (const [px, py, pr] of pts) { ctx.moveTo(px + pr, py); ctx.arc(px, py, pr, 0, TAU); } ctx.fill();
    ctx.fillStyle = grade(C.c, mi); ctx.beginPath(); for (const [px, py, pr] of pts) { const cx = px - pr * 0.12, cy = py - pr * 0.16; ctx.moveTo(cx + pr * 0.76, cy); ctx.arc(cx, cy, pr * 0.76, 0, TAU); } ctx.fill();
    ctx.fillStyle = rgba(grade(C.hi, mi), 0.9); ctx.beginPath(); for (let i = 3; i < 5; i++) { const [px, py, pr] = pts[i]; ctx.moveTo(px - pr * 0.1 + pr * 0.32, py - pr * 0.3); ctx.ellipse(px - pr * 0.1, py - pr * 0.3, pr * 0.32, pr * 0.16, -0.5, 0, TAU); } ctx.fill();
    if (o.dots) for (let i = 0; i < o.dots.n; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.75; ctx.fillStyle = o.dots.c[i % o.dots.c.length]; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y - r * 0.6 + Math.sin(a) * d * 0.7, o.dots.r, 0, TAU); ctx.fill(); }
    if (mi === 3) { ctx.fillStyle = SNOW; ctx.beginPath(); for (let i of [0, 3, 4]) { const [px, py, pr] = pts[i]; ctx.moveTo(px + pr * 0.8, py - pr * 0.45); ctx.ellipse(px, py - pr * 0.55, pr * 0.8, pr * 0.38, 0, Math.PI, TAU); } ctx.fill(); }
  }
  function smallFlower(ctx, x, y, r, col, ctr) {
    ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; ctx.moveTo(x + Math.cos(a) * r * 0.62 + r * 0.5, y + Math.sin(a) * r * 0.62); ctx.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, 0, TAU); }
    ctx.fill(); ctx.fillStyle = ctr; ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, TAU); ctx.fill();
  }
  function pot(ctx, x, y, s, mi, R, plant) {
    // a terracotta pot standing on y (bottom centre), s = scale; plant: 'bush' | 'flower' | 'sprout' | null
    const w = 22 * s, h = 18 * s, rim = 5 * s;
    ctx.beginPath(); ctx.moveTo(x - w * 0.5, y - h + rim); ctx.lineTo(x - w * 0.36, y); ctx.lineTo(x + w * 0.36, y); ctx.lineTo(x + w * 0.5, y - h + rim); ctx.closePath();
    ctx.fillStyle = grade(HOME.pot, mi); ctx.fill(); ctx.strokeStyle = grade(HOME.potOl, mi); ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = grade(HOME.potSh, mi); ctx.beginPath(); ctx.moveTo(x + w * 0.2, y - h + rim); ctx.lineTo(x + w * 0.5, y - h + rim); ctx.lineTo(x + w * 0.36, y - 1); ctx.lineTo(x + w * 0.16, y - 1); ctx.closePath(); ctx.fill();
    if (plant && mi !== 3) {
      if (plant === 'bush') { ctx.fillStyle = grade(HOME.plantSh, mi); ctx.strokeStyle = grade(HOME.plantOl, mi); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x - 5 * s, y - h - 3 * s, 7 * s, 0, TAU); ctx.arc(x + 5 * s, y - h - 3.5 * s, 6.5 * s, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = grade(mi === 2 ? '#B8A468' : HOME.plant, mi); ctx.beginPath(); ctx.arc(x, y - h - 8 * s, 7.5 * s, 0, TAU); ctx.fill(); ctx.stroke(); }
      else if (plant === 'flower') { ctx.strokeStyle = grade(HOME.plantOl, mi); ctx.lineWidth = 1.6; ctx.beginPath(); for (const dx of [-5, 0, 5]) { ctx.moveTo(x + dx * s * 0.5, y - h + 2); ctx.lineTo(x + dx * s, y - h - 12 * s - Math.abs(dx)); } ctx.stroke(); const cols = FLOWERS[mi]; for (const [i, dx] of [[0, -5], [1, 0], [2, 5]]) smallFlower(ctx, x + dx * s, y - h - 12 * s - Math.abs(dx), 4.2 * s, grade(cols[(i + (R() * 4 | 0)) % cols.length], mi), grade('#E3CF8E', mi)); }
      else { ctx.fillStyle = grade(HOME.plant, mi); for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + d * 4 * s, y - h - 4 * s, 5 * s, 2.6 * s, d * -0.6, 0, TAU); ctx.fill(); } }
    } else if (plant && mi === 3) { ctx.strokeStyle = grade(HOME.woodOl, mi); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y - h + 2); ctx.lineTo(x - 4 * s, y - h - 9 * s); ctx.moveTo(x, y - h + 2); ctx.lineTo(x + 4 * s, y - h - 8 * s); ctx.stroke(); }
    box(ctx, x - w * 0.56, y - h, w * 1.12, rim + 1, grade(HOME.potRim, mi), grade(HOME.potOl, mi), 1.6, 1.5);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - w * 0.5, y - h + 1, w * 0.3, rim - 1.5);
    if (mi === 3) snowCap(ctx, x - w * 0.56, x + w * 0.56, y - h, 3.5 * s);
  }

  /* ---------------------------------------------------------------- the garden band */
  function lawn(ctx, g, mi) {
    const N = g.N, W = N.W, H = N.H, L = LAWN[mi], y0 = g.lawnTop - 8;
    ctx.fillStyle = grade(L[0], mi); ctx.fillRect(-2, y0, W + 4, H - y0 + 2);
    // mowing stripes (soft) + tufts
    ctx.fillStyle = rgba(grade(L[2], mi), mi === 3 ? 0.5 : 0.35);
    for (let x = -40; x < W + 40; x += 120) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + 60, y0); ctx.lineTo(x + 90, H + 2); ctx.lineTo(x + 30, H + 2); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = grade(L[1], mi); ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
    for (const t of g.tufts) { const s = t.s * (N.portrait ? 1.3 : 1); ctx.moveTo(t.x - 3 * s, t.y); ctx.lineTo(t.x - 4.5 * s, t.y - 5 * s); ctx.moveTo(t.x, t.y); ctx.lineTo(t.x, t.y - 6.5 * s); ctx.moveTo(t.x + 3 * s, t.y); ctx.lineTo(t.x + 4.5 * s, t.y - 5 * s); }
    ctx.stroke();
    if (mi === 2) for (const l of g.leaves) { ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.a); ctx.fillStyle = grade(LEAVES[l.c], mi); ctx.beginPath(); ctx.ellipse(0, 0, 5 * l.s, 2.6 * l.s, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(grade('#86623E', mi), 0.6); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-5 * l.s, 0); ctx.lineTo(5 * l.s, 0); ctx.stroke(); ctx.restore(); }
    if (mi <= 1) for (let i = 0; i < g.leaves.length; i += mi ? 3 : 2) { const l = g.leaves[i]; smallFlower(ctx, l.x, l.y, N.portrait ? 3.2 : 2.6, grade('#FBF6EC', mi), grade('#E8D79E', mi)); }
    // the soft shadow of the hedge on the lawn
    ctx.fillStyle = rgba(grade(L[1], mi), 0.7); ctx.fillRect(-2, g.hedge.bot - 6, W + 4, 6);
  }
  function steppingStones(ctx, g, mi) {
    for (const s of g.stones) {
      ellipse(ctx, s.x, s.y + 2, s.rx, s.ry, rgba(grade(HOME.steppingOl, mi), 0.35));
      ellipse(ctx, s.x, s.y, s.rx, s.ry, grade(mi === 3 ? '#F4F7FA' : HOME.stepping, mi), grade(HOME.steppingOl, mi), 1.6);
      if (mi !== 3) { ctx.fillStyle = grade(HOME.steppingSh, mi); ctx.beginPath(); ctx.ellipse(s.x + s.rx * 0.15, s.y + s.ry * 0.3, s.rx * 0.8, s.ry * 0.5, 0, 0, Math.PI); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(s.x - s.rx * 0.35, s.y - s.ry * 0.35, s.rx * 0.28, s.ry * 0.26, -0.2, 0, TAU); ctx.fill();
    }
  }
  function puddles(ctx, g, mi) {
    for (const p of g.puddles) {
      if (mi === 3) { ellipse(ctx, p.x, p.y, p.rx, p.ry, grade(HOME.ice, mi), grade(SNOW_OL, mi), 1.4); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p.x - p.rx * 0.5, p.y - p.ry * 0.1); ctx.lineTo(p.x - p.rx * 0.1, p.y - p.ry * 0.5); ctx.moveTo(p.x + p.rx * 0.05, p.y + p.ry * 0.3); ctx.lineTo(p.x + p.rx * 0.4, p.y - p.ry * 0.2); ctx.stroke(); continue; }
      ellipse(ctx, p.x, p.y + 1, p.rx + 2, p.ry + 1.5, rgba(grade(HOME.puddleOl, mi), 0.55));
      ellipse(ctx, p.x, p.y, p.rx, p.ry, grade(HOME.puddle, mi));
      ctx.fillStyle = grade(HOME.puddleSh, mi); ctx.beginPath(); ctx.ellipse(p.x, p.y - p.ry * 0.25, p.rx * 0.92, p.ry * 0.6, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = rgba(HOME.puddleHi, 0.85); ctx.beginPath(); ctx.ellipse(p.x - p.rx * 0.35, p.y + p.ry * 0.15, p.rx * 0.3, p.ry * 0.22, 0, 0, TAU); ctx.fill();
    }
  }
  function hedgePath(ctx, g, dy) {
    const N = g.N, h = g.hedge;
    ctx.beginPath(); ctx.moveTo(-6, h.bot + 4); ctx.lineTo(-6, h.top(-6) + dy);
    for (let x = -4; x <= N.W + 6; x += 4) ctx.lineTo(x, h.top(x) + dy);
    ctx.lineTo(N.W + 6, h.bot + 4); ctx.closePath();
  }
  function hedge(ctx, g, mi) {
    const N = g.N, W = N.W, h = g.hedge, C = HEDGE[mi], R = rng(0x4ED6 + W);
    hedgePath(ctx, g, -2); ctx.fillStyle = grade(C.ol, mi); ctx.fill();
    hedgePath(ctx, g, 0); ctx.fillStyle = grade(C.c, mi); ctx.fill();
    ctx.save(); hedgePath(ctx, g, 0); ctx.clip();
    // one-step shade on the lower half (wavy edge) + leafy cup texture
    const dep = h.bot - N.canopyY;
    ctx.fillStyle = grade(C.s, mi); ctx.beginPath(); ctx.moveTo(-6, h.bot + 6);
    for (let x = -6; x <= W + 6; x += 8) ctx.lineTo(x, h.top(x) + dep * 0.5 + 4 * Math.sin(x * 0.07));
    ctx.lineTo(W + 6, h.bot + 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(grade(C.ol, mi), 0.28); ctx.lineWidth = 1.4; ctx.beginPath();
    for (let y = N.canopyY - 10; y < h.bot; y += 9) for (let x = (y / 9 % 2) * 7 + R() * 4; x < W; x += 14 + R() * 6) { ctx.moveTo(x - 4, y); ctx.quadraticCurveTo(x, y + 4, x + 4, y); }
    ctx.stroke();
    ctx.strokeStyle = rgba(grade(C.hi, mi), 0.55); ctx.lineWidth = 1.2; ctx.beginPath();
    for (let y = N.canopyY - 8; y < N.canopyY + dep * 0.45; y += 11) for (let x = (y / 11 % 2) * 9 + R() * 6; x < W; x += 18 + R() * 8) { ctx.moveTo(x - 3.5, y + 2); ctx.quadraticCurveTo(x, y - 1.5, x + 3.5, y + 2); }
    ctx.stroke();
    // seasonal patches
    if (mi === 2) for (let x = R() * 40; x < W; x += 50 + R() * 70) { ctx.fillStyle = rgba(grade(R() < 0.5 ? '#C9A060' : '#B8875A', mi), 0.55); ctx.beginPath(); ctx.ellipse(x, h.top(x) + 10 + R() * dep * 0.4, 14 + R() * 12, 7 + R() * 5, 0, 0, TAU); ctx.fill(); }
    if (mi === 0) for (let x = R() * 20; x < W; x += 18 + R() * 30) smallFlower(ctx, x, h.top(x) + 6 + R() * dep * 0.5, 2.6, grade('#F6EAE6', mi), grade('#E8D7A0', mi));
    if (mi === 1) for (let x = R() * 30; x < W; x += 34 + R() * 50) smallFlower(ctx, x, h.top(x) + 8 + R() * dep * 0.5, 2.4, grade('#FBF6EC', mi), grade('#E8D79E', mi));
    ctx.restore();
    // the lit top edge (a soft highlight along the clipped top) + outline
    ctx.strokeStyle = rgba(grade(C.hi, mi), 0.95); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
    for (let x = -4; x <= W + 4; x += 4) { const y = h.top(x) + 3.5; if (x === -4) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    if (mi === 3) {   // a snow cap along the whole hedge top
      ctx.beginPath(); ctx.moveTo(-6, h.top(-6) + 4);
      for (let x = -6; x <= W + 6; x += 4) ctx.lineTo(x, h.top(x) - 3);
      for (let x = W + 6; x >= -6; x -= 6) ctx.lineTo(x, h.top(x) + 6 + 4 * Math.abs(Math.sin(x * 0.11)) + 3 * Math.abs(Math.sin(x * 0.047)));
      ctx.closePath(); ctx.fillStyle = SNOW; ctx.fill(); ctx.strokeStyle = SNOW_OL; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = rgba(SNOW_SH, 0.9); ctx.lineWidth = 1.5; ctx.beginPath(); for (let x = -4; x <= W + 4; x += 6) { const y = h.top(x) + 2.5; if (x === -4) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
    }
  }
  function beds(ctx, g, mi) {
    const N = g.N, y = g.lawnTop, s = N.portrait ? g.sc : 1;
    for (const b of g.beds) {
      const R = rng(b.seed);
      // the soil edge
      ctx.fillStyle = grade(mi === 3 ? '#E6ECF1' : HOME.bed, mi); ctx.beginPath(); ctx.moveTo(b.x0, y + 4); ctx.quadraticCurveTo(b.x0, y - 3, b.x0 + 10, y - 3); ctx.lineTo(b.x1 - 10, y - 3); ctx.quadraticCurveTo(b.x1, y - 3, b.x1, y + 4); ctx.closePath(); ctx.fill();
      if (mi === 3) { for (let x = b.x0 + 10; x < b.x1 - 6; x += 16 + R() * 10) { ctx.fillStyle = SNOW; ctx.beginPath(); ctx.ellipse(x, y - 4, 8 * s, 5 * s, 0, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = grade(HOME.woodOl, mi); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y - 8 * s); ctx.lineTo(x - 2, y - 14 * s); ctx.stroke(); } continue; }
      const cols = FLOWERS[mi];
      // leafy clumps + stems + small pale flowers (they sway only in the live layer: static here)
      for (let x = b.x0 + 8; x < b.x1 - 4; x += 9 + R() * 8) {
        const hh = (12 + R() * 12) * s;
        ctx.strokeStyle = grade(HOME.plantOl, mi); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 2, y - hh * 0.5, x + (R() - 0.5) * 4, y - hh); ctx.stroke();
        ctx.fillStyle = grade(R() < 0.5 ? HOME.plant : HOME.plantSh, mi); ctx.beginPath(); ctx.ellipse(x - 3, y - hh * 0.35, 4.5 * s, 2.2 * s, -0.5, 0, TAU); ctx.ellipse(x + 3.5, y - hh * 0.5, 4.5 * s, 2.2 * s, 0.5, 0, TAU); ctx.fill();
        if (R() < 0.8) smallFlower(ctx, x, y - hh, (3.6 + R() * 1.4) * s, grade(cols[(R() * cols.length) | 0], mi), grade(mi === 2 ? '#C9A868' : '#E3CF8E', mi));
      }
    }
  }
  function fence(ctx, g, mi) {
    const N = g.N, base = g.lawnTop + (N.portrait ? 6 : 3), s = N.portrait ? g.sc : 1, ph = Math.round(32 * s), pw = Math.round(9 * s), gap = Math.round(4 * s);
    const c = grade(HOME.fence, mi), sh = grade(HOME.fenceSh, mi), ol = grade(HOME.fenceOl, mi);
    for (const f of g.fences) {
      // two rails
      for (const ry of [base - ph * 0.72, base - ph * 0.3]) box(ctx, f.x0 - 2, ry, f.x1 - f.x0 + 4, 5 * s, sh, ol, 1.4, 1.5);
      for (let x = f.x0; x < f.x1 - pw * 0.5; x += pw + gap) {
        const top = base - ph;
        ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, top + pw * 0.55); ctx.lineTo(x + pw / 2, top); ctx.lineTo(x + pw, top + pw * 0.55); ctx.lineTo(x + pw, base); ctx.closePath();
        ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.fillStyle = sh; ctx.fillRect(x + pw * 0.62, top + pw * 0.6, pw * 0.3, base - top - pw * 0.6 - 1);
        if (mi === 3) { ctx.fillStyle = SNOW; ctx.beginPath(); ctx.moveTo(x - 1, top + pw * 0.62); ctx.lineTo(x + pw / 2, top - 2.5); ctx.lineTo(x + pw + 1, top + pw * 0.62); ctx.quadraticCurveTo(x + pw / 2, top + pw * 0.3, x - 1, top + pw * 0.62); ctx.fill(); }
      }
    }
  }
  function birdbath(ctx, b, mi, s) {
    const x = b.x, y = b.y, c = grade(HOME.stone, mi), sh = grade(HOME.stoneSh, mi), ol = grade(HOME.stoneOl, mi);
    ellipse(ctx, x, y + 1, 16 * s, 4 * s, rgba(ol, 0.3));
    box(ctx, x - 13 * s, y - 7 * s, 26 * s, 8 * s, c, ol, 1.6, 3);
    ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 7 * s); ctx.quadraticCurveTo(x - 3 * s, y - 24 * s, x - 7 * s, y - 38 * s); ctx.lineTo(x + 7 * s, y - 38 * s); ctx.quadraticCurveTo(x + 3 * s, y - 24 * s, x + 6 * s, y - 7 * s); ctx.closePath();
    ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = sh; ctx.fillRect(x + 1.5 * s, y - 34 * s, 3.5 * s, 26 * s);
    // the bowl
    ctx.beginPath(); ctx.moveTo(x - 24 * s, y - 42 * s); ctx.quadraticCurveTo(x - 20 * s, y - 34 * s, x, y - 34 * s); ctx.quadraticCurveTo(x + 20 * s, y - 34 * s, x + 24 * s, y - 42 * s); ctx.closePath();
    ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = ol; ctx.stroke();
    ellipse(ctx, x, y - 42 * s, 24 * s, 5 * s, c, ol, 1.6);
    ellipse(ctx, x, y - 42 * s, 19 * s, 3.4 * s, grade(mi === 3 ? HOME.ice : HOME.water, mi));
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(x - 7 * s, y - 42.5 * s, 5 * s, 1.2 * s, 0, 0, TAU); ctx.fill();
    if (mi === 3) snowCap(ctx, x - 24 * s, x - 8 * s, y - 43 * s, 3.5 * s);
  }
  function barrow(ctx, b, mi, s) {
    const x = b.x, y = b.y, d = b.dir || 1;
    const bc = grade(HOME.barrow, mi), bs = grade(HOME.barrowSh, mi), bo = grade(HOME.barrowOl, mi), hc = grade(HOME.handle, mi), ho = grade(HOME.woodOl, mi);
    ctx.save(); ctx.translate(x, y); ctx.scale(d * s, s);
    // handles + legs
    ctx.strokeStyle = ho; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(38, -24); ctx.moveTo(14, -12); ctx.lineTo(18, 0); ctx.stroke();
    ctx.strokeStyle = hc; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(38, -24); ctx.moveTo(14, -12); ctx.lineTo(18, 0); ctx.stroke();
    // the tray
    ctx.beginPath(); ctx.moveTo(-30, -30); ctx.lineTo(22, -30); ctx.lineTo(14, -10); ctx.lineTo(-20, -10); ctx.closePath();
    ctx.fillStyle = bc; ctx.fill(); ctx.strokeStyle = bo; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = bs; ctx.beginPath(); ctx.moveTo(-22, -18); ctx.lineTo(16, -18); ctx.lineTo(14, -10); ctx.lineTo(-20, -10); ctx.closePath(); ctx.fill();
    box(ctx, -32, -33, 56, 5, mix(bc, '#FFFFFF', 0.2), bo, 1.6, 2);
    // contents: soil + a few leaves / snow
    if (mi === 3) snowCap(ctx, -30, 22, -33, 5);
    else { ctx.fillStyle = grade(mi === 2 ? '#C9A060' : HOME.plant, mi); for (const [lx, r] of [[-18, 6], [-8, 7], [4, 6]]) { ctx.beginPath(); ctx.arc(lx, -35, r, Math.PI, TAU); ctx.fill(); } }
    // the wheel
    ellipse(ctx, -24, -7, 8, 8, grade(HOME.tyre, mi)); ellipse(ctx, -24, -7, 3.2, 3.2, grade('#B9B2A6', mi));
    ctx.restore();
  }
  function potGroup(ctx, p, mi, s) {
    const R = rng(p.seed), kinds = ['bush', 'flower', 'sprout'];
    if (p.stack) {   // a little stack of pots (home corner): two standing + one small on top of an upturned one
      pot(ctx, p.x - 11 * s, p.y, 1.1 * s, mi, R, 'flower');
      pot(ctx, p.x + 13 * s, p.y, 0.95 * s, mi, R, null);
      pot(ctx, p.x + 13 * s, p.y - 14 * s, 0.7 * s, mi, R, 'sprout');
      return;
    }
    for (let i = 0; i < p.n; i++) pot(ctx, p.x + (i - (p.n - 1) / 2) * 24 * s, p.y + (i % 2) * 2, (0.85 + (i % 2) * 0.2) * s, mi, R, kinds[(i + p.seed) % 3]);
  }

  /* ---------------------------------------------------------------- Mika's home corner */
  function stump(ctx, st, mi) {
    const { x, top, rx, ry, bw, base } = st;
    const c = grade(HOME.bark, mi), sh = grade(HOME.barkSh, mi), ol = grade(HOME.barkOl, mi), hi = grade(HOME.barkHi, mi);
    // roots spreading onto the lawn + the body (tapering in, then flaring)
    ctx.beginPath();
    ctx.moveTo(x - rx * 0.92, top);
    ctx.quadraticCurveTo(x - bw * 1.02, top + (base - top) * 0.45, x - bw * 1.15, base - 10);
    ctx.quadraticCurveTo(x - bw * 1.55, base - 2, x - bw * 1.75, base + 2);
    ctx.lineTo(x - bw * 1.05, base + 2); ctx.quadraticCurveTo(x - bw * 0.7, base - 6, x - bw * 0.35, base + 3);
    ctx.lineTo(x + bw * 0.3, base + 3); ctx.quadraticCurveTo(x + bw * 0.75, base - 6, x + bw * 1.1, base + 2);
    ctx.lineTo(x + bw * 1.8, base + 2); ctx.quadraticCurveTo(x + bw * 1.5, base - 3, x + bw * 1.15, base - 10);
    ctx.quadraticCurveTo(x + bw * 1.02, top + (base - top) * 0.45, x + rx * 0.92, top);
    ctx.closePath();
    ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = sh; ctx.fillRect(x + bw * 0.45, top, rx + bw, base - top + 6);
    ctx.strokeStyle = rgba(ol, 0.55); ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
    for (const k of [-0.75, -0.4, -0.05, 0.3, 0.62, 0.9]) { const x0 = x + k * bw; ctx.moveTo(x0 + k * 10, top + 8); ctx.quadraticCurveTo(x0 + k * 4 + 3, (top + base) / 2, x0 + k * 18, base - 2); }
    ctx.stroke();
    ctx.strokeStyle = rgba(hi, 0.8); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x - bw * 0.62, top + 14); ctx.quadraticCurveTo(x - bw * 0.7, (top + base) / 2, x - bw * 0.84, base - 10); ctx.stroke();
    // moss at the foot (snow in winter)
    ctx.fillStyle = mi === 3 ? SNOW : grade(HOME.moss, mi); ctx.beginPath(); for (let i = -3; i <= 3; i++) { const mx = x + i * bw * 0.42; ctx.moveTo(mx + 9, base + 2); ctx.ellipse(mx, base + 2, 11, 5, 0, Math.PI, TAU); } ctx.fill();
    ctx.restore();
    // the cut top with rings (its rim peeks out beside the deck)
    ellipse(ctx, x, top, rx, ry, grade(HOME.ring, mi), ol, 2.4);
    ctx.strokeStyle = grade(HOME.ringSh, mi); ctx.lineWidth = 1.5;
    for (const k of [0.8, 0.6, 0.4, 0.2]) { ctx.beginPath(); ctx.ellipse(x + 2, top, rx * k, ry * k, 0, 0, TAU); ctx.stroke(); }
    ctx.strokeStyle = sh; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, top, rx - 2, ry - 1.5, 0, 0.15, Math.PI - 0.15); ctx.stroke();
    if (mi === 3) { snowCap(ctx, x - rx, x - rx + 26, top - 2, 4); snowCap(ctx, x + rx - 26, x + rx, top - 2, 4); }
  }
  function pergola(ctx, p, mi, N) {
    const c = grade(HOME.wood, mi), sh = grade(HOME.woodSh, mi), ol = grade(HOME.woodOl, mi), hi = grade(HOME.woodHi, mi), v = N.vine;
    const pw = 14, x = p.x, top = p.top, ground = p.ground;
    // the post
    box(ctx, x - pw / 2, top, pw, ground - top, c, ol, 2.2, 2);
    ctx.fillStyle = sh; ctx.fillRect(x + pw * 0.12, top + 2, pw * 0.34, ground - top - 4);
    ctx.fillStyle = rgba(hi, 0.8); ctx.fillRect(x - pw * 0.34, top + 3, 2.2, ground - top - 6);
    box(ctx, x - pw / 2 - 3, top - 7, pw + 6, 9, c, ol, 2, 2.5);
    // the arm (a beam) + a diagonal brace
    const ax0 = Math.min(p.armX0, p.armX1), ax1 = Math.max(p.armX0, p.armX1), by = p.armY - 12;
    box(ctx, ax0, by, ax1 - ax0, 12, c, ol, 2.2, 2.5);
    ctx.fillStyle = sh; ctx.fillRect(ax0 + 2, by + 8, ax1 - ax0 - 4, 3);
    const s = p.side, bx = x + s * 22;
    ctx.strokeStyle = ol; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + s * 4, p.armY + 22); ctx.lineTo(bx, p.armY - 1); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(x + s * 4, p.armY + 22); ctx.lineTo(bx, p.armY - 1); ctx.stroke();
    // beam end cut in a soft curve
    const ex = p.armX1; ctx.fillStyle = ol; ctx.beginPath(); ctx.arc(ex, by + 6, 2.2, 0, TAU); ctx.fill();
    // the hook at (vine.x, vine.y0)
    ctx.strokeStyle = grade(HOME.iron, mi); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(v.x, p.armY); ctx.lineTo(v.x, v.y0 - 1); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(v.x, v.y0 + 1.5, 2.6, 0, TAU); ctx.stroke();
    // climbing ivy spiralling up the post + along the arm (autumn: ochre; winter: bare twine)
    const R = rng(0x1B7 + Math.round(x));
    const lc = mi === 2 ? ['#C9A060', '#B8875A', '#A9A870'] : mi === 3 ? null : ['#8FAE78', '#7D9870', '#A2BE8C'];
    ctx.strokeStyle = grade(mi === 3 ? '#8C7A62' : HOME.plantOl, mi); ctx.lineWidth = 1.6; ctx.beginPath();
    const y0 = Math.max(top + 20, ground - (ground - top) * 0.92);
    for (let y = ground - 4; y > y0; y -= 4) { const xx = x + Math.sin(y * 0.09) * (pw * 0.55); if (y === ground - 4) ctx.moveTo(xx, y); else ctx.lineTo(xx, y); }
    ctx.stroke();
    if (lc) for (let y = ground - 10; y > y0; y -= 11 + R() * 8) { const xx = x + Math.sin(y * 0.09) * (pw * 0.55), d = R() < 0.5 ? -1 : 1; ctx.fillStyle = grade(lc[(R() * lc.length) | 0], mi); ctx.beginPath(); ctx.ellipse(xx + d * 5, y, 5.5, 3, d * 0.6, 0, TAU); ctx.fill(); if (mi === 0 && R() < 0.3) smallFlower(ctx, xx - d * 4, y - 3, 3.4, grade('#F4E2DE', mi), grade('#E3CF8E', mi)); }
    if (lc) for (let xx = ax0 + 8; xx < ax1 - 8; xx += 12 + R() * 8) { if (Math.abs(xx - v.x) < 10) continue; ctx.fillStyle = grade(lc[(R() * lc.length) | 0], mi); ctx.beginPath(); ctx.ellipse(xx, by + 12 + R() * 3, 5, 2.8, R() - 0.5, 0, TAU); ctx.fill(); }
    if (mi === 3) { snowCap(ctx, ax0, ax1, by, 5); snowCap(ctx, x - pw / 2 - 3, x + pw / 2 + 3, top - 7, 4); }
  }
  function shed(ctx, s, mi, g) {
    const { x0, x1, cx, eaves, apex, ground, ov } = s, w = x1 - x0, win = mi === 3;
    const c = grade(HOME.plank, mi), sh = grade(HOME.plankSh, mi), ol = grade(HOME.plankOl, mi), hi = grade(HOME.plankHi, mi);
    // the walls (vertical planks) + the gable (horizontal boards)
    const body = () => { ctx.beginPath(); ctx.moveTo(x0, ground); ctx.lineTo(x0, eaves); ctx.lineTo(cx, apex + 6); ctx.lineTo(x1, eaves); ctx.lineTo(x1, ground); ctx.closePath(); };
    body(); ctx.fillStyle = c; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ctx.fillStyle = sh; ctx.fillRect(x1 - w * 0.2, apex, w * 0.2 + 2, ground - apex + 2);
    ctx.fillStyle = rgba(grade(HOME.plankOl, mi), 0.18); ctx.fillRect(x0, eaves, w, 10);
    ctx.strokeStyle = rgba(ol, 0.45); ctx.lineWidth = 1.3; ctx.beginPath();
    for (let x = x0 + 12; x < x1 - 2; x += 12) { ctx.moveTo(x, eaves + 2); ctx.lineTo(x, ground); }
    for (let y = eaves - 9; y > apex + 8; y -= 9) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
    ctx.stroke();
    ctx.strokeStyle = rgba(hi, 0.9); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0 + 4, eaves + 6); ctx.lineTo(x0 + 4, ground - 4); ctx.stroke();
    ctx.restore();
    body(); ctx.strokeStyle = ol; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    // a stone base strip
    box(ctx, x0 - 3, ground - 9, w + 6, 10, grade(HOME.base, mi), grade(HOME.baseOl, mi), 1.6, 2);
    // the door (landscape: behind the rocket; still drawn so the rocket stands at it)
    const dw = clamp(w * 0.26, 34, 48), dh = Math.min((ground - eaves) * 0.8, 120), dx = s.doorX - dw / 2, dy = ground - 9 - dh;
    box(ctx, dx - 3, dy - 3, dw + 6, dh + 4, grade(HOME.frame, mi), grade(HOME.frameOl, mi), 1.6, 2);
    box(ctx, dx, dy, dw, dh, grade(HOME.door, mi), grade(HOME.doorOl, mi), 2, 1.5);
    ctx.strokeStyle = grade(HOME.doorSh, mi); ctx.lineWidth = 1.4; ctx.beginPath();
    for (let x = dx + dw / 3; x < dx + dw - 2; x += dw / 3) { ctx.moveTo(x, dy + 2); ctx.lineTo(x, dy + dh - 2); }
    ctx.stroke();
    ctx.strokeStyle = grade(HOME.doorOl, mi); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(dx + 3, dy + dh * 0.22); ctx.lineTo(dx + dw - 3, dy + dh * 0.22); ctx.moveTo(dx + 3, dy + dh * 0.78); ctx.lineTo(dx + dw - 3, dy + dh * 0.78); ctx.moveTo(dx + 4, dy + dh * 0.76); ctx.lineTo(dx + dw - 4, dy + dh * 0.25); ctx.stroke();
    ctx.fillStyle = grade(HOME.brass, mi); ctx.beginPath(); ctx.arc(dx + dw - 7, dy + dh * 0.52, 2.6, 0, TAU); ctx.fill();
    s.doorBox = { x: dx, y: dy, w: dw, h: dh };
    // the side window (four panes, cream frame, a flower box under it)
    if (s.winX != null) {
      const ww = clamp(w * 0.2, 26, 40), wh = ww * 0.9, wx = s.winX - ww / 2, wy = eaves + Math.max(14, (ground - eaves) * 0.18);
      windowAt(ctx, wx, wy, ww, wh, mi, win);
      g.wins.push({ x: wx, y: wy, w: ww, h: wh, hut: true });
      // the flower box
      const by = wy + wh + 4;
      box(ctx, wx - 4, by, ww + 8, 8, grade(HOME.wood, mi), grade(HOME.woodOl, mi), 1.5, 2);
      if (!win) { const cols = FLOWERS[mi]; ctx.fillStyle = grade(HOME.plant, mi); ctx.beginPath(); for (let i = 0; i < 4; i++) { const px = wx + (i + 0.5) * ww / 4; ctx.moveTo(px + 4.5, by); ctx.arc(px, by - 1, 4.5, 0, TAU); } ctx.fill(); for (let i = 0; i < 3; i++) smallFlower(ctx, wx + (i + 0.8) * ww / 3.4, by - 4, 3, grade(cols[i % cols.length], mi), grade('#E3CF8E', mi)); }
      else snowCap(ctx, wx - 4, wx + ww + 4, by, 3.5);
    }
    // the round gable window (lit in winter)
    const gr = clamp(w * 0.07, 7, 12), gy = apex + (eaves - apex) * 0.58;
    if (eaves - apex > gr * 2 + 14) {
      ellipse(ctx, cx, gy, gr + 3, gr + 3, grade(HOME.frame, mi), grade(HOME.frameOl, mi), 1.6);
      ellipse(ctx, cx, gy, gr, gr, win ? WARM : grade(HOME.glass, mi));
      ctx.strokeStyle = grade(HOME.frame, mi); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(cx - gr, gy); ctx.lineTo(cx + gr, gy); ctx.moveTo(cx, gy - gr); ctx.lineTo(cx, gy + gr); ctx.stroke();
      g.wins.push({ x: cx - gr, y: gy - gr, w: 2 * gr, h: 2 * gr, round: true });
    }
    // the roof: a thick chevron of muted brown-plum boards (shingle lines), eaves overhang, a finial at the apex (the robin's perch)
    const th = 13, lx = x0 - ov, rx = x1 + ov, ly = eaves + 6;
    const k = (ly - apex) / (cx - lx);
    const roof = () => { ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(cx, apex); ctx.lineTo(rx, ly); ctx.lineTo(rx - th * 0.5, ly + th * 0.55); ctx.lineTo(cx, apex + th * 1.15); ctx.lineTo(lx + th * 0.5, ly + th * 0.55); ctx.closePath(); };
    roof(); ctx.fillStyle = grade(HOME.roof, mi); ctx.fill();
    ctx.save(); roof(); ctx.clip();
    ctx.fillStyle = grade(HOME.roofSh, mi); ctx.beginPath(); ctx.moveTo(cx, apex); ctx.lineTo(rx + 2, ly); ctx.lineTo(rx + 2, ly + th + 2); ctx.lineTo(cx, apex + th * 1.3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(grade(HOME.roofOl, mi), 0.5); ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 1; i < 12; i++) { const u = i / 12; for (const sd of [-1, 1]) { const px = cx + sd * u * (cx - lx), py = apex + u * (ly - apex); ctx.moveTo(px, py); ctx.lineTo(px - sd * th * 0.35, py + th); } }
    ctx.stroke();
    ctx.restore();
    roof(); ctx.strokeStyle = grade(HOME.roofOl, mi); ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = rgba(grade(HOME.roofHi, mi), 0.9); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - 6, apex + 5); ctx.lineTo(lx + 8, ly - 1); ctx.stroke();
    if (win) {   // snow along both slopes
      for (const sd of [-1, 1]) { const ex = sd < 0 ? lx : rx; ctx.beginPath(); ctx.moveTo(cx, apex - 5); ctx.lineTo(ex - sd * 2, ly - 4); ctx.lineTo(ex + sd * 1, ly + 1); ctx.quadraticCurveTo((cx + ex) / 2, (apex + ly) / 2 + 6, cx, apex + 4); ctx.closePath(); ctx.fillStyle = SNOW; ctx.fill(); ctx.strokeStyle = SNOW_OL; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
    // finial knob
    ellipse(ctx, cx, apex - 3, 4.5, 4.5, grade(HOME.wood, mi), grade(HOME.woodOl, mi), 1.8);
    void k;
    // pots by the door (portrait: beside it on the lawn)
    if (s.door === 'front') { const R = rng(77); pot(ctx, dx + dw + 16, ground - 2, 1.05 * g.sc, mi, R, 'flower'); pot(ctx, dx - 14, ground - 2, 0.85 * g.sc, mi, R, 'bush'); }
    else { const R = rng(79); pot(ctx, x1 - 14, ground + 6, 1.0, mi, R, 'bush'); }
  }
  function windowAt(ctx, x, y, w, h, mi, lit) {
    const fr = grade(HOME.frame, mi), ol = grade(HOME.frameOl, mi);
    box(ctx, x - 3, y - 3, w + 6, h + 6, fr, ol, 1.8, 3);
    rr(ctx, x, y, w, h, 2); ctx.fillStyle = lit ? WARM : grade(HOME.glass, mi); ctx.fill();
    ctx.save(); rr(ctx, x, y, w, h, 2); ctx.clip();
    if (lit) { ctx.fillStyle = rgba(WARM_HI, 0.75); ctx.fillRect(x, y + h * 0.55, w, h * 0.45); }
    else { ctx.fillStyle = grade(HOME.glassSh, mi); ctx.fillRect(x, y, w, h * 0.3); ctx.fillStyle = rgba(HOME.glassHi, 0.85); ctx.beginPath(); ctx.moveTo(x + w * 0.15, y + h); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x + w * 0.72, y); ctx.lineTo(x + w * 0.32, y + h); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = fr; ctx.lineWidth = Math.max(2, w * 0.09); ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.moveTo(x, y + h * 0.5); ctx.lineTo(x + w, y + h * 0.5); ctx.stroke();
  }
  function deck(ctx, p, mi) {
    // fallback launch deck (render normally draws IsleArt.drawPlatform instead): round planks + a painted cream ring
    const cx = (p.x0 + p.x1) / 2, hw = (p.x1 - p.x0) / 2;
    ellipse(ctx, cx, p.y + 8, hw, 10, grade(HOME.deckSh, mi), grade(HOME.deckOl, mi), 2.2);
    ellipse(ctx, cx, p.y + 2, hw, 10, grade(HOME.deck, mi), grade(HOME.deckOl, mi), 2.2);
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, p.y + 2, hw, 10, 0, 0, TAU); ctx.clip();
    ctx.strokeStyle = rgba(grade(HOME.deckOl, mi), 0.45); ctx.lineWidth = 1.2; ctx.beginPath(); for (let x = p.x0 + 18; x < p.x1; x += 18) { ctx.moveTo(x, p.y - 10); ctx.lineTo(x, p.y + 14); } ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = grade(HOME.ringPaint, mi); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.ellipse(cx, p.y + 2, hw * 0.5, 4.5, 0, 0, TAU); ctx.stroke();
    if (mi === 3) { snowCap(ctx, p.x0 + 4, p.x0 + 34, p.y - 2, 4); snowCap(ctx, p.x1 - 34, p.x1 - 4, p.y - 2, 4); }
  }

  /* ---------------------------------------------------------------- the static scene */
  function drawStatic(ctx, L, mi, noPlatform) {
    const g = plan(L), N = g.N, s = N.portrait ? g.sc : 1;
    g.wins = [];
    lawn(ctx, g, mi);
    steppingStones(ctx, g, mi);
    puddles(ctx, g, mi);
    hedge(ctx, g, mi);
    beds(ctx, g, mi);
    for (const b of g.shrubs) bush(ctx, b.x, b.y, b.r, SHRUB[mi], mi, rng(b.seed), mi === 1 ? { dots: { n: 5, r: 2.4, c: [grade('#FBF6EC', mi), grade('#F1E3E0', mi)] } } : mi === 0 ? { dots: { n: 6, r: 2.2, c: [grade('#FBF1EE', mi)] } } : null);
    fence(ctx, g, mi);
    // Mika's home corner: the pergola, the shed, the stump (+ fallback deck), pots
    if (g.pergola) pergola(ctx, g.pergola, mi, N);
    if (g.shed) shed(ctx, g.shed, mi, g);
    if (g.stump) stump(ctx, g.stump, mi);
    if (g.platform && !noPlatform) deck(ctx, g.platform, mi);
    for (const p of g.pots) potGroup(ctx, p, mi, p.stack ? s : 1);
    if (g.birdbath) birdbath(ctx, g.birdbath, mi, N.portrait ? s : 1.05);
    if (g.barrow) barrow(ctx, g.barrow, mi, N.portrait ? s : 1);
  }

  /* ---------------------------------------------------------------- cache + drawCanopy */
  function makeCanvas(w, h) {
    const A = KG.Assets;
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
    e.wins = g.wins.slice();
    if (CACHE.size >= 6) CACHE.delete(CACHE.keys().next().value);
    CACHE.set(key, e);
    return e;
  }
  function drawCanopy(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W || !layout.H) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, dpr = opt.dpr || 1, g = plan(layout);
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    const a0 = ctx.globalAlpha;
    const bm = bitmaps(layout, mi, dpr, !!opt.noPlatform);
    if (bm) for (const b of bm) ctx.drawImage(b.cv, b.p.x, b.p.y, b.p.w, b.p.h);
    else drawStatic(ctx, layout, mi, !!opt.noPlatform);
    const wins = (bm && bm.wins) || g.wins || [];
    // rain on the puddles: a soft shimmer + small expanding rings (light animation only)
    const rain = clamp(+opt.rain || 0, 0, 1);
    if (rain > 0.02 && mi !== 3) {
      const rings = !(opt.quality != null && opt.quality < 0.5);
      for (const p of g.puddles) {
        ctx.save(); ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU); ctx.clip();
        const sx = p.x + Math.sin(t * 0.9 + p.ph) * p.rx * 0.4;
        ctx.globalAlpha = a0 * 0.5 * rain; ctx.fillStyle = HOME.puddleHi; ctx.beginPath(); ctx.ellipse(sx, p.y + p.ry * 0.1, p.rx * 0.35, p.ry * 0.18, 0, 0, TAU); ctx.fill();
        if (rings) {
          ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.2;
          for (let i = 0; i < 3; i++) {
            const u = (t * 0.7 + p.ph * 0.37 + i / 3) % 1, k = (i * 0.37 + Math.floor(t * 0.7 + p.ph * 0.37 + i / 3) * 0.618) % 1;
            const rx = 2 + u * p.rx * 0.38, cx = p.x + (k - 0.5) * p.rx * 1.1, cy = p.y + (((k * 7.3) % 1) - 0.5) * p.ry * 0.8;
            ctx.globalAlpha = a0 * rain * 0.75 * (1 - u); ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx * (p.ry / p.rx) * 0.9, 0, 0, TAU); ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.globalAlpha = a0;
    }
    // the shed window glows warm (winter / dusk)
    const night = opt.night != null ? clamp(opt.night, 0, 1) : (mi === 3 ? 1 : 0);
    if (night > 0.01 && wins.length) {
      const fl = 0.92 + 0.08 * Math.sin(t * 2.3) * Math.sin(t * 3.7 + 1);
      for (const w of wins) {
        const cx = w.x + w.w / 2, cy = w.y + w.h / 2, r = Math.max(w.w, w.h) * 1.5;
        const gr = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
        gr.addColorStop(0, rgba(GLOW, 0.45 * night * fl)); gr.addColorStop(1, rgba(GLOW, 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
        if (mi !== 3) {
          ctx.globalAlpha = a0 * night * 0.85; ctx.fillStyle = WARM;
          if (w.round) { ctx.beginPath(); ctx.arc(cx, cy, w.w / 2 - 1, 0, TAU); ctx.fill(); }
          else ctx.fillRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
          ctx.globalAlpha = a0;
        }
      }
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- the washing line (formerly lianas / street wires) */
  function possumLiana(layout) {
    const N = norm(layout), { W, play, portrait, vine } = N;
    if (!portrait) {
      const x0 = vine.x + 38, y0 = vine.y0 - 6, x1 = W + 14, y1 = play.y0 + 14, sag = 46;
      return { x0, y0, x1, y1, sag, y: (y0 + y1) / 2 + sag };
    }
    const x0 = -14, x1 = W + 14, y0 = play.y0 + 8, y1 = play.y0 + 2, sag = 40;
    return { x0, y0, x1, y1, sag, y: (y0 + y1) / 2 + sag };
  }
  /** y of the washing line at x (quadratic sag) */
  function yAt(layout, x) { const l = possumLiana(layout), u = clamp((x - l.x0) / (l.x1 - l.x0), 0, 1); return l.y0 + (l.y1 - l.y0) * u + 4 * l.sag * u * (1 - u); }
  function lianaPlan(layout) {
    const N = norm(layout), { W, ins, play, portrait, home, vine, canopyY } = N;
    const l = possumLiana(layout);
    const poles = [], cloths = [];
    let edges;
    if (!portrait) {
      poles.push({ x: W - 5, y0: yAt(layout, W - 5) - 12, y1: canopyY + 10 });
      edges = [[l.x0 + 18, home.x1 + 30], [W - ins.right - 150, W - 14]];
    } else {
      poles.push({ x: 5, y0: yAt(layout, 5) - 12, y1: canopyY + 10 });   // the right end ties to the pergola post (GardenArt canopy)
      edges = [[ins.left + 18, ins.left + 150], [W - ins.right - 160, W - ins.right - 30]];
    }
    const kinds = ['towel', 'sock', 'cloth', 'sock2', 'towel2'];
    let k = 0;
    for (const [a, b] of edges) {
      const n = b - a > 110 ? 3 : 2;
      for (let i = 0; i < n; i++) { const x = a + (i + 0.5) * (b - a) / n; if (x < 10 || x > W - 10) continue; cloths.push({ x, kind: kinds[k++ % kinds.length], ph: k * 1.37 }); }
    }
    void vine; void play;
    return { l, poles, cloths };
  }
  function wirePts(x0, y0, x1, y1, sag, n) { const pts = []; for (let i = 0; i <= n; i++) { const u = i / n; pts.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + 4 * sag * u * (1 - u)]); } return pts; }
  function strokePts(ctx, pts, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.stroke(); }
  function peg(ctx, x, y, mi) { box(ctx, x - 2, y - 5, 4, 10, grade(CLOTH.peg, mi), grade(CLOTH.pegOl, mi), 1.1, 1.2); }
  function cloth(ctx, c, mi, sw) {
    const win = mi === 3, ol = grade(CLOTH.creamOl, mi);
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(sw);
    if (c.kind === 'towel' || c.kind === 'towel2') {   // a striped tea towel (cream + dusty teal / sage stripes)
      const w = 26, h = 32, st = c.kind === 'towel' ? CLOTH.teal : CLOTH.sage;
      ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.lineTo(w / 2 + 1, h); ctx.quadraticCurveTo(0, h + 3, -w / 2 - 1, h); ctx.closePath();
      ctx.fillStyle = grade(CLOTH.cream, mi); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = grade(st, mi); ctx.fillRect(-w, h * 0.2, w * 2, 4); ctx.fillRect(-w, h * 0.72, w * 2, 4); ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.fillRect(w * 0.2, 0, w, h + 4); ctx.restore();
      ctx.strokeStyle = ol; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke();
      peg(ctx, -w / 2 + 4, 1, mi); peg(ctx, w / 2 - 4, 1, mi);
    } else if (c.kind === 'cloth') {   // a dusty-teal square cloth with a cream hem
      const w = 22, h = 22;
      box(ctx, -w / 2, 0, w, h, grade(CLOTH.teal, mi), grade(CLOTH.tealOl, mi), 1.4, 2);
      ctx.strokeStyle = grade(CLOTH.cream, mi); ctx.lineWidth = 1.4; ctx.setLineDash([2.5, 2.5]); ctx.strokeRect(-w / 2 + 3, 3, w - 6, h - 6); ctx.setLineDash([]);
      peg(ctx, 0, 1, mi);
    } else {   // a sock (winter: a mitten), sage or oat with a cream heel + toe
      const col = c.kind === 'sock' ? CLOTH.sage : CLOTH.oat, cOl = c.kind === 'sock' ? CLOTH.sageOl : CLOTH.creamOl;
      ctx.beginPath();
      if (!win) { ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.lineTo(5, 18); ctx.quadraticCurveTo(5, 26, 13, 26); ctx.quadraticCurveTo(17, 27, 16, 31); ctx.quadraticCurveTo(14, 34, 6, 33); ctx.quadraticCurveTo(-5, 32, -5, 22); ctx.closePath(); }
      else { ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(9, 18); ctx.quadraticCurveTo(12, 14, 14, 18); ctx.quadraticCurveTo(15, 22, 10, 25); ctx.quadraticCurveTo(8, 32, 0, 32); ctx.quadraticCurveTo(-9, 32, -9, 22); ctx.closePath(); }
      ctx.fillStyle = grade(col, mi); ctx.fill(); ctx.strokeStyle = grade(cOl, mi); ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.fillStyle = grade(CLOTH.cream, mi); ctx.fillRect(win ? -8 : -5, 0, win ? 16 : 10, 5);
      if (!win) { ctx.beginPath(); ctx.arc(12, 30, 3.2, 0, TAU); ctx.fill(); }
      peg(ctx, 0, 1, mi);
    }
    if (win) { ctx.fillStyle = SNOW; ctx.beginPath(); ctx.ellipse(0, -1, 9, 2.4, 0, Math.PI, TAU); ctx.fill(); }
    ctx.restore();
  }
  function drawLianas(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, P = lianaPlan(layout), win = mi === 3;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // the poles at the screen edge (partly off-screen)
    for (const p of P.poles) {
      box(ctx, p.x - 6, p.y0, 12, p.y1 - p.y0, grade(HOME.wood, mi), grade(HOME.woodOl, mi), 2, 2);
      ctx.fillStyle = grade(HOME.woodSh, mi); ctx.fillRect(p.x + 1, p.y0 + 2, 4, p.y1 - p.y0 - 4);
      box(ctx, p.x - 8, p.y0 - 5, 16, 7, grade(HOME.wood, mi), grade(HOME.woodOl, mi), 1.6, 2);
      if (win) snowCap(ctx, p.x - 8, p.x + 8, p.y0 - 5, 3.5);
    }
    // the line (a gentle breathing sag)
    const l = P.l, sg = l.sag + 2 * Math.sin(t * 0.7);
    const pts = wirePts(l.x0, l.y0, l.x1, l.y1, sg, 60);
    strokePts(ctx, pts, grade(CLOTH.line, mi), 2.4); strokePts(ctx, pts.map(p => [p[0], p[1] - 0.8]), rgba(grade('#E9E2D2', mi), 0.7), 0.9);
    if (win) strokePts(ctx, pts.map(p => [p[0], p[1] - 2]), rgba(SNOW, 0.95), 2);
    // pegged cloths near the edges only (never across the sky centre)
    const yNow = x => { const u = clamp((x - l.x0) / (l.x1 - l.x0), 0, 1); return l.y0 + (l.y1 - l.y0) * u + 4 * sg * u * (1 - u); };
    for (const c of P.cloths) { c.y = yNow(c.x); cloth(ctx, c, mi, 0.06 * Math.sin(t * 1.1 + c.ph) + 0.025 * Math.sin(t * 2.6 + c.ph * 1.7)); }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- public */
  function homeProps(layout) { if (!layout || !layout.W) return []; return plan(layout).props.map(p => Object.assign({}, p)); }
  function keepBoxes(layout) { if (!layout || !layout.W) return []; return plan(layout).keep.map(k => Object.assign({}, k)); }
  function robinPerch(layout) { if (!layout || !layout.W) return null; const p = plan(layout).perch; return { x: p.x, y: p.y }; }

  KG.GardenArt = {
    drawCanopy, drawLianas, homeProps, keepBoxes, possumLiana, yAt, robinPerch,
    COLORS: MOODS.reduce((o, m, i) => (o[m] = HEDGE[i], o), {}), HOME, WOOD: HOME, MOODS,
    _plan: plan, _norm: norm,
    _reset() { PLANS = new Map(); CACHE = new Map(); },
  };
})(typeof window !== 'undefined' ? (window.KG = window.KG || {}) : (globalThis.KG = globalThis.KG || {}));
