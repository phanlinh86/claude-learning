/* BC.CityArt (Bibo's City Rocket) — the near city street along the bottom + Bibo's building, pure canvas code
 * (DESIGN §0 CITY DELTA, §2, §3, §4.4). Formerly BC.CanopyArt; every export name and return shape is kept.
 *
 *   BC.CityArt.drawCanopy(ctx, layout, mood, opt)  the street foreground: a terrace of little shops whose cornices sit around
 *       layout.canopyY (−20 … +2, seeded; nothing but thin lamp heads / the traffic light rises above canopyY − 28) — bakery,
 *       café, flower shop, bookshop and plain townhouses with striped awnings in muted cream / teal / caramel / sage, display
 *       windows and doors (two storeys when there is room), street lamps, a soft traffic light, street trees per season, a
 *       pavement (+ a road strip in portrait) at the very bottom; AND Bibo's building in layout.home: the top of a narrow cream
 *       townhouse (#E9D8C0 walls, muted brick #B88A78 quoins, teal shutters #7FA8A2, warm windows): a tall wing (landscape: at
 *       the left screen edge; portrait: at the right edge) with a little balcony whose iron bracket holds the lantern string at
 *       (vine.x, vine.y0), the flat roof under layout.pad (layout.platform; IsleArt.drawPlatform draws the slab itself when
 *       opt.noPlatform), the set-back top storey (= 'hut': a mansard-roofed room with a shuttered window; landscape up above
 *       the rocket, portrait right of the platform joined by a little iron footbridge) on its cornice ('deck').
 *       The hut, deck, bridge and perch never enter the pad keep box (pad.x ± 90, from the platform up to pad.y − rocketH − 30)
 *       nor the vine box (vine ± 36 px, slots + lanterns + 12); the wing / balcony / walls behind (props with behind: true) may.
 *       Winter (mood 3): snow caps on every roof, cornice, awning, lamp and branch; bare trees; warm lit windows.
 *       opt = { t (s), night 0..1 (default 1 at mood 3, else 0: Bibo's windows glow warm), quality (< 0.5: no sign sway),
 *       alpha (mood crossfade: draw the old mood, then the new one with alpha = mix), dpr (device px per logical px, default 1),
 *       noPlatform (true: skip the roof slab under the pad — when render draws BC.IsleArt.drawPlatform instead) }.
 *       The static part is cached per (layout geometry, mood, dpr, noPlatform) as two offscreen bitmaps (the street band and the
 *       building above it; ≤ 6 entries kept, so a crossfade keeps both moods); a frame draws the bitmaps + 2–3 gently swaying
 *       hanging shop signs + the window glow.
 *   BC.CityArt.drawLianas(ctx, layout, mood, opt)  overhead street wires (behind the isles, never decorating the sky centre):
 *       the squirrel's wire (= squirrelLiana(layout)) across the top band with small cream / teal bunting flags only near the
 *       screen edges, a short bunting guy-wire from a top corner, and a little pendant street lamp hanging near an edge; gentle
 *       sway / flutter. opt = { t, alpha }.
 *   BC.CityArt.homeProps(layout) → [{kind, x, y, w, h, behind?}]  the placed building parts (boxes, logical px). Kinds: hut
 *       (top storey walls + roof), deck (its cornice), bridge (portrait footbridge), perch (the pigeon's box above its perch),
 *       platform, trunk (the tall wing and the walls under the roofs), branch (the balcony) — behind: true parts are drawn
 *       behind the lanterns and the rocket; they may touch the keep boxes.
 *   BC.CityArt.keepBoxes(layout) → [{n:'pad'|'vine', x, y, w, h}]  the boxes the props stay out of.
 *   BC.CityArt.squirrelLiana(layout) → {x0, x1, y0, y1, sag, y}  the overhead wire the squirrel swings along: a quadratic sag
 *       from (x0, y0) to (x1, y1) whose middle hangs `sag` px lower; y = the middle's y. yAt(L, x) gives the wire's y at x.
 *   BC.CityArt.pigeonPerch(layout) → {x, y}  where the pigeon's feet go (landscape: the flat top of the mansard roof; portrait:
 *       the right end of the top storey's cornice), clear of the vine lanterns and the pad box.
 *   BC.CityArt.COLORS (per mood: street trees), HOME (= WOOD, the building palette), MOODS, _reset().
 * mood: 'spring'|'summer'|'autumn'|'winter' or 0..3. Layout: world.layout (home / camp as {x0,x1,y0,y1} or {x,y,w,h}; canopyY,
 * pad, platform, vine, rocketH, play, ins). Missing fields fall back to the DESIGN §2 formulas. Node-safe at load (no DOM until
 * drawing; no canvas available → draws live, uncached).
 */
(function (BC) {
  'use strict';
  const MOODS = ['spring', 'summer', 'autumn', 'winter'];
  const TAU = Math.PI * 2;
  const mIndex = m => (typeof m === 'number' ? ((Math.round(m) % 4) + 4) % 4 : Math.max(0, MOODS.indexOf(m)));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const mix = (a, b, t) => '#' + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
  const rgba = (h, a) => { const c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------------------------------------------------------------- palette (DESIGN §0, §3) */
  // the season wash over every colour (= tools/art_env.js GRADE, a touch lighter so the street stays crisp)
  const GRADE = [['#FFE6D4', 0.04], ['#FFFFFF', 0], ['#EDB98E', 0.08], ['#C9D5E4', 0.1]];
  const grade = (h, mi) => (GRADE[mi][1] ? mix(h, GRADE[mi][0], GRADE[mi][1]) : h);
  const dark = (h, t) => mix(h, '#4A3E3A', t == null ? 0.38 : t);
  const HOME = {
    wall: '#E9D8C0', wallSh: '#D8C3A6', wallOl: '#9C8466', lower: '#EFE2CD',
    brick: '#B88A78', brickSh: '#A27565', brickOl: '#7E5A4E',
    shutter: '#7FA8A2', shutterSh: '#6A938E', shutterOl: '#4F7470',
    glass: '#BFD0D4', glassSh: '#A6BCC2', glassHi: '#E6EFF0', frame: '#F4ECDF',
    roof: '#C29278', roofSh: '#AD7E66', roofOl: '#7E5A4E', roofHi: '#D6AC92',
    stone: '#DCD3C5', stoneSh: '#C3B8A8', stoneOl: '#8E8474',
    iron: '#5C6266', ironHi: '#8C9296', door: '#7FA8A2', pot: '#C49A7E', potOl: '#8C6A52', plant: '#94AE82', plantSh: '#7D9870', plantOl: '#5E7650',
    bloomA: '#F0E2C8', bloomB: '#E6CCC2',
  };
  const STREET = { pave: '#DAD1C4', paveSh: '#C8BEB0', paveOl: '#AFA596', kerb: '#C2B9AC', road: '#ACA8A6', roadSh: '#9C9896', dash: '#ECE6DA' };
  // shop facades + awning stripe colours (muted: cream, dusty rose-beige, sage, blue-grey, sand, lilac-grey)
  const FACADES = ['#EADCC4', '#DDC6B6', '#C9D1BA', '#C3CCD2', '#E3D2B0', '#D8CDD8', '#E8DED0'];
  const AWN = ['#7FA8A2', '#C79A6B', '#A9BB98', '#C9A09A', '#9FAEC0'];
  const AWN_CREAM = '#F3EAD8';
  const DOORS = ['#7FA8A2', '#B98C6A', '#9DB08C', '#8E9CB0'];
  const TREES = [
    { c: '#F1D3D3', s: '#DFBABA', hi: '#FBEAE6', ol: '#B0908C', leaf: '#B9CC9E', trunk: '#8A6E5E' },   // spring: blossom
    { c: '#8FB07A', s: '#7A9C68', hi: '#AEC897', ol: '#5C7A4E', leaf: '#8FB07A', trunk: '#7E644E' },   // summer: full green (never #4CC26B)
    { c: '#C9A060', s: '#B8875A', hi: '#DEC088', ol: '#86623E', leaf: '#C9A060', trunk: '#7E644E' },   // autumn: ochre / amber
    { c: null, s: null, hi: null, ol: '#6A5A4E', leaf: null, trunk: '#8A7768' },                        // winter: bare + snow
  ];
  const SNOW = '#FAFCFE', SNOW_SH = '#D6E0EA', SNOW_OL = '#B9C7D6';
  const WARM = '#F6DCA0', WARM_HI = '#FFF2D2', GLOW = '#FBE3A6';
  const LAMPS = { red: '#C9938A', amber: '#D8C894', go: '#9CC6AC' };   // the soft traffic light (muted, never answer colours)
  const BUNT = ['#F1E6D0', '#7FA8A2'];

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
  function addProp(g, kind, x, y, w, h, extra) { const p = Object.assign({ kind, x, y, w, h }, extra || {}); g.props.push(p); return p; }

  function makePlan(N) {
    const { W, H, ins, portrait, home, canopyY, pad, platform } = N;
    const R = rng(0xC17E ^ (W * 31 + H * 17));
    const keep = keepOf(N), padBox = keep[0], vineBox = keep[1];
    const g = { N, keep, shops: [], lamps: [], trees: [], tlight: null, signs: [], props: [], walls: [], wins: [] };
    // ---- the street: shop base (= pavement top) and the road
    const streetY = Math.round(portrait ? H - ins.bottom - 58 : H - ins.bottom - 8);
    g.street = { y: streetY, road: portrait ? streetY + 20 : (H - streetY >= 30 ? streetY + 12 : null) };
    // ---- Bibo's building first (the street features keep clear of it)
    if (!portrait) planLandscape(g, N, padBox, vineBox);
    else planPortrait(g, N, padBox, vineBox);
    // ---- a terrace of shops along canopyY (cornice tops canopyY − 20 … + 2; never above canopyY − 24)
    const kinds = ['bakery', 'cafe', 'flower', 'book', 'house', 'cafe', 'bakery', 'house', 'flower', 'book'];
    let k0 = (R() * kinds.length) | 0;
    for (let x = -34 + R() * 20; x < W + 10;) {
      const w = Math.round(portrait ? 124 + R() * 46 : 120 + R() * 52);
      const top = Math.round(clamp(canopyY - 20 + R() * 22, canopyY - 22, canopyY + 4));
      const kind = kinds[k0++ % kinds.length];
      g.shops.push({ x: Math.round(x), w, top, kind, fac: FACADES[(R() * FACADES.length) | 0], awn: AWN[(R() * AWN.length) | 0], door: DOORS[(R() * DOORS.length) | 0],
        roof: R(), shut: R() < 0.5, seed: (R() * 1e9) | 0 });
      x += w;
    }
    // ---- lamps, street trees, one traffic light on the pavement in front of the shops (not over the home building)
    const blocked = b => {
      if (hit(b, padBox, 6) || hit(b, vineBox, 6)) return true;
      for (const p of g.props) if (p.kind !== 'perch' && hit(b, p, 4)) return true;
      if (!portrait && b.x < home.x1 + 14) return true;
      return false;
    };
    const base = streetY + (portrait ? 8 : 3);
    const step = portrait ? 118 : 150;
    let n = 0, tlDone = false;
    for (let x = 60 + R() * 40; x < W - 20; x += step * (0.85 + R() * 0.3), n++) {
      const kind = n % 2 ? 'tree' : 'lamp';
      if (kind === 'lamp') {
        const head = Math.round(canopyY - (portrait ? 34 : 30));
        const want = !tlDone && x > W * (portrait ? 0.42 : 0.55);
        const top = want ? head - 14 : head - 12;
        const b = { x: x - 12, y: top, w: 24, h: base - top };
        if (blocked(b)) continue;
        if (want) { g.tlight = { x, base, head: head - 4 }; tlDone = true; } else g.lamps.push({ x, base, head });
      } else {
        const r = portrait ? 40 : 30, cy = Math.round(canopyY + (portrait ? 18 : 4) + r * 0.05);
        const top = Math.max(cy - r, canopyY - 26);
        const b = { x: x - r * 1.15, y: top, w: r * 2.3, h: base - top };
        if (blocked(b)) continue;
        g.trees.push({ x, base, cy: top + r, r, seed: (R() * 1e9) | 0 });
      }
    }
    // ---- hanging blade signs (live, swaying) on a few shop fronts in the open street
    for (const s of g.shops) {
      if (g.signs.length >= 3 || (s.kind !== 'cafe' && s.kind !== 'bakery' && s.kind !== 'book')) continue;
      const sx = s.x + s.w - 6, sy = shopRows(s, g, N).fascia + 2;
      const b = { x: sx - 4, y: sy - 4, w: 30, h: 34 };
      if (blocked(b) || sx > W - 30 || sx < 20) continue;
      if (g.lamps.some(l => Math.abs(l.x - sx - 12) < 24) || g.trees.some(t => Math.abs(t.x - sx - 12) < t.r + 10) || (g.tlight && Math.abs(g.tlight.x - sx - 12) < 24)) continue;
      g.signs.push({ x: sx, y: sy, kind: s.kind, ph: R() * 6 });
    }
    // ---- cache pieces: the band (full width) and the building above it
    const bandTop = Math.floor(Math.min(canopyY - 60, platform.y - 24));
    let x0 = 1e9, y0 = 1e9, x1 = -1e9;
    for (const p of g.props) if (p.y < bandTop) { x0 = Math.min(x0, p.x - 24); y0 = Math.min(y0, p.y - 30); x1 = Math.max(x1, p.x + p.w + 24); }
    g.pieces = [{ x: 0, y: bandTop, w: W, h: H - bandTop }];
    if (x1 > x0) { x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W, Math.ceil(x1)); y0 = Math.max(0, Math.floor(y0)); if (bandTop - y0 > 2 && x1 - x0 > 2) g.pieces.push({ x: x0, y: y0, w: x1 - x0, h: bandTop - y0 }); }
    return g;
  }
  /** a shop's vertical rows: cornice top, upper storey (or null), fascia, awning, shop floor, base */
  function shopRows(s, g, N) {
    const base = g.street.y, h = base - s.top;
    const ground = Math.min(N.portrait ? 104 : 86, h - 8);
    const fascia = base - ground, upper = fascia - (s.top + 8) >= 46 ? { y0: s.top + 10, y1: fascia - 6 } : null;
    const aw = N.portrait ? 22 : 15;
    return { top: s.top, upper, fascia, fh: N.portrait ? 15 : 12, awnY: fascia + (N.portrait ? 15 : 12), aw, floor: fascia + (N.portrait ? 15 : 12) + aw, base };
  }

  function planLandscape(g, N, padBox, vineBox) {
    const { H, ins, home, pad, platform, vine, play } = N;
    // the tall wing at the left screen edge (behind the lanterns), reaching off the top of the screen
    const wx1 = Math.round(vineBox.x + vineBox.w + 4);
    g.wing = { x0: -14, x1: wx1, top: -20, bot: H + 10, side: 1 };
    addProp(g, 'trunk', -14, -20, wx1 + 14, H + 30, { behind: true });
    // the balcony with the iron bracket the lantern string hangs from (vine.x, vine.y0)
    g.balcony = { x0: -14, x1: vine.x + 40, y: vine.y0, side: 1 };
    addProp(g, 'branch', -14, vine.y0 - 26, vine.x + 54, 34, { behind: true });
    // the top storey up above the rocket's keep box, right of the vine box (same box maths as the old hut)
    const xa = vineBox.x + vineBox.w + 8, xb = home.x1 - 8;
    const hutW = clamp(Math.min(124, xb - xa - 34), 70, 124);
    const hx = (xa + xb) / 2;
    const deckY = Math.round(padBox.y - 18);
    let wallH = clamp(hutW * 0.6, 48, 74), roofH = clamp(hutW * 0.42, 34, 52);
    const minTop = play.y0 + 16;
    if (deckY - wallH - roofH < minTop) { const k = (deckY - minTop) / (wallH + roofH); wallH *= k; roofH *= k; }
    g.hut = { x: hx, y: deckY, w: hutW, wallH, roofH, door: -1 };
    const ov = 10;
    addProp(g, 'hut', hx - hutW / 2 - ov, deckY - wallH - roofH, hutW + 2 * ov, wallH + roofH);
    g.deck = { x0: hx - hutW / 2 - 10, x1: hx + hutW / 2 + 10, y: deckY, th: 10 };
    addProp(g, 'deck', g.deck.x0, deckY, g.deck.x1 - g.deck.x0, 12);
    // the walls: the set-back storey under the cornice (behind the rocket) and the front facade under the roof terrace
    g.walls.push({ x0: wx1 - 4, x1: home.x1, y0: deckY + 8, y1: H + 10, kind: 'set', quoinR: true });
    addProp(g, 'trunk', wx1 - 4, deckY + 8, home.x1 - wx1 + 4, H + 2 - deckY, { behind: true });
    g.walls.push({ x0: wx1 - 4, x1: home.x1, y0: platform.y + 6, y1: H + 10, kind: 'front', quoinR: true });
    // the launch roof (IsleArt draws the slab when noPlatform)
    g.platform = { x0: platform.x0, x1: platform.x1, y: platform.y, th: 14 };
    addProp(g, 'platform', platform.x0, platform.y, platform.x1 - platform.x0, 16, { behind: true });
    // the pigeon perches on the flat top of the mansard roof (feet), facing left; its box (≈ 100 × 88) is reported as 'perch'
    g.perch = { x: hx + hutW * 0.12, y: deckY - wallH - roofH + 2 };
    addProp(g, 'perch', g.perch.x - 50, g.perch.y - 88, 100, 88);
  }

  function planPortrait(g, N, padBox, vineBox) {
    const { W, H, ins, canopyY, pad, platform, vine } = N;
    // the tall wing at the right screen edge: from above the balcony down to the bottom
    const wx0 = Math.round(vineBox.x - 6), top = vine.y0 - 46;
    g.wing = { x0: wx0, x1: W + 14, top, bot: H + 10, side: -1 };
    addProp(g, 'trunk', wx0, top - 30, W + 14 - wx0, H + 40 - top, { behind: true });
    g.balcony = { x0: vine.x - 40, x1: W + 14, y: vine.y0, side: -1 };
    addProp(g, 'branch', vine.x - 54, vine.y0 - 26, W + 14 - vine.x + 54, 34, { behind: true });
    // the top storey right of the platform on its own cornice (a bit higher)
    const xa = padBox.x + padBox.w + 12, xb = wx0 - 10;
    const hutW = clamp(Math.min(150, xb - xa - 46), 80, 150);
    const hx = clamp((xa + xb) / 2 + 6, xa + hutW / 2 + 23, xb - hutW / 2 - 15);
    const deckY = Math.round(pad.y - 34);
    let wallH = clamp(hutW * 0.5, 50, 74), roofH = clamp(hutW * 0.36, 36, 52);
    const maxUp = deckY - (canopyY - 22);
    if (wallH + roofH > maxUp) { const k = maxUp / (wallH + roofH); wallH *= k; roofH *= k; }
    g.hut = { x: hx, y: deckY, w: hutW, wallH, roofH, door: 1 };
    const ov = 10;
    addProp(g, 'hut', hx - hutW / 2 - ov, deckY - wallH - roofH, hutW + 2 * ov, wallH + roofH);
    g.deck = { x0: hx - hutW / 2 - 14, x1: hx + hutW / 2 + 22, y: deckY, th: 10 };
    addProp(g, 'deck', g.deck.x0, deckY, g.deck.x1 - g.deck.x0, 12);
    // walls: under the top storey's cornice (to the wing) and the front facade under the launch roof
    g.walls.push({ x0: g.deck.x0 + 6, x1: wx0 + 6, y0: deckY + 8, y1: H + 10, kind: 'set', quoinL: true });
    addProp(g, 'trunk', g.deck.x0 + 6, deckY + 8, wx0 - g.deck.x0, H + 2 - deckY, { behind: true });
    g.walls.push({ x0: platform.x0 - 10, x1: platform.x1 + 10, y0: platform.y + 6, y1: H + 10, kind: 'front', quoinL: true, quoinR: true });
    addProp(g, 'trunk', platform.x0 - 10, platform.y + 6, platform.x1 - platform.x0 + 20, H + 4 - platform.y, { behind: true });
    g.platform = { x0: platform.x0, x1: platform.x1, y: platform.y, th: 14 };
    addProp(g, 'platform', platform.x0, platform.y, platform.x1 - platform.x0, 16, { behind: true });
    // a little iron footbridge from the launch roof to the cornice
    if (g.deck.x0 - (padBox.x + padBox.w) > 24) {
      g.bridge = { x0: padBox.x + padBox.w + 4, y0: platform.y + 2, x1: g.deck.x0 + 6, y1: deckY + 2, sag: 6 };
      addProp(g, 'bridge', padBox.x + padBox.w + 4, deckY - 26, g.deck.x0 + 6 - padBox.x - padBox.w, platform.y - deckY + 40);
    }
    g.perch = { x: g.deck.x1 - 12, y: deckY };
    addProp(g, 'perch', g.perch.x - 50, g.perch.y - 88, 100, 88);
  }

  /* ---------------------------------------------------------------- drawing helpers */
  function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function box(ctx, x, y, w, h, fill, ol, lw, r) { rr(ctx, x, y, w, h, r || 0); ctx.fillStyle = fill; ctx.fill(); if (ol) { ctx.strokeStyle = ol; ctx.lineWidth = lw || 2; ctx.lineJoin = 'round'; ctx.stroke(); } }
  /** a snow cap lying on a flat top from x0 to x1 at y (rounded ends, soft drips) */
  function snowCap(ctx, x0, x1, y, th) {
    th = th || 6; const w = x1 - x0, n = Math.max(2, Math.round(w / 18));
    ctx.beginPath(); ctx.moveTo(x0 - 2, y + 1.5);
    ctx.quadraticCurveTo(x0 - 3, y - th, x0 + th * 0.8, y - th); ctx.lineTo(x1 - th * 0.8, y - th); ctx.quadraticCurveTo(x1 + 3, y - th, x1 + 2, y + 1.5);
    for (let i = n; i >= 0; i--) { const x = x0 + (i / n) * w; ctx.quadraticCurveTo(x + w / n * 0.5, y + 1 + (i % 2 ? th * 0.5 : th * 0.15), x, y + 1.5); }
    ctx.closePath(); ctx.fillStyle = SNOW; ctx.fill(); ctx.strokeStyle = SNOW_OL; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = rgba(SNOW_SH, 0.9); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0 + 3, y - 0.5); ctx.lineTo(x1 - 3, y - 0.5); ctx.stroke();
  }
  /** a window: stone frame, glass (warm when lit), a mullion cross, a sill, optional shutters and a flower box */
  function windowAt(ctx, x, y, w, h, mi, o) {
    o = o || {};
    const lit = !!o.lit, fr = grade(HOME.frame, mi), ol = grade(o.ol || HOME.wallOl, mi);
    if (o.shut) {
      const sc = grade(HOME.shutter, mi), ss = grade(HOME.shutterSh, mi), so = grade(HOME.shutterOl, mi), sw = Math.max(6, w * 0.36);
      for (const sx of [x - sw - 2, x + w + 2]) {
        box(ctx, sx, y, sw, h, sc, so, 1.8, 1.5);
        ctx.strokeStyle = rgba(ss, 1); ctx.lineWidth = 1.2; ctx.beginPath();
        for (let yy = y + 4; yy < y + h - 2; yy += 4) { ctx.moveTo(sx + 2, yy); ctx.lineTo(sx + sw - 2, yy); }
        ctx.stroke();
      }
    }
    box(ctx, x - 2.5, y - 2.5, w + 5, h + 5, fr, ol, 1.8, o.arch ? w / 2 : 3);
    const gl = lit ? WARM : grade(HOME.glass, mi);
    rr(ctx, x, y, w, h, o.arch ? w / 2 - 1 : 2); ctx.fillStyle = gl; ctx.fill();
    ctx.save(); rr(ctx, x, y, w, h, o.arch ? w / 2 - 1 : 2); ctx.clip();
    if (lit) { ctx.fillStyle = rgba(WARM_HI, 0.75); ctx.fillRect(x, y + h * 0.55, w, h * 0.45); }
    else { ctx.fillStyle = grade(HOME.glassSh, mi); ctx.fillRect(x, y, w, h * 0.32); ctx.fillStyle = rgba(HOME.glassHi, 0.8); ctx.beginPath(); ctx.moveTo(x + w * 0.15, y + h); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x + w * 0.72, y); ctx.lineTo(x + w * 0.32, y + h); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = fr; ctx.lineWidth = Math.max(2, w * 0.1); ctx.beginPath(); ctx.moveTo(x + w / 2, y + (o.arch ? 2 : 0)); ctx.lineTo(x + w / 2, y + h); ctx.moveTo(x, y + h * 0.48); ctx.lineTo(x + w, y + h * 0.48); ctx.stroke();
    box(ctx, x - 5, y + h + 1, w + 10, 4, grade(HOME.stone, mi), grade(HOME.stoneOl, mi), 1.4, 1.5);
    if (o.box) {
      const by = y + h + 5;
      box(ctx, x - 3, by, w + 6, 7, grade(HOME.pot, mi), grade(HOME.potOl, mi), 1.4, 2);
      if (mi !== 3) {
        const pc = grade(HOME.plant, mi), cols = [grade(HOME.bloomA, mi), grade(HOME.bloomB, mi)];
        ctx.fillStyle = pc; ctx.beginPath(); for (let i = 0; i < 4; i++) { const px = x + (i + 0.5) * w / 4; ctx.moveTo(px + 4.5, by); ctx.arc(px, by - 1, 4.5, 0, TAU); } ctx.fill();
        for (let i = 0; i < 3; i++) { ctx.fillStyle = cols[i % 2]; ctx.beginPath(); ctx.arc(x + (i + 0.8) * w / 3.4, by - 4, 2.4, 0, TAU); ctx.fill(); }
      } else snowCap(ctx, x - 3, x + w + 3, by, 3.5);
    } else if (mi === 3) snowCap(ctx, x - 5, x + w + 5, y + h + 1, 3);
  }
  /** brick quoins down one edge of a wall (alternating long / short blocks) */
  function quoins(ctx, x, y0, y1, side, mi) {
    const c = grade(HOME.brick, mi), cs = grade(HOME.brickSh, mi), ol = grade(HOME.brickOl, mi);
    let i = 0;
    for (let y = y0; y < y1; y += 15, i++) {
      const w = i % 2 ? 12 : 19, xx = side > 0 ? x - w : x;
      box(ctx, xx, y + 1, w, 13, i % 3 ? c : cs, ol, 1.4, 1.5);
    }
  }
  function wallRect(ctx, x0, y0, x1, y1, fill, mi) {
    ctx.fillStyle = fill; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = grade(HOME.wallOl, mi); ctx.lineWidth = 2.4; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }
  function cornice(ctx, x0, x1, y, th, mi) {
    box(ctx, x0, y, x1 - x0, th, grade(HOME.stone, mi), grade(HOME.stoneOl, mi), 2, 2);
    ctx.fillStyle = rgba(grade(HOME.stoneSh, mi), 1); ctx.fillRect(x0 + 2, y + th * 0.6, x1 - x0 - 4, th * 0.4 - 1);
    if (mi === 3) snowCap(ctx, x0, x1, y, 5);
  }
  function plantPot(ctx, x, y, s, mi) {
    box(ctx, x - 6 * s, y - 9 * s, 12 * s, 9 * s, grade(HOME.pot, mi), grade(HOME.potOl, mi), 1.5, 2);
    if (mi === 3) { ctx.strokeStyle = grade(HOME.plantOl, mi); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y - 9 * s); ctx.lineTo(x - 4 * s, y - 18 * s); ctx.moveTo(x, y - 9 * s); ctx.lineTo(x + 4 * s, y - 17 * s); ctx.stroke(); snowCap(ctx, x - 6 * s, x + 6 * s, y - 9 * s, 3); return; }
    ctx.fillStyle = grade(HOME.plantSh, mi); ctx.strokeStyle = grade(HOME.plantOl, mi); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x - 3.5 * s, y - 13 * s, 5.5 * s, 0, TAU); ctx.arc(x + 4 * s, y - 13.5 * s, 5 * s, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = grade(HOME.plant, mi); ctx.beginPath(); ctx.arc(x, y - 17 * s, 6 * s, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = grade(HOME.bloomA, mi); ctx.beginPath(); ctx.arc(x + 2 * s, y - 19 * s, 2.2 * s, 0, TAU); ctx.fill();
  }

  /* ---------------------------------------------------------------- the street */
  function street(ctx, g, mi) {
    const N = g.N, W = N.W, H = N.H, y = g.street.y, win = mi === 3;
    // pavement (warm grey tiles; winter: snowy)
    ctx.fillStyle = grade(win ? '#E9EDF2' : STREET.pave, mi); ctx.fillRect(-2, y, W + 4, H - y + 2);
    ctx.strokeStyle = rgba(grade(win ? '#CBD4DE' : STREET.paveOl, mi), 0.5); ctx.lineWidth = 1.2; ctx.beginPath();
    const pb = g.street.road != null ? g.street.road : H;
    for (let x = 12; x < W; x += 34) { ctx.moveTo(x, y + 2); ctx.lineTo(x - 4, pb); }
    ctx.stroke();
    ctx.fillStyle = rgba(grade(STREET.paveSh, mi), 0.6); ctx.fillRect(-2, y, W + 4, 3);
    if (g.street.road != null) {
      const r = g.street.road;
      box(ctx, -4, r - 5, W + 8, 7, grade(win ? '#F2F5F8' : STREET.kerb, mi), grade(STREET.paveOl, mi), 1.4, 0);
      ctx.fillStyle = grade(STREET.road, mi); ctx.fillRect(-2, r + 2, W + 4, H - r);
      ctx.fillStyle = rgba(grade(STREET.roadSh, mi), 0.7); ctx.fillRect(-2, r + 2, W + 4, 4);
      const cy = r + 2 + Math.min(26, (H - r) * 0.45);
      ctx.fillStyle = grade(STREET.dash, mi); for (let x = 10; x < W; x += 64) { rr(ctx, x, cy, 32, 4, 2); ctx.fill(); }
      if (win) { ctx.fillStyle = rgba(SNOW, 0.7); ctx.fillRect(-2, r + 2, W + 4, 3); }
    }
  }
  function awning(ctx, x, w, y, h, col, mi) {
    const x0 = x + 3, x1 = x + w - 3, bx0 = x - 2, bx1 = x + w + 2, by = y + h;
    const cream = grade(AWN_CREAM, mi), c = grade(col, mi), ol = grade(dark(col, 0.45), mi);
    const n = Math.max(4, Math.round((bx1 - bx0) / 15)), sw = (bx1 - bx0) / n;
    const shape = () => { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.lineTo(bx1, by); for (let i = n; i > 0; i--) { const xa = bx0 + i * sw, xb = xa - sw; ctx.quadraticCurveTo((xa + xb) / 2, by + 7, xb, by); } ctx.closePath(); };
    shape(); ctx.fillStyle = cream; ctx.fill();
    ctx.save(); shape(); ctx.clip();
    ctx.fillStyle = c;
    for (let i = 0; i < n; i += 2) { const tx0 = x0 + i * (x1 - x0) / n, tx1 = x0 + (i + 1) * (x1 - x0) / n, b0 = bx0 + i * sw, b1 = bx0 + (i + 1) * sw; ctx.beginPath(); ctx.moveTo(tx0, y); ctx.lineTo(tx1, y); ctx.lineTo(b1, by + 8); ctx.lineTo(b0, by + 8); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x - 4, y, w + 8, h * 0.35);
    ctx.restore();
    shape(); ctx.strokeStyle = ol; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke();
    if (mi === 3) snowCap(ctx, x0, x1, y, 5);
  }
  function signIcon(ctx, kind, x, y, s, col) {
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 1.6 * s; ctx.lineCap = 'round';
    if (kind === 'bakery') { ctx.beginPath(); ctx.ellipse(x, y, 7 * s, 4 * s, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); for (const d of [-3, 0, 3]) { ctx.moveTo(x + d * s - 1.2 * s, y + 2 * s); ctx.lineTo(x + d * s + 1.2 * s, y - 2 * s); } ctx.stroke(); }
    else if (kind === 'cafe') { rr(ctx, x - 5 * s, y - 4 * s, 9 * s, 8 * s, 2 * s); ctx.fill(); ctx.beginPath(); ctx.arc(x + 4.5 * s, y, 2.4 * s, -1.4, 1.4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - 1 * s, y - 6 * s); ctx.quadraticCurveTo(x + 1 * s, y - 8 * s, x, y - 10 * s); ctx.stroke(); }
    else if (kind === 'flower') { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 3.4 * s, y + Math.sin(a) * 3.4 * s, 2.3 * s, 0, TAU); ctx.fill(); } ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x, y, 1.6 * s, 0, TAU); ctx.fill(); }
    else if (kind === 'book') { ctx.beginPath(); ctx.moveTo(x, y - 3 * s); ctx.quadraticCurveTo(x - 4 * s, y - 5.5 * s, x - 8 * s, y - 4 * s); ctx.lineTo(x - 8 * s, y + 4 * s); ctx.quadraticCurveTo(x - 4 * s, y + 2.5 * s, x, y + 5 * s); ctx.quadraticCurveTo(x + 4 * s, y + 2.5 * s, x + 8 * s, y + 4 * s); ctx.lineTo(x + 8 * s, y - 4 * s); ctx.quadraticCurveTo(x + 4 * s, y - 5.5 * s, x, y - 3 * s); ctx.fill(); }
  }
  function goods(ctx, kind, x, y, w, h, mi, R) {
    // little things in the display window (muted, tiny; never answer colours)
    const by = y + h - 3;
    if (kind === 'bakery') {
      ctx.fillStyle = grade('#D8C7A8', mi); ctx.fillRect(x + 2, by - 1, w - 4, 3);
      const n = Math.max(2, Math.floor(w / 15));
      for (let i = 0; i < n; i++) { const cx = x + (i + 0.5) * w / n; box(ctx, cx - 5.5, by - 8, 11, 7, grade(i % 2 ? '#C99A6B' : '#D6AE7E', mi), grade('#8E6A48', mi), 1.2, 3.5); }
      if (h > 30) for (let i = 0; i < n - 1; i++) { const cx = x + (i + 1) * w / n; ctx.fillStyle = grade('#E6CFA6', mi); ctx.beginPath(); ctx.arc(cx, by - h * 0.45, 4.5, 0, TAU); ctx.fill(); ctx.strokeStyle = grade('#9C7A58', mi); ctx.lineWidth = 1.1; ctx.stroke(); }
    } else if (kind === 'cafe') {
      ctx.fillStyle = grade('#D8C7A8', mi); ctx.fillRect(x + 2, by - 1, w - 4, 3);
      const n = Math.max(2, Math.floor(w / 13));
      for (let i = 0; i < n; i++) { const cx = x + (i + 0.5) * w / n; box(ctx, cx - 4, by - 7, 8, 6.5, grade('#F4EEE2', mi), grade('#9C8E7E', mi), 1.1, 2); }
      ctx.strokeStyle = grade('#8E8478', mi); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h * 0.25); ctx.stroke();
      ctx.fillStyle = grade(mi === 3 ? '#FFF0C8' : '#E8DCC2', mi); ctx.beginPath(); ctx.moveTo(x + w / 2 - 6, y + h * 0.25 + 5); ctx.lineTo(x + w / 2 + 6, y + h * 0.25 + 5); ctx.lineTo(x + w / 2 + 3, y + h * 0.25); ctx.lineTo(x + w / 2 - 3, y + h * 0.25); ctx.closePath(); ctx.fill();
    } else if (kind === 'book') {
      const cols = ['#9FAEC0', '#C9A09A', '#A9BB98', '#D8C9A6', '#B5A6BC', '#C7B08E'];
      for (const sy of h > 34 ? [by, y + h * 0.5] : [by]) {
        ctx.fillStyle = grade('#C8B79C', mi); ctx.fillRect(x + 2, sy - 1, w - 4, 2.5);
        for (let bx = x + 4; bx < x + w - 6; bx += 4.5 + R() * 2) { const bh = 8 + R() * 5; ctx.fillStyle = grade(cols[(R() * cols.length) | 0], mi); ctx.fillRect(bx, sy - 1 - bh, 3.8, bh); }
      }
    } else if (kind === 'flower') {
      const n = Math.max(2, Math.floor(w / 16));
      for (let i = 0; i < n; i++) { const cx = x + (i + 0.5) * w / n; box(ctx, cx - 5, by - 8, 10, 8, grade('#B9C2C6', mi), grade('#7E8A90', mi), 1.1, 1.5); ctx.fillStyle = grade(HOME.plant, mi); ctx.beginPath(); ctx.arc(cx, by - 11, 5, 0, TAU); ctx.fill(); ctx.fillStyle = grade(['#F0E2C8', '#E6CCC2', '#DCD3E6'][i % 3], mi); ctx.beginPath(); ctx.arc(cx - 2, by - 13, 2.4, 0, TAU); ctx.arc(cx + 2.5, by - 11.5, 2.2, 0, TAU); ctx.fill(); }
    } else {   // plain window: curtains
      ctx.fillStyle = grade('#F1E8DA', mi); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.3, y); ctx.quadraticCurveTo(x + w * 0.12, y + h * 0.5, x + w * 0.2, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w * 0.7, y); ctx.quadraticCurveTo(x + w * 0.88, y + h * 0.5, x + w * 0.8, y + h); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    }
  }
  function shop(ctx, s, g, mi) {
    const N = g.N, rw = shopRows(s, g, N), x = s.x, w = s.w, win = mi === 3, R = rng(s.seed);
    const fac = grade(s.fac, mi), ol = grade(dark(s.fac, 0.45), mi), sh = grade(dark(s.fac, 0.12), mi);
    // facade + a soft shade strip on the right (light from the upper left)
    ctx.fillStyle = fac; ctx.fillRect(x, rw.top, w, rw.base - rw.top + 2);
    ctx.fillStyle = sh; ctx.fillRect(x + w - 7, rw.top, 7, rw.base - rw.top + 2);
    ctx.strokeStyle = ol; ctx.lineWidth = 2; ctx.strokeRect(x, rw.top, w, rw.base - rw.top + 4);
    // roof dressing (kept low: never above canopyY − 26)
    const room = rw.top - (N.canopyY - 26);
    if (s.roof < 0.33 && room >= 10) {   // a small pediment
      const ph = Math.min(14, room);
      ctx.beginPath(); ctx.moveTo(x + w * 0.22, rw.top); ctx.lineTo(x + w * 0.5, rw.top - ph); ctx.lineTo(x + w * 0.78, rw.top); ctx.closePath();
      ctx.fillStyle = grade(HOME.stone, mi); ctx.fill(); ctx.strokeStyle = grade(HOME.stoneOl, mi); ctx.lineWidth = 1.8; ctx.stroke();
      if (win) { ctx.fillStyle = SNOW; ctx.beginPath(); ctx.moveTo(x + w * 0.22 - 1, rw.top + 0.5); ctx.lineTo(x + w * 0.5, rw.top - ph - 2.5); ctx.lineTo(x + w * 0.78 + 1, rw.top + 0.5); ctx.lineTo(x + w * 0.5, rw.top - ph + 3); ctx.closePath(); ctx.fill(); }
    } else if (s.roof < 0.6 && room >= 12) {   // a chimney
      const cx = x + w * (0.2 + R() * 0.15); box(ctx, cx, rw.top - 12, 10, 13, grade(HOME.brick, mi), grade(HOME.brickOl, mi), 1.6, 1.5); box(ctx, cx - 1.5, rw.top - 14, 13, 3.5, grade(HOME.brickSh, mi), grade(HOME.brickOl, mi), 1.2, 1);
      if (win) snowCap(ctx, cx - 1.5, cx + 11.5, rw.top - 14, 3);
    } else if (s.roof < 0.8 && room >= 14) plantPot(ctx, x + w * 0.74, rw.top - 1, 0.8, mi);
    // cornice
    box(ctx, x - 3, rw.top - 1, w + 6, 7, grade(mix(s.fac, '#FFFFFF', 0.4), mi), ol, 1.6, 2);
    if (win) snowCap(ctx, x - 3, x + w + 3, rw.top - 1, 6);
    // the upper storey: shuttered windows (some with flower boxes)
    if (rw.upper) {
      const uh = rw.upper.y1 - rw.upper.y0, wh = Math.min(34, uh - 16), ww = Math.round(wh * 0.6), n = Math.max(1, Math.floor((w - 20) / (ww + (s.shut ? 30 : 18))));
      const gap = (w - n * ww) / (n + 1);
      for (let i = 0; i < n; i++) windowAt(ctx, x + gap + i * (ww + gap), rw.upper.y0 + (uh - wh) * 0.4, ww, wh, mi, { shut: s.shut, box: !s.shut && i % 2 === 0, lit: win && R() < 0.45, ol: dark(s.fac, 0.45), arch: s.roof > 0.8 });
      ctx.fillStyle = grade(mix(s.fac, '#FFFFFF', 0.35), mi); ctx.fillRect(x, rw.fascia - 5, w, 3);
    }
    // fascia (the sign band) + a tiny painted icon (no text)
    const fc = grade(dark(s.awn, 0.15), mi);
    box(ctx, x + 2, rw.fascia, w - 4, rw.fh, fc, grade(dark(s.awn, 0.5), mi), 1.6, 2);
    if (s.kind !== 'house') { const ix = x + w / 2; box(ctx, ix - 13, rw.fascia + 1.5, 26, rw.fh - 3, grade(AWN_CREAM, mi), null, 0, 3); signIcon(ctx, s.kind, ix, rw.fascia + rw.fh / 2, rw.fh / 15, grade(dark(s.awn, 0.3), mi)); }
    // the shop floor: display window + door
    const fy = rw.floor, fh = rw.base - fy;
    const doorW = Math.min(26, w * 0.2), doorX = s.seed % 2 ? x + 8 : x + w - 8 - doorW;
    const wx = s.seed % 2 ? x + 14 + doorW : x + 8, ww = w - doorW - 24;
    if (fh > 12) {
      box(ctx, wx - 2, fy, ww + 4, fh + 2, grade(HOME.frame, mi), ol, 1.6, 2);
      const gx = wx + 2, gy = fy + 3, gw = ww - 4, gh = fh - 3;
      ctx.fillStyle = win ? WARM : grade('#C9D8DC', mi); ctx.fillRect(gx, gy, gw, gh);
      ctx.save(); ctx.beginPath(); ctx.rect(gx, gy, gw, gh); ctx.clip();
      if (win) { ctx.fillStyle = rgba(WARM_HI, 0.7); ctx.fillRect(gx, gy + gh * 0.5, gw, gh * 0.5); }
      goods(ctx, s.kind, gx, gy, gw, gh, mi, R);
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.moveTo(gx + gw * 0.1, gy + gh); ctx.lineTo(gx + gw * 0.35, gy); ctx.lineTo(gx + gw * 0.45, gy); ctx.lineTo(gx + gw * 0.2, gy + gh); ctx.closePath(); ctx.fill();
      ctx.restore();
      // the door (rounded top, a little window, a knob)
      const dc = grade(s.door, mi);
      ctx.beginPath(); ctx.moveTo(doorX, rw.base + 2); ctx.lineTo(doorX, fy + doorW / 2 + 1); ctx.arc(doorX + doorW / 2, fy + doorW / 2 + 1, doorW / 2, Math.PI, 0); ctx.lineTo(doorX + doorW, rw.base + 2); ctx.closePath();
      ctx.fillStyle = dc; ctx.fill(); ctx.strokeStyle = grade(dark(s.door, 0.45), mi); ctx.lineWidth = 1.8; ctx.stroke();
      if (fh > 34) { ctx.fillStyle = win ? WARM : grade(HOME.glass, mi); rr(ctx, doorX + doorW * 0.25, fy + 6, doorW * 0.5, Math.min(14, fh * 0.3), 3); ctx.fill(); }
      ctx.fillStyle = grade('#E9DCC0', mi); ctx.beginPath(); ctx.arc(doorX + (s.seed % 2 ? doorW * 0.78 : doorW * 0.22), fy + fh * 0.6, 1.8, 0, TAU); ctx.fill();
    }
    awning(ctx, x, w, rw.awnY, rw.aw, s.awn, mi);
    // flower shop: buckets on the pavement
    if (s.kind === 'flower' && fh > 20 && mi !== 3) for (let i = 0; i < 3; i++) { const bx = wx + 6 + i * 13; if (bx > wx + ww - 4) break; box(ctx, bx - 5, rw.base - 9, 10, 9, grade('#AEB8BE', mi), grade('#78848A', mi), 1.2, 1.5); ctx.fillStyle = grade(HOME.plant, mi); ctx.beginPath(); ctx.arc(bx, rw.base - 12, 5, 0, TAU); ctx.fill(); ctx.fillStyle = grade(['#F0E2C8', '#E6CCC2', '#E3DAB8'][i], mi); ctx.beginPath(); ctx.arc(bx - 2, rw.base - 14, 2.6, 0, TAU); ctx.arc(bx + 2.4, rw.base - 12.5, 2.3, 0, TAU); ctx.fill(); }
  }
  function lamp(ctx, l, mi) {
    const ir = grade(HOME.iron, mi), hi = grade(HOME.ironHi, mi), win = mi === 3;
    box(ctx, l.x - 5, l.base - 10, 10, 10, ir, null, 0, 2);
    ctx.fillStyle = ir; ctx.fillRect(l.x - 2.2, l.head + 14, 4.4, l.base - l.head - 18);
    ctx.fillStyle = hi; ctx.fillRect(l.x - 1.2, l.head + 16, 1.2, l.base - l.head - 24);
    box(ctx, l.x - 4, l.head + 12, 8, 4, ir, null, 0, 1.5);
    // lantern head: a little glass house with a cap
    const gx = l.x, gy = l.head;
    ctx.beginPath(); ctx.moveTo(gx - 6, gy + 13); ctx.lineTo(gx - 8, gy + 1); ctx.lineTo(gx + 8, gy + 1); ctx.lineTo(gx + 6, gy + 13); ctx.closePath();
    ctx.fillStyle = win ? WARM_HI : grade('#F3EBD6', mi); ctx.fill(); ctx.strokeStyle = ir; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx - 10, gy + 1.5); ctx.lineTo(gx, gy - 6); ctx.lineTo(gx + 10, gy + 1.5); ctx.closePath(); ctx.fillStyle = ir; ctx.fill();
    ctx.beginPath(); ctx.arc(gx, gy - 7, 1.8, 0, TAU); ctx.fill();
    if (win) {
      const gr = ctx.createRadialGradient(gx, gy + 7, 2, gx, gy + 7, 22); gr.addColorStop(0, rgba(GLOW, 0.55)); gr.addColorStop(1, rgba(GLOW, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(gx, gy + 7, 22, 0, TAU); ctx.fill();
      ctx.fillStyle = SNOW; ctx.beginPath(); ctx.moveTo(gx - 10, gy + 1); ctx.quadraticCurveTo(gx, gy - 11, gx + 10, gy + 1); ctx.quadraticCurveTo(gx, gy - 4, gx - 10, gy + 1); ctx.fill();
    }
  }
  function trafficLight(ctx, l, mi) {
    const ir = grade(HOME.iron, mi), win = mi === 3;
    box(ctx, l.x - 5, l.base - 10, 10, 10, ir, null, 0, 2);
    ctx.fillStyle = ir; ctx.fillRect(l.x - 2.2, l.head + 30, 4.4, l.base - l.head - 34);
    box(ctx, l.x - 8, l.head - 6, 16, 40, grade('#6E7478', mi), ir, 1.8, 5);
    const lamps = [[LAMPS.red, 0.35], [LAMPS.amber, 0.35], [LAMPS.go, 1]];
    lamps.forEach(([c, a], i) => {
      const y = l.head + 1 + i * 11.5;
      ctx.fillStyle = mix('#5A6064', grade(c, mi), a); ctx.beginPath(); ctx.arc(l.x, y + 3, 4.2, 0, TAU); ctx.fill();
      ctx.fillStyle = ir; ctx.beginPath(); ctx.moveTo(l.x - 5.5, y - 1); ctx.quadraticCurveTo(l.x, y - 4, l.x + 5.5, y - 1); ctx.lineTo(l.x + 5.5, y + 0.5); ctx.quadraticCurveTo(l.x, y - 2, l.x - 5.5, y + 0.5); ctx.fill();
      if (a === 1) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(l.x - 1.3, y + 1.8, 1.3, 0, TAU); ctx.fill(); }
    });
    if (win) snowCap(ctx, l.x - 8, l.x + 8, l.head - 6, 4);
  }
  function tree(ctx, t, mi) {
    const T = TREES[mi], R = rng(t.seed), trunk = grade(T.trunk, mi), tol = grade(dark(T.trunk, 0.35), mi);
    // a little iron tree guard + the trunk
    ctx.strokeStyle = grade(HOME.iron, mi); ctx.lineWidth = 1.6; ctx.beginPath();
    for (const dx of [-9, -3, 3, 9]) { ctx.moveTo(t.x + dx, t.base); ctx.lineTo(t.x + dx * 0.9, t.base - 14); }
    ctx.moveTo(t.x - 10, t.base - 13); ctx.lineTo(t.x + 10, t.base - 13); ctx.stroke();
    const tw = t.r * 0.17;
    ctx.beginPath(); ctx.moveTo(t.x - tw, t.base + 1); ctx.lineTo(t.x - tw * 0.6, t.cy); ctx.lineTo(t.x + tw * 0.6, t.cy); ctx.lineTo(t.x + tw, t.base + 1); ctx.closePath();
    ctx.fillStyle = trunk; ctx.fill(); ctx.strokeStyle = tol; ctx.lineWidth = 1.8; ctx.stroke();
    if (!T.c) {   // winter: bare branches with snow
      const br = [[-0.55, -0.85], [0.6, -0.8], [-0.95, -0.25], [0.95, -0.3], [0.05, -1.05], [-0.3, -0.5], [0.35, -0.55]];
      ctx.lineCap = 'round';
      for (const [dx, dy] of br) {
        const ex = t.x + dx * t.r, ey = t.cy + dy * t.r * 0.95, sx = t.x + dx * 4, sy = t.cy + t.r * 0.35;
        ctx.strokeStyle = trunk; ctx.lineWidth = Math.max(2, t.r * 0.08);
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(t.x + dx * t.r * 0.35, t.cy + dy * t.r * 0.3, ex, ey); ctx.stroke();
        ctx.lineWidth = Math.max(1.4, t.r * 0.045); ctx.beginPath(); ctx.moveTo((sx + ex) / 2 + dx * 6, (sy + ey) / 2); ctx.lineTo((sx + ex) / 2 + dx * t.r * 0.35, (sy + ey) / 2 - t.r * 0.25); ctx.stroke();
        ctx.fillStyle = SNOW; ctx.beginPath(); ctx.ellipse(ex - dx * 3, ey - 1.5, 5, 2.4, dx * 0.4, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse((sx + ex) / 2 + dx * t.r * 0.33, (sy + ey) / 2 - t.r * 0.26, 3.4, 1.8, 0, 0, TAU); ctx.fill();
      }
      return;
    }
    // a round lumpy crown with one-step shading and a soft upper-left highlight
    const lumps = [[0, 0, 0.78], [-0.52, 0.18, 0.58], [0.52, 0.16, 0.58], [-0.26, -0.4, 0.55], [0.3, -0.38, 0.52], [0, 0.35, 0.6]];
    const pts = lumps.map(([dx, dy, k]) => [t.x + dx * t.r, t.cy + dy * t.r, k * t.r * (0.92 + R() * 0.12)]);
    ctx.fillStyle = grade(T.ol, mi); ctx.beginPath(); for (const [x, y, r] of pts) { ctx.moveTo(x + r + 2, y); ctx.arc(x, y, r + 2, 0, TAU); } ctx.fill();
    ctx.fillStyle = grade(T.s, mi); ctx.beginPath(); for (const [x, y, r] of pts) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } ctx.fill();
    ctx.fillStyle = grade(T.c, mi); ctx.beginPath(); for (const [x, y, r] of pts) { const cx = x - r * 0.12, cy = y - r * 0.14; ctx.moveTo(cx + r * 0.78, cy); ctx.arc(cx, cy, r * 0.78, 0, TAU); } ctx.fill();
    ctx.fillStyle = rgba(grade(T.hi, mi), 0.85); ctx.beginPath(); for (let i = 3; i < 5; i++) { const [x, y, r] = pts[i]; ctx.moveTo(x - r * 0.1 + r * 0.32, y - r * 0.3); ctx.ellipse(x - r * 0.1, y - r * 0.3, r * 0.32, r * 0.17, -0.5, 0, TAU); } ctx.fill();
    if (mi === 0) { ctx.fillStyle = grade(T.leaf, mi); for (let i = 0; i < 7; i++) { const a = R() * TAU, d = R() * t.r * 0.8; ctx.beginPath(); ctx.ellipse(t.x + Math.cos(a) * d, t.cy + Math.sin(a) * d * 0.8, 3.2, 1.7, R() * 3, 0, TAU); ctx.fill(); } }
    else { ctx.fillStyle = rgba(grade(T.ol, mi), 0.25); for (let i = 0; i < 5; i++) { const a = R() * Math.PI, d = R() * t.r * 0.6; ctx.beginPath(); ctx.ellipse(t.x + Math.cos(a) * d, t.cy + d * 0.5, 3.6, 1.8, 0.5, 0, TAU); ctx.fill(); } }
  }

  /* ---------------------------------------------------------------- Bibo's building */
  function wing(ctx, g, mi) {
    const N = g.N, w = g.wing, vb = g.keep[1], win = mi === 3;
    const fill = grade(HOME.wall, mi);
    wallRect(ctx, w.x0, w.top, w.x1, w.bot, fill, mi);
    // the shaded outer half (away from the screen centre) + brick quoins on the sky-facing edge
    ctx.fillStyle = rgba(grade(HOME.wallSh, mi), 0.8);
    if (w.side > 0) ctx.fillRect(w.x0 + 1, w.top, Math.max(0, (w.x1 - w.x0) * 0.25), w.bot - w.top); else ctx.fillRect(w.x1 - (w.x1 - w.x0) * 0.25, w.top, (w.x1 - w.x0) * 0.25, w.bot - w.top);
    // string courses
    ctx.fillStyle = grade(HOME.stoneSh, mi);
    for (let y = N.vine.y0 + 30; y < w.bot; y += 118) ctx.fillRect(w.x0, y, w.x1 - w.x0, 4);
    quoins(ctx, w.side > 0 ? w.x1 : w.x0, w.top < 0 ? -15 : w.top + 14, w.bot, w.side, mi);
    // a drainpipe down the far side
    const dx = w.side > 0 ? Math.max(w.x0 + 8, 4) : Math.min(w.x1 - 8, N.W - 6);
    if (dx > 0 && dx < N.W) { ctx.fillStyle = grade('#9AA0A4', mi); ctx.fillRect(dx - 2, w.top + 20, 4, w.bot - w.top); ctx.fillStyle = grade(HOME.iron, mi); for (let y = w.top + 60; y < w.bot; y += 70) ctx.fillRect(dx - 3.5, y, 7, 3); }
    // windows below the lantern string (none behind the lanterns)
    const y0 = vb.y + vb.h + 16, ww = 22, wh = 32;
    for (let y = y0; y + wh < Math.min(w.bot, g.street.y) - 6; y += 80) {
      const cx = w.side > 0 ? (w.x1 + Math.max(4, w.x0)) / 2 - 2 : (w.x0 + Math.min(N.W, w.x1)) / 2 + 2;
      if (cx - ww / 2 - 12 < 0 || cx + ww / 2 + 12 > N.W) continue;
      windowAt(ctx, cx - ww / 2, y, ww, wh, mi, { shut: true, lit: win });
      g.wins.push({ x: cx - ww / 2, y, w: ww, h: wh });
    }
    // a column of windows on the wide outer part of the wing (notch insets), beside the lanterns
    if (w.side > 0 && vb.x - 8 > 56) {
      const cx = Math.max(30, (vb.x - 8) / 2 + 4);
      for (let y = Math.max(N.vine.y0 + 24, 40); y + wh < Math.min(w.bot, g.street.y) - 6; y += 80) { windowAt(ctx, cx - ww / 2, y, ww, wh, mi, { shut: true, box: (y / 80 | 0) % 2 === 1, lit: win }); g.wins.push({ x: cx - ww / 2, y, w: ww, h: wh }); }
    } else if (w.side < 0 && N.W - (vb.x + vb.w) > 64) {
      const cx = (vb.x + vb.w + N.W) / 2;
      for (let y = N.vine.y0 + 24; y + wh < Math.min(w.bot, g.street.y) - 6; y += 80) { windowAt(ctx, cx - ww / 2, y, ww, wh, mi, { shut: true, lit: win }); g.wins.push({ x: cx - ww / 2, y, w: ww, h: wh }); }
    }
    // portrait: the wing's roof (a cornice, a little water tank, a chimney)
    if (w.top > 0) {
      cornice(ctx, w.x0 - 6, w.x1, w.top - 4, 10, mi);
      const tx = w.x0 + 34;
      ctx.strokeStyle = grade(HOME.iron, mi); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(tx - 9, w.top - 4); ctx.lineTo(tx - 7, w.top - 18); ctx.moveTo(tx + 9, w.top - 4); ctx.lineTo(tx + 7, w.top - 18); ctx.stroke();
      box(ctx, tx - 13, w.top - 44, 26, 27, grade('#C3AE90', mi), grade('#8C7860', mi), 2, 4);
      ctx.fillStyle = grade('#A99476', mi); ctx.fillRect(tx + 3, w.top - 42, 8, 23);
      ctx.strokeStyle = grade('#8C7860', mi); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(tx - 12, w.top - 34); ctx.lineTo(tx + 12, w.top - 34); ctx.moveTo(tx - 12, w.top - 26); ctx.lineTo(tx + 12, w.top - 26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx - 15, w.top - 43); ctx.lineTo(tx, w.top - 54); ctx.lineTo(tx + 15, w.top - 43); ctx.closePath(); ctx.fillStyle = grade('#9E8A70', mi); ctx.fill(); ctx.strokeStyle = grade('#7A6650', mi); ctx.lineWidth = 1.8; ctx.stroke();
      if (win) { ctx.fillStyle = SNOW; ctx.beginPath(); ctx.moveTo(tx - 16, w.top - 42); ctx.lineTo(tx, w.top - 56); ctx.lineTo(tx + 16, w.top - 42); ctx.lineTo(tx, w.top - 49); ctx.closePath(); ctx.fill(); }
      const cx = w.x0 + 74; if (cx + 12 < N.W) { box(ctx, cx, w.top - 18, 12, 16, grade(HOME.brick, mi), grade(HOME.brickOl, mi), 1.6, 1.5); box(ctx, cx - 2, w.top - 21, 16, 4, grade(HOME.brickSh, mi), grade(HOME.brickOl, mi), 1.2, 1); if (win) snowCap(ctx, cx - 2, cx + 14, w.top - 21, 3); }
    }
  }
  function balcony(ctx, g, mi) {
    const b = g.balcony, N = g.N, v = N.vine, ir = grade(HOME.iron, mi), hi = grade(HOME.ironHi, mi);
    const y = b.y - 10, x0 = b.x0, x1 = b.x1;
    // the slab + little stone brackets under it
    box(ctx, x0, y, x1 - x0, 10, grade(HOME.stone, mi), grade(HOME.stoneOl, mi), 2, 2.5);
    ctx.fillStyle = grade(HOME.stoneSh, mi); ctx.fillRect(x0 + 2, y + 6, x1 - x0 - 4, 3);
    const inner = b.side > 0 ? x1 - 10 : x0 + 10;
    ctx.beginPath(); ctx.moveTo(inner - 6, y + 10); ctx.lineTo(inner + 6, y + 10); ctx.quadraticCurveTo(inner + 4, y + 18, inner, y + 22); ctx.quadraticCurveTo(inner - 4, y + 18, inner - 6, y + 10); ctx.closePath(); ctx.fillStyle = grade(HOME.stone, mi); ctx.fill(); ctx.strokeStyle = grade(HOME.stoneOl, mi); ctx.lineWidth = 1.6; ctx.stroke();
    // iron railing with balusters + a pot plant behind it
    const rh = 15, px = b.side > 0 ? Math.min(x1 - 26, v.x + 18) : Math.max(x0 + 26, v.x - 18);
    plantPot(ctx, px, y, 0.95, mi);
    ctx.strokeStyle = ir; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0 + 2, y - rh); ctx.lineTo(x1 - 2, y - rh); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.beginPath(); for (let x = x0 + 6; x < x1 - 2; x += 7) { ctx.moveTo(x, y - rh); ctx.lineTo(x, y); } ctx.stroke();
    ctx.strokeStyle = hi; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + 3, y - rh - 1); ctx.lineTo(x1 - 3, y - rh - 1); ctx.stroke();
    if (mi === 3) snowCap(ctx, x0 + 1, x1 - 1, y - rh, 3.5);
    // the curly iron bracket under the slab with the hook the lantern string hangs from (vine.x, vine.y0)
    ctx.strokeStyle = ir; ctx.lineWidth = 2.6; ctx.beginPath();
    ctx.moveTo(v.x - 8, b.y); ctx.lineTo(v.x + 8, b.y);
    ctx.moveTo(v.x, b.y); ctx.lineTo(v.x, b.y + 5); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(v.x, b.y + 7, 2.6, 0, TAU); ctx.stroke();
    const s = b.side; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(v.x - s * 8, b.y); ctx.quadraticCurveTo(v.x - s * 16, b.y + 2, v.x - s * 14, b.y + 9); ctx.arc(v.x - s * 11, b.y + 9, 3, Math.PI, Math.PI + 0.01 + (s > 0 ? -Math.PI * 1.4 : Math.PI * 1.4), s > 0); ctx.stroke();
  }
  function walls(ctx, g, mi) {
    for (const w of g.walls) {
      const front = w.kind === 'front';
      wallRect(ctx, w.x0, w.y0, w.x1, w.y1, grade(front ? HOME.lower : HOME.wallSh, mi), mi);
      if (!front) { ctx.fillStyle = rgba(grade(dark(HOME.wallSh, 0.2), mi), 0.5); ctx.fillRect(w.x0 + 1, w.y0, w.x1 - w.x0 - 2, 8); }
      if (w.quoinR) quoins(ctx, w.x1, w.y0 + (front ? 10 : 4), w.y1, 1, mi);
      if (w.quoinL) quoins(ctx, w.x0, w.y0 + (front ? 10 : 4), w.y1, -1, mi);
      if (front) {
        // a brick string course under the roof slab + the tops of the windows below
        box(ctx, w.x0 - 3, w.y0, w.x1 - w.x0 + 6, 9, grade(HOME.brick, mi), grade(HOME.brickOl, mi), 1.8, 2);
        const n = Math.max(1, Math.floor((w.x1 - w.x0 - 30) / 54)), gap = (w.x1 - w.x0 - n * 24) / (n + 1);
        for (let i = 0; i < n; i++) { const x = w.x0 + gap + i * (24 + gap), y = w.y0 + 22; if (y < g.N.H - 8) { windowAt(ctx, x, y, 24, 36, mi, { shut: true, lit: mi === 3 }); g.wins.push({ x, y, w: 24, h: 36 }); } }
      } else {
        // the set-back storey: stone string courses, a warm wall lantern beside the door-side edge
        ctx.fillStyle = grade(HOME.stoneSh, mi);
        for (let y = w.y0 + 58; y < Math.min(w.y1, g.N.platform.y) - 20; y += 64) ctx.fillRect(w.x0 + 2, y, w.x1 - w.x0 - 4, 4);
        { const pb0 = g.keep[0], side = (w.x1 - (pb0.x + pb0.w)) >= (pb0.x - w.x0) ? 1 : -1, lx = side > 0 ? Math.min(w.x1 - 16, pb0.x + pb0.w + 2) : Math.max(w.x0 + 16, pb0.x - 2), ly = w.y0 + 30;
          if (lx > w.x0 + 10 && lx < w.x1 - 10) { const ir = grade(HOME.iron, mi); ctx.fillStyle = ir; ctx.fillRect(lx - 1.5, ly - 2, 3, 10); ctx.beginPath(); ctx.moveTo(lx - 7, ly + 8); ctx.lineTo(lx + 7, ly + 8); ctx.lineTo(lx + 5, ly + 22); ctx.lineTo(lx - 5, ly + 22); ctx.closePath(); ctx.fillStyle = mi === 3 ? WARM_HI : grade('#F3EBD6', mi); ctx.fill(); ctx.strokeStyle = ir; ctx.lineWidth = 1.6; ctx.stroke(); ctx.fillStyle = ir; ctx.beginPath(); ctx.moveTo(lx - 8, ly + 8.5); ctx.lineTo(lx, ly + 3); ctx.lineTo(lx + 8, ly + 8.5); ctx.closePath(); ctx.fill(); g.wins.push({ x: lx - 5, y: ly + 8, w: 10, h: 14, lamp: true }); } }
        // the set-back storey: one window where the rocket never stands (left / right of the pad box), else a plain wall
        const pb = g.keep[0], n = g.N;
        const cand = [];
        if (pb.x - w.x0 > 44) cand.push((w.x0 + pb.x) / 2);
        if (w.x1 - (pb.x + pb.w) > 44) cand.push((pb.x + pb.w + w.x1) / 2);
        if (!n.portrait) for (const cx of cand) { windowAt(ctx, cx - 10, w.y0 + 36, 20, 30, mi, { lit: mi === 3 }); g.wins.push({ x: cx - 10, y: w.y0 + 36, w: 20, h: 30 }); }
        else {
          const ww = 26, hh = Math.min(40, n.H - w.y0 - 40);
          if (hh > 18) { const m = Math.max(1, Math.floor((w.x1 - w.x0 - 30) / 62)), gap = (w.x1 - w.x0 - m * ww) / (m + 1); for (let i = 0; i < m; i++) { const x = w.x0 + gap + i * (ww + gap); windowAt(ctx, x, w.y0 + 26, ww, hh, mi, { shut: i % 2 === 0, box: i % 2 === 1, lit: mi === 3 }); g.wins.push({ x, y: w.y0 + 26, w: ww, h: hh }); } }
        }
      }
    }
  }
  function hut(ctx, h, mi, g) {
    const { x, y, w, wallH, roofH } = h, x0 = x - w / 2, yw = y - wallH, win = mi === 3;
    const ol = grade(HOME.wallOl, mi);
    // walls with quoins at both corners
    wallRect(ctx, x0, yw, x0 + w, y + 2, grade(HOME.wall, mi), mi);
    ctx.fillStyle = rgba(grade(HOME.wallSh, mi), 0.9); ctx.fillRect(x0 + w * 0.78, yw, w * 0.22 - 1, wallH + 2);
    ctx.fillRect(x0 + 1, yw, w - 2, Math.min(8, wallH * 0.14));
    quoins(ctx, x0, yw + 6, y, -1, mi); quoins(ctx, x0 + w, yw + 6, y, 1, mi);
    // the window (shutters + flower box), and a door (portrait) or a small round window (landscape)
    const ww = clamp(w * 0.24, 18, 30), wh = clamp(wallH * 0.5, 20, 36);
    const wx = h.door > 0 ? x - w * 0.18 - ww / 2 : x - ww / 2 + w * 0.06, wy = yw + Math.max(10, (wallH - wh) * 0.36);
    windowAt(ctx, wx, wy, ww, wh, mi, { shut: true, box: true, lit: win });
    h.winRect = { x: wx, y: wy, w: ww, h: wh };
    if (h.door > 0) {
      const dw = clamp(w * 0.18, 18, 26), dh = Math.min(wallH * 0.78, 50), dx = x + w * 0.24 - dw / 2, dy = y - dh;
      ctx.beginPath(); ctx.moveTo(dx, y); ctx.lineTo(dx, dy + dw / 2); ctx.arc(dx + dw / 2, dy + dw / 2, dw / 2, Math.PI, 0); ctx.lineTo(dx + dw, y); ctx.closePath();
      ctx.fillStyle = grade(HOME.door, mi); ctx.fill(); ctx.strokeStyle = grade(HOME.shutterOl, mi); ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = win ? WARM : grade(HOME.glass, mi); ctx.beginPath(); ctx.arc(dx + dw / 2, dy + dw / 2 + 2, dw * 0.28, 0, TAU); ctx.fill();
      ctx.fillStyle = grade('#E9DCC0', mi); ctx.beginPath(); ctx.arc(dx + dw * 0.78, y - dh * 0.42, 1.9, 0, TAU); ctx.fill();
      h.doorBox = { x: dx, y: dy, w: dw, h: dh };
    } else {
      const rx = x0 + w * 0.2, ry = wy + wh * 0.4, r = Math.min(8, w * 0.07);
      ctx.fillStyle = grade(HOME.frame, mi); ctx.beginPath(); ctx.arc(rx, ry, r + 3, 0, TAU); ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = win ? WARM : grade(HOME.glass, mi); ctx.beginPath(); ctx.arc(rx, ry, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = grade(HOME.frame, mi); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(rx - r, ry); ctx.lineTo(rx + r, ry); ctx.moveTo(rx, ry - r); ctx.lineTo(rx, ry + r); ctx.stroke();
      h.round = { x: rx, y: ry, r };
    }
    // the mansard roof (terracotta tiles) on a stone eave, flat top (the pigeon's perch), a chimney, a dormer-less clean top
    const ov = 10, top = y - wallH - roofH, inset = roofH * 0.42;
    const rx0 = x0 - ov, rx1 = x0 + w + ov;
    const shape = () => { ctx.beginPath(); ctx.moveTo(rx0, yw + 2); ctx.lineTo(rx0 + inset, top); ctx.lineTo(rx1 - inset, top); ctx.lineTo(rx1, yw + 2); ctx.closePath(); };
    // chimney behind the roof (left part, away from the perch)
    const cx = x - w * 0.3;
    box(ctx, cx - 6, top - 14, 12, 20, grade(HOME.brick, mi), grade(HOME.brickOl, mi), 1.8, 1.5);
    box(ctx, cx - 8, top - 17, 16, 4.5, grade(HOME.brickSh, mi), grade(HOME.brickOl, mi), 1.4, 1);
    if (win) snowCap(ctx, cx - 8, cx + 8, top - 17, 3.5);
    shape(); ctx.fillStyle = grade(HOME.roof, mi); ctx.fill();
    ctx.save(); shape(); ctx.clip();
    ctx.fillStyle = grade(HOME.roofSh, mi); ctx.beginPath(); ctx.moveTo(rx1 - inset - 2, top); ctx.lineTo(rx1 + 2, yw + 4); ctx.lineTo(rx1 - inset - w * 0.12, yw + 4); ctx.closePath(); ctx.fill();
    // scalloped tile rows
    ctx.strokeStyle = rgba(grade(HOME.roofOl, mi), 0.55); ctx.lineWidth = 1.4;
    for (let ry = top + 9, row = 0; ry < yw + 2; ry += 9, row++) { ctx.beginPath(); for (let tx = rx0 - 4 + (row % 2) * 5; tx < rx1 + 4; tx += 10) { ctx.moveTo(tx, ry); ctx.quadraticCurveTo(tx + 5, ry + 5, tx + 10, ry); } ctx.stroke(); }
    ctx.restore();
    shape(); ctx.strokeStyle = grade(HOME.roofOl, mi); ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    // highlight on the lit slope + a ridge cap on the flat top
    ctx.strokeStyle = rgba(grade(HOME.roofHi, mi), 0.9); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(rx0 + inset + 2, top + 5); ctx.lineTo(rx0 + 5, yw - 3); ctx.stroke();
    box(ctx, rx0 + inset - 3, top - 4, rx1 - rx0 - 2 * inset + 6, 6, grade(HOME.stone, mi), grade(HOME.stoneOl, mi), 1.8, 2);
    if (win) { snowCap(ctx, rx0 + inset - 3, rx1 - inset + 3, top - 4, 6); ctx.fillStyle = SNOW; ctx.beginPath(); ctx.moveTo(rx0 + inset - 2, top + 1); ctx.lineTo(rx0 + inset * 0.45, top + roofH * 0.5); ctx.lineTo(rx0 + inset * 0.7, top + roofH * 0.45); ctx.lineTo(rx0 + inset + 6, top + 2); ctx.closePath(); ctx.fill(); }
    // the stone eave between roof and walls
    box(ctx, rx0 - 2, yw - 1, rx1 - rx0 + 4, 6, grade(HOME.stone, mi), grade(HOME.stoneOl, mi), 1.8, 2);
    if (win) snowCap(ctx, rx0 - 2, rx1 + 2, yw - 1, 4);
    g.wins.push(Object.assign({ hut: true }, h.winRect));
  }
  function deck(ctx, d, mi) {
    cornice(ctx, d.x0, d.x1, d.y, d.th, mi);
    // little stone corbels under it
    ctx.fillStyle = grade(HOME.stone, mi); ctx.strokeStyle = grade(HOME.stoneOl, mi); ctx.lineWidth = 1.4;
    for (let x = d.x0 + 12; x < d.x1 - 8; x += 26) { ctx.beginPath(); ctx.moveTo(x - 5, d.y + d.th); ctx.lineTo(x + 5, d.y + d.th); ctx.lineTo(x + 2, d.y + d.th + 8); ctx.lineTo(x - 2, d.y + d.th + 8); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  function bridge(ctx, b, mi) {
    const ir = grade(HOME.iron, mi), hi = grade(HOME.ironHi, mi);
    const at = (t, dy) => { const u = 1 - t, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2 + b.sag * 2; return [u * u * b.x0 + 2 * u * t * cx + t * t * b.x1, u * u * (b.y0 + dy) + 2 * u * t * (cy + dy * 0.6) + t * t * (b.y1 + dy)]; };
    // a short stone stub from the roof edge
    box(ctx, b.x0 - 14, b.y0 - 2, 20, 9, grade(HOME.stone, mi), grade(HOME.stoneOl, mi), 1.6, 2);
    // the walkway (a stone-and-iron deck) + an arched truss under it
    ctx.lineCap = 'round';
    for (const [col, w] of [[grade(HOME.stoneOl, mi), 9], [grade(HOME.stone, mi), 6]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); let p = at(0, 2); ctx.moveTo(p[0], p[1]); for (let i = 1; i <= 16; i++) { p = at(i / 16, 2); ctx.lineTo(p[0], p[1]); } ctx.stroke(); }
    ctx.strokeStyle = ir; ctx.lineWidth = 2; ctx.beginPath();
    const n = 7;
    for (let i = 1; i < n; i++) { const a = at(i / n, 6), d = Math.sin(i / n * Math.PI) * 8; ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0], a[1] + d); }
    let p = at(0, 6); ctx.moveTo(p[0], p[1]); for (let i = 1; i <= 16; i++) { const t = i / 16; p = at(t, 6); ctx.lineTo(p[0], p[1] + Math.sin(t * Math.PI) * 8); }
    ctx.stroke();
    // railing: a top rail + balusters
    ctx.strokeStyle = ir; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i <= 10; i++) { const a = at(i / 10, -22), q = at(i / 10, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(q[0], q[1]); }
    ctx.stroke();
    ctx.lineWidth = 2.6; ctx.beginPath(); p = at(0, -22); ctx.moveTo(p[0], p[1]); for (let i = 1; i <= 16; i++) { p = at(i / 16, -22); ctx.lineTo(p[0], p[1]); } ctx.stroke();
    ctx.strokeStyle = hi; ctx.lineWidth = 1; ctx.beginPath(); p = at(0, -23); ctx.moveTo(p[0], p[1]); for (let i = 1; i <= 16; i++) { p = at(i / 16, -23); ctx.lineTo(p[0], p[1]); } ctx.stroke();
    if (mi === 3) { ctx.strokeStyle = SNOW; ctx.lineWidth = 3; ctx.beginPath(); p = at(0, -24); ctx.moveTo(p[0], p[1]); for (let i = 1; i <= 16; i++) { p = at(i / 16, -24); ctx.lineTo(p[0], p[1]); } ctx.stroke(); }
  }
  function roofSlab(ctx, p, mi) {
    // fallback launch roof (render normally draws IsleArt.drawPlatform instead): a stone slab with a painted ring
    box(ctx, p.x0, p.y, p.x1 - p.x0, p.th, grade(HOME.stone, mi), grade(HOME.stoneOl, mi), 2.4, 3);
    ctx.fillStyle = grade(HOME.stoneSh, mi); ctx.fillRect(p.x0 + 2, p.y + p.th * 0.6, p.x1 - p.x0 - 4, p.th * 0.4 - 1.5);
    ctx.strokeStyle = grade('#F3EBDD', mi); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse((p.x0 + p.x1) / 2, p.y + 4, (p.x1 - p.x0) * 0.3, 3, 0, 0, TAU); ctx.stroke();
    if (mi === 3) { snowCap(ctx, p.x0, p.x0 + 26, p.y, 4); snowCap(ctx, p.x1 - 26, p.x1, p.y, 4); }
  }

  /* ---------------------------------------------------------------- the static scene */
  function drawStatic(ctx, L, mi, noPlatform) {
    const g = plan(L);
    g.wins = [];
    street(ctx, g, mi);
    for (const s of g.shops) shop(ctx, s, g, mi);
    for (const t of g.trees) tree(ctx, t, mi);
    for (const l of g.lamps) lamp(ctx, l, mi);
    if (g.tlight) trafficLight(ctx, g.tlight, mi);
    // Bibo's building: walls under the roofs, the wing, the balcony, the top storey + its cornice, the footbridge, the launch roof
    const sets = g.walls.filter(w => w.kind === 'set'), fronts = g.walls.filter(w => w.kind !== 'set');
    walls(ctx, Object.assign({}, g, { walls: sets }), mi);
    if (g.wing) wing(ctx, g, mi);
    walls(ctx, Object.assign({}, g, { walls: fronts, wins: g.wins }), mi);
    if (g.balcony) balcony(ctx, g, mi);
    if (g.hut) hut(ctx, g.hut, mi, g);
    if (g.deck) deck(ctx, g.deck, mi);
    if (g.bridge) bridge(ctx, g.bridge, mi);
    if (g.platform && !noPlatform) roofSlab(ctx, g.platform, mi);
  }

  /* ---------------------------------------------------------------- cache + drawCanopy */
  function makeCanvas(w, h) {
    const A = BC.Assets;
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
  function hangingSign(ctx, s, mi, a) {
    const ir = grade(HOME.iron, mi);
    ctx.strokeStyle = ir; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + 24, s.y); ctx.stroke();
    ctx.save(); ctx.translate(s.x + 16, s.y); ctx.rotate(a);
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-5, 4); ctx.moveTo(5, 0); ctx.lineTo(5, 4); ctx.stroke();
    box(ctx, -10, 4, 20, 20, grade(AWN_CREAM, mi), grade('#9C7A5A', mi), 1.8, 10);
    signIcon(ctx, s.kind, 0, 14, 0.85, grade('#9C7A5A', mi));
    if (mi === 3) { ctx.fillStyle = SNOW; ctx.beginPath(); ctx.ellipse(0, 5, 8, 2.6, 0, Math.PI, TAU); ctx.fill(); }
    ctx.restore();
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
    // Bibo's windows glow warm (winter / dusk)
    const night = opt.night != null ? clamp(opt.night, 0, 1) : (mi === 3 ? 1 : 0);
    if (night > 0.01 && g.wins && g.wins.length) {
      const fl = 0.92 + 0.08 * Math.sin(t * 2.3) * Math.sin(t * 3.7 + 1);
      for (const w of g.wins) {
        const cx = w.x + w.w / 2, cy = w.y + w.h / 2, r = Math.max(w.w, w.h) * (w.hut ? 1.5 : 1.1);
        const gr = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
        gr.addColorStop(0, rgba(GLOW, (w.hut ? 0.5 : 0.3) * night * fl)); gr.addColorStop(1, rgba(GLOW, 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
        if (mi !== 3 && !w.lamp) { ctx.globalAlpha = a0 * night * 0.85; ctx.fillStyle = WARM; ctx.fillRect(w.x + 1, w.y + 1, w.w / 2 - 2, w.h * 0.48 - 1.5); ctx.fillRect(w.x + w.w / 2 + 1, w.y + 1, w.w / 2 - 2, w.h * 0.48 - 1.5); ctx.fillRect(w.x + 1, w.y + w.h * 0.48 + 1.5, w.w / 2 - 2, w.h * 0.52 - 2.5); ctx.fillRect(w.x + w.w / 2 + 1, w.y + w.h * 0.48 + 1.5, w.w / 2 - 2, w.h * 0.52 - 2.5); ctx.globalAlpha = a0; }
      }
    }
    // hanging shop signs, swaying gently
    const sway = opt.quality != null && opt.quality < 0.5 ? 0 : 1;
    for (const s of g.signs) hangingSign(ctx, s, mi, sway * (0.07 * Math.sin(t * 1.1 + s.ph) + 0.025 * Math.sin(t * 2.7 + s.ph * 1.7)));
    ctx.restore();
  }

  /* ---------------------------------------------------------------- overhead wires (formerly lianas) */
  function squirrelLiana(layout) {
    const N = norm(layout), { W, ins, play, portrait, vine } = N;
    if (!portrait) {
      const x0 = vine.x + 38, y0 = vine.y0 - 6, x1 = W + 14, y1 = play.y0 + 14, sag = 46;
      return { x0, y0, x1, y1, sag, y: (y0 + y1) / 2 + sag };
    }
    const x0 = -14, x1 = W + 14, y0 = play.y0 + 8, y1 = play.y0 + 2, sag = 40;
    return { x0, y0, x1, y1, sag, y: (y0 + y1) / 2 + sag };
  }
  /** y of the squirrel's wire at x (quadratic sag) */
  function yAt(layout, x) { const l = squirrelLiana(layout), u = clamp((x - l.x0) / (l.x1 - l.x0), 0, 1); return l.y0 + (l.y1 - l.y0) * u + 4 * l.sag * u * (1 - u); }
  function lianaPlan(layout) {
    const N = norm(layout), { W, ins, play, portrait, hud, home } = N;
    const l = squirrelLiana(layout);
    const hb = (hud && hud.y + hud.h) || ins.top + 96;
    const strands = [], edges = [];
    if (!portrait) {
      // a bunting guy-wire from the top-right corner down to the main wire, and a pendant lamp near the right edge
      const sx = W - ins.right - 150; strands.push({ kind: 'guy', x0: W + 10, y0: Math.max(hb + 30, play.y0 - 20), x1: sx, y1: yAt(layout, sx), ph: 0.4 });
      const px = l.x1 - 80; strands.push({ kind: 'lamp', x: px, y0: yAt(layout, px), y1: yAt(layout, px) + 54, ph: 2.1 });
      edges.push([l.x0 + 6, home.x1 + 40], [W - ins.right - 150, W + 10]);
    } else {
      const sx = ins.left + 150; strands.push({ kind: 'guy', x0: -10, y0: play.y0 - 40, x1: sx, y1: yAt(layout, sx), ph: 1.1 });
      const px = l.x0 + 120; strands.push({ kind: 'lamp', x: px, y0: yAt(layout, px), y1: yAt(layout, px) + 46, ph: 0.2 });
      edges.push([-10, ins.left + 150], [W - ins.right - 150, W + 10]);
    }
    return { l, strands, edges };
  }
  function flags(ctx, pts, C, t, ph, every) {
    // small triangular bunting flags hanging from a polyline (pts), alternating cream / teal, fluttering
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      if (i % every) continue;
      const a = Math.atan2(q[1] - p[1], q[0] - p[0]), fl = 0.12 * Math.sin(t * 2.2 + i * 0.9 + ph);
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, 0); ctx.rotate(fl); ctx.lineTo(6.5, 15); ctx.closePath();
      ctx.fillStyle = C.flag[(i / every) % 2]; ctx.fill(); ctx.strokeStyle = C.flagOl; ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.restore();
    }
  }
  function wirePts(x0, y0, x1, y1, sag, n) { const pts = []; for (let i = 0; i <= n; i++) { const u = i / n; pts.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + 4 * sag * u * (1 - u)]); } return pts; }
  function strokePts(ctx, pts, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.stroke(); }
  function drawLianas(ctx, layout, mood, opt) {
    if (!ctx || !layout || !layout.W) return;
    opt = opt || {};
    const mi = mIndex(mood), t = opt.t || 0, P = lianaPlan(layout), win = mi === 3;
    const C = { wire: grade('#585D62', mi), hi: rgba(grade('#9AA0A6', mi), 0.8), flag: BUNT.map(c => grade(c, mi)), flagOl: grade('#8C8270', mi), lamp: grade(HOME.iron, mi) };
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // the squirrel's wire (a gentle breathing sag)
    const l = P.l, sg = l.sag + 2 * Math.sin(t * 0.7);
    const pts = wirePts(l.x0, l.y0, l.x1, l.y1, sg, 60);
    strokePts(ctx, pts, C.wire, 3.4); strokePts(ctx, pts.map(p => [p[0], p[1] - 1]), C.hi, 1);
    if (win) strokePts(ctx, pts.map(p => [p[0], p[1] - 2.4]), rgba(SNOW, 0.95), 2.2);
    // an insulator where the wire meets the balcony (landscape)
    if (!norm(layout).portrait) { ctx.fillStyle = grade('#E9E2D2', mi); ctx.strokeStyle = C.wire; ctx.lineWidth = 1.4; rr(ctx, l.x0 - 4, l.y0 - 4, 9, 8, 3); ctx.fill(); ctx.stroke(); }
    // bunting only near the screen edges (never across the sky centre)
    const fpts = pts.filter(p => P.edges.some(([a, b]) => p[0] >= a && p[0] <= b));
    // group consecutive points into runs so flags never bridge the centre gap
    let run = [];
    const flush = () => { if (run.length > 1) flags(ctx, run, C, t, 0, 1); run = []; };
    for (let i = 0; i < pts.length; i++) { if (fpts.indexOf(pts[i]) >= 0) run.push(pts[i]); else flush(); }
    flush();
    // strands: a bunting guy-wire from a top corner; a little pendant street lamp hanging from the wire
    for (const s of P.strands) {
      if (s.kind === 'guy') {
        const gp = wirePts(s.x0, s.y0, s.x1, s.y1 + 1.5 * Math.sin(t * 0.7), 10, 9);
        strokePts(ctx, gp, C.wire, 2.4);
        if (win) strokePts(ctx, gp.map(p => [p[0], p[1] - 2]), rgba(SNOW, 0.9), 1.8);
        flags(ctx, gp, C, t, s.ph, 1);
      } else {
        const sw = 0.06 * Math.sin(t * 0.9 + s.ph), len = s.y1 - s.y0;
        ctx.save(); ctx.translate(s.x, s.y0 + 2 * Math.sin(t * 0.7)); ctx.rotate(sw);
        ctx.strokeStyle = C.lamp; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len - 12); ctx.stroke();
        ctx.fillStyle = C.lamp; ctx.beginPath(); ctx.moveTo(-11, len); ctx.quadraticCurveTo(-9, len - 12, 0, len - 13); ctx.quadraticCurveTo(9, len - 12, 11, len); ctx.closePath(); ctx.fill();
        ctx.fillStyle = win ? WARM_HI : grade('#F3EBD6', mi); ctx.beginPath(); ctx.ellipse(0, len + 1, 6, 4, 0, 0, Math.PI); ctx.fill();
        if (win) { const gr = ctx.createRadialGradient(0, len + 3, 2, 0, len + 3, 22); gr.addColorStop(0, rgba(GLOW, 0.5)); gr.addColorStop(1, rgba(GLOW, 0)); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, len + 3, 22, 0, TAU); ctx.fill(); ctx.fillStyle = SNOW; ctx.beginPath(); ctx.ellipse(0, len - 12, 7, 2.6, 0, Math.PI, TAU); ctx.fill(); }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- public */
  function homeProps(layout) { if (!layout || !layout.W) return []; return plan(layout).props.map(p => Object.assign({}, p)); }
  function keepBoxes(layout) { if (!layout || !layout.W) return []; return plan(layout).keep.map(k => Object.assign({}, k)); }
  function pigeonPerch(layout) { if (!layout || !layout.W) return null; const p = plan(layout).perch; return { x: p.x, y: p.y }; }

  BC.CityArt = {
    drawCanopy, drawLianas, homeProps, keepBoxes, squirrelLiana, yAt, pigeonPerch,
    COLORS: MOODS.reduce((o, m, i) => (o[m] = TREES[i], o), {}), HOME, WOOD: HOME, STREET, MOODS,
    _plan: plan, _norm: norm,
    _reset() { PLANS = new Map(); CACHE = new Map(); },
  };
})(typeof window !== 'undefined' ? (window.BC = window.BC || {}) : (globalThis.BC = globalThis.BC || {}));
