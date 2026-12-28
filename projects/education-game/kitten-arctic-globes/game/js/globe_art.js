// YG.GlobeArt — code-drawn SNOW GLOBES for Yuki's Snow Globes (character artist B): a round glass dome on a chunky honey-wood
// base with a cream knitted band; closed = a blizzard behind frosted glass (identical on every globe), open = clear glass, the
// snow settled in a soft drift and the picture inside. Also the carved ICE WALL (ice blocks, one snowy ledge per row with
// icicles, a fluffy snow cornice), growing ice crystals (drawFern), twirling glitter snowflakes (drawButterfly), colour things
// (mitten, hat, sled, ball, boot, kite), a knitted-flag + snowflake cheer bunting and the star.
// Contract: docs/DESIGN.md §1, §1.1, §3, §5. Classic script; safe to require() in node: document / canvases are only touched
// lazily inside draw calls (no canvas → everything is painted directly, uncached).
//
// Everything is drawn CENTRED at (0,0) in the current transform unless stated:
//   drawLeaf(ctx, w, h, face, open, opt)   (aliases drawGlobe, drawFlower, drawBud, drawCard, drawClam, drawPod, drawStone) a snow
//                                          globe in its w × h box, its BOTTOM at y = +h/2 (it stands on the ledge). DESIGN §1:
//                                          dome centre (0, −0.10·h), R = 0.38·w; base = bottom 0.24·h, 0.74·w wide. open 0 =
//                                          blizzard (frost α 0.92 + ≈ 26 swirling flakes, picture hidden, identical for every
//                                          face), 1 = clear (drift in the bottom 18 % of the dome, a few last flakes, shine).
//                                          Between: the frost wipes away from the TOP (edge y = −R + 2R·open, soft 0.2R), the
//                                          flakes fall toward the drift (height ∝ 1 − open), the face fades in from FACE_OPEN
//                                          0.45 (alpha (open − 0.45)/0.35). open > 1 (≤ 1.12): the drift puffs up a little.
//   drawFace(ctx, w, h, face, opt)          the face alone on a frosty ice tile (Talk time, title); opt.plain → no tile
//   drawTree(ctx, rect, tree, opt)          (aliases drawIceWall, drawJungleTree, drawReef, drawShop, drawStation, drawSite) NOT
//                                          centred: the ICE WALL in rect = layout.grid.building {x, y, w, h, roofH, pad, rows:[{y
//                                          (= globe bottoms = ledge top), x0, x1, pods?:[x…]}], cw?, pods?}: carved ice blocks,
//                                          one snowy ledge per row with its flat TOP at row.y + icicles under it, a snow cornice
//                                          in the roofH band above rect.y, a snow bank at the foot. No text.
//   drawFiddlehead(ctx, size, colour, b, t) (aliases drawCrystal, drawAnemone, drawLollipop) an ice crystal growing from the ledge:
//                                          base (0,0) = the ledge top, grows UP on a short icy stalk; b 0..1.2; arm tips tinted
//                                          with the pair colour (light), the centre gem in the pair colour, a white glint
//   drawFern(ctx, x, y, size, b, mood, colour, t)  (alias drawSprout) = drawFiddlehead at (x, y)
//   drawPad(ctx, x, y, w, opt)              a soft blue contact shadow in the snow under a globe of width w (opt.light)
//   drawThing(ctx, obj, colorKey, size)     mitten | hat | sled | ball | boot | kite (+ the old butterfly, bird, umbrella, boat,
//                                          fish, shell, starfish, bucket, balloon, flower, cup as fallbacks), fits size × size
//   drawButterfly(ctx, colorKey, size, ph)  (aliases drawSnowflake, drawPearl, drawBubble, drawSweet, drawSparkle, drawDragonfly)
//                                          a glittering six-armed snowflake with a soft glow, arms tinted with the colour (light),
//                                          ink outline; ph = spin (radians of the renderer's flap clock: it turns ≈ 0.12·ph)
//   drawGarland(ctx, x0, y0, x1, y1, t)     absolute coords; a yarn bunting of little knitted flags + snowflakes, swaying with t
//   drawStar(ctx, size, text, opt)          as Gigi
//   geometry(w, h)                          the globe's parts in local coords: {C, R, dome, base, drift, face, fern…}
//   lidTop(w, h, open)                      (alias flowerTop, globeTop) the screen y of the dome top (constant)
//   vineY(row, x, t, i, sway)               (aliases ledgeY, shelfY, branchY) the globe bottoms of the row = ledge top = row.y
//   railY(row, cw)                          the ledge top = row.y
//
// drawLeaf opt: { light 0..1 (match: warm gold halo + sparkles + a warm wash in the glass), glow 0..1 (hint: soft white-mint halo
//   + mint rim), droop 0..1 (mismatch: frost creeps back from the rim ≤ 0.35R, cool tint, the picture shrinks ≤ 6 %), grow 0..1.2
//   (pop-up scale about the bottom centre; default 1 — leave it unset when the renderer scales itself), bloom 0..1.2 (the ice
//   crystal, unless noFern), squash 0..1 (anchored at the bottom), bounce px (the picture hops), wiggle rad (the whole globe
//   shivers about its bottom centre), sprite(name, x, y, size), night 0..1 (a gentle cool veil), mood/season 0..3 (sunny,
//   breezy, rain = slightly cooler glass, rainbow = a pastel glint in the shine), fern (crystal colour), noFern, t (s: flakes,
//   sparkles), seed (flake pattern), alpha, lift 0..1 (the contact shadow shrinks), shadow:false }. axis / fdir are ignored.
// face: { kind:'color'|'shape'|'dots'|'number'|'letter'|'text'|'animal'|'home'|'food'|'parity', value, color?, obj?, shape?,
//         sprite?, text?, n?, scale?, parity?:'odd'|'even' (a blue / orange ring round the picture in the dome) }
// drawTree tree: the world's w.building. bark / frame / rock (+Dark) only TINT the calm ice (8 %); ledge / rail / moss tint the
//   ledge's ice slab a touch; flag → one soft flag on the cornice; kind 'blocks' (brick courses) | 'glacier' (big uneven slabs) |
//   'igloo' (rounded blocks) (old kinds kapok / fig / palm / block / stack / spire / quarry / mesa / cliff map to these). opt: {
//   mood / season 0..3, light 0..1 (cheer glow), night 0..1 (cool veil), t (glints) }.
// Bitmaps cached per (key, size bucket of 2 px, device scale): face contents, the globe base, the glass back / front, the whole
// closed globe (per mood) and walls (≤ 4). Flakes, the frost edge, the drift, halos and sparkles are drawn live.
(function (YG) {
  'use strict';

  // ================================================================ palette & colour helpers
  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var INKC = '#2E3A4A';   // outlines: deep slate-ink (never pure black), DESIGN §3
  var FOREST = INKC, SEAINK = INKC, COCOA = INKC, NAVY = INKC;   // old names
  // the snow globe (DESIGN §1)
  var GLOBE = { frost: '#EEF6FB', frostA: 0.92, in0: '#F4FAFE', in1: '#DCEBF5', rim: '#9FC3D8', shine: '#FFFFFF', flake: '#FFFFFF',
    flakeLine: '#A9C4D8', drift: '#FFFFFF', driftShade: '#D3E3EE', driftLine: '#9FBFD4', ring: '#E3EFF7', line: INKC };
  var BASE = { wood: '#C9925E', shade: '#A8744A', light: '#E2B47E', band: '#F4E9D6', stitch: '#D9C8AE', bandShade: '#E6D7BF', line: INKC };
  // the ice wall (DESIGN §1, §3)
  var ICE = { ice: '#DCEEF6', shade: '#B8D6E6', light: '#F4FBFF', line: '#A9C9DB', deep: '#7FA8C2', glacier: '#A9CDE0' };
  var SNOWC = { snow: '#FFFFFF', under: '#CFE1EC', shade: '#DCE9F2', fill: '#FBFDFF' };
  var CREAM = '#FFF4E2';
  // old names (tests / shared code): the "card" outside = the globe, its inside / panel = the clear glass
  var FLOWER = { base: GLOBE.frost, rib: GLOBE.in1, shade: GLOBE.in1, light: GLOBE.in0, line: INKC, deep: ICE.deep, tip: GLOBE.in1,
    inner: GLOBE.in0, disc: GLOBE.in0, wood: BASE.wood, band: BASE.band, icing: GLOBE.frost, paper: GLOBE.in0, mint: '#DDF8F4', trim: BASE.wood };
  var CLAM = FLOWER, CARD = FLOWER, HULL = FLOWER, STONE = FLOWER;
  var PET = FLOWER, CUP = BASE;
  var PORT = { fill: GLOBE.in0, fill2: GLOBE.in1, rim: GLOBE.rim, line: GLOBE.rim, deep: ICE.deep, hi: '#FFFFFF', lit: '#FFF3D2' };
  var DISC = PORT, GEODE = PORT, UNDER = PORT;
  var GOLDGLOW = '#FFE08A', AMBER = GOLDGLOW, HINT = '#E4FAF2', HINTRIM = '#4FC7A6';
  // the ice crystal (never answer blue: pale glacier ice; the tips take the pair colour)
  var CRYSTAL = { base: '#CFE6F2', dark: '#7FA8C2', light: '#F4FBFF' };
  var FERN = CRYSTAL, STICK = CRYSTAL;
  var SPROUT_STAR = { base: '#FFE08A', dark: '#C98F1C', light: '#FFF3C4' };
  var STEM = { base: '#739F5E', dark: '#4F7A42' };   // old flower-thing stems
  var GOLD = AMBER;
  var INK = { ink: INKC, soft: '#C9DCE8' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  var THINGS = ['mitten', 'hat', 'sled', 'ball', 'boot', 'kite'];
  var OLD_THINGS = ['butterfly', 'bird', 'umbrella', 'boat', 'fish', 'shell', 'starfish', 'bucket', 'balloon', 'flower', 'cup'];
  var DOT_COLORS = ['red', 'blue', 'purple', 'orange', 'red'];   // count dots by n (never yellow / green / pink on the pale glass)
  // ice tints keyed by the wall kind [base, dark]; the wall never goes louder than these
  var ICES = { ice: ['#DCEEF6', '#B8D6E6'], blocks: ['#DCEEF6', '#B8D6E6'], glacier: ['#D6ECF4', '#AFCFE2'], igloo: ['#E2F0F6', '#BED8E6'] };
  var BARKS = ICES, ROCKS = ICES, GINGERS = ICES, STEELS = ICES;   // old names
  var LEDGE = { base: ICE.glacier, top: SNOWC.snow, dark: ICE.deep, under: SNOWC.under, snow: SNOWC.snow, icicle: '#E8F5FB', icicleShade: '#A9CDE0' };
  var WAFER = LEDGE, BRANCH = LEDGE;
  var SAND = { base: '#C9B08A', dark: '#A68E6A', light: '#DCC8A6' };   // the old bucket thing
  var EARTH = { base: SNOWC.fill, dark: SNOWC.shade, light: '#FFFFFF' };   // the snow bank at the foot
  var PINES = ['#8FB3A8', '#7FA39A', '#9DBDB2'], PINE_DARK = '#5F8379';   // tiny snow pines on the cornice (calm, never answer green)
  var CREST = PINES, CREST_DARK = [PINE_DARK, PINE_DARK, PINE_DARK];
  // knitted flags (pastel, much calmer than the answers) for the bunting and the cornice flag
  var FLAGS = ['#BFDCDA', '#F4E9D6', '#EFCFD3', '#DCD3EC', '#F3E3B8', '#CFE3F0'];
  var BLOSSOM = FLAGS, BUNTING = FLAGS;
  var KINDS = ['blocks', 'glacier', 'igloo'];
  var KIND_ALIAS = { kapok: 'blocks', fig: 'glacier', palm: 'igloo', block: 'blocks', stack: 'glacier', spire: 'igloo', mesa: 'blocks', quarry: 'glacier',
    cliff: 'igloo', lattice: 'blocks', modules: 'glacier', mast: 'igloo' };
  // weathers for the wall [tint, amount]: sunny warm-bright, breezy a touch cooler, rain greyer (never dark), rainbow fresh
  var MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  var MOOD_TINT = [['#FFF8E8', 0.08], ['#E4EEF4', 0.1], ['#B9C6CF', 0.2], ['#F2FBFF', 0.06]];
  var WALLS = [['#E4F4FB', '#BFE3F5'], ['#E8F2F7', '#B2DAEE'], ['#D8E2E8', '#A9BCC9'], ['#F2F7EC', '#A7DAF3']];   // sky per mood
  var YARN = { base: '#8DBFBC', dark: '#5E8F8C' };   // the bunting's yarn (soft teal)
  var CABLE = YARN, LIANA = YARN;
  var WOOD = { base: BASE.wood, dark: BASE.shade, rope: YARN.base, ropeDark: YARN.dark };
  var PADGLOW = '#CFE1EC';
  var LIGHTS = ['#FFFFFF', '#FFF6D8', '#E4FAF2'];   // glints on the snow
  var MOSS = SNOWC.snow, SNOW = ['#FFFFFF', '#D5E2EE'];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function hexRgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function rgbHex(c) {
    return '#' + c.map(function (v) { var s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('').toUpperCase();
  }
  function mix(a, b, t) { var x = hexRgb(a), y = hexRgb(b); return rgbHex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function rgba(hex, a) { var c = hexRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+clamp(num(a, 0), 0, 1)).toFixed(3) + ')'; }
  function lum(hex) {
    var c = hexRgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) { var la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
  function chroma(hex) { var c = hexRgb(hex); return (Math.max.apply(null, c) - Math.min.apply(null, c)) / 255; }
  function saturation(hex) {
    var c = hexRgb(hex).map(function (v) { return v / 255; }), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c), l = (mx + mn) / 2;
    if (mx === mn) return 0;
    return l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn);
  }
  function isHex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v); }

  var COLORS = {};
  Object.keys(PALETTE).forEach(function (k) {
    var base = PALETTE[k][0], dark = PALETTE[k][1];
    COLORS[k] = { base: base, dark: dark, light: mix(base, '#FFFFFF', 0.42), shade: mix(base, dark, 0.5) };
  });
  function col(key) {
    if (COLORS[key]) return COLORS[key];
    if (isHex(key)) {
      var d = mix(key, '#2A1E1A', 0.38);
      return { base: key.toUpperCase(), dark: d, light: mix(key, '#FFFFFF', 0.42), shade: mix(key, d, 0.5) };
    }
    return COLORS.red;
  }
  function pick(v, table, dflt) {   // '#hex' | table key → [base, dark?]
    if (isHex(v)) return [v.toUpperCase(), null];
    if (typeof v === 'string') { var k = v.toLowerCase().replace(/[\s_-]/g, ''); if (table[k]) return [].concat(table[k]); }
    return [].concat(dflt);
  }

  // ================================================================ small path helpers
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function roundPoly(ctx, v, r) {
    var n = v.length;
    ctx.moveTo((v[0][0] + v[n - 1][0]) / 2, (v[0][1] + v[n - 1][1]) / 2);
    for (var i = 0; i < n; i++) {
      var a = v[i], b = v[(i + 1) % n];
      ctx.arcTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, typeof r === 'number' ? r : r[i]);
    }
    ctx.closePath();
  }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2); }
  function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
  function rng(seed) { // mulberry32
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function backOut(x) { x = clamp(x, 0, 1); var c1 = 2.2, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  // a small pointed leaflet along +x from the origin (length L, width k·L)
  function leaflet(ctx, L, k) {
    var wd = L * (k || 0.36);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(L * 0.25, -wd, L * 0.7, -wd * 0.9, L, 0);
    ctx.bezierCurveTo(L * 0.7, wd * 0.9, L * 0.25, wd, 0, 0);
    ctx.closePath();
  }

  // ================================================================ shapes (unit = s, centred)
  function traceShape(ctx, shape, s) {
    ctx.beginPath();
    switch (shape) {
      case 'square': roundPoly(ctx, [[-0.43 * s, -0.43 * s], [0.43 * s, -0.43 * s], [0.43 * s, 0.43 * s], [-0.43 * s, 0.43 * s]], 0.1 * s); break;
      case 'rect': roundPoly(ctx, [[-0.52 * s, -0.3 * s], [0.52 * s, -0.3 * s], [0.52 * s, 0.3 * s], [-0.52 * s, 0.3 * s]], 0.09 * s); break;
      case 'triangle': roundPoly(ctx, [[0, -0.56 * s], [0.6 * s, 0.46 * s], [-0.6 * s, 0.46 * s]], 0.11 * s); break;
      case 'star': {
        var v = [], rad = [];
        for (var k = 0; k < 10; k++) {
          var ang = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? 0.27 * s : 0.6 * s;
          v.push([Math.cos(ang) * r, Math.sin(ang) * r + 0.06 * s]); rad.push(k % 2 ? 0.05 * s : 0.08 * s);
        }
        roundPoly(ctx, v, rad);
        break;
      }
      case 'heart': {
        ctx.moveTo(0, -0.27 * s);
        ctx.bezierCurveTo(0.08 * s, -0.48 * s, 0.53 * s, -0.5 * s, 0.53 * s, -0.12 * s);
        ctx.bezierCurveTo(0.53 * s, 0.14 * s, 0.22 * s, 0.32 * s, 0, 0.5 * s);
        ctx.bezierCurveTo(-0.22 * s, 0.32 * s, -0.53 * s, 0.14 * s, -0.53 * s, -0.12 * s);
        ctx.bezierCurveTo(-0.53 * s, -0.5 * s, -0.08 * s, -0.48 * s, 0, -0.27 * s);
        ctx.closePath();
        break;
      }
      default: ctx.arc(0, 0, 0.5 * s, 0, Math.PI * 2);
    }
  }
  // a chunky painted shape (sticker-like: white border, cel shade, highlight)
  function drawShapeSolid(ctx, shape, color, size) {
    shape = SHAPES.indexOf(shape) >= 0 ? shape : 'circle';
    var c = col(color), s = size;
    ctx.save();
    ctx.lineJoin = 'round';
    traceShape(ctx, shape, s); ctx.lineWidth = Math.max(3, 0.11 * s); ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    traceShape(ctx, shape, s);
    var g = ctx.createRadialGradient(-0.16 * s, -0.18 * s, 0.03 * s, 0, 0, 0.64 * s);
    g.addColorStop(0, c.light); g.addColorStop(0.45, c.base); g.addColorStop(1, c.shade);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.6, 0.05 * s) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
    var hx = ({ heart: -0.27, triangle: -0.14, rect: -0.3, star: -0.12, square: -0.22 }[shape] || -0.2) * s;
    var hy = ({ heart: -0.18, triangle: 0.02, rect: -0.13, star: -0.1, square: -0.22 }[shape] || -0.2) * s;
    ell(ctx, hx, hy, 0.1 * s, 0.05 * s, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    ctx.restore();
  }

  // ================================================================ things (colour faces) — unit s, fit in s × s
  // outline colour / width factor: yellow gets the slate ink outline (1.2×) so it pops on the pale glass (DESIGN §3)
  var YELLOW_LINE = INKC;
  function lineCol(c) { return c.base === PALETTE.yellow[0] ? YELLOW_LINE : c.dark; }
  function lineK(c) { return c.base === PALETTE.yellow[0] ? 1.2 : 1; }
  function outline(ctx, c, s, k) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, (k || 0.045) * s) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke(); }
  function shine(ctx, x, y, rx, ry, rot, a) { ell(ctx, x, y, rx, ry, rot); ctx.fillStyle = 'rgba(255,255,255,' + (a || 0.75) + ')'; ctx.fill(); }

  // butterfly: wingspan ≈ s, open = 0..1 (wing x-scale), front view
  function butterflyBody(ctx, c, s, open) {
    var k = clamp(open, 0.12, 1);
    var body = '#4A3A30', bodyD = '#2E241E';
    function wingUp() {   // right upper wing in wing space
      ctx.beginPath(); ctx.moveTo(0.02 * s, -0.04 * s);
      ctx.bezierCurveTo(0.1 * s, -0.36 * s, 0.38 * s, -0.46 * s, 0.47 * s, -0.33 * s);
      ctx.bezierCurveTo(0.54 * s, -0.2 * s, 0.4 * s, -0.04 * s, 0.03 * s, 0.02 * s);
      ctx.closePath();
    }
    function wingLo() {
      ctx.beginPath(); ctx.moveTo(0.03 * s, 0.02 * s);
      ctx.bezierCurveTo(0.3 * s, 0.02 * s, 0.4 * s, 0.18 * s, 0.33 * s, 0.31 * s);
      ctx.bezierCurveTo(0.26 * s, 0.42 * s, 0.08 * s, 0.32 * s, 0.02 * s, 0.1 * s);
      ctx.closePath();
    }
    for (var side = -1; side <= 1; side += 2) {
      ctx.save(); ctx.scale(side * k, 1);
      wingLo(); ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.04);
      ell(ctx, 0.22 * s, 0.2 * s, 0.05 * s, 0.05 * s, 0); ctx.fillStyle = c.light; ctx.fill();
      wingUp(); ctx.fillStyle = c.base; ctx.fill();
      ctx.save(); wingUp(); ctx.clip();
      ell(ctx, 0.36 * s, -0.3 * s, 0.13 * s, 0.1 * s, -0.4); ctx.fillStyle = rgba(c.dark, 0.35); ctx.fill();
      ctx.restore();
      wingUp(); outline(ctx, c, s, 0.04);
      ell(ctx, 0.3 * s, -0.24 * s, 0.075 * s, 0.065 * s, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = lineCol(c); ctx.stroke();
      ell(ctx, 0.3 * s, -0.24 * s, 0.035 * s, 0.03 * s, 0); ctx.fillStyle = c.dark; ctx.fill();
      shine(ctx, 0.16 * s, -0.22 * s, 0.05 * s, 0.025 * s, -0.9, 0.6);
      ctx.restore();
    }
    // antennae
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.2, 0.025 * s); ctx.strokeStyle = bodyD;
    [-1, 1].forEach(function (sd) {
      ctx.beginPath(); ctx.moveTo(sd * 0.02 * s, -0.2 * s); ctx.quadraticCurveTo(sd * 0.05 * s, -0.36 * s, sd * 0.14 * s, -0.4 * s); ctx.stroke();
      ctx.beginPath(); ctx.arc(sd * 0.14 * s, -0.4 * s, Math.max(1.2, 0.03 * s), 0, Math.PI * 2); ctx.fillStyle = bodyD; ctx.fill();
    });
    // body
    ell(ctx, 0, 0.04 * s, 0.05 * s, 0.24 * s, 0); ctx.fillStyle = body; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = bodyD; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -0.2 * s, 0.065 * s, 0, Math.PI * 2); ctx.fillStyle = body; ctx.fill(); ctx.stroke();
    ell(ctx, -0.015 * s, -0.04 * s, 0.015 * s, 0.08 * s, 0); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
  }
  function thingButterfly(ctx, c, s) { ctx.translate(0, 0.02 * s); butterflyBody(ctx, c, s * 1.05, 1); }

  function balloonBody(ctx, c, s, cx, cy) {
    function body() {
      ctx.beginPath(); ctx.moveTo(cx, cy - 0.38 * s);
      ctx.bezierCurveTo(cx + 0.2 * s, cy - 0.38 * s, cx + 0.31 * s, cy - 0.22 * s, cx + 0.31 * s, cy - 0.04 * s);
      ctx.bezierCurveTo(cx + 0.31 * s, cy + 0.16 * s, cx + 0.16 * s, cy + 0.34 * s, cx, cy + 0.37 * s);
      ctx.bezierCurveTo(cx - 0.16 * s, cy + 0.34 * s, cx - 0.31 * s, cy + 0.16 * s, cx - 0.31 * s, cy - 0.04 * s);
      ctx.bezierCurveTo(cx - 0.31 * s, cy - 0.22 * s, cx - 0.2 * s, cy - 0.38 * s, cx, cy - 0.38 * s);
      ctx.closePath();
    }
    poly(ctx, [[cx, cy + 0.35 * s], [cx + 0.055 * s, cy + 0.43 * s], [cx - 0.055 * s, cy + 0.43 * s]]);
    ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.03);
    body(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ell(ctx, cx + 0.2 * s, cy + 0.12 * s, 0.3 * s, 0.36 * s, 0.3); ctx.fillStyle = rgba(c.dark, 0.25); ctx.fill();
    ell(ctx, cx - 0.12 * s, cy - 0.16 * s, 0.16 * s, 0.18 * s, 0); ctx.fillStyle = rgba(c.light, 0.55); ctx.fill();
    ctx.restore();
    body(); outline(ctx, c, s);
    shine(ctx, cx - 0.14 * s, cy - 0.2 * s, 0.06 * s, 0.1 * s, 0.5, 0.85);
  }
  function thingBalloon(ctx, c, s) {
    ctx.beginPath(); ctx.moveTo(0, 0.31 * s);
    ctx.bezierCurveTo(0.08 * s, 0.37 * s, -0.08 * s, 0.43 * s, 0.03 * s, 0.5 * s);
    ctx.lineWidth = Math.max(1.2, 0.025 * s); ctx.strokeStyle = '#8C7B6E'; ctx.lineCap = 'round'; ctx.stroke();
    balloonBody(ctx, c, s * 1.08, 0, -0.1 * s);
  }

  function thingFlower(ctx, c, s) {
    // stem + two leaves (olive, never answer green) then a 5-petal daisy-like bloom
    ctx.beginPath(); ctx.moveTo(0, 0.02 * s); ctx.quadraticCurveTo(0.05 * s, 0.25 * s, 0, 0.5 * s);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2.4, 0.08 * s); ctx.strokeStyle = STEM.dark; ctx.stroke();
    ctx.lineWidth = Math.max(1.4, 0.045 * s); ctx.strokeStyle = STEM.base; ctx.stroke();
    [[0.02, 0.33, -0.5, 1], [0.01, 0.4, Math.PI + 0.5, -1]].forEach(function (L) {
      ctx.save(); ctx.translate(L[0] * s, L[1] * s); ctx.rotate(L[2]);
      leaflet(ctx, 0.22 * s, 0.42); ctx.fillStyle = STEM.base; ctx.fill(); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = STEM.dark; ctx.stroke();
      ctx.restore();
    });
    ctx.translate(0, -0.14 * s); ctx.scale(1.15, 1.15);
    var R = 0.3 * s;
    for (var p = 0; p < 5; p++) {
      var a = p * Math.PI * 2 / 5 - Math.PI / 2;
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0.06 * s, 0);
      ctx.bezierCurveTo(0.12 * s, -0.17 * s, R + 0.06 * s, -0.17 * s, R + 0.04 * s, 0);
      ctx.bezierCurveTo(R + 0.06 * s, 0.17 * s, 0.12 * s, 0.17 * s, 0.06 * s, 0);
      ctx.closePath();
      ctx.fillStyle = c.base; ctx.fill(); outline(ctx, c, s, 0.04);
      ell(ctx, R * 0.62, -0.035 * s, 0.07 * s, 0.03 * s, 0); ctx.fillStyle = rgba(c.light, 0.85); ctx.fill();
      ctx.restore();
    }
    var cc = c.base === COLORS.yellow.base ? COLORS.orange : COLORS.yellow;
    ctx.beginPath(); ctx.arc(0, 0, 0.12 * s, 0, Math.PI * 2);
    ctx.fillStyle = cc.base; ctx.fill(); ctx.lineWidth = Math.max(1.2, 0.035 * s); ctx.strokeStyle = lineCol(cc); ctx.stroke();
    [[-0.04, -0.03], [0.04, -0.02], [0, 0.04]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0] * s, d[1] * s, 0.017 * s, 0, Math.PI * 2); ctx.fillStyle = cc.dark; ctx.fill(); });
    shine(ctx, -0.05 * s, -0.06 * s, 0.03 * s, 0.018 * s, -0.7, 0.85);
  }

  function thingKite(ctx, c, s) {
    ctx.translate(-0.06 * s, -0.04 * s);
    ctx.beginPath(); ctx.moveTo(0.03 * s, 0.2 * s);
    ctx.bezierCurveTo(0.2 * s, 0.26 * s, 0.04 * s, 0.38 * s, 0.22 * s, 0.42 * s);
    ctx.bezierCurveTo(0.34 * s, 0.45 * s, 0.3 * s, 0.52 * s, 0.42 * s, 0.52 * s);
    ctx.lineWidth = Math.max(1.2, 0.022 * s); ctx.strokeStyle = '#8C7B6E'; ctx.lineCap = 'round'; ctx.stroke();
    [[0.11, 0.29, 0.6], [0.2, 0.41, -0.2], [0.34, 0.49, 0.3]].forEach(function (b) {
      ctx.save(); ctx.translate(b[0] * s, b[1] * s); ctx.rotate(b[2]);
      poly(ctx, [[0, 0], [-0.07 * s, -0.04 * s], [-0.07 * s, 0.04 * s]]); ctx.fillStyle = c.base; ctx.fill(); outline(ctx, c, s, 0.022);
      poly(ctx, [[0, 0], [0.07 * s, -0.04 * s], [0.07 * s, 0.04 * s]]); ctx.fillStyle = c.base; ctx.fill(); outline(ctx, c, s, 0.022);
      ctx.restore();
    });
    ctx.save(); ctx.rotate(-0.12);
    var T = [0, -0.44 * s], R = [0.3 * s, -0.13 * s], B = [0, 0.24 * s], L = [-0.3 * s, -0.13 * s], C = [0, -0.13 * s];
    poly(ctx, [T, R, B, L]); ctx.fillStyle = c.base; ctx.fill();
    poly(ctx, [T, C, L]); ctx.fillStyle = c.light; ctx.fill();
    poly(ctx, [C, R, B]); ctx.fillStyle = c.shade; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = rgba(c.dark, 0.75);
    ctx.beginPath(); ctx.moveTo(T[0], T[1]); ctx.lineTo(B[0], B[1]); ctx.moveTo(L[0], L[1]); ctx.lineTo(R[0], R[1]); ctx.stroke();
    ctx.beginPath(); roundPoly(ctx, [T, R, B, L], 0.03 * s); outline(ctx, c, s);
    shine(ctx, -0.1 * s, -0.2 * s, 0.05 * s, 0.022 * s, -0.8, 0.8);
    ctx.restore();
  }

  function thingCup(ctx, c, s) {
    ctx.translate(-0.04 * s, 0.02 * s);
    ell(ctx, 0.04 * s, 0.33 * s, 0.46 * s, 0.085 * s, 0); ctx.fillStyle = '#FBF7EE'; ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.03 * s); ctx.strokeStyle = '#A8927A'; ctx.stroke();
    ell(ctx, 0.04 * s, 0.33 * s, 0.28 * s, 0.045 * s, 0); ctx.fillStyle = '#EDE3D3'; ctx.fill();
    ctx.beginPath(); ctx.arc(0.31 * s, 0.04 * s, 0.12 * s, -Math.PI / 2 - 0.2, Math.PI / 2 + 0.2);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, 0.12 * s) * (lineK(c) > 1 ? 1.15 : 1); ctx.strokeStyle = lineCol(c); ctx.stroke();
    ctx.lineWidth = Math.max(1.6, 0.065 * s); ctx.strokeStyle = c.base; ctx.stroke();
    function mug() {
      ctx.beginPath(); ctx.moveTo(-0.3 * s, -0.18 * s); ctx.lineTo(0.32 * s, -0.18 * s);
      ctx.lineTo(0.29 * s, 0.2 * s); ctx.quadraticCurveTo(0.28 * s, 0.3 * s, 0.18 * s, 0.3 * s);
      ctx.lineTo(-0.16 * s, 0.3 * s); ctx.quadraticCurveTo(-0.26 * s, 0.3 * s, -0.27 * s, 0.2 * s); ctx.closePath();
    }
    mug(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); mug(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.28); ctx.fillRect(0.15 * s, -0.2 * s, 0.2 * s, 0.52 * s);
    ctx.fillStyle = rgba(c.light, 0.8);
    [[-0.14, 0.02], [0.06, 0.12], [-0.04, -0.06], [0.16, -0.04], [-0.17, 0.2]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p[0] * s, p[1] * s, 0.035 * s, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    mug(); outline(ctx, c, s);
    ell(ctx, 0.01 * s, -0.18 * s, 0.31 * s, 0.065 * s, 0); ctx.fillStyle = c.light; ctx.fill(); outline(ctx, c, s, 0.035);
    ell(ctx, 0.01 * s, -0.175 * s, 0.25 * s, 0.042 * s, 0); ctx.fillStyle = '#8A5A3C'; ctx.fill();
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, 0.035 * s); ctx.strokeStyle = 'rgba(150,140,120,0.6)';
    [-0.08, 0.1].forEach(function (x) {
      ctx.beginPath(); ctx.moveTo(x * s, -0.26 * s);
      ctx.bezierCurveTo((x - 0.06) * s, -0.32 * s, (x + 0.06) * s, -0.38 * s, x * s, -0.45 * s); ctx.stroke();
    });
    shine(ctx, -0.2 * s, -0.05 * s, 0.025 * s, 0.07 * s, 0, 0.7);
  }

  // ---- more colour things (Suri's sea things kept as fallbacks): each one clearly in the answer colour
  function cuteEye(ctx, x, y, r) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.28 * r); ctx.strokeStyle = SEAINK; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 0.12 * r, y + 0.08 * r, 0.58 * r, 0, Math.PI * 2); ctx.fillStyle = SEAINK; ctx.fill();
    ctx.beginPath(); ctx.arc(x - 0.08 * r, y - 0.16 * r, 0.22 * r, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  }
  function thingFish(ctx, c, s) {
    ctx.translate(0.02 * s, 0.02 * s);
    // tail
    ctx.beginPath(); ctx.moveTo(-0.22 * s, 0);
    ctx.quadraticCurveTo(-0.36 * s, -0.08 * s, -0.48 * s, -0.24 * s);
    ctx.quadraticCurveTo(-0.42 * s, 0, -0.48 * s, 0.24 * s);
    ctx.quadraticCurveTo(-0.36 * s, 0.08 * s, -0.22 * s, 0); ctx.closePath();
    ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.04);
    // top fin
    ctx.beginPath(); ctx.moveTo(-0.12 * s, -0.2 * s); ctx.quadraticCurveTo(0.0, -0.4 * s, 0.14 * s, -0.24 * s); ctx.closePath();
    ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.035);
    // body
    function body() {
      ctx.beginPath(); ctx.moveTo(-0.28 * s, 0);
      ctx.bezierCurveTo(-0.2 * s, -0.3 * s, 0.24 * s, -0.32 * s, 0.4 * s, -0.04 * s);
      ctx.quadraticCurveTo(0.44 * s, 0.02 * s, 0.4 * s, 0.06 * s);
      ctx.bezierCurveTo(0.24 * s, 0.3 * s, -0.2 * s, 0.3 * s, -0.28 * s, 0);
      ctx.closePath();
    }
    body(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ell(ctx, 0.05 * s, 0.2 * s, 0.34 * s, 0.13 * s, 0); ctx.fillStyle = rgba(c.light, 0.85); ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.045 * s); ctx.strokeStyle = rgba(c.dark, 0.35);
    [-0.1, 0.02].forEach(function (x) { ctx.beginPath(); ctx.arc(x * s - 0.28 * s, 0, 0.3 * s, -0.7, 0.7); ctx.stroke(); });
    ctx.restore();
    body(); outline(ctx, c, s);
    // side fin
    ctx.beginPath(); ctx.moveTo(0.04 * s, 0.04 * s); ctx.quadraticCurveTo(-0.06 * s, 0.14 * s, -0.1 * s, 0.06 * s); ctx.quadraticCurveTo(-0.02 * s, 0.02 * s, 0.04 * s, 0.04 * s);
    ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.03);
    cuteEye(ctx, 0.22 * s, -0.06 * s, 0.065 * s);
    ctx.beginPath(); ctx.arc(0.36 * s, 0.06 * s, 0.035 * s, 0.2, 1.8); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = lineCol(c); ctx.stroke();
    shine(ctx, 0.02 * s, -0.16 * s, 0.08 * s, 0.03 * s, -0.25, 0.7);
  }
  // a scallop shell in the answer colour (hinge at the bottom, fan up)
  function thingShell(ctx, c, s) {
    var N = 7, cy = 0.3 * s, R = 0.62 * s, B = 0.95;
    function fan() {
      ctx.beginPath(); ctx.moveTo(-0.08 * s, cy);
      ctx.lineTo(-0.24 * s, cy + 0.02 * s); ctx.lineTo(-0.26 * s, cy - 0.08 * s); ctx.lineTo(-0.16 * s, cy - 0.14 * s);
      for (var i = 0; i <= N * 6; i++) {
        var u = i / (N * 6), a = -B + 2 * B * u, fr = (u * N) % 1, r = R * (1 + 0.04 * Math.sin(Math.PI * fr)) * (1 - 0.08 * Math.pow(Math.abs(a) / B, 6));
        ctx.lineTo(Math.sin(a) * r, cy - Math.cos(a) * r);
      }
      ctx.lineTo(0.16 * s, cy - 0.14 * s); ctx.lineTo(0.26 * s, cy - 0.08 * s); ctx.lineTo(0.24 * s, cy + 0.02 * s); ctx.lineTo(0.08 * s, cy);
      ctx.closePath();
    }
    fan(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); fan(); ctx.clip();
    for (var k = 0; k < N; k++) {   // alternate light ribs
      if (k % 2) continue;
      var a0 = -B + 2 * B * k / N, a1 = -B + 2 * B * (k + 1) / N;
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(Math.sin(a0) * R * 1.2, cy - Math.cos(a0) * R * 1.2); ctx.lineTo(Math.sin(a1) * R * 1.2, cy - Math.cos(a1) * R * 1.2); ctx.closePath();
      ctx.fillStyle = rgba(c.light, 0.55); ctx.fill();
    }
    ctx.lineWidth = Math.max(1, 0.03 * s); ctx.strokeStyle = rgba(c.dark, 0.55);
    for (var j = 1; j < N; j++) { var a = -B + 2 * B * j / N; ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(Math.sin(a) * R, cy - Math.cos(a) * R); ctx.stroke(); }
    var gr = ctx.createLinearGradient(0, cy - R, 0, cy); gr.addColorStop(0, rgba(c.dark, 0)); gr.addColorStop(1, rgba(c.dark, 0.3));
    ctx.fillStyle = gr; ctx.fillRect(-s, cy - R, 2 * s, R);
    ctx.restore();
    fan(); outline(ctx, c, s);
    shine(ctx, -0.16 * s, -0.12 * s, 0.07 * s, 0.03 * s, -0.6, 0.75);
  }
  function thingStarfish(ctx, c, s) {
    var v = [], rad = [];
    for (var k = 0; k < 10; k++) {
      var ang = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? 0.29 * s : 0.6 * s;
      v.push([Math.cos(ang) * r, Math.sin(ang) * r + 0.05 * s]); rad.push(k % 2 ? 0.08 * s : 0.12 * s);
    }
    function star() { ctx.beginPath(); roundPoly(ctx, v, rad); }
    star(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); star(); ctx.clip();
    ell(ctx, 0.12 * s, 0.18 * s, 0.5 * s, 0.4 * s, 0); ctx.fillStyle = rgba(c.dark, 0.2); ctx.fill();
    ctx.fillStyle = rgba(c.light, 0.95);
    for (var a = 0; a < 5; a++) {   // little bumps along each arm
      var an = (-90 + a * 72) * Math.PI / 180;
      for (var d = 1; d <= 3; d++) { ctx.beginPath(); ctx.arc(Math.cos(an) * d * 0.12 * s, Math.sin(an) * d * 0.12 * s + 0.04 * s, (0.035 - 0.006 * d) * s, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
    star(); outline(ctx, c, s);
    // a smile
    ctx.beginPath(); ctx.arc(0, 0.05 * s, 0.06 * s, 0.3, Math.PI - 0.3); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = SEAINK; ctx.stroke();
    shine(ctx, -0.08 * s, -0.24 * s, 0.03 * s, 0.07 * s, 0.2, 0.75);
  }
  function thingBoat(ctx, c, s) {
    ctx.translate(0, 0.02 * s);
    // mast
    ctx.beginPath(); ctx.moveTo(0.02 * s, 0.2 * s); ctx.lineTo(0.02 * s, -0.46 * s); ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, 0.045 * s); ctx.strokeStyle = '#8A6A55'; ctx.stroke();
    // main sail (answer colour) + jib (pale)
    function sail() { ctx.beginPath(); ctx.moveTo(0.06 * s, -0.44 * s); ctx.quadraticCurveTo(0.36 * s, -0.12 * s, 0.4 * s, 0.13 * s); ctx.lineTo(0.06 * s, 0.13 * s); ctx.closePath(); }
    sail(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); sail(); ctx.clip(); ctx.fillStyle = rgba(c.light, 0.6); ctx.fillRect(0.06 * s, -0.2 * s, 0.4 * s, 0.09 * s); ctx.restore();
    sail(); outline(ctx, c, s, 0.04);
    ctx.beginPath(); ctx.moveTo(-0.02 * s, -0.36 * s); ctx.quadraticCurveTo(-0.24 * s, -0.08 * s, -0.3 * s, 0.13 * s); ctx.lineTo(-0.02 * s, 0.13 * s); ctx.closePath();
    ctx.fillStyle = mix(c.light, '#FFFFFF', 0.55); ctx.fill(); outline(ctx, c, s, 0.035);
    // little flag
    poly(ctx, [[0.02 * s, -0.47 * s], [0.14 * s, -0.43 * s], [0.02 * s, -0.39 * s]]); ctx.fillStyle = c.shade; ctx.fill();
    // hull (answer colour)
    function hull() {
      ctx.beginPath(); ctx.moveTo(-0.46 * s, 0.15 * s); ctx.lineTo(0.48 * s, 0.15 * s);
      ctx.quadraticCurveTo(0.38 * s, 0.38 * s, 0.22 * s, 0.38 * s); ctx.lineTo(-0.26 * s, 0.38 * s);
      ctx.quadraticCurveTo(-0.4 * s, 0.36 * s, -0.46 * s, 0.15 * s); ctx.closePath();
    }
    hull(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); hull(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.3); ctx.fillRect(-0.5 * s, 0.29 * s, s, 0.12 * s);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-0.5 * s, 0.19 * s, s, 0.035 * s);
    ctx.restore();
    hull(); outline(ctx, c, s);
    [-0.2, 0, 0.2].forEach(function (x) { ctx.beginPath(); ctx.arc(x * s, 0.265 * s, 0.03 * s, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.018 * s); ctx.strokeStyle = lineCol(c); ctx.stroke(); });
    // a ripple under the hull
    ctx.beginPath(); ctx.moveTo(-0.3 * s, 0.45 * s); ctx.quadraticCurveTo(-0.18 * s, 0.41 * s, -0.06 * s, 0.45 * s);
    ctx.quadraticCurveTo(0.06 * s, 0.49 * s, 0.18 * s, 0.45 * s); ctx.lineWidth = Math.max(1.2, 0.03 * s); ctx.strokeStyle = 'rgba(110,170,190,0.7)'; ctx.stroke();
  }
  // play ball: the answer colour dominant, one broad white stripe
  function thingBall(ctx, c, s) {
    var r = 0.42 * s;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    // a bouncy play ball: one broad white stripe round the middle, thin seams
    ctx.save(); ctx.rotate(-0.42);
    ell(ctx, 0, 0.04 * r, 1.2 * r, 0.25 * r, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.03 * s); ctx.strokeStyle = rgba(c.dark, 0.55); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0.04 * r, 0.32 * r, 1.05 * r, 0, -Math.PI / 2, Math.PI / 2); ctx.lineWidth = Math.max(0.8, 0.02 * s); ctx.strokeStyle = rgba(c.dark, 0.45); ctx.stroke();
    ctx.restore();
    var g = ctx.createRadialGradient(-0.35 * r, -0.4 * r, 0.1 * r, 0, 0, 1.1 * r);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, rgba(c.dark, 0.35));
    ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); outline(ctx, c, s);
    shine(ctx, -0.5 * r, -0.45 * r, 0.14 * r, 0.07 * r, -0.7, 0.85);
  }
  function thingBucket(ctx, c, s) {
    ctx.translate(0, 0.04 * s);
    // handle
    ctx.beginPath(); ctx.arc(0, -0.2 * s, 0.32 * s, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2.4, 0.06 * s); ctx.strokeStyle = lineCol(c); ctx.stroke();
    ctx.lineWidth = Math.max(1.2, 0.03 * s); ctx.strokeStyle = c.light; ctx.stroke();
    function pail() {
      ctx.beginPath(); ctx.moveTo(-0.34 * s, -0.2 * s); ctx.lineTo(0.34 * s, -0.2 * s);
      ctx.lineTo(0.25 * s, 0.36 * s); ctx.quadraticCurveTo(0.24 * s, 0.4 * s, 0.2 * s, 0.4 * s);
      ctx.lineTo(-0.2 * s, 0.4 * s); ctx.quadraticCurveTo(-0.24 * s, 0.4 * s, -0.25 * s, 0.36 * s); ctx.closePath();
    }
    pail(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); pail(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.26); ctx.fillRect(0.12 * s, -0.25 * s, 0.3 * s, 0.7 * s);
    ctx.fillStyle = rgba(c.light, 0.75); ctx.fillRect(-0.4 * s, 0.1 * s, 0.8 * s, 0.07 * s);
    ctx.restore();
    pail(); outline(ctx, c, s);
    // sand heaped in the top + the rim
    ctx.beginPath(); ctx.moveTo(-0.3 * s, -0.2 * s); ctx.quadraticCurveTo(-0.12 * s, -0.36 * s, 0.04 * s, -0.27 * s); ctx.quadraticCurveTo(0.2 * s, -0.36 * s, 0.3 * s, -0.2 * s); ctx.closePath();
    ctx.fillStyle = SAND.base; ctx.fill(); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = SAND.dark; ctx.stroke();
    rr(ctx, -0.37 * s, -0.24 * s, 0.74 * s, 0.09 * s, 0.04 * s); ctx.fillStyle = c.light; ctx.fill(); outline(ctx, c, s, 0.035);
    ctx.beginPath(); ctx.arc(-0.33 * s, -0.2 * s, 0.035 * s, 0, Math.PI * 2); ctx.arc(0.33 * s, -0.2 * s, 0.035 * s, 0, Math.PI * 2); ctx.fillStyle = lineCol(c); ctx.fill();
    shine(ctx, -0.2 * s, 0.0, 0.025 * s, 0.1 * s, 0.1, 0.7);
  }

  // ---- the jungle colour things (DESIGN §5) not drawn above: a chubby bird and an umbrella, each clearly in the answer colour
  function thingBird(ctx, c, s) {
    ctx.translate(0.02 * s, 0.02 * s);
    var beak = c.base === PALETTE.orange[0] || c.base === PALETTE.yellow[0] ? '#F07A2A' : '#FFB53A';
    var beakD = mix(beak, '#6A3A10', 0.45);
    // tail feathers (behind)
    ctx.save(); ctx.translate(-0.3 * s, 0.02 * s);
    [-0.55, -0.25].forEach(function (a, i) {
      ctx.save(); ctx.rotate(Math.PI + a); leaflet(ctx, 0.24 * s, 0.42); ctx.fillStyle = i ? c.shade : c.dark; ctx.fill(); outline(ctx, c, s, 0.035); ctx.restore();
    });
    ctx.restore();
    // little legs
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, 0.035 * s); ctx.strokeStyle = beakD;
    [-0.06, 0.08].forEach(function (x) {
      ctx.beginPath(); ctx.moveTo(x * s, 0.26 * s); ctx.lineTo(x * s, 0.38 * s); ctx.moveTo(x * s - 0.04 * s, 0.4 * s); ctx.lineTo(x * s + 0.05 * s, 0.38 * s); ctx.stroke();
    });
    // body: a round chubby bird looking right
    function body() {
      ctx.beginPath(); ctx.moveTo(-0.34 * s, 0.04 * s);
      ctx.bezierCurveTo(-0.34 * s, -0.22 * s, -0.12 * s, -0.4 * s, 0.1 * s, -0.38 * s);
      ctx.bezierCurveTo(0.32 * s, -0.36 * s, 0.4 * s, -0.16 * s, 0.36 * s, 0.02 * s);
      ctx.bezierCurveTo(0.34 * s, 0.24 * s, 0.14 * s, 0.32 * s, -0.04 * s, 0.31 * s);
      ctx.bezierCurveTo(-0.22 * s, 0.3 * s, -0.34 * s, 0.2 * s, -0.34 * s, 0.04 * s);
      ctx.closePath();
    }
    body(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ell(ctx, 0.12 * s, 0.16 * s, 0.24 * s, 0.17 * s, -0.2); ctx.fillStyle = rgba(mix(c.light, '#FFFFFF', 0.35), 0.95); ctx.fill();   // belly
    ell(ctx, -0.1 * s, 0.3 * s, 0.4 * s, 0.14 * s, 0); ctx.fillStyle = rgba(c.dark, 0.22); ctx.fill();
    ctx.restore();
    body(); outline(ctx, c, s);
    // wing
    ctx.beginPath(); ctx.moveTo(-0.2 * s, -0.06 * s);
    ctx.bezierCurveTo(-0.06 * s, -0.14 * s, 0.12 * s, -0.04 * s, 0.1 * s, 0.08 * s);
    ctx.bezierCurveTo(0.02 * s, 0.16 * s, -0.16 * s, 0.14 * s, -0.28 * s, 0.1 * s);
    ctx.closePath(); ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.035);
    ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = rgba(c.dark, 0.6);
    ctx.beginPath(); ctx.moveTo(-0.16 * s, 0.03 * s); ctx.quadraticCurveTo(-0.04 * s, 0.0, 0.04 * s, 0.07 * s); ctx.stroke();
    // head tuft
    ctx.beginPath(); ctx.moveTo(0.06 * s, -0.37 * s); ctx.quadraticCurveTo(0.02 * s, -0.5 * s, 0.12 * s, -0.48 * s); ctx.quadraticCurveTo(0.1 * s, -0.42 * s, 0.14 * s, -0.37 * s);
    ctx.fillStyle = c.base; ctx.fill(); outline(ctx, c, s, 0.03);
    // beak
    poly(ctx, [[0.33 * s, -0.13 * s], [0.48 * s, -0.08 * s], [0.33 * s, -0.02 * s]]); ctx.fillStyle = beak; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.2, 0.03 * s); ctx.strokeStyle = beakD; ctx.stroke();
    cuteEye(ctx, 0.2 * s, -0.16 * s, 0.07 * s);
    ell(ctx, 0.26 * s, -0.02 * s, 0.045 * s, 0.028 * s, 0); ctx.fillStyle = 'rgba(242,169,160,0.75)'; ctx.fill();
    shine(ctx, -0.1 * s, -0.24 * s, 0.08 * s, 0.035 * s, -0.6, 0.7);
  }
  function thingUmbrella(ctx, c, s) {
    ctx.translate(0, 0.02 * s);
    var R = 0.46 * s, cy = -0.06 * s, N = 4;
    // shaft + J handle
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, cy - 0.02 * s); ctx.lineTo(0, 0.32 * s); ctx.arc(-0.09 * s, 0.32 * s, 0.09 * s, 0, Math.PI, false);
    ctx.lineWidth = Math.max(3, 0.085 * s); ctx.strokeStyle = '#5E4634'; ctx.stroke();
    ctx.lineWidth = Math.max(1.6, 0.045 * s); ctx.strokeStyle = '#A88464'; ctx.stroke();
    // canopy: a dome with a scalloped hem
    function canopy() {
      ctx.beginPath(); ctx.moveTo(-R, cy);
      ctx.bezierCurveTo(-R, cy - 0.62 * R, -0.55 * R, cy - 0.98 * R, 0, cy - R);
      ctx.bezierCurveTo(0.55 * R, cy - 0.98 * R, R, cy - 0.62 * R, R, cy);
      for (var i = N - 1; i >= 0; i--) {
        var xa = -R + 2 * R * (i + 1) / N, xb = -R + 2 * R * i / N;
        ctx.quadraticCurveTo((xa + xb) / 2, cy - 0.2 * R, xb, cy);
      }
      ctx.closePath();
    }
    canopy(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); canopy(); ctx.clip();
    for (var k = 0; k < N; k++) {   // alternate panels light / shade, ribs from the top
      var x0 = -R + 2 * R * k / N, x1 = -R + 2 * R * (k + 1) / N;
      ctx.beginPath(); ctx.moveTo(0, cy - R); ctx.quadraticCurveTo(x0 * 0.7, cy - 0.5 * R, x0, cy + 0.02 * s);
      ctx.lineTo(x1, cy + 0.02 * s); ctx.quadraticCurveTo(x1 * 0.7, cy - 0.5 * R, 0, cy - R); ctx.closePath();
      ctx.fillStyle = k % 2 ? rgba(c.dark, 0.2) : rgba(c.light, 0.5); ctx.fill();
    }
    ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = rgba(c.dark, 0.6);
    for (var j = 1; j < N; j++) { var xj = -R + 2 * R * j / N; ctx.beginPath(); ctx.moveTo(0, cy - R); ctx.quadraticCurveTo(xj * 0.7, cy - 0.5 * R, xj, cy); ctx.stroke(); }
    ctx.restore();
    canopy(); outline(ctx, c, s);
    // the top tip
    ctx.beginPath(); ctx.moveTo(0, cy - R); ctx.lineTo(0, cy - R - 0.08 * s); ctx.lineWidth = Math.max(2, 0.05 * s); ctx.strokeStyle = '#5E4634'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, cy - R - 0.09 * s, Math.max(1.2, 0.028 * s), 0, Math.PI * 2); ctx.fillStyle = '#A88464'; ctx.fill();
    shine(ctx, -0.22 * s, cy - 0.62 * R, 0.08 * s, 0.03 * s, -0.7, 0.8);
  }

  // ---- the arctic colour things (DESIGN §5): mitten, woolly hat, sled, ball, snow boot, kite — the colour is the only cue
  function ribs(ctx, x0, x1, y0, y1, step, c, a) {   // vertical knit ribs in a band
    ctx.lineWidth = Math.max(0.8, 0.22 * step); ctx.strokeStyle = rgba(c.dark, a == null ? 0.35 : a); ctx.lineCap = 'round';
    for (var x = x0 + step / 2; x < x1; x += step) { ctx.beginPath(); ctx.moveTo(x, y0 + 0.2 * step); ctx.lineTo(x, y1 - 0.2 * step); ctx.stroke(); }
  }
  function knitRow(ctx, x0, x1, y, step, colour, lw) {   // a row of little V stitches
    ctx.lineWidth = lw; ctx.strokeStyle = colour; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var x = x0; x + step <= x1 + 1e-6; x += step) { ctx.moveTo(x, y - 0.35 * step); ctx.lineTo(x + step / 2, y + 0.35 * step); ctx.lineTo(x + step, y - 0.35 * step); }
    ctx.stroke();
  }
  function thingMitten(ctx, c, s) {
    ctx.translate(0.04 * s, -0.02 * s);
    function body() {
      ctx.beginPath(); ctx.moveTo(-0.22 * s, 0.2 * s);
      ctx.lineTo(-0.25 * s, 0.04 * s);
      ctx.bezierCurveTo(-0.38 * s, 0.04 * s, -0.47 * s, -0.06 * s, -0.44 * s, -0.17 * s);
      ctx.bezierCurveTo(-0.41 * s, -0.28 * s, -0.31 * s, -0.29 * s, -0.27 * s, -0.2 * s);
      ctx.bezierCurveTo(-0.27 * s, -0.37 * s, -0.17 * s, -0.47 * s, 0.0, -0.47 * s);
      ctx.bezierCurveTo(0.19 * s, -0.47 * s, 0.29 * s, -0.33 * s, 0.28 * s, -0.12 * s);
      ctx.lineTo(0.26 * s, 0.2 * s); ctx.closePath();
    }
    body(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ell(ctx, 0.24 * s, -0.02 * s, 0.16 * s, 0.5 * s, 0); ctx.fillStyle = rgba(c.dark, 0.24); ctx.fill();
    knitRow(ctx, -0.26 * s, 0.28 * s, -0.12 * s, 0.09 * s, rgba(c.light, 0.95), Math.max(1.2, 0.03 * s));
    knitRow(ctx, -0.26 * s, 0.28 * s, -0.02 * s, 0.09 * s, rgba(c.light, 0.6), Math.max(1, 0.022 * s));
    ctx.restore();
    body(); outline(ctx, c, s);
    // the thumb crease
    ctx.beginPath(); ctx.moveTo(-0.27 * s, -0.19 * s); ctx.quadraticCurveTo(-0.22 * s, -0.08 * s, -0.25 * s, 0.03 * s);
    ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = rgba(c.dark, 0.6); ctx.stroke();
    // the ribbed cuff
    rr(ctx, -0.28 * s, 0.14 * s, 0.6 * s, 0.24 * s, 0.07 * s); ctx.fillStyle = c.shade; ctx.fill();
    ctx.save(); rr(ctx, -0.28 * s, 0.14 * s, 0.6 * s, 0.24 * s, 0.07 * s); ctx.clip(); ribs(ctx, -0.28 * s, 0.32 * s, 0.14 * s, 0.38 * s, 0.075 * s, c, 0.45); ctx.restore();
    rr(ctx, -0.28 * s, 0.14 * s, 0.6 * s, 0.24 * s, 0.07 * s); outline(ctx, c, s, 0.04);
    shine(ctx, -0.12 * s, -0.33 * s, 0.07 * s, 0.035 * s, -0.6, 0.8);
  }
  function fluffy(ctx, cx, cy, r, n) {   // a fluffy round pompom path
    n = n || 11;
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = i / n * Math.PI * 2, a2 = (i + 0.5) / n * Math.PI * 2;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else ctx.quadraticCurveTo(cx + Math.cos(a2 - Math.PI * 2 / n) * r * 1.16, cy + Math.sin(a2 - Math.PI * 2 / n) * r * 1.16, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
  }
  function thingHat(ctx, c, s) {
    ctx.translate(0, 0.05 * s);
    function dome() {
      ctx.beginPath(); ctx.moveTo(-0.36 * s, 0.12 * s);
      ctx.bezierCurveTo(-0.38 * s, -0.2 * s, -0.2 * s, -0.36 * s, 0, -0.36 * s);
      ctx.bezierCurveTo(0.2 * s, -0.36 * s, 0.38 * s, -0.2 * s, 0.36 * s, 0.12 * s); ctx.closePath();
    }
    // pompom (behind the top edge)
    fluffy(ctx, 0, -0.39 * s, 0.13 * s, 11); ctx.fillStyle = c.light; ctx.fill(); outline(ctx, c, s, 0.035);
    dome(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); dome(); ctx.clip();
    ell(ctx, 0.26 * s, 0, 0.2 * s, 0.5 * s, 0); ctx.fillStyle = rgba(c.dark, 0.22); ctx.fill();
    ctx.lineWidth = Math.max(0.8, 0.02 * s); ctx.strokeStyle = rgba(c.dark, 0.3);
    [-0.24, -0.12, 0, 0.12, 0.24].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x * 1.25 * s, 0.12 * s); ctx.quadraticCurveTo(x * 1.1 * s, -0.16 * s, x * 0.5 * s, -0.36 * s); ctx.stroke(); });
    knitRow(ctx, -0.36 * s, 0.36 * s, -0.08 * s, 0.09 * s, rgba(c.light, 0.95), Math.max(1.2, 0.03 * s));
    ctx.restore();
    dome(); outline(ctx, c, s);
    // the ribbed brim
    rr(ctx, -0.42 * s, 0.06 * s, 0.84 * s, 0.24 * s, 0.1 * s); ctx.fillStyle = c.shade; ctx.fill();
    ctx.save(); rr(ctx, -0.42 * s, 0.06 * s, 0.84 * s, 0.24 * s, 0.1 * s); ctx.clip(); ribs(ctx, -0.42 * s, 0.42 * s, 0.06 * s, 0.3 * s, 0.08 * s, c, 0.45); ctx.restore();
    rr(ctx, -0.42 * s, 0.06 * s, 0.84 * s, 0.24 * s, 0.1 * s); outline(ctx, c, s, 0.04);
    shine(ctx, -0.17 * s, -0.22 * s, 0.08 * s, 0.035 * s, -0.7, 0.8);
    shine(ctx, -0.03 * s, -0.44 * s, 0.035 * s, 0.022 * s, -0.5, 0.8);
  }
  function thingSled(ctx, c, s) {
    ctx.translate(-0.02 * s, 0.02 * s);
    var metal = '#6F8294', metalD = '#465566';
    // the pull rope (behind)
    ctx.beginPath(); ctx.moveTo(0.34 * s, -0.12 * s); ctx.bezierCurveTo(0.5 * s, -0.2 * s, 0.46 * s, -0.42 * s, 0.3 * s, -0.4 * s);
    ctx.lineWidth = Math.max(1.4, 0.03 * s); ctx.strokeStyle = c.dark; ctx.lineCap = 'round'; ctx.stroke();
    // runners + struts
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function runner(dy) {
      ctx.beginPath(); ctx.moveTo(-0.44 * s, (0.3 + dy) * s); ctx.lineTo(0.2 * s, (0.3 + dy) * s);
      ctx.bezierCurveTo(0.42 * s, (0.3 + dy) * s, 0.48 * s, (0.08 + dy) * s, 0.36 * s, (0.02 + dy) * s);
      ctx.quadraticCurveTo(0.29 * s, (0.0 + dy) * s, 0.31 * s, (0.08 + dy) * s);
    }
    [[-0.3, 0.06], [0.1, 0.06]].forEach(function (p) {
      ctx.beginPath(); ctx.moveTo(p[0] * s, p[1] * s); ctx.lineTo(p[0] * s, 0.3 * s);
      ctx.lineWidth = Math.max(2.4, 0.07 * s); ctx.strokeStyle = metalD; ctx.stroke();
      ctx.lineWidth = Math.max(1.2, 0.04 * s); ctx.strokeStyle = metal; ctx.stroke();
    });
    runner(0); ctx.lineWidth = Math.max(3, 0.085 * s); ctx.strokeStyle = metalD; ctx.stroke();
    ctx.lineWidth = Math.max(1.6, 0.05 * s); ctx.strokeStyle = metal; ctx.stroke();
    runner(-0.012); ctx.lineWidth = Math.max(0.8, 0.014 * s); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
    // the deck: a top face (seen from a little above) + the front edge, both in the answer colour
    var top = [[-0.48 * s, -0.04 * s], [0.3 * s, -0.04 * s], [0.4 * s, -0.2 * s], [-0.36 * s, -0.2 * s]];
    ctx.beginPath(); roundPoly(ctx, top, 0.04 * s); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); ctx.beginPath(); roundPoly(ctx, top, 0.04 * s); ctx.clip();
    ctx.lineWidth = Math.max(1, 0.022 * s); ctx.strokeStyle = rgba(c.dark, 0.45);
    [-0.09, -0.15].forEach(function (y) { ctx.beginPath(); ctx.moveTo(-0.5 * s, y * s); ctx.lineTo(0.5 * s, y * s); ctx.stroke(); });
    ctx.fillStyle = rgba(c.light, 0.6); ctx.fillRect(-0.5 * s, -0.2 * s, s, 0.04 * s);
    ctx.restore();
    ctx.beginPath(); roundPoly(ctx, top, 0.04 * s); outline(ctx, c, s, 0.04);
    rr(ctx, -0.49 * s, -0.06 * s, 0.81 * s, 0.14 * s, 0.05 * s); ctx.fillStyle = c.shade; ctx.fill();
    ctx.save(); rr(ctx, -0.49 * s, -0.06 * s, 0.81 * s, 0.14 * s, 0.05 * s); ctx.clip(); ctx.fillStyle = rgba(c.dark, 0.25); ctx.fillRect(-0.5 * s, 0.03 * s, s, 0.06 * s); ctx.restore();
    rr(ctx, -0.49 * s, -0.06 * s, 0.81 * s, 0.14 * s, 0.05 * s); outline(ctx, c, s);
    shine(ctx, -0.2 * s, -0.15 * s, 0.1 * s, 0.022 * s, 0, 0.75);
  }
  function thingSnowBoot(ctx, c, s) {
    ctx.translate(-0.04 * s, 0.02 * s);
    function boot() {
      ctx.beginPath(); ctx.moveTo(-0.24 * s, -0.3 * s); ctx.lineTo(0.12 * s, -0.3 * s);
      ctx.lineTo(0.12 * s, 0.02 * s);
      ctx.bezierCurveTo(0.24 * s, 0.04 * s, 0.44 * s, 0.08 * s, 0.45 * s, 0.24 * s);
      ctx.quadraticCurveTo(0.46 * s, 0.36 * s, 0.35 * s, 0.36 * s);
      ctx.lineTo(-0.2 * s, 0.36 * s); ctx.quadraticCurveTo(-0.27 * s, 0.36 * s, -0.27 * s, 0.29 * s);
      ctx.closePath();
    }
    boot(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); boot(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.26); ctx.fillRect(0.0, -0.32 * s, 0.13 * s, 0.4 * s);
    ctx.beginPath(); ctx.moveTo(0.12 * s, 0.1 * s); ctx.quadraticCurveTo(0.36 * s, 0.12 * s, 0.47 * s, 0.28 * s); ctx.lineTo(0.47 * s, 0.4 * s); ctx.lineTo(0.12 * s, 0.4 * s); ctx.fill();
    // a chunky sole with tread
    ctx.fillStyle = c.dark; ctx.fillRect(-0.3 * s, 0.27 * s, 0.8 * s, 0.1 * s);
    ctx.fillStyle = rgba('#FFFFFF', 0.3); for (var x = -0.24; x < 0.44; x += 0.1) ctx.fillRect(x * s, 0.3 * s, 0.04 * s, 0.03 * s);
    ctx.restore();
    boot(); outline(ctx, c, s);
    // laces
    ctx.lineWidth = Math.max(1.2, 0.026 * s); ctx.strokeStyle = c.light; ctx.lineCap = 'round';
    [-0.14, -0.04, 0.06].forEach(function (y) { ctx.beginPath(); ctx.moveTo(0.02 * s, y * s); ctx.lineTo(0.13 * s, (y + 0.05) * s); ctx.moveTo(0.02 * s, (y + 0.05) * s); ctx.lineTo(0.13 * s, y * s); ctx.stroke(); });
    // the fluffy cream cuff on top
    ctx.beginPath(); ctx.moveTo(-0.3 * s, -0.24 * s);
    for (var k = 0; k < 6; k++) { var x0 = -0.3 + k * 0.08; ctx.quadraticCurveTo((x0 + 0.04) * s, (-0.47 + (k % 2) * 0.03) * s, (x0 + 0.08) * s, -0.36 * s); }
    ctx.quadraticCurveTo(0.24 * s, -0.3 * s, 0.18 * s, -0.22 * s);
    for (k = 5; k >= 0; k--) { var x1 = -0.3 + k * 0.08; ctx.quadraticCurveTo((x1 + 0.04) * s, -0.16 * s, x1 * s, -0.22 * s); }
    ctx.closePath(); ctx.fillStyle = CREAM; ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.035 * s); ctx.strokeStyle = mix(CREAM, INKC, 0.45); ctx.stroke();
    shine(ctx, -0.16 * s, -0.04 * s, 0.025 * s, 0.1 * s, 0, 0.7);
  }

  var THING_FN = { mitten: thingMitten, hat: thingHat, sled: thingSled, ball: thingBall, boot: thingSnowBoot, kite: thingKite,
    butterfly: thingButterfly, bird: thingBird, umbrella: thingUmbrella, boat: thingBoat,
    fish: thingFish, shell: thingShell, starfish: thingStarfish, bucket: thingBucket, balloon: thingBalloon, flower: thingFlower, cup: thingCup,
    glove: thingMitten, mitt: thingMitten, beanie: thingHat, woollyhat: thingHat, toboggan: thingSled, sledge: thingSled, snowboot: thingSnowBoot,
    scallop: thingShell, sailboat: thingBoat, beachball: thingBall, star: thingStarfish, parrot: thingBird, brolly: thingUmbrella };
  function drawThing(ctx, obj, colorKey, size) {
    var fn = THING_FN[obj] || thingMitten;
    ctx.save(); fn(ctx, col(colorKey), num(size, 80)); ctx.restore();
  }

  // ================================================================ star (as Gigi)
  function starPath(ctx, s, ro, ri) {
    var v = [], rad = [];
    for (var k = 0; k < 10; k++) {
      var ang = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? ri : ro;
      v.push([Math.cos(ang) * r * s, Math.sin(ang) * r * s + 0.03 * s]); rad.push(k % 2 ? 0.04 * s : 0.08 * s);
    }
    ctx.beginPath(); roundPoly(ctx, v, rad);
  }
  function fitFont(ctx, text, maxW, px, weight) {
    ctx.font = (weight || 900) + ' ' + px + 'px ' + FONT;
    var w = ctx.measureText(text).width;
    if (w > maxW) { px = Math.max(6, px * maxW / w); ctx.font = (weight || 900) + ' ' + px + 'px ' + FONT; }
    return px;
  }
  function centredText(ctx, text, x, y, fill, outlineC, olw) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var m = ctx.measureText(text), asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
    var by = (asc != null && desc != null && asc + desc > 0) ? y + (asc - desc) / 2 : y + parseFloat(String(ctx.font).replace(/^\D*?(\d+(\.\d+)?)px.*$/, '$1')) * 0.35;
    if (outlineC) { ctx.lineJoin = 'round'; ctx.lineWidth = olw; ctx.strokeStyle = outlineC; ctx.strokeText(text, x, by); }
    ctx.fillStyle = fill; ctx.fillText(text, x, by);
  }
  function drawStar(ctx, size, text, opt) {
    var s = num(size, 40), tw = (opt && opt.twinkle) || 0;
    ctx.save();
    var g = ctx.createRadialGradient(0, 0, 0.15 * s, 0, 0, 0.85 * s);
    g.addColorStop(0, 'rgba(255,240,170,0.75)'); g.addColorStop(0.55, 'rgba(255,220,110,0.28)'); g.addColorStop(1, 'rgba(255,220,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 0.85 * s, 0, Math.PI * 2); ctx.fill();
    starPath(ctx, s, 0.52, 0.27);
    var lg = ctx.createLinearGradient(-0.3 * s, -0.4 * s, 0.3 * s, 0.4 * s);
    lg.addColorStop(0, '#FFE58A'); lg.addColorStop(0.5, '#FFC83A'); lg.addColorStop(1, '#F5A623');
    ctx.fillStyle = lg; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.4, 0.045 * s); ctx.strokeStyle = '#C98612'; ctx.stroke();
    ell(ctx, -0.13 * s, -0.17 * s, 0.07 * s, 0.035 * s, -0.8); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    if (text != null && text !== '') {
      var str = String(text);
      fitFont(ctx, str, 0.5 * s, Math.round(0.34 * s));
      centredText(ctx, str, 0, 0.05 * s, '#5A3208', 'rgba(255,248,215,0.9)', Math.max(1.5, 0.05 * s));
    }
    if (tw > 0) {
      ctx.save(); ctx.translate(0.36 * s, -0.36 * s); ctx.scale(tw, tw);
      ctx.beginPath();
      ctx.moveTo(0, -0.16 * s); ctx.quadraticCurveTo(0, 0, 0.16 * s, 0); ctx.quadraticCurveTo(0, 0, 0, 0.16 * s);
      ctx.quadraticCurveTo(0, 0, -0.16 * s, 0); ctx.quadraticCurveTo(0, 0, 0, -0.16 * s);
      ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }

  // ================================================================ dots = glossy berries-in-colour in compact layouts
  // n → [dot radius, step (centre spacing), positions in steps], all in units of the picture box width. Every layout fits a
  // circle of radius ≈ 0.37·box (inside the disc's stamen ring); 6–12 use tight 2- / 3-row packings.
  var HX = 0.866;
  var DOTS = {
    1: [0.27, 0.0, [[0, 0]]],
    2: [0.176, 0.419, [[-0.5, 0], [0.5, 0]]],
    3: [0.139, 0.336, [[0, -0.48], [-0.55, 0.42], [0.55, 0.42]]],
    4: [0.131, 0.331, [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]],
    5: [0.112, 0.289, [[-0.62, -0.62], [0.62, -0.62], [0, 0], [-0.62, 0.62], [0.62, 0.62]]],
    6: [0.11, 0.259, [[-1, -0.5], [0, -0.5], [1, -0.5], [-1, 0.5], [0, 0.5], [1, 0.5]]],
    7: [0.109, 0.256, [[0, 0], [-1, 0], [1, 0], [-0.5, -HX], [0.5, -HX], [-0.5, HX], [0.5, HX]]],
    8: [0.093, 0.21, [[-1, -HX], [0, -HX], [1, -HX], [-0.5, 0], [0.5, 0], [-1, HX], [0, HX], [1, HX]]],
    9: [0.088, 0.2, [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]],
    10: [0.09, 0.207, [[-1, -HX], [0, -HX], [1, -HX], [-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0], [-1, HX], [0, HX], [1, HX]]],
    11: [0.078, 0.183, [[-1.5, -HX], [-0.5, -HX], [0.5, -HX], [1.5, -HX], [-1, 0], [0, 0], [1, 0], [-1.5, HX], [-0.5, HX], [0.5, HX], [1.5, HX]]],
    12: [0.074, 0.175, [[-1.5, -1], [-0.5, -1], [0.5, -1], [1.5, -1], [-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0], [-1.5, 1], [-0.5, 1], [0.5, 1], [1.5, 1]]]
  };
  function drawBerry(ctx, r, c) {
    var g = ctx.createRadialGradient(-0.32 * r, -0.36 * r, 0.05 * r, 0, 0, r);
    g.addColorStop(0, mix(c.light, '#FFFFFF', 0.4)); g.addColorStop(0.45, c.base); g.addColorStop(1, c.shade);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.13 * r) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
    ell(ctx, -0.34 * r, -0.36 * r, 0.24 * r, 0.15 * r, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fill();
    // a tiny second glint: a polished gem pebble
    ell(ctx, 0.36 * r, 0.34 * r, 0.1 * r, 0.06 * r, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  }
  function drawBerries(ctx, n, bw, bh, colorKey) {
    n = clamp(n | 0, 1, 12);
    var L = DOTS[n], m = Math.min(bw, bh), r = L[0] * m, st = L[1] * m, c = col(colorKey || DOT_COLORS[(n - 1) % DOT_COLORS.length]);
    L[2].forEach(function (p) { ctx.save(); ctx.translate(p[0] * st, p[1] * st); drawBerry(ctx, r, c); ctx.restore(); });
  }

  // ================================================================ offscreen cache
  var cache = {}, cacheN = 0, CACHE_MAX = 160;
  var tcache = [], TCACHE_MAX = 4;
  function makeCanvas(wpx, hpx) {
    if (typeof document !== 'undefined' && document && document.createElement) {
      var c = document.createElement('canvas'); c.width = wpx; c.height = hpx; return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(wpx, hpx);
    return null;
  }
  function ctxScale(ctx) {
    try {
      if (ctx.getTransform) { var m = ctx.getTransform(); var s = Math.sqrt(m.c * m.c + m.d * m.d); if (s > 0 && isFinite(s)) return s; }
    } catch (e) { /* ignore */ }
    return (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  }
  function bucket(v) { return Math.max(8, Math.round(v / 2) * 2); }
  // paints painter(c, W, H) centred into a cached bitmap of the bucketed size and blits it scaled to w × h at (cx, cy)
  function cached(ctx, id, w, h, painter, pad, cx, cy) {
    pad = pad || 2; cx = cx || 0; cy = cy || 0;
    var dpr = Math.min(4, Math.max(1, Math.round(ctxScale(ctx) * 2) / 2));
    var W = bucket(w), H = bucket(h);
    var key = id + '@' + W + 'x' + H + '@' + dpr, e = cache[key];
    if (!e) {
      var cv = makeCanvas(Math.ceil((W + 2 * pad) * dpr), Math.ceil((H + 2 * pad) * dpr));
      if (!cv) { ctx.save(); ctx.translate(cx, cy); ctx.scale(w / W, h / H); painter(ctx, W, H); ctx.restore(); return; }
      var c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, (W / 2 + pad) * dpr, (H / 2 + pad) * dpr);
      painter(c, W, H);
      if (cacheN >= CACHE_MAX) { cache = {}; cacheN = 0; }
      e = cache[key] = { cv: cv, W: W, H: H, pad: pad };
      cacheN++;
    }
    var kx = w / e.W, ky = h / e.H;
    ctx.drawImage(e.cv, cx + (-e.W / 2 - e.pad) * kx, cy + (-e.H / 2 - e.pad) * ky, (e.W + 2 * e.pad) * kx, (e.H + 2 * e.pad) * ky);
  }

  // ================================================================ faces
  function parityOf(face) {
    if (!face) return null;
    if (face.parity === 'odd' || face.parity === 'even') return face.parity;
    if (face.kind === 'parity') { var n = face.n != null ? face.n : +face.value; return isFinite(n) ? (n % 2 ? 'odd' : 'even') : null; }
    return null;
  }
  function isSticker(kind) { return kind === 'animal' || kind === 'food' || kind === 'home'; }
  function faceKind(face) {
    var k = face.kind;
    if (k === 'parity') k = face.dots || face.show === 'dots' || face.as === 'dots' ? 'dots' : 'number';
    return k;
  }
  // small-print faces (equations, numbers ≥ 10, long words, 7+ dots) get the big plain disc and a 0.70·w box (visual QA P2-5)
  function isBigFace(face) {
    if (!face) return false;
    var k = faceKind(face);
    if (k === 'dots') { var n = face.n != null ? +face.n : +face.value; return n >= 7; }
    if (k === 'number' || k === 'letter' || k === 'text') {
      var str = String(face.text != null ? face.text : face.value != null ? face.value : face.n != null ? face.n : '');
      return k === 'text' || str.length >= 2;
    }
    return false;
  }
  function faceSig(f) {
    if (!f) return 'none';
    return [faceKind(f), isSticker(f.kind) ? '' : f.value, f.color, f.obj, f.shape, f.n, f.text, f.scale].join('|');
  }
  function stickerName(face) {
    if (face.sprite) return face.sprite;
    var pre = face.kind === 'food' ? 'food_' : face.kind === 'home' ? 'home_' : 'animal_';
    return pre + face.value;
  }
  // the face content alone, transparent background, centred in a bw × bh box (cached)
  // picture sizes inside the 0.50·w face box in the dome (tools/globe_sheet.js fit probe): everything stays inside the glass
  var THING_FIT = { mitten: 0.94, hat: 0.94, sled: 0.98, ball: 1.0, boot: 0.94, kite: 0.9,
    butterfly: 0.84, bird: 0.95, umbrella: 0.84, boat: 0.9, fish: 0.92, shell: 0.96, starfish: 0.92, bucket: 0.86 };
  var SHAPE_FIT = { circle: 0.86, square: 0.76, triangle: 0.76, star: 0.86, heart: 0.84, rect: 0.8 };
  var STICKER_FIT = 0.98;
  function paintContent(ctx, bw, bh, face) {
    var k = face.scale == null ? 1 : num(face.scale, 1), kind = faceKind(face);
    if (parityOf(face)) k *= (kind === 'number' && isBigFace(face)) ? 0.72 : 0.85;   // room for the parity ring (two digits shrink more: visual QA P2-6)
    ctx.save();
    if (kind !== 'shape') ctx.scale(k, k);
    switch (kind) {
      case 'color': {
        var ob = face.obj || 'mitten', sz = Math.min(bw, bh) * (THING_FIT[ob] || 0.92);
        drawThing(ctx, ob, face.color || face.value, sz);
        break;
      }
      case 'shape': {
        var sh = face.shape || face.value; if (SHAPES.indexOf(sh) < 0) sh = 'circle';
        var ls = Math.min(bw, bh) * SHAPE_FIT[sh] * k;
        ctx.save(); if (sh === 'triangle') ctx.translate(0, -0.05 * ls);   // optical centre
        drawShapeSolid(ctx, sh, face.color || 'red', ls); ctx.restore();
        break;
      }
      case 'dots': drawBerries(ctx, face.n != null ? face.n : +face.value, bw, bh, face.color); break;
      case 'animal': case 'food': case 'home': break;   // sprite drawn live by opt.sprite (shadow painted below)
      default: {
        var str = String(face.text != null ? face.text : face.value != null ? face.value : face.n != null ? face.n : '?');
        var isText = kind === 'text' || str.length > 2;
        var px = isText ? 0.4 * bh : str.length === 2 ? 0.88 * bh : 0.92 * bh;
        px = fitFont(ctx, str, bw * (isText ? 0.98 : str.length === 2 ? 0.8 : 0.64), Math.round(px));
        centredText(ctx, str, 0, 0, INK.ink, 'rgba(255,255,255,0.95)', Math.max(2, 0.06 * bh));
      }
    }
    ctx.restore();
    if (isSticker(kind)) {
      var A = stickerBox(bw, bh, k);
      // a soft blue shadow in the snow under the sticker's feet
      ell(ctx, 0, A.y + 0.41 * A.size, 0.3 * A.size, 0.05 * A.size, 0);
      ctx.fillStyle = rgba('#9FBFD4', 0.5); ctx.fill();
    }
  }
  // sticker box (animals / homes): sz = full box, the sprite centre y (stickers ≈ 110/128 of the box); the feet stand a little
  // low so they sit on the snow drift
  function stickerBox(bw, bh, k) {
    var sz = Math.min(bw, bh) * STICKER_FIT, ground = 0.47 * sz;
    if (ground > bh * 0.56) ground = bh * 0.56;
    return { sz: sz, ground: ground, y: ground - 0.43 * sz * k, size: sz * k };
  }
  function drawContent(ctx, face, box, opt) {
    var bounce = num(opt && opt.bounce, 0), wig = num(opt && opt.wiggle, 0), shrink = num(opt && opt._shrink, 1);
    ctx.save();
    ctx.translate(box.cx, box.cy - bounce);
    if (shrink !== 1) ctx.scale(shrink, shrink);
    if (wig) { ctx.translate(0, box.h * 0.3); ctx.rotate(wig); ctx.translate(0, -box.h * 0.3); }
    cached(ctx, 'c:' + faceSig(face), box.w, box.h, function (c, W, H) { paintContent(c, W, H, face); }, Math.ceil(0.3 * box.w));
    if (isSticker(face.kind) && opt && typeof opt.sprite === 'function') {
      var A = stickerBox(box.w, box.h, face.scale == null ? 1 : num(face.scale, 1));
      opt.sprite(stickerName(face), 0, A.y, A.size);
    }
    ctx.restore();
  }

  // ================================================================ small sparkle helpers
  function sparkle4(ctx, x, y, r, rot) {   // a 4-point twinkle path
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.quadraticCurveTo(0.12 * r, -0.12 * r, r, 0); ctx.quadraticCurveTo(0.12 * r, 0.12 * r, 0, r);
    ctx.quadraticCurveTo(-0.12 * r, 0.12 * r, -r, 0); ctx.quadraticCurveTo(-0.12 * r, -0.12 * r, 0, -r);
    ctx.closePath(); ctx.restore();
  }
  function sparkle(ctx, x, y, r, a) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fillStyle = 'rgba(255,255,255,' + (a == null ? 1 : a) + ')'; ctx.fill();
  }

  // ================================================================ the snow globe: geometry (DESIGN §1)
  var C_Y = -0.10, R_K = 0.38, FACE_Y = -0.13, FACE_BOX = 0.50, FACE_BIG = 0.62, BASE_H = 0.24, BASE_W = 0.74, DRIFT_K = 0.36;
  var FACE_OPEN = 0.45, FACE_SPAN = 0.35, FACE_FULL = FACE_OPEN + FACE_SPAN, FROST_SOFT = 0.2, DROOP_MAX = 0.35, DROOP_SHRINK = 0.06;
  var DISC_OPEN = FACE_OPEN, DISC_R = R_K, DISC_BIG = R_K;   // old names
  var NFLAKES = 26, NLINGER = 5;
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function geometry(w, h) {
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var R = R_K * w, C = { x: 0, y: C_Y * h }, fb = FACE_BOX * w, baseTop = h / 2 - BASE_H * h;
    var fern = { x: 0.42 * w, y: h / 2, size: 0.6 * h };   // DESIGN §1: the ice crystal at (px + 0.42·w, py) on the ledge
    var driftTop = C.y + R - DRIFT_K * R;
    return {
      w: w, h: h, C: C, centre: C, R: R, r: R,
      dome: { x: 0, y: C.y, r: R, top: C.y - R, bottom: C.y + R },
      base: { top: baseTop, bottom: h / 2, w: BASE_W * w, h: BASE_H * h, collar: { y: baseTop - 0.025 * h, w: 0.58 * w, h: 0.075 * h } },
      drift: { top: driftTop, h: DRIFT_K * R },
      globeTop: C.y - R, closedTop: C.y - R, openTop: C.y - R, budW: 2 * R, shellW: 2 * R, openW: 2 * R, budBase: baseTop,
      faceOpen: FACE_OPEN, faceFull: FACE_FULL, discOpen: DISC_OPEN, discR: R,
      // face: x / y = the picture centre in the dome (a little above the dome centre so the drift never covers it)
      face: { x: 0, y: FACE_Y * h, v: 0, cx: 0, cy: FACE_Y * h, w: fb, h: fb, safe: 0.25 * w },
      disc: { x: 0, y: C.y, r: R }, panel: { x: -R, y: C.y - R, w: 2 * R, h: 2 * R, r: R }, pearl: { x: 0, y: C.y, r: R },
      hy: baseTop, hinge: { x: 0, y: baseTop }, E: 0, lidMax: 0, T0: 0, ux: 1, stem: 0, rim: 0.04 * w, thick: 0.03 * w,
      top: -h / 2, notch: -h / 2, tip: { x: 0, y: h / 2 }, cup: { y: baseTop, top: baseTop, h: BASE_H * h },
      body: { cx: 0, cy: 0, rx: w / 2, ry: h / 2, w: w, h: h },
      bottom: [0, h / 2], fern: fern, crystal: fern, sprout: fern, anemone: fern, lollipop: fern, orchid: { x: fern.x, y: fern.y, r: 0.12 * w },
      shelf: { y: h / 2 }, ledge: { y: h / 2 }, branch: { y: h / 2 }, pad: { x: 0, y: h / 2, rx: 0.4 * w }, pivot: { x: 0, y: h / 2 }
    };
  }
  function lidTop(w, h) { w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w)); return C_Y * h - R_K * w; }
  // the frost edge (dome-centred, + = down): frosted below it. Shifted by half the soft band so open 0 is fully frosted and
  // open 1 fully clear: centre = −1.1R + 2.2R·open  (≈ DESIGN's −R + 2R·open with the 0.2R soft edge)
  function frostEdge(R, open) { return -R * (1 + FROST_SOFT / 2) + R * (2 + FROST_SOFT) * clamp(open, 0, 1); }
  function driftH(R, open) {
    var o = clamp(open, 0, 1.15);
    return DRIFT_K * R * (0.3 + 0.7 * smooth(o / 0.9)) * (1 + 0.5 * Math.max(0, o - 1));
  }
  // a fixed table of flake parameters (seed-independent; opt.seed only shifts the phases) → identical blizzard on every globe
  var FLK = (function () { var q = rng(20261228), out = []; for (var i = 0; i < NFLAKES; i++) out.push([q(), q(), q(), q(), q(), i % 4 === 3 ? -1 : 1]); return out; })();
  // visits every visible flake: fn(x, y, r) in dome-centred coords
  function eachFlake(R, open, t, seed, fn) {
    var o = clamp(open, 0, 1), dtop = R - driftH(R, open), sp = (num(seed, 0) % 1000) * 0.618;
    var mlin = smooth((o - 0.45) / 0.45);
    for (var i = 0; i < NFLAKES; i++) {
      var F = FLK[i], ph = F[0] * 6.2832 + sp, fs = R * (0.04 + 0.035 * F[3]);
      var a = ph + t * (1.2 + 1.1 * F[1]) * F[5], rr0 = R * (0.16 + 0.68 * F[2]);
      var sx = Math.cos(a) * rr0, sy = Math.sin(a) * rr0 * 0.82 - 0.04 * R;
      var land = 0.3 + 0.62 * F[4], u = clamp(o / land, 0, 1), e = u * u;
      var x = sx * (1 - 0.55 * e), y = lerp(sy, dtop + 0.15 * fs, e);
      if (i < NLINGER) {
        if (mlin > 0.001) {   // the last few flakes drift slowly down to the drift, looping
          var span = dtop + R * 0.75, fr = (t * 0.07 * (1 + F[1]) + F[0] + sp * 0.1) % 1; if (fr < 0) fr += 1;
          var lx = (F[2] * 2 - 1) * 0.62 * R + Math.sin(t * 1.3 + ph * 3) * 0.08 * R, ly = -0.75 * R + fr * span;
          x = lerp(x, lx, mlin); y = lerp(y, ly, mlin); fs *= 1 - 0.25 * mlin;
        }
      } else if (u >= 1) continue;   // landed: part of the drift now
      fn(x, y, fs);
    }
  }
  function flakePath(ctx, cy, R, open, t, seed) {
    var n = 0;
    ctx.beginPath();
    eachFlake(R, open, t, seed, function (x, y, r) { ctx.moveTo(x + r, cy + y); ctx.arc(x, cy + y, r, 0, Math.PI * 2); n++; });
    return n;
  }
  function tintCool(c, night) { return night > 0.01 ? mix(c, '#C9DDE6', 0.25 * night) : c; }
  function moodGlass(mood) {   // the inner gradient per weather (rain slightly cooler, still clear)
    if (mood === 2) return [mix(GLOBE.in0, '#D3DEE6', 0.35), mix(GLOBE.in1, '#BFCFDA', 0.3), mix(GLOBE.frost, '#D9E3EA', 0.35)];
    if (mood === 1) return [GLOBE.in0, mix(GLOBE.in1, '#D2E3EE', 0.3), GLOBE.frost];
    return [GLOBE.in0, GLOBE.in1, GLOBE.frost];
  }
  // ---- cached parts (painted centred in a W × H box; W = w, H = h of the globe)
  function paintBase(ctx, w, h) {
    var lw = Math.max(1.5, 0.026 * w), bt = h / 2 - BASE_H * h, bb = h / 2;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the collar the dome sits in
    var cy0 = bt - 0.025 * h, cwid = 0.58 * w, ch = 0.075 * h;
    rr(ctx, -cwid / 2, cy0, cwid, ch, 0.03 * w);
    var cg = ctx.createLinearGradient(0, cy0, 0, cy0 + ch); cg.addColorStop(0, BASE.light); cg.addColorStop(1, BASE.wood);
    ctx.fillStyle = cg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = BASE.line; ctx.stroke();
    // the body: a chunky rounded block, a little wider at the foot
    var ty = bt + 0.035 * h, tw = 0.66 * w, bw = BASE_W * w;
    function body() { ctx.beginPath(); roundPoly(ctx, [[-tw / 2, ty], [tw / 2, ty], [bw / 2, bb - lw / 2], [-bw / 2, bb - lw / 2]], 0.055 * w); }
    body();
    var g = ctx.createLinearGradient(0, ty, 0, bb); g.addColorStop(0, BASE.light); g.addColorStop(0.35, BASE.wood); g.addColorStop(1, BASE.shade);
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); body(); ctx.clip();
    var sg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    sg.addColorStop(0, 'rgba(255,240,215,0.25)'); sg.addColorStop(0.45, 'rgba(255,240,215,0)'); sg.addColorStop(1, rgba(BASE.shade, 0.55));
    ctx.fillStyle = sg; ctx.fillRect(-bw / 2, ty, bw, bb - ty);
    // the cream knitted band with two rows of little V stitches
    var b0 = ty + 0.04 * h, b1 = b0 + 0.085 * h;
    ctx.fillStyle = BASE.band; ctx.fillRect(-bw / 2, b0, bw, b1 - b0);
    ctx.fillStyle = rgba(BASE.bandShade, 0.9); ctx.fillRect(bw * 0.18, b0, bw * 0.32, b1 - b0);
    var st = 0.07 * w;
    knitRow(ctx, -bw / 2 + 0.02 * w, bw / 2, b0 + 0.3 * (b1 - b0), st, BASE.stitch, Math.max(1.2, 0.016 * w));
    knitRow(ctx, -bw / 2 + 0.02 * w, bw / 2, b0 + 0.72 * (b1 - b0), st, BASE.stitch, Math.max(1.2, 0.016 * w));
    ctx.lineWidth = Math.max(0.8, 0.01 * w); ctx.strokeStyle = rgba(BASE.shade, 0.7);
    ctx.beginPath(); ctx.moveTo(-bw / 2, b0); ctx.lineTo(bw / 2, b0); ctx.moveTo(-bw / 2, b1); ctx.lineTo(bw / 2, b1); ctx.stroke();
    // wood grain on the foot
    ctx.lineWidth = Math.max(0.7, 0.008 * w); ctx.strokeStyle = rgba(BASE.shade, 0.55);
    [0.3, 0.62].forEach(function (k, i) { var y = b1 + (bb - b1) * k; ctx.beginPath(); ctx.moveTo(-bw * 0.42, y); ctx.quadraticCurveTo(0, y + (i ? -1 : 1) * 0.012 * h, bw * 0.38, y); ctx.stroke(); });
    ctx.restore();
    body(); ctx.lineWidth = lw; ctx.strokeStyle = BASE.line; ctx.stroke();
    ell(ctx, -0.2 * w, ty + 0.02 * h, 0.06 * w, 0.012 * h, 0); ctx.fillStyle = 'rgba(255,248,230,0.7)'; ctx.fill();
  }
  function paintGlassBack(ctx, w, h, mood) {
    var R = R_K * w, cy = C_Y * h, G = moodGlass(mood);
    ctx.beginPath(); ctx.arc(0, cy, R, 0, Math.PI * 2);
    var g = ctx.createLinearGradient(0, cy - R, 0, cy + R); g.addColorStop(0, G[0]); g.addColorStop(1, G[1]);
    ctx.fillStyle = g; ctx.fill();
    var rg = ctx.createRadialGradient(-0.2 * R, cy - 0.25 * R, 0.2 * R, 0, cy, R);
    rg.addColorStop(0, 'rgba(255,255,255,0.35)'); rg.addColorStop(0.62, 'rgba(255,255,255,0)'); rg.addColorStop(1, rgba(GLOBE.rim, 0.6));
    ctx.fillStyle = rg; ctx.fill();
    // the far side of the glass: a faint curved reflection low right
    ctx.beginPath(); ctx.arc(0, cy, 0.62 * R, 0.35, 1.25); ctx.lineCap = 'round'; ctx.lineWidth = 0.06 * R; ctx.strokeStyle = rgba(GLOBE.rim, 0.35); ctx.stroke();
  }
  function paintGlassFront(ctx, w, h, mood) {
    var R = R_K * w, cy = C_Y * h, lw = Math.max(1.5, 0.026 * w);
    ctx.lineCap = 'round';
    // the big curved shine top-left, a small dot, a faint reflection lower right
    ctx.beginPath(); ctx.arc(0, cy, 0.8 * R, 3.6, 4.42); ctx.lineWidth = 0.085 * R; ctx.strokeStyle = 'rgba(255,255,255,0.88)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(Math.cos(4.66) * 0.8 * R, cy + Math.sin(4.66) * 0.8 * R, 0.045 * R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, cy, 0.84 * R, 0.2, 0.95); ctx.lineWidth = 0.045 * R; ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.stroke();
    if (mood === 3) {   // rainbow: a faint pastel glint along the shine
      ['rgba(255,170,190,0.4)', 'rgba(255,226,140,0.4)', 'rgba(150,220,190,0.4)'].forEach(function (c, i) {
        ctx.beginPath(); ctx.arc(0, cy, (0.7 - 0.045 * i) * R, 3.75, 4.3); ctx.lineWidth = 0.035 * R; ctx.strokeStyle = c; ctx.stroke();
      });
    }
    if (mood === 2) {   // rain: a few water droplets on the glass
      [[0.5, -0.35, 0.06], [0.62, 0.05, 0.045], [-0.58, 0.3, 0.05]].forEach(function (d) {
        ctx.beginPath(); ctx.arc(d[0] * R, cy + d[1] * R, d[2] * R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(200,220,235,0.55)'; ctx.fill();
        ctx.lineWidth = Math.max(0.6, 0.012 * R); ctx.strokeStyle = 'rgba(110,140,165,0.6)'; ctx.stroke();
        ctx.beginPath(); ctx.arc((d[0] - 0.3 * d[2]) * R, cy + (d[1] - 0.3 * d[2]) * R, 0.35 * d[2] * R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
      });
    }
    if (mood === 0) { sparkle4(ctx, 0.5 * R, cy - 0.56 * R, 0.1 * R, 0.15); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, cy, R, 0, Math.PI * 2); ctx.lineWidth = lw; ctx.strokeStyle = GLOBE.line; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, cy, R - 0.9 * lw, 0, Math.PI * 2); ctx.lineWidth = Math.max(0.8, 0.45 * lw); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
  }
  function paintFrost(ctx, w, h, mood, open, t) {   // the frosted layer (clipped by the caller), frosted below the frost edge
    var R = R_K * w, cy = C_Y * h, G = moodGlass(mood), ye = cy + frostEdge(R, open), sb = FROST_SOFT * R / 2;
    if (ye - sb >= cy + R) return;
    var g = ctx.createLinearGradient(0, ye - sb, 0, ye + sb);
    g.addColorStop(0, rgba(G[2], 0)); g.addColorStop(1, rgba(G[2], GLOBE.frostA));
    ctx.fillStyle = g; ctx.fillRect(-R - 2, Math.max(cy - R - 2, ye - sb), 2 * R + 4, cy + R + 2 - Math.max(cy - R - 2, ye - sb));
    // frosty mottling (soft white clouds) below the edge
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    for (var i = 0; i < FROSTB.length; i++) {
      var B = FROSTB[i], by = cy + B[1] * R;
      if (by - B[2] * R < ye) continue;
      ctx.moveTo(B[0] * R + B[2] * R, by); ctx.ellipse(B[0] * R, by, B[2] * R, B[2] * 0.7 * R, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    if (open > 0.02 && ye + sb < cy + R) {   // the wiped edge: a bright frosty lip
      ctx.beginPath(); ctx.moveTo(-R, ye + 0.4 * sb); ctx.lineTo(R, ye + 0.4 * sb);
      ctx.lineWidth = Math.max(1, 0.05 * R); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke();
    }
  }
  var FROSTB = [[-0.45, -0.45, 0.3], [0.3, -0.55, 0.26], [0.5, -0.05, 0.3], [-0.55, 0.15, 0.28], [0.0, 0.05, 0.32], [-0.15, 0.55, 0.3], [0.45, 0.5, 0.26], [-0.1, -0.3, 0.22]];
  function paintDrift(ctx, w, h, open) {   // the settled snow in the bottom of the dome (clipped by the caller)
    var R = R_K * w, cy = C_Y * h, dh = driftH(R, open), y0 = cy + R - dh, bot = cy + R + 2;
    var P = [[-1.05, 0.28], [-0.62, -0.05], [-0.2, 0.12], [0.22, -0.08], [0.64, 0.1], [1.05, 0.3]];
    ctx.beginPath(); ctx.moveTo(-1.05 * R, bot); ctx.lineTo(P[0][0] * R, y0 + P[0][1] * dh);
    for (var i = 1; i < P.length; i++) {
      var A = P[i - 1], B = P[i];
      ctx.quadraticCurveTo((A[0] + B[0]) / 2 * R, y0 + Math.min(A[1], B[1]) * dh - 0.22 * dh, B[0] * R, y0 + B[1] * dh);
    }
    ctx.lineTo(1.05 * R, bot); ctx.closePath();
    var g = ctx.createLinearGradient(0, y0 - 0.2 * dh, 0, cy + R);
    g.addColorStop(0, GLOBE.drift); g.addColorStop(0.55, GLOBE.drift); g.addColorStop(1, GLOBE.driftShade);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.026 * w); ctx.strokeStyle = GLOBE.driftLine; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    [[-0.5, 0.35], [0.12, 0.3], [0.55, 0.42]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0] * R, y0 + d[1] * dh + 0.08 * dh, Math.max(0.8, 0.025 * R), 0, Math.PI * 2); ctx.fill(); });
  }
  function halo(ctx, cx, cy, rx, ry, color, a) {
    a = clamp(a, 0, 1); if (a < 0.01) return;
    var r = Math.max(rx, ry);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(rx / r, ry / r);
    var g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r);
    g.addColorStop(0, rgba(color, 0.62 * a)); g.addColorStop(0.55, rgba(color, 0.3 * a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ================================================================ public: the snow globe
  var FO = {};   // the face's draw options (reused: no allocation per frame)
  function drawLeaf(ctx, w, h, face, open, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    var e = clamp(num(open, 0), 0, 1.15);
    var light = clamp(num(opt.light, 0), 0, 1), glow = clamp(num(opt.glow, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var bloom = clamp(num(opt.bloom, 0), 0, 1.3), squash = clamp(num(opt.squash, 0), 0, 1), lift = clamp(num(opt.lift, 0), 0, 1);
    var droop = clamp(num(opt.droop, 0), 0, 1), grow = opt.grow == null ? 1 : clamp(num(opt.grow, 1), 0, 1.2);
    var wig = clamp(num(opt.wiggle, 0), -0.5, 0.5), t = num(opt.t, 0), seed = num(opt.seed, 0);
    var mood = clamp(num(opt.mood != null ? opt.mood : opt.season, 0) | 0, 0, 3);
    var R = R_K * w, cy = C_Y * h, lw = Math.max(1.5, 0.026 * w);
    if (grow < 0.01) return;
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (grow !== 1) { ctx.translate(0, h / 2); ctx.scale(grow, grow); ctx.translate(0, -h / 2); }
    if (wig) { ctx.translate(0, h / 2); ctx.rotate(wig); ctx.translate(0, -h / 2); }
    if (squash > 0.001) { var ky = 1 - 0.5 * squash, kq = 1 + 0.42 * squash; ctx.translate(0, h / 2); ctx.scale(kq, ky); ctx.translate(0, -h / 2); }
    // ---- contact shadow in the snow (shrinks while the globe is in the air)
    if (opt.shadow !== false) {
      ell(ctx, 0.02 * w, h / 2 - 0.005 * h, 0.4 * w * (1 - 0.35 * lift), 0.045 * h * (1 - 0.3 * lift), 0);
      ctx.fillStyle = 'rgba(70,100,130,' + (0.22 * (1 - 0.55 * lift)).toFixed(3) + ')'; ctx.fill();
    }
    // ---- halos behind the globe
    if (glow > 0.01) halo(ctx, 0, cy + 0.04 * h, 0.64 * w, 0.64 * h, HINT, glow);
    if (light > 0.01) halo(ctx, 0, cy + 0.04 * h, 0.68 * w, 0.68 * h, GOLDGLOW, 0.95 * light);
    // ---- the dome
    var pad = Math.ceil(0.04 * w), plain = light < 0.01 && droop < 0.01 && night < 0.01;
    if (e < 0.001 && plain) {
      // closed (the most common state): one cached bitmap of glass + full frost, live flakes, cached front
      cached(ctx, 'gclosed' + mood, w, h, function (c, W, H) {
        paintGlassBack(c, W, H, mood);
        c.save(); c.beginPath(); c.arc(0, C_Y * H, R_K * W, 0, Math.PI * 2); c.clip(); paintFrost(c, W, H, mood, 0, 0); c.restore();
      }, pad);
      ctx.save(); ctx.beginPath(); ctx.arc(0, cy, R, 0, Math.PI * 2); ctx.clip();
      paintBlizzard(ctx, R, cy, t, 1);
    } else {
      cached(ctx, 'gback' + mood, w, h, function (c, W, H) { paintGlassBack(c, W, H, mood); }, pad);
      ctx.save(); ctx.beginPath(); ctx.arc(0, cy, R, 0, Math.PI * 2); ctx.clip();
      if (light > 0.01) { ctx.fillStyle = rgba('#FFF3D2', 0.4 * light); ctx.fillRect(-R, cy - R, 2 * R, 2 * R); }
      // the picture (fades in from FACE_OPEN; never before: no memory cue)
      var fa = face ? clamp((e - FACE_OPEN) / FACE_SPAN, 0, 1) : 0;
      paintDrift(ctx, w, h, e);
      if (fa > 0) {
        ctx.save(); ctx.globalAlpha *= fa;
        var big = isBigFace(face), fcy = FACE_Y * h, par = parityOf(face);
        if (par) {
          var pc = par === 'odd' ? COLORS.blue : COLORS.orange, pr = 0.31 * w;
          ctx.beginPath(); ctx.arc(0, fcy, pr, 0, Math.PI * 2); ctx.lineWidth = Math.max(3, 0.035 * w); ctx.strokeStyle = pc.base; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, fcy, pr - 0.022 * w, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.008 * w); ctx.strokeStyle = pc.dark; ctx.stroke();
        }
        var fb = (big ? FACE_BIG : FACE_BOX) * w;
        FO.bounce = opt.bounce; FO.wiggle = 0; FO.sprite = opt.sprite; FO._shrink = 1 - DROOP_SHRINK * droop;
        drawContent(ctx, face, { cx: 0, cy: fcy + (big ? 0.02 * h : 0), w: fb, h: fb }, FO);
        ctx.restore();
      }
      if (e < 1) paintFrost(ctx, w, h, mood, e, t);
      if (e < 0.35) paintBlizzard(ctx, R, cy, t, 1 - e / 0.35);
      if (droop > 0.01) {   // mismatch: frost creeps back in from the rim, a cool tint
        var dg = ctx.createRadialGradient(0, cy, R * (1 - DROOP_MAX * droop), 0, cy, R);
        dg.addColorStop(0, rgba(GLOBE.ring, 0)); dg.addColorStop(0.3, rgba(GLOBE.ring, 0.75 * droop)); dg.addColorStop(1, rgba(GLOBE.frost, 0.97 * droop));
        ctx.fillStyle = dg; ctx.fillRect(-R, cy - R, 2 * R, 2 * R);
        ctx.fillStyle = rgba('#BFD8E8', 0.12 * droop); ctx.fillRect(-R, cy - R, 2 * R, 2 * R);
        frostFlowers(ctx, R, cy, droop);
      }
      if (night > 0.01) { ctx.fillStyle = rgba('#C9DDE6', 0.12 * night); ctx.fillRect(-R, cy - R, 2 * R, 2 * R); }
    }
    // ---- the flakes (one path: ≤ 26 small circles)
    if (flakePath(ctx, cy + 0.012 * w, R, e, t, seed) > 0) {
      ctx.fillStyle = rgba(GLOBE.flakeLine, 0.75); ctx.fill();
      flakePath(ctx, cy, R, e, t, seed); ctx.fillStyle = GLOBE.flake; ctx.fill();
    }
    ctx.restore();   // the dome clip
    cached(ctx, 'gfront' + mood, w, h, function (c, W, H) { paintGlassFront(c, W, H, mood); }, pad);
    if (glow > 0.01 && light < glow) {   // a soft mint rim round the hint globe
      ctx.beginPath(); ctx.arc(0, cy, R + 0.035 * w, 0, Math.PI * 2); ctx.lineWidth = 0.05 * w; ctx.strokeStyle = rgba(HINTRIM, Math.min(1, glow) * (0.75 + 0.2 * Math.sin(t * 5))); ctx.stroke();
    }
    // ---- the base (identical on every globe)
    cached(ctx, 'gbase', w, h, function (c, W, H) { paintBase(c, W, H); }, pad);
    if (light > 0.01) {   // the warm match light also touches the base
      ell(ctx, 0, h / 2 - 0.13 * h, 0.34 * w, 0.08 * h, 0); ctx.fillStyle = rgba('#FFF0C4', 0.25 * light); ctx.fill();
    }
    if (night > 0.01) { ctx.beginPath(); ctx.arc(0, cy, R, 0, Math.PI * 2); ctx.fillStyle = rgba('#C9DDE6', 0.06 * night); ctx.fill(); }
    // ---- match light: twinkles round the lit globe
    if (light > 0.01) {
      var sp = [[-0.47, -0.12], [0.46, -0.3], [-0.3, -0.46], [0.44, 0.18], [0.06, -0.55]];
      for (var q = 0; q < sp.length; q++) {
        var tw2 = 0.5 + 0.5 * Math.sin(t * 5 + q * 2.1 + seed);
        sparkle4(ctx, sp[q][0] * w, sp[q][1] * h, (0.04 + 0.035 * tw2) * w * light, 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * light).toFixed(3) + ')'; ctx.fill();
        ctx.lineWidth = Math.max(0.6, 0.006 * w); ctx.strokeStyle = rgba('#E0B040', 0.7 * light); ctx.stroke();
      }
    }
    ctx.restore();
    // ---- the ice crystal on the ledge at the lower right (not squashed, not shivering)
    if (bloom > 0.01 && !opt.noFern) {
      ctx.save();
      if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
      drawFern(ctx, 0.42 * w, h / 2, 0.6 * h, bloom, mood, opt.fern || (face && face.color), t);
      ctx.restore();
    }
  }
  function paintBlizzard(ctx, R, cy, t, k0) {   // soft swirling streaks over the frost (identical on every globe)
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, 0.05 * R); ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * k0).toFixed(3) + ')';
    for (var k = 0; k < 3; k++) {
      var a0 = t * (1.6 - 0.3 * k) + k * 2.1;
      ctx.beginPath(); ctx.arc(0, cy - 0.04 * R, R * (0.3 + 0.2 * k), a0, a0 + 1.5); ctx.stroke();
    }
  }
  function frostFlowers(ctx, R, cy, d) {   // little frost ferns growing in from the rim (mismatch)
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, 0.035 * R); ctx.strokeStyle = rgba('#A9C9DB', 0.9 * d);
    ctx.beginPath();
    for (var k = 0; k < 8; k++) {
      var a = k / 8 * Math.PI * 2 + 0.3, L = DROOP_MAX * R * d * (0.75 + 0.25 * (k % 2));
      var x0 = Math.cos(a) * R, y0 = cy + Math.sin(a) * R, x1 = Math.cos(a) * (R - L), y1 = cy + Math.sin(a) * (R - L);
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      for (var j = 1; j <= 2; j++) {
        var u = j / 3, mx = lerp(x0, x1, u), my = lerp(y0, y1, u), bl = 0.35 * L * (1 - 0.3 * j);
        ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a + Math.PI - 0.6) * bl, my + Math.sin(a + Math.PI - 0.6) * bl);
        ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a + Math.PI + 0.6) * bl, my + Math.sin(a + Math.PI + 0.6) * bl);
      }
    }
    ctx.stroke();
  }

  // the face alone on a frosty ice tile (Talk-time pictures, title)
  function paintTile(ctx, w, h, parity) {
    var r = 0.2 * w, lw = Math.max(1.6, 0.026 * w);
    rr(ctx, -w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, r);
    var g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, ICE.light); g.addColorStop(0.55, ICE.ice); g.addColorStop(1, ICE.shade);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
    // four little snowflakes in the corners
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
      ctx.save(); ctx.translate(p[0] * 0.4 * w, p[1] * 0.4 * h); flakeStar(ctx, 0.045 * w, '#FFFFFF', ICE.deep, Math.max(1, 0.012 * w)); ctx.restore();
    });
    var ins = 0.08 * w, pw = w - 2 * ins, ph = h - 2 * ins;
    rr(ctx, -pw / 2, -ph / 2, pw, ph, r * 0.75);
    var pg = ctx.createLinearGradient(0, -ph / 2, 0, ph / 2); pg.addColorStop(0, GLOBE.in0); pg.addColorStop(1, GLOBE.in1);
    ctx.fillStyle = pg; ctx.fill(); ctx.lineWidth = Math.max(1, 0.014 * w); ctx.strokeStyle = GLOBE.rim; ctx.stroke();
    ell(ctx, -0.26 * pw, -0.36 * ph, 0.14 * pw, 0.04 * ph, -0.3); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    if (parity) {
      var pc = parity === 'odd' ? COLORS.blue : COLORS.orange, i2 = 0.045 * w;
      rr(ctx, -pw / 2 + i2, -ph / 2 + i2, pw - 2 * i2, ph - 2 * i2, r * 0.6);
      ctx.lineWidth = Math.max(4, 0.05 * w); ctx.strokeStyle = pc.base; ctx.stroke();
    }
  }
  function drawFace(ctx, w, h, face, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    face = face || { kind: 'number', value: '?' };
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    if (num(opt.glow, 0) > 0) halo(ctx, 0, 0, 0.66 * w, 0.66 * h, HINT, clamp(opt.glow, 0, 1));
    if (!opt.plain) { var parity = parityOf(face); cached(ctx, 'tile:' + (parity || ''), w, h, function (c, W, H) { paintTile(c, W, H, parity); }, Math.ceil(0.04 * w)); }
    var bw = w * (opt.plain ? 0.94 : 0.68), bh = h * (opt.plain ? 0.94 : 0.68);
    drawContent(ctx, face, { cx: 0, cy: 0, w: bw, h: bh }, opt);
    ctx.restore();
  }

  // ================================================================ snowflake / crystal geometry
  // a six-armed flake path (arms + 2 pairs of side branches), radius r, centred, rotated by rot
  function flakeArms(ctx, r, rot) {
    ctx.beginPath();
    for (var k = 0; k < 6; k++) {
      var a = rot + k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
      ctx.moveTo(0, 0); ctx.lineTo(ca * r, sa * r);
      for (var j = 0; j < 2; j++) {
        var d = r * (0.45 + 0.25 * j), bl = r * (0.32 - 0.1 * j), mx = ca * d, my = sa * d;
        ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a - 0.9) * bl, my + Math.sin(a - 0.9) * bl);
        ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a + 0.9) * bl, my + Math.sin(a + 0.9) * bl);
      }
    }
  }
  function flakeStar(ctx, r, fill, line, lw) {   // a small static snowflake (tiles, bunting)
    flakeArms(ctx, r, -Math.PI / 2);
    ctx.lineCap = 'round'; ctx.lineWidth = lw * 2.2; ctx.strokeStyle = line; ctx.stroke();
    ctx.lineWidth = lw; ctx.strokeStyle = fill; ctx.stroke();
  }

  // ================================================================ the ice crystal (bloom)
  // A little six-armed crystal on a short icy stalk grows out of the snow on the ledge: the stalk first, then the arms (side
  // branches from b 0.4), arm-tip gems in the pair colour (light), a centre gem in the pair colour, a white glint; b > 1 pops.
  function drawFiddlehead(ctx, size, colour, b, t) {
    b = clamp(num(b, 0), 0, 1.3); if (!(b >= 0.01)) return;
    size = Math.max(4, num(size, 60));
    t = num(t, (typeof Date !== 'undefined' ? Date.now() / 1000 : 0));
    var c = (COLORS[colour] || isHex(colour)) ? col(colour) : COLORS.pink;
    var e = 1 - Math.pow(1 - Math.min(1, b), 2), over = Math.max(0, b - 1), pop = over > 0 ? Math.sin(over / 0.2 * Math.PI) * 0.08 : 0;
    var lw = Math.max(1, 0.03 * size), s = size;
    var stalk = 0.22 * s * smooth(e / 0.4), cyc = -lerp(0.2, 0.5, smooth(e / 0.7)) * s;
    var Rc = 0.29 * s * smooth((e - 0.12) / 0.75) * (1 + pop), rot = -Math.PI / 2 + 0.06 * Math.sin(t * 1.4);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // a little snow mound it grows out of
    ell(ctx, 0, 0, 0.16 * s * (0.5 + 0.5 * e), 0.04 * s, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = rgba(INKC, 0.6); ctx.stroke();
    // the icy stalk (a tapering shard)
    if (stalk > 0.5) {
      poly(ctx, [[-0.075 * s, 0], [0.075 * s, 0], [0.03 * s, -stalk - 0.04 * s], [0, -stalk - 0.07 * s], [-0.03 * s, -stalk - 0.04 * s]]);
      ctx.fillStyle = CRYSTAL.base; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.02 * s, -0.01 * s); ctx.lineTo(-0.008 * s, -stalk); ctx.lineWidth = Math.max(0.6, 0.5 * lw); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    }
    if (Rc > 2) {
      ctx.save(); ctx.translate(0, cyc);
      // soft glow
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, Rc * 1.5); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, Rc * 1.5, 0, Math.PI * 2); ctx.fill();
      flakeArms(ctx, Rc, rot);
      ctx.lineWidth = Math.max(2.4, 0.12 * Rc) + 1.6 * lw; ctx.strokeStyle = INKC; ctx.stroke();
      ctx.lineWidth = Math.max(1.4, 0.12 * Rc); ctx.strokeStyle = mix(CRYSTAL.base, c.light, 0.6); ctx.stroke();
      ctx.lineWidth = Math.max(0.6, 0.04 * Rc); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
      // arm-tip gems (pair colour, light) and the centre gem (pair colour)
      var gr = Math.max(1.2, 0.13 * Rc);
      for (var k = 0; k < 6; k++) {
        var a = rot + k * Math.PI / 3, x = Math.cos(a) * Rc, y = Math.sin(a) * Rc;
        poly(ctx, [[x + Math.cos(a) * gr, y + Math.sin(a) * gr], [x + Math.cos(a + 1.57) * gr * 0.7, y + Math.sin(a + 1.57) * gr * 0.7],
          [x - Math.cos(a) * gr, y - Math.sin(a) * gr], [x + Math.cos(a - 1.57) * gr * 0.7, y + Math.sin(a - 1.57) * gr * 0.7]]);
        ctx.fillStyle = c.light; ctx.fill(); ctx.lineWidth = Math.max(0.7, 0.4 * lw) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
      }
      var hr = Math.max(1.4, 0.2 * Rc);
      ctx.beginPath(); for (var m = 0; m < 6; m++) { var am = rot + m * Math.PI / 3 + Math.PI / 6; ctx[m ? 'lineTo' : 'moveTo'](Math.cos(am) * hr, Math.sin(am) * hr); } ctx.closePath();
      ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.5 * lw) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
      ctx.beginPath(); ctx.arc(-0.3 * hr, -0.3 * hr, 0.3 * hr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      ctx.restore();
    }
    if (b > 0.6) {   // a white glint while it pops
      var tws = 0.5 + 0.5 * Math.sin(t * 4.2 + size * 0.05);
      sparkle4(ctx, 0.2 * s, cyc - 0.2 * s, 0.08 * s * (0.4 + 0.6 * tws), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tws).toFixed(3) + ')'; ctx.fill();
      ctx.lineWidth = Math.max(0.5, 0.3 * lw); ctx.strokeStyle = rgba(ICE.deep, 0.6); ctx.stroke();
    }
    ctx.restore();
  }
  // base (x, y) = the ledge top beside the globe
  function drawFern(ctx, x, y, size, b, mood, colour, t) {
    b = clamp(num(b, 0), 0, 1.3); if (!(b >= 0.01)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); drawFiddlehead(ctx, size, colour, b, t); ctx.restore();
  }

  // ================================================================ the glittering snowflake (drawButterfly)
  function drawFlutter(ctx, colorKey, size, phase) {
    var s = Math.max(4, num(size, 40)), f = num(phase, 0), c = col(colorKey);
    var rot = f * 0.12, tw = 0.62 + 0.38 * Math.abs(Math.cos(f * 0.09)), r = 0.42 * s;
    var tint = mix(c.base, '#FFFFFF', 0.45);
    ctx.save();
    // soft glow (tinted)
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.62 * s);
    g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(0.5, rgba(c.light, 0.35)); g.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 0.62 * s, 0, Math.PI * 2); ctx.fill();
    ctx.scale(tw, 1);   // the twirl: the flake turns in 3-D
    flakeArms(ctx, r, rot - Math.PI / 2);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.6, 0.1 * s); ctx.strokeStyle = INKC; ctx.stroke();
    ctx.lineWidth = Math.max(1.4, 0.06 * s); ctx.strokeStyle = tint; ctx.stroke();
    ctx.lineWidth = Math.max(0.6, 0.02 * s); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
    var hr = 0.1 * s;
    ctx.beginPath(); for (var m = 0; m < 6; m++) { var am = rot + m * Math.PI / 3; ctx[m ? 'lineTo' : 'moveTo'](Math.cos(am) * hr, Math.sin(am) * hr); } ctx.closePath();
    ctx.fillStyle = c.light; ctx.fill(); ctx.lineWidth = Math.max(1, 0.03 * s); ctx.strokeStyle = INKC; ctx.stroke();
    ctx.restore();
    // glitter: three tiny twinkles
    for (var k = 0; k < 3; k++) {
      var a = rot * 1.5 + k * 2.1, tk = 0.5 + 0.5 * Math.sin(f * 0.35 + k * 2);
      sparkle4(ctx, Math.cos(a) * 0.5 * s, Math.sin(a) * 0.5 * s, 0.09 * s * tk, 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.4 + 0.6 * tk).toFixed(3) + ')'; ctx.fill();
    }
  }

  // ================================================================ public: the ice wall
  function isPastel(hex) { return isHex(hex) && lum(hex) > 0.45 && saturation(hex) < 0.75; }
  function firstHex() { for (var i = 0; i < arguments.length; i++) if (isHex(arguments[i])) return arguments[i]; return null; }
  function siteCols(tree, mood) {
    tree = tree || {};
    var src = firstHex(tree.ice, tree.bark, tree.frame, tree.rock);
    var keyed = [tree.ice, tree.bark, tree.frame, tree.rock].filter(function (v) { return typeof v === 'string' && !isHex(v); })[0];
    var kind = KINDS.indexOf(tree.kind) >= 0 ? tree.kind : KIND_ALIAS[tree.kind] || KINDS[Math.abs(num(tree.seed, 0) | 0) % 3];
    var p = keyed != null && ICES[String(keyed).toLowerCase()] ? ICES[String(keyed).toLowerCase()] : ICES[kind];
    var base = p[0], dark = p[1];
    if (src) { base = mix(base, src, 0.08); dark = mix(dark, src, 0.08); }   // the world's colour only TINTS the calm ice
    var se = clamp(num(mood, 0) | 0, 0, 3), mt = MOOD_TINT[se];
    var tint = function (cc, k) { return mix(cc, mt[0], mt[1] * (k == null ? 1 : k)); };
    var ledgeSrc = firstHex(tree.ledge, tree.rail, tree.moss);
    var slab = tint(ledgeSrc ? mix(ICE.glacier, ledgeSrc, 0.06) : ICE.glacier);
    var flag = isHex(tree.flag) ? mix(tree.flag, '#F3E6D8', 0.62) : isPastel(tree.flower) ? mix(tree.flower, '#F3E6D8', 0.3) : null;
    var T = {
      ice: tint(base), iceLight: tint(mix(base, ICE.light, 0.75)), iceShade: tint(dark), joint: tint(mix(ICE.line, ICE.deep, 0.4)), deep: tint(ICE.deep, 0.8),
      slab: slab, slabDark: tint(mix(ICE.glacier, ICE.deep, 0.45)), snow: tint(SNOWC.snow, 0.5), snowShade: tint(SNOWC.shade, 0.8), under: tint(SNOWC.under, 0.8),
      icicle: tint(LEDGE.icicle, 0.6), icicleShade: tint(LEDGE.icicleShade, 0.8),
      line: se === 2 ? mix(INKC, '#4A5866', 0.2) : INKC, paper: WALLS[se][0], accent: WALLS[se][1], flag: flag, pad: PADGLOW,
      pine: PINES.map(function (cc) { return tint(cc, 0.8); }), pineDark: tint(PINE_DARK, 0.6), flags: FLAGS.map(function (cc) { return tint(cc, 0.5); }),
      wet: se === 2 ? 1 : se === 3 ? 0.4 : 0, kind: kind, seed: num(tree.seed, 1) >>> 0, season: se, mood: se
    };
    if (flag) T.flags[0] = tint(flag, 0.5);
    // old names (tests / shared code)
    T.frame = T.ice; T.frameLight = T.iceLight; T.frameDark = T.iceShade; T.dark = T.iceShade; T.wall = T.ice; T.wallLight = T.iceLight; T.wallDark = T.iceShade;
    T.rail = T.slab; T.railTop = T.snow; T.railDark = T.slabDark; T.ledge = T.slab; T.ledgeTop = T.snow; T.ledgeDark = T.slabDark;
    T.pylon = mix(T.ice, T.iceShade, 0.4); T.pillar = T.pylon; T.pylonLight = T.iceLight; T.pylonDark = T.iceShade; T.pillarLight = T.iceLight;
    T.bark = T.ice; T.barkDark = T.iceShade; T.branch = T.slab; T.moss = T.snow; T.liana = tint(YARN.base, 0.6);
    T.crest = T.pine; T.crestDark = [T.pineDark]; T.blossom = T.flags;
    return T;
  }
  function inferPods(R, row, idx, rect) {
    if (row.pods) return row.pods;
    if (rect && Array.isArray(rect.pods) && Array.isArray(rect.pods[idx])) return rect.pods[idx].filter(function (x) { return isFinite(+x); }).map(Number);
    // the world's grid: globes start at x + pad, gap = max(18, 0.16·cw)
    var cw = R.cw, gap = Math.max(18, 0.16 * cw), gx0 = R.x + R.pad, gw = R.w - 2 * R.pad;
    var cols = Math.max(1, Math.round((gw + gap) / (cw + gap)));
    var step = cols > 1 ? (gw - cw) / (cols - 1) : 0, out = [];
    for (var i = 0; i < cols; i++) {
      var x = cols > 1 ? gx0 + cw / 2 + i * step : gx0 + gw / 2;
      if (x - cw / 2 >= row.x0 - 2 && x + cw / 2 <= row.x1 + 2) out.push(x);
    }
    return out;
  }
  function siteGeom(rect) {
    var R = { x: num(rect.x, 0), y: num(rect.y, 0), w: Math.max(20, num(rect.w, 300)), h: Math.max(20, num(rect.h, 300)) };
    R.pad = Math.max(10, num(rect.pad, 26));
    R.cw = num(rect.cw, 0) > 10 ? num(rect.cw, 0) : Math.max(R.pad / 0.22, 118);
    R.roofH = Math.max(12, num(rect.roofH, 0.3 * R.cw));
    R.lift = 0;                                                            // the ledge top IS row.y (globes stand on it)
    R.th = num(rect.railH, 0) > 2 ? num(rect.railH, 0) : Math.max(8, 0.15 * R.cw);   // the snow shelf's front
    R.back = 0.045 * R.cw; R.front = 0.015 * R.cw;                          // the flat snow top: row.y − back … row.y + front
    R.drip = 0.11 * R.cw;                                                  // icicles under the shelf (≤ 1.5× in the gaps)
    R.ground = R.y + R.h;
    var raw = rect.rows || [];
    R.rows = [];
    raw.forEach(function (q, idx) {
      if (!q || !isFinite(+q.y)) return;
      var x0 = num(q.x0, R.x + R.pad), x1 = num(q.x1, R.x + R.w - R.pad);
      var row = { y: +q.y, x0: x0, x1: x1, e0: x0 - 0.3 * R.cw, e1: x1 + 0.3 * R.cw, railY: +q.y, top: +q.y,
        pods: Array.isArray(q.pods) ? q.pods.filter(function (x) { return isFinite(+x); }).map(Number) : null };
      row.pods = inferPods(R, row, idx, rect);
      R.rows.push(row);
    });
    // the wall top (under the cornice) and the snow cornice band (roofH) above rect.y
    R.aTop = R.y - R.roofH; R.aBot = R.y - 0.24 * R.roofH;
    R.wallTop = R.y - 0.5 * R.roofH;
    R.crestH = 0.9 * R.roofH + 0.12 * R.cw;
    R.crestTop = R.wallTop - R.crestH - 0.04 * R.cw;
    return R;
  }
  function pillarSpec(R, side) {   // the wall's corner columns [outer x, inner x]; the inner edge never reaches a globe (globes start at x + pad)
    var inner = side < 0 ? R.x + 0.62 * R.pad : R.x + R.w - 0.62 * R.pad, wd = Math.max(14, 0.85 * R.pad);
    return { side: side, x0: side < 0 ? inner - wd : inner, x1: side < 0 ? inner : inner + wd, inner: inner, wd: wd, top: R.wallTop };
  }
  function blobPath(ctx, cx, cy, rx, ry, q, n, jit) {   // a lumpy rounded blob (snow lumps)
    n = n || 9; jit = jit == null ? 0.08 : jit;
    var P = [];
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, k = 1 + (q() - 0.5) * 2 * jit; P.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    ctx.beginPath(); ctx.moveTo((P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2);
    for (var j = 0; j < n; j++) { var A = P[j], Bp = P[(j + 1) % n]; ctx.quadraticCurveTo(A[0], A[1], (A[0] + Bp[0]) / 2, (A[1] + Bp[1]) / 2); }
    ctx.closePath();
  }
  function icicle(ctx, x, y, wd, L, T, lw) {   // a short rounded icicle hanging from y
    ctx.beginPath(); ctx.moveTo(x - wd / 2, y - 1);
    ctx.quadraticCurveTo(x - wd * 0.42, y + 0.55 * L, x - wd * 0.08, y + L - 0.06 * wd);
    ctx.quadraticCurveTo(x, y + L + 0.12 * wd, x + wd * 0.08, y + L - 0.06 * wd);
    ctx.quadraticCurveTo(x + wd * 0.42, y + 0.55 * L, x + wd / 2, y - 1); ctx.closePath();
    var g = ctx.createLinearGradient(x - wd / 2, 0, x + wd / 2, 0); g.addColorStop(0, T.icicle); g.addColorStop(1, T.icicleShade);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.7 * lw); ctx.strokeStyle = T.line; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - wd * 0.2, y + 0.12 * L); ctx.lineTo(x - wd * 0.08, y + 0.6 * L); ctx.lineWidth = Math.max(0.6, 0.18 * wd); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke();
  }
  function snowPine(ctx, x, y, s, T, lw) {   // a tiny snow pine (three tiers, snow caps), base at (x, y)
    ctx.fillStyle = mix(T.pineDark, '#6B5A4A', 0.5); ctx.fillRect(x - 0.05 * s, y - 0.14 * s, 0.1 * s, 0.16 * s);
    for (var k = 0; k < 3; k++) {
      var yb = y - 0.1 * s - k * 0.26 * s, hw = (0.4 - 0.1 * k) * s, ht = 0.42 * s;
      ctx.beginPath(); roundPoly(ctx, [[x, yb - ht], [x + hw, yb], [x - hw, yb]], 0.05 * s);
      ctx.fillStyle = T.pine[k % T.pine.length]; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.7 * lw); ctx.strokeStyle = T.line; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - hw * 0.62, yb - ht * 0.32); ctx.quadraticCurveTo(x, yb - ht * 0.62, x + hw * 0.62, yb - ht * 0.32);
      ctx.quadraticCurveTo(x + hw * 0.3, yb - ht * 0.2, x, yb - ht * 0.28); ctx.quadraticCurveTo(x - hw * 0.3, yb - ht * 0.2, x - hw * 0.62, yb - ht * 0.32);
      ctx.fillStyle = T.snow; ctx.fill();
    }
  }
  function blockCourses(ctx, x0, x1, y0, y1, cw, T, q, lw) {   // carved ice blocks in a gentle brick pattern (clipped by the caller)
    var kind = T.kind, bh = kind === 'glacier' ? 0.62 * cw : kind === 'igloo' ? 0.36 * cw : 0.46 * cw;
    var bwMin = kind === 'glacier' ? 1.2 : kind === 'igloo' ? 0.62 : 0.85, bwVar = kind === 'glacier' ? 0.7 : 0.35, rad = kind === 'igloo' ? 0.14 * cw : 0.06 * cw;
    var gap = Math.max(1.5, 0.022 * cw), course = 0;
    for (var y = y0; y < y1; y += bh, course++) {
      var x = x0 - (course % 2 ? 0.5 : 0.1) * bwMin * cw;
      while (x < x1) {
        var bw = (bwMin + bwVar * q()) * cw, tone = q();
        rr(ctx, x + gap / 2, y + gap / 2, bw - gap, bh - gap, rad);
        var bg = ctx.createLinearGradient(x, y, x + 0.4 * bw, y + bh);
        var b0c = tone < 0.33 ? mix(T.ice, T.iceShade, 0.15) : tone < 0.66 ? mix(T.ice, T.iceShade, 0.4) : mix(T.ice, T.iceShade, 0.7);
        bg.addColorStop(0, mix(b0c, T.iceLight, 0.35)); bg.addColorStop(1, mix(b0c, T.iceShade, 0.45));
        ctx.fillStyle = bg; ctx.fill();
        ctx.lineWidth = Math.max(1.4, 0.022 * cw); ctx.strokeStyle = T.joint; ctx.stroke();
        // a lit top edge and a soft shade at the foot of each block
        ctx.beginPath(); ctx.moveTo(x + gap + rad, y + gap * 1.4); ctx.lineTo(x + bw - gap - rad, y + gap * 1.4);
        ctx.lineWidth = Math.max(1, 0.02 * cw); ctx.strokeStyle = rgba(T.iceLight, 0.95); ctx.stroke();
        ctx.fillStyle = rgba(T.iceShade, 0.35); ctx.fillRect(x + gap + rad * 0.5, y + bh - gap - 0.08 * bh, bw - 2 * gap - rad, 0.06 * bh);
        if (q() < 0.18) {   // a tiny crack
          var cx = x + bw * (0.3 + 0.4 * q()), cy = y + bh * 0.3;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 0.06 * cw, cy + 0.12 * bh); ctx.lineTo(cx + 0.02 * cw, cy + 0.3 * bh); ctx.lineTo(cx + 0.08 * cw, cy + 0.45 * bh);
          ctx.lineWidth = Math.max(0.6, 0.008 * cw); ctx.strokeStyle = rgba(T.joint, 0.9); ctx.stroke();
        }
        if (q() < 0.22) {   // frozen bubbles
          for (var b = 0; b < 3; b++) { ctx.beginPath(); ctx.arc(x + bw * (0.2 + 0.6 * q()), y + bh * (0.3 + 0.5 * q()), (0.008 + 0.01 * q()) * cw, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill(); }
        }
        x += bw;
      }
    }
  }
  function paintSite(ctx, R, T) {
    var q = rng(T.seed * 7919 + 13), lw = clamp(R.cw / 46, 1.5, 3), cw = R.cw;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var last = R.rows.length ? Math.max.apply(null, R.rows.map(function (r) { return r.y; })) : R.y + 0.6 * R.h;
    var wx0 = PL.x0 + 0.15 * PL.wd, wx1 = PR.x1 - 0.15 * PR.wd, wtop = R.wallTop, wbot = R.ground + 1;
    var W = wx1 - wx0, H = wbot - wtop, i;
    // ---- 1. the wall: carved ice blocks
    function wall() { rr(ctx, wx0, wtop, W, H + 0.2 * cw, 0.14 * cw); }
    wall();
    var fg = ctx.createLinearGradient(0, wtop, 0, wbot); fg.addColorStop(0, T.ice); fg.addColorStop(0.5, T.iceShade); fg.addColorStop(1, mix(T.iceShade, T.slab, 0.6));
    ctx.fillStyle = fg; ctx.fill();
    ctx.save(); wall(); ctx.clip();
    blockCourses(ctx, wx0, wx1, wtop + 0.05 * cw, wbot, cw, T, q, lw);
    // soft diagonal sheen (wet in the rain)
    for (i = 0; i < Math.max(2, Math.round(W / (1.6 * cw))); i++) {
      var sx = wx0 + (i + 0.3 + 0.4 * q()) * W / Math.max(2, Math.round(W / (1.6 * cw)));
      ctx.beginPath(); ctx.moveTo(sx, wtop); ctx.lineTo(sx + 0.3 * cw, wtop); ctx.lineTo(sx - 0.5 * cw, wbot); ctx.lineTo(sx - 0.8 * cw, wbot); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.14 + 0.12 * T.wet).toFixed(3) + ')'; ctx.fill();
    }
    // the cornice's blue shade over the top of the wall
    var tg = ctx.createLinearGradient(0, wtop, 0, wtop + 0.5 * cw); tg.addColorStop(0, rgba(T.deep, 0.35)); tg.addColorStop(1, rgba(T.deep, 0));
    ctx.fillStyle = tg; ctx.fillRect(wx0, wtop, W, 0.5 * cw);
    ctx.restore();
    // ---- 2. the corner columns (in the pad, never under a globe)
    [PL, PR].forEach(function (P) {
      var x0 = P.side < 0 ? wx0 : P.x0, x1 = P.side < 0 ? P.x1 : wx1;
      rr(ctx, x0, wtop, x1 - x0, H + 0.2 * cw, 0.1 * cw);
      var pg = ctx.createLinearGradient(x0, 0, x1, 0); pg.addColorStop(0, P.side < 0 ? T.iceShade : T.ice); pg.addColorStop(1, P.side < 0 ? T.ice : T.iceShade);
      ctx.fillStyle = pg; ctx.fill();
      ctx.save(); rr(ctx, x0, wtop, x1 - x0, H + 0.2 * cw, 0.1 * cw); ctx.clip();
      ctx.lineWidth = Math.max(1, 0.016 * cw); ctx.strokeStyle = T.joint;
      for (var yy = wtop + 0.6 * cw; yy < wbot; yy += 0.6 * cw) { ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke(); }
      ctx.fillStyle = rgba(T.iceLight, 0.7); ctx.fillRect(P.side < 0 ? x1 - 0.18 * (x1 - x0) : x0 + 0.05 * (x1 - x0), wtop, 0.12 * (x1 - x0), H);
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(P.side < 0 ? x1 : x0, wtop + 0.1 * cw); ctx.lineTo(P.side < 0 ? x1 : x0, wbot);
      ctx.lineWidth = Math.max(1, 0.6 * lw); ctx.strokeStyle = rgba(T.line, 0.55); ctx.stroke();
    });
    wall(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // ---- 3. portrait: a calm little ice-cave arch fills a tall empty wall under the lowest ledge
    var ix0 = PL.inner + 0.2 * R.pad, ix1 = PR.inner - 0.2 * R.pad;
    var ledgeBot = R.rows.length ? last + R.front + R.th + 1.5 * R.drip : R.y, room = R.ground - ledgeBot;
    if (R.rows.length && room > 0.75 * cw) {
      var lq = rng(T.seed * 131 + 7), hx = ix0 + (ix1 - ix0) * (0.3 + 0.4 * lq()), ah = Math.min(0.75 * room, 0.9 * cw), aw = Math.min(0.7 * cw, 0.45 * (ix1 - ix0));
      ctx.beginPath(); ctx.moveTo(hx - aw / 2, wbot); ctx.lineTo(hx - aw / 2, wbot - ah + aw / 2); ctx.arc(hx, wbot - ah + aw / 2, aw / 2, Math.PI, 0); ctx.lineTo(hx + aw / 2, wbot); ctx.closePath();
      var ag = ctx.createLinearGradient(0, wbot - ah, 0, wbot); ag.addColorStop(0, T.deep); ag.addColorStop(1, mix(T.deep, T.slab, 0.5));
      ctx.fillStyle = ag; ctx.fill(); ctx.lineWidth = lw * 1.8; ctx.strokeStyle = T.iceLight; ctx.stroke(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      ctx.beginPath(); ctx.arc(hx, wbot - ah + aw / 2, aw / 2 + 0.06 * cw, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = 0.09 * cw; ctx.strokeStyle = T.snow; ctx.stroke();
      [-0.25, 0, 0.22].forEach(function (k, j) { icicle(ctx, hx + k * aw, wbot - ah + 0.02 * cw + Math.abs(k) * 0.12 * aw, 0.06 * cw, (0.12 + 0.05 * j) * cw, T, lw); });
    }
    // ---- 4. the snowy ledges (top flat at row.y), one per row, icicles in the gaps between the globes
    R.rows.forEach(function (row, ri) {
      var e0 = Math.max(row.e0, wx0 - 0.2 * cw), e1 = Math.min(row.e1, wx1 + 0.2 * cw);
      var yb = row.y - R.back, yf = row.y + R.front, th = R.th, y1 = yf + th, rq = rng(T.seed * 17 + ri * 101 + 3);
      // the shelf's shadow on the wall
      var sg = ctx.createLinearGradient(0, y1, 0, y1 + 0.24 * cw); sg.addColorStop(0, rgba(T.deep, 0.45)); sg.addColorStop(1, rgba(T.deep, 0));
      ctx.fillStyle = sg; ctx.fillRect(e0 + 0.05 * cw, y1, e1 - e0 - 0.1 * cw, 0.24 * cw);
      // the ice slab under the snow
      rr(ctx, e0 + 0.04 * cw, yf + 0.25 * th, e1 - e0 - 0.08 * cw, 0.75 * th, 0.2 * th);
      var lg = ctx.createLinearGradient(0, yf, 0, y1); lg.addColorStop(0, T.slab); lg.addColorStop(1, T.slabDark);
      ctx.fillStyle = lg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      // the thick rounded snow shelf: flat top at yb, rounded ends, a soft lumpy front lip, a blue-grey underside
      var m0 = e0, m1 = e1, lip = yf + 0.8 * th;
      function shelf() {
        ctx.beginPath(); ctx.moveTo(m0 + 0.12 * cw, yb);
        ctx.lineTo(m1 - 0.12 * cw, yb);
        ctx.quadraticCurveTo(m1 + 0.02 * cw, yb, m1, yf + 0.3 * th);
        ctx.quadraticCurveTo(m1 - 0.01 * cw, lip + 0.1 * th, m1 - 0.1 * cw, lip);
        for (var mx = m1 - 0.1 * cw; mx > m0 + 0.2 * cw; mx -= 0.22 * cw) ctx.quadraticCurveTo(mx - 0.11 * cw, lip + (0.18 + 0.2 * rq()) * th, Math.max(m0 + 0.1 * cw, mx - 0.22 * cw), lip);
        ctx.quadraticCurveTo(m0 + 0.01 * cw, lip + 0.1 * th, m0, yf + 0.3 * th);
        ctx.quadraticCurveTo(m0 - 0.02 * cw, yb, m0 + 0.12 * cw, yb); ctx.closePath();
      }
      shelf();
      var mg = ctx.createLinearGradient(0, yb, 0, lip + 0.3 * th); mg.addColorStop(0, T.snow); mg.addColorStop(0.55, T.snow); mg.addColorStop(1, T.under);
      ctx.fillStyle = mg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(m0 + 0.14 * cw, yb + 0.12 * th); ctx.lineTo(m1 - 0.14 * cw, yb + 0.12 * th);
      ctx.lineWidth = Math.max(1, 0.012 * cw); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      // soft blue contact shadows under the globes
      row.pods.forEach(function (px) { ell(ctx, px, row.y, 0.34 * cw, Math.max(1.5, 0.024 * cw), 0); ctx.fillStyle = rgba(T.deep, 0.28); ctx.fill(); });
      // icicles: longer ones in the gaps between the globes, short ones near the ends
      var pods = row.pods.slice().sort(function (a, b) { return a - b; }), spots = [];
      for (var pi = 0; pi + 1 < pods.length; pi++) spots.push([(pods[pi] + pods[pi + 1]) / 2, 1.5]);
      if (pods.length) { spots.push([pods[0] - 0.56 * cw, 1.1]); spots.push([pods[pods.length - 1] + 0.56 * cw, 1.1]); }
      else spots.push([(m0 + m1) / 2, 1.2]);
      pods.forEach(function (px, k) { if (k % 2 === 0) spots.push([px + (rq() - 0.5) * 0.4 * cw, 0.6]); });
      spots.slice(0, 6).concat(spots.length < 3 ? [[m0 + 0.3 * cw, 0.8], [m1 - 0.3 * cw, 0.8]] : []).forEach(function (sp) {
        if (sp[0] < m0 + 0.12 * cw || sp[0] > m1 - 0.12 * cw) return;
        var L = R.drip * sp[1] * (0.75 + 0.25 * rq()), wd = 0.05 * cw * (0.85 + 0.3 * rq());
        icicle(ctx, sp[0], lip + 0.15 * th, wd, L, T, lw);
        if (sp[1] > 1.2) icicle(ctx, sp[0] + 0.07 * cw, lip + 0.12 * th, wd * 0.7, L * 0.55, T, lw);
      });
    });
    // ---- 5. a soft snow bank at the foot, little snow mounds, two tiny pines beyond the wall
    var sx0 = wx0 - 0.45 * cw, sx1 = wx1 + 0.45 * cw, sh = 0.1 * cw;
    ctx.beginPath(); ctx.moveTo(sx0, wbot + 2);
    ctx.quadraticCurveTo(sx0 + 0.25 * cw, wbot - sh, sx0 + 0.6 * cw, wbot - sh * 0.8);
    for (var s2 = sx0 + 0.6 * cw; s2 < sx1 - 0.6 * cw; s2 += 0.5 * cw) ctx.quadraticCurveTo(s2 + 0.25 * cw, wbot - sh * (0.8 + 0.5 * q()), Math.min(sx1 - 0.6 * cw, s2 + 0.5 * cw), wbot - sh * 0.8);
    ctx.quadraticCurveTo(sx1 - 0.25 * cw, wbot - sh, sx1, wbot + 2); ctx.closePath();
    var sgd = ctx.createLinearGradient(0, wbot - sh, 0, wbot + 2); sgd.addColorStop(0, T.snow); sgd.addColorStop(1, T.snowShade);
    ctx.fillStyle = sgd; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = T.line; ctx.stroke();
    snowPine(ctx, sx0 + 0.18 * cw, wbot - 0.03 * cw, 0.42 * cw, T, lw);
    snowPine(ctx, sx1 - 0.2 * cw, wbot - 0.03 * cw, 0.34 * cw, T, lw);
    [[sx0 + 0.5 * cw, 0.12], [sx1 - 0.55 * cw, 0.1]].forEach(function (m) {
      ctx.beginPath(); ctx.ellipse(m[0], wbot - 0.02 * cw, m[1] * cw * 1.6, m[1] * cw, 0, Math.PI, 0); ctx.fillStyle = T.snow; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.5 * lw); ctx.strokeStyle = T.line; ctx.stroke();
    });
    // ---- 6. the snow cornice on top: soft lumps, a lumpy front lip with a few icicles, two tiny pines, maybe a flag
    var cx0 = wx0 - 0.22 * cw, cx1 = wx1 + 0.22 * cw, ctop = wtop - 0.42 * R.crestH;
    for (var k2 = 0; k2 < 3; k2++) {
      var ic = 0.35 * cw;
      icicle(ctx, wx0 + (0.18 + 0.32 * k2) * cw, wtop + 0.12 * cw, 0.045 * cw, ic * (0.7 + 0.3 * q()), T, lw);
      icicle(ctx, wx1 - (0.2 + 0.3 * k2) * cw, wtop + 0.12 * cw, 0.045 * cw, ic * (0.6 + 0.3 * q()), T, lw);
    }
    var nc = Math.max(4, Math.round((cx1 - cx0) / (0.42 * cw)));
    var lumps = [];
    for (i = 0; i < nc; i++) lumps.push([cx0 + (cx1 - cx0) * (i + 0.5) / nc + (q() - 0.5) * 0.1 * cw, (0.22 + 0.08 * q()) * cw]);
    for (var pass = 0; pass < 2; pass++) lumps.forEach(function (L, j) {
      var cyy = pass ? wtop + 0.02 * cw : ctop + 0.1 * cw + 0.12 * cw * ((j % 2) ? 1 : 0);
      blobPath(ctx, L[0] + (pass ? 0.21 * cw : 0), cyy, L[1] * 1.45, L[1] * (pass ? 0.6 : 0.72), q, 10, 0.08);
      var cg = ctx.createLinearGradient(0, cyy - L[1], 0, cyy + 0.7 * L[1]); cg.addColorStop(0, T.snow); cg.addColorStop(0.5, T.snow); cg.addColorStop(1, T.under);
      ctx.fillStyle = cg; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.8 * lw); ctx.strokeStyle = T.line; ctx.stroke();
      if (!pass) { ell(ctx, L[0] - 0.35 * L[1], cyy - 0.45 * L[1], 0.4 * L[1], 0.14 * L[1], -0.3); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill(); }
    });
    snowPine(ctx, cx0 + 0.35 * cw, ctop + 0.02 * cw, 0.5 * cw, T, lw);
    snowPine(ctx, cx1 - 0.3 * cw, ctop + 0.06 * cw, 0.4 * cw, T, lw);
    if (T.flag) {
      var fx = cx0 + (cx1 - cx0) * 0.62, fy = ctop + 0.05 * cw;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 0.5 * cw); ctx.lineWidth = Math.max(1.4, 0.025 * cw); ctx.strokeStyle = '#8A7A6A'; ctx.stroke();
      poly(ctx, [[fx, fy - 0.5 * cw], [fx + 0.26 * cw, fy - 0.42 * cw], [fx, fy - 0.33 * cw]]); ctx.fillStyle = T.flags[0]; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = T.line; ctx.stroke();
    }
  }
  // live glints twinkling on the snow (sunny / rainbow bright, breezy a few, rain none)
  function glintSpots(R, T) {
    var q = rng(T.seed * 97 + 5), out = [], n = T.mood === 2 ? 0 : T.mood === 1 ? 4 : 8;
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1), x0 = PL.x0, x1 = PR.x1;
    for (var i = 0; i < n; i++) {
      var onLedge = R.rows.length && i % 2, row = onLedge ? R.rows[i % R.rows.length] : null;
      out.push({ x: row ? row.e0 + (row.e1 - row.e0) * q() : x0 + (x1 - x0) * q(), y: row ? row.y - R.back + 0.05 * R.cw : R.wallTop - (0.15 + 0.35 * q()) * R.crestH, ph: q() * 6.28, r: (0.03 + 0.02 * q()) * R.cw });
    }
    return out;
  }
  function siteBounds(R) {
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var x0 = Math.min(R.x - 0.6 * R.pad, PL.x0 - 0.65 * R.cw), x1 = Math.max(R.x + R.w + 0.6 * R.pad, PR.x1 + 0.65 * R.cw);
    R.rows.forEach(function (r) { x0 = Math.min(x0, r.e0); x1 = Math.max(x1, r.e1); });
    var top = R.crestTop - 0.1 * R.cw - 12;
    var bx = Math.floor(x0 - 12), by = Math.floor(top);
    var bot = R.ground + 10;
    R.rows.forEach(function (r) { bot = Math.max(bot, r.y + R.front + R.th + 1.6 * R.drip + 0.3 * R.cw + 4); });
    return { x: bx, y: by, w: Math.ceil(x1 + 12 - bx), h: Math.ceil(bot - by) };
  }
  function paintSiteAt(c, R, T, night) {
    var Bd = siteBounds(R);
    c.save(); c.translate(-Bd.x, -Bd.y); paintSite(c, R, T); c.restore();
    if (night) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(200,218,228,0.22)'; c.fillRect(0, 0, Bd.w, Bd.h); c.restore(); }
  }
  function siteBitmap(ctx, R, T, night, key) {
    var dpr = Math.min(2, Math.max(1, Math.round(ctxScale(ctx) * 2) / 2)), k = key + (night ? '|n' : '|d');
    for (var i = 0; i < tcache.length; i++) if (tcache[i].key === k && tcache[i].dpr === dpr) return tcache[i];
    var Bd = siteBounds(R), cv = makeCanvas(Math.ceil(Bd.w * dpr), Math.ceil(Bd.h * dpr));
    if (!cv) return null;
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintSiteAt(c, R, T, night);
    var e = { key: k, dpr: dpr, cv: cv, B: Bd };
    tcache.unshift(e); if (tcache.length > TCACHE_MAX) tcache.length = TCACHE_MAX;
    return e;
  }
  // the globes' bottom line of a row = the ledge top (flat)
  function vineY(row) { return row ? num(row.y, 0) : 0; }
  function railY(row) { return row ? num(row.y, 0) : 0; }
  function drawPad(ctx, x, y, w, opt) {   // a soft blue contact shadow in the snow under a globe
    opt = opt || {};
    x = num(x, 0); y = num(y, 0); w = Math.max(8, num(w, 120));
    var lt = clamp(num(opt.light, 0), 0, 1);
    ctx.save();
    if (lt > 0.01) {
      var g = ctx.createRadialGradient(x, y, 0.05 * w, x, y, 0.55 * w);
      g.addColorStop(0, rgba(GOLDGLOW, 0.45 * lt)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ell(ctx, x, y, 0.55 * w, 0.1 * w, 0); ctx.fill();
    }
    ell(ctx, x, y, 0.36 * w, Math.max(1.5, 0.025 * w), 0); ctx.fillStyle = 'rgba(70,100,130,0.22)'; ctx.fill();
    ctx.restore();
  }
  var glintCache = { key: null, items: null };
  function drawTree(ctx, rect, tree, opt) {
    opt = opt || {}; rect = rect || {};
    var mood = clamp(num(opt.mood != null ? opt.mood : opt.season, 0) | 0, 0, 3);
    var R = siteGeom(rect), T = siteCols(tree, mood);
    var light = clamp(num(opt.light, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1), t = num(opt.t, 0);
    var key = ['s', T.ice, T.slab, T.flag, T.kind, T.seed, mood, Math.round(R.x), Math.round(R.y), Math.round(R.w), Math.round(R.h),
      Math.round(R.pad), Math.round(R.roofH), Math.round(R.cw), R.rows.map(function (r) { return [Math.round(r.y), Math.round(r.x0), Math.round(r.x1)].concat(r.pods.map(Math.round)).join(','); }).join(';')].join('|');
    ctx.save();
    var Bd = siteBounds(R);
    var day = night < 0.999 && opt.cache !== false ? siteBitmap(ctx, R, T, false, key) : null;
    var nt = night > 0.001 && opt.cache !== false ? siteBitmap(ctx, R, T, true, key) : null;
    if (night < 0.999) { if (day) ctx.drawImage(day.cv, Bd.x, Bd.y, Bd.w, Bd.h); else paintSite(ctx, R, T); }
    if (night > 0.001) {
      if (nt) { ctx.globalAlpha *= night; ctx.drawImage(nt.cv, Bd.x, Bd.y, Bd.w, Bd.h); ctx.globalAlpha /= night; }
      else if (night >= 0.999 || !day) {
        if (night >= 0.999) paintSite(ctx, R, T);
        ctx.fillStyle = rgba('#C8DAE4', 0.15 * night); ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
      }
    }
    // live: glints twinkling on the snow
    var gk = key + '|g';
    if (glintCache.key !== gk) { glintCache.key = gk; glintCache.items = glintSpots(R, T); }
    var G = glintCache.items;
    for (var i = 0; i < G.length; i++) {
      var a = Math.max(0, Math.sin(t * (1.4 + 0.25 * (i % 4)) + G[i].ph));
      if (a < 0.05) continue;
      sparkle4(ctx, G[i].x, G[i].y, G[i].r * (0.5 + 0.5 * a), 0); ctx.fillStyle = rgba(LIGHTS[i % LIGHTS.length], 0.95 * a); ctx.fill();
    }
    if (light > 0.01) {   // cheer: a warm sun-gold glow over the wall
      var g = ctx.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.3, 0, R.x + R.w / 2, R.y + R.h * 0.3, Math.max(R.w, R.h) * 0.8);
      g.addColorStop(0, rgba('#FFF4CC', 0.3 * light)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
    }
    ctx.restore();
  }

  // ================================================================ the cheer bunting: knitted flags + snowflakes on a yarn
  function drawGarland(ctx, x0, y0, x1, y1, t) {
    x0 = num(x0, 0); y0 = num(y0, 0); x1 = num(x1, x0 + 100); y1 = num(y1, y0); t = num(t, 0);
    var len = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), sag = Math.min(len * (0.035 + 0.005 * Math.sin(t * 1.4)), 22);
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag * 2;
    var fs = clamp(len / 16, 9, 26), n = Math.max(3, Math.floor(len / (fs * 1.1)));
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineWidth = Math.max(2.4, fs * 0.2); ctx.strokeStyle = YARN.dark; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, fs * 0.1); ctx.strokeStyle = YARN.base; ctx.stroke();
    var lw = Math.max(0.8, fs * 0.07);
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, a = 1 - u;
      var px = a * a * x0 + 2 * a * u * mx + u * u * x1, py = a * a * y0 + 2 * a * u * my + u * u * y1;
      var sw = Math.sin(t * 2.6 + i * 0.9) * 0.18, bob = Math.sin(t * 2 + i * 1.3) * fs * 0.08;
      ctx.save(); ctx.translate(px, py + bob); ctx.rotate(sw);
      if (i % 2 === 0) {   // a little knitted pennant
        var fc = FLAGS[(i / 2) % FLAGS.length], fw = fs * 0.5, fh = fs * 1.05;
        ctx.beginPath(); roundPoly(ctx, [[-fw, 0], [fw, 0], [0, fh]], fs * 0.08); ctx.fillStyle = fc; ctx.fill();
        ctx.save(); ctx.beginPath(); roundPoly(ctx, [[-fw, 0], [fw, 0], [0, fh]], fs * 0.08); ctx.clip();
        var stc = mix(fc, INKC, 0.2);
        for (var r2 = 0; r2 < 3; r2++) knitRow(ctx, -fw, fw, fs * (0.18 + 0.26 * r2), fs * 0.2, stc, Math.max(0.6, fs * 0.04));
        ctx.restore();
        ctx.beginPath(); roundPoly(ctx, [[-fw, 0], [fw, 0], [0, fh]], fs * 0.08); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
      } else {   // a snowflake
        ctx.translate(0, fs * 0.42); ctx.rotate(t * 0.6 + i);
        flakeStar(ctx, fs * 0.36, '#FFFFFF', INKC, Math.max(0.8, fs * 0.06));
      }
      ctx.restore();
    }
    ctx.restore();
  }

  YG.GlobeArt = {
    YELLOW_LINE: YELLOW_LINE, INK_LINE: INKC, NAVY: NAVY, COCOA: COCOA, SEAINK: SEAINK, FOREST: FOREST, INKC: INKC,
    COLORS: COLORS, SHAPES: SHAPES, THINGS: THINGS, OLD_THINGS: OLD_THINGS, GLOBE: GLOBE, BASE: BASE, ICE: ICE, SNOW_C: SNOWC, CREAM: CREAM,
    PETAL: PET, DISC: DISC, CUP: CUP, FLOWER: FLOWER, CLAM: CLAM, CARD: CARD, HULL: HULL, PORT: PORT, STONE: STONE, GEODE: GEODE, UNDER: UNDER,
    AMBER: AMBER, GOLDGLOW: GOLDGLOW, HINT: HINT, HINTRIM: HINTRIM, CRYSTAL: CRYSTAL, FERN: FERN, STICK: STICK, SPROUT_STAR: SPROUT_STAR, PADGLOW: PADGLOW, LIGHTS: LIGHTS,
    ICES: ICES, BARKS: BARKS, ROCKS: ROCKS, GINGERS: GINGERS, STEELS: STEELS, LEDGE: LEDGE, WAFER: WAFER, BRANCH: BRANCH, SAND: SAND, EARTH: EARTH,
    PINES: PINES, CREST: CREST, CREST_DARK: CREST_DARK, BLOSSOM: BLOSSOM, WALLS: WALLS, LIANA: LIANA, YARN: YARN,
    KINDS: KINDS, FLAGS: FLAGS, BUNTING: BUNTING, CABLE: CABLE, MOSS: MOSS, GOLD: GOLD, INK: INK, STEM: STEM, WOOD: WOOD, SNOW: SNOW,
    DOT_LAYOUTS: DOTS, MOODS: MOODS, SEASONS: MOODS, FACE_OPEN: FACE_OPEN, FACE_FULL: FACE_FULL, FACE_SPAN: FACE_SPAN, DISC_OPEN: DISC_OPEN,
    DROOP_MAX: DROOP_MAX, DROOP_SHRINK: DROOP_SHRINK, DISC_BIG: DISC_BIG, FACE_BIG: FACE_BIG, FACE_BOX: FACE_BOX, FROST_SOFT: FROST_SOFT,
    NFLAKES: NFLAKES, isBigFace: isBigFace, LID_MAX: 0, CAMERA: 0,
    drawLeaf: drawLeaf, drawGlobe: drawLeaf, drawFlower: drawLeaf, drawBud: drawLeaf, drawClam: drawLeaf, drawCard: drawLeaf, drawPod: drawLeaf, drawStone: drawLeaf, drawFace: drawFace,
    drawTree: drawTree, drawIceWall: drawTree, drawJungleTree: drawTree, drawReef: drawTree, drawShop: drawTree, drawStation: drawTree, drawSite: drawTree,
    drawThing: drawThing, drawButterfly: drawFlutter, drawSnowflake: drawFlutter, drawPearl: drawFlutter, drawBubble: drawFlutter, drawSweet: drawFlutter,
    drawSparkle: drawFlutter, drawDragonfly: drawFlutter,
    drawGarland: drawGarland, drawStreamer: drawGarland, drawBunting: drawGarland, drawStar: drawStar,
    drawFiddlehead: drawFiddlehead, drawCrystal: drawFiddlehead, drawAnemone: drawFiddlehead, drawLollipop: drawFiddlehead, drawFern: drawFern, drawSprout: drawFern, drawPad: drawPad,
    drawShape: drawShapeSolid, traceShape: traceShape,
    geometry: geometry, lidTop: lidTop, flowerTop: lidTop, globeTop: lidTop, vineY: vineY, ledgeY: vineY, shelfY: vineY, branchY: vineY, railY: railY,
    clearCache: function () { cache = {}; cacheN = 0; tcache = []; glintCache = { key: null, items: null }; },
    _contrast: contrast, _saturation: saturation, _chroma: chroma, _lum: lum, _faceSig: faceSig, _mix: mix,
    _site: function (rect, tree, mood) { var R = siteGeom(rect || {}); return { R: R, T: siteCols(tree, mood), bounds: siteBounds(R) }; },
    _pillarInner: function (rect) {   // innermost x of the wall's corner columns (tests: never under a globe)
      var R = siteGeom(rect || {});
      return { left: pillarSpec(R, -1).inner, right: pillarSpec(R, 1).inner, pad: R.pad, x: R.x, w: R.w };
    },
    // tests: the frost edge (dome-centred y) and the visible flakes [{x, y, r}] (dome-centred) of a w-wide globe
    _frostEdge: function (w, open) { return frostEdge(R_K * Math.max(1, num(w, 120)), clamp(num(open, 0), 0, 1.15)); },
    _driftTop: function (w, open) { var R = R_K * Math.max(1, num(w, 120)); return R - driftH(R, clamp(num(open, 0), 0, 1.15)); },
    _flakes: function (w, open, t, seed) { var out = []; eachFlake(R_K * Math.max(1, num(w, 120)), clamp(num(open, 0), 0, 1.15), num(t, 0), num(seed, 0), function (x, y, r) { out.push({ x: x, y: y, r: r }); }); return out; },
    _cacheSize: function () { return cacheN + tcache.length; }
  };
})(typeof window !== 'undefined' ? (window.YG = window.YG || {}) : (globalThis.YG = globalThis.YG || {}));
