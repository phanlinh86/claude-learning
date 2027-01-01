// FD.DoorArt — code-drawn BARN HATCHES for Toto's Barn Doors (character artist B): a cream-white painted window frame with a
// peaked drip cap and two soft-red swing doors (cream X-braces, brass knobs, a little latch bar) standing on the sill of a big red
// barn wall; open = the doors swing outward (foreshortened, the paler plank back shows past 90°) and show a cosy hay nook with a
// lamp glow and the picture. Also the BARN WALL (planks, one cream sill per row with a daisy flower box, a shingle roof band with a
// round hay-loft vent and a little rooster vane), growing sunflowers (drawFern), butterflies in the pair colour (drawButterfly),
// colour things (tractor, bucket, boot, ball, kite, watering can), a gingham bunting and the star.
// Contract: docs/DESIGN.md §1, §1.1, §3, §5. Classic script; safe to require() in node: document / canvases are only touched
// lazily inside draw calls (no canvas → everything is painted directly, uncached).
//
// Everything is drawn CENTRED at (0,0) in the current transform unless stated:
//   drawLeaf(ctx, w, h, face, open, opt)   (aliases drawHatch, drawDoor, drawGlobe, drawFlower, drawBud, drawCard, drawClam,
//                                          drawPod, drawStone) a barn hatch in its w × h box, its BOTTOM at y = +h/2 (it stands on
//                                          the sill). DESIGN §1: frame 0.86·w × 0.84·h (r 0.08·w) + a drip cap on top; two doors
//                                          (half the opening each) hinged at x = ±0.38·w. open 0 = shut (latch bar across,
//                                          identical for every face), the doors swing OUTWARD by θ = open · 115° (visible width
//                                          = half·|cos θ|, a little perspective: the free edge grows taller as it comes toward us;
//                                          past 90° the pale plank back shows and the door lies beside the frame: at open 1.12 it
//                                          reaches 0.62·w from the centre, i.e. ≤ 0.12·w past the box — inside the ≥ 18 px gap).
//                                          The latch lifts over open 0 → 0.15. The face fades in from FACE_OPEN 0.35 (alpha
//                                          (open − 0.35)/0.35) in the hay nook (#FFF6DE → #F3DFAE, straw, lamp glow).
//   drawFace(ctx, w, h, face, opt)          the face alone on a cream wooden tile (Talk time, title); opt.plain → no tile
//   drawTree(ctx, rect, tree, opt)          (aliases drawBarn, drawBarnWall, drawIceWall, drawJungleTree, drawReef, drawShop,
//                                          drawStation, drawSite) NOT centred: the BARN WALL in rect = layout.grid.building {x, y,
//                                          w, h, roofH, pad, rows:[{y (= hatch bottoms = sill top), x0, x1, pods?:[x…]}], cw?,
//                                          pods?}: vertical red planks, cream corner trim, one cream sill per row with its flat TOP
//                                          at row.y and a daisy flower box under it, a shingle roof band (roofH) above rect.y with
//                                          a round hay-loft vent and a tiny rooster vane, a stone footing + grass at the foot.
//                                          No text.
//   drawFiddlehead(ctx, size, colour, b, t) (aliases drawSunflower, drawCrystal, drawAnemone, drawLollipop) a sunflower growing
//                                          from the sill: base (0,0) = the sill top, grows UP; b 0..1.2 (stalk, leaves, bud, then
//                                          the gold head opens; b > 1 pops); the brown centre has a tiny ring in the pair colour
//   drawFern(ctx, x, y, size, b, mood, colour, t)  (alias drawSprout) = drawFiddlehead at (x, y)
//   drawPad(ctx, x, y, w, opt)              a soft warm contact shadow on the sill under a hatch of width w (opt.light)
//   drawThing(ctx, obj, colorKey, size)     tractor | bucket | boot | ball | kite | can (watering can) (+ the old mitten, hat, sled,
//                                          butterfly, bird, umbrella, boat, fish, shell, starfish, balloon, flower, cup as
//                                          fallbacks), fits size × size, ink outline #3A3340
//   drawButterfly(ctx, colorKey, size, ph)  (aliases drawFlutter, drawSnowflake, drawPearl, drawBubble, drawSweet, drawSparkle,
//                                          drawDragonfly) a butterfly, wings in the pair colour (+ light tint), ink outline, dark
//                                          body; ph = the renderer's flap clock (wing beat ≈ |cos(ph/2)|)
//   drawGarland(ctx, x0, y0, x1, y1, t)     absolute coords; a twine bunting of little gingham flags + daisies, swaying with t
//   drawStar(ctx, size, text, opt)          as Gigi
//   geometry(w, h)                          the hatch's parts in local coords: {frame, opening, doors, face, straw, fern…}
//   lidTop(w, h, open)                      (aliases flowerTop, globeTop, hatchTop) the y of the drip-cap peak (constant)
//   vineY(row, x, t, i, sway)               (aliases sillY, ledgeY, shelfY, branchY) the hatch bottoms of the row = sill top = row.y
//   railY(row, cw)                          the sill top = row.y
//
// drawLeaf opt: { light 0..1 (match: warm gold halo + sparkles + a warm wash in the nook + a gold rim), glow 0..1 (hint: soft mint
//   halo + mint rim round the frame), droop 0..1 (mismatch: the doors sag ≤ 0.25 of open back toward shut, a cool grey tint
//   ≤ 0.15 over the nook, the picture shrinks ≤ 6 %), grow 0..1.2 (pop-up scale about the bottom centre; default 1 — leave it unset
//   when the renderer scales itself), bloom 0..1.2 (the sunflower, unless noFern), squash 0..1 (anchored at the bottom), bounce px
//   (the picture hops), wiggle rad (the whole hatch shivers about its bottom centre), sprite(name, x, y, size), night 0..1 (a cool
//   veil), mood/season 0..3 (sunny = a glint on the knobs, breezy, rain = raindrops on the doors + a cooler nook, rainbow = a pastel
//   glint), fern (sunflower ring colour), noFern, t (s: sparkles, lamp flicker), seed, alpha, lift 0..1 (the contact shadow shrinks),
//   shadow:false }. axis / fdir are ignored.
// face: { kind:'color'|'shape'|'dots'|'number'|'letter'|'text'|'animal'|'home'|'food'|'parity', value, color?, obj?, shape?,
//         sprite?, text?, n?, scale?, parity?:'odd'|'even' (a blue / orange ring round the picture in the nook) }
// drawTree tree: the world's w.building. bark / frame / rock / ice (+Dark) only TINT the barn red (8 %); ledge / rail / moss tint
//   the sills a touch; flag → one soft pennant on the roof; kind 'planks' (narrow boards) | 'boards' (board-and-batten) | 'wide'
//   (wide boards) (old kinds blocks / glacier / igloo / kapok / fig / palm / quarry / mesa / cliff … map to these). opt: { mood /
//   season 0..3, light 0..1 (cheer glow), night 0..1 (cool veil), t (glints) }.
// Bitmaps cached per (key, size bucket of 2 px, device scale): face contents, the hay nook, the frame, the whole shut hatch (per
// mood) and walls (≤ 4). The swinging doors, the latch, halos and sparkles are drawn live.
(function (FD) {
  'use strict';

  // ================================================================ palette & colour helpers
  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var INKC = '#3A3340';   // outlines: warm deep ink (never pure black), DESIGN §3
  var FOREST = INKC, SEAINK = INKC, COCOA = INKC, NAVY = INKC;   // old names
  // the hatch (DESIGN §1): cream frame, soft barn-red doors (duller / browner than answer red), cream braces, brass knobs
  var HATCH = { frame: '#F6EEDC', frameShade: '#DCCFB4', frameLight: '#FFFBF2', door: '#C8574A', doorShade: '#A9463C', doorLight: '#DC7466',
    back: '#E8B8A8', backShade: '#D29C8C', backLight: '#F2CDBF', brace: '#F6EEDC', braceShade: '#DCCFB4',
    brass: '#E2B45A', brassDark: '#A47A2C', brassLight: '#F7DE9E', line: INKC };
  // the hay nook inside
  var NOOK = { in0: '#FFF6DE', in1: '#F3DFAE', lamp: '#FFF2C0', plank: '#E6CF9C', straw: '#E9C978', strawDark: '#C49A46', strawLight: '#F7E4A4',
    lit: '#FFF3D2', shadow: '#8C5A3C', cool: '#9FAFBC' };
  // the barn wall (DESIGN §1, §3)
  var BARN = { red: '#C25A4C', plank: '#A34A3F', light: '#D4715F', sill: '#F3EAD6', sillShade: '#DCCFB4', under: '#8C5A44',
    roof: '#6E5A52', roofDark: '#56463F', roofLight: '#857069', fascia: '#F6EEDC', box: '#A9775A', boxDark: '#85583F', boxLight: '#C08E70',
    trim: '#F6EEDC', trimShade: '#DCCFB4', stone: '#BBAE9E', stoneDark: '#968A7A', stoneLight: '#D3C8B8' };
  var LEAFC = { base: '#8FB573', dark: '#5E8A4A', light: '#B9D49C' };   // sage leaves / stalks / grass (never answer green)
  var DAISY = { petal: '#FFFDF6', centre: '#EFCF72', line: '#B8A88E' };   // the flower-box daisies (white / cream, no answer colour)
  var SUN = { petal: '#F6C445', petalShade: '#DDA32E', petalLight: '#FBDC86', centre: '#8A5A3A', centreDark: '#5E3A24', centreLight: '#A8764E' };
  var CREAM = '#FFF4E2';
  // old names (tests / shared code): the "card" outside = the hatch doors, its inside / panel = the hay nook
  var GLOBE = { frost: HATCH.door, in0: NOOK.in0, in1: NOOK.in1, rim: HATCH.frameShade, line: INKC, shine: '#FFFFFF' };
  var BASE = { wood: HATCH.frame, shade: HATCH.frameShade, light: HATCH.frameLight, band: HATCH.brace, line: INKC };
  var FLOWER = { base: HATCH.door, rib: HATCH.doorShade, shade: HATCH.doorShade, light: HATCH.doorLight, line: INKC, deep: HATCH.doorShade, tip: HATCH.doorLight,
    inner: NOOK.in0, disc: NOOK.in0, wood: HATCH.frame, band: HATCH.brace, icing: HATCH.frame, paper: NOOK.in0, mint: '#DDF8F4', trim: HATCH.frame };
  var CLAM = FLOWER, CARD = FLOWER, HULL = FLOWER, STONE = FLOWER;
  var PET = FLOWER, CUP = BASE;
  var PORT = { fill: NOOK.in0, fill2: NOOK.in1, rim: HATCH.frameShade, line: HATCH.frameShade, deep: NOOK.strawDark, hi: '#FFFFFF', lit: NOOK.lit };
  var DISC = PORT, GEODE = PORT, UNDER = PORT;
  var GOLDGLOW = '#FFE08A', AMBER = GOLDGLOW, HINT = '#EEF7E2', HINTRIM = '#79B86E';
  var FERN = SUN, CRYSTAL = SUN, STICK = SUN;
  var SPROUT_STAR = { base: '#FFE08A', dark: '#C98F1C', light: '#FFF3C4' };
  var STEM = { base: LEAFC.base, dark: LEAFC.dark };
  var GOLD = AMBER;
  var INK = { ink: INKC, soft: '#E6D9C2' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  var THINGS = ['tractor', 'bucket', 'boot', 'ball', 'kite', 'can'];
  var OLD_THINGS = ['mitten', 'hat', 'sled', 'butterfly', 'bird', 'umbrella', 'boat', 'fish', 'shell', 'starfish', 'balloon', 'flower', 'cup'];
  var DOT_COLORS = ['red', 'blue', 'purple', 'orange', 'red'];   // count dots by n (never yellow / green / pink on the warm nook)
  // barn reds keyed by the wall kind [base, plank line]; the wall never goes louder than these
  var BARNS = { planks: ['#C25A4C', '#A34A3F'], boards: ['#BE5C4E', '#9F4A40'], wide: ['#C4584A', '#A4473D'] };
  var ICES = BARNS, BARKS = BARNS, ROCKS = BARNS, GINGERS = BARNS, STEELS = BARNS;   // old names
  var LEDGE = { base: BARN.sill, top: BARN.sill, dark: BARN.under, under: BARN.under, box: BARN.box };
  var WAFER = LEDGE, BRANCH = LEDGE, SILL = LEDGE;
  var SAND = { base: '#C9B08A', dark: '#A68E6A', light: '#DCC8A6' };
  var EARTH = { base: BARN.stone, dark: BARN.stoneDark, light: BARN.stoneLight };   // the stone footing
  var PINES = [LEAFC.base, LEAFC.dark, LEAFC.light], PINE_DARK = LEAFC.dark;   // old names: the grass / leaves
  var CREST = PINES, CREST_DARK = [PINE_DARK, PINE_DARK, PINE_DARK];
  // gingham flags (muted cream / sage / butter / rose / sky, far calmer than the answers) for the bunting and the roof pennant
  var FLAGS = ['#F4E6C8', '#C9DDB4', '#F3E2A6', '#EBCFC6', '#D3E2E6'];
  var BLOSSOM = FLAGS, BUNTING = FLAGS;
  var KINDS = ['planks', 'boards', 'wide'];
  var KIND_ALIAS = { blocks: 'planks', glacier: 'boards', igloo: 'wide', kapok: 'planks', fig: 'boards', palm: 'wide', block: 'planks', stack: 'boards',
    spire: 'wide', mesa: 'planks', quarry: 'boards', cliff: 'wide', lattice: 'planks', modules: 'boards', mast: 'wide', barn: 'planks', shed: 'boards' };
  // weathers for the wall [tint, amount]: sunny warm-bright, breezy a touch cooler, rain greyer (never dark), rainbow fresh
  var MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  var MOOD_TINT = [['#FFF1D6', 0.06], ['#D9E0E4', 0.06], ['#8E9AA3', 0.16], ['#FFF6EA', 0.07]];
  var WALLS = [['#E8F6E8', '#8FD0F0'], ['#EEF5E4', '#A6D8EE'], ['#D9E2DA', '#A3B8C2'], ['#F4F6E2', '#A2D8F2']];   // sky per mood (DESIGN §6)
  var TWINE = { base: '#C9A878', dark: '#8C6E4A' };   // the bunting's twine
  var YARN = TWINE, CABLE = TWINE, LIANA = TWINE;
  var WOOD = { base: BARN.box, dark: BARN.boxDark, rope: TWINE.base, ropeDark: TWINE.dark };
  var PADGLOW = '#E9D6B4';
  var LIGHTS = ['#FFFFFF', '#FFF6D8', '#FFF0C8'];   // glints on the sills / roof
  var MOSS = BARN.sill, SNOW = ['#FFFFFF', '#F3EAD6'];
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
  // outline colour / width factor: every thing, shape and dot gets the warm ink outline (DESIGN §3); yellow a touch thicker
  var YELLOW_LINE = INKC;
  function lineCol(c) { return INKC; }
  function lineK(c) { return c.base === PALETTE.yellow[0] ? 1.15 : 1; }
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


  // ---- the farm colour things (DESIGN §5): tractor, bucket, boot, ball, kite, watering can — the colour is the only cue; every
  // one chunky, ink-outlined, readable at ≈ 60 px. Neutral parts (tyres, cab glass, metal) stay grey / pale so the answer colour
  // is by far the biggest area.
  var TYRE = '#4B4552', TYRE_L = '#6A6372', METAL = '#9A94A2', METAL_D = '#6E6878', GLASS = '#E4F1F2';
  function inkLine(ctx, s, k) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, (k || 0.045) * s); ctx.strokeStyle = INKC; ctx.stroke(); }
  function tyre(ctx, x, y, r, c, s) {   // a chunky tyre with tread knobs, a hub in the answer colour with a cream cap
    var n = Math.max(8, Math.round(r / s * 40));
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a0 = i / n * Math.PI * 2, a1 = (i + 0.5) / n * Math.PI * 2;
      ctx.lineTo(x + Math.cos(a0) * r * 1.06, y + Math.sin(a0) * r * 1.06); ctx.lineTo(x + Math.cos(a1) * r * 1.06, y + Math.sin(a1) * r * 1.06);
      ctx.lineTo(x + Math.cos(a1) * r * 0.97, y + Math.sin(a1) * r * 0.97); ctx.lineTo(x + Math.cos(a0 + Math.PI * 2 / n) * r * 0.97, y + Math.sin(a0 + Math.PI * 2 / n) * r * 0.97);
    }
    ctx.closePath(); ctx.fillStyle = TYRE; ctx.fill(); inkLine(ctx, s, 0.035);
    ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, Math.PI * 2); ctx.fillStyle = TYRE; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r * 0.74, Math.PI * 1.1, Math.PI * 1.6); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = TYRE_L; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.56, 0, Math.PI * 2); ctx.fillStyle = c.base; ctx.fill(); inkLine(ctx, s, 0.03);
    ctx.beginPath(); ctx.arc(x, y, r * 0.56, 0.2, 1.6); ctx.lineWidth = Math.max(1, 0.03 * s); ctx.strokeStyle = rgba(c.dark, 0.45); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.24, 0, Math.PI * 2); ctx.fillStyle = CREAM; ctx.fill(); ctx.lineWidth = Math.max(1, 0.022 * s); ctx.strokeStyle = INKC; ctx.stroke();
    for (var k = 0; k < 5; k++) { var a = k / 5 * Math.PI * 2 - 0.3; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, Math.max(0.8, 0.045 * r), 0, Math.PI * 2); ctx.fillStyle = rgba(c.dark, 0.8); ctx.fill(); }
    shine(ctx, x - 0.3 * r, y - 0.34 * r, 0.1 * r, 0.05 * r, -0.7, 0.75);
  }
  // a little farm tractor, side view facing right: big back wheel, small front wheel, a round cab and a rounded bonnet, a smoke
  // puff from the stack. Deliberately no brand look (no green + yellow, no deer, no stripes): body = answer colour, cream hubs.
  function thingTractor(ctx, c, s) {
    ctx.translate(0.01 * s, 0.0);
    // the exhaust stack + a soft puff
    rr(ctx, 0.2 * s, -0.34 * s, 0.055 * s, 0.3 * s, 0.02 * s); ctx.fillStyle = METAL; ctx.fill(); inkLine(ctx, s, 0.03);
    rr(ctx, 0.19 * s, -0.36 * s, 0.075 * s, 0.045 * s, 0.015 * s); ctx.fillStyle = METAL_D; ctx.fill(); inkLine(ctx, s, 0.025);
    ctx.beginPath(); ctx.arc(0.3 * s, -0.42 * s, 0.045 * s, 0, Math.PI * 2); ctx.arc(0.36 * s, -0.445 * s, 0.035 * s, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.015 * s); ctx.strokeStyle = rgba(INKC, 0.35); ctx.stroke();
    // the cab: a rounded box with a big window, the roof overhanging
    function cab() { ctx.beginPath(); roundPoly(ctx, [[-0.38 * s, -0.36 * s], [-0.02 * s, -0.36 * s], [0.02 * s, 0.1 * s], [-0.38 * s, 0.1 * s]], 0.06 * s); }
    cab(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); cab(); ctx.clip(); ctx.fillStyle = rgba(c.dark, 0.25); ctx.fillRect(-0.1 * s, -0.4 * s, 0.2 * s, 0.6 * s); ctx.restore();
    cab(); inkLine(ctx, s);
    ctx.beginPath(); roundPoly(ctx, [[-0.32 * s, -0.3 * s], [-0.07 * s, -0.3 * s], [-0.05 * s, -0.08 * s], [-0.32 * s, -0.08 * s]], 0.04 * s);
    ctx.fillStyle = GLASS; ctx.fill(); inkLine(ctx, s, 0.03);
    ctx.beginPath(); ctx.moveTo(-0.27 * s, -0.12 * s); ctx.lineTo(-0.17 * s, -0.27 * s); ctx.moveTo(-0.21 * s, -0.11 * s); ctx.lineTo(-0.13 * s, -0.22 * s);
    ctx.lineWidth = Math.max(1, 0.022 * s); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
    rr(ctx, -0.43 * s, -0.43 * s, 0.46 * s, 0.085 * s, 0.035 * s); ctx.fillStyle = c.shade; ctx.fill(); inkLine(ctx, s, 0.04);
    shine(ctx, -0.3 * s, -0.405 * s, 0.07 * s, 0.014 * s, 0, 0.7);
    // the bonnet: rounded nose to the right, a grille and a cream headlight
    function hood() {
      ctx.beginPath(); ctx.moveTo(-0.04 * s, -0.08 * s); ctx.lineTo(0.32 * s, -0.08 * s);
      ctx.quadraticCurveTo(0.45 * s, -0.08 * s, 0.45 * s, 0.04 * s); ctx.lineTo(0.45 * s, 0.13 * s);
      ctx.quadraticCurveTo(0.45 * s, 0.19 * s, 0.39 * s, 0.19 * s); ctx.lineTo(-0.04 * s, 0.19 * s); ctx.closePath();
    }
    hood(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); hood(); ctx.clip();
    ctx.fillStyle = rgba(c.light, 0.75); ctx.fillRect(-0.05 * s, -0.065 * s, 0.42 * s, 0.045 * s);
    ctx.fillStyle = rgba(c.dark, 0.28); ctx.fillRect(-0.05 * s, 0.12 * s, 0.52 * s, 0.08 * s);
    ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = rgba(c.dark, 0.7);
    [0.09, 0.15, 0.21].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x * s, -0.01 * s); ctx.lineTo(x * s, 0.1 * s); ctx.stroke(); });
    ctx.restore();
    hood(); inkLine(ctx, s);
    ctx.beginPath(); ctx.arc(0.42 * s, 0.0, 0.042 * s, 0, Math.PI * 2); ctx.fillStyle = CREAM; ctx.fill(); inkLine(ctx, s, 0.025);
    // the chassis bar between the wheels
    rr(ctx, -0.2 * s, 0.17 * s, 0.52 * s, 0.07 * s, 0.03 * s); ctx.fillStyle = METAL_D; ctx.fill(); inkLine(ctx, s, 0.03);
    // wheels: small front, big back (in front of the body), the back mudguard over the big wheel in the answer colour
    tyre(ctx, 0.3 * s, 0.29 * s, 0.14 * s, c, s);
    tyre(ctx, -0.2 * s, 0.18 * s, 0.26 * s, c, s);
    ctx.beginPath(); ctx.arc(-0.2 * s, 0.18 * s, 0.31 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.arc(-0.2 * s, 0.18 * s, 0.25 * s, Math.PI * 1.98, Math.PI * 1.02, true); ctx.closePath();
    ctx.fillStyle = c.base; ctx.fill(); inkLine(ctx, s, 0.04);
    ctx.beginPath(); ctx.arc(-0.2 * s, 0.18 * s, 0.285 * s, Math.PI * 1.15, Math.PI * 1.45); ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = rgba(c.light, 0.95); ctx.stroke();
  }
  // a farm pail: tapered, a rim band, a wire handle, a little milk inside
  function thingPail(ctx, c, s) {
    ctx.translate(0, 0.05 * s);
    ctx.beginPath(); ctx.moveTo(-0.33 * s, -0.19 * s); ctx.bezierCurveTo(-0.34 * s, -0.62 * s, 0.34 * s, -0.62 * s, 0.33 * s, -0.19 * s);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2.6, 0.065 * s); ctx.strokeStyle = INKC; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, 0.03 * s); ctx.strokeStyle = METAL; ctx.stroke();
    function pail() {
      ctx.beginPath(); ctx.moveTo(-0.37 * s, -0.2 * s); ctx.lineTo(0.37 * s, -0.2 * s);
      ctx.lineTo(0.28 * s, 0.36 * s); ctx.quadraticCurveTo(0.27 * s, 0.41 * s, 0.22 * s, 0.41 * s);
      ctx.lineTo(-0.22 * s, 0.41 * s); ctx.quadraticCurveTo(-0.27 * s, 0.41 * s, -0.28 * s, 0.36 * s); ctx.closePath();
    }
    pail(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); pail(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.26); ctx.fillRect(0.14 * s, -0.25 * s, 0.3 * s, 0.7 * s);
    ctx.fillStyle = rgba(c.light, 0.8); ctx.fillRect(-0.4 * s, 0.03 * s, 0.8 * s, 0.05 * s);
    ctx.fillStyle = rgba(c.dark, 0.3); ctx.fillRect(-0.4 * s, 0.25 * s, 0.8 * s, 0.045 * s);
    ctx.restore();
    pail(); inkLine(ctx, s);
    // rim + the milk surface
    ell(ctx, 0, -0.2 * s, 0.38 * s, 0.08 * s, 0); ctx.fillStyle = c.light; ctx.fill(); inkLine(ctx, s, 0.035);
    ell(ctx, 0, -0.195 * s, 0.31 * s, 0.05 * s, 0); ctx.fillStyle = '#FFFBF3'; ctx.fill(); ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = rgba(c.dark, 0.8); ctx.stroke();
    ell(ctx, -0.1 * s, -0.205 * s, 0.08 * s, 0.015 * s, 0); ctx.fillStyle = 'rgba(255,255,255,1)'; ctx.fill();
    [-1, 1].forEach(function (sd) { ctx.beginPath(); ctx.arc(sd * 0.34 * s, -0.17 * s, 0.035 * s, 0, Math.PI * 2); ctx.fillStyle = METAL; ctx.fill(); inkLine(ctx, s, 0.02); });
    shine(ctx, -0.22 * s, 0.05 * s, 0.025 * s, 0.11 * s, 0.12, 0.7);
  }
  // a rubber welly boot facing right: tall shaft, a round toe, a chunky darker sole with tread, a light top band and a pull tab
  function thingWelly(ctx, c, s) {
    ctx.translate(-0.05 * s, 0.0);
    function boot() {
      ctx.beginPath(); ctx.moveTo(-0.25 * s, -0.4 * s); ctx.lineTo(0.13 * s, -0.4 * s);
      ctx.lineTo(0.14 * s, 0.05 * s);
      ctx.bezierCurveTo(0.26 * s, 0.07 * s, 0.46 * s, 0.1 * s, 0.47 * s, 0.26 * s);
      ctx.quadraticCurveTo(0.48 * s, 0.34 * s, 0.4 * s, 0.34 * s);
      ctx.lineTo(-0.22 * s, 0.34 * s); ctx.quadraticCurveTo(-0.28 * s, 0.34 * s, -0.28 * s, 0.27 * s);
      ctx.closePath();
    }
    // the pull tab at the back of the top
    ctx.beginPath(); ctx.moveTo(-0.24 * s, -0.36 * s); ctx.quadraticCurveTo(-0.38 * s, -0.36 * s, -0.36 * s, -0.24 * s); ctx.quadraticCurveTo(-0.3 * s, -0.24 * s, -0.25 * s, -0.27 * s);
    ctx.lineWidth = Math.max(2.4, 0.07 * s); ctx.strokeStyle = INKC; ctx.stroke(); ctx.lineWidth = Math.max(1.2, 0.035 * s); ctx.strokeStyle = c.shade; ctx.stroke();
    boot(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); boot(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.26); ctx.fillRect(0.02 * s, -0.42 * s, 0.14 * s, 0.5 * s);
    ctx.beginPath(); ctx.moveTo(0.14 * s, 0.14 * s); ctx.quadraticCurveTo(0.38 * s, 0.15 * s, 0.5 * s, 0.3 * s); ctx.lineTo(0.5 * s, 0.4 * s); ctx.lineTo(0.14 * s, 0.4 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(c.light, 0.9); ctx.fillRect(-0.3 * s, -0.4 * s, 0.5 * s, 0.09 * s);   // the top band
    ctx.fillStyle = rgba(c.dark, 0.35); ctx.fillRect(-0.3 * s, -0.315 * s, 0.5 * s, 0.018 * s);
    ctx.fillStyle = c.dark; ctx.fillRect(-0.3 * s, 0.25 * s, 0.82 * s, 0.1 * s);   // sole
    ctx.fillStyle = rgba('#FFFFFF', 0.28); for (var x = -0.24; x < 0.44; x += 0.1) ctx.fillRect(x * s, 0.285 * s, 0.045 * s, 0.03 * s);
    ctx.restore();
    boot(); inkLine(ctx, s);
    ctx.beginPath(); ctx.moveTo(-0.28 * s, 0.25 * s); ctx.lineTo(0.46 * s, 0.25 * s); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = INKC; ctx.stroke();
    // a cute round patch on the shaft
    ctx.beginPath(); ctx.arc(-0.07 * s, -0.08 * s, 0.065 * s, 0, Math.PI * 2); ctx.fillStyle = rgba(c.light, 0.95); ctx.fill(); ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = rgba(c.dark, 0.7); ctx.stroke();
    shine(ctx, -0.17 * s, -0.12 * s, 0.025 * s, 0.13 * s, 0, 0.7);
  }
  // a watering can facing right: a round barrel body, a long spout with a rose, a top handle
  function thingCan(ctx, c, s) {
    ctx.translate(-0.04 * s, 0.04 * s);
    // the spout (behind the body): a chunky tapered tube up to the right + a big rose
    ctx.beginPath(); ctx.moveTo(0.1 * s, 0.16 * s); ctx.lineTo(0.36 * s, -0.2 * s); ctx.lineTo(0.44 * s, -0.14 * s); ctx.lineTo(0.16 * s, 0.32 * s); ctx.closePath();
    ctx.fillStyle = c.base; ctx.fill(); inkLine(ctx, s, 0.04);
    ctx.beginPath(); ctx.moveTo(0.15 * s, 0.14 * s); ctx.lineTo(0.37 * s, -0.16 * s); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = rgba(c.light, 0.9); ctx.stroke();
    ctx.save(); ctx.translate(0.42 * s, -0.2 * s); ctx.rotate(-0.62);
    ctx.beginPath(); ctx.moveTo(-0.05 * s, 0.05 * s); ctx.lineTo(-0.12 * s, -0.02 * s); ctx.lineTo(0.12 * s, -0.02 * s); ctx.lineTo(0.05 * s, 0.05 * s); ctx.closePath();
    ctx.fillStyle = c.shade; ctx.fill(); inkLine(ctx, s, 0.03);
    ell(ctx, 0, -0.025 * s, 0.125 * s, 0.045 * s, 0); ctx.fillStyle = c.light; ctx.fill(); inkLine(ctx, s, 0.03);
    ctx.fillStyle = rgba(c.dark, 0.9); [-0.06, -0.02, 0.02, 0.06].forEach(function (x) { ctx.beginPath(); ctx.arc(x * s, -0.025 * s, Math.max(0.6, 0.012 * s), 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
    // the handle: a big loop from the top round to the back
    ctx.beginPath(); ctx.moveTo(0.02 * s, -0.15 * s); ctx.bezierCurveTo(-0.02 * s, -0.46 * s, -0.5 * s, -0.42 * s, -0.46 * s, -0.08 * s); ctx.quadraticCurveTo(-0.45 * s, 0.06 * s, -0.34 * s, 0.12 * s);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3.4, 0.11 * s); ctx.strokeStyle = INKC; ctx.stroke();
    ctx.lineWidth = Math.max(2, 0.06 * s); ctx.strokeStyle = c.base; ctx.stroke();
    // body
    function body() {
      ctx.beginPath(); ctx.moveTo(-0.34 * s, -0.12 * s); ctx.quadraticCurveTo(-0.08 * s, -0.2 * s, 0.2 * s, -0.12 * s);
      ctx.lineTo(0.22 * s, 0.32 * s); ctx.quadraticCurveTo(0.22 * s, 0.38 * s, 0.16 * s, 0.38 * s);
      ctx.lineTo(-0.3 * s, 0.38 * s); ctx.quadraticCurveTo(-0.36 * s, 0.38 * s, -0.36 * s, 0.32 * s); ctx.closePath();
    }
    body(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.26); ctx.fillRect(0.06 * s, -0.25 * s, 0.2 * s, 0.7 * s);
    ctx.fillStyle = rgba(c.light, 0.85); ctx.fillRect(-0.4 * s, 0.02 * s, 0.7 * s, 0.05 * s);
    ctx.fillStyle = rgba(c.dark, 0.3); ctx.fillRect(-0.4 * s, 0.3 * s, 0.7 * s, 0.1 * s);
    ctx.restore();
    body(); inkLine(ctx, s);
    // the filler cap on top
    ell(ctx, -0.12 * s, -0.16 * s, 0.1 * s, 0.03 * s, 0); ctx.fillStyle = c.light; ctx.fill(); inkLine(ctx, s, 0.025);
    // a little heart sticker on the side
    ctx.save(); ctx.translate(-0.08 * s, 0.17 * s); traceShape(ctx, 'heart', 0.16 * s); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.015 * s); ctx.strokeStyle = rgba(c.dark, 0.7); ctx.stroke(); ctx.restore();
    shine(ctx, -0.25 * s, 0.0, 0.025 * s, 0.1 * s, 0.05, 0.7);
  }

  var THING_FN = { tractor: thingTractor, bucket: thingPail, boot: thingWelly, ball: thingBall, kite: thingKite, can: thingCan,
    wateringcan: thingCan, watering: thingCan, pail: thingPail, welly: thingWelly, wellie: thingWelly, gumboot: thingWelly, digger: thingTractor,
    mitten: thingMitten, hat: thingHat, sled: thingSled, snowboot: thingSnowBoot,
    butterfly: thingButterfly, bird: thingBird, umbrella: thingUmbrella, boat: thingBoat,
    fish: thingFish, shell: thingShell, starfish: thingStarfish, sandbucket: thingBucket, balloon: thingBalloon, flower: thingFlower, cup: thingCup,
    glove: thingMitten, mitt: thingMitten, beanie: thingHat, woollyhat: thingHat, toboggan: thingSled, sledge: thingSled,
    scallop: thingShell, sailboat: thingBoat, beachball: thingBall, star: thingStarfish, parrot: thingBird, brolly: thingUmbrella };
  function drawThing(ctx, obj, colorKey, size) {
    var fn = THING_FN[obj] || THING_FN[String(obj || '').toLowerCase().replace(/[\s_-]/g, '')] || thingTractor;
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
  // picture sizes inside the 0.50·w face box in the nook (tools/door_sheet.js fit probe): everything stays inside the opening
  var THING_FIT = { tractor: 1.04, bucket: 1.04, boot: 1.06, ball: 1.02, kite: 1.06, can: 1.06, mitten: 0.94, hat: 0.94, sled: 0.98,
    butterfly: 0.84, bird: 0.95, umbrella: 0.84, boat: 0.9, fish: 0.92, shell: 0.96, starfish: 0.92, bucket: 0.86 };
  var SHAPE_FIT = { circle: 0.86, square: 0.76, triangle: 0.76, star: 0.86, heart: 0.84, rect: 0.8 };
  var STICKER_FIT = 1.1;
  function paintContent(ctx, bw, bh, face) {
    var k = face.scale == null ? 1 : num(face.scale, 1), kind = faceKind(face);
    if (parityOf(face)) k *= (kind === 'number' && isBigFace(face)) ? 0.72 : 0.85;   // room for the parity ring (two digits shrink more: visual QA P2-6)
    ctx.save();
    if (kind !== 'shape') ctx.scale(k, k);
    switch (kind) {
      case 'color': {
        var ob = face.obj || 'tractor', sz = Math.min(bw, bh) * (THING_FIT[ob] || 0.92);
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
      // a soft warm shadow in the straw under the sticker's feet
      ell(ctx, 0, A.y + 0.41 * A.size, 0.3 * A.size, 0.05 * A.size, 0);
      ctx.fillStyle = rgba('#B08A4E', 0.35); ctx.fill();
    }
  }
  // sticker box (animals / homes): sz = full box, the sprite centre y (stickers ≈ 110/128 of the box); the feet stand a little
  // low so they stand in the straw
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

  // ================================================================ the barn hatch: geometry (DESIGN §1)
  var FRAME_W = 0.86, FRAME_H = 0.84, FRAME_R = 0.08, FRAME_T = 0.07, FRAME_B = 0.085, CAP_H = 0.11, DOOR_HW = 0.38, PERSP = 0.14;
  var THETA_MAX = 115 * Math.PI / 180, OPEN_MAX = 1.12, LATCH_OPEN = 0.15, LATCH_LIFT = 1.25;
  var FACE_BOX = 0.50, FACE_BIG = 0.62, FACE_OPEN = 0.35, FACE_SPAN = 0.35, FACE_FULL = FACE_OPEN + FACE_SPAN;
  var DROOP_MAX = 0.25, DROOP_ANGLE = 65 * Math.PI / 180, DROOP_SHRINK = 0.06, DROOP_TINT = 0.15;
  var DISC_OPEN = FACE_OPEN, DISC_BIG = FACE_BIG, FROST_SOFT = 0;   // old names
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // all the hatch's numbers for a w × h box (bottom on +h/2)
  function hatchDims(w, h) {
    var fx = FRAME_W * w / 2, fb = h / 2, ft = fb - FRAME_H * h;
    var ox = fx - FRAME_T * w, ot = ft + 0.075 * h, ob = fb - FRAME_B * h;
    var hw = DOOR_HW * w, dt = ot - 0.018 * h, db = ob + 0.012 * h;
    return { w: w, h: h, fx: fx, ft: ft, fb: fb, fr: FRAME_R * w, ox: ox, ot: ot, ob: ob, oc: (ot + ob) / 2, or: 0.03 * w,
      cap: ft - CAP_H * h, capX: fx + 0.045 * w, hw: hw, dt: dt, db: db, dyc: (dt + db) / 2, dh: db - dt,
      strawTop: ob - 0.075 * h, fcy: (ot + ob) / 2 - 0.012 * h, lw: Math.max(1.5, 0.026 * w) };
  }
  // open → swing angle: eased so the doors clear the picture early (0.35 → 56°, 0.5 → 75°, 1 → 115°), the overshoot linear
  function doorAngle(open) { var o = clamp(num(open, 0), 0, OPEN_MAX); return THETA_MAX * (o <= 1 ? o + 0.6 * o * (1 - o) : o); }
  // mismatch droop: the doors sag back toward half-shut — open reduced by ≤ DROOP_MAX and the angle eased toward ≤ 65°
  function droopAngle(open, droop) {
    var e = clamp(num(open, 0), 0, OPEN_MAX), d = clamp(num(droop, 0), 0, 1), th = doorAngle(Math.max(0, e - DROOP_MAX * d * Math.min(1, e)));
    return d > 0 ? lerp(th, Math.min(th, DROOP_ANGLE), d) : th;
  }
  // the x-extent of one door (side −1 = left, +1 = right) at an angle: [min x, max x] in local coords
  function doorSpan(D, side, theta) {
    var xh = side * D.hw, d = -side, xf = xh + d * D.hw * Math.cos(theta), tk = 0.035 * D.w * Math.sin(theta);
    var xe = xf + d * tk;
    return [Math.min(xh, xf, xe), Math.max(xh, xf, xe)];
  }
  function geometry(w, h) {
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var D = hatchDims(w, h), fb = FACE_BOX * w;
    var fern = { x: 0.42 * w, y: h / 2, size: 0.6 * h };   // DESIGN §1: the sunflower at (px + 0.42·w, py) on the sill
    var open = { x: -D.ox, y: D.ot, w: 2 * D.ox, h: D.ob - D.ot, r: D.or, top: D.ot, bottom: D.ob, cx: 0, cy: D.oc };
    var frame = { x: -D.fx, y: D.ft, w: 2 * D.fx, h: D.fb - D.ft, r: D.fr, top: D.ft, bottom: D.fb, left: -D.fx, right: D.fx, thick: FRAME_T * w };
    var R = D.ox;
    return {
      w: w, h: h, frame: frame, opening: open, nook: open, cap: { y: D.cap, x0: -D.capX, x1: D.capX },
      doors: { hw: D.hw, hingeL: -D.hw, hingeR: D.hw, top: D.dt, bottom: D.db, h: D.dh, thetaMax: THETA_MAX, openMax: OPEN_MAX,
        reach: D.hw + D.hw * Math.abs(Math.cos(OPEN_MAX * THETA_MAX)) },
      latch: { y: D.dyc, open: LATCH_OPEN },
      straw: { top: D.strawTop, bottom: D.ob }, drift: { top: D.strawTop, h: D.ob - D.strawTop },
      C: { x: 0, y: D.oc }, centre: { x: 0, y: D.oc }, R: R, r: R,
      dome: { x: 0, y: D.oc, r: R, top: D.ot, bottom: D.ob },
      base: { top: D.ob, bottom: h / 2, w: 2 * D.fx, h: h / 2 - D.ob, collar: { y: D.ob, w: 2 * D.ox, h: FRAME_B * h } },
      globeTop: D.cap, closedTop: D.cap, openTop: D.cap, budW: 2 * D.fx, shellW: 2 * D.fx, openW: 2 * D.ox, budBase: D.ob,
      faceOpen: FACE_OPEN, faceFull: FACE_FULL, discOpen: DISC_OPEN, discR: R,
      face: { x: 0, y: D.fcy, v: 0, cx: 0, cy: D.fcy, w: fb, h: fb, safe: 0.25 * w },
      disc: { x: 0, y: D.oc, r: R }, panel: { x: -D.ox, y: D.ot, w: 2 * D.ox, h: D.ob - D.ot, r: D.or }, pearl: { x: 0, y: D.oc, r: R },
      hy: D.ob, hinge: { x: -D.hw, y: D.dyc }, E: 0, lidMax: THETA_MAX, T0: 0, ux: 1, stem: 0, rim: FRAME_T * w, thick: FRAME_T * w,
      top: -h / 2, notch: -h / 2, tip: { x: 0, y: h / 2 }, cup: { y: D.ob, top: D.ob, h: h / 2 - D.ob },
      body: { cx: 0, cy: 0, rx: w / 2, ry: h / 2, w: w, h: h },
      bottom: [0, h / 2], fern: fern, sunflower: fern, crystal: fern, sprout: fern, anemone: fern, lollipop: fern, orchid: { x: fern.x, y: fern.y, r: 0.12 * w },
      shelf: { y: h / 2 }, sill: { y: h / 2 }, ledge: { y: h / 2 }, branch: { y: h / 2 }, pad: { x: 0, y: h / 2, rx: 0.4 * w }, pivot: { x: 0, y: h / 2 }
    };
  }
  function lidTop(w, h) { w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w)); return hatchDims(w, h).cap; }
  function tintCool(c, night) { return night > 0.01 ? mix(c, '#C9D3E0', 0.25 * night) : c; }
  function openingPath(ctx, D) { rr(ctx, -D.ox, D.ot, 2 * D.ox, D.ob - D.ot, D.or); }
  function framePath(ctx, D) { rr(ctx, -D.fx, D.ft, 2 * D.fx, D.fb - D.ft, D.fr); }

  // ---- cached parts (painted centred in a W × H box; W = w, H = h of the hatch)
  // the hay nook: warm cream-gold back wall, lamp glow at the top, straw along the bottom (clipped to the opening)
  var STRAW = (function () { var q = rng(20270101), out = []; for (var i = 0; i < 22; i++) out.push([q(), q(), q(), q()]); return out; })();
  function paintNook(ctx, w, h, mood) {
    var D = hatchDims(w, h), W2 = D.ox, lw = D.lw;
    ctx.save(); openingPath(ctx, D); ctx.clip();
    var g = ctx.createLinearGradient(0, D.ot, 0, D.ob); g.addColorStop(0, NOOK.in0); g.addColorStop(1, NOOK.in1);
    ctx.fillStyle = g; ctx.fillRect(-W2, D.ot, 2 * W2, D.ob - D.ot);
    // faint back planks
    ctx.lineWidth = Math.max(0.8, 0.012 * w); ctx.strokeStyle = rgba(NOOK.plank, 0.75);
    for (var x = -W2 + 0.145 * w; x < W2 - 0.02 * w; x += 0.145 * w) { ctx.beginPath(); ctx.moveTo(x, D.ot); ctx.lineTo(x, D.ob); ctx.stroke(); }
    // the lamp glow at the top
    var lx = 0, ly = D.ot + 0.1 * h;
    var lg = ctx.createRadialGradient(lx, ly, 0.02 * w, lx, ly, 0.5 * w);
    lg.addColorStop(0, 'rgba(255,250,222,0.95)'); lg.addColorStop(0.45, 'rgba(255,240,190,0.45)'); lg.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = lg; ctx.fillRect(-W2, D.ot, 2 * W2, D.ob - D.ot);
    // depth: soft shade under the frame's top and sides
    var tg = ctx.createLinearGradient(0, D.ot, 0, D.ot + 0.09 * h); tg.addColorStop(0, rgba(NOOK.shadow, 0.2)); tg.addColorStop(1, rgba(NOOK.shadow, 0));
    ctx.fillStyle = tg; ctx.fillRect(-W2, D.ot, 2 * W2, 0.09 * h);
    [-1, 1].forEach(function (sd) {
      var sg = ctx.createLinearGradient(sd * W2, 0, sd * (W2 - 0.07 * w), 0); sg.addColorStop(0, rgba(NOOK.shadow, 0.25)); sg.addColorStop(1, rgba(NOOK.shadow, 0));
      ctx.fillStyle = sg; ctx.fillRect(sd < 0 ? -W2 : W2 - 0.07 * w, D.ot, 0.07 * w, D.ob - D.ot);
    });
    // the little lamp hanging from the top: a cord, a brass shade and a warm bulb
    ctx.beginPath(); ctx.moveTo(0, D.ot); ctx.lineTo(0, D.ot + 0.035 * h); ctx.lineWidth = Math.max(1, 0.012 * w); ctx.strokeStyle = INKC; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, D.ot + 0.068 * h, 0.022 * w, 0, Math.PI * 2); ctx.fillStyle = '#FFF8D8'; ctx.fill();
    ctx.beginPath(); roundPoly(ctx, [[-0.02 * w, D.ot + 0.033 * h], [0.02 * w, D.ot + 0.033 * h], [0.045 * w, D.ot + 0.064 * h], [-0.045 * w, D.ot + 0.064 * h]], 0.008 * w);
    ctx.fillStyle = HATCH.brass; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.012 * w); ctx.strokeStyle = INKC; ctx.stroke();
    // the straw: a soft golden heap along the bottom + strands
    var st = D.strawTop, ob = D.ob;
    ctx.beginPath(); ctx.moveTo(-W2 - 2, ob + 2); ctx.lineTo(-W2 - 2, st + 0.03 * h);
    var nb = 5;
    for (var i = 0; i < nb; i++) {
      var x0 = -W2 + (2 * W2) * i / nb, x1 = -W2 + (2 * W2) * (i + 1) / nb;
      ctx.quadraticCurveTo((x0 + x1) / 2, st - (i % 2 ? 0.0 : 0.02 * h), x1, st + 0.02 * h + (i % 2 ? 0.01 * h : 0));
    }
    ctx.lineTo(W2 + 2, ob + 2); ctx.closePath();
    var sg2 = ctx.createLinearGradient(0, st, 0, ob); sg2.addColorStop(0, NOOK.strawLight); sg2.addColorStop(0.5, NOOK.straw); sg2.addColorStop(1, mix(NOOK.straw, NOOK.strawDark, 0.5));
    ctx.fillStyle = sg2; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.012 * w); ctx.strokeStyle = rgba(NOOK.strawDark, 0.9); ctx.stroke();
    ctx.lineCap = 'round';
    for (var k = 0; k < STRAW.length; k++) {
      var S = STRAW[k], sx = -W2 + 2 * W2 * S[0], sy = st + (ob - st) * (0.15 + 0.7 * S[1]), a = -0.9 + 1.8 * S[2], L = (0.05 + 0.05 * S[3]) * w;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * L, sy - Math.abs(Math.sin(a)) * L * 0.55 - 0.01 * h);
      ctx.lineWidth = Math.max(0.7, 0.011 * w); ctx.strokeStyle = k % 3 ? rgba(NOOK.strawDark, 0.85) : NOOK.strawLight; ctx.stroke();
    }
    if (mood === 2) { ctx.fillStyle = rgba('#C9D3D8', 0.12); ctx.fillRect(-W2, D.ot, 2 * W2, D.ob - D.ot); }
    ctx.restore();
  }
  // the cream frame (a ring round the opening), its peaked drip cap and the little bottom board
  function paintFrame(ctx, w, h, mood) {
    var D = hatchDims(w, h), lw = D.lw;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the drip cap: a small peaked roof over the frame
    var cy0 = D.ft + 0.02 * h, cx = D.capX;
    ctx.beginPath(); roundPoly(ctx, [[-cx, cy0], [0, D.cap], [cx, cy0], [cx - 0.01 * w, cy0 + 0.045 * h], [-cx + 0.01 * w, cy0 + 0.045 * h]], [0.02 * w, 0.03 * w, 0.02 * w, 0.01 * w, 0.01 * w]);
    var cg = ctx.createLinearGradient(0, D.cap, 0, cy0 + 0.045 * h); cg.addColorStop(0, HATCH.frameLight); cg.addColorStop(0.7, HATCH.frame); cg.addColorStop(1, HATCH.frameShade);
    ctx.fillStyle = cg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-cx + 0.06 * w, cy0 - 0.004 * h); ctx.lineTo(-0.03 * w, D.cap + 0.03 * h); ctx.lineWidth = Math.max(1, 0.016 * w); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    // the frame ring (even-odd: outer minus the opening)
    ctx.beginPath();
    var fx = D.fx, ft = D.ft + 0.03 * h, fb = D.fb, fr = D.fr;
    ctx.moveTo(-fx + fr, ft); ctx.arcTo(fx, ft, fx, fb, fr); ctx.arcTo(fx, fb, -fx, fb, fr * 0.5); ctx.arcTo(-fx, fb, -fx, ft, fr * 0.5); ctx.arcTo(-fx, ft, fx, ft, fr); ctx.closePath();
    var ox = D.ox, ot = D.ot, ob = D.ob, orr = D.or;
    ctx.moveTo(-ox + orr, ot); ctx.arcTo(-ox, ot, -ox, ob, orr); ctx.arcTo(-ox, ob, ox, ob, orr); ctx.arcTo(ox, ob, ox, ot, orr); ctx.arcTo(ox, ot, -ox, ot, orr); ctx.closePath();
    var fg = ctx.createLinearGradient(0, ft, 0, fb); fg.addColorStop(0, HATCH.frameLight); fg.addColorStop(0.5, HATCH.frame); fg.addColorStop(1, mix(HATCH.frame, HATCH.frameShade, 0.6));
    ctx.fillStyle = fg; ctx.fill('evenodd');
    // the inner reveal (depth) and wood grain, clipped to the ring
    ctx.save(); ctx.clip('evenodd');
    ctx.fillStyle = rgba(HATCH.frameShade, 0.9);
    ctx.fillRect(-ox - 0.02 * w, ot - 0.018 * h, 2 * ox + 0.04 * w, 0.018 * h);
    ctx.fillRect(ox, ot - 0.018 * h, 0.018 * w, ob - ot + 0.03 * h);
    ctx.lineWidth = Math.max(0.6, 0.008 * w); ctx.strokeStyle = rgba(HATCH.frameShade, 0.9);
    [[-fx + 0.025 * w, ft + 0.08 * h, -fx + 0.028 * w, fb - 0.06 * h], [fx - 0.03 * w, ft + 0.1 * h, fx - 0.027 * w, fb - 0.08 * h], [-0.3 * w, ft + 0.03 * h, 0.2 * w, ft + 0.032 * h]].forEach(function (L) {
      ctx.beginPath(); ctx.moveTo(L[0], L[1]); ctx.lineTo(L[2], L[3]); ctx.stroke();
    });
    ctx.restore();
    ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
    // the bottom board: a little ledge the doors close down onto
    rr(ctx, -fx - 0.025 * w, fb - 0.055 * h, 2 * fx + 0.05 * w, 0.055 * h, 0.018 * w);
    var bg = ctx.createLinearGradient(0, fb - 0.055 * h, 0, fb); bg.addColorStop(0, HATCH.frameLight); bg.addColorStop(1, HATCH.frameShade);
    ctx.fillStyle = bg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
    // four nail heads
    ctx.fillStyle = rgba(INKC, 0.55);
    [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(function (p) { ctx.beginPath(); ctx.arc(p[0] * (fx - 0.035 * w), p[1] ? fb - 0.08 * h : ft + 0.035 * h, Math.max(0.7, 0.01 * w), 0, Math.PI * 2); ctx.fill(); });
    if (mood === 2) {   // rain: a few drops clinging under the drip cap
      [[-0.22, 0.008], [0.16, 0.012], [0.33, 0.01]].forEach(function (d) {
        ell(ctx, d[0] * w, cy0 + 0.05 * h + d[1] * h, 0.012 * w, 0.018 * w, 0); ctx.fillStyle = 'rgba(214,232,240,0.9)'; ctx.fill();
        ctx.lineWidth = Math.max(0.6, 0.008 * w); ctx.strokeStyle = 'rgba(110,130,150,0.8)'; ctx.stroke();
      });
    }
  }
  // ---- one swing door, drawn live. side −1 = left (hinge at −hw), +1 = right. theta = swing angle (0 shut … ≤ 129°).
  // Door space: px 0 (hinge) … hw (free edge), py −dh/2 … dh/2. Screen x = hinge + d·px·cos θ; the free edge grows taller by
  // PERSP·sin θ (it comes toward the viewer). Past 90° the pale plank back shows and the door lies outside the frame.
  function paintDoor(ctx, D, side, theta, latchA, mood, lit) {
    var w = D.w, h = D.h, hw = D.hw, d = -side, xh = side * hw, cs = Math.cos(theta), sn = Math.sin(theta), dh = D.dh, yc = D.dyc, lw = D.lw;
    var front = cs > -1e-6;
    function mx(px) { return xh + d * px * cs; }
    function my(px, py) { return yc + py * (1 + PERSP * sn * px / hw); }
    function P(px, py) { return [mx(px), my(px, py)]; }
    function quad(a, b) {   // a door-space polygon
      ctx.beginPath(); for (var i = 0; i < a.length; i++) { var q = P(a[i][0], a[i][1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); } ctx.closePath();
    }
    var H2 = dh / 2, corners = [[0, -H2], [hw, -H2], [hw, H2], [0, H2]];
    // a soft shadow on the wall while the door stands out
    if (sn > 0.05) {
      ctx.save(); ctx.translate(0.03 * w * sn * (front ? 0.4 : 1), 0.03 * h * sn);
      quad(corners); ctx.fillStyle = rgba('#3C1E18', 0.2 * sn); ctx.fill(); ctx.restore();
    }
    // the door's thickness at the free edge (seen as it turns)
    if (sn > 0.02) {
      var tk = 0.035 * w * sn, a0 = P(hw, -H2), a1 = P(hw, H2);
      ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a0[0] + d * tk, a0[1] + 0.004 * h); ctx.lineTo(a1[0] + d * tk, a1[1] - 0.004 * h); ctx.lineTo(a1[0], a1[1]); ctx.closePath();
      ctx.fillStyle = front ? HATCH.doorShade : HATCH.backShade; ctx.fill(); ctx.lineWidth = Math.max(1, 0.8 * lw); ctx.strokeStyle = INKC; ctx.stroke();
    }
    quad(corners);
    var g = ctx.createLinearGradient(0, yc - H2, 0, yc + H2);
    if (front) { g.addColorStop(0, HATCH.doorLight); g.addColorStop(0.45, HATCH.door); g.addColorStop(1, HATCH.doorShade); }
    else { g.addColorStop(0, HATCH.backLight); g.addColorStop(0.5, HATCH.back); g.addColorStop(1, HATCH.backShade); }
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); quad(corners); ctx.clip();
    ctx.lineWidth = Math.max(0.8, 0.014 * w); ctx.strokeStyle = front ? HATCH.doorShade : HATCH.backShade;
    [hw / 3, 2 * hw / 3].forEach(function (px) { var a = P(px, -H2), b = P(px, H2); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
    if (front) {
      // the cream trim round the door + the X-brace
      var tb = 0.05 * w, bw = 0.045 * w;
      ctx.beginPath();
      [[0, -H2], [hw, -H2], [hw, H2], [0, H2]].forEach(function (c0, i) { var q = P(c0[0], c0[1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath();
      [[tb, -H2 + tb], [tb, H2 - tb], [hw - tb, H2 - tb], [hw - tb, -H2 + tb]].forEach(function (c0, i) { var q = P(c0[0], c0[1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath();
      ctx.fillStyle = HATCH.brace; ctx.fill('evenodd');
      var ix0 = tb * 0.6, ix1 = hw - tb * 0.6, iy0 = -H2 + tb * 0.6, iy1 = H2 - tb * 0.6;
      [[ix0, iy0, ix1, iy1], [ix0, iy1, ix1, iy0]].forEach(function (L) {
        var dx = L[2] - L[0], dy = L[3] - L[1], len = Math.hypot(dx, dy), nx = -dy / len * bw / 2, ny = dx / len * bw / 2;
        quad([[L[0] + nx, L[1] + ny], [L[2] + nx, L[3] + ny], [L[2] - nx, L[3] - ny], [L[0] - nx, L[1] - ny]]);
        ctx.fillStyle = HATCH.brace; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.008 * w); ctx.strokeStyle = HATCH.braceShade; ctx.stroke();
      });
      // turning away from the light: a touch darker
      if (sn > 0.02) { quad(corners); ctx.fillStyle = rgba(HATCH.doorShade, 0.3 * sn); ctx.fill(); }
      if (lit > 0.01) { quad(corners); ctx.fillStyle = rgba('#FFE7B0', 0.22 * lit); ctx.fill(); }
    } else {
      // the back: two horizontal battens and one diagonal, pale planks
      ctx.fillStyle = HATCH.backShade;
      [-0.3, 0.3].forEach(function (k) { quad([[0, k * dh - 0.028 * h], [hw, k * dh - 0.028 * h], [hw, k * dh + 0.028 * h], [0, k * dh + 0.028 * h]]); ctx.fill(); });
      quad([[0.02 * w, 0.3 * dh - 0.02 * h], [hw - 0.02 * w, -0.3 * dh - 0.035 * h], [hw - 0.02 * w, -0.3 * dh + 0.02 * h], [0.02 * w, 0.3 * dh + 0.035 * h]]); ctx.fill();
      if (sn > 0.02) { quad(corners); ctx.fillStyle = rgba('#FFFFFF', 0.12 * sn); ctx.fill(); }
    }
    ctx.restore();
    quad(corners); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
    if (front) {
      // two little brass hinge straps, the knob near the free edge
      var ss = Math.max(0.2, Math.abs(cs));
      [-0.33, 0.33].forEach(function (k) {
        quad([[0, k * dh - 0.016 * h], [0.11 * w, k * dh - 0.012 * h], [0.11 * w, k * dh + 0.012 * h], [0, k * dh + 0.016 * h]]);
        ctx.fillStyle = HATCH.brassDark; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.008 * w); ctx.strokeStyle = INKC; ctx.stroke();
      });
      var kp = P(hw - 0.07 * w, 0.13 * dh), kr = 0.032 * w * (1 + PERSP * sn);
      ell(ctx, kp[0], kp[1], kr * ss, kr, 0); ctx.fillStyle = HATCH.brass; ctx.fill(); ctx.lineWidth = Math.max(1, 0.6 * lw); ctx.strokeStyle = INKC; ctx.stroke();
      ell(ctx, kp[0] - 0.3 * kr * ss, kp[1] - 0.35 * kr, 0.35 * kr * ss, 0.25 * kr, 0); ctx.fillStyle = HATCH.brassLight; ctx.fill();
      if (mood === 0 || mood === 3) { sparkle4(ctx, kp[0] + 0.5 * kr, kp[1] - 0.6 * kr, 0.55 * kr, 0); ctx.fillStyle = mood === 3 ? 'rgba(255,236,246,0.95)' : 'rgba(255,255,255,0.95)'; ctx.fill(); }
      if (mood === 2) {   // raindrops on the door
        [[0.3, -0.25], [0.62, 0.05], [0.45, 0.32]].forEach(function (p) {
          var q = P(p[0] * hw, p[1] * dh); ell(ctx, q[0], q[1], 0.011 * w * ss, 0.016 * w, 0); ctx.fillStyle = 'rgba(230,240,246,0.85)'; ctx.fill();
        });
      }
      if (side < 0) {   // the latch keeper on the left door
        var kq = P(hw - 0.045 * w, 0);
        rr(ctx, kq[0] - 0.02 * w * ss, kq[1] - 0.028 * h, 0.04 * w * ss, 0.056 * h, 0.008 * w); ctx.fillStyle = HATCH.brassDark; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.5 * lw); ctx.strokeStyle = INKC; ctx.stroke();
      } else {   // the latch bar on the right door: pivot near its free edge, lying across the seam, lifting over open 0 → 0.15
        var pv = hw - 0.12 * w, L = 0.2 * w, bh = 0.02 * h, ca = Math.cos(latchA), sa = Math.sin(latchA);
        var ex = pv + L * ca, ey = -L * sa, nx = sa * bh, ny = ca * bh;
        quad([[pv + nx, ny], [ex + nx, ey + ny], [ex - nx, ey - ny], [pv - nx, -ny]]);
        ctx.fillStyle = HATCH.brass; ctx.fill(); ctx.lineWidth = Math.max(1, 0.6 * lw); ctx.strokeStyle = INKC; ctx.stroke();
        var e1 = P(ex, ey); ctx.beginPath(); ctx.arc(e1[0], e1[1], 0.018 * w, 0, Math.PI * 2); ctx.fillStyle = HATCH.brass; ctx.fill(); ctx.stroke();
        var p1 = P(pv, 0); ctx.beginPath(); ctx.arc(p1[0], p1[1], 0.022 * w, 0, Math.PI * 2); ctx.fillStyle = HATCH.brassDark; ctx.fill(); ctx.stroke();
      }
    }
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
  function paintClosed(ctx, w, h, mood) {   // frame + both doors shut + the latch down (identical for every face)
    var D = hatchDims(w, h);
    paintFrame(ctx, w, h, mood);
    paintDoor(ctx, D, -1, 0, 0, mood, 0); paintDoor(ctx, D, 1, 0, 0, mood, 0);
  }

  // ================================================================ public: the barn hatch
  var FO = {};   // the face's draw options (reused: no allocation per frame)
  function drawLeaf(ctx, w, h, face, open, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    var e = clamp(num(open, 0), 0, OPEN_MAX);
    var light = clamp(num(opt.light, 0), 0, 1), glow = clamp(num(opt.glow, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var bloom = clamp(num(opt.bloom, 0), 0, 1.3), squash = clamp(num(opt.squash, 0), 0, 1), lift = clamp(num(opt.lift, 0), 0, 1);
    var droop = clamp(num(opt.droop, 0), 0, 1), grow = opt.grow == null ? 1 : clamp(num(opt.grow, 1), 0, 1.2);
    var wig = clamp(num(opt.wiggle, 0), -0.5, 0.5), t = num(opt.t, 0), seed = num(opt.seed, 0);
    var mood = clamp(num(opt.mood != null ? opt.mood : opt.season, 0) | 0, 0, 3);
    var D = hatchDims(w, h), lw = D.lw;
    if (grow < 0.01) return;
    var ed = Math.max(0, e - DROOP_MAX * droop * Math.min(1, e));   // mismatch: the doors sag back toward half-shut
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (grow !== 1) { ctx.translate(0, h / 2); ctx.scale(grow, grow); ctx.translate(0, -h / 2); }
    if (wig) { ctx.translate(0, h / 2); ctx.rotate(wig); ctx.translate(0, -h / 2); }
    if (squash > 0.001) { var ky = 1 - 0.5 * squash, kq = 1 + 0.42 * squash; ctx.translate(0, h / 2); ctx.scale(kq, ky); ctx.translate(0, -h / 2); }
    // ---- contact shadow on the sill (shrinks while the hatch is in the air)
    if (opt.shadow !== false) {
      ell(ctx, 0.02 * w, h / 2 - 0.005 * h, 0.46 * w * (1 - 0.35 * lift), 0.04 * h * (1 - 0.3 * lift), 0);
      ctx.fillStyle = 'rgba(92,52,36,' + (0.24 * (1 - 0.55 * lift)).toFixed(3) + ')'; ctx.fill();
    }
    // ---- halos behind the hatch
    if (glow > 0.01) halo(ctx, 0, D.oc - 0.03 * h, 0.7 * w, 0.7 * h, HINT, glow);
    if (light > 0.01) { halo(ctx, 0, D.oc - 0.03 * h, 0.8 * w, 0.8 * h, GOLDGLOW, light); halo(ctx, 0, D.oc, 0.6 * w, 0.6 * h, '#FFF4C8', 0.6 * light); }
    var pad = Math.ceil(0.05 * w);
    if (ed < 0.001) {
      // shut (the most common state): one cached bitmap of frame + doors + latch
      cached(ctx, 'hshut' + mood, w, h, function (c, W, H) { paintClosed(c, W, H, mood); }, pad);
      if (light > 0.01 || night > 0.01 || droop > 0.01) {
        framePath(ctx, D);
        if (light > 0.01) { ctx.fillStyle = rgba('#FFE7B0', 0.18 * light); ctx.fill(); }
        if (droop > 0.01) { ctx.fillStyle = rgba(NOOK.cool, 0.1 * droop); ctx.fill(); }
        if (night > 0.01) { ctx.fillStyle = rgba('#C9D3E0', 0.1 * night); ctx.fill(); }
      }
    } else {
      var th = droopAngle(e, droop), la = LATCH_LIFT * smooth(ed / LATCH_OPEN);
      cached(ctx, 'hnook' + mood, w, h, function (c, W, H) { paintNook(c, W, H, mood); }, pad);
      ctx.save(); openingPath(ctx, D); ctx.clip();
      if (light > 0.01) { ctx.fillStyle = rgba(NOOK.lit, 0.55 * light); ctx.fillRect(-D.ox, D.ot, 2 * D.ox, D.ob - D.ot); }
      // the picture (fades in from FACE_OPEN; never before: no memory cue)
      var fa = face ? clamp((e - FACE_OPEN) / FACE_SPAN, 0, 1) : 0;
      if (fa > 0) {
        ctx.save(); ctx.globalAlpha *= fa;
        var big = isBigFace(face), fcy = D.fcy, par = parityOf(face);
        if (par) {
          var pc = par === 'odd' ? COLORS.blue : COLORS.orange, pr = 0.31 * w;
          ctx.beginPath(); ctx.arc(0, fcy, pr, 0, Math.PI * 2); ctx.lineWidth = Math.max(3, 0.035 * w); ctx.strokeStyle = pc.base; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, fcy, pr - 0.022 * w, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.008 * w); ctx.strokeStyle = pc.dark; ctx.stroke();
        }
        var fb = (big ? FACE_BIG : FACE_BOX) * w;
        FO.bounce = opt.bounce; FO.wiggle = 0; FO.sprite = opt.sprite; FO._shrink = 1 - DROOP_SHRINK * droop;
        drawContent(ctx, face, { cx: 0, cy: fcy + (big ? 0.01 * h : 0), w: fb, h: fb }, FO);
        ctx.restore();
      }
      if (droop > 0.01) { ctx.fillStyle = rgba(NOOK.cool, DROOP_TINT * droop); ctx.fillRect(-D.ox, D.ot, 2 * D.ox, D.ob - D.ot); }
      if (night > 0.01) { ctx.fillStyle = rgba('#C9D3E0', 0.12 * night); ctx.fillRect(-D.ox, D.ot, 2 * D.ox, D.ob - D.ot); }
      ctx.restore();   // the opening clip
      cached(ctx, 'hframe' + mood, w, h, function (c, W, H) { paintFrame(c, W, H, mood); }, pad);
      if (night > 0.01) { framePath(ctx, D); ctx.fillStyle = rgba('#C9D3E0', 0.08 * night); ctx.fill(); }
      paintDoor(ctx, D, -1, th, 0, mood, light);
      paintDoor(ctx, D, 1, th, la, mood, light);
    }
    if (glow > 0.01 && light < glow) {   // a soft mint rim round the hint hatch
      rr(ctx, -D.fx - 0.03 * w, D.ft - 0.0 * h, 2 * D.fx + 0.06 * w, D.fb - D.ft + 0.02 * h, D.fr + 0.03 * w);
      ctx.lineWidth = 0.045 * w; ctx.strokeStyle = rgba(HINTRIM, Math.min(1, glow) * (0.75 + 0.2 * Math.sin(t * 5))); ctx.stroke();
    }
    if (light > 0.01) {   // the match: a warm gold rim + twinkles round the lit hatch
      rr(ctx, -D.fx - 0.02 * w, D.ft, 2 * D.fx + 0.04 * w, D.fb - D.ft + 0.01 * h, D.fr + 0.02 * w);
      ctx.lineWidth = Math.max(1.5, 0.03 * w); ctx.strokeStyle = rgba('#F2C14E', 0.85 * light); ctx.stroke();
      var sp = [[-0.5, -0.12], [0.5, -0.3], [-0.34, -0.5], [0.48, 0.2], [0.08, -0.56]];
      for (var q = 0; q < sp.length; q++) {
        var tw2 = 0.5 + 0.5 * Math.sin(t * 5 + q * 2.1 + seed);
        sparkle4(ctx, sp[q][0] * w, sp[q][1] * h, (0.04 + 0.035 * tw2) * w * light, 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * light).toFixed(3) + ')'; ctx.fill();
        ctx.lineWidth = Math.max(0.6, 0.006 * w); ctx.strokeStyle = rgba('#E0B040', 0.7 * light); ctx.stroke();
      }
    }
    ctx.restore();
    // ---- the sunflower on the sill at the lower right (not squashed, not shivering)
    if (bloom > 0.01 && !opt.noFern) {
      ctx.save();
      if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
      drawFern(ctx, 0.42 * w, h / 2, 0.6 * h, bloom, mood, opt.fern || (face && face.color), t);
      ctx.restore();
    }
  }

  // the face alone on a cream wooden tile with a warm hay panel (Talk-time pictures, title)
  function paintTile(ctx, w, h, parity) {
    var r = 0.18 * w, lw = Math.max(1.6, 0.026 * w);
    rr(ctx, -w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, r);
    var g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, HATCH.frameLight); g.addColorStop(0.55, HATCH.frame); g.addColorStop(1, HATCH.frameShade);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {   // brass nails in the corners
      ctx.beginPath(); ctx.arc(p[0] * 0.41 * w, p[1] * 0.41 * h, Math.max(1.2, 0.022 * w), 0, Math.PI * 2); ctx.fillStyle = HATCH.brass; ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.01 * w); ctx.strokeStyle = INKC; ctx.stroke();
    });
    var ins = 0.08 * w, pw = w - 2 * ins, ph = h - 2 * ins;
    rr(ctx, -pw / 2, -ph / 2, pw, ph, r * 0.75);
    var pg = ctx.createLinearGradient(0, -ph / 2, 0, ph / 2); pg.addColorStop(0, NOOK.in0); pg.addColorStop(1, NOOK.in1);
    ctx.fillStyle = pg; ctx.fill(); ctx.lineWidth = Math.max(1, 0.014 * w); ctx.strokeStyle = HATCH.frameShade; ctx.stroke();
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
  // ================================================================ the sunflower (bloom)
  // A sunflower grows out of the sill beside the hatch: the stalk first (b 0 → 0.55), two leaves unfold (0.25 → 0.65), a green bud
  // at the top, then the gold head opens (0.45 → 1) with its brown centre and a tiny ring in the pair colour (light); b > 1 pops.
  function drawFiddlehead(ctx, size, colour, b, t) {
    b = clamp(num(b, 0), 0, 1.3); if (!(b >= 0.01)) return;
    size = Math.max(4, num(size, 60));
    t = num(t, (typeof Date !== 'undefined' ? Date.now() / 1000 : 0));
    var c = (COLORS[colour] || isHex(colour)) ? col(colour) : COLORS.pink;
    var e = 1 - Math.pow(1 - Math.min(1, b), 2), over = Math.max(0, b - 1), pop = over > 0 ? Math.sin(over / 0.2 * Math.PI) * 0.08 : 0;
    var s = size, lw = Math.max(1, 0.03 * s);
    var H = 0.64 * s * smooth(e / 0.55), sway = 0.035 * s * Math.sin(t * 1.6) * smooth(e / 0.5);
    var hx = sway, hy = -H;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // a little tuft of straw at the foot
    ell(ctx, 0, 0, 0.13 * s * (0.5 + 0.5 * e), 0.03 * s, 0); ctx.fillStyle = NOOK.straw; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.5 * lw); ctx.strokeStyle = rgba(INKC, 0.55); ctx.stroke();
    if (H > 0.5) {
      // the stalk (ink, then sage)
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-0.04 * s, -0.5 * H, hx, hy);
      ctx.lineWidth = Math.max(2.4, 0.075 * s) + 1.4 * lw; ctx.strokeStyle = INKC; ctx.stroke();
      ctx.lineWidth = Math.max(1.4, 0.075 * s); ctx.strokeStyle = LEAFC.base; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.012 * s, -0.02 * s); ctx.quadraticCurveTo(-0.05 * s, -0.5 * H, hx - 0.015 * s, hy + 0.02 * s);
      ctx.lineWidth = Math.max(0.6, 0.02 * s); ctx.strokeStyle = rgba(LEAFC.light, 0.9); ctx.stroke();
      // two leaves
      var lk = smooth((e - 0.25) / 0.4);
      if (lk > 0.01) {
        [[-0.3, 1, -0.55], [-0.46, -1, Math.PI + 0.5]].forEach(function (L) {
          var yy = L[0] * s * (H / (0.64 * s)), xx = -0.03 * s * (yy / -H || 0);
          ctx.save(); ctx.translate(xx, yy); ctx.rotate(L[2] + (1 - lk) * 0.9 * L[1]);
          leaflet(ctx, 0.26 * s * lk, 0.42); ctx.fillStyle = LEAFC.base; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.7 * lw); ctx.strokeStyle = INKC; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0.03 * s * lk, 0); ctx.lineTo(0.2 * s * lk, 0); ctx.lineWidth = Math.max(0.6, 0.35 * lw); ctx.strokeStyle = LEAFC.dark; ctx.stroke();
          ctx.restore();
        });
      }
    }
    var hk = smooth((e - 0.45) / 0.5) * (1 + pop);
    if (H > 0.2 * s) {
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(sway / s * 2);
      var Rp = 0.27 * s * hk;
      if (hk < 0.999) {   // the green bud
        var br = 0.085 * s * (1 - 0.6 * hk);
        ctx.beginPath(); ctx.arc(0, 0, br, 0, Math.PI * 2); ctx.fillStyle = LEAFC.dark; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.7 * lw); ctx.strokeStyle = INKC; ctx.stroke();
      }
      if (Rp > 1.2) {
        // back petals (shade), front petals (gold), both in one path each
        for (var pass = 0; pass < 2; pass++) {
          var n = 12, off = pass ? 0 : Math.PI / n, pr = pass ? Rp : Rp * 1.04, pw = pass ? 0.3 : 0.34;
          ctx.beginPath();
          for (var i = 0; i < n; i++) {
            var a = off + i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r0 = 0.32 * Rp;
            ctx.moveTo(ca * r0, sa * r0);
            ctx.quadraticCurveTo(ca * pr * 0.6 - sa * pr * pw, sa * pr * 0.6 + ca * pr * pw, ca * pr, sa * pr);
            ctx.quadraticCurveTo(ca * pr * 0.6 + sa * pr * pw, sa * pr * 0.6 - ca * pr * pw, ca * r0, sa * r0);
          }
          ctx.fillStyle = pass ? SUN.petal : SUN.petalShade; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = INKC; ctx.stroke();
        }
        // a light streak on the top petals
        ctx.beginPath(); ctx.arc(0, 0, 0.66 * Rp, Math.PI * 1.15, Math.PI * 1.55); ctx.lineWidth = Math.max(0.8, 0.06 * Rp); ctx.strokeStyle = rgba(SUN.petalLight, 0.9); ctx.stroke();
        // the centre: brown disc, seed dots, the ring in the pair colour
        var cr = 0.42 * Rp;
        ctx.beginPath(); ctx.arc(0, 0, cr, 0, Math.PI * 2);
        var cg = ctx.createRadialGradient(-0.3 * cr, -0.3 * cr, 0.1 * cr, 0, 0, cr); cg.addColorStop(0, SUN.centreLight); cg.addColorStop(1, SUN.centre);
        ctx.fillStyle = cg; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.7 * lw); ctx.strokeStyle = INKC; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 0.6 * cr, 0, Math.PI * 2); ctx.lineWidth = Math.max(1.6, 0.3 * cr) + Math.max(0.8, 0.1 * cr); ctx.strokeStyle = c.base; ctx.stroke();
        ctx.lineWidth = Math.max(1.2, 0.3 * cr); ctx.strokeStyle = c.light; ctx.stroke();
        ctx.fillStyle = SUN.centreDark;
        for (var k = 0; k < 6; k++) { var ak = k / 6 * Math.PI * 2 + 0.4; ctx.beginPath(); ctx.arc(Math.cos(ak) * 0.3 * cr, Math.sin(ak) * 0.3 * cr, Math.max(0.5, 0.07 * cr), 0, Math.PI * 2); ctx.fill(); }
        ctx.beginPath(); ctx.arc(-0.35 * cr, -0.4 * cr, 0.14 * cr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
      }
      ctx.restore();
    }
    if (b > 0.6) {   // a white glint while it pops
      var tws = 0.5 + 0.5 * Math.sin(t * 4.2 + size * 0.05);
      sparkle4(ctx, hx + 0.22 * s, hy - 0.16 * s, 0.07 * s * (0.4 + 0.6 * tws), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tws).toFixed(3) + ')'; ctx.fill();
      ctx.lineWidth = Math.max(0.5, 0.3 * lw); ctx.strokeStyle = rgba(SUN.petalShade, 0.7); ctx.stroke();
    }
    ctx.restore();
  }
  // base (x, y) = the sill top beside the hatch
  function drawFern(ctx, x, y, size, b, mood, colour, t) {
    b = clamp(num(b, 0), 0, 1.3); if (!(b >= 0.01)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); drawFiddlehead(ctx, size, colour, b, t); ctx.restore();
  }

  // ================================================================ the butterfly (drawButterfly)
  // wings in the pair colour (upper = the colour, lower = its light tint), white spots, ink outline, a dark body; ph = flap clock
  function drawFlutter(ctx, colorKey, size, phase) {
    var s = Math.max(4, num(size, 40)), f = num(phase, 0), c = col(colorKey);
    var k = 0.2 + 0.8 * Math.abs(Math.cos(f * 0.5)), tilt = 0.08 * Math.sin(f * 0.13), lw = Math.max(1.2, 0.045 * s);
    var body = '#4A3E48';
    function wingUp() {
      ctx.beginPath(); ctx.moveTo(0.02 * s, -0.05 * s);
      ctx.bezierCurveTo(0.08 * s, -0.4 * s, 0.42 * s, -0.5 * s, 0.5 * s, -0.32 * s);
      ctx.bezierCurveTo(0.56 * s, -0.16 * s, 0.4 * s, -0.02 * s, 0.03 * s, 0.03 * s);
      ctx.closePath();
    }
    function wingLo() {
      ctx.beginPath(); ctx.moveTo(0.03 * s, 0.02 * s);
      ctx.bezierCurveTo(0.32 * s, 0.02 * s, 0.42 * s, 0.2 * s, 0.34 * s, 0.33 * s);
      ctx.bezierCurveTo(0.26 * s, 0.44 * s, 0.08 * s, 0.34 * s, 0.02 * s, 0.11 * s);
      ctx.closePath();
    }
    ctx.save(); ctx.rotate(tilt); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (var side = -1; side <= 1; side += 2) {
      ctx.save(); ctx.scale(side * k, 1);
      // a soft white edge behind so it reads on the sky and the red wall
      wingLo(); ctx.lineWidth = lw * 2.6; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
      wingUp(); ctx.stroke();
      wingLo(); ctx.fillStyle = c.light; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
      ell(ctx, 0.2 * s, 0.2 * s, 0.055 * s, 0.05 * s, 0); ctx.fillStyle = c.base; ctx.fill();
      wingUp(); ctx.fillStyle = c.base; ctx.fill();
      ctx.save(); wingUp(); ctx.clip();
      ell(ctx, 0.14 * s, -0.14 * s, 0.16 * s, 0.12 * s, -0.5); ctx.fillStyle = rgba(c.light, 0.8); ctx.fill();
      ell(ctx, 0.42 * s, -0.34 * s, 0.12 * s, 0.1 * s, -0.4); ctx.fillStyle = rgba(c.dark, 0.35); ctx.fill();
      ctx.restore();
      wingUp(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
      ell(ctx, 0.33 * s, -0.27 * s, 0.065 * s, 0.055 * s, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.5 * lw); ctx.stroke();
      ctx.restore();
    }
    // antennae + body
    ctx.lineWidth = Math.max(1, 0.5 * lw); ctx.strokeStyle = INKC;
    [-1, 1].forEach(function (sd) {
      ctx.beginPath(); ctx.moveTo(sd * 0.02 * s, -0.2 * s); ctx.quadraticCurveTo(sd * 0.05 * s, -0.36 * s, sd * 0.14 * s, -0.4 * s); ctx.stroke();
      ctx.beginPath(); ctx.arc(sd * 0.14 * s, -0.4 * s, Math.max(1.1, 0.03 * s), 0, Math.PI * 2); ctx.fillStyle = INKC; ctx.fill();
    });
    ell(ctx, 0, 0.05 * s, 0.055 * s, 0.24 * s, 0); ctx.fillStyle = body; ctx.fill(); ctx.lineWidth = Math.max(1, 0.6 * lw); ctx.strokeStyle = INKC; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -0.2 * s, 0.07 * s, 0, Math.PI * 2); ctx.fillStyle = body; ctx.fill(); ctx.stroke();
    ell(ctx, -0.018 * s, -0.03 * s, 0.016 * s, 0.08 * s, 0); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    ctx.restore();
  }
  // ================================================================ public: the barn wall
  function isPastel(hex) { return isHex(hex) && lum(hex) > 0.45 && saturation(hex) < 0.75; }
  function firstHex() { for (var i = 0; i < arguments.length; i++) if (isHex(arguments[i])) return arguments[i]; return null; }
  function siteCols(tree, mood) {
    tree = tree || {};
    var src = firstHex(tree.ice, tree.bark, tree.frame, tree.rock);
    var keyed = [tree.ice, tree.bark, tree.frame, tree.rock].filter(function (v) { return typeof v === 'string' && !isHex(v); })[0];
    var kind = KINDS.indexOf(tree.kind) >= 0 ? tree.kind : KIND_ALIAS[tree.kind] || KINDS[Math.abs(num(tree.seed, 0) | 0) % 3];
    var p = keyed != null && BARNS[String(keyed).toLowerCase()] ? BARNS[String(keyed).toLowerCase()] : BARNS[kind];
    var base = p[0], dark = p[1];
    if (src) { base = mix(base, src, 0.08); dark = mix(dark, src, 0.08); }   // the world's colour only TINTS the barn red
    var se = clamp(num(mood, 0) | 0, 0, 3), mt = MOOD_TINT[se];
    var tint = function (cc, k) { return mix(cc, mt[0], mt[1] * (k == null ? 1 : k)); };
    var ledgeSrc = firstHex(tree.ledge, tree.rail, tree.moss);
    var sill = tint(ledgeSrc ? mix(BARN.sill, ledgeSrc, 0.05) : BARN.sill, 0.6);
    var flag = isHex(tree.flag) ? mix(tree.flag, '#F3E6D8', 0.62) : isPastel(tree.flower) ? mix(tree.flower, '#F3E6D8', 0.3) : null;
    var T = {
      red: tint(base), redLight: tint(mix(base, BARN.light, 0.7)), redDark: tint(dark), streak: tint(BARN.light), plank: tint(dark),
      sill: sill, sillShade: tint(BARN.sillShade, 0.6), under: tint(BARN.under, 0.8),
      roof: tint(BARN.roof, 0.7), roofDark: tint(BARN.roofDark, 0.7), roofLight: tint(BARN.roofLight, 0.7), fascia: tint(BARN.fascia, 0.5),
      box: tint(BARN.box, 0.8), boxDark: tint(BARN.boxDark, 0.8), boxLight: tint(BARN.boxLight, 0.8),
      trim: tint(BARN.trim, 0.5), trimShade: tint(BARN.trimShade, 0.6), stone: tint(BARN.stone, 0.8), stoneDark: tint(BARN.stoneDark, 0.8), stoneLight: tint(BARN.stoneLight, 0.8),
      leaf: tint(LEAFC.base, 0.8), leafDark: tint(LEAFC.dark, 0.8), leafLight: tint(LEAFC.light, 0.8), daisy: tint(DAISY.petal, 0.4), daisyC: tint(DAISY.centre, 0.5),
      hay: tint('#E3C888', 0.7), hayDark: tint('#B8974E', 0.7),
      line: se === 2 ? mix(INKC, '#4A5866', 0.2) : INKC, paper: WALLS[se][0], accent: WALLS[se][1], flag: flag, pad: PADGLOW,
      flags: FLAGS.map(function (cc) { return tint(cc, 0.5); }),
      wet: se === 2 ? 1 : se === 3 ? 0.4 : 0, kind: kind, seed: num(tree.seed, 1) >>> 0, season: se, mood: se
    };
    if (flag) T.flags[0] = tint(flag, 0.5);
    // old names (tests / shared code)
    T.ice = T.red; T.iceLight = T.redLight; T.iceShade = T.redDark; T.joint = T.plank; T.deep = T.under;
    T.frame = T.red; T.frameLight = T.redLight; T.frameDark = T.redDark; T.dark = T.redDark; T.wall = T.red; T.wallLight = T.redLight; T.wallDark = T.redDark;
    T.slab = T.sill; T.slabDark = T.sillShade; T.snow = T.sill; T.snowShade = T.sillShade;
    T.rail = T.sill; T.railTop = T.sill; T.railDark = T.sillShade; T.ledge = T.sill; T.ledgeTop = T.sill; T.ledgeDark = T.sillShade;
    T.pylon = T.trim; T.pillar = T.trim; T.pylonLight = T.trim; T.pylonDark = T.trimShade; T.pillarLight = T.trim;
    T.bark = T.red; T.barkDark = T.redDark; T.branch = T.sill; T.moss = T.leaf; T.liana = tint(TWINE.base, 0.6);
    T.pine = [T.leaf, T.leafDark, T.leafLight]; T.pineDark = T.leafDark; T.crest = T.pine; T.crestDark = [T.pineDark]; T.blossom = T.flags;
    T.icicle = T.sill; T.icicleShade = T.sillShade;
    return T;
  }
  function inferPods(R, row, idx, rect) {
    if (row.pods) return row.pods;
    if (rect && Array.isArray(rect.pods) && Array.isArray(rect.pods[idx])) return rect.pods[idx].filter(function (x) { return isFinite(+x); }).map(Number);
    // the world's grid: hatches start at x + pad, gap = max(18, 0.16·cw)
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
    R.lift = 0;                                                            // the sill top IS row.y (hatches stand on it)
    R.th = num(rect.railH, 0) > 2 ? num(rect.railH, 0) : Math.max(7, 0.13 * R.cw);   // the sill board (top + front)
    R.back = 0.03 * R.cw; R.front = 0.015 * R.cw;                          // the flat sill top: row.y − back … row.y + front
    R.drip = 0.09 * R.cw;                                                  // the flower box under the sill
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
    // the roof band (roofH) above rect.y: shingles + a cream fascia at the eave; the wall starts under it
    R.aTop = R.y - R.roofH; R.aBot = R.y + 0.02 * R.cw;
    R.wallTop = R.y - 0.3 * R.roofH;
    R.crestH = R.roofH;
    R.crestTop = R.aTop - 0.2 * R.cw;   // the tip of the little rooster vane
    return R;
  }
  function pillarSpec(R, side) {   // the cream corner trim boards [outer x, inner x]; the inner edge never reaches a hatch (hatches start at x + pad)
    var inner = side < 0 ? R.x + 0.62 * R.pad : R.x + R.w - 0.62 * R.pad, wd = Math.max(12, 0.7 * R.pad);
    return { side: side, x0: side < 0 ? inner - wd : inner, x1: side < 0 ? inner : inner + wd, inner: inner, wd: wd, top: R.wallTop };
  }
  function daisy(ctx, x, y, r, T, lw) {   // a tiny white daisy (flower box)
    ctx.beginPath();
    for (var i = 0; i < 5; i++) { var a = i / 5 * Math.PI * 2 - Math.PI / 2; ctx.moveTo(x + Math.cos(a) * r * 1.5 + r * 0.55, y + Math.sin(a) * r * 1.5); ctx.arc(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, r * 0.55, 0, Math.PI * 2); }
    ctx.fillStyle = T.daisy; ctx.fill(); ctx.lineWidth = Math.max(0.5, 0.35 * lw); ctx.strokeStyle = DAISY.line; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI * 2); ctx.fillStyle = T.daisyC; ctx.fill(); ctx.stroke();
  }
  function grassTuft(ctx, x, y, s, T, q, lw) {
    ctx.beginPath();
    for (var i = 0; i < 4; i++) {
      var bx = x + (i - 1.5) * 0.22 * s, tipx = bx + (q() - 0.4) * 0.4 * s, tipy = y - (0.6 + 0.5 * q()) * s;
      ctx.moveTo(bx - 0.08 * s, y); ctx.quadraticCurveTo(bx, y - 0.4 * s, tipx, tipy); ctx.quadraticCurveTo(bx + 0.04 * s, y - 0.35 * s, bx + 0.1 * s, y);
    }
    ctx.closePath(); ctx.fillStyle = T.leaf; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.45 * lw); ctx.strokeStyle = T.leafDark; ctx.stroke();
  }
  function hayBale(ctx, x, y, bw, bh, T, lw) {   // a square hay bale, bottom-left (x, y)
    rr(ctx, x, y - bh, bw, bh, 0.12 * bh);
    var g = ctx.createLinearGradient(0, y - bh, 0, y); g.addColorStop(0, mix(T.hay, '#FFFFFF', 0.25)); g.addColorStop(1, T.hay);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.save(); rr(ctx, x, y - bh, bw, bh, 0.12 * bh); ctx.clip();
    ctx.lineWidth = Math.max(0.6, 0.5 * lw); ctx.strokeStyle = rgba(T.hayDark, 0.8);
    for (var k = 0; k < 9; k++) { var yy = y - bh + bh * (k + 0.5) / 9; ctx.beginPath(); ctx.moveTo(x + 0.04 * bw, yy); ctx.lineTo(x + 0.96 * bw, yy + (k % 2 ? 0.02 : -0.02) * bh); ctx.stroke(); }
    ctx.restore();
    ctx.lineWidth = Math.max(1.2, 0.05 * bh); ctx.strokeStyle = T.hayDark;
    [0.3, 0.7].forEach(function (k) { ctx.beginPath(); ctx.moveTo(x + k * bw, y - bh); ctx.lineTo(x + k * bw, y); ctx.stroke(); });
  }
  function paintSite(ctx, R, T) {
    var q = rng(T.seed * 7919 + 13), lw = clamp(R.cw / 46, 1.5, 3), cw = R.cw;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var last = R.rows.length ? Math.max.apply(null, R.rows.map(function (r) { return r.y; })) : R.y + 0.6 * R.h;
    var wx0 = PL.x0, wx1 = PR.x1, wtop = R.wallTop, wbot = R.ground + 1;
    var W = wx1 - wx0, H = wbot - wtop, i;
    // ---- 1. the wall: vertical red planks
    ctx.fillStyle = T.red; ctx.fillRect(wx0, wtop, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(wx0, wtop, W, H); ctx.clip();
    var pw = T.kind === 'wide' ? 0.27 * cw : T.kind === 'boards' ? 0.22 * cw : 0.17 * cw;
    for (var x = wx0 + 0.3 * pw, k = 0; x < wx1; x += pw, k++) {
      var tone = q();
      if (tone < 0.3) { ctx.fillStyle = rgba(T.redDark, 0.22); ctx.fillRect(x, wtop, pw, H); }
      else if (tone > 0.75) { ctx.fillStyle = rgba(T.redLight, 0.3); ctx.fillRect(x, wtop, pw, H); }
      ctx.fillStyle = rgba(T.streak, 0.45); ctx.fillRect(x + 0.1 * pw, wtop, Math.max(1, 0.06 * pw), H);   // a soft light streak
      ctx.beginPath(); ctx.moveTo(x, wtop); ctx.lineTo(x, wbot); ctx.lineWidth = Math.max(1.2, 0.02 * cw); ctx.strokeStyle = T.plank; ctx.stroke();
      if (T.kind === 'boards') {   // a batten over the seam
        ctx.fillStyle = T.redLight; ctx.fillRect(x - 0.025 * cw, wtop, 0.05 * cw, H);
        ctx.fillStyle = rgba(T.redDark, 0.55); ctx.fillRect(x + 0.025 * cw, wtop, 0.012 * cw, H);
      }
      // nail pairs + the odd knot
      ctx.fillStyle = rgba(T.redDark, 0.9);
      for (var ny = wtop + 0.4 * cw + q() * 0.3 * cw; ny < wbot; ny += 1.2 * cw) { ctx.beginPath(); ctx.arc(x + 0.5 * pw, ny, Math.max(0.8, 0.012 * cw), 0, Math.PI * 2); ctx.fill(); }
      if (q() < 0.25) { ell(ctx, x + pw * (0.3 + 0.4 * q()), wtop + H * q(), 0.03 * cw, 0.055 * cw, 0); ctx.lineWidth = Math.max(0.8, 0.012 * cw); ctx.strokeStyle = rgba(T.redDark, 0.8); ctx.stroke(); }
    }
    if (T.wet > 0) {   // rain: darker wet streaks and a sheen
      for (i = 0; i < Math.round(W / (0.5 * cw)); i++) {
        var sx = wx0 + q() * W, sl = (0.4 + 0.8 * q()) * cw, sy = wtop + q() * (H - sl);
        var sg = ctx.createLinearGradient(0, sy, 0, sy + sl); sg.addColorStop(0, rgba(T.redDark, 0)); sg.addColorStop(0.5, rgba(T.redDark, 0.35 * T.wet)); sg.addColorStop(1, rgba(T.redDark, 0));
        ctx.fillStyle = sg; ctx.fillRect(sx, sy, 0.03 * cw, sl);
      }
    }
    // soft shade under the roof
    var tg = ctx.createLinearGradient(0, wtop, 0, R.y + 0.45 * cw); tg.addColorStop(0, rgba('#3C1E18', 0.42)); tg.addColorStop(1, rgba('#3C1E18', 0));
    ctx.fillStyle = tg; ctx.fillRect(wx0, wtop, W, R.y + 0.45 * cw - wtop);
    ctx.restore();
    // ---- 2. the cream corner trim boards (in the pad, never under a hatch)
    [PL, PR].forEach(function (P) {
      var x0 = P.x0, x1 = P.x1;
      ctx.fillStyle = T.trim; ctx.fillRect(x0, wtop, x1 - x0, H);
      ctx.fillStyle = rgba(T.trimShade, 0.95); ctx.fillRect(P.side < 0 ? x1 - 0.2 * (x1 - x0) : x0, wtop, 0.2 * (x1 - x0), H);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(P.side < 0 ? x0 + 0.15 * (x1 - x0) : x0 + 0.35 * (x1 - x0), wtop, 0.1 * (x1 - x0), H);
      ctx.beginPath(); ctx.rect(x0, wtop, x1 - x0, H); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    });
    ctx.beginPath(); ctx.rect(wx0, wtop, W, H); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // ---- 3. the stone footing + a cream trim board above it
    var fh = 0.14 * cw, fy = wbot - fh;
    ctx.fillStyle = T.stone; ctx.fillRect(wx0 - 0.04 * cw, fy, W + 0.08 * cw, fh + 2);
    ctx.save(); ctx.beginPath(); ctx.rect(wx0 - 0.04 * cw, fy, W + 0.08 * cw, fh + 2); ctx.clip();
    for (var rowk = 0; rowk < 2; rowk++) for (var sx2 = wx0 - 0.04 * cw - (rowk ? 0.12 * cw : 0); sx2 < wx1 + 0.1 * cw; sx2 += 0.26 * cw) {
      var sw2 = (0.2 + 0.06 * q()) * cw;
      rr(ctx, sx2 + 0.02 * cw, fy + rowk * 0.5 * fh + 0.012 * cw, sw2, 0.5 * fh - 0.02 * cw, 0.04 * cw);
      ctx.fillStyle = q() < 0.5 ? T.stoneLight : mix(T.stone, T.stoneLight, 0.4); ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.5 * lw); ctx.strokeStyle = T.stoneDark; ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); ctx.rect(wx0 - 0.04 * cw, fy, W + 0.08 * cw, fh + 2); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    rr(ctx, wx0 - 0.03 * cw, fy - 0.05 * cw, W + 0.06 * cw, 0.06 * cw, 0.02 * cw); ctx.fillStyle = T.trim; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // ---- 4. portrait: hay bales fill a tall empty wall under the lowest sill
    var ix0 = PL.inner + 0.2 * R.pad, ix1 = PR.inner - 0.2 * R.pad;
    var sillBot = R.rows.length ? last + R.front + R.th + R.drip + 0.1 * cw : R.y, room = fy - 0.05 * cw - sillBot;
    if (R.rows.length && room > 0.4 * cw) {
      var lq = rng(T.seed * 131 + 7), bs = Math.min(0.5 * cw, 0.8 * room), bx = ix0 + (ix1 - ix0) * (0.12 + 0.2 * lq()), by = fy - 0.05 * cw;
      hayBale(ctx, bx, by, 1.5 * bs, bs, T, lw);
      hayBale(ctx, bx + 1.5 * bs + 0.04 * cw, by, 1.5 * bs, bs, T, lw);
      if (room > 2.3 * bs) hayBale(ctx, bx + 0.75 * bs, by - bs - 0.02 * cw, 1.5 * bs, bs, T, lw);
    }
    // ---- 5. the sills (top flat at row.y), one per row, with a daisy flower box under each
    R.rows.forEach(function (row, ri) {
      var e0 = Math.max(row.e0, wx0 + 0.02 * cw), e1 = Math.min(row.e1, wx1 - 0.02 * cw);
      var yb = row.y - R.back, yf = row.y + R.front, th = R.th, sb = yf + 0.62 * th, rq = rng(T.seed * 17 + ri * 101 + 3);
      // the flower box (hangs under the sill), its shadow on the wall
      var bx0 = e0 + 0.12 * cw, bx1 = e1 - 0.12 * cw, bt = sb + 0.1 * th, bh = R.drip;
      var sg3 = ctx.createLinearGradient(0, bt + bh, 0, bt + bh + 0.16 * cw); sg3.addColorStop(0, rgba('#3C1E18', 0.32)); sg3.addColorStop(1, rgba('#3C1E18', 0));
      ctx.fillStyle = sg3; ctx.fillRect(bx0, bt + bh, bx1 - bx0, 0.16 * cw);
      // leaves + daisies peeking out along the box top (behind its front board)
      var pods = row.pods.slice().sort(function (a, b) { return a - b; });
      ctx.fillStyle = T.leaf;
      for (var lx = bx0 + 0.06 * cw; lx < bx1 - 0.05 * cw; lx += 0.09 * cw) {
        ctx.beginPath(); ell(ctx, lx, bt + 0.01 * cw, 0.05 * cw, 0.028 * cw, (rq() - 0.5) * 0.8); ctx.fillStyle = rq() < 0.5 ? T.leaf : T.leafLight; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.45 * lw); ctx.strokeStyle = T.line; ctx.stroke();
      }
      rr(ctx, bx0, bt, bx1 - bx0, bh, 0.02 * cw);
      var bg = ctx.createLinearGradient(0, bt, 0, bt + bh); bg.addColorStop(0, T.boxLight); bg.addColorStop(1, T.box);
      ctx.fillStyle = bg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx0 + 0.02 * cw, bt + 0.5 * bh); ctx.lineTo(bx1 - 0.02 * cw, bt + 0.5 * bh); ctx.lineWidth = Math.max(0.8, 0.5 * lw); ctx.strokeStyle = T.boxDark; ctx.stroke();
      for (var dx = bx0 + 0.09 * cw + rq() * 0.05 * cw; dx < bx1 - 0.06 * cw; dx += (0.16 + 0.06 * rq()) * cw) daisy(ctx, dx, bt + 0.005 * cw, 0.025 * cw, T, lw);
      // the sill board: flat top (lighter), front face, brown shadow under it
      ctx.fillStyle = rgba('#3C1E18', 0.4); ctx.fillRect(e0 + 0.03 * cw, sb, e1 - e0 - 0.06 * cw, 0.1 * th);
      rr(ctx, e0, yb, e1 - e0, sb - yb, 0.025 * cw);
      var lg = ctx.createLinearGradient(0, yb, 0, sb); lg.addColorStop(0, mix(T.sill, '#FFFFFF', 0.4)); lg.addColorStop(0.35, T.sill); lg.addColorStop(1, T.sillShade);
      ctx.fillStyle = lg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(e0 + 0.03 * cw, yf + 0.05 * th); ctx.lineTo(e1 - 0.03 * cw, yf + 0.05 * th); ctx.lineWidth = Math.max(0.8, 0.5 * lw); ctx.strokeStyle = rgba(T.sillShade, 0.9); ctx.stroke();
      ctx.fillStyle = T.under; ctx.fillRect(e0 + 0.05 * cw, sb - 0.5, e1 - e0 - 0.1 * cw, Math.max(1.5, 0.08 * th));
      // soft warm contact shadows under the hatches
      pods.forEach(function (px) { ell(ctx, px, row.y, 0.4 * cw, Math.max(1.5, 0.02 * cw), 0); ctx.fillStyle = rgba('#8C5A44', 0.25); ctx.fill(); });
      if (T.wet > 0.5) {   // drips on the sill's front edge
        for (var dk = 0; dk < 4; dk++) { var ddx = e0 + (e1 - e0) * (0.15 + 0.23 * dk + 0.05 * rq()); ell(ctx, ddx, sb + 0.02 * cw, 0.01 * cw, 0.016 * cw, 0); ctx.fillStyle = 'rgba(220,234,242,0.85)'; ctx.fill(); }
      }
    });
    // ---- 6. grass tufts along the foot, beyond the barn ends too
    for (var gx = wx0 - 0.3 * cw; gx < wx1 + 0.3 * cw; gx += (0.3 + 0.35 * q()) * cw) grassTuft(ctx, gx, wbot + 2, (0.11 + 0.06 * q()) * cw, T, q, lw);
    // ---- 7. the roof band (roofH above rect.y): a dark shingle band, a cream fascia at the eave, a round hay-loft vent, a vane
    var rx0 = wx0 - 0.18 * cw, rx1 = wx1 + 0.18 * cw, rt = R.aTop, re = R.aBot, fas = Math.max(5, 0.07 * cw), inset = 0.2 * cw;
    function roof() { ctx.beginPath(); roundPoly(ctx, [[rx0 + inset, rt], [rx1 - inset, rt], [rx1, re - fas], [rx0, re - fas]], [0.03 * cw, 0.03 * cw, 0.02 * cw, 0.02 * cw]); }
    roof();
    var rg = ctx.createLinearGradient(0, rt, 0, re); rg.addColorStop(0, T.roofLight); rg.addColorStop(1, T.roof);
    ctx.fillStyle = rg; ctx.fill();
    ctx.save(); roof(); ctx.clip();
    var nrow = Math.max(2, Math.round((re - fas - rt) / (0.12 * cw))), rh = (re - fas - rt) / nrow, sw = 0.16 * cw;
    for (var rk = 0; rk < nrow; rk++) {
      var yy = rt + rh * (rk + 1);
      ctx.beginPath(); ctx.moveTo(rx0, yy);
      for (var xx = rx0 - (rk % 2 ? sw / 2 : 0); xx < rx1 + sw; xx += sw) ctx.quadraticCurveTo(xx + sw / 2, yy + 0.35 * rh, xx + sw, yy);
      ctx.lineWidth = Math.max(1, 0.5 * lw); ctx.strokeStyle = T.roofDark; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(rx0, yy - rh + 0.2 * rh); ctx.lineTo(rx1, yy - rh + 0.2 * rh); ctx.lineWidth = Math.max(0.6, 0.3 * lw); ctx.strokeStyle = rgba(T.roofLight, 0.7); ctx.stroke();
    }
    if (T.wet > 0) { ctx.fillStyle = rgba('#FFFFFF', 0.08 + 0.08 * T.wet); ctx.fillRect(rx0, rt, rx1 - rx0, 0.35 * (re - rt)); }
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(rx0 + inset + 0.03 * cw, rt + Math.max(1.5, 0.025 * cw)); ctx.lineTo(rx1 - inset - 0.03 * cw, rt + Math.max(1.5, 0.025 * cw)); ctx.lineWidth = Math.max(1.2, 0.03 * cw); ctx.strokeStyle = T.roofLight; ctx.stroke();
    roof(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    rr(ctx, rx0 - 0.02 * cw, re - fas, rx1 - rx0 + 0.04 * cw, fas, 0.02 * cw);
    var fg2 = ctx.createLinearGradient(0, re - fas, 0, re); fg2.addColorStop(0, mix(T.fascia, '#FFFFFF', 0.3)); fg2.addColorStop(1, T.trimShade);
    ctx.fillStyle = fg2; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // the round hay-loft vent (cream ring, red louvres) in the middle of the roof band
    var vx = (rx0 + rx1) / 2, vy = (rt + re - fas) / 2, vr = Math.min(0.42 * (re - fas - rt), 0.16 * cw);
    if (vr > 3) {
      ctx.beginPath(); ctx.arc(vx, vy, vr, 0, Math.PI * 2); ctx.fillStyle = T.trim; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      ctx.beginPath(); ctx.arc(vx, vy, 0.72 * vr, 0, Math.PI * 2); ctx.fillStyle = mix(T.roofDark, '#3A2A26', 0.3); ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.arc(vx, vy, 0.72 * vr, 0, Math.PI * 2); ctx.clip();
      ctx.lineWidth = Math.max(1, 0.14 * vr); ctx.strokeStyle = T.trimShade;
      for (var lv = -2; lv <= 2; lv++) { ctx.beginPath(); ctx.moveTo(vx - vr, vy + lv * 0.3 * vr + 0.05 * vr); ctx.lineTo(vx + vr, vy + lv * 0.3 * vr - 0.05 * vr); ctx.stroke(); }
      ctx.restore();
      ell(ctx, vx - 0.35 * vr, vy - 0.55 * vr, 0.18 * vr, 0.08 * vr, -0.5); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    }
    // the little rooster weather vane on the roof top (ink silhouette)
    var wvx = rx1 - inset - 0.35 * cw, wvy = rt, vs = 0.2 * cw;
    ctx.beginPath(); ctx.moveTo(wvx, wvy); ctx.lineTo(wvx, wvy - 0.55 * vs); ctx.lineWidth = Math.max(1.2, 0.02 * cw); ctx.strokeStyle = T.line; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wvx - 0.5 * vs, wvy - 0.42 * vs); ctx.lineTo(wvx + 0.5 * vs, wvy - 0.42 * vs); ctx.lineWidth = Math.max(1, 0.012 * cw); ctx.stroke();
    poly(ctx, [[wvx + 0.5 * vs, wvy - 0.42 * vs], [wvx + 0.38 * vs, wvy - 0.49 * vs], [wvx + 0.38 * vs, wvy - 0.35 * vs]]); ctx.fillStyle = T.line; ctx.fill();
    ctx.save(); ctx.translate(wvx, wvy - 0.62 * vs); ctx.scale(vs, vs);
    ctx.beginPath(); ctx.moveTo(-0.32, 0.02); ctx.quadraticCurveTo(-0.45, -0.3, -0.28, -0.42); ctx.quadraticCurveTo(-0.22, -0.2, -0.12, -0.12);   // the tail
    ctx.quadraticCurveTo(0.02, -0.2, 0.12, -0.16); ctx.lineTo(0.16, -0.34); ctx.quadraticCurveTo(0.2, -0.42, 0.26, -0.38); ctx.lineTo(0.34, -0.3);   // back, neck, comb
    ctx.lineTo(0.26, -0.26); ctx.lineTo(0.26, -0.12); ctx.quadraticCurveTo(0.24, 0.06, 0.02, 0.06); ctx.lineTo(0.02, 0.12); ctx.lineTo(-0.04, 0.12); ctx.lineTo(-0.04, 0.05);
    ctx.quadraticCurveTo(-0.22, 0.06, -0.32, 0.02); ctx.closePath();
    ctx.fillStyle = T.line; ctx.fill();
    ctx.restore();
    if (T.flag) {   // one soft pennant on the roof's left end
      var fx = rx0 + inset + 0.3 * cw, fy0 = rt;
      ctx.beginPath(); ctx.moveTo(fx, fy0); ctx.lineTo(fx, fy0 - 0.3 * cw); ctx.lineWidth = Math.max(1.2, 0.02 * cw); ctx.strokeStyle = '#8A7A6A'; ctx.stroke();
      poly(ctx, [[fx, fy0 - 0.3 * cw], [fx + 0.2 * cw, fy0 - 0.24 * cw], [fx, fy0 - 0.18 * cw]]); ctx.fillStyle = T.flags[0]; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = T.line; ctx.stroke();
    }
  }
  // live glints twinkling on the sills and the roof (sunny / rainbow bright, breezy a few, rain none)
  function glintSpots(R, T) {
    var q = rng(T.seed * 97 + 5), out = [], n = T.mood === 2 ? 0 : T.mood === 1 ? 3 : 6;
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1), x0 = PL.x0, x1 = PR.x1;
    for (var i = 0; i < n; i++) {
      var onSill = R.rows.length && i % 2, row = onSill ? R.rows[i % R.rows.length] : null;
      out.push({ x: row ? row.e0 + (row.e1 - row.e0) * q() : x0 + (x1 - x0) * q(), y: row ? row.y - R.back + 0.02 * R.cw : R.aTop + (0.1 + 0.3 * q()) * R.roofH, ph: q() * 6.28, r: (0.025 + 0.02 * q()) * R.cw });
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
    R.rows.forEach(function (r) { bot = Math.max(bot, r.y + R.front + R.th + R.drip + 0.3 * R.cw + 4); });
    return { x: bx, y: by, w: Math.ceil(x1 + 12 - bx), h: Math.ceil(bot - by) };
  }
  function paintSiteAt(c, R, T, night) {
    var Bd = siteBounds(R);
    c.save(); c.translate(-Bd.x, -Bd.y); paintSite(c, R, T); c.restore();
    if (night) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(200,210,228,0.22)'; c.fillRect(0, 0, Bd.w, Bd.h); c.restore(); }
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
  // the hatches' bottom line of a row = the sill top (flat)
  function vineY(row) { return row ? num(row.y, 0) : 0; }
  function railY(row) { return row ? num(row.y, 0) : 0; }
  function drawPad(ctx, x, y, w, opt) {   // a soft warm contact shadow on the sill under a hatch
    opt = opt || {};
    x = num(x, 0); y = num(y, 0); w = Math.max(8, num(w, 120));
    var lt = clamp(num(opt.light, 0), 0, 1);
    ctx.save();
    if (lt > 0.01) {
      var g = ctx.createRadialGradient(x, y, 0.05 * w, x, y, 0.55 * w);
      g.addColorStop(0, rgba(GOLDGLOW, 0.45 * lt)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ell(ctx, x, y, 0.55 * w, 0.1 * w, 0); ctx.fill();
    }
    ell(ctx, x, y, 0.4 * w, Math.max(1.5, 0.025 * w), 0); ctx.fillStyle = 'rgba(92,52,36,0.24)'; ctx.fill();
    ctx.restore();
  }
  var glintCache = { key: null, items: null };
  function drawTree(ctx, rect, tree, opt) {
    opt = opt || {}; rect = rect || {};
    var mood = clamp(num(opt.mood != null ? opt.mood : opt.season, 0) | 0, 0, 3);
    var R = siteGeom(rect), T = siteCols(tree, mood);
    var light = clamp(num(opt.light, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1), t = num(opt.t, 0);
    var key = ['s', T.red, T.sill, T.flag, T.kind, T.seed, mood, Math.round(R.x), Math.round(R.y), Math.round(R.w), Math.round(R.h),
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
        ctx.fillStyle = rgba('#C8D2E4', 0.15 * night); ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
      }
    }
    // live: glints twinkling on the sills / roof
    var gk = key + '|g';
    if (glintCache.key !== gk) { glintCache.key = gk; glintCache.items = glintSpots(R, T); }
    var G = glintCache.items;
    for (var i = 0; i < G.length; i++) {
      var a = Math.max(0, Math.sin(t * (1.4 + 0.25 * (i % 4)) + G[i].ph));
      if (a < 0.05) continue;
      sparkle4(ctx, G[i].x, G[i].y, G[i].r * (0.5 + 0.5 * a), 0); ctx.fillStyle = rgba(LIGHTS[i % LIGHTS.length], 0.9 * a); ctx.fill();
    }
    if (light > 0.01) {   // cheer: a warm sun-gold glow over the wall
      var g = ctx.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.3, 0, R.x + R.w / 2, R.y + R.h * 0.3, Math.max(R.w, R.h) * 0.8);
      g.addColorStop(0, rgba('#FFF4CC', 0.3 * light)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
    }
    ctx.restore();
  }

  // ================================================================ the cheer bunting: gingham flags + daisies on a twine
  function drawGarland(ctx, x0, y0, x1, y1, t) {
    x0 = num(x0, 0); y0 = num(y0, 0); x1 = num(x1, x0 + 100); y1 = num(y1, y0); t = num(t, 0);
    var len = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), sag = Math.min(len * (0.035 + 0.005 * Math.sin(t * 1.4)), 22);
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag * 2;
    var fs = clamp(len / 16, 9, 26), n = Math.max(3, Math.floor(len / (fs * 1.1)));
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineWidth = Math.max(2.4, fs * 0.2); ctx.strokeStyle = TWINE.dark; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, fs * 0.1); ctx.strokeStyle = TWINE.base; ctx.stroke();
    var lw = Math.max(0.8, fs * 0.07);
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, a = 1 - u;
      var px = a * a * x0 + 2 * a * u * mx + u * u * x1, py = a * a * y0 + 2 * a * u * my + u * u * y1;
      var sw = Math.sin(t * 2.6 + i * 0.9) * 0.18, bob = Math.sin(t * 2 + i * 1.3) * fs * 0.08;
      ctx.save(); ctx.translate(px, py + bob); ctx.rotate(sw);
      if (i % 3 !== 2) {   // a little gingham pennant
        var fc = FLAGS[Math.floor(i * 2 / 3) % FLAGS.length], fw = fs * 0.5, fh = fs * 1.05;
        var tri = function () { ctx.beginPath(); roundPoly(ctx, [[-fw, 0], [fw, 0], [0, fh]], fs * 0.08); };
        tri(); ctx.fillStyle = mix(fc, '#FFFFFF', 0.45); ctx.fill();
        ctx.save(); tri(); ctx.clip();
        var gc = rgba(mix(fc, INKC, 0.22), 0.5), st = fs * 0.2;
        ctx.fillStyle = gc;
        for (var gx = -fw; gx < fw; gx += 2 * st) ctx.fillRect(gx, 0, st, fh);
        for (var gy = 0; gy < fh; gy += 2 * st) ctx.fillRect(-fw, gy, 2 * fw, st);
        ctx.restore();
        tri(); ctx.lineWidth = lw; ctx.strokeStyle = INKC; ctx.stroke();
      } else {   // a daisy
        ctx.translate(0, fs * 0.42); ctx.rotate(t * 0.6 + i);
        var dr = fs * 0.16;
        ctx.beginPath();
        for (var p = 0; p < 6; p++) { var an = p / 6 * Math.PI * 2; ctx.moveTo(Math.cos(an) * dr + dr * 0.6, Math.sin(an) * dr); ctx.arc(Math.cos(an) * dr, Math.sin(an) * dr, dr * 0.6, 0, Math.PI * 2); }
        ctx.fillStyle = DAISY.petal; ctx.fill(); ctx.lineWidth = Math.max(0.6, lw * 0.7); ctx.strokeStyle = INKC; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, dr * 0.6, 0, Math.PI * 2); ctx.fillStyle = DAISY.centre; ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  FD.DoorArt = {
    YELLOW_LINE: YELLOW_LINE, INK_LINE: INKC, NAVY: NAVY, COCOA: COCOA, SEAINK: SEAINK, FOREST: FOREST, INKC: INKC,
    COLORS: COLORS, SHAPES: SHAPES, THINGS: THINGS, OLD_THINGS: OLD_THINGS, HATCH: HATCH, NOOK: NOOK, BARN: BARN, LEAFC: LEAFC, DAISY: DAISY, SUN: SUN,
    GLOBE: GLOBE, BASE: BASE, CREAM: CREAM, TWINE: TWINE,
    PETAL: PET, DISC: DISC, CUP: CUP, FLOWER: FLOWER, CLAM: CLAM, CARD: CARD, HULL: HULL, PORT: PORT, STONE: STONE, GEODE: GEODE, UNDER: UNDER,
    AMBER: AMBER, GOLDGLOW: GOLDGLOW, HINT: HINT, HINTRIM: HINTRIM, CRYSTAL: CRYSTAL, FERN: FERN, STICK: STICK, SPROUT_STAR: SPROUT_STAR, PADGLOW: PADGLOW, LIGHTS: LIGHTS,
    BARNS: BARNS, ICES: ICES, BARKS: BARKS, ROCKS: ROCKS, GINGERS: GINGERS, STEELS: STEELS, LEDGE: LEDGE, SILL: SILL, WAFER: WAFER, BRANCH: BRANCH, SAND: SAND, EARTH: EARTH,
    PINES: PINES, CREST: CREST, CREST_DARK: CREST_DARK, BLOSSOM: BLOSSOM, WALLS: WALLS, LIANA: LIANA, YARN: YARN,
    KINDS: KINDS, FLAGS: FLAGS, BUNTING: BUNTING, CABLE: CABLE, MOSS: MOSS, GOLD: GOLD, INK: INK, STEM: STEM, WOOD: WOOD, SNOW: SNOW,
    DOT_LAYOUTS: DOTS, MOODS: MOODS, SEASONS: MOODS, FACE_OPEN: FACE_OPEN, FACE_FULL: FACE_FULL, FACE_SPAN: FACE_SPAN, DISC_OPEN: DISC_OPEN,
    DROOP_MAX: DROOP_MAX, DROOP_ANGLE: DROOP_ANGLE, DROOP_SHRINK: DROOP_SHRINK, DROOP_TINT: DROOP_TINT, DISC_BIG: DISC_BIG, FACE_BIG: FACE_BIG, FACE_BOX: FACE_BOX, FROST_SOFT: FROST_SOFT,
    THETA_MAX: THETA_MAX, OPEN_MAX: OPEN_MAX, LATCH_OPEN: LATCH_OPEN, isBigFace: isBigFace, LID_MAX: THETA_MAX, CAMERA: 0,
    drawLeaf: drawLeaf, drawHatch: drawLeaf, drawDoor: drawLeaf, drawGlobe: drawLeaf, drawFlower: drawLeaf, drawBud: drawLeaf, drawClam: drawLeaf, drawCard: drawLeaf,
    drawPod: drawLeaf, drawStone: drawLeaf, drawFace: drawFace,
    drawTree: drawTree, drawBarn: drawTree, drawBarnWall: drawTree, drawIceWall: drawTree, drawJungleTree: drawTree, drawReef: drawTree, drawShop: drawTree,
    drawStation: drawTree, drawSite: drawTree,
    drawThing: drawThing, drawButterfly: drawFlutter, drawFlutter: drawFlutter, drawSnowflake: drawFlutter, drawPearl: drawFlutter, drawBubble: drawFlutter, drawSweet: drawFlutter,
    drawSparkle: drawFlutter, drawDragonfly: drawFlutter,
    drawGarland: drawGarland, drawStreamer: drawGarland, drawBunting: drawGarland, drawStar: drawStar,
    drawFiddlehead: drawFiddlehead, drawSunflower: drawFiddlehead, drawCrystal: drawFiddlehead, drawAnemone: drawFiddlehead, drawLollipop: drawFiddlehead,
    drawFern: drawFern, drawSprout: drawFern, drawPad: drawPad,
    drawShape: drawShapeSolid, traceShape: traceShape,
    geometry: geometry, lidTop: lidTop, flowerTop: lidTop, globeTop: lidTop, hatchTop: lidTop,
    vineY: vineY, sillY: vineY, ledgeY: vineY, shelfY: vineY, branchY: vineY, railY: railY,
    clearCache: function () { cache = {}; cacheN = 0; tcache = []; glintCache = { key: null, items: null }; },
    _contrast: contrast, _saturation: saturation, _chroma: chroma, _lum: lum, _faceSig: faceSig, _mix: mix,
    _site: function (rect, tree, mood) { var R = siteGeom(rect || {}); return { R: R, T: siteCols(tree, mood), bounds: siteBounds(R) }; },
    _pillarInner: function (rect) {   // innermost x of the wall's corner trim (tests: never under a hatch)
      var R = siteGeom(rect || {});
      return { left: pillarSpec(R, -1).inner, right: pillarSpec(R, 1).inner, pad: R.pad, x: R.x, w: R.w };
    },
    // tests: the door swing of a w × h hatch at open (droop): angle, the two doors' x-extents, the latch angle
    _doors: function (w, h, open, droop) {
      w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
      var e = clamp(num(open, 0), 0, OPEN_MAX), d = clamp(num(droop, 0), 0, 1), ed = Math.max(0, e - DROOP_MAX * d * Math.min(1, e)), D = hatchDims(w, h), th = droopAngle(e, d);
      return { open: ed, theta: th, left: doorSpan(D, -1, th), right: doorSpan(D, 1, th), latch: LATCH_LIFT * smooth(ed / LATCH_OPEN), back: Math.cos(th) < 0,
        faceAlpha: clamp((e - FACE_OPEN) / FACE_SPAN, 0, 1) };
    },
    _cacheSize: function () { return cacheN + tcache.length; }
  };
})(typeof window !== 'undefined' ? (window.FD = window.FD || {}) : (globalThis.FD = globalThis.FD || {}));
